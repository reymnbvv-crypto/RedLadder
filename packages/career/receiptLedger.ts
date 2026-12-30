import type {FileCase} from './cases.ts'
import {findings} from './evidence.ts'
import {officer} from './events.ts'
import type {Hearing} from './justice.ts'
import type {Society} from './society.ts'

// 金額均以分記，給付原件為鍵。退還、原物追繳和罰金另有帳冊，不以餘額改寫收款當日。
export type ReceiptRow={
  receipt:string;subject:number;at:number;paid:number;discovered:number;proved:number;recognized:number;included:number
}
const credited=(h:Hearing,receipt:string)=>{
  const set=h.effect?.decision
  if(!set||h.effect?.corrected!==undefined)return 0
  const fact=h.rows.find(r=>r.subject===h.person&&['收受','利益交換'].includes(r.liability)&&
    set.decisions.some(d=>d.group===r.group)&&r.receipts?.some(x=>x.fact===receipt))
  return fact?.receipts?.find(a=>a.fact===receipt)?.proceeds??0
}
function line(s:Society,subject:number,receipt:string){
  const f=s.book.facts[receipt]
  if(!f?.payment||!['利益款項','收受財物','第三方代付','挪取公款'].includes(f.kind))return
  return {subject,receipt,at:f.at,paid:f.payment.cents,discovered:0,proved:0,recognized:0,included:0}
}
// 只供離線複核。查獲指一筆已發生給付有對應線索到達，證據指已調得並核對原件。
// 按各次仍有效的處理決定、起訴書分開核定。重查既有給付、移交、轉述不增加分母。
export function receiptLedger(s:Society){
  const entries=new Map<string,ReceiptRow>()
  for(const d of s.deals.rows){
    if(!d.paid||entries.has(d.paid))continue
    const v=line(s,d.actor,d.paid)
    if(!v)continue
    const found=s.cases.watch.pool[d.actor+'|交易|'+d.id]?.found
    if(found!==undefined&&found>=v.at)v.discovered=v.paid
    for(const id of s.cases.byDeal[d.id]??[]){
      const c=s.cases.files[id]
      if(c.origins.some(o=>o.deal===d.id&&o.subject===d.actor&&o.at>=v.at))v.discovered=v.paid
    }
    entries.set(v.receipt,v)
  }
  for(const c of Object.values(s.cases.files)){
    if(c.stage==='合併')continue
    for(const r of findings(s,c)){
      for(const ref of r.facts){
        const v=entries.get(ref)
        if(!v||v.subject!==r.subject)continue
        v.proved=v.discovered=v.paid
      }
    }
  }
  for(const h of Object.values(s.cases.hearings))for(const r of h.rows)for(const {fact} of r.receipts??[]){
    const v=entries.get(fact)
    if(!v||v.subject!==h.person)continue
    v.recognized=Math.max(v.recognized,credited(h,fact))
    if(h.court?.indictment?.included.includes(fact))v.included=v.paid
  }
  return [...entries.values()]
}
// 本人只見本輪已送達的帳證。未送達的案由和調卷進度不能從統計或空白列反推。
export function servedReceipts(s:Society,c:FileCase,h:Hearing,decision:boolean,charged:boolean){
  const doc=s.book.files[c.id],shown=doc.disclosed[officer(h.person)]??{}
  const items=new Map<string,ReceiptRow>()
  for(const [key,at] of Object.entries(shown)){
    const piece=doc.pieces[key]
    if(at>s.w.t||!piece||!['原件','核實'].includes(piece.kind)||piece.evidence?.subject!==h.person)continue
    const v=line(s,h.person,piece.fact)
    if(!v||items.has(v.receipt))continue
    v.discovered=v.paid
    if(h.rows.some(r=>r.subject===h.person&&r.facts.includes(v.receipt)))v.proved=v.paid
    if(decision)v.recognized=credited(h,v.receipt)
    if(charged&&h.court?.indictment?.included.includes(v.receipt))v.included=v.paid
    items.set(v.receipt,v)
  }
  return [...items.values()]
}
