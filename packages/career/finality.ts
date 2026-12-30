import type {Finding} from './evidence.ts'
import type {Hearing} from './justice.ts'
import type {Society} from './society.ts'

// 依當事人索引每次移送。不依現存卷號，分卷、併卷或數輪重查後仍能核對原件。
function referrals(s:Society,person:number){
  const w=s.cases
  if(!w.judicialByPerson){
    w.judicialByPerson={}
    for(const h of Object.values(w.hearings))if(h.court)(w.judicialByPerson[h.person]??=[]).push(h.id)
  }
  return w.judicialByPerson[person]??=[]
}
export function registerReferral(s:Society,h:Hearing){
  const ids=referrals(s,h.person)
  if(!ids.includes(h.id))ids.push(h.id)
}
export function rounds(s:Society,h:Hearing){
  const list=[h]
  let id=h.prior
  while(id){
    const v=s.cases.hearings[id]
    if(!v||v.file!==h.file||v.person!==h.person||v.round>=list.at(-1)!.round)break
    list.push(v)
    id=v.prior
  }
  return list
}

const income=new Set(['利益款項','收受財物','第三方代付','挪取公款'])
const actions=new Set(['職權干預','關說','簽辦','帶險放行','違規經商','私下施壓','干預案件','工程事故','隱患未報','工程未達標','任後回查'])
function receipts(s:Society,r:Finding){
  if(r.receipts)return r.receipts
  if(!r.proceeds)return []
  return r.facts.flatMap(fact=>{
    const f=s.book.facts[fact]
    return f?.payment&&income.has(f.kind)?[{fact,proceeds:f.payment.cents,returned:0}]:[]
  })
}
// 移送時固定原始款項與經手行為。後來排除原件或更正認定，不會令當時已處理的款項消失。
export function identified(s:Society,rows:Finding[]){
  return rows.filter(r=>r.liability!=='未證實'&&r.liability!=='澄清').map(r=>({
    group:r.group,paid:receipts(s,r).map(a=>a.fact),acts:r.facts.filter(id=>{
      const f=s.book.facts[id]
      return f?.subject===r.subject&&actions.has(f.kind)
    })
  }))
}
export type Matter=ReturnType<typeof identified>[number]

// 同一爭點若含多筆實收，只移除原裁判已處理的收付。不能將舊款再加進新案金額或追繳。
function remainder(s:Society,r:Finding,paid:Set<string>){
  const keep=receipts(s,r).filter(a=>!paid.has(a.fact))
  if(!keep.length)return
  const facts=r.facts.filter(id=>{
    const f=s.book.facts[id]
    return !paid.has(id)&&!(f?.kind.startsWith('退還')&&f.links?.some(k=>paid.has(k)))
  })
  const references=r.references.filter(v=>facts.includes(v.fact))
  const conductAt=Math.max(...keep.map(a=>s.book.facts[a.fact].at),
    ...facts.filter(id=>id===r.intervention||s.book.facts[id].kind==='達成約定').map(id=>s.book.facts[id].at))
  return {...r,facts,references,conductAt,pieces:references.map(v=>v.piece),sources:[...new Set(references.map(v=>v.source))],
    receipts:keep,proceeds:keep.reduce((n,a)=>n+a.proceeds,0),returned:keep.reduce((n,a)=>n+a.returned,0)}
}

// 先按本人分開核對。相同人、金額、單位或職務均不足以判為同一行為。
// 有新收據可另辦，轉述、舊收據重送及針對原案的反證由原司法程序另核。
export function separateJudged(s:Society,h:Hearing,rows:Finding[],review=false){
  const mine=rows.filter(r=>r.subject===h.person)
  const ids=review?referrals(s,h.person):h.linkedCourts
  if(review)delete h.linkedCourts
  if(!ids?.length)return mine
  const linked=new Set<string>()
  const previous=ids.flatMap(id=>{
    const old=s.cases.hearings[id],q=old?.court
    if(!q||old===h||old.person!==h.person)return []
    if(review&&q.finalDay===undefined&&(q.stage==='待核'||q.stage==='終結'))return []
    return (q.matters??identified(s,old.rows)).map(m=>({id,m}))
  })
  if(!previous.length)return mine
  const next:Finding[]=[]
  for(const r of mine){
    const paid=new Set<string>(),items=receipts(s,r)
    const refuted=r.facts.flatMap(k=>{
      const f=s.book.facts[k]
      return f.kind==='更正'&&f.subject===h.person?f.conduct?.refutes??[]:[]
    })
    let matched=false
    for(const {id,m} of previous){
      // 新發生的損害原件另核瀆職。較早審理的同次簽字不能使後來的事故消失，也不能重算收款。
      if(r.liability==='失職'&&r.loss&&r.facts.some(k=>s.book.facts[k].conduct?.chain&&!m.acts.includes(k)))continue
      const common=m.paid.some(k=>items.some(x=>x.fact===k)||r.facts.includes(k)||refuted.includes(k))
      const prior=m.acts.some(k=>r.facts.includes(k)||refuted.includes(k))||
        m.group===r.group&&['澄清','未證實'].includes(r.liability)
      if(!common&&(items.length||!prior))continue
      matched=true
      linked.add(id)
      for(const k of m.paid)paid.add(k)
    }
    if(!matched){next.push(r);continue}
    const fresh=remainder(s,r,paid)
    if(fresh)next.push(fresh)
  }
  if(review&&linked.size)h.linkedCourts=[...linked]
  return next
}
