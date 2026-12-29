import {sha256} from '../../runtime/world.ts'

// 年度快照、舊決定與共同的史料包各自定址。使用原始內容的摘要，同一段可以跨分支共用。
export type Part={id:string;bytes:number}
export type Block={ref:Part;encoding:'json'|'gzip';body:ArrayBuffer}
export const utf8=(s:string)=>new TextEncoder().encode(s)
// 56 年共 1,344 個半月，提供每期約 48 筆操作的裕量，另以匯入檔總大小設限。
export const maxActions=65536
export const maxFileBytes=8*1024*1024

export async function encode(value:unknown,pack=compress):Promise<Block>{
  return pack(utf8(JSON.stringify(value)))
}
export async function compress(data:Uint8Array<ArrayBuffer>):Promise<Block>{
  const gzip=typeof CompressionStream==='function'&&typeof DecompressionStream==='function'
  const [body,hash]=await Promise.all([
    gzip?new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer():data.buffer,
    crypto.subtle.digest('SHA-256',data)
  ])
  const id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  return {body,encoding:gzip?'gzip':'json',ref:{id,bytes:body.byteLength}}
}

// 僅對本機已寫入的內容解壓，匯入檔只接受可重播的 JSON。
export async function decode<T>(ref:Part,block?:Block):Promise<T>{
  if(!block || block.ref.id!==ref.id || block.body.byteLength!==block.ref.bytes)throw Error('本機缺少存檔資料段，原檔仍保留。')
  if(block.encoding==='gzip'&&typeof DecompressionStream!=='function')throw Error('此瀏覽器不支援壓縮存檔，請使用相容版本。')
  const raw=block.encoding==='gzip'
    ?await new Response(new Blob([block.body]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
      .catch(()=>{throw Error('生涯資料段解壓失敗，原檔仍保留。')})
    :new TextDecoder().decode(block.body)
  if(await sha256(raw)!==ref.id)throw Error('生涯資料段校驗失敗，原檔仍保留。')
  return JSON.parse(raw) as T
}

export type Progress={version:string;world:string;setup:unknown;actions:unknown[]}

export async function portable(progress:Progress){
  const body={game:'shitu-career',format:1,...progress}
  const output=JSON.stringify({...body,checksum:await sha256(JSON.stringify(body))})
  if(utf8(output).byteLength>maxFileBytes)throw Error('生涯存檔超過 8 MiB，請保留本機進度。')
  return output
}

export async function parsePortable(json:string):Promise<Progress>{
  if(json.length>maxFileBytes||utf8(json).byteLength>maxFileBytes)throw Error('生涯存檔超過 8 MiB。')
  let file
  try{file=JSON.parse(json)}catch{throw Error('請選擇匯出的生涯 JSON 存檔。')}
  if(!file||file.game!=='shitu-career'||file.format!==1||typeof file.version!=='string'||
      typeof file.world!=='string'||!Array.isArray(file.actions)||file.actions.length>maxActions||
      !Object.hasOwn(file,'setup')||Object.keys(file).length!==7)throw Error('無法辨識生涯存檔，原檔未變更。')
  const {game,format,version,world,setup,actions,checksum}=file
  if(typeof checksum!=='string'||await sha256(JSON.stringify({game,format,version,world,setup,actions}))!==checksum)
    throw Error('生涯決定紀錄校驗不符，原檔未變更。')
  return {version,world,setup,actions}
}
