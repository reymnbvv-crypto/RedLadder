import {z} from 'zod'
import {canalVersion,rebuildGame,type Game} from './canal.ts'
import {sha256,type Bundle} from './world.ts'

const id=z.string().regex(/^[a-zA-Z0-9-]{1,64}$/)
const schema=z.strictObject({
  id,origin:z.enum(['spring','south']),seed:z.int().min(0).max(999999),name:z.string().min(1).max(12),
  day:z.iso.date(),choices:z.array(id).max(20)
})
const header={
  game:z.literal('shitu-canal'),rule:z.literal(canalVersion),revision:id,format:z.union([z.literal(1),z.literal(2)])
}
const old=z.strictObject({...header,format:z.literal(1),progress:schema})
const now=z.strictObject({...header,format:z.literal(2),progress:schema,snapshot:z.record(z.string(),z.unknown()),checksum:z.string().length(64)})
const payload=z.discriminatedUnion('format',[old,now])
export type Save=z.infer<typeof payload>
export type Slot={key:string;mode:'自動'|'手動'|'轉換前';time:number;value:Save}
export function progress(s:Game){
  return {id:s.id,origin:s.origin,name:s.name,seed:s.seed,day:s.day,choices:s.log.flatMap(l=>l.action?[l.action]:[])}
}
export function legacy(s:Game):z.infer<typeof old>{
  return {game:'shitu-canal',rule:canalVersion,revision:s.revision,format:1,progress:progress(s)}
}
// 物件鍵的次序不影響結果，陣列次序仍是決定與事件先後的依據。
function canonical(value:unknown){
  return JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)
    ?Object.fromEntries(Object.keys(item).sort().map(k=>[k,item[k]])):item)
}
export async function snapshot(s:Game):Promise<z.infer<typeof now>>{
  const row={...legacy(s),format:2 as const,snapshot:structuredClone(s)}
  return {...row,checksum:await sha256(canonical(row))}
}

export function parseSave(input:unknown):Save{
  const result=payload.safeParse(input)
  if(!result.success)throw Error('無法辨識存檔格式或規則版本，原檔未變更。')
  return result.data
}
// 從決定鏈重建並核對整份快照，包括待辦、職權、隨機序列和跨年紀錄。
export async function restore(b:Bundle,raw:unknown){
  const value=parseSave(raw)
  if(value.revision!==b.manifest.revision)throw Error('需要世界資料版 '+value.revision+'，保留原檔等待相容版本。')
  const s=rebuildGame(b,value.progress,value.progress.choices)
  if(value.format===2){
    const {checksum,...body}=value
    if(await sha256(canonical(body))!==checksum||canonical(s)!==canonical(value.snapshot))
      throw Error('存檔內容或決定紀錄不符。原檔未變更。')
  }
  return s
}

const database='redladder-canal'
function open():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(database,1)
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('slots',{keyPath:'key'})
      req.result.createObjectStore('worlds')
    }
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
}
async function transaction<T>(mode:IDBTransactionMode,operation:(tx:IDBTransaction,done:(v:T)=>void,fail:(e:Error)=>void)=>void){
  const db=await open()
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction(['slots','worlds'],mode)
      let value:T
      let error:Error|undefined
      function fail(e:Error){error=e;tx.abort()}
      tx.oncomplete=()=>resolve(value)
      tx.onabort=()=>reject(error??tx.error??Error('寫入中斷'))
      try{operation(tx,v=>{value=v},fail)}catch(e){fail(e as Error)}
    })
  }finally{db.close()}
}
export const slots=()=>transaction<Slot[]>('readonly',(tx,done)=>{
  const req=tx.objectStore('slots').getAll()
  req.onsuccess=()=>done((req.result as Slot[]).sort((a,b)=>b.time-a.time))
})
export const forget=(shown:Slot)=>transaction<void>('readwrite',(tx,done,fail)=>{
  const records=tx.objectStore('slots')
  const read=records.get(shown.key)
  read.onsuccess=()=>{
    // 轉換前的舊格式沒有 checksum。連同鍵、保存時間和內容核對畫面選定的一筆。
    if(!read.result||canonical(read.result)!==canonical(shown)){
      fail(Error('存檔已更新或刪除。請重新開啟存檔簿核對。'));return
    }
    records.delete(shown.key)
    done()
  }
})
export async function persist(b:Bundle,s:Game,manual=false,previous?:string,backup?:Save){
  if(s.revision!==b.manifest.revision)throw Error('世界資料不相容')
  const value=await snapshot(s)
  const slot:Slot={key:manual?'manual-'+crypto.randomUUID():'auto-'+s.id,mode:manual?'手動':'自動',time:Date.now(),value}
  return transaction<Slot>('readwrite',(tx,done,fail)=>{
    const records=tx.objectStore('slots')
    const worlds=tx.objectStore('worlds')
    const read=records.get(slot.key)
    read.onsuccess=()=>{
      const prior:Slot|undefined=read.result
      // 有前一份快照才能覆寫同一局，另一頁已經刪除時不可當作新局寫回。
      if(previous===undefined?!!prior:!prior||prior.mode!==slot.mode||prior.value.format!==2||
        prior.value.progress.id!==s.id||prior.value.revision!==s.revision||prior.value.checksum!==previous){
        fail(Error('另一個視窗已更新或刪除此局。請另存或重新讀取。'));return
      }
      // 歷史包、轉換前備份、自動檔與待辦一起提交。失敗時仍有舊檔。
      if(backup)records.add({key:'prior-'+crypto.randomUUID(),mode:'轉換前',time:slot.time-1,value:backup})
      worlds.put(b,s.revision)
      records.put(slot)
      done(slot)
    }
  })
}

export async function findWorld(current:Bundle,version:string){
  if(current.manifest.revision===version)return current
  const b=await transaction<Bundle|undefined>('readonly',(tx,done)=>{
    const req=tx.objectStore('worlds').get(version)
    req.onsuccess=()=>done(req.result)
  })
  if(!b||b.manifest.revision!==version||b.manifest.rules!==current.manifest.rules||
      await sha256(JSON.stringify(b.archive))!==b.manifest.files.data.sha256||
      await sha256(JSON.stringify(b.world))!==b.manifest.files.world.sha256||
      (await sha256(JSON.stringify(b.manifest.files))).slice(0,16)!==version)
    throw Error('需要世界資料版 '+version+'，請保留原存檔。')
  return b
}
