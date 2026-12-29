import {sha256} from '../../runtime/world.ts'
import {utf8,type Block,type Part} from './codec.ts'

export type Summary={name:string;date:string;post:string;year:number}
export type CareerSlot=Summary & {
  key:string;mode:'自動'|'手動'|'決定前';time:number;bytes:number;version:string;label?:string;parent?:string
}
// 「存檔簿」只讀該欄，不提取存檔本體、歷史事件或任何快照。
export type Header={slot:CareerSlot;token:string;renameToken?:string;digest:string;refs:Part[];descriptor:number}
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

// 這個識別碼只用於核對畫面上選定的那一筆，不含進度、人物或摘要。
// 改名不推進遊戲，因此不改動自動存檔用的 token；舊版與新寫入的進度都沿用原 token。
const stamp=(h:Header)=>h.renameToken??h.token
export function list():Promise<(CareerSlot&{stamp:string})[]>{
  return transaction(['slots'],false,async tx=>{
    const headers:Header[]=await result(tx.objectStore('slots').getAll())
    return headers.map(h=>({...h.slot,stamp:stamp(h)})).sort((a,b)=>b.time-a.time)
  })
}

async function selected(tx:IDBTransaction,key:string,expected:string){
  const header:Header|undefined=await result(tx.objectStore('slots').get(key))
  if(!header||header.slot.key!==key||!expected||stamp(header)!==expected)
    throw Error('存檔已更新、改名或刪除。請重新核對存檔簿。')
  return header
}
export function rename(key:string,label:string,expected:string){
  if([...label].length>24)throw Error('存檔名稱限 24 字。')
  return transaction(['slots'],true,async tx=>{
    const slots=tx.objectStore('slots')
    const header=await selected(tx,key,expected)
    header.slot.label=label.trim()
    header.renameToken=crypto.randomUUID()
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

export function forget(key:string,expected:string){
  return transaction(tables,true,async tx=>{
    await selected(tx,key,expected)
    tx.objectStore('slots').delete(key)
    tx.objectStore('journals').delete(key)
    await collect(tx)
  })
}

// 每次存檔以舊自動檔的 token 比對。手動檔和讀取後的新分支會檢查來源仍然存在。
export function commit(writes:RecordPair[],blocks:Block[],previous?:Header,cleanup=false){
  return transaction(tables,true,async tx=>{
    const slots=tx.objectStore('slots'),journals=tx.objectStore('journals'),parts=tx.objectStore('blocks')
    if(previous){
      const prior:Header|undefined=await result(slots.get(previous.slot.key))
      if(!prior||prior.token!==previous.token)throw Error('另一個視窗已更新或刪除此局。請另存或重新讀取。')
      for(const {header} of writes)if(header.slot.key===prior.slot.key)header.slot.label=prior.slot.label
    }
    // 自動檔與「決定前」可能引用不同快照。只查兩者仍需沿用的鍵，不讀取大段內容。
    const reused=new Set<string>()
    for(const {journal} of writes)for(const ref of references(journal))reused.add(ref.id)
    for(const block of blocks)reused.delete(block.ref.id)
    if(reused.size){
      const found=await Promise.all(Array.from(reused,id=>result(parts.getKey(id))))
      if(found.some(key=>key===undefined))throw Error('本機缺少存檔資料段，未能保存。請先匯出目前進度，再匯入復原。')
    }
    // 新段只來自本機編碼，以原文摘要定址。同鍵覆寫可一併修復其他分支共用的毀損段。
    for(const block of blocks)parts.put(block,block.ref.id)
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
