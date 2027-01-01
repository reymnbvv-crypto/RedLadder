import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {pending,start,step,visiting} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {contactActions,network,recordTie} from '../packages/career/network.ts'
import {boss,holder,index} from '../packages/career/officials.ts'
import {home,me,town} from '../packages/career/society.ts'
import {display} from '../packages/career/view.ts'
import {release} from '../tools/history/release.ts'
import {approved,rebuild} from '../tools/history/library.ts'

const archive=release(rebuild(approved()))
let g0:Game
beforeAll(()=>{g0=start({...defaults,married:true})},60000)
const read=(g:Game)=>display(g,archive).commitments

test('同一份六格工作在清單、日程和履約紀錄都有同樣的當事人，讀取不重複分配時段',()=>{
  const g=structuredClone(g0),id=boss(g.w,me(g).id)!.id
  step(g,{type:'visit',id,intent:'承接要務'})
  const view=display(g,archive),o=view.relations.orders[0]
  expect(view.commitments.find(r=>r.order)).toMatchObject({id:o.key,due:o.due-1,people:[id],plan:'主持工作'})
  expect(read(g)).toEqual(view.commitments)
  expect(g.network?.pledges[0].done).toBe(0)
  g.network!.pledges[0].due=g.w.t+1
  expect(read(g).find(r=>r.order)?.next).toContain('即使排滿也趕不上')
  g.network!.pledges[0].done=6
  const ready=read(g).find(r=>r.order)
  expect(ready?.status).toBe('進行中')
  expect(ready?.plan).toBeUndefined()
  expect(ready?.due).toBeUndefined()
})

test('兩件臨期交辦只能保住一件，改排優先後各自保留完成日或不足的時段',()=>{
  const g=start({...defaults,party:true})
  const intent='承接要務'
  const contacts=index(g.w).byPlace[town(g)].flatMap(seat=>{
    const p=holder(g.w,seat,false)
    return p&&p.grade>me(g).grade&&p.retire>g.w.t+6&&!visiting(g,p.id,intent)&&
      contactActions(g,p.id).some(a=>a.id===intent&&!a.disabled)?[p.id]:[]
  }).slice(0,2)
  expect(new Set(contacts).size).toBe(2)
  for(const id of contacts)step(g,{type:'visit',id,intent})
  const advance={type:'advance',ticks:24,watch:true} as const
  step(g,advance)
  step(g,{type:'choose',id:pending(g)!.options.find(o=>!o.disabled)!.id})
  step(g,advance)
  step(g,advance)
  expect(g.w.t).toBe(4)
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
  const orders=read(g).filter(r=>r.order)
  expect(orders).toHaveLength(2)
  for(const order of orders){
    step(g,{type:'priority',key:order.id})
    const v=display(g,archive)
    expect(v.deadlines).toHaveLength(2)
    for(const r of v.commitments.filter(r=>r.order)){
      expect(r.next).toMatch(r.id===order.id?/預計 .* 完成/:/預計只完成 0／6/)
      expect(r.next).not.toContain('本期預計投入')
      expect(v.deadlines.find(d=>d.id===r.id)?.reason).toContain('本期預計投入')
    }
  }
},60000)

test('公開支持履行後只保留排他效力，不會再要求接洽，也不會改成任用推薦',()=>{
  const g=structuredClone(g0),[id,rival]=index(g.w).byPlace[town(g)].flatMap(s=>
    s.person!==g.w.player&&s.grade===me(g).grade&&holder(g.w,s,false)?[s.person!]:[])
  network(g).promiseTo={id,rival,due:g.w.t+3,action:'公開支持'}
  expect(read(g).find(r=>r.id==='visit')).toMatchObject({people:[id],status:'待我辦理',due:g.w.t+2})
  step(g,{type:'visit',id,intent:'公開支持'})
  const kept=read(g).find(r=>r.id==='visit')
  expect(kept?.status).toBe('持續有效')
  expect(kept?.next).toContain(g.w.people[rival].name)
  expect(kept?.due).toBeUndefined()
})

test('到期照護與家人回信分開，清單不自行揭露其他官員或家屬的私下狀態',()=>{
  const g=structuredClone(g0)
  const a=home(g).arrangement!
  g.promise=g.w.t+1
  a.careNeed=1
  a.lastCare=g.care=0
  const other=boss(g.w,me(g).id)!.id
  g.legacy.memory[other+'/'+me(g).id]={pause:g.w.t+20}
  const rows=read(g)
  expect(rows.find(r=>r.id==='elder')).toMatchObject({group:'家庭',due:g.w.t,plan:'照顧家庭'})
  expect(rows.filter(r=>r.group==='故舊')).toEqual([])
  expect(rows.filter(r=>r.id.startsWith('kin-')).length).toBe(display(g,archive).kin.people.filter(p=>p.agreement).length)
  step(g,{type:'advance',ticks:1})
  expect(read(g).some(r=>r.id==='elder')).toBe(false)
  expect(read(g).some(r=>r.group==='家庭'&&r.status==='已結束')).toBe(true)
})

test('上級已具名與本人尚欠的推薦分列，推薦期滿自動移出有效清單',()=>{
  const g=structuredClone(g0),id=boss(g.w,me(g).id)!.id
  recordTie(g,id,'合作','交付一份調研')
  recordTie(g,id,'履約','履約交卷')
  step(g,{type:'visit',id,intent:'爭取推薦'})
  expect(read(g).find(r=>r.id==='endorser')).toMatchObject({people:[id],status:'持續有效'})
  expect(read(g).some(r=>r.id==='visit')).toBe(false)
  me(g).recommend!.at=g.w.t-48
  expect(read(g).some(r=>r.id==='endorser')).toBe(false)
})

test('首次表態與具體人選可以回到議案，不能從清單直接替本人投票',()=>{
  const g=start({...defaults,year:1991,scenario:'slate',seed:311})
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.startsWith('meeting-name-')&&!o.disabled)!.id})
  step(g,{type:'choose',id:'meeting-deal'})
  const view=display(g,archive),e=view.exchanges[0],r=view.commitments.find(r=>r.group==='議事')!
  expect(r).toMatchObject({status:'待我辦理',due:g.w.t,link:'#career/desk',people:[e.person,e.target]})
  expect(r.detail).toContain(g.w.people[e.target!].name)
  expect(r.deal).toBeUndefined()
  const choose=(id:string)=>step(g,{type:'choose',id})
  choose('meeting-vote-'+e.target)
  const reply=display(g,archive).exchanges[0]
  choose('meeting-name-'+reply.target)
  choose('meeting-press')
  choose('meeting-vote-'+reply.target)
  choose('meeting-auto')
  step(g,{type:'advance',ticks:1})
  const finished=read(g).filter(r=>r.detail.includes('約定已兌現'))
  expect(finished).toHaveLength(1)
  expect(finished[0]).toMatchObject({group:'議事',status:'已結束'})
},60000)
