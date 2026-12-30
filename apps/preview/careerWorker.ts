import {readPartitionedWorld} from '../../packages/runtime/archive.ts'
import type {Request} from '../../packages/career/api.ts'
import {compress,type Block} from '../../packages/career/storage/codec.ts'
import {service} from '../../packages/career/service.ts'

declare const __DATA__:string
declare const __RELEASE__:string
// Chromium 的串流壓縮仍會占用發起端的事件迴圈。移交已序列化的快照，
// 讓主推演可以繼續處理查閱與下一個命令。舊瀏覽器由本執行緒壓縮。
async function packSnapshot(bytes:Uint8Array<ArrayBuffer>):Promise<Block>{
  if(typeof Worker==='undefined')return compress(bytes)
  const writer=new Worker(new URL('./snapshotWorker.ts',import.meta.url),{type:'module',name:'仕途年度快照'})
  try{
    return await new Promise<Block>((resolve,reject)=>{
      writer.onmessage=({data})=>data?resolve(data):reject(Error('本次快照壓縮失敗'))
      writer.onerror=()=>reject(Error('快照背景執行緒未啟動'))
      writer.postMessage(bytes,[bytes.buffer])
    })
  }finally{writer.terminate()}
}
const snapshots:(()=>void)[]=[]
async function open(base:string){
  const world=await readPartitionedWorld(base,__DATA__,__RELEASE__)
  return service(world,packSnapshot,job=>snapshots.push(job))
}
let career:ReturnType<typeof open>|undefined
// 不讓兩次點擊或瀏覽器上一頁同時推進。畫面只得到已過濾的視圖。
let queue=Promise.resolve()
self.onmessage=({data}:{data:{id:number;request:Request;base:string;progress?:boolean}})=>{
  queue=queue.then(async()=>{
    // 只有世界開啟失敗才需重新取分包。已開啟的工作階段可能含尚未另存的決定。
    const dispatch=await (career??=open(data.base).catch(error=>{career=undefined;throw error}))
    try{
      // 舊版呼叫端只接收一次最終回覆。進度只含該檔指令數，不傳畫面、命令或中間狀態。
      const report=data.progress===true&&(data.request.type==='load'||data.request.type==='import')
        ?(done:number,total:number)=>self.postMessage({id:data.id,progress:{done,total}}):undefined
      self.postMessage({id:data.id,result:await dispatch(data.request,report)})
    }finally{
      // 在處理下一個請求前固定快照內容，壓縮仍由另一個 Worker 執行。
      for(const job of snapshots.splice(0))job()
    }
  }).catch((e:unknown)=>{
    self.postMessage({id:data.id,error:e instanceof Error?e.message:'無法載入生涯資料。'})
  })
}
