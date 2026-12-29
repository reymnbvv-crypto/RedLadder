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
export const actions = ['收文','簽發','覆核','主持會議','推薦','審批','任命'] as const
export type Action = typeof actions[number]
const powers = z.array(z.enum(actions)).min(1).refine(a=>new Set(a).size===a.length)
const interval = { from:z.iso.date(), until:z.iso.date() }
const seat = z.strictObject({
  id, place:id, org:text, post:text, exclusive:z.boolean(),
  unit:id.optional(), slot:z.int().positive().optional(), capacity:z.int().positive().optional(),
  grade:text.optional(), reportsTo:id.optional(), powers:powers.optional(),
  established:z.iso.date().optional(), abolished:z.iso.date().optional(),
  ruleSource:id.optional(), incompatible:z.array(id).optional(),
})
const vacancy = z.strictObject({ ...record, ...interval, seat:id, generatable:z.boolean() })
const grant = z.strictObject({ ...record, ...interval, seat:id, person:id, powers, issuer:text })
export const career = z.strictObject({
  ...dated, person: id, role: text, seat: id.optional(), detailSource: id.optional(),
  personalGrade:text.optional(), duty:text.optional(),
  effective:z.iso.date().optional(), relieved:z.iso.date().optional(), reliefSource:id.optional(),
  type: z.enum(['學習', '工作', '任職']),
})
export const termNumber=z.int().positive()
const entry = z.strictObject({
  ...record, person: id, term:termNumber,
  position: z.int().positive(), rank: z.enum(['委員', '候補委員']),
  annotation: text.optional()
})
const change = z.strictObject({ ...record, entry: id, day: z.iso.date() })
const milestone = {...record,title:text}
const congress = {...milestone,when:z.iso.date(),term:termNumber}
const event = z.discriminatedUnion('kind',[
  z.strictObject({...milestone,kind:z.literal('任職'),when:period,place:id,career:id}),
  z.strictObject({...milestone,kind:z.literal('批准'),when:z.iso.date(),place:id}),
  z.strictObject({...milestone,kind:z.literal('區劃快照'),when:period.refine(s=>s.length===7),place:id}),
  z.strictObject({...congress,kind:z.literal('當選'),members:z.int().positive().optional(),alternates:z.int().nonnegative().optional()}),
  z.strictObject({...congress,kind:z.literal('出席'),members:z.int().nonnegative(),alternates:z.int().nonnegative()}),
  z.strictObject({...congress,kind:z.literal('遞補')})
])
// 同一事件的轉載與其他佐證只新增連結，無任免或名冊效果。
const witness=z.strictObject({...record,event:id})

// 只有下列欄位可以進發布包。審核草稿與原始網頁另存。
export const tables = {
  sources: source, people: person, places: place, authorities: authority,
  seats: seat, careers: career, entries: entry, promotions: change,
  vacancies: vacancy, grants: grant,
  events: event, witnesses: witness,
}
export type Table = keyof typeof tables
// 建庫外鍵和分包依賴共用。席位自引用及互斥清單另由職權檢核處理。
export const links: Partial<Record<Table, Record<string,Table>>> = {
  people: { source: 'sources' }, seats: { place: 'places', ruleSource: 'sources' },
  vacancies: { source:'sources', seat:'seats' },
  grants: { source:'sources', seat:'seats', person:'people' },
  authorities: { source: 'sources', place: 'places' },
  careers: { source: 'sources', person: 'people', seat: 'seats', detailSource: 'sources', reliefSource:'sources' },
  entries: { source: 'sources', person: 'people' },
  promotions: { source: 'sources', entry: 'entries' },
  events: { source:'sources', place:'places', career:'careers' },
  witnesses: { source:'sources', event:'events' }
}
export const keys = Object.keys(tables) as Table[]
export type Archive = { [K in Table]: z.infer<(typeof tables)[K]>[] }
export type Person = Archive['people'][number]
export type Seat = Archive['seats'][number]
export type Grant = Archive['grants'][number]
export type Career = Archive['careers'][number]
export type Entry = Archive['entries'][number]
export type Pack = Archive & { version: string; format: 1 }
