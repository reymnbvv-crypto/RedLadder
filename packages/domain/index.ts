import type { Archive, Career } from './schema.ts'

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
  return data.seats.filter(s => s.place === place).sort((a,b)=>Number(b.exclusive)-Number(a.exclusive)).map(seat => {
    const rows = data.careers.filter(c => c.seat === seat.id)
    const current = rows.filter(c => stateAt(c, month) === '期間內')
    const possible = rows.filter(c => stateAt(c, month) === '交接待考')
    return { seat, current, possible, status: current.length ? '已記載' : possible.length ? '交接待考' : '姓名待查' }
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
