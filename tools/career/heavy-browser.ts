import assert from 'node:assert/strict'
import type {Browser,Page} from '@playwright/test'
import type {Request,Result} from '../../packages/career/api.ts'
import {parseAction,step} from '../../packages/career/game.ts'
import type {Game} from '../../packages/career/life.ts'
import {decode,parsePortable,type Block} from '../../packages/career/storage/codec.ts'
import type {Journal} from '../../packages/career/storage/library.ts'
import {fingerprint,type Fixture,type Plan} from './heavy-fixture.ts'

const advance='.st-memo .st-clock button[aria-label="推進半個月"]:enabled'
const options='.st-memo .st-choices button'
const clock='.st-clockhead strong'
const timeout=180000

// 每次都在獨立的臨時瀏覽器環境造一份初始存檔。準備頁及二進位只在該分頁的 Playwright 路由，
// 不存在於站點、正式頁或 Worker。只許在空白庫首次 add，從不改寫既有同名紀錄。
async function seed(page:Page,root:string,fixture:Fixture){
  const url=root+'__local_heavy__.html'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>獨立驗收準備</title>'}))
  for(const [i,block] of fixture.blocks.entries()){
    await page.route(url+'/'+i,r=>r.fulfill({contentType:'application/octet-stream',body:Buffer.from(block.body)}))
  }
  await page.goto(url)
  await page.evaluate(async({meta,records})=>{
    if(location.hostname!=='127.0.0.1'||localStorage.length!==0)throw Error('只允許使用全新的本機環境')
    const blocks=await Promise.all(meta.map(async(item,i)=>{
      const response=await fetch(location.href+'/'+i)
      const body=await response.arrayBuffer()
      if(!response.ok||body.byteLength!==item.ref.bytes)throw Error('測試快照不完整')
      return {...item,body}
    }))
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const q=indexedDB.open('shitu-career',1)
      let fresh=false
      q.onupgradeneeded=e=>{
        if(e.oldVersion!==0)return
        for(const name of ['slots','journals','blocks'])q.result.createObjectStore(name)
        fresh=true
      }
      q.onsuccess=()=>fresh?resolve(q.result):reject(Error('該環境已有存檔，取消測量'))
      q.onerror=()=>reject(q.error)
    })
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction(['slots','journals','blocks'],'readwrite')
        tx.oncomplete=()=>resolve()
        tx.onabort=()=>reject(tx.error)
        const key=records.header.slot.key
        tx.objectStore('slots').add(records.header,key)
        tx.objectStore('journals').add(records.journal,key)
        for(const block of blocks)tx.objectStore('blocks').add(block,block.ref.id)
      })
    }finally{db.close()}
  },{records:fixture.records,meta:fixture.blocks.map(({encoding,ref})=>({encoding,ref}))})
}

type Timing={
  ms:number;busyMs:number|null;idleMs:number|null;frames:number;maxFrameGapMs:number
  nextInViewport:boolean;overflowPx:number
}
type Timer=Window & {sample?:{error:string}|{timing:Timing}}
async function click(page:Page,plan:Plan){
  const choice=plan.index<0?page.locator(advance):page.locator(options).nth(plan.index)
  const review=await choice.getAttribute('aria-haspopup')==='dialog'
  const original=review?await choice.getAttribute('aria-label'):null
  if(review){
    if(original!==plan.button)throw Error('確認前選項與預定操作不符')
    await choice.click()
  }
  // 有確認頁時，從正式送出答覆的點擊開始計時，與一般生涯量測相同。
  const target=review?page.getByRole('button',{name:'確認答覆',exact:true}):choice
  await target.evaluate((el,{before,after,button,nextDecision,ended,advance,options,clock,original})=>{
    const top=window as Timer
    delete top.sample
    const content=document.querySelector('.st-content')!
    const memo=document.querySelector('.st-memo')!
    const day=()=>document.querySelector(clock)?.textContent?.trim()
    if(day()!==before||(original??el.getAttribute('aria-label'))!==button||!el.matches(':enabled'))
      throw Error('待按操作與事先排定的時點或選項不符')
    function visible(node:Element|null){
      if(!node||!node.getClientRects().length)return false
      const style=getComputedStyle(node)
      return style.visibility==='visible'&&style.display!=='none'&&Number(style.opacity)>0
    }
    function inView(node:Element|null){
      if(!node||!visible(node))return false
      const b=node.getBoundingClientRect()
      const x=(Math.max(0,b.left)+Math.min(innerWidth,b.right))/2
      const y=(Math.max(0,b.top)+Math.min(innerHeight,b.bottom))/2
      return node.contains(document.elementFromPoint(x,y))
    }
    // 起點是瀏覽器接收的真實 click。Playwright 的定位、捲動、網路往返都不算進時間。
    el.addEventListener('click',event=>{
      const start=performance.now()
      if(!event.isTrusted){top.sample={error:'收到非使用者點擊'};return}
      let frames=0,last=start,maxGap=0,busy:number|null=null,idle:number|null=null,readyAt:number|undefined
      const observer=new MutationObserver(list=>{
        const now=performance.now()-start
        if(content.getAttribute('aria-busy')==='true'||list.some(r=>r.oldValue==='true'))busy??=now
        if(busy!==null&&content.getAttribute('aria-busy')==='false')idle??=now
      })
      observer.observe(content,{attributeFilter:['aria-busy'],attributeOldValue:true})
      const ms=(t:number)=>Math.round(t*1000)/1000
      function frame(){
        const now=performance.now()
        frames++
        maxGap=Math.max(maxGap,now-last)
        last=now
        const alert=content.querySelector('[role="alert"]')?.textContent
        const ready=content.getAttribute('aria-busy')==='false'&&(busy!==null||!memo.isConnected)
        if(alert||document.visibilityState!=='visible'){
          observer.disconnect()
          top.sample={error:alert||'量測分頁不可見'}
          return
        }
        if(ready){
          readyAt??=now
          const next=document.querySelector(ended?'.st-memo .st-actions a[href="#career/life"]':nextDecision?options+':enabled':advance)
          const heading=document.querySelector('.st-memo h1')
          const nextInViewport=inView(next)
          const usable=nextInViewport||inView(document.querySelector('.st-nav button[aria-label="手動存檔"]:enabled'))
          if(day()===after&&(!nextDecision||heading?.textContent?.trim()===nextDecision)&&
             inView(document.querySelector(clock))&&inView(heading)&&visible(next)&&usable){
            observer.disconnect()
            top.sample={timing:{ms:ms(performance.now()-start),busyMs:busy===null?null:ms(busy),
              idleMs:idle===null?null:ms(idle),frames,maxFrameGapMs:ms(maxGap),nextInViewport,
              overflowPx:Math.max(0,document.documentElement.scrollWidth-innerWidth)}}
            return
          }
          if(now-readyAt>5000){
            observer.disconnect()
            top.sample={error:'已結束忙碌但未到預定畫面 '+JSON.stringify({day:day(),after,
              headingMatches:!nextDecision||heading?.textContent?.trim()===nextDecision,
              clockVisible:inView(document.querySelector(clock)),headingVisible:inView(heading),
              available:visible(next),nextInViewport,usable})}
            return
          }
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    },{capture:true,once:true})
  },{...plan,advance,options,clock,original})
  await target.click()
  const handle=await page.waitForFunction(()=>(window as Timer).sample,undefined,{timeout})
  const value=await handle.jsonValue()
  await handle.dispose()
  assert(value,'未取得操作讀數')
  if('error' in value)throw Error(value.error)
  return value.timing
}

// 計時外以正式 Worker 重讀並匯出本輪操作。再從實際落盤的年度快照加上未壓縮尾段復算完整狀態。
// 合成起點只在這個隔離環境存在，匯出的操作只驗證本輪點擊，不能當作可攜的玩家進度。
async function verify(page:Page,root:string,worker:string,fixture:Fixture){
  const key=fixture.records.header.slot.key
  const check=await page.evaluate(async({root,worker,key,initial})=>{
    const api=new Worker(new URL(worker,root),{type:'module'})
    function send(id:number,request:Request){
      return new Promise<Result>((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('讀回逾時')),180000)
        api.onerror=()=>{clearTimeout(timer);reject(Error('正式 Worker 讀回失敗'))}
        api.onmessage=({data})=>{
          clearTimeout(timer)
          const error=data.error||data.result?.error
          if(data.id!==id||error)reject(Error(error||'回覆序號不符'))
          else resolve(data.result)
        }
        api.postMessage({id,request,base:root})
      })
    }
    const loaded=await send(1,{type:'load',key})
    if(!loaded.view||loaded.dirty||loaded.key!==key)throw Error('未重讀同一份已保存進度')
    const encoded=new TextEncoder().encode(JSON.stringify(loaded.view))
    const bytes=await crypto.subtle.digest('SHA-256',encoded)
    const viewHash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
    const json=(await send(2,{type:'export',key})).json!
    api.terminate()
    function read<T>(q:IDBRequest<T>){
      return new Promise<T>((resolve,reject)=>{
        q.onsuccess=()=>resolve(q.result)
        q.onerror=()=>reject(q.error)
      })
    }
    const db=await read(indexedDB.open('shitu-career',1))
    try{
      const tx=db.transaction(['journals','blocks'],'readonly')
      const journal:Journal=await read(tx.objectStore('journals').get(key))
      const ref=journal.checkpoint
      const stored:Block|undefined=ref.id===initial?undefined:await read(tx.objectStore('blocks').get(ref.id))
      let base64=''
      if(stored){
        base64=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(String(reader.result).split(',')[1])
          reader.onerror=()=>reject(reader.error)
          reader.readAsDataURL(new Blob([stored.body]))
        })
      }
      return {viewHash,json,version:loaded.version,journal,base64,encoding:stored?.encoding,usage:loaded.usage.bytes}
    }finally{db.close()}
  },{root,worker,key,initial:fixture.startHash})
  const portable=await parsePortable(check.json)
  assert.equal(check.version,fixture.records.journal.version)
  assert.equal(portable.version,check.version)
  assert.equal(portable.world,fixture.records.journal.world.id)
  assert.equal(fingerprint(portable.setup),fingerprint(fixture.setup))
  assert.equal(fingerprint(portable.actions),fingerprint(fixture.plan.map(row=>row.action)),'實際點擊決定鏈與預排不符')
  assert.equal(check.viewHash,fixture.viewHash,'正式 Worker 讀回畫面與預排不符')
  const {checkpoint,tail,chapters}=check.journal
  const block=check.encoding?{encoding:check.encoding,ref:checkpoint,body:Uint8Array.from(Buffer.from(check.base64,'base64')).buffer}:fixture.blocks[1]
  const restored=await decode<Game>(checkpoint,block)
  for(const action of tail)step(restored,parseAction(action))
  assert.equal(fingerprint(restored),fixture.finalHash,'落盤快照和尾段復算不同')
  return {savedBytes:check.usage,checkpointBytes:checkpoint.bytes,chapters:chapters.length,tail:tail.length,
    checkedCommands:portable.actions.length,world:portable.world,viewHash:check.viewHash,stateHash:fixture.finalHash}
}

export type Row=Timing & Pick<Plan,'phase'|'counts'|'before'|'after'|'button'> & {
  action:'advance'|'choose';number:number
}
export async function observe(browser:Browser,root:string,worker:string,fixture:Fixture,width:number,run:number){
  const viewport={width,height:width<=480?740:890}
  const context=await browser.newContext({viewport,locale:'zh-TW',serviceWorkers:'block'})
  const errors:string[]=[]
  try{
    const lab=await context.newPage()
    await seed(lab,root,fixture)
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(root+'#career/desk',{waitUntil:'domcontentloaded',timeout})
    await page.bringToFront()
    await page.locator('.st-content[aria-busy="false"] '+clock+',[role="alert"]').first().waitFor({timeout})
    const warning=await page.evaluate(()=>document.querySelector('[role="alert"]')?.textContent)
    if(warning)throw Error(warning)
    await page.evaluate(async()=>{await document.fonts.ready})
    const rows:Row[]=[]
    for(const [i,plan] of fixture.plan.entries()){
      try{
        const timing=await click(page,plan)
        const row={...timing,number:i+1,action:plan.action.type,before:plan.before,after:plan.after,
          button:plan.button,phase:plan.phase,counts:plan.counts}
        rows.push(row)
        if(row.ms>10000)console.error(JSON.stringify({over10s:row,kind:fixture.kind,year:fixture.year,width,run}))
      }catch(e){
        const status=await page.locator('.st-content').getAttribute('aria-busy').catch(()=>null)
        throw Error('第 '+(i+1)+' 次點擊 '+plan.before+' · '+plan.phase+' 未完成，aria-busy='+status,{cause:e})
      }
    }
    assert(!errors.length,errors.join('、'))
    await page.close()
    await lab.bringToFront()
    const verified=await verify(lab,root,worker,fixture)
    return {width,height:viewport.height,run,kind:fixture.kind,year:fixture.year,verified,rows}
  }finally{await context.close()}
}
