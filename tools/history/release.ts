import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {historyAt,origins,type Bundle,type Era,type Release} from '../../packages/runtime/world.ts'
import type {Pack} from '../../packages/domain/schema.ts'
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

// 僅依明示的試點依賴開放劇本。缺全屆名單不封鎖地方查帳，但中央選任不可用。
export function coverage(pack:Pack,era:Era):Release['coverage']{
  const blocked:string[]=[]
  const has=(date:string)=>era.bulletins.some(n=>n.printed===date)
  if(!has('1978-12-24')||!has('1981-06-14')||!era.county.observations.some(o=>o.when.startsWith('1980')))
    blocked.push('spring')
  if(!has('1991-07-06')||!has('1992-03-02')||!has('1992-03-31')||
     !era.county.observations.some(o=>o.when.startsWith('1991'))||era.county.name!=='鳳陽縣'||
     !['xi-03','xi-04','xi-05','xi-06','xi-07','xi-08'].every(id=>pack.careers.some(c=>c.id===id&&c.seat&&c.person==='xi'))){
    if(!blocked.includes('spring'))blocked.push('spring')
    blocked.push('south')
  }
  const gaps=['十一、十三屆名冊未收，中央選任未開放','鳳陽縣班子與地方改組日期待核',
    '無全國歷年縣界，地方數值採劇本模擬','報載人名只證明相關報導，未據以授予職權']
  return {people:pack.people.length,careers:pack.careers.length,entries:pack.entries.length,
    seats:pack.seats.length,places:pack.places.length+1,press:era.bulletins.length,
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
