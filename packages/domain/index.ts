import type { Archive, Career } from './schema.ts'
import { archiveBook, confirmedDay, officeAt } from './offices.ts'
import { elections, electedTerm } from './events.ts'

export const earliest = (value: string) => value.length === 4 ? value + '-01' : value
export const latest = (value: string) => value.length === 4 ? value + '-12' : value

// 按月查詢取月初；有確切交接日則使用該日。只知年份不猜測交接月份。
export function stateAt(item: Pick<Career, 'start'|'end'|'effective'|'relieved'>, when: string) {
  const at=when.length===7?when+'-01':when
  const from=item.effective??item.start,until=item.relieved??item.end
  if(at<from)return '尚未開始'
  if(at>=confirmedDay(until))return '已結束'
  if(at<confirmedDay(from)||at>=until)return '交接待考'
  return '期間內'
}

// 只對明確宣告唯讀的發布包使用索引。草稿與模擬中的人事表仍按當前內容查詢。
function grouped<T>(items:T[],key:(x:T)=>string|undefined){
  const out=new Map<string,T[]>()
  for(const item of items){
    const id=key(item)
    if(id===undefined)continue
    let bucket=out.get(id)
    if(!bucket)out.set(id,bucket=[])
    bucket.push(item)
  }
  return out
}
function makeIndex(data:Archive){
  const book=archiveBook(data)
  return {book,seats:grouped(book.seats,s=>s.place),terms:grouped(book.terms,t=>t.seat),grants:grouped(book.grants,g=>g.seat),
    careers:grouped(data.careers,c=>c.person),jobs:grouped(data.careers,c=>c.seat)}
}
const indices=new WeakMap<Archive,ReturnType<typeof makeIndex>>()
export function indexPublished(data:Archive){indices.set(data,makeIndex(data))}
export const readBook=(data:Archive)=>indices.get(data)?.book??archiveBook(data)

export function getCareer(data: Archive, person: string) {
  const i=indices.get(data)
  return (i?(i.careers.get(person)??[]).slice():data.careers.filter(c => c.person === person))
    .sort((a,b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
}

export function getRoster(data: Archive, place: string, month: string) {
  const book=readBook(data)
  const i=indices.get(data)
  const at=month.length===7?month+'-01':month
  const seats=i?(i.seats.get(place)??[]).slice():data.seats.filter(s=>s.place===place)
  return seats.sort((a,b)=>Number(b.exclusive)-Number(a.exclusive)).map(seat=>{
    const subset=i?{...book,seats:[seat],terms:i.terms.get(seat.id)??[],grants:i.grants.get(seat.id)??[]}:book
    const info=officeAt(subset,seat.id,at)
    const rows=i?i.jobs.get(seat.id)??[]:data.careers.filter(c=>c.seat===seat.id)
    const current=rows.filter(c=>info.current.some(t=>t.id===c.id))
    const possible=rows.filter(c=>info.possible.some(t=>t.id===c.id))
    return {...info,current,possible,status:current.length?'已記載':info.status}
  })
}

// 玩家查詢只給已發生的履歷。查史料介面仍可讀完整時間軸。
export function careerAsOf(data:Archive,person:string,when:string){
  const at=when.length===7?when+'-01':when
  return getCareer(data,person).flatMap(c=>{
    if((c.effective??confirmedDay(c.start))>at)return []
    const past=stateAt(c,at)==='已結束'
    return [{id:c.id,role:c.role,seat:c.seat,start:c.effective??c.start,
      end:past?c.relieved??c.end:null,source:c.source,type:c.type}]
  })
}

export function sharedTerms(data:Archive,a:string,b:string,day:string){
  if(a===b)return []
  return elections(data).filter(e=>day>=e.when).flatMap(({term})=>{
    const entries=data.entries.filter(e=>e.term===term)
    const left=entries.find(e=>e.person===a)
    const right=entries.find(e=>e.person===b)
    return left&&right?[{term,left,right}]:[]
  })
}

export function getJurisdiction(data: Archive, place: string, at: string) {
  const month=at.slice(0,7)
  const found=data.authorities.find(a => a.place === place && stateAt(a, month) === '期間內')
  if(at.length===10&&found&&data.events.some(e=>e.kind==='區劃快照'&&e.place===place&&e.when===month&&e.source===found.source)){
    // 年底名錄不能倒填到同月批准日。
    const next=new Date(at)
    next.setUTCDate(next.getUTCDate()+1)
    if(next.toISOString().startsWith(month))return undefined
  }
  return found
}

export function roll(data: Archive, term: number, day: string) {
  if(electedTerm(data,day)!==term)return []
  const later = new Map(data.promotions.filter(p => p.day <= day).map(p => [p.entry, p]))
  return data.entries.filter(e => e.term === term).map(e => ({
    ...e, change: later.get(e.id), effective: later.has(e.id) ? '委員' as const : e.rank
  }))
}
