import type { Archive, Career } from './schema.ts'
import { archiveBook, officeAt } from './offices.ts'

export const earliest = (value: string) => value.length === 4 ? value + '-01' : value
export const latest = (value: string) => value.length === 4 ? value + '-12' : value

// 以月查詢。只有年份的交接不擅自指定一月，交接年提示可能在任。
export function stateAt(item: Pick<Career, 'start'|'end'>, month: string) {
  if (month < earliest(item.start)) return '尚未開始'
  if (month >= latest(item.end) && item.end.length === 7) return '已結束'
  if (month > latest(item.end)) return '已結束'
  if ((item.start.length === 4 && month < latest(item.start)) ||
      (item.end.length === 4 && month >= earliest(item.end))) return '交接待考'
  return '期間內'
}

export function getCareer(data: Archive, person: string) {
  return data.careers.filter(c => c.person === person)
    .sort((a,b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
}

export function getRoster(data: Archive, place: string, month: string) {
  const book=archiveBook(data)
  const at=month.length===7?month+'-01':month
  return data.seats.filter(s=>s.place===place).sort((a,b)=>Number(b.exclusive)-Number(a.exclusive)).map(seat=>{
    const info=officeAt(book,seat.id,at)
    const rows=data.careers.filter(c=>c.seat===seat.id)
    const current=rows.filter(c=>info.current.some(t=>t.id===c.id))
    const possible=rows.filter(c=>info.possible.some(t=>t.id===c.id))
    return {...info,current,possible,status:current.length?'已記載':info.status}
  })
}

// 玩家查詢只給已發生的履歷。查史料介面仍可讀完整時間軸。
export function careerAsOf(data:Archive,person:string,at:string){
  return getCareer(data,person).flatMap(c=>{
    const month=at.slice(0,7)
    if((c.effective??latest(c.start)+'-01')>at)return []
    const past=c.relieved?at>=c.relieved:stateAt(c,month)==='已結束'
    return [{id:c.id,role:c.role,seat:c.seat,start:c.effective??c.start,
      end:past?c.relieved??c.end:null,source:c.source,type:c.type}]
  })
}

export function sharedTerms(data:Archive,a:string,b:string,day:string){
  if(a===b)return []
  const groups=[{term:19,since:'2017-10-24'},{term:20,since:'2022-10-22'}]
  return groups.filter(t=>day>=t.since).flatMap(({term})=>{
    const entries=data.entries.filter(e=>e.term===term)
    const left=entries.find(e=>e.person===a)
    const right=entries.find(e=>e.person===b)
    return left&&right?[{term,left,right}]:[]
  })
}

export function getJurisdiction(data: Archive, place: string, month: string) {
  return data.authorities.find(a => a.place === place && stateAt(a, month) === '期間內')
}

export function roll(data: Archive, term: number, day: string) {
  if (term===19 && (day<'2017-10-24' || day>='2022-10-22')) return []
  if (term===20 && day<'2022-10-22') return []
  const later = new Map(data.promotions.filter(p => p.day <= day).map(p => [p.entry, p]))
  return data.entries.filter(e => e.term === term).map(e => ({
    ...e, change: later.get(e.id), effective: later.has(e.id) ? '委員' as const : e.rank
  }))
}
