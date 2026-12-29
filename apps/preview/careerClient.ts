import type {Request,Result} from '../../packages/career/api.ts'
import type {ReplayProgress} from '../../packages/career/storage.ts'

let worker:Worker|undefined,serial=0
type Waiter={resolve:(r:Result)=>void;reject:(e:Error)=>void;progress?:ReplayProgress}
type Reply={id:number;result:Result;error?:string}|{id:number;progress:{done:number;total:number}}
const pending=new Map<number,Waiter>()
function connect(){
  const client=new Worker(new URL('./careerWorker.ts',import.meta.url),{type:'module',name:'仕途生涯'})
  client.onmessage=({data}:{data:Reply})=>{
    const done=pending.get(data.id)
    if('progress' in data){
      done?.progress?.(data.progress.done,data.progress.total)
      return
    }
    pending.delete(data.id)
    if(data.error)done?.reject(Error(data.error))
    else done?.resolve(data.result)
  }
  client.onerror=()=>{
    for(const job of pending.values())job.reject(Error('背景推演中斷。請重新讀取已存檔的進度。'))
    pending.clear()
    worker=undefined
    client.terminate()
  }
  return client
}
export function send(request:Request,callback?:ReplayProgress){
  const client=worker??=connect()
  const id=++serial
  const progress=request.type==='load'||request.type==='import'?callback:undefined
  return new Promise<Result>((resolve,reject)=>{
    pending.set(id,{resolve,reject,progress})
    client.postMessage({id,request,base:new URL(import.meta.env.BASE_URL,location.href).href,...(progress?{progress:true}:{})})
  })
}
