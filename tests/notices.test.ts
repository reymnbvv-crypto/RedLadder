import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {collectPayment,obligation} from '../packages/career/adjudication.ts'
import {propose,progressDeals} from '../packages/career/deals.ts'
import {enterpriseTick} from '../packages/career/enterprise.ts'
import {officer,relative} from '../packages/career/events.ts'
import {medicalCost,reimburse} from '../packages/career/finance.ts'
import {pending,preflight,start,step} from '../packages/career/game.ts'
import {holdingsTick} from '../packages/career/holdings.ts'
import {targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me} from '../packages/career/society.ts'

let base:string
beforeAll(()=>{
  const g=start({...defaults,year:1991,seed:323,scenario:'takeover'})
  step(g,{type:'choose',id:'ack'})
  base=JSON.stringify(g)
},45000)
function request(form:'實物'|'代付'){
  const g:Game=JSON.parse(base),actor=me(g).id
  const target=targets(g,actor).find(t=>t.work===g.works.find(w=>w.player?.follow)!.id)!
  const d=propose(g,{actor,target,place:target.place,form,demand:'先付款',
    started:form==='實物'?'對方接洽':'家屬牽線',cents:form==='實物'?700:medicalCost(g),
    benefit:form==='實物'?officer(actor):relative(actor,'父親')})!
  if(form==='代付'){g.w.t=d.next;progressDeals(g)}
  return {g,d,key:'contact-'+d.id+'-'}
}

test('同批估值只撤回遭追繳的一件，讀回過時來文也可續行',()=>{
  const {g,d,key}=request('實物')
  step(g,{type:'choose',id:key+'yes'})
  const item=g.holdings.items.find(i=>i.events[0]===d.paid)!
  const other=structuredClone(item)
  other.id='lot-'+(++g.holdings.serial)
  other.number=g.holdings.serial
  g.holdings.items.push(other)
  g.orders.財產='逐案親議'
  g.w.t+=24
  holdingsTick(g)
  expect(g.agenda.filter(e=>e.kind==='財產')).toHaveLength(2)
  const stale=pending(g)!.options.at(-1)!.id
  const charge=obligation(g,me(g).id,d.paid!,700)
  expect(collectPayment(g,charge)).toBe(700)
  expect(item.closed).toBeDefined()
  const saved:Game=JSON.parse(JSON.stringify(g))
  for(const x of [saved,g]){
    expect(()=>step(x,{type:'choose',id:stale})).toThrow()
    if(x===saved)step(x,{type:'choose',id:pending(x)!.options[0].id})
    else step(x,{type:'budget',budget:home(x).budget})
    expect(pending(x)?.options.at(-1)?.id).toBe('asset-保留-'+other.id)
    step(x,{type:'choose',id:'asset-保留-'+other.id})
    expect(pending(x)).toBeNull()
    expect(()=>preflight(x,{type:'asset',mode:'出售',id:item.id})).toThrow('資產')
    expect(()=>preflight(x,{type:'asset',mode:'出售',id:other.id})).not.toThrow()
    expect(x.holdings.items.at(-1)?.closed).toBeUndefined()
  }
  expect(collectPayment(g,charge)).toBe(0)
})
test('收付已退代付款，原來文不可再答應，仍可報告迴避',()=>{
  const {g,d,key}=request('代付')
  home(g).cash=d.cents*2
  expect(pending(g)?.options.some(o=>o.id===key+'yes')).toBe(true)
  reimburse(g,d.paid!)
  expect(pending(g)?.options.some(o=>o.id===key+'yes')).toBe(false)
  expect(()=>step(g,{type:'choose',id:key+'yes'})).toThrow()
  step(g,{type:'choose',id:key+'report'})
  expect(d.agreed).toBeUndefined()
  expect(d.stage).toBe('迴避')
  expect(()=>preflight(g,{type:'deal',mode:'接受',id:d.id,version:d.revision})).toThrow('往來')
  expect(home(g).cash).toBe(d.cents)
})
test('在押時舊接洽僅能結束待辦，不會代簽承諾或婉拒',()=>{
  const {g,d,key}=request('代付')
  me(g).custody={from:g.w.t,kind:'在押',source:'另案'}
  expect(()=>step(g,{type:'choose',id:key+'no'})).toThrow()
  const q=pending(g)!.options
  expect(q).toHaveLength(1)
  step(g,{type:'choose',id:q[0].id})
  expect(d.stage).toBe('接洽')
  expect(pending(g)).toBeNull()
})
test('企業來文依最新停業狀態重核，不再展示分紅或退資',()=>{
  const g=start({...defaults,married:true,background:'經商家庭'})
  const k=g.kin.people.find(k=>k.role==='父親')!
  step(g,{type:'business',mode:'商議創業',id:k.id})
  const c=g.enterprise.firms[0]
  step(g,{type:'business',mode:'共同出資',id:c.offer!.id})
  g.orders.企業='逐案親議'
  g.w.t=24
  enterpriseTick(g)
  const stale=pending(g)!.options.find(o=>o.title==='協議退資')!
  c.paused=g.w.t
  expect(()=>step(g,{type:'choose',id:stale.id})).toThrow()
  expect(pending(g)!.options.some(o=>['商議分紅','協議退資'].includes(o.title))).toBe(false)
  step(g,{type:'choose',id:'business-保留-'+c.id})
  expect(pending(g)).toBeNull()
})
