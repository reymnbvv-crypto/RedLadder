import type {Fact} from './events.ts'
import type {Society} from './society.ts'

// 這份索引只控管實際收付。承辦機關須另行取得退還憑證，不能由帳戶餘額反推知情或免責。
export type Adjustment={returns:string[];charges:string[]}
const entry=(s:Society,original:string)=>s.finance.adjustments?.[original]
function edit(s:Society,original:string){
  const index=s.finance.adjustments??={}
  return index[original]??={returns:[],charges:[]}
}
export function trackClaim(s:Society,original:string,key:string){
  const rows=edit(s,original).charges
  if(!rows.includes(key))rows.push(key)
}
export function trackRefund(s:Society,original:string,id:string){
  const rows=edit(s,original).returns
  if(!rows.includes(id))rows.push(id)
}

// 只按連結的原付款單取額。追繳單以人分列，同一份給付不能多人各收全額。罰金、沒收另計。
export function principal(s:Society,original:string,person?:number){
  const p=s.book.facts[original]?.payment,row=entry(s,original)
  if(!p)return 0
  if(!row)return p.cents
  let amount=p.cents
  for(const id of row.returns){
    const r=s.book.facts[id]
    if(r.kind==='退還實物')return 0
    amount-=r.payment!.cents
  }
  for(const key of row.charges){
    const c=s.cases.treasury.charges[key]
    if(c.person!==person)amount-=Math.max(c.active?c.charged:0,c.taken)
  }
  return Math.max(0,amount)
}
export function refundBlock(s:Society,original:string,person:number){
  const row=entry(s,original)
  if(!row)return
  const own=s.cases.treasury.charges[person+'/追繳/'+original]
  if(own?.active&&own.charged>0)return own.taken>=own.charged?'已繳回，毋須另退原付款人。':
    '已列入追繳，請在紀律頁核對未清餘額。'
  if(principal(s,original)!==s.book.facts[original]?.payment?.cents)return '原收據已有後續收付，不能重退全額。'
}

// 預演整批退款，分次或同批均不得超過餘額。收付相反、受益人相同且只引用一張原單。
export function refundSource(s:Society,f:Fact,staged:Record<string,Fact>,batch:Map<string,number>){
  if(f.kind!=='退還代付'&&f.kind!=='退還款項')return
  const r=f.payment!
  const candidates=(f.links??[]).map(ref=>staged[ref]).filter(a=>a?.payment&&a.payment.from===r.to&&
    (a.payment.benefit??a.payment.to)===(r.benefit??r.from)&&
    (f.kind==='退還代付'?a.kind==='第三方代付':['利益款項','收受財物','挪取公款'].includes(a.kind)))
  if(candidates.length!==1)throw Error('請核對退還原件及付款人。')
  const a=candidates[0],n=(batch.get(a.id)??0)+r.cents
  const available=s.book.facts[a.id]?principal(s,a.id):a.payment!.cents
  if(n>available||entry(s,a.id)?.charges.some(k=>s.cases.treasury.charges[k].active))
    throw Error('原件已處理或尚有追繳款，請核對本次退還。')
  batch.set(a.id,n)
  return a.id
}
