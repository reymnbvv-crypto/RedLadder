import {z} from 'zod'
import settings from '../../data/scenarios/inspectionCareer.json' with {type:'json'}
import {duty,officer,withdraw} from './events.ts'
import {allowedDestination} from './officials/appointments.ts'
import {mayHold,mayLead,mayServe,mayVote,payGrade,paySeniority,type Person} from './officials/model.ts'
import {activePost,agencyName as ministryName,conflicts,familyConflict,holder,index,isCentral,local,placeName,province,provincial,regionId,regions,activeRegions} from './officials/regions.ts'
import {recordResult} from './officials/review.ts'
import {jurisdictionCode,officeAt,regime,supervisionPlan,type Regime} from './regimes.ts'
import type {Society} from './society.ts'
import {limit,roll,ym,year} from './time.ts'

const tracks=['紀檢','監察'] as const
const roles=['主管','審理','調查','派駐','承辦'] as const
export type InspectionTrack=typeof tracks[number]
export type InspectionRole=typeof roles[number]
export type InspectionKind='黨紀'|'行政監察'|'國家監察'|'籌備'
export type InspectionTask='巡視'|'巡察'|'派駐'|'專案'
export type InspectionPost={
  id:string;person:number;seat:number;term:number;from:number;until?:number;tour?:number
  place:number;track:InspectionTrack;kind:InspectionKind;role:InspectionRole;title:string;qualified:boolean
}
export type InspectionMission={person:number;post:string;kind:InspectionTask;place:number;source:string;from:number;until:number}
export const inspectionCareerSchema=z.strictObject({
  type:z.literal('inspectionCareer'),mode:z.enum(['轉入','回歸','調出','培訓','競聘','交流','撤回']),
  track:z.enum(tracks).optional(),role:z.enum(roles).optional(),place:z.int().nonnegative().optional()
})
export type InspectionAction=z.infer<typeof inspectionCareerSchema>
type Credit='稱職'|'失誤'|'立功'
type Quality='覆核程序'|'交叉查證'|'補正錯誤'|'排除干預'|'不當介入'
type Appraisal={at:number;score:number;grade:'優秀'|'稱職'|'待改進';count:number}
type Line={at:number;text:string}
type Profile={
  service:number;training:number;band:number;lastRise:number;cycle:number
  ratings:Appraisal[];terms:InspectionPost[];history:Line[];credits:{source:string;at:number;kind:Credit;quality?:Quality;file?:string}[]
  next?:number;course?:{from:number;until:number;seat:number;term:number};certified?:number
}
type Nomination={person:number;term:number;seat:number;score:number;post?:string}
type Contest={
  mode:'轉入'|'回歸'|'競聘'|'調出';at:number;decision:number;start:number;person:number
  track:InspectionTrack;role:InspectionRole;place:number;pool:Nomination[];winner?:number;incumbent?:string
}
type Visit={origin:InspectionPost;host:string;seat:number;place:number;start:number;until:number}
export type InspectionCareer={
  serial:number;last:number;invited?:number;active:Record<number,InspectionPost>;profiles:Record<number,Profile>
  missions:Record<number,InspectionMission>;courses:number[];choices:Contest[];travel?:Visit
  era?:string;openings?:number[]
}
export function newInspectionCareer():InspectionCareer{
  return {serial:0,last:-1,active:{},profiles:{},missions:{},courses:[],choices:[]}
}
const denied=()=>Error('職務、資格或本期分工已有變動，請重新核對。')
const level=(place:number)=>local(place)?0:provincial(place)?2:1
const term=(p:Person)=>p.terms.at(-1)!
const area=(s:Society,p:Person)=>p.assignment?.place??s.w.seats[p.seat!].place
const career=(s:Society)=>s.inspectionCareer!
const personFile=(s:Society,id:number)=>career(s).profiles[id]
function register(s:Society,id:number){
  return career(s).profiles[id]??={service:0,training:0,band:0,lastRise:0,cycle:0,ratings:[],terms:[],history:[],credits:[]}
}
function log(s:Society,id:number,text:string){
  register(s,id).history.push({at:s.w.t,text})
}

// 同期共用制度查詢，查閱時不記入存檔。待核的機關只保留籌備與轉送，不能進入辦案名單。
type Office={kind:InspectionKind;stationed:boolean}
type Calendar={at:number;r:Regime;places:Map<number,Office>}
const calendars=new WeakMap<Society,Calendar>()
function calendar(s:Society){
  let cached=calendars.get(s)
  if(!cached||cached.at!==s.w.t){
    cached={at:s.w.t,r:regime(s.w.t),places:new Map()}
    calendars.set(s,cached)
  }
  return cached
}
function office(s:Society,place:number,track:InspectionTrack):Office{
  const {places,r}=calendar(s),key=place*2+Number(track==='監察')
  const cached=places.get(key)
  if(cached)return cached
  const ready=(kind:'黨紀'|'行政監察'|'國家監察')=>['制度推定','已核設立'].includes(officeAt(r,kind,jurisdictionCode(place)).state)
  const kind=track==='紀檢'?ready('黨紀')?'黨紀':'籌備':ready('國家監察')?'國家監察':
    r.transition!=='交接待核'&&ready('行政監察')?'行政監察':'籌備'
  const result:Office={kind,stationed:kind!=='籌備'&&supervisionPlan(r,place,'派駐',kind).available}
  places.set(key,result)
  return result
}
function employed(s:Society,p:Person){
  const {w}=s,t=w.t
  if(!p||p.seat===null||p.retire<=t||!mayServe(p,t)||p.resigned!==undefined&&p.resigned<=t)return false
  const seat=w.seats[p.seat],current=term(p)
  return !!seat&&seat.person===p.id&&current?.seat===seat.id&&current.from<=t&&t<(current.to??Infinity)&&
    (seat.closedAt===undefined||seat.closedAt>t)&&(!seat.party||mayVote(p,t))&&
    (!p.assignment||p.assignment.from<=t&&p.assignment.until>t)
}
// 「中央」只是一個地區索引。先驗本人在任的機關、職級及席位，再查分工與個案。
function centralOffice(s:Society,p:Person,track:InspectionTrack,role:InspectionRole){
  const seat=p.seat===null?undefined:s.w.seats[p.seat]
  return !!seat&&s.w.national&&!p.assignment&&seat.agency===settings.central.agencies[track]&&
    activePost(seat,s.w.t)&&holder(s.w,seat,false)===p&&p.grade===seat.grade&&
    (role==='主管'?settings.central.supervisors:settings.central.staff).includes(seat.grade)
}
function status(s:Society,post:InspectionPost){
  const p=s.w.people[post.person],t=s.w.t
  return post.from<=t&&t<(post.until??Infinity)&&employed(s,p)&&p.seat===post.seat&&term(p).from===post.term&&
    post.place===area(s,p)&&p.assignment?.from===post.tour&&(post.track!=='紀檢'||mayVote(p,t))&&
    (!isCentral(post.place)||centralOffice(s,p,post.track,post.role))&&
    (post.role!=='主管'||mayLead(p,t))&&office(s,post.place,post.track).kind===post.kind
}
function licensed(s:Society,post:InspectionPost){
  const file=personFile(s,post.person)
  return post.kind!=='籌備'&&file.training>=settings.roles[post.role].training&&
    (post.kind!=='國家監察'||year(s.w.t)<2022||file.certified!==undefined&&file.certified<=s.w.t)
}
// 只查現任。逐案授權仍由卷宗核對，借調者不取得帶教人的職權。
export function inspectionPost(s:Society,id:number):InspectionPost|undefined{
  const post=s.inspectionCareer?.active[id]
  if(!post||post.person!==id||!status(s,post))return
  return {...post,qualified:licensed(s,post)}
}
export function inspectors(s:Society,place?:number,role?:InspectionRole):InspectionPost[]{
  const result:InspectionPost[]=[]
  for(const [key,post] of Object.entries(s.inspectionCareer?.active??{})){
    if(place!==undefined&&post.place!==place||role&&role!==post.role)continue
    const current=inspectionPost(s,+key)
    if(current)result.push(current)
  }
  return result
}
export function inspectionMission(s:Society,id:number):InspectionMission|undefined{
  const m=s.inspectionCareer?.missions[id]
  if(!m||m.person!==id||m.from>s.w.t||m.until<=s.w.t)return
  const post=inspectionPost(s,id)
  if(post?.qualified&&post.id===m.post)return {...m}
}
export function canJoin(s:Society,id:number,kind:InspectionTask,place:number){
  const post=inspectionPost(s,id)
  if(!post?.qualified||post.place!==place||post.kind==='籌備'||inspectionMission(s,id))return false
  const state=career(s)
  if(state.travel?.origin.person===id&&s.w.t<state.travel.start||state.choices.some(c=>c.person===id))return false
  if(s.cases.active.some(file=>!!duty(s,file,id)))return false
  if(kind==='專案')return inspectionMerit(s,id)>=0
  if(!['巡視','巡察','派駐'].includes(kind)||kind==='派駐'&&post.role==='審理')return false
  return supervisionPlan(calendar(s).r,place,kind,post.kind).available
}
export function eligibleInspectors(s:Society,kind:InspectionTask,place:number,t=s.w.t){
  if(t!==s.w.t||!regions[place])return []
  return inspectors(s,place).filter(p=>canJoin(s,p.person,kind,place))
}
export function assignInspectionMission(s:Society,id:number,kind:InspectionTask,place:number,source:string,until:number){
  const post=inspectionPost(s,id)
  if(!post||!source.trim()||!Number.isSafeInteger(until)||until<=s.w.t||until>(post.until??Infinity)||
    until>s.w.people[id].retire||!canJoin(s,id,kind,place))throw denied()
  const old=career(s).missions[id]
  if(old)releaseInspectionMission(s,id,old.source)
  career(s).missions[id]={person:id,post:post.id,kind,place,source,from:s.w.t,until}
}
export function releaseInspectionMission(s:Society,id:number,source:string){
  const m=s.inspectionCareer?.missions[id]
  if(!m||m.person!==id||m.source!==source)return false
  if(m.kind!=='專案'&&Object.hasOwn(s.book.files,source))withdraw(s,source,id)
  delete career(s).missions[id]
  return true
}
export function inspectionCredit(s:Society,id:number,source:string,kind:Credit,quality?:Quality,docket?:string):boolean{
  if(!inspectionPost(s,id)?.qualified||!source.trim()||!['稱職','失誤','立功'].includes(kind))return false
  const file=personFile(s,id)
  // 同卷反覆核閱同一類工作只認一次。補正和排除干預各自列入，沒有按落馬人數或刑度計分。
  if(file.credits.some(entry=>entry.source===source||docket&&entry.file===docket&&entry.quality===quality))return false
  file.credits.push({source,at:s.w.t,kind,...(quality?{quality}:{}),...(docket?{file:docket}:{})})
  return true
}

const agencyName=(kind:InspectionKind)=>({黨紀:'紀委',行政監察:'行政監察機關',國家監察:'監委',籌備:'紀檢籌備'}[kind])
function trainingDue(s:Society,kind:InspectionKind){
  return kind==='國家監察'&&year(s.w.t)>=2022
}
function mayStudyAsOfficer(s:Society,p:Person){
  if(['大學','研究生'].includes(p.education))return true
  const at=(2022-1979)*24,post=s.inspectionCareer?.active[p.id]
  const existing=(v:InspectionPost)=>v.kind==='國家監察'&&v.from<at&&at<(v.until??Infinity)
  // 施行前已在監察崗位者，另經培訓、考核，不將同一例外擴及其後的新申請人。
  return !!(post&&existing(post)||s.inspectionCareer?.profiles[p.id]?.terms.some(existing))
}
function canStaff(s:Society,p:Person,track:InspectionTrack,role:InspectionRole,place:number){
  const t=s.w.t,rank=level(place)
  if(!p||p.seat===null||p.grade<settings.roles[role].grade[rank]||p.grade>[2,4,6][rank]||s.w.resignation?.person===p.id)return false
  const seat=s.w.seats[p.seat]
  if(!seat||(isCentral(place)?!centralOffice(s,p,track,role):seat.chief||seat.committee)||
    !employed(s,p)||p.assignment||area(s,p)!==place||!mayHold(p,t,p.grade)||
    track==='紀檢'&&!mayVote(p,t)||role==='主管'&&!mayLead(p,t))return false
  const {kind,stationed}=office(s,place,track)
  if(kind==='籌備'&&(!isCentral(place)&&track!=='紀檢'||role!=='承辦')||role==='派駐'&&!stationed)return false
  return !trainingDue(s,kind)||mayStudyAsOfficer(s,p)
}
function practice(s:Society,p:Person,role:InspectionRole){
  // 初編只折認足以查核的在職訓練和實際年資，不補造過往紀檢任期、考評或薪檔。
  const file=personFile(s,p.id),requirement=settings.roles[role]
  // 轉入中央業務室後的本職經歷可供分工考察。與已核資歷取較長者，不灌入薪檔年資。
  const actual=p.seat!==null&&isCentral(s.w.seats[p.seat].place)?s.w.t-term(p).from:0
  return (file?.training??p.training)>=requirement.training&&
    Math.max(file?.service??s.w.t-p.entered,actual)>=requirement.service
}
// 近一年有據可查的辦案經歷，獨立於年度考評。一般巡查次數、立案與刑度都不加分。
export function inspectionMerit(s:Society,id:number){
  const t=s.w.t,work=s.inspectionCareer?.profiles[id]?.credits??[]
  let points=0
  for(let i=work.length-1;i>=0&&work[i].at>t-24;i--){
    const entry=work[i]
    if(!entry.file||!entry.quality||entry.at>t)continue
    if(entry.kind==='失誤')return -1
    points+=entry.kind==='立功'?2:1
  }
  return Math.min(2,points)
}
function score(s:Society,p:Person){
  const file=personFile(s,p.id),rating=file?.ratings.at(-1)?.score??60
  return Math.round(p.skill*.25+p.integrity*.2+p.merit*.2+p.trust*.15+rating*.08+
    Math.min(10,(file?.training??p.training)*2)+Math.min(8,(file?.service??0)/12)+inspectionMerit(s,p.id)*3)
}
// 本室對口工作優先。不同室仍可經同機關比較兼辦，不能調用別的部委。
function fit(s:Society,p:Person,role:InspectionRole){
  const seat=s.w.seats[p.seat!]
  return isCentral(seat.place)&&settings.central.priority[role].some(unit=>seat.title.includes(unit))?8:0
}
// 待遇可高於本職，但專業津貼仍限已核定的薪檔。
const bandCeiling=(p:Person,t:number)=>settings.localCeiling[Math.min(payGrade(p,t),settings.localCeiling.length-1)]
function payroll(s:Society,p:Person){
  const post=career(s).active[p.id]
  if(post)p.supervision={at:s.w.t,title:post.title}
  if(!post?.qualified){delete p.inspectionPay;return}
  const file=personFile(s,p.id),cap=bandCeiling(p,s.w.t)
  p.inspectionPay={at:s.w.t,permille:settings.permille[Math.min(file.band,cap)]}
}
function revoke(s:Society,id:number){
  // 轉任或借調後 duty 當下已查不到舊授權，仍須明確截止，以免原職回任時恢復。
  const who=officer(id)
  for(const ref of s.cases.active){
    if(s.book.files[ref]?.grants.some(g=>g.until>s.w.t&&g.office.holder===who))withdraw(s,ref,id)
  }
}
function close(s:Society,post:InspectionPost,why:string){
  const w=career(s),id=post.person
  if(w.active[id]?.id!==post.id)return
  const file=personFile(s,id)
  file.terms.push({...post,until:s.w.t})
  if(w.missions[id])releaseInspectionMission(s,id,w.missions[id].source)
  delete w.active[id];delete s.w.people[id].inspectionPay;delete s.w.people[id].supervision
  revoke(s,id)
  log(s,id,post.title+'結束。'+why)
}
// 死亡可在本期例行核任後發生，立即截止本人原件，其他人的接補仍在下一輪核任辦理。
export function endInspectionCareer(s:Society,id:number):boolean{
  const state=s.inspectionCareer,p=s.w.people[id]
  if(!state||!p||!p.death||p.death.at>s.w.t)return false
  const post=state.active[id],file=state.profiles[id],trip=state.travel
  if(!post&&!file?.course&&!state.choices.some(c=>c.person===id)&&trip?.origin.person!==id)return false
  const queue=(place:number)=>{
    const places=state.openings??=[]
    if(!places.includes(place))places.push(place)
  }
  if(post){queue(post.place);close(s,post,'本人身故，收回分工及卷宗。')}
  if(trip?.origin.person===id){queue(trip.origin.place);delete state.travel}
  if(file?.course){delete file.course;state.courses=state.courses.filter(q=>q!==id)}
  state.choices=state.choices.filter(c=>{
    if(c.person!==id)return true
    queue(c.place)
    return false
  })
  return true
}
function course(s:Society,p:Person){
  const file=register(s,p.id),t=s.w.t
  if(file.course)return
  file.course={from:t,until:t+2,seat:p.seat!,term:term(p).from}
  career(s).courses.push(p.id)
  log(s,p.id,'參加一個月的程序、取證及迴避訓練，期末核驗。')
}
function appoint(s:Society,p:Person,track:InspectionTrack,role:InspectionRole,reason:string,initial=false){
  const w=career(s),place=area(s,p),kind=office(s,place,track).kind,t=s.w.t
  if(isCentral(place)&&!canStaff(s,p,track,role,place))throw denied()
  if(w.active[p.id])close(s,w.active[p.id],'重新核定分工。')
  const file=register(s,p.id)
  if(initial)file.training=Math.max(file.training,Math.min(4,p.training))
  const unit=isCentral(place)?ministryName(settings.central.agencies[track],t):agencyName(kind)
  const task=isCentral(place)&&kind==='籌備'?'籌備與信訪收轉':settings.roles[role].label
  const post:InspectionPost={id:'inspection-'+p.id+'-'+w.serial++,person:p.id,seat:p.seat!,term:term(p).from,
    from:t,place,track,kind,role,qualified:false,title:unit+' · '+task}
  if(p.assignment){post.tour=p.assignment.from;post.until=p.assignment.until}
  w.active[p.id]=post
  post.qualified=licensed(s,post)
  log(s,p.id,placeName(place,t)+' · '+post.title+'。'+reason)
  if(!post.qualified&&kind!=='籌備'&&p.id!==s.w.player)course(s,p)
  payroll(s,p)
  return {...post}
}
function pool(s:Society,place:number,track:InspectionTrack,role:InspectionRole,fill=false,compare=false){
  const {w}=s,files=career(s),candidates:Person[]=[]
  let best=-Infinity
  for(const seat of index(w).byPlace[place]){
    if(seat.person===null)continue
    const p=w.people[seat.person],post=files.active[p.id]
    if(fill&&(p.id===w.player||post))continue
    const rotate=compare&&isCentral(place)&&post&&post.track===track&&!s.cases.active.some(f=>duty(s,f,p.id))
    if(post&&(post.track!==track||post.role!==role&&!rotate)||!canStaff(s,p,track,role,place)||
      !(post?.role===role&&post.qualified||practice(s,p,role))||
      files.profiles[p.id]?.course||(files.profiles[p.id]?.next??0)>w.t)continue
    if(!fill){candidates.push(p);continue}
    // 例行補員只取排行榜首人，角色選擇及職務競爭仍取完整名冊。
    const points=score(s,p)+fit(s,p,role)
    if(points>best||points===best&&p.id<candidates[0].id){candidates[0]=p;best=points}
  }
  return fill?candidates:candidates.sort((a,b)=>score(s,b)+fit(s,b,role)-score(s,a)-fit(s,a,role)||a.id-b.id)
}
// 僅供情境選角，不能以過往經歷或姓名替代即時資格。切換視角首選已在任者。
export function inspectionSampleCandidates(s:Society,place:number,track:InspectionTrack,role:InspectionRole){
  if(!s.inspectionCareer||!regions[place])return []
  const kind=office(s,place,track).kind
  if(kind==='籌備')return []
  return pool(s,place,track,role).filter(p=>!inspectionMission(s,p.id)&&
    (!trainingDue(s,kind)||personFile(s,p.id)?.certified!==undefined))
    .sort((a,b)=>Number(!!career(s).active[b.id])-Number(!!career(s).active[a.id])).map(p=>p.id)
}
export function assignInspectionSample(s:Society,id:number,track:InspectionTrack,role:InspectionRole){
  const p=s.w.people[id]
  if(!employed(s,p)||!inspectionSampleCandidates(s,area(s,p),track,role).includes(id))throw denied()
  return inspectionPost(s,id)??appoint(s,p,track,role,'通過職前資格複核，參與本次專項工作。',true)
}
function staff(s:Society,place:number,occupied:Set<string>){
  const w=career(s)
  // 競逐期間原任若升遷，該缺仍由本輪合格名單複核，不能先行例補。
  for(const c of w.choices)if(c.place===place&&c.mode!=='調出')occupied.add(c.track+c.role)
  if(w.travel?.origin.place===place)occupied.add(w.travel.origin.track+w.travel.origin.role)
  for(const track of tracks){
    const {kind,stationed}=office(s,place,track)
    if(track==='監察'&&kind==='籌備'&&!isCentral(place))continue
    for(const role of roles){
      if(kind==='籌備'&&role!=='承辦'||role==='派駐'&&!stationed||occupied.has(track+role))continue
      const p=pool(s,place,track,role,true)[0]
      if(p)appoint(s,p,track,role,'按現職、培訓和考察材料擇任。',true)
      else if(isCentral(place)){
        // 無人達到資格時，在實際編制內培養後備。未完成培訓者不占分工、不領津貼。
        const staff=index(s.w).byPlace[place].find(seat=>{
          if(seat.agency!==settings.central.agencies[track]||seat.person===null||seat.person===s.w.player||w.active[seat.person])return false
          const who=s.w.people[seat.person],file=personFile(s,who.id)
          return !file?.course&&canStaff(s,who,track,role,place)&&(file?.training??who.training)<settings.roles[role].training
        })
        if(staff){
          const who=s.w.people[staff.person!]
          if(!personFile(s,who.id))register(s,who.id).training=Math.min(4,who.training)
          course(s,who)
        }
      }
    }
  }
}
export function initInspectionCareer(s:Society,entry?:InspectionTrack){
  const p=s.w.player===null?undefined:s.w.people[s.w.player]
  if(entry&&(!p||!tracks.includes(entry)||p.entered!==s.w.t||p.terms.length!==1||
    !canStaff(s,p,entry,'承辦',area(s,p))||s.inspectionCareer?.profiles[p.id]))throw denied()
  const w=s.inspectionCareer??=newInspectionCareer()
  if(p&&entry){
    appoint(s,p,entry,'承辦','新進報到，分工另經資格覆核。')
    course(s,p)
  }
  if(w.last<0)inspectionCareerTick(s)
}

function graduate(s:Society,id:number){
  const p=s.w.people[id],file=personFile(s,id),study=file?.course
  if(!study)return false
  if(!employed(s,p)||p.seat!==study.seat||term(p).from!==study.term||p.assignment){
    delete file.course
    log(s,id,'原任期或履職情況改變，本期訓練中止。')
    return false
  }
  if(s.w.t<study.until)return true
  delete file.course
  const points=limit(p.skill*.55+p.integrity*.25+p.trust*.2+roll(s.w.seed,id,study.from,1750,14)-4)
  if(points<50){log(s,id,'職前訓練未通過，須重新報名。');return false}
  file.training=Math.min(8,file.training+1)
  if(year(s.w.t)>=2022&&mayStudyAsOfficer(s,p))file.certified=s.w.t
  if(s.w.player===id)p.training=Math.min(36,p.training+1)
  log(s,id,'職前訓練通過，專業訓練累計 '+file.training+' 個月。')
  return false
}
function assess(s:Society,p:Person,post:InspectionPost){
  const file=personFile(s,p.id),t=s.w.t
  const since=file.ratings.at(-1)?.at??-Infinity
  const work=file.credits.filter(item=>item.at>since&&item.at<=t)
  const bad=work.filter(item=>item.kind==='失誤').length,good=work.length-bad
  const merits=work.filter(item=>item.kind==='立功').length
  const score=limit(p.skill*.38+p.integrity*.32+p.trust*.2+Math.min(8,file.training*2)+
    Math.min(16,good*3+merits*5)-bad*18)
  const rating:Appraisal={at:t,score,count:work.length,grade:score<55?'待改進':score>=80&&good>0?'優秀':'稱職'}
  file.ratings.push(rating)
  file.cycle=0
  if(work.length){
    const at=work.at(-1)!.at
    // 考評當天剛轉任主管，不能把轉任前的承辦工作改列為主持。
    const duty=at>=post.from?post:file.terms.findLast(q=>q.from<=at&&at<(q.until??Infinity))
    recordResult(p,t,'紀檢監察',score>=55,duty?.role==='主管'&&score>=80,'廉政履職',at)
  }
  let text='年度考評'+rating.grade+'，核對 '+work.length+' 項任務紀錄。'
  const quality=work.filter(q=>q.quality==='補正錯誤'||q.quality==='排除干預')
  if(quality.length||bad)text+='補正或排除干預 '+quality.length+' 項，失誤 '+bad+' 項。'
  const cap=bandCeiling(p,t)
  if(score>=55&&mayHold(p,t,p.grade)&&paySeniority(p,t)===t&&file.band<cap&&
    file.service-file.lastRise>=(rating.grade==='優秀'?24:48)){
    file.band++;file.lastRise=file.service
    text+='核准晉至專業薪檔 '+(file.band+1)+'，行政級別另行考察。'
  }
  log(s,p.id,text)
}
// 人事先於專業分工月結。按新半月與現職核對兼任限制，不提前換班、發津貼或給案卷授權。
export function reviewDuties(s:Society){
  if(!s.inspectionCareer)return
  for(const post of Object.values(s.inspectionCareer.active)){
    const p=s.w.people[post.person]
    if(status(s,post))p.supervision={at:s.w.t,title:post.title}
    else delete p.supervision
  }
}
export function inspectionCareerTick(s:Society){
  const w=s.inspectionCareer,t=s.w.t
  if(!w||t<0||t<w.last)return
  const first=w.last<0,advance=w.last<t,r=calendar(s).r
  const era=[r.party,r.administration,r.transition,r.stationed,year(t)>=2022].join('/')
  const changes=new Set<number>(w.openings)
  delete w.openings
  if(first||w.era!==era||advance&&t%24===0)for(const region of activeRegions(s.w))changes.add(region.id)
  // 中央新編制與補缺生效日可能落在年中，逐月查現任的兩個業務機關。
  if(s.w.national&&advance&&t%2===0)changes.add(regionId('central'))
  w.era=era
  if(advance)w.courses=w.courses.filter(id=>graduate(s,id))
  for(const [key,post] of Object.entries(w.active)){
    if(String(post.person)!==key){delete w.active[+key];continue}
    const id=post.person,p=s.w.people[id]
    if(!status(s,post)){
      const transition=post.kind!==office(s,post.place,post.track).kind
      close(s,post,transition?'機關職權交接，重新核對身分。':'本次任期、交流或履職條件已變。')
      if(transition&&p.seat===post.seat&&term(p).from===post.term&&canStaff(s,p,post.track,post.role,post.place))
        appoint(s,p,post.track,post.role,'按現行機關職權重新核定。')
      changes.add(post.place)
      continue
    }
    const file=personFile(s,id),qualified=licensed(s,post)
    if(post.qualified&&!qualified){
      if(w.missions[id])releaseInspectionMission(s,id,w.missions[id].source)
      revoke(s,id)
      log(s,id,'職前資格待核，暫停承辦。')
    }
    post.qualified=qualified
    if(!qualified&&post.kind!=='籌備'&&p.id!==s.w.player&&!file.course&&advance&&t%6===0){
      if(canStaff(s,p,post.track,post.role,post.place))course(s,p)
      else{close(s,post,'不符合本期專業資格。');changes.add(post.place);continue}
    }
    if(w.missions[id]?.until<=t)releaseInspectionMission(s,id,w.missions[id].source)
    if(advance&&qualified&&post.from<t){
      file.service++
      if(++file.cycle===24)assess(s,p,post)
    }
    payroll(s,p)
  }
  if(w.travel)travelStep(s,w.travel,changes)
  if(w.choices.length)w.choices=w.choices.filter(c=>contestStep(s,c,changes))
  if(changes.size){
    // 交接完成後一次清點本期缺額。補員限本地現任人員，且不會調離其他地區的在任者。
    const occupied=new Map<number,Set<string>>()
    for(const place of changes)occupied.set(place,new Set())
    for(const post of Object.values(w.active))if(post.tour===undefined)occupied.get(post.place)?.add(post.track+post.role)
    for(const [place,roles] of occupied)staff(s,place,roles)
  }
  w.last=t
}

function free(s:Society,p:Person,contender=false){
  const {w}=s
  const offer=w.offer,exchange=offer?.kind==='借調'||offer?.kind==='掛職'
  if(!employed(s,p)||!mayHold(p,w.t,p.grade)||p.assignment||p.holdUntil>w.t||w.resignation?.person===p.id||
    p.id===w.player&&(offer&&!(contender&&exchange)||w.pendingTour)||inspectionMission(s,p.id)||personFile(s,p.id)?.course)return false
  return !w.pending.some(id=>w.seats[id].opening?.contest?.candidates.some(a=>a.id===p.id))
}
function nomination(s:Society,p:Person,role:InspectionRole){
  const w=s.w
  return {person:p.id,term:term(p).from,seat:p.seat!,post:inspectionPost(s,p.id)?.id,
    score:score(s,p)+fit(s,p,role)+roll(w.seed,p.id,w.t,1752,17)-8}
}
function incumbent(s:Society,place:number,track:InspectionTrack,role:InspectionRole){
  return inspectors(s,place,role).find(a=>a.track===track&&a.tour===undefined)
}
// boss 在交流期間優先回傳接收席帶教人，該席空缺時才依接收地層級另找主管。
export function supervisorLabel(s:Society,id:number,lead:number){
  const a=s.w.people[id].assignment
  if(a)return holder(s.w,s.w.seats[a.seat])?.id===lead?'交流帶教':'接收地主管'
  return inspectionPost(s,id)?'編制主管':'直屬上司'
}
export function inspectionLead(s:Society,post:InspectionPost){
  const lead=incumbent(s,post.place,post.track,'主管'),label=post.tour===undefined?'業務主管':'接收地業務主管'
  if(!lead?.qualified)return label+'待補'
  return label+' · '+(lead.person===post.person?'本人':s.w.people[lead.person].name)+' · '+lead.title
}
function nominate(s:Society,p:Person,mode:Contest['mode'],track:InspectionTrack,role:InspectionRole){
  const {t}=s.w,place=area(s,p)
  const poolList=[nomination(s,p,role)]
  const current=incumbent(s,place,track,role)
  // 正副室主任競逐的是同一項業務分工。行政職務、職級和任期仍由原任命決定。
  const leadership=isCentral(place)&&role==='主管'
  const comparison=leadership?'室內主管分工':'同級'
  if(mode!=='調出'){
    const peers=pool(s,place,track,role,false,true).filter(q=>q.id!==p.id&&(leadership||q.grade===p.grade)&&q.id!==s.w.player&&free(s,q))
    const ranked=peers.sort((a,b)=>Number(b.id===current?.person)-Number(a.id===current?.person))
    poolList.push(...ranked.slice(0,2).map(q=>nomination(s,q,role)))
  }
  career(s).choices.push({mode,at:t,person:p.id,place,track,role,pool:poolList,decision:t+1,start:t+2,incumbent:current?.id})
  log(s,p.id,mode==='調出'?'提交調出與移交申請。':'登記'+mode+' · '+track+role+'。'+comparison+'初選 '+poolList.length+' 人，次期複核。')
}
function eligible(s:Society,c:Contest,row:Nomination){
  const p=s.w.people[row.person]
  return free(s,p,true)&&p.seat===row.seat&&term(p).from===row.term&&inspectionPost(s,p.id)?.id===row.post&&
    (c.mode==='調出'||canStaff(s,p,c.track,c.role,c.place)&&
      (!trainingDue(s,office(s,c.place,c.track).kind)||(personFile(s,p.id)?.certified??Infinity)<=s.w.t)&&
      (practice(s,p,c.role)||row.post!==undefined&&
      inspectionPost(s,p.id)?.role===c.role))
}
function contestStep(s:Society,c:Contest,changes:Set<number>){
  const {w}=s,t=w.t,id=c.person,file=personFile(s,id)
  const level=isCentral(c.place)&&c.role==='主管'?'主管分工':'同級'
  if(t<c.decision)return true
  const fail=(text:string)=>{
    file.next=t+4
    changes.add(c.place)
    log(s,id,text)
    return false
  }
  const prior=incumbent(s,c.place,c.track,c.role)
  if(w.pendingTour&&id===w.player)return fail('本人已接受交流，撤回本次分工申請，保留交接紀錄。')
  if(!eligible(s,c,c.pool[0])||c.mode!=='調出'&&prior&&(prior.id!==c.incumbent||inspectionMission(s,prior.person)))
    return fail('分工、任期或資格已變，本次申請截止。')
  if(t===c.decision){
    const rows=c.pool.filter(row=>eligible(s,c,row)).sort((a,b)=>b.score-a.score||a.person-b.person)
    if(c.mode!=='調出'&&rows.length<2)return fail('符合職務條件的'+level+'人選不足，另期補徵。')
    const best=rows[0]
    if(c.mode!=='調出'&&best.score<58)return fail('本輪考察尚未達到任用要求，繼續培訓與歷練。')
    if(!prior&&c.incumbent)log(s,id,'原任已調離，保留同一職缺及本輪合格名單，重新核對人選。')
    c.winner=best.person
    log(s,id,best.person===id?'審議通過，待下半月正式交接。':'本次'+level+'比較未獲選，原分工保留。')
    return true
  }
  const winner=c.pool.find(a=>a.person===c.winner)
  if(t!==c.start||!winner||!eligible(s,c,winner))return fail('交接資格複核未通過，本次不予調整。')
  file.next=t+(id===winner.person?6:4)
  if(c.mode==='調出'){
    close(s,career(s).active[id],'移交原卷，回到原單位一般業務。')
  }else if(prior?.person!==winner.person){
    if(prior)close(s,prior,'本輪職務交接。')
    appoint(s,w.people[winner.person],c.track,c.role,level+'競爭擇任。'+
      (c.track==='紀檢'?'經組織考察及報批。':'經機關考察，按當期程序核定分工。'),winner.person!==id)
  }
  changes.add(c.place)
  return false
}

// 交流使用既有人事徵詢與交接程序。中央交流只跟班研習，辦案仍須正式調入相應機關。
function hosts(s:Society,p:Person,post:InspectionPost){
  const {w}=s,t=w.t,here=post.place
  if(p.id!==w.player||!post.qualified||w.nextOffer>t||career(s).travel||!free(s,p))return []
  const selected=new Map<number,InspectionPost>()
  const changing=new Set(w.pending.flatMap(i=>w.seats[i].opening?.contest?.candidates.map(c=>c.id)??[]))
  for(const host of inspectors(s)){
    const next=host.place,seat=w.seats[host.seat],other=w.people[host.person]
    const duration=province[next]===province[here]?12:24
    if(changing.has(other.id)||!host.qualified||host.track!==post.track||host.tour!==undefined||next===here||selected.has(next)||
      other.grade<=p.grade||other.retire<=t+2||p.retire<=t+2+duration||!holder(w,seat,false)||
      !allowedDestination(w,next,t)||conflicts(w,p.id,other.id)||familyConflict(w,p.id,seat,t+2)||
      inspectionMission(s,other.id))continue
    selected.set(next,host)
  }
  return Array.from(selected.values())
}
function travel(s:Society,p:Person,post:InspectionPost,host:InspectionPost){
  const {w}=s,t=w.t,localTrip=province[post.place]===province[host.place]
  const start=t+2,until=start+(localTrip?12:24),kind=localTrip?'借調':'掛職'
  const national=isCentral(post.place)||isCentral(host.place)
  const reason='赴'+(isCentral(host.place)?'':placeName(host.place,t))+host.title+'所在單位'+kind+'，由'+w.people[host.person].name+
    (national?'帶教。僅跟班研習，交回原卷，不授辦案權。期滿複核回任。':'帶教。另核逐案分工，期滿交接。')
  w.offer={seat:host.seat,kind,reason,decision:t+1,start,until,candidates:[p.id]}
  career(s).travel={origin:post,host:host.id,seat:host.seat,place:host.place,start,until}
  log(s,p.id,'收到交流徵詢。'+reason)
}
function travelStep(s:Society,trip:Visit,changes:Set<number>){
  const {w}=s,t=w.t,original=trip.origin,p=w.people[original.person],a=p.assignment
  if(w.pendingTour?.seat===trip.seat&&w.pendingTour.start===trip.start+2&&w.pendingTour.until===trip.until+2){
    trip.start+=2;trip.until+=2
  }
  if(t<trip.start&&(w.offer?.seat===trip.seat||w.pendingTour?.seat===trip.seat))return
  const same=employed(s,p)&&p.seat===original.seat&&term(p).from===original.term
  if(same&&a?.from===trip.start&&a.seat===trip.seat&&a.until===trip.until){
    if(t===trip.start){
      const host=w.seats[trip.seat].person
      const current=host===null?undefined:inspectionPost(s,host)
      if(isCentral(original.place)||isCentral(trip.place)){
        log(s,p.id,'中央與地方交流，交還原分工及卷宗。僅參與研習，未授予接收機關職權。')
      }else if(current?.id===trip.host&&current.qualified&&mayHold(p,t,p.grade)&&
        (original.track!=='紀檢'||mayVote(p,t))){
        appoint(s,p,original.track,'承辦',a.kind+'期間協助接收機關，另核個案授權。')
      }else log(s,p.id,'帶教或資格已變，僅參加一般交流。')
    }
    return
  }
  delete career(s).travel
  changes.add(original.place)
  if(same&&t>=trip.until&&p.tours.some(v=>v.from===trip.start&&v.seat===trip.seat)&&
    canStaff(s,p,original.track,original.role,original.place)){
    appoint(s,p,original.track,original.role,'交流期滿，重新核對原職後回任。')
  }else log(s,p.id,'未完成此次交流，原案不另授權。')
}

type Option={label:string;description:string;action:InspectionAction}
export type InspectionCareerView={post?:InspectionPost;lead?:string;returnHint?:string;title:string;detail:string[];history:Line[];options:Option[]}
export function inspectionCareerView(s:Society,id:number):InspectionCareerView{
  const {w}=s,t=w.t,p=w.people[id],post=inspectionPost(s,id)
  const detail:string[]=[],options:Option[]=[]
  const central=p?.seat!=null&&isCentral(area(s,p))
  const result:InspectionCareerView={post,title:post?.title??(central?'中央紀檢監察':'地方紀檢監察'),detail,history:[],options}
  if(!s.inspectionCareer||!p||id!==w.player)return result
  const state=career(s),file=personFile(s,id),training=file?.training??0
  const pending=state.choices.find(c=>c.person===id),mission=inspectionMission(s,id)
  const add=(mode:InspectionAction['mode'],label:string,description:string,params:Partial<InspectionAction>={})=>{
    options.push({label,description,action:{type:'inspectionCareer',mode,...params}})
  }
  if(file){
    result.history=file.history.slice().reverse().map(item=>({...item}))
    const latest=file.ratings.at(-1),merit=inspectionMerit(s,id)
    detail.push('專業訓練 '+training+' 個月 · 有效資歷 '+file.service+' 個半月 · 專業薪檔 '+(file.band+1)+
      (latest?' · 上次考評'+latest.grade:''))
    if(merit)detail.push(merit>0?'近一年辦案表現良好，同級選拔與專案選派優先考量。':'近一年有不當介入紀錄，同級選拔扣分，暫不選派專案。')
    const work=file.credits.filter(c=>c.at>(latest?.at??-1)&&c.at<=t)
    if(work.length)detail.push('本輪考評依程序與查證品質記錄。'+
      ['覆核程序','交叉查證','補正錯誤','排除干預','不當介入'].map(label=>label+' '+work.filter(c=>c.quality===label).length).join(' · '))
  }
  if(!employed(s,p))return result
  const place=area(s,p),last=file?.terms.at(-1)
  if(post){
    result.lead=inspectionLead(s,post)
    detail.push(placeName(place,t)+' · '+ym(post.from)+' 起'+(post.tour!==undefined?' · 交流期間':'')+
      (post.qualified?' · 分工有效，承辦另看逐案授權':post.kind==='籌備'?' · 機關權限待核，限籌備及收轉':' · 職前資格待核'))
    if(post.qualified&&trainingDue(s,post.kind))detail.push('監察官等級試點 · '+settings.ranks[file.band])
    if(post.qualified)detail.push('薪檔按試點月薪加計 '+((p.inspectionPay?.permille??0)/10)+'%，與行政職級分列。')
    if(post.role==='主管')detail.push('分管本線業務，紀委書記和監委主任另依不同程序產生。')
  }
  if(mission){detail.push('正參加'+mission.kind+'，至 '+ym(mission.until)+' 交接。');return result}
  if(pending){
    detail.push('已申請'+pending.mode+'，'+ym(pending.decision)+' 複核，'+ym(pending.start)+' 交接。')
    if(t<pending.decision)add('撤回','撤回申請','考察前撤回，保留原分工。')
    return result
  }
  if(state.travel||p.assignment){
    if(!post&&last&&p.assignment&&p.assignment.from===last.until)
      result.returnHint='一般交流期間交回原分工，'+ym(p.assignment.until)+' 回任後可依資格申請回歸。'
    const involvingCentre=central||isCentral(w.seats[p.seat!].place)||!!state.travel&&isCentral(state.travel.place)
    detail.push(involvingCentre?'中央交流保留原編制。到任交還原卷，只跟班研習，不授辦案權，期滿另核回任。':
      state.travel?'專業交流保留原編制。到任後由接收地帶教，個案另核，期滿複核原分工。':
      '一般交流保留原編制，帶教人不轉授辦案權限。期滿後按現職資格參加選拔。')
    return result
  }
  if(file?.course){detail.push('職前訓練至 '+ym(file.course.until)+'，期滿考核。');return result}
  if(!mayHold(p,t,p.grade)||w.resignation?.person===id)return result
  const tour=p.tours.at(-1)
  if(!post&&last&&last.until!==undefined&&((last.seat!==p.seat||last.term!==term(p).from)&&t-last.until<24||
    tour?.from===last.until&&t-tour.until<24))
    result.returnHint='原'+last.title+'分工已交回，專業履歷保留。回歸須按現職資格重新選拔，原卷另核。'
  const agency=w.seats[p.seat!].agency
  const officialTrack=central?tracks.find(track=>agency===settings.central.agencies[track]):undefined
  if(central&&!officialTrack)detail.push('中央紀檢監察分工限對應機關正式任職者。請先經人事程序調入中央紀委或當期監察機關。')
  if(training<8||year(t)>=2022&&file?.certified===undefined&&mayStudyAsOfficer(s,p))
    add('培訓','報名專業訓練','用一個月研習程序、證據與迴避。通過後登記培訓，調職或停權會中止。')
  const after=Math.max(p.holdUntil,file?.next??0)
  if(after>t){detail.push('留任或再次申請期限至 '+ym(after)+'。');return result}
  if(!free(s,p)){detail.push('本期另有人事程序，完成後再申請。');return result}
  if(!post){
    const mode=file?.terms.length?'回歸':'轉入'
    if(!mayVote(p,t))detail.push('紀檢線須有當期黨員資格。')
    if(year(t)>=2022&&!mayStudyAsOfficer(s,p))detail.push('新選任監察官須有大學本科以上學歷，另核職前培訓。')
    if(office(s,place,'監察').kind==='籌備'){
      if(!central)detail.push('本地監察建制或交接日期待核，暫停調入監察線。')
      else if(officialTrack==='監察')detail.push('當期監察調查權待核，僅辦理籌備與收轉。')
    }
    if(!training)detail.push('參加選拔前，先完成一個月專業訓練。')
    for(const track of tracks){
      const kind=office(s,place,track).kind
      if(central&&track!==officialTrack)continue
      if(!training||trainingDue(s,kind)&&file?.certified===undefined)continue
      if(central&&settings.central.supervisors.includes(p.grade)){
        if(canStaff(s,p,track,'主管',place)&&practice(s,p,'主管'))
          add(mode,'申請'+track+'主管分工','正副室主任按本職與實務資歷接受考察。通過複核及交接才分管業務，原職級不變。',{track,role:'主管'})
        else detail.push('主管需專業訓練 '+settings.roles.主管.training+' 個月、專業或現任業務室資歷 '+settings.roles.主管.service+' 個半月。')
        continue
      }
      if(last?.track===track&&last.role!=='承辦'&&canStaff(s,p,track,last.role,place)&&practice(s,p,last.role))
        add('回歸','申請延續'+track+last.role+'分工','以原分工經歷在現職地同級比較，通過複核及交接後另核個案。',{track,role:last.role})
      if(canStaff(s,p,track,'承辦',place))
        add(mode,mode+track+'線','原單位擇優派任，先參加同級比較，通過複核及交接後開始承辦。',{track})
    }
    if(result.returnHint&&!options.some(o=>o.action.mode==='回歸'))detail.push('現職資格或機關設置尚不符合本地選派條件。')
    return result
  }
  add('調出','申請調出','正式移交後返回原單位一般業務，保留歷次分工、培訓與考評。')
  if(!post.qualified)return result
  for(const role of roles){
    if(post.role===role||!canStaff(s,p,post.track,role,place))continue
    const rule=settings.roles[role],previous=incumbent(s,place,post.track,role)
    if(previous&&inspectionMission(s,previous.person))continue
    if(!practice(s,p,role)){
      detail.push(role+'需專業訓練 '+rule.training+' 個月、有效資歷 '+rule.service+' 個半月。')
      continue
    }
    add('競聘','競聘'+role+'分工','經同級比較及複核，擇優交接。行政級別晉升仍依正式人事程序。',{role})
  }
  const available=hosts(s,p,post)
  for(const cross of [false,true]){
    const targets=available.filter(v=>!isCentral(v.place)&&(province[v.place]!==province[place])===cross)
    for(const host of targets.slice(0,3))
      add('交流',(cross?'跨省掛職 · ':'省內借調 · ')+placeName(host.place,t),
        '由'+host.title+'帶教，'+(central?'僅研習，不授辦案權。':'')+(cross?'一年':'半年')+'期滿回任。須另行答覆人事徵詢。',{place:host.place})
  }
  const host=available.find(v=>isCentral(v.place))
  if(host)add('交流','中央掛職 · '+host.title,'跟班研習一年，另行答覆人事徵詢。到任後交還原卷，不取得中央辦案權。',{place:host.place})
  return result
}
export function inspectionCareerAction(s:Society,id:number,a:InspectionAction){
  const parsed=inspectionCareerSchema.safeParse(a)
  if(!parsed.success)throw denied()
  const {mode,track,role,place}=parsed.data
  if(!inspectionCareerView(s,id).options.some(({action:q})=>q.mode===mode&&q.track===track&&q.role===role&&q.place===place))
    throw denied()
  const p=s.w.people[id],post=inspectionPost(s,id)
  if(mode==='培訓')return course(s,p)
  if(mode==='撤回'){
    const state=career(s)
    state.choices=state.choices.filter(c=>c.person!==id)
    log(s,id,'本人於考察前撤回申請。')
    return
  }
  if(mode==='交流'){
    const host=hosts(s,p,post!).find(person=>person.place===place)
    if(!host)throw denied()
    return travel(s,p,post!,host)
  }
  nominate(s,p,mode,track??post!.track,role??post?.role??'承辦')
}
