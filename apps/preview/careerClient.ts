import type {Request,Result} from '../../packages/career/api.ts'

let worker:Worker|undefined,serial=0
type Waiter={resolve:(r:Result)=>void;reject:(e:Error)=>void}
const pending=new Map<number,Waiter>()
function connect(){
  const client=new Worker(new URL('./careerWorker.ts',import.meta.url),{type:'module',name:'仕途生涯'})
  client.onmessage=({data}:{data:{id:number;result:Result;error?:string}})=>{
    const done=pending.get(data.id)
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
export function send(request:Request){
  const client=worker??=connect()
  const id=++serial
  return new Promise<Result>((resolve,reject)=>{
    pending.set(id,{resolve,reject})
    client.postMessage({id,request,base:new URL(import.meta.env.BASE_URL,location.href).href})
  })
}
