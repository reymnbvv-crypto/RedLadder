import type {Pack} from '../domain/schema.ts'
import {careerAsOf,getJurisdiction,getRoster,roll} from '../domain/index.ts'
import {confirmedDay} from '../domain/offices.ts'
import {electedTerm} from '../domain/events.ts'
import {validDay} from './calendar.ts'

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
  coverage:{people:number;careers:number;entries:number;seats:number;places:number;press:number;policies:number;
    mentions:number;undated:number;gaps:string[];blocked:string[]}
}
export type Bundle={archive:Pack;world:World;manifest:Release}

// 任職按生效日，見報按出版日。日程游標指向下一筆，直接開局不觸發舊事件。
export function historyAt(data:Pack,era:Era,day:string){
  if(!validDay(day))throw Error('無效的查詢日期')
  const at=day>era.cutoff?era.cutoff:day
  const seats=data.places.flatMap(p=>getRoster(data,p.id,at).map(r=>({
    id:r.seat.id,status:r.status,holders:r.current.map(c=>c.person),agents:r.agents.map(g=>g.id)
  })))
  const jurisdictions=data.places.map(p=>({place:p.id,parent:getJurisdiction(data,p.id,at)?.parent??null}))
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
export async function readWorld(base:string,archive:Pack,expected:string):Promise<Bundle>{
  async function fetchText(path:string,hash:string){
    const r=await fetch(base+'archive/'+path+'?v='+hash)
    if(!r.ok)throw Error('缺少 '+path)
    const str=await r.text()
    if(await sha256(str)!==hash)throw Error('世界資料校驗失敗 '+path)
    return str
  }
  const manifest:Release=JSON.parse(await fetchText('manifest.json',expected))
  if(manifest.format!==1||manifest.data!==archive.version||
    await sha256(JSON.stringify(archive))!==manifest.files.data.sha256)throw Error('史料版本不相容')
  const world:World=JSON.parse(await fetchText('world.json',manifest.files.world.sha256))
  if(world.cutoff!==manifest.cutoff||JSON.stringify(manifest.starts)!==JSON.stringify(origins))
    throw Error('劇本日程與版本不符')
  return {archive,world,manifest}
}
