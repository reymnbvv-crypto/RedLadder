import {z} from 'zod'
import {balance,civicLabels} from './api.ts'
import type {FileCase,Origin} from './cases.ts'
import {inspectOrigins} from './detection.ts'
import {delegate,duty,inform,known,officer,openFile,readFile,receive,record,tenure,unit,withdraw,type Realm,type Actor} from './events.ts'
import {money} from './family.ts'
import {originConflict,relatedOfficer} from './interests.ts'
import {
  assignInspectionMission,eligibleInspectors,inspectionCredit,inspectionMission,inspectionPost,releaseInspectionMission,
  type InspectionKind,type InspectionPost
} from './inspectionCareer.ts'
import {holder,index,isCentral,local,placeName,prefecture,province,provincial,regionKey,activeRegions} from './officials/regions.ts'
import {regime,supervisionPlan} from './regimes.ts'
import type {Game} from './life.ts'
import type {Society} from './society.ts'
import {date,dayLabel,firstDay,limit,periodOf,roll} from './time.ts'

type Kind='巡視'|'巡察'|'派駐'
type Scope={kind:Kind;sender:number;target:number;field?:string;line:Exclude<InspectionKind,'籌備'>;special:boolean}
type Seat='組長'|'副組長'|'組員'|'派駐組長'
type Member={person:number;post:string;role:Seat;folder:string;from:number;until:number;left?:number}
type Phase='通知'|'進駐'|'報告'|'移交'|'整改'|'回訪'|'辦結'|'督辦'
type Period=ReturnType<typeof supervisionPlan>['periods'][number]
type Visit=Scope&{
  id:string;version:number;phase:Phase;from:number;next:number;until:number;folder:string
  team:Member[];avoid:number[];leads:Origin[];transfers:string[];seen:string[];minutes:string[];public:string[]
  before:number;metric:'safety'|'service';visits:number;round:number
  priorRounds?:{correction?:number;late?:number;reportDay?:number;monitor?:number;calendar?:string}[]
  feedbackDay?:number;planDay?:number;reportDay?:number;transferDay?:number;responded?:string
  entry?:number;monitor?:number;correction?:number;progress?:number;progressDay?:number;calendar?:string;status?:string;late?:number
}
export type VisitWorld={
  serial:number;rows:Record<string,Visit>;active:string[];byMember:Record<number,string[]>;byPlace:Record<number,string[]>
  last?:number
}
export const newVisits=():VisitWorld=>({serial:0,rows:{},active:[],byMember:{},byPlace:{}})
const modes=['參組','接待群眾','查閱資料','走訪工程','提出報告','移交','申請迴避','陳述現況','要求隱匿','提交方案','報告整改','實地回訪'] as const
export const visitSchema=z.strictObject({
  type:z.literal('patrol'),id:z.string().min(1).max(256),mode:z.enum(modes),version:z.int().nonnegative()
})
export type VisitAction=z.infer<typeof visitSchema>
type Mode=VisitAction['mode']
type Option={label:string;detail:string;action:VisitAction}
type Task={id:string;title:string;phase:string;role:string;summary:string;due?:string;team:string[];records:string[];actions:Option[]}
const option=(id:string,version:number,mode:Mode,label:string,detail:string):Option=>
  ({label,detail,action:{type:'patrol',id,version,mode}})
const denied=()=>Error('任務、現職或授權已變動，請核對本期分工。')
const label=(q:Scope,t:number)=>placeName(q.target,t)+(q.field?' · '+q.field+'部門':'')+' · '+(q.special?'工程專項':'')+q.kind
const measure=(v:Visit)=>civicLabels[v.metric]
const head=(m:Member)=>m.role==='組長'||m.role==='派駐組長'
const complete=(v:Visit)=>v.phase==='辦結'||v.phase==='督辦'
const phaseActive=(v:Visit)=>!complete(v)&&v.phase!=='整改'
const add=(list:string[],value:string)=>{if(!list.includes(value))list.push(value)}
const org=(v:Visit)=>unit(regionKey(v.sender)+'/'+v.line+'/'+v.kind)
const office=(v:Visit)=>unit(regionKey(v.target)+'/'+(v.field??'本地機關'))
const plan=(q:Scope,t:number)=>supervisionPlan(regime(t),q.sender,q.kind,q.line)

// 2009 年試行規定採工作日。未另提供當年調休表時僅能作週休二日的試算。
export function visitDue(start:number,period:Pick<Period,'unit'|'count'>,calendar:{closed?:number[];open?:number[]}={}){
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(period.count)||period.count<1)throw denied()
  const day=86_400_000,d=new Date(start*day)
  if(period.unit==='月'){
    const y=d.getUTCFullYear(),m=d.getUTCMonth()+period.count
    const last=new Date(Date.UTC(y,m+1,0)).getUTCDate()
    return Date.UTC(y,m,Math.min(last,d.getUTCDate()))/day
  }
  let end=start,left=period.count
  while(left>0){
    const weekday=new Date(++end*day).getUTCDay()
    if(calendar.open?.includes(end)||weekday!==0&&weekday!==6&&!calendar.closed?.includes(end))left--
  }
  return end
}

function host(s:Society,q:Scope,id:number){
  const p=s.w.people[id]
  if(!p||p.seat===null)return false
  const seat=s.w.seats[p.seat]
  return seat.place===q.target&&(!q.field||!seat.party&&seat.field===q.field)&&holder(s.w,seat,false)?.id===id
}
// 任期交接後，新的責任人承接單位的整改通知，不取得前任或反映人的個人材料。
function responsible(s:Society,q:Scope){
  const seats=index(s.w).byPlace[q.target]
    .filter(x=>q.field?!x.party&&x.field===q.field:x.chief)
    .sort((a,b)=>Number(!!b.party)-Number(!!a.party)||b.grade-a.grade||a.id-b.id)
  for(const x of seats){
    const p=holder(s.w,x,false)
    if(p&&!inspectionPost(s,p.id))return p.id
  }
}
function inScope(s:Society,q:Scope,o:Origin){
  if(o.place!==q.target||q.special&&o.work===undefined)return false
  if(!q.field)return true
  // 派駐及縣級部門巡察按原件當時的任職範圍。後任不會接手前任的個人責任。
  const p=s.w.people[o.subject],at=s.book.facts[o.fact].at
  const tour=p.assignment&&p.assignment.from<=at&&at<p.assignment.until?p.assignment:p.tours.findLast(x=>x.from<=at&&at<x.until)
  const term=tour??p.terms.findLast(x=>x.from<=at&&at<(x.to??Infinity))
  const seat=term&&s.w.seats[term.seat]
  return !!seat&&!seat.party&&seat.place===q.target&&seat.field===q.field
}
// 地域迴避在地方劇本按本人籍貫縣和受巡地市核對。同地機關派駐另核實際任職及親屬關係。
function avoidArea(s:Society,q:Scope,id:number){
  if(q.sender===q.target)return false
  const home=s.w.people[id].home
  return provincial(q.target)?province[home]===q.target:local(q.target)?home===q.target:prefecture[home]===q.target
}
function relatedToChief(s:Society,v:Visit,id:number){
  const chief=responsible(s,v)
  return chief!==undefined&&relatedOfficer(s,id,chief)
}
// 人事交接到下一次排程之間也必須失效。舊卷不因日後重新參團而恢復。
export function visitGrantCurrent(realm:Realm,file:string,person:number){
  const s=realm as Society
  if(!s.patrol||!file.startsWith('patrol/'))return true
  const v=s.patrol.rows[file.split('/回訪')[0]]
  const m=v?.team.find(x=>x.person===person&&x.folder===file&&x.left===undefined)
  return !!m&&validMember(s,v,m)
}
function canRead(s:Society,v:Visit,m:Member){
  return duty(s,v.folder,m.person)==='巡視'&&m.folder===v.folder&&m.left===undefined
}
function validMember(s:Society,v:Visit,m:Member){
  if(m.left!==undefined||m.folder!==v.folder||s.w.t>=m.until||!phaseActive(v))return false
  const id=m.person,mission=inspectionMission(s,id)
  return !avoidArea(s,v,id)&&!host(s,v,id)&&!relatedToChief(s,v,id)&&mission?.source===m.folder&&mission.post===m.post&&inspectionPost(s,id)?.id===m.post&&
    v.leads.every(o=>!originConflict(s,id,o))
}
const roster=(s:Society,v:Visit)=>v.team.filter(m=>canRead(s,v,m))
const assignments=(s:Society,id:number)=>(s.patrol.byMember[id]??[]).map(k=>s.patrol.rows[k])
export function visitBusy(s:Society,id:number){
  const item=inspectionMission(s,id)
  return !!item&&item.kind!=='專案'
}
export function visitBusinessBarred(s:Society,id:number,place:number,field?:string){
  return visitBusy(s,id)&&assignments(s,id).some(v=>v.kind==='派駐'&&v.target===place&&(!field||v.field===field)&&
    roster(s,v).some(m=>m.person===id&&head(m)))
}
// 團員即使日後轉到受理機關，也不能藉新職讀回自己經手的同一線索。
export function visitConflict(s:Society,id:number,c:FileCase){
  return assignments(s,id).some(v=>v.team.some(m=>m.person===id&&m.folder===v.id)&&
    c.origins.some(o=>o.fact===v.id+'/施壓'||v.transfers.includes(o.fact)||v.leads.some(x=>x.fact===o.fact||x.deal!==undefined&&x.deal===o.deal||
      x.work!==undefined&&x.work===o.work||s.book.facts[o.fact]?.links?.includes(x.fact))))
}

type Proposal={scope:Scope;group:InspectionPost[];offer:Option}
function members(s:Society,q:Scope,options:InspectionPost[],applicant?:number,v?:Visit){
  const chief=responsible(s,q)
  if(chief===undefined)return []
  const candidates=options.filter(p=>p.kind===q.line&&p.qualified&&p.place===q.sender&&
    Math.min(p.until??Infinity,s.w.people[p.person].retire)>=s.w.t+(v?4:12)&&
    !avoidArea(s,q,p.person)&&!v?.avoid.includes(p.person)&&!relatedOfficer(s,p.person,chief)&&!host(s,q,p.person)&&
    !v?.leads.some(o=>originConflict(s,p.person,o)))
  const rank=(p:InspectionPost)=>q.kind==='派駐'&&p.role==='派駐'?2:p.role==='主管'?1:0
  candidates.sort((a,b)=>rank(b)-rank(a)||s.w.people[b.person].grade-s.w.people[a.person].grade||a.person-b.person)
  if(candidates.length<2||!rank(candidates[0]))return []
  const team=candidates.slice(0,q.kind==='派駐'?2:3)
  if(applicant!==undefined&&!team.some(p=>p.person===applicant)){
    const extra=candidates.find(p=>p.person===applicant)
    if(!extra)return []
    team[team.length-1]=extra
  }
  return team
}
function proposals(s:Society,post?:InspectionPost){
  const answers:Proposal[]=[]
  if(!post?.qualified||post.kind==='籌備'||inspectionMission(s,post.person))return answers
  const sender=post.place,line=post.kind,person=post.person,t=s.w.t
  const fields=[...new Set(index(s.w).byPlace[sender].filter(x=>!x.party&&x.field!=='綜合'&&
    (!isCentral(sender)||x.agency!=='supervision'&&x.person!==null)).map(x=>x.field))]
  for(const kind of [provincial(sender)?'巡視':'巡察','派駐'] as const){
    const mandate=supervisionPlan(regime(t),sender,kind,line)
    if(!mandate.available)continue
    const available=eligibleInspectors(s,kind,sender)
    if(!available.some(p=>p.id===post.id))continue
    const propose=(target:number,special:boolean,field?:string)=>{
      if(s.patrol.active.some(id=>{
        const v=s.patrol.rows[id]
        return v.target===target&&v.field===field&&v.kind===kind
      }))return
      const scope:Scope={kind,sender,target,field,line,special}
      const group=members(s,scope,available,person)
      if(!group.length)return
      const id=[post.id,kind,regionKey(target),field??'全域',special?'工程':'常規'].join('/')
      const lead=s.w.people[group[0].person].name
      const detail=placeName(sender,t)+'派出，由'+lead+'帶隊。'+
        (special?'限當地工程及其往來。':field?'限駐在或受巡部門。':'了解當地施政與利益往來。')+mandate.tasks[0]
      answers.push({scope,group,offer:option(id,t,'參組',label(scope,t),detail)})
    }
    if(kind==='派駐'||local(sender)){
      for(const field of fields)propose(sender,false,field)
    }else for(const {id} of activeRegions(s.w)){
      if(id===sender)continue
      if(isCentral(sender)){
        // 中央巡視的受巡單位是省級班子，專項工程另循移交；不得按任意縣市索引越級派組。
        if(!provincial(id)||kind!=='巡視')continue
      }else if((kind==='巡視'?province[id]:prefecture[id])!==sender)continue
      propose(id,false)
      if(!isCentral(sender))propose(id,true)
    }
  }
  return answers
}
// 通知只送給責任人，組內紀錄另入巡視卷。任務報告沒有直接查處效力。
function minute(s:Society,v:Visit,kind:string,text:string,visible=false,by?:number,links?:string[]){
  const id=v.id+'/m'+v.minutes.length,author=org(v)
  const day=links?.reduce((n,ref)=>Math.max(n,s.book.facts[ref].day??-Infinity),firstDay(s.w.t))
  const actors:Actor[]=[author]
  if(visible)actors.push(office(v))
  if(by!==undefined)actors.push(officer(by))
  record(s,{id,kind,text,at:s.w.t,day,place:regionKey(v.target),actors,links,
    ...(by===undefined?{}:{office:tenure(s.w,s.w.people[by])})},by===undefined?[]:[officer(by)])
  v.minutes.push(id)
  if(visible){
    v.public.push(id)
    const who=responsible(s,v)
    if(who!==undefined&&who!==by)inform(s,id,officer(who),'通知',text,author)
  }
  if(phaseActive(v))receive(s,v.folder,{id,fact:id,source:id,kind:'原件',text,at:s.w.t,audience:['巡視']})
  return id
}
function authorize(s:Society,v:Visit,group:InspectionPost[]){
  const t=s.w.t
  v.until=t+(v.phase==='回訪'?4:12)
  v.folder=v.phase==='回訪'?v.id+'/回訪'+v.visits:v.id
  openFile(s,v.folder)
  for(const [i,p] of group.entries()){
    const role=i===0?v.kind==='派駐'?'派駐組長':'組長':i===1&&v.kind!=='派駐'?'副組長':'組員'
    assignInspectionMission(s,p.person,v.kind,v.sender,v.folder,v.until)
    delegate(s,v.folder,p.person,'巡視',v.until)
    v.team.push({person:p.person,post:p.id,role,folder:v.folder,from:t,until:v.until})
    add(s.patrol.byMember[p.person]??=[],v.id)
  }
  const text=label(v,t)+(v.phase==='回訪'?'重新授權回訪，只核對整改事項。':'按本次分工受理反映、了解並報告。')+
    '授權至'+dayLabel(firstDay(v.until)-1)+'，不含執紀審查。'
  const id=minute(s,v,'任務授權',text)
  for(const p of group)inform(s,id,officer(p.person),'通知',text,org(v))
}
function release(s:Society,v:Visit,m:Member,credit=false){
  if(m.left!==undefined)return
  if(credit&&canRead(s,v,m))inspectionCredit(s,m.person,m.folder,'稱職')
  releaseInspectionMission(s,m.person,m.folder)
  withdraw(s,m.folder,m.person)
  m.left=s.w.t
}
function leave(s:Society,v:Visit,credit=false){
  for(const m of v.team)release(s,v,m,credit)
}
function start(s:Society,p:Proposal){
  const t=s.w.t,w=s.patrol,id='patrol/'+(++w.serial)
  const metric=p.scope.special?'safety':'service'
  const v:Visit={...p.scope,id,version:0,phase:'進駐',from:t,next:t+2,until:t,folder:id,
    before:s.locals[p.scope.target][metric],metric,visits:0,round:0,team:[],avoid:[],leads:[],transfers:[],seen:[],minutes:[],public:[]}
  w.rows[id]=v
  w.active.push(id)
  ;(w.byPlace[v.target]??=[]).push(id)
  authorize(s,v,p.group)
  if(plan(v,t).periods.some(x=>x.unit==='工作日')){
    v.phase='通知'
    v.entry=visitDue(firstDay(t),{unit:'工作日',count:10})
    v.next=periodOf(v.entry)+Number(firstDay(periodOf(v.entry))<v.entry)
    minute(s,v,'書面通知',label(v,t)+'預定於 '+dayLabel(firstDay(v.next))+' 進駐。提前 10 工作日通知，週休二日試算，調休另核。',true)
  }else enter(s,v)
}
function enter(s:Society,v:Visit){
  v.phase='進駐'
  v.next=s.w.t+2
  minute(s,v,'進駐公告',label(v,s.w.t)+'進駐。可就'+measure(v)+'和相關作風問題提出說明、反映情況。',true)
}
function gather(s:Society,v:Visit,mode:Mode,id:number){
  v.seen.push(mode)
  if(mode==='接待群眾'){
    const x=s.locals[v.target]
    const pressure=x.debt>x.budget?'地方債務已超過地方財力，民眾關心後續撥款。':'民眾希望查明地方財力如何分配。'
    minute(s,v,'群眾反映',measure(v)+'現況 '+x[v.metric]+'。'+pressure+'須與實際資料核對。',false,id)
    return
  }
  const active=roster(s,v)
  const found=inspectOrigins(s,v.target,v.kind==='派駐'?'主動監督':'巡視',undefined,
    o=>inScope(s,v,o)&&(mode==='走訪工程'?o.work!==undefined:!v.special||o.work!==undefined)&&
      !v.leads.some(x=>x.fact===o.fact)&&active.every(m=>!originConflict(s,m.person,o)))
  for(const o of found){
    const f=s.book.facts[o.fact]
    const text=date(f.at)+'，'+s.w.people[o.subject].name+'相關的'+f.kind+(f.payment?' · '+money(f.payment.cents):'')+
      '。實情、知情與責任均待核。'
    receive(s,v.folder,{id:v.id+'/l'+v.leads.length,fact:o.fact,source:o.fact,kind:'證言',text,at:s.w.t,audience:['巡視']})
    v.leads.push(o)
  }
  if(found.length&&v.kind==='派駐'&&plan(v,s.w.t).basis.includes('station22')){
    const due=visitDue(firstDay(s.w.t),{count:1,unit:'月'})
    minute(s,v,'派駐處置意見','已於收件當期提出處置意見，建議依管理權限移交，調查權另核。意見期限 '+dayLabel(due)+'。',false,id,found.map(o=>o.fact))
  }
  minute(s,v,mode,mode+'完成，新增 '+found.length+' 項待核材料。',false,id)
}

function timetable(s:Society,v:Visit,event:Period['trigger']){
  const item=plan(v,s.w.t).periods.find(x=>x.trigger===event)
  const start=event==='收回饋'?v.feedbackDay:event==='報方案'?v.planDay:v.transferDay
  if(start===undefined)return
  if(event==='收到移交線索'){
    if(item)v.progress=visitDue(start,item)
    return
  }
  if(!item&&event==='報方案')return
  const note=v.kind==='巡察'?'（參照試算，地方期限另核）':item?.unit==='工作日'?'（週休二日試算，調休另核）':''
  v.calendar=item?item.action+' '+item.count+' '+item.unit+note:'下次催辦（劇本排程，當地期限待核）'
  v.correction=item?visitDue(start,item):firstDay(s.w.t+4)
  if(item?.action==='集中整改')v.monitor=v.correction
}
function submit(s:Society,v:Visit,id?:number){
  minute(s,v,v.kind+'報告',measure(v)+'基準 '+v.before+'，附 '+v.leads.length+' 項待核材料，報請派出機關處理。',false,id,v.leads.map(o=>o.fact))
  v.phase='報告'
  v.next=s.w.t+1
}
// 報告、授權回饋和移交分開記錄。對駐在單位的通知不載案由、涉案人及證言。
function approve(s:Society,v:Visit){
  v.phase='移交'
  v.feedbackDay=firstDay(s.w.t)
  timetable(s,v,'收回饋')
  minute(s,v,'整改回饋','派出機關核定回饋。請針對'+measure(v)+'列出改進方案、落實經費並報告成效。',true)
  v.next=s.w.t+1
}
function transfer(s:Society,v:Visit,id?:number){
  const at=s.w.t
  for(const o of v.leads){
    const fact=v.id+'/移交/'+v.transfers.length
    record(s,{id:fact,at,kind:v.kind+'移交',text:v.kind+'按授權移交待核材料，請有權機關獨立受理。',actors:[org(v)],
      subject:o.subject,place:regionKey(o.place),issue:o.issue,deal:o.deal,work:o.work,links:[o.fact],
      day:Math.max(firstDay(at),s.book.facts[o.fact].day??-Infinity)})
    v.transfers.push(fact)
  }
  if(v.transfers.length){
    v.transferDay=firstDay(at)
    timetable(s,v,'收到移交線索')
  }
  minute(s,v,'移交清冊',v.transfers.length?'已按原件移交 '+v.transfers.length+' 項線索。':'未發現需移交的個案線索。',false,id,v.transfers)
  leave(s,v,true)
  v.phase='整改'
  v.next=at+1
}
function progress(s:Society,v:Visit){
  if(v.transferDay===undefined||v.progressDay!==undefined||v.transferDay>=firstDay(s.w.t))return
  const files=new Set(v.transfers.flatMap(id=>s.cases.byFact[id]??[]))
  const done=v.transfers.every(id=>(s.cases.byFact[id]??[]).length>0)
  if(!done&&(!v.progress||v.progress>=firstDay(s.w.t+1)))return
  v.progressDay=firstDay(s.w.t)
  const closed=[...files].filter(id=>s.cases.files[id].stage==='結案').length
  const text=done?'接收機關核對 '+files.size+' 卷，已結 '+closed+' 卷。其餘依程序辦理。':'部分移交尚未取得收件紀錄，已提請催辦。'
  const id=v.id+'/回覆'
  record(s,{id,kind:'移交回覆',actors:[org(v)],at:s.w.t,text,place:regionKey(v.target),links:v.transfers})
  v.minutes.push(id)
}
function notify(s:Society,v:Visit){
  const id=responsible(s,v)
  if(id!==undefined)for(const ref of v.public){
    if(!known(s,officer(id),ref).length)inform(s,ref,officer(id),'通知',s.book.facts[ref].text,org(v))
  }
}
function response(s:Society,v:Visit,mode:Mode,id:number){
  const q=s.locals[v.target]
  if(mode==='陳述現況'){
    v.responded=minute(s,v,'現場說明','本地回報'+measure(v)+' '+q[v.metric]+'，地方財力 '+q.budget+' 點。',true,id)
    return
  }
  if(mode==='要求隱匿'){
    const fact=v.id+'/施壓'
    record(s,{id:fact,at:s.w.t,subject:id,kind:'干預案件',issue:'干預案件',conduct:{role:'施壓'},
      actors:[org(v),officer(id)],office:tenure(s.w,s.w.people[id]),place:regionKey(v.target),
      text:'要求任務組隱匿材料。派出機關已另行登記。',links:v.public.slice(0,1)},[officer(id)])
    minute(s,v,'拒絕干預','已記錄要求隱匿材料的請託，維持原有報告。',false,undefined,[fact])
    return
  }
  if(mode==='提交方案'){
    v.planDay=firstDay(s.w.t)
    timetable(s,v,'報方案')
    minute(s,v,'整改方案','單位已報方案，擬動支 1 點地方財力改善'+measure(v)+'。',true,id)
    return
  }
  v.reportDay=firstDay(s.w.t)
  const {spend,reason}=correction(s,v)
  const before=q[v.metric],funds=q.budget
  if(spend){
    q.budget--
    q[v.metric]=limit(q[v.metric]+2)
  }
  const text=spend?balance(civicLabels.budget,funds,q.budget)+'，'+balance(measure(v),before,q[v.metric])+'。':reason
  minute(s,v,'整改報告',text+'提請核對。',true,id)
  v.next=s.w.t+1
  if(v.monitor!==undefined&&firstDay(v.next)<v.monitor){
    v.next=periodOf(v.monitor)+Number(firstDay(periodOf(v.monitor))<v.monitor)
    minute(s,v,'持續監督','已收階段性報告。集中整改至 '+dayLabel(v.monitor)+'，期滿再核對落實情況。',true)
  }
}
function closeVisit(s:Society,v:Visit,status:string,done:boolean){
  leave(s,v,true)
  v.status=status
  v.phase=done?'辦結':'督辦'
  minute(s,v,'回訪結論',status,true)
}
function revisit(s:Society,v:Visit){
  const group=plan(v,s.w.t).available?members(s,v,eligibleInspectors(s,v.kind,v.sender),undefined,v):[]
  if(!group.length){
    if(++v.round<3){v.next=s.w.t+1;return}
    closeVisit(s,v,'本次權限或可用人選不足，已報派出機關另行督辦。',false)
    return
  }
  v.phase='回訪'
  v.visits++
  v.next=s.w.t+2
  authorize(s,v,group)
  minute(s,v,'回訪通知','核對'+measure(v)+'整改。原記錄 '+v.before+'，現況 '+s.locals[v.target][v.metric]+'。',true)
}
function checkCorrection(s:Society,v:Visit,id?:number){
  const now=s.locals[v.target][v.metric]
  const verified=v.reportDay!==undefined&&(now>v.before||now===100)
  minute(s,v,'現場回訪','現場核對'+measure(v)+' '+now+'，原記錄 '+v.before+'。',true,id)
  if(verified){closeVisit(s,v,'整改報告及現場改善已核對，結束本次追蹤。',true);return}
  if(v.visits>=2){closeVisit(s,v,'兩次回訪仍未核實成效，移請派出機關督辦。',false);return}
  minute(s,v,'補正通知','尚無足夠成效，請補報整改情況。',true)
  leave(s,v,true)
  v.phase='整改'
  const {correction,late,reportDay,monitor,calendar}=v
  ;(v.priorRounds??=[]).push({correction,late,reportDay,monitor,calendar})
  delete v.late
  delete v.monitor
  delete v.reportDay
  v.next=s.w.t+1
  v.correction=firstDay(s.w.t+3)
  v.calendar='補報催辦（劇本排程）'
}

function correction(s:Society,v:Visit){
  const q=s.locals[v.target]
  const reason=q[v.metric]===100?measure(v)+'已達上限，無須動支。':q.budget<1?'地方財力不足，未能執行。':''
  return {spend:!reason,reason,funds:q.budget}
}

function actions(s:Society,v:Visit,id:number,m?:Member){
  const out:Option[]=[]
  function offer(mode:Mode,label:string,detail:string){out.push(option(v.id,v.version,mode,label,detail))}
  if(complete(v))return out
  if(m){
    if(v.phase==='進駐'&&roster(s,v).some(head)){
      if(!v.seen.includes('接待群眾'))offer('接待群眾','接待群眾','記錄群眾反映，核對當地施政與財政。')
      if(!v.seen.includes('查閱資料')&&(head(m)||m.role!=='組員'||v.kind==='派駐'))
        offer('查閱資料','查閱資料','按任務範圍了解帳目和利益往來，保留原來的來源。')
      if(v.special&&!v.seen.includes('走訪工程'))offer('走訪工程','走訪工程','了解專項工程的現場情形和處理紀錄。')
      if(head(m)&&v.seen.includes('接待群眾')&&v.seen.includes('查閱資料')&&(!v.special||v.seen.includes('走訪工程')))
        offer('提出報告','向派出機關提出報告','列出待核材料，回饋及移交另由派出機關核定。')
    }
    if(v.phase==='移交'&&head(m))offer('移交',v.leads.length?'按核定清冊移交':'交回任務',v.leads.length?
      '移交待核材料後結束閱卷權限，交由有權機關受理。':'本次沒有需移交的個案，後續追蹤整改。')
    if(v.phase==='回訪'&&roster(s,v).some(head))offer('實地回訪','實地回訪','核對整改報告和目前成效，有缺漏時要求補正。')
    offer('申請迴避','申請迴避','停止本次授權並交回卷宗，由派出機關調整分工。')
  }else if(responsible(s,v)===id){
    if(v.phase==='進駐'&&!v.responded)offer('陳述現況','向任務組說明現況','提出地方財力與實際工作紀錄。')
    if(['進駐','報告'].includes(v.phase)&&v.feedbackDay===undefined&&!s.book.facts[v.id+'/施壓'])
      offer('要求隱匿','要求隱匿材料','會留下干預紀錄，可能另案追究。')
    if(v.phase==='整改'&&v.reportDay===undefined){
      if(v.planDay===undefined)offer('提交方案','提出整改方案','向派出機關提交改善'+measure(v)+'的方案，擬用地方財力 1 點，執行時才核實動支。')
      else{
        const {spend,reason,funds}=correction(s,v)
        offer('報告整改','執行並報告整改',spend?balance(civicLabels.budget,funds,funds-1)+'。預期'+measure(v)+' ↑，再報實際情況。':reason+'如實報告現況。')
      }
    }
  }
  return out
}
function perform(s:Society,v:Visit,mode:Mode,id:number,m?:Member){
  if(mode==='申請迴避'){
    v.avoid.push(id)
    minute(s,v,'迴避','提出迴避，終止本次任務授權。',false,id)
    release(s,v,m!)
  }else if(mode==='提出報告')submit(s,v,id)
  else if(mode==='移交')transfer(s,v,id)
  else if(mode==='實地回訪')checkCorrection(s,v,id)
  else if(m)gather(s,v,mode,id)
  else response(s,v,mode,id)
  v.version++
}
export function visitAction(s:Society,a:VisitAction,actor=s.w.player!){
  if(!visitSchema.safeParse(a).success||!Number.isSafeInteger(actor)||!s.w.people[actor])throw denied()
  if(a.mode==='參組'){
    const item=proposals(s,inspectionPost(s,actor)).find(p=>p.offer.action.id===a.id&&a.version===s.w.t)
    if(!item)throw denied()
    start(s,item)
    return
  }
  const v=s.patrol.rows[a.id]
  if(!Object.hasOwn(s.patrol.rows,a.id)||v.version!==a.version)throw denied()
  const m=roster(s,v).find(x=>x.person===actor)
  if(!actions(s,v,actor,m).some(x=>x.action.mode===a.mode))throw denied()
  perform(s,v,a.mode,actor,m)
}
function schedule(s:Society,v:Visit){
  const t=s.w.t
  for(const m of v.team)if(m.left===undefined&&!canRead(s,v,m)){
    if(relatedToChief(s,v,m.person)||v.leads.some(o=>originConflict(s,m.person,o)))v.avoid.push(m.person)
    release(s,v,m)
    v.version++
  }
  progress(s,v)
  notify(s,v)
  if(complete(v)||v.next>t)return
  const active=roster(s,v),leader=active.find(head)
  if(v.phase==='通知'){
    if(leader&&plan(v,t).available)enter(s,v)
    else closeVisit(s,v,'進駐前任務授權變動，已取消並退回派出機關另核。',false)
    v.version++
    return
  }
  if(v.phase==='報告'){
    approve(s,v)
    v.version++
    return
  }
  if(v.phase==='整改'){
    if(v.reportDay!==undefined){revisit(s,v);v.version++;return}
    const id=responsible(s,v),due=v.correction!==undefined&&v.correction<firstDay(t+1)
    if(id!==undefined&&id!==s.w.player){
      perform(s,v,v.planDay===undefined?'提交方案':'報告整改',id)
    }else if(due){
      if(v.late===undefined){
        v.late=t
        minute(s,v,'整改催辦','尚未收到完整報告，請核對整改情況。',true)
        v.version++
      }else if(t>v.late+1){revisit(s,v);v.version++}
    }
    return
  }
  if(!leader||!plan(v,t).available||v.until<=t){
    // 任務中斷後由派出機關封卷。已取得的材料仍須報送，離任者不再署名。
    if(v.phase==='進駐')submit(s,v)
    else if(v.phase==='移交')transfer(s,v)
    else closeVisit(s,v,'回訪任期或授權中斷，已報派出機關督辦。',false)
    v.version++
    return
  }
  const work=active.flatMap(m=>actions(s,v,m.person,m).filter(x=>x.action.mode!=='申請迴避').map(x=>({m,mode:x.action.mode})))
  const task=work.find(x=>x.m.person!==s.w.player)
  if(!task)return
  perform(s,v,task.mode,task.m.person,task.m)
  if(v.next<=t)v.next=t+1
}
// 每半年輪一地擬定任務。核對機關、轄區及組員後才進駐，不按名額製造案件。
export function visitTick(s:Society){
  const w=s.patrol,t=s.w.t
  if(!w||w.last===t||!s.inspectionCareer)return
  w.last=t
  for(const id of w.active)schedule(s,w.rows[id])
  w.active=w.active.filter(id=>{
    const v=w.rows[id]
    return !complete(v)||v.transfers.length>0&&v.progressDay===undefined
  })
  if(t<0||t%12!==4)return
  const turn=Math.floor(t/12)
  const area=activeRegions(s.w).filter(x=>turn%3===0?provincial(x.id):turn%3===1?!local(x.id)&&!provincial(x.id):local(x.id))
  const sender=area[roll(s.w.seed,turn,t,951,area.length)]?.id
  if(sender===undefined)return
  const preferred=turn%3===0?'巡視':turn%3===1?'巡察':'派駐'
  const chiefs=Object.values(s.inspectionCareer.active).filter(p=>p.place===sender&&p.role==='主管')
  for(const p of chiefs){
    const list=proposals(s,inspectionPost(s,p.person)).filter(x=>x.scope.kind===preferred)
    if(!list.length)continue
    start(s,list[roll(s.w.seed,sender,t,952,list.length)])
    break
  }
}
function due(v:Visit,member:boolean){
  const items:string[]=[]
  if(member&&phaseActive(v))items.push('授權至 '+dayLabel(firstDay(v.until)-1))
  if(!complete(v)&&v.correction!==undefined&&(v.reportDay===undefined||v.monitor!==undefined&&v.visits===0))items.push(v.calendar+' · '+dayLabel(v.correction))
  if(member&&v.progress!==undefined&&v.progressDay===undefined)items.push('移交回覆至 '+dayLabel(v.progress))
  return items.join('。')||undefined
}
// 報告、移交或整改新到本人手上時暫停推進。此後只有工作、授權或期限變化才再提醒。
// 提醒本身不簽署、不代為支出，也不將巡視紀錄提供給受巡單位。
export function patrolReminders(g:Game){
  const {w,patrol}=g,at=w.t,id=w.player
  if(g.ended||id===null||!patrol?.active.length)return 0
  const p=w.people[id]
  if(p.seat===null||p.death)return 0
  const actor=officer(id),place=w.seats[p.seat].place,items:string[]=[]
  for(const key of patrol.active){
    const v=patrol.rows[key]
    if(complete(v))continue
    const m=v.team.find(x=>x.person===id&&head(x)&&canRead(g,v,x))
    if(!m&&(v.phase!=='整改'||v.target!==place||v.reportDay!==undefined||responsible(g,v)!==id))continue
    const end=m?firstDay(v.until)-1:v.correction
    const last=end!==undefined&&end<=firstDay(at+1)
    const task=actions(g,v,id,m).find(o=>['提出報告','移交','實地回訪','提交方案','報告整改'].includes(o.action.mode)||
      last&&!!m&&o.action.mode!=='申請迴避')
    if(!task)continue
    const code=v.folder+'/duty/'+id+'/'+task.action.mode+'/'+(end??'未定期')
    const old=g.book.facts[code]
    if(old&&(end===undefined||!last||end<=firstDay(old.at+1)))continue
    const source=old?code+'/last':code
    if(g.book.facts[source])continue
    const labelDate=end===undefined?'':(m?'授權至':(v.calendar??'期限')+' ')+dayLabel(end)+'。'
    const text=label(v,at)+' · '+task.label+'。'+labelDate+(last?'請留意本期時限。':'')+'到「紀律」查閱本次分工。'
    const issuer=org(v),parent=(m?v.minutes:v.public).findLast(ref=>known(g,actor,ref).length>0)
    const links=parent?[parent]:[]
    const day=Math.max(firstDay(at),parent?g.book.facts[parent].day??0:0)
    record(g,{id:source,kind:'任務提醒',at,day,text,actors:[issuer,actor],links},[issuer])
    inform(g,source,actor,'通知',text,issuer)
    g.log.push({date:date(at),kind:'任務提醒',text,source})
    items.push(text)
  }
  if(items.length)g.briefing=items.join(' ')
  return items.length
}
export function visitView(s:Society,actor=s.w.player!):{offers:Option[];tasks:Task[]}{
  const tasks:Task[]=[],p=s.w.people[actor]
  if(!p||!s.patrol)return {offers:[],tasks}
  const current=p.seat===null?undefined:s.w.seats[p.seat].place
  const recent=current===undefined?[]:s.patrol.byPlace[current]??[]
  for(const id of new Set([...(s.patrol.byMember[actor]??[]),...recent])){
    const v=s.patrol.rows[id],active=roster(s,v),m=active.find(x=>x.person===actor),here=host(s,v,actor)
    const past=v.team.some(x=>x.person===actor),manager=here&&responsible(s,v)===actor
    if(!m&&!here&&!past)continue
    if(complete(v)&&s.w.t-v.from>36)continue
    const role=m?.role??(here?manager?'整改責任人':'受訪單位':'已交回任務')
    const team=m?active.map(x=>x.role+' · '+s.w.people[x.person].name):[]
    const records=m?readFile(s,v.folder,actor).map(x=>date(x.at)+' · '+x.text):
      here?v.public.map(ref=>date(s.book.facts[ref].at)+' · '+s.book.facts[ref].text):
      v.minutes.flatMap(ref=>known(s,officer(actor),ref).map(k=>date(k.at)+' · '+k.text))
    if(!records.length)continue
    const phase=m?v.phase:here?complete(v)||v.phase==='通知'||v.feedbackDay!==undefined?v.phase:'進駐':'已交回'
    const summary=m?plan(v,s.w.t).tasks.join(' '):here?v.status??'依單位分工說明現況及回報改善情形。':'本次授權已結束，僅保留本人當時接獲的通知與經手紀錄。'
    tasks.push({id,title:label(v,v.from),role,phase,summary,due:m||here?due(v,!!m):undefined,team,records,
      actions:actions(s,v,actor,m)})
  }
  return {offers:proposals(s,inspectionPost(s,actor)).map(p=>p.offer),tasks:tasks.reverse()}
}
