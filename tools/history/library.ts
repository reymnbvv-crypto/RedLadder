import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { keys, tables, type Archive, type Pack, type Table } from '../../packages/domain/schema.ts'
import { earliest, latest } from '../../packages/domain/index.ts'
import { validateEvents } from '../../packages/domain/events.ts'
import { archiveBook, validateOffices } from '../../packages/domain/offices.ts'

export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export function approved(dir = 'data/approved'): Archive {
  const records = Object.fromEntries(keys.map(k => [k, [] as unknown[]]))
  for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const batch = JSON.parse(readFileSync(dir + '/' + file, 'utf8'))
    for (const [k, rows] of Object.entries(batch)) {
      if (!keys.includes(k as Table) || !Array.isArray(rows)) throw Error('未定義的資料表 ' + k)
      records[k].push(...rows)
    }
  }
  if (existsSync(dir + '/changes')) {
    let previous = 'base'
    for (const file of readdirSync(dir + '/changes').filter(f => f.endsWith('.json')).sort()) {
      const revision = JSON.parse(readFileSync(dir + '/changes/' + file, 'utf8'))
      if (revision.id+'.json'!==file || revision.previous!==previous) throw Error('修訂順序中斷 '+file)
      previous = revision.id
      applyChanges(records as Archive, revision.edits, true)
    }
  }
  return records as Archive
}

export interface Edit { table: Table; id: string; value: unknown; before?: unknown }
export function applyChanges(data: Archive, edits: Edit[], replay = false) {
  const seen = new Set<string>()
  return edits.map(({ table, id, value, before }) => {
    if (!keys.includes(table) || seen.has(table + '/' + id)) throw Error('資料表或重複項目錯誤')
    seen.add(table + '/' + id)
    const rows: {id:string}[] = data[table]
    const index = rows.findIndex(row => row.id === id)
    const previous = rows[index] ?? null
    if (replay && JSON.stringify(previous) !== JSON.stringify(before)) throw Error('修訂鏈不符 ' + id)
    const next = value === null ? null : tables[table].parse(value)
    if (next && next.id !== id) throw Error('識別碼不符 ' + id)
    if (next && index < 0) rows.push(next)
    else if (next) rows[index] = next
    else if (index >= 0) rows.splice(index,1)
    else throw Error('無對應資料 ' + id)
    return { table, id, before: previous, value: next }
  })
}

const links: Partial<Record<Table, Record<string,Table>>> = {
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

function check(data: Archive) {
  validateOffices(archiveBook(data))
  validateEvents(data)
  const spans = new Map<string, Archive['authorities']>()
  for (const item of [...data.careers, ...data.authorities]) {
    if (!('effective' in item&&item.effective&&item.relieved&&item.effective<item.relieved) && earliest(item.start) >= latest(item.end) && !(item.start === item.end && item.start.length === 4))
      throw Error('起訖錯誤 ' + item.id)
    if (!('place' in item)) continue
    const group = item.place
    const others = spans.get(group) ?? []
    for (const other of others) {
      // 同一個交接年可共用一個界點，其他不明確的重疊須先複核。
      if (other.end !== item.start && item.end !== other.start &&
          earliest(item.start) < latest(other.end) && earliest(other.start) < latest(item.end))
        throw Error('任期或隸屬重疊 ' + other.id + ' / ' + item.id)
    }
    spans.set(group, [...others, item])
  }
  for (const change of data.promotions) {
    if (data.entries.find(e => e.id === change.entry)?.rank !== '候補委員')
      throw Error('遞補對象必須為候補委員 ' + change.entry)
  }
}

// 所有表名與外鍵來自固定結構，值一律以參數傳入。
export function rebuild(input: Archive, path = ':memory:'): Pack {
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
    const rows: Record<string,unknown[]> = {}
    for (const k of keys) {
      const refs = Object.entries(links[k] ?? {})
      const columns = refs.map(([f,target]) =>
        `, "${f}" TEXT GENERATED ALWAYS AS (json_extract(body,'$.${f}')) STORED REFERENCES "${target}"(id)`).join('')
      db.exec(`CREATE TABLE "${k}" (id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)) ${columns}) STRICT`)
      for (const [field] of refs) db.exec(`CREATE INDEX "${k}_${field}" ON "${k}"("${field}")`)
      const insert = db.prepare(`INSERT INTO "${k}"(id,body) VALUES(?,?)`)
      for (const candidate of input[k]) {
        const row = tables[k].parse(candidate)
        try { insert.run(row.id, JSON.stringify(row)) }
        catch (err) { throw Error(k + '/' + row.id + ' ' + String(err)) }
      }
      rows[k] = db.prepare(`SELECT body FROM "${k}" ORDER BY id`).all().map(r => JSON.parse(String(r.body)))
    }
    db.exec(`
      CREATE UNIQUE INDEX person_term ON entries(json_extract(body,'$.term'),person);
      CREATE UNIQUE INDEX member_order ON entries(json_extract(body,'$.term'),json_extract(body,'$.rank'),json_extract(body,'$.position'));
      CREATE UNIQUE INDEX once_only ON promotions(entry);
      CREATE INDEX tenure_by_date ON careers(seat,json_extract(body,'$.start'));
    `)
    const data = rows as Archive
    check(data)
    db.exec('COMMIT')
    return { format: 1, version: digest(JSON.stringify(data)).slice(0,12), ...data }
  } finally { db.close() }
}
