import type {Archive,Pack} from '../domain/schema.ts'
import {careerAsOf,getJurisdiction,getRoster,roll} from '../domain/index.ts'
import {confirmedDay} from '../domain/offices.ts'
import {electedTerm} from '../domain/events.ts'
import {validDay} from './calendar.ts'
import type {ArchiveCounts,Partition} from './archive.ts'

export const origins={spring:'1979-01-01',south:'1991-07-01'} as const
export type Origin=keyof typeof origins
export type Notice={
  id:string; printed:string; occurred?:string; title:string; kind:string; names?:string[]; source:string
}
export type County={province:string;name:string;district:string;observations:{when:string;source:string}[]}
export type Era={county:County;bulletins:Notice[];cutoff:string}
export type Opening=ReturnType<typeof historyAt>
export type World=Era & {openings:Record<Origin,Opening>}
export type Release={
  format:1;rules:string;data:string;revision:string;cutoff:string;starts:typeof origins
  files:Record<'data'|'world',{path:string;sha256:string;bytes:number}>
  // 舊版只有整包。新版另列逐表實數，不含劇本補入的地點。
  counts?:ArchiveCounts;partitions?:Partition[]
  coverage:{people:number;careers:number;entries:number;seats:number;places:number;press:number;policies:number;
    mentions:number;undated:number;gaps:string[];blocked:string[]}
}
export type Bundle={archive:Pack;world:World;manifest:Release}

export function regionalHistoryAt(data:Archive,at:string){
  const seats=data.places.flatMap(p=>getRoster(data,p.id,at).map(r=>({
    id:r.seat.id,status:r.status,holders:r.current.map(c=>c.person),agents:r.agents.map(g=>g.id)
  })))
  const jurisdictions=data.places.map(p=>({place:p.id,parent:getJurisdiction(data,p.id,at)?.parent??null}))
  return {seats,jurisdictions}
}
// 任職按生效日，見報按出版日。日程游標指向下一筆，直接開局不觸發舊事件。
export function historyAt(data:Pack,era:Era,day:string){
  if(!validDay(day))throw Error('無效的查詢日期')
  const at=day>era.cutoff?era.cutoff:day
  const {seats,jurisdictions}=regionalHistoryAt(data,at)
  const careers=data.careers.filter(c=>(c.effective??confirmedDay(c.start))<=at).map(c=>c.id)
  const term=electedTerm(data,at)
  const committee=term===undefined?[]:roll(data,term,at).map(e=>({id:e.id,rank:e.effective}))
  const next=era.bulletins.findIndex(n=>n.printed>at)
  const cursor=next===-1?era.bulletins.length:next
  return {asOf:at,seats,jurisdictions,careers,committee,cursor,
    region:era.county.district,estimated:!era.county.observations.some(o=>o.when===at),
    policies:era.bulletins.slice(0,cursor).filter(n=>n.kind==='制度').map(n=>n.id)}
}
export function enter(b:Bundle,id:Origin){
  if(!Object.hasOwn(origins,id))throw Error('無此開局')
  if(b.manifest.coverage.blocked.includes(id))throw Error('開局所需資料不足')
  return structuredClone(b.world.openings[id])
}
export function careerInWorld(b:Bundle,id:string,day:string){
  return careerAsOf(b.archive,id,day>b.world.cutoff?b.world.cutoff:day)
}

export async function sha256(text:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('')
}
export async function archiveText(base:string,path:string,key:string){
  const retry=():never=>{throw Error('資料未載入，請連線後重試。原進度已保留。')}
  const r=await fetch(base+'archive/'+path+'?v='+encodeURIComponent(key)).catch(retry)
  if(!r.ok)throw Error('資料缺漏，請連線後重新載入。原進度已保留。')
  return r.text().catch(retry)
}
export async function verifiedText(base:string,path:string,hash:string,bytes?:number){
  const str=await archiveText(base,path,hash)
  if(bytes!==undefined&&new TextEncoder().encode(str).length!==bytes||await sha256(str)!==hash)
    throw Error('世界資料校驗失敗，請重新載入。')
  return str
}
export async function readManifest(base:string,version:string,expected:string):Promise<Release>{
  const manifest:Release=JSON.parse(await verifiedText(base,'manifest.json',expected))
  if(manifest.format!==1||manifest.data!==version||manifest.files?.data?.path!=='data.json'||
    manifest.files?.world?.path!=='world.json'||(await sha256(JSON.stringify(manifest.files))).slice(0,16)!==manifest.revision)
    throw Error('史料版本不相容，請重新載入。')
  return manifest
}
export async function readTimeline(base:string,manifest:Release):Promise<World>{
  const file=manifest.files.world
  const world:World=JSON.parse(await verifiedText(base,'world.json',file.sha256,file.bytes))
  const invalid=()=>Error('劇本起點或日程與核定資料不符，請重新載入。')
  if(!world||!validDay(world.cutoff)||world.cutoff!==manifest.cutoff||
    JSON.stringify(manifest.starts)!==JSON.stringify(origins)||!world.openings||
    Object.keys(world.openings).length!==Object.keys(origins).length||
    !Array.isArray(world.county?.observations)||!Array.isArray(world.bulletins)||
    world.bulletins.length!==manifest.coverage?.press)throw invalid()
  for(const origin of Object.keys(origins) as Origin[]){
    const day=origins[origin]
    if(world.openings[origin]?.asOf!==(day>world.cutoff?world.cutoff:day))throw invalid()
  }
  const seen=new Set<string>()
  let last=''
  for(const n of world.bulletins){
    if(!n?.id||seen.has(n.id)||!validDay(n.printed)||n.printed<last||n.printed>world.cutoff||
      n.occurred!==undefined&&(!validDay(n.occurred)||n.occurred>n.printed))throw invalid()
    seen.add(n.id)
    last=n.printed
  }
  return world
}
// 獨立校驗兩個檔案不能證明它們採用了同一組起點。履歷和屆次名冊須等跨區資料補齊才可核對。
export function checkedBundle(archive:Pack,world:World,manifest:Release):Bundle{
  for(const start of Object.keys(origins) as Origin[]){
    if(JSON.stringify(world.openings[start])!==JSON.stringify(historyAt(archive,world,origins[start])))
      throw Error('起點履歷、名冊或日程與核定資料不符，請重新載入。')
  }
  return {archive,world,manifest}
}
export async function readWorld(base:string,archive:Pack,expected:string):Promise<Bundle>{
  const manifest=await readManifest(base,archive.version,expected)
  if(await sha256(JSON.stringify(archive))!==manifest.files.data.sha256)throw Error('史料版本不相容')
  const world=await readTimeline(base,manifest)
  return checkedBundle(archive,world,manifest)
}
