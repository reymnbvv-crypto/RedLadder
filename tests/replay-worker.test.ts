import {afterEach,expect,test,vi} from 'vitest'
import type {Request} from '../packages/career/api.ts'
import type {ReplayProgress} from '../packages/career/storage.ts'

// 只替換劇本載入與推演。訊息封套、訂閱及佇列都走正式 Worker 和呼叫端。
vi.mock('../packages/runtime/archive.ts',()=>({readPartitionedWorld:async()=>({})}))
vi.mock('../packages/career/service.ts',()=>({
  service:()=>async(r:Request,progress?:ReplayProgress)=>{
    progress?.(0,3)
    progress?.(3,3)
    return {version:r.type}
  }
}))
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules()})

test('只有訂閱的匯入與載入可傳出指令數，進度不得提前結束請求或混入其他分頁操作',async()=>{
  type Envelope={id:number;request:Request;base:string;progress?:boolean}
  const responses:unknown[]=[],requests:Envelope[]=[]
  let reply:(e:{data:unknown})=>void
  const host={
    onmessage:(_:{data:Envelope})=>{},
    postMessage(data:unknown){responses.push(data);reply({data})}
  }
  class Client{
    set onmessage(callback:typeof reply){reply=callback}
    postMessage(data:Envelope){requests.push(data);host.onmessage({data})}
  }
  vi.stubGlobal('location',{href:'https://example.test/'})
  vi.stubGlobal('self',host)
  vi.stubGlobal('Worker',Client)
  vi.stubGlobal('__DATA__','test')
  vi.stubGlobal('__RELEASE__','test')
  await import('../apps/preview/careerWorker.ts')
  const {send}=await import('../apps/preview/careerClient.ts')
  const a=vi.fn<ReplayProgress>(),b=vi.fn<ReplayProgress>()
  const answers=await Promise.all([
    send({type:'import',json:'不可傳出'},a),send({type:'load',key:'檔案名稱'},b),
    send({type:'list'},a),send({type:'load',key:'舊呼叫端'})
  ])
  expect(answers.map(x=>x.version)).toEqual(['import','load','list','load'])
  expect(requests.map(r=>r.progress)).toEqual([true,true,undefined,undefined])
  const id=requests[0].id
  expect(responses).toEqual([
    {id,progress:{done:0,total:3}},{id,progress:{done:3,total:3}},{id,result:{version:'import'}},
    {id:id+1,progress:{done:0,total:3}},{id:id+1,progress:{done:3,total:3}},{id:id+1,result:{version:'load'}},
    {id:id+2,result:{version:'list'}},{id:id+3,result:{version:'load'}}
  ])
  reply!({data:{id,progress:{done:2,total:4}}})
  expect(a.mock.calls).toEqual([[0,3],[3,3]])
  expect(b.mock.calls).toEqual(a.mock.calls)
})
