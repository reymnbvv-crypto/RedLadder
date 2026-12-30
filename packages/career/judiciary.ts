import {criminalInput,collectPayment,obligation,procedureDay,reports,type Assessment,type CriminalContext} from './adjudication.ts'
import {journal,notice,servedOriginal,type FileCase} from './cases.ts'
import {disclose,officer,receive,record,schedule,unschedule,unit} from './events.ts'
import {appealReport} from './trial.ts'
import {findings} from './evidence.ts'
import {cashOf} from './finance.ts'
import {identified,registerReferral,separateJudged,type Matter} from './finality.ts'
import {money,rates} from './family.ts'
import {death} from './mortality.ts'
import {regime} from './regimes.ts'
import {detained,type Custody,type Person,type Probation} from './officials/model.ts'
import {criminalProcedure,deathReview,recommendSentence,type Recommendation,type VerdictKind} from './sentencing.ts'
import type {Society} from './society.ts'
import type {Hearing} from './justice.ts'
import {dayLabel,dueDay,firstDay,civilDay,periodOf,span} from './time.ts'

export type Stage='移送'|'補充偵查'|'審查起訴'|'不起訴申訴期'|'不起訴復查'|'一審'|'上訴期'|'二審'|'核准審查'|'發回'|'死緩考驗'|'簽令'|'停止執行'|'執行'|'終結'|'待核'
type Lenient='免予起訴'|'酌定不起訴'
type Complaint={kind:Lenient;source:string;served:number;deadline:number;answer?:'提出申訴'|'不提出申訴'
  answered?:number;result?:'維持'|'更正'|'待核';resolved?:number}
export type Judgment={kind:VerdictKind|Lenient|'不起訴'|'終身監禁'|'停止追訴';day:number;months:number;reason:string;basis:string[]
  fine:number;confiscate:boolean;lifelong:boolean;source:string;probationMonths?:number}
type ExecutionReview={
  source:string;day:number;stage:Stage;basis:string[];attempt:number;answer?:'申請核對'|'按期續核'
}
export type Court={
  stage:Stage;next:number;transfer:number;judgments:Judgment[];supplements:number
  indictment?:{source:string;included:string[];offense:string;cents:number;loss?:number}
  matters?:Matter[];referralSource?:string
  complaint?:Complaint;approval?:string;referral?:'監委移送'|'檢察偵辦'|'待核'
  charged?:number;trial?:number;investigation?:number;custody?:number;defense?:'自行辯護'|'委託辯護人'|'如實供述'
  deadline?:number;appeal?:'自行上訴'|'委託上訴'|'服判';appealedAt?:number;finalDay?:number
  approvedBy?:'高級人民法院'|'最高人民法院';pronounced?:number;order?:number;stopped?:number;executed?:number
  recommenced?:number;probationEnd?:number;fine?:string;confiscation?:string;barred?:boolean;progress?:string;checked?:number
  executionReview?:ExecutionReview;approvalSource?:string;separateSource?:string;orderSource?:string;education?:string
  defenseSource?:string;suspensionReview?:string
}
const now=(s:Society,c:FileCase,h:Hearing)=>Math.max(procedureDay(s,c,h.person),h.court?.judgments.at(-1)?.day??-Infinity)
const courtName='人民法院'
const playing=(s:Society,h:Hearing)=>s.w.player===h.person&&!s.w.people[h.person].death
const verdict=(q:Court)=>q.judgments.at(-1)!
const terminal=(q:Court)=>q.stage==='終結'||q.stage==='待核'&&!q.executionReview
export const judicialOpen=(h:Hearing)=>!!h.court&&!terminal(h.court)
export function describeJudgment(r:Judgment){
  return r.kind+(r.months&&r.kind!=='死緩'?' '+span(r.months*2):'')+(r.lifelong?'，減為無期後終身監禁':'')+
    (r.probationMonths?'，緩刑 '+span(r.probationMonths*2):'')+
    (r.fine?'，罰金 '+money(r.fine):'')+(r.confiscate?'，併處沒收個人財產':'')
}
function event(s:Society,c:FileCase,h:Hearing,kind:string,text:string,day=now(s,c,h),tell=true,by?:string,authorization?:string|string[]){
  const id=h.id+'/judicial/'+c.entries.length,party=officer(h.person)
  const prosecution=['移送','起訴','補充偵查','不起訴','免予起訴','酌定不起訴','受案','補充移送',
    '申訴權告知','提出申訴','不提出申訴','申訴復查','檢察審查'].includes(kind)
  const who=unit(by??(prosecution?'人民檢察院':courtName))
  const links=[c.origins.find(o=>o.subject===h.person)!.fact]
  const latest=h.court?.judgments.at(-1)
  if(latest)links.push(latest.source)
  if(authorization)for(const item of Array.isArray(authorization)?authorization:[authorization])if(!links.includes(item))links.push(item)
  day=Math.max(day,...links.map(k=>s.book.facts[k]?.day??-Infinity))
  record(s,{id,at:s.w.t,day,kind,text,actors:[who,party],subject:h.person,links},[who])
  journal(s,c,kind,text,undefined,id,day)
  if(tell)notice(s,c,h.person,kind,text,day,true,id)
  return id
}
function referral(c:FileCase,h:Hearing,day:number):Court['referral']{
  const era=regime(periodOf(day),day)
  if(era.transition==='交接待核'||era.criminal==='司法機關待核')return '待核'
  if(c.routes.at(-1)?.agency.kind==='國家監察'||h.effect?.decision.issuer==='國家監察')
    return era.criminal==='監察委員會'?'監委移送':'待核'
  return era.criminal==='檢察院'?'檢察偵辦':'待核'
}
export function transferCourt(s:Society,c:FileCase,h:Hearing){
  if(h.court||!h.effect)throw Error('尚未核准移送或本案已移送。')
  const day=now(s,c,h)
  h.court={stage:'移送',next:s.w.t+1,transfer:day,referral:referral(c,h,day),judgments:[],supplements:0}
  h.court.matters=identified(s,h.rows)
  registerReferral(s,h)
  const pending=h.court.referral==='待核'
  h.court.referralSource=event(s,c,h,'移送',pending?'已登記移送，受理權限待核，尚未受案。':'案件及相關原件已移請司法機關另行查核。尚未起訴。',day,true,pending?c.primary:undefined)
  if(pending)stay(s,c,h,'移送時的司法管轄待核。')
}
function context(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,taken=h.keys.reduce((n,id)=>n+s.cases.treasury.charges[id].taken,0)
  const gross=h.rows.reduce((n,r)=>n+r.proceeds,0)
  const returned=h.rows.reduce((n,r)=>n+r.returned,0)
  const ctx:CriminalContext={trial:q.trial,investigation:q.investigation,charged:q.charged,confession:h.confession,
    restitution:h.restitution,repaid:gross>0&&taken+returned>=gross&&(h.restitution!==undefined||returned>=gross)}
  const rows=separateJudged(s,h,findings(s,c))
  return {rows,...criminalInput(s,c,h.person,rows,now(s,c,h),ctx)}
}
// 二審核對全部刑罰主文。裁判日期、原件編號或理由更新不改變主文。
export function appealOutcome(first:Judgment,next:Judgment){
  return first.kind===next.kind&&first.months===next.months&&first.fine===next.fine&&
    first.confiscate===next.confiscate&&first.lifelong===next.lifelong&&
    (first.probationMonths??0)===(next.probationMonths??0)?'二審維持':'二審改判'
}
// 僅被告方上訴。不同刑種也須逐項核對有無收監、緩刑考驗及附加刑的不利變動。
export function heavierOnAppeal(prior:Judgment,r:Pick<Recommendation,'kind'|'months'|'fineCents'|'confiscate'|'lifeWithoutParole'|'probationMonths'>){
  const rank=['無罪','免予刑事處罰','拘役','有期徒刑','無期徒刑','死緩','死刑']
  const prison=r.kind==='拘役'||r.kind==='有期徒刑'
  return rank.indexOf(r.kind)>rank.indexOf(prior.kind)||
    r.kind===prior.kind&&r.months>prior.months||
    !!prior.probationMonths&&prison&&(!r.probationMonths||r.probationMonths>prior.probationMonths)||
    r.fineCents>prior.fine||r.lifeWithoutParole&&!prior.lifelong||r.confiscate&&!prior.confiscate
}
function announce(s:Society,c:FileCase,h:Hearing,kind:Judgment['kind'],reason:string,basis:string[]=[],rec?:Pick<Recommendation,'months'|'fineCents'|'confiscate'|'lifeWithoutParole'|'probationMonths'>){
  const q=h.court!,day=now(s,c,h)
  const row:Judgment={day,kind,probationMonths:rec?.probationMonths,months:rec?.months??0,fine:rec?.fineCents??0,confiscate:!!rec?.confiscate,
    lifelong:!!rec?.lifeWithoutParole,basis,reason,source:''}
  const prosecutor=kind==='不起訴'||kind==='免予起訴'||kind==='酌定不起訴'
  const label=prosecutor?kind:kind==='停止追訴'?'停止追訴':q.stage==='死緩考驗'?'減刑裁定':
    q.stage==='二審'?appealOutcome(verdict(q),row):
    q.stage==='發回'||q.stage==='停止執行'?'重新裁判':'一審判決'
  const reduction=label==='減刑裁定'
  row.source=event(s,c,h,label,describeJudgment(row)+'。'+reason,day,true,reduction?'高級人民法院':undefined,
    prosecutor?q.approval:reduction?q.education??q.approvalSource:row.probationMonths?q.suspensionReview:undefined)
  q.judgments.push(row)
  return row
}
function stay(s:Society,c:FileCase,h:Hearing,text:string,basis:string[]=[]){
  const q=h.court!,day=now(s,c,h),stage=q.stage
  const by=q.referral==='待核'?c.primary:q.stage==='審查起訴'||q.stage==='不起訴復查'?'人民檢察院':courtName
  q.stage='待核'
  q.progress=text
  if(q.finalDay!==undefined&&q.approvedBy&&q.executed===undefined){
    // 待核只暫停有疑義的執行。原核准及其拘束各有有效文書，不能當成尚未起訴的羈押。
    const attempt=(q.executionReview?.attempt??0)+1
    q.next=s.w.t+(attempt===1?1:6)
    const refs=[...new Set([...basis,...criminalProcedure(day).basis])]
    const action=' 原判拘束另有核准依據。未釐清前不執行死刑，'+dayLabel(firstDay(q.next))+
      ' 由法院續核。本人可請求核對裁判、執行及補充材料。'
    const approved=q.approvalSource&&s.book.facts[q.approvalSource]
    const source=event(s,c,h,'執行待核',text+action,day,true,by,approved&&approved.subject===h.person?approved.id:undefined)
    q.executionReview={source,day,stage,basis:refs,attempt}
    if(!playing(s,h)||attempt>1)q.executionReview.answer='按期續核'
    return
  }
  event(s,c,h,'程序待核',text+' 未依此作有罪認定或執行。',day,true,by)
  endDetention(s,h)
}
export function answerExecution(s:Society,c:FileCase,h:Hearing,answer:'申請核對'|'按期續核'){
  const q=h.court,r=q?.executionReview,doc=r&&s.book.facts[r.source]
  if(!q||q.stage!=='待核'||!r||r.answer||q.finalDay===undefined||!playing(s,h)||
    !doc||doc.kind!=='執行待核'||doc.subject!==h.person||doc.day!==r.day||
    !doc.actors.includes(unit(courtName))||s.cases.files[c.id]!==c||s.cases.hearings[h.id]!==h||
    h.file!==c.id||!c.current?.includes(h.id))throw Error('請核對本人收到的執行待核文書。')
  event(s,c,h,answer,answer==='申請核對'?'本人請求法院核對生效裁判與執行依據，併入本次續核。':
    '本人知悉本次進度，由法院按期核對。',now(s,c,h),true,courtName,r.source)
  r.answer=answer
}
// 同案由羈押改為服刑時只替換該案。最晚到期者供本期身分顯示，其他裁判仍按各自來源留存。
// 完整數罪併罰裁量需另有合併執行決定，不把刑期自行相加，也不能以短刑沖銷長刑。
function holds(p:Person){
  return [...(p.custody?[p.custody]:[]),...(p.additionalCustody??[])]
}
function longest(a:Custody|Probation,b:Custody|Probation){
  return (b.until??Infinity)-(a.until??Infinity)||Number('kind' in b&&b.kind==='死緩')-Number('kind' in a&&a.kind==='死緩')
}
function restrict(p:Person,items:Custody[]){
  const [primary,...others]=items.sort(longest)
  p.custody=primary
  if(others.length)p.additionalCustody=others
  else delete p.additionalCustody
}
function commitCustody(s:Society,c:FileCase,h:Hearing,next:Custody){
  const p=s.w.people[h.person],t=s.w.t
  const others=holds(p).filter(v=>v.source!==h.id&&(v.until??Infinity)>t)
  if(others.length)event(s,c,h,'併執行待核','本人另有尚未解除的拘束。各案單列，合併執行及折抵另核。')
  restrict(p,[next,...others])
}
function endDetention(s:Society,h:Hearing){
  const p=s.w.people[h.person],items=holds(p)
  const own=items.find(v=>v.source===h.id)
  if(!own||(own.until??Infinity)<=s.w.t)return
  own.until=s.w.t
  restrict(p,items)
}
function probation(p:Person,next:Probation){
  const others=[...(p.additionalProbation??[]),...(p.probation?[p.probation]:[])]
    .filter(v=>v.source!==next.source&&v.until>next.from)
  const [primary,...rest]=[next,...others].sort(longest)
  p.probation=primary
  if(rest.length)p.additionalProbation=rest
  else delete p.additionalProbation
}
function collectSentence(s:Society,c:FileCase,h:Hearing,r:Judgment){
  const q=h.court!,p=s.w.people[h.person]
  const order={day:now(s,c,h),source:r.source}
  if(r.fine&&!q.fine){
    const a=obligation(s,p.id,r.source,r.fine,'罰金')
    collectPayment(s,a,false,a.charged,order)
    q.fine=a.id
    event(s,c,h,'罰金執行','本人財產實收 '+money(a.taken)+'，未清 '+money(a.charged-a.taken)+
      '。共有財產未辨明本人份額前不得逕收。')
  }
  if(!r.confiscate||q.confiscation)return
  // 只執行權屬確定的本人分帳，劇本保留半年基本生活費。自治家庭合計帳不能當作個人餘額。
  const available=s.w.player===p.id&&s.families[p.id].arrangement?
    Math.max(0,cashOf(s,officer(p.id))-6*rates(s.w.t)[1]):0
  const a=obligation(s,p.id,r.source,available,'沒收')
  collectPayment(s,a,false,a.charged,order)
  q.confiscation=a.id
  event(s,c,h,'沒收清冊','本人分帳執行 '+money(a.taken)+'。家屬財產、未分共有份額及生活必需另列保留。')
}
function finish(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,day=now(s,c,h),p=s.w.people[h.person],r=verdict(q)
  if(r.kind==='死刑'||r.kind==='死緩'){
    q.stage='核准審查'
    event(s,c,h,'報請核准',r.kind==='死緩'?'死緩裁判報高級人民法院核准。':'死刑裁判報最高人民法院覆核。')
    return
  }
  q.stage='終結'
  q.finalDay=day
  if(r.probationMonths){
    endDetention(s,h)
    const until=s.w.t+2*r.probationMonths
    probation(p,{source:h.id,from:s.w.t,until,months:r.months})
    ;(s.cases.releases[until]??=[]).push({person:p.id,source:h.id})
    event(s,c,h,'緩刑考驗','本案不收監執行原刑，其他案件分別核對。考驗期至 '+dayLabel(firstDay(until))+'。')
  }else if(r.kind==='拘役'||r.kind==='有期徒刑'||r.kind==='無期徒刑'||r.kind==='終身監禁'){
    const length=r.months*2,credit=q.probationEnd!==undefined?0:s.w.t-(q.custody??s.w.t)
    const until=length?s.w.t+Math.max(0,length-credit):undefined
    commitCustody(s,c,h,{source:h.id,from:s.w.t,kind:'服刑',until})
    if(until!==undefined&&until>s.w.t)(s.cases.releases[until]??=[]).push({person:p.id,source:h.id})
    event(s,c,h,'交付執行',describeJudgment(r)+'。'+(until===s.w.t?'本案經折抵羈押已無餘刑。':
      until!==undefined?'本案扣除已核羈押後，預計於 '+dayLabel(firstDay(until))+' 期滿。':'持續服刑。'))
    // 本期釋放清單在審判前已清點完成。全數折抵的裁判當期辦理，不等下個回合。
    if(until===s.w.t)expiry(s,c,h)
  }else endDetention(s,h)
  collectSentence(s,c,h,r)
}
function finalDecision(s:Society,c:FileCase,h:Hearing){
  const q=h.court!
  if(c.trial&&q.stage==='二審')appealReport(s,c,h.person)
  const ctx=context(s,c,h),{input,set}=ctx
  const change=q.stage==='發回'||q.stage==='停止執行'
  if(change){
    // 覆核要求再審時重新判斷證據及量刑必要性。禁止直接沿用舊簽令。
    input.immediateNecessary=false
    input.extreme=false
    input.lifelongNecessary=false
    q.barred=true
  }
  let r:Recommendation|undefined
  if(input.acts.length)r=recommendSentence(input)
  if(r&&!change)r=reviewSuspension(s,c,h,ctx,r)
  if(r?.kind==='待核')return stay(s,c,h,r.reasons.join(' '))
  if(r?.kind==='不追訴'){
    announce(s,c,h,'停止追訴',r.reasons.join(' '),r.basis)
    return finish(s,c,h)
  }
  if(q.stage==='二審'&&r){
    const prior=verdict(q)
    if(heavierOnAppeal(prior,r)){
      // 新認定已排除重刑時，不能為避免加重附加刑而恢復不再適用的死刑。
      if((prior.kind==='死刑'||prior.kind==='死緩')&&r.kind!==prior.kind)
        return stay(s,c,h,'改判與原附加刑的適用範圍須另核，不能加重或恢復已排除的重刑。',r.basis)
      r={...r,kind:prior.kind as VerdictKind,months:prior.months,fineCents:prior.fine,confiscate:prior.confiscate,
        lifeWithoutParole:prior.lifelong,probationMonths:prior.probationMonths,basis:prior.basis.slice(),
        reasons:['僅被告一方上訴，不得加重刑罰、撤銷緩刑或增加附加刑。維持原判。']}
    }
  }
  const acquit=!r||r.kind==='無罪'
  const reason=acquit?'現有材料不足以證實指控或欠缺法定要件。':r!.reasons.join(' ')
  announce(s,c,h,acquit?'無罪':r!.kind,reason,r?.basis,acquit?undefined:r)
  if(q.stage==='二審'||change)return finish(s,c,h)
  serveJudgment(s,c,h,set.remorse)
}

// 本局判決與送達同日。按原判記載日期起算，不把下半月末的送達提前到十六日。
export function serveJudgment(s:Society,c:FileCase,h:Hearing,remorse=false){
  const q=h.court,actual=q?.judgments.at(-1),origin=actual&&s.book.facts[actual.source]
  if(!q||q.stage!=='一審'||!actual||!origin||origin.subject!==h.person||origin.kind!=='一審判決'||
    !origin.actors.includes(unit(courtName))||!origin.actors.includes(officer(h.person))||
    s.cases.files[c.id]!==c||s.cases.hearings[h.id]!==h||
    periodOf(actual.day)!==s.w.t||origin.day!==actual.day||h.file!==c.id||!c.current?.includes(h.id))
    throw Error('未找到本期應送達的一審判決。')
  // 同日接入已有正本時，須先送達原判，再獨立告知上訴期限。當庭宣判已送達者不重複。
  if(!servedOriginal(s,c,h.person,actual.source))
    notice(s,c,h.person,origin.kind,origin.text,actual.day,true,actual.source)
  const days=criminalProcedure(actual.day).judgmentDays
  if(!days)return stay(s,c,h,'當期上訴期限尚待查明。')
  q.stage='上訴期'
  q.deadline=dueDay(actual.day,days)
  if(playing(s,h))schedule(s,{id:h.id+'/appeal',subject:h.id,day:q.deadline,kind:'上訴',personal:officer(h.person)})
  event(s,c,h,'送達判決','上訴期自送達次日起算 '+days+' 日，至 '+dayLabel(q.deadline)+' 止。',actual.day)
  if(!playing(s,h))answerAppeal(s,c,h,actual.kind==='無罪'||remorse&&actual.kind!=='死刑'?'服判':'自行上訴')
}
export function answerAppeal(s:Society,c:FileCase,h:Hearing,option:NonNullable<Court['appeal']>){
  const q=h.court!,day=now(s,c,h)
  const r=q?.judgments.at(-1),doc=r&&s.book.facts[r.source]
  if(!q||q.stage!=='上訴期'||q.appeal||q.deadline===undefined||day>q.deadline||periodOf(day)!==s.w.t||
    !r||!doc||doc.kind!=='一審判決'||doc.subject!==h.person||doc.day!==r.day||!doc.actors.includes(unit(courtName))||
    s.w.people[h.person].death||s.cases.files[c.id]!==c||s.cases.hearings[h.id]!==h||h.file!==c.id||!c.current?.includes(h.id)||
    q.deadline!==dueDay(r.day,criminalProcedure(r.day).judgmentDays))throw Error('本案不在可上訴期間。')
  event(s,c,h,option,option==='服判'?'表示服判。期滿前仍依司法程序處理。':
    option==='委託上訴'?'委託辯護人依法提出上訴，核對證據、程序及量刑。':'已遞交上訴狀，請求覆查原判及證據。',day)
  q.appeal=option
  unschedule(s,h.id+'/appeal')
  if(option!=='服判'){
    q.appealedAt=day
    q.stage='二審'
  }
}
export function courtDefense(s:Society,c:FileCase,h:Hearing,method:NonNullable<Court['defense']>){
  const q=h.court!
  if(q.stage!=='一審'||q.defense)throw Error('本案已處理辯護選擇。')
  q.defense=method
  if(method==='如實供述')h.confession??=now(s,c,h)
  q.defenseSource=event(s,c,h,method,method==='如實供述'?'已當庭陳述本人經手情況。仍須審查證據。':
    method==='委託辯護人'?'已委請辯護人核對取證與量刑事由。':'本人提出在卷材料和職權說明。')
}
function checkCapital(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,r=verdict(q),day=now(s,c,h)
  const {input,set:a}=context(s,c,h)
  const crimeDay=input.acts.at(-1)?.day
  if(crimeDay===undefined||r.kind!=='死刑'&&r.kind!=='死緩'){
    q.stage='發回'
    event(s,c,h,'不核准','關鍵鑑定或行為日已變更，發回重新審判。')
    return
  }
  if(q.stage==='核准審查'){
    const review=recommendSentence(input)
    if(review.kind!==r.kind||a.reject||a.error||a.pregnant||q.barred){
      event(s,c,h,'不核准','覆核發現量刑或證據仍有疑義，發回重新審判。')
      q.stage='發回'
      return
    }
    q.approvedBy=r.kind==='死刑'?'最高人民法院':'高級人民法院'
    q.finalDay=day
    q.pronounced=day
    q.approvalSource=event(s,c,h,'核准裁判',q.approvedBy+'核准'+r.kind+'裁判，今日送達。',day,true,q.approvedBy)
    commitCustody(s,c,h,{source:h.id,kind:r.kind==='死緩'?'死緩':'在押',from:s.w.t})
    if(r.kind==='死緩'){
      q.stage='死緩考驗'
    }else{
      q.stage='簽令'
      return
    }
  }
  // 已核准後仍須逐次比對原案、當事人、法院、日期與裁判來源。
  const approval=q.approvalSource&&s.book.facts[q.approvalSource]
  const authority=r.kind==='死緩'?'高級人民法院':'最高人民法院'
  if(!approval||approval.kind!=='核准裁判'||approval.subject!==h.person||approval.day!==q.finalDay||
    !approval.links?.includes(r.source)||!approval.actors.includes(unit(authority))||
    !holds(s.w.people[h.person]).some(v=>v.source===h.id&&(v.until??Infinity)>s.w.t))
    return stay(s,c,h,'核准原件或本案執行依據待查，報有權機關核對。',r.basis)
  const separate=q.separateSource&&s.book.facts[q.separateSource]
  const separateReport=()=>reports(s,c,h.person,day,false).find(w=>w.assessment.separateApproval&&
    w.assessment.egregious&&w.assessment.faultDay===a.faultDay&&w.assessment.resistanceDay===a.resistanceDay&&
    h.rows.some(row=>row.facts.includes(w.about)))
  const approved=!!separate&&separate.kind==='另案覆核'&&separate.subject===h.person&&
    separate.actors.includes(unit('最高人民法院'))&&separate.links?.includes(r.source)&&
    separate.links.includes(separateReport()?.source??'')
  const edu=q.education&&s.book.facts[q.education]
  const review=(when:number)=>deathReview({
    day:when,kind:r.kind as '死刑'|'死緩',crimeDay,finalDay:q.finalDay,pronouncedDay:q.pronounced,
    supremeApproved:q.approvedBy==='最高人民法院'&&(r.kind==='死刑'||!!approved),higherApproved:r.kind==='死緩',
    orderReceivedDay:q.order,stoppedDay:q.stopped,error:a.error||a.stop||a.excluded,pregnant:a.pregnant,
    majorMerit:a.majorMerit,merit:a.merit,resisted:a.resisted,remorse:a.remorse,rejected:a.reject,
    educationDay:edu&&edu.kind==='期滿教育複查'&&edu.subject===h.person&&edu.links?.includes(r.source)?edu.day:undefined,
    intentionalCrimeDay:a.faultDay,egregious:a.egregious,resistanceDay:a.resistanceDay,
    verified:a.faultDay!==undefined||a.resistanceDay!==undefined,
    recommencedDay:q.recommenced,lifeWithoutParole:r.lifelong
  })
  let v=review(day)
  if(v.next==='重算死緩'){
    q.recommenced=day
    event(s,c,h,'重算死緩',v.reasons.join(' '))
    v=review(day)
  }
  if(v.next==='死緩考驗'){
    q.probationEnd=v.dueDay
    if(v.dueDay!==undefined)q.next=Math.max(s.w.t+1,periodOf(v.dueDay))
    return
  }
  if(['減為有期徒刑','減為無期徒刑','終身監禁'].includes(v.next)){
    const actual=v.next==='終身監禁'?'終身監禁':v.months?'有期徒刑':'無期徒刑'
    announce(s,c,h,actual,v.reasons.join(' '),v.basis,{
      months:v.months??0,fineCents:0,lifeWithoutParole:false,confiscate:r.confiscate})
    return finish(s,c,h)
  }
  if(v.next==='待覆核'&&r.kind==='死緩'&&(a.faultDay!==undefined||a.resisted)&&a.egregious){
    // 另案已經確認才報核。不能由考驗期滿或違反一般監規直接改判。
    if(!a.separateApproval||a.reject)return stay(s,c,h,'須另核考驗期間的行為及最高人民法院的核准原件。',v.basis)
    const report=separateReport()
    if(!report)return stay(s,c,h,'未取得本案另行覆核的原件。',v.basis)
    q.approvedBy='最高人民法院'
    q.separateSource=event(s,c,h,'另案覆核','已核實死緩期間另案並報最高人民法院核准。',day,true,'最高人民法院',report.source)
    q.stage='簽令'
    return
  }
  if(v.next==='待簽發'){
    q.order=day
    q.stage='執行'
    q.orderSource=event(s,c,h,'執行令','最高人民法院院長簽發命令，執行機關已簽收。依法再做執行前檢查。',day,true,'最高人民法院院長',q.separateSource??q.approvalSource)
    v=review(day)
  }
  if(v.next==='停止執行'||v.next==='不核准'){
    q.stopped=day
    q.stage='停止執行'
    event(s,c,h,'停止執行',v.reasons.join(' '))
    return
  }
  if(q.order!==undefined&&q.stage==='執行'){
    const doc=q.orderSource&&s.book.facts[q.orderSource]
    if(!doc||doc.kind!=='執行令'||doc.subject!==h.person||doc.day!==q.order||
      !doc.links?.includes(r.source)||!doc.actors.includes(unit('最高人民法院院長'))||q.order+1<day){
      q.stopped=day
      q.stage='停止執行'
      event(s,c,h,'停止執行','原執行令、時點或簽發依據有疑義，停止後報請有權法院重新裁判。')
      return
    }
  }
  if(v.canExecute&&q.approvedBy==='最高人民法院'&&q.order!==undefined&&q.executed===undefined){
    const at=q.order+1
    if(at>=firstDay(s.w.t+1)){
      q.next=s.w.t+1
      return
    }
    if(at<day||!review(at).canExecute)return stay(s,c,h,'命令或交付執行時點待核。',v.basis)
    collectSentence(s,c,h,r)
    const check=event(s,c,h,'執行前查核','核對核准文書、執行命令、停止事由與檢察監督。',at,false,courtName,q.orderSource)
    const source=event(s,c,h,'執行死刑','法院依法執行，另行辦理死亡登記。',at,false,courtName,check)
    q.executed=at
    q.stage='終結'
    death(s,h.person,'司法執行',source,at)
    return
  }
  stay(s,c,h,v.reasons.join(' '),v.basis)
}
// 檢察酌免及緩刑審查分開決定，先各自核同一筆原款、本人供述與處分前自繳單。
function voluntaryProof(s:Society,h:Hearing,{input,rows}:ReturnType<typeof context>){
  const [a]=input.acts,[r]=rows
  if(input.acts.length!==1||rows.length!==1||a.offense!=='受賄'||a.solicited||a.aggravations?.length||
    a.serious||a.majorLoss||a.extraordinaryLoss||a.particularlyBadImpact||a.exceptional||
    r.liability!=='利益交換'||r.outcome!==false||r.loss||r.grave||r.returned||
    h.answered===undefined||h.confession===undefined||h.restitution===undefined||
    h.confession>h.answered||h.restitution>h.answered)return
  if(!h.submissions.some(v=>v.accepted&&v.ground==='承認'&&v.source&&s.book.files[h.file].pieces[v.source]?.fact===a.id))return
  const order=h.keys.map(k=>s.cases.treasury.charges[k]).find(v=>v.active&&v.person===h.person&&
    v.kind==='追繳'&&v.original===a.id&&v.taken===r.proceeds)
  if(!order)return
  const answered=h.answered
  const sum=order.items.reduce((n,key)=>{
    const f=s.book.facts[key],p=f?.payment
    if(!p)return n
    if(f.kind==='退還追繳')return n-p.cents
    return f.kind==='主動繳回'&&p.from===officer(h.person)&&f.links?.includes(a.id)&&
      (f.day??firstDay(f.at))<=answered?n+p.cents:n
  },0)
  if(sum===r.proceeds)return {a,r,receipts:order.items}
}
// 1979 刑法第 67～70 條的窄例。查有自報、履行、審查等正面原件才由法院判斷。
// 不能由無前案、家庭條件或地方支持度推定無再犯危險，更不能代替後期的社區影響評估。
function reviewSuspension(s:Society,c:FileCase,h:Hearing,ctx:ReturnType<typeof context>,rec:Recommendation){
  const {input,set}=ctx,q=h.court!,day=input.day,who=officer(h.person)
  if(day>=civilDay('1996-06-26')||!input.proven||input.suspension||!input.remorse||!input.repaid||
    rec.kind!=='拘役'&&(rec.kind!=='有期徒刑'||rec.months>36)||q.defense!=='如實供述'||!q.defenseSource||
    set.minor===false||set.remorse===false||set.doubt||set.detention||set.severity||set.extreme||set.error||
    c.pressure||h.linkedCourts?.length||!h.effect||h.effect.decision.conclusion!=='處理')return rec
  const proof=voluntaryProof(s,h,ctx)
  if(!proof)return rec
  const {a,r,receipts}=proof,book=s.book.facts,p=s.w.people[h.person]
  if(a.day<civilDay('1989-11-06')||!a.mediated||!r.intervention||!r.disposition||r.disputed.length||
    r.excluded.length||p.sanctionEffects?.some(e=>e.corrected===undefined&&e.source!==h.effect!.decision.source)||
    s.cases.judicialByPerson?.[p.id]?.some(k=>k!==h.id))return rec
  const paid=book[a.id],declined=book[r.disposition],order=book[h.effect.decision.source],admit=book[q.defenseSource]
  const report=c.origins.find(o=>o.subject===p.id&&o.cause==='自報'&&o.at<=(c.filed??c.at)&&
    book[o.fact]?.kind==='自報'&&book[o.fact].subject===p.id&&book[o.fact].actors.includes(who)&&
    book[o.fact].actors.includes(unit('受理機關'))&&book[o.fact].links?.includes(a.id))
  const outcome=r.facts.find(k=>book[k].kind==='資源分配結果'&&book[k].links?.includes(r.disposition!))
  if(!report||!outcome||paid?.payment?.to!==who||declined?.kind!=='婉拒關說'||!declined.office||
    declined.office.holder===who||!declined.links?.includes(r.intervention)||order?.subject!==p.id||
    admit?.kind!=='如實供述'||admit.subject!==p.id||!admit.actors.includes(unit(courtName)))return rec
  const result=recommendSentence({...input,suspension:{lessSerious:true,noRepeatRisk:true,completeRepayment:true}})
  if(!result.probationMonths)return rec
  const text='法院依一九七九年刑法第 67～70 條核對。本人先行說明，申辯時承認並主動全額繳回，庭上再次供述。'+
    '單筆關說經受託人拒絕，分配結果證實未辦成。核對前案及已執行處理後，法院認定有悔罪表現，適用緩刑確實不致再危害社會。'
  const links=[report.fact,a.id,r.intervention,r.disposition,outcome,order.id,admit.id,...receipts]
  const id=event(s,c,h,'緩刑審查',text,day,true,courtName,links)
  receive(s,c.id,{id,at:s.w.t,fact:id,kind:'核實',source:id,text,audience:['審理','批准']})
  disclose(s,c.id,id,who)
  q.suspensionReview=id
  return result
}
// 檢察機關另作裁量。免刑建議只供核對法定空間，不會自行成為不起訴決定。
function discretion(s:Society,h:Hearing,ctx:ReturnType<typeof context>,rec:Recommendation){
  const {set}=ctx
  if(!rec.band.exempt||rec.kind!=='免予刑事處罰'||set.noProsecution===false||set.minor===false)return
  if(set.noProsecution&&set.minor)return '檢察機關審查專項核實材料，認定情節輕微且依法可以免刑。'
  if(voluntaryProof(s,h,ctx))return '檢察機關核實單筆收受、請託未成、本人如實供述及主動繳回全額，酌認情節輕微且依法可以免刑。'
}
// 移送時鎖定實際條線。監委移送後擬作不起訴，先報上一級人民檢察院批准，再按適用程序送達本人。
function approved(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,day=now(s,c,h),line=q.referral??referral(c,h,q.transfer)
  if(!criminalProcedure(day).complaintDays||line==='待核'){
    stay(s,c,h,'移送時的司法管轄或當期不起訴程序待核。')
    return false
  }
  if(line==='監委移送'){
    const article=dayLabel(day)>='2025-06-01'?'第五十四條':'第四十七條'
    q.approval=event(s,c,h,'不起訴批准','依監察法'+article+'核對移送及不起訴事由，批准本次不起訴。',day,false,'上一級人民檢察院')
  }
  return true
}
function nonprosecution(s:Society,c:FileCase,h:Hearing,reason:string,basis:string[],minor:boolean){
  const q=h.court!,day=now(s,c,h),proc=criminalProcedure(day)
  event(s,c,h,'檢察審查',reason,day,false)
  if(!approved(s,c,h))return
  const kind=minor?(dayLabel(day)<'1997-01-01'?'免予起訴':'酌定不起訴'):'不起訴'
  const rules=q.approval?proc.basis:proc.basis.slice(0,1)
  const doc=announce(s,c,h,kind,reason,[...new Set([...basis,...rules])])
  endDetention(s,h)
  if(kind==='不起訴')return finish(s,c,h)
  const deadline=dueDay(doc.day,proc.complaintDays)
  q.complaint={kind,source:doc.source,served:doc.day,deadline}
  q.stage='不起訴申訴期'
  if(playing(s,h))schedule(s,{id:h.id+'/complaint',subject:h.id,day:deadline,kind:'不起訴申訴',personal:officer(h.person)})
  event(s,c,h,'申訴權告知','如不服'+kind+'決定，得自收件次日起 '+proc.complaintDays+' 日內向人民檢察院申訴，至 '+dayLabel(deadline)+' 止。')
  if(!playing(s,h))answerComplaint(s,c,h,h.confession===undefined||h.rows.some(r=>r.disputed.length)?'提出申訴':'不提出申訴')
}
export function answerComplaint(s:Society,c:FileCase,h:Hearing,answer:NonNullable<Complaint['answer']>){
  const q=h.court,v=q?.complaint,doc=v&&s.book.facts[v.source]
  const day=Math.max(now(s,c,h),v?.served??-Infinity)
  if(!q||q.stage!=='不起訴申訴期'||!v||v.answer||!doc||doc.kind!==v.kind||doc.subject!==h.person||
    doc.day!==v.served||verdict(q)?.source!==v.source||!doc.actors.includes(unit('人民檢察院'))||
    s.cases.files[c.id]!==c||s.cases.hearings[h.id]!==h||h.file!==c.id||!c.current?.includes(h.id)||
    s.w.people[h.person].death||day>v.deadline||periodOf(day)!==s.w.t||
    v.deadline!==dueDay(v.served,criminalProcedure(v.served).complaintDays))throw Error('本案不在可申訴期間。')
  v.answered=day
  v.answer=answer
  unschedule(s,h.id+'/complaint')
  if(answer==='提出申訴')q.stage='不起訴復查'
  event(s,c,h,answer,answer==='提出申訴'?'已向人民檢察院提出申訴，請求復查原決定。':'本人決定不就本次檢察決定提出申訴。',day)
}
function recheck(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,v=q.complaint!,ctx=context(s,c,h)
  const rec=ctx.input.acts.length?recommendSentence(ctx.input):null
  v.resolved=now(s,c,h)
  if(!rec||rec.band.status==='不構成'){
    v.result='更正'
    const text='人民檢察院復查後，原輕罪認定缺乏足夠依據，改作不起訴。'
    nonprosecution(s,c,h,text,rec?.basis??[],false)
    if(q.progress)v.result='待核'
    else event(s,c,h,'申訴復查',text)
  }else if(discretion(s,h,ctx,rec)){
    v.result='維持'
    event(s,c,h,'申訴復查','人民檢察院復查決定維持原'+v.kind+'決定。')
    finish(s,c,h)
  }else{
    v.result='待核'
    stay(s,c,h,'檢察復查發現事證或適用法規有變，交有權機關另核。')
  }
}
function renewExecution(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,r=q.executionReview!,doc=s.book.facts[r.source],day=now(s,c,h)
  q.stage=r.stage
  if(!doc||doc.kind!=='執行待核'||doc.subject!==h.person||doc.day!==r.day||
    !doc.actors.includes(unit(courtName))||!doc.links?.includes(verdict(q).source))
    return stay(s,c,h,'原待核文書的來源有疑義，續送法院核對。',r.basis)
  const request=r.answer==='申請核對'?'收到本人申請，':'依前次通知，'
  event(s,c,h,'執行續核',request+'法院核對原判、執行材料、申訴事項及有無停止事由。',day,true,courtName,r.source)
  delete q.progress
  // 舊法期滿尚缺悔改認定時，執行機關完成教育後書面報請法院。仍須另經審查、裁定。
  if(q.stage==='死緩考驗'&&q.probationEnd!==undefined&&q.probationEnd<=r.day&&day>=civilDay('1991-10-08')){
    const {input,set:a}=context(s,c,h)
    if(!q.education&&!a.remorse&&!a.resisted&&!a.error&&!a.stop&&!a.excluded&&a.faultDay===undefined&&
      (input.acts.at(-1)?.day??Infinity)<civilDay('1997-10-01'))
      q.education=event(s,c,h,'期滿教育複查','期滿後已施予教育，未查得期內故意犯罪或惡劣抗拒改造，執行機關提出書面意見報請法院。',day,true,'執行機關',r.source)
  }
  if(q.stage==='停止執行'||q.stage==='發回')finalDecision(s,c,h)
  else checkCapital(s,c,h)
  if(q.executionReview===r)delete q.executionReview
}
export function advanceCourt(s:Society,c:FileCase,h:Hearing){
  const q=h.court
  if(!q||terminal(q)||s.w.t<q.next)return
  const p=s.w.people[h.person],day=now(s,c,h)
  if(q.executionReview&&!q.executionReview.answer&&playing(s,h))return
  q.next=s.w.t+1
  if(p.death){
    unschedule(s,h.id+'/complaint')
    delete q.executionReview
    q.stage='終結'
    event(s,c,h,'終止審理','被告死亡，保留既有裁判與死亡原因，涉案財物另按適用程序處理。',day,false)
    return
  }
  if(q.stage==='待核'&&q.executionReview)return renewExecution(s,c,h)
  // 由移送日鎖定條線。補查或跨期審查時不能改用今天的機關倒推當時已有權受理。
  if(q.stage==='移送'||q.stage==='審查起訴'||q.stage==='補充偵查'){
    q.referral??=referral(c,h,q.transfer)
    if(q.referral==='待核')return stay(s,c,h,'移送時的司法管轄待核。')
  }
  if(q.stage==='不起訴復查')return recheck(s,c,h)
  if(q.stage==='不起訴申訴期'){
    if(q.complaint?.answer==='不提出申訴'&&day>q.complaint.deadline)return finish(s,c,h)
    return
  }
  if(q.stage==='移送'){
    q.investigation=day
    q.stage='審查起訴'
    event(s,c,h,'受案','檢察機關受案，核對偵查、移送材料和起訴條件。')
    return
  }
  if(q.stage==='補充偵查'){
    q.stage='審查起訴'
    event(s,c,h,'補充移送','補查材料已送交檢察機關，由檢察機關重新審查。')
    return
  }
  if(q.stage==='審查起訴'){
    const ctx=context(s,c,h),{input,set}=ctx
    const rec=input.acts.length?recommendSentence(input):null
    if(rec?.kind==='待核')return stay(s,c,h,rec.reasons.join(' '))
    const proc=criminalProcedure(day)
    if(set.doubt&&q.supplements<proc.supplementLimit){
      q.stage='補充偵查'
      q.supplements++
      event(s,c,h,'補充偵查','材料尚有矛盾，退回查證。第 '+q.supplements+' 次。')
      return
    }
    if(!rec&&ctx.losses.length)return stay(s,c,h,'工程損害已核實，須另查本人職權、行為時瀆職規定及犯罪構成。')
    if(!rec||rec.band.status!=='可追訴')
      return nonprosecution(s,c,h,rec?rec.reasons.join(' '):'移送的主要證據經查不實。',rec?.basis??[],false)
    const reason=discretion(s,h,ctx,rec)
    if(reason)return nonprosecution(s,c,h,reason,rec.basis,true)
    q.charged=day
    q.stage='一審'
    q.trial=day
    const {offense,cents,included,lossCents}=rec.band
    const extra=ctx.losses.length&&offense!=='濫用職權'?'瀆職嫌疑、特別罪名及數罪併罰尚待另核。':''
    const source=event(s,c,h,'起訴','檢察機關就'+offense+'提起公訴，'+(lossCents?'核實直接損失 '+money(lossCents):
      '指控收受金額 '+money(cents))+'。'+extra,day,true,undefined,included)
    q.indictment={source,included:included??[],offense,cents,loss:lossCents}
    // 是否羈押另核重大且有實際危險的事由。不能從免職、立案或起訴直接推定。
    if(set.detention||set.extreme&&set.particularlyBadImpact&&set.majorLoss&&c.pressure&&
      s.book.facts[c.pressure]?.subject===p.id){
      if(!detained(p,s.w.t))q.custody=s.w.t
      commitCustody(s,c,h,{kind:'在押',from:s.w.t,source:h.id})
      event(s,c,h,'羈押','另核妨害訴訟的具體行為及羈押必要性，依決定執行。')
    }
    if(!playing(s,h))courtDefense(s,c,h,h.confession!==undefined?'如實供述':'委託辯護人')
    return
  }
  if(q.stage==='上訴期'){
    if(!q.appeal||day<=(q.deadline??day))return
    return finish(s,c,h)
  }
  if(q.stage==='一審'&&!q.defense)return
  if(q.stage==='一審'||q.stage==='二審'||q.stage==='發回'||q.stage==='停止執行')return finalDecision(s,c,h)
  checkCapital(s,c,h)
}
function expiry(s:Society,c:FileCase,h:Hearing){
  const p=s.w.people[h.person]
  if(detained(p,s.w.t)||holds(p).find(v=>v.until===s.w.t)?.source!==h.id)
    event(s,c,h,'本案刑期屆滿','本案執行期滿，其他案件分別核對。')
  else event(s,c,h,'刑滿釋放','執行期滿，恢復人身自由。任用資格及其他案件分開審查。')
}
export function releaseDue(s:Society){
  for(const {person,source} of s.cases.releases[s.w.t]??[]){
    const p=s.w.people[person],h=s.cases.hearings[source]
    if(!p||p.death||!h)continue
    if([p.probation,...(p.additionalProbation??[])].some(v=>v?.source===source&&v.until===s.w.t)){
      event(s,s.cases.files[h.file],h,'緩刑期滿','考驗期滿，沒有撤銷裁定，原判刑罰不再執行。')
      continue
    }
    if(!holds(p).some(v=>v.source===source&&v.until===s.w.t))continue
    expiry(s,s.cases.files[h.file],h)
  }
  delete s.cases.releases[s.w.t]
}
