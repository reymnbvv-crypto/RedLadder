import {acquire,testimonySource} from './acquisition.ts'
import type {FileCase,Issue,Origin} from './cases.ts'
import {meetingPlace} from './council.ts'
import {accountOwner,collect,duty,family,known,officer,readFile,receive,tenure,type Actor,type Exhibit,type Fact} from './events.ts'
import type {RequestTarget} from './influence.ts'
import {originDeal} from './interests.ts'
import {conflicts,local,provincial,regionKey} from './officials.ts'
import type {Society} from './society.ts'
import {date,firstDay} from './time.ts'
import {topicOf} from './works.ts'

// 已取得的原件若有實際日，應按該日的版本。舉報日期、調卷日期及後來的退款不能取代行為日。
export function eventDay(s:Society,r:Finding){
  let day=firstDay(r.conductAt)
  for(const ref of r.facts){
    const f=s.book.facts[ref]
    if(f?.at!==r.conductAt||f.day===undefined||f.subject!==undefined&&f.subject!==r.subject)continue
    if(['職權干預','關說','簽辦','達成約定','第三方代付','主動索求','挪取公款','利益款項','收受財物','政治引薦','違規經商',
      '私下施壓','干預案件','工程事故','工程未達標','任後回查','隱患未報'].includes(f.kind))day=Math.max(day,f.day)
  }
  return day
}

export type Channel='查帳'|'談話'|'職權'|'現場'|'反證'
export type Conduct={
  mediation?:'職務工作聯繫'|'隸屬制約'|'私人往來';deferred?:boolean;affected?:number
  chain?:{warning:string;decision:string;opening:string;contract:string;damage:string;reaction:string}
  role?:'主責'|'主管'|'承辦'|'督辦'|'原議'|'簽辦'|'施壓'|'經營'
  noticeAt?:number;omitted?:boolean;loss?:number;grave?:boolean;refutes?:string[]
  harm?:'重大'|'特別重大';impact?:'跨地區'|'當地'
}
export type EvidenceRecord={
  group:string;channel:Channel|'受理'|'送件'
  witness?:Actor;learned?:number;how?:'親歷'|'通知'|'告知'|'公告'|'傳聞'
  claim?:'知情'|'不知情';claimAt?:number;subject?:number;outcome?:boolean;refundOf?:string;validOffice?:boolean
}
export type Finding={
  subject:number;issue:Issue;liability:'未證實'|'澄清'|'失職'|'收受'|'利益交換'|'干預案件'|'違規經商'|'誣告陷害'|'打擊報復'
  reasons:string[];facts:string[];pieces:string[];sources:string[]
  proceeds:number;returned:number;loss:number;conductAt:number;grave:boolean
  group:string;references:{piece:string;fact:string;at:number;source:string}[]
  disputed:string[];excluded:string[]
  receipts?:{fact:string;proceeds:number;returned:number}[]
  benefits:Actor[];knownAt?:number;intervention?:string;disposition?:string;outcome?:boolean
}

const denied=()=>Error('尚未獲准調查或提交這份材料。')
const audience:Exhibit['audience']=['調查','審理','批准']
type Entry=Exhibit&{evidence:EvidenceRecord}
function entries(s:Society,c:FileCase){
  const doc=s.book.files[c.id]
  if(!doc)throw denied()
  // 併入的舊卷可能比本卷更早取得原件。同一來源採最早取得的可採材料。
  return Object.values(doc.pieces).filter((p):p is Entry=>!!p.evidence&&p.at<=s.w.t).sort((a,b)=>a.at-b.at)
}
const referrals=new Set(['協查回函','正式反映','指定移送','關聯案件','審計移送','巡視移交','巡察移交','派駐移交','自報'])
// 獨立收據沿收件規則按受益人、收款人及經手人定位。只用於分卷，不推定本人知情或收受。
function receiptSubject(f:Fact){
  if(f.subject!==undefined||!f.payment||f.deal||f.work!==undefined)return f.subject
  return accountOwner(f.payment.benefit)??accountOwner(f.payment.to)??accountOwner(f.office?.holder)
}
export function originGroup(s:Society,o:Origin){
  if(o.deal!==undefined)return '往來/'+o.deal
  if(o.work!==undefined)return '工程/'+o.work
  // 同一筆獨立收付款可先遭抽查、後被反映。此處只歸併卷內爭點，原件仍需分別取得。
  const f=s.book.facts[o.fact]
  if(f&&referrals.has(f.kind)&&o.issue!=='干預案件'){
    const refs=new Set([...(f.links??[]),...(o.extra??[])].filter(id=>{
      const r=s.book.facts[id]
      return r?.payment&&(receiptSubject(r)??o.subject)===o.subject
    }))
    if(refs.size===1)return '原件/'+Array.from(refs)[0]
    if(refs.size>1)return '原件/'+o.fact+'/本人/'+o.subject
  }
  return '原件/'+o.fact
}
function permit(s:Society,c:FileCase,id?:number){
  const initial=['初核','立案','調查','核對'].includes(c.stage)
  if(!initial&&(id!==undefined||!['申辯','審理','批准','司法','執行'].includes(c.stage)))throw denied()
  if(id===undefined)return
  if(duty(s,c.id,id)!=='調查'||c.subjects.some(p=>p===id||conflicts(s.w,id,p)))throw denied()
  // 當事人以外，牽線人、實際簽辦人及本人家庭受益者亦須迴避。
  for(const o of c.origins){
    const deal=originDeal(s,o)
    if(deal&&(deal.actor===id||deal.broker===id||deal.signedBy===id||personal(id,deal.benefit)))throw denied()
    if([o.fact,...(o.extra??[])].some(ref=>s.book.facts[ref]?.actors.some(a=>personal(id,a))))throw denied()
  }
}
function insert(s:Society,c:FileCase,entry:Omit<Entry,'id'|'audience'|'at'>,investigator?:number){
  const doc=s.book.files[c.id]
  // 保留移入材料的原編號與轉述鏈。本卷只延續自己的最大流水號，容許分案後缺號。
  const prefix=c.id+'/evidence/'
  let serial=0
  for(const key in doc.pieces){
    if(!key.startsWith(prefix))continue
    const n=Number(key.slice(prefix.length))
    if(Number.isSafeInteger(n)&&n>=serial)serial=n+1
  }
  const id=prefix+serial
  const piece:Entry={...entry,id,at:s.w.t,audience}
  if(investigator===undefined)receive(s,c.id,piece)
  else collect(s,c.id,investigator,piece)
  return id
}

// 收件只登記線索，沒有取得原帳、簽辦或其他人在場的證明。
export function admitOrigin(s:Society,c:FileCase,o:Origin){
  const fact=s.book.facts[o.fact],key=originGroup(s,o),all=entries(s,c)
  if(!fact||fact.at>o.at||o.at>s.w.t)throw denied()
  const via=o.via&&s.book.files[c.id].pieces[o.via]
  if(all.some(p=>p.evidence.channel==='受理'&&p.evidence.group===key&&p.fact===o.fact&&p.evidence.subject===o.subject))return
  const parent=via&&via.fact===o.fact?via:undefined
  insert(s,c,{kind:parent?'轉述':'證言',fact:o.fact,source:parent?.source??o.fact,via:parent?.id,
    text:o.cause+'所涉「'+o.issue+'」待查。',evidence:{group:key,subject:o.subject,channel:'受理'}})
}

export function relay(s:Society,c:FileCase,piece:string,by:Actor,investigator?:number){
  permit(s,c,investigator)
  const all=entries(s,c),prior=all.find(e=>e.id===piece)
  if(!prior||investigator!==undefined&&!readFile(s,c.id,investigator).some(row=>row.id===piece))throw denied()
  const previous=all.find(e=>e.kind==='轉述'&&e.evidence.witness===by&&e.source===prior.source&&e.fact===prior.fact)
  if(previous)return previous.id
  return insert(s,c,{fact:prior.fact,source:prior.source,via:piece,kind:'轉述',
    text:'轉述已有材料，尚須核對原始來源。',evidence:{group:prior.evidence.group,channel:'受理',witness:by}},investigator)
}

const benefits=new Set(['第三方代付','利益款項','收受財物'])
const refunds=new Set(['退還代付','退還款項','退還實物'])
// 到件日仍決定現行程序。僅以同一當事人、行為期間明確的原收據核對當時職務，不能認定已知情。
export function originConductAt(s:Society,o:Origin){
  const f=s.book.facts[o.fact]
  if(o.deal)return originDeal(s,o)?.at??f.at
  if(f.kind==='工程事故'&&f.conduct?.chain){
    const signed=s.book.facts[f.conduct.chain.decision]
    if(signed?.subject===o.subject&&signed.work===f.work&&signed.at<=f.at)return signed.at
  }
  if(o.work!==undefined||!referrals.has(f.kind)||!['來源核對','違規收受','利益交換'].includes(o.issue))return f.at
  let at:number|undefined
  for(const id of [...(f.links??[]),...(o.extra??[])]){
    const r=s.book.facts[id]
    if(!r?.payment||r.deal||r.work!==undefined||r.at>o.at||refunds.has(r.kind)||receiptSubject(r)!==o.subject)continue
    if(at!==undefined&&at!==r.at)return f.at
    at=r.at
  }
  return at??f.at
}
const lawful=new Set(['銀行借款','親屬贈與','定存收回','自費進修','醫療支出','家計','轉入家計','合法來源'])
const favorable=new Set(['工程追蹤','申報迴避','婉拒','拒絕','撤回','澄清','更正','反證','合法來源'])
const householdDialogue=new Set(['親屬冒名','核對代付','默許保留'])
const dialogue=new Set(['達成約定','知情','主動索求','請託','政治引薦',...householdDialogue])
const action=new Set(['關說','職權干預'])
const orders=new Set(['具名失實反映','打擊報復批示','分工核對聯','簽辦','婉拒關說','干預案件','私下施壓','違規經商','帶險放行','警報簽收','任前取捨','防災警報簽收','災前壓報'])
const incidents=new Set(['工程未達標','工程事故','任後回查'])
const fieldRecords=new Set(['標段合約','品質複測','投用紀錄','現場損失清冊','受災戶聯名反映','救援處置','舊案回覆','災情清冊','災情核對'])
function channelOf(f:Fact,selected:Fact[]):Channel|undefined{
  if(refunds.has(f.kind)||favorable.has(f.kind))return '反證'
  if(f.payment)return '查帳'
  if(dialogue.has(f.kind))return '談話'
  if(f.kind==='利益衝突'&&selected.some(q=>q.kind==='任前取捨'&&f.links?.includes(q.id)))return '職權'
  if(orders.has(f.kind)||action.has(f.kind))return '職權'
  if(incidents.has(f.kind)||fieldRecords.has(f.kind)||f.kind==='隱患未報'||['工程驗收結果','人事推薦結果','資源分配結果'].includes(f.kind))return '現場'
}
function validOffice(s:Society,f:Fact,target?:RequestTarget){
  const signed=f.office
  if(!signed||!f.actors.includes(signed.holder))return false
  const holder=signed.holder.match(/^officer:(\d+)$/)
  const person=holder&&s.w.people[Number(holder[1])]
  if(!person||f.subject!==undefined&&person.id!==f.subject)return false
  const term=tenure(s.w,person,f.at)
  if(!term||term.holder!==signed.holder||term.seat!==signed.seat||term.region!==signed.region||
    term.from!==signed.from||term.tour!==signed.tour)return false
  if(f.kind==='防災警報簽收'||f.kind==='災前壓報'){
    const original=person.terms.find(r=>r.from===term.from),seat=original&&s.w.seats[original.seat]
    return !!seat&&term.tour===undefined&&!seat.party&&!provincial(seat.place)&&
      seat.grade>=(local(seat.place)?3:5)&&regionKey(seat.place)===f.place&&
      (seat.closedAt===undefined||seat.closedAt>f.at)
  }
  // 關說及婉拒不等於有權簽辦。查的是經手當日的正式席位，不能套用日後新職的級別。
  if(f.kind!=='簽辦'&&f.kind!=='職權干預')return true
  const old=person.terms.find(t=>t.from===term.from)
  const seat=old&&s.w.seats[old.seat]
  if(!seat||term.tour!==undefined||seat.closedAt!==undefined&&f.at>=seat.closedAt||
    seat.grade<(local(seat.place)?2:4))return false
  if(target?.kind==='人事推薦'){
    const vacancy=s.w.seats[target.seat!]
    return !!vacancy&&meetingPlace(vacancy)===seat.place&&target.person!==person.id&&
      (!!seat.committee||!seat.party&&(seat.chief||!provincial(seat.place)&&seat.field==='綜合'&&seat.grade===(local(seat.place)?3:5)))
  }
  if(f.place&&f.place!==regionKey(seat.place)||target&&seat.place!==target.place)return false
  if(target?.kind==='資源分配')return !seat.party&&target.field===seat.field
  const work=target?.work??f.work
  if(work===undefined)return true
  const v=s.works[work]
  if(!v||v.place!==seat.place||v.from>f.at||v.done!==undefined&&v.done<f.at||
    v.recusals?.some(r=>r.id===person.id&&s.book.facts[r.source]?.at<f.at))return false
  return seat.chief&&(!provincial(v.place)||seat.field==='綜合')||seat.field===topicOf(v).field
}

function corroborated(s:Society,f:Fact,subject?:number,obtained?:Set<Actor>){
  const present=obtained??new Set(f.actors.filter(a=>known(s,a,f.id,f.at).some(k=>k.how==='親歷'&&k.text===f.text)))
  if(householdDialogue.has(f.kind)){
    if(subject===undefined||subject!==f.subject||!f.deal||!f.actors.some(a=>a.startsWith('kin:'+subject+':')&&present.has(a)))return false
    // 冒名時可以核對親屬和企業的兩份原話。官員沒有在場，不能替他補一份知情筆錄。
    return f.kind==='親屬冒名'?f.actors.some(a=>a.startsWith('firm:')&&present.has(a))&&!present.has(officer(subject)):
      present.has(officer(subject))
  }
  return present.size>=2&&(subject===undefined||present.has(officer(subject)))
}

function sameHouseholdBill(f:Fact,receipt:Fact){
  const bill=receipt.payment
  if(!bill?.benefit||receipt.kind!=='第三方代付'||!f.deal||receipt.deal!==f.deal||f.subject!==receipt.subject||
    !bill.benefit.startsWith('kin:'+f.subject+':')||!f.actors.includes(bill.benefit))return false
  return f.kind==='親屬冒名'?f.actors.includes(bill.from)&&!!receipt.links?.includes(f.id):!!f.links?.includes(receipt.id)
}

// 僅從已收件的線索找關聯原件。反向追查限同筆往來及同一收付款的退還，不掃描無關私人帳冊。
function material(s:Society,origins:Origin[],pieces:Entry[]){
  const ids=new Set(origins.flatMap(o=>[o.fact,...(o.extra??[])]))
  const deal=originDeal(s,origins[0])
  const accident=origins.some(o=>s.book.facts[o.fact]?.conduct?.chain)
  // 後臺知道交易編號，不等於卷內有可追查的來源。來信須另有具體對應材料。
  if(deal&&origins.some(o=>{
    const f=s.book.facts[o.fact]
    const specific=(id:string)=>{
      const q=s.book.facts[id]
      return q&&q.at<=o.at&&!referrals.has(q.kind)&&q.kind!=='傳聞'&&
        (q.deal===deal.id||deal.links.includes(id))&&!!channelOf(q,[])
    }
    if(f.kind==='傳聞'||f.kind==='轉述')return false
    return specific(f.id)||o.extra?.some(specific)||f.links?.some(specific)||
      !!f.conduct?.chain&&specific(f.conduct.chain.decision)
  }))for(const id of deal.links)ids.add(id)
  for(const p of pieces)if(p.evidence.channel==='送件'&&p.kind==='反證')ids.add(p.fact)
  const selected:Fact[]=[]
  for(const id of ids){
    const f=s.book.facts[id]
    if(!f||f.at>s.w.t||f.deal&&deal&&f.deal!==deal.id||f.kind==='傳聞'||f.kind==='轉述')continue
    // 只有正式就任後收件的衝突才能連回同一人的任前答覆。家屬報表和交易並未一併授權。
    if(f.kind==='任前取捨')continue
    if(f.kind==='利益衝突'&&f.subject!==undefined&&origins.some(o=>o.subject===f.subject&&!o.deal&&o.issue==='利益衝突')){
      const who=officer(f.subject)
      const prior=f.links?.map(k=>s.book.facts[k]).find(q=>q?.kind==='任前取捨'&&q.at<=f.at&&q.actors.includes(who)&&
        known(s,who,q.id,q.at).some(k=>k.how==='親歷'&&k.text===q.text))
      if(prior&&f.office?.holder===who&&validOffice(s,f)){
        selected.push(f)
        if(!selected.includes(prior))selected.push(prior)
        continue
      }
    }
    // 事故卷只引用簽辦及現場紀錄。簽辦所連的私下約定、收據另由往來卷查證。
    if(accident&&deal&&f.kind==='工程事故')continue
    selected.push(f)
    if(accident&&!deal&&f.kind==='簽辦')continue
    if(f.kind!=='干預案件'&&f.kind!=='私下施壓')for(const ref of f.links??[]){
      const related=s.book.facts[ref]
      // 同份反映可夾數人的多筆受益或工程。一份收件不擴大本爭點的取證範圍。
      if(referrals.has(f.kind)&&related){
        if(deal&&!deal.links.includes(ref)&&related.deal!==deal.id)continue
        if(!deal&&related.deal!==undefined)continue
        if(!deal&&related.work!==origins[0].work)continue
        const subject=receiptSubject(related)
        if(!deal&&subject!==undefined&&!origins.some(o=>o.subject===subject))continue
      }
      ids.add(ref)
    }
    if(f.payment&&benefits.has(f.kind)){
      const back=s.book.facts[id+'-return']
      if(back?.links?.includes(id))ids.add(back.id)
    }
  }
  return {deal,selected}
}
export function withoutSource(s:Society,o:Origin){
  if(!['利益交換','違規收受','違規經商'].includes(o.issue))return false
  const {selected}=material(s,[o],[])
  return !selected.some(f=>channelOf(f,selected))
}
// 只從本次收件可追溯的材料決定手段。即使有可查方向，仍需逐項查權、核實。
export function originChecks(s:Society,o:Origin){
  const checks=new Set<Channel>([o.issue==='失職'?'現場':['干預案件','違規經商','誣告陷害','打擊報復'].includes(o.issue)?'職權':'查帳','反證'])
  if(o.deal){checks.add('談話');checks.add('職權')}
  const {selected}=material(s,[o],[])
  for(const f of selected){
    const ch=channelOf(f,selected)
    if(ch)checks.add(ch)
    if(f.payment&&benefits.has(f.kind))checks.add('談話')
  }
  return checks
}
function grouped(s:Society,c:FileCase,all:Entry[]){
  const groups=new Map<string,Origin[]>()
  for(const o of c.origins){
    const key=originGroup(s,o)
    if(!all.some(e=>e.evidence.channel==='受理'&&e.evidence.subject===o.subject&&
      e.fact===o.fact&&e.evidence.group===key))continue
    const items=groups.get(key)??[]
    items.push(o)
    groups.set(key,items)
  }
  return groups
}
export function investigate(s:Society,c:FileCase,channel:Channel,investigator?:number,onlyGroup?:string){
  permit(s,c,investigator)
  const all=entries(s,c)
  let count=0
  for(const [key,origins] of grouped(s,c,all)){
    if(onlyGroup!==undefined&&key!==onlyGroup)continue
    const pieces=all.filter(p=>p.evidence.group===key)
    const {deal,selected}=material(s,origins,pieces)
    const submitted=new Set(pieces.filter(p=>p.kind==='反證'&&p.evidence.channel==='送件').map(p=>p.fact))
    for(const f of selected){
      if(channel==='談話'&&f.payment&&benefits.has(f.kind)){
        for(const subject of new Set(origins.map(o=>o.subject))){
          // 生前留存的筆錄仍可核閱，不能從帳證與知情紀錄替死者造出新供述。
          if(!s.w.people[subject]||s.w.people[subject].death)continue
          const witness=officer(subject)
          const seen=testimonySource(s,f,witness)
          if(!seen||!acquire(s,c,origins,pieces,f,deal,witness)||pieces.some(p=>p.fact===f.id&&p.evidence.witness===witness&&p.evidence.how===seen.how&&p.evidence.channel==='談話'))continue
          insert(s,c,{fact:f.id,source:f.id,kind:'證言',text:date(seen.at)+' · 當事人表示曾'+(seen.how==='親歷'?'親自經手':'經他人告知')+'這筆收付。',
            evidence:{group:key,channel,subject,witness,how:seen.how,learned:seen.at,claim:'知情'}},investigator)
          count++
        }
      }
      const original=channelOf(f,selected)
      const checkProof=channel==='反證'&&(submitted.has(f.id)||lawful.has(f.kind))
      if(!original||original!==channel&&!checkProof||pieces.some(p=>p.fact===f.id&&(p.kind==='核實'||p.kind==='原件')))continue
      const obtained=acquire(s,c,origins,pieces,f,deal)
      let witnesses:Set<Actor>|undefined
      if(!obtained){
        if(original!=='談話')continue
        // 私約未調得仍可分別訪談，只有實際願意提供原話的在場者能互證。
        witnesses=new Set(f.actors.filter(a=>testimonySource(s,f,a)?.how==='親歷'&&acquire(s,c,origins,pieces,f,deal,a)))
        if(!witnesses.size)continue
      }
      const evidence:EvidenceRecord={group:key,channel,subject:deal?f.subject??(deal.links.includes(f.id)?deal.actor:undefined):receiptSubject(f)}
      if(original==='職權'&&(f.office||f.kind==='簽辦'||f.kind==='職權干預'))
        evidence.validOffice=validOffice(s,f,deal?.target)
      if(deal?.outcome===f.id&&channel==='現場')evidence.outcome=deal.success
      if(deal?.refunded===f.id&&refunds.has(f.kind))evidence.refundOf=deal.paid
      const unverified=original==='談話'&&!corroborated(s,f,evidence.subject,witnesses)
      if(unverified&&pieces.some(p=>p.fact===f.id&&p.kind==='證言'&&p.evidence.channel===channel))continue
      insert(s,c,{fact:f.id,source:f.id,kind:unverified?'證言':channel==='反證'||channel==='談話'?'核實':'原件',
        text:f.kind+' · '+f.text,evidence},investigator)
      count++
    }
  }
  return count
}

const personal=(id:number,who:Actor|undefined)=>who===officer(id)||who===family(id)||!!who?.startsWith('kin:'+id+':')
function proofOptions(s:Society,c:FileCase,id:number){
  const options=new Map<string,{label:string;group:string}>()
  if(s.w.people[id]?.death||!c.subjects.includes(id)||!['核對','申辯','審理','司法','結案'].includes(c.stage)||c.stage==='結案'&&!c.reopening)return options
  const mine=officer(id),all=entries(s,c),released=s.book.files[c.id].disclosed[mine]
  for(const [key,origins] of grouped(s,c,all)){
    const concerned=origins.filter(o=>o.subject===id)
    if(!concerned.length)continue
    const pieces=all.filter(p=>p.evidence.group===key)
    const notified=(fact:string)=>known(s,mine,fact).some(k=>k.how==='通知')
    const informed=concerned.some(o=>notified(o.fact))||c.entries.some(e=>e.source&&notified(e.source)&&
      concerned.some(o=>o.at<=e.at))
    if(!informed&&!pieces.some(p=>(released?.[p.id]??Infinity)<=s.w.t))continue
    const offered=new Set(material(s,origins,pieces).selected)
    // 個人留存的回執在提交以前不進機關卷。只在已告知、同工程且有本人實際知情時提供。
    for(const keyOfPaper of Object.keys(s.book.heard[mine]??{})){
      const paper=s.book.facts[keyOfPaper]
      if(paper?.work!==undefined&&favorable.has(paper.kind)&&paper.subject===id&&
        concerned.some(o=>o.work===paper.work))offered.add(paper)
    }
    for(const f of offered){
      const k=known(s,mine,f.id).find(k=>k.how==='親歷'||k.how==='通知'||
        k.how==='告知'&&!!k.by&&known(s,k.by,f.id,k.at).some(source=>source.how==='親歷'))
      if(!k||!f.actors.includes(mine)&&!personal(id,f.payment?.benefit)&&!personal(id,f.payment?.from)&&
        !personal(id,f.payment?.to)&&f.subject!==id)continue
      // 收到的說法可能比原件內容少，只列出本人實際聽到的文字。
      options.set(f.id,{label:k.text,group:key})
    }
  }
  return options
}
// 供申辯時對照已披露爭點。完整分組不直接交給前端。
export function personalProofs(s:Society,c:FileCase,id:number){return proofOptions(s,c,id)}
export function evidenceOptions(s:Society,c:FileCase,id:number){
  const sent=new Set(entries(s,c).filter(p=>p.evidence.channel==='送件'&&p.kind==='反證'&&p.evidence.subject===id).map(p=>p.fact))
  return Array.from(proofOptions(s,c,id)).flatMap(([fact,{label}])=>sent.has(fact)?[]:[{id:fact,label}])
}
export function submitProof(s:Society,c:FileCase,id:number,fact:string){
  const option=proofOptions(s,c,id).get(fact)
  if(!option||entries(s,c).some(p=>p.fact===fact&&p.kind==='反證'&&p.evidence.subject===id))throw denied()
  insert(s,c,{kind:'反證',fact,source:fact,text:'本人提交，待覆核 · '+option.label,
    evidence:{group:option.group,channel:'送件',subject:id,witness:officer(id)}})
  return option.group
}
export function statement(s:Society,c:FileCase,id:number,fact:string,claim:'知情'|'不知情',through?:number){
  const option=proofOptions(s,c,id).get(fact)
  if(!option||!['知情','不知情'].includes(claim))throw denied()
  const claimAt=through??s.book.facts[fact].at
  if(!Number.isSafeInteger(claimAt)||claimAt<s.book.facts[fact].at||claimAt>s.w.t)throw denied()
  const prior=entries(s,c).find(p=>p.fact===fact&&p.evidence.subject===id&&p.evidence.channel==='送件'&&
    p.evidence.claim===claim&&p.evidence.claimAt===claimAt)
  if(prior)return prior.id
  return insert(s,c,{kind:'證言',fact,source:fact,text:'本人就該項材料陳述當時'+claim+'。',
    evidence:{group:option.group,channel:'送件',subject:id,witness:officer(id),claim,claimAt}})
}

// 單方說法、原件與更正並存。只由實際取得的更正原件排除所指明的材料。
type Document={piece:Entry;fact:Fact}
function verify(s:Society,pieces:Entry[],subject:number){
  const originals=new Map<string,Document>(),excluded=new Set<string>(),disputed=new Set<string>()
  for(const piece of pieces){
    const fact=s.book.facts[piece.fact]
    if(!fact||piece.at<fact.at||originals.has(piece.fact)||piece.kind!=='原件'&&piece.kind!=='核實'||
      piece.evidence.channel==='受理'||piece.evidence.channel==='送件')continue
    if(piece.evidence.validOffice===false){excluded.add(piece.id);disputed.add(piece.id);continue}
    originals.set(piece.fact,{piece,fact})
  }
  for(const {fact:f,piece} of originals.values()){
    if(piece.evidence.channel!=='反證'||f.kind!=='更正'||!f.actors.some(a=>a.startsWith('unit:')))continue
    for(const id of f.conduct?.refutes??[]){
      const prior=originals.get(id)
      if(!prior||!f.links?.includes(id)||f.at<prior.fact.at||prior.fact.kind==='更正'||
        f.subject!==subject||prior.piece.evidence.subject!==subject)continue
      disputed.add(prior.piece.id)
      for(const p of pieces)if(p.fact===id)excluded.add(p.id)
      originals.delete(id)
    }
  }
  const docs=Array.from(originals.values())
  const testimony=pieces.filter(p=>p.kind==='證言'&&p.evidence.subject===subject&&p.evidence.claim&&!excluded.has(p.id))
  // 得知轉述不等於當場親歷。後來告知須另核對本人確認知情的原件。
  const confirmed:Entry[]=[]
  for(const p of testimony){
    if(p.evidence.channel==='談話'&&p.evidence.how==='親歷'&&p.evidence.witness===officer(subject)&&
      p.evidence.learned!==undefined&&p.evidence.learned<=p.at&&originals.has(p.fact)&&
      !confirmed.some(a=>a.fact===p.fact))confirmed.push(p)
  }
  // 同意日後代付與得知款項已落實是兩件事。只核對這筆給付的親歷或已印證的知情原件。
  const learned=new Map<string,number>()
  for(const p of confirmed)learned.set(p.fact,p.evidence.learned!)
  for(const d of docs){
    const f=d.fact
    if(!['知情','核對代付','默許保留'].includes(f.kind)||!relates(d,subject)||!f.actors.includes(officer(subject)))continue
    for(const ref of f.links??[]){
      const bill=originals.get(ref)?.fact
      if(!bill?.payment||bill.at>f.at||f.kind!=='知情'&&!sameHouseholdBill(f,bill))continue
      learned.set(ref,Math.min(f.at,learned.get(ref)??Infinity))
    }
  }
  for(const a of testimony){
    if(a.evidence.claim!=='不知情')continue
    const through=a.evidence.claimAt??a.at
    const alternative=testimony.some(p=>p.fact===a.fact&&p.evidence.claim==='知情'&&
      (p.evidence.learned??p.evidence.claimAt??p.at)<=through)
    const proved=(learned.get(a.fact)??Infinity)<=through
    if(alternative||proved)disputed.add(a.id)
    if(proved)excluded.add(a.id)
  }
  return {docs,confirmed,learned,disputed:Array.from(disputed),excluded:Array.from(excluded)}
}

// 申辯逐筆覆核，不能套用同一爭點內其他付款的最早知情日。
export function paymentKnownAt(s:Society,c:FileCase,subject:number,key:string,fact:string){
  const pieces=entries(s,c).filter(e=>e.evidence.group===key)
  return verify(s,pieces,subject).learned.get(fact)
}

function relates(d:Document,id:number){
  if(d.piece.evidence.subject!==undefined)return d.piece.evidence.subject===id
  if(d.fact.office)return d.fact.office.holder===officer(id)
  if(d.fact.payment)return personal(id,d.fact.payment.benefit??d.fact.payment.to)||personal(id,d.fact.payment.from)
  return favorable.has(d.fact.kind)&&d.fact.actors.includes(officer(id))
}
function amount(n?:number){return n!==undefined&&Number.isSafeInteger(n)&&n>0?n:0}
function linked(f:Fact,ref:string){return !!f.links?.includes(ref)}
// 以個人決定、當時收到的警報、投用、損失及受災戶記錄交叉核對。只收現場結果不能認定失職。
function traceDamage(incident:Fact,docs:Document[],subject:number){
  const c=incident.conduct?.chain
  if(!c)return
  const files=new Map(docs.filter(d=>d.fact.work===incident.work).map(d=>[d.fact.id,d]))
  const signed=files.get(c.decision),warning=files.get(c.warning),opened=files.get(c.opening)?.fact
  const contract=files.get(c.contract)?.fact,loss=files.get(c.damage)?.fact,reaction=files.get(c.reaction)?.fact
  if(!signed?.piece.evidence.validOffice||!warning||!opened||!contract||!loss||!reaction)return
  const action=signed.fact,notice=warning.fact,owner=officer(subject)
  if(action.subject!==subject||action.office?.holder!==owner||!['簽辦','帶險放行'].includes(action.kind)||
    !linked(action,notice.id)||notice.at>action.at||notice.at!==incident.conduct?.noticeAt||action.at>loss.at||
    !Object.values(c).every(key=>linked(incident,key))||opened.kind!=='投用紀錄'||contract.kind!=='標段合約'||
    loss.kind!=='現場損失清冊'||loss.at!==incident.at||!linked(loss,contract.id)||!linked(loss,opened.id)||
    !amount(loss.conduct?.loss)||loss.conduct?.loss!==incident.conduct?.loss||reaction.kind!=='受災戶聯名反映'||
    !linked(reaction,loss.id)||!amount(reaction.conduct?.affected)||reaction.conduct?.impact!==incident.conduct?.impact)return
  if(incident.conduct.role==='主管'){
    if(notice.kind!=='品質複測'||!linked(opened,notice.id)||!linked(loss,action.id)||action.at<opened.at)return
  }else if(notice.kind!=='警報簽收'||!warning.piece.evidence.validOffice||notice.subject!==subject||
    notice.office?.seat!==action.office.seat||notice.office?.from!==action.office.from||!linked(notice,contract.id)||
    !linked(opened,action.id)||action.at>opened.at||!opened.links?.some(id=>files.get(id)?.fact.kind==='品質複測'))return
  return action
}
// 天災只查可歸因的延誤。簽收、壓報、現場清冊和另行核對的受影響戶數缺一不可。
function delayedWarning(docs:Document[],subject:number){
  const order=docs.find(d=>d.fact.kind==='災前壓報'&&d.fact.subject===subject&&d.piece.evidence.validOffice)?.fact
  if(!order?.office||order.office.holder!==officer(subject)||order.office.tour!==undefined||order.place!==order.office.region)return
  const notice=docs.find(d=>d.fact.kind==='防災警報簽收'&&d.fact.subject===subject&&d.piece.evidence.validOffice&&linked(order,d.fact.id))?.fact
  if(!notice?.office||notice.office.seat!==order.office.seat||notice.office.from!==order.office.from||
    notice.place!==order.place||notice.at>order.at)return
  const loss=docs.find(d=>d.fact.kind==='災情清冊'&&linked(d.fact,order.id)&&d.fact.place===order.place)?.fact
  if(!loss||loss.at<=order.at||!amount(loss.conduct?.affected))return
  const check=docs.find(d=>d.fact.kind==='災情核對'&&d.fact.place===order.place&&
    [notice,order,loss].every(f=>linked(d.fact,f.id)))?.fact
  if(!check||check.at<loss.at||!amount(check.conduct?.affected)||amount(check.conduct?.affected)>amount(loss.conduct?.affected))return
  return {order,notice}
}
function repay(d:Document,payments:Document[],subject:number){
  const {fact:f,piece}=d,p=f.payment!
  const returned=payments.filter(x=>refunds.has(x.fact.kind)&&x.fact.at>=f.at&&
    (linked(x.fact,f.id)||x.piece.evidence.refundOf===f.id))
  let cents=0
  for(const row of returned){
    const refund=row.fact.payment
    if(row.fact.kind==='退還實物'&&f.kind==='收受財物'&&row.fact.actors.includes(p.from))return p.cents
    if(refund?.to===p.from&&(refund.benefit??refund.from)===(p.benefit??p.to)&&
      (personal(subject,refund.from)||refund.from===p.to||refund.from===p.benefit))cents+=amount(refund.cents)
  }
  return Math.min(cents,p.cents)
}
function review(s:Society,origins:Origin[],pieces:Entry[],spent:Set<string>,losses:Set<string>):Finding{
  const origin=origins[0],subject=origin.subject,who=officer(subject)
  const {docs,confirmed,learned:knowledge,disputed,excluded}=verify(s,pieces,subject)
  const own=docs.filter(x=>relates(x,subject))
  const reasons:string[]=[]
  const result:Finding={group:pieces[0].evidence.group,subject,issue:origin.issue,liability:'未證實',reasons,disputed,excluded,
    references:[],facts:[],pieces:[],sources:[],benefits:[],proceeds:0,returned:0,loss:0,conductAt:origin.at,grave:false}
  for(const p of [...docs.map(d=>d.piece),...confirmed]){
    if(!result.facts.includes(p.fact))result.facts.push(p.fact)
    if(!result.sources.includes(p.source))result.sources.push(p.source)
    result.pieces.push(p.id)
    result.references.push({piece:p.id,fact:p.fact,at:p.at,source:p.source})
  }
  if(disputed.length)reasons.push('陳述或原件相互矛盾，已分列核對結果。')
  if(excluded.length)reasons.push('排除任期不符、有正式更正的原件或與核實紀錄牴觸的說法。')
  // 只採計已入卷的證言及當事人經手的文件，不讀其目前職務、案外傳聞或日後才知道的事。
  const agreed=own.find(({fact:f})=>f.kind==='達成約定'&&f.actors.includes(who))
  const handled=own.find(({fact:f})=>action.has(f.kind)&&f.office?.holder===who)
  const request=handled??docs.find(({fact:f})=>f.kind==='關說'&&f.actors.includes(who))
  const decision=request&&docs.find(({fact:f})=>(f.kind==='簽辦'||f.kind==='婉拒關說')&&linked(f,request.fact.id))
  if(request){
    result.intervention=request.fact.id
    reasons.push(handled?handled.fact.kind==='關說'?'本人曾出面關說。':'本人曾以當時職權經手。':'本人曾接到關說。')
    if(decision){
      result.disposition=decision.fact.id
      reasons.push(decision.fact.kind==='簽辦'?'另有實際簽辦的原件。':'受託人婉拒關說。')
      const outcome=docs.find(x=>x.piece.evidence.outcome!==undefined&&linked(x.fact,decision.fact.id))
      if(outcome){
        result.outcome=outcome.piece.evidence.outcome
        reasons.push(result.outcome?'請託事項已辦成。':'請託事項未能辦成。')
      }
    }
  }
  const declined=own.find(({fact:f})=>['申報迴避','婉拒','撤回','拒絕'].includes(f.kind))
  let accepted=false,received=false,receivedAt=-Infinity
  const learned=(at:number)=>{result.knownAt=Math.min(at,result.knownAt??Infinity)}
  for(const doc of docs){
    const {fact:f}=doc,p=f.payment
    if(!p||!benefits.has(f.kind)||!p.from.startsWith('firm:'))continue
    const beneficiary=p.benefit??p.to
    const requested=agreed&&agreed.fact.actors.includes(p.from)&&agreed.fact.actors.includes(beneficiary)
    if(!personal(subject,beneficiary)&&!requested)continue
    if(!result.benefits.includes(beneficiary))result.benefits.push(beneficiary)
    received=true
    const informed=knowledge.get(f.id)
    if(informed!==undefined)learned(informed)
    const held=beneficiary===who&&confirmed.some(e=>e.fact===f.id&&e.evidence.how==='親歷')
    if(!held&&!requested)continue
    accepted=true
    receivedAt=Math.max(receivedAt,f.at)
    if(spent.has(f.id))continue
    spent.add(f.id)
    const proceeds=amount(p.cents),returned=repay(doc,docs,subject)
    ;(result.receipts??=[]).push({fact:f.id,proceeds,returned})
    result.proceeds+=proceeds
    result.returned+=returned
  }
  const introduced=own.find(d=>d.fact.kind==='政治引薦'&&d.fact.actors.includes(who))
  if(introduced&&agreed){
    accepted=true;learned(agreed.fact.at)
    receivedAt=Math.max(receivedAt,introduced.fact.at)
    if(!result.benefits.includes(who))result.benefits.push(who)
  }
  if(received)reasons.push(result.knownAt===undefined?'有給付原件，尚無本人知情佐證。':'給付與知情各有依據。')
  const replies=own.filter(({fact:f})=>householdDialogue.has(f.kind)&&docs.some(d=>sameHouseholdBill(f,d.fact)))
  if(replies.some(d=>d.fact.kind==='親屬冒名'))reasons.push('親屬與付款企業的說法相符，親屬借用本人名義。當時本人是否知情仍須另證。')
  if(replies.some(d=>d.fact.kind==='核對代付'))reasons.push('本人事後曾找受益親屬核對這筆代付款。')
  if(replies.some(d=>d.fact.kind==='默許保留'))reasons.push('本人事後默許親屬保留利益。是否曾答應請託或經手公務須另查。')
  if(result.returned)reasons.push('退還另有原件，原給付和經手行為仍分別查證。')

  const incident=own.find(d=>d.fact.kind==='工程事故'&&d.fact.conduct?.chain)??own.find(d=>incidents.has(d.fact.kind))
  const delay=origin.issue==='失職'&&delayedWarning(docs,subject)
  const chain=incident?.fact.conduct?.chain
  const release=incident&&traceDamage(incident.fact,docs,subject)
  const breach=incident&&own.find(({fact:f})=>{
    const a=f.conduct
    return (!chain||release)&&(f===incident.fact||f.kind==='隱患未報'&&f.work===incident.fact.work)&&a?.role&&a.noticeAt!==undefined&&
      a.noticeAt<=f.at&&(a.omitted||f.kind==='隱患未報')&&f.at<=incident.fact.at
  })
  const correction=own.find(({fact:f})=>f.kind==='工程追蹤'&&f.work===incident?.fact.work&&f.at<=(incident?.fact.at??Infinity)&&
    (!chain||f.links?.includes(chain.decision)))
  const meddling=own.find(d=>['干預案件','私下施壓'].includes(d.fact.kind)&&
    (d.fact.office?.holder===who||d.fact.conduct?.role==='施壓'&&d.fact.actors.includes(who)))
  const business=own.find(d=>d.fact.kind==='違規經商'&&d.fact.conduct?.role==='經營'&&d.fact.actors.includes(who))
  const conflict=own.find(d=>d.fact.kind==='利益衝突'&&d.piece.evidence.validOffice&&d.fact.office?.holder===who)
  const prior=conflict&&docs.find(d=>d.fact.kind==='任前取捨'&&d.fact.actors.includes(who)&&linked(conflict.fact,d.fact.id))
  if(prior){
    learned(prior.fact.at)
    reasons.push('任前答覆及交接原件顯示，到任前已知業務重疊，交接時未申報。實際經營、收付或干預仍須另查。')
  }
  const exchanged=accepted&&agreed&&handled&&linked(handled.fact,agreed.fact.id)&&agreed.fact.at<=handled.fact.at
  // 指控、被反映者的答覆及最初收件都不能單獨證成惡意。需查得本人實任署名、
  // 原已簽收且內容相反的同一份分工聯。具體任期不符的原件在 verify 中已排除。
  const accusation=own.find(d=>d.piece.evidence.validOffice&&d.fact.office?.holder===who&&
    (origin.issue==='誣告陷害'&&d.fact.kind==='具名失實反映'||origin.issue==='打擊報復'&&d.fact.kind==='打擊報復批示'))
  const roster=accusation&&docs.find(d=>d.fact.kind==='分工核對聯'&&d.piece.evidence.validOffice&&
    d.fact.subject!==subject&&d.fact.subject===accusation.fact.conduct?.affected&&
    d.fact.at<=accusation.fact.at&&accusation.fact.links?.includes(d.fact.id)&&
    d.fact.actors.includes(who)&&known(s,who,d.fact.id,accusation.fact.at).some(k=>k.how==='親歷'&&k.text===d.fact.text))
  if(accusation&&roster){
    result.liability=accusation.fact.kind==='打擊報復批示'?'打擊報復':'誣告陷害'
    result.conductAt=accusation.fact.at
    learned(roster.fact.at)
    reasons.push('經手人已會核當日分工，仍'+(result.liability==='打擊報復'?'因個人分歧批示排斥承辦人。':'具名指稱同事未到任。')+'簽收聯、批註與任期均已核對。')
  }else if(meddling){
    result.liability='干預案件';result.conductAt=meddling.fact.at
    reasons.push('已核實本人介入另一件案件的紀錄。')
  }else if(exchanged){
    result.liability='利益交換';result.conductAt=Math.max(receivedAt,handled.fact.at)
    reasons.push('承諾、受益及本人經手的原件互相印證。')
  }else if(accepted){
    result.liability='收受';result.conductAt=Math.max(receivedAt,agreed?.fact.at??receivedAt)
    reasons.push('收受已有佐證，尚未證實因此經手。')
  }else if(business){
    result.liability='違規經商';result.conductAt=business.fact.at
    reasons.push('經營紀錄顯示本人實際參與。')
  }else if(delay){
    result.liability='失職';result.conductAt=delay.order.at;learned(delay.notice.at)
    result.disposition=delay.order.id
    reasons.push('原任期簽收、壓下警報的決定及受災戶名冊已核實，僅就延誤通知造成的影響認定。')
  }else if(breach&&!correction){
    result.liability='失職';result.conductAt=release?.at??breach.fact.at;learned(breach.fact.conduct!.noticeAt!)
    if(release)result.disposition=release.id
    reasons.push('本人的分工、接獲警報及未處置紀錄已與實際事故核對。')
  }else if(!chain&&decision?.fact.kind==='簽辦'&&decision.fact.office?.holder===who&&!handled){
    result.liability='失職';result.conductAt=decision.fact.at
    reasons.push('本人接受他人關說並簽辦，沒有證據將他人的收入歸在本人名下。')
  }else if(!handled&&(declined||correction||decision?.fact.kind==='婉拒關說'||excluded.length&&docs.some(d=>d.fact.kind==='更正')||
    !received&&own.some(d=>lawful.has(d.fact.kind))||!received&&!request&&!own.length&&docs.length)){
    result.liability='澄清'
    reasons.push(declined?'查有拒絕、撤回或申報迴避的紀錄。':correction?'本人曾及時處置。':
      own.some(d=>lawful.has(d.fact.kind))?'帳目已核對合理來源。':'原件未支持對本人的指控。')
  }else reasons.push('尚缺證實本人責任的獨立材料。')
  if(result.liability!=='未證實'&&result.liability!=='澄清'){
    for(const d of own){
      const a=d.fact.conduct
      if(a?.chain&&(!release||d!==breach))continue
      if(a?.grave)result.grave=true
      const key=a?.chain?.damage??d.fact.id
      if(!amount(a?.loss)||losses.has(key))continue
      result.loss+=amount(a?.loss);losses.add(key)
    }
  }
  return result
}

// 不按人脈、難度、目前職位或財富補推證據；同一給付、同一損失跨案由只計一次。
export function findings(s:Society,c:FileCase):Finding[]{
  const all=entries(s,c),spent=new Set<string>(),losses=new Set<string>(),rows:Finding[]=[]
  for(const [key,origins] of grouped(s,c,all)){
    const pieces=all.filter(p=>p.evidence.group===key)
    for(const id of new Set(origins.map(o=>o.subject))){
      if(c.subjects.includes(id))rows.push(review(s,origins.filter(o=>o.subject===id),pieces,spent,losses))
    }
  }
  return rows
}
