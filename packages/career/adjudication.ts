import type {FileCase} from './cases.ts'
import {eventDay,type Finding} from './evidence.ts'
import {disclose,known,officer,receive,record,unit} from './events.ts'
import {cashOf,transfer} from './finance.ts'
import {principal,trackClaim} from './proceeds.ts'
import {money,rates} from './family.ts'
import type {Society} from './society.ts'
import type {Game} from './life.ts'
import {civilDay,firstDay} from './time.ts'
import type {CriminalAct,SentenceInput} from './sentencing.ts'

// 鑑定與後來的更正分卷保存。僅採用已交付、與本人原件相符的部分。
// 詳細刑事要件只可由劇本事實或經核對的公務原件建立，沒有供玩家填寫的對應命令。
export type Assessment={
  suspension?:SentenceInput['suspension'];detention?:boolean
  severity?:'嚴重'|'特別嚴重'
  amountLarge?:boolean;majorLoss?:boolean;extraordinaryLoss?:boolean;particularlyBadImpact?:boolean
  extreme?:boolean;immediateNecessary?:boolean;lifelongNecessary?:boolean
  publicFunds?:boolean;influence?:boolean;priorArrangement?:boolean
  merit?:boolean;majorMerit?:boolean;remorse?:boolean;reducedHarm?:boolean;minor?:boolean;surrender?:boolean
  noProsecution?:boolean;doubt?:boolean;excluded?:boolean;pregnant?:boolean
  reject?:boolean;error?:boolean;stop?:boolean;resisted?:boolean;separateApproval?:boolean
  faultDay?:number;resistanceDay?:number;egregious?:boolean;afterService?:boolean;supremeProsecutorApproval?:boolean
  supports?:string[];transition82?:CriminalAct['transition82']
}
export type Report={at:number;day:number;subject:number;about:string;source:string;assessment:Assessment;corrects?:string}
// 決定、送達及執行均在已取得的材料之後。行為日仍取本人行為原件。
export function procedureDay(s:Society,c:FileCase,subject:number){
  let day=firstDay(s.w.t)
  // 首張案由也是送達文書的共同來源。另案證據不得提前或延後本人的救濟期限。
  for(const o of c.origins)if(o.subject===subject||o===c.origins[0]){
    for(const id of [o.fact,...(o.extra??[])])day=Math.max(day,s.book.facts[id]?.day??day)
  }
  for(const v of Object.values(s.book.files[c.id]?.pieces??{}))if(v.at===s.w.t&&v.evidence?.subject===subject)
    day=Math.max(day,s.book.facts[v.fact]?.day??day)
  for(const r of c.reports??[])if(r.subject===subject&&r.at===s.w.t)day=Math.max(day,r.day)
  for(let i=c.entries.length-1;i>=0&&c.entries[i].at===s.w.t;i--){
    const e=c.entries[i],f=e.source&&s.book.facts[e.source]
    if(f&&f.subject===subject)day=Math.max(day,e.day,f.day??day)
  }
  return day
}
export function assess(s:Society,c:FileCase,subject:number,about:string,text:string,assessment:Assessment,
  corrects?:string,day=Math.max(procedureDay(s,c,subject),s.book.facts[about]?.day??-Infinity)){
  const doc=s.book.files[c.id],original=s.book.facts[about]
  const existing=c.reports?.find(r=>r.source===corrects)
  if(!doc||!c.subjects.includes(subject)||!text.trim()||!original||original.at>s.w.t||
    [assessment.faultDay,assessment.resistanceDay].some(d=>d!==undefined&&(!Number.isSafeInteger(d)||d>day))||
    !Object.values(doc.pieces).some(p=>p.fact===about&&p.evidence?.subject===subject&&['原件','核實'].includes(p.kind))||
    corrects&&(!existing||existing.subject!==subject||existing.about!==about||existing.day>day||c.reports?.some(r=>r.corrects===corrects)))
    throw Error('請核對案由、原件、當事人與鑑定時間。')
  const id=c.id+'/report/'+(c.reports?.length??0),who=unit('專項核實組'),at=s.w.t
  if(doc.pieces[id]||s.book.facts[id])throw Error('鑑定原件已登記。')
  record(s,{id,at,day,kind:corrects?'補充鑑定':'專項核實',subject,actors:[who],text,links:corrects?[about,corrects]:[about]},[who])
  receive(s,c.id,{id,at,fact:id,kind:'核實',source:id,text,audience:['調查','審理','批准']})
  const r:Report={at,day,subject,about,source:id,corrects,assessment:structuredClone(assessment)}
  ;(c.reports??=[]).push(r)
  return r
}
export function reports(s:Society,c:FileCase,person:number,day:number,report=true){
  const visible=(c.reports??[]).filter(r=>r.day<=day&&r.subject===person&&s.book.files[c.id].pieces[r.source])
  if(report)for(const r of visible)disclose(s,c.id,r.source,officer(person))
  const corrected=new Set(visible.map(r=>r.corrects))
  return visible.filter(r=>!corrected.has(r.source))
}
export function weigh(rows:Finding[],files:Report[]){
  return rows.map(r=>{
    const excludes=files.filter(f=>r.facts.includes(f.about)&&f.assessment.excluded)
    if(!excludes.length)return r
    // 以能排除涉案人或整個爭點為限。單一口供不足時仍應由證據核實流程判斷。
    return {...r,liability:'澄清' as const,proceeds:0,returned:0,loss:0,grave:false,
      reasons:[...r.reasons,'專項核實排除本人責任，原認定與更正分列。'],excluded:[...r.excluded,...excludes.map(f=>f.source)]}
  })
}
// 正常生涯也可由兩套已入卷原件產生量刑材料。只認本人明知警報在先、同一工程簽辦在後的事故。
// 有轉手、反證、其他標段或尚無核定損害時，不推定收受利益導致事故。
export function reviewImpact(s:Society,c:FileCase,rows:Finding[]){
  for(const r of rows){
    if(r.liability!=='利益交換'||!r.intervention)continue
    const docs=rows.filter(v=>v.subject===r.subject&&['失職','利益交換'].includes(v.liability)).flatMap(v=>v.facts)
      .map(k=>s.book.facts[k])
    const sign=docs.find(f=>f.kind==='簽辦'&&f.subject===r.subject&&f.work!==undefined&&f.links?.includes(r.intervention!))
    if(!sign||sign.office?.holder!==officer(r.subject))continue
    const incident=docs.find(f=>f.kind==='工程事故'&&f.work===sign.work&&f.subject===r.subject&&
      f.links?.includes(sign.id)&&f.conduct?.grave&&f.conduct.harm&&f.conduct.omitted&&
      (f.conduct.noticeAt??Infinity)<=sign.at&&f.at>=sign.at)
    if(!incident)continue
    const contract=s.works[sign.work!]?.contract,chain=incident.conduct?.chain
    const loss=rows.find(v=>v.subject===r.subject&&v.liability==='失職'&&v.disposition===sign.id&&
      v.facts.includes(incident.id)&&v.grave&&v.loss>0)
    if(contract&&(!chain||!loss||chain.contract!==contract.source||chain.decision!==sign.id))continue
    if(!contract&&docs.some(f=>f.kind==='工程追蹤'&&f.subject===r.subject&&f.work===sign.work&&f.at<=incident.at))continue
    const paid=docs.find(f=>f.deal===sign.deal&&f.payment&&f.subject===r.subject&&r.facts.includes(f.id))
    if(!paid||contract&&contract.firm!==paid.payment?.from||c.reports?.some(v=>v.about===paid.id))continue
    const wide=incident.conduct?.impact==='跨地區'
    const affected=chain?s.book.facts[chain.reaction].conduct?.affected??0:0
    const severe=incident.conduct?.harm==='特別重大'&&(!contract||affected>=3000&&loss!.loss>=150_000_000)
    const extreme=severe&&wide
    const sought=docs.some(f=>f.kind==='主動索求'&&f.subject===r.subject&&f.deal===sign.deal)
    const repeat=docs.find(f=>f.subject===r.subject&&f.kind==='帶險放行'&&f.work===sign.work&&
      f.at>sign.at&&f.at<incident.at&&chain&&f.links?.includes(chain.opening))
    const deliberate=sought&&paid.at<=sign.at&&r.returned===0&&(!contract||!!repeat)
    const supports=chain?[incident.id,...Object.values(chain),...(repeat?[repeat.id]:[])]:undefined
    assess(s,c,r.subject,paid.id,'專項核查比對警報、本人簽辦、工程缺口及事故原件，確認違規放行與'+
      (wide?'跨區':'當地')+'損失相關。'+(loss?'實損 '+money(loss.loss)+'，影響 '+affected+' 戶。':'')+
      (repeat?'本人收到複測報告後再度同意維持運轉。':'')+'刑度及法定排除情形另行審查。',
      {severity:severe?'特別嚴重':'嚴重',majorLoss:true,extraordinaryLoss:severe,
        particularlyBadImpact:extreme,extreme,immediateNecessary:extreme&&deliberate,
        lifelongNecessary:extreme&&!deliberate&&!!repeat,supports})
  }
}
export type CriminalContext={
  trial?:number;investigation?:number;charged?:number;confession?:number
  repaid?:boolean;restitution?:number;minor?:boolean
}
export function criminalInput(s:Society,c:FileCase,id:number,rows:Finding[],day:number,ctx:CriminalContext={}){
  const p=s.w.people[id],proofs=reports(s,c,id,day),acts:CriminalAct[]=[]
  const set:Assessment={}
  const mine=weigh(rows.filter(r=>r.subject===id),proofs)
  const losses=mine.filter(r=>r.liability==='失職'&&r.grave&&r.loss>0)
  const present=(ref:string)=>mine.some(r=>r.liability!=='澄清'&&r.liability!=='未證實'&&r.facts.includes(ref))
  const credited=new Set<string>()
  let doubts=false
  for(const r of mine){
    if(r.proceeds<=0||!['利益交換','收受'].includes(r.liability))continue
    const material=r.facts.map(x=>s.book.facts[x])
    const payments=material.filter(f=>f.payment&&['利益款項','收受財物','第三方代付','挪取公款'].includes(f.kind))
    for(const paid of payments){
    const receipt=r.receipts?.find(a=>a.fact===paid.id)
    if(credited.has(paid.id)||r.receipts&&!receipt||!receipt&&payments.length!==1)continue
    const cents=receipt?.proceeds??r.proceeds
    if(!cents||cents>paid.payment!.cents||cents>r.proceeds)continue
    credited.add(paid.id)
    const items=proofs.filter(x=>(x.about===paid.id||r.facts.includes(x.about)&&!s.book.facts[x.about].payment)&&
      (!x.assessment.supports||x.assessment.supports.every(present)&&losses.some(l=>l.disposition===r.disposition)))
    const a:Assessment=Object.assign({},...items.map(x=>x.assessment))
    Object.assign(set,a)
    if(a.excluded)continue
    if(a.doubt)doubts=true
    const deal=paid.deal&&s.deals.rows.find(d=>d.id===paid.deal)
    const solicited=material.some(f=>f.kind==='主動索求'&&f.subject===id&&f.deal===paid.deal)
    const agreement=material.find(f=>f.kind==='達成約定'&&f.actors.includes(officer(id))&&f.deal===paid.deal)
    const intervene=material.find(f=>f.id===r.intervention&&f.deal===paid.deal)
    const at=Math.max(paid.at,intervene?.at??paid.at,agreement?.at??paid.at)
    const serving=(t:number)=>p.terms.some(x=>x.from<=t&&t<(x.to??Infinity))
    const official=serving(at),left=p.departure&&p.departure.at<=paid.at?p.departure:undefined
    const retired=!!left&&['退休','提前退休','病退'].includes(left.reason)
    const deferred=!!left&&!official&&!!agreement?.conduct?.deferred&&!!intervene&&!!r.outcome&&
      serving(agreement.at)&&serving(intervene.at)&&agreement.at<=intervene.at&&intervene.at<left.at
    const connection=intervene?.conduct?.mediation
    const lobby=intervene?.kind==='關說'
    const usedOffice=lobby?connection==='職務工作聯繫'||connection==='隸屬制約':
      !!intervene?.office||!!agreement?.office||!!a.publicFunds
    const aggravated:NonNullable<CriminalAct['aggravations']>=[]
    if(deal&&deal.target.kind==='人事推薦'&&r.intervention)aggravated.push('謀取職務提拔調整')
    if(a.majorLoss&&r.intervention)aggravated.push('謀取不正當利益致損失')
    if(a.particularlyBadImpact)aggravated.push('惡劣影響或嚴重後果')
    const refunded=material.some(f=>f.kind==='退還款項'&&paid&&f.links?.includes(paid.id)&&f.at===paid.at)
    acts.push({id:paid.id,offense:a.publicFunds?'貪污':a.influence?'利用影響力受賄':'受賄',
      day:eventDay(s,{...r,conductAt:at,facts:[paid.id,...(agreement?[agreement.id]:[]),...(intervene?[intervene.id]:[])]}),
      cents,received:true,official,usedOffice,
      intent:!!agreement||solicited||!!a.publicFunds,forBenefit:!!agreement||!!intervene,solicited,
      improper:!!intervene,mediated:lobby&&!(connection==='隸屬制約'&&day>=civilDay('2003-11-13')),
      influence:a.influence,priorArrangement:a.priorArrangement??deferred,retired,transition82:a.transition82,
      publicProperty:a.publicFunds,returnedPromptly:refunded&&!agreement&&!intervene,
      serious:!!a.severity||r.grave,exceptional:a.severity==='特別嚴重',majorLoss:a.majorLoss,
      extraordinaryLoss:a.extraordinaryLoss,particularlyBadImpact:a.particularlyBadImpact,largeAmount:a.amountLarge,
      aggravations:aggravated})
    }
  }
  if(!acts.length)for(const loss of losses){
    const sign=loss.disposition?s.book.facts[loss.disposition]:undefined
    const incident=loss.facts.map(k=>s.book.facts[k]).find(f=>f.conduct?.chain?.decision===sign?.id&&f.kind==='工程事故')
    if(!sign||!incident?.conduct?.chain||!sign.office||!['帶險放行','簽辦'].includes(sign.kind))continue
    const post=p.terms.find(t=>t.from===sign.office!.from&&t.from<=sign.at&&sign.at<(t.to??Infinity))
    const seat=post&&s.w.seats[post.seat]
    acts.push({id:sign.id,offense:'濫用職權',day:sign.day??firstDay(sign.at),cents:0,lossCents:loss.loss,
      lossDay:incident.day??firstDay(incident.at),government:!!seat&&!seat.party,official:!!seat,
      usedOffice:sign.office.holder===officer(id),intent:true,received:false,majorLoss:true})
  }
  const proven=acts.length>0&&!doubts
  const input:SentenceInput={acts,day,suspension:set.suspension,birthDay:firstDay(p.birth),proven,pregnant:set.pregnant,
    surrender:set.surrender,merit:set.merit||set.majorMerit,confessed:ctx.confession!==undefined,
    remorse:set.remorse??(ctx.confession!==undefined&&!!ctx.repaid),repaid:ctx.repaid,reducedHarm:set.reducedHarm,
    minor:set.minor??ctx.minor,beforeCharge:ctx.charged===undefined||
      ctx.restitution!==undefined&&ctx.restitution<ctx.charged&&ctx.confession!==undefined&&ctx.confession<ctx.charged,
    extreme:set.extreme,immediateNecessary:set.immediateNecessary&&(!set.supports||
      !ctx.repaid&&!set.remorse&&!set.surrender&&!set.merit&&!set.majorMerit&&!set.reducedHarm),
    lifelongNecessary:set.lifelongNecessary,
    courtDay:ctx.trial,chargedDay:ctx.charged,investigationDay:ctx.investigation,supremeProsecutorApproval:set.supremeProsecutorApproval}
  return {input,set,losses}
}

// 收繳只按辨識出的原給付計算，按來源防止並案、再審及刑事執行重複收取。
export type Collection={
  id:string;person:number;original:string;charged:number;taken:number;kind:'追繳'|'罰金'|'沒收';items:string[]
  property?:string;active:boolean;last?:number;orders?:Record<string,number>
}
type PaymentBook={charges:Record<string,Collection>;serial:number}
export const treasury=():PaymentBook=>({charges:{},serial:0})
const isMine=(s:Society,id:number):s is Game=>id===s.w.player&&'holdings' in s
// 自治戶沒有完整的個人分帳。曾經親收不能證明日後家庭合計帳中還有同一筆錢。
function individualBalance(s:Society,id:number,fine:boolean){
  const f=s.families[id]
  if(!f||f.spouse||f.children.length||f.arrangement||f.contributions||f.linked||
    f.changes.some(([,text])=>/成家|離婚|分居|喪偶|配偶|子女/.test(text)))return 0
  return Math.max(0,f.cash-f.debt-(f.unpaid??0)-(fine?6*rates(s.w.t)[1]:0))
}
type Execution={day:number;source?:string}
function receipt(s:Society,refs:string[],order?:Execution){
  const links=order?.source?[...new Set([...refs,order.source])]:refs
  const day=Math.max(firstDay(s.w.t),order?.day??-Infinity,...links.map(k=>s.book.facts[k]?.day??-Infinity))
  return {links,day}
}
export function obligation(s:Society,id:number,original:string,cents:number,kind:Collection['kind']='追繳',order?:Execution){
  if(!Number.isSafeInteger(cents)||cents<0||!s.w.people[id]||!s.book.facts[original])throw Error('金額或追繳來源待核。')
  const subject=s.book.facts[original].subject
  if(kind!=='追繳'&&subject!==undefined&&subject!==id)throw Error('請核對本人裁判。')
  const charges=s.cases.treasury.charges,key=id+'/'+kind+'/'+original
  if(kind==='追繳')cents=Math.min(cents,principal(s,original,id))
  const a:Collection=charges[key]??={id:key,person:id,original,kind,taken:0,charged:cents,items:[],active:cents>0}
  if(kind==='追繳')trackClaim(s,original,key)
  if(a.taken>cents)restorePayment(s,a,cents,order)
  a.active=cents>0
  a.charged=cents
  return a
}
export function collectPayment(s:Society,a:Collection,voluntary=false,limit=a.charged,order?:Execution){
  const book=s.cases.treasury
  if(book.charges[a.id]!==a||!Number.isSafeInteger(limit)||!a.active||a.taken>=a.charged||s.w.people[a.person].death)return 0
  const who=officer(a.person),treasure=unit('財政專戶'),id='collection-'+(book.serial+1)
  const cap=a.kind==='追繳'?principal(s,a.original,a.person):a.charged
  const due=Math.min(a.charged,cap,limit)-a.taken,at=s.w.t,f=s.book.facts[a.original]
  if(due<=0)return 0
  const when=receipt(s,[a.original],order)
  const asset=a.kind==='追繳'&&!a.taken&&!voluntary&&due===f.payment?.cents&&isMine(s,a.person)?
    s.holdings.items.find(v=>v.closed===undefined&&v.events[0]===a.original&&
      v.titles.at(-1)!.shares.some(h=>h.owner===who&&h.percent===100)):undefined
  if(asset){
    if(!record(s,{id,kind:'原物追繳',at,...when,actors:[who,treasure],text:'經核實的原物已交付。'},[who,treasure]))return 0
    book.serial++
    asset.closed=at
    asset.events.push(id)
    a.property=asset.id
    a.taken+=due
    a.items.push(id)
    return due
  }
  // 本人個人戶另查原收據。罰金不以原收款為限，劇本另留半年基本生活費。
  const traceable=f.payment?.to===who?f.payment.cents-a.taken:0
  const available=isMine(s,a.person)?Infinity:a.kind==='罰金'?individualBalance(s,a.person,true):
    a.kind==='追繳'?Math.min(traceable,individualBalance(s,a.person,false)):0
  if(available<=0)return 0
  const cents=Math.max(0,Math.min(due,cashOf(s,who),available))
  if(!cents)return 0
  const text=(voluntary?'主動繳回':a.kind)+' '+money(cents)+'，限本人財產。'
  if(!transfer(s,{id,from:who,to:treasure,cents,kind:voluntary?'主動繳回':a.kind,text,...when}))return 0
  book.serial++
  a.items.push(id);a.taken+=cents;a.last=at
  return cents
}
export function restorePayment(s:Society,a:Collection,cents=0,order?:Execution){
  const book=s.cases.treasury
  if(book.charges[a.id]!==a||!Number.isSafeInteger(cents)||cents<0||cents>a.charged)throw Error('請核對更正的原單和金額。')
  const diff=a.taken-cents
  let returned=false
  if(diff>0){
    const who=officer(a.person),from=unit('財政專戶'),id='restitution-'+(book.serial+1)
    const when=receipt(s,a.items.slice(),order)
    if(a.property){
      // 原物不能分割。改判部分追繳時先發還整件，再只按改判餘額收款，不另付現金差額。
      const asset=isMine(s,a.person)?s.holdings.items.find(v=>v.id===a.property&&v.closed!==undefined):undefined
      if(!asset){
        // 身後續核只重建機關資料。實物清冊不隨案轉移，須另核繼承權，不能折算成個人存款。
        if(s.w.people[a.person].death)return
        throw Error('待核對原物及交付紀錄。')
      }
      if(!record(s,{id,kind:'發還原物',at:s.w.t,...when,actors:[who,from],text:'更正後發還原物。'},[who,from]))return
      delete asset.closed
      delete a.property
      asset.events.push(id)
      returned=true
    }else if(!transfer(s,{id,from,to:who,cents:diff,kind:'退還'+a.kind,text:'更正後退還 '+money(diff)+'。',...when}))return
    book.serial++
    a.taken=returned?0:cents
    a.items.push(id)
  }
  a.charged=cents
  a.active=cents>0
  if(returned&&cents>0)collectPayment(s,a,false,cents,order)
}

// 認定按已調得的證據計算。執行另核原件，即使機關尚未取得退還憑證，也不對同一給付再收一次。
export function recoverable(s:Society,person:number,rows:Finding[],limit=Number.MAX_SAFE_INTEGER){
  const lines:{source:string;key:string;amount:number;taken:number}[]=[]
  for(const r of rows){
    if(r.subject!==person||r.proceeds<=r.returned||limit<=0||!['收受','利益交換'].includes(r.liability))continue
    let outstanding=r.proceeds-r.returned
    const receipts=r.receipts??r.facts.map(fact=>({fact,proceeds:s.book.facts[fact]?.payment?.cents??0,returned:0}))
    for(const {fact:source,proceeds,returned} of receipts){
      if(outstanding<=0||limit<=0)break
      const f=s.book.facts[source]
      if(!f?.payment||!['利益款項','收受財物','第三方代付','挪取公款'].includes(f.kind))continue
      const key=person+'/追繳/'+source
      if(lines.some(x=>x.key===key))continue
      const amount=Math.min(outstanding,limit,proceeds-returned,principal(s,source,person))
      if(amount<=0)continue
      lines.push({source,key,amount,taken:Math.min(amount,s.cases.treasury.charges[key]?.taken??0)})
      outstanding-=amount
      limit-=amount
    }
  }
  return lines
}
// 同人同單有數卷時，按各卷仍有效的最高額執行一次。重查只替換本卷，不能撤回另卷尚有效的追繳。
export function recovery(s:Society,person:number,rows:Finding[],previous:string[],limit:number,voluntary=false,file?:string,order?:Execution){
  const keys:string[]=[],charges=s.cases.treasury.charges
  for(const {source,amount,key} of recoverable(s,person,rows,limit)){
    const orders={...charges[key]?.orders}
    if(file)orders[file]=voluntary?Math.max(orders[file]??0,amount):amount
    const a=obligation(s,person,source,Math.max(amount,...Object.values(orders)),'追繳',order)
    if(file)a.orders=orders
    collectPayment(s,a,voluntary,amount,order)
    keys.push(a.id)
  }
  for(const key of previous)if(!keys.includes(key)){
    // 重查中主動繳回另一筆，不得在正式更正前丟失舊單或提前發還。
    if(voluntary){keys.push(key);continue}
    const a=charges[key]
    if(!a||a.person!==person||a.kind!=='追繳')continue
    const orders={...a.orders}
    if(file)delete orders[file]
    restorePayment(s,a,Math.max(0,...Object.values(orders)),order)
    if(a.orders)a.orders=orders
  }
  return keys
}
