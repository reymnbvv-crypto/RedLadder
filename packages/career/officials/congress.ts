import {hasCentralPost,servingOffice} from './centralService.ts'
import type {Decision} from '../api.ts'
import {civilDay,date,firstDay,periodOf,roll,year} from '../time.ts'
import {mayHold,mayLead,mayServe,mayVote,type Hooks,type OfficeWorld,type Person} from './model.ts'
import calendar from '../../../data/scenarios/centralCommittee.json' with {type:'json'}

// 模擬名單獨立於核定史料的真人席位。正式人選與候補名次只在大會閉幕時產生。
type Election={term:number;at:number;day?:string;full:number;alternate:number}
type Choice='congress-consent'|'congress-report'|'congress-pass'
type Delegate={id:number;basis:number;respond?:Choice;checked?:number;ballot?:'正式'|'候補';votes?:number}
export type Congress=Election&{field:Delegate[];reviewed?:boolean}
export type Roster=Election&{principals:number[];reserves:number[];vacancies:number;lastReview?:number}
export type Membership={
  term:number;role:'中央委員'|'中央候補委員';from:number;fromDay:number;to?:number;toDay?:number
  route:'當選'|'連任'|'遞補';order?:number;vacated?:'屆滿'|'遞補'|'喪失黨籍'|'身故'
}
const schedule:Election[]=calendar.elections.map(q=>({...q,at:periodOf(civilDay(q.day))}))
const reviews=new Map(calendar.review.map(d=>[periodOf(civilDay(d)),civilDay(d)]))
const reviewsCeiling=Math.max(...reviews.keys())
function decisionDay(r:Election,t:number){
  // 推演屆期沿用閉幕月日，不把推演日期寫成核定史料。
  return r.at===t?civilDay(r.day??year(t)+'-'+calendar.projectedClose):reviews.get(t)??firstDay(t)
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
// 公開榜單按原得票及遞補順序查當屆任期。失去公職或暫停黨權不等同卸任委員。
// 死亡、黨籍變動可在本期人事排程之後發生，不等到下期才從查詢結果中移除。
export function publicRoster(w:OfficeWorld):Roster|undefined{
  const r=w.roster,t=w.t
  if(!r||t<r.at||t>=next(r.at+1).at||next(r.at).term!==r.term)return
  const term=r.term,seen=new Set<number>()
  function valid(id:number,role:Membership['role']){
    const p=w.people[id]
    if(!p||p.id!==id||seen.has(id)||!p.party||p.death&&p.death.at<=t)return false
    const m=holding(p,t)
    if(m?.term!==term||m.role!==role)return false
    seen.add(id)
    return true
  }
  const principals=r.principals.filter(id=>valid(id,'中央委員')).slice(0,r.full)
  const reserves=r.reserves.filter(id=>valid(id,'中央候補委員')).slice(0,r.alternate)
  return {...r,principals,reserves,vacancies:r.full-principals.length}
}
// 後續逐職選任的起點。只能取已生效的正式委員，逐職的任職條件仍另行審查。
// 不以地方編制代替政治身分，不把候補、上屆委員或考察中人選計入當屆人數。
export function currentPrincipals(w:OfficeWorld,h?:Hooks,day=firstDay(w.t+1)-1){
  const r=publicRoster(w),t=w.t
  if(!r||!Number.isSafeInteger(day)||periodOf(day)!==t)return []
  return r.principals.filter(id=>{
    const p=w.people[id],m=holding(p,t)!
    return m.fromDay<=day&&service(p,t)&&mayHold(p,t)&&mayLead(p,t)&&mayServe(p,t)&&!h?.underInquiry?.(id)
  })
}
export function centralPeers(w:OfficeWorld,p:Person){
  const m=centralOffice(p,w.t),r=publicRoster(w)
  if(!m||!r||m.term!==r.term||!servingOffice(w,p))return []
  // 同屆分組交流限少數人。正式委員的接觸面較廣，名冊本身不創造私交。
  const all=[...r.principals,...r.reserves]
  const i=all.indexOf(p.id)
  if(i<0)return []
  return all.slice(i+1).concat(all.slice(0,i)).filter(id=>{
    const o=w.people[id]
    return servingOffice(w,o)&&!!centralOffice(o,w.t)
  }).slice(0,m.role==='中央委員'?4:2)
}
const service=(p:Person,t:number,at=t)=>p.partyFrom!==undefined&&p.partyFrom<=at-120&&mayVote(p,t)
function eligible(w:OfficeWorld,id:number,at:number,h?:Hooks){
  const p=w.people[id],t=w.t
  if(!p||p.id!==id||!service(p,t,at)||!mayHold(p,t,p.grade)||!servingOffice(w,p)||h?.underInquiry?.(id))return false
  if(hasCentralPost(w,p,t))return mayLead(p,t)
  if(p.seat===null||p.grade<6||p.retire<=at)return false
  const post=w.seats[p.seat]
  return post?.person===id&&post.grade===p.grade
}
function accomplishments(p:Person,t:number){
  const a=(p.results??[]).filter(x=>x[0]>t-72&&x[0]<=t)
  return {good:a.filter(x=>x[2]&&x[3]).length,failed:a.filter(x=>!x[2]).length}
}
const priority=(w:OfficeWorld,p:Person,t:number)=>{
  const {good,failed}=accomplishments(p,t)
  const incumbent=centralOffice(p,t)
  // 已核實的主政成果和正在承擔的中央實職，在培養檔可作為組織推薦依據。仍須本人答覆和差額選舉。
  const performance=p.id===w.player&&p.grade>=7&&p.trust>=55&&p.integrity>=60&&p.merit>=60?
    Math.min(3,Math.max(0,good-failed)+(hasCentralPost(w,p)?2:0)):0
  const recommendation=performance*(w.difficulty==='暢玩'?4:w.difficulty==='寬鬆'?2:0)
  return recommendation+Math.round((p.merit*3+p.trust*2+p.skill+p.integrity)/7)+
    (p.grade-6)*6+Math.min(5,good*2)-Math.min(8,failed*2)+(incumbent?incumbent.order?2:4:0)
}
function report(w:OfficeWorld,h:Hooks,id:number,text:string){
  if(w.player===id)h.event({kind:'中央選任',people:[id],text})
}
function introduce(w:OfficeWorld,h:Hooks,e:Election){
  const t=w.t,field:Delegate[]=[],seen=new Set<number>()
  // 先從本屆全部合格實任者（包括平時未接觸的自治背景人物）擴大差額名單。
  // 始終沿用同一人物和履歷，人數不足時保留缺額，不從獨立情境複製當選者。
  for(const s of w.seats){
    if(s.grade<6||s.person===null)continue
    const p=w.people[s.person]
    if(seen.has(s.person)||!eligible(w,s.person,e.at,h)||s.id!==p.seat)continue
    seen.add(s.person)
    const basis=priority(w,p,t)+roll(w.seed,p.id,e.at,1811,9)
    field.push({id:p.id,basis})
  }
  // 轉為中央專職後不再占原公職席，換屆仍用同一人重新核實，不沿用上一屆名次。
  for(const {person:id} of w.leadership?.terms??[]){
    const p=w.people[id]
    if(seen.has(id)||!p||!hasCentralPost(w,p)||!eligible(w,id,e.at,h))continue
    seen.add(id)
    field.push({id,basis:priority(w,p,t)+roll(w.seed,id,e.at,1811,9)})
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
  if(!q||q.respond||!eligible(w,p.id,r.at))return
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
function unique(field:Delegate[]){
  const seen=new Set<number>()
  return field.filter(q=>{
    if(seen.has(q.id))return false
    seen.add(q.id)
    return true
  })
}
function review(w:OfficeWorld,h:Hooks,r:Congress){
  if(r.reviewed)return
  r.reviewed=true
  r.field=unique(r.field)
  for(const q of r.field){
    if(!eligible(w,q.id,r.at,h))continue
    const p=w.people[q.id]
    if(q.id!==w.player){
      const willing=p.retire-r.at>=24||p.ambition>=50
      q.respond=!willing?'congress-pass':p.ambition>60&&accomplishments(p,w.t).good?'congress-report':'congress-consent'
    }
    if(!q.respond||q.respond==='congress-pass')continue
    const files=accomplishments(p,w.t)
    const check=q.respond==='congress-report'?Math.min(4,files.good*2)-Math.min(5,files.failed):0
    // 中央專職交回普通席後，不再從原班子計入職務支持。
    const support=p.seat===null?0:h.support?.(p.id,p.seat)??0
    q.checked=Math.round((q.basis+priority(w,p,w.t))/2)+check+support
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
  const field=unique(r.field)
  const ballots=field.filter(q=>q.checked!==undefined&&q.ballot&&eligible(w,q.id,r.at,h))
  for(const q of ballots)q.votes=q.checked!*100+roll(w.seed,q.id,r.at,1812,1101)
  ballots.sort((a,b)=>b.votes!-a.votes!||b.checked!-a.checked!||a.id-b.id)
  const old=w.roster
  const members=ballots.filter(q=>q.ballot==='正式').slice(0,r.full).map(q=>q.id)
  const reserves=ballots.filter(q=>q.ballot==='候補').slice(0,r.alternate).map(q=>q.id)
  const {field:_,reviewed,...info}=r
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
  for(const id of [...r.principals,...r.reserves])if(w.people[id])membershipExit(w.people[id],t)
  const current=publicRoster(w)
  if(!current)return
  Object.assign(r,current)
  const alternateDate=r.term!==20||t>reviewsCeiling
  if(r.lastReview===t||t<=r.at||!reviews.has(t)&&(!alternateDate||(t-r.at)%24!==0))return
  // 複核後當期才發生的缺額也要等下一次全會，不能以重入同一半月補辦。
  r.lastReview=t
  if(!r.vacancies)return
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
  if(!r&&t===e.at-8)introduce(w,h,e)
}
