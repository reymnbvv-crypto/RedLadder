import {expect,test} from 'vitest'
import {defaults,type Decision} from '../packages/career/api.ts'
import {estimate,money,rates} from '../packages/career/family.ts'
import {financeTick} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {familyDecision,homePromises,transferOptions} from '../packages/career/household.ts'
import {home,me,town} from '../packages/career/society.ts'
import {date} from '../packages/career/time.ts'
import {answerVitality,diagnose,initVitality,vitalityDecision} from '../packages/career/vitality.ts'

test('異地赴任更名後仍以當期家計更新，保留本人的任職資料及配偶立場',()=>{
  const g=start({...defaults,married:true}),f=home(g),here=town(g),t=g.w.t
  f.home=(here+1)%18
  f.spouse!.mobile=true
  f.arrangement!.trust=95
  const entry:Decision={kind:'任免',title:'異地任職',body:'交接',options:[],
    facts:[{key:'office',label:'共同存款',value:'原文',section:'attachment'}]}
  transferOptions(g,f.home,entry.options,entry.facts)
  const balance=entry.facts.find(v=>v.key==='jointCash')!
  balance.label='家中餘款'
  balance.section='basis'
  f.cash=1
  const current=familyDecision(g,entry)
  expect(current.facts[0]).toEqual(entry.facts[0])
  expect(current.facts.find(v=>v.key==='jointCash')).toEqual({...balance,value:money(1)})
  expect(current.facts.find(v=>v.key==='spouseIntent')?.section).toBe('position')
  expect(current.facts.find(v=>v.key==='monthlyBalance')?.value).toBe(money(estimate(me(g),f,t,here).delta))
  expect(current.options.find(o=>o.id==='move')?.cost).toContain(money(2*rates(t)[2]))
  expect(current.options.find(o=>o.id==='move')?.disabled).toBeTruthy()
  expect(current.options.find(o=>o.id==='apart')?.next).toContain('探親')
  expect(balance.value).not.toBe(money(1))
})

test('家計年末核對在改預算後保留原選項順序並重算結餘',()=>{
  const g=start({...defaults,married:true}),f=home(g)
  g.w.t=23
  g.orders.家事='逐案親議'
  financeTick(g)
  const ids=pending(g)!.options.map(o=>o.id)
  step(g,{type:'budget',budget:'節儉'})
  f.cash=12345
  f.debt=20000
  const current=pending(g)!
  expect(current.options.map(o=>o.id)).toEqual(ids)
  const keep=current.options.find(o=>o.id==='ledger-節儉')!
  expect(keep.title).toContain('照舊')
  expect(keep.detail).toContain(money(Math.abs(estimate(me(g),f,g.w.t,town(g)).delta)))
  expect(current.facts.find(v=>v.key==='jointCash')?.value).toBe(money(f.cash))
})

test('照護約定顯示最晚排程及失約後果，不預扣日程',()=>{
  const g=start({...defaults,married:true})
  step(g,{type:'spend',id:'together'})
  const care=pending(g)!.options.find(o=>o.id==='house-repair')!
  expect(care.cost).toBeUndefined()
  expect(care.risk).toContain('失約')
  step(g,{type:'choose',id:care.id})
  const promise=homePromises(g).find(v=>v.key==='company')!
  expect(care.next).toContain(date(promise.due))
  expect(promise.done).toBe(0)
})

test('治療選項列出自費實付金額，精力低於休養上限不誤報扣點',()=>{
  const g=start(defaults),p=me(g),f=home(g)
  initVitality(g)
  f.cash=200000
  diagnose(g,p.id,{condition:'呼吸道感染',severity:65})
  g.energy=25
  const prompt=vitalityDecision(g)!,cash=f.cash
  expect(prompt.options.find(o=>o.id.endsWith('-rest'))?.cost).toBeUndefined()
  const hospital=prompt.options.find(o=>o.id.endsWith('-hospital'))!
  answerVitality(g,hospital.id)
  expect(hospital.cost).toContain(money(cash-f.cash))
})
