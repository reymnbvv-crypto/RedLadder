import {sha256} from '../../runtime/world.ts'
import {utf8,type Block,type Part} from './codec.ts'

export type Summary={name:string;date:string;post:string;year:number}
export type CareerSlot=Summary & {
  key:string;mode:'自動'|'手動'|'決定前';time:number;bytes:number;version:string;label?:string;parent?:string
}
// 「存檔簿」只讀該欄，不提取存檔本體、歷史事件或任何快照。
export type Header={slot:CareerSlot;token:string;digest:string;refs:Part[];descriptor:number}
export type Journal={
  version:string;world:Part;setup:unknown;checkpoint:Part
  chapters:Part[];tail:unknown[]
}
export type RecordPair={header:Header;journal:Journal}

const tables=['slots','journals','blocks']
const database='shitu-career'
function result<T>(req:IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}

// 先在交易外完成摘要與壓縮。交易內只等本身的 IDBRequest，成功通知以 oncomplete 為準。
async function transaction<T>(stores:string[],write:boolean,body:(tx:IDBTransaction)=>Promise<T>):Promise<T>{
  const req=indexedDB.open(database,1)
  req.onupgradeneeded=()=>{for(const store of tables)req.result.createObjectStore(store)}
  const db=await result(req)
  try{
    const tx=db.transaction(stores,write?'readwrite':'readonly')
    return await new Promise<T>((resolve,reject)=>{
      let failure:unknown
      let value:T
      tx.oncomplete=()=>resolve(value)
      tx.onabort=()=>reject(failure??tx.error??Error('本機寫入中斷。'))
      body(tx).then(v=>{value=v},e=>{
        failure=e
        try{tx.abort()}catch{reject(e)}
      })
    })
  }catch(e){
    if(e instanceof DOMException&&e.name==='QuotaExceededError')throw Error('本機儲存空間不足，請先匯出進度。')
    throw e
  }finally{db.close()}
}

export function list():Promise<CareerSlot[]>{
  return transaction(['slots'],false,async tx=>{
    const headers:Header[]=await result(tx.objectStore('slots').getAll())
    return headers.map(h=>h.slot).sort((a,b)=>b.time-a.time)
  })
}

export function rename(key:string,label:string){
  if([...label].length>24)throw Error('存檔名稱限 24 字。')
  return transaction(['slots'],true,async tx=>{
    const slots=tx.objectStore('slots')
    const header:Header|undefined=await result(slots.get(key))
    if(!header)throw Error('找不到這份生涯存檔。')
    header.slot.label=label.trim()
    await result(slots.put(header,key))
  })
}

const references=(journal:Journal)=>[journal.world,journal.checkpoint,...journal.chapters]
const descriptorBytes=(journal:Journal)=>utf8(JSON.stringify(journal)).length

export async function makeRecord(slot:Omit<CareerSlot,'bytes'>,journal:Journal):Promise<RecordPair>{
  const descriptor=descriptorBytes(journal)
  const bytes=journal.checkpoint.bytes+descriptor+journal.chapters.reduce((n,p)=>n+p.bytes,0)
  const header={slot:{...slot,bytes},token:crypto.randomUUID(),digest:await sha256(JSON.stringify(journal)),refs:references(journal),descriptor}
  return {header,journal}
}

// 總量計入共用世界一次。個別檔案顯示該進度所用資料，不計世界包、索引或瀏覽器的額外開銷。
export async function usage(){
  const bytes=await transaction(['slots'],false,async tx=>{
    const headers:Header[]=await result(tx.objectStore('slots').getAll())
    const blocks=new Map<string,number>()
    for(const header of headers)for(const ref of header.refs)blocks.set(ref.id,ref.bytes)
    return headers.reduce((n,h)=>n+h.descriptor,0)+Array.from(blocks.values()).reduce((a,b)=>a+b,0)
  })
  let estimate:StorageEstimate={}
  try{estimate=await navigator.storage.estimate()}catch{/* 未授權或不支援時仍可列出本機存檔。 */}
  return {bytes,quota:estimate.quota,usage:estimate.usage}
}

// 刪除、輪替或跨年才清理。與寫入同一交易，手動檔、其他局和舊版仍有引用的資料都會保留。
async function collect(tx:IDBTransaction){
  const journals:Journal[]=await result(tx.objectStore('journals').getAll())
  const keep=new Set(journals.flatMap(references).map(ref=>ref.id))
  const blocks=tx.objectStore('blocks')
  for(const key of await result(blocks.getAllKeys()))if(!keep.has(String(key)))blocks.delete(key)
}

export function forget(key:string){
  return transaction(tables,true,async tx=>{
    tx.objectStore('slots').delete(key)
    tx.objectStore('journals').delete(key)
    await collect(tx)
  })
}

// 每次存檔以舊自動檔的 token 比對。手動檔和讀取後的新分支會檢查來源仍然存在。
export function commit(writes:RecordPair[],blocks:Block[],previous?:Header,cleanup=false,repair=false){
  return transaction(tables,true,async tx=>{
    const slots=tx.objectStore('slots'),journals=tx.objectStore('journals'),parts=tx.objectStore('blocks')
    if(previous){
      const prior:Header|undefined=await result(slots.get(previous.slot.key))
      if(!prior||prior.token!==previous.token)throw Error('另一個視窗已更新或刪除此局。請另存或重新讀取。')
      for(const {header} of writes)if(header.slot.key===prior.slot.key)header.slot.label=prior.slot.label
    }
    for(const block of blocks){
      // 僅在匯入已成功重播的備份時修復同內容的本機毀損段。
      if(repair)parts.put(block,block.ref.id)
      else if(await result(parts.getKey(block.ref.id))===undefined)parts.add(block,block.ref.id)
    }
    for(const {header,journal} of writes){
      const key=header.slot.key
      slots.put(header,key)
      journals.put(journal,key)
    }
    if(cleanup)await collect(tx)
  })
}

export async function read(key:string,withSnapshot:boolean){
  const saved=await transaction(tables,false,async tx=>{
    const header:Header|undefined=await result(tx.objectStore('slots').get(key))
    const journal:Journal|undefined=await result(tx.objectStore('journals').get(key))
    if(!header||!journal)throw Error('找不到這份生涯存檔。')
    const get=(p:Part):Promise<Block|undefined>=>result(tx.objectStore('blocks').get(p.id))
    const chapters=await Promise.all(journal.chapters.map(get))
    const checkpoint=withSnapshot?await get(journal.checkpoint):undefined
    const world=withSnapshot?await get(journal.world):undefined
    return {header,journal,chapters,checkpoint,world}
  })
  if(saved.header.slot.key!==key||saved.header.slot.version!==saved.journal.version||
     await sha256(JSON.stringify(saved.journal))!==saved.header.digest)throw Error('生涯紀錄校驗不符，原檔未變更。')
  return saved
}
