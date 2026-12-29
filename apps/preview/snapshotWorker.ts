import {compress} from '../../packages/career/storage/codec.ts'

// 僅壓縮本機建立的內容。寫入及競寫判斷由原生涯的下一次交易完成。
self.onmessage=async({data}:MessageEvent<Uint8Array<ArrayBuffer>>)=>{
  try{
    const block=await compress(data)
    self.postMessage(block,{transfer:[block.body]})
  }catch{self.postMessage(null)}
}
