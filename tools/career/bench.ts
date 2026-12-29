import {existsSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import type {Action,Request} from '../../packages/career/api.ts'

// 各項使用獨立 Chromium 環境量測自治世界和實際遊戲，不使用開發者的存檔。
const host='127.0.0.1',port=5295
const url='http://'+host+':'+port+'/archive/manifest.json'
const executablePath=process.env.CHROME_BIN||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
const server=await createServer({
  server:{host,port,strictPort:true,hmr:false,watch:null},
  cacheDir:'.local/bench-vite',optimizeDeps:{include:['zod'],noDiscovery:true}
})

async function societyBench(){
  const {newSociety,societyStep}:typeof import('../../packages/career/society.ts')=await import('/packages/career/society.ts' as string)
  const {makeStorage}:typeof import('../../packages/career/storage.ts')=await import('/packages/career/storage.ts' as string)
  const {read}:typeof import('../../packages/career/storage/library.ts')=await import('/packages/career/storage/library.ts' as string)
  const {date,year}:typeof import('../../packages/career/time.ts')=await import('/packages/career/time.ts' as string)
  const seed=1,ticks=1200
  const now=()=>performance.now()
  const ms=(n:number)=>Math.round(n*10)/10
  let initial=0,simulation=0,decade=0,finished=0
  function positive(n:unknown){
    if(typeof n!=='number'||!Number.isSafeInteger(n)||n<=0)throw Error('測試參數無效')
    return n
  }
  // 一筆測試指令連續推進 1,200 個半月。只在末端走一次正式跨年快照路徑。
  const storage=makeStorage({
    version:'bench',parseSetup:positive,parseAction:positive,
    start(seed:number){
      const at=now()
      const state=newSociety(seed)
      initial=now()-at
      return state
    },
    step(s,count:number){
      const start=now()
      for(let i=0;i<count;i++){
        societyStep(s,s.w.t+1)
        if(i===239)decade=now()-start
      }
      finished=now()
      simulation=finished-start
    },
    summary:s=>({name:'自治',post:'無玩家',year:year(s.w.t),date:date(s.w.t)})
  })
  const session=await storage.create(seed)
  await storage.act(session,ticks)
  const saveMs=ms(now()-finished)
  const start=now()
  const restored=await storage.load(session.slot.key)
  const loadMs=ms(now()-start)
  const {checkpoint}=await read(session.slot.key,true)
  if(!checkpoint||restored.state.w.t!==ticks||JSON.stringify(restored.state)!==JSON.stringify(session.state))
    throw Error('五十年讀檔後世界有差異')
  return {seed,ticks,people:session.state.w.people.length,seats:session.state.w.seats.length,
    initialMs:ms(initial),first10YearsMs:ms(decade),all50YearsMs:ms(simulation),
    encoding:checkpoint.encoding,snapshotBytes:checkpoint.body.byteLength,slotBytes:session.slot.bytes,saveMs,loadMs}
}

async function serviceBench(full:boolean){
  const {send}:typeof import('../../apps/preview/careerClient.ts')=await import('/apps/preview/careerClient.ts' as string)
  const {defaults}:typeof import('../../packages/career/api.ts')=await import('/packages/career/api.ts' as string)
  async function run(request:Request){
    const at=performance.now()
    const result=await send(request)
    const ms=Math.round(10*(performance.now()-at))/10
    if(result.error||result.dirty)throw Error(result.error||'未完成保存')
    return {result,ms}
  }
  const boot=await run({type:'list'})
  if(full){
    // 從 1991 年調任試玩出發，按正式快轉及選擇指令逐步存入 IndexedDB。計入背景壓縮與實際回傳。
    const created=await run({type:'sample',year:1991})
    let view=created.result.view!
    const times:number[]=[],crossings:number[]=[],reviews:number[]=[]
    const firstTick=view.t
    while(!view.ended&&view.active){
      if(times.length>=600)throw Error('離任前未完成推演')
      const option=view.decision?.options.find(o=>!o.disabled)
      const action:Action=option?{type:'choose',id:option.id}:{type:'advance',ticks:240}
      const {result,ms}=await run({type:'act',action})
      if(view.year!==result.view!.year)crossings.push(ms)
      if(view.decision?.kind==='考察核實')reviews.push(ms)
      view=result.view!
      times.push(ms)
    }
    times.sort((a,b)=>a-b)
    const last=await run({type:'export'})
    const readBack=await run({type:'load',key:created.result.key!})
    if(!last.result.json||JSON.stringify(readBack.result.view)!==JSON.stringify(view))throw Error('離任後讀檔畫面有差異')
    const imported=await run({type:'import',json:last.result.json})
    if(JSON.stringify(imported.result.view)!==JSON.stringify(view))throw Error('離任後重播畫面有差異')
    const ms50=(list:number[])=>list.sort((a,b)=>a-b)[Math.floor(list.length/2)]??null
    return {createMs:created.ms,crossingMs:ms50(crossings),reviewMs:ms50(reviews),date:view.date,grade:view.me.grade,ticks:view.t-firstTick,
      actions:times.length,medianMs:times[Math.ceil(times.length*.5)-1],p95Ms:times[Math.ceil(times.length*.95)-1],
      slowestMs:times.at(-1),libraryBytes:last.result.usage.bytes,exportBytes:new TextEncoder().encode(last.result.json).length,
      exportMs:last.ms,loadMs:readBack.ms,replayMs:imported.ms}
  }
  const created=await run({type:'create',setup:defaults})
  let view=created.result.view!
  const stop=view.t+24,autosaves:number[]=[]
  let annual=0,decisions=0
  while(view.t<stop){
    if(autosaves.length>=128||view.ended)throw Error('一年推進中斷')
    const answer=view.decision?.options.find(o=>!o.disabled)
    const action:Action=answer?{type:'choose',id:answer.id}:{type:'advance',ticks:1}
    if(answer)decisions++
    const {result,ms}=await run({type:'act',action})
    if(result.view!.year!==view.year)annual=ms
    view=result.view!
    autosaves.push(ms)
  }
  const person=await run({type:'person',id:(view.boss??view.team[0]).id})
  const file=await run({type:'export'})
  if(!file.result.json||!person.result.person)throw Error('未取得履歷或匯出檔')
  const loaded=await run({type:'load',key:created.result.key!})
  if(JSON.stringify(loaded.result.view)!==JSON.stringify(view))throw Error('讀檔畫面不一致')
  autosaves.sort((a,b)=>a-b)
  const percentile=(p:number)=>autosaves[Math.ceil(autosaves.length*p)-1]
  return {version:boot.result.version,seed:defaults.seed,bootMs:boot.ms,createMs:created.ms,
    ticks:24,decisions,autosaves:autosaves.length,medianMs:percentile(.5),p95Ms:percentile(.95),
    annualMs:annual,personMs:person.ms,loadMs:loaded.ms,exportMs:file.ms,
    exportBytes:new TextEncoder().encode(file.result.json).length,libraryBytes:file.result.usage.bytes}
}

try{
  await server.listen()
  const browser=await chromium.launch({executablePath})
  try{
    const first=await browser.newPage()
    await first.goto(url)
    const society=await first.evaluate(societyBench)
    await first.close()
    const second=await browser.newPage()
    await second.goto(url)
    const service=await second.evaluate(serviceBench,false)
    await second.close()
    let retirement
    if(process.argv.includes('--full')){
      const third=await browser.newPage()
      await third.goto(url)
      retirement=await third.evaluate(serviceBench,true)
      await third.close()
    }
    console.log(JSON.stringify({chromium:browser.version(),society,service,retirement},null,2))
  }finally{await browser.close()}
}finally{await server.close()}
