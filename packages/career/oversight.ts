import {z} from 'zod'
import {reviewCost,type Decision,type Option} from './api.ts'
import {agency,denied,interfere,journal,lodge,mergeFiles,splitInquiry,scope,seek,type FileCase} from './cases.ts'
import {auditPivots,auditTransfers,evidenceNetwork,visibleFindings} from './caseNetwork.ts'
import {inspectOrigins} from './detection.ts'
import {findings,originConductAt,type Channel} from './evidence.ts'
import {officer,readFile,record,tenure,unit} from './events.ts'
import {inspectionCareerView,inspectionCredit,inspectionMission,inspectionPost,inspectors,type InspectionPost} from './inspectionCareer.ts'
import {hearings,recommendation} from './justice.ts'
import {note,type Game} from './life.ts'
import {delegated,orderLinks} from './orders.ts'
import {originConflict,relatedOfficer} from './interests.ts'
import {activePost,activeRegions,index,isCentral,placeName,regionKey,regions} from './officials.ts'
import {inspectionArea,jurisdiction,jurisdictionCode,measureDecision} from './regimes.ts'
import {me,personPost,type Society} from './society.ts'
import {acceptOpening,applicationWindow,directArea,leaveCase,management,opening,syncTeam,teamDuty,teamRole,teamSize,type CaseRole} from './taskforce.ts'
import {date,firstDay,roll} from './time.ts'
import {visitView} from './visit.ts'

const avenues=['查帳','談話','職權','現場','反證'] as const
const actions=['併案','分案','報請核閱','調閱','交辦','會商','調取','談話','申請迴避','呈請督辦','選擇性處理','包庇','提請監督','整理報告','送覆核','退補','核簽','退回重審','登記干預','拒絕請託',
  '申請承辦','申請協查','專案分組','循款協查'] as const
export const deskSchema=z.strictObject({
  type:z.literal('oversight'),mode:z.enum(actions),at:z.int().nonnegative(),
  file:z.string().min(1).max(100).optional(),version:z.int().nonnegative().optional(),
  related:z.string().min(1).max(100).optional(),relatedVersion:z.int().nonnegative().optional(),
  channel:z.enum(avenues).optional(),place:z.int().nonnegative().optional(),person:z.int().nonnegative().optional(),
  assistant:z.int().nonnegative().optional()
})
export type DeskAction=z.infer<typeof deskSchema>
type Mode=DeskAction['mode']
type Disposition={key:string;person:number;mode:Mode|'委託核閱';at:number;source:string;channel?:Channel;text:string;worker?:number}
export type FileWork={
  actions:Disposition[];pressure?:{by:number;source:string;answer?:string}
  returned?:string;reviewed?:string;escalated?:boolean
  support?:{source:string;by:number;until:number;route:number;seats:1|3}
  projects?:{source:string;peer:string;at:number;group:'甲'|'乙';channel:Channel;worker:number}[]
}
const work=(c:FileCase):FileWork=>c.handling??={actions:[]}
const epoch=(c:FileCase)=>[c.archived?.length??0,c.routes.length].join('/')
const group=(c:FileCase,role:CaseRole)=>epoch(c)+'/'+role+'/'+(c.handling?.returned??'')+
  (role==='審理'&&c.handling?.reviewed?'/重審'+c.handling.reviewed:'')
const done=(c:FileCase,id:number,role:CaseRole)=>c.handling?.actions.some(a=>a.key===group(c,role)&&a.person===id&&
  ['整理報告','送覆核','核簽','委託核閱'].includes(a.mode))
const label:Record<Channel,string>={查帳:'核對收付帳目',談話:'查閱談話筆錄',職權:'核對任期及簽辦',現場:'調閱現場紀錄',反證:'查找有利材料'}
const text:Record<Mode,string>={
  申請承辦:'本機關按在職、迴避、工作量與當期管轄複核。核准後才可閱卷。',
  申請協查:'憑已核定的指定書參與本卷調查。任務期間不能兼任巡視或其他專案，派駐人員另報核閱。',
  專案分組:'兩組依各自的委派核對原件，各占用一名承辦人的本期調度。管轄、本人答覆及處置仍分卷進行。',
  循款協查:'已有給付與另一來源互證。向付款企業核對其他具名約定與實付，另送有權機關。舊卷須有新的原件才可重查。',
  併案:'兩件同屬本機關、涉及同一事項的線索合併初核。收回原委派，分別核對每個人的責任。',
  分案:'把後併入的對象及材料交新卷，分別續辦。保留原件、調查歷史與迴避，不能藉此重抽發現機會。',
  報請核閱:'請派出機關按本卷、本次委派與對象批准核閱已有材料。變更分工或移交後須另報。',
  交辦:'指定已獲委派的調查成員核對一項材料。僅回報進度，閱卷仍須另經分工。',
  會商:'和本案另一位受託成員對照缺漏，優先查找可能排除責任的材料。',
  調取:'循當時程序報請調取相關帳證，成員和文書齊備後才能執行。',
  談話:'報請當面核對當事人付款時是否知情。陳述仍須和原件交叉比對。',
  調閱:'依本案分工另查指定來源，須占用時段。已有材料可直接閱讀。沒有新憑據、權限或進展，重查同一來源不會提高取得機會。',申請迴避:'交回閱卷與處理權，由機關另行指定。',呈請督辦:'連同已知線索呈交上級。原有事實和責任仍按人核定。',
  選擇性處理:'要求只查其中一方，留下自己的干預紀錄，可能另案受查。',包庇:'要求擱置原案。其他成員仍得報告，干預本身會留有紀錄。',
  提請監督:'按本期職責檢查有權調閱的資料，發現的事項須交接收機關另行初核。',
  整理報告:'列出各項已核實、待核與有利的資料，依權限報請決定。',送覆核:'核對取證與申辯，列明爭點，送交有權機關。',
  退補:'提出補查要求，由原調查線復查當時職權及有利原件，審理人員不得自行取證。',
  核簽:'就已核事實簽署審理意見，仍須按各條線完成法定批准。司法移送後另行審判。',
  退回重審:'交原審理線重新核對材料、意見及時效。覆核後重新呈批。',
  登記干預:'將來文另行報告，申請排除干預，保留本案原件。',拒絕請託:'拒絕私下調整處理，記錄本人答覆。'
}
const labels:Record<Mode,string>={申請承辦:'申請承辦',申請協查:'申請協查',專案分組:'專案分組',循款協查:'循款函請協查',
  報請核閱:'報請派出機關批准核閱',併案:'併案初核',分案:'分案續辦',交辦:'交辦',會商:'組內會商',調取:'報請調取帳證',談話:'報請談話核對',調閱:'調閱',申請迴避:'申請迴避',呈請督辦:'呈請上級督辦',選擇性處理:'要求只查一方',
  包庇:'應允包庇',提請監督:'主動監督',整理報告:'提交調查報告',送覆核:'按卷證送批',退補:'退回補充核實',
  核簽:'同意並核簽呈報',退回重審:'退回重新審理',登記干預:'記錄干預並上報',拒絕請託:'拒絕私下請託'}
function actorFiles(g:Game){
  const id=me(g).id
  if(!g.inspectionCareer?.active[id]||g.ended)return []
  return g.cases.active.flatMap(k=>{
    const c=g.cases.files[k],role=teamDuty(g,c,id)
    return role?[{c,role}]:[]
  })
}
const title=(s:Society,c:FileCase)=>c.subjects.map(id=>s.w.people[id].name).join('、')+' · '+c.origins[0].issue
function pendingPressure(c:FileCase){
  const q=c.handling?.pressure
  return q&&!q.answer?q:undefined
}
const reported=(s:Society,c:FileCase)=>c.pressure&&s.book.facts[c.pressure]?.kind==='干預案件'
const delivery=(c:FileCase,role:CaseRole,id:number)=>c.id+'/notice/'+group(c,role)+'/'+id
function assigned(g:Society,c:FileCase,role:CaseRole='調查'){
  return (c.team?.members??[]).filter(m=>m.role===role&&m.from<=g.w.t&&m.until>g.w.t&&teamDuty(g,c,m.person)===role)
}
function urgent(g:Game,c:FileCase,role:CaseRole){
  const id=me(g).id
  if(pendingPressure(c))return true
  if(done(c,id,role))return false
  const select=g.orders.辦案,serious=!!c.escalated||c.subjects.length>1||c.origins.some(o=>o.mandatory||o.issue==='干預案件')
  if(role==='批准')return c.stage==='批准'
  if(role==='審理'&&c.stage!=='審理'||role==='調查'&&c.stage!=='立案')return false
  return select==='逐案親議'||select==='重點親議'&&serious||!!g.book.facts[delivery(c,role,id)]||
    !assigned(g,c,role).some(m=>m.person!==id)
}

// 修改範圍只影響以後的來文。保留當期已送達、仍待本人核閱的案件，讀檔不會沖掉通知。
export function preserveDesk(g:Game){
  const id=me(g).id,at=g.w.t,owner=officer(id)
  for(const {c,role} of actorFiles(g)){
    if(role==='批准'||pendingPressure(c)||!urgent(g,c,role))continue
    const key=delivery(c,role,id)
    if(g.book.facts[key])continue
    const grant=assigned(g,c,role).find(m=>m.person===id)!
    const links=[grant.source,...orderLinks(g,'辦案')]
    const day=Math.max(firstDay(at),g.book.facts[grant.source].day??firstDay(at))
    record(g,{id:key,kind:'辦案待覆',actors:[owner,unit(c.primary)],at,day,links,
      text:'「'+g.orders.辦案+'」期間已收到本案'+role+'來文，保留本人答覆。'},[owner])
  }
}
function choices(c:FileCase,role:CaseRole):Mode[]{
  if(pendingPressure(c))return ['登記干預','拒絕請託','包庇','申請迴避']
  if(role==='批准')return c.handling?.reviewed===epoch(c)?['核簽','申請迴避']:['核簽','退回重審','申請迴避']
  if(role==='審理')return c.handling?.returned===epoch(c)?['送覆核','申請迴避']:['送覆核','退補','申請迴避']
  return ['整理報告','申請迴避']
}
function prompt(g:Game){
  return actorFiles(g).find(({c,role})=>urgent(g,c,role))
}
function option(g:Game,c:FileCase,mode:Mode):Option{
  const action={id:'inspect-'+docket(g,c)+'-'+mode,title:labels[mode]}
  switch(mode){
    case '包庇':return {...action,detail:'要求擱置原案，退出本案辦理。',
      risk:'干預會留下紀錄，可能另案受查。其他成員仍可報告。'}
    case '核簽':return {...action,detail:'就已核事實簽署審理意見。',next:'仍須按各條線完成法定批准。司法移送後另行審判。'}
    case '退補':return {...action,detail:'提出補查要求，審理人員不得自行取證。',
      next:'由原調查線核對當時職權及有利原件，本輪不得重複退補。'}
    case '退回重審':return {...action,detail:'交原審理線重新核對材料、意見及時效。',next:'覆核後重新呈批，本輪不得再次退回。'}
    default:return {...action,detail:text[mode]}
  }
}
export function deskDecision(g:Game):Decision|null{
  const row=prompt(g)
  if(!row)return null
  const {c,role}=row,p=pendingPressure(c),id=me(g).id
  const grant=c.team!.members.findLast(m=>m.person===id&&m.role===role&&m.from<=g.w.t&&g.w.t<m.until)!
  const facts:Decision['facts']=[
    {key:'duty',section:'basis',label:'職責',value:c.primary+' · '+role},
    {key:'subject',section:'basis',label:'案由',value:title(g,c)},
    {key:'authority',section:'basis',label:'委派期限',value:date(grant.until)+' 交回授權'},
    {key:'materials',section:'attachment',label:'已入卷',value:readFile(g,c.id,id).length+' 件可閱材料'}]
  if(p)facts.push({key:'pressure',section:'position',label:'說情人',value:g.w.people[p.by].name+'要求擱置本案。'})
  // 本人答覆不扣時段或精力。只有獲准另行調閱時，才需要比較額外成本。
  if(role==='調查'&&['初核','立案','調查'].includes(c.stage)&&reviewPermission(g,c,id).allowed)
    facts.push({key:'reviewCost',section:'basis',label:'另行調閱',value:'每次 1 個時段、'+reviewCost(g.w.difficulty)+' 點精力。查閱已入卷材料與本次答覆均不扣時段或精力。'})
  return {kind:'辦案',title:p?'有人來說情':role==='批准'?'案件呈請核簽':role==='審理'?'審理意見待簽':'立案調查分工',
    body:p?'請決定如何回應私下請託。處理經過會記入卷宗。':
      '請先到「紀律」的「承辦卷宗」查閱本案材料，再依分工答覆。',
    facts,
    options:choices(c,role).map(mode=>option(g,c,mode))}
}
function log(s:Society,c:FileCase,role:CaseRole,id:number,mode:Mode,body:string,channel?:Channel,worker?:number){
  const t=s.w.t,f=work(c),source=c.id+'/handling/'+f.actions.length
  const p=s.w.people[id],actors=[officer(id),unit(c.primary)]
  if(worker!==undefined)actors.push(officer(worker))
  const links=[c.origins[0].fact,...(c.team?.members.filter(m=>(m.person===id||m.person===worker)&&m.from<=t&&t<m.until).map(m=>m.source)??[])]
  const day=Math.max(firstDay(t),...links.map(k=>s.book.facts[k].day??firstDay(t)))
  record(s,{id:source,at:t,day,subject:id,actors,kind:mode,office:tenure(s.w,p),links,text:body},actors)
  f.actions.push({key:group(c,role),person:id,mode,at:t,source,channel,text:body,...(worker===undefined?{}:{worker})})
  journal(s,c,mode==='併案'||mode==='分案'?mode+'批示':mode,body,id,source,day)
  return source
}
function decision(s:Society,c:FileCase,id:number,role:CaseRole,mode:Mode){
  if(teamDuty(s,c,id)!==role)throw denied()
  const state=work(c),p=s.w.people[id],pressure=pendingPressure(c)
  const source=log(s,c,role,id,mode,p.name+' · '+text[mode])
  if(mode==='申請迴避'){
    leaveCase(s,c,id,true)
    syncTeam(s,c)
    return
  }
  if(mode==='包庇'||mode==='選擇性處理'){
    if(pressure)pressure.answer=source
    inspectionCredit(s,id,source,'失誤','不當介入',c.id)
    // 先登記同案迴避。上級接手會一併收回全組授權，不能在移交後才查找有效委派。
    leaveCase(s,c,id,true)
    interfere(s,c,id,mode,true)
    syncTeam(s,c)
    return
  }
  if(mode==='拒絕請託'||mode==='登記干預'){
    if(!pressure)throw denied()
    pressure.answer=source
    if(mode==='登記干預'){
      const f=s.book.facts[pressure.source]
      const place=regions.find(x=>regionKey(x.id)===(f.office?.region??f.place))?.id??c.origins[0].place
      lodge(s,{fact:pressure.source,subject:pressure.by,cause:'關聯案件',issue:'干預案件',place,at:s.w.t,mandatory:true,via:c.id})
      c.escalated=true
      c.next=s.w.t+1
      inspectionCredit(s,id,source,'立功','排除干預',c.id)
    }
    return
  }
  if(mode==='退補'||mode==='退回重審'){
    const review=mode==='退回重審'
    if(review){state.reviewed=epoch(c);c.stage='審理'}
    else{state.returned=epoch(c);c.stage='調查';c.channel=0}
    c.next=s.w.t+1
    // 退補沿用本輪卷宗，補核後另送本人確認，不得重複執行尚未核准的處分。
    if(!review)c.recheck=Object.keys(s.book.files[c.id].pieces).length
    syncTeam(s,c)
  }
  if(mode==='呈請督辦'){
    state.escalated=true;c.escalated=true
    c.next=s.w.t+1
  }
  inspectionCredit(s,id,source,'稱職','覆核程序',c.id)
}
export function answerDesk(g:Game,id:string){
  const row=prompt(g)
  if(!row)throw denied()
  const {c,role}=row,mode=choices(c,role).find(m=>option(g,c,m).id===id)
  if(!mode)throw denied()
  decision(g,c,me(g).id,role,mode)
  note(g,'辦案',labels[mode]+'。'+text[mode])
}

// 同組成員以自己的委派和署名辦理。委託人的分工留回執，不另替本人送覆核或簽署意見。
function delegateReview(g:Game,c:FileCase,role:CaseRole){
  const id=me(g).id,members=assigned(g,c,role)
  const personal=members.find(m=>m.person===id),other=members.find(m=>m.person!==id)
  if(!personal||!other||role==='批准')throw denied()
  const rows=work(c).actions
  const body=title(g,c)+'由同組'+role+'人員'+g.w.people[other.person].name+'依其原有委派核閱及具名。'
  const source=delegated(g,'辦案',c.id+'-'+rows.length,officer(other.person),body,[personal.source,other.source])
  const text=g.book.facts[source].text
  rows.push({key:group(c,role),person:id,mode:'委託核閱',at:g.w.t,source,text})
  journal(g,c,'委託核閱',text,other.person,source,g.book.facts[source].day)
  inspectionCredit(g,id,source,'稱職','覆核程序',c.id)
}

function canAudit(s:Society,c:FileCase,id:number){
  return ['初核','立案','調查'].includes(c.stage)&&!pendingPressure(c)&&
    !c.handling?.actions.some(a=>a.key===group(c,'調查')&&a.mode==='循款協查')&&
    reviewPermission(s,c,id).allowed&&auditPivots(s,c,id).length>0
}
function conductAudit(s:Society,c:FileCase,id:number){
  const {count,cross}=auditTransfers(s,c,id)
  const body=count?'已按管轄分送或補入 '+count+' 筆具名線索，其中 '+cross+' 筆另送其他機關。各卷分別查證。':'已核對付款企業，未收到可另行移送的新材料。'
  const source=log(s,c,'調查',id,'循款協查',body)
  inspectionCredit(s,id,source,'稱職','交叉查證',c.id)
  return body
}
// 自治承辦者使用同一案卷與資格檢查。普通的案情核閱由機關按查核表完成。
export function processDesk(s:Society,c:FileCase){
  const role=teamRole(c)
  if(!role)return false
  if(role==='調查'&&c.stage==='初核'&&autoArrange(s,c))return true
  const g='start' in s?s as Game:undefined
  const members=c.team!.members.filter(m=>m.role===role&&m.from<=s.w.t&&s.w.t<m.until&&teamDuty(s,c,m.person)===role)
  // 玩家有權函調時留給本人決定。限卷協查人員不取代原承辦，自治成員也須具備兩份不同來源的原件。
  if(role==='調查'&&(c.stage==='立案'||c.stage==='調查')&&c.origins.some(o=>o.deal)&&
    !members.some(m=>m.person===s.w.player&&!m.assistance)&&!pendingPressure(c)){
    for(const {person} of members){
      if(!canAudit(s,c,person))continue
      conductAudit(s,c,person)
      break
    }
  }
  for(const {person} of members){
    if(g&&person===s.w.player&&urgent(g,c,role))return true
    if(done(c,person,role))continue
    const officer=s.w.people[person],pending=pendingPressure(c)
    if(pending&&person!==s.w.player&&!members.some(m=>m.person===s.w.player)){
      const hide=!c.origins.some(o=>o.issue==='干預案件')&&officer.integrity<40&&
        roll(s.w.seed,person,c.at,1005,100)<40-officer.integrity
      decision(s,c,person,role,hide?'包庇':officer.integrity>=60?'登記干預':'拒絕請託')
      if(hide)return true
    }
    if((role==='調查'&&c.stage==='立案'||role==='審理'&&c.stage==='審理'||role==='批准')&&
      !done(c,person,role)&&teamDuty(s,c,person)===role){
      if(person===s.w.player&&g)delegateReview(g,c,role)
      else decision(s,c,person,role,role==='調查'?'整理報告':role==='審理'?'送覆核':'核簽')
    }
  }
  return false
}
export function supervisionTick(s:Society){
  const id=s.w.player,post='start' in s&&id!==null?inspectionPost(s,id):undefined
  let hiring=false
  for(const key of s.cases.active){
    const c=s.cases.files[key]
    if(!hiring&&post&&applicationWindow(s,c)&&opening(s,c,post))hiring=true
    if(!c.team||!teamRole(c))continue
    if(c.pressure&&!reported(s,c)&&!c.handling?.pressure){
      const f=s.book.facts[c.pressure]
      if(f?.subject!==undefined&&f.kind==='私下施壓')work(c).pressure={by:f.subject,source:f.id}
    }
    if('start' in s&&s.w.player!==null&&c.team.members.some(m=>m.person===s.w.player&&m.from===s.w.t&&m.until>s.w.t)){
      const role=teamDuty(s,c,s.w.player)
      if(role)note(s as Game,'辦案分工',c.primary+'委派你擔任'+title(s,c)+'的'+role+'。點選紀律查閱承辦卷宗。')
    }
  }
  if(hiring&&s.inspectionCareer&&s.inspectionCareer.invited!==s.w.t){
    s.inspectionCareer.invited=s.w.t
    note(s as Game,'辦案補缺','本期有承辦或協查名額。可到「紀律」申請，略過後按程序派員。')
  }
}
const inspectionMark=(g:Game,id:number,place:number)=>'inspect-'+id+'-'+place+'-'+g.w.t
function scopePlaces(g:Game,post?:InspectionPost){
  if(!post?.qualified||!['調查','承辦','主管'].includes(post.role)||inspectionMission(g,post.person)||
    isCentral(post.place)&&post.tour!==undefined)return []
  return activeRegions(g.w).flatMap(place=>{
    if(place.id!==post.place&&!directArea(post.place,place.id))return []
    if(g.book.facts[inspectionMark(g,post.person,place.id)])return []
    return [{place:place.id,name:placeName(place.id,g.w.t)}]
  })
}
function canInspect(g:Game,post:InspectionPost,subject:number,conductAt:number,day=firstDay(g.w.t)){
  const j=jurisdiction(g,subject,g.w.t,day,{conductAt})
  return j.channels.some(x=>x.place===jurisdictionCode(post.place)&&x.kind===post.kind&&x.power==='調查')
}
// 調任者按現職列名。行政監察依行為時職務分管，原件仍留在當時任職地。
function formerAreas(g:Game,post:InspectionPost,subject:number){
  if(post.kind!=='行政監察')return []
  const {w}=g
  return w.people[subject].terms.flatMap(q=>{
    if(q.to===undefined||q.to>w.t||q.to<=Math.max(0,q.from))return []
    const place=w.seats[q.seat].place
    if(place!==post.place&&!directArea(post.place,place))return []
    return canInspect(g,post,subject,q.to-1)?[place]:[]
  })
}
function directory(g:Game,post:InspectionPost,place?:number){
  const {w}=g,t=w.t
  const rows=scopePlaces(g,post).filter(o=>place===undefined||o.place===place)
    .map(o=>({...o,people:[] as {id:number;name:string}[]}))
  if(!rows.length)return []
  const areas=new Map(rows.map(o=>[o.place,o]))
  // 行政監察須核對已調出轄區者。仍在轄區者只在現地列一次，核閱後不能再從原地點名。
  const seats=post.kind==='行政監察'?w.seats:rows.flatMap(o=>index(w).byPlace[o.place])
  for(const v of seats){
    if(v.person===null)continue
    const p=w.people[v.person],term=p?.terms.at(-1),here=areas.has(v.place)
    if(!here&&(v.place===post.place||directArea(post.place,v.place)||
      !p?.terms.some(q=>q.to!==undefined&&areas.has(w.seats[q.seat].place))))continue
    // 只核公開任職和制度。不能按私下拘束、在查案件或有無線索增減名單。
    if(!term||p.seat!==v.id||term.seat!==v.id||p.assignment||term.from>t||t>=(term.to??Infinity)||
      !activePost(v,t)||relatedOfficer(g,post.person,p.id)||post.kind==='黨紀'&&!p.party)continue
    const current=here&&canInspect(g,post,p.id,t)
    const prior=current?undefined:formerAreas(g,post,p.id).at(-1)
    if(!current&&prior===undefined)continue
    const area=areas.get(here?v.place:prior!)
    area?.people.push({id:p.id,name:p.name+' · '+(here?personPost(w,p):'已調離')+(current?'':' · 僅核原任期')})
  }
  return rows.filter(o=>o.people.length)
}
function inspect(g:Game,id:number,a:DeskAction){
  const p=inspectionPost(g,id),place=a.place
  if(!p||place===undefined||g.w.t!==a.at||inspectionMission(g,id))throw denied()
  const marker=inspectionMark(g,id,place)
  if(g.book.facts[marker])throw Error('本期已核閱當地資料。再次核查請等候下一期。')
  const list=directory(g,p,place)[0]
  if(!list||a.person!==undefined&&!list.people.some(v=>v.id===a.person))throw denied()
  // 僅追查本次名單內各人的原任期，不能順帶核查原任地的其他人。每筆仍按實際行為時點核權。
  const targets=new Map<number,Set<number>>()
  for(const person of list.people){
    if(a.person!==undefined&&a.person!==person.id)continue
    for(const area of [place,...formerAreas(g,p,person.id)]){
      if(!targets.has(area))targets.set(area,new Set())
      targets.get(area)!.add(person.id)
    }
  }
  const available=Array.from(targets).flatMap(([area,people])=>inspectOrigins(g,area,'主動監督',a.person,o=>{
    if(!people.has(o.subject)||originConflict(g,id,o))return false
    const day=Math.max(firstDay(g.w.t),g.book.facts[o.fact].day??0)
    return canInspect(g,p,o.subject,originConductAt(g,o),day)
  }))
  const actors=[officer(id),unit(p.title)],at=g.w.t
  const message=placeName(place,at)+' · '+(available.length?'移送 '+available.length+' 筆可查線索，等待分工。':'本次核閱沒有查得可另送的線索。')
  const day=Math.max(firstDay(at),...available.map(o=>g.book.facts[o.fact].day??0))
  record(g,{id:marker,at,day,kind:'主動監督',subject:id,text:message,place:regionKey(place),actors,
    office:tenure(g.w,me(g)),links:available.map(o=>o.fact)},actors)
  for(const o of available)lodge(g,o)
  note(g,'主動監督',message)
  if(available.length)inspectionCredit(g,id,marker,'稱職')
}
export function reviewPermission(g:Society,c:FileCase,id:number){
  return permission(g,c,id,'核閱')
}
function permission(g:Society,c:FileCase,id:number,mode:'調取'|'談話'|'核閱',request=false){
  const team=assigned(g,c),seat=team.find(m=>m.person===id),a=agency(c),post=inspectionPost(g,id)
  const role=post?.tour!==undefined||seat?.assistance?'借調':post?.role==='派駐'?'派駐':'承辦'
  const j=scope(g,c)
  const issuer=role==='派駐'&&!!seat&&mode==='核閱'&&(request||!!c.handling?.actions.some(a=>
    a.person===id&&a.mode==='報請核閱'&&a.key===group(c,'調查')&&g.book.facts[a.source]?.links?.includes(seat.source)))
  // 按既有委派查核普通取證。借調、派駐本身不擴大權限，超出委派範圍的措施另送原機關。
  return measureDecision(j,a.kind,mode,{
    phase:c.filed===undefined?'初核':'立案',role,authorized:!!seat,issuer,approved:!!seat&&role==='承辦',
    team:team.length,written:true,important:!!c.escalated,monitoring:mode==='談話',
    task:seat?{subject:j.subject,region:a.region,kind:a.kind,fromDay:firstDay(seat.from),
      untilDay:firstDay(seat.until),measures:['核閱']}:undefined})
}
// 主管只看分工，不把含首位對象的內部卷號送往前端。以不重複的立卷序次編成主管自己的交辦號。
// 代號不授權。每次接單重新檢查在職、迴避、當前清單、具名承辦人、案卷版本與措施。
function docket(g:Game,c:FileCase){
  return deskKey(g,c,me(g).id,'docket')
}
export function assignedFile(g:Game,key:string){
  const rows=actorFiles(g).filter(({c})=>docket(g,c)===key)
  if(rows.length!==1)throw denied()
  return rows[0]
}
export function inquiryView(g:Game,file:string,version:number){
  const {c}=assignedFile(g,file)
  if(c.revision!==version)throw denied()
  const others=actorFiles(g).map(({c})=>({file:docket(g,c),c}))
  return {file,version,actor:me(g).id,sheets:evidenceNetwork(g,{file,c},others)}
}
function deskKey(g:Society,c:FileCase,id:number,kind:'dispatch'|'docket'|'opening'='dispatch'){
  const serial=Number(c.id.split('-')[2])
  if(!Number.isSafeInteger(serial)||serial<0)throw denied()
  return kind+'-'+roll(g.w.seed,serial,kind==='dispatch'?0:kind==='docket'?1:2,1337+id,0x100000000)
}
// 未委派者只能收到機關內的補缺通知，不附當事人、案由、案卷號或收件時日。
function invitations(g:Game,post?:InspectionPost){
  if(g.ended||!post?.qualified||!['承辦','調查','派駐'].includes(post.role)||inspectionMission(g,post.person))return []
  const choices=g.cases.active.flatMap(key=>{
    const c=g.cases.files[key],mode=opening(g,c,post)
    if(!mode)return []
    const action:DeskAction={type:'oversight',mode,at:g.w.t,file:deskKey(g,c,post.person,'opening'),version:c.revision}
    return [{c,action}]
  })
  return choices
}
function apply(g:Game,id:number,a:DeskAction){
  const matches=invitations(g,inspectionPost(g,id)).filter(({action})=>
    action.file===a.file&&action.version===a.version&&action.mode===a.mode)
  if(matches.length!==1||a.person!==undefined||a.place!==undefined||a.channel)throw denied()
  const {c,action}=matches[0]
  if(action.mode!=='申請協查'&&action.mode!=='申請承辦')throw denied()
  const seat=acceptOpening(g,c,id,action.mode)
  const body=c.primary+'核准'+labels[a.mode]+(seat.assistance?'，限本卷核閱，取證措施交上級承辦':'')+'，本次委派至 '+date(seat.until)+' 交回。'
  log(g,c,'調查',id,a.mode,body)
  note(g,'辦案分工',body)
}
function deployed(s:Society){
  const ids=new Set<number>()
  for(const key of s.cases.active)for(const a of s.cases.files[key].handling?.actions??[]){
    if(a.at===s.w.t&&a.worker!==undefined)ids.add(a.worker)
  }
  return ids
}
function dispatch(g:Game,id:number){
  const post=inspectionPost(g,id)
  if(post?.role!=='主管'||!post.qualified||g.ended)return []
  const occupied=deployed(g)
  return g.cases.active.flatMap(k=>{
    const c=g.cases.files[k]
    if(c.handling?.actions.some(o=>o.worker!==undefined&&o.at===g.w.t))return []
    const members=management(g,c,id).filter(worker=>!occupied.has(worker)&&reviewPermission(g,c,worker).allowed)
    if(!members.length)return []
    const ticket=deskKey(g,c,id)
    const actions=members.map(person=>{
      const p=g.w.people[person],job=inspectionPost(g,person)!
      const choices=avenues.map(channel=>({label:label[channel],description:text.交辦,action:{
        type:'oversight',mode:'交辦',at:g.w.t,file:ticket,version:c.revision,channel,person
      } satisfies DeskAction}))
      return {person,name:p.name+' · '+job.role+' · '+p.field,choices}
    })
    const plans=arrangements(g,c,id).map(other=>routingOrder(g,id,c,other))
    const batches=assignments(g,id,c,members,occupied)
    return [{id:ticket,name:date(c.at)+'收件 · '+c.stage+' · '+c.origins[0].issue,actions,plans,batches}]
  })
}
const directions:[Channel,Channel][]=[['查帳','職權'],['職權','現場'],['反證','談話']]
// 主管只按收件登記核對共同事項，不依交易人脈或同批移交的封面猜測關聯。
function sameMatter(s:Society,c:FileCase,b:FileCase){
  return c.origins.some(o=>b.origins.some(q=>o.fact===q.fact&&!!s.book.facts[o.fact].payment||
    !!o.deal&&o.deal===q.deal||o.work!==undefined&&o.work===q.work))
}
// 函查核實的是共同付款人，足以分組核對，不能單憑同一企業併案或連帶歸責。
function registeredTransfer(s:Society,c:FileCase,b:FileCase){
  return c.entries.some(e=>e.source&&s.book.facts[e.source]?.kind==='協查回函'&&
    b.entries.some(v=>v.source===e.source&&v.at===e.at))
}
function assignments(g:Game,id:number,c:FileCase,members:number[],occupied:Set<number>){
  const choices:{label:string;description:string;action:DeskAction}[]=[]
  const available=(q:FileCase)=>teamSize(g,q)>1&&!pendingPressure(q)&&!q.handling?.actions.some(o=>o.worker!==undefined&&o.at===g.w.t)
  if(!available(c))return choices
  const related=c.related.map(k=>g.cases.files[k]).filter(q=>q&&q.primary===c.primary&&
    (sameMatter(g,c,q)||registeredTransfer(g,c,q))&&available(q))
  for(const other of [c,...related]){
    const seconds=other===c?members:management(g,other,id).filter(w=>!occupied.has(w)&&reviewPermission(g,other,w).allowed)
    for(const person of members)for(const assistant of seconds){
      if(assistant===person)continue
      for(const [channel,second] of directions){
        const action:DeskAction={type:'oversight',mode:'專案分組',file:deskKey(g,c,id),at:g.w.t,version:c.revision,person,assistant,channel,
          ...(other===c?{}:{related:deskKey(g,other,id),relatedVersion:other.revision})}
        const name=other===c?'本卷分組':'關聯卷 · '+date(other.at)+'收件 · '+other.origins[0].issue
        choices.push({label:name+' · 甲組'+g.w.people[person].name+'負責'+channel+'、乙組'+g.w.people[assistant].name+'負責'+second,
          description:text.專案分組,action})
      }
    }
  }
  return choices
}
function collect(s:Society,c:FileCase,channel:Channel,id:number){
  const prior=new Set(Object.keys(s.book.files[c.id].pieces)),n=seek(s,c,channel,id)
  return {prior,n}
}
function proveWork(s:Society,c:FileCase,id:number,source:string,{prior,n}:ReturnType<typeof collect>){
  if(!n)return
  // 只記本次新增原件實際核對的爭點，後來的收件人不能重領另一位成員的補正紀錄。
  const rows=findings(s,c).filter(r=>r.pieces.some(k=>!prior.has(k)))
  const fix=rows.some(r=>r.references.some(ref=>!prior.has(ref.piece)&&
    (r.excluded.length>0&&s.book.facts[ref.fact].kind==='更正'||r.liability==='澄清'&&
      ['更正','工程追蹤','反證'].includes(s.book.facts[ref.fact].kind))))
  const verified=rows.some(r=>r.sources.length>=2)
  inspectionCredit(s,id,source,fix?'立功':'稱職',fix?'補正錯誤':verified?'交叉查證':'覆核程序',c.id)
}
function plan(g:Game,id:number,a:DeskAction){
  const rows=dispatch(g,id).flatMap(r=>r.batches).filter(({action:q})=>q.file===a.file&&q.version===a.version&&
    q.related===a.related&&q.relatedVersion===a.relatedVersion&&q.person===a.person&&q.assistant===a.assistant&&q.channel===a.channel)
  if(rows.length!==1||a.place!==undefined)throw denied()
  const resolve=(key:string)=>{
    const matches=g.cases.active.map(k=>g.cases.files[k]).filter(c=>deskKey(g,c,id)===key)
    if(matches.length!==1)throw denied()
    return matches[0]
  }
  const left=resolve(a.file!),right=a.related?resolve(a.related):left,[first,second]=directions.find(d=>d[0]===a.channel)!
  const groups=[[left,right,'甲',a.person!,first],[right,left,'乙',a.assistant!,second]] as const
  const at=g.w.t,source=left.id+'/project/'+left.revision,links=groups.map(([c,,,person])=>assigned(g,c).find(m=>m.person===person)!.source)
  const day=Math.max(firstDay(at),...links.map(k=>g.book.facts[k].day??0))
  const actors=[officer(id),unit(left.primary)]
  record(g,{id:source,kind:'專案批示',actors,at,day,links,office:tenure(g.w,me(g)),text:rows[0].label},actors)
  const summary:string[]=[]
  for(const [c,peer,group,worker,channel] of groups){
    // 甲組取得的新原件可能顯示乙組成員應當迴避。已核的批示和甲組收件保留，乙組不得續查。
    if(teamDuty(g,c,worker)!=='調查'||!reviewPermission(g,c,worker).allowed){
      const body=group+'組 · '+g.w.people[worker].name+'的委派或核閱條件已有變動，暫停取證，交機關另派。'
      log(g,c,'批准',id,'專案分組',body,channel,worker)
      summary.push(body)
      continue
    }
    const result=collect(g,c,channel,worker),{n}=result
    const body=group+'組 · '+g.w.people[worker].name+' · '+label[channel]+'，'+(n?'補入 '+n+' 件。':'無新材料。')
    const receipt=log(g,c,'批准',id,'專案分組',body,channel,worker)
    ;(work(c).projects??=[]).push({source,peer:peer.id,at,group,channel,worker})
    proveWork(g,c,worker,receipt,result)
    summary.push(body)
  }
  syncTeam(g,left)
  if(left!==right)syncTeam(g,right)
  inspectionCredit(g,id,source,'稱職','覆核程序',left.id)
  note(g,'專案分組',summary.join(' '))
}
// 分管主管依兩份收件登記核定初核範圍。案件已立、已通知本人、舊案重查、干預待查或指定提辦均維持原程序。
// 只由收件較早的一卷承接，分出時保留原來的首位。不得翻轉兩卷順序或反覆拆併來延後調查。
function eligibleRegister(s:Society,c:FileCase){
  return c.stage==='初核'&&c.filed===undefined&&!c.reopening&&!c.trial&&!c.splitFrom&&!c.archived?.length&&
    !c.pressure&&!c.handling?.pressure&&!c.escalated&&!c.designation&&!c.hold&&
    !c.entries.some(e=>e.kind==='分案')&&!c.origins.some(o=>o.issue==='干預案件'||o.cause==='自報')&&
    !c.subjects.some(id=>s.cases.notified[id]?.includes(c.id))&&
    !c.handling?.actions.some(a=>a.at===s.w.t)
}
function arrangements(s:Society,c:FileCase,id:number):(FileCase|undefined)[]{
  if(!c.related.length||!eligibleRegister(s,c)||!management(s,c,id).length)return []
  if(c.subjects.length===2)return c.entries.some(e=>e.kind==='併案'&&e.at<s.w.t)?[undefined]:[]
  if(c.subjects.length!==1||c.entries.some(e=>e.kind==='併案'))return []
  const a=agency(c),first=s.cases.active.indexOf(c.id)
  return c.related.map(k=>s.cases.files[k]).filter(b=>{
    if(!b||b.subjects.length!==1||b.subjects[0]===c.subjects[0]||s.cases.active.indexOf(b.id)<=first||
      c.primary!==b.primary||!eligibleRegister(s,b))return false
    const second=agency(b)
    // 同一批審計封面下可能是兩百筆獨立收據。只用登記所指的同一給付、約定或工程。
    // 未揭露的證言或人脈不作為選單提示。
    return a.kind===second.kind&&a.region===second.region&&a.place===second.place&&
      sameMatter(s,c,b)&&!!management(s,b,id).length
  })
}
function routingOrder(g:Game,id:number,c:FileCase,other?:FileCase){
  const mode=other?'併案':'分案'
  const action:DeskAction={type:'oversight',mode,at:g.w.t,file:deskKey(g,c,id),version:c.revision,
    ...(other?{related:deskKey(g,other,id),relatedVersion:other.revision}:{})}
  const label=labels[mode]+(other?' · '+date(other.at)+'收件 · '+other.origins[0].issue:'')
  return {label,description:text[mode],action}
}
function changeFiles(s:Society,id:number,c:FileCase,other?:FileCase){
  const mode=other?'併案':'分案'
  const body=other?'同一事項兩份來件併案初核，原委派收回後重新分工。':'後併來件另立新卷，兩件均續辦初核。'
  const source=log(s,c,'批准',id,mode,body)
  if(other){
    journal(s,other,'移併批示',body,id,source)
    mergeFiles(s,c,other)
    c.next=s.w.t+2
  }else{
    const child=splitInquiry(s,c,c.subjects[1],body)
    journal(s,child,'分案批示',body,id,source)
  }
  if(s.w.player===id&&'start' in s)note(s as Game,'案件分工',body)
}
function routeFiles(g:Game,id:number,a:DeskAction){
  const permitted=dispatch(g,id).flatMap(r=>r.plans).filter(p=>p.action.mode===a.mode&&p.action.file===a.file&&
    p.action.version===a.version&&p.action.related===a.related&&p.action.relatedVersion===a.relatedVersion)
  if(permitted.length!==1)throw denied()
  const registered=(key:string)=>{
    const matches=g.cases.active.map(k=>g.cases.files[k]).filter(c=>deskKey(g,c,id)===key)
    if(matches.length!==1)throw denied()
    return matches[0]
  }
  const c=registered(a.file!),other=a.related?registered(a.related):undefined
  changeFiles(g,id,c,other)
}
function autoArrange(s:Society,c:FileCase){
  if(!c.related.length||!s.inspectionCareer||!eligibleRegister(s,c))return false
  if(c.subjects.length===1&&!c.origins.some(o=>o.deal||o.work!==undefined||s.book.facts[o.fact].payment))return false
  const supervisors=inspectors(s,inspectionArea(agency(c).place),'主管')
  for(const {person} of supervisors){
    for(const other of arrangements(s,c,person)){
      if(person===s.w.player||s.w.player!==null&&arrangements(s,c,s.w.player).includes(other))return false
      // 合辦同款或同一工程的相同問題。後續發現涉及不同職責或屬地時，分卷續核。
      if(other?!c.origins.some(o=>other.origins.some(q=>o.fact===q.fact&&!!s.book.facts[o.fact].payment||
        o.deal!==undefined&&o.deal===q.deal||o.work!==undefined&&o.work===q.work&&o.issue===q.issue&&o.place===q.place)):
        !c.origins.some(o=>o.subject!==c.subjects[0]&&(o.place!==c.origins[0].place||o.issue!==c.origins[0].issue)))continue
      changeFiles(s,person,c,other)
      return true
    }
  }
  return false
}
function allocate(g:Game,a:DeskAction,id:number){
  const matches=g.cases.active.map(key=>g.cases.files[key]).filter(c=>deskKey(g,c,id)===a.file)
  const c=matches.length===1?matches[0]:undefined,worker=a.person
  if(!c||a.place!==undefined||c.revision!==a.version||worker===undefined||!a.channel||
    !dispatch(g,id).some(v=>v.id===a.file&&v.actions.some(o=>o.person===worker))||
    !permission(g,c,worker,'核閱').allowed)throw denied()
  const result=collect(g,c,a.channel,worker),{n}=result
  const body='已交'+g.w.people[worker].name+label[a.channel]+'，'+(n?'補入 '+n+' 件原件或筆錄。':'沒有新增材料。')
  const source=log(g,c,'批准',id,'交辦',body,a.channel,worker)
  proveWork(g,c,worker,source,result)
  note(g,'交辦',body)
  syncTeam(g,c)
}
function options(g:Game,c:FileCase,role:CaseRole){
  const id=me(g).id,actions:{label:string;description:string;action:DeskAction}[]=[]
  const state=c.handling
  const add=(mode:Mode,channel?:Channel)=>{
    const action:DeskAction={type:'oversight',mode,at:g.w.t,file:docket(g,c),version:c.revision,...(channel?{channel}:{})}
    actions.push({label:channel?label[channel]:labels[mode],description:text[mode],action})
  }
  if(role==='調查'&&['初核','立案','調查'].includes(c.stage)){
    const check=permission(g,c,id,'核閱')
    if(!check.allowed&&permission(g,c,id,'核閱',true).allowed)add('報請核閱')
    if(check.allowed&&canAudit(g,c,id))add('循款協查')
    if(check.allowed)for(const ch of avenues){
      if(!state?.actions.some(o=>o.key===group(c,role)&&o.channel===ch&&o.person===id))add('調閱',ch)
    }
  }
  if(role==='調查'&&['初核','立案','調查'].includes(c.stage)&&!pendingPressure(c)){
    for(const mode of ['會商','調取','談話'] as const){
      if(state?.actions.some(r=>r.key===group(c,role)&&r.mode===mode))continue
      if(mode==='會商'?assigned(g,c).length>=2&&reviewPermission(g,c,id).allowed:permission(g,c,id,mode).allowed)add(mode)
    }
  }
  if(!urgent(g,c,role)){
    add('申請迴避')
    if(!state?.escalated&&!c.escalated)add('呈請督辦')
    if(!done(c,id,role)&&!c.origins.some(o=>o.issue==='干預案件')){
      add('選擇性處理')
      add('包庇')
    }
  }
  return actions
}
// 只調整本人另行調閱及主動監督的精力。簽收、迴避、證據及法定程序四檔一致。
export function deskAction(g:Game,a:DeskAction){
  const id=me(g).id,t=g.w.t
  if(g.ended||a.at!==t||!inspectionPost(g,id))throw denied()
  const q=prompt(g)
  if(q&&docket(g,q.c)!==a.file||!q&&(g.w.offer||g.agenda.length))throw Error('請先處理本期的待辦。')
  const needs=a.mode!=='申請迴避'
  const cost=a.mode==='調閱'||a.mode==='提請監督'?reviewCost(g.w.difficulty):2
  if(needs&&(g.visits.length>=3||g.energy<cost))throw Error('本期時段或精力不足。')
  if(a.mode!=='專案分組'&&(a.assistant!==undefined||a.mode!=='併案'&&(a.related!==undefined||a.relatedVersion!==undefined)))throw denied()
  if(a.mode==='申請承辦'||a.mode==='申請協查'){
    if(q)throw denied()
    apply(g,id,a)
  }else if(a.mode==='專案分組'){
    if(q)throw denied()
    plan(g,id,a)
  }else if(a.mode==='併案'||a.mode==='分案'){
    if(q||a.channel!==undefined||a.person!==undefined||a.place!==undefined)throw denied()
    routeFiles(g,id,a)
  }else if(a.mode==='交辦'){
    if(q)throw denied()
    allocate(g,a,id)
  }else if(a.mode==='提請監督'){
    if(a.file||a.version!==undefined||a.channel)throw denied()
    inspect(g,id,a)
  }else{
    if(!a.file)throw denied()
    const {c,role}=assignedFile(g,a.file)
    if(a.version!==c.revision||a.place!==undefined||a.person!==undefined||
      !options(g,c,role).some(r=>r.action.mode===a.mode&&r.action.channel===a.channel))throw denied()
    const ch=a.mode==='調閱'?a.channel:a.mode==='調取'?'查帳':a.mode==='談話'?'談話':a.mode==='會商'?'反證':undefined
    if(ch){
      if(a.mode==='調取'||a.mode==='談話'){
        journal(g,c,'取證報批','依當期制度覆核本案分工、對象與手續。准予'+a.mode+'，製作書面紀錄。'+
          (a.mode==='談話'?'留存錄音錄影。':''),id)
      }
      const result=collect(g,c,ch,id),{n}=result
      const prefix=a.mode==='會商'?'與'+assigned(g,c).filter(m=>m.person!==id).map(m=>g.w.people[m.person].name).join('、')+'會商，核對有利原件':
        a.mode==='調閱'?label[ch]:'經批准'+a.mode
      const body=prefix+' · '+(n?'取得 '+n+' 件材料。':'未找到新材料。')
      const source=log(g,c,role,id,a.mode,body,ch)
      proveWork(g,c,id,source,result)
      note(g,'核閱',body)
      syncTeam(g,c)
    }else if(a.mode==='循款協查'){
      note(g,'循款協查',conductAudit(g,c,id))
    }else if(a.mode==='報請核閱'){
      const body=c.primary+'核准本次派駐委派核閱本案既有材料，限本卷、本對象及委派有效期間。'
      log(g,c,role,id,a.mode,body)
      note(g,'派駐批准',body)
    }else decision(g,c,id,role,a.mode)
  }
  if(needs){g.visits.push(-1);g.energy-=cost}
}
export function deskView(g:Game){
  const id=me(g).id,post=inspectionPost(g,id)
  const career=inspectionCareerView(g,id)
  const files=actorFiles(g).map(({c,role})=>{
    const pieces=readFile(g,c.id,id)
    const readable=new Set(pieces.map(p=>p.id))
    const members=c.team!.members.filter(m=>teamDuty(g,c,m.person)===m.role&&m.from<=g.w.t&&m.until>g.w.t)
    const personal=members.find(m=>m.person===id)!
    const lines=visibleFindings(g,c,readable).filter(r=>r.pieces.length).map(r=>
      g.w.people[r.subject].name+' · '+r.issue+' · 初步核對'+r.liability+'。'+r.reasons.join(' '))
    const replies=role==='調查'?[]:hearings(g,c).flatMap(h=>h.submissions.map(r=>
      g.w.people[h.person].name+' · '+r.ground+' · '+r.answer))
    const disposition=role==='調查'||!['審理','批准'].includes(c.stage)?[]:hearings(g,c).flatMap(h=>
      h.rows.every(r=>r.pieces.every(k=>readable.has(k)))&&!(c.reports??[]).some(r=>r.subject===h.person&&!readable.has(r.source))?
        [recommendation(g,c,h)]:[])
    const history=c.entries.filter(a=>['政治協調','存疑介入','緩辦','協查回函','跨區移送','協查移送'].includes(a.kind)||
      c.handling?.actions.some(row=>row.source===a.source&&
        (row.person===id||['送覆核','整理報告','退補','退回重審','專案分組','循款協查'].includes(row.mode))))
      .map(a=>({date:date(a.at),kind:a.kind,text:a.text}))
    return {id:docket(g,c),version:c.revision,title:title(g,c),role,stage:c.stage,until:date(personal.until),
      agency:agency(c).name,route:c.routes.map(r=>date(r.at)+' · '+r.agency.name+' · '+r.reason),
      members:members.map(m=>g.w.people[m.person].name+' · '+m.role+(m.assistance?'（協查核閱）':m.project?'（專案）':'')),lines,replies,disposition,history,
      approval:[...agency(c).approval,...(role==='調查'?reviewPermission(g,c,id).reasons:[])],mandatory:urgent(g,c,role),options:options(g,c,role),
      materials:pieces.map(p=>({date:date(p.at),kind:p.kind,text:p.text}))}
  })
  const offers=invitations(g,post).map(({c,action},i)=>({
    action,label:labels[action.mode]+' · 第 '+(i+1)+' 份通知',
    description:(applicationWindow(g,c)?'本期補員，略過後由機關派員。':'')+
      (action.mode==='申請協查'&&!agency(c).designation?'直屬上級徵調同線人員。核准後限本卷核閱，取證措施交上級承辦，期間不可另接專案。':text[action.mode])}))
  if(g.w.national&&!g.ended&&post?.qualified&&post.tour===undefined&&['承辦','調查','派駐'].includes(post.role)&&
     !files.length&&!inspectionMission(g,id)){
    career.detail.push(offers.length?'本期有 '+offers.length+' 份補員通知。獲准委派後才可按分工閱卷。':
      post.role==='派駐'?'待命中。調查專案須有指定及個案委派，核閱另報派出機關。':
      '待命中。本機關有缺依分工派員，普通卷新收或交接時可申請補員。上級協查僅限獲准的個案。')
  }
  return {career,files,offers,dispatch:dispatch(g,id),visits:visitView(g,id),places:post?directory(g,post):[],cost:reviewCost(g.w.difficulty)}
}
