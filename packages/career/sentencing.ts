import data from '../../data/scenarios/sentencing.json' with {type:'json'}
import {civilDay,dayLabel} from './time.ts'

export type Offense='受賄'|'貪污'|'利用影響力受賄'|'濫用職權'
export type Aggravation='救災等特定款物'|'貪賄挪用前處分'|'故意犯罪前案'|'贓款用於非法活動'|
  '拒不配合致無法追繳'|'惡劣影響或嚴重後果'|'多次索賄'|'謀取不正當利益致損失'|'謀取職務提拔調整'
export type CriminalAct={
  id:string;day:number;offense:Offense;cents:number
  official:boolean;usedOffice:boolean;intent:boolean;received:boolean
  forBenefit?:boolean;solicited?:boolean;publicProperty?:boolean;improper?:boolean;returnedPromptly?:boolean
  // 前兩項分別為透過在職人及利用原職權或密切關係，另核不正當利益。
  mediated?:boolean;influence?:boolean;priorArrangement?:boolean;retired?:boolean
  serious?:boolean;exceptional?:boolean;majorLoss?:boolean;particularlyBadImpact?:boolean;extraordinaryLoss?:boolean
  largeAmount?:boolean;aggravations?:Aggravation[]
  lossCents?:number;lossDay?:number;government?:boolean
  transition82?:{day:number;finding:'投案自首'|'被捕後如實坦白全部並檢舉'|'查明持續隱瞞拒不投案或坦白檢舉'}
}
export type SuspensionFacts={
  lessSerious:boolean;noRepeatRisk:boolean;noCommunityHarm?:boolean;completeRepayment?:boolean
  recidivist?:boolean;gangLeader?:boolean;principal?:boolean;multiple?:boolean;priorAdministrative?:boolean
  priorEconomicPenalty?:boolean;vile?:boolean;strongReaction?:boolean;committeeApproved?:boolean;priorRuleChecked?:boolean
}
export type SuspensionDecision={
  available:boolean;mandatory:boolean;months:number;minMonths:number;maxMonths:number
  basis:string[];reasons:string[]
}
export type SentenceInput={
  suspension?:SuspensionFacts
  acts:CriminalAct[];day:number;birthDay:number;proven:boolean
  pregnant?:boolean;surrender?:boolean;merit?:boolean;confessed?:boolean;remorse?:boolean
  repaid?:boolean;reducedHarm?:boolean;beforeCharge?:boolean;minor?:boolean
  // 由裁判者另行認定，不能由金額或一般「重大」欄位代入。
  extreme?:boolean;immediateNecessary?:boolean;lifelongNecessary?:boolean
  // 個案時間效力及時效資料，所有日數為 UTC 公曆日期。
  finalDay?:number;chargedDay?:number;investigationDay?:number;courtDay?:number;compulsionDay?:number
  escapeDay?:number;unfiledComplaintDay?:number;subsequentOffenseDays?:number[]
  continued?:boolean;supremeProsecutorApproval?:boolean
}
export type SentenceStatus='待核'|'證據不足'|'不構成'|'過時效'|'可追訴'
export type SentenceBand={
  status:SentenceStatus;offense:Offense;law:string;cents:number;minMonths:number;maxMonths:number
  detention:boolean;life:boolean;capital:boolean;suspendedDeath:boolean;lifeWithoutParole:boolean
  fineMin:number;fineMax:number;confiscation:'無'|'可併'|'應併'|'罰金或沒收';exempt:boolean
  expires?:number;basis:string[];reasons:string[]
  included?:string[];lossCents?:number
}
export type VerdictKind='待核'|'無罪'|'不追訴'|'免予刑事處罰'|'拘役'|'有期徒刑'|'無期徒刑'|'死緩'|'死刑'
export type Recommendation={
  kind:VerdictKind;months:number;fineCents:number;confiscate:boolean;lifeWithoutParole:boolean
  band:SentenceBand;basis:string[];reasons:string[];probationMonths?:number
}
export type DeathInput={
  day:number;kind:'死刑'|'死緩';crimeDay:number
  finalDay?:number;pronouncedDay?:number;orderReceivedDay?:number;stoppedDay?:number
  higherApproved?:boolean;supremeApproved?:boolean;rejected?:boolean
  error?:boolean;pregnant?:boolean;majorMerit?:boolean;merit?:boolean;remorse?:boolean
  intentionalCrimeDay?:number;egregious?:boolean;verified?:boolean;resisted?:boolean
  resistanceDay?:number;recommencedDay?:number;educationDay?:number;lifeWithoutParole?:boolean
}
export type DeathStep='待核'|'待覆核'|'不核准'|'停止執行'|'待簽發'|'可執行'|'死緩考驗'|'重算死緩'|'減為有期徒刑'|'減為無期徒刑'|'終身監禁'
export type DeathReview={next:DeathStep;canExecute:boolean;months:number;dueDay?:number;reasons:string[];basis:string[]}
export type Procedure={
  law:string;judgmentDays:number;rulingDays:number;complaintDays:number
  supplementLimit:number;supplementMonths:number;executionDays:number
  transferDetentionDays:number;transferExtraDays:number;basis:string[];notes:string[]
}

// 所有金額在帳冊與公開介面使用分。資料表按法規原文的元記載，載入時才轉換。
const sources=data.sources
type Source=keyof typeof sources
const basis=(...keys:Source[])=>keys.map(key=>sources[key].title+'（'+sources[key].articles+'）')
const money=data.amountsInYuan
const limits={sum88:money.sum88.map(x=>x*100),pen97:money.pen97.map(x=>x*100),
  amount16:money.amount16.map(x=>x*100),enhanced:money.enhanced.map(x=>x*100)}
const begins=(key:Source)=>{
  const law=sources[key]
  if(!('from' in law))throw Error('此法源尚未核對適用日期。')
  return civilDay(law.from)
}
const since=(d:number,key:Source)=>d>=begins(key)
const within=(day:number,from:number,until:number)=>Number.isSafeInteger(day)&&day>=from&&day<=until
const dayValid=(day:number)=>Number.isSafeInteger(day)&&Math.abs(day)<=100_000_000
function anniversary(day:number,years:number){
  const [y,m,d]=dayLabel(day).split('-').map(Number)
  return Date.UTC(y+years,m-1,d)/86_400_000
}
const unique=<T,>(rows:T[])=>[...new Set(rows)]
function blank(a:CriminalAct,key:Source):SentenceBand{
  return {offense:a.offense,status:'可追訴',law:sources[key].title,cents:0,minMonths:0,maxMonths:0,detention:false,
    life:false,capital:false,suspendedDeath:false,lifeWithoutParole:false,fineMin:0,fineMax:0,
    confiscation:'無',exempt:false,basis:basis(key),reasons:[]}
}
function hold(b:SentenceBand,status:Exclude<SentenceStatus,'可追訴'>,reason:string):SentenceBand{
  return {...b,status,reasons:[...b.reasons,reason],minMonths:0,maxMonths:0,detention:false,life:false,capital:false,
    suspendedDeath:false,lifeWithoutParole:false,fineMin:0,fineMax:0,confiscation:'無',exempt:false}
}
function assertedActs(q:SentenceInput){
  if(!q.acts.length||!dayValid(q.day)||!dayValid(q.birthDay)||q.birthDay>q.day)
    throw Error('刑事判斷須有行為、出生與裁判日期。')
  const items=new Map<string,CriminalAct>()
  const signature=(a:CriminalAct)=>JSON.stringify(Object.entries(a).sort(([x],[y])=>x<y?-1:x>y?1:0))
  for(const a of q.acts){
    if(!a.id.trim()||!within(a.day,q.birthDay,q.day)||!Number.isSafeInteger(a.cents)||a.cents<0)
      throw Error('行為日期、識別碼或金額無效。')
    const earlier=items.get(a.id)
    if(earlier&&signature(earlier)!==signature(a))throw Error('同一行為的記載互相衝突。')
    items.set(a.id,a)
  }
  const acts=[...items.values()].sort((a,b)=>a.day-b.day)
  for(const day of [q.chargedDay,q.finalDay,q.investigationDay,q.courtDay,q.compulsionDay,q.escapeDay,
    q.unfiledComplaintDay,...(q.subsequentOffenseDays??[])]){
    if(day!==undefined&&!within(day,acts[0].day,q.day))throw Error('追訴或裁判時點與原案不符。')
  }
  if(!Number.isSafeInteger(acts.reduce((sum,a)=>sum+a.cents*2,0)))throw Error('涉案金額超出可精確結算範圍。')
  return acts
}
function eligible(a:CriminalAct,day:number){
  if(!a.intent||!a.received||!a.cents)return false
  if(a.offense==='貪污')return a.official&&a.usedOffice&&a.publicProperty
  if(a.returnedPromptly&&since(day,'bribe07'))return false
  if(a.offense==='利用影響力受賄'){
    return since(a.day,'influence')&&a.influence&&a.mediated&&a.improper&&a.forBenefit
  }
  if(!a.usedOffice)return false
  // 受託後如約取得、透過在職者斡旋及直接收受分開。單有親友關係不推定利用職權。
  if(a.priorArrangement&&a.forBenefit&&(since(day,'memo03')||a.retired&&since(day,'retire00')))return true
  if(a.mediated){
    if(!since(a.day,'pen97'))return since(day,'memo89')&&(a.official||a.influence)&&a.forBenefit
    return a.official&&a.improper&&a.forBenefit
  }
  return a.official&&(a.forBenefit||since(a.day,'sum88')&&a.solicited)
}
function harder(a:CriminalAct){
  return a.aggravations?.some(reason=>{
    if(reason==='救災等特定款物')return a.offense==='貪污'
    if(reason==='多次索賄'||reason==='謀取職務提拔調整')return a.offense!=='貪污'
    if(reason==='謀取不正當利益致損失')return a.offense!=='貪污'&&a.improper
    return ['貪賄挪用前處分','故意犯罪前案','贓款用於非法活動','拒不配合致無法追繳','惡劣影響或嚴重後果'].includes(reason)
  })
}
const amended=(q:SentenceInput)=>q.confessed&&q.remorse&&q.repaid&&q.reducedHarm&&q.beforeCharge
type Edition='prior'|'pen80'|'economic'|'sum88'|'pen97'|'change15'|'influence'
function edition(offense:Offense,day:number):Edition{
  if(!since(day,'pen80'))return 'prior'
  if(offense==='利用影響力受賄'&&since(day,'influence'))return 'influence'
  if(since(day,'change15'))return 'change15'
  if(since(day,'pen97'))return 'pen97'
  if(since(day,'sum88'))return 'sum88'
  if(offense==='受賄'&&since(day,'economic'))return 'economic'
  return 'pen80'
}
function term(b:SentenceBand,min:number,max:number,detention=false){
  b.minMonths=min;b.maxMonths=max;b.detention=detention
}
function historical(q:SentenceInput,acts:CriminalAct[],version:Edition):SentenceBand{
  const b=blank(acts[0],version),bribe=b.offense==='受賄'
  b.cents=acts.reduce((sum,a)=>sum+a.cents,0)
  const loss=acts.some(a=>a.majorLoss),exceptional=acts.some(a=>a.exceptional)
  const serious=exceptional||acts.some(a=>a.serious)
  if(version==='prior')return hold(b,'待核','1979 年舊條例金額幣制、當時政策及刑法第九條銜接待核，保留原案。')
  if(version==='pen80'||version==='economic'){
    if(bribe&&version==='pen80'){
      if(loss)term(b,60,180)
      else term(b,6,60,true)
      b.reasons.push('原受賄條款按是否致國家或公民利益嚴重損失分檔。')
    }else{
      if(bribe)b.basis.push(...basis('pen80'))
      b.reasons.push('依原貪污條款，並處沒收財產或判令退賠。本局另行核算退賠。')
      if(exceptional){b.life=true;b.capital=true}
      else if(serious&&acts.some(a=>a.largeAmount))term(b,60,180)
      else term(b,6,60,true)
      b.reasons.push('按原貪污條款另核數額巨大且情節嚴重、情節特別嚴重。')
    }
  }else if(version==='sum88'||version==='pen97'){
    const previous=version==='sum88'
    const [floor,relief,middle,high]=limits[version]
    if(previous&&bribe&&loss){
      if(b.cents>=middle){b.life=true;b.capital=true;b.confiscation='應併'}
      else term(b,120,180)
      b.reasons.push('受賄與國家或集體利益重大損失的因果關係已核實，適用補充規定第五項。')
    }else if(b.cents<floor){
      if(!serious)return hold(b,'不構成','低於一般起刑門檻，未核實情節較重。另核行政或紀律責任。')
      term(b,6,24,true)
      b.reasons.push('低於一般門檻，已核實情節較重。')
    }else if(b.cents<middle){
      if(serious)term(b,84,120)
      else term(b,12,84)
      b.exempt=b.cents<relief&&!!(q.remorse&&q.repaid||previous&&(q.surrender||q.merit))
      b.reasons.push('按個人金額及情節是否嚴重，分別核對一至七年或七至十年。')
    }else if(b.cents<high){
      if(exceptional){b.life=true;b.confiscation='應併'}
      else {term(b,60,180);b.confiscation='可併'}
      b.reasons.push('達中段門檻，特別嚴重情節另核無期及沒收財產。')
    }else{
      b.life=!exceptional;b.capital=exceptional;b.confiscation=exceptional?'應併':'可併'
      if(!exceptional)term(b,120,180)
      b.reasons.push('高額檔另核情節是否特別嚴重。')
    }
  }else{
    if(!since(q.day,'amount16'))return hold(b,'待核','當時量刑門檻尚須核實，不提前套用二〇一六年司法解釋。')
    const influence=version==='influence'
    b.basis.push(...basis('pen15','amount16'))
    if(since(q.day,'amount26'))b.basis.push(...basis('amount26'))
    const enhanced=acts.some(harder)
    const [low,middle,high]=enhanced?limits.enhanced:limits.amount16
    const tier=b.cents>=high?3:b.cents>=middle?2:b.cents>=low?1:0
    if(!tier)return hold(b,'不構成','未達適用金額門檻，沒有足以跨入刑事檔次的特定情節。')
    b.reasons.push(enhanced?'已核到此罪的法定特定情節，按相應門檻評價。':'依司法解釋的一般金額門檻評價。')
    if(tier===1)term(b,6,36,true)
    else if(tier===2)term(b,36,influence?84:120)
    else if(influence)term(b,84,180)
    else{
      const deathAmount=b.cents>=limits.amount16[2]
      const devastation=deathAmount&&acts.some(a=>a.extraordinaryLoss)
      b.life=true
      b.capital=devastation&&exceptional&&acts.some(a=>a.particularlyBadImpact)
      if(!devastation)term(b,120,180)
      b.reasons.push(b.capital?'已核實數額特別巨大、情節特別嚴重、社會影響特別惡劣及國家人民利益特別重大損失。':
        '即使進入最高檔，仍未同時具備死刑的全部法定條件。')
    }
    if(!influence&&tier===1&&amended(q))b.exempt=true
    if(!b.maxMonths&&b.life)b.confiscation='應併'
    else{
      b.fineMin=(influence?10:tier===1?10:tier===2?20:50)*1_000_000
      b.fineMax=influence||tier!==1?b.cents*2:50_000_000
      if(b.fineMax<b.fineMin)return hold(b,'待核','罰金下限高於犯罪數額二倍，量刑銜接待核。')
      if(tier===3||!influence&&tier===2)b.confiscation='罰金或沒收'
    }
  }
  if(bribe&&acts.some(a=>a.solicited)&&since(acts.at(-1)!.day,'sum88'))b.reasons.push('索賄依法從重。')
  if(q.minor&&b.maxMonths>0&&b.maxMonths<=36&&!b.life)b.exempt=true
  if(b.exempt)b.reasons.push('符合可減免條件，應另判斷是否免予刑事處罰。')
  return b
}

// 較輕按具體行為落入的法定刑幅度比較，依序看最高、最低。相同用舊法。
function lighter(old:SentenceBand,current:SentenceBand){
  if(current.status==='不構成')return current
  if(current.status!=='可追訴')return current
  const high=(b:SentenceBand)=>b.capital?Infinity:b.life?Number.MAX_SAFE_INTEGER:b.maxMonths
  const low=(b:SentenceBand)=>b.detention?1:b.minMonths||(b.life?Number.MAX_SAFE_INTEGER:Infinity)
  return high(current)<high(old)||high(current)===high(old)&&low(current)<low(old)?current:old
}
function combined(q:SentenceInput,acts:CriminalAct[]){
  const first=acts[0],oldLaw=edition(first.offense,first.day),nowLaw=edition(first.offense,q.day)
  let old=historical(q,acts,oldLaw)
  const versions=unique(acts.map(a=>edition(a.offense,a.day)))
  if(versions.length>1){
    if(versions.length!==2||oldLaw!=='sum88'||versions[1]!=='pen97'||!since(q.day,'lasting'))
      return hold(old,'待核','行為跨越刑法版本，須逐段核實時間效力與是否依法合併。')
    if(acts.some(a=>a.offense==='受賄'&&a.mediated&&(!a.official||!a.improper)))
      return hold(old,'待核','跨法的斡旋受賄仍需核實兩法均具備構成要件。')
    if(acts.some(a=>historical(q,[a],'sum88').status!=='可追訴'||historical(q,[a],'pen97').status!=='可追訴'))
      return hold(old,'待核','跨一九九七年修法的同種行為，未證明兩法均入罪且應追訴。')
    old=historical(q,acts,'pen97')
    old.basis.push(...basis('lasting','sum88'))
    old.reasons.push('兩法均入罪，按修訂刑法一併處理。若新法較嚴，另提酌情從輕意見。')
  }
  if(old.status!=='可追訴'||versions.includes(nowLaw))return old
  if(first.offense==='受賄'&&oldLaw==='pen80'&&since(q.day,'economic')){
    const limit=civilDay('1982-05-01')
    const checks=acts.map(a=>{
      const v=a.transition82
      if(!v||!within(v.day,a.day,q.day))return
      if(v.finding==='查明持續隱瞞拒不投案或坦白檢舉')return v.day>=limit?'決定':undefined
      return v.day<limit?'原法':undefined
    })
    old.basis.push(...basis('economic'))
    if(checks.includes(undefined)||unique(checks).length!==1)
      return hold(old,'待核','舊受賄行為須核實一九八二年五月一日前自首、被捕後如實坦白全部並檢舉或持續隱瞞的原件。')
    if(checks[0]==='決定')old=historical(q,acts,'economic')
    old.reasons.push(checks[0]==='原法'?'限期內符合自首或坦白檢舉條件，按決定施行前法律處理。':
      '已查明持續隱瞞，依決定作為繼續犯罪處理。')
    if(nowLaw==='economic')return old
  }
  if(since(q.day,'pen97')&&!since(first.day,'pen97')&&
    acts.some(a=>a.offense==='受賄'&&a.mediated&&(!a.official||!a.improper)))
    return hold(old,'待核','修訂前後斡旋受賄的身分或不正當利益要件不同，須先核實是否適用較輕法律。')
  const current=historical(q,acts,nowLaw)
  const chosen=lighter(old,current)
  chosen.basis=unique([...old.basis,...current.basis,...basis(since(q.day,'lighter')?'lighter':
    since(q.day,'pen97')?'pen97':'pen80')])
  if((oldLaw==='pen80'||oldLaw==='economic')&&since(q.day,'time88'))chosen.basis.push(...basis('time88'))
  if(chosen.status!=='待核')chosen.reasons.push(chosen===old?'新法未較輕，仍依行為時法。':'新法不罰或對應法定刑較輕，採較有利者。')
  return chosen
}
function statute(q:SentenceInput,b:SentenceBand,start:number){
  const prior=!since(start,'pen97')
  const years=b.life||b.capital?20:b.maxMonths>=120?15:b.maxMonths>=60?10:5
  let end=anniversary(start,years)
  for(const next of [...(q.subsequentOffenseDays??[])].sort((a,b)=>a-b)){
    if(next>start&&next<end)end=anniversary(next,years)
  }
  const escaped=q.escapeDay!==undefined&&q.escapeDay>=start&&q.escapeDay<end&&
    (prior?[q.compulsionDay]:[q.investigationDay,q.courtDay]).some(d=>d!==undefined&&d>=start&&d<=q.escapeDay!)
  const ignored=!prior&&q.unfiledComplaintDay!==undefined&&within(q.unfiledComplaintDay,start,end-1)
  const extended=escaped||ignored||years===20&&!!q.supremeProsecutorApproval&&q.day>=end
  return {expires:extended?undefined:end,barred:!extended&&(q.chargedDay??q.day)>=end,
    note:escaped?'已證實符合行為時法律規定的逃避偵審例外。':ignored?'被害人期內控告，應立案而未立案。':
      extended?'二十年後經最高人民檢察院核准追訴。':'依具體法定最高刑核算追訴期限 '+years+' 年。'}
}
// 僅處理明知而違規放行、已核實具體經濟損失的公務決定。不把損失列為收受金額。
function abuse(q:SentenceInput,items:CriminalAct[],accepted?:CriminalAct[]){
  const a=items[0],b=blank(a,'pen97'),loss=a.lossCents,at=a.lossDay
  if(items.length!==1||!since(a.day,'abuse13')||!a.government)
    return hold(b,'待核','須核對行為時瀆職規定、國家機關身分及逐案追訴條件。')
  b.basis.push(...basis('abuse13'))
  if(!a.official||!a.usedOffice||!a.intent||a.cents||!Number.isSafeInteger(loss)||!loss||
    at===undefined||!within(at,a.day,q.day))return hold(b,'證據不足','尚未查實本人明知違規放行與實際損失的因果關係。')
  if(q.investigationDay!==undefined&&at>q.investigationDay)
    return hold(b,'待核','經濟損失在原案立案以後才發生，須另查是否追加。')
  const [major,severe]=money.abuse13
  b.lossCents=loss
  if(loss<major*100)return hold(b,'不構成','實際直接損害未達三十萬元，未核實其他重大損失。')
  if(loss>=severe*100)term(b,36,84)
  else term(b,6,36,true)
  b.reasons.push('核實簽收、違規放行、投用及實損原件。'+(loss>=severe*100?'損失達一百五十萬元，情節特別嚴重。':'損失達三十萬元。'))
  const pursuit=statute(q,b,at)
  b.expires=pursuit.expires
  b.reasons.push('自損失發生日起算。'+pursuit.note)
  if(pursuit.barred)return hold(b,'過時效','已過追訴期限。')
  accepted?.push(a)
  return b
}
function evaluate(q:SentenceInput,accepted?:CriminalAct[]):SentenceBand{
  const items=assertedActs(q),a=items[0],initial=blank(a,edition(a.offense,a.day))
  if(q.finalDay!==undefined&&q.finalDay<q.day)
    return hold(initial,'待核','已有生效裁判，保留原判，須依再審程序處理。')
  if(q.chargedDay!==undefined&&q.chargedDay<items.at(-1)!.day)
    return hold(initial,'待核','追訴啟動後另有行為，須分案核實其追訴與量刑依據。')
  if(!q.proven)return hold(initial,'證據不足','犯罪事實尚未證明，不作有罪推定。')
  if(items.some(row=>row.offense!==a.offense))return hold(initial,'待核','應逐罪分開核定，另循數罪併罰程序。')
  if(items.some(row=>row.solicited&&row.intent&&!row.received&&row.cents>0))
    return hold(initial,'待核','索取財物而未實際取得，既遂或未遂與數額須另核。')
  if(!since(a.day,'pen80'))return historical(q,items,'prior')
  if(items.some(row=>row.day<anniversary(q.birthDay,18)))
    return hold(initial,'待核','未成年人的責任及處遇另核，本劇本僅處理成年官員。')
  if(a.offense==='濫用職權')return abuse(q,items,accepted)
  for(const row of items){
    if(row.offense!=='受賄'||!row.intent||!row.received||!row.usedOffice||!row.cents)continue
    if(!since(row.day,'sum88')&&row.solicited&&!row.forBenefit)
      return hold(initial,'待核','一九八八年以前僅憑索取，須另核當時的受賄及謀利要件。')
    if(row.priorArrangement&&!row.official&&!since(q.day,'memo03')&&!(row.retired&&since(q.day,'retire00')))
      return hold(initial,'待核','離職後依約收款須核當時適用文件及是否為離退休者。')
    if(row.mediated&&!since(row.day,'pen97')&&(!since(row.day,'sum88')||!since(q.day,'memo89')))
      return hold(initial,'待核','當時斡旋受賄及離退休後利用原職權的依據尚待核實。')
  }
  let acts=items.filter(row=>eligible(row,q.day))
  if(!acts.length)return hold(initial,'不構成','欠缺當時罪名、主體、故意、職務關聯或已查明的財物及謀利要件。')
  let b=combined(q,acts)
  if(b.status!=='可追訴')return b
  // 多次未處理行為先排除已過時效部分。已認定繼續、連續的案件由終了日起算。
  const retired:string[]=[]
  if(!q.continued&&acts.length>1){
    acts=acts.filter(row=>{
      const part=historical(q,[row],edition(row.offense,row.day))
      if(!statute(q,part.status==='可追訴'?part:b,row.day).barred)return true
      retired.push(row.id)
      return false
    })
    if(!acts.length)return hold(b,'過時效','各筆行為均已過追訴時效。')
    if(retired.length)b=combined(q,acts)
    if(b.status!=='可追訴')return b
  }
  const day=acts.at(-1)!.day
  const pursuit=statute(q,b,day)
  if(pursuit.expires!==undefined)b.expires=pursuit.expires
  b.reasons.push(pursuit.note)
  if(retired.length)b.reasons.push('已排除過時效的 '+retired.length+' 筆行為。')
  if(pursuit.barred)return hold(b,'過時效','已逾追訴期限，未有適用的追訴例外。')
  if(!since(day,'pen97')&&since(q.day,'pen97'))b.basis.push(...basis('lapse97'))
  if(items.some(row=>row.returnedPromptly||row.priorArrangement)&&since(q.day,'bribe07'))b.basis.push(...basis('bribe07'))
  if(acts.some(row=>row.priorArrangement)){
    if(since(q.day,'retire00')&&acts.some(row=>row.retired))b.basis.push(...basis('retire00'))
    if(since(q.day,'memo03'))b.basis.push(...basis('memo03'))
  }
  if(acts.some(row=>row.mediated&&!since(row.day,'pen97')))b.basis.push(...basis('memo89'))
  if(since(q.day,'amount16')&&!since(acts[0].day,'amount16'))b.basis.push(...basis('interpret'))
  if(b.law===sources.sum88.title)b.basis.push(...basis('pen80'))
  if(b.law===sources.influence.title)b.basis.push(...basis('pen97'))
  if(b.capital){
    const excluded=q.pregnant||since(q.day,'change11')&&q.day>=anniversary(q.birthDay,75)
    if(since(q.day,'change11'))b.basis.push(...basis('change11'))
    if(excluded||!q.extreme){
      if(!b.life&&!b.maxMonths)
        return hold(b,'待核','舊法特別嚴重款只列死刑，現有排除事由或尚未完成死刑門檻審查，須另核適用幅度及減輕依據。')
      b.capital=false
      b.reasons.push(excluded?'審判時懷孕或依法已滿七十五歲，排除死刑。':'未另行認定罪行極其嚴重，排除死刑。')
    }else{
      b.suspendedDeath=!q.immediateNecessary
      b.lifeWithoutParole=b.suspendedDeath&&since(q.day,'change15')&&!!q.lifelongNecessary
      if(b.lifeWithoutParole&&!since(day,'change15'))b.basis.push(...basis('time15'))
      b.reasons.push('有死刑資格仍須獨立判斷是否必須立即執行，判後另行覆核。')
    }
  }
  if(b.exempt&&since(q.day,'probation12'))b.basis.push(...basis('probation12'))
  b.basis=unique(b.basis)
  b.included=acts.map(a=>a.id)
  accepted?.push(...acts)
  return b
}
export function sentence(q:SentenceInput):SentenceBand{return evaluate(q)}

// 刑度內的確定建議屬劇本裁量。只讀合法認定的量刑事實，不讀難度、派系或身分視角。
function choose(q:SentenceInput,acts:CriminalAct[]):Recommendation{
  const band=evaluate(q,acts),reasons=band.reasons.slice()
  const result=(kind:VerdictKind,months=0,fineCents=0,confiscate=false):Recommendation=>({
    kind,months,fineCents,confiscate,lifeWithoutParole:kind==='死緩'&&band.lifeWithoutParole,
    band,basis:band.basis.slice(),reasons})
  if(band.status==='待核')return result('待核')
  if(band.status==='過時效')return result('不追訴')
  if(band.status!=='可追訴')return result('無罪')
  const serious=acts.some(a=>a.serious||a.exceptional||a.majorLoss)
  const extortion=acts.some(a=>a.offense==='受賄'&&a.solicited)
  const lenient=[q.surrender,q.merit,q.confessed&&q.remorse,q.repaid,q.reducedHarm].filter(Boolean).length
  const strict=band.exempt?strictPolicy(q,acts):undefined
  if(strict)reasons.push(strict)
  if(band.exempt&&!strict&&(q.minor||lenient>=2)&&!serious&&(!extortion||q.suspension?.committeeApproved)){
    reasons.push('符合免刑條件，個案情節輕微或已有多項減免事由。定罪與免刑分別記載。')
    return result('免予刑事處罰')
  }
  if(band.capital){
    if(q.immediateNecessary){
      reasons.push('裁判另認非立即執行不足以處罰，須經核准、簽令及執行前檢查。')
      return result('死刑',0,0,band.confiscation==='應併')
    }
    if(band.suspendedDeath){
      reasons.push('非必須立即執行，判處死刑緩期二年執行，另依核准文書起算。')
      if(band.lifeWithoutParole)reasons.push('法院同時決定減為無期後終身監禁，不得減刑、假釋。')
      return result('死緩',24,0,band.confiscation==='應併')
    }
  }
  if(band.life&&(!band.maxMonths||q.extreme&&!lenient)){
    reasons.push(band.maxMonths?'已達無期刑檔，罪行極重且無已核減輕情節。':'適用的幅度中沒有較低的有期刑。')
    return result('無期徒刑',0,0,band.confiscation!=='無')
  }
  // 檔次內取固定刻度，選刑而不逾越法定上下限。法定以下減輕另須核對具體事由。
  const rank=Math.max(0,Math.min(6,2+(serious?1:0)+(extortion?1:0)+(q.extreme?1:0)-lenient))
  const months=band.minMonths+Math.floor((band.maxMonths-band.minMonths)*rank/6)
  const fine=band.fineMin+Math.floor((band.fineMax-band.fineMin)*rank/6)
  if(lenient)reasons.push('已考慮卷內自首、立功、悔罪、退贓或減損等已核情節。')
  if(band.detention&&rank===0){
    reasons.push('情節較輕且得判拘役。')
    return result('拘役',4,fine)
  }
  reasons.push('依適用刑度及已核實情節建議有期徒刑。')
  return result('有期徒刑',months,fine,band.confiscation==='應併'||band.confiscation==='可併'&&!!q.extreme)
}

// 具體司法意見中的「一般不適用」保留審判委員會例外。惡劣且社會反映強烈時不得適用。
function strictPolicy(q:SentenceInput,acts:CriminalAct[]){
  const f=q.suspension
  if(!since(q.day,'probation12'))return
  if(f?.vile&&f.strongReaction)return '情節惡劣且社會反映強烈，不得適用緩刑或免刑。'
  const restricted=!q.confessed||!q.repaid||f?.principal||f?.multiple||f?.priorAdministrative||
    acts.some(a=>a.offense==='受賄'&&a.solicited||a.aggravations?.some(v=>['贓款用於非法活動','救災等特定款物','拒不配合致無法追繳'].includes(v)))
  if(restricted&&!f?.committeeApproved)return '屬嚴格審查或尚待核實的情形，例外適用須經審判委員會討論決定。'
}

function suspension(q:SentenceInput,acts:CriminalAct[],r:Recommendation):SuspensionDecision{
  const f=q.suspension,refs=basis(since(q.day,'pen97')?'pen97':'pen80')
  const deny=(reason:string):SuspensionDecision=>({available:false,mandatory:false,months:0,minMonths:0,maxMonths:0,
    basis:refs,reasons:[reason]})
  if(!f)return deny('犯罪情節及再犯風險等緩刑條件尚未核對。')
  if(r.kind!=='拘役'&&(r.kind!=='有期徒刑'||r.months>36))return deny('僅拘役或三年以下有期徒刑可宣告普通緩刑。')
  if(f.recidivist)return deny('累犯不適用緩刑。')
  if(!q.remorse||!f.noRepeatRisk)return deny('須另核悔罪表現及是否有再犯危險。')
  const updated=since(q.day,'change11')
  if(updated){
    refs.push(...basis('change11'))
    if(since(q.day,'change15'))refs.push(...basis('pen15'))
    if(f.gangLeader)return deny('犯罪集團首要分子不適用緩刑。')
    if(!f.lessSerious||!f.noCommunityHarm)return deny('須確認犯罪情節較輕，且對所居住社區沒有重大不良影響。')
  }
  if(since(q.day,'probation12')){
    refs.push(...basis('probation12'))
    const block=strictPolicy(q,acts)
    if(block)return deny(block)
    if(!f.completeRepayment&&!f.committeeApproved)return deny('尚未核實全部退繳，暫不作緩刑建議。')
  }else if(since(q.day,'probation96')){
    refs.push(...basis('probation96'))
    if(since(q.day,'pen97')&&!f.priorRuleChecked)return deny('須先核對修訂刑法與一九九六年專項規定的銜接。')
    if(f.principal||f.multiple||f.priorEconomicPenalty||f.vile||acts.some(a=>a.majorLoss||
      a.aggravations?.includes('贓款用於非法活動')||a.serious&&a.aggravations?.includes('救災等特定款物')))
      return deny('符合當時職務犯罪緩刑排除條件。')
    if(r.band.cents<200_000||!f.lessSerious||!q.confessed||!q.repaid)
      return deny('當時適用的專項金額、情節及坦白退贓條件未齊。')
    if(r.band.cents>=1_000_000&&!q.surrender&&!q.merit)
      return deny('一萬元以上另須核對法定減輕或特殊例外。')
  }
  const detention=r.kind==='拘役'
  const minMonths=Math.max(r.months,detention?(since(q.day,'pen97')?2:1):12)
  const maxMonths=detention?12:60
  const mandatory=!!(updated&&(q.pregnant||q.day>=anniversary(q.birthDay,75)))
  const months=Math.min(maxMonths,minMonths+(detention?2:6))
  return {available:true,mandatory,months,minMonths,maxMonths,basis:refs,
    reasons:[mandatory?'同時符合緩刑條件及法定身分，應宣告緩刑。':'符合普通緩刑條件，依本案建議宣告緩刑。',
      '自判決確定日起考驗，附加刑仍須執行。']}
}
export function ordinarySuspension(q:SentenceInput):SuspensionDecision{
  const acts:CriminalAct[]=[]
  return suspension(q,acts,choose(q,acts))
}
export function recommendSentence(q:SentenceInput):Recommendation{
  const acts:CriminalAct[]=[],r=choose(q,acts)
  if(!q.suspension||r.kind!=='拘役'&&r.kind!=='有期徒刑')return r
  const review=suspension(q,acts,r)
  return {...r,...(review.available?{probationMonths:review.months}:{}),
    reasons:[...r.reasons,...review.reasons],basis:unique([...r.basis,...review.basis])}
}

export function criminalProcedure(day:number):Procedure{
  if(!dayValid(day))throw Error('刑事程序日無效。')
  const key:Source=since(day,'proc18')?'proc18':since(day,'proc13')?'proc13':since(day,'proc97')?'proc97':'proc80'
  if(!since(day,'proc80'))return {law:'刑事程序待核',judgmentDays:0,rulingDays:0,complaintDays:0,
    supplementLimit:0,supplementMonths:0,executionDays:0,transferDetentionDays:0,transferExtraDays:0,
    basis:[],notes:['保留來件，核實當時司法機關與程序。零值表示期限未核。']}
  const refs=basis(key),notes=['一般一審判決或裁定，自接到文書翌日起算上訴、抗訴期限。']
  if(key==='proc80')notes.push('免予起訴的被告可於七日內申訴。每次補充偵查一個月，次數上限待核。')
  else notes.push('輕罪酌定不起訴的被不起訴人，收件後七日內可申訴。')
  if(since(day,'proc13'))notes.push('二次補充偵查仍證據不足應不起訴。羈押期限不因休假延長。')
  if(since(day,'state18')){
    refs.push(...basis(since(day,'state25')?'state25':'state18'))
    notes.push('監委移送案退回補充調查每次一個月、至多二次。不起訴須經上級檢察院批准。')
  }
  if(key==='proc18')notes.push('留置案件移送檢察院後先行拘留，留置自動解除。拘留後十日內決定後續措施，特殊可加一至四日。')
  return {law:sources[key].title,judgmentDays:10,rulingDays:5,complaintDays:7,supplementLimit:key==='proc80'?-1:2,
    supplementMonths:1,executionDays:7,transferDetentionDays:key==='proc18'?10:0,transferExtraDays:key==='proc18'?4:0,
    basis:refs,notes}
}

// 僅判斷下一道程序。即使回傳「可執行」，仍須另有實際執行事件才能變更生死狀態。
export function deathReview(q:DeathInput):DeathReview{
  const {day,crimeDay,finalDay,orderReceivedDay}=q
  if(!dayValid(day)||!dayValid(crimeDay)||crimeDay>day)throw Error('死刑覆核時點無效。')
  const proc=criminalProcedure(day)
  const refs=[...proc.basis,...basis(since(crimeDay,'pen97')?'pen97':'pen80')]
  if(since(day,'review07'))refs.push(...basis('review07'))
  const decision=(next:DeathStep,why:string,dueDay?:number,months=0):DeathReview=>({
    next,canExecute:next==='可執行',months,...(dueDay===undefined?{}:{dueDay}),reasons:[why],basis:unique(refs)})
  if(!proc.executionDays||!since(crimeDay,'pen80'))return decision('待核','須核實當年程序與刑罰依據。')
  if(q.rejected&&(q.kind==='死刑'||q.intentionalCrimeDay===undefined&&q.resistanceDay===undefined))
    return decision('不核准','依覆核裁定交回重審或改判。')
  if(q.pregnant)return decision('停止執行','發現懷孕，立即報請依法改判。')
  if(q.error)return decision('停止執行','判決可能錯誤，立即報請裁定。')
  if(finalDay===undefined)return decision('待覆核','裁判未確定，仍須核准。')
  if(!within(finalDay,crimeDay,day))return decision('待核','核准日期有誤。')
  if(q.stoppedDay!==undefined&&!within(q.stoppedDay,finalDay,day))
    return decision('待核','須核對先前停止執行的日期。')
  const execution=(breach?:number)=>{
    if(q.rejected)return decision('不核准','執行死刑未經核准，另循審查程序。')
    if(!q.supremeApproved)return decision('待覆核','貪污、受賄死刑須最高人民法院判處或核准。')
    if(since(day,'proc97')&&q.majorMerit)return decision('停止執行','執行前有重大立功等可能改判事由，立即報請裁定。')
    if(orderReceivedDay===undefined||q.stoppedDay!==undefined&&orderReceivedDay<=q.stoppedDay)
      return decision('待簽發','須經最高人民法院院長簽發執行命令。停止事由消失後須重新簽發。')
    if(!within(orderReceivedDay,finalDay,day)||breach!==undefined&&orderReceivedDay<breach)
      return decision('待核','須核對生效裁判與執行令簽收日期。')
    const last=orderReceivedDay+proc.executionDays
    if(day>last)return decision('待核','原執行令已過交付期限，須另行報核。',last)
    return decision('可執行','已核准並收令，另查執行前檢查及檢察監督。',last)
  }
  if(q.kind==='死刑')return execution()
  if(!q.higherApproved&&!q.supremeApproved)return decision('待覆核','中級法院判死緩須由高級法院核准。')
  const old=!since(crimeDay,'pen97')
  if(since(finalDay,'review02'))refs.push(...basis('review02'))
  const announced=since(finalDay,'review02')?q.pronouncedDay:finalDay
  if(announced===undefined||!within(announced,finalDay,day))return decision('待核','須核准文書宣告或送達日期。')
  if(q.lifeWithoutParole&&!since(finalDay,'change15'))return decision('待核','原判當時尚無此項終身監禁裁判。')
  const reset=q.recommencedDay,event=q.intentionalCrimeDay
  if(event!==undefined&&!within(event,announced,day))return decision('待核','另案行為日不在可查期間。')
  if(reset!==undefined){
    refs.push(...basis('time15','pen15'))
    if(old||!since(reset,'change15')||!within(reset,announced,day)||event===undefined||
      !within(event,announced,anniversary(announced,2)-1)||reset<event||!q.verified||q.egregious&&!q.rejected)
      return decision('待核','須核對原考驗期間內另案、未執行的原因與重算裁定日期。')
  }
  const start=reset??announced,end=anniversary(start,2)
  if(old){
    if(since(day,'review87'))refs.push(...basis('review87'))
    if(q.resisted){
      const breach=q.resistanceDay
      if(breach===undefined||!within(breach,start,day)||!q.verified)
        return decision('待核','須核對抗拒改造發生時間及查證結果。',end)
      if(breach<end&&q.egregious)return execution(breach)
    }
    if(event!==undefined&&event<end&&!q.resisted)
      return decision('待核','舊法期內另案，須另查當時的抗拒改造、悔改及減刑條件。',end)
  }else if(event!==undefined&&reset===undefined&&within(event,start,end-1)){
    if(!q.verified)return decision('待核','死緩期間的故意犯罪尚未查實。',end)
    if(since(day,'change15')){
      refs.push(...basis('time15','pen15'))
      if(!q.egregious||q.rejected)return decision('重算死緩','故意犯罪未執行死刑，須依法重算並報最高人民法院備案。')
    }
    return execution(event)
  }
  if(day<end)return decision('死緩考驗','尚在二年考驗期，期滿另作裁定。',end)
  if(old&&!q.remorse){
    // 1991 年文件沒有另載施行日。只採有證據的期滿後教育及法院減刑裁定，
    // 不以「沒有悔改認定」推定抗拒，也不把判前供述當作服刑期內表現。
    if(q.educationDay!==undefined&&within(q.educationDay,Math.max(end,civilDay('1991-10-08')),day)&&
      event===undefined&&!q.resisted){
      refs.push('法（刑二）發〔1991〕28 號第二（一）項，期滿後教育及減刑')
      if(since(day,'proc97')&&day<civilDay('2013-01-01'))refs.push('1996 年修正刑事訴訟法第 210 條')
      return decision('減為無期徒刑','查無考驗期內故意犯罪或情節惡劣的抗拒改造，期滿後經教育，另行裁定減為無期徒刑。',end)
    }
    return decision('待核','舊刑法須核對悔改、期滿後教育及其他法定情形，不得因期滿直接執行。',end)
  }
  if(q.lifeWithoutParole){
    refs.push(...basis('pen15','time15'))
    if(q.majorMerit)return decision('待核','原判終身監禁與重大立功的銜接另核。',end)
    return decision('終身監禁','依原判裁定減為無期後，終身監禁，不得減刑或假釋。',end)
  }
  if(old?q.merit||q.majorMerit:q.majorMerit){
    const revised=since(crimeDay,'change11')
    if(since(day,'change11'))refs.push(...basis('change11','time11'))
    const reason=revised?'重大立功，減為二十五年。':old?'悔改且立功，十五至二十年，從減刑裁定日起算。':
      '重大立功，十五至二十年，自死緩期滿日起算。'
    return decision('減為有期徒刑',reason,end,revised?300:216)
  }
  return decision('減為無期徒刑','考驗期屆滿，依審查結果另作減刑裁定。',end)
}
