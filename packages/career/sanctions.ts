import {membershipExit} from './officials/congress.ts'
import {centralRoles,centralTermsAt,closeCentralRoles,hasCentralPost,partyRole,substantive} from './officials/centralService.ts'
import {eventDay,type Finding} from './evidence.ts'
import {leave,retireTick,withdrawActing} from './officials.ts'
import {scheduleRetirement} from './officials/generation.ts'
import {mayHold,mayLead,mayRecruit,mayServe,mayVote,type Departure,type Person,type Placement,type Restriction,type SanctionEffect,type Seat} from './officials/model.ts'
import {familyConflict,index,province,sameAgency} from './officials/regions.ts'
import {jurisdiction,regime} from './regimes.ts'
import {rights,type Issuer,type Line,type Remedy} from './remedies.ts'
import type {Society} from './society.ts'
import {dayLabel,firstDay,periodOf} from './time.ts'
export {remedyDeadline,remedyResponse,type Remedy} from './remedies.ts'

export type Circumstances={
  confessed?:boolean;surrender?:boolean;remorse?:boolean;merit?:boolean;repeated?:boolean;related?:boolean
  day?:number;servedDay?:number;closedDay?:number;issuer?:Issuer;lines?:Line[]
  verdict?:'無罪'|'證據不足'|'免刑'|'輕罪不起訴'|'罰金'|'故意犯罪判刑'|'剝奪政治權利'
  adverse?:boolean;review?:SanctionState
}
export type SanctionSet={
  person:number;source:string;at:number;day:number;organization:string;party:string;administration:string
  conclusion:'澄清'|'未證實'|'處理';reasons:string[];basis:string[]
  removal:boolean;dismissal:boolean;recovery:number;refer:boolean;remedies:Remedy[]
  effects:Restriction[];issuer:Issuer;benefits:string;gradeLoss:number;expelled:boolean
  judicial?:Circumstances['verdict'];handover?:boolean
  decisions:{group:string;conductAt:number;conductDay:number;party:string;administration:string;law:string}[]
}
type Original={
  grade:number;inGrade:number;seat:number|null;party:boolean;partyFrom?:number
  departure?:Departure;awaitingPost?:Placement
}
export type SanctionState={decision:SanctionSet;corrected?:number;changes:string[];before:Original;executedAt:number;priorRemoval?:string}
const partyNames=['無','警告','嚴重警告','撤銷黨內職務','留黨察看','開除黨籍']
const adminNames=['無','警告','記過','記大過','降級','撤職','開除']
const invalid=()=>Error('處分對象、原件、決定時點或更正依據不符。')
const fine=(n:number)=>Number.isSafeInteger(n)&&n>=0
const snapshot=(p:Person):Original=>structuredClone({seat:p.seat,grade:p.grade,inGrade:p.inGrade,
  party:p.party,partyFrom:p.partyFrom,departure:p.departure,awaitingPost:p.awaitingPost})
const imprisonment=(q:Circumstances)=>q.verdict==='故意犯罪判刑'||q.verdict==='剝奪政治權利'
const minorCrime=(q:Circumstances)=>q.verdict==='免刑'||q.verdict==='輕罪不起訴'||q.verdict==='罰金'
const corruption=(r:Finding)=>r.liability==='利益交換'&&r.proceeds>0
const special=(r:Finding,iso:string)=>corruption(r)&&iso>='1988-09-13'&&iso<'2007-06-01'
const mitigate=(r:Finding,q:Circumstances)=>!!(q.surrender||q.merit||q.confessed&&q.remorse||r.proceeds&&r.returned>=r.proceeds)

// 下列輕重檔是虛構試點的裁量。只收已逐人核實的爭點，同一筆不能因原案和補件各處一次。
function weight(r:Finding,q:Circumstances){
  let level=r.liability==='利益交換'?(r.outcome?5:4):['干預案件','誣告陷害','打擊報復'].includes(r.liability)?3:
    r.liability==='違規經商'?2:r.liability==='失職'&&r.disposition?2:1
  if(r.grave)level=Math.max(level+1,5)
  if(r.loss>0&&!r.grave)level++
  if(q.repeated)level++
  if(mitigate(r,q))level--
  return Math.min(6,Math.max(1,level))
}
function administrative(r:Finding,iso:string,q:Circumstances,total:number){
  let grade=weight(r,q)
  if(special(r,iso)){
    // 1988 暫行規定第 4、7 條以元分段。款項以分存放，按本人未處理的多次所得合計。
    if(total<50000)grade=Math.min(4,grade)
    else if(total<100000)grade=Math.min(5,Math.max(3,grade))
    else if(total<200000)grade=Math.max(5,grade)
    if(imprisonment(q)||minorCrime(q))grade=Math.max(5,grade)
  }
  if(iso>='2007-06-01'&&iso<'2020-07-01'){
    if(['收受','利益交換','違規經商'].includes(r.liability))grade=Math.max(2,grade)
    if(imprisonment(q)||q.verdict==='罰金')grade=6
  }
  if(iso>='2020-07-01'){
    if(imprisonment(q))return 6
    if(minorCrime(q))return q.adverse?6:5
    if(grade===1&&mitigate(r,q)&&!q.repeated&&!r.grave&&!r.loss)return 0
  }
  return grade
}
function partyLevel(r:Finding,iso:string,q:Circumstances){
  if(iso>='2003-12-31'&&imprisonment(q))return 5
  const base=[0,1,2,2,3,4,5][weight(r,q)]
  if(iso>='2016-01-01'&&minorCrime(q)&&q.verdict!=='罰金')return Math.max(3,base)
  return base
}
function partyBasis(iso:string){
  return iso>='2024-01-01'?'2023 年黨紀處分條例第 10～13、24、33～35、38、158 條':
    iso>='2018-10-01'?'2018 年黨紀處分條例第 10～13、142 條':
    iso>='2016-01-01'?'2015 年黨紀處分條例第 9～12、23、133 條':
    iso>='2003-12-31'?'2003 年黨紀處分條例第 12～15、25、30、178 條':
    '當時黨章所列五種處分。早期案件的個別裁量及任用影響期待核'
}
function adminBasis(iso:string,bribery:boolean){
  if(iso>='2020-07-01')return '政務處分法第 7～19、24～27、33～36、39、56～60、67 條'
  if(iso>='2007-06-01')return '行政機關公務員處分條例第 6～10、17、23、27、48～52 條'
  if(bribery)return '1988 年貪污賄賂行政處分暫行規定第 3～4、7、11～12、15、23 條'
  if(iso>='2006-01-01')return '公務員法第 58、59 條'
  if(iso>='1993-10-01')return '國家公務員暫行條例第 32～37 條'
  return '1957 年獎懲暫行規定第 6～12 項。早期個別權限及處分期待核'
}
export function sanctions(s:Society,person:number,rows:Finding[],source:string,q:Circumstances={}):SanctionSet{
  const p=s.w.people[person],at=s.w.t,day=q.day??firstDay(at),served=q.servedDay??day,law=q.closedDay??day
  if(!p||!source.trim()||!fine(at)||!Number.isSafeInteger(day)||periodOf(day)!==at||served<day||
    !Number.isSafeInteger(served)||law>day||!Number.isSafeInteger(law)||periodOf(law)<0||
    q.review&&(q.review.decision.person!==person||q.review.corrected!==undefined))throw invalid()
  const current=regime(at,day),iso=dayLabel(law),before=q.review?.before??snapshot(p)
  const living=!p.death||p.death.at>at
  const roles=centralRoles(s.w,p,at,dayLabel(day)),high=roles.some(a=>substantive(a.office))
  const retired=!high&&(p.retire<=at||!!before.departure&&['提前退休','退休','病退'].includes(before.departure.reason))
  const departed=(p.resigned??Infinity)<=at||!!before.departure&&['開除','辭職'].includes(before.departure.reason)
  const active=living&&!retired&&!departed&&(high||before.seat!==null||!!before.awaitingPost)
  const issuer=q.issuer??(current.administration==='監察委員會'?'國家監察':current.administration==='行政監察'?'行政監察':'主管')
  if(issuer==='國家監察'&&current.administration!=='監察委員會'||
    issuer==='行政監察'&&current.administration!=='行政監察')throw invalid()
  const result:SanctionSet={person,source,at,day,organization:'無',party:'無',administration:'無',issuer,benefits:'無',
    conclusion:'未證實',reasons:[],basis:[],removal:false,dismissal:false,recovery:0,refer:false,gradeLoss:0,expelled:false,
    remedies:[],effects:[],decisions:[],judicial:q.verdict}
  const {basis,reasons}=result,own=rows.filter(r=>r.subject===person)
  const named=new Map<string,Finding>()
  for(const r of own){
    if(r.liability==='未證實'||r.liability==='澄清'||!r.facts.length||!r.pieces.length||!r.sources.length)continue
    if(!fine(r.proceeds)||!fine(r.returned)||!fine(r.loss)||!fine(r.conductAt)||firstDay(r.conductAt)>law||!r.group)throw invalid()
    const old=named.get(r.group)
    if(old&&(old.liability!==r.liability||old.proceeds!==r.proceeds||old.returned!==r.returned))throw invalid()
    named.set(r.group,r)
  }
  const proven=[...named.values()]
  if(!proven.length){
    if(own.length&&own.every(r=>r.liability==='澄清'))result.conclusion='澄清'
    reasons.push(result.conclusion==='澄清'?'本人責任已排除，依原告知範圍澄清。':'尚無足夠的個人責任證據，不予處分。')
    return result
  }
  result.conclusion='處理'
  const channel=(line:Line)=>!q.lines||q.lines.includes(line)
  const govt=issuer==='國家監察'?'政務':'行政'
  const total=proven.reduce((sum,r)=>sum+(special(r,dayLabel(eventDay(s,r)))?r.proceeds:0),0)
  if(!fine(total))throw invalid()
  const administrativeRanks:number[]=[]
  let specific=false,partyLaw=iso,adminLaw=iso,party=0,admin=0,partyCount=0
  for(const r of proven){
    const conductDay=eventDay(s,r),event=dayLabel(conductDay)
    if(conductDay>law)throw invalid()
    const jurisdictionAt=jurisdiction(s,person,at,day,{conductAt:r.conductAt,conductDay})
    const original=p.terms.findLast(t=>t.from<=r.conductAt&&(t.to??Infinity)>r.conductAt)
    const seat=original&&s.w.seats[original.seat]
    const affiliated=before.party&&(before.partyFrom??-Infinity)<=r.conductAt
    const publicRole=seat&&!seat.party&&!seat.title.includes('事業單位')
    const thenHigh=centralTermsAt(s.w,p.id,event).some(a=>substantive(a.office))
    const hasAdministration=publicRole||event>='2018-03-20'&&(!!seat||thenHigh||retired&&event>='2020-07-01')
    let a=0,b=0
    if(affiliated&&channel('黨紀')){
      const old=partyLevel(r,event,q),now=partyLevel(r,iso,q)
      b=Math.min(old,now)
      const applied=now<old?iso:event
      if(b>party||b===party&&applied<partyLaw)partyLaw=applied
      party=Math.max(party,b)
      if(b)partyCount++
      basis.push(partyBasis(applied))
    }
    if(hasAdministration&&channel(govt)){
      const old=administrative(r,event,q,total),now=administrative(r,iso,q,total)
      a=Math.min(old,now)
      const applied=now<old?iso:event
      if(a>admin||a===admin&&applied<adminLaw)adminLaw=applied
      admin=Math.max(admin,a)
      administrativeRanks.push(a)
      specific||=special(r,applied)
      basis.push(adminBasis(applied,special(r,applied)))
      if(!a)reasons.push('情節輕微且有減輕情形，採批評教育或提醒，免予處分。')
    }else if(!hasAdministration)reasons.push('該項行為未核得當時適用的行政身分，不沿用後來擴大的監察範圍。')
    if(jurisdictionAt.regime.transition==='交接待核')basis.push('當地監察機關接手日待核，應先核定原案權限。')
    if(r.liability==='收受'||r.liability==='利益交換')result.recovery+=Math.max(0,r.proceeds-r.returned)
    if(!q.verdict&&(corruption(r)||r.grave&&r.liability==='失職'&&r.loss>0))result.refer=true
    result.decisions.push({group:r.group,conductAt:r.conductAt,conductDay,law:event,party:partyNames[b],administration:adminNames[a]})
    reasons.push(r.liability+'。'+r.reasons.join(''))
  }
  if(!fine(result.recovery))throw invalid()
  basis.push(q.closedDay===undefined?'逐項按行為時規則核對，未結案遇新制不罰或較輕時採新制。':'已結案複查，適用原結案時規則。')
  if(q.repeated)reasons.push('另有查明的再犯情節，從重考量。')
  if(proven.some(r=>mitigate(r,q)))reasons.push('已核實主動交代、協助核查或退還情形，分項考慮減輕。')
  if(result.refer)reasons.push('有具體犯罪嫌疑，移請有權機關核對罪名、證據與追訴期限。')
  const post=before.seat===null?undefined:s.w.seats[before.seat]
  const leadership=high||!!post&&post.grade>0
  const partyPost=post?.party||roles.some(a=>partyRole(a.office))
  if(issuer==='行政監察'&&admin===6&&current.iso<'1997-05-09'){
    result.issuer='主管'
    basis.push('行政監察條例第 24 條。開除交有權任免機關另行決定。')
  }
  if(partyLaw>='2003-12-31'&&partyCount>=2){
    party=Math.min(5,party+1)
    reasons.push('同一人有多項獨立違紀行為，黨紀依最高處分加重一檔。')
  }
  if(party&&admin>=5&&partyLaw>='2024-01-01')party=Math.max(party,3)
  if(!active){
    if(living&&admin>=4&&retired&&iso>='2007-06-01')result.benefits='按原任待遇另核調整'
    if(admin)reasons.push('已退休、離職或死亡，保留認定與財物處理，不再作在職處分。')
    admin=0
  }
  if(!living&&party&&(party!==5||partyLaw<'2003-12-31')){
    reasons.push('當事人已死亡，另留黨紀書面結論，身後處理依當時規定核定。')
    party=0
  }
  const substitute=party===3&&!partyPost
  if(substitute)reasons.push('未任黨內職務，改給嚴重警告。黨外職務另提建議，須由有權機關決定。')
  result.party=partyNames[substitute?2:party]
  result.administration=adminNames[admin]
  result.expelled=party===5
  result.dismissal=admin===6
  const serious=proven.some(r=>r.grave||r.liability==='干預案件'&&q.adverse)
  if(active&&leadership&&channel('組織')&&iso>='2021-03-19'&&serious&&!result.dismissal&&
    result.decisions.some(r=>r.law>='2021-03-19')){
    result.organization='免職'
    basis.push('組織處理規定試行第 8～11 條。與其他處分並存時，任用影響期取長。')
  }
  result.removal=active&&(result.organization!=='無'||admin>=5||party>=3&&partyPost)
  // 刑事裁判本身不推定在職處分。只有已交付執行或進入有效緩刑期，才交還不能繼續擔任的實職。
  if(active&&imprisonment(q)&&!result.removal&&(
    [p.custody,...(p.additionalCustody??[])].some(v=>v&&v.kind!=='在押'&&v.from<=at&&at<(v.until??Infinity))||
    [p.probation,...(p.additionalProbation??[])].some(v=>v&&v.from<=at&&at<v.until))){
    result.removal=true
    result.handover=true
    reasons.push('生效刑罰執行期間不能履職，辦理實職與代理交接。原職級保留，處分及待遇依當年規定另核。')
    basis.push('劇本的履職與交接安排，當年撤免及待遇依據待核。')
  }
  result.gradeLoss=admin===5?Math.min(1,before.grade):0
  if(result.removal&&(high||post?.chief&&!post.party))basis.push('選任、人大任命或有專屬程序的職務，須先由有權機關完成罷免或免撤。')
  effects(result,party,partyLaw,admin,adminLaw,administrativeRanks,before.grade,serious)
  result.remedies=rights(day,served,{organization:result.organization!=='無',party:!!party&&living,
    administration:!!admin||result.benefits!=='無',issuer:result.issuer,special:specific},basis)
  result.basis=[...new Set(basis)]
  return result
}

function effects(out:SanctionSet,party:number,pLaw:string,admin:number,aLaw:string,ranks:number[],grade:number,serious:boolean){
  const {effects,basis,at,source}=out
  function add(line:Line,scope:Restriction['scope'],months?:number,ceiling?:number){
    effects.push({line,scope,source,from:at,until:months===undefined?undefined:at+2*months,ceiling})
  }
  if(out.organization==='免職'){
    add('組織','領導職',12)
    add('組織','任用',24,grade)
  }
  if(party===4){
    const months=serious?24:12
    out.party+='（'+(months===24?'二年':'一年')+'）'
    add('黨紀','黨權',months)
    if(pLaw>='2003-12-31')add('黨紀','任用',months+24,grade-1)
    basis.push('留黨察看期間無表決、選舉及被選舉權。按期滿核准恢復權利推演。')
  }else if(party===5){
    if(pLaw>='2003-12-31')add('黨紀','入黨',60)
    if(pLaw>='2018-10-01')add('黨紀','任用',60,grade-1)
    if(dayLabel(out.day)>='2019-06-01'){
      add('黨紀','錄用')
      basis.push('公務員法第 26 條。開除黨籍後另受錄用限制。')
    }
  }else if(party&&pLaw>='2003-12-31'){
    if(party===3)add('黨紀','任用',24,grade-1)
    else add('黨紀','任用',party===2&&pLaw>='2016-01-01'?18:12,grade)
  }
  const line=out.issuer==='國家監察'?'政務':'行政'
  if(admin===6){
    add(line,'公職')
    if(dayLabel(out.day)>='2006-01-01')add(line,'錄用')
  }else if(admin){
    if(admin===4)add(line,'降低薪級')
    if(aLaw<'1993-10-01'){
      basis.push('早期處分影響期缺細則，未套用後來的固定晉升限制。')
      return
    }
    const same=ranks.filter(n=>n===admin).length
    let months=[0,6,12,18,24,24][admin]
    if(same>1&&aLaw>='2007-06-01'){
      months=Math.min(48,months*same)
      basis.push('各項行政或政務處分取最重一種，同檔合併最長四十八個月。')
    }
    if(aLaw<'2006-01-01')basis.push('原處理機關於半年至兩年間書面解除，遊戲分檔推演。')
    else basis.push('未再違法且有悔改時按期解除限制，期滿不恢復原職級。')
    add(line,'任用',months,grade-out.gradeLoss)
    if(admin>1)add(line,'晉薪',months)
  }
}

function queue(s:Society,p:Person){
  const pending=s.w.reassignments??=[]
  if(!pending.includes(p.id))pending.push(p.id)
}
function restoreSchedule(s:Society,p:Person){
  if(p.retire>s.w.t&&!s.w.departures[p.retire]?.includes(p.id))scheduleRetirement(s.w,p)
}
// 撤職及復級可能跨過不同的到齡標準。已辦退休不倒轉，按新級已到齡者列入下期審查，
// 仍由當期的立案、羈押等條件決定能否交接，不回填過去的退休日期。
function retirementAfterGrade(s:Society,p:Person,from:number,to:number){
  const {w}=s
  if(from===to||p.retire<=w.t||p.death||p.resigned!==undefined)return
  const due=retireTick(p.birth,p.sex,to,w.national)
  if(due===retireTick(p.birth,p.sex,from,w.national))return
  w.departures[p.retire]=(w.departures[p.retire]??[]).filter(id=>id!==p.id)
  p.retire=Math.max(w.t+1,due)
  if(due>w.t)delete p.retirementHeld
  if(!p.sanctionEffects?.some(e=>e.dismissal&&e.corrected===undefined))restoreSchedule(s,p)
}
function vacate(s:Society,p:Person,set:SanctionSet,state:SanctionState){
  const {w}=s,t=w.t,former=p.seat??p.awaitingPost?.former??p.centralService?.former
  const partyRemoval=['撤銷黨內職務','留黨察看','開除黨籍'].some(q=>set.party.startsWith(q))
  const scope=set.dismissal||set.handover||set.organization!=='無'||partyRemoval&&set.administration==='撤職'?
    'all':set.administration==='撤職'?'state':'party'
  closeCentralRoles(w,p,set.day,set.source,scope)
  // 單獨撤銷黨職不代替行政職務的法定免撤。另有中央實職時也不重排地方新職。
  if(scope==='party'&&p.seat!==null&&!w.seats[p.seat].party)return
  if(p.seat===null&&hasCentralPost(w,p,t))return
  if(former===undefined)return
  if(p.seat!==null){
    if(p.terms.at(-1)!.from===t){
      // 同一半月才交接的席位，先停權，下一期補齊任期終點，避免產生零長度任期。
      p.pendingRelease={at:t,source:set.source}
      withdrawActing(w,p)
      ;(p.restrictions??=[]).push({scope:'履職',from:t,until:t+2,source:set.source,line:releasingLine(set)})
      queue(s,p)
    }else leave(w,p)
  }
  if(p.assignment){
    if(p.assignment.from<t)p.tours.push({...p.assignment,until:t})
    delete p.assignment
  }
  if(w.player===p.id){
    w.offer=null
    delete w.pendingTour
  }
  if(w.resignation?.person===p.id)delete w.resignation
  if(hasCentralPost(w,p,t)){
    p.centralService={from:t,former}
    delete p.awaitingPost
    return
  }
  delete p.centralService
  p.departure={at:t,reason:set.handover?'卸任':set.dismissal?'開除':set.administration==='撤職'?'撤職':'免職'}
  if(set.dismissal){
    w.departures[p.retire]=(w.departures[p.retire]??[]).filter(id=>id!==p.id)
    delete p.awaitingPost
    state.changes.push('人事關係解除，另記開除及錄用限制。')
  }else{
    p.awaitingPost={source:set.source,from:t,former,grade:p.grade,restored:false}
    queue(s,p)
    state.changes.push('卸下原職並保留歷次任期，等待符合資格的職缺。')
  }
}
const releasingLine=(set:SanctionSet):Line=>set.dismissal||set.administration==='撤職'?
  set.issuer==='國家監察'?'政務':'行政':set.organization==='免職'?'組織':'黨紀'

function verify(s:Society,set:SanctionSet,replacing?:string){
  const {w}=s,p=w.people[set.person],term=p?.terms.at(-1)
  if(!p||!set.source.trim()||set.at!==w.t||periodOf(set.day)!==w.t||!fine(set.recovery)||!fine(set.gradeLoss)||
    set.conclusion!=='處理'&&(set.effects.length||set.removal||set.dismissal||set.expelled||set.recovery||set.gradeLoss)||
    set.dismissal&&(!set.removal||set.administration!=='開除')||set.expelled!==(set.party==='開除黨籍')||
    set.effects.some(r=>r.source!==set.source||r.from>w.t||r.until!==undefined&&r.until<r.from)||
    p.sanctionEffects?.some(e=>e.source===set.source&&e.source!==replacing)||
    p.seat!==null&&(!term||term.to!==undefined||term.seat!==p.seat||term.from>w.t||
      w.seats[p.seat].person!==p.id||w.seats[p.seat].opening))throw invalid()
  return p
}
function apply(s:Society,p:Person,set:SanctionSet,prior?:SanctionEffect,priorRemoval?:string):SanctionState{
  const state:SanctionState={decision:structuredClone(set),before:snapshot(p),changes:[],executedAt:s.w.t}
  const t=s.w.t
  // 同時有數案撤職，每案都留存原待遇。只在最後一案撤銷後恢復。
  const withheldPay=set.administration==='撤職'?
    p.payStep??prior?.withheldPay??p.sanctionEffects?.find(e=>e.corrected===undefined&&e.withheldPay)?.withheldPay:undefined
  const originalInGrade=prior?.originalInGrade??(p.awaitingPost?
    p.sanctionEffects?.findLast(e=>e.gradeLoss&&e.corrected===undefined)?.originalInGrade:undefined)??p.inGrade
  const priorGradeLoss=!priorRemoval&&set.gradeLoss&&prior?.gradeLoss&&
    (prior.from<t||prior.priorRemoval||prior.priorGradeLoss)?
    prior.priorGradeLoss??prior.priorRemoval??prior.source:undefined
  ;(p.sanctionEffects??=[]).push({source:set.source,from:t,removal:set.removal,dismissal:set.dismissal,
    ...(priorGradeLoss?{priorGradeLoss}:{}),
    ...(set.gradeLoss?{originalInGrade}:{}),...(priorRemoval?{priorRemoval}:{}),
    expelled:set.expelled,gradeLoss:set.gradeLoss,...(withheldPay?{withheldPay:{...withheldPay}}:{}),
    ...(set.benefits!=='無'?{adjustPension:true}:{})})
  if(set.effects.length){
    ;(p.restrictions??=[]).push(...structuredClone(set.effects))
    state.changes.push('各線限制分別起算，重疊期間不累加。')
  }
  if(set.expelled){
    p.party=false
    membershipExit(p,t,set.day)
    closeCentralRoles(s.w,p,set.day,set.source,'party')
    state.changes.push('已開除黨籍，原入黨日期留存供舊案核對。')
  }
  if(withheldPay){
    delete p.payStep
    state.changes.push('撤職後不再沿用原職級待遇。')
  }
  if(set.gradeLoss&&!prior?.gradeLoss){
    const from=p.grade
    p.grade=Math.max(0,p.grade-set.gradeLoss)
    p.inGrade=t
    retirementAfterGrade(s,p,from,p.grade)
    state.changes.push('按撤職決定降低職級。')
  }
  if(priorRemoval){
    state.priorRemoval=priorRemoval
    state.changes.push('原處分已完成職務交接。這次更正保留原執行期間，後來另行任用的職務不重複交接。')
  }else if(set.removal)vacate(s,p,set,state)
  if(set.benefits!=='無')state.changes.push(set.benefits+'，原退休紀錄保留。待遇試算自次月起按原額九折，重疊期間只計一次。')
  return state
}
export function impose(s:Society,set:SanctionSet){
  return apply(s,verify(s,set),set)
}

function eligible(s:Society,p:Person,seat:Seat,q:Placement){
  const w=s.w,t=w.t
  if(seat.person!==null||!seat.opening||seat.opening.contest||seat.closedAt!==undefined||
    seat.grade!==q.grade||!w.pending.includes(seat.id)||!mayHold(p,t,seat.grade)||familyConflict(w,p.id,seat,t))return false
  if(seat.grade>0&&!mayLead(p,t)||seat.party&&!mayVote(p,t))return false
  const plan=seat.opening.placement
  if(plan&&plan.until>=t&&(plan.person!==p.id||!q.rotation))return false
  if(q.rotation&&t===q.from+1&&plan?.person!==p.id)return false
  if(!q.restored&&seat.id===q.former)return false
  if(q.rotation&&(p.retire<=t+12||seat.chief||seat.committee||!sameAgency(seat,w.seats[q.former])||t<=q.from))return false
  return true
}
// 原席已補、正在考察或已撤銷，均不撤換現任或取消考察。改由原地區同等空缺承接。
export function resumeOffice(s:Society,person:number,seat?:number){
  const w=s.w,p=w.people[person],q=p?.awaitingPost,t=w.t
  if(!q||q.secondLine||p.seat!==null||p.retire<=t||p.resigned!==undefined||p.death||hasCentralPost(w,p)||!mayServe(p,t)||!mayRecruit(p,t))return false
  const old=w.seats[q.former]
  const seats=index(w),local=seats.byPlaceGrade[old.place][q.grade]
  let openings=[old,...local]
  // 省直或地市撤職後，降到原地根本不設的職級。先查同省普通工作崗，
  // 全省都沒有這一級工作崗才查原籍省。滿員或一時受限仍須等缺，不能改投外省。
  if(w.national&&!q.rotation&&!q.restored&&q.grade<old.grade&&!local.some(a=>a.closedAt===undefined)){
    const posts=(area:number)=>seats.byGrade[q.grade].filter(a=>province[a.place]===area&&
      !a.chief&&!a.committee&&a.closedAt===undefined)
    openings=posts(province[old.place])
    if(!openings.length&&province[p.home]!==province[old.place])openings=posts(province[p.home])
  }
  const slot=openings.find(a=>(seat===undefined||a.id===seat)&&eligible(s,p,a,q))
  if(!slot)return false
  const opening=slot.opening!
  w.totals.vacancies.push(t-opening.since)
  w.pending=w.pending.filter(id=>id!==slot.id)
  delete slot.opening
  slot.person=p.id
  p.seat=slot.id
  p.terms.push({seat:slot.id,from:t,reason:q.rotation?'換屆後同級實缺安置':q.restored?'更正處分後重新安排':'卸任後另行安排',predecessor:opening.previous})
  p.grade=slot.grade
  if(slot.place!==old.place)w.totals.moved++
  if(province[slot.place]!==province[old.place])w.totals.crossed++
  p.holdUntil=t+24
  delete p.awaitingPost
  delete p.departure
  restoreSchedule(s,p)
  return true
}
export function sanctionTick(s:Society){
  const {w}=s,t=w.t
  if(!w.reassignments?.length)return
  w.reassignments=w.reassignments.filter(id=>{
    const p=w.people[id]
    const restore=s.cases.restorations?.[id]
    if(restore){
      if(restore.at>=t)return true
      delete s.cases.restorations![id]
      // 更正時才交接到較低職務，待原任期可合法結束再離席。死亡、後任與另案均不倒轉。
      if(!p.death&&p.resigned===undefined&&p.retire>t&&p.seat===restore.seat&&
        p.terms.at(-1)?.from===restore.at&&!p.pendingRelease&&p.grade<restore.grade){
        leave(w,p)
        p.grade=restore.grade
        p.inGrade=restore.inGrade
        const remaining=p.sanctionEffects?.findLast(e=>e.removal&&e.corrected===undefined)
        p.awaitingPost={source:remaining?.source??restore.source,from:t,former:restore.former,grade:p.grade,restored:!remaining}
      }
    }
    if(p.pendingRelease){
      if(p.pendingRelease.at>=t)return true
      if(p.seat!==null)leave(w,p)
      delete p.pendingRelease
    }
    if(!p.awaitingPost||p.death||p.resigned!==undefined)return false
    if(hasCentralPost(w,p)){
      p.centralService??={from:t,former:p.awaitingPost.former}
      delete p.awaitingPost
      delete p.departure
      return false
    }
    if(p.retire<=t){
      // 待職時沒有原席供人事日程交接。當期仍有原席且已辦退者不能重複計入。
      if(!p.departure||!['退休','提前退休','病退'].includes(p.departure.reason)){
        w.totals.retired++
        p.departure={at:p.retire,reason:'退休'}
      }
      delete p.awaitingPost
      return false
    }
    return !resumeOffice(s,id)
  })
}

// 同一處分的變更保留已經過的期間。其他案的處分、羈押、退休和接班一概不倒轉。
const newJudgment=(previous:SanctionSet,next:SanctionSet)=>!!next.judicial&&next.judicial!==previous.judicial&&
  !['無罪','證據不足'].includes(next.judicial)
// 同一救濟不得因重新計算處境而加重任何一條處分。生效刑事裁判另有執行依據。
export function aggravates(previous:SanctionSet,next:SanctionSet){
  const partyRank=(d:SanctionSet)=>partyNames.indexOf(d.party.split('（')[0])
  if(newJudgment(previous,next))return false
  return adminNames.indexOf(next.administration)>adminNames.indexOf(previous.administration)||
    partyRank(next)>partyRank(previous)||next.dismissal&&!previous.dismissal||next.removal&&!previous.removal||
    next.gradeLoss>previous.gradeLoss||next.expelled&&!previous.expelled||next.recovery>previous.recovery||
    next.benefits!=='無'&&previous.benefits==='無'||next.organization!=='無'&&previous.organization==='無'
}
export function correct(s:Society,old:SanctionState,next:SanctionSet,basis:'新材料重查'|'救濟'='救濟'):SanctionState{
  const previous=old.decision,t=s.w.t
  if(old.corrected!==undefined||previous.person!==next.person||previous.at>t)throw invalid()
  const p=verify(s,next,previous.source)
  const stamp=p.sanctionEffects?.findLast(e=>e.source===previous.source&&e.corrected===undefined)
  if(!stamp||stamp.from!==previous.at)throw invalid()
  const judgment=newJudgment(previous,next)
  if(basis==='救濟'&&aggravates(previous,next))
    throw Error('不得因申訴加重原處分，另案行為須另行審理。')
  const {before}=old,other=p.sanctionEffects!.filter(e=>e!==stamp&&e.corrected===undefined)
  const changes:string[]=[]
  old.corrected=stamp.corrected=t
  for(const rule of p.restrictions??[])if(rule.source===previous.source&&rule.line&&(rule.until??Infinity)>t)rule.until=t
  if(p.pendingRelease?.source===previous.source)delete p.pendingRelease
  if(stamp.expelled&&!other.some(e=>e.expelled)&&!p.party){
    p.party=before.party
    p.partyFrom=before.partyFrom
    changes.push('按原核准日期恢復黨籍，另案的黨權限制照舊。')
  }
  const available=!p.death&&p.resigned===undefined&&p.retire>t
  const arranged=p.terms.at(-1),priorGrade=p.grade
  const remaining=other.findLast(e=>e.removal)
  // 例如原機關已撤職，監察委接辦時維持原處分。已履行的撤職只對當時職務生效。
  // 另案、加重、開除及新的生效裁判，仍按當次決定處理。
  const priorRemoval=stamp.removal&&next.removal&&!next.dismissal&&!next.handover&&!judgment&&
    !aggravates(previous,next)&&stamp.gradeLoss===next.gradeLoss&&available&&
    p.seat!==null&&arranged&&arranged.from>old.executedAt?
    stamp.priorRemoval??stamp.source:undefined
  const inGrade=other.some(e=>e.gradeLoss)?p.inGrade:stamp.originalInGrade??before.inGrade
  const original=before.seat??before.awaitingPost?.former
  // 多案先後降職，撤銷其中一案只回復該案所降的級別。原編制可能高於第二案生效時的職級。
  if(stamp.gradeLoss&&!next.gradeLoss&&available&&p.seat!==null&&
    (arranged?.reason==='卸任後另行安排'||arranged?.reason==='更正處分後重新安排')&&
    arranged.from>=stamp.from&&p.grade<Math.max(before.grade,original===undefined?0:s.w.seats[original].grade)){
    const deferred=s.cases.restorations?.[p.id]
    const former=deferred?.former??original??p.seat
    if(arranged.from<t){
      leave(s.w,p)
      // 另案撤職仍有效時不得逕回原席，也不能把已辦過的再任當作調出。
      p.awaitingPost={source:remaining?.source??next.source,from:t,former,grade:p.grade,restored:!remaining}
      queue(s,p)
    }else if(!next.removal){
      const grade=(deferred?.grade??p.grade)+stamp.gradeLoss
      ;(s.cases.restorations??={})[p.id]={at:t,seat:p.seat,former,grade,
        inGrade,source:next.source}
      queue(s,p)
      changes.push('已核復級，當期到任的職務在次期交接後按恢復職級另行安排。')
    }
  }
  if(stamp.gradeLoss&&!next.gradeLoss&&(p.seat===null||p.seat===before.seat)){
    p.grade+=stamp.gradeLoss
    if(p.awaitingPost)p.awaitingPost.grade=p.grade
    p.inGrade=inGrade
  }
  // 同期才到任的低一級職務要到下期才能離席，但本次更正已生效，須先撤回錯誤的到齡排程。
  const restoredGrade=s.cases.restorations?.[p.id]?.grade??p.grade
  if(stamp.gradeLoss&&!next.gradeLoss)retirementAfterGrade(s,p,priorGrade,restoredGrade)
  if(stamp.withheldPay&&next.administration!=='撤職'&&!other.some(e=>e.withheldPay)&&
    !p.payStep&&restoredGrade<stamp.withheldPay.grade){
    p.payStep={...stamp.withheldPay}
    changes.push('恢復原職級待遇，其他案件的薪級限制照舊。')
  }
  if(stamp.removal&&!remaining&&available&&!priorRemoval&&!hasCentralPost(s.w,p)){
    // 較早的處分可能已先撤銷，不把當時的待安排名單重新啟用。
    const waiting=before.awaitingPost
    const obsolete=waiting&&p.sanctionEffects!.some(e=>e.source===waiting.source&&e.removal&&e.corrected!==undefined)
    p.departure=obsolete?undefined:before.departure
    if(p.seat===null){
      const former=before.seat??waiting?.former
      if(former!==undefined){
        p.awaitingPost=waiting&&!obsolete?{...waiting,grade:p.grade}:
          {source:next.source,from:t,former,grade:p.grade,restored:true}
        queue(s,p)
      }
    }else delete p.awaitingPost
    restoreSchedule(s,p)
  }else if(stamp.dismissal&&!p.death&&!other.some(e=>e.dismissal)&&p.retire<=t&&!hasCentralPost(s.w,p)){
    p.departure={at:p.retire,reason:'退休'}
    changes.push('原處分期間已到退休年齡，改核相應退休待遇。')
  }
  const updated=structuredClone(next)
  // 新的生效裁判另起算。救濟變更則扣除原決定已經執行的限制期間。
  if(!judgment){
    for(const r of updated.effects)if(r.until!==undefined)r.until-=t-old.executedAt
    updated.effects=updated.effects.filter(r=>r.until===undefined||r.until>t)
  }
  const state=apply(s,p,updated,stamp,priorRemoval)
  if(!judgment)state.executedAt=old.executedAt
  if(previous.removal&&next.removal)state.before=structuredClone(old.before)
  else if(previous.removal&&!next.removal&&s.cases.restorations?.[p.id])state.before=structuredClone(old.before)
  if(!next.removal&&available&&p.awaitingPost?.restored){
    changes.push(resumeOffice(s,p.id)?'已按相應職級重新安排，另起新任期。':'原席已有接任者或未有合適職缺，列入相應職級的待安排名單。')
  }
  if(next.conclusion!=='處理')changes.push('撤銷原處分，在原公布範圍恢復名譽。')
  else changes.push('變更原處分，按新決定調整身分及待遇。')
  if(stamp.adjustPension&&next.benefits==='無')changes.push('次月起解除本案待遇調整，另案仍有效，過去差額另核。')
  if(previous.recovery>next.recovery)changes.push('錯誤追繳的差額按實收返還。')
  if(previous.gradeLoss>next.gradeLoss||previous.removal&&!next.removal)changes.push('原待遇損失另核補償。')
  state.changes.unshift(...changes)
  return state
}
