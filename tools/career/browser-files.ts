// 正式頁面讀寫，僅在計時外檢查本機存檔大小、操作序列及可見畫面。
import {createHash} from 'node:crypto'
import type {Locator,Page} from '@playwright/test'
import type {Header,Journal} from '../../packages/career/storage/library.ts'
type Point={ms?:number;error?:string;overflowPx?:number}
type Clock=Window&{fileTime?:Point}
export async function timed(page:Page,control:Locator,ready:string,input?:Buffer){
  await control.evaluate((target,{ready,input})=>{
    const w=window as Clock
    delete w.fileTime
    target.addEventListener(input?'change':'click',()=>{
      const start=performance.now()
      const old=document.querySelector(ready)
      const before=document.querySelectorAll(ready).length
      function visible(item:Element){
        if(!item.checkVisibility({visibilityProperty:true,opacityProperty:true}))return false
        const b=item.getBoundingClientRect()
        return item.contains(document.elementFromPoint((Math.max(0,b.left)+Math.min(innerWidth,b.right))/2,
          (Math.max(0,b.top)+Math.min(innerHeight,b.bottom))/2))
      }
      let idle:number|undefined
      function check(){
        const error=document.querySelector('[role="alert"]')?.textContent
        const item=document.querySelector('.st-content[aria-busy="false"] '+ready)
        if(error||document.visibilityState!=='visible')w.fileTime={error:error||'計時分頁不可見'}
        else if(item&&item.getClientRects().length&&(!old?.isConnected||document.querySelectorAll(ready).length!==before)){
          idle??=performance.now()
          if(visible(item)&&Array.from(document.querySelectorAll('.st-content button:enabled,.st-nav button:enabled')).some(visible))w.fileTime={
            ms:Math.round((performance.now()-start)*10)/10,overflowPx:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
          else if(performance.now()-idle>5000)w.fileTime={error:'結果或操作尚不可見 '+ready}
          else requestAnimationFrame(check)
        }
        else requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    },{capture:true,once:true})
  },{ready,input:!!input})
  if(input)await control.setInputFiles({name:'生涯.json',mimeType:'application/json',buffer:input})
  else await control.click()
  // 匯入沒有快照的完整人生會逐項重播。量測以首個可操作畫面為準，超時另報。
  const handle=await page.waitForFunction(()=>(window as Clock).fileTime,undefined,{timeout:input?3600000:600000})
  const point=await handle.jsonValue()
  await handle.dispose()
  if(point?.ms===undefined)throw Error(point?.error??'未取得操作時間')
  return {ms:point.ms,overflowPx:point.overflowPx!}
}
async function bytes(page:Page,manual=false){
  return page.evaluate(async manual=>{
    const read=<T>(q:IDBRequest<T>)=>new Promise<T>((yes,no)=>{
      q.onerror=()=>no(q.error)
      q.onsuccess=()=>yes(q.result)
    })
    const db=await read(indexedDB.open('shitu-career',1))
    try{
      const tx=db.transaction(['slots','journals'],'readonly')
      const active=sessionStorage.getItem('shitu.career.latest')
      const slots:Header[]=await read(tx.objectStore('slots').getAll())
      const targets=slots.filter(({slot})=>manual?slot.mode==='手動'&&slot.parent===active:slot.key===active)
      if(!active||targets.length!==1)throw Error('無法唯一辨識本次量測的存檔')
      const slot=targets[0].slot
      const journal:Journal=await read(tx.objectStore('journals').get(slot.key))
      const refs=new Map(slots.flatMap(s=>s.refs.map(r=>[r.id,r.bytes] as const)))
      const quota=await navigator.storage.estimate()
      return {slots:slots.length,slotBytes:slot.bytes,
        sharedBlocks:[...refs.values()].reduce((n,v)=>n+v,0),checkpoint:journal.checkpoint.bytes,
        pendingActions:journal.tail.length,quota:quota.quota,originBytes:quota.usage}
    }finally{db.close()}
  },manual)
}
export async function memory(page:Page){
  const browser=page.context().browser()!
  const main=await page.context().newCDPSession(page)
  const frame=await main.send('Runtime.getHeapUsage')
  await main.detach()
  const session=await browser.newBrowserCDPSession()
  try{
    const targets=await session.send('Target.getTargets')
    const worker=targets.targetInfos.find(t=>t.type==='worker'&&t.url.includes('careerWorker'))
    if(!worker)return {pageHeap:frame.usedSize,workerHeap:null}
    const {sessionId}=await session.send('Target.attachToTarget',{targetId:worker.targetId,flatten:false})
    const result=await new Promise<number|null>((resolve,reject)=>{
      const timer=setTimeout(()=>resolve(null),2500)
      session.on('Target.receivedMessageFromTarget',e=>{
        if(e.sessionId!==sessionId)return
        const message=JSON.parse(e.message)
        if(message.id!==1)return
        clearTimeout(timer)
        resolve(message.result?.usedSize??null)
      })
      void session.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id:1,method:'Runtime.getHeapUsage'})}).catch(reject)
    })
    await session.send('Target.detachFromTarget',{sessionId})
    return {pageHeap:frame.usedSize,workerHeap:result}
  }catch(e){
    return {pageHeap:frame.usedSize,workerHeap:null,workerHeapError:String(e)}
  }finally{await session.detach().catch(()=>{})}
}
const current=(page:Page)=>page.evaluate(()=>['.st-clockhead','.st-dochead','.st-memo','.st-digest','.st-summary']
  .map(css=>document.querySelector(css)?.textContent).join('\n'))
async function files(page:Page){
  await page.locator('.st-nav a[href="#career/files"]').click()
  await page.locator('.st-content[aria-busy="false"] .st-files article').first().waitFor()
}
async function download(page:Page){
  const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'匯出本局',exact:true}).click()])
  const pieces:Buffer[]=[]
  for await(const part of await file.createReadStream())pieces.push(Buffer.from(part))
  return Buffer.concat(pieces)
}
export async function checkFiles(page:Page,createOverflowPx:number){
  const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const before=await current(page),heap=await memory(page)
  // 手動存檔和讀取後的手動分支，均以可見回執或辦公桌為終點。
  await files(page)
  const save=await timed(page,page.getByRole('button',{name:'手動存檔',exact:true}),'.st-files article .st-tag')
  const raw=await download(page)
  const original=await bytes(page,true)
  const button=page.locator('.st-files article').filter({hasText:'手動'}).first().getByRole('button',{name:'讀取'})
  const load=await timed(page,button,'.st-clockhead strong')
  const loadViewMatches=await current(page)===before
  if(!loadViewMatches)throw Error('手動檔畫面不符')
  await files(page)
  const again=await download(page)
  if(!raw.equals(again))throw Error('讀取後匯出的操作、開局或版本不符')
  const replay=await timed(page,page.getByLabel('選擇生涯檔案'),'.st-clockhead strong',raw)
  const replayViewMatches=await current(page)===before
  if(!replayViewMatches)throw Error('匯入後畫面不符')
  const after=await bytes(page)
  await files(page)
  const replayed=await download(page)
  if(!raw.equals(replayed))throw Error('重播後匯出的操作、開局或版本不符')
  const {world,actions}=JSON.parse(raw.toString())
  const verified={world,originalHash:digest(raw),loadHash:digest(again),replayHash:digest(replayed),loadViewMatches,replayViewMatches}
  return {saveMs:save.ms,loadMs:load.ms,replayMs:replay.ms,portableBytes:raw.byteLength,
    maxOverflowPx:Math.max(createOverflowPx,save.overflowPx,load.overflowPx,replay.overflowPx),
    actions:actions.length,original,after,heap,verified}
}
