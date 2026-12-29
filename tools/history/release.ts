import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {historyAt,origins,type Bundle,type Era,type Origin,type Release} from '../../packages/runtime/world.ts'
import {archiveCounts,dependencies as partDependencies,emptyArchive,type Partition} from '../../packages/runtime/archive.ts'
import {keys,tables,type Archive,type Pack} from '../../packages/domain/schema.ts'
import {confirmedDay} from '../../packages/domain/offices.ts'
import {elections} from '../../packages/domain/events.ts'
import declarations from '../../data/scenarios/dependencies.json' with {type:'json'}
import {digest} from './library.ts'

const text=z.string().trim().min(1).max(100)
const county=z.strictObject({
  province:text,name:text,district:text,
  observations:z.array(z.strictObject({when:z.iso.date(),source:z.url({protocol:/^https$/})})).min(1)
})
const bulletin=z.strictObject({
  printed:z.iso.date(),occurred:z.iso.date().optional(),line:z.int().positive(),
  kind:z.enum(['會議','地方','農事','制度','人事','汛情']),title:text,
  names:z.array(z.string().min(1).max(10)).optional()
})
const press='https://github.com/fangj/rmrb/blob/babd76828d15fef7cde1247870632d759fb2aa7f/dir/'
const json=(name:string)=>JSON.parse(readFileSync('data/approved/era/'+name+'.json','utf8'))
export function loadEra(raw:unknown=json('bulletins'),region:unknown=json('county')):Era{
  const seen=new Set<string>()
  const cutoff='1992-12-31'
  const bulletins=z.array(bulletin).parse(raw).map(({line,...entry})=>{
    const {printed,occurred}=entry
    const id='news-'+printed+'-'+line
    if(seen.has(id)||printed>cutoff||occurred&&occurred>printed)throw Error('史料日程重號或日期錯誤 '+id)
    seen.add(id)
    const source=press+printed.slice(0,4)+'年'+printed.slice(5,7)+'月.md#L'+line
    return {id,...entry,source}
  }).sort((a,b)=>a.printed.localeCompare(b.printed)||a.id.localeCompare(b.id))
  return {county:county.parse(region),bulletins,cutoff}
}

const starts=Object.keys(origins) as Origin[]
const id=z.string().regex(/^[a-zA-Z][\w-]{0,80}$/)
const needs=z.strictObject({
  observations:z.array(z.iso.date()),
  bulletins:z.array(id),
  careers:z.array(z.strictObject({id,person:id,seat:id}))
})
const dependencies=z.strictObject({
  county:county.omit({observations:true}).extend({id}),
  shared:needs,
  byOrigin:z.record(z.enum(starts),needs),
  gaps:z.array(text)
})

// 兩局都會走到共同後段，若缺早年的資料則只限制有宣告依賴的那一局。
// 建包時核對劇本，不把依賴表或尚未列入史料的虛構席位寫入發行檔。
export function coverage(pack:Pack,era:Era,raw:unknown=declarations):Release['coverage']{
  const {county:required,shared,byOrigin,gaps}=dependencies.parse(raw)
  const places=new Map(pack.places.map(p=>[p.id,p.name]))
  const conflict=places.has(required.id)&&places.get(required.id)!==required.name
  places.set(required.id,required.name)
  const sameCounty=!conflict&&era.county.province===required.province&&
    era.county.district===required.district&&era.county.name===required.name
  const observed=new Set(era.county.observations.map(o=>o.when))
  const printed=new Set(era.bulletins.map(n=>n.id))
  const people=new Set(pack.people.map(p=>p.id))
  const seats=new Set(pack.seats.map(s=>s.id))
  const terms=new Map(pack.careers.map(c=>[c.id,c]))
  function covered(part:z.infer<typeof needs>){
    return part.observations.every(day=>observed.has(day))&&
      part.bulletins.every(key=>printed.has(key))&&
      part.careers.every(({id,person,seat})=>{
        const term=terms.get(id)
        return people.has(person)&&seats.has(seat)&&term?.person===person&&term.seat===seat
      })
  }
  const common=sameCounty&&covered(shared)
  const blocked=starts.filter(start=>!common||!covered(byOrigin[start]))
  return {people:pack.people.length,careers:pack.careers.length,entries:pack.entries.length,
    seats:pack.seats.length,places:places.size,press:era.bulletins.length,
    policies:era.bulletins.filter(r=>r.kind==='制度').length,
    mentions:new Set(era.bulletins.flatMap(r=>r.names??[])).size,
    undated:pack.careers.filter(c=>c.start.length===4||c.end.length===4).length,gaps,blocked}
}
const file=(path:string,content:unknown)=>{
  const raw=JSON.stringify(content)
  return {path,sha256:digest(raw),bytes:Buffer.byteLength(raw)}
}
type WritePart=(path:string,text:string)=>void
type Group={region:string|null;from:string|null;until:string|null;rows:Archive}
const firstDay=(s:string)=>s.length===4?s+'-01-01':s.length===7?s+'-01':s
function afterEvent(when:string){
  const d=new Date(firstDay(when))
  if(when.length===4)d.setUTCFullYear(d.getUTCFullYear()+1)
  else if(when.length===7)d.setUTCMonth(d.getUTCMonth()+1)
  else d.setUTCDate(d.getUTCDate()+1)
  return d.toISOString().slice(0,10)
}

// 地方索引、五年一組的生效資料、未對應席位的履歷和各屆名冊各自建包。
// 跨期任職只寫一次，查詢範圍延至最後可能離任日。原始年月精度保持不變。
function partitions(data:Pack,write?:WritePart):Partition[]{
  const groups=new Map<string,Group>()
  function group(id:string,region:string|null=null,from:string|null=null,until:string|null=null){
    let g=groups.get(id)
    if(!g){
      g={region,from,until,rows:emptyArchive()}
      groups.set(id,g)
    }
    if(from&&g.from&&from<g.from)g.from=from
    if(until&&g.until&&until>g.until)g.until=until
    return g.rows
  }
  const area=(region:string)=>group('area-'+region,region)
  function period(region:string|null,start:string,until:string){
    const year=Number(start.slice(0,4))
    const prefix=region?'period-'+region:'careers'
    return group(prefix+'-'+(year-year%5),region,firstDay(start),until)
  }
  const places=new Map(data.seats.map(s=>[s.id,s.place]))
  const location=(seat:string)=>places.get(seat)??null
  const catalog=group('catalog')
  catalog.sources.push(...data.sources)
  for(const p of data.places)area(p.id).places.push(p)
  for(const s of data.seats)area(s.place).seats.push(s)
  for(const a of data.authorities)period(a.place,a.start,confirmedDay(a.end)).authorities.push(a)
  for(const c of data.careers){
    const from=c.effective??c.start,until=c.relieved??confirmedDay(c.end)
    period(c.seat?location(c.seat):null,from,until).careers.push(c)
  }
  for(const g of data.grants)period(location(g.seat),g.from,g.until).grants.push(g)
  for(const v of data.vacancies)period(location(v.seat),v.from,v.until).vacancies.push(v)

  const terms=elections(data)
  const lists=new Map(terms.map((e,i)=>[e.term,group('term-'+e.term,null,e.when,terms[i+1]?.when??null)]))
  const entries=new Map(data.entries.map(e=>[e.id,e.term]))
  for(const e of data.entries)lists.get(e.term)!.entries.push(e)
  for(const p of data.promotions)lists.get(entries.get(p.entry)!)!.promotions.push(p)
  const events=new Map<string,Archive>()
  for(const e of data.events){
    const rows='place' in e?period(e.place,e.when,afterEvent(e.when)):lists.get(e.term)!
    rows.events.push(e)
    events.set(e.id,rows)
  }
  for(const w of data.witnesses)events.get(w.event)!.witnesses.push(w)

  // 人物原件優先放在最早一個已知席位的地區，僅決定儲存位置，不推定籍貫或關係。
  // 單見於名冊的人物隨首次出現的屆次讀入。後來的異地任職依穩定編號引用同一份原件。
  const people=new Map<string,Archive>()
  const assignments=[
    ...data.careers.flatMap(c=>c.seat?[{person:c.person,seat:c.seat,from:firstDay(c.effective??c.start)}]:[]),
    ...data.grants
  ].sort((a,b)=>a.from<b.from?-1:a.from>b.from?1:a.seat<b.seat?-1:a.seat>b.seat?1:0)
  for(const a of assignments)if(!people.has(a.person))people.set(a.person,area(places.get(a.seat)!))
  for(const c of data.careers)if(!people.has(c.person))people.set(c.person,catalog)
  for(const rows of lists.values())for(const e of rows.entries)if(!people.has(e.person))people.set(e.person,rows)
  for(const p of data.people)(people.get(p.id)??catalog).people.push(p)

  const deps=partDependencies(new Map([...groups].map(([id,g])=>[id,g.rows])))
  return [...groups.keys()].sort().map(id=>{
    const {region,from,until,rows}=groups.get(id)!
    const raw=JSON.stringify({format:1,version:data.version,id,rows})
    const path='parts/'+digest(id).slice(0,24)+'.json'
    write?.(path,raw)
    return {id,region,from,until,counts:archiveCounts(rows),dependsOn:deps.get(id)!,
      path,sha256:digest(raw),bytes:Buffer.byteLength(raw)}
  })
}

export function release(archive:Pack,era=loadEra(),write?:WritePart):Bundle{
  const result=coverage(archive,era)
  if(result.blocked.length)throw Error('驗收版缺少開局依賴 '+result.blocked.join('、'))
  const {format,version,...data}=archive
  if(format!==1||digest(JSON.stringify(data)).slice(0,12)!==version||Object.keys(data).length!==keys.length)
    throw Error('核定史料內容與版本不符')
  for(const k of keys)for(const row of archive[k])tables[k].parse(row)
  const openings={spring:historyAt(archive,era,origins.spring),south:historyAt(archive,era,origins.south)}
  const world={...era,openings}
  const files={data:file('data.json',archive),world:file('world.json',world)}
  const manifest:Release={format:1,rules:'0.9',data:archive.version,revision:digest(JSON.stringify(files)).slice(0,16),
    cutoff:era.cutoff,starts:origins,files,coverage:result,counts:archiveCounts(archive),partitions:partitions(archive,write)}
  return {archive,world,manifest}
}
