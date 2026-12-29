import type {FileCase} from './cases.ts'
import type {Finding} from './evidence.ts'
import {disclose,known,officer,receive,record,unit} from './events.ts'
import {cashOf,transfer} from './finance.ts'
import {money} from './family.ts'
import type {Society} from './society.ts'
import type {Game} from './life.ts'
import {firstDay} from './time.ts'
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
  reject?:boolean;error?:boolean;stop?:boolean;resisted?:boolean
  faultDay?:number;egregious?:boolean;afterService?:boolean;supremeProsecutorApproval?:boolean
}
export type Report={at:number;day:number;subject:number;about:string;source:string;assessment:Assessment;corrects?:string}
export function assess(s:Society,c:FileCase,subject:number,about:string,text:string,assessment:Assessment,
  corrects?:string,day=firstDay(s.w.t)){
  const doc=s.book.files[c.id],original=s.book.facts[about]
  const existing=c.reports?.find(r=>r.source===corrects)
  if(!doc||!c.subjects.includes(subject)||!text.trim()||!original||original.at>s.w.t||
    !Object.values(doc.pieces).some(p=>p.fact===about&&p.evidence?.subject===subject&&['原件','核實'].includes(p.kind))||
    corrects&&(!existing||existing.subject!==subject||existing.about!==about||existing.day>day||c.reports?.some(r=>r.corrects===corrects)))
    throw Error('請核對案由、原件、當事人與鑑定時間。')
  const id=c.id+'/report/'+(c.reports?.length??0),who=unit('專項核實組'),at=s.w.t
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
    if(!incident||docs.some(f=>f.kind==='工程追蹤'&&f.subject===r.subject&&f.work===sign.work&&f.at<=incident.at))continue
    const paid=docs.find(f=>f.deal===sign.deal&&f.payment&&f.subject===r.subject&&r.facts.includes(f.id))
    if(!paid||c.reports?.some(v=>v.about===paid.id))continue
    const wide=incident.conduct?.impact==='跨地區',extreme=incident.conduct?.harm==='特別重大'&&wide
    const sought=docs.some(f=>f.kind==='主動索求'&&f.subject===r.subject&&f.deal===sign.deal)
    const deliberate=sought&&paid.at<=sign.at&&r.returned===0
    assess(s,c,r.subject,paid.id,'專項核查比對警報、本人簽辦、工程缺口及事故原件，確認違規放行與'+
      (wide?'跨區':'當地')+'損失相關。刑度及法定排除情形另行審查。',
      {severity:extreme?'特別嚴重':'嚴重',majorLoss:true,extraordinaryLoss:extreme,
        particularlyBadImpact:wide,extreme,immediateNecessary:extreme&&deliberate,lifelongNecessary:extreme&&!deliberate})
  }
}
export type CriminalContext={
  trial?:number;investigation?:number;charged?:number;confession?:number
  repaid?:boolean;restitution?:number;minor?:boolean
}
export function criminalInput(s:Society,c:FileCase,id:number,rows:Finding[],day:number,ctx:CriminalContext={}){
  const p=s.w.people[id],proofs=reports(s,c,id,day),acts:CriminalAct[]=[]
  const set:Assessment={}
  let doubts=false
  for(const r of rows){
    if(r.subject!==id||r.proceeds<=0||!['利益交換','收受'].includes(r.liability))continue
    const items=proofs.filter(x=>r.facts.includes(x.about))
    const a:Assessment=Object.assign({},...items.map(x=>x.assessment))
    Object.assign(set,a)
    if(a.excluded)continue
    if(a.doubt)doubts=true
    const material=r.facts.map(x=>s.book.facts[x])
    const paid=material.find(f=>f.payment&&['利益款項','收受財物','第三方代付','挪取公款'].includes(f.kind))
    const deal=paid?.deal&&s.deals.rows.find(d=>d.id===paid.deal)
    const solicited=material.some(f=>f.kind==='主動索求'&&f.subject===id)
    const agreement=material.find(f=>f.kind==='達成約定'&&f.actors.includes(officer(id)))
    const official=p.terms.some(x=>x.from<=r.conductAt&&r.conductAt<(x.to??Infinity))
    const intervene=material.find(f=>f.id===r.intervention)
    const usedOffice=!!intervene&&!!intervene.office||!!agreement?.office||!!a.publicFunds
    const aggravated:NonNullable<CriminalAct['aggravations']>=[]
    if(deal&&deal.target.kind==='人事推薦'&&r.intervention)aggravated.push('謀取職務提拔調整')
    if(a.majorLoss&&r.intervention)aggravated.push('謀取不正當利益致損失')
    if(a.particularlyBadImpact)aggravated.push('惡劣影響或嚴重後果')
    const refunded=material.some(f=>f.kind==='退還款項'&&paid&&f.links?.includes(paid.id)&&f.at===paid.at)
    acts.push({id:paid?.id??r.group,offense:a.publicFunds?'貪污':a.influence?'利用影響力受賄':'受賄',
      day:firstDay(r.conductAt),cents:r.proceeds,received:!!paid,official,usedOffice,
      intent:!!agreement||solicited||!!a.publicFunds,forBenefit:!!agreement||!!intervene,solicited,
      improper:!!intervene,mediated:intervene?.kind==='關說',influence:a.influence,priorArrangement:a.priorArrangement,
      publicProperty:a.publicFunds,returnedPromptly:refunded&&!agreement&&!intervene,
      serious:!!a.severity||r.grave,exceptional:a.severity==='特別嚴重',majorLoss:a.majorLoss,
      extraordinaryLoss:a.extraordinaryLoss,particularlyBadImpact:a.particularlyBadImpact,largeAmount:a.amountLarge,
      aggravations:aggravated})
  }
  const proven=acts.length>0&&!doubts
  const input:SentenceInput={acts,day,suspension:set.suspension,birthDay:firstDay(p.birth),proven,pregnant:set.pregnant,
    surrender:set.surrender,merit:set.merit||set.majorMerit,confessed:ctx.confession!==undefined,
    remorse:set.remorse||ctx.confession!==undefined&&!!ctx.repaid,repaid:ctx.repaid,reducedHarm:set.reducedHarm,
    minor:set.minor??ctx.minor,beforeCharge:ctx.charged===undefined||
      ctx.restitution!==undefined&&ctx.restitution<ctx.charged&&ctx.confession!==undefined&&ctx.confession<ctx.charged,
    extreme:set.extreme,immediateNecessary:set.immediateNecessary,lifelongNecessary:set.lifelongNecessary,
    courtDay:ctx.trial,chargedDay:ctx.charged,investigationDay:ctx.investigation,supremeProsecutorApproval:set.supremeProsecutorApproval}
  return {input,set}
}

// 收繳只按辨識出的原給付計算，按來源防止並案、再審及刑事執行重複收取。
export type Collection={
  id:string;person:number;original:string;charged:number;taken:number;kind:'追繳'|'罰金'|'沒收';items:string[]
  property?:string;active:boolean;last?:number
}
type PaymentBook={charges:Record<string,Collection>;serial:number}
export const treasury=():PaymentBook=>({charges:{},serial:0})
const isMine=(s:Society,id:number):s is Game=>id===s.w.player&&'holdings' in s
export function obligation(s:Society,id:number,original:string,cents:number,kind:Collection['kind']='追繳'){
  if(!Number.isSafeInteger(cents)||cents<0||!s.w.people[id]||!s.book.facts[original])throw Error('金額或追繳來源待核。')
  const charges=s.cases.treasury.charges,key=id+'/'+kind+'/'+original
  const a:Collection=charges[key]??={id:key,person:id,original,kind,taken:0,charged:cents,items:[],active:true}
  a.active=true
  a.charged=cents
  return a
}
export function collectPayment(s:Society,a:Collection,voluntary=false){
  if(!a.active||a.taken>=a.charged||s.w.people[a.person].death)return 0
  const who=officer(a.person),treasure=unit('財政專戶'),id='collection-'+(++s.cases.treasury.serial)
  const due=a.charged-a.taken,at=s.w.t,f=s.book.facts[a.original]
  const asset=isMine(s,a.person)?s.holdings.items.find(v=>v.closed===undefined&&v.events[0]===a.original&&
    v.titles.at(-1)!.shares.some(h=>h.owner===who&&h.percent===100)):undefined
  if(asset&&due===f.payment?.cents&&!voluntary){
    record(s,{id,kind:'原物追繳',at,actors:[who,treasure],text:'經核實的原物已交付。',links:[a.original]},[who,treasure])
    asset.closed=at
    asset.events.push(id)
    a.property=asset.id
    a.taken+=due
    a.items.push(id)
    return due
  }
  // 自治家庭的合計帳含有家屬合法收入，只能直接追繳能核到本人收取且尚有餘額的給付。
  const traceable=f.payment?.to===who?f.payment.cents:0
  const cents=Math.max(0,Math.min(due,cashOf(s,who),isMine(s,a.person)?Infinity:traceable-a.taken))
  if(!cents)return 0
  const text=(voluntary?'主動繳回':a.kind)+' '+money(cents)+'，限本人財產。'
  transfer(s,{id,from:who,to:treasure,cents,kind:voluntary?'主動繳回':a.kind,text,links:[a.original]})
  a.items.push(id);a.taken+=cents;a.last=at
  return cents
}
export function restorePayment(s:Society,a:Collection,cents=0){
  const diff=a.taken-cents
  if(diff>0){
    const who=officer(a.person),from=unit('財政專戶'),id='restitution-'+(++s.cases.treasury.serial)
    const asset=isMine(s,a.person)?s.holdings.items.find(v=>v.id===a.property&&v.closed!==undefined):undefined
    if(asset&&cents===0){
      record(s,{id,kind:'發還原物',at:s.w.t,actors:[who,from],text:'更正後發還原物。',links:[...a.items]},[who,from])
      delete asset.closed
      delete a.property
      asset.events.push(id)
    }else transfer(s,{id,from,to:who,cents:diff,kind:'退還追繳',text:'更正後退還 '+money(diff)+'。',links:a.items.slice()})
    a.taken-=diff
    a.items.push(id)
  }
  a.charged=cents
  a.active=cents>0
}
export function recovery(s:Society,person:number,rows:Finding[],previous:string[],limit:number,voluntary=false){
  const keys:string[]=[]
  for(const r of rows){
    if(r.subject!==person||r.proceeds<=r.returned||limit<=0||['澄清','未證實'].includes(r.liability))continue
    let outstanding=r.proceeds-r.returned
    for(const source of r.facts){
      const f=s.book.facts[source]
      if(!f.payment||!['利益款項','收受財物','第三方代付','挪取公款'].includes(f.kind))continue
      const key=person+'/追繳/'+source
      if(keys.includes(key))continue
      const amount=Math.min(outstanding,limit,f.payment.cents)
      if(amount<=0)break
      const a=obligation(s,person,source,amount)
      if(a.taken>amount)restorePayment(s,a,amount)
      collectPayment(s,a,voluntary)
      keys.push(a.id)
      outstanding-=amount
      limit-=amount
    }
  }
  if(!voluntary)for(const key of previous)if(!keys.includes(key))restorePayment(s,s.cases.treasury.charges[key])
  return keys
}
