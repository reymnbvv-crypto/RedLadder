import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {answerMeeting,appointmentBoard,councilStep,hasMeeting,meetingDecision,openMeeting,planMeetings,recuseNomination} from '../packages/career/council.ts'
import {propose} from '../packages/career/deals.ts'
import {officer} from '../packages/career/events.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {committee,eligibility,holder,index,leave,type Contest,type Hooks,type OfficeWorld,type Seat} from '../packages/career/officials.ts'
import {recordResult} from '../packages/career/officials/review.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {home,me} from '../packages/career/society.ts'
import {baseline,measure} from '../tools/career/sample/metrics.ts'
import {play,type Move,type Plan} from '../tools/career/sample/policy.ts'

const quiet:Hooks={family:()=>0,event:()=>{},newcomer:()=>{}}
function open(w:OfficeWorld,s:Seat,person:number){
  if(!s.opening)leave(w,w.people[s.person!])
  const c:Contest={since:w.t,decision:w.t+1,start:w.t+2,procedure:'班子議決',priority:'任職經歷',
    candidates:[{id:person,score:20,reason:'同職歷練',sponsor:null}]}
  s.opening!.contest=c
  openMeeting(w,s,c,quiet)
  return c
}

test('中央組織部列席他部門同批補缺，親議主官與本部門要職，其他議案仍可逐案調回',()=>{
  const w=initialize(4,709,undefined,true)
  w.t++
  const role=(agency:string,grade:number)=>w.seats.find(s=>s.agency===agency&&s.grade===grade)!
  w.player=role('organization',8).person!
  const rows=[8,7,6,5,4].map(grade=>role('industry',grade))
  const chosen=new Set<number>()
  function nominate(s:Seat){
    const source=index(w).byGrade[s.grade].find(v=>!v.agency&&v.person!==null&&!chosen.has(v.person)&&
      holder(w,v,false)&&!eligibility(w,v.person,s.id,w.t+2))!
    chosen.add(source.person!)
    return open(w,s,source.person!)
  }
  const items=rows.map(nominate)
  expect(rows.every(s=>appointmentBoard(w,s).some(p=>p.id===w.player))).toBe(true)
  expect(items.map(c=>c.consult?.stage)).toEqual(['會前',undefined,undefined,undefined,undefined])
  const own=role('organization',6)
  expect(nominate(own).consult?.stage).toBe('會前')
  planMeetings(w,'逐案親議',quiet)
  expect(items.every(c=>c.consult?.stage==='會前')).toBe(true)
  planMeetings(w,'委託日常',quiet)
  expect(items.every(c=>c.consult?.stage==='會前')).toBe(true)
  expect(meetingDecision(w,0,quiet)?.options[0].id).toBe('meeting-auto')
  answerMeeting(w,'meeting-auto',quiet,[])
  expect(items[0].consult?.stage).toBe('已議')
  expect(items.slice(1).every(c=>c.consult?.stage==='會前')).toBe(true)
  expect(w.council?.mode).toBe('委託日常')
})

let saved:string
beforeAll(()=>{
  const g=start({...defaults,party:true,year:1979}),{w}=g,arrangement=home(g).arrangement
  w.t=2
  w.player=committee(w,0).find(p=>w.seats[p.seat!].chief&&w.seats[p.seat!].party)!.id
  home(g).arrangement=arrangement
  g.inspectionCareer=undefined
  g.kin.people=[]
  g.agenda=[]
  w.pending=[]
  w.offer=null
  me(g).links=[]
  const seat=index(w).byPlaceGrade[0][1].find(s=>!s.party&&s.field!=='綜合'&&holder(w,s,false))!
  const candidate=index(w).byGrade[1].find(s=>s.place!==0&&holder(w,s,false)&&!eligibility(w,s.person!,seat.id,w.t+2))!
  const c=open(w,seat,candidate.person!)
  expect(c.consult).toBeUndefined()
  saved=JSON.stringify(g)
},90_000)
function ordinary(){
  const g:Game=JSON.parse(saved),w=g.w,s=w.seats[w.pending[0]],c=s.opening!.contest!
  return {g,w,s,c,id:c.candidates[0].id,person:me(g)}
}
test('個人往來、具名推薦、有約在先及實際分歧仍須答覆，迴避優先',()=>{
  for(const why of ['往來','推薦','承諾','分歧']){
    const {w,s,c,id,person}=ordinary()
    if(why==='往來')person.links.push([w.t-1,'指導',id])
    if(why==='推薦')w.people[id].recommend={by:person.id,at:w.t}
    if(why==='承諾'){
      const peer=committee(w,s.place).find(p=>p!==person)!
      w.council!.promises.push({by:person.id,peer:peer.id,seat:s.id,name:id,place:s.place,from:w.t-1,until:w.t+47})
      planMeetings(w,'委託日常',quiet)
    }
    if(why==='分歧'){
      const other=index(w).byGrade[1].find(a=>a.person!==null&&a.person!==id&&a.place!==s.place)!
      c.candidates.push({id:other.person!,score:2000,reason:'另一人選',sponsor:null})
      planMeetings(w,'委託日常',quiet)
    }
    openMeeting(w,s,c,quiet)
    expect(c.consult?.stage,why).toBe('會前')
    recuseNomination(w,person.id,s.id,c.since)
    expect(hasMeeting(w)).toBe(false)
  }
  const {w,s,c,id,person}=ordinary()
  person.links.push([w.t-49,'指導',id])
  s.opening!.agent=person.id // 登記錯配，現任縣級主官不能代理基層副職
  openMeeting(w,s,c,quiet)
  expect(c.consult).toBeUndefined()
  person.links.push([w.t,'指導',id])
  planMeetings(w,'委託日常',quiet)
  expect(c.consult).toBeUndefined()
  w.spouse=id
  planMeetings(w,'重點親議',quiet)
  expect(c.consult).toBeUndefined()
})

test('縣級班子分辨對口正職與副職，換到皖閩對照局保留舊要職規則',()=>{
  const {w,id,person}=ordinary(),role=w.seats[person.seat!]
  const find=(grade:number,same:boolean)=>index(w).byPlaceGrade[0][grade].find(s=>
    !!s.party===!!role.party&&(s.field===role.field)===same&&holder(w,s,false))!
  const post=find(2,true),deputy=find(1,true),other=find(2,false)
  expect(open(w,post,id).consult?.stage).toBe('會前')
  expect(open(w,deputy,id).consult).toBeUndefined()
  const elsewhere=open(w,other,id)
  expect(elsewhere.consult).toBeUndefined()
  w.national=false
  openMeeting(w,other,elsewhere,quiet)
  expect(elsewhere.consult?.stage).toBe('會前')
})

function invitation(g:Game,seat:Seat){
  const actor=me(g).id,target=targets(g,actor).find(t=>t.seat===seat.id)!
  const deal=propose(g,{actor,target,place:target.place,started:'對方接洽',form:'承諾',
    cents:0,demand:'事成酬謝',benefit:officer(actor)})!
  expect(deal).toBeDefined()
  return deal
}
test('名單先成、本人再答應企業請託，只將該席升為重點，不代投、不等同已簽辦',()=>{
  const {g,w,s,c,id}=ordinary(),d=invitation(g,s)
  expect(c.consult).toBeUndefined()
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  expect(c.consult).toMatchObject({stage:'會前',member:w.player})
  expect(c.consult?.vote).toBeUndefined()
  expect(c.winner).toBeUndefined()
  expect(pending(g)?.options.find(o=>o.id==='meeting-name-'+id)?.detail).toContain('企業請託人選')
  expect(d.intervention).toBeUndefined()
  step(g,{type:'choose',id:'meeting-auto'})
  expect(c.consult?.method).toBe('授權')
  expect(d.intervention).toBeUndefined()
  expect(hasMeeting(w)).toBe(false)
  expect(g.orders.人事).toBe('重點親議')
})

test('先進入協調或已表態再接到請託，不撤銷、不重開，也不越過迴避或委託',()=>{
  for(const mode of ['協調','已議','迴避','委託日常']){
    const {g,w,s,c,id,person}=ordinary()
    if(mode==='協調'||mode==='已議'){
      openMeeting(w,s,c,quiet,true)
      answerMeeting(w,mode==='協調'?'meeting-name-'+id:'meeting-auto',quiet,[])
    }else if(mode==='委託日常')step(g,{type:'order',area:'人事',mode:'委託日常'})
    const d=invitation(g,s),prior=structuredClone(c.consult)
    const answer=mode==='迴避'?'report':'yes'
    step(g,{type:'choose',id:'contact-'+d.id+'-'+answer})
    expect(c.consult).toEqual(prior)
    if(mode==='迴避'){
      expect(c.recusals).toContain(person.id)
      openMeeting(w,s,c,quiet,true)
      expect(c.consult).toBeUndefined()
    }else expect(d.agreed).toBeDefined()
  }
})

test('送達請託至成約之間的迴避、親屬與失權均阻擋議案。過期名單不綁到再議',()=>{
  for(const reason of ['迴避','配偶','黨權受限','再議']){
    const {g,w,s,c,id,person}=ordinary()
    const d=invitation(g,s)
    if(reason==='迴避')recuseNomination(w,person.id,s.id,c.since)
    if(reason==='配偶')w.spouse=id
    if(reason==='黨權受限')person.restrictions=[{scope:'黨權',from:w.t,source:'暫停表決權'}]
    const accept='contact-'+d.id+'-yes'
    if(reason==='再議'){
      w.t++
      const next=open(w,s,id)
      expect(next.since).not.toBe(c.since)
      expect(pending(g)?.options.some(o=>o.id===accept)).toBe(false)
      expect(()=>step(g,{type:'choose',id:accept})).toThrow()
      expect(next.consult).toBeUndefined()
    }else{
      step(g,{type:'choose',id:accept})
      expect(d.agreed,reason).toBeDefined()
      expect(c.consult,reason).toBeUndefined()
    }
    expect(hasMeeting(w)).toBe(false)
    expect(d.intervention).toBeUndefined()
  }
})

test('同一職缺退回重議只算一件，每輪手動回執分開。日後同席重新出缺算新案',()=>{
  const {g,w,s,c,id}=ordinary(),prior=baseline(g),trail:Move[]=[]
  const plan:Plan={year:1979,seed:defaults.seed,difficulty:'標準',route:'消極任職',orders:'重點親議',years:0}
  openMeeting(w,s,c,quiet,true)
  play(g,plan,trail)
  w.t+=3
  openMeeting(w,s,open(w,s,id),quiet,true)
  play(g,plan,trail)
  w.t+=3
  s.opening!.since=w.t
  openMeeting(w,s,open(w,s,id),quiet,true)
  play(g,plan,trail)
  expect(trail.map(m=>m.action)).toEqual(Array(3).fill({type:'choose',id:'meeting-auto'}))
  expect(new Set(trail.map(m=>m.manualReceipt)).size).toBe(3)
  expect(trail[0].matter).toBe(trail[1].matter)
  expect(trail[2].matter).not.toBe(trail[1].matter)
  expect(measure(plan,g,0,prior,trail).player!.crew.years[0]).toMatchObject({
    stops:3,choices:3,manual:3,major:3,council:2,matters:2,delegated:0})
})

test('任用一年回訪只問當任經手。前職舊案本年驗收仍記本人，不替新提名人加分',()=>{
  for(const outcome of [undefined,false,true]){
    const w=initialize(4,709,undefined,true)
    const s=w.seats.find(s=>s.agency==='industry'&&s.grade===5&&s.person!==null)!
    const p=w.people[s.person!],by=w.people[w.seats.find(s=>s.agency==='organization'&&s.grade===8)!.person!]
    planMeetings(w,'重點親議',quiet)
    const from=w.t-24
    p.terms.at(-1)!.from=from
    p.inGrade=from-36
    by.trust=60
    w.council!.follow.push({id:p.id,by:by.id,seat:s.id,from,due:w.t})
    recordResult(p,from+12,s.field,true,true,undefined,from-1)
    if(outcome!==undefined)recordResult(p,w.t,s.field,outcome,true,undefined,from)
    councilStep(w,quiet,new Set())
    expect(by.trust).toBe(outcome===undefined?60:outcome?61:58)
    expect(p.results![0][5]).toBe(from-1)
    expect(w.council!.follow).toEqual([])
    councilStep(w,quiet,new Set())
    expect(by.trust).toBe(outcome===undefined?60:outcome?61:58)
  }
})
