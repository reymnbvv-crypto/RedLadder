import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {family,inform,known,officer,relative,unit} from '../packages/career/events.ts'
import {rates} from '../packages/career/family.ts'
import {cashOf,contractor,financeView,medicalCost,reimburse,settleBill,transfer,transferBatch,type Transfer} from '../packages/career/finance.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {kinCash} from '../packages/career/kin.ts'
import {home,me} from '../packages/career/society.ts'

const open=()=>start({...defaults,background:'高幹子弟',seed:323})
test('同額住院支出，自費、借款與第三方代付各負一次，退還不消除原件',()=>{
  const g=open(),f=home(g),p=me(g),owner=officer(p.id)
  const patient=relative(p.id,'父親'),cost=medicalCost(g)
  const origin=f.cash
  const s=structuredClone(g)
  settleBill(s,'bill:57',patient,cost,'自費')
  expect(home(s).cash).toBe(origin-cost)
  expect(home(s).debt).toBe(0)
  const l=structuredClone(g)
  settleBill(l,'bill:57',patient,cost,'借款')
  expect(home(l).cash).toBe(origin)
  expect(home(l).debt).toBe(cost)
  expect(l.book.facts['bill:57'].links).toEqual(['bill:57-loan'])
  const outside=contractor(g),cash=outside.cash
  const visible=JSON.stringify(financeView(g))
  expect(settleBill(g,'bill:57',patient,cost,outside,true)).toBe(true)
  expect(settleBill(g,'bill:57',patient,cost,outside,true)).toBe(false)
  expect(JSON.stringify(financeView(g))).toEqual(visible)
  expect(known(g,owner,'bill:57')).toHaveLength(0)
  expect(known(g,patient,'bill:57')).toHaveLength(1)
  expect(known(g,outside.id,'bill:57')).toHaveLength(1)
  expect(outside.cash).toBe(cash-cost)
  expect(f.cash).toBe(origin)
  expect(()=>reimburse(g,'bill:57')).toThrow()
  step(g,{type:'advance',ticks:1})
  inform(g,'bill:57',owner,'傳聞','聽說有人代墊。',patient)
  expect(financeView(g).bills).toHaveLength(0)
  expect(()=>reimburse(g,'bill:57')).toThrow()
  const original=structuredClone(g.book.facts['bill:57'])
  inform(g,'bill:57',owner,'告知',original.text,patient)
  expect(financeView(g).bills[0].text).toBe(original.text)
  const before=f.cash
  reimburse(g,'bill:57')
  expect(f.cash).toBe(before-cost)
  expect(outside.cash).toBe(cash)
  expect(g.book.facts['bill:57']).toEqual(original)
  expect(g.book.facts['bill:57-return']).toMatchObject({at:1,links:['bill:57']})
  expect(()=>reimburse(g,'bill:57')).toThrow()
})
test('三方批次遇到部分重複、餘額不足、缺件或未知收款者時不留下殘帳',()=>{
  const g=open(),p=me(g),fund=family(p.id),k=g.kin.people.find(k=>k.role==='母親')!
  const first:Transfer={id:'one',from:fund,to:k.id,cents:5000,kind:'贈與',text:'資助家人'}
  const next:Transfer={...first,id:'two',from:k.id,to:unit('醫院'),links:['one']}
  const before=JSON.stringify([g.book,home(g),g.kin])
  for(const bad of [{cents:100_000_000},{links:['x']},{to:'firm:未知' as const},{cents:-1}]){
    expect(()=>transferBatch(g,[first,{...next,...bad}])).toThrow()
    expect(JSON.stringify([g.book,home(g),g.kin])).toBe(before)
  }
  const start=cashOf(g,fund),prior=kinCash(g,k)
  expect(transferBatch(g,[first,next])).toBe(true)
  expect(transferBatch(g,[first,next])).toBe(false)
  expect(cashOf(g,fund)).toBe(start-5000)
  expect(kinCash(g,k)).toBe(prior)
  expect(()=>transferBatch(g,[first,{...next,id:'three'}])).toThrow()
  expect(transfer(g,first)).toBe(false)
  expect(known(g,officer(p.id),next.id)).toEqual([])
})
test('銀行額度、個人積蓄、主動時段與偽造命令均在結算時重驗',()=>{
  const g=open(),f=home(g),[base]=rates(0)
  const bad={type:'finance',mode:'借款',cents:base*7} as const
  const prior=JSON.stringify([f,g.book,g.visits])
  expect(()=>step(g,bad)).toThrow()
  expect(()=>parseAction({...bad,from:'管理員'})).toThrow()
  expect(()=>parseAction({...bad,cents:0.1})).toThrow()
  expect(JSON.stringify([f,g.book,g.visits])).toBe(prior)
  const cash=f.cash
  step(g,{...bad,cents:2*base})
  expect([f.cash,f.debt]).toEqual([cash+2*base,2*base])
  step(g,{type:'finance',mode:'還款',cents:base})
  expect([f.cash,f.debt]).toEqual([cash+base,base])
  expect(()=>step(g,{type:'finance',mode:'定存',cents:base})).toThrow()
  step(g,{type:'finance',mode:'進修'})
  expect(g.visits.length).toBe(3)
  expect(()=>step(g,{type:'finance',mode:'修繕'})).toThrow()
})
test('本人定存到期回到個人帳。分支提前解約無息，按年快轉保留其他應答',()=>{
  const g=open()
  home(g).arrangement!.own=12000
  step(g,{type:'finance',mode:'定存',cents:12000})
  const d=g.finance.deposits[0]
  const h=structuredClone(g)
  step(h,{type:'finance',mode:'解約',id:d.id})
  expect(home(h).arrangement!.own).toBe(12000)
  expect(d.closed).toBeUndefined()
  while(g.w.t<24){
    const issue=pending(g)
    if(issue)step(g,{type:'choose',id:issue.options.find(o=>!o.disabled)!.id})
    else step(g,{type:'advance',ticks:24-g.w.t})
  }
  expect(d.closed).toBe(24)
  expect(g.book.facts[d.id+'-closed'].payment?.cents).toBe(12000+Math.floor(d.rate*12000/10000))
  expect(financeView(g).deposits).toHaveLength(0)
})
