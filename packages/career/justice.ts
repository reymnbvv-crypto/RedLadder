import {z} from 'zod'
import {collectPayment,procedureDay,recoverable,recovery,reports,weigh} from './adjudication.ts'
import type {Decision,Option} from './api.ts'
import {closeInquiry,denied,discloseTo,journal,notice,receiptOf,receivedFile,servedOriginal,servedSubject,type FileCase} from './cases.ts'
import {autonomousReply,defend,disputes,supplement,type Reply,type Submission} from './defense.ts'
import {findings,type Finding} from './evidence.ts'
import {officer,record,schedule,unit,unschedule} from './events.ts'
import {money} from './family.ts'
import {rounds,separateJudged} from './finality.ts'
import {servedReceipts} from './receiptLedger.ts'
import {advanceCourt,answerAppeal,answerComplaint,answerExecution,courtDefense,describeJudgment,judicialOpen,transferCourt,type Court} from './judiciary.ts'
import {note,type Game} from './life.ts'
import {aggravates,sanctions,impose,correct,remedyDeadline,remedyResponse,type SanctionSet,type SanctionState,type Remedy,
  type Circumstances} from './sanctions.ts'
import {me,type Society} from './society.ts'
import {dayLabel,firstDay,roll} from './time.ts'

type Application={number:number;opened:number;deadline?:number;asked?:number;declined?:number;due?:number;answered?:number;result?:string}
export type Hearing={
  id:string;file:string;person:number;round:number;opened:number;answered?:number;rows:Finding[]
  submissions:Submission[];confession?:number;restitution?:number;prior?:string;effect?:SanctionState
  history:SanctionState[];remedies:Remedy[];applications:Application[];keys:string[];court?:Court
  linkedCourts?:string[];reviewOnly?:boolean
  judicialDecision?:number;judicialSource?:string;judicialOutcome?:Circumstances['verdict']
  closed?:number;request?:number;decisionDay?:number
}
const day=(s:Society,c:FileCase,h:Hearing)=>procedureDay(s,c,h.person)
export const hearings=(s:Society,c:FileCase)=>(c.current??[]).map(id=>s.cases.hearings[id])
const active=(s:Society,id:number)=>s.cases.byPerson[id]?.flatMap(k=>hearings(s,s.cases.files[k])
  .filter(h=>h.person===id&&h.closed===undefined))??[]
const charged=(r:Finding)=>r.liability!=='未證實'&&r.liability!=='澄清'
const summary=(d:SanctionSet)=>[d.organization!=='無'?'組織處理 '+d.organization:'',
  d.party!=='無'?'黨紀 '+d.party:'',d.administration!=='無'?(d.issuer==='國家監察'?'政務':'行政')+'處分 '+d.administration:'',
  d.handover?'刑事執行期間交還實職':'',d.benefits!=='無'?d.benefits:'',d.recovery?'核定追繳 '+money(d.recovery):''].filter(Boolean).join('，')||
  (d.conclusion==='澄清'?'澄清，排除本人責任':d.conclusion==='未證實'?'證據不足，不予處分':'作書面結論，暫無在職處分')
const own=(s:Society,id:number)=>s.w.player===id&&'agenda' in s&&!s.w.people[id].death
const duplicate=(h:Hearing,r:Reply)=>h.submissions.some(x=>!x.carriedFrom&&x.group===r.group&&x.ground===r.ground&&x.source===r.source&&x.person===r.person)
function submit(s:Society,c:FileCase,h:Hearing,reply:Reply){
  if(duplicate(h,reply))throw denied()
  const result=defend(s,c,h.person,reply)
  h.submissions.push(result)
  if(result.accepted&&reply.ground==='承認'&&(!h.linkedCourts?.length||reply.source&&
    h.rows.some(r=>r.facts.includes(s.book.files[c.id].pieces[reply.source!]?.fact))))h.confession??=result.day
  if(result.investigate){
    h.request=s.w.t
    discloseTo(s,c,h.person)
  }
  notice(s,c,h.person,'申辯答覆',reply.ground+' · '+result.answer,day(s,c,h))
}
// 舊司法程序的處分及執行均保留，另案不能經由行政更正撤回原決定。
function priorOrder(s:Society,h:Hearing){
  for(const prior of rounds(s,h).slice(1)){
    if(prior.reviewOnly||prior.court?.finalDay!==undefined)return
    if(prior.effect)return prior.effect
  }
}
export function openHearing(s:Society,c:FileCase){
  const rows=findings(s,c)
  c.result=rows
  const previous=hearings(s,c)
  c.current=[]
  c.stage='申辯'
  for(const id of c.subjects){
    const mine=rows.filter(r=>r.subject===id),prior=previous.find(h=>h.person===id)
    const round=(prior?.round??0)+1
    const key=c.id+'-p'+id+'-r'+round
    const h:Hearing={person:id,file:c.id,id:key,rows:mine,opened:procedureDay(s,c,id),submissions:[],round,prior:prior?.id,
      history:[],applications:[],remedies:[],keys:[]}
    h.rows=separateJudged(s,h,mine,true)
    const remand=prior&&!prior.effect&&!prior.court&&prior.closed===undefined&&!prior.reviewOnly
    if(prior&&(priorOrder(s,h)||remand)){
      h.keys=prior.keys.filter(k=>{
        const a=s.cases.treasury.charges[k]
        return a?.person===id&&a.kind==='追繳'&&a.active&&(!a.orders||a.orders[c.id]!==undefined)
      })
      // 同次審理退補只重開答辯，不抹去已繳收據、供述或迴避。生效後的新案另核。
      if(remand){
        h.submissions=structuredClone(prior.submissions).map(r=>({...r,carriedFrom:r.carriedFrom??prior.round}))
        if(h.submissions.some(r=>r.ground==='承認'&&r.accepted&&r.source&&
          h.rows.some(row=>row.facts.includes(s.book.files[c.id].pieces[r.source!]?.fact))))h.confession=prior.confession
        if(h.keys.some(k=>s.cases.treasury.charges[k].taken>0))h.restitution=prior.restitution
      }
    }
    s.cases.hearings[key]=h
    c.current.push(key)
    discloseTo(s,c,id)
    reports(s,c,id,day(s,c,h))
    const matters=h.rows.filter(charged).map(r=>r.issue+'（擬認定'+r.liability+'）')
    if((!matters.length&&!h.linkedCourts?.length)||s.w.people[id].death){
      h.answered=day(s,c,h)
      if(!s.w.people[id].death)notice(s,c,id,'核查說明','現有材料未支持追究本人責任，已送審理複核。',h.opened)
      continue
    }
    const repeat=h.linkedCourts?.length?'重合事項送原司法程序另核。':''
    notice(s,c,id,'事實告知',repeat+(matters.length?'待核事項為'+matters.join('、')+'。':'')+'可逐件陳述、提出反證或請求迴避。',h.opened)
    if(!own(s,id)){
      for(const reply of autonomousReply(s,c,id))submit(s,c,h,reply)
      h.answered=day(s,c,h)
    }
  }
  journal(s,c,'分人告知','向各當事人分別送達其可知範圍的事實與依據。')
}
function review(s:Society,c:FileCase){
  const rows=findings(s,c)
  c.result=[]
  for(const h of hearings(s,c)){
    h.rows=weigh(separateJudged(s,h,rows,true),reports(s,c,h.person,day(s,c,h)))
    if(h.linkedCourts?.length&&!h.submissions.some(v=>v.ground==='承認'&&v.accepted&&v.source&&
      h.rows.some(r=>r.facts.includes(s.book.files[c.id].pieces[v.source!]?.fact))))delete h.confession
    c.result.push(...h.rows)
  }
}
// 重查必須有本輪新核實的行為或結果。金額不變仍可能新增驗收結果、實際損失或簽辦原件。
// 同案申訴、重抄舊材料和單純經過時間均不是新的加重依據。
function newMaterial(s:Society,h:Hearing){
  const prior=h.prior&&!h.effect?rounds(s,h).slice(1).find(v=>v.effect):undefined
  return !!prior&&h.rows.some(r=>{
    if(!charged(r))return false
    const old=prior.rows.find(o=>o.group===r.group)
    if(!old)return true
    if(!r.facts.some(f=>!old.facts.includes(f))&&!r.sources.some(o=>!old.sources.includes(o)))return false
    return r.liability!==old.liability||r.proceeds>old.proceeds||!!r.outcome&&!old.outcome||
      r.loss>old.loss||r.grave&&!old.grave||!!r.disposition&&!old.disposition||!!r.intervention&&!old.intervention
  })
}
function selected(s:Society,c:FileCase,h:Hearing,prior?:SanctionState,verdict?:Circumstances['verdict'],report=true){
  const stmt=reports(s,c,h.person,day(s,c,h),report).filter(v=>!h.linkedCourts?.length||
    h.rows.some(r=>r.facts.includes(v.about))).map(r=>r.assessment)
  const source=h.id+'/decision/'+(h.history.length+Number(!!h.effect))
  const repeated=(s.w.people[h.person].sanctionEffects??[]).some(e=>e.corrected===undefined&&e.source!==prior?.decision.source&&
    h.rows.some(r=>e.from<r.conductAt))
  const next=sanctions(s,h.person,h.rows,source,{review:prior,verdict,day:day(s,c,h),closedDay:prior&&!verdict&&!h.rows.some(r=>charged(r)&&firstDay(r.conductAt)>prior.decision.day)?prior.decision.day:undefined,
    confessed:h.confession!==undefined,remorse:h.restitution!==undefined||stmt.some(n=>n.remorse),
    surrender:stmt.some(n=>n.surrender),merit:stmt.some(n=>n.merit||n.majorMerit),repeated,adverse:h.rows.some(r=>r.grave)})
  if(prior&&aggravates(prior.decision,next)&&!newMaterial(s,h))return prior.decision
  return next
}
// 閱核時以同一組規則試擬，不產生決定、追繳、通知或向當事人披露新資料。
export function recommendation(s:Society,c:FileCase,h:Hearing){
  if(h.linkedCourts?.length&&!h.rows.some(charged))return '重合事項送有權司法機關核對，保留原決定。'
  const prior=priorOrder(s,h)
  const decision=selected(s,c,h,prior,undefined,false)
  return s.w.people[h.person].name+' · 擬處意見 · '+summary(decision)+
    (decision.refer?'，另行移送司法機關':'')+'。'+decision.reasons.join(' ')
}
function executable(s:Society,c:FileCase,h:Hearing,set:SanctionSet,prior?:SanctionState){
  const person=h.person,issuer=unit(c.primary),text=summary(set)+'。'
  // 已結案的舊輪次是當時快照。正本與歷史紀錄不共用可變物件，存讀前後一律按決定來源追溯。
  const old=prior&&structuredClone(prior)
  const renewed=!!old&&newMaterial(s,h)
  const links=h.rows.flatMap(r=>r.facts)
  if(old)links.push(old.decision.source)
  if(set.judicial&&h.court?.judgments.length)links.push(h.court.judgments.at(-1)!.source)
  links.push(...reports(s,c,person,set.day,false).filter(v=>h.rows.some(r=>r.facts.includes(v.about))).map(v=>v.source))
  let effect!:SanctionState
  if(!record(s,{id:set.source,at:s.w.t,day:set.day,kind:prior?'更正決定':'處理決定',text,subject:person,
    actors:[issuer,officer(person)],links:[...new Set(links)]},[issuer],()=>{
      effect=old?correct(s,old,set,renewed?'新材料重查':'救濟'):impose(s,set)
    }))throw denied()
  if(old)h.history.push(old)
  h.effect=effect
  h.decisionDay=day(s,c,h)
  h.keys=recovery(s,h.person,h.rows,h.keys,set.recovery,false,h.file,set)
  notice(s,c,person,prior?'更正決定':'處理決定',text+effect.changes.join(' '),set.day,true,set.source)
  if((set.removal||set.dismissal)&&!effect.priorRemoval)journal(s,c,'職務交接','依個人決定執行。其他職務及在任後任分開核對。',person,set.source)
  return effect
}
function offerRemedies(s:Society,c:FileCase,h:Hearing,after?:Application){
  if(s.w.people[h.person].death)return
  const list=h.remedies.flatMap((r,i)=>{
    if(r.after!==after?.number||h.applications.some(a=>a.number===i)||
      !h.effect?.decision.remedies.some(v=>v.line===r.line))return []
    const item:Application={number:i,opened:day(s,c,h),deadline:remedyDeadline(r,day(s,c,h))}
    h.applications.push(item)
    if(item.deadline!==undefined&&own(s,h.person))schedule(s,{id:h.id+'/remedy/'+i,day:item.deadline,
      personal:officer(h.person),subject:h.id,kind:r.kind})
    const period=item.deadline===undefined?r.period:'至 '+dayLabel(item.deadline)
    return [r.line+' · '+r.agency+r.kind+'（'+period+'）']
  })
  if(list.length)notice(s,c,h.person,'救濟告知',list.join('。')+'。',day(s,c,h))
}
function apply(s:Society,c:FileCase,h:Hearing,a:Application,accept:boolean){
  if(a.answered!==undefined||a.asked!==undefined||a.declined!==undefined||day(s,c,h)>(a.deadline??Infinity))throw denied()
  const r=h.remedies[a.number]
  unschedule(s,h.id+'/remedy/'+a.number)
  if(accept){
    a.asked=day(s,c,h)
    a.due=remedyResponse(r,day(s,c,h))
    notice(s,c,h.person,r.kind,'已向'+r.agency+'提出'+r.line+r.kind+'，先核對既有材料和新增反證。',day(s,c,h))
  }else{
    a.declined=day(s,c,h)
    notice(s,c,h.person,'本人答覆','本人決定不提出本次'+r.line+r.kind+'。',day(s,c,h),false)
  }
}
const awaiting=(h:Hearing)=>h.applications.filter(r=>r.answered===undefined&&r.asked===undefined&&r.declined===undefined)
function autonomousApplications(s:Society,c:FileCase,h:Hearing){
  const p=s.w.people[h.person]
  if(own(s,p.id)||p.death)return
  for(const a of awaiting(h)){
    const urgent=!!h.effect?.decision.removal||h.rows.some(r=>r.disputed.length)
    apply(s,c,h,a,urgent||roll(s.w.seed,p.id,s.w.t,1256+a.number,100)<p.ambition/2)
  }
}
function decide(s:Society,c:FileCase,h:Hearing){
  const old=priorOrder(s,h)
  if(h.linkedCourts?.length){
    const issuer=unit(c.primary),id=h.id+'/judicial-review'
    const links=h.linkedCourts.flatMap(k=>{
      const q=s.cases.hearings[k].court!
      const source=q.judgments.at(-1)?.source??q.referralSource
      return source?[source]:[]
    })
    links.push(...c.origins.filter(o=>o.subject===h.person).map(o=>o.fact),
      ...reports(s,c,h.person,day(s,c,h),false).map(r=>r.source))
    const text='重合事項及相關新材料送有權司法機關核對。原決定及執行保留，另案款項分別審查。'
    record(s,{id,at:s.w.t,day:day(s,c,h),subject:h.person,kind:'司法核對',text,actors:[issuer],links:[...new Set(links)]},[issuer])
    journal(s,c,'司法核對',text,undefined,id)
    notice(s,c,h.person,'司法核對',text,day(s,c,h))
    if(!h.rows.some(charged)&&!old){
      const prior=h.prior?s.cases.hearings[h.prior]:undefined
      h.effect=prior?.effect&&structuredClone(prior.effect)
      h.reviewOnly=true
      h.closed=day(s,c,h)
      return
    }
  }
  const next=selected(s,c,h,old),same=old&&summary(next)===summary(old.decision)
  if(same){
    h.effect=structuredClone(old)
    h.decisionDay=day(s,c,h)
    notice(s,c,h.person,'重查答覆','新材料尚不足以改變已生效的處理。原執行期間不重新起算。')
  }else executable(s,c,h,next,old)
  h.remedies=next.remedies.slice()
  offerRemedies(s,c,h)
  autonomousApplications(s,c,h)
  if(next.refer&&!s.w.people[h.person].death)transferCourt(s,c,h)
}
// 被更正撤銷的條線不再開下一級救濟，原先申請、答覆與做成日仍留在歷史。
function retireRemedies(s:Society,c:FileCase,h:Hearing,replaced=false){
  const live=h.effect!.decision.remedies
  for(const a of h.applications){
    if(a.answered!==undefined||a.declined!==undefined)continue
    if(!replaced&&live.some(v=>v.line===h.remedies[a.number].line))continue
    unschedule(s,h.id+'/remedy/'+a.number)
    a.answered=day(s,c,h)
    a.result=replaced?'原決定已更正，救濟按新決定另行告知。':'本項處理已撤銷，不再續行。'
  }
}
function reconsider(s:Society,c:FileCase,h:Hearing){
  const p=s.w.people[h.person]
  if(p.death)return
  for(const a of h.applications.slice()){
    if(a.asked===undefined||a.answered!==undefined||a.asked>=day(s,c,h))continue
    const item=h.remedies[a.number],old=h.effect!
    supplement(s,c,['反證'])
    const rows=weigh(separateJudged(s,h,findings(s,c)),reports(s,c,h.person,day(s,c,h)))
    // 救濟重核同一人的原件、款項及減輕條件。已生效的刑事認定只能送有權司法機關另核。
    const before=h.rows,verdict=h.judicialOutcome??old.decision.judicial
    const bound=!!verdict&&!['無罪','證據不足'].includes(verdict)
    if(!bound)h.rows=rows
    const next=selected(s,c,h,old,verdict)
    const changed=next!==old.decision&&summary(next)!==summary(old.decision)&&
      !aggravates({...old.decision,judicial:verdict},next)
    if(changed)executable(s,c,h,next,old)
    else h.rows=before
    a.answered=day(s,c,h)
    a.result=changed?'採納新材料，已更正。':s.book.facts[old.decision.source]?.kind==='更正決定'?
      '複核原始資料，維持更正後的處理。':'複核原始資料，維持本次處理。'
    notice(s,c,p.id,item.kind+'結果',item.agency+' · '+a.result,a.answered)
    if(changed)retireRemedies(s,c,h)
    offerRemedies(s,c,h,a)
  }
  autonomousApplications(s,c,h)
}
function concludeCourt(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,p=s.w.people[h.person],prior=h.effect!
  if(q.finalDay===undefined||!q.judgments.length||p.death)return
  const v=q.judgments.at(-1)!
  if(h.judicialDecision===q.finalDay&&(!h.judicialSource||h.judicialSource===v.source))return
  if(v.day>q.finalDay)return
  const criminal=v.kind==='無罪'||v.kind==='停止追訴'||v.kind==='不起訴'?'無罪':
    v.kind==='免予起訴'||v.kind==='酌定不起訴'?'輕罪不起訴':v.kind==='免予刑事處罰'?'免刑':'故意犯罪判刑'
  const rows=weigh(separateJudged(s,h,findings(s,c)),reports(s,c,h.person,day(s,c,h)))
  if(criminal==='無罪')h.rows=rows
  const next=selected(s,c,h,prior,criminal)
  if(criminal==='無罪'&&rows.some(charged)){
    const conduct=[...new Set(rows.filter(charged).map(v=>v.liability))].join('、')
    const text='刑事程序未認定有罪。另有在卷原件證實「'+conduct+'」，紀律與追繳按該項事實獨立核定。'
    notice(s,c,h.person,'獨立處理依據',text,day(s,c,h))
  }
  if(summary(next)!==summary(prior.decision)){
    executable(s,c,h,next,prior)
    retireRemedies(s,c,h,true)
    const offset=h.remedies.length
    h.remedies.push(...next.remedies.map(r=>r.after===undefined?r:{...r,after:r.after+offset}))
    offerRemedies(s,c,h)
    autonomousApplications(s,c,h)
  }
  h.judicialDecision=q.finalDay
  h.judicialSource=v.source
  h.judicialOutcome=criminal
}
export function justiceStep(s:Society,c:FileCase){
  const people=hearings(s,c)
  if(c.stage==='申辯'){
    if(people.some(h=>h.answered===undefined&&own(s,h.person)))return
    if(people.some(h=>h.request===s.w.t-1)){
      journal(s,c,'補核答覆','就提出的爭點補核後重新整理，分人送達。')
      return
    }
    review(s,c)
    c.stage='審理'
    journal(s,c,'審理','由未參與調查的審理人員核對分工、告知、申辯及材料取得程序。')
  }else if(c.stage==='審理'){
    review(s,c)
    c.stage='批准'
    journal(s,c,'送批','按實際任職及各條線處分權限分別呈批。')
  }else if(c.stage==='批准'){
    review(s,c)
    for(const h of people)decide(s,c,h)
    c.stage='執行'
  }else{
    for(const h of people){
      if(h.closed!==undefined)continue
      reconsider(s,c,h)
      if(h.court){
        advanceCourt(s,c,h)
        concludeCourt(s,c,h)
      }
      if(!judicialOpen(h)&&(s.w.people[h.person].death||h.applications.every(a=>a.declined!==undefined||a.answered!==undefined)))
        h.closed=day(s,c,h)
    }
    if(people.every(h=>h.closed!==undefined)){
      c.result=people.flatMap(h=>h.rows)
      closeInquiry(s,c,'本輪程序已歸卷。分別查閱本人決定、救濟及司法紀錄。')
    }else if(people.some(judicialOpen))c.stage='司法'
  }
}
function delivered(s:Society,h:Hearing){
  const file=s.cases.files[h.file],order=h.effect?.decision,judgment=h.court?.judgments.at(-1)
  return (!order||servedOriginal(s,file,h.person,order.source))&&
    (!judgment||servedOriginal(s,file,h.person,judgment.source))
}
function ask(s:Society,h:Hearing){
  if(!own(s,h.person)||h.closed!==undefined||!delivered(s,h))return
  const q=h.court
  if(h.answered===undefined)return '申辯'
  if(q?.stage==='不起訴申訴期'&&q.complaint&&!q.complaint.answer)return '檢察申訴'
  if(q?.stage==='上訴期'&&!q.appeal)return '上訴'
  if(q?.stage==='一審'&&!q.defense)return '辯護'
  if(q?.stage==='待核'&&q.executionReview&&!q.executionReview.answer)return '執行覆核'
  if(awaiting(h).length)return '救濟'
}
function current(g:Game){
  const id=me(g).id,rows=active(g,id)
  if(rows.length>1){
    // 同期多案先答覆最早截止的案件。同日沿用日曆的原件編號順序。
    for(const a of g.book.calendar){
      if(a.personal!==officer(id))continue
      const h=rows.find(row=>row.id===a.subject)
      if(h&&ask(g,h))return h
    }
  }
  return rows.find(h=>ask(g,h))
}
function applicationLabel(h:Hearing,a:Application){
  const r=h.remedies[a.number]
  return r.line+' · '+r.kind+' · '+r.agency+'（'+(a.deadline===undefined?r.period:'至 '+dayLabel(a.deadline))+'）'
}
const choose=(g:Game,h:Hearing,value:string)=>'right-'+receiptOf(g,h.person,h.file)+'-r'+h.round+'-'+value
function question(g:Game,h:Hearing):Decision|null{
  const kind=ask(g,h)
  if(!kind)return null
  const c=g.cases.files[h.file],q=h.court
  const served=kind==='檢察申訴'?q!.complaint!.served:kind==='上訴'?q!.judgments.at(-1)!.day:
    kind==='執行覆核'?q!.executionReview!.day:kind==='申辯'?h.opened:awaiting(h)[0]?.opened??day(g,c,h)
  const options:Option[]=[],facts:Decision['facts']=[{key:'served',section:'basis',label:'本次送達',value:dayLabel(served)}]
  const option=(id:string,title:string,detail:string,more:Pick<Option,'next'|'risk'|'confirm'>={})=>
    options.push({id:choose(g,h,id),title,detail,...more})
  let title='',body=''
  switch(kind){
    case '申辯':
      title='當事人陳述與申辯'
      body='可先至「紀律」查閱本人材料並逐件答覆。確認後即結束本輪申辯。'
      facts.push({key:'agency',section:'basis',label:'機關',value:c.primary},
        ...servedSubject(g,c,h.person,'事實告知',h.opened),
        {key:'submissions',section:'position',label:'已提意見',value:h.submissions.length+' 項'})
      if(h.submissions.length)option('send','送出已記錄的意見','按目前陳述送交審理。')
      else option('review','請求全面核對原件','保留異議，要求比對原件、當時職權與個人責任。')
      option('agree','不再補充意見',h.submissions.length?'保留已交意見，不再追加。':'就本次告知登記無異議。',{
        next:'送交審理。此答覆不表示認罪或放棄後續救濟。'})
      break
    case '檢察申訴':
      title=q!.complaint!.kind+'決定已送達'
      body='人民檢察院認定本人情節輕微，決定不提起公訴。可先至「紀律」核對原件並補送反證，再決定是否申訴。'
      facts.push({key:'deadline',section:'basis',label:'最遲提出',value:dayLabel(q!.complaint!.deadline)})
      option('complain','向人民檢察院申訴','請求復查原認定及在卷反證。',{next:'由檢察機關另行通知結果。'})
      option('forgo','不提出申訴','本次不申訴，其他救濟分開處理。',{
        risk:'本次答覆後無法改為申訴。',confirm:'本次檢察申訴將登記為不提出，不再另行詢問。'})
      break
    case '上訴':
      title='刑事判決已送達'
      body=describeJudgment(q!.judgments.at(-1)!)+'。可至「紀律」核對認定，再決定是否上訴。'
      facts.push({key:'deadline',section:'basis',label:'最遲提出',value:dayLabel(q!.deadline!)})
      option('appeal','自行提出上訴','本人遞交上訴狀，請求覆查原判。',{next:'由上級法院進行二審。'})
      option('lawyer','委託辯護人上訴','委由辯護人提出上訴，要求覆查程序與證據。',{next:'由上級法院進行二審。'})
      option('accept','服判，不提出上訴','待上訴期滿，仍須依法履行覆核程序。',{
        risk:'本次答覆後無法改為上訴。',confirm:'本次將登記服判，不再另行詢問是否上訴。'})
      break
    case '辯護':
      title='人民法院受理公訴'
      body='公訴案件進入審判。可查閱已獲准的卷證，核對本人身分、職權與行為原件。'
      option('counsel','委託辯護人','委託辯護人核對取證程序及量刑因素。')
      option('defend','自行辯護','以在卷證據提出本人意見。')
      option('admit','當庭如實供述','確認本人實際經手，供述記入庭審筆錄。',{
        next:'法院另核口供與證據。',confirm:'供述將記入庭審筆錄，請先核對本人參與的事項。'})
      break
    case '執行覆核':
      title='執行待核通知'
      body=q!.progress+' 可請求法院核對生效裁判和執行文書。原判拘束及其他案件分別審查，提出申請本身不改變原判。'
      facts.push({key:'reviewDate',section:'basis',label:'預定續核',value:dayLabel(firstDay(q!.next))},
        {key:'reviewBasis',section:'basis',label:'核對依據',value:q!.executionReview!.basis.join('、')})
      option('recheck','申請核對執行依據','向人民法院提出本人意見，併同已核實的材料續核。')
      option('await','等待法院續核','保留現有裁判，待審查結果另行通知。')
      break
    case '救濟':{
      const order=h.effect!.decision,items=awaiting(h)
      const retained=!!h.prior&&priorOrder(g,h)?.decision.source===order.source
      const corrected=!retained&&g.book.facts[order.source]?.kind==='更正決定'
      const follow=items.map(a=>h.remedies[a.number]).filter(r=>r.after!==undefined)
      const continuing=follow.length===items.length
      title=follow.length?'救濟結果已送達':retained?'重查答覆已送達':corrected?'收到更正決定':'收到處理決定'
      body=(retained?'重查維持原決定，執行期間不重新起算。':corrected?'更正後的處理為':follow.length?'目前的處理為':'')+summary(order)+'。'
      if(follow.length)body+='如仍有異議，可提出'+follow.map(r=>r.line+r.kind).join('、')+'。'
      body+='各項可到「本人案件」分別答覆。'
      const previous=h.history.at(-1)?.decision
      if(corrected&&previous&&servedOriginal(g,c,h.person,previous.source))
        facts.push({key:'previousDecision',section:'basis',label:'更正前決定',value:dayLabel(previous.day)+' · '+summary(previous)})
      for(const a of items){
        // 依各項實際前一級找答覆。黨紀、行政或政務可能同時送達，答覆結果也可能不同。
        const prior=h.remedies[a.number].after
        if(prior!==undefined){
          const answer=h.applications.find(row=>row.number===prior)
          if(answer?.answered!==undefined&&answer.result){
            const r=h.remedies[prior]
            facts.push({key:'priorRemedy'+prior,section:'basis',label:'前次救濟',value:r.line+r.kind+' · '+dayLabel(answer.answered)+' · '+answer.result})
          }
        }
        facts.push({key:'remedy'+a.number,section:'basis',label:'救濟 '+(a.number+1),value:applicationLabel(h,a)})
      }
      option('challenge',continuing?'提出所有後續救濟':'提出所有可用救濟','就列出的各項分別提出申請。',{
        next:'在「本人案件」分別查閱答覆。'})
      option('decline',continuing?'不續提所列救濟':'不申請所列救濟','本次不申請，不影響其他程序。',{
        risk:'所列各項均會結束。若只放棄部分，請先分項答覆。',
        confirm:'所列各項將逐一登記為不申請。如只放棄部分救濟，請先至本人案件分項答覆。'})
      break
    }
  }
  return {kind:'紀律',title,body,facts,options}
}
export function rightsDecision(g:Game){const h=current(g);return h?question(g,h):null}
export function answerRight(g:Game,id:string){
  const h=current(g)
  if(!h||!question(g,h)?.options.some(o=>o.id===id))throw denied()
  const c=g.cases.files[h.file],q=id.split('-').at(-1)
  switch(ask(g,h)){
    case '申辯':
      if(q==='agree'&&!h.submissions.length)submit(g,c,h,{ground:'無異議',group:'全案'})
      if(q==='review'){
        supplement(g,c,['職權','查帳','反證'])
        discloseTo(g,c,h.person)
        notice(g,c,h.person,'申辯答覆','已請求全面核對原件與任職紀錄，分人送審。')
      }
      h.answered=day(g,c,h)
      break
    case '執行覆核':answerExecution(g,c,h,q==='recheck'?'申請核對':'按期續核');break
    case '檢察申訴':answerComplaint(g,c,h,q==='complain'?'提出申訴':'不提出申訴');break
    case '辯護':courtDefense(g,c,h,q==='admit'?'如實供述':q==='defend'?'自行辯護':'委託辯護人');break
    case '上訴':
      answerAppeal(g,c,h,q==='appeal'?'自行上訴':q==='lawyer'?'委託上訴':'服判')
      break
    case '救濟':
      for(const a of awaiting(h))apply(g,c,h,a,q==='challenge')
      break
  }
}

export const rightSchema=z.strictObject({
  type:z.literal('right'),file:z.string().min(1).max(120),round:z.int().positive(),revision:z.int().nonnegative(),
  mode:z.enum(['陳述','提出救濟','不申請','主動繳回','繳納']),topic:z.int().nonnegative().optional(),index:z.int().nonnegative().optional()
})
export type RightAction=z.infer<typeof rightSchema>
function optionsFor(g:Game,c:FileCase,h:Hearing){
  const q=h.court
  if(h.closed!==undefined||g.ended||h.answered!==undefined&&(q?.stage!=='一審'||!!q.defense)&&
    (q?.stage!=='上訴期'||!!q.appeal)&&(q?.stage!=='不起訴申訴期'||!!q.complaint?.answer))return []
  return disputes(g,c,h.person).map(row=>({...row,
    options:row.options.filter(q=>!duplicate(h,q.reply)&&q.reply.ground!=='無異議')}))
}
function unrecovered(s:Society,h:Hearing){
  return recoverable(s,h.person,h.rows).reduce((n,r)=>n+Math.max(0,r.amount-r.taken),0)
}
function obligations(s:Society,h:Hearing){
  const keys=rounds(s,h).flatMap(v=>{
    if(v!==h&&v.court?.finalDay===undefined)return []
    return v.court?.fine?[...v.keys,v.court.fine]:v.keys
  })
  return [...new Set(keys)]
}
function outstanding(s:Society,h:Hearing){
  return obligations(s,h).map(id=>s.cases.treasury.charges[id]).flatMap(charge=>{
    const limit=charge.orders?.[h.file]??charge.charged
    return charge.active&&limit>charge.taken?[{charge,limit}]:[]
  })
}
// 當事人只能看見已送達的版本。其他人的材料增減不能改變本人按鈕或洩露調查進度。
function version(g:Game,c:FileCase,h:Hearing){
  const visible=Object.keys(g.book.files[c.id].disclosed[officer(h.person)]??{}).length
  return visible+h.submissions.length+h.applications.reduce((sum,a)=>sum+1+Number(a.asked!==undefined||
    a.declined!==undefined)+Number(a.answered!==undefined),0)+h.history.length+Number(!!h.effect)+(h.court?.judgments.length??0)+
    obligations(g,h).reduce((sum,k)=>sum+g.cases.treasury.charges[k].items.length,0)+Number(h.answered!==undefined)
}
export function rightAction(g:Game,a:RightAction){
  const c=receivedFile(g,a.file),p=me(g),id=p.id
  if(p.death||g.ended)throw denied()
  const h=hearings(g,c).find(r=>r.person===id&&r.round===a.round)
  if(!h||!delivered(g,h)||version(g,c,h)!==a.revision)throw denied()
  if(a.mode==='陳述'){
    if(a.topic===undefined||a.index===undefined)throw denied()
    const row=optionsFor(g,c,h)[a.topic]?.options[a.index]
    if(!row)throw denied()
    submit(g,c,h,row.reply)
    return
  }
  if(a.mode==='主動繳回'){
    const due=unrecovered(g,h)
    if(h.effect||h.answered!==undefined||h.closed!==undefined||due<=0||!g.families[id].arrangement?.own)throw denied()
    h.keys=recovery(g,id,h.rows,h.keys,Number.MAX_SAFE_INTEGER,true,h.file,{day:day(g,c,h)})
    const amount=due-unrecovered(g,h)
    if(amount<=0)throw denied()
    h.restitution=day(g,c,h)
    notice(g,c,id,'主動繳回','本人繳回 '+money(amount)+'。原收付仍須查核。',h.restitution)
    return
  }
  if(a.index===undefined)throw denied()
  if(a.mode==='繳納'){
    const item=outstanding(g,h)[a.index]
    if(!item||!g.families[id].arrangement?.own)throw denied()
    const {charge,limit}=item
    const paid=collectPayment(g,charge,false,limit,{day:day(g,c,h),source:charge.kind==='追繳'?h.effect?.decision.source:undefined})
    if(!paid)throw denied()
    notice(g,c,id,'收據',charge.kind+'實收 '+money(paid)+'，限本人帳。',day(g,c,h))
    return
  }
  const item=awaiting(h).find(r=>r.number===a.index)
  if(!item||h.closed!==undefined)throw denied()
  apply(g,c,h,item,a.mode==='提出救濟')
}
export function justiceView(g:Game){
  const id=me(g).id
  return (g.cases.notified[id]??[]).toReversed().flatMap(file=>{
    const c=g.cases.files[file]
    const h=hearings(g,c).find(a=>a.person===id)
    if(!h||!delivered(g,h))return []
    const effect=h.effect?.decision
    const enabled=!g.ended&&!me(g).death
    const allowPay=enabled&&!!g.families[id].arrangement?.own
    const offer=!effect&&h.answered===undefined&&allowPay?Math.max(0,Math.min(unrecovered(g,h),g.families[id].arrangement!.own)):0
    const topics=optionsFor(g,c,h).map(d=>({title:d.title,detail:d.detail,
      options:d.options.map(o=>({label:o.label,description:o.description,confirm:o.reply.ground==='承認'}))}))
    const remedies=h.applications.map(r=>({
      number:r.number,description:applicationLabel(h,r),canApply:enabled&&awaiting(h).includes(r),
      status:r.declined!==undefined?'本人未申請':r.answered!==undefined?dayLabel(r.answered)+' · '+r.result:
        r.asked!==undefined?'已提出'+(r.due===undefined?'':'，應於 '+dayLabel(r.due)+' 前答覆'):'待決定'
    }))
    const receipts=outstanding(g,h).map(({charge,limit})=>({label:charge.kind+'未清 '+money(limit-charge.taken),allow:allowPay}))
    const rulings=rounds(g,h).reverse().flatMap(v=>v.court?.judgments.filter(j=>servedOriginal(g,c,id,j.source)).map(j=>({
      date:dayLabel(j.day),kind:describeJudgment(j),text:j.reason}))??[])
    const charge=h.court?.indictment
    const decided=!!effect&&servedOriginal(g,c,id,effect.source)
    const charged=!!charge&&servedOriginal(g,c,id,charge.source)
    const amounts=servedReceipts(g,c,h,decided,charged).map(v=>({when:dayLabel(g.book.facts[v.receipt].day??firstDay(v.at)),
      paid:money(v.paid),discovered:money(v.discovered),proved:money(v.proved),
      recognized:decided?money(v.recognized):'待送達',included:charged?money(v.included):'未收起訴書'}))
    return [{file:receiptOf(g,id,file),round:h.round,revision:version(g,c,h),topics,remedies,receipts,amounts,offer:offer?money(offer):'',rulings,
      indictment:charged?charge.offense+(charge.loss?' · 核定直接損失 '+money(charge.loss):' · 起訴計額 '+money(charge.cents)):'',
      decision:effect?summary(effect):'',reasons:[...(effect?.reasons??[]),
        ...(h.court?.executionReview?[h.court.progress+' 預定續核日 '+dayLabel(firstDay(h.court.next))+'。']:[])],
      basis:[...new Set([...(effect?.basis??[]),...(h.court?.executionReview?.basis??[])])],
      replies:h.submissions.map(r=>({date:dayLabel(r.day),kind:r.ground,text:r.answer}))}]
  })
}
