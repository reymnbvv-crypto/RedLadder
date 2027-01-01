import {assisted} from '../api.ts'
import {date,ym} from '../time.ts'
import {centralOffice} from './congress.ts'
import {businessExcluded,inLawConflict} from '../interests.ts'
import config from '../../../data/scenarios/officials.json' with {type:'json'}
import {assessmentOf,mayHold,mayLead,mayServe,mayVote,type AssessmentDimension,type Candidate,type Hooks,type LinkKind,type OfficeWorld,type Person,type Seat,type Supply} from './model.ts'
import {activePost,boss,conflicts,familyConflict,gradeName,holder,index,isCentral,local,prefecture,province,provincial,regionId,regions,sameAgency,sameOffice,yearAt} from './regions.ts'

// 人事抽籤獨立於家庭事件、姓名和介面查詢。引數包含任免發生時間和席位。
export function pick(seed:number,id:number,t:number,channel:number,n:number){
  let x=seed^Math.imul(id+1,0x9e3779b1)^Math.imul(t+11,0xa6df29bb)^Math.imul(channel,0x9e1ab2f3)
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)%n
}
export const clamp=(n:number)=>Math.min(100,Math.max(0,Math.round(n)))
export function link(w:OfficeWorld,a:number,b:number,kind:LinkKind,other:LinkKind=kind){
  if(a===b)return
  w.people[a].links.push([w.t,kind,b])
  w.people[b].links.push([w.t,other,a])
}
export function retireTick(birth:number,sex:Person['sex'],grade:number,national=false){
  if(national&&(grade===7||grade===8)){
    const age=config.national.retire
    return birth+24*(grade===7?age.deputy:age.principal)
  }
  // 2015 年後縣處級女幹部按 60 歲試算（特殊組別的延退待核）。
  if(sex==='女'&&grade>=3&&birth+55*24>=(2015-1979)*24+4)return birth+60*24
  const original=birth+24*(sex==='男'?60:55)
  const elapsed=original-24*(2025-1979)
  return original+(elapsed<0?0:2*Math.min(36,1+Math.floor(elapsed/8)))
}
// 原職須維持到交接日。升任後的到齡日依新職務核算，留任批件則只跟原職。
export function roomToServe(w:OfficeWorld,p:Person,grade:number,start:number){
  if(p.retire<=start)return false
  // 沒有跨過適用界線時依原核定日。2015 年以前已屆 55 歲者不因升副處而改期。
  const changed=p.sex==='女'&&p.grade<3&&grade>=3&&p.birth+55*24>=(2015-1979)*24+4
  const recalculate=w.national&&(grade>=7&&grade>p.grade||changed||!!p.terms.at(-1)?.extension)
  return (recalculate?retireTick(p.birth,p.sex,grade,true):p.retire)>start+24
}
const currentRules=(t:number)=>{
  const y=yearAt(t)
  for(let i=config.rules.length-1;i>0;i--)if(config.rules[i].from<=y)return config.rules[i]
  return config.rules[0]
}
function yearsNeeded(w:OfficeWorld,grade:number,t:number){
  return (w.national?config.national:currentRules(t)).years[grade]
}
export function recommendReason(w:OfficeWorld,id:number,t:number,by=w.player){
  const me=by===null?undefined:w.people[by]
  const target=w.people[id]
  if(!me||!target||me.seat===null||target.seat===null)return '雙方須在職'
  if(conflicts(w,me.id,id))return '配偶考察須迴避'
  const role=w.seats[target.seat]
  if(inLawConflict(w,me.id,id)||businessExcluded({w},me.id,role.place,role.field))return '涉及家族關係或分工迴避，不可推薦'
  if(me.assignment||target.assignment)return '交流期間不可代原單位推薦'
  if(me.grade<=target.grade)return '只能推薦較低職級的後輩'
  if(w.seats[me.seat].place!==w.seats[target.seat].place)return '只限本地任職的幹部'
  if(!sameAgency(w.seats[me.seat],role))return '只限同一機關任職的幹部'
  if(!mayServe(me,t)||w.national&&!authorizedSigner(w,me,t))return '推薦人履職受限'
  if(!mayHold(target,t))return '任用資格受限'
  if(target.recommend&&t-target.recommend.at<48&&(!w.national||target.recommend.by===by||sponsor(w,target,t)!==null))
    return '已列培養名單，'+ym(target.recommend.at+48)+' 後再議'
  return ''
}
export function canRecommend(w:OfficeWorld,id:number,t:number){
  return !recommendReason(w,id,t)
}
export function trainingNeed(p:Person,t:number,grade:number){
  const rule=currentRules(t)
  return Math.max(p.education==='中專'&&grade>=3?rule.diploma:0,grade>p.grade?rule.study[grade]??0:0)
}
function partyReady(p:Person,grade:number,t:number){
  return p.party&&p.partyFrom!==undefined&&p.partyFrom<=t-(grade>=5?72:grade>=3?24:0)
}
export function requestedOffice(w:OfficeWorld){
  const a=w.follow
  if(!a||w.t>=a.until||w.preference!=='爭取交流')return
  const contact=w.people[a.id]
  if(contact?.seat===a.seat&&holder(w,w.seats[a.seat],false)===contact)return w.seats[a.seat]
}
export function requestedPlace(w:OfficeWorld){
  return requestedOffice(w)?.place
}
const regionTerm=(d:NonNullable<OfficeWorld['deferred']>)=>date(d.until)+' 前'+(d.scope==='local'?'只考慮本地，暫緩異地調動':'暫緩跨省調動')
export function destinationWait(w:OfficeWorld,place:number,t:number){
  const d=w.deferred
  if(d&&d.until>t&&(d.scope==='local'?d.place!==place:province[d.place]!==province[place]))return regionTerm(d)
  const origin=w.player===null?null:w.people[w.player].seat
  return w.preference==='留在本地'&&origin!==null&&w.seats[origin].place!==place?'方針限留在本地':''
}
export function allowedDestination(w:OfficeWorld,place:number,t:number){
  return !destinationWait(w,place,t)
}
// 期限均以恢復受理的第一個半月表示。保留不同來源，不能用短期答覆抵銷較長的限制。
const generalTerm=(until:number)=>date(until)+' 前暫緩一般徵詢，含提拔、平調及借掛職'
const lateralTerm=(until:number)=>date(until)+' 前暫緩平調，提拔及借掛職另按資格考慮'
const tourTerm=(until:number)=>date(until)+' 前暫緩借調、掛職再詢，改選「爭取交流」可提前考慮'
function offerDate(w:OfficeWorld,grade:number){
  return w.player!==null&&w.people[w.player].grade===grade?Math.max(w.nextOffer,w.lateralUntil??w.nextOffer):w.nextOffer
}
export function offerWait(w:OfficeWorld,grade:number,t:number){
  if(w.player===null)return ''
  const until=offerDate(w,grade)
  return t>=until?'':until===w.nextOffer?generalTerm(until):lateralTerm(until)
}
export function offerTerms(w:OfficeWorld){
  const {t,nextOffer,nextTour,lateralUntil,deferred}=w
  const p=w.player===null?undefined:w.people[w.player]
  if(!p||p.seat===null)return []
  const facts:{key:string;label:string;value:string}[]=[]
  if(deferred&&t<deferred.until)facts.push({key:'prior',label:'原有意願',value:regionTerm(deferred)+'。'})
  if(t<nextOffer)facts.push({key:'general',label:'一般徵詢',value:generalTerm(nextOffer)+'。'})
  if(lateralUntil!==undefined&&t<lateralUntil)facts.push({key:'lateral',label:'平調徵詢',value:lateralTerm(lateralUntil)+'。'})
  if(nextTour!==undefined&&t<nextTour)facts.push({key:'tour',label:'交流再詢',value:tourTerm(nextTour)+'。'})
  if(t<p.holdUntil)facts.push({key:'hold',label:'現職留任',value:date(p.holdUntil)+' 前不得調離現職。'})
  return facts
}
export function deferTerms(w:OfficeWorld,lateral:boolean,tour:boolean){
  const until=w.t+12
  if(lateral)return lateralTerm(Math.max(until,w.lateralUntil??until))+'。'
  return generalTerm(Math.max(until,w.nextOffer))+'。'+(tour?tourTerm(Math.max(w.t+48,w.nextTour??0))+'。':'')
}
// 指名職缺的意願只對當次出缺生效，不能隨同一席位的下次交接復活。
export function fitsAim(w:OfficeWorld,s:Seat,t:number):boolean{
  const a=w.aim
  if(!w.national||!a||t<a.from||t>=a.until||!activePost(s,t))return false
  if(a.kind==='職位')return a.place===s.place&&a.seat===s.id&&s.person===null&&
    a.since!==undefined&&s.opening?.since===a.since&&a.since<=t
  if(a.kind==='部門')return a.place===s.place&&!!a.agency&&a.agency===s.agency
  return !isCentral(s.place)&&(a.place===s.place||a.place===prefecture[s.place]||a.place===province[s.place])
}
function experienced(w:OfficeWorld,p:Person,t:number,minimum:number){
  let ticks=0
  for(const term of p.terms)if(local(w.seats[term.seat].place)){
    ticks+=(term.to??t)-term.from
    if(ticks>=minimum)return true
  }
  for(const tour of p.tours)if(local(tour.place)&&!local(w.seats[p.terms.find(q=>q.from<=tour.from&&(q.to??t)>tour.from)!.seat].place))ticks+=tour.until-tour.from
  return ticks>=minimum
}
function rotationPlan(w:OfficeWorld,p:Person,at:number){
  const plan=w.renewals?.[p.id]
  if(w.national&&plan?.rotation&&plan.seat===p.seat&&plan.at<=at&&at<=plan.next&&
    plan.next-plan.at<=12&&p.terms.at(-1)!.from<=plan.at)return plan
}
function transferBlock(w:OfficeWorld,p:Person,s:Seat,start:number,h?:Hooks){
  if(!w.national||p.seat===null)return ''
  const old=w.seats[p.seat],same=sameOffice(old,s)
  // 本地提拔與異動同樣逐期複核。未結立案只在組織內部核對，不對外說明案情。
  if(!mayServe(p,w.t)||!mayServe(p,start)||s.party&&p.party&&(!mayVote(p,w.t)||!mayVote(p,start))||
    h?.underInquiry?.(p.id))
    return (same?'任用':old.place===s.place?'跨機關調任':'跨區調任')+'暫緩，須先核實履職條件'
  if(same||p.grade!==s.grade)return ''
  const plan=rotationPlan(w,p,w.t)
  if(!plan)return ''
  const requested=p.id===w.player?s.opening?.contest?.requestedStart:undefined
  if(Math.max(start,requested??start)>plan.next)return '本屆屆滿前無法完成交接'
  if(p.retire<=plan.next+24)return '換屆後距到齡不足一年'
  return ''
}
export function eligibility(w:OfficeWorld,id:number,seat:number,t:number,h?:Hooks):string{
  const s=w.seats[seat],p=w.people[id]
  if(s&&p){
    const blocked=transferBlock(w,p,s,t,h)
    if(blocked)return blocked
  }
  const c=w.national?s?.opening?.contest:undefined
  const grant=c?.candidates.find(r=>r.id===id)?.exception
  if(!grant||!c)return rejection(w,id,seat,t,true)
  const leap=grant.leap
  if(leap&&(leap.from!==p.seat||leap.to!==seat||leap.since!==s.opening?.since||s.grade!==p.grade+2))
    return '越級批件與原職或出缺紀錄不符'
  const blocked=rejection(w,id,seat,t,true,leap?'leap':'early')
  if(blocked)return blocked
  // 只複核原件，不能在表決或交接時改找另一人補簽。
  if(c.start!==t||c.since!==grant.at||grant.at>w.t||c.recusals?.includes(grant.by)||
     c.candidates.some(row=>row.id===grant.by))return '破格審批的任用案或迴避條件已變更'
  const checked=earlyApproval(w,w.people[id],s,grant.at,t,grant.by)
  return checked&&checked.reason===grant.reason?'':'破格事由或審批人資格已失效'
}
function rejection(w:OfficeWorld,id:number,seat:number,t:number,explain=false,approval?:'early'|'leap'):string{
  const p=w.people[id],s=w.seats[seat]
  if(!p||!s||p.seat===null||p.seat===seat||p.entered>t||p.retire<=t)return '不在職或已到齡'
  if(w.national&&(w.seats[p.seat]?.person!==id||p.terms.at(-1)?.seat!==p.seat||p.terms.at(-1)?.to!==undefined))
    return '現職已交接，須重查任用資格'
  if(p.terms.at(-1)?.extension&&!roomToServe(w,p,s.grade,t))return '原職留任批件不適用新職'
  if(w.resignation?.person===id||p.handover!==undefined)return '離職交接中'
  if(s.closedAt!==undefined&&t>=s.closedAt)return '原席已撤銷'
  if(w.national&&isCentral(s.place)&&!activePost(s,t))return '當期尚無此機關編制'
  if(!mayHold(p,t,s.grade)||s.grade>0&&!mayLead(p,t))return '考察暫停'
  if(p.assignment&&p.assignment.until>t)return '交流至 '+ym(p.assignment.until)+'，回任後再審'
  if(p.holdUntil>t)return !explain?'留任':'現職留任至 '+ym(p.holdUntil)+' 方可調整'
  if(s.grade<p.grade||s.grade>p.grade+(approval==='leap'?2:1))return '職務層次不符'
  const rule=currentRules(t)
  if(s.chief&&rule.rotation&&local(s.place)&&p.home===s.place)return '成長地迴避'
  if(familyConflict(w,id,s,t))return '與配偶職務衝突，須另案迴避'
  return qualifications(w,p,t,s.grade,!!s.party,explain,undefined,!!approval)
}
// 只查提拔時的輪崗經歷。履歷、名冊與抽樣共用，不以畫面提示判斷是否還要交流。
export function needsRotation(w:OfficeWorld,p:Person,t:number,grade=p.grade+1):boolean{
  if(grade<=p.grade||grade<3||!currentRules(t).rotation||!index(w).byGrade[grade]?.length)return false
  let count=0
  for(let i=p.terms.length-1;i>=0&&count<2;i--){
    const term=p.terms[i]
    if(w.seats[term.seat].grade!==p.grade)continue
    if(w.national&&(term.from<p.inGrade||term.from>t||count===1&&term.seat===p.seat))continue
    count++
  }
  return count<2&&!p.tours.some(o=>o.kind==='掛職'&&o.from>=p.inGrade&&o.until<=t)
}
// 履歷與逐案審查共用年資、培訓和輪崗規則。查履歷才列完整缺項，
// 大量名冊篩選在第一個不合格條件就停止，不建立日期文案。
function qualifications(w:OfficeWorld,p:Person,t:number,grade:number,party:boolean,explain:boolean,all?:string[],early=false){
  const rule=currentRules(t)
  if((party||grade>=5)&&!partyReady(p,grade,t)){
    const text=grade>=5?(w.national?'高階任用須有三年黨齡':'試點高階黨務年資未滿三年'):grade>=3?'黨務年資未滿一年':'黨務崗位限黨員'
    if(!all)return text
    all.push(text)
  }
  const need=trainingNeed(p,t,grade)
  if(p.training<need){
    if(!explain)return '培訓'
    const text=(p.education==='中專'?'學歷補修':'任職')+'培訓尚缺 '+(need-p.training)+' 個月'+(w.national?'':'（試點）')
    if(!all)return text
    all.push(text)
  }
  if(p.grade===grade)return ''
  const years=yearsNeeded(w,grade,t)
  if(!early&&t-p.inGrade<years*24){
    if(!explain)return '年資'
    const text='現級年資須滿 '+years+' 年，最早 '+ym(p.inGrade+years*24)
    if(!all)return text
    all.push(text)
  }
  if(grade>=3){
    if(t-p.entered<5*24){
      if(!all)return '工齡未滿五年'
      all.push('工齡未滿五年')
    }
    if(!experienced(w,p,t,rule.townYears*24)){
      if(!all)return '基層經驗不足'
      all.push('基層經驗不足')
    }
    if(needsRotation(w,p,t,grade)){
      const text=p.grade>=5?'還需要同級交流經驗，副廳級以上不再安排新掛職':'還需要同級交流或掛職經驗'
      if(!all)return text
      all.push(text)
    }
  }
  return ''
}
// 實際提名和接班預測共用交流條件，現任地及返鄉另按個別職務查核迴避。
type Exchange={id:number;origin:number;home:number;scope:'local'|'province'|'all'}
function exchangeScope(p:Person,t:number,pressure:number,senior=false):Exchange['scope']{
  if(pressure>=80||p.goal==='返鄉安家'||p.goal==='安穩任滿'&&p.retire-t<6*24)return 'local'
  if(senior&&pressure<55&&p.ambition>=48&&p.goal!=='安穩任滿')return 'all'
  return pressure<45&&(p.goal==='跨省歷練'||p.ambition>=68)?'all':'province'
}
function reaches(scope:Exchange['scope'],origin:number,home:number,place:number){
  return place===origin||place===home||scope==='all'||scope==='province'&&province[place]===province[origin]
}
export function authorizedSigner(w:OfficeWorld,p:Person,t:number){
  if(p.seat===null||p.retire<=t||!mayServe(p,t))return false
  const s=w.seats[p.seat]
  return holder(w,s,false)===p&&(!s.party||mayVote(p,t))&&(s.grade===0||mayLead(p,t))
}
export function recommendation(w:OfficeWorld,by:number):NonNullable<Person['recommend']>{
  const signer=w.people[by]
  if(w.national&&(!signer||!authorizedSigner(w,signer,w.t)))throw Error('推薦人已離任或沒有當期簽署職權。')
  return {by,at:w.t}
}
export function sponsor(w:OfficeWorld,p:Person,t:number,target?:Seat){
  const r=p.recommend
  if(r&&t>=r.at&&t-r.at<48&&r.by!==p.id){
    const by=w.people[r.by]
    if(inLawConflict(w,r.by,p.id)||p.seat!==null&&r.by===w.player&&
      businessExcluded({w},r.by,w.seats[p.seat].place,w.seats[p.seat].field))return null
    if(by?.seat==null||conflicts(w,p.id,by.id)||by.assignment||!mayServe(by,t)||by.grade<=p.grade)return null
    if(w.national){
      const term=by.terms.at(-1)
      // 交接日先換任，再收件。同一席位重返仍屬新任期，舊推薦不能隨職務復活。
      if(!term||term.from>r.at||!authorizedSigner(w,by,t)||target&&businessExcluded({w},by.id,target.place,target.field))return null
    }
    return r.by
  }
  return null
}
// 先看當地上一輪施政結果。優先項跟著職缺保存，補徵或複核不得臨時改題。
export function priority(w:OfficeWorld,s:Seat,h?:Hooks){
  // 部委按職掌考察，不把中央的地區索引當作地方施政成績。
  const needs=isCentral(s.place)?undefined:h?.needs?.(s.place)
  const localNeed=w.national&&!s.agency&&s.grade>=3
  if(needs&&Math.min(needs.budget,needs.work,needs.service,needs.safety,needs.support,
    localNeed?needs.stability??100:100,localNeed?needs.economy??100:100)<40){
    const proposals:[number,string,boolean][]=[
      [needs.budget,'財力整頓',s.field==='財政'],
      [needs.safety,'民生安全',['水利','交通'].includes(s.field)],
      [needs.work,'穩定就業',['工業','商業','農業'].includes(s.field)],
      [needs.service,'公共服務',['文教','民政'].includes(s.field)],
      [needs.support,'班子協調',!!s.party]
    ]
    if(localNeed)proposals.push([needs.stability??100,'穩定',!!s.party],[needs.economy??100,'經濟',['工業','商業','農業'].includes(s.field)])
    const weak=proposals.filter(([v,,own])=>v<40&&(own||s.chief||s.field==='綜合')).sort((a,b)=>a[0]-b[0])[0]
    if(weak)return weak[1]
  }
  const objectives=s.party?['培養幹部','班子協調','異地交流']:s.chief?
    ['主持全局','跨區協調','舊案接續']:['對口實績','舊案接續','專業歷練']
  return objectives[pick(w.seed,s.id,s.opening?.since??w.t,411,objectives.length)]
}

function matches(focus:string,target:string,field:string){
  switch(focus){
    case '財力整頓':return field==='財政'
    case '民生安全':return field==='水利'||field==='交通'
    case '穩定就業':return field==='工業'||field==='農業'||field==='商業'
    case '公共服務':return field==='文教'||field==='民政'
    default:return field===target
  }
}

function assessmentNeed(focus:string,target:string,agency?:string){
  switch(focus){
    case '財力整頓':return '財政'
    case '穩定就業':return '經濟'
    case '公共服務':return '民生'
    case '民生安全':return '危機處置'
    case '班子協調':case '跨區協調':return '組織協調'
  }
  const specific=assessmentOf(focus)
  if(specific)return specific
  if(agency==='planning')return '改革'
  if(agency==='court'||agency==='procuratorate')return '穩定'
  return assessmentOf(target)
}
// 同一原件用一個對口判斷。專項考察查實際任務，例行業務仍按原來的專業分工核對。
function matchesResult(focus:string,target:string,need:AssessmentDimension|undefined,field:string,dimension?:AssessmentDimension|null){
  if(need&&(dimension||field===need||focus===need&&focus!=='培養幹部'||need==='廉政履職'))
    return (dimension??assessmentOf(field))===need
  return matches(focus,target,field)
}

function reservedForDevelopment(w:OfficeWorld,p:Person,t:number){
  const r=p.reserve
  return r&&r.at<=t&&t-r.at<24&&r.grade===p.grade&&p.seat!==null&&r.place===w.seats[p.seat].place
}

// 開局前史未設定難度，沿用既有名冊生成口徑。四檔正式生涯及無玩家推演
// 都按同一套職缺比較本級工作，不因是否有玩家而改變競爭規則。
const assessedPost=(w:OfficeWorld,grade:number)=>w.national&&w.difficulty!==undefined&&grade>=3

// 一次只可用一種例外。用本級起任日查上次提拔，不拿中途平調洗掉批件。
function exceptionalRecord(p:Person,at:number,leap:boolean){
  const rule=config.national.exception
  const required=leap?rule.leap:rule
  if(p.merit<required.merit||p.integrity<required.integrity||p.trust<required.trust||
    p.inGrade>at-24||at-p.terms.at(-1)!.from<24||p.terms.some(term=>term.from===p.inGrade&&term.exception))return false
  let first:number|undefined,distinct=false
  for(const [date,,success,lead,,handledAt=date] of p.results??[]){
    if(date<=at-72||handledAt<p.inGrade||date>at)continue
    if(!success)return false
    if(!lead)continue
    if(first===undefined)first=date
    else if(date!==first&&(yearAt(at)<rule.tighten||yearAt(date)!==yearAt(first)))distinct=true
  }
  return distinct
}
export function mayReportEarly(w:OfficeWorld,p:Person,grade:number,at:number){
  const rule=config.national.exception
  if(!w.national||grade<rule.first||grade>rule.last||grade!==p.grade+1||yearAt(at)<rule.from)return false
  const due=p.inGrade+yearsNeeded(w,grade,at+2)*24
  return at+2>=due-rule.earlyMonths*2&&at+2<due&&exceptionalRecord(p,at,false)
}
function leapRange(w:OfficeWorld,grade:number,at:number){
  const rule=config.national.exception
  return assessedPost(w,grade)&&grade>=rule.first&&grade<=rule.leap.last&&yearAt(at)>=rule.leap.from
}
function sustainedVacancy(w:OfficeWorld,s:Seat,at:number){
  return leapRange(w,s.grade,at)&&s.opening!==undefined&&s.opening.since+config.national.exception.leap.vacantMonths*2<=at
}
function leapRecord(w:OfficeWorld,p:Person,at:number){
  return p.seat!==null&&at+2>=p.inGrade+yearsNeeded(w,p.grade+1,at+2)*24&&exceptionalRecord(p,at,true)
}
function exceptionRoute(w:OfficeWorld,p:Person,s:Seat,at:number){
  if(p.grade+2===s.grade&&sustainedVacancy(w,s,at)&&leapRecord(w,p,at))return 'leap'
  if(mayReportEarly(w,p,s.grade,at))return 'early'
}
// 查閱已知職缺時，只能知道是否有條件報請審批，不能預先取得批件或看到內部人選。
export function mayRequestEarly(w:OfficeWorld,p:Person,s:Seat,at:number){
  const route=exceptionRoute(w,p,s,at)
  return !!s.opening&&!s.opening.contest&&s.opening.since<=at&&s.person===null&&
    roomToServe(w,p,s.grade,at+2)&&!!route&&!rejection(w,p.id,s.id,at+2,false,route)&&!transferBlock(w,p,s,at+2)
}
// 批准人必須是有權簽核的實任幹部，推薦、代理和本人的表態均不能代替審批。
function earlyApproval(w:OfficeWorld,p:Person,s:Seat,at:number,start:number,by?:number):Candidate['exception']{
  const route=exceptionRoute(w,p,s,at)
  if(!route||!s.opening||s.opening.since>at||s.person!==null||p.seat===null||
    rejection(w,p.id,s.id,start,false,route))return
  const place=s.grade>=5||provincial(s.place)?regionId('central'):province[s.place]
  for(const post of index(w).byPlaceGrade[place][s.grade===7?8:7]){
    if(!post.party||post.field!=='組織'||by!==undefined&&post.person!==by)continue
    const approver=holder(w,post,false)
    // 原核准、當期複核和預定交接分開查。到任前復權不能補正先前的無權簽署。
    if(!approver||approver.id===p.id||approver.id===sponsor(w,p,at)||approver.seat!==post.id||
      approver.terms.at(-1)!.from>at||[at,w.t,start].some(day=>!authorizedSigner(w,approver,day)||!mayLead(approver,day))||
      conflicts(w,approver.id,p.id)||inLawConflict(w,approver.id,p.id)||
      businessExcluded({w},approver.id,s.place,s.field))continue
    const leap=route==='leap'?{from:p.seat,to:s.id,since:s.opening.since}:undefined
    const reason=(yearAt(at)>=config.national.exception.tighten?'跨年度主持要務達標':'兩度主持要務達標')+
      (leap?'，本職久缺':'')+'，經'+(isCentral(place)?'中央組織部':'省級組織部門')+
      (leap?'核准越級考察，越過'+gradeName(p.grade+1,at):'核准破格考察一級')
    return {at,by:approver.id,reason,...leap&&{leap}}
  }
}
function improvement(w:OfficeWorld,p:Person,t:number){
  const f=p.feedback
  if(!f||f.grade!==p.grade||t-f.at>=48||f.at>t)return true
  if(p.terms.at(-1)!.from>f.at||p.tours.some(x=>x.until>f.at&&x.until<=t))return true
  if(f.priority==='培養幹部'&&p.links.some(([at,k])=>k==='推薦'&&at>f.at&&at<=t))return true
  const need=w.national?assessmentNeed(f.priority,f.field,f.agency):undefined
  return p.results?.some(([at,field,success,lead,d])=>success&&at>f.at&&at<=t&&(lead||matchesResult(f.priority,f.field,need,field,d)))??false
}

function advice(p:Person,focus:string){
  if(!p.grade)return '先累積對口的達標卷宗，或爭取交流並按期回任。'
  switch(focus){
    case '跨區協調':case '異地交流':return p.grade>=5?'可爭取異地平調，累積交流經驗。':'可爭取異地掛職或平調，回任後再評。'
    case '培養幹部':return '可推薦符合條件的後輩，或以新的主持成果再爭取。'
    case '主持全局':case '班子協調':return '可爭取主持任期議題，完成後再評。'
    default:return '可補上對口的達標卷宗，或以新的主持成果再爭取。'
  }
}

export function recordSetback(w:OfficeWorld,p:Person,s:Seat,focus:string){
  p.setbacks++
  p.feedback={at:w.t,grade:p.grade,priority:focus,field:s.field,...w.national&&s.agency&&{agency:s.agency}}
  return '兩年內再爭取同類職缺時，組織會留意新材料。'+advice(p,focus)
}

function hasGradeResult(p:Person,t:number){
  return p.results?.some(([at,,ok,,,handledAt=at])=>ok&&handledAt>=p.inGrade&&at>t-72&&at<=t)
}
// 只擴大組織主動調卷的範圍。任職條件、評議和可否調任仍在每一缺逐項審查。
export function developmentRoute(w:OfficeWorld,p:Person,t:number){
  if(!w.national||!assisted(w.difficulty)||p.id!==w.player||p.seat===null||p.grade>=8||
    p.assignment||p.handover!==undefined||p.holdUntil>t+2||p.retire<=t+2||p.trust<45||p.integrity<45||
    !mayHold(p,t)||!authorizedSigner(w,p,t)||w.resignation?.person===p.id)return
  const relaxed=w.difficulty==='寬鬆'
  let first=Infinity,last=-Infinity,led=false,successes=0
  for(const [at,,ok,lead,,handled=at] of p.results??[]){
    if(at<=t-72||at>t||handled<p.inGrade)continue
    successes+=ok?1:-1
    if(!ok)continue
    first=Math.min(first,at)
    last=Math.max(last,at)
    led||=lead
  }
  const backed=reservedForDevelopment(w,p,t)||sponsor(w,p,t)!==null
  if(successes<1||p.grade>=2&&!led&&!backed||last-first<(relaxed?24:12)&&!backed||
    p.merit<(relaxed?65:55)&&!backed)return
  const here=w.seats[p.seat]
  return w.preference==='爭取黨務'?'黨務':w.preference==='爭取交流'||needsRotation(w,p,t+2)?'交流歷練':
    here.chief&&led?'地方主政':isCentral(here.place)?'中央專業':backed?'組織推薦':'對口業務'
}
export function developmentTransfer(w:OfficeWorld,p:Person,s:Seat,t:number){
  if(!w.national||!w.difficulty||p.grade!==s.grade||p.seat===null||p.grade>=8||p.seat===s.id)return false
  const firstRotation=p.id!==w.player&&yearAt(t)>=2015&&s.grade>=2&&
    !p.terms.some(a=>a.from>=p.inGrade&&a.seat!==p.seat&&w.seats[a.seat].grade===p.grade)
  return firstRotation||needsRotation(w,p,t+2)||!!reservedForDevelopment(w,p,t)||!!developmentRoute(w,p,t)
}
export function careerGuidance(w:OfficeWorld,p:Person,t:number){
  const grade=p.grade+1,hints:{label:string;value:string}[]=[]
  if(p.seat===null&&p.awaitingPost?.secondLine&&p.retire>t)return {goal:'退居二線，按期辦理退休',need:0,hints}
  if(p.seat===null&&p.awaitingPost&&p.retire>t)return {goal:'已卸任，另查同級實缺及到齡日',need:0,hints}
  if(p.seat===null||p.retire<=t)return {goal:'已到齡交接',need:0,hints}
  if(!index(w).byGrade[grade]?.length)return {goal:w.national?'已達正省部級，仍可參與同級交流。':'已達地方試點開放的最高層級。',need:0,hints}
  const note=w.guidance
  if(p.id===w.player&&note&&note.seat===p.seat&&note.from===p.terms.at(-1)!.from&&t>=note.at&&t-note.at<24)
    hints.push({label:'組織談話',value:ym(note.at)+' · '+note.text})
  if(p.terms.at(-1)?.development)hints.push({label:'培養交流',value:'同級年資與已等候的提拔時間接續計算。再次平調仍須核對本任任期。'})
  const party=w.preference==='爭取黨務'
  const missing:string[]=[]
  qualifications(w,p,t,grade,party,true,missing)
  if(p.holdUntil>t)missing.push('現職須留任至 '+ym(p.holdUntil))
  if(!mayHold(p,t))missing.push('考察暫停')
  if(p.assignment&&p.assignment.until>t)missing.push('交流至 '+ym(p.assignment.until)+'，回任後再審')
  const goal='下一級 '+gradeName(grade,t)+(party?'（黨務）':'')+' · '+(missing.join('，')||'基本條件已具備，仍須有缺額並通過考察。')
  const limits:string[]=[]
  if(currentRules(t).rotation&&index(w).byGrade[grade].some(s=>s.chief&&s.place===p.home))limits.push('成長地的縣級主官須迴避')
  if(w.spouse!==undefined)limits.push('與配偶職務衝突的席位須迴避')
  if(limits.length)hints.push({label:'個別職缺',value:limits.join('，')+'。另查各席位條件。'})
  const early=config.national.exception
  const lastException=w.national&&p.terms.find(term=>term.from===p.inGrade&&term.exception)?.exception
  if(lastException)hints.push({label:'上次破格',value:'平調仍保留上次批件。這次須正常提拔，按本級實任年資審查。'+(lastException.leap?'無須追補被越過的職級。':'')})
  if(!lastException&&w.national&&grade>=early.first&&grade<=early.last&&yearAt(t)>=early.from&&
    missing.some(item=>item.includes('現級年資'))){
    const reason=yearAt(t)>=early.tighten?'本級近三年內跨年度主持要務達標':'本級近三年內兩度主持要務達標'
    hints.push({label:'破格考察',value:reason+'，且本級表現突出、操守良好，可由上級組織部門審批，最多提前一年提拔一級。其餘資格照查，不能連續破格。'})
  }
  if(!lastException&&leapRange(w,grade+1,t)&&leapRecord(w,p,t)){
    const target=grade+1,requirements:string[]=[]
    qualifications(w,p,t,target,party,true,requirements,true)
    hints.push({label:'越級考察',value:gradeName(target,t)+'久缺時，組織可按本級主持實績報請越級考察。'+
      (requirements.length?'尚須補足條件，'+requirements.join('，')+'。':'須逐缺複核、上級核准並通過任用程序。')})
  }
  const recent=p.results?.some(([at,,ok,lead])=>ok&&lead&&at>t-72&&at<=t)
  const signal=reservedForDevelopment(w,p,t)?'年度比較中表現受到肯定，後續仍按具體缺額考察。':
    p.grade===0?'先把調研報告和經手卷宗做好，核驗達標後可作為考察材料。':
    recent?'近三年有主持達標紀錄，可留意重視這類經驗的職缺。':'近三年缺少主持達標紀錄。可接下任期議題，留意驗收與交接。'
  hints.push({label:'培養動向',value:signal})
  if(assessedPost(w,grade)&&!hasGradeResult(p,t))
    hints.push({label:'本級考察',value:'近三年尚無本級經手且驗收達標的工作。前一級的成果仍留在履歷。跨省擴查仍看任職淵源、對口經歷和推薦。可爭取具體職缺，接手要務並完成驗收。'})
  if(assessedPost(w,grade))hints.push({label:'單人提名',value:grade>=5?
    '如只有一人可提拔，通常要有相隔至少一年的本級成果，並有主持或對口經驗。具名推薦或列入後備時，兼有主持和對口成果也可送審。':
    '如只有一人可提拔，通常要有相隔至少半年的本級成果。有具名推薦或列入後備時，可憑本級的主持或對口成果送審。'})
  if(assessedPost(w,grade)&&grade>=5)hints.push({label:'任用比較',
    value:'考察近兩個職級的歷練。本級近三年主持達標及符合職缺的成果可分開舉證。'+
      (grade>=7?'省部級還會比較相隔一年以上的成果，留意跨地履歷和原單位接替。':'兩項兼具較有利，仍須和其他合格人選比較。')})
  if(p.feedback&&!improvement(w,p,t))hints.push({label:'考察回饋',value:'上次重視「'+p.feedback.priority+'」。'+ym(p.feedback.at+48)+' 前再議同類職缺，仍須看新材料。'+advice(p,p.feedback.priority)})
  return {goal,need:trainingNeed(p,t,grade),hints}
}

// 每年按實際任職地、級別分組。只在本年選拔少數人列入培養，與任用資格分開。
// 家庭負擔、本人目標和參與意願影響其他幹部的投入。玩家則按自己的日程累積。
export function develop(w:OfficeWorld,t:number,h:Hooks){
  const groups=new Map<number,{person:Person;value:number}[]>()
  for(const s of w.seats){
    if(s.person===null||s.grade>=(w.national?8:6))continue
    const p=w.people[s.person]
    if(!roomToServe(w,p,p.grade+1,t)||p.assignment||!mayHold(p,t)||w.national&&!authorizedSigner(w,p,t))continue
    const last=p.results?.at(-1)
    if(p.id!==w.player){
      const drive=p.ambition+(p.goal==='專業深耕'||p.goal==='爭取主政'?16:0)
        -(p.goal==='安穩任滿'?25:0)-h.family(p.id)/2+(w.difficulty==='寫實'?18:assisted(w.difficulty)?-20:0)
      if(pick(w.seed,p.id,t,513,100)<drive){
        if(p.training<trainingNeed(p,t,s.grade+1)||p.training<12)p.training+=1
        if(last?.[0]===t&&last[2]){
          if(p.skill<86||pick(w.seed,p.id,t,514,4)===0)p.skill=clamp(p.skill+1)
          if(last[3]&&p.trust<85)p.trust++
        }
      }
    }
    if(t-p.inGrade<24)continue
    let record=0
    for(const [at,,ok,lead] of p.results??[])if(at>t-72&&at<=t)record+=ok?lead?3:1:-3
    const value=p.merit*.34+p.skill*.20+p.trust*.24+p.integrity*.12+Math.min(8,p.training/2)
      +Math.max(-8,Math.min(9,record))+Math.min(4,(t-p.inGrade)/24)
    // 代表性地市有些級別僅一席。處級以上後備放到同省、同級比較，
    // 不讓唯一一位具資格的在任者僅因當地沒有同級同僚就自動列入。
    const key=(assessedPost(w,s.grade+1)?province[s.place]:s.place)*10+s.grade
    const group=groups.get(key)??[]
    group.push({person:p,value})
    groups.set(key,group)
  }
  for(const group of groups.values()){
    group.sort((a,b)=>b.value-a.value||a.person.id-b.person.id)
    for(const {person:p,value} of group.slice(0,Math.ceil(group.length/5))){
      if(value<65)break
      if(assessedPost(w,p.grade+1)&&!hasGradeResult(p,t))continue
      p.reserve={at:t,grade:p.grade,place:w.seats[p.seat!].place}
    }
  }
}

// 對口分工、過去主持及跨地履歷由所有候選者按同一標準比較。十年內的代表作
// 可支持提名，只有三年內的原卷才可在補件時查核。
export function dossier(w:OfficeWorld,p:Person,s:Seat,t:number,focus:string){
  const current=w.seats[p.seat!]
  const need=w.national?assessmentNeed(focus,s.field,s.agency):undefined
  let file=0,leading=0,failed=0,relevant=0,specific=false
  let ledHere=false,matchedHere=false,earliest=Infinity,latest=-Infinity
  for(const [at,field,success,lead,dimension,handledAt=at] of p.results??[]){
    if(at<=t-72||at>t)continue
    if(!success){failed++;continue}
    if(lead)leading++
    if(need&&(dimension??field)===need)specific=true
    const applies=matchesResult(focus,s.field,need,field,dimension)
    if(handledAt>=p.inGrade){
      ledHere||=lead
      matchedHere||=applies
      earliest=Math.min(earliest,at)
      latest=Math.max(latest,at)
    }
    if(applies)relevant++
    file+=1+(applies?1:0)+(lead?1:0)
  }
  let past=0
  for(const [at,field,dimension] of p.achievements??[])if(at>t-240&&at<=t-72)
    past+=matchesResult(focus,s.field,need,field,dimension)?2:1
  const different=p.tours.some(a=>a.until<=t&&(a.place!==current.place||isCentral(a.place)&&!sameAgency(w.seats[a.seat],current)))||p.terms.some(a=>
    !sameOffice(w.seats[a.seat],current))
  const led=leading>0||current.chief||p.terms.some(a=>w.seats[a.seat].chief)
  const managed=focus==='班子協調'&&(!!current.party||p.terms.some(a=>w.seats[a.seat].party))
  const trained=focus==='培養幹部'&&p.links.some(([at,kind])=>kind==='推薦'&&at>=t-72&&at<=t)
  const skillMatch=matches(focus,s.field,p.field)||matches(focus,s.field,current.field)
  const ability=focus==='主持全局'?led:focus==='培養幹部'?trained||specific:focus==='班子協調'?managed||specific:
    need===focus?relevant>0:
    focus==='專業歷練'?p.skill>=75&&skillMatch:focus==='舊案接續'?!!file&&!failed:
    focus==='異地交流'||focus==='跨區協調'?different:relevant>0||skillMatch
  // 前一級代表作仍留在履歷。當級的對口工作和主持經歷分查，廳局以上兼看兩者，
  // 省部級另看成果是否跨年持續。僅影響比較，不改任職年資、資格和破格審批。
  const ready=s.grade>=5?ledHere&&matchedHere:ledHere||matchedHere
  const currentProof=earliest===Infinity?0:ready&&(s.grade<7||latest-earliest>=24)?2:1
  const gap=assessedPost(w,s.grade)&&p.grade<s.grade?
    (2-currentProof)*(s.grade>=7?8:s.grade>=5?5:3):0
  // 轉入處級以上時，考察近兩個職級累積的實任經歷。頻繁更換席位不會重新起算。
  // 年資只是比較項。任用仍須核對當時資格、實績、推薦與決議。
  let continuity=0
  if(assessedPost(w,s.grade)&&p.grade<s.grade){
    let prior=0
    // 越級後仍比較前一個實任職級，不把越過的一級記成零年經歷。
    const previous=p.grade-(p.terms.some(term=>term.from===p.inGrade&&term.exception?.leap)?2:1)
    for(const term of p.terms){
      if(w.seats[term.seat].grade===previous)prior+=Math.max(0,(term.to??t)-term.from)
    }
    const scope=s.grade>=7?6:s.grade>=5?5:4
    const span=scope*24
    // 前級經歷與本級使用同一比較期。當級須有已核實的工作才能計足，單靠等待不替代成果。
    const current=earliest===Infinity?0:Math.min(span,t-p.inGrade)
    const depth=(Math.min(span,prior)+current)/(2*span)
    const weight=s.grade>=7?26:s.grade>=5?18:12
    continuity=weight*(depth-.75)
    if(!ledHere&&!matchedHere)continuity-=3
  }
  const selection=continuity+(ability?5:0)+Math.min(4,relevant*2)+Math.min(3,leading*1.5)+Math.min(3,past)-gap
    +Math.min(2,file/2)-Math.min(4,failed*2)+(reservedForDevelopment(w,p,t)?4:0)
    -(!improvement(w,p,t)&&(p.feedback!.priority===focus||p.feedback!.field===s.field)?6:0)
  return {file,failed,led,different,ability,selection,ledHere,matchedHere,span:earliest===Infinity?0:latest-earliest}
}

// 同一批履歷，地方主政、省直協調與部委工作各有不同用處。對高階人選另查
// 原單位是否有人可接班，不替原職預定人選，更不在組織決定前交接。
function leadershipFit(w:OfficeWorld,p:Person,s:Seat,t:number){
  let central=false,provinceWork=false,localLead=false,knowsArea=false
  for(const term of p.terms){
    if((term.to??t)-term.from<24)continue
    const r=w.seats[term.seat]
    if(isCentral(r.place))central=true
    else{
      if(provincial(r.place))provinceWork=true
      if(r.chief&&!provincial(r.place))localLead=true
      if(province[r.place]===province[s.place])knowsArea=true
    }
  }
  const national=isCentral(s.place)
  const exchange=central&&(provinceWork||localLead)
  const experience=national?central||localLead:provincial(s.place)?provinceWork||localLead:localLead
  const score=(experience?2:0)+(knowsArea?1:0)+(exchange?2:0)
  if(s.grade<5)return score/2
  const old=w.seats[p.seat!]
  const successors=index(w).byPlaceGrade[old.place][old.grade-1]??[]
  const next=successors.some(post=>{
    if(post.person===null||!sameAgency(post,old))return false
    const junior=w.people[post.person]
    return junior.retire>t+26&&!junior.assignment&&!rejection(w,junior.id,old.id,t+2)
  })
  const plan=w.renewals?.[p.id]
  const transition=plan?.seat===old.id&&plan.at>=p.terms.at(-1)!.from&&plan.at<=t&&plan.next>=t&&plan.next<=t+12
  return score+(next?1:-1)*(transition?2:1)
}

// 考察分數不能跳過資格。分數只供組織比較，傳給當事人的評語不洩露對手私事。
export function evaluate(w:OfficeWorld,p:Person,s:Seat,t:number,focus=s.opening?.priority??priority(w,s)):Candidate{
  const old=w.seats[p.seat!]
  const same=p.field===s.field,known=old.place===s.place&&sameAgency(old,s)
  const endorsed=sponsor(w,p,t,s)
  const merit=p.merit*.25
  const fit=Math.min(100,34+Math.min(20,(t-p.inGrade)/8)+(same?24:0)+(known?14:0)+Math.min(10,(t-p.entered)/24))*.20
  const trust=p.trust*.15
  const skill=p.skill*.15
  const team=(50+p.trust*.2+(known?18:0)+(endorsed===null?0:10))*.10
  const integrity=p.integrity*.10
  const growth=(Math.min(50,(p.retire-t)/12)+p.ambition/2)*.05
  const record=dossier(w,p,s,t,focus)
  // 起步看業務，處級以上逐步加重職缺所需的經驗。通用能力不再單獨決定初排。
  const weight=s.grade>=5?1:s.grade>=3?.72:.32
  const general=merit+fit+trust+skill+team+integrity+growth
  const aim=p.id===w.player&&fitsAim(w,s,t)
  const career=w.national&&s.grade>=3?leadershipFit(w,p,s,t):0
  const status=w.national&&s.grade>=6?centralOffice(p,t):undefined
  const standing=status?status.role==='中央委員'?3:1:0
  // 組織已調卷且本人願意爭取時，對本級有據可查的成果給予額外採認。
  // 達標時間從本級實任起算，平調不清零。調卷不減免資格、回避或單人提名條件。
  const developed=p.id===w.player&&s.grade===p.grade+1&&w.preference==='主動爭取'&&
    (record.ledHere||record.matchedHere)&&developmentRoute(w,p,t)
  const evidence=developed?2+Number(record.ledHere)*2+Number(record.matchedHere)+
    Math.min(3,Math.floor(record.span/12))+Math.min(3,Math.floor((t-p.inGrade)/36)):0
  const recognition=w.difficulty==='暢玩'?evidence:Math.floor(evidence/2)
  const score=Math.round((general*(1-weight*.18)+weight*record.selection+career+standing+recognition+(aim?2:0))*100)
  const reason=record.ability?'具備「'+focus+'」所需經歷':endorsed!==null?'獲原單位具名推薦':p.merit>=80?'前任工作實績突出':
    same?'具備'+s.field+'方面的業務經歷':known?'熟悉當地業務與班子':p.skill>75?'專業能力較強':'有可銜接的任職經驗'
  return {id:p.id,score,sponsor:endorsed,reason:aim?'已向組織表達任職意願，'+reason:reason}
}

// 團聚申請只把本人或配偶列入指定地的同級平調名冊。沒有額外評分，
// 不得略過三年現職、留任、迴避、雙重提名限制或跨地暫緩的約定。
export function reunionWait(w:OfficeWorld,p:Person,place:number,t=w.t){
  if(p.seat===null)return '已離崗'
  if(w.seats[p.seat].place===place)return '已在當地任職'
  if(p.id===w.player){
    const wait=destinationWait(w,place,t)||offerWait(w,p.grade,t)
    if(wait)return wait
    if(w.offer||w.pendingTour)return '正處理另一份徵詢'
  }
  const ready=Math.max(tenureDue(p,p.grade),p.holdUntil,p.assignment?.until??t)
  if(p.retire<=Math.max(t,ready)+26)return '交接後距退休不足一年'
  if(ready>t)return '現職滿三年並可調動在 '+ym(ready)
  return ''
}
export function tenureDue(p:Person,grade:number){
  const term=p.terms.at(-1)!
  // 培養性平調的前一任已完成任期初查。新職交接後次期可再考察提拔，平調仍查三年。
  return term.from+(p.grade===grade?72:term.development?1:24)
}
// 登記與名冊共用實任期限及平調範圍。科員僅辦異地平調，領導職可在本地轉換分工。
function nominationBlock(w:OfficeWorld,p:Person,s:Seat,t:number,explain=false){
  if(!s.grade)return reunionWait(w,p,s.place,t)
  if(p.id===w.player){
    const wait=offerWait(w,s.grade,t)
    if(wait)return wait
  }
  const old=w.seats[p.seat!]
  if(old.grade===s.grade&&old.place===s.place&&sameAgency(old,s)&&old.field===s.field&&!!old.party===!!s.party)
    return '同一機關、同一分工的同級職缺不辦平調'
  if(!roomToServe(w,p,s.grade,t+2))return '交接後距退休不足一年'
  const due=tenureDue(p,s.grade)
  if(due>t)return explain?'現職任期須至 '+ym(due)+' 方可提名':'任期'
  return ''
}
// 只按本人可知的條件預覽，尚未出具的考察意見與內部立案資料均留在正式複核。
export function postOpportunity(w:OfficeWorld,p:Person,s:Seat,until:number){
  const o=s.opening!
  const free=Math.max(w.t+1,(o.placement?.until??w.t)+1)
  const next=Math.max(o.next,free)
  // 科員季度報到當期仍會先審已登記的平調。
  const last=s.grade?until-1:Math.min(until-1,Math.ceil(Math.max(free,w.suspendHiringUntil??free)/6)*6)
  if(next>last)return {blocked:'本次登記期限內無提名安排'}
  const at=Math.min(last,Math.max(next,offerDate(w,s.grade),tenureDue(p,s.grade),p.assignment?.until??next,p.holdUntil-(s.grade?2:0)))
  const block=nominationBlock(w,p,s,at,true)
  if(block)return {blocked:block}
  if(p.assignment&&at<p.assignment.until)return {blocked:'本次登記期限內無法接受徵詢'}
  const reason=eligibility(w,p.id,s.id,at+2)
  const early=!!reason&&mayRequestEarly(w,p,s,at)
  return {early,blocked:early?undefined:reason}
}
function reunionCandidates(w:OfficeWorld,s:Seat,reserved:Set<number>,h:Hooks){
  const r=w.reunion,t=w.t
  if(!r||r.until<=t||r.place!==s.place||s.opening?.viaExchange||w.spouse===undefined||w.player===null)return []
  const applicants=r.who==='雙方'?[w.player,w.spouse]:[r.who==='本人'?w.player:w.spouse]
  return applicants.filter(id=>{
    const p=w.people[id]
    return p.grade===s.grade&&!reserved.has(id)&&!reunionWait(w,p,s.place)&&!rejection(w,id,s.id,t+2)&&!transferBlock(w,p,s,t+2,h)
  })
}

// 同期各缺共用初篩，保留原順序及抽樣起點。只跳過整期都不可能到任者。
// 當期新調入或新報到者仍在留任期。資格、意願與重複提名逐職複核。
function screened(w:OfficeWorld,pool:Seat[],grade:number,t:number,cache:Map<number,number[]>){
  const key=grade*2+Number(pool[0].grade===grade)
  let rows=cache.get(key)
  if(rows)return rows
  rows=[]
  const start=t+2
  for(let i=0;i<pool.length;i++){
    const id=pool[i].person
    if(id===null)continue
    const p=w.people[id]
    if(!roomToServe(w,p,grade,start)||p.holdUntil>start||tenureDue(p,grade)>t)continue
    const missing=qualifications(w,p,start,grade,false,false)
    if(!missing||missing==='年資'&&mayReportEarly(w,p,grade,t))rows.push(i)
  }
  cache.set(key,rows)
  return rows
}
// 屆前半年把本屆久任者另列同級交流名冊。逐席再查意願、資格及交接時間。
// 與一般初篩共用當期暫存，負鍵只記入列時的原席，不複製人物或預先拿走實缺。
function rotations(w:OfficeWorld,grade:number,t:number,cache?:Map<number,number[]>){
  const rows=cache?.get(-grade)
  if(rows)return rows
  const posts:number[]=[]
  for(const post of index(w).byGrade[grade]){
    if(post.person!==null&&rotationPlan(w,w.people[post.person],t))posts.push(post.id)
  }
  cache?.set(-grade,posts)
  return posts
}
// 僅久缺擴查時查兩級以下的實任者。當期共用主持紀錄初篩，逐缺再查其餘資格與批准人。
function leapPool(w:OfficeWorld,grade:number,t:number,cache?:Map<number,number[]>){
  const key=32+grade,prior=cache?.get(key)
  if(prior)return prior
  const seats:number[]=[]
  for(const old of index(w).byGrade[grade-2]){
    if(old.person===null)continue
    const p=w.people[old.person]
    if(p.holdUntil<=t+2&&roomToServe(w,p,grade,t+2)&&leapRecord(w,p,t))seats.push(old.id)
  }
  cache?.set(key,seats)
  return seats
}
// 只問足以改變第三名歸屬的相近人選。入圍時的意見不寫回初評分，議決日核實當期支持一次。
function compareNominees(w:OfficeWorld,s:Seat,rows:Candidate[],h:Hooks){
  rows.sort((a,b)=>b.score-a.score||a.id-b.id)
  if(!w.national||s.grade<3||rows.length<=3||!h.support||rows[2].score-rows[3].score>600)return
  const cutoff=rows[2].score,excluded=rows.map(r=>r.id)
  const first=rows.findIndex(r=>r.score<=cutoff+600)
  let end=3
  while(end<rows.length&&rows[end].score>=cutoff-600)end++
  const ratings=rows.slice(first,end).map(row=>({
    row,score:row.score+100*Math.max(-3,Math.min(3,h.support!(row.id,s.id,excluded)))
  }))
  ratings.sort((a,b)=>b.score-a.score||a.row.id-b.row.id)
  rows.splice(first,ratings.length,...ratings.map(r=>r.row))
}

// 跨省初報先看任職關係與推薦來源。另行擴查時核對本級成果、主持和持續性。
// 取得徵詢不代表當選，跨省本身不加考察分。
function externalBasis(w:OfficeWorld,p:Person,s:Seat,t:number,focus:string,broad:boolean){
  const area=province[s.place]
  // 有工作聯繫的地區可按既有履歷發起考察。其他地區須有對口原件或組織推薦。
  const source=sponsor(w,p,t,s)
  if(province[p.home]===area)return true
  const backer=source===null?undefined:w.people[source]
  const connected=backer&&backer.seat!==null&&(isCentral(w.seats[backer.seat].place)||province[w.seats[backer.seat].place]===area)
  if(connected)return true
  if(p.terms.some(q=>q.to!==undefined&&q.to<=t&&q.to-q.from>=24&&province[w.seats[q.seat].place]===area)||
    p.tours.some(q=>q.until<=t&&province[q.place]===area))return true
  const need=assessmentNeed(focus,s.field,s.agency)
  const reserve=reservedForDevelopment(w,p,t)
  // 中央沒有正科席，地方的紀檢監察多為兼任分工。副處久缺一年仍無法接補，
  // 擴查有組織協調或財政工作原件的地方幹部。只拓寬徵詢，不替換考題或授予辦案權。
  const shortage=broad&&s.grade===3&&(s.agency==='discipline'||s.agency==='supervision')&&
    s.opening!==undefined&&t-s.opening.since>=24
  let first=Infinity,last=-Infinity,relevant=false,led=false,related=false
  for(const [at,field,ok,lead,dimension,handledAt=at] of p.results??[]){
    if(!ok||handledAt<p.inGrade||at<=t-72||at>t)continue
    first=Math.min(first,at);last=Math.max(last,at)
    led||=lead
    relevant||=matchesResult(focus,s.field,need,field,dimension)
    if(shortage){
      const subject=dimension??assessmentOf(field)
      related||=subject==='組織協調'||subject==='財政'
    }
  }
  // 擴查會多看工作相近的人，仍要有本級經手紀錄。省部級首輪另看跨年的對口表現。
  if(first===Infinity)return false
  if(related&&led&&last-first>=24)return true
  const endorsed=reserve||!!backer
  if(s.grade<5)return relevant&&led&&(endorsed||broad&&last-first>=24)
  if(s.grade<7)return relevant&&led&&(endorsed&&last-first>=12||broad&&last-first>=24)
  return led&&relevant&&last-first>=24
}
// 先由所在地推薦，再從同省及跨省交流名冊補入。其他地區也能爭取該缺。
// 每個職位的候選人獨立判定，正式生效前再核一次當時的任職資格。
export function nominees(w:OfficeWorld,s:Seat,t:number,h:Hooks,reserved:Set<number>,alternates?:Candidate[],cache?:Map<number,number[]>){
  const family=w.reunion?reunionCandidates(w,s,reserved,h):undefined
  const applicant=w.player===null?undefined:w.people[w.player]
  // 科員也能異地平調。本人選擇爭取交流時，接收地先查對口實缺，騰出的原職留待正常增補。
  const request=requestedOffice(w),requested=request?.place
  const aimed=!!applicant&&fitsAim(w,s,t)
  const directed=aimed||!!request&&sameOffice(request,s)
  const lateral=s.grade===0&&w.national&&(w.preference==='爭取交流'||aimed)&&applicant?.grade===0&&
    (aimed||(requested===undefined?applicant.field===s.field:s.place===requested))&&!s.opening?.viaExchange&&
    !reserved.has(applicant.id)&&!family?.includes(applicant.id)&&!nominationBlock(w,applicant,s,t)&&
    !rejection(w,applicant.id,s.id,t+2)&&!transferBlock(w,applicant,s,t+2,h)
  if(s.grade===0&&!family?.length&&!lateral)return []
  const ix=index(w)
  const interested:Candidate[]=[]
  const start=t+2
  const focus=s.opening?.priority??priority(w,s,h)
  if(s.opening)s.opening.priority=focus
  for(const id of family??[]){
    const row=evaluate(w,w.people[id],s,t,focus)
    row.reason='申請夫妻團聚平調，'+row.reason
    interested.push(row)
  }
  if(lateral&&applicant){
    const row=evaluate(w,applicant,s,t,focus)
    row.reason='爭取異地平調，'+row.reason
    interested.push(row)
    // 另看有意調入的現任科員，復用正常的跨區意願與資格。相同職缺只排一份名冊。
    const pool=ix.byGrade[0],offset=pick(w.seed,s.id,t,901,pool.length)
    for(let i=0;i<pool.length&&interested.length<3;i++){
      const source=pool[(i+offset)%pool.length],id=source.person
      if(id===null||id===w.player||id===w.spouse||reserved.has(id)||source.place===s.place||source.field!==s.field)continue
      const other=w.people[id]
      if(other.goal!=='跨省歷練'&&other.home!==s.place||
        !reaches(exchangeScope(other,t,h.family(id)),source.place,other.home,s.place)||
        reunionWait(w,other,s.place)||rejection(w,id,s.id,start)||transferBlock(w,other,s,start,h))continue
      interested.push(evaluate(w,other,s,t,focus))
    }
  }
  if(s.grade===0)return interested.sort((a,b)=>b.score-a.score||a.id-b.id).slice(0,3)
  const openToPlayer=!offerWait(w,s.grade,t)&&!w.offer&&!w.pendingTour
  const route=openToPlayer&&applicant&&s.grade>=applicant.grade&&s.grade<=applicant.grade+1?
    developmentRoute(w,applicant,t):undefined
  const solicited=!!route&&applicant&&s.grade===applicant.grade+1
  const exchangeNeeded=!!route&&applicant&&s.grade===applicant.grade&&needsRotation(w,applicant,start)
  // 省部級自初選就跨省比較。廳級兩個月未補再擴查，久懸時可另詢同級人選。
  // 同級調任留下的原職仍須接補，不能把同一缺額在各地反覆轉手。
  const senior=!!w.national&&s.grade>=5
  const delay=s.opening?t-s.opening.since:0
  const assessed=assessedPost(w,s.grade)
  const allowTransfer=!s.opening?.viaExchange&&s.grade>0&&
    (aimed&&applicant?.grade===s.grade||assessed&&delay>=4||senior&&delay>=10||pick(w.seed,s.id,t,44,5)===0)
  const cross=assessed&&delay>=4||senior&&(s.grade>=7||delay>=4)||pick(w.seed,s.id,t,42,5)===0
  function consider(old:Seat){
    const id=old.person
    if(id===null||reserved.has(id)||family?.includes(id))return
    const p=w.people[id]
    if(id===w.player&&(!openToPlayer||p.assignment||!allowedDestination(w,s.place,t)))return
    const rotation=old.grade===s.grade&&!sameOffice(old,s)&&!s.opening?.viaExchange&&rotationPlan(w,p,t)
    const training=id===w.player&&exchangeNeeded&&!s.opening?.viaExchange
    if(old.grade===s.grade&&s.grade>0&&!allowTransfer&&!rotation&&!training)return
    if(nominationBlock(w,p,s,t))return
    const missing=rejection(w,id,s.id,start)
    const grant=w.national&&(missing==='年資'||s.grade===p.grade+2)?earlyApproval(w,p,s,t,start):undefined
    if(missing&&!grant||transferBlock(w,p,s,start,h))return
    if(p.id!==w.player){
      if(!reaches(exchangeScope(p,t,h.family(p.id),senior),old.place,p.home,s.place))return
      if(p.grade===s.grade&&p.goal==='安穩任滿')return
      if(p.grade===s.grade&&old.place!==s.place&&p.goal!=='跨省歷練'&&p.goal!=='返鄉安家'&&p.ambition<55)return
      const stance=old.grade===s.grade?28:65
      const effort=(w.difficulty==='寫實'?12:w.difficulty==='暢玩'?-18:assisted(w.difficulty)?-10:0)+(reservedForDevelopment(w,p,t)?12:0)
      const desire=stance+p.ambition/4+effort+
        (p.goal==='專業深耕'?(s.field===p.field?16:-20):p.goal==='爭取主政'&&s.chief?22:
          p.goal==='進入省直'&&provincial(s.place)?20:p.goal==='安穩任滿'?-25:0)
      if(pick(w.seed,p.id,t,s.id+123,100)>=desire)return
    }
    // 本人方針與其他幹部的交流意願均只表達方向。指定去向或有效接洽限對應實缺。
    if(assessed&&p.grade<s.grade&&province[old.place]!==province[s.place]&&
      !(id===w.player&&directed)&&!externalBasis(w,p,s,t,focus,delay>=4||id===w.player&&!!solicited))return
    const row=evaluate(w,p,s,t,focus)
    if(id===w.player&&solicited)row.reason='經組織按'+route+'方向調卷考察，'+row.reason
    if(training)row.reason='擬安排同級交流補足歷練，'+row.reason
    if(rotation)row.reason=(old.place===s.place?'屆前考察列入跨機關交流，':'屆前考察列入異地交流，')+row.reason
    if(grant){
      row.exception=grant
      row.reason=grant.reason+'，'+row.reason
    }
    interested.push(row)
  }
  // 職缺多時不掃描全省名冊。先列本地符合者，再抽查外地調入意願。
  for(const old of ix.byPlaceGrade[s.place][s.grade-1])consider(old)
  if(allowTransfer)for(const old of ix.byPlaceGrade[s.place][s.grade])consider(old)
  const reach=(grade:number,n:number)=>{
    const pool=ix.byGrade[grade],offset=pick(w.seed,s.id,t,grade,pool.length)
    // 仍按抽樣前的原始位置計算名額，不能讓初篩改變誰獲得考察機會。
    const rows=cache&&pool.length&&(broad||s.grade>=5)?screened(w,pool,s.grade,t,cache):undefined
    let pivot=0
    if(rows)while(pivot<rows.length&&rows[pivot]<offset)pivot++
    for(let k=0;k<(rows?.length??pool.length);k++){
      const pos=rows?rows[(pivot+k)%rows.length]:(k+offset)%pool.length
      const distance=pos>=offset?pos-offset:pos+pool.length-offset
      if(distance>=n&&interested.length)break
      const old=pool[pos]
      if(old.place===s.place)continue
      if(!cross&&province[old.place]!==province[s.place]&&interested.length)continue
      consider(old)
    }
  }
  const scope=w.difficulty==='寫實'?2:assisted(w.difficulty)?0:1
  const broad=s.opening&&t-s.opening.since>=4
  // 高階職缺另查同省後備名冊。每人只詢問一次，統一檢查外調意願與職務迴避。
  const breadth=s.grade>=5?[32,64,128][scope]:s.grade>=3?[14,24,40][scope]:16
  // 省部級首輪即比較各省。其他缺額進入擴查時，先與能接班的同級熟手一同考察。
  reach(s.grade-1,broad||assessed&&s.grade>=7?ix.byGrade[s.grade-1].length:breadth)
  if(sustainedVacancy(w,s,t)){
    for(const id of leapPool(w,s.grade,t,cache))consider(w.seats[id])
  }
  if(s.grade>=3&&!broad){
    const applied=new Set(interested.map(c=>c.id))
    for(const old of ix.byGrade[s.grade-1]){
      if(old.person===null||applied.has(old.person)||old.place===s.place||province[old.place]!==province[s.place])continue
      if(reservedForDevelopment(w,w.people[old.person],t))consider(old)
    }
  }
  if(allowTransfer)reach(s.grade,assessed&&broad?breadth:10)
  if(w.national&&w.renewals&&s.grade>=3&&s.opening&&!s.opening.viaExchange){
    for(const seat of rotations(w,s.grade,t,cache)){
      const old=w.seats[seat]
      if(sameOffice(old,s)||old.person===null||interested.some(c=>c.id===old.person))continue
      consider(old)
    }
  }
  if(w.player!==null&&openToPlayer&&!interested.some(c=>c.id===w.player)){
    const p=w.people[w.player]
    if(p.seat!==null){
      const old=w.seats[p.seat]
      const district=prefecture[old.place]===prefecture[s.place]&&!provincial(old.place)&&!provincial(s.place)
      // 廳級以上或跨省處級提拔已查過組織名冊，不能憑一般意願再逐缺加抽。
      // 交流意願的額外接洽留給同級調任。未設定難度的開局前史沿用原口徑。
      const promotion=p.grade<s.grade
      const screenedOnce=assessed&&promotion&&(senior||province[old.place]!==province[s.place])
      const exchange=w.preference==='爭取交流'&&(!promotion||!w.national||w.difficulty===undefined)
      const outreach=w.preference==='爭取黨務'&&s.party||exchange
      const chance=directed?100:request!==undefined||screenedOnce?0:outreach?85:w.preference==='主動爭取'?50:p.grade>=2?0:district?40:p.field===s.field?20:5
      if(solicited||exchangeNeeded)consider(old)
      else if(old.place!==s.place&&(directed||cross||outreach||province[old.place]===province[s.place])&&
        pick(w.seed,p.id,t,190+s.id,100)<chance&&(s.grade===p.grade+1||s.grade===p.grade&&allowTransfer))consider(old)
    }
  }
  // 全國正式局的多人名單與單人初報同樣核實。全員均弱時退回補徵，
  // 兩個月後擴查，三個月後按實有人選評議，仍須通過資格、議決和交接。
  if(s.opening&&s.grade>=3&&delay<6&&(interested.length===1||assessed&&interested.length>1)){
    const floor=s.grade>=5?7000:6500
    if(!interested.some(row=>{
      if(row.score<floor)return false
      const report=dossier(w,w.people[row.id],s,t,focus)
      return report.ability||report.file>0
    }))return []
  }
  // 沒有對手的提拔仍要有組織提名的根據。久懸只能擴大徵詢，不能替代考察。
  if(assessed&&interested.length===1){
    const row=interested[0],p=w.people[row.id]
    if(p.grade<s.grade&&!row.exception){
      const proof=dossier(w,p,s,t,focus)
      const backed=row.sponsor!==null||reservedForDevelopment(w,p,t)
      const relevant=proof.ledHere||proof.matchedHere
      if(s.grade>=5){
        if(!relevant||proof.span<24&&!(backed&&proof.ledHere&&proof.matchedHere))return []
      }else if(proof.span<12&&!(backed&&relevant))return []
    }
  }
  compareNominees(w,s,interested,h)
  // 只有經資格、交流意願與原單位查核的在榜人選可供補提。另案占用在實際補提時再查。
  if(alternates&&w.player!==null)for(let i=3;i<interested.length;i++){
    if(interested[i].sponsor===w.player)alternates.push(interested[i])
  }
  return interested.slice(0,3)
}

// 二分圖最大匹配只做預警，不會在預測時任命、調整任期或消耗亂數。
export function matchPosts(rows:number[][]){
  const personToSeat=new Map<number,number>()
  const matched=new Set<number>()
  function augment(i:number,checked:Set<number>):boolean{
    for(const id of rows[i]){
      if(checked.has(id))continue
      checked.add(id)
      const prev=personToSeat.get(id)
      if(prev===undefined||augment(prev,checked)){
        personToSeat.set(id,i)
        return true
      }
    }
    return false
  }
  for(let i=0;i<rows.length;i++){
    const free=rows[i].find(id=>!personToSeat.has(id))
    if(free!==undefined){personToSeat.set(free,i);matched.add(i)}
    else if(augment(i,new Set()))matched.add(i)
  }
  return {matched,personToSeat}
}

export function gradeForecast(w:OfficeWorld,t:number,pressure:(id:number)=>number=()=>0,years=1):Supply{
  const then=t+24*years
  const ix=index(w),gaps:Supply['gaps']=[]
  const rule=currentRules(then)
  let demand=0,qualified=0,matched=0
  let extras:Seat[]=[]
  // 由高至低結算需求。上級人選留下的空缺一併放入下一級比對，同一人只屬於一個職級。
  for(let grade=ix.byGrade.length-1;grade>0;grade--){
    const seats=extras
    extras=[]
    for(const s of ix.byGrade[grade])if(s.person===null||w.people[s.person].retire<=then)seats.push(s)
    if(!seats.length)continue
    demand+=seats.length
    // 按地區、省份彙計缺額，另記須迴避的主官席。每人只需查現任地、成長地及交流範圍。
    const byPlace=new Uint32Array(regions.length),byProvince=new Uint32Array(regions.length)
    const leaders=new Uint32Array(regions.length)
    for(const s of seats){
      byPlace[s.place]++
      byProvince[province[s.place]]++
      if(rule.rotation&&s.chief&&local(s.place))leaders[s.place]++
    }
    function hasOpening(scope:Exchange['scope'],origin:number,home:number){
      if(byPlace[home]>leaders[home])return true
      // 成長地只剩須迴避的主官席時，仍可接任交流範圍內的其他缺額。
      if(scope==='all')return seats.length>byPlace[home]
      if(scope==='local')return origin!==home&&byPlace[origin]>0
      return byProvince[province[origin]]>(province[origin]===province[home]?byPlace[home]:0)
    }
    const generic=ix.byGrade[grade].find(a=>!a.party&&(!a.chief||!local(a.place)))
    const pools:Exchange[]=[]
    const near:number[][]=regions.map(()=>[])
    for(const old of ix.byGrade[grade-1]){
      const id=old.person
      if(id===null)continue
      // 夫妻的任職迴避隨地點、崗位改變，不能僅沿用代表席的結果。
      const spouses=w.spouse!==undefined&&(id===w.player||id===w.spouse)
      if(spouses||!generic?seats.every(s=>rejection(w,id,s.id,then)):rejection(w,id,generic.id,then))continue
      const p=w.people[id],origin=old.place,home=p.home,scope=exchangeScope(p,then,pressure(id),!!w.national&&grade>=5)
      if(!hasOpening(scope,origin,home))continue
      near[origin].push(pools.length)
      pools.push({id,origin,home,scope})
    }
    qualified+=pools.length
    // 先嘗試產生完整的本地優先匹配，失敗才展開全部候選邊做增廣。
    const taken=new Set<number>()
    const fits=(id:number,s:Seat)=> (!s.party||partyReady(w.people[id],grade,then))&&!familyConflict(w,id,s,then)&&
      (id!==w.player||!offerWait(w,grade,then)&&allowedDestination(w,s.place,then))
    function choices(s:Seat){
      const avoid=rule.rotation&&s.chief&&local(s.place)
      const candidates:number[]=[]
      for(const p of pools)if(reaches(p.scope,p.origin,p.home,s.place)&&(!avoid||p.home!==s.place)&&fits(p.id,s))candidates.push(p.id)
      return candidates
    }
    for(const s of seats){
      const avoid=rule.rotation&&s.chief&&local(s.place)
      const home=near[s.place].find(i=>!taken.has(pools[i].id)&&(!avoid||pools[i].home!==s.place)&&fits(pools[i].id,s))
      const p=home===undefined?pools.find(v=>reaches(v.scope,v.origin,v.home,s.place)&&(!avoid||v.home!==s.place)&&!taken.has(v.id)&&fits(v.id,s)):pools[home]
      if(!p)break
      taken.add(p.id)
    }
    if(taken.size!==seats.length){
      const result=matchPosts(seats.map(choices))
      taken.clear()
      for(const id of result.personToSeat.keys())taken.add(id)
      seats.forEach((s,i)=>{
        if(result.matched.has(i))return
        const group=gaps.find(g=>g.place===s.place&&g.grade===s.grade)
        if(group)group.count++
        else gaps.push({place:s.place,grade:s.grade,count:1})
      })
    }
    matched+=taken.size
    if(grade>1)for(const id of taken)extras.push(w.seats[w.people[id].seat!])
  }
  return {demand,qualified,matched,gaps}
}
export function mentor(w:OfficeWorld,p:Person,t:number){
  if(p.grade<1||p.seat===null||w.national&&!authorizedSigner(w,p,t))return
  // 同一地區只取下一級候選人，按實績降冪、編號升冪取一位，不建立完整排序。
  let target:Person|undefined
  for(const s of index(w).byPlaceGrade[w.seats[p.seat].place][p.grade-1]){
    if(s.person===null)continue
    const junior=w.people[s.person]
    if(junior.id===w.player||conflicts(w,p.id,junior.id))continue
    if(w.national?recommendReason(w,junior.id,t,p.id):junior.recommend)continue
    if(target&&(target.merit>junior.merit||target.merit===junior.merit&&target.id<junior.id))continue
    if(boss(w,junior.id)===p)target=junior
  }
  if(!target)return
  target.recommend=recommendation(w,p.id)
  link(w,p.id,target.id,'推薦','獲薦')
  target.training=Math.min(36,target.training+2)
  return target
}
