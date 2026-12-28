import type { Pack } from '../domain/schema.ts'

export async function readPack(base:string,version:string) {
  const response=await fetch(base+'archive/data.json?v='+version)
  if (!response.ok) throw Error('找不到資料包')
  const {format,version:actual,...data}=await response.json() as Pack
  if (format!==1 || version!==actual) throw Error('資料版本已變更，請重新整理')
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))
  const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('')
  if (!hash.startsWith(actual)) throw Error('資料校驗失敗，請重新載入')
  return {format,version,...data} as Pack
}
