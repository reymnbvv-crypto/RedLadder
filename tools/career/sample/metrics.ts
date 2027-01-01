import {date,periodOf,year} from '../../../packages/career/time.ts'
import type {Society} from '../../../packages/career/society.ts'
import type {Person,Term} from '../../../packages/career/officials/model.ts'
import {procedure} from '../../../packages/career/officials/review.ts'
import {isCentral,placeName,province,title} from '../../../packages/career/officials/regions.ts'
import type {InspectionPost} from '../../../packages/career/inspectionCareer.ts'
import type {FileCase,CaseWorld} from '../../../packages/career/cases.ts'
import type {Game} from '../../../packages/career/life.ts'
import type {SanctionState} from '../../../packages/career/sanctions.ts'
import {hash,type Move,type Plan,type Period} from './policy.ts'

export const phases=['線索','初核','立案','處分','移送','改判'] as const
type Phase=typeof phases[number]
export const empty=()=>({線索:0,初核:0,立案:0,處分:0,移送:0,改判:0})
export type Frequency=ReturnType<typeof empty>
export type Cell={decade:number;post:string;periods:number;events:Frequency}
type Interval={from:number;until:number;post:string;seat:number}
function totals(s:Society){
  const w=s.w,t=w.totals
  return {hearings:w.council?.counts.heard??0,moved:t.moved,crossed:t.crossed,exchanges:t.exchanges,
    hired:t.hired,retired:t.retired,resigned:t.resigned??0,deals:s.deals.rows.length}
}
type Stats=CaseWorld['stats']&{totals?:ReturnType<typeof totals>}
export const baseline=(s:Society):Stats=>({...s.cases.stats,totals:totals(s)})
const decade=(t:number)=>Math.floor(year(t)/10)*10
const decadeEnd=(t:number)=>(decade(t)+10-1979)*24
const allPosts=(s:Society,id:number)=>{
  const c=s.inspectionCareer
  const closed=c?.profiles[id]?.terms??[],current=c?.active[id]
  return current?[...closed,current]:closed
}
function role(s:Society,term:Term,position?:InspectionPost){
  if(position)return position.track
  const seat=s.w.seats[term.seat]
  if(seat.chief)return '主官'
  if(seat.party)return '黨務'
  return seat.grade>=2?'行政二級以上':'一般業務'
}

// 只在局末走一次歷次任期。第二職按其實際分工切開原任期，同一半月一人只算一份人年。
function tenure(s:Society,p:Person,start:number,end:number){
  const slots:Interval[]=[],posts=allPosts(s,p.id)
  let last=-Infinity
  for(const term of p.terms){
    const left=Math.max(start,term.from),right=Math.min(end,term.to??end)
    if(left>=right)continue
    if(left<last)throw Error('任期重疊 · '+p.id)
    last=right
    const cuts=[left,right]
    for(const a of posts){
      if(a.from>left&&a.from<right)cuts.push(a.from)
      if(a.until!==undefined&&a.until>left&&a.until<right)cuts.push(a.until)
    }
    cuts.sort((a,b)=>a-b)
    for(let n=1;n<cuts.length;n++){
      const from=cuts[n-1],until=cuts[n]
      if(from===until)continue
      const post=posts.findLast(a=>a.seat===term.seat&&a.term===term.from&&a.from<=from&&from<(a.until??end))
      slots.push({from,until,post:role(s,term,post),seat:term.seat})
    }
  }
  return slots
}
function rates(s:Society,start:number,end:number){
  const cells=new Map<string,Cell>(),offDuty=empty(),raw=empty()
  function group(at:number,post:string){
    const d=decade(at),key=d+'/'+post
    let cell=cells.get(key)
    if(!cell){cell={decade:d,post,periods:0,events:empty()};cells.set(key,cell)}
    return cell
  }
  const history=s.w.people.map(p=>{
    // 首個觀察期可能執行前史案件的免職。多留前一期查舊職，分母仍從觀察期起算。
    const spans=tenure(s,p,start-1,end)
    for(const slot of spans){
      for(let t=Math.max(start,slot.from);t<slot.until;){
        const stop=Math.min(slot.until,decadeEnd(t))
        group(t,slot.post).periods+=stop-t
        t=stop
      }
    }
    return spans
  })
  function at(id:number,t:number,phase:Phase,before?:number|null){
    if(t<start||t>=end)return
    if(!history[id])throw Error('案件缺少人物 · '+id)
    raw[phase]++
    // 同批作出處分和交接時以執行前的任職為準，以免只把免職處分錯放到無職。
    const slot=history[id].findLast(v=>v.from<=t&&t<v.until&&(before===undefined||v.seat===before))??
      (typeof before==='number'?history[id].findLast(v=>v.until===t&&v.seat===before):undefined)
    if(slot)group(t,slot.post).events[phase]++
    else offDuty[phase]++
  }
  return {at,cells,raw,offDuty}
}
function journalSubject(c:FileCase){
  const id=Number(c.id.match(/^file-(\d+)-/)?.[1]??c.origins[0].subject)
  if(!Number.isSafeInteger(id))throw Error('案號無原始對象 '+c.id)
  return id
}

type Involvement={subject:number;assignee:number;voluntary:number}
const emptyCase=():Involvement=>({subject:0,assignee:0,voluntary:0})
type Activity={proposed?:number;agreed?:number}
function workload(s:Society,from:number,trail:Move[],activity:Activity[]){
  const id=s.w.player
  if(id===null)return null
  const t=s.w.t,byFile:Record<string,Involvement>={},stops=new Set<number>(),caseStops=new Set<number>()
  const grades=s.w.people[id].terms,posts=allPosts(s,id)
  const years=Array.from({length:Math.ceil((t-from)/24)},(_,i)=>{
    const since=from+1+i*24,until=Math.min(since+24,t+1)
    return {since,band:'',periods:until-since,stops:0,caseStops:0,choices:0,invitations:0,subject:0,
      assignee:0,voluntary:0,peak:0,assigned:0,investigator:0,inOffice:0,risk:0,major:0,matters:0,delegated:0,council:0,manual:0,crisis:0,renewal:0}
  })
  const row=(t:number)=>years[Math.floor((t-from-1)/24)]
  const file=(k:string)=>byFile[k]??=emptyCase()
  // 授權區間用差分統計，代理交接前後同一案不加倍。
  const changes=new Int32Array(t-from+2)
  for(const c of Object.values(s.cases.files)){
    for(const m of c.team?.members??[]){
      if(m.person!==id)continue
      const left=Math.max(from+1,m.from),right=Math.min(t+1,m.until)
      if(left>=right)continue
      file(c.id)
      changes[left-from]++
      changes[right-from]--
    }
    if(c.entries.some(e=>e.at>from&&e.at<=t&&e.source?.startsWith(c.id+'/notice/')&&s.book.facts[e.source]?.subject===id))
      file(c.id)
  }
  let load=0
  for(let at=from+1;at<=t;at++){
    const v=row(at)
    load+=changes[at-from]
    v.peak=Math.max(v.peak,load)
    if(load>0)v.assigned++
    if(posts.some(p=>p.from<=at&&at<(p.until??Infinity)))v.investigator++
    const term=grades.find(p=>p.from<=at&&at<(p.to??Infinity))
    if(term){
      const grade=s.w.seats[term.seat].grade
      const band=grade<5?'科員至正處':grade<7?'廳局級':'省部級'
      v.band=v.band&&v.band!==band?'跨層交接':band
      v.inOffice++
    }
  }
  // 以本人行為的原件歸年。跨年的提議和約定各影響當年，同筆同年只標一次。
  for(const a of activity){
    const marked=new Set([a.proposed,a.agreed].flatMap(at=>at===undefined?[]:[row(Math.max(from+1,at))]))
    for(const v of marked)if(v)v.risk++
  }
  const decided=new Set<string>(),meetings=new Set<string>()
  const manual=new Set(trail.flatMap(m=>m.manualReceipt?[m.manualReceipt]:[]))
  for(const id of manual)if(!s.book.facts[id])throw Error('手動交辦缺回執 · '+id)
  for(const [key,f] of Object.entries(s.book.facts)){
    if(f.at>from&&f.at<=t&&key.startsWith('delegate-')&&!manual.has(key))row(f.at).delegated++
  }
  for(const q of s.w.people[id].terms){
    for(const r of q.reviews??[])if(r.at>from&&r.at<=t)row(r.at).renewal++
  }
  for(const move of trail){
    const {at,file:k,prompt,action,matter,major,decision}=move
    if(at<=from||at>t)continue
    const v=row(at)
    if(prompt){
      if(major){
        v.major++
        if(!matter||!decided.has(matter))v.matters++
        if(matter)decided.add(matter)
      }
      if(decision?.startsWith('crisis.'))v.crisis++
      if(decision?.startsWith('council.')){
        if(!matter||!meetings.has(matter))v.council++
        if(matter)meetings.add(matter)
        if(action.type==='choose'&&action.id==='meeting-auto')v.manual++
      }
      if(decision==='career.congress')v.renewal++
      v.choices++
      if(!stops.has(at)){stops.add(at);v.stops++}
      if(prompt==='利益往來')v.invitations++
      if(prompt==='紀律'||prompt==='辦案'){
        if(!k||!s.cases.files[k])throw Error('無法確認待辦案號 · '+JSON.stringify(action))
        if(!caseStops.has(at)){caseStops.add(at);v.caseStops++}
        if(prompt==='紀律'){v.subject++;file(k).subject++}
        else{v.assignee++;file(k).assignee++}
      }
    }
    if(!prompt&&action.type==='oversight'&&k){file(k).voluntary++;v.voluntary++}
  }
  return {years,byFile}
}
// 統一按文書日期切窗。複核沿用原件時，同一文號可同時見於歷史及現行決定。
export function decisionLedger(s:Society,from:number){
  const rows=new Map<string,{
    person:number;hearing:string;kind:'處理決定'|'更正決定';at:number;current:boolean
    outcome:SanctionState;previous?:string
  }>()
  const superseded=new Set<string>()
  for(const h of Object.values(s.cases.hearings)){
    for(const outcome of [...h.history,...(h.effect?[h.effect]:[])]){
      const id=outcome.decision.source,source=s.book.facts[id]
      if(!source)throw Error('處分缺原件 · '+id)
      if(source.at<=from||source.at>s.w.t)continue
      if(source.kind!=='處理決定'&&source.kind!=='更正決定')throw Error('未知人事決定 · '+source.kind)
      // 重查會複製而非改寫舊卷。新一輪留存的更正記號也適用於前輪同一原件。
      if(outcome.corrected!==undefined&&outcome.corrected<=s.w.t)superseded.add(id)
      const current=outcome===h.effect,existing=rows.get(id)
      if(existing){existing.current||=current;continue}
      const previous=source.kind==='更正決定'?source.links?.findLast(key=>{
        const f=s.book.facts[key]
        return f&&(f.kind==='處理決定'||f.kind==='更正決定')&&f.subject===source.subject
      }):undefined
      if(previous)superseded.add(previous)
      rows.set(id,{person:h.person,hearing:h.id,kind:source.kind,at:source.at,current,outcome,previous})
    }
  }
  for(const [id,row] of rows)if(superseded.has(id))row.current=false
  return [...rows.values()]
}
function cases(s:Society,from:number,prior:Stats){
  const values=rates(s,from+1,s.w.t+1),t=s.w.t
  const named=new Set<number>(),filed=new Set<number>(),sanctioned=new Set<number>()
  const decisions=decisionLedger(s,from)
  const judicial:{stage:string;last:string;appeal?:string;complaint?:string;final:boolean}[]=[]
  let added=0,control=0,corrected=0,controlCorrections=0,controlCurrent=0,newTrial=0,reopened=0,merged=0,split=0,splitEntries=0
  const count={...s.cases.stats}
  for(const key of Object.keys(count) as (keyof typeof count)[])count[key]-=prior[key]
  for(const c of Object.values(s.cases.files)){
    const id=journalSubject(c)
    // 分案時子卷照常建卷，母卷、子卷各有一則分案紀錄。每個子卷只算一次。
    if(c.splitFrom!==undefined&&c.at>from&&c.at<=t){
      const parent=s.cases.files[c.splitFrom]
      if(!parent||parent===c||!parent.entries.some(e=>e.at===c.at&&e.kind==='分案')||
        !c.entries.some(e=>e.at===c.at&&e.kind==='分案')||!c.entries.some(e=>e.at===c.at&&e.kind==='線索'))
        throw Error('分案缺少原卷或建卷紀錄 · '+c.id)
      split++
    }
    for(const e of c.entries){
      if(e.at<=from||e.at>t)continue
      if(e.kind==='線索'||e.kind==='初核'||e.kind==='立案')values.at(id,e.at,e.kind)
      if(e.kind==='線索'||e.kind==='補入線索'){
        if(e.kind==='補入線索')added++
        named.add(c.origins.find(v=>v.fact===e.source)?.subject??id)
      }
      if(e.kind==='立案')filed.add(id)
      if(e.kind==='立案通知'&&e.source)filed.add(s.book.facts[e.source]?.subject??id)
      if(e.kind==='重查')reopened++
      if(e.kind==='移併')merged++
      if(e.kind==='分案')splitEntries++
    }
  }
  for(const {person,kind,at,current,outcome} of decisions){
    const d=outcome.decision
    if(d.organization!=='無'){
      if(current)controlCurrent++
      if(kind==='處理決定')control++
      else controlCorrections++
    }
    if(kind==='更正決定'){corrected++;continue}
    if(d.party!=='無'||d.administration!=='無'){
      sanctioned.add(person)
      values.at(person,at,'處分',outcome.before.seat)
    }
  }
  for(const h of Object.values(s.cases.hearings)){
    const q=h.court
    if(!q)continue
    const outcomes=[...h.history,...(h.effect?[h.effect]:[])]
    const time=periodOf(q.transfer)
    const stage=q.stage==='待核'?(q.executionReview?'執行待核':'程序待核'):q.stage
    if(time>from&&time<=t)judicial.push({stage,last:q.judgments.at(-1)?.kind??'尚無裁判或決定',
      appeal:q.appeal,complaint:q.complaint?.answer,final:q.finalDay!==undefined})
    values.at(h.person,time,'移送',outcomes.findLast(d=>d.decision.at===time)?.before.seat)
    for(const v of q.judgments){
      const original=s.book.facts[v.source]
      if(original.at<=from||original.at>t)continue
      if(original.kind==='二審改判')values.at(h.person,original.at,'改判')
      if(original.kind==='重新裁判')newTrial++
    }
  }
  if(judicial.length!==values.raw.移送)throw Error('移送與逐人司法台帳不符。')
  if(splitEntries!==split*2)throw Error('母卷、子卷的分案紀錄不符。')
  if(values.raw.線索!==count.received||values.raw.立案!==count.opened||reopened!==count.reopened)
    throw Error('案件原件與累計台帳不符 · '+JSON.stringify({raw:values.raw,reopened,count}))
  const cells=[...values.cells.values()].sort((a,b)=>a.decade-b.decade||compare(a.post,b.post))
  return {cells,raw:values.raw,offDuty:values.offDuty,named:named.size,filed:filed.size,sanctioned:sanctioned.size,
    added,reopened,merged,split,control,controlCorrections,controlCurrent,corrected,newTrial,judicial,agencyTransfers:count.transferred,preliminarySteps:count.preliminary}
}
export function compare(a:string,b:string){return a===b?0:a<b?-1:1}
// 以實際交接原因計算。破格為提拔的子集，批件和徵詢本身不算到任。
const promotedTerm=(q:Term)=>q.reason==='提拔'||q.reason==='破格提拔'
// 同一缺可退回重提。用席位、提名期和決定期查複核原件，再對照交接任期；
// 只有議事通知沒有結構欄位時，按當日職稱與正式來文查明退回原因。
function round(s:Society,p:Person,e:NonNullable<Move['election']>,reviews:NonNullable<Move['assessment']>[],started:Term[]){
  const {seat,decision,start,accepted,nomination}=e
  if(!nomination||!nomination.shortlist.includes(p.id))throw Error('提拔徵詢缺原始名單 · '+e.key)
  const {opened,since,shortlist,opponents=[]}=nomination
  // 初選順序可能受具名意見調整，直接比較原分。缺一位或無對手均不填分差。
  const bestGap=opponents.length&&opponents.length===shortlist.length-1?
    Math.min(...opponents.map(o=>o.gap)):undefined
  const review=reviews.find(r=>r.seat===seat&&r.since===since&&r.decision===decision)
  const post=s.w.seats[seat],active=post.opening?.contest
  const current=active?.since===since&&active.decision===decision&&post.opening?.since===opened
  const rivals=review?.verified.includes(p.id)?review.verified.filter(i=>i!==p.id):undefined
  const notice=(at:number)=>{
    const label=placeName(post.place,at)+' '+title(post,at)
    return (s as Game).log.find(r=>r.kind==='落選'&&r.date===date(at)&&r.text.startsWith(label))?.text.slice(label.length)
  }
  function result(){
    if(!accepted)return '未參評'
    if(started.some(q=>q.seat===seat&&q.assessed===since&&q.decided===decision&&q.from===start))return '提拔到任'
    if(current&&s.w.t<decision)return '待議決'
    if(current&&active?.winner===p.id&&s.w.t<start)return '待交接'
    const text=notice(decision)
    if(text?.startsWith('資格複核未通過'))return '資格複核未過'
    if(text?.startsWith('暫未表決'))return '暫未表決'
    if(text?.startsWith('未形成任用決定'))return '未形成決定'
    if(text?.startsWith('考察結束')||rivals?.includes(review?.winner??-1))return '比較落選'
    if(notice(start)?.startsWith('交接條件改變'))return '交接未成'
    return '結果待核'
  }
  const outcome=result()
  // ballot 僅在上級接補或表決通過後登記勝出人。核對本輪程序原件，
  // 不能從出缺天數、入圍人數或單獨一個勝出編號推測有無投票。
  function decisionMethod(){
    if(!accepted||!rivals||!review)return
    if(outcome==='暫未表決')return '暫未表決'
    if(outcome==='未形成決定')return '表決未成'
    if(review.winner===undefined||!review.verified.includes(review.winner)||!review.procedure)return
    const ordinary=procedure(post,since),civil='政府首長提名及人大常委會決定任命（試點簡化）'
    if(review.procedure==='上級協調後'+ordinary||review.procedure==='上級協調後'+civil)return '上級接補'
    if(review.procedure===ordinary||review.procedure==='黨委建議、'+civil)return '表決通過'
  }
  // nominees 從出缺滿四個半月期起擴查。保存兩個原期次，不推定某人靠擴查入圍。
  return {seat,opened,since,decision,start,accepted,expanded:since-opened>=4,shortlist,opponents,bestGap,
    verified:review?.verified,winner:review?.winner,rivals:rivals?.length,outcome,procedure:review?.procedure,method:decisionMethod()}
}
type Round=ReturnType<typeof round>
export function contestCounts(rounds:Round[]){
  const count=(outcome:Round['outcome'])=>rounds.filter(r=>r.outcome===outcome).length
  const pool=(rows:Round[])=>{
    const rivals=rows.flatMap(r=>r.rivals===undefined?[]:[r.rivals])
    return {offers:rows.length,shortlisted:rows.reduce((n,r)=>n+r.shortlist.length,0),
      single:rows.filter(r=>r.shortlist.length===1).length,reviewed:rivals.length,
      rivals:rivals.reduce((n,k)=>n+k,0),alone:rivals.filter(k=>!k).length,
      appointed:rows.filter(r=>r.outcome==='提拔到任').length}
  }
  const checked=rounds.filter(r=>r.rivals!==undefined)
  const gaps=rounds.flatMap(r=>r.bestGap===undefined?[]:[r.bestGap])
  const sources=(rows:Round[],verified:boolean)=>{
    const opponents=rows.flatMap(r=>verified?r.opponents.filter(o=>r.verified?.includes(o.id)):r.opponents)
    const total=rows.reduce((n,r)=>n+(verified?r.rivals??0:r.shortlist.length-1),0)
    return {promoting:opponents.filter(o=>o.source==='提拔').length,lateral:opponents.filter(o=>o.source==='同級').length,
      unknown:total-opponents.length}
  }
  const decided=(method:Round['method'])=>checked.filter(r=>r.method===method)
  const voted=decided('表決通過'),upper=decided('上級接補')
  return {offers:rounds.length,accepted:rounds.filter(r=>r.accepted).length,declined:count('未參評'),
    comparison:{shortlist:sources(rounds,false),verified:sources(checked,true),
      comparable:gaps.length,ahead:gaps.filter(g=>g>0).length,tied:gaps.filter(g=>g===0).length,
      behind:gaps.filter(g=>g<0).length,gapSum:gaps.reduce((n,g)=>n+Math.round(g*100),0)/100},
    proceedings:{reviewed:checked.length,voted:voted.length,failedVote:decided('表決未成').length,
      notVoted:decided('暫未表決').length,upper:upper.length,unknown:decided(undefined).length,
      votedAppointments:voted.filter(r=>r.outcome==='提拔到任').length,
      upperAppointments:upper.filter(r=>r.outcome==='提拔到任').length},
    qualification:count('資格複核未過'),competition:count('比較落選'),handover:count('交接未成'),
    noVote:count('暫未表決'),noDecision:count('未形成決定'),pendingVote:count('待議決'),pendingStart:count('待交接'),
    unresolved:count('結果待核'),appointed:count('提拔到任'),
    initial:pool(rounds.filter(r=>!r.expanded)),expanded:pool(rounds.filter(r=>r.expanded))}
}
function opportunities(trail:Move[],p:Person,s:Society,from:number){
  const reviews=trail.flatMap(m=>m.assessment??[])
  const offers=trail.flatMap(m=>m.election?.kind==='提拔'?[m.election]:[])
  return Array.from({length:9},(_,grade)=>{
    const merged:Period={grade,t:0,low:0,highLoad:0,lowAtHighLoad:0,highEnergySum:0,energy:0,minimum:100,empty:0,full:0,available:0,noVacancy:0,unready:0,blocks:{}}
    for(const move of trail)for(const a of move.periods??[]){
      if(grade!==a.grade)continue
      for(const k of ['t','low','highLoad','lowAtHighLoad','highEnergySum','energy','empty','full','available','noVacancy','unready'] as const)merged[k]+=a[k]
      merged.minimum=Math.min(merged.minimum,a.minimum)
      for(const [k,n] of Object.entries(a.blocks))merged.blocks[k]=(merged.blocks[k]??0)+n
    }
    // 越級按批件原職與徵詢當時的實級歸檔，不能把被越過的一級算作曾任。
    const started=p.terms.filter(q=>q.from>from&&promotedTerm(q)&&
      (q.exception?.leap?s.w.seats[q.exception.leap.from].grade:s.w.seats[q.seat].grade-1)===grade)
    const rounds=offers.filter(e=>(e.sourceGrade??e.grade-1)===grade).map(e=>round(s,p,e,reviews,started))
    // 只在同一局內依席位和出缺期併案，不同種子可能恰巧在同日有同一席空缺。
    const openings=new Set(rounds.map(r=>r.seat+'/'+r.opened)).size
    return {...merged,...contestCounts(rounds),openings,rounds,promoted:started.length,
      early:started.filter(q=>q.exception).length,first:started[0]?started[0].from-from:undefined}
  })
}
// 同一半月可有多件匿名補員。申請人次與經核准的個案授權各記一次，並分開保留原期別。
function recruitment(trail:Move[]){
  const offers=trail.flatMap(m=>m.intake?[{at:m.at,...m.intake}]:[])
  const claims=trail.flatMap(({at,action:a,commission})=>
    a.type==='oversight'&&(a.mode==='申請協查'||a.mode==='申請承辦')?[{at,mode:a.mode,commission}]:[])
  return {offers,claims}
}
function person(s:Society,from:number,plan:Plan,trail:Move[]){
  const id=s.w.player
  if(id===null)return null
  const p=s.w.people[id],g=s as Game
  const offers=s.deals.rows.filter(d=>d.actor===id)
  const activity=offers.map(d=>{
    function date(source:string|undefined,kind:string){
      const fact=source&&s.book.facts[source]
      if(!fact||fact.kind!==kind||fact.subject!==id||fact.deal!==d.id||fact.at>s.w.t)
        throw Error('往來原件不符 · '+d.id+' · '+kind)
      return fact.at>=from?fact.at:undefined
    }
    return {proposed:d.started==='本人提出'?date(d.proposed,'主動索求'):undefined,
      agreed:d.agreed?date(d.agreed,'達成約定'):undefined}
  })
  const counts=(k:string)=>trail.filter(m=>'mode' in m.action&&m.action.mode===k).length
  const all=allPosts(s,id)
  const dates=activity.flatMap(a=>a.proposed??[]),proposals=dates.length
  const supervision=counts('提請監督'),authorized=all.some(a=>a.qualified)
  const retirement=p.pension?.from!==undefined||p.departure&&['提前退休','退休','病退'].includes(p.departure.reason)
  const stage=plan.route==='涉險'?(proposals?'曾主動提議':'未取得提議機會'):
    plan.route==='長期謀利'?(new Set(dates.map(year)).size>=2?'跨年提議':'未跨年提議'):
    plan.route==='高風險謀利'?(offers.some(d=>d.paid)?'實收利益':proposals?'曾提議未收款':'未有提議'):
    plan.route==='紀檢'||plan.route==='紀檢監察'?(supervision?'主動監督':authorized?'曾取得資格':'尚未取得資格'):
    plan.route==='退休'?(retirement?'已退休':counts('提前退休')?'已申請未退休':'窗口內未申請'):
    offers.some(d=>d.agreed||d.intervention)?'有約定或干預':'未接受請託'
  const terms=p.terms.filter(v=>v.from>=from)
  const promoted=terms.filter(promotedTerm)
  const top=Math.max(...terms.map(v=>s.w.seats[v.seat].grade))
  const occurrence=(f:string)=>g.log.filter(line=>line.kind===f).length
  const f=g.families[id],annual=f.annual.filter(a=>a[0]-23>=from)
  const observed=trail.flatMap(m=>m.office?[m.office]:[])
  const points=observed.length
  const costs=f.living?.filter(x=>x.at>=from)??[]
  const short=costs.filter(x=>x.gap)
  const ties=Object.values(g.network?.ties??{}).flatMap(c=>c.events)
  const rivals=g.log.filter(r=>r.kind==='落選')
  const judgments=Object.values(g.cases.hearings).filter(h=>h.person===id&&h.court).flatMap(h=>
    h.court!.judgments.map(j=>({kind:j.kind,stage:h.court!.stage,executed:!!h.court!.executed})))
  return {id,stage,proposals,journey:{
      recruitment:recruitment(trail),chances:opportunities(trail,p,s,from),retireGrade:retirement?p.grade:undefined,regularMonths:costs.length,
      basicMonths:costs.filter(x=>x.basicGap>0).length,upgradeMonths:costs.filter(x=>x.upgradeGap>0).length,
      arrearsMonths:costs.filter(x=>x.unpaid>0).length,
      // 這些情形可以同時發生。額外用度已分開，以下不扣儲蓄、借款或一次性贈與。
      gap:{noIncome:short.filter(x=>!x.gap!.income).length,
        away:short.filter(x=>x.gap!.housing>0).length,
        tuition:short.filter(x=>x.gap!.tuition>0).length,
        retired:short.filter(x=>x.at>=(p.pension?.from??Infinity)).length,
        core:short.filter(x=>x.gap!.income<x.costs-x.upgrade).length,
        rented:short.filter(x=>x.basicGap<=x.gap!.housing+x.gap!.travel).length},
      basicYears:new Set(costs.filter(x=>x.basicGap>0).map(x=>year(x.at))).size,
      upgrades:costs.reduce((n,x)=>n+x.upgrade,0),harmony:f.harmony,
      political:ties.filter(x=>['背書','提攜','支持','引薦'].includes(x.kind)).length,
      collaboration:ties.filter(x=>x.kind==='合作'||x.kind==='履約').length,
      lateral:terms.filter(v=>v.reason==='平調').length,tours:p.tours.length,committee:p.central??[],
      posts:terms.map(q=>{
        const a=s.w.seats[q.seat]
        return {seat:q.seat,from:q.from,to:q.to,grade:a.grade,province:province[a.place],central:isCentral(a.place),
          post:placeName(a.place,q.from)+' '+title(a,q.from),reason:q.reason}
      }),
      failure:rivals.filter(r=>r.text.includes('資格複核未通過')).length,competition:rivals.filter(r=>r.text.includes('考察結束')).length,
      judgments},agreed:activity.filter(a=>a.agreed!==undefined).length,paid:offers.filter(d=>d.paid).length,
    acted:offers.filter(d=>d.intervention).length,refused:offers.filter(d=>!d.agreed&&d.finished!==undefined).length,
    inspections:supervision,training:counts('培訓'),transfers:counts('轉入')+counts('回歸'),inspectionTerms:all.length,
    retirementRequests:counts('提前退休'),retired:!!retirement,pensionFrom:p.pension?.from,departure:p.departure,
    died:p.death?.cause,promotions:promoted.length,firstPromotion:promoted[0]?.from,topGrade:top,lastGrade:p.grade,
    gradeHistory:terms.map(v=>[v.from,s.w.seats[v.seat].grade]),lost:occurrence('落選'),energy:g.energy,
    health:g.health,insight:g.insight,appraisal:g.appraisal,blocMemberships:g.blocs.byOfficer[id]?.length??0,
    household:{cash:f.cash,personal:f.arrangement?.own??0,debt:f.debt,arrears:f.unpaid??0,
      years:annual.length,deficit:annual.filter(a=>a[2]>a[1]).length,income:annual.reduce((n,r)=>n+r[1],0),expenses:annual.reduce((n,r)=>n+r[2],0)},
    office:{points,lowEnergy:observed.filter(o=>o.energy<30).length,withoutInsight:observed.filter(o=>!o.insight).length,
      fullInsight:observed.filter(o=>o.insight>=6).length,energy:observed.reduce((n,o)=>n+o.energy,0),
      detail:observed.reduce((n,o)=>n+o.detail,0),contacts:observed.reduce((n,o)=>n+o.contacts,0)},
    ownCases:new Set(s.cases.byPerson[id]??[]).size,crew:workload(s,from,trail,activity)!}
}
export function measure(plan:Plan,s:Society,from:number,prior:Stats,trail:Move[]){
  const stats=cases(s,from,prior)
  const player=person(s,from,plan,trail)
  const exposure=stats.cells.reduce((n,v)=>n+v.periods,0)
  const promotions=s.w.people.reduce((sum,p)=>sum+p.terms.filter(r=>r.from>from&&promotedTerm(r)).length,0)
  const active=s.cases.active.length
  const changes=totals(s),before=prior.totals
  if(before)for(const k of Object.keys(changes) as (keyof typeof changes)[])changes[k]-=before[k]
  // 當屆名額與個人歷屆身分分開。起點前已當選的不計新席，保留其本屆遞補原件。
  const selected=s.w.people.flatMap(p=>p.central?.filter(q=>q.from>from&&q.from<=s.w.t)
    .map(q=>({person:p.id,...q}))??[])
  const additions=selected.filter(q=>q.route==='遞補')
  const first=additions[0]
  const congress={principals:selected.filter(q=>q.role==='中央委員'&&q.route!=='遞補').length,
    alternates:selected.filter(q=>q.role==='中央候補委員').length,
    replacements:additions.length,
    example:first&&{...first,prior:s.w.people[first.person].central?.find(q=>q.term===first.term&&q.vacated==='遞補')}}
  const scale={people:s.w.people.length,serving:s.w.people.filter(p=>p.seat!==null).length,
    seats:s.w.seats.length,detail:s.detail.length,contacts:s.contacts.length,
    pactGroups:Object.values(s.blocs.groups).filter(c=>c&&Object.keys(c.members).length>=2).length,
    inBlocs:Object.keys(s.blocs.byOfficer).length,facts:Object.keys(s.book.facts).length,files:Object.keys(s.cases.files).length}
  return {from,until:s.w.t,periods:s.w.t-from,officerPeriods:exposure,allPromotions:promotions,actions:trail.length,
    actionDigest:hash(JSON.stringify(trail)),stateDigest:hash(JSON.stringify(s)),active,changes,scale,congress,stats,player}
}
export type Result=ReturnType<typeof measure>
