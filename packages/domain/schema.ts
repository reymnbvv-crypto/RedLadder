import { z } from 'zod'

const id = z.string().regex(/^[a-zA-Z][\w-]{0,80}$/)
const text = z.string().trim().min(1).max(180)
export const period = z.string().regex(/^(?:19|20)\d\d(?:-(?:0[1-9]|1[0-2]))?$/)
const record = { id, source: id }
const dated = { ...record, start: period, end: period }
const source = z.strictObject({
  id, title: text, kind: z.enum(['簡歷', '名單', '區劃', '公報', '報導', '彙編']),
  url: z.url({protocol: /^https$/}), detail: text,
})
const person = z.strictObject({
  ...record, name: text, original: text, hint: text.optional(),
  born: period.optional(), native: text.optional(),
})
const place = z.strictObject({
  id, name: text, lon: z.number().min(-180).max(180), lat: z.number().min(-90).max(90),
})
const authority = z.strictObject({ ...dated, place: id, parent: text, note: text })
const seat = z.strictObject({id, place: id, org: text, post: text, exclusive: z.boolean()})
export const career = z.strictObject({
  ...dated, person: id, role: text, seat: id.optional(), detailSource: id.optional(),
  type: z.enum(['學習', '工作', '任職']),
})
const entry = z.strictObject({
  ...record, person: id, term: z.union([z.literal(19), z.literal(20)]),
  position: z.int().positive(), rank: z.enum(['委員', '候補委員']),
  annotation: text.optional()
})
const change = z.strictObject({ ...record, entry: id, day: z.iso.date() })

// 只有下列欄位可以進發布包。審核草稿與原始網頁另存。
export const tables = {
  sources: source, people: person, places: place, authorities: authority,
  seats: seat, careers: career, entries: entry, promotions: change,
}
export type Table = keyof typeof tables
export const keys = Object.keys(tables) as Table[]
export type Archive = { [K in Table]: z.infer<(typeof tables)[K]>[] }
export type Person = Archive['people'][number]
export type Career = Archive['careers'][number]
export type Entry = Archive['entries'][number]
export type Pack = Archive & { version: string; format: 1 }
