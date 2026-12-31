import {expect,test} from 'vitest'
import {defaults,type Decision} from '../packages/career/api.ts'
import {estimate,expenses,expenseText,jointCharge,money,moneyFlow,rates,spend} from '../packages/career/family.ts'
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
  expect(keep.forecast).toContain(money(Math.abs(estimate(me(g),f,g.w.t,town(g)).delta)))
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
  expect(hospital.cost).toBe(moneyFlow('共同帳',cash,f.cash-cash))
  expect(hospital.forecast).toContain('有助')
})

test('本人帳與共同帳轉款分列兩端，試算閱讀不改動餘額',()=>{
  const g=start(defaults),f=home(g),a=f.arrangement!,t=g.w.t
  a.own=421
  f.cash=12345
  const own=expenses(f,t,town(g)).find(o=>o.id==='own')!
  expect(own.cost).toBe('本人帳 −4.21 元（4.21 → 0.00 元）')
  expect(own.income).toBe('共同帳 +4.21 元（123.45 → 127.66 元）')
  expect([a.own,f.cash]).toEqual([421,12345])
  spend(f,t,own.id,town(g))
  expect([a.own,f.cash]).toEqual([0,12766])
})

test('照護預示與實付、周轉及未付逐分對應，帳戶餘額不夾進交易憑據',()=>{
  const g=start(defaults),f=home(g),t=g.w.t
  const cost=3*rates(t)[1]
  f.cash=210
  f.debt=6*rates(t)[0]-183
  const d:Decision={kind:'家事',title:'照護',body:'請人',facts:[],options:[{id:'nurse',title:'聘請看護',detail:'請人協助照顧長輩。'}]}
  const prompt=familyDecision(g,d).options[0]
  expect(prompt.cost).toBe(jointCharge(f,t,cost))
  expect(prompt.cost).toContain('借款 +1.83 元')
  expect(prompt.cost).toContain('未付 +'+money(cost-393))
  expect(prompt.detail).toBe(d.options[0].detail)
  g.agenda.push(d)
  step(g,{type:'choose',id:'nurse'})
  const fact=g.book.facts['expense-'+f.major.at(-1)!.id]
  expect(fact.payment?.cents).toBe(393)
  expect(fact.text).toContain('實付 3.93 元')
  expect(fact.text).not.toContain('→')
  expect(f.cash).toBe(0)
  expect(f.unpaid).toBe(cost-393)
  expect(expenseText(f.major.at(-1)!)).toContain('實付 3.93 元')
  expect(expenseText(f.major.at(-1)!)).toContain('應付 '+money(cost))
  expect(f.major.at(-1)?.source).not.toContain('→')
})

test('家用分攤按下一次月結試算，不能先動帳戶',()=>{
  const g=start({...defaults,married:true}),f=home(g),t=g.w.t
  step(g,{type:'spend',id:'split'})
  const fixed=pending(g)!.options.find(o=>o.id==='share-fixed')!,cash=f.cash
  expect(fixed.cost).toBeUndefined()
  expect(fixed.income).toBeUndefined()
  step(g,{type:'choose',id:fixed.id})
  const m=estimate(me(g),f,t,town(g))
  expect(fixed.forecast).toContain('下次月結')
  expect(fixed.forecast).toContain(money(m.shared))
  expect(fixed.forecast).toContain(money(Math.abs(m.delta)))
  expect(f.cash).toBe(cash)
})
