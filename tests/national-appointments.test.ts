import {expect,test} from 'vitest'
import {initialize} from '../packages/career/officials/generation.ts'
import {boss,buildPosts,index,regionId} from '../packages/career/officials/regions.ts'
import {careerGuidance,eligibility,evaluate,fitsAim,mayReportEarly,mayRequestEarly,nominees,pick,retireTick} from '../packages/career/officials/appointments.ts'
import {adjudicate,procedure,recordResult,shortlist} from '../packages/career/officials/review.ts'
import {answerOffer,leave,staffStep} from '../packages/career/officials.ts'
import type {Hooks,OfficeWorld,Person,Seat} from '../packages/career/officials/model.ts'
import {intentView,pursueOpening,registerAim} from '../packages/career/directory.ts'
import type {Game} from '../packages/career/life.ts'
import {hooks as societyHooks} from '../packages/career/society.ts'

const hooks:Hooks={event:()=>{},newcomer:()=>{},family:()=>0}
const period=(year:number)=>(year-1979)*24+12

function open(w:OfficeWorld,s:Seat){
  leave(w,w.people[s.person!])
  s.opening!.priority='對口實績'
}
function prepare(w:OfficeWorld,p:Person,duration:number){
  const t=w.t
  Object.assign(p,{goal:'專業深耕',ambition:98,merit:93,skill:89,integrity:89,trust:84,
    entered:t-400,inGrade:t-duration,holdUntil:t-8,retire:t+240,education:'大學',party:true,partyFrom:t-300,training:12})
  p.terms.at(-1)!.from=t-duration
  recordResult(p,t-31,p.field,true,true)
  recordResult(p,t-4,p.field,true,true)
}
function early(year=2016){
  const t=period(year)
  const w=initialize(32,t,undefined,true)
  const group=index(w).byPlace[0]
  const current=group.find(s=>s.grade===2&&!s.party&&s.field==='財政')!
  const p=w.people[current.person!]
  prepare(w,p,52)
  const s=group.find(a=>a.grade===3&&!a.party&&a.field==='財政')!
  open(w,s)
  const approver=index(w).byPlaceGrade[regionId('ah')][7].find(a=>a.field==='組織')!
  const reserved=new Set(w.people.filter(x=>x!==p).map(x=>x.id))
  w.player=p.id
  const report=()=>nominees(w,s,t,hooks,reserved,[],new Map())
  return {w,p,s,t,report,current,approver}
}

test('地區意向涵蓋所屬縣，部門與職缺意向核對機關、席位、出缺日和有效期',()=>{
  const {w,p,s,t}=early()
  const bare=evaluate(w,p,s,t)
  w.aim={key:'local',kind:'地區',place:regionId('ah'),from:t,until:t+12}
  expect(fitsAim(w,s,t)).toBe(true)
  expect(fitsAim(w,s,t-1)||fitsAim(w,s,t+12)).toBe(false)
  w.aim.place=regionId('ah-chuzhou')
  expect(fitsAim(w,s,t)).toBe(true)
  w.aim.place=regionId('fj')
  expect(fitsAim(w,s,t)).toBe(false)
  const central=regionId('central'),units=index(w).byPlace[central]
  w.aim={...w.aim,kind:'部門',place:central,agency:'finance'}
  expect(fitsAim(w,units.find(j=>j.agency==='finance')!,t)).toBe(true)
  expect(fitsAim(w,units.find(j=>j.agency==='education')!,t)).toBe(false)
  w.aim={key:'post',kind:'職位',seat:s.id,since:t,place:s.place,from:t,until:t+24}
  expect(fitsAim(w,s,t)).toBe(true)
  expect(evaluate(w,p,s,t).score).toBeGreaterThan(bare.score)
  s.opening!.since++
  expect(fitsAim(w,s,t+1)).toBe(false)
})

function knownVacancies(w:OfficeWorld,other?:number){
  const circle=other===undefined?[]:[{id:other,times:1,last:w.t}]
  const g={w,circle} as unknown as Game
  const key=(s:Seat)=>'post/'+s.key+'/'+s.opening!.since
  const option=(s:Seat)=>intentView(g).options.find(o=>o.key===key(s))!
  return {g,key,option}
}

test('人脈時段代為登記與手動等效，保留個人意願，撤回後不立即重報同一職缺',()=>{
  const {w,p,s}=early(),{g,key,option}=knownVacancies(w)
  expect(option(s).blocked).toBeUndefined()
  const old=p.seat,grade=p.grade,preference=w.preference
  expect(pursueOpening(g)).toBeUndefined()
  g.pursuits=['爭取升遷']
  registerAim(g,'area/gd')
  expect(pursueOpening(g)).toBeUndefined()
  expect(w.aim?.key).toBe('area/gd')
  registerAim(g,'')
  const receipt=pursueOpening(g)
  expect(receipt?.summary).toContain('爭取升遷')
  const filed=w.aim
  expect(filed?.key).toBe(key(s))
  expect(pursueOpening(g)).toBeUndefined()
  registerAim(g,'')
  expect(pursueOpening(g)).toBeUndefined()
  expect(w.aim).toBeUndefined()
  expect(registerAim(g,key(s))).toBe(receipt?.text.slice('爭取升遷 · '.length))
  expect(w.aim).toEqual(filed)
  expect([p.seat,p.grade,w.preference]).toEqual([old,grade,preference])
  expect(s.person).toBeNull()
})

test('交流委託不越過未公開消息、本地意願、家庭暫緩與交流任期',()=>{
  const t=960,w=initialize(24,t,undefined,true)
  const old=index(w).byPlaceGrade[0][0].find(s=>!s.party&&s.field==='綜合')!
  const [remote,contact]=index(w).byPlaceGrade[1][0].filter(s=>!s.party&&s.field==='綜合')
  const p=w.people[old.person!]
  w.player=p.id
  prepare(w,p,96)
  open(w,remote)
  const {g,key}=knownVacancies(w)
  g.pursuits=['爭取交流']
  expect(pursueOpening(g)).toBeUndefined()
  g.circle=knownVacancies(w,contact.person!).g.circle
  w.preference='留在本地'
  expect(pursueOpening(g)).toBeUndefined()
  w.preference='爭取交流'
  w.deferred={scope:'local',place:old.place,until:t+12}
  expect(pursueOpening(g)).toBeUndefined()
  delete w.deferred
  p.terms.at(-1)!.from=t-65
  expect(pursueOpening(g)).toBeUndefined()
  p.terms.at(-1)!.from=t-67
  expect(pursueOpening(g)?.summary).toContain('爭取交流')
  expect(w.aim?.key).toBe(key(remote))
  expect(p.seat).toBe(old.id)
  // 兩次撤回都應生效，不能在兩個職缺之間反覆代報。
  registerAim(g,'')
  const [another,source]=index(w).byPlaceGrade[2][0].filter(s=>!s.party&&s.field==='綜合')
  open(w,another)
  g.circle.push(...knownVacancies(w,source.person!).g.circle)
  expect(pursueOpening(g)?.summary).toContain('爭取交流')
  expect(w.aim?.key).toBe(key(another))
  registerAim(g,'')
  expect(pursueOpening(g)).toBeUndefined()
  expect(w.aim).toBeUndefined()
})

test('平調騰出的實缺阻止連環平調，仍向有來源的下一級幹部開放提拔',()=>{
  const w=initialize(1979,302,undefined,true),s=w.seats[67],old=w.seats[66]
  const p=w.people[old.person!]
  w.player=p.id
  w.difficulty='標準'
  leave(w,w.people[s.person!])
  s.opening!.viaExchange=true
  w.t=309
  const {g,key,option}=knownVacancies(w)
  expect(s.grade).toBe(p.grade+1)
  expect(option(s).blocked).toBeUndefined()
  registerAim(g,key(s))
  expect(nominees(w,s,w.t,hooks,new Set()).some(r=>r.id===p.id)).toBe(true)
  const lateral=index(w).byPlaceGrade[s.place][s.grade].find(q=>q.person!==null)!
  w.player=lateral.person
  w.aim=undefined
  expect(option(s)).toBeUndefined()
  expect(()=>registerAim(g,key(s))).toThrow()
  expect(nominees(w,s,w.t,hooks,new Set()).some(r=>r.id===w.player)).toBe(false)
})

test('同地科員實缺可知但不得登記，異地平調在季度補員前滿三年仍能提名',()=>{
  const t=960,w=initialize(24,t,undefined,true)
  const [old,local]=index(w).byPlaceGrade[0][0].filter(s=>!s.party&&s.field==='綜合')
  const [remote,contact]=index(w).byPlaceGrade[1][0].filter(s=>!s.party&&s.field==='綜合')
  const p=w.people[old.person!]
  w.player=p.id
  prepare(w,p,96)
  open(w,local)
  open(w,remote)
  const {g,key,option}=knownVacancies(w,contact.person!)
  expect(option(local).blocked).toContain('已在當地')
  expect(()=>registerAim(g,key(local))).toThrow('已在當地')
  p.terms.at(-1)!.from=t-65
  expect(option(remote).blocked).toContain('三年')
  p.terms.at(-1)!.from=t-67
  expect(option(remote).blocked).toBeUndefined()
  registerAim(g,key(remote))
  expect(nominees(w,remote,t,hooks,new Set())).toEqual([])
  w.t=t+5
  expect(nominees(w,remote,w.t,hooks,new Set()).some(row=>row.id===p.id)).toBe(true)
})

test('同地同級職缺依分工及任期判斷，短於登記期才滿任的合法目標仍可爭取',()=>{
  const t=960,w=initialize(24,t,undefined,true)
  const seats=index(w).byPlaceGrade[0][1].filter(s=>!s.party)
  const [old,same]=seats.filter(s=>s.field==='綜合')
  const other=seats.find(s=>s.field==='財政')!
  const p=w.people[old.person!]
  w.player=p.id
  prepare(w,p,96)
  open(w,same)
  open(w,other)
  const {g,key,option}=knownVacancies(w)
  expect(option(same).blocked).toContain('同一分工')
  expect(()=>registerAim(g,key(same))).toThrow('同一分工')
  p.terms.at(-1)!.from=t-60
  expect(option(other).blocked).toContain('任期')
  p.terms.at(-1)!.from=t-61
  expect(option(other).blocked).toBeUndefined()
  registerAim(g,key(other))
  expect(nominees(w,other,t,hooks,new Set()).some(row=>row.id===p.id)).toBe(false)
  w.t=t+11
  expect(nominees(w,other,w.t,hooks,new Set()).some(row=>row.id===p.id)).toBe(true)
})

test.each([0,1])('同地與跨區提拔在提名、議決及交接複核立案，意願清單不透露內部資料，目的地 %i',place=>{
  const t=960,w=initialize(24,t,undefined,true)
  const old=index(w).byPlaceGrade[0][0].find(s=>!s.party&&s.field==='綜合')!
  const other=index(w).byPlaceGrade[place][1].filter(s=>!s.party&&s.field==='綜合')
  const [target,contact]=other,p=w.people[old.person!]
  w.player=p.id
  prepare(w,p,96)
  leave(w,w.people[target.person!])
  const {g,key,option}=knownVacancies(w,contact.person!)
  const before=option(target)
  expect(before.blocked).toBeUndefined()
  g.cases={byPerson:{[p.id]:['a']},active:['a'],files:{a:{filed:t,stage:'調查'}}} as unknown as Game['cases']
  const active={...hooks,underInquiry:societyHooks(g,hooks.event).underInquiry}
  expect(active.underInquiry!(p.id)).toBe(true)
  expect(option(target)).toEqual(before)
  expect(eligibility(w,p.id,target.id,t+2,active)).not.toMatch(/立案|調查|案件/)
  registerAim(g,key(target))
  expect(nominees(w,target,t,active,new Set()).some(row=>row.id===p.id)).toBe(false)
  staffStep(w,t+1,hooks)
  expect(w.offer).toMatchObject({kind:'提拔',seat:target.id})
  answerOffer(w,w.t,'accept',hooks)
  const c=target.opening!.contest!
  expect(adjudicate(w,target,c,active).some(row=>row.id===p.id)).toBe(false)
  staffStep(w,c.decision,hooks)
  expect(c.winner).toBe(p.id)
  staffStep(w,c.start,active)
  expect(old.person).toBe(p.id)
  expect(target.person).toBeNull()
  expect(target.opening!.contest).toBeUndefined()
})

test.each(['履職','黨權'] as const)('普通提拔逐期複核%s，不能以將來復權代替現時資格',scope=>{
  const t=960,w=initialize(24,t,undefined,true)
  const old=index(w).byPlaceGrade[0][0].find(s=>!s.party&&s.field==='綜合')!
  const p=w.people[old.person!],party=scope==='黨權'
  const target=(place:number)=>index(w).byPlaceGrade[place][1].find(s=>party?s.party&&s.field==='組織':!s.party&&s.field==='綜合')!
  const local=target(0),remote=target(1)
  w.player=p.id
  w.difficulty='標準'
  prepare(w,p,96)
  open(w,local)
  const listed=()=>nominees(w,local,t,hooks,new Set()).some(row=>row.id===p.id)
  expect(listed()).toBe(true)
  const ban={scope,from:t,until:t+1,source:'本期停權'}
  for(const from of [t,t+2]){
    p.restrictions=[{...ban,from,until:from+1}]
    expect(listed()).toBe(false)
    expect(eligibility(w,p.id,remote.id,t+2)).toContain('暫緩')
  }
  // 只停黨權不等於行政職也不能履職，其他任用限制另核。
  if(party){
    const civil=index(w).byPlaceGrade[0][1].find(s=>!s.party&&s.field==='綜合')!
    expect(eligibility(w,p.id,civil.id,t+2)).toBe('')
  }
  p.restrictions=[ban]
  staffStep(w,t+1,hooks)
  expect(w.offer).toMatchObject({kind:'提拔',seat:local.id})
  answerOffer(w,w.t,'accept',hooks)
  const c=local.opening!.contest!
  p.restrictions=[{...ban,from:w.t,until:c.start}]
  expect(adjudicate(w,local,c,hooks).some(row=>row.id===p.id)).toBe(false)
  p.restrictions=[ban]
  staffStep(w,c.decision,hooks)
  expect(c.winner).toBe(p.id)
  p.restrictions=[{...ban,from:c.start,until:c.start+1}]
  staffStep(w,c.start,hooks)
  expect(old.person).toBe(p.id)
  expect(local.person).toBeNull()
  expect(local.opening!.contest).toBeUndefined()
})

test.each([true,false])('破格須先有本案批件，議決和交接時仍查實任簽核人，玩家=%s',player=>{
  const {w,p,s,t,report,current,approver}=early()
  if(!player)w.player=null
  expect(eligibility(w,p.id,s.id,t+2)).toContain('年資')
  expect(mayRequestEarly(w,p,s,t)).toBe(true)
  p.restrictions=[{scope:'履職',from:t,until:t+1,source:'本人停職'}]
  expect(mayRequestEarly(w,p,s,t)).toBe(false)
  expect(report()).toEqual([])
  delete p.restrictions
  expect(careerGuidance(w,p,t).hints.some(item=>item.label==='破格考察')).toBe(true)
  const rows=report()
  expect(rows).toHaveLength(1)
  expect(rows[0].exception).toMatchObject({at:t,by:approver.person})
  const c=s.opening!.contest=shortlist(w,s,rows,hooks)
  expect(mayRequestEarly(w,p,s,t)).toBe(false)
  c.answer='accept'
  w.t=c.decision
  expect(adjudicate(w,s,c,hooks)[0].proof).toContain('破格審批已複核')
  expect(eligibility(w,p.id,s.id,c.start)).toBe('')
  c.recusals=[approver.person!]
  expect(adjudicate(w,s,c,hooks)).toEqual([])
  delete c.recusals
  w.t=c.start
  w.people[approver.person!].restrictions=[{scope:'履職',from:c.start,source:'測試停職'}]
  expect(eligibility(w,p.id,s.id,c.start)).toContain('審批人')
  expect(p.seat).toBe(current.id)
  expect(s.person).toBeNull()
})

test.each(['黨權','領導職'] as const)('破格不得用交接日的資格回補核准當期或議決時的%s限制',scope=>{
  const {w,p,s,t,report,current,approver}=early()
  const signer=w.people[approver.person!]
  const ban={scope,from:t-23,until:t+1,source:'核准時停權'}
  signer.restrictions=[ban]
  expect(report()).toEqual([])
  signer.restrictions=[]
  const c=s.opening!.contest=shortlist(w,s,report(),hooks)
  c.answer='accept'
  w.t=c.decision
  expect(adjudicate(w,s,c,hooks).map(row=>row.id)).toContain(p.id)
  signer.restrictions=[ban]
  expect(adjudicate(w,s,c,hooks)).toEqual([])
  signer.restrictions=[{...ban,from:c.decision,until:c.start}]
  expect(adjudicate(w,s,c,hooks)).toEqual([])
  expect(p.seat).toBe(current.id)
  expect(s.person).toBeNull()
})

test.each([true,false])('破格案從徵詢到正式交接，審批人繼續履職=%s',retained=>{
  const {w,p,s,t,report,current,approver}=early()
  const c=s.opening!.contest=shortlist(w,s,report(),hooks)
  w.offer={seat:s.id,kind:'提拔',reason:c.candidates[0].reason,decision:c.decision,start:c.start,candidates:[p.id]}
  answerOffer(w,t,'accept',hooks)
  staffStep(w,c.decision,hooks)
  expect(c.winner).toBe(p.id)
  expect(p.seat).toBe(current.id)
  if(!retained)w.people[approver.person!].restrictions=[{scope:'履職',from:c.start,source:'測試停職'}]
  staffStep(w,c.start,hooks)
  if(retained){
    expect(s.person).toBe(p.id)
    expect(current.opening?.previous).toBe(p.id)
    expect(p.terms.at(-1)).toMatchObject({seat:s.id,from:c.start,reason:'破格提拔',exception:c.candidates[0].exception})
  }else{
    expect(p.seat).toBe(current.id)
    expect(s.person).toBeNull()
    expect(s.opening?.contest).toBeUndefined()
  }
})

test('提前提拔按年代和任內原卷審查，不能取代其他資格、連續破格或兼辦越級',()=>{
  expect(early(1994).report()).toEqual([])
  const {w,p,s,t,report,current}=early()
  const prior=p.results!
  p.results=[[t-6,p.field,true,true],[t-3,p.field,true,true]]
  expect(report()).toEqual([])
  p.results=prior
  p.terms.at(-1)!.exception={by:4,reason:'上次破格',at:p.inGrade-2}
  expect(mayReportEarly(w,p,s.grade,t)).toBe(false)
  delete p.terms.at(-1)!.exception
  p.education='中專'
  p.training=0
  expect(report()).toEqual([])
  p.training=12
  p.discipline=t+3
  expect(report()).toEqual([])
  delete p.discipline
  p.payStep={grade:3,from:t,name:'試算待遇'}
  const higher=index(w).byPlace[0].find(a=>a.grade===4&&!a.party)!
  expect(eligibility(w,p.id,higher.id,t+2)).toContain('職務層次')
  expect(p.grade).toBe(current.grade)
  expect(report()[0].exception).toBeDefined()
  expect(early(2021).report()).toEqual([])
})

function leap(year=2016){
  const {w,p,t,current,approver}=early(year)
  p.inGrade=p.terms.at(-1)!.from=t-84
  w.difficulty='標準'
  p.goal='爭取主政'
  const s=index(w).byPlace[0].find(a=>a.grade===4&&!a.party&&a.chief)!
  open(w,s)
  s.opening!.since=t-8
  const reserved=new Set(w.people.filter(x=>x!==p).map(x=>x.id))
  const report=()=>nominees(w,s,t,hooks,reserved,[],new Map())
  return {w,p,t,s,current,approver,report}
}

test('正式局久缺可在任內主持實績及其他資格齊備後申報越級，不能同時提前',()=>{
  expect(leap(1981).report()).toEqual([])
  const {w,p,t,s,report,approver}=leap()
  expect(careerGuidance(w,p,t).hints.some(item=>item.label==='越級考察')).toBe(true)
  expect(eligibility(w,p.id,s.id,t+2)).toContain('職務層次')
  expect(mayRequestEarly(w,p,s,t)).toBe(true)
  expect(knownVacancies(w).option(s).detail).toContain('申報越級')
  s.opening!.since=t-3
  expect(report()).toEqual([])
  s.opening!.since=t-8
  p.inGrade=t-52
  expect(report()).toEqual([])
  p.inGrade=t-84
  p.education='中專'
  p.training=0
  expect(report()).toEqual([])
  p.training=12
  expect(report()[0].exception?.reason).toContain('核准越級')
  w.people[approver.person!].restrictions=[{scope:'履職',from:t,source:'測試停職'}]
  expect(report()).toEqual([])
})

test.each([true,false])('越級依原職與出缺日限本案核准，複核後實際交接，玩家=%s',player=>{
  const {w,p,t,s,report,current,approver}=leap()
  if(!player)w.player=null
  const c=s.opening!.contest=shortlist(w,s,report(),hooks)
  const grant=c.candidates[0].exception!
  expect(grant).toMatchObject({by:approver.person,at:t,leap:{from:current.id,to:s.id,since:t-8}})
  if(player){
    w.offer={seat:s.id,kind:'提拔',reason:c.candidates[0].reason,decision:c.decision,start:c.start,candidates:[p.id]}
    answerOffer(w,t,'accept',hooks)
  }
  s.opening!.since++
  expect(eligibility(w,p.id,s.id,c.start)).toContain('越級批件')
  s.opening!.since--
  staffStep(w,c.decision,hooks)
  expect(c.winner).toBe(p.id)
  expect(c.candidates[0].proof).toContain('越級審批已複核')
  expect(p.seat).toBe(current.id)
  if(!player)w.people[approver.person!].restrictions=[{scope:'履職',from:c.start,source:'測試停職'}]
  staffStep(w,c.start,hooks)
  if(!player){
    expect(p.seat).toBe(current.id)
    expect(s.person).toBeNull()
    return
  }
  expect(p.terms.at(-1)).toMatchObject({seat:s.id,from:c.start,reason:'破格提拔',exception:grant})
  expect(p.grade).toBe(4)
  expect(p.inGrade).toBe(c.start)
  const lateral=index(w).byGrade[4].find(a=>a.person!==null&&a.id!==s.id)!
  w.t=c.start+24
  leave(w,p,'調任')
  leave(w,w.people[lateral.person!])
  delete lateral.opening
  w.pending=w.pending.filter(id=>id!==lateral.id)
  lateral.person=p.id
  p.seat=lateral.id
  p.terms.push({seat:lateral.id,from:c.start+24,reason:'平調'})
  recordResult(p,c.start+28,p.field,true,true)
  recordResult(p,c.start+50,p.field,true,true)
  expect(mayReportEarly(w,p,5,c.start+52)).toBe(false)
  expect(careerGuidance(w,p,c.start+52).hints.some(h=>h.label==='上次破格')).toBe(true)
  const next=index(w).byGrade[5].find(a=>!a.party&&!a.chief)!
  expect(eligibility(w,p.id,next.id,c.start+72)).toBe('')
  delete p.terms.at(-2)!.exception
  expect(mayReportEarly(w,p,5,c.start+52)).toBe(true)
})

test('中央副部長久缺越級須由中央組織部正職核准，副職不能代簽',()=>{
  const t=period(2008),w=initialize(191,t,undefined,true)
  const central=index(w).byPlace[regionId('central')]
  const current=central.find(s=>s.agency==='finance'&&s.grade===5)!
  const target=central.find(s=>s.agency==='finance'&&s.grade===7)!
  const director=central.find(s=>s.agency==='organization'&&s.grade===8)!
  const p=w.people[current.person!]
  w.player=p.id
  w.difficulty='寬鬆'
  prepare(w,p,60)
  open(w,target)
  target.opening!.since=t-8
  const reserved=new Set(w.people.filter(x=>x!==p).map(x=>x.id))
  const report=()=>nominees(w,target,t,hooks,reserved,[],new Map())
  expect(report()[0].exception).toMatchObject({by:director.person,leap:{from:current.id,to:target.id}})
  w.people[director.person!].discipline=t+12
  expect(report()).toEqual([])
})

test('跨省指定實缺讓合資格者參評，強勁競爭者、本人暫緩和缺額轉手仍可阻止入圍',()=>{
  const w=initialize(88,period(2000),undefined,true),t=w.t
  const old=index(w).byPlace[0].find(a=>a.grade===0&&a.field==='綜合'&&!a.party)!
  const p=w.people[old.person!]
  prepare(w,p,96)
  w.player=p.id
  const target=index(w).byPlace[regionId('gd-guangning')].find(a=>a.grade===1&&!a.party&&a.field==='綜合')!
  open(w,target)
  w.aim={key:'transfer',kind:'職位',seat:target.id,place:target.place,since:t,from:t,until:t+24}
  const rivals=index(w).byPlaceGrade[target.place][0].filter(a=>!a.party).slice(0,4)
  const reserved=new Set(w.people.filter(a=>a!==p&&!rivals.some(r=>r.person===a.id)).map(x=>x.id))
  const list=()=>nominees(w,target,t,hooks,reserved)
  expect(list().some(c=>c.id===p.id)).toBe(true)
  w.deferred={scope:'province',place:old.place,until:t+12}
  expect(list().some(c=>c.id===p.id)).toBe(false)
  delete w.deferred
  for(const a of rivals){
    const other=w.people[a.person!]
    other.field='綜合'
    prepare(w,other,96)
  }
  p.skill=p.trust=p.merit=32
  expect(list()).toHaveLength(3)
  expect(list().some(c=>c.id===p.id)).toBe(false)
  expect(p.seat).toBe(old.id)
})

test('主管意見可影響考察複核，迴避後不計入，原卷實績仍可核實',()=>{
  const {w,p,s,t}=early()
  prepare(w,p,96)
  const manager=boss(w,p.id)!
  const row=evaluate(w,p,s,t)
  const c=s.opening!.contest=shortlist(w,s,[row],hooks)
  c.answer='accept'
  w.t=c.decision
  const measure=()=>adjudicate(w,s,c,{...hooks,speaker:(id,to)=>id===manager.id&&to===p.id?2:0})[0].verified!
  const supported=measure()
  c.recusals=[manager.id]
  expect(measure()).toBeLessThan(supported)
  expect(row.record!.file).toBeGreaterThan(0)
})

test('外省久懸的處級職缺，初篩要保留符合破格條件的候選人，再按接收地送審',()=>{
  const {w,p,t}=early()
  w.player=null
  const dest=regionId('gd-guangning')
  const target=index(w).byPlaceGrade[dest][3].find(a=>a.field==='財政')!
  open(w,target)
  target.opening!.since=t-8
  const others=new Set(w.people.filter(a=>a.id!==p.id).map(a=>a.id))
  const selected=nominees(w,target,t,hooks,others,[],new Map())
  const approver=index(w).byPlaceGrade[regionId('gd')][7].find(a=>a.field==='組織')!
  expect(selected[0].exception?.by).toBe(approver.person)
  expect(nominees(w,target,t,hooks,others)).toEqual(selected)
  w.people[approver.person!].discipline=t+12
  expect(nominees(w,target,t,hooks,others,[],new Map())).toEqual([])
})

test('部委副職久懸可比較地方和本部人選，家庭壓力和硬性資格仍能阻止異地調任',()=>{
  const t=period(2008),w=initialize(191,t,undefined,true)
  const ministry=index(w).byPlace[regionId('central')].filter(s=>s.agency==='finance')
  const s=ministry.find(a=>a.grade===7)!
  const local=w.people[index(w).byPlaceGrade[regionId('ah-chuzhou')][6].find(a=>a.chief&&!a.party)!.person!]
  const inside=w.people[ministry.find(a=>a.grade===6)!.person!]
  open(w,s)
  s.opening!.since=t-12
  for(const p of [local,inside]){
    p.field='財政'
    prepare(w,p,96)
    p.ambition=50
    p.reserve={at:t,grade:p.grade,place:w.seats[p.seat!].place}
  }
  const others=new Set(w.people.filter(a=>a!==local&&a!==inside).map(a=>a.id))
  const shortlist=(pressure:number)=>nominees(w,s,t,{...hooks,family:id=>id===local.id?pressure:0},others,[],new Map()).map(row=>row.id)
  expect(shortlist(0).sort()).toEqual([local.id,inside.id].sort())
  expect(shortlist(90)).toEqual([inside.id])
  inside.training=0
  expect(shortlist(90)).toEqual([])
  expect(s.person).toBeNull()
})

test('高階職位按實任級別考察與預計退休，省級主官、部長及黨務職位程序各異',()=>{
  const t=period(2016)
  const w=initialize(161,t,undefined,true)
  const central=index(w).byPlace[regionId('central')]
  const ministry=central.filter(s=>s.agency==='finance')
  const director=ministry.find(s=>s.grade===6)!,deputy=ministry.find(s=>s.grade===7)!,minister=ministry.find(s=>s.grade===8)!
  const p=w.people[director.person!]
  prepare(w,p,96)
  expect(eligibility(w,p.id,deputy.id,t)).toBe('')
  expect(eligibility(w,p.id,minister.id,t)).toContain('職務層次')
  const q=w.people[deputy.person!]
  prepare(w,q,96)
  expect(eligibility(w,q.id,minister.id,t)).toBe('')
  q.training=0
  expect(eligibility(w,q.id,minister.id,t)).toContain('培訓')
  expect(procedure(minister,t)).toContain('國家主席任命')
  expect(procedure(minister,0)).not.toContain('國家主席任命')
  expect(procedure(deputy,t)).toContain('國務院')
  const province=buildPosts(undefined,true,t).filter(s=>s.place===regionId('ah')&&s.grade===8)
  expect(procedure(province.find(s=>!s.party)!,t)).toContain('省級人大')
  expect(procedure(province.find(s=>s.party)!,t)).toContain('全委會')
  for(const sex of ['女','男'] as const){
    expect(retireTick(0,sex,7,true)).toBe(63*24)
    expect(retireTick(0,sex,8,true)).toBe(65*24)
    expect(retireTick(0,sex,6,true)).toBe(retireTick(0,sex,6))
  }
})

function rotation(){
  const t=period(2016),w=initialize(246,t,undefined,true)
  const current=index(w).byPlaceGrade[regionId('ah')][7].find(a=>!a.party)!
  const p=w.people[current.person!]
  prepare(w,p,256)
  w.player=p.id
  // 這個實缺按原抽樣未開放平調。用同一個缺額對照增加屆前交流的結果。
  const s=index(w).byGrade[7].find(a=>a.place!==current.place&&!a.agency&&!a.party&&
    pick(w.seed,a.id,t,44,5)!==0&&pick(w.seed,p.id,t,a.id+123,100)<65)!
  open(w,s)
  const reserved=new Set(w.people.filter(o=>o!==p).map(o=>o.id))
  const report=(h=hooks)=>nominees(w,s,t,h,reserved,[],new Map())
  const plan={seat:current.id,at:t-2,next:t+10,result:'久任，列入交流考察',rotation:true}
  return {w,t,p,s,current,plan,report}
}

test.each(['accept','refuse'] as const)('屆前考察增加異地同級徵詢，答覆 %s 後依實際任用決定交接',answer=>{
  const {w,t,p,s,current,plan,report}=rotation()
  expect(report()).toEqual([])
  w.renewals={[p.id]:plan}
  const rows=report()
  expect(rows.map(r=>r.id)).toEqual([p.id])
  expect(rows[0].reason).toContain('屆前')
  const c=s.opening!.contest=shortlist(w,s,rows,hooks)
  w.offer={seat:s.id,kind:'平調',reason:rows[0].reason,decision:c.decision,start:c.start,candidates:[p.id]}
  answerOffer(w,t,answer,hooks)
  staffStep(w,c.decision,hooks)
  expect(current.person).toBe(p.id)
  expect(p.terms.at(-1)!.to).toBeUndefined()
  expect(s.person).toBeNull()
  if(answer==='refuse'){
    expect(s.opening?.contest).toBeUndefined()
    return
  }
  expect(c.winner).toBe(p.id)
  staffStep(w,c.start,hooks)
  expect(s.person).toBe(p.id)
  expect(current.opening).toMatchObject({previous:p.id,since:c.start,viaExchange:true})
  expect(p.grade).toBe(current.grade)
  expect(p.terms.at(-1)).toMatchObject({seat:s.id,reason:'平調',from:c.start})
})

test('跨區交流不得避開立案調查，從提名到交接分期複核，近齡和逾期不得趕調',()=>{
  const {w,t,p,s,current,plan,report}=rotation()
  const active={...hooks,underInquiry:(id:number)=>id===p.id}
  w.renewals={[p.id]:plan}
  expect(report(active)).toEqual([])
  w.preference='留在本地'
  expect(report()).toEqual([])
  w.preference='服從安排'
  p.retire=plan.next+20
  expect(report()).toEqual([])
  p.retire=t+240
  plan.next=t+1
  expect(report()).toEqual([])
  plan.next=t+10
  const c=s.opening!.contest=shortlist(w,s,report(),hooks)
  c.answer='accept'
  expect(adjudicate(w,s,c,active)).toEqual([])
  expect(adjudicate(w,s,c,hooks)[0].id).toBe(p.id)
  c.winner=p.id
  w.t=c.decision
  staffStep(w,c.start,active)
  expect(current.person).toBe(p.id)
  expect(s.person).toBeNull()
})

test('自治官員的屆前交流仍看家庭和志願，卸任待職與到齡分開',()=>{
  const {w,t,p,current,plan,report}=rotation()
  w.renewals={[p.id]:plan}
  w.player=null
  expect(report().map(c=>c.id)).toEqual([p.id])
  expect(report({...hooks,family:()=>95})).toEqual([])
  p.goal='安穩任滿'
  expect(report()).toEqual([])
  leave(w,p)
  p.awaitingPost={from:t,former:current.id,source:'換屆',grade:p.grade,restored:false,rotation:true}
  expect(careerGuidance(w,p,t).goal).toBe('已卸任，另查同級實缺及到齡日')
  expect(careerGuidance(w,p,p.retire).goal).toBe('已到齡交接')
})
