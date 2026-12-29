import {expect,test,type Page} from '@playwright/test'
import type {makeStorage} from '../../packages/career/storage.ts'

if(process.env.STORAGE_TEST)test.use({launchOptions:{executablePath:process.env.CHROME_BIN}})

type State={tick:number;names:string[]}
type Instance=ReturnType<typeof makeStorage<State,string,number>>
declare global{
  interface Window{
    careerStorageTest:(version?:string,deferSnapshots?:boolean)=>Instance
    careerBlockCount:()=>Promise<number>
  }
}

test.beforeEach(async({page})=>{
  const host=process.env.STORAGE_TEST||'http://127.0.0.1:5174'
  await page.route(host+'/storage-test',r=>r.fulfill({contentType:'text/html',body:'<title>生涯存讀測試</title>'}))
  await page.goto(host+'/storage-test')
  await install(page)
})
async function install(page:Page){
  // 測試專用小型規則與正式程式使用同一份儲存模組。由 Vite 提供原始碼，正式站不引入測試資料。
  await page.evaluate(async()=>{
    const path='/packages/career/storage.ts'
    const mod:typeof import('../../packages/career/storage.ts')=await import(path)
    window.careerStorageTest=(version='1b',deferSnapshots=false)=>mod.makeStorage<State,string,number>({
      version,world:{edition:version},deferSnapshots,
      parseSetup:String,parseAction:Number,
      start:name=>({tick:0,names:[name]}),
      step:(s,n)=>{
        s.tick+=n
        if(n<=0)throw Error('不能倒轉')
      },
      summary:s=>({name:s.names[0],date:String(s.tick),year:1979+Math.floor(s.tick/24),post:'農業技術員'})
    })
    window.careerBlockCount=()=>new Promise(resolve=>{
      const r=indexedDB.open('shitu-career')
      r.onsuccess=()=>{
        const q=r.result.transaction('blocks').objectStore('blocks').count()
        q.onsuccess=()=>{r.result.close();resolve(q.result)}
      }
    })
  })
}

test('年結、覆蓋決定前備份、手動分支共享、跨版隔離及安全回收',async({page})=>{
  const report=await page.evaluate(async()=>{
    const repo=window.careerStorageTest(),old=window.careerStorageTest('previous')
    const s=await repo.create('曹平')
    const initial=await window.careerBlockCount()
    await repo.act(s,10)
    const incremental=await window.careerBlockCount()
    await repo.act(s,14,true)
    const pre=(await repo.list()).find(slot=>slot.mode==='決定前')!
    const hand=await repo.manual(s)
    await repo.rename(hand.key,'首次調任')
    const beforeLoad=await window.careerBlockCount()
    const branch=await repo.load(hand.key)
    const shared=await window.careerBlockCount()
    await repo.act(s,1)
    await repo.act(s,2,true)
    const backup=(await repo.load(pre.key)).state.tick
    const update=await repo.load(s.slot.key)
    const stored=(await repo.list()).map(slot=>slot.mode)
    const shareParent=branch.slot.parent
    const archived=await old.create('陳林')
    const mismatch=await repo.load(archived.slot.key).then(()=>false,()=>true)
    const portable=await repo.exportFile(archived.slot.key)
    const restored=await old.importFile(portable)
    for(const slot of await repo.list())if(slot.key!==branch.slot.key)await repo.forget(slot.key)
    const retained=(await repo.load(branch.slot.key)).state.tick
    const usage=await repo.usage()
    await repo.forget(branch.slot.key)
    return {initial,incremental,beforeLoad,shared,backup,main:update.state.tick,stored,
      origin:hand.key,shareParent,label:branch.slot.label,mismatch,other:restored.state.names[0],
      retained,bytes:usage.bytes,final:await window.careerBlockCount()}
  })
  expect(report.initial).toBe(2)
  expect(report.incremental).toBe(report.initial)
  expect(report.shared).toBe(report.beforeLoad)
  expect(report.stored.filter(s=>s==='決定前')).toHaveLength(1)
  expect(report.shareParent).toBe(report.origin)
  expect(report).toMatchObject({backup:25,main:27,label:'首次調任',mismatch:true,other:'陳林',retained:24,final:0})
  expect(report.bytes).toBeGreaterThan(0)
})

test('分頁衝突與容量不足不改原檔。保留未存進度供匯出、另存及重播',async({page})=>{
  const report=await page.evaluate(async()=>{
    const a=window.careerStorageTest(),b=window.careerStorageTest()
    const s=await a.create('嚴珍'),peer=await b.load(s.slot.key)
    const message=(e:unknown)=>String(e)
    const invalid=await a.act(s,-100).then(()=>'',message)
    const stepFailed={tick:s.state.tick,dirty:s.dirty}
    await a.act(s,15)
    const conflict=await b.act(peer,7).then(()=>'',message)
    const exported=await b.exportFile(peer)
    const damaged=await b.importFile(exported.replace('嚴珍','志明')).then(()=>'',message)
    const dirty=peer.dirty
    const clone=await a.importFile(exported)
    await b.manual(peer)
    await b.act(peer,1)
    // 第一筆寫入成功後，模擬下一個儲存區額度用完，確認整筆交易都回退。
    const write=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(input,key?){
      if(this.name==='journals')throw new DOMException('模擬空間不足','QuotaExceededError')
      return write.call(this,input,key)
    }
    let quota
    try{quota=await a.act(s,9,true).then(()=>'',message)}finally{IDBObjectStore.prototype.put=write}
    return {invalid,stepFailed,conflict,dirty,damaged,replay:clone.state.tick,
      original:(await a.load(s.slot.key)).state.tick,branch:(await b.load(peer.slot.key)).state.tick,quota,
      pending:s.dirty,files:(await a.list()).length,backup:(await a.list()).some(slot=>slot.mode==='決定前'),
      rescued:(await a.importFile(await a.exportFile(s))).state.tick}
  })
  expect(report.invalid).toContain('不能倒轉')
  expect(report.conflict).toContain('另一個視窗')
  expect(report.damaged).toContain('校驗')
  expect(report.quota).toContain('空間不足')
  expect(report).toMatchObject({
    stepFailed:{dirty:false,tick:0},original:15,dirty:true,replay:7,branch:8,
    pending:true,files:4,backup:false,rescued:24
  })
})

test('跨五十年僅保留在用快照，世界包損毀或遺失後可由決定紀錄復原',async({page})=>{
  const results=await page.evaluate(async()=>{
    const repo=window.careerStorageTest(),s=await repo.create('吳琳')
    for(let y=0;y<50;y++)await repo.act(s,23+y%3,true)
    const saved=(await repo.load(s.slot.key)).state.tick
    const count=await window.careerBlockCount(),exported=await repo.exportFile(s)
    const world=JSON.parse(exported).world
    const damage=(remove:boolean)=>new Promise<void>((resolve,reject)=>{
      const req=indexedDB.open('shitu-career')
      req.onsuccess=()=>{
        const tx=req.result.transaction('blocks','readwrite')
        const b=tx.objectStore('blocks')
        if(remove)b.delete(world)
        else{
          const read=b.get(world)
          read.onsuccess=()=>{
            const block=read.result
            new Uint8Array(block.body).fill(0)
            b.put(block,world)
          }
        }
        tx.oncomplete=()=>{req.result.close();resolve()}
        tx.onabort=()=>reject(tx.error)
      }
    })
    const attempts=[]
    for(const remove of [false,true]){
      await damage(remove)
      const refused=await repo.load(s.slot.key).then(()=>false,()=>true)
      const original=await repo.exportFile(s.slot.key)
      const rebuilt=await repo.importFile(original)
      const restored=await repo.load(rebuilt.slot.key)
      attempts.push({refused,exportable:original===exported,rebuilt:restored.state.tick})
    }
    return {count,saved,attempts}
  })
  expect(results.count).toBeLessThanOrEqual(53)
  expect(results.saved).toBe(1199)
  for(const attempt of results.attempts)expect(attempt).toEqual({refused:true,exportable:true,rebuilt:results.saved})
})

test('年度壓縮被中斷仍可恢復，完成後合併的快照和未壓縮尾段只各算一次',async({page})=>{
  const key=await page.evaluate(async()=>{
    const repo=window.careerStorageTest('defer',true)
    const s=await repo.create('方蘭')
    // 令壓縮等待至網頁關閉。當期決定和自動檔必須已經提交。
    Object.defineProperty(window,'CompressionStream',{value:class extends TransformStream{
      constructor(){super({flush:()=>new Promise<void>(()=>{})})}
    }})
    await repo.act(s,24,true)
    return s.slot.key
  })
  await page.reload()
  await install(page)
  const result=await page.evaluate(async key=>{
    const repo=window.careerStorageTest('defer',true)
    const s=await repo.load(key)
    const start=s.state.tick
    const original=await repo.manual(s)
    await repo.act(s,24)
    const path='/packages/career/storage/library.ts'
    const {read}:typeof import('../../packages/career/storage/library.ts')=await import(path)
    let journal=(await read(key,true)).journal
    for(let i=0;i<12&&!journal.chapters.length;i++){
      await repo.act(s,1,true)
      journal=(await read(key,false)).journal
    }
    const previous=(await repo.list()).find(f=>f.mode==='決定前')!
    const prior=(await read(previous.key,false)).journal
    const common=prior.checkpoint.id===journal.checkpoint.id
    const preTick=(await repo.load(previous.key)).state.tick
    const atMerge=s.state.tick
    await repo.act(s,1,true)
    const backup=(await repo.list()).find(f=>f.mode==='決定前')!
    const state=(await repo.load(key)).state
    const restored=(await repo.importFile(await repo.exportFile(key))).state
    return {start,common,preTick,atMerge,manual:(await repo.load(original.key)).state.tick,before:(await repo.load(backup.key)).state.tick,
      current:s.state.tick,saved:state.tick,exported:restored.tick,chapters:journal.chapters.length}
  },key)
  expect(result).toMatchObject({start:24,manual:24,chapters:1,common:true})
  expect(result.preTick+1).toBe(result.atMerge)
  expect(result.current).toBe(result.saved)
  expect(result.before+1).toBe(result.saved)
  expect(result.exported).toBe(result.saved)
})
