import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {coordination,directiveStep} from '../packages/career/directives.ts'
import {officer} from '../packages/career/events.ts'
import {delivery,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {holder,index,regionId} from '../packages/career/officials.ts'
import {me} from '../packages/career/society.ts'

const center=regionId('central')
// 受控整案。各階段送件前，在同一批在職者和實有席位間調任，以本人視角查不同分工。
// 只推進此案的半月排程。未改動來文、簽辦、案號、版次、授權、支出或執行結果。
function post(g:Game,place:number,agency?:string){
  const {w}=g,p=me(g)
  const target=index(w).byPlace[place].filter(s=>s.agency===agency&&(agency||!s.party)&&
    s.grade>=7&&holder(w,s,false)).sort((a,b)=>b.grade-a.grade)[0]
  const current=w.seats[p.seat!]
  if(current===target)return target
  const other=holder(w,target,false)!
  for(const [actor,seat,previous] of [[p,target,other],[other,current,p]] as const){
    const former=actor.terms.at(-1)!
    expect(former.from).toBeLessThan(w.t)
    former.to=w.t
    actor.terms.push({seat:seat.id,from:w.t,reason:'受控調任',predecessor:previous.id})
    actor.grade=seat.grade
    actor.seat=seat.id
    seat.person=actor.id
  }
  expect(holder(w,target,false)).toBe(p)
  return target
}
const read=(g:Game)=>delivery(g,pending(g)!).decision
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
test('同案七種來文，修訂會簽不改原簽，地方請款、核准、實支與成效回報分列',()=>{
  const g=start({...defaults,year:1979,seed:1980,party:true}),{w}=g,p=me(g)
  w.t=1
  const host=post(g,center,'planning')
  const proposal=coordination(g).options.find(o=>!o.disabled)!
  step(g,{type:'directive',key:proposal.id})
  const d=g.directives![0],local=g.locals[d.place],initial=local.budget
  const history=()=>d.evidence.map(id=>g.book.facts[id])
  const types=new Set<string>()
  function deliver(type:string,action:string){
    const raw=pending(g)!,letter=read(g)
    expect(letter.event).toMatchObject({type,variant:type,question:expect.stringMatching(/\S/)})
    expect(letter.facts.every(f=>!!f.key)).toBe(true)
    expect(letter.options.map(o=>o.id)).toEqual(raw.options.map(o=>o.id))
    const candidate=letter.options.find(o=>o.action===action)!
    expect(candidate.disabled).toBeUndefined()
    expect(candidate.id).toBe('joint-'+d.id+'-'+d.revision+'-'+action)
    types.add(type)
    choose(g,candidate.id)
    expect(d.pending).toBeUndefined()
    return candidate.id
  }
  function receive(agency?:string){
    expect(d.next).toBeGreaterThan(w.t)
    w.t=d.next
    const seat=post(g,agency?center:d.place,agency)
    directiveStep(g)
    expect(pending(g)?.kind).toBe(d.stage)
    expect(d.pending?.seat).toBe(seat.key)
    return seat
  }
  deliver('joint.study','survey')
  receive('planning')
  deliver('joint.pilot','pilot')
  receive('finance')
  const previous=deliver('joint.sign','object')
  receive('planning')
  deliver('joint.dispute','adjust')
  const owner=history().at(-1)!
  expect(owner.office?.seat).toBe(host.key)
  const joint=receive('finance')
  expect(()=>choose(g,previous)).toThrow()
  deliver('joint.sign','sign')
  expect(history().at(-1)!.office?.seat).toBe(joint.key)
  expect(d.signed).toBe(owner.subject)
  expect(d.signed).not.toBe(host.person)
  expect(d.coSigned).toBe(p.id)

  receive()
  const request=deliver('joint.local','fund')
  expect(local.budget).toBe(initial)
  expect(d.transfers).toBeUndefined()
  receive('planning')
  // 同一送達時點另作停職反例，原局的簽批者及職權保持原狀。
  const blocked:Game=JSON.parse(JSON.stringify(g))
  const approved=read(blocked).options.find(o=>o.action==='approve')!
  me(blocked).restrictions=[{scope:'履職',from:w.t,source:'停職'}]
  const transfer=read(blocked)
  expect(transfer.event?.variant).toBe('joint.reply.transfer')
  expect(transfer.options.map(o=>o.action)).toEqual(['forward'])
  expect(()=>choose(blocked,approved.id)).toThrow()
  choose(blocked,transfer.options[0].id)
  const handover=blocked.book.facts[blocked.directives![0].evidence.at(-1)!]
  expect(handover.kind).toBe('移交')
  expect(handover.office).toBeUndefined()
  expect(handover.actors).toContain(officer(p.id))
  expect(blocked.locals[d.place].budget).toBe(initial)

  deliver('joint.reply','approve')
  expect(d.transfers).toEqual([{at:w.t,amount:3}])
  expect(local.budget).toBe(initial+3)
  expect(d.method).toBeUndefined()
  expect(history().some(f=>f.kind==='地方啟動')).toBe(false)
  const district=receive()
  expect(read(g).options.map(o=>o.action).sort()).toEqual(['active','adapt','routine'])
  expect(()=>choose(g,request)).toThrow()
  expect(()=>choose(g,'joint-'+d.id+'-'+d.revision+'-fund')).toThrow()
  expect(local.budget).toBe(initial+3)
  deliver('joint.local','routine')
  expect(d.stage).toBe('執行')
  expect(local.budget).toBe(initial+3-2)
  expect(history().at(-1)!.office?.seat).toBe(district.key)
  expect(history().filter(f=>f.kind==='地方啟動')).toHaveLength(1)
  w.t=d.next
  directiveStep(g)
  expect(d.changes).toHaveLength(1)
  expect(d.changes[0]).toMatchObject({place:d.place,at:w.t})
  expect(d.outcome).toBe(d.changes[0].after-d.changes[0].before)
  receive('planning')
  expect(read(g).facts.some(f=>f.label==='試點結果')).toBe(true)
  deliver('joint.result','stop')
  expect(types.size).toBe(7)
  expect(d.stage).toBe('歸檔')
  expect(history().every((f,i)=>i===0||f.links?.includes(d.evidence[i-1]))).toBe(true)
  expect(new Set(d.evidence).size).toBe(d.evidence.length)
  expect(local.budget).toBe(initial+1)
},90000)
