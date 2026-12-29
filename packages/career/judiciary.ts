import {criminalInput,collectPayment,obligation,reports,type Assessment,type CriminalContext} from './adjudication.ts'
import {journal,notice,type FileCase} from './cases.ts'
import {officer,record,schedule,unschedule,unit} from './events.ts'
import {appealReport} from './trial.ts'
import {findings} from './evidence.ts'
import {cashOf} from './finance.ts'
import {money,rates} from './family.ts'
import {death} from './mortality.ts'
import {criminalProcedure,deathReview,recommendSentence,type Recommendation,type VerdictKind} from './sentencing.ts'
import type {Society} from './society.ts'
import type {Hearing} from './justice.ts'
import {dayLabel,dueDay,firstDay,periodOf,span} from './time.ts'

export type Stage='移送'|'補充偵查'|'審查起訴'|'一審'|'上訴期'|'二審'|'核准審查'|'發回'|'死緩考驗'|'簽令'|'停止執行'|'執行'|'終結'|'待核'
export type Judgment={kind:VerdictKind| '不起訴'|'終身監禁'|'停止追訴';day:number;months:number;reason:string;basis:string[]
  fine:number;confiscate:boolean;lifelong:boolean;source:string;probationMonths?:number}
export type Court={
  stage:Stage;next:number;transfer:number;judgments:Judgment[];supplements:number
  charged?:number;trial?:number;investigation?:number;custody?:number;defense?:'自行辯護'|'委託辯護人'|'如實供述'
  deadline?:number;appeal?:'自行上訴'|'委託上訴'|'服判';appealedAt?:number;finalDay?:number
  approvedBy?:'高級人民法院'|'最高人民法院';pronounced?:number;order?:number;stopped?:number;executed?:number
  recommenced?:number;probationEnd?:number;fine?:string;confiscation?:string;barred?:boolean;progress?:string;checked?:number
}
const now=(s:Society)=>firstDay(s.w.t)
const courtName='人民法院'
const playing=(s:Society,h:Hearing)=>s.w.player===h.person&&!s.w.people[h.person].death
const verdict=(q:Court)=>q.judgments.at(-1)!
const terminal=(q:Court)=>q.stage==='終結'||q.stage==='待核'
export const judicialOpen=(h:Hearing)=>!!h.court&&!terminal(h.court)
export function describeJudgment(r:Judgment){
  return r.kind+(r.months&&r.kind!=='死緩'?' '+span(r.months*2):'')+(r.lifelong?'，減為無期後終身監禁':'')+
    (r.probationMonths?'，緩刑 '+span(r.probationMonths*2):'')+
    (r.fine?'，罰金 '+money(r.fine):'')+(r.confiscate?'，併處沒收個人財產':'')
}
function event(s:Society,c:FileCase,h:Hearing,kind:string,text:string,day=now(s),tell=true){
  const id=h.id+'/judicial/'+c.entries.length,party=officer(h.person)
  const who=unit(['移送','起訴','不起訴','補充偵查'].includes(kind)?'人民檢察院':courtName)
  const links=[c.origins.find(o=>o.subject===h.person)!.fact]
  const latest=h.court?.judgments.at(-1)
  if(latest)links.push(latest.source)
  record(s,{id,at:s.w.t,day,kind,text,actors:[who,party],subject:h.person,links},[who])
  journal(s,c,kind,text,undefined,id,day)
  if(tell)notice(s,c,h.person,kind,text,day)
  return id
}
export function transferCourt(s:Society,c:FileCase,h:Hearing){
  if(h.court||!h.effect)throw Error('尚未核准移送或本案已移送。')
  const day=now(s)
  h.court={stage:'移送',next:s.w.t+1,transfer:day,judgments:[],supplements:0}
  event(s,c,h,'移送','案件及相關原件已移請司法機關另行查核。尚未起訴。')
}
function context(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,taken=h.keys.reduce((n,id)=>n+s.cases.treasury.charges[id].taken,0)
  const gross=h.rows.reduce((n,r)=>n+r.proceeds,0)
  const returned=h.rows.reduce((n,r)=>n+r.returned,0)
  const ctx:CriminalContext={trial:q.trial,investigation:q.investigation,charged:q.charged,confession:h.confession,
    restitution:h.restitution,repaid:gross>0&&taken+returned>=gross&&(h.restitution!==undefined||returned>=gross)}
  const rows=findings(s,c).filter(r=>r.subject===h.person)
  return criminalInput(s,c,h.person,rows,now(s),ctx)
}
function announce(s:Society,c:FileCase,h:Hearing,kind:Judgment['kind'],reason:string,basis:string[]=[],rec?:Pick<Recommendation,'months'|'fineCents'|'confiscate'|'lifeWithoutParole'|'probationMonths'>){
  const q=h.court!,day=now(s)
  const row:Judgment={day,kind,probationMonths:rec?.probationMonths,months:rec?.months??0,fine:rec?.fineCents??0,confiscate:!!rec?.confiscate,
    lifelong:!!rec?.lifeWithoutParole,basis,reason,source:''}
  const label=kind==='不起訴'?'不起訴':kind==='停止追訴'?'停止追訴':q.stage==='死緩考驗'?'減刑裁定':
    q.stage==='二審'?(verdict(q).kind===kind&&verdict(q).months===row.months?'二審維持':'二審改判'):
    q.stage==='發回'||q.stage==='停止執行'?'重新裁判':'一審判決'
  row.source=event(s,c,h,label,describeJudgment(row)+'。'+reason)
  q.judgments.push(row)
  return row
}
function stay(s:Society,c:FileCase,h:Hearing,text:string){
  const q=h.court!
  q.stage='待核'
  q.progress=text
  event(s,c,h,'程序待核',text+' 未依此作有罪認定或執行。')
  endDetention(s,h)
}
function endDetention(s:Society,h:Hearing){
  const p=s.w.people[h.person]
  if(p.custody?.source===h.id&&(p.custody.until??Infinity)>s.w.t)p.custody.until=s.w.t
}
function collectSentence(s:Society,c:FileCase,h:Hearing,r:Judgment){
  const q=h.court!,p=s.w.people[h.person]
  if(r.fine&&!q.fine){
    const a=obligation(s,p.id,r.source,r.fine,'罰金')
    collectPayment(s,a)
    q.fine=a.id
  }
  if(!r.confiscate||q.confiscation)return
  // 只執行權屬確定的本人分帳，劇本保留半年基本生活費。自治家庭合計帳不能當作個人餘額。
  const available=s.w.player===p.id&&s.families[p.id].arrangement?
    Math.max(0,cashOf(s,officer(p.id))-6*rates(s.w.t)[1]):0
  const a=obligation(s,p.id,r.source,available,'沒收')
  collectPayment(s,a)
  q.confiscation=a.id
  event(s,c,h,'沒收清冊','本人分帳執行 '+money(a.taken)+'。家屬財產、未分共有份額及生活必需另列保留。')
}
function finish(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,day=now(s),p=s.w.people[h.person],r=verdict(q)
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
    p.probation={source:h.id,from:s.w.t,until,months:r.months}
    ;(s.cases.releases[until]??=[]).push({person:p.id,source:h.id})
    event(s,c,h,'緩刑考驗','不收監執行原刑。考驗期至 '+dayLabel(firstDay(until))+'。')
  }else if(r.kind==='拘役'||r.kind==='有期徒刑'||r.kind==='無期徒刑'||r.kind==='終身監禁'){
    const length=r.months*2,credit=q.probationEnd!==undefined?0:s.w.t-(q.custody??s.w.t)
    const until=length?s.w.t+Math.max(0,length-credit):undefined
    p.custody={source:h.id,from:s.w.t,kind:'服刑',until}
    if(until!==undefined)(s.cases.releases[until]??=[]).push({person:p.id,source:h.id})
    event(s,c,h,'交付執行',describeJudgment(r)+'。'+(until!==undefined?'羈押折抵後預計於 '+dayLabel(firstDay(until))+' 刑滿。':'持續服刑。'))
  }else endDetention(s,h)
  collectSentence(s,c,h,r)
}
function finalDecision(s:Society,c:FileCase,h:Hearing){
  const q=h.court!
  if(c.trial&&q.stage==='二審')appealReport(s,c,h.person)
  const {input,set}=context(s,c,h)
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
  if(r?.kind==='待核')return stay(s,c,h,r.reasons.join(' '))
  if(r?.kind==='不追訴'){
    announce(s,c,h,'停止追訴',r.reasons.join(' '),r.basis)
    return finish(s,c,h)
  }
  if(q.stage==='二審'&&r){
    const prior=verdict(q),rank=['無罪','免予刑事處罰','拘役','有期徒刑','無期徒刑','死緩','死刑']
    // 此流程只有被告一方上訴。無檢察抗訴時不加重原判。
    if(rank.indexOf(r.kind)>rank.indexOf(prior.kind)||r.kind===prior.kind&&
      (r.months>prior.months||r.fineCents>prior.fine||r.lifeWithoutParole&&!prior.lifelong||r.confiscate&&!prior.confiscate||!!prior.probationMonths&&(!r.probationMonths||r.probationMonths>prior.probationMonths))){
      r={...r,kind:prior.kind as VerdictKind,months:prior.months,fineCents:prior.fine,confiscate:prior.confiscate,
        lifeWithoutParole:prior.lifelong,probationMonths:prior.probationMonths,reasons:['僅被告一方上訴，維持原判較輕處分。']}
    }
  }
  const acquit=!r||r.kind==='無罪'
  const reason=acquit?'現有材料不足以證實指控或欠缺法定要件。':r!.reasons.join(' ')
  const actual=announce(s,c,h,acquit?'無罪':r!.kind,reason,r?.basis,acquit?undefined:r)
  if(q.stage==='二審'||change)return finish(s,c,h)
  const days=criminalProcedure(now(s)).judgmentDays
  if(!days)return stay(s,c,h,'當期上訴期限尚待查明。')
  q.stage='上訴期'
  q.deadline=dueDay(now(s),days)
  if(playing(s,h))schedule(s,{id:h.id+'/appeal',subject:h.id,day:q.deadline,kind:'上訴',personal:officer(h.person)})
  event(s,c,h,'送達判決','上訴期自送達次日起算 '+days+' 日，至 '+dayLabel(q.deadline)+' 止。')
  if(!playing(s,h))answerAppeal(s,c,h,actual.kind==='無罪'||set.remorse&&actual.kind!=='死刑'?'服判':'自行上訴')
}
export function answerAppeal(s:Society,c:FileCase,h:Hearing,option:NonNullable<Court['appeal']>){
  const q=h.court!,day=now(s)
  if(q.stage!=='上訴期'||q.appeal||q.deadline===undefined||day>q.deadline)throw Error('本案不在可上訴期間。')
  q.appeal=option
  unschedule(s,h.id+'/appeal')
  if(option!=='服判'){
    q.appealedAt=day
    q.stage='二審'
  }
  event(s,c,h,option,option==='服判'?'表示服判。期滿前仍依司法程序處理。':
    option==='委託上訴'?'委託辯護人依法提出上訴，核對證據、程序及量刑。':'已遞交上訴狀，請求覆查原判及證據。')
}
export function courtDefense(s:Society,c:FileCase,h:Hearing,method:NonNullable<Court['defense']>){
  const q=h.court!
  if(q.stage!=='一審'||q.defense)throw Error('本案已處理辯護選擇。')
  q.defense=method
  if(method==='如實供述')h.confession??=now(s)
  event(s,c,h,method,method==='如實供述'?'已當庭陳述本人經手情況。仍須審查證據。':
    method==='委託辯護人'?'已委請辯護人核對取證與量刑事由。':'本人提出在卷材料和職權說明。')
}
function checkCapital(s:Society,c:FileCase,h:Hearing){
  const q=h.court!,r=verdict(q),day=now(s)
  const {input,set:a}=context(s,c,h)
  const crimeDay=input.acts.at(-1)?.day
  if(!crimeDay||r.kind!=='死刑'&&r.kind!=='死緩'){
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
    event(s,c,h,'核准裁判',q.approvedBy+'核准'+r.kind+'裁判，今日送達。')
    s.w.people[h.person].custody={source:h.id,kind:r.kind==='死緩'?'死緩':'在押',from:s.w.t}
    if(r.kind==='死緩'){
      q.stage='死緩考驗'
    }else{
      q.stage='簽令'
      return
    }
  }
  const review=(when:number)=>deathReview({
    day:when,kind:r.kind as '死刑'|'死緩',crimeDay,finalDay:q.finalDay,pronouncedDay:q.pronounced,
    supremeApproved:q.approvedBy==='最高人民法院',higherApproved:q.approvedBy==='高級人民法院',
    orderReceivedDay:q.order,stoppedDay:q.stopped,error:a.error||a.stop||a.excluded,pregnant:a.pregnant,
    majorMerit:a.majorMerit,merit:a.merit,resisted:a.resisted,remorse:a.remorse||h.confession!==undefined,
    intentionalCrimeDay:a.faultDay,egregious:a.egregious,verified:a.faultDay!==undefined||a.resisted,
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
    if(a.reject)return stay(s,c,h,'另案執行申請不獲核准，須依原案程序另核。')
    q.approvedBy='最高人民法院'
    event(s,c,h,'另案覆核','已核實死緩期間另案並報最高人民法院核准。')
    q.stage='簽令'
    return
  }
  if(v.next==='待簽發'){
    q.order=day
    q.stage='執行'
    event(s,c,h,'執行令','最高人民法院院長簽發命令，執行機關已簽收。依法再做執行前檢查。')
    v=review(day)
  }
  if(v.next==='停止執行'||v.next==='不核准'){
    q.stopped=day
    q.stage='停止執行'
    event(s,c,h,'停止執行',v.reasons.join(' '))
    return
  }
  if(v.canExecute&&q.approvedBy==='最高人民法院'&&q.order!==undefined&&q.executed===undefined){
    const at=q.order+1
    if(at<day||at>=firstDay(s.w.t+1)||!review(at).canExecute)return stay(s,c,h,'命令或交付執行時點待核。')
    collectSentence(s,c,h,r)
    event(s,c,h,'執行前查核','核對核准文書、執行命令、停止事由與檢察監督。',at,false)
    const source=event(s,c,h,'執行死刑','法院依法執行，另行辦理死亡登記。',at,false)
    q.executed=at
    q.stage='終結'
    death(s,h.person,'司法執行',source,at)
    return
  }
  stay(s,c,h,v.reasons.join(' '))
}
export function advanceCourt(s:Society,c:FileCase,h:Hearing){
  const q=h.court
  if(!q||terminal(q)||s.w.t<q.next)return
  const p=s.w.people[h.person],day=now(s)
  q.next=s.w.t+1
  if(p.death){
    q.stage='終結'
    event(s,c,h,'終止審理','被告死亡，保留既有裁判與死亡原因，涉案財物另按適用程序處理。',day,false)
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
    const {input,set}=context(s,c,h)
    const rec=input.acts.length?recommendSentence(input):null
    if(rec?.kind==='待核')return stay(s,c,h,rec.reasons.join(' '))
    const proc=criminalProcedure(day)
    if(set.doubt&&q.supplements<proc.supplementLimit){
      q.stage='補充偵查'
      q.supplements++
      event(s,c,h,'補充偵查','材料尚有矛盾，退回查證。第 '+q.supplements+' 次。')
      return
    }
    if(!rec||rec.band.status!=='可追訴'||set.noProsecution&&rec.band.exempt){
      const reason=!rec?'移送的主要證據經查不實。':set.noProsecution&&rec.band.exempt?
        '情節輕微，具備依法不起訴情形。':rec.reasons.join(' ')
      announce(s,c,h,'不起訴',reason,rec?.basis)
      return finish(s,c,h)
    }
    q.charged=day
    q.stage='一審'
    q.trial=day
    event(s,c,h,'起訴','檢察機關就'+rec.band.offense+'提起公訴，起訴指控金額 '+money(rec.band.cents)+'。')
    // 是否羈押另核重大且有實際危險的事由。不能從免職、立案或起訴直接推定。
    if((set.detention||set.extreme&&set.particularlyBadImpact&&set.majorLoss&&c.pressure&&
      s.book.facts[c.pressure]?.subject===p.id)&&(!p.custody||s.w.t>=(p.custody.until??Infinity))){
      p.custody={kind:'在押',from:s.w.t,source:h.id}
      q.custody=s.w.t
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
export function releaseDue(s:Society){
  for(const {person,source} of s.cases.releases[s.w.t]??[]){
    const p=s.w.people[person],h=s.cases.hearings[source]
    if(!p||p.death||!h)continue
    if(p.probation?.source===source&&p.probation.until===s.w.t){
      event(s,s.cases.files[h.file],h,'緩刑期滿','考驗期滿，沒有撤銷裁定，原判刑罰不再執行。')
      continue
    }
    if(p.custody?.source!==source||p.custody.until!==s.w.t)continue
    event(s,s.cases.files[h.file],h,'刑滿釋放','執行期滿，恢復人身自由。任用資格及其他案件分開審查。')
  }
  delete s.cases.releases[s.w.t]
}
