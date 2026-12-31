import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {atRisk} from '../packages/career/commitmentTime.ts'
import {parseAction,pending,start,step,visiting} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {contactActions,network,workFor,workOrders} from '../packages/career/network.ts'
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
},30000)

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

let party:Game
function twoJobs(){
  party??=start({...defaults,party:true})
  const g=structuredClone(party)
  // 全國名冊的在任者隨編制而變。由當地實任、可接洽且可委辦的兩位上級分別交辦。
  const intent='承接要務'
  const contacts=index(g.w).byPlace[town(g)].flatMap(seat=>{
    const p=holder(g.w,seat,false)
    return p&&p.grade>me(g).grade&&p.retire>g.w.t+6&&!visiting(g,p.id,intent)&&
      contactActions(g,p.id).some(a=>a.id===intent&&!a.disabled)?[p.id]:[]
  }).slice(0,2)
  expect(new Set(contacts).size).toBe(2)
  for(const id of contacts)step(g,{type:'visit',id,intent})
  step(g,watch)
  step(g,{type:'choose',id:pending(g)!.options.find(o=>!o.disabled)!.id})
  step(g,watch)
  return g
}

test('一般報到同時承接兩件工作，略過全保期後仍可選擇保住其中一件，重播與逐期結算一致',()=>{
  const g=twoJobs(),jobs=workOrders(g,false)
  expect(jobs.map(q=>q.due)).toEqual([6,6])
  expect(g.w.t).toBe(2)
  expect(atRisk(g).map(d=>d.id)).toEqual(jobs.map(q=>q.key))
  const slow=structuredClone(g)
  step(g,watch)
  expect(g.w.t).toBe(4)
  expect(atRisk(g).map(d=>d.id)).toEqual(jobs.map(q=>q.key))
  expect(atRisk(g).every(d=>d.reason.includes('取捨'))).toBe(true)
  step(slow,{type:'advance',ticks:1})
  expect(atRisk(slow)).toHaveLength(2)
  step(slow,{type:'advance',ticks:1})
  const replay:Game=JSON.parse(JSON.stringify(g))
  for(const world of [g,slow,replay]){
    step(world,{type:'priority',key:jobs[1].key})
    step(world,{type:'plan',focus:'主持工作',schedule:[]})
    const advance={...watch,ticks:world===slow?1:2}
    step(world,parseAction(advance))
    if(world===slow)step(world,advance)
    expect(world.w.t).toBe(6)
    expect(jobs.map(q=>network(world).ties[q.person].events.filter(e=>['失約','履約'].includes(e.kind))
      .map(e=>e.kind))).toEqual([['失約'],['履約']])
    expect(atRisk(world)).toEqual([])
  }
  expect(slow.log).toEqual(g.log)
  expect(replay.log).toEqual(g.log)
},60000)

test('兩件工作加照護，略過超載後仍提醒能同時保住兩件的最後機會',()=>{
  const g=twoJobs()
  g.promise=6
  g.care=0
  home(g).arrangement!.careNeed=6
  g.w.difficulty='寫實'
  const ids=new Set(atRisk(g).map(r=>r.id))
  expect(ids.size).toBe(3)
  // 此時十二格可保兩件，錯過三格就只剩一件，雖然單看每件都還有餘裕。
  expect(atRisk(g,ids)).toHaveLength(3)
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
  expect(atRisk(g,ids)).toEqual([])
},60000)

test('只差一格的工作不被同日另一件六格要務遮蔽，最後一期不重報已來不及的工作',()=>{
  const g=twoJobs()
  network(g).pledges[0].done=5
  const [near,other]=workOrders(g,false)
  step(g,watch)
  expect(g.w.t).toBe(3) // 本期投入一格仍能兼顧兩件。
  step(g,watch)
  expect(g.w.t).toBe(4)
  expect(atRisk(g).map(d=>d.id)).toEqual([near.key,other.key])
  step(g,watch)
  expect(g.w.t).toBe(5)
  expect(atRisk(g).map(d=>d.id)).toEqual([near.key])
  step(g,{type:'plan',focus:'實地調研',schedule:['主持工作','實地調研','實地調研']})
  expect(atRisk(g)).toEqual([])
},60000)

test('照護與主持工作同時超載或錯期，分別提醒可辦的事項，不重列已排足的照護',()=>{
  const g=pair(3),a=home(g).arrangement!
  g.w.difficulty='寫實'
  a.careNeed=6
  a.repair=-1
  step(g,{type:'visit',id:boss(g.w,me(g).id)!.id,intent:'承接要務'})
  const q=network(g).pledges[0]
  q.due=g.promise
  q.done=1
  step(g,watch)
  if(pending(g))step(g,{type:'choose',id:pending(g)!.options.find(o=>!o.disabled)!.id})
  const id=workOrders(g,false)[0].key
  expect(g.w.t).toBe(1)
  expect(atRisk(g).map(r=>r.id)).toEqual(['elder',id])
  q.done=0
  a.careNeed=g.care+2
  g.promise=g.w.t+1
  step(g,{type:'plan',focus:'實地調研',schedule:['照顧家庭','照顧家庭','實地調研']})
  expect(atRisk(g).map(r=>r.id)).toEqual([id])
  a.repair=g.w.t+1
  a.careAt=3
  step(g,{type:'plan',focus:'實地調研',schedule:[]})
  expect(atRisk(g).map(r=>r.id)).toEqual(['elder','company',id])
})
