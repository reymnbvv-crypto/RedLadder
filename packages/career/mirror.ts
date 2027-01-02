import {defaults,type Action,type Decision,type Mirror,type Setup} from './api.ts'
import {agency,closeInquiry,interfere,lodge,type FileCase} from './cases.ts'
import {propose} from './deals.ts'
import {officer,record,relative,tenure,unit} from './events.ts'
import {initInspectionCareer,inspectors,inspectionSampleCandidates,assignInspectionSample,type InspectionRole} from './inspectionCareer.ts'
import {targets} from './influence.ts'
import {note,type Game} from './life.ts'
import {local,regionKey,province} from './officials.ts'
import {supervisionPlan,regime,jurisdiction} from './regimes.ts'
import {sceneWorld,paymentManager} from './scenes.ts'
import {me,societyStep,type Society} from './society.ts'
import {syncTeam,teamDuty,type CaseRole} from './taskforce.ts'
import {age,month} from './time.ts'

let later:{key:string;json:string}|undefined
export function mirrorWorld(protectedCities:readonly string[]|undefined,m:Mirror):Society{
  if(m.startsWith('舊案'))return sceneWorld(protectedCities)
  const key=JSON.stringify(protectedCities??[])
  if(later?.key!==key){
    const s=sceneWorld(protectedCities),at=(2011-1979)*24+6
    for(let t=s.w.t+1;t<=at;t++)societyStep(s,t,undefined,undefined,'1AB 試玩前史')
    later={key,json:JSON.stringify(s)}
  }
  return JSON.parse(later.json)
}
const invalid=()=>Error('案件對照的原職、受理機關或交接者有變。')
function payment(s:Society){
  const role=paymentManager(s)
  if(!role)throw invalid()
  const {p,work}=role,w=s.w,subject=p.id
  w.player=subject
  initInspectionCareer(s)
  const target=targets(s,p.id).find(t=>t.work===work.id)
  if(!target)throw invalid()
  const place=target.place
  // 親屬先接受代付。兩個半月後公司才找本人談工程，是否承諾及簽辦是另外兩件事。
  const d=propose(s,{actor:p.id,place,target,form:'代付',benefit:relative(p.id,'父親'),
    demand:'先付款',cents:720000,started:'家屬牽線'})
  if(!d?.paid)throw invalid()
  // 原件已由工程行付款。接手後只建同一筆帳單的索引，供本人知情後退還。
  s.finance.bills.push({id:d.paid,patient:d.benefit,payer:d.partner,cents:d.cents,at:w.t})
  const plan=supervisionPlan(regime(w.t),province[place],'巡視','黨紀')
  if(!plan.available)throw invalid()
  const at=w.t,actors=[unit('省委巡視組'),unit('醫療費核查')],fact='mirror-bill'
  record(s,{id:fact,at,actors,subject,kind:'巡視移交',place:regionKey(place),links:[d.paid],attachments:[d.paid],
    issue:'利益交換',deal:d.id,work:target.work,text:'來信附工程行代付家人醫療費的收據。請另核付款、知情與經手。'},actors)
  const c=lodge(s,{at,place,cause:'巡視',issue:'利益交換',mandatory:true,subject,deal:d.id,fact,work:target.work})
  c.next=at+2
  return {c,p}
}
function archive(s:Society){
  const w=s.w,at=w.t-240,then=at-1,booked=new Set(w.pending.flatMap(x=>w.seats[x].opening?.contest?.candidates.map(c=>c.id)??[]))
  const candidates=s.works.filter(v=>v.from<then&&v.end>=at&&local(v.place))
  for(const v of candidates){
    const p=w.people.find(person=>{
      if(person.seat===null||person.retire<=w.t+24||person.assignment||booked.has(person.id)||w.seats[person.seat].party)return false
      return person.terms.some(o=>o.from<then&&o.to!==undefined&&o.to>at&&o.to<w.t&&w.seats[o.seat].place===v.place&&
        !w.seats[o.seat].party&&w.seats[o.seat].grade>=2)
    })
    if(!p)continue
    const place=v.place,work=v.id,subject=p.id,who=officer(p.id),site=unit('工程查驗'),office=tenure(w,p,then)
    const address={place:regionKey(place),work,subject,office}
    // 依實際任期載入十年前的收件與暫結紀錄。無新證據時舊處理原封保留。
    const old:Society={...s,w:{...w,t:at,player:null}}
    const receipt='mirror-receipt',incident='mirror-incident',original='mirror-report',actors=[who,site]
    record(old,{...address,id:receipt,at:then,actors,kind:'工程追蹤',text:'本人留存的查核回執，上有收文與督辦簽名。'},actors)
    record(old,{...address,id:incident,at,actors,kind:'工程事故',text:'現場登記顯示督辦收到警報，原抄件未登回覆。',
      conduct:{role:'督辦',noticeAt:then,omitted:true,grave:true}},[site])
    record(old,{...address,id:original,at,actors:[site],kind:'來信',text:'反映督辦未處置。原件未附，待查。'},[site])
    const c=lodge(old,{at,place,subject,work,cause:'舉報',fact:original,issue:'失職',mandatory:true})
    c.result=[]
    closeInquiry(old,c,'原始登記尚未取得，現有材料不足以追究個人責任。')
    old.cases.active=old.cases.active.filter(k=>k!==c.id)
    old.book.signals=[]
    const fact='mirror-reopen',from=unit('檔案館')
    record(s,{id:fact,at:w.t,kind:'關聯案件',text:'十年前的現場登記移交到館，另行核對分工與當年回覆。',subject,
      issue:'失職',place:regionKey(place),work,links:[incident,original],actors:[from]},[from])
    const reopened=lodge(s,{at:w.t,subject,place,work,cause:'關聯案件',issue:'失職',mandatory:true,fact,extra:[incident]})
    if(reopened!==c||!c.reopening)throw invalid()
    w.player=subject
    initInspectionCareer(s)
    // 說情另記，不參與舊工程是否有回覆的判斷。
    const by=w.people.find(q=>q.id!==subject&&q.seat!==null&&q.grade>p.grade&&w.seats[q.seat].chief&&q.retire>w.t+12)
    if(by)interfere(s,c,by.id,'拖延')
    return {c,p}
  }
  throw invalid()
}
function staff(s:Society,c:FileCase){
  const a=agency(c),track=a.kind==='黨紀'?'紀檢':'監察'
  if(a.power!=='調查')throw invalid()
  for(const role of ['調查','審理','主管'] as InspectionRole[]){
    if(inspectors(s,a.place,role).some(x=>x.kind===a.kind&&x.qualified))continue
    const id=inspectionSampleCandidates(s,a.place,track,role).find(id=>!c.subjects.includes(id))
    if(id!==undefined)assignInspectionSample(s,id,track,role)
  }
  const seats=syncTeam(s,c)
  const team=(role:InspectionRole)=>inspectors(s,a.place,role).find(p=>p.kind===a.kind&&p.qualified&&!c.subjects.includes(p.person))
  return {調查:seats.find(m=>m.role==='調查')?.person,審理:team('審理')?.person,批准:team('主管')?.person}
}
// 主管初核入口沿用原代付款，增列同一工程的獨立來函。來件沒有聲稱第二人收錢。
function additionalLetter(s:Society,c:FileCase){
  const o=c.origins[0],a=agency(c),at=s.w.t,{place,work}=o
  const target=s.w.people.find(p=>p.seat!==null&&!c.subjects.includes(p.id)&&!s.inspectionCareer?.active[p.id]&&
    [place,a.place].includes(s.w.seats[p.seat].place)&&p.grade>=2&&p.retire>at+12&&
    jurisdiction(s,p.id,at,undefined,{conductAt:at,origin:place}).primary.name===c.primary)
  if(!target||work===undefined)throw invalid()
  const actors=[unit('工程審計組')],fact='mirror-other',subject=target.id
  record(s,{id:fact,at,actors,subject,kind:'審計移送',place:regionKey(place),issue:'失職',work,
    text:'同項工程另有審計來函，請核對現場驗收的責任歸屬。'},actors)
  const second=lodge(s,{at,place,work,cause:'審計',issue:'失職',mandatory:true,subject,fact})
  if(second.primary!==c.primary||!c.related.includes(second.id))throw invalid()
  second.next=c.next
}
function roleOf(m:Mirror):CaseRole|undefined{
  if(m==='代付調查'||m==='舊案現查')return '調查'
  if(m==='代付審理')return '審理'
  if(m==='代付批准'||m==='代付分工')return '批准'
}
export function takeMirror(s:Society,mirror:Mirror){
  const {w}=s,{c,p}=mirror.startsWith('代付')?payment(s):archive(s)
  const team=staff(s,c),role=roleOf(mirror)
  if(mirror==='代付分工')additionalLetter(s,c)
  const id=role?team[role]:p.id
  if(id===undefined)throw Error(c.primary+'沒有符合條件的'+role+'人員。')
  const player=w.people[id],seat=w.seats[player.seat!]
  w.player=player.id
  w.nextOffer=w.t+12
  w.joinedCounts={hired:w.totals.hired,retired:w.totals.retired,crossed:w.totals.crossed}
  const setup:Setup={...defaults,year:1991,seed:w.seed,name:player.name,mirror,married:true,party:player.party,sex:player.sex,place:seat.place,
    age:age(player.birth,w.t),month:month(player.birth),education:player.education as Setup['education'],major:'法律'}
  return {setup,p:player}
}
export function introduce(g:Game,m:Mirror){
  const role=roleOf(m)
  if(m==='代付分工')note(g,'初核分工','同一工程先後有兩份來函。可在承辦卷宗分配工作、併案初核，或維持分卷。')
  else if(role)note(g,'到任','現任'+me(g).name+'。先核對當期職責。收到委派後才能查閱授權案卷。')
  else note(g,'到任','接任原來的職務、家庭與既有檔案。收到正式通知後才可在紀律頁查閱本人卷宗。')
}
export function mirrorNext(g:Game,d:Decision|null):Action|null{
  const m=g.start.mirror!,role=roleOf(m),id=me(g).id
  const c=Object.values(g.cases.files).find(v=>v.origins.some(o=>o.fact===(m.startsWith('代付')?'mirror-bill':'mirror-reopen')))!
  if(!c||g.ended||c.stage==='結案')throw Error('試玩在'+(c?.stage??'交接')+'未抵達'+m+'。')
  if(m==='代付分工'&&c.stage==='初核'&&!d)return null
  if(role?teamDuty(g,c,id)===role&&(role==='調查'?c.stage==='初核'&&(!d||d.kind==='辦案'):role==='審理'?c.stage==='審理':c.stage==='批准'):
    m==='代付當事人'?d?.options.some(o=>o.id.startsWith('contact-')):c.stage==='核對')return null
  const first=d?.options.find(o=>!o.disabled)
  return first?{type:'choose',id:first.id}:{type:'advance',ticks:1}
}
