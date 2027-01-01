import type {Decision} from '../api.ts'
import {civilDay,date,firstDay,periodOf,roll} from '../time.ts'
import {mayHold,mayServe,mayVote,type Hooks,type OfficeWorld,type Person} from './model.ts'
import calendar from '../../../data/scenarios/centralCommittee.json' with {type:'json'}

// 模擬名單獨立於核定史料的真人席位。正式人選與候補名次只在大會閉幕時產生。
type Election={term:number;at:number;day?:string;full:number;alternate:number}
type Choice='congress-consent'|'congress-report'|'congress-pass'
type Delegate={id:number;basis:number;respond?:Choice;checked?:number;ballot?:'正式'|'候補';votes?:number}
export type Congress=Election&{field:Delegate[]}
export type Roster=Election&{principals:number[];reserves:number[];vacancies:number}
export type Membership={
  term:number;role:'中央委員'|'中央候補委員';from:number;fromDay:number;to?:number;toDay?:number
  route:'當選'|'連任'|'遞補';order?:number;vacated?:'屆滿'|'遞補'|'喪失黨籍'|'身故'
}
const schedule:Election[]=calendar.elections.map(q=>({...q,at:periodOf(civilDay(q.day))}))
const reviews=new Map(calendar.review.map(d=>[periodOf(civilDay(d)),civilDay(d)]))
const reviewsCeiling=Math.max(...reviews.keys())
function decisionDay(r:Election,t:number){
  return r.at===t&&r.day?civilDay(r.day):reviews.get(t)??firstDay(t)
}
function next(t:number):Election{
  const real=schedule.find(e=>e.at>=t)
  if(real)return real
  const e=schedule.at(-1)!,n=Math.ceil((t-e.at)/120)
  return {at:e.at+n*120,term:e.term+n,full:e.full,alternate:e.alternate}
}
const holding=(p:Person,t:number)=>p.central?.findLast(q=>q.from<=t&&t<(q.to??Infinity))
export function centralOffice(p:Person,t:number){
  // 暫停黨權不抹掉任期，也不提供政治便利。
  if(!mayVote(p,t))return
  return holding(p,t)
}
export function centralTitle(p:Person,t:number,owner=false){
  const m=holding(p,t)
  return m?'第'+m.term+'屆'+m.role+(m.order?'（候補第 '+m.order+' 順位）':'')+(owner&&!mayVote(p,t)?' · 黨權暫停':''):''
}
export function centralPeers(w:OfficeWorld,p:Person){
  const m=centralOffice(p,w.t),r=w.roster
  if(!m||!r||m.term!==r.term||p.seat===null||!mayServe(p,w.t))return []
  // 同屆分組交流限少數人。正式委員的接觸面較廣，名冊本身不創造私交。
  const all=[...r.principals,...r.reserves]
  const i=all.indexOf(p.id)
  if(i<0)return []
  return all.slice(i+1).concat(all.slice(0,i)).filter(id=>{
    const o=w.people[id]
    return o.seat!==null&&!!centralOffice(o,w.t)&&mayServe(o,w.t)
  }).slice(0,m.role==='中央委員'?4:2)
}
const service=(p:Person,t:number,at=t)=>p.partyFrom!==undefined&&p.partyFrom<=at-120&&mayVote(p,t)
const eligible=(p:Person,t:number,at:number,h?:Hooks)=>p.seat!==null&&p.grade>=6&&
  p.retire>at&&service(p,t,at)&&mayHold(p,t,p.grade)&&mayServe(p,t)&&!h?.underInquiry?.(p.id)
function accomplishments(p:Person,t:number){
  const a=(p.results??[]).filter(x=>x[0]>t-72&&x[0]<=t)
  return {good:a.filter(x=>x[2]&&x[3]).length,failed:a.filter(x=>!x[2]).length}
}
const priority=(p:Person,t:number)=>{
  const {good,failed}=accomplishments(p,t)
  const incumbent=centralOffice(p,t)
  return Math.round((p.merit*3+p.trust*2+p.skill+p.integrity)/7)+
    (p.grade-6)*6+Math.min(5,good*2)-Math.min(8,failed*2)+(incumbent?incumbent.order?2:4:0)
}
function report(w:OfficeWorld,h:Hooks,id:number,text:string){
  if(w.player===id)h.event({kind:'中央選任',people:[id],text})
}
function introduce(w:OfficeWorld,h:Hooks,e:Election){
  const t=w.t,field:Delegate[]=[]
  for(const s of w.seats){
    if(s.grade<6||s.person===null)continue
    const p=w.people[s.person]
    if(!eligible(p,t,e.at,h)||s.id!==p.seat)continue
    const basis=priority(p,t)+roll(w.seed,p.id,e.at,1811,9)
    field.push({id:p.id,basis})
  }
  field.sort((a,b)=>b.basis-a.basis||a.id-b.id)
  field.length=Math.min(field.length,2*(e.full+e.alternate))
  w.congress={...e,field}
  for(const candidate of field)report(w,h,candidate.id,'第'+e.term+'屆中央委員會人選醞釀，列入考察範圍。尚未選舉，現職照舊。')
}
export function congressDecision(w:OfficeWorld,slots:number):Decision|undefined{
  const r=w.congress
  if(!r||w.player===null||w.t>=r.at-4)return
  const q=r.field.find(c=>c.id===w.player),p=w.people[w.player]
  if(!q||q.respond||!eligible(p,w.t,r.at))return
  const n=accomplishments(p,w.t)
  return {kind:'中央人選',title:'第'+r.term+'屆中央委員會人選考察',
    body:'組織徵詢本人意見。正式委員、候補委員分別差額比較，按本局名冊及得票順序辦理。現任公職及待遇仍按原任命。',
    facts:[{key:'election',label:'預計選舉',value:date(r.at)+(r.day?'':' · 推演')},
      {key:'records',label:'近三年實績',value:'主持完成 '+n.good+' 件，未成 '+n.failed+' 件。'},
      {key:'remaining',label:'本期剩餘',value:slots+' 個時段'}],
    options:[{id:'congress-consent',title:'同意考察',detail:'依現有實績、任職與組織意見參與比較。'},
      {id:'congress-report',title:'提交主持成果',detail:'用一個時段核對工作原件，成功和未成的專案一同送查。',cost:'占一個時段',disabled:!n.good?'近三年沒有核實過的主持成果。':slots<1?'本半月時段已用完。':undefined},
      {id:'congress-pass',title:'婉辭本屆考察',detail:'本屆選舉不列名。原有身分按原任期處理。'}]}
}
export function answerCongress(w:OfficeWorld,id:string,visits:number[]){
  const option=congressDecision(w,3-visits.length)?.options.find(o=>o.id===id)
  if(!option||option.disabled)throw Error('本屆徵詢已結束或不符合條件。')
  const q=w.congress!.field.find(x=>x.id===w.player)!
  q.respond=id as Choice
  if(id==='congress-report')visits.push(-1)
  return option.title
}
function review(w:OfficeWorld,h:Hooks,r:Congress){
  for(const q of r.field){
    const p=w.people[q.id]
    if(q.id!==w.player){
      const willing=p.retire-r.at>=24||p.ambition>=50
      q.respond=!willing?'congress-pass':p.ambition>60&&accomplishments(p,w.t).good?'congress-report':'congress-consent'
    }
    if(!q.respond||q.respond==='congress-pass'||!eligible(p,w.t,r.at,h))continue
    const files=accomplishments(p,w.t)
    const check=q.respond==='congress-report'?Math.min(4,files.good*2)-Math.min(5,files.failed):0
    const support=h.support?.(p.id,p.seat!)??0
    q.checked=Math.round((q.basis+priority(p,w.t))/2)+check+support
  }
  const list=r.field.filter(q=>q.checked!==undefined).sort((a,b)=>b.checked!-a.checked!||a.id-b.id)
  const count=r.full+r.alternate
  const finalists=list.slice(0,count+Math.ceil(count/3))
  // 一人只列一張選票，正式委員落選也不擠入另一張候補名單。
  const cutoff=Math.min(r.full+Math.ceil(r.full/3),Math.max(r.full,finalists.length-r.alternate))
  finalists.forEach((q,i)=>{q.ballot=i<cutoff?'正式':'候補'})
  if(w.player!==null&&r.field.some(q=>q.id===w.player&&q.respond!=='congress-pass')){
    report(w,h,w.player,finalists.some(q=>q.id===w.player)?'組織已核實材料，提交第'+r.term+'屆黨代會差額選舉。':'資格複查及組織比較後，未列入本屆選舉名單。')
  }
  r.field=finalists
}
function begin(w:OfficeWorld,h:Hooks,r:Roster,id:number,route:Membership['route'],order?:number){
  const p=w.people[id],role=order?'中央候補委員':'中央委員'
  const term:Membership={term:r.term,from:w.t,fromDay:decisionDay(r,w.t),role,route}
  if(order)term.order=order
  ;(p.central??=[]).push(term)
  report(w,h,id,route+'第'+r.term+'屆'+role+(order?'，本局候補第 '+order+' 順位':'')+'。原公職任期另記。')
}
function end(p:Person,t:number,reason:Membership['vacated'],day=firstDay(t)){
  const current=holding(p,t)
  if(current){current.to=t;current.toDay=Math.max(day,current.fromDay);current.vacated=reason}
}
function close(w:OfficeWorld,h:Hooks,r:Congress){
  const ballots=r.field.filter(q=>q.checked!==undefined&&eligible(w.people[q.id],w.t,r.at,h))
  for(const q of ballots)q.votes=q.checked!*100+roll(w.seed,q.id,r.at,1812,1101)
  ballots.sort((a,b)=>b.votes!-a.votes!||b.checked!-a.checked!||a.id-b.id)
  const old=w.roster
  const members=ballots.filter(q=>q.ballot==='正式').slice(0,r.full).map(q=>q.id)
  const reserves=ballots.filter(q=>q.ballot==='候補').slice(0,r.alternate).map(q=>q.id)
  const {field,...info}=r
  if(old)for(const id of old.principals.concat(old.reserves)){
    end(w.people[id],w.t,'屆滿',decisionDay(r,w.t))
    if(!members.includes(id)&&!reserves.includes(id))report(w,h,id,'第'+old.term+'屆中央委員會任期屆滿，未再當選。')
  }
  // 兩張選票各自結算。投票前複核使實選少於本屆名額時保留缺額，待下一次全會查驗候補人選。
  const next:Roster={...info,principals:members,reserves,vacancies:r.full-members.length}
  w.roster=next
  for(const id of members)begin(w,h,next,id,old?.principals.includes(id)?'連任':'當選')
  reserves.forEach((id,i)=>begin(w,h,next,id,old?.reserves.includes(id)?'連任':'當選',i+1))
  for(const q of field)if(!members.includes(q.id)&&!reserves.includes(q.id)&&!old?.principals.includes(q.id)&&!old?.reserves.includes(q.id))
    report(w,h,q.id,'第'+r.term+'屆資格複核及差額選舉結束，未當選。')
  delete w.congress
}
export function membershipExit(p:Person,t:number,day?:number){
  if(!p.central)return
  if(p.death&&p.death.at<=t)end(p,p.death.at,'身故',day)
  else if(!p.party)end(p,t,'喪失黨籍',day)
}
function replenish(w:OfficeWorld,h:Hooks,r:Roster){
  const t=w.t
  function retain(id:number){
    const p=w.people[id]
    membershipExit(p,t)
    return holding(p,t)?.term===r.term
  }
  const kept=r.principals.filter(retain)
  r.vacancies+=r.principals.length-kept.length
  r.principals=kept
  r.reserves=r.reserves.filter(retain)
  const alternateDate=r.term!==20||t>reviewsCeiling
  if(!r.vacancies||t<=r.at||!reviews.has(t)&&(!alternateDate||(t-r.at)%24!==0))return
  // 本屆未查清的高順位候補先保留原名次。只在本次複核具資格者中依序遞補。
  for(const id of [...r.reserves]){
    if(!r.vacancies)break
    const p=w.people[id]
    if(!service(p,t)||h.underInquiry?.(id)||!mayHold(p,t,p.grade)||!mayServe(p,t))continue
    end(p,t,'遞補',decisionDay(r,t))
    r.reserves.splice(r.reserves.indexOf(id),1)
    r.principals.push(id)
    r.vacancies--
    begin(w,h,r,id,'遞補')
  }
}
export function congressStep(w:OfficeWorld,h:Hooks){
  if(!w.national||w.t<0)return
  const t=w.t,r=w.congress
  if(r?.at===t){close(w,h,r);return}
  if(w.roster)replenish(w,h,w.roster)
  if(r&&t===r.at-4)review(w,h,r)
  const e=next(t)
  if(t===e.at-8)introduce(w,h,e)
}
