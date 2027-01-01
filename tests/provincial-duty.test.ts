import {expect,test} from 'vitest'
import {beforeAdvance,knownOriginal,newBook,officer,tenure} from '../packages/career/events.ts'
import {newFinance} from '../packages/career/finance.ts'
import {answerWork,workAction,workDecision,workStep} from '../packages/career/leadership.ts'
import {followProject,followingProject,projectDecision,recallDecision,resolve,reviewProjects,scheduleEvents,type Game} from '../packages/career/life.ts'
import {holder,index,leave,regions} from '../packages/career/officials.ts'
import {careerGuidance} from '../packages/career/officials/appointments.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {canDirect,topicOf} from '../packages/career/works.ts'

// 只切換至名冊上的實任者。兩個接收席也保留實際任期，借掛職不改任命。
const world=initialize(25,960,undefined,true)
function fixture(party=false){
  const w=structuredClone(world)
  const seat=index(w).byPlace[0].find(s=>party?s.chief&&s.party:s.grade===2&&!s.party&&s.field==='農業')!
  w.player=seat.person!
  const p=w.people[w.player]
  const locals=regions.map(()=>({budget:48,service:48,support:48,safety:48,stability:48,debt:48,economy:48,work:48}))
  const g={w,locals,joined:0,visits:[],circle:[],log:[],projects:[],works:[],agenda:[],families:[],energy:85,book:newBook(),
    start:{year:1979},nextWork:0,documents:0,insight:1,partyReview:99999,orders:{施政:'逐案親議'}} as unknown as Game
  const recuse=()=>{
    w.businessPlans=[{seat:seat.id,mode:'調整分工',start:p.terms.at(-1)!.from,tour:false,source:'財政迴避',
      duties:[{firm:'firm:1',places:[seat.place],fields:['財政']}]}]
  }
  return {w,p,g,recuse}
}
function trip(kind:'借調'|'掛職',major=false){
  const {w,p,g}=fixture()
  if(major)prepareMajor(g)
  const place=kind==='掛職'?10:1
  const post=index(w).byPlace[place].find(s=>s.grade===3&&!s.party)!
  p.assignment={seat:post.id,place,from:w.t-1,until:w.t+(kind==='掛職'?24:12),kind}
  return {w,p,g,place,post,host:w.people[post.person!]}
}
function rejected(g:Game){
  const d=g.agenda[0]
  expect(projectDecision(g,d).options.map(o=>o.id)).toEqual(['notice-expired-work-'+d.topic!.split('.')[1]])
  expect(()=>resolve(g,d.options[0].id)).toThrow('迴避')
  expect(g.projects).toHaveLength(0)
  expect(g.locals.every(c=>c.budget===48)).toBe(true)
  expect(g.energy).toBe(85)
  expect(g.book.signals).toEqual([])
}

test('黨權受限不以黨職立卷，解除再派案，送達後又受限則交回。一般行政職仍可經辦',()=>{
  const {w,p,g}=fixture(true)
  p.restrictions=[{scope:'黨權',from:w.t,until:w.t+1,source:'暫停黨權'}]
  scheduleEvents(g)
  expect(g.agenda).toHaveLength(0)
  expect(g.insight).toBe(1)
  w.t++
  scheduleEvents(g)
  expect(g.agenda[0].assigned).toEqual(tenure(w,p))
  p.restrictions[0].until=w.t+1
  rejected(g)
  const civil=fixture()
  civil.p.restrictions=[{scope:'黨權',from:civil.w.t,source:'暫停黨權'}]
  scheduleEvents(civil.g)
  resolve(civil.g,civil.g.agenda[0].options[0].id)
  expect(civil.g.projects).toHaveLength(1)
})

test('農業職務另有財政迴避時也不得動支，立卷後迴避仍須本人答覆',()=>{
  const before=fixture()
  before.recuse()
  scheduleEvents(before.g)
  expect(before.g.agenda).toHaveLength(0)
  const sent=fixture()
  scheduleEvents(sent.g)
  sent.recuse()
  rejected(sent.g)
  const {g,p,w,recuse}=fixture()
  scheduleEvents(g)
  resolve(g,g.agenda[0].options[0].id)
  g.agenda.shift()
  const v=g.projects[0]
  v.capacity=0
  w.t=v.due
  reviewProjects(g)
  expect(g.agenda[0].options.some(o=>o.id==='field')).toBe(true)
  recuse()
  expect(recallDecision(g,g.agenda[0]).options.map(o=>o.id)).toEqual(['correct','file-receipt'])
  expect(()=>resolve(g,'field')).toThrow('現任')
  expect(beforeAdvance(g,p.id)?.kind).toBe('原經手人說明')
  resolve(g,'file-receipt')
  expect(beforeAdvance(g,p.id)).toBeUndefined()
})

test.each(['借調','掛職'] as const)('%s只協辦，接收單位實任者具名核閱，回任後仍按原卷追查',kind=>{
  const {g,w,p,host,place,post}=trip(kind)
  scheduleEvents(g)
  const d=projectDecision(g,g.agenda[0])
  expect(d.facts.find(f=>f.key==='approval')?.value).toContain(host.name)
  resolve(g,d.options[0].id)
  g.agenda.shift()
  const v=g.projects[0],key='portfolio/'+p.id+'/000001'
  expect(v).toMatchObject({host:post.id,supervisor:host.id,owner:p.id,lead:false})
  expect(g.locals[place].budget).toBeLessThan(48)
  expect(g.locals[0].budget).toBe(48)
  expect(g.book.facts[key].office).toEqual(tenure(w,p))
  expect(g.book.facts[key+'/approval']).toMatchObject({office:tenure(w,host),subject:host.id,links:[key]})
  for(const id of [p.id,host.id])expect(knownOriginal(g,officer(id),key+'/approval')?.how).toBe('親歷')
  p.tours.push(p.assignment!)
  delete p.assignment
  w.t=v.due
  v.capacity=0
  reviewProjects(g)
  expect(g.book.facts[key+'/review'].links).toEqual([key,key+'/approval'])
  expect(g.agenda[0].options.map(o=>o.id)).toEqual(['correct','file-receipt'])
  resolve(g,'correct')
  expect(beforeAdvance(g,p.id)).toBeUndefined()
})

test('帶教席缺人不改請其他上級代簽，核閱人停職或同席另起任期也要退件',()=>{
  const vacant=trip('借調')
  vacant.post.person=null
  scheduleEvents(vacant.g)
  expect(vacant.g.agenda).toHaveLength(0)
  const {g,host,w,post}=trip('掛職')
  scheduleEvents(g)
  host.restrictions=[{scope:'履職',from:w.t,source:'停職'}]
  rejected(g)
  delete host.restrictions
  host.terms.at(-1)!.to=w.t
  host.terms.push({seat:post.id,from:w.t,reason:'續任'})
  rejected(g)
})

// 以兩份實際立卷開啟重大卷宗。只推進這些卷宗和收文資格，不模擬其他人事。
function prepareMajor(g:Game){
  g.finance=newFinance()
  g.orders.施政='委託日常'
  for(let i=0;i<2;i++){
    if(i)g.w.t=g.nextWork
    scheduleEvents(g)
    while(g.agenda.length){
      const entry=g.agenda[0]
      resolve(g,entry.options[0].id)
      g.agenda.shift()
    }
  }
  expect(g.projects).toHaveLength(2)
  g.locals[0].work=8
  g.locals[0].budget=60
}
const legal=(g:Game)=>workDecision(g,g.agenda[0]).options.filter(o=>!o.disabled).map(o=>o.id)
function rejectMajor(g:Game){
  const before=JSON.stringify([g.energy,g.locals,g.works,g.book])
  expect(legal(g)).toEqual(['return-file'])
  expect(()=>answerWork(g,g.agenda[0].options[0].id)).toThrow()
  answerWork(g,'return-file')
  g.agenda.shift()
  expect(JSON.stringify([g.energy,g.locals,g.works,g.book])).toBe(before)
}
test('重大工程送達後暫停黨權、同席新任期或財政移交，舊件只能交回',()=>{
  const {g,p,w}=fixture(true)
  prepareMajor(g)
  workStep(g,0)
  expect(g.agenda[0].kind).toBe('重大卷宗')
  p.restrictions=[{scope:'黨權',from:w.t,source:'暫停黨權'}]
  rejectMajor(g)
  workStep(g,0)
  expect(g.agenda).toHaveLength(0)
  delete p.restrictions
  workStep(g,0)
  p.terms.at(-1)!.to=w.t
  p.terms.push({seat:p.seat!,from:w.t,reason:'新任期'})
  rejectMajor(g)
  const other=fixture()
  prepareMajor(other.g)
  workStep(other.g,0)
  expect(legal(other.g)[0]).toMatch(/^major-4-/)
  other.recuse()
  rejectMajor(other.g)
  workStep(other.g,0)
  expect(other.g.agenda).toHaveLength(0)
})

test('帶教人停權或代理不能沿用交流人的工程來文。補實後另行送議，留存協辦與核簽',()=>{
  const {g,w,post,p,place,host}=trip('掛職',true)
  workStep(g,0)
  host.restrictions=[{scope:'履職',from:w.t,source:'停職'}]
  rejectMajor(g)
  leave(w,host)
  post.opening!.agent=index(w).byPlace[place].find(s=>s.grade===2&&!s.party)!.person
  expect(holder(w,post)).toBeDefined()
  expect(holder(w,post,false)).toBeUndefined()
  workStep(g,place)
  expect(g.agenda).toHaveLength(0)
  w.t++
  const replacement=index(w).byPlace[place].find(s=>s.grade===post.grade&&!s.party&&s.person!==null)!
  const next=w.people[replacement.person!]
  leave(w,next,'調任')
  next.seat=post.id
  next.terms.push({seat:post.id,from:w.t,reason:'接任',predecessor:host.id})
  post.person=next.id
  delete post.opening
  w.pending=w.pending.filter(i=>i!==post.id)
  workStep(g,place)
  const pending=g.agenda[0]
  expect(pending.approval).toEqual(tenure(w,next))
  answerWork(g,legal(g)[0])
  g.agenda.shift()
  const v=g.works[0],fact=g.book.facts['work-0/proposal/approval']
  expect(v.author).toBe(next.id)
  expect(canDirect(g,v,p)).toBe(false)
  expect(fact.office).toEqual(tenure(w,next))
  expect(g.book.facts[fact.links![0]].office).toEqual(tenure(w,p))
  w.t++
  v.warned=w.t
  workStep(g,place)
  expect(g.agenda[0].kind).toBe('中期查驗')
  expect(legal(g)).toContain('rectify-0')
  const renewed=structuredClone(g),lead=renewed.w.people[v.manager]
  expect(lead.id).not.toBe(next.id)
  expect(renewed.agenda[0].approval).toEqual(tenure(w,lead))
  lead.terms.at(-1)!.to=w.t
  lead.terms.push({seat:lead.seat!,from:w.t,reason:'同席新任期'})
  rejectMajor(renewed)
  next.restrictions=[{scope:'履職',from:w.t,source:'停職'}]
  rejectMajor(g)
})

test('主題與財政分開。隱瞞者仍可簽辦，另交財政後保留技術覆驗與照舊原件',()=>{
  const {g,p,w,recuse}=fixture()
  prepareMajor(g)
  recuse()
  w.businessPlans![0].mode='隱瞞'
  workStep(g,0)
  answerWork(g,legal(g)[0])
  g.agenda.shift()
  const v=g.works[0]
  expect(topicOf(v).field).toBe('農業')
  expect(v.manager).toBe(p.id)
  w.t++
  v.warned=w.t
  workStep(g,0)
  expect(legal(g)).toContain('rectify-0')
  w.businessPlans![0].mode='調整分工'
  const funds=g.locals[0].budget
  expect(canDirect(g,v,p)).toBe(true)
  expect(legal(g)).toContain('technical-0')
  expect(legal(g)).not.toContain('rectify-0')
  expect(()=>answerWork(g,'rectify-0')).toThrow()
  answerWork(g,'retain-0')
  expect(v.handled).toMatchObject({person:p.id,omitted:true})
  expect(g.locals[0].budget).toBe(funds)
})

test('黨職工程受限後不能藉查核或舊警報代辦。下期由能履職的現任接辦',()=>{
  const {g,p,w}=fixture(true)
  prepareMajor(g)
  workStep(g,0)
  answerWork(g,legal(g)[0])
  g.agenda.shift()
  const v=g.works[0]
  w.t++
  v.warned=w.t
  workStep(g,0)
  expect(legal(g)).toContain('consult-0')
  p.restrictions=[{scope:'黨權',from:w.t,source:'暫停黨權'}]
  rejectMajor(g)
  for(const mode of ['inspect','direct','assign'] as const)
    expect(()=>workAction(g,{type:'works',id:v.id,mode},false)).toThrow()
  w.t++
  workStep(g,0)
  expect(v.manager).not.toBe(p.id)
  expect(canDirect(g,v,w.people[v.manager])).toBe(true)
  expect(v.author).toBe(p.id)
})

test('首簽負責，主持另查原任三期跟辦。題目、原簽、回查結果與地方成效相同',()=>{
  const check=(periods:number)=>{
    const {g,w,p}=fixture()
    scheduleEvents(g)
    resolve(g,g.agenda[0].options[0].id)
    g.agenda.shift()
    const v=g.projects[0],key='portfolio/'+p.id+'/000001'
    expect(v.followed).toBe(0)
    for(let i=0;i<periods;i++){
      followProject(g);followProject(g)
      expect(v.followed).toBe(Math.min(3,i+1))
      w.t++
    }
    v.capacity=100
    w.t=v.due
    reviewProjects(g)
    expect(v.result).toBe('達標')
    expect(followingProject(g)).toBeUndefined()
    const file=g.book.facts[key+'/review']
    expect(file.links).toContain(key)
    expect(file.text).toContain('跟辦 '+Math.min(3,periods)+'／3')
    return {lead:p.results!.at(-1)![3],merit:p.merit,origin:g.book.facts[key],local:g.locals[v.place]}
  }
  const signed=check(0),early=check(2),actual=check(4)
  expect(signed.lead).toBe(false)
  expect(early).toEqual(signed)
  expect(actual.lead).toBe(true)
  expect(actual.merit).toBeGreaterThan(signed.merit)
  expect(actual.origin).toEqual(signed.origin)
  expect(actual.local).toEqual(signed.local)
})

test('移交財政分工後不再補記主持，回到原席新任期也不能補記',()=>{
  const {g,w,p,recuse}=fixture()
  scheduleEvents(g)
  resolve(g,g.agenda[0].options[0].id)
  const v=g.projects[0]
  followProject(g);w.t++
  expect(followingProject(g)).toBe(v)
  recuse()
  followProject(g);w.t++
  expect(v.followed).toBe(1)
  delete w.businessPlans
  p.terms.at(-1)!.to=w.t
  p.terms.push({seat:p.seat!,from:w.t,reason:'回任'})
  expect(followingProject(g)).toBeUndefined()
  followProject(g)
  expect(v.followed).toBe(1)
})

test.each([2,3])('第 2 級原任主持三期，調至第 %i 級後驗收。按實際經手級別查考，保留原卷與達標日',grade=>{
  const {g,p,w}=fixture()
  w.difficulty='標準'
  scheduleEvents(g)
  resolve(g,g.agenda[0].options[0].id)
  g.agenda.shift()
  const v=g.projects[0],key='portfolio/'+p.id+'/000001'
  for(let i=0;i<3;i++){followProject(g);w.t++}
  expect(v.followed).toBe(3)
  const post=index(w).byPlace[1].find(s=>s.grade===grade&&!s.party&&s.person!==null)!
  leave(w,w.people[post.person!],'調任')
  leave(w,p,'調任')
  p.seat=post.id;post.person=p.id
  delete post.opening
  w.pending=w.pending.filter(id=>id!==post.id)
  if(grade>p.grade)p.inGrade=w.t
  p.grade=grade
  p.terms.push({seat:post.id,from:w.t,reason:grade===2?'平調':'提拔'})
  w.t=v.due
  v.capacity=100
  reviewProjects(g)
  expect(g.book.facts[key+'/review'].links).toContain(key)
  expect(v.result).toBe('達標')
  const row=p.results!.at(-1)!
  expect(row[0]).toBe(v.due)
  expect(row[3]).toBe(true)
  expect(p.achievements!.at(-1)![0]).toBe(v.due)
  expect(row[5]).toBe(v.lastWork)
  expect(row[5]).toBeLessThan(p.terms.at(-1)!.from)
  expect(careerGuidance(w,p,w.t).hints.some(h=>h.label==='本級考察')).toBe(grade===3)
})
