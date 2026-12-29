import {z} from 'zod'
import {eventSources} from './events.ts'
import {getJurisdiction,readBook,stateAt} from './index.ts'
import {officeAt,resolveAuthority} from './offices.ts'
import type {Action,Archive} from './schema.ts'

// 查詢參數由已核批文指定同一職掌在各地的席位。現有資料沒有通用繼受表，
// 不依地名、同日任免或新舊單位名稱自動配對，也不回寫原資料。
type Site={place:string;seat:string}
export type Lineage={source:string;before:readonly Site[];after:readonly Site[]}
type Row=Site&{
  parent:string;parentSource:string;ruleSource:string;status:string
  actor:string|null;reason:string;source?:string
}
const fullDate=z.iso.date()
const stop=(status:'缺件'|'待核'|'來源衝突',reason:string)=>({status,reason,offices:[] as Row[]})

// 只讀核定包或已校驗的相關分包。批准文件、席位設撤、隸屬及任命各有自己的來源和生效日。
export function lineageAt(data:Archive,q:Lineage,day:string,action:Action){
  if(!fullDate.safeParse(day).success)throw Error('無效的查詢日期')
  const a=q.before.length,b=q.after.length,sites=[...q.before,...q.after]
  if(!(a===1&&b>1||b===1&&a>1)||new Set(sites.map(x=>x.place)).size!==sites.length||
    new Set(sites.map(x=>x.seat)).size!==sites.length)return stop('來源衝突','拆併前後須逐地列出獨立席位。')
  const sources=new Set(data.sources.map(s=>s.id))
  if(!sources.has(q.source))return stop('缺件','缺少指定的拆併批文。')
  const notices=data.events.filter(e=>e.kind==='批准'&&eventSources(data,e).includes(q.source))
  const book=readBook(data),offices:Row[]=[]
  const dates=new Set<string>()
  let changed=0
  for(const [i,{place,seat}] of sites.entries()){
    const post=data.seats.find(s=>s.id===seat)
    if(!post||!data.places.some(p=>p.id===place))return stop('缺件','缺少地區或席位。')
    if(post.place!==place)return stop('來源衝突','席位不在所指地區。')
    const evidence=notices.filter(e=>'place' in e&&e.place===place)
    if(!evidence.length)return stop('缺件','批文未能對應所有地區。')
    dates.add(evidence[0].when)
    if(evidence.length>1||dates.size>1)return stop('來源衝突','同一批文記載的批准日期不一致。')
    if(!post.ruleSource||!sources.has(post.ruleSource))return stop('缺件','未見席位設撤依據。')
    const boundary=i<a?post.abolished:post.established
    if(!boundary)return stop('待核','實際撤設日待核，不以批准日代替。')
    if(boundary<evidence[0].when)return stop('來源衝突','席位撤設早於本次批准。')
    if(day>=boundary)changed++
    const info=officeAt(book,seat,day)
    if(info.status==='尚未設立或已撤銷')continue
    const periods=data.authorities.filter(v=>v.place===place&&stateAt(v,day)==='期間內')
    if(periods.length>1)return stop('來源衝突','同一時點有多份隸屬紀錄。')
    const parent=getJurisdiction(data,place,day)
    if(!parent)return stop('待核','當日隸屬未明。')
    // 一律依當日該席的職掌、正式任期及代理查核。不把原地區的人員帶入新席。
    const decision=resolveAuthority(book,seat,day,action)
    if(!sources.has(parent.source)||decision.source&&!sources.has(decision.source))return stop('缺件','隸屬或職權憑據不全。')
    offices.push({place,seat,parent:parent.parent,parentSource:parent.source,ruleSource:post.ruleSource,status:info.status,...decision})
  }
  const [approval]=dates
  const status=day<approval?'批准前':!changed?'待交接':changed<sites.length?'交接中':'已交接'
  return {status,offices,...(status==='批准前'?{}:{change:{kind:a===1?'拆分':'合併',source:q.source,approval}})}
}
