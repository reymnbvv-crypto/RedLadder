// 只供 1F.8 收局後核對。金額為分，at 及間隔為半月，裁判 day 為遊戲日。
// 生涯策略不讀調查機關內部狀態。報到前的自治歷史、承辦他人的案件均不計本人案源。
import type {FileCase,Origin} from '../../../packages/career/cases.ts'
import {knownOriginal,officer} from '../../../packages/career/events.ts'
import {findings} from '../../../packages/career/evidence.ts'
import type {Game} from '../../../packages/career/life.ts'
import {receiptLedger} from '../../../packages/career/receiptLedger.ts'
import {me} from '../../../packages/career/society.ts'

const sum=(a:number[])=>a.reduce((n,x)=>n+x,0)
const first=(a:number[])=>a.length?Math.min(...a):undefined
const ordinary=(o:Origin)=>!o.mandatory&&o.cause!=='巡視'&&o.cause!=='主動監督'
function ownFiles(g:Game,id:number){
  return (g.cases.byPerson[id]??[]).map(k=>g.cases.files[k]).filter(c=>c.stage!=='合併'&&
    c.origins.some(o=>o.subject===id&&o.at>=g.joined))
}
function received(g:Game,id:number,c:FileCase){
  return c.origins.filter(o=>o.subject===id&&o.at>=g.joined)
}
// 同款跨卷、重啟只採一次。查獲與查實依現有逐款帳的 discovered、proved 和 recognized 分開列示。
function amounts(g:Game,id:number){
  const rows=g.deals.rows.filter(d=>d.actor===id&&d.at>=g.joined)
  const files=new Set([...(g.cases.byPerson[id]??[]),...rows.flatMap(d=>g.cases.byDeal[d.id]??[])])
  // 只複核本人的原始給付及相關卷，不重建全國所有無關案件。
  const ledger=receiptLedger({...g,deals:{...g.deals,rows},cases:{...g.cases,
    files:Object.fromEntries([...files].map(k=>[k,g.cases.files[k]]))}})
  return {rows,ledger}
}
function snapshot(g:Game,id:number){
  const {rows,ledger}=amounts(g,id),who=officer(id)
  const undiscovered=ledger.filter(r=>!r.discovered)
  const unseen=ledger.filter(r=>!knownOriginal(g,who,r.receipt))
  const unknown=rows.filter(d=>(d.paid||d.agreed)&&
    g.cases.watch.pool[id+'|交易|'+d.id]?.found===undefined&&
    !g.cases.byDeal[d.id]?.some(k=>g.cases.files[k].origins.some(o=>o.subject===id&&o.deal===d.id))&&
    !ledger.some(r=>r.receipt===d.paid&&r.discovered))
  return {at:g.w.t,paid:ledger.length,cents:sum(ledger.map(r=>r.paid)),
    unknown:unknown.map(d=>d.id),undiscovered:undiscovered.map(r=>r.receipt),undiscoveredCents:sum(undiscovered.map(r=>r.paid)),
    unseen:unseen.map(r=>r.receipt),unseenCents:sum(unseen.map(r=>r.paid))}
}

function service(g:Game,id:number){
  const career=g.inspectionCareer,post=career?.active[id]
  const terms=[...career?.profiles[id]?.terms??[],...post?[post]:[]].filter(r=>(r.until??Infinity)>g.joined)
  let assigned=0,handled=0,actions=0
  for(const c of Object.values(g.cases.files)){
    if(c.team?.members.some(m=>m.person===id&&m.until>g.joined&&m.from<=g.w.t))assigned++
    const n=c.handling?.actions.filter(a=>a.person===id&&a.at>=g.joined).length??0
    if(n){handled++;actions+=n}
  }
  const supervision=Object.keys(g.book.heard[officer(id)]??{}).map(k=>g.book.facts[k])
    .filter(f=>f.kind==='主動監督'&&f.subject===id&&f.at>=g.joined)
  return {posts:terms.length,qualified:terms.filter(r=>r.qualified).length,assigned,handled,actions,
    supervision:supervision.length,forwarded:sum(supervision.map(r=>r.links?.length??0))}
}

function report(g:Game,id:number){
  const {rows,ledger}=amounts(g,id)
  const own=ownFiles(g,id),files=own.map(c=>{
    const origins=received(g,id,c)
    const since=Math.min(...origins.map(o=>o.at))
    const history=c.entries.filter(e=>e.at>=since&&['初核','分卷續核','暫存','立案','重查','結案'].includes(e.kind))
      .map(e=>({at:e.at,kind:e.kind}))
    const results=findings(g,c).filter(r=>r.subject===id)
    return {id:c.id,stage:c.stage,origins,history,
      findings:results.map(r=>({group:r.group,liability:r.liability,proceeds:r.proceeds,receipts:r.receipts}))}
  })
  const origins=files.flatMap(c=>c.origins)
  const evidence:Record<string,number>={},materials:Record<string,number>={}
  const seen=new Set<string>()
  for(const c of own)for(const p of Object.values(g.book.files[c.id].pieces)){
    const e=p.evidence
    if(!e||e.subject!==id||e.channel==='送件'||e.channel==='受理'||p.at<g.joined)continue
    const key=JSON.stringify([p.fact,e.witness,p.kind])
    if(seen.has(key))continue
    seen.add(key)
    const kind=p.kind==='證言'?'證言':g.book.facts[p.fact].kind
    materials[kind]=(materials[kind]??0)+1
    evidence[e.channel]=(evidence[e.channel]??0)+1
  }
  const deals=rows.map(d=>{
    const at=(key?:string)=>key?g.book.facts[key].at:undefined
    const receipt=ledger.find(r=>r.receipt===d.paid)
    const lead=first(origins.filter(o=>o.deal===d.id).map(o=>o.at))
    const paymentLead=receipt&&first([...origins.filter(o=>o.deal===d.id&&o.at>=receipt.at).map(o=>o.at),
      ...own.flatMap(c=>Object.values(g.book.files[c.id].pieces).filter(p=>p.fact===receipt.receipt&&
        p.evidence?.subject===id&&(p.kind==='原件'||p.kind==='核實')).map(p=>p.at))])
    return {id:d.id,at:d.at,started:d.started,form:d.form,demand:d.demand,stage:d.stage,benefit:d.benefit,
      proposed:at(d.proposed),agreed:at(d.agreed),intervention:at(d.intervention),delivered:at(d.paid),
      reported:at(d.reported),refunded:at(d.refunded??(d.paid&&g.finance.bills.find(b=>b.id===d.paid)?.refund)),
      receipt,lead,paymentLead}
  })
  const hearings=Object.values(g.cases.hearings).filter(h=>h.person===id&&own.some(c=>c.id===h.file)).map(h=>{
    const order=h.effect?.decision,court=h.court
    return {file:h.file,round:h.round,prior:h.prior,decision:order&&{at:order.at,corrected:h.effect?.corrected,
      conclusion:order.conclusion,organization:order.organization,party:order.party,administration:order.administration,
      benefits:order.benefits,recovery:order.recovery},
      court:court&&{stage:court.stage,referral:court.referral,indictment:court.indictment,
        finalDay:court.finalDay,executed:court.executed,judgments:court.judgments.map(j=>({kind:j.kind,day:j.day,months:j.months,fine:j.fine}))}}
  })
  const charges=Object.values(g.cases.treasury.charges).filter(a=>a.person===id&&a.active)
    .map(({original,kind,charged,taken})=>({original,kind,charged,taken}))
  const recovery=charges.filter(a=>a.kind==='追繳')
  const count=(...kinds:string[])=>files.filter(c=>c.history.some(e=>kinds.includes(e.kind))).length
  const firstPaid=first(ledger.map(r=>r.at))
  const firstCheck=first(deals.flatMap(d=>d.paymentLead??[]))
  const firstInquiry=first(files.flatMap(c=>c.origins.some(o=>o.deal&&rows.some(d=>d.id===o.deal))?
    c.history.filter(e=>e.kind==='初核'||e.kind==='分卷續核').map(e=>e.at):[]))
  return {active:deals.filter(d=>d.started==='本人提出').length,
    passive:deals.filter(d=>d.started!=='本人提出'&&d.proposed!==undefined).length,
    agreed:deals.filter(d=>d.agreed!==undefined).length,paid:ledger.length,cents:sum(ledger.map(r=>r.paid)),
    introduced:deals.filter(d=>d.form==='承諾'&&d.delivered!==undefined).length,
    ordinary:origins.filter(ordinary).length,extra:origins.filter(o=>!ordinary(o)).length,
    inquiry:count('初核','分卷續核'),held:count('暫存'),filed:count('立案'),evidence,materials,
    discovered:sum(ledger.map(r=>r.discovered)),proved:sum(ledger.map(r=>r.proved)),recognized:sum(ledger.map(r=>r.recognized)),
    sanctioned:new Set(hearings.filter(h=>h.decision?.conclusion==='處理'&&h.decision.corrected===undefined&&
      [h.decision.party,h.decision.organization,h.decision.administration,h.decision.benefits].some(v=>v!=='無')).map(h=>h.file)).size,
    judicial:hearings.filter(h=>h.court).length,recovery:sum(recovery.map(a=>a.charged)),taken:sum(recovery.map(a=>a.taken)),
    firstPaid,firstCheck,firstInquiry,firstDelay:firstPaid!==undefined&&firstCheck!==undefined?firstCheck-firstPaid:undefined,
    duty:service(g,id),deals,files,hearings,charges}
}

export function caseRecorder(g:Game){
  const id=me(g).id
  let retirement:ReturnType<typeof snapshot>|undefined,death:ReturnType<typeof snapshot>|undefined
  function observe(){
    const p=me(g)
    if(!retirement&&p.departure&&['退休','提前退休','病退'].includes(p.departure.reason))retirement=snapshot(g,id)
    if(!death&&p.death)death=snapshot(g,id)
  }
  function finish(){
    observe()
    const end=death??(retirement?.at===g.w.t?retirement:snapshot(g,id))
    return {...report(g,id),retirement,death,end}
  }
  return {observe,finish}
}
