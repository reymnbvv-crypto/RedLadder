import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {pending,start,step,parseAction} from '../packages/career/game.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {governanceView,governanceStep,provinceEvidence,provinceAction,resolveAllocation} from '../packages/career/governance.ts'
import type {Game} from '../packages/career/life.ts'
import {committee,holder,index,regionId,type Person,type Seat} from '../packages/career/officials.ts'
import {home,me} from '../packages/career/society.ts'
import {policyView,proposePolicy} from '../packages/career/policy.ts'
import {initInspectionCareer,inspectionPost} from '../packages/career/inspectionCareer.ts'
import {officer,record} from '../packages/career/events.ts'

const area=regionId('ah')
let base:string
beforeAll(()=>{base=JSON.stringify(start({...defaults,party:true,seed:1}))},90000)
const load=():Game=>JSON.parse(base)
const play=(g:Game,key:string)=>step(g,parseAction({type:'province',key}))
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const project=(g:Game)=>g.province!.projects[0]
function serve(g:Game,s:Seat){
  const p=holder(g.w,s,false)!
  // 受控職權對照，沿用正常開局的本人家計和親屬帳，讓同一次操作仍經過結算。
  g.families[p.id]=structuredClone(home(g))
  g.w.player=p.id
  g.w.offer=null
  g.agenda=[]
  g.w.spouse=undefined
  g.energy=80
  return p
}
function atProvince(){
  const g=load()
  const seats=index(g.w).byPlace[area]
  const head=seats.find(s=>s.grade===8&&!s.party&&s.person!==null)!
  serve(g,head)
  expect(committee(g.w,area).length).toBeGreaterThanOrEqual(3)
  return g
}
function open(topic='levee'){
  const g=atProvince()
  const action=governanceView(g).annual.find(o=>o.id.endsWith('/'+topic))!
  play(g,action.id)
  expect(governanceView(g).annual).toHaveLength(0)
  expect(()=>play(g,action.id)).toThrow()
  play(g,governanceView(g).projects[0].id)
  expect(pending(g)?.kind).toBe('省級財力會商')
  expect(g.visits).toHaveLength(2)
  expect(project(g).requests).toHaveLength(2)
  return g
}
test('一般幹部可查地區條件，省直協辦不能取用省級財力，分管人按領域議事',()=>{
  const g=load()
  expect(governanceView(g).profile[1].value).toContain('城鎮化')
  expect(governanceView(g).annual).toEqual([])
  expect(()=>play(g,'plan/1-0/1979/levee')).toThrow()
  const seats=index(g.w).byPlace[area]
  serve(g,seats.find(s=>!s.party&&s.grade===6&&s.person!==null)!)
  expect(governanceView(g).role).toContain('省直協辦')
  expect(governanceView(g).projects).toEqual([])
  expect(committee(g.w,area)).not.toContain(me(g))
  serve(g,seats.find(s=>s.party&&s.grade===7&&s.field==='組織'&&s.person!==null)!)
  const v=governanceView(g)
  expect(v.annual.some(o=>o.id.endsWith('/cadres'))).toBe(true)
  expect(v.annual.some(o=>o.id.endsWith('/levee'))).toBe(false)
  expect(policyView(g).role).toBe('省委分管工作')
})
test('兩地申請同筆財力，會商先看兩邊條件。核撥、知情與工作信任按受領人發生一次，保留或退回不動款',()=>{
  const g=open(),paused=structuredClone(g),shared=structuredClone(g)
  const [a,b]=project(g).requests,old=structuredClone(g.locals),cash=home(g).cash
  const before=g.network?.ties[b.applicant]?.work
  choose(g,'grant-0-first')
  const o=project(g)
  expect(o.state).toBe('執行')
  expect(o.votes.filter(v=>v.yes).length).toBeGreaterThan(o.votes.length/2)
  expect(o.cost).toBeGreaterThan(0)
  expect(o.cost).toBeLessThanOrEqual(6)
  expect(g.locals[area].budget).toBe(old[area].budget-o.cost)
  expect(g.locals[a.place].budget).toBe(old[a.place].budget+o.cost)
  expect(g.locals[b.place].budget).toBe(old[b.place].budget)
  expect(g.network!.ties[a.applicant].work).toBeGreaterThan(0)
  expect(g.network?.ties[b.applicant]?.work).toBe(before)
  const receipt=o.evidence.at(-1)!
  expect(g.book.heard[officer(a.applicant)]?.[receipt]).toBeDefined()
  expect(g.book.heard[officer(b.applicant)]?.[receipt]).toBeUndefined()
  expect(g.network?.help[me(g).id]?.[a.applicant]).toBeUndefined()
  expect(home(g).cash).toBe(cash)
  expect(()=>choose(g,'grant-0-first')).toThrow()
  expect(g.locals[area].budget).toBe(old[area].budget-o.cost)
  choose(paused,'grant-0-hold')
  expect(paused.locals).toEqual(old)
  expect(project(paused).state).toBe('保留')
  choose(shared,'grant-0-share')
  const both=project(shared).requests
  expect(both.every(r=>r.grant>0)).toBe(true)
  expect(both[0].grant+both[1].grant).toBe(project(shared).cost)
  expect(governanceView(g).projects).toEqual([])
})
function replace(g:Game,former:Person){
  const w=g.w,s=w.seats[former.seat!]
  const deputy=committee(w,s.place).find(q=>q.id!==former.id&&q.grade===7)!
  const old=w.seats[deputy.seat!]
  former.terms.at(-1)!.to=w.t
  deputy.terms.at(-1)!.to=w.t
  former.seat=old.id;old.person=former.id;former.grade=old.grade
  former.terms.push({seat:old.id,from:w.t,reason:'調任'})
  deputy.seat=s.id;s.person=deputy.id;deputy.grade=s.grade
  deputy.terms.push({seat:s.id,from:w.t,reason:'接任'})
  return deputy
}
test('議決前轉任不能續簽，承辦權與原簽分離。低財力不允許超支，過時申請不能領款',()=>{
  const g=open(),poor=structuredClone(g)
  poor.locals[area].budget=0
  expect(pending(poor)?.options.filter(o=>!o.disabled).map(o=>o.id)).toEqual(['grant-0-hold'])
  expect(()=>choose(poor,'grant-0-first')).toThrow()
  const seat=g.w.seats[project(g).requests[0].seat]
  const before=seat.person
  seat.person=null
  expect(pending(g)?.options.find(o=>o.id==='grant-0-first')?.disabled).toBeTruthy()
  seat.person=before
  g.w.t++
  replace(g,me(g))
  expect(pending(g)?.options.map(o=>o.id)).toEqual(['grant-0-handover'])
  expect(()=>choose(g,'grant-0-first')).toThrow()
  choose(g,'grant-0-handover')
  expect(project(g).cost).toBe(0)
})
test('跨任期執行，兩年查驗可回溯原簽、接續督辦及地市實績，未驗收不預支考察',()=>{
  const g=open(),w=g.w,p=me(g)
  choose(g,'grant-0-first')
  const o=project(g),s=p.seat!,receipt=o.decision!
  const lead=w.seats[o.lead].person!
  const recipients=o.requests.filter(a=>a.grant>0).map(r=>w.people[r.applicant])
  for(const person of [p,w.people[lead],...recipients]){
    person.retire=200;person.skill=99;person.goal='爭取主政'
  }
  expect(provinceEvidence(g,p.id,s)).toBe(0)
  const next=committee(w,area).find(q=>q.id!==p.id&&q.grade===7)!
  next.retire=200
  for(w.t=1;w.t<=48;w.t++){
    if(w.t===18)replace(g,p)
    governanceStep(g)
    if(w.t===12){
      const replay=JSON.stringify([o,g.locals])
      governanceStep(g)
      expect(JSON.stringify([o,g.locals])).toBe(replay)
      g.visits=[]
      const review=governanceView(g).inspect[0]
      play(g,review.id)
      expect(()=>play(g,review.id)).toThrow()
    }
  }
  expect(o.receiver).toBe(next.id)
  expect(o.evidence.some(k=>g.book.facts[k].kind==='專案交接')).toBe(true)
  expect(o.state).toBe('達標')
  expect(g.book.facts[receipt].office?.holder).toBe(officer(o.signer!))
  expect(provinceEvidence(g,p.id,s)).toBeGreaterThan(0)
  expect(provinceEvidence(g,next.id,s)).toBeGreaterThan(0)
  const audit=o.evidence.at(-1)!
  expect(g.book.facts[audit].links).toEqual([o.evidence.at(-2)])
  expect(g.book.facts[audit].text).toContain(p.name)
  const done=JSON.stringify(g.locals)
  governanceStep(g)
  expect(JSON.stringify(g.locals)).toBe(done)
})


function historical(seed:number,at:number,topic:string){
  // 受控會商只換當期名冊和席次。比較時保留八項條件與完整人選，沒有指定任何一票。
  const g=load()
  g.w=initialize(seed,at,undefined,true)
  g.w.player=index(g.w).byPlace[area].find(s=>s.grade===8&&!s.party)!.person
  g.inspectionCareer=undefined
  for(const c of g.locals)for(const k of Object.keys(c) as (keyof typeof c)[])c[k]=48
  const proposal=governanceView(g).annual.find(o=>o.id.endsWith('/'+topic))!
  provinceAction(g,proposal.id)
  provinceAction(g,governanceView(g).projects[0].id)
  resolveAllocation(g,'grant-0-share')
  g.agenda.shift()
  return g
}
test('同一省同一政策與額度，不同班子照票數通過或退回，未過半不先撥款',()=>{
  const a=historical(24,960,'levee'),b=historical(25,960,'levee')
  expect(project(a).votes.filter(v=>v.yes)).toHaveLength(2)
  expect(project(a).state).toBe('保留')
  expect(a.locals[area].budget).toBe(48)
  expect(project(b).votes.filter(v=>v.yes)).toHaveLength(3)
  expect(project(b).requests.map(r=>r.grant)).toEqual([3,3])
  expect(b.locals[area].budget).toBe(42)
})
test('新題停止受理的年代不會中斷舊案及現任督辦',()=>{
  const g=historical(25,311,'grain')
  expect(project(g).state).toBe('執行')
  g.w.t=323
  governanceStep(g)
  const deps=governanceView(g)
  expect(deps.annual.some(o=>o.id.endsWith('/grain'))).toBe(false)
  expect(deps.inspect[0].disabled).toBeUndefined()
  expect(project(g).progress).toBeGreaterThan(0)
  provinceAction(g,deps.inspect[0].id)
  expect(project(g).reviews).toHaveLength(1)
})

test('專職紀檢人員不能用原行政職務領取施政分工，黨權受限不能以省委名義議決',()=>{
  const g=load()
  g.w=initialize(25,960,undefined,true)
  const {w}=g
  const county=index(w).byPlace[0].find(s=>s.chief&&!s.party)!
  w.player=county.person
  g.inspectionCareer=undefined
  initInspectionCareer(g)
  const inspectors=index(w).byPlace[0].filter(s=>!s.party&&!s.chief&&s.grade>=2&&s.person!==null&&inspectionPost(g,s.person))
  expect(inspectors.length).toBeGreaterThan(0)
  const v=policyView(g)
  expect(v.blocked).toBe('')
  expect(v.leads.some(a=>inspectors.some(s=>s.person===a.id))).toBe(false)
  expect(()=>proposePolicy(g,{type:'policy',topic:'levee',lead:inspectors[0].person!,fund:0})).toThrow('人選')
  w.player=index(w).byPlace[area].find(s=>s.grade===8&&s.party)!.person
  const p=me(g),before=g.locals[area].budget
  expect(governanceView(g).role).toContain('省委')
  const available=policyView(g)
  expect(available.blocked).toBe('')
  const old=governanceView(g).annual[0]
  proposePolicy(g,{type:'policy',topic:'levee',lead:available.leads[0].id,fund:0})
  p.restrictions=[{scope:'黨權',from:960,until:984,source:'複核'}]
  expect(governanceView(g).role).toBe('')
  expect(policyView(g).role).not.toContain('主持')
  expect(policyView(g).blocked).toContain('黨內職權')
  expect(()=>provinceAction(g,old.id)).toThrow()
  expect(pending(g)?.options.filter(o=>!o.disabled).map(o=>o.id)).toEqual(['mandate-return-0'])
  expect(()=>choose(g,'mandate-share-0')).toThrow()
  expect(g.locals[area].budget).toBe(before)
})

test('退休同一期仍驗收舊任政策，原簽歸屬留存，卸任者無督辦權',()=>{
  const g=atProvince(),p=me(g),seat=p.seat!,w=g.w
  const lead=index(w).byPlace[area].find(s=>s.grade===5&&!s.party&&s.person!==null)!
  w.departures[p.retire]=w.departures[p.retire].filter(x=>x!==p.id)
  p.retire=w.t+1
  ;(w.departures[p.retire]??=[]).push(p.id)
  p.terms.at(-1)!.from=-84
  g.mandates=[{topic:'levee',seat,tenure:-84,from:-71,due:1,place:area,owner:p.id,
    lead:lead.person!,desk:lead.id,fund:0,cost:5,status:'執行中',progress:100,guarantee:'經費',
    collective:true,paper:false,votes:[],record:[],work:[]}]
  g.locals[area].budget=48
  step(g,{type:'advance',ticks:1})
  expect(p.seat).toBeNull()
  expect(g.mandates[0].status).toBe('達標')
  expect(g.mandates[0].owner).toBe(p.id)
  expect(g.locals[area].budget).toBe(51)
  expect(governanceView(g).role).toBe('')
  expect(g.agenda.some(a=>a.kind==='任中評議')).toBe(false)
})

test('企業分工同時移交財政權，不可改提別的業務取得撥款，已送會也必須重新分辦',()=>{
  const g=open(),p=me(g),s=p.seat!
  record(g,{id:'plan',at:g.w.t,actors:[officer(p.id)],kind:'移交',text:'移交財政及工業分工。'})
  g.w.businessPlans=[{source:'plan',start:p.terms.at(-1)!.from,seat:s,tour:false,mode:'調整分工',
    duties:[{firm:'firm:test',places:[area],fields:['工業','財政']}]}]
  expect(pending(g)?.options.map(o=>o.id)).toEqual(['grant-0-handover'])
  expect(()=>choose(g,'grant-0-share')).toThrow()
  choose(g,'grant-0-handover')
  expect(project(g).cost).toBe(0)
  const view=policyView(g)
  expect(view.topics.some(q=>['工業','財政'].includes(q.field))).toBe(false)
  expect(view.funds.map(a=>a.cost)).toEqual([0])
  const action={type:'policy' as const,topic:view.topics[0].id,lead:view.topics[0].recommended!,fund:0}
  expect(()=>proposePolicy(g,{...action,fund:1})).toThrow()
  proposePolicy(g,action)
  expect(pending(g)?.options.map(o=>o.id)).not.toContain('mandate-reserve-0')
  expect(()=>choose(g,'mandate-reserve-0')).toThrow()
  const before=g.locals[area].budget
  choose(g,'mandate-vote-0')
  expect(g.locals[area].budget).toEqual(before)
})
test('迴避不會清空本任已核准的任期目標',()=>{
  const g=atProvince(),p=me(g),s=p.seat!
  const q=policyView(g)
  // 只考察舊案與任期的關聯，是否當選及第一次預算議決另有測例。
  const lead=q.leads[0].id
  g.mandates=[{topic:'township',seat:s,tenure:p.terms.at(-1)!.from,from:0,due:72,place:area,owner:p.id,
    lead,desk:g.w.people[lead].seat!,fund:0,cost:5,status:'執行中',progress:0,collective:true,paper:false,votes:[],record:[],work:[]}]
  g.w.businessPlans=[{source:'plan',start:p.terms.at(-1)!.from,seat:s,tour:false,mode:'申報迴避',
    duties:[{firm:'firm:test',places:[area],fields:['工業']}]}]
  expect(policyView(g).history[0].current).toBe(false)
  expect(policyView(g).blocked).toContain('本任已有')
  expect(()=>proposePolicy(g,{type:'policy',topic:'clinic',lead,fund:0})).toThrow('本任已有')
  expect(g.mandates).toHaveLength(1)
})

test('從未任省領導的省直主管可承接真實地市請示。班子核議、省政府撥款，承辦人只能督辦',()=>{
  const g=load(),t=964
  g.w=initialize(25,960,undefined,true)
  const {w}=g
  const s=index(w).byPlace[area].find(s=>s.grade===6&&s.field==='財政'&&!s.party&&holder(w,s,false))!
  w.player=s.person
  w.t=t
  g.inspectionCareer=undefined
  for(const c of g.locals)for(const k of Object.keys(c) as (keyof typeof c)[])c[k]=48
  const p=me(g)
  expect(governanceView(g).annual).toEqual([])
  expect(governanceView(g).projects).toEqual([])
  const low=structuredClone(g)
  low.locals[area].budget=5
  governanceStep(low)
  expect(low.province?.projects.length??0).toBe(0)
  expect(low.locals[area].budget).toBe(5)
  governanceStep(g)
  const o=project(g)
  expect(o).toMatchObject({state:'執行',lead:s.id,topic:'audit',cost:6})
  expect(o.owner).not.toBe(p.id)
  expect(o.signer).not.toBe(p.id)
  expect(o.votes.some(v=>v.id===p.id)).toBe(false)
  expect(g.book.facts[o.decision!].subject).toBe(o.signer)
  expect(g.locals[area].budget).toBe(42)
  expect(g.agenda.some(a=>a.kind==='省級財力會商')).toBe(false)
  expect(governanceView(g).inspect[0].disabled).toBeTruthy()
  governanceStep(g)
  expect(g.locals[area].budget).toBe(42)
  expect(g.province!.projects).toHaveLength(1)
  w.t=t+12
  governanceStep(g)
  const check=governanceView(g).inspect[0],before=o.progress
  expect(check.disabled).toBeUndefined()
  provinceAction(g,check.id)
  expect(o.progress).toBe(before+3)
  expect(o.reviews[0].by).toBe(p.id)
  expect(()=>provinceAction(g,check.id)).toThrow()
  expect(g.locals[area].budget).toBe(42)
})


test('地市主管移交財政分工後專案不得再以本人名義追加地方支出，原核撥仍可追溯',()=>{
  const g=historical(25,960,'levee'),o=project(g)
  const first=o.requests[0],p=g.w.people[first.applicant]
  g.w.player=p.id
  const term=p.terms.at(-1)!
  record(g,{id:'finance-transfer',at:g.w.t,actors:[officer(p.id)],kind:'移交',text:'移交財政分工。'})
  g.w.businessPlans=[{source:'finance-transfer',start:term.from,seat:first.seat,tour:false,mode:'調整分工',
    duties:[{firm:'firm:test',places:[first.place],fields:['財政']}]}]
  const before=g.locals[first.place].budget
  g.w.t=o.from+12
  governanceStep(g)
  expect(first.work).toEqual([])
  expect(g.locals[first.place].budget).toBe(before)
  expect(first.grant).toBe(3)
  expect(o.requests[1].work).toHaveLength(1)
  expect(g.book.facts[o.decision!].subject).toBe(o.signer)
})


test('領導職限制與本期監察分工同樣排除省級議案。期滿依實職重新核對',()=>{
  const g=atProvince(),p=me(g),w=g.w
  const prior=governanceView(g).annual
  expect(prior.length).toBeGreaterThan(0)
  p.restrictions=[{scope:'領導職',from:w.t,until:w.t+1,source:'原決定'}]
  expect(governanceView(g).annual).toEqual([])
  expect(()=>provinceAction(g,prior[0].id)).toThrow()
  w.t++
  p.supervision={at:w.t,title:'監察分工'}
  expect(governanceView(g).annual).toEqual([])
  w.t++
  expect(governanceView(g).annual.length).toBeGreaterThan(0)
})
