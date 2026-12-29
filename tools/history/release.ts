import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {historyAt,origins,type Bundle,type Era,type Origin,type Release} from '../../packages/runtime/world.ts'
import type {Pack} from '../../packages/domain/schema.ts'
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
export function release(archive:Pack,era=loadEra()):Bundle{
  const result=coverage(archive,era)
  if(result.blocked.length)throw Error('驗收版缺少開局依賴 '+result.blocked.join('、'))
  const openings={spring:historyAt(archive,era,origins.spring),south:historyAt(archive,era,origins.south)}
  const world={...era,openings}
  const files={data:file('data.json',archive),world:file('world.json',world)}
  const manifest:Release={format:1,rules:'0.9',data:archive.version,revision:digest(JSON.stringify(files)).slice(0,16),
    cutoff:era.cutoff,starts:origins,files,coverage:result}
  return {archive,world,manifest}
}
