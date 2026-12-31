import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {atRisk} from '../packages/career/commitmentTime.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {network,workFor,workOrders} from '../packages/career/network.ts'
import {boss,holder,index} from '../packages/career/officials.ts'
import {home,me,town} from '../packages/career/society.ts'

let base:Game,house:Game
beforeAll(()=>{
  base=start(defaults)
  house=start({...defaults,married:true})
},60000)
const watch={type:'advance',ticks:24,watch:true} as const
function open(work=false){
  const g=structuredClone(base)
  if(work)step(g,{type:'visit',id:boss(g.w,me(g).id)!.id,intent:'承接要務'})
  // 完成報到第一份正式工作，下一次快轉可以單獨觀察履約提醒。
  step(g,{type:'advance',ticks:1})
  step(g,{type:'choose',id:pending(g)!.options.find(o=>!o.disabled)!.id})
  expect(pending(g)).toBeNull()
  return g
}
function visitors(g:Game){
  const [id,rival]=index(g.w).byPlace[town(g)].flatMap(s=>
    s.person!==g.w.player&&s.grade===me(g).grade&&holder(g.w,s,false)?[s.person!]:[])
  const due=g.w.t+3
  network(g).promiseTo={id,rival,due,action:'公開支持'}
  return {id,rival,due}
}
function pair(due:number){
  const g=structuredClone(house),a=home(g).arrangement!
  a.visits=false
  a.careNeed=2
  a.careAt=5
  a.lastCare=g.care=1
  a.repair=g.promise=g.w.t+due
  return g
}

test('承接六格工作，快轉停在還能排滿的半月，改為主持後按期交卷',()=>{
  const g=open(true),q=workOrders(g)[0]
  expect(atRisk(g)).toEqual([])
  step(g,watch)
  expect(g.w.t).toBe(q.due-2)
  expect(atRisk(g).map(r=>r.id)).toEqual([q.key])
  expect(pending(g)).toBeNull()
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
  expect(atRisk(g)).toEqual([])
  step(g,watch)
  expect(g.w.t).toBeGreaterThanOrEqual(q.due)
  expect(workOrders(g)).toEqual([])
  expect(network(g).ties[q.person].events.filter(e=>e.kind==='履約')).toHaveLength(1)
})

test('略過工作臨界點後，已來不及完成的同一件不再次中斷，失約只記一次',()=>{
  const g=open(true),q=workOrders(g)[0]
  step(g,watch)
  expect(atRisk(g).some(o=>o.id===q.key)).toBe(true)
  const saved=JSON.stringify(g)
  step(g,watch)
  expect(g.w.t).toBeGreaterThanOrEqual(q.due)
  expect(network(g).ties[q.person].events.filter(e=>e.kind==='失約')).toHaveLength(1)
  const replay:Game=JSON.parse(saved)
  step(replay,parseAction(JSON.parse(JSON.stringify(watch))))
  expect([replay.w.t,replay.log,replay.network?.ties[q.person],atRisk(replay)])
    .toEqual([g.w.t,g.log,g.network?.ties[q.person],atRisk(g)])
})

test('公開支持在最後可接洽期提醒，履約後保留排他承諾但不再提示出面',()=>{
  const g=open(),{id,rival,due}=visitors(g)
  expect(atRisk(g)).toEqual([])
  step(g,watch)
  expect(g.w.t).toBe(due-1)
  const alerts=atRisk(g)
  expect(alerts).toHaveLength(1)
  expect(alerts[0].title).toContain(g.w.people[id].name)
  expect(alerts[0].title).toContain('公開支持')
  step(g,{type:'visit',id,intent:'公開支持'})
  expect(g.network?.backed).toMatchObject({id,rival})
  expect(atRisk(g)).toEqual([])
  step(g,watch)
  expect(g.w.t).toBeGreaterThanOrEqual(due)
  expect(g.network?.backed).toBeUndefined()
  expect(network(g).ties[id].events.some(e=>e.kind==='失約')).toBe(false)
})

test('讀取提醒不改狀態，決定放棄出面後按原期限失約，與逐半月執行相同',()=>{
  const g=open(),{id,due}=visitors(g)
  const slow=structuredClone(g)
  step(g,watch)
  const before=JSON.stringify(g)
  expect(atRisk(g).map(r=>r.id)).toEqual(['visit'])
  expect(JSON.stringify(g)).toBe(before)
  step(g,watch)
  expect(g.w.t).toBeGreaterThanOrEqual(due)
  for(let i=g.w.t-slow.w.t;i>0;i--)step(slow,{type:'advance',ticks:1})
  expect(slow.w.t).toBe(g.w.t)
  expect(network(g).ties[id].events.filter(e=>e.kind==='失約')).toHaveLength(1)
  expect([g.log,g.network?.ties[id],me(g).trust]).toEqual([slow.log,slow.network?.ties[id],me(slow).trust])
})

test('同日雙照護只預留一格，不能同時計為兩份履約，另排一格即可補足',()=>{
  const g=pair(1),a=home(g).arrangement!
  expect(atRisk(g).map(r=>r.id)).toEqual(['company'])
  step(g,{type:'plan',focus:'實地調研',schedule:['實地調研','照顧家庭','實地調研']})
  expect(atRisk(g)).toEqual([])
  step(g,{type:'advance',ticks:1,watch:true})
  expect([a.careAt,a.misses,a.repair,g.care,g.promise]).toEqual([6,0,-1,2,-1])
})

test('工作已無法趕上，不應遮蔽同日仍能履行的照護',()=>{
  const g=pair(1),a=home(g).arrangement!
  step(g,{type:'visit',id:boss(g.w,me(g).id)!.id,intent:'承接要務'})
  const q=network(g).pledges[0]
  q.due=g.promise
  expect(atRisk(g).map(r=>r.id)).toEqual(['company'])
  // 接洽及自動照護各占一格，尚有第三格可陪伴家人。
  step(g,{type:'plan',focus:'實地調研',schedule:['實地調研','實地調研','照顧家庭']})
  expect(atRisk(g)).toEqual([])
  step(g,{type:'advance',ticks:1,watch:true})
  expect([a.careAt,a.misses,g.care]).toEqual([6,0,2])
  expect(network(g).ties[q.id].events.filter(e=>e.kind==='失約')).toHaveLength(1)
})

test('寫實檔對照家庭與工作的共同期限，不能把同一時段許給兩種用途',()=>{
  const g=pair(2)
  g.w.difficulty='寫實'
  step(g,{type:'visit',id:boss(g.w,me(g).id)!.id,intent:'承接要務'})
  const q=network(g).pledges[0]
  q.due=g.promise
  q.done=3
  const ids=atRisk(g).map(r=>r.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids).toContain(workOrders(g)[0].key)
  step(g,{type:'plan',focus:'實地調研',schedule:['實地調研','主持工作','照顧家庭']})
  expect(atRisk(g)).toEqual([])
})

test('已工作六格、照護已足或只是等待對方時，不因交卷日期臨近多次中斷',()=>{
  const g=pair(1)
  g.care=2
  home(g).arrangement!.careAt=6
  step(g,{type:'visit',id:boss(g.w,me(g).id)!.id,intent:'承接要務'})
  for(let n=0;n<6;n++)workFor(g)
  network(g).pledges[0].due=g.w.t+1
  expect(workOrders(g)[0].done).toBe(6)
  const {id,rival}=visitors(g)
  delete network(g).promiseTo
  network(g).backed={id,rival,action:'公開支持',due:g.w.t+1}
  expect(atRisk(g)).toEqual([])
})
