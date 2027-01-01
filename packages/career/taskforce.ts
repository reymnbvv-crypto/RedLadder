import {denied,journal,jointAuthority,scope,type FileCase} from './cases.ts'
import {delegate,duty,officer,record,tenure,unit,withdraw,type Fact} from './events.ts'
import {
  assignInspectionMission,canJoin,inspectionMerit,inspectionMission,inspectionPost,inspectors,releaseInspectionMission,
  type InspectionPost
} from './inspectionCareer.ts'
import {connections} from './interests.ts'
import type {Hearing} from './justice.ts'
import {mayServe} from './officials/model.ts'
import {isCentral,parentOf,provincial} from './officials/regions.ts'
import {designationIssuer,inspectionArea,jurisdictionCode,recusalDecision,type Authority,type Jurisdiction} from './regimes.ts'
import type {Society} from './society.ts'
import {firstDay,periodOf,roll} from './time.ts'
import {visitConflict} from './visit.ts'

export type CaseRole='調查'|'審理'|'批准'
export type CaseSeat={
  person:number;role:CaseRole;post:string;source:string;grant:number;from:number;until:number;place:number;project?:boolean;assistance?:boolean
}
export type CaseTeam={members:CaseSeat[];excluded:number[];route:number}
type Assignment={agency:Authority;j:Jurisdiction;role:CaseRole}

// 個案分工不代替任免權、集體決議或司法機關。申辯交由審理人員核對，補調仍另走原程序。
export function teamRole(c:FileCase):CaseRole|undefined{
  switch(c.stage){
    case '受理':case '初核':case '立案':case '調查':case '核對':return '調查'
    case '申辯':case '審理':return '審理'
    case '批准':return '批准'
  }
}
function assignment(s:Society,c:FileCase):Assignment|undefined{
  const role=teamRole(c),a=c.routes.at(-1)?.agency
  if(!role||!a||!jointAuthority(s,c)||a.power!=='調查'||a.kind==='司法'||a.kind==='主管'||
    a.place<0&&(!s.w.national||a.place!==-1)||
    !['已核設立','制度推定'].includes(a.office.state)||
    s.cases.files[c.id]!==c||!s.book.files[c.id]||!s.cases.active.includes(c.id))return
  const j=scope(s,c)
  if(!j.channels.some(x=>x.kind===a.kind&&x.name===a.name&&x.place===a.place&&x.region===a.region&&
    x.power==='調查'&&x.designation===a.designation))return
  if(a.designation){
    const d=c.designation,f=s.book.facts[a.designation]
    // 提辦由上級自行承接，跨區指定則要同時核到簽發者與受指定機關。
    if(!d||d.source!==a.designation||jurisdictionCode(d.to)!==a.place||!f||
      f.kind!==(jurisdictionCode(d.by)===a.place?'提辦決定':'指定管轄')||
      (f.day??firstDay(f.at))>j.regime.day||!f.actors.includes(unit(a.name))||
      !f.actors.includes(unit(designationIssuer(j.regime,d)))||
      !c.origins.some(o=>f.links?.includes(o.fact)))return
  }
  return {role,agency:a,j}
}
const live=(m:CaseSeat,t:number)=>m.from<=t&&t<m.until
const held=(c:FileCase,t:number)=>c.team?.members.filter(m=>live(m,t))??[]

// 重查沿用舊卷的核准迴避。提交申請本身不生排除效力。
function excluded(s:Society,c:FileCase){
  const excluded=new Set(c.team?.excluded),seen=new Set<string>()
  for(const id of c.current??[]){
    let next:string|undefined=id
    while(next&&!seen.has(next)){
      seen.add(next)
      const h:Hearing|undefined=s.cases.hearings[next]
      if(!h||h.file!==c.id)break
      for(const r of h.submissions){
        if(r.at>s.w.t||!r.accepted)continue
        if(r.exclude!==undefined)excluded.add(r.exclude)
        for(const person of r.exclusions??[])excluded.add(person)
      }
      next=h.prior
    }
  }
  return excluded
}
// 移併與分案時只承接已核准的迴避，原有正面授權永不隨卷沿用。
export function carryExclusions(s:Society,from:FileCase,to:FileCase):void{
  const omit=excluded(s,from)
  if(!omit.size)return
  const target=team(to)
  target.excluded=[...new Set([...target.excluded,...omit])]
}
function conflict(s:Society,c:FileCase,q:{role:CaseRole;agency:Pick<Authority,'kind'>;j:Jurisdiction},id:number){
  if(excluded(s,c).has(id)||s.patrol&&visitConflict(s,id,c))return true
  const {own,kin,related}=connections(s,id),who=officer(id),folder=s.book.files[c.id]
  const history=folder.grants.filter(g=>g.from<=s.w.t&&g.office.holder===who)
  // 同案一次只負責一種程序。分案、併案保留已撤銷的授權歷史。
  if(history.some(g=>g.role!==q.role))return true
  const facts=c.origins.flatMap(o=>[o.fact,...(o.extra??[])]).map(k=>s.book.facts[k]).filter(f=>f&&f.at<=s.w.t)
  const pieces=Object.values(folder.pieces).filter(p=>p.at<=s.w.t)
  // 商號具名反映或出現在取證原件時，持份、經營、受聘屬直接利害，另與檢舉人近親分辨。
  const interest=(f:Fact)=>f.office?.holder===who||related(f.payment?.benefit)||
    related(f.payment?.from)||related(f.payment?.to)||f.actors.some(a=>a.startsWith('firm:')&&related(a))
  const deal=c.origins.some(o=>{
    const d=o.deal?s.deals.rows.find(row=>row.id===o.deal):undefined
    return !!d&&(d.actor===id||d.broker===id||d.signedBy===id||related(d.benefit)||related(d.partner))
  })
  return recusalDecision(q.j,q.agency.kind,{
    role:q.role==='調查'?'調查':'審理',head:q.role==='批准',
    subject:c.subjects.includes(id),subjectKin:c.subjects.some(kin),
    reporter:facts.some(f=>f.kind==='正式反映'&&f.actors.includes(who)),
    reporterKin:facts.some(f=>f.kind==='正式反映'&&f.actors.some(a=>!a.startsWith('firm:')&&!own(a)&&related(a))),
    interest:deal||facts.some(f=>interest(f)||f.actors.some(a=>own(a)||f.kind!=='正式反映'&&!a.startsWith('firm:')&&related(a)))||
      pieces.some(p=>interest(s.book.facts[p.fact])),
    witness:pieces.some(p=>p.evidence?.witness===who),
    keyWitness:pieces.some(p=>p.kind==='證言'&&p.evidence?.witness===who&&p.evidence.how==='親歷'),
    other:c.entries.some(e=>e.kind==='施壓'&&e.actor===id)||!!c.pressure&&s.book.facts[c.pressure]?.subject===id
  }).conflict
}
// 本人申請與例行派案共用同一份關係及分工紀錄。只收回仍有權且確實應迴避的職務。
export function recuseHandler(s:Society,c:FileCase,id:number,j:Jurisdiction,kind:Authority['kind']){
  const role=duty(s,c.id,id)
  if(!role||s.cases.files[c.id]!==c||!conflict(s,c,{role:role==='巡視'?'調查':role,j,agency:{kind}},id))return false
  if(!leaveCase(s,c,id,true)){
    // 個別調卷授權可以早於正式案組。未列席者亦須撤權，保留歷次委派以供重查。
    withdraw(s,c.id,id)
    const roster=team(c)
    if(!roster.excluded.includes(id))roster.excluded.push(id)
    journal(s,c,'迴避改派','已核准迴避，收回原授權。',id,undefined,j.regime.day)
  }
  return true
}
// 分工及任期沿用實際席位。只有比較案件管轄時才將中央辦公地換成中央機關碼。
// 直屬協查只跨一級。中央可徵調省級同線人員核閱，不能按此徵調普通市縣。
export function directArea(office:number,place:number){
  return place!==office&&!isCentral(place)&&(isCentral(office)?provincial(place):parentOf(place)===office)
}
const subordinate=(q:Assignment,p:InspectionPost)=>q.role==='調查'&&!q.agency.designation&&p.tour===undefined&&
  (p.role==='承辦'||p.role==='調查')&&directArea(inspectionArea(q.agency.place),p.place)
function eligible(s:Society,c:FileCase,q:Assignment,p:InspectionPost,assist=false){
  const id=p.person,officer=s.w.people[id],a=q.agency
  // 原職空缺的代理人、借調的帶教人都不繼受原承辦人的個案委派。
  const office=tenure(s.w,officer)
  if(!p.qualified||p.kind!==a.kind||!office||p.term!==office.from||p.tour!==office.tour||
    p.seat!==officer.seat||s.w.seats[p.seat]?.person!==id||
    p.tour!==undefined&&(isCentral(p.place)||a.place===-1))return false
  if(q.role==='調查'?!['調查','承辦','派駐'].includes(p.role):q.role==='審理'?p.role!=='審理':p.role!=='主管')
    return false
  if(assist){
    if(!subordinate(q,p))return false
  }else if(project(q,p)){
    const d=c.designation
    if(q.role!=='調查'||!d||!a.designation||p.place!==inspectionArea(d.by)&&p.place!==inspectionArea(a.place)&&
      !c.origins.some(o=>o.place===p.place||parentOf(o.place)===p.place))return false
  }
  return !conflict(s,c,q,id)
}
const project=(q:Assignment,p:InspectionPost)=>p.role==='派駐'||p.place!==inspectionArea(q.agency.place)
// 每人同時深入辦理的案件數是本局工作量設定。巡視、巡察、派駐任務與跨區專案各自排他。
const capacity=(p:InspectionPost)=>p.role==='主管'?3:p.role==='承辦'||p.role==='派駐'?1:2
function workload(s:Society,id:number){
  let n=0
  const who=officer(id),t=s.w.t
  for(const file of s.cases.active){
    if(!s.book.files[file]?.grants.some(g=>g.office.holder===who&&g.from<=t&&t<g.until))continue
    if(duty(s,file,id))n++
  }
  return n
}
function free(s:Society,c:FileCase,q:Assignment,p:InspectionPost,assist=false){
  const id=p.person,t=s.w.t
  if(inspectionMission(s,id)||s.book.files[c.id].grants.some(g=>g.office.holder===officer(id)&&g.until>t)||
    c.team?.members.some(m=>m.person===id&&m.until===t)||!eligible(s,c,q,p,assist))return false
  return project(q,p)?canJoin(s,id,'專案',p.place):workload(s,id)<capacity(p)
}
// 普通卷在新收、正式移交或原承辦離組的當期留位。續辦時不另設編制，急案不等自薦。
const handover=(c:FileCase,t:number)=>c.routes.length>1&&c.routes.at(-1)!.at===t||
  !!c.team?.members.some(m=>m.role==='調查'&&!m.assistance&&m.from<t&&m.until===t)
export function applicationWindow(s:Society,c:FileCase){
  if(c.pressure||c.escalated||c.origins.some(o=>o.mandatory||o.cause==='事故'||o.issue==='干預案件'))return false
  return c.at===s.w.t&&c.stage==='受理'||s.w.national===true&&['初核','立案','調查'].includes(c.stage)&&
    handover(c,s.w.t)&&held(c,s.w.t).length<teamSize(s,c)
}
export function opening(s:Society,c:FileCase,p:InspectionPost){
  const a=c.routes.at(-1)?.agency
  if(!a||!p.qualified||!['調查','承辦','派駐'].includes(p.role)||p.kind!==a.kind||
    !['受理','初核','立案','調查'].includes(c.stage))return
  const assist=!a.designation&&p.place!==inspectionArea(a.place)
  if(assist&&!directArea(inspectionArea(a.place),p.place))return
  if(assist&&!applicationWindow(s,c))return
  const q=assignment(s,c)
  if(!q||q.role!=='調查'||!free(s,c,q,p,assist))return
  const extra=project(q,p),seats=held(c,s.w.t)
  if(seats.length>=Math.max(teamSize(s,c),extra&&!c.pressure?3:0))return
  if(c.team&&c.team.route!==c.routes.length&&seats.length)return
  return extra?'申請協查' as const:'申請承辦' as const
}
// 來函影響下一次補員，已經送達的必答及有效委派照常。換任、期限與上級接手均使地方安排失效。
export function teamSize(s:Society,c:FileCase){
  const support=c.handling?.support
  if(!support||support.until<=s.w.t||c.routes.length!==support.route||c.escalated)return 2
  const f=s.book.facts[support.source],p=s.w.people[support.by],office=p&&tenure(s.w,p)
  if(!f?.office||!office||f.office.holder!==office.holder||f.office.from!==office.from||
    f.office.seat!==office.seat||f.office.tour!==office.tour||p.seat===null||
    s.w.seats[p.seat].person!==p.id||p.retire<=s.w.t||!mayServe(p,s.w.t))return 2
  return support.seats
}
// 僅供機關分工，不能把無權核閱的案件名單交給個人。
export function caseCandidates(s:Society,c:FileCase,role:CaseRole):number[]{
  const q=assignment(s,c)
  if(!q||role!==q.role)return []
  const options=inspectors(s,q.agency.designation?undefined:inspectionArea(q.agency.place))
    .filter(p=>free(s,c,q,p))
    .map(p=>({id:p.person,rank:(project(q,p)?10-inspectionMerit(s,p.person):0)+workload(s,p.person)*2+Number(p.role==='承辦'),
      tie:roll(s.w.seed,p.person,c.at,1501+c.origins[0].subject,100000)}))
  return options.sort((a,b)=>a.rank-b.rank||a.tie-b.tie||a.id-b.id).map(p=>p.id)
}
function valid(s:Society,c:FileCase,q:Assignment,m:CaseSeat){
  const t=s.w.t,p=inspectionPost(s,m.person)
  if(!live(m,t)||m.role!==q.role||c.team?.route!==c.routes.length||p?.id!==m.post||p.place!==m.place||
    duty(s,c.id,m.person)!==m.role||!eligible(s,c,q,p,m.assistance))return false
  const grant=s.book.files[c.id].grants[m.grant],f=s.book.facts[m.source]
  if(!grant||grant.file!==c.id||grant.office.holder!==officer(m.person)||grant.role!==m.role||
    grant.from!==m.from||grant.until!==m.until||f?.kind!=='個案委派'||f.at!==m.from||
    !f.actors.includes(officer(m.person))||!f.actors.includes(unit(q.agency.name))||!f.office||
    f.office.holder!==grant.office.holder||f.office.seat!==grant.office.seat||f.office.region!==grant.office.region||
    f.office.from!==grant.office.from||f.office.tour!==grant.office.tour||
    !f.links?.includes(c.origins[0].fact)||q.agency.designation&&!f.links.includes(q.agency.designation))return false
  if(m.assistance&&m.from!==c.at&&(!s.w.national||!handover(c,m.from)))return false
  const mission=inspectionMission(s,m.person)
  return project(q,p)?!!m.project&&mission?.kind==='專案'&&mission.source===m.source&&
    mission.post===m.post&&mission.place===p.place&&mission.until===m.until:!m.project&&!mission
}
export function teamDuty(s:Society,c:FileCase,person:number):CaseRole|undefined{
  const seat=c.team?.members.findLast(m=>m.person===person&&live(m,s.w.t))
  if(!seat)return
  const q=assignment(s,c)
  if(q&&valid(s,c,q,seat))return seat.role
}
const team=(c:FileCase):CaseTeam=>c.team??={members:[],excluded:[],route:c.routes.length}
export function assignCase(s:Society,c:FileCase,person:number,role:CaseRole,until=s.w.t+4){
  return commission(s,c,person,role,until,false)
}
export function acceptOpening(s:Society,c:FileCase,person:number,mode:'申請協查'|'申請承辦'){
  const p=inspectionPost(s,person)
  if(!p||opening(s,c,p)!==mode)throw denied()
  return commission(s,c,person,'調查',s.w.t+4,mode==='申請協查'&&!c.routes.at(-1)?.agency.designation)
}
function commission(s:Society,c:FileCase,person:number,role:CaseRole,until:number,assist:boolean):CaseSeat{
  const t=s.w.t,q=assignment(s,c),post=inspectionPost(s,person)
  if(!q||role!==q.role||!post||!Number.isSafeInteger(until)||until<=t||
    c.team&&c.team.route!==c.routes.length&&held(c,t).length||!free(s,c,q,post,assist))throw denied()
  const p=s.w.people[person],limit=c.designation?.untilDay
  until=Math.min(until,p.retire,p.assignment?.until??Infinity,p.terms.at(-1)?.to??Infinity,
    post.until??Infinity,limit===undefined?Infinity:periodOf(limit-1)+1)
  const source=c.id+'/team/'+(c.team?.members.length??0)
  if(until<=t||s.book.facts[source])throw denied()
  const item:CaseSeat={person,role,post:post.id,source,grant:s.book.files[c.id].grants.length,from:t,until,place:post.place}
  // 特別專案先核有權指定與任務占用，授權限本案、本職與本次任期。
  if(project(q,post)){
    assignInspectionMission(s,person,'專案',post.place,source,until)
    item.project=true
    if(assist)item.assistance=true
  }
  try{delegate(s,c.id,person,role,until)}
  catch(e){
    if(item.project)releaseInspectionMission(s,person,source)
    throw e
  }
  const roster=team(c)
  roster.route=c.routes.length
  roster.members.push(item)
  const a=q.agency,actors=[unit(a.name),officer(person)]
  const links=[c.origins[0].fact,...(a.designation?[a.designation]:[])]
  const text=a.name+'委派'+p.name+(assist?'參與本案協查，限期核閱，取證措施另由本機關承辦。':
    '擔任本案'+role+'。'+(role==='批准'?'依本機關權限核簽，另循應有報批程序。':''))
  const day=Math.max(firstDay(t),...links.map(id=>s.book.facts[id].day??firstDay(t)))
  record(s,{id:source,kind:'個案委派',at:t,day,text,actors,links,office:tenure(s.w,p)},actors)
  journal(s,c,'個案委派',text,person,source,day)
  return {...item}
}
export function leaveCase(s:Society,c:FileCase,person:number,recuse=false,atDay=firstDay(s.w.t)):boolean{
  if(s.cases.files[c.id]!==c||!c.team)return false
  if(!Number.isSafeInteger(atDay)||periodOf(atDay)!==s.w.t)throw denied()
  const m=c.team.members.findLast(m=>m.person===person&&live(m,s.w.t))
  if(!m)return false
  withdraw(s,c.id,person)
  if(m.project)releaseInspectionMission(s,person,m.source)
  m.until=s.w.t
  if(recuse&&!c.team.excluded.includes(person))c.team.excluded.push(person)
  const origin=s.book.facts[m.source],day=Math.max(atDay,origin?.day??firstDay(s.w.t))
  journal(s,c,recuse?'迴避改派':'收回委派',s.w.people[person].name+'的本案'+m.role+'授權已收回。',person,origin?.id,day)
  return true
}
export function closeTeam(s:Society,c:FileCase):void{
  for(const m of held(c,s.w.t))leaveCase(s,c,m.person)
}
function reconcile(s:Society,c:FileCase,q:Assignment|undefined){
  if(!c.team||s.cases.files[c.id]!==c)return
  c.team.excluded=[...excluded(s,c)]
  for(const m of held(c,s.w.t)){
    if(q&&valid(s,c,q,m))continue
    const recused=c.team.excluded.includes(m.person)||q?.role===m.role&&conflict(s,c,q,m.person)
    leaveCase(s,c,m.person,recused)
  }
  c.team.route=c.routes.length
}
function fill(s:Society,c:FileCase,role:CaseRole,reserve?:number){
  // 委派具名成員只代表個人可經手的範圍。缺員時其餘審批、見證仍由有權機關承接。
  let vacancies=(role==='批准'?1:role==='調查'?teamSize(s,c):2)-held(c,s.w.t).length
  if(reserve!==undefined)vacancies--
  if(vacancies<=0)return
  for(const id of caseCandidates(s,c,role)){
    if(id===reserve)continue
    assignCase(s,c,id,role)
    if(--vacancies===0)break
  }
}
export function syncTeam(s:Society,c:FileCase):CaseSeat[]{
  const q=assignment(s,c)
  reconcile(s,c,q)
  if(!q)return []
  fill(s,c,q.role)
  return held(c,s.w.t).map(m=>({...m}))
}
export function teamTick(s:Society):void{
  // 僅走在辦卷。先收回全部過期職務，再依穩定收件次序選派，以免前卷占用已失效的人力。
  const open:Array<[FileCase,CaseRole]>=[]
  for(const id of s.cases.active){
    const c=s.cases.files[id],q=assignment(s,c)
    reconcile(s,c,q)
    if(q)open.push([c,q.role])
  }
  const id=s.w.player,p=id===null?undefined:inspectionPost(s,id)
  for(const [c,role] of open){
    const reserve=p&&applicationWindow(s,c)&&opening(s,c,p)==='申請承辦'?p.person:undefined
    fill(s,c,role,reserve)
  }
}

// 主管分工只給本機關分管人員。可派既有委派的成員覆核某個方向，不能據此預閱案情。
export function management(s:Society,c:FileCase,id:number){
  const q=assignment(s,c),p=inspectionPost(s,id)
  if(!q||!p||q.role!=='調查'||!['初核','立案','調查'].includes(c.stage)||
    !eligible(s,c,{...q,role:'批准'},p)||inspectionMission(s,id))return []
  return held(c,s.w.t).filter(m=>valid(s,c,q,m)).map(m=>m.person)
}
