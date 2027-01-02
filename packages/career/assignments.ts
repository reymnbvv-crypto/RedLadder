import {paidRest} from './family.ts'
import {familyCar} from './holdings.ts'
import assignments from '../../data/scenarios/assignments.json' with {type:'json'}
import type {Game} from './life.ts'
import {businessExcluded,inLawConflict} from './interests.ts'
import {mayLead,mayServe,mayVote,type Person} from './officials/model.ts'
import {trainingNeed} from './officials/appointments.ts'
import {activePost,conflicts,dutySeat,holder,placeName,sameAgency} from './officials/regions.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {atWork,home,me,town} from './society.ts'
import {careSlots,careCredit} from './household.ts'
import {canDirect} from './works.ts'
import {roll} from './time.ts'
import {allocate,occupiedLabel,replenishment,travelSaving,type Planning} from './timetable.ts'

type Duty={seat:number;from:number;post?:string}
export type Pledge={
  id:number;due:number;task:'主持工作'|'帶教';done:number;start:number;partner?:number
  place:number;issuer:number;field:string;priority?:boolean
  host?:Duty;other?:Duty;partnerAt?:number;assistant?:Duty;interrupted?:number;lastWork?:number
}
export type WorkOrder={
  key:string;person:number;name:string;task:Pledge['task'];title:string;detail:string;place:string
  start:number;due:number;done:number;partner?:number;priority:boolean;paused:boolean
  assistants:{id:number;name:string}[]
  eta?:number;forecast:number;next:number
}

// 原職任期及另行任命的專業分工都要相符。薪津記錄逐期刷新，其時間不是任期起點。
export function pledgeDuty(g:Game,p:Person):Duty{
  return {seat:p.seat!,from:p.terms.at(-1)!.from,post:g.inspectionCareer?.active[p.id]?.id}
}
function handedOver(g:Game,p:Person,start:number,duty?:Duty){
  const {w}=g,term=p.terms.at(-1),seat=p.seat===null?undefined:w.seats[p.seat]
  if(!seat||seat.person!==p.id||!term||term.seat!==seat.id||term.from>start||w.t>=(term.to??Infinity)||
    !activePost(seat,w.t)||p.assignment||p.retire<=w.t||(p.resigned??Infinity)<=w.t)return true
  return !!duty&&(duty.seat!==seat.id||duty.from!==term.from||duty.post!==g.inspectionCareer?.active[p.id]?.id)
}
export function onDuty(g:Game,p:Person){
  const w=g.w,seat=p.seat===null?undefined:w.seats[p.seat]
  if(!seat||holder(w,seat,false)!==p)return false
  if(!w.national)return true
  if(seat.grade>0&&!mayLead(p,w.t)||seat.party&&!mayVote(p,w.t))return false
  return !p.supervision&&!g.inspectionCareer?.active[p.id]||inspectionPost(g,p.id)?.person===p.id
}
const assignmentField=(g:Game,p:Person)=>p.supervision?'紀檢':dutySeat(g.w,p)?.field??p.field
export function assignment(g:Game,o:Person,task:Pledge['task']):Pledge{
  const w=g.w,p=me(g),field=assignmentField(g,p)
  return {id:o.id,due:w.t+6,task,done:0,start:w.t,place:town(g),issuer:atWork(w,o),field,
    ...w.national&&{host:pledgeDuty(g,p),other:pledgeDuty(g,o)}}
}
export function brief(g:Game,q:Pledge){
  const entries=assignments[q.field as keyof typeof assignments]??assignments.綜合
  const {title,summary}=entries[roll(g.w.seed,q.id,q.start,224,entries.length)]
  return q.task==='帶教'?{title:'帶教 · '+title,detail:'帶後輩實地辦理，完成後檢閱其報告並分功。'+summary}:
    {title,detail:summary}
}
const key=(q:Pledge)=>'work-'+q.start+'-'+q.id
// 同一時段只給一件人情工作。按到期、承接先後排序，點名優先只持續到該件做完。
function queue(g:Game){
  return (g.network?.pledges??[]).toSorted((a,b)=>
    Number(a.done>=6)-Number(b.done>=6)||Number(!!b.priority)-Number(!!a.priority)||a.due-b.due||a.start-b.start)
}
export function prioritize(g:Game,id:string){
  const list=g.network?.pledges??[],p=me(g),t=g.w.t
  const next=list.find(q=>key(q)===id&&q.done<6&&q.due>t&&!workPaused(g,q))
  if(g.ended||p.seat===null||!mayServe(p,t)||(!id?!list.some(q=>q.priority):!next))throw Error('查無可調整順序的工作。')
  for(const q of list)delete q.priority
  if(next)next.priority=true
  g.briefing=next?'下個「主持工作」時段優先辦理「'+brief(g,next).title+'」。':'恢復依交卷期限安排主持工作。'
}
export function workFor(g:Game){
  if(!g.network?.pledges.length||me(g).seat===null||!mayServe(me(g),g.w.t))return
  const q=queue(g).find(q=>q.done<6&&q.due>g.w.t&&!workPaused(g,q))
  if(!q)return
  delete q.interrupted
  if(q.task==='帶教')q.lastWork=g.w.t
  if(++q.done===6)delete q.priority
}

export function recused(g:Game,o:Person){
  const w=g.w,p=me(g),seat=dutySeat(w,o)
  return conflicts(w,p.id,o.id)||inLawConflict(w,p.id,o.id)||!!seat&&businessExcluded(g,p.id,seat.place,seat.field)
}
export function transferReason(g:Game,q:Pledge){
  const w=g.w,o=w.people[q.id],p=me(g)
  if(p.death||g.ended)return '本人身故'
  if(p.seat===null)return '本人已交職'
  if(o.seat===null||o.death)return o.name+'已離任'
  if(w.national&&(handedOver(g,p,q.start,q.host)||handedOver(g,o,q.start,q.other)||
    q.place===q.issuer&&!sameAgency(w.seats[p.seat],w.seats[o.seat])))return '原任分工已交接'
  if(recused(g,o)||businessExcluded(g,p.id,q.place,q.field))return '須迴避該項分工'
  if(town(g)!==q.place||atWork(w,o)!==q.issuer||assignmentField(g,p)!==q.field)return '原任分工已交接'
  if(q.task==='帶教'?(o.grade>=p.grade||o.assignment||p.assignment):o.grade<=p.grade)return '任職條件已改變'
}
export function workPaused(g:Game,q:Pledge){
  if(!g.w.national)return me(g).seat===null||!mayServe(me(g),g.w.t)
  return !!transferReason(g,q)||!onDuty(g,me(g))||!onDuty(g,g.w.people[q.id])
}
export function canAssist(g:Game,other:Person,q?:Pledge){
  const w=g.w,p=me(g),host=q?.host?.seat??p.seat
  if(!other||other===p||!onDuty(g,other)||other.grade>p.grade||atWork(w,other)!==(q?.place??town(g))||recused(g,other))return false
  if(!w.national)return true
  if(host===null||!sameAgency(w.seats[host],w.seats[other.seat!]))return false
  return !q||!handedOver(g,other,q.partnerAt??q.start,q.assistant)
}
export function sharedTask(g:Game,id:number){
  if(!g.network?.pledges.length)return
  const w=g.w
  if(!canAssist(g,w.people[id]))return
  return queue(g).find(q=>q.task==='主持工作'&&q.partner===undefined&&q.id!==id&&q.due>w.t&&q.done<6&&
    q.issuer===town(g)&&(w.national?!workPaused(g,q):!transferReason(g,q)))
}

const separate=(g:Game)=>home(g).spouse!==null&&home(g).home!==town(g)
const lessonsLeft=(g:Game)=>g.course?Math.max(0,(g.course.target-me(g).training)*6-(g.study??0)):0

function trainingLeft(g:Game,t:number){
  const p=me(g)
  if(p.seat===null||p.grade>=(g.w.national?8:6)||p.training>=36)return 0
  const target=Math.min(36,trainingNeed(p,t,p.grade+1))
  return Math.max(0,(target-p.training)*6-(g.study??0))
}
function rules(g:Game,t:number,study=lessonsLeft(g),elder=g.care,company=home(g).arrangement?.careAt,training=trainingLeft(g,t)){
  const reserved=!!home(g).arrangement&&careSlots(g,t,elder,company)>0
  return {study,training,reserved,separate:separate(g),course:!!g.course&&t<=g.course.due&&study>0}
}
export function timetable(g:Game,t:number,used:number,energy:number,study=lessonsLeft(g),
  elder=g.care,company=home(g).arrangement?.careAt,training=trainingLeft(g,t)){
  const plan=g.schedule.length?g.schedule:[g.focus,g.focus,g.focus]
  return allocate(plan,rules(g,t,study,elder,company,training),used,energy,g.pursuits)
}

function occupiedTime(g:Game,t:number,energy:number){
  const p=me(g)
  const immediate=t===g.w.t+1
  let used=immediate?g.visits.length:0
  if(t%6===0&&!p.supervision)for(const v of g.works){
    if(used>=3||energy<12)break
    if(v.player?.direct&&v.manager===p.id&&v.place===town(g)&&!v.done&&(immediate||v.end>=t)&&canDirect(g,v,p)){
      used++;energy-=4
    }
  }
  return {used,energy}
}
export function plannedTime(g:Game,t:number,energy=g.energy,study=lessonsLeft(g),elder=g.care,
  company=home(g).arrangement?.careAt,training=trainingLeft(g,t)){
  const start=occupiedTime(g,t,energy)
  return timetable(g,t,start.used,start.energy,study,elder,company,training)
}

// 排程試算與逐期執行使用同一恢復規則。試算只取已發生的奔波和本人已參與的危機。
function recovery(g:Game,t:number,before:number,prior:number){
  const f=home(g),p=me(g),years=Math.floor((t-p.birth)/24)
  const support=(f.harmony>=55?1:0)-(f.pressure>1?2:0)
  const travel=t===g.w.t+1&&g.visits.some(i=>i>=0&&g.w.people[i]&&atWork(g.w,g.w.people[i])!==town(g))
  const crisis=g.crises?.some(c=>c.acts.some(a=>a.by===p.id&&a.at>=t-2&&a.at<=t))
  return {before,prior,support:support+paidRest(f,t),car:familyCar(g),travel,crisis:!!crisis,health:g.health,separate:separate(g),national:!!g.w.national,senior:years>=55}
}
// 無一般席位者仍按同一份已付款紀錄及實際行程計算生活便利。
export function householdRecovery(g:Game,t:number,care:number){
  return paidRest(home(g),t)+travelSaving(recovery(g,t,0,0),care)
}
export function recover(g:Game,t:number,energy:number,before:number,prior:number,rest:number,care:number,used:number){
  return replenishment(recovery(g,t,before,prior),energy,rest,care,used)
}
export function planning(g:Game):Planning{
  const t=g.w.t+1,{used,energy}=occupiedTime(g,t,g.energy)
  const occupied:string[]=g.visits.map(occupiedLabel)
  while(occupied.length<used)occupied.push('親自督辦')
  return {occupied,energy,...rules(g,t),...recovery(g,t,g.lastRecovery??Math.max(85,g.energy),g.load??0)}
}

// 只按已知日程估計，沒有模擬未來人事與突發事件。交卷期限內，後一件不能搶用前一件的格數。
function forecast(g:Game,rows:WorkOrder[]){
  const start=g.w.t,a=home(g).arrangement
  let load=g.load??0,before=g.lastRecovery??Math.max(85,g.energy)
  let energy=g.energy,study=lessonsLeft(g),elder=g.care,company=a?.careAt??0,trained=0
  for(let t=start+1;rows.some(r=>r.due>=t&&r.forecast<6&&!r.paused);t++){
    const day=plannedTime(g,t,energy,study,elder,company,Math.max(0,trainingLeft(g,t)-trained))
    trained+=day.slots.filter(s=>s.task==='進修培訓').length
    study=day.study
    if(a&&day.care){
      const credit=careCredit(g,t,day.care,elder,company)
      elder+=credit.elder
      company+=credit.company
    }
    for(const slot of day.slots){
      if(slot.task!=='主持工作')continue
      const q=rows.find(r=>r.due>=t&&r.forecast<6&&!r.paused)
      if(!q)break
      if(t===start+1)q.next++
      if(++q.forecast===6)q.eta=t
    }
    const next=recover(g,t,day.energy,before,load,day.rest,day.care,day.used)
    energy=before=next.energy
    load=next.load
  }
}
export function workOrders(g:Game,withAssistants=true):WorkOrder[]{
  if(!g.network?.pledges.length||g.ended)return []
  const w=g.w
  const list=queue(g)
  const rows=list.map((q):WorkOrder=>({
    key:key(q),person:q.id,name:w.people[q.id].name,task:q.task,place:placeName(q.place,q.start),...brief(g,q),
    due:q.due,start:q.start,done:q.done,priority:!!q.priority,partner:q.partner,
    assistants:[],paused:workPaused(g,q),forecast:q.done,next:0
  }))
  if(withAssistants&&rows.some(q=>!q.paused&&q.task==='主持工作'&&q.done<6&&q.partner===undefined)){
    for(const [id,a] of Object.entries(g.network.ties)){
      if(a.work<=0&&a.private<=0&&a.credit<=0&&!a.events.some(e=>e.kind==='共事'))continue
      const q=sharedTask(g,+id)
      if(q)rows[list.indexOf(q)].assistants.push({id:+id,name:w.people[+id].name})
    }
  }
  forecast(g,rows)
  return rows
}
