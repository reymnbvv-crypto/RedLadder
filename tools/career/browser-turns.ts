// 先 npm run build，再 node tools/career/browser-turns.ts。--limit=3 只量前三次推進。
// 用獨立 Chromium 存檔，實際點擊已建置的頁面。--year 1991 --width 320 --step annual --files --details
// 建局、存讀及匯入各自計時。日期差採實際半月數，不能以按鈕上的預定推進期數分組。
import assert from 'node:assert/strict'
import {availableParallelism,cpus,totalmem} from 'node:os'
import {appendFileSync,existsSync,writeFileSync} from 'node:fs'
import {published} from './heavy-fixture.ts'
import {checkFiles,timed,memory} from './browser-files.ts'
import {parseArgs} from 'node:util'
import {chromium,type Page} from '@playwright/test'
import {preview} from 'vite'

const word={type:'string'} as const,flag={type:'boolean'} as const
const {values}=parseArgs({options:{run:word,commit:word,limit:word,details:flag,year:word,seed:word,width:word,step:word,files:flag,progress:flag,layouts:flag,journal:word}})
const year=Number(values.year??1979),seed=Number(values.seed??year),width=Number(values.width??1366)
const step=values.step??'next',round=Number(values.run??1),height=width<600?720:890
if(!Number.isSafeInteger(round)||round<1)throw Error('--run 應為正整數')
if(![1979,1991].includes(year)||!Number.isSafeInteger(seed)||seed<1||seed>999999||
  !Number.isInteger(width)||width<320||width>4096||!['annual','next','half'].includes(step))
  throw Error('請核對起點、種子、寬度及步長。')
const limit=values.limit===undefined?Infinity:Number(values.limit)
if(values.limit!==undefined&&(!Number.isSafeInteger(limit)||limit<1))throw Error('--limit 應為正整數')
if(!existsSync('dist/index.html'))throw Error('請先執行 npm run build')
const host='127.0.0.1',port=5298
const executablePath=process.env.CHROME_BIN||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
const advance='.st-memo .st-clock button.st-primary:enabled'
const tickButton=step==='next'?advance:'.st-memo .st-clock button[aria-label="推進'+(step==='annual'?'一年':'半個月')+'"]:enabled'
const choose='.st-memo .st-choices button:enabled'
// 自動量測走「仍然推進」分支。只有實際跨過半月的點擊才算推進，提示視窗另記。
const proceed='dialog[open] .st-promise-alert button.st-quiet:enabled'
const endedAt='.st-memo .st-actions a[href="#career/life"]'
type Reading={life:boolean;action:'推進'|'決定';before:string;after:string;button:string;title:string;next:string;ms:number;nextInViewport:boolean;overflowPx:number}
function tick(s:string){
  const m=s.match(/^(\d{4}) 年 (\d+) 月(上|下)半月$/)
  if(!m)throw Error('無法解析日期 '+s)
  return (Number(m[1])-1979)*24+(Number(m[2])-1)*2+Number(m[3]==='下')
}
type Output={reading?:Reading;error?:string}
type ObservedWindow=Window & {turnTiming?:Output}

// --layouts 在計時結束後量同一局同一位置。尺寸檢查和命中測試不觸發答覆、焦點或捲動。
async function layout(page:Page,w:number){
  const h=w<600?720:890
  await page.setViewportSize({width:w,height:h})
  return page.evaluate(async({w,h,target,proceed})=>{
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
    const visible=(button:Element|null)=>{
      if(!button)return false
      const r=button.getBoundingClientRect()
      if(r.width<44||r.height<44||r.left<0||r.top<0||r.right>w||r.bottom>h)return false
      return [r.top+6,(r.top+r.bottom)/2,r.bottom-6].every(y=>button.contains(document.elementFromPoint((r.left+r.right)/2,y)))
    }
    const next=document.querySelector(proceed)??document.querySelector(target)
    return {width:w,height:h,available:!!next,direct:visible(next),shortcut:visible(document.querySelector('.st-locate:enabled')),
      overflow:Math.max(0,document.documentElement.scrollWidth-w)}
  },{w,h,target:tickButton+','+choose,proceed})
}

async function open(page:Page){
  await page.goto('http://'+host+':'+port+'/RedLadder/#career')
  await page.locator('.st-eras button').filter({hasText:String(year)}).click()
  await page.getByRole('link',{name:'建立人物',exact:true}).click()
  if(await page.locator('.st-crop b').innerText()!==String(year))throw Error('起始時間不符')
  await page.getByLabel('世界種子').fill(String(seed))
  await page.getByRole('button',{name:'標準',exact:true}).click()
  const createMs=await timed(page,page.getByRole('button',{name:'確認報到',exact:true}),'.st-clockhead strong')
  await page.locator('.st-content[aria-busy="false"] '+advance).waitFor({timeout:240000})
  if(tick(await page.locator('.st-clockhead strong').innerText())!==(year===1979?0:300)||
     !(await page.locator('.st-summary').innerText()).includes('標準'))throw Error('劇本或難度不符')
  return createMs
}

async function run(page:Page){
  // 長局量測即時落盤。資料檔只附加已完成的點擊，存讀檔、重播另以整份報表確認。
  if(values.journal)writeFileSync(values.journal,JSON.stringify({year,seed,width,height,step,round,build})+'\n',{flag:'wx'})
  const {ms:createMs,overflowPx:createOverflowPx}=await open(page)
  if(values.journal)appendFileSync(values.journal,JSON.stringify({createMs,createOverflowPx})+'\n')
  const rows:Reading[]=[]
  const layouts:Array<Awaited<ReturnType<typeof layout>>&{row:number}>=[]
  let turns=0
  while(turns<limit&&!await page.locator(endedAt).count()){
    if(rows.length>=6000)throw Error('生涯尚未結束，請檢查是否有反覆觸發的待辦')
    const first=await page.locator(proceed).count()?page.locator(proceed):page.locator(tickButton+','+choose).first()
    const review=await first.getAttribute('aria-haspopup')==='dialog'
    const original=review?await first.getAttribute('aria-label'):null
    if(review)await first.click()
    const button=review?page.getByRole('button',{name:'確認答覆',exact:true}):first
    await button.evaluate((target,selectors)=>{
      const w=window as ObservedWindow
      delete w.turnTiming
      const text=(css:string)=>document.querySelector(css)?.textContent?.trim()??''
      const title=()=>text('.st-memo h1')
      const date=()=>text('.st-clockhead strong')
      const memo=document.querySelector('.st-memo')
      const content=document.querySelector('.st-content')!
      const before=date(),old=title(),button=selectors.original??target.getAttribute('aria-label')??target.textContent!.trim()
      const life=text('#clock-hint').includes('最多推進三年')
      const action=target.matches(selectors.advance+','+selectors.proceed)?'推進':'決定'
      // 從點擊事件到新畫面第一個可操作幀。在瀏覽器內計時，不計 Playwright 的等待與往返。
      target.addEventListener('click',()=>{
        const start=performance.now()
        let busy=false,idle:number|undefined
        function inView(item:Element|null){
          if(!item||!item.checkVisibility({visibilityProperty:true,opacityProperty:true}))return false
          const r=item.getBoundingClientRect()
          const x=(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2
          const y=(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2
          return item.contains(document.elementFromPoint(x,y))
        }
        const observer=new MutationObserver(records=>{
          if(records.some(record=>record.oldValue==='true')||content.getAttribute('aria-busy')==='true')busy=true
        })
        observer.observe(content,{attributeFilter:['aria-busy'],attributeOldValue:true})
        function frame(){
          const alert=text('[role="alert"]')
          const dialog=document.querySelector(selectors.proceed)
          const ready=dialog??document.querySelector(selectors.advance+','+selectors.choose+','+selectors.endedAt)
          if(alert||document.visibilityState!=='visible'){
            observer.disconnect()
            w.turnTiming={error:alert||'計時分頁不可見'}
          }else if(content.getAttribute('aria-busy')==='false'&&ready&&ready.getClientRects().length&&
                   (dialog||(busy||!memo?.isConnected)&&(action==='決定'||before!==date()))){
            idle??=performance.now()
            const nextInViewport=inView(ready)
            const usable=nextInViewport||inView(document.querySelector('.st-nav button[aria-label="手動存檔"]:enabled'))
            const heading=inView(document.querySelector('.st-memo h1')),clock=inView(document.querySelector('.st-clockhead strong'))
            if(usable&&(dialog?nextInViewport:heading&&clock)&&ready.checkVisibility({visibilityProperty:true,opacityProperty:true})){
              observer.disconnect()
              const overflowPx=Math.max(0,document.documentElement.scrollWidth-innerWidth)
              w.turnTiming={reading:{life,action:dialog&&before===date()?'決定':action,before,after:date(),button,title:old,next:dialog?'履約期限提醒':title(),nextInViewport,overflowPx,ms:Math.round((performance.now()-start)*10)/10}}
            }else if(performance.now()-idle>5000){
              observer.disconnect()
              w.turnTiming={error:'畫面已更新，但日期、結果或操作不可見 '+JSON.stringify({after:date(),button,usable,heading,clock})}
            }else requestAnimationFrame(frame)
          }else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      },{capture:true,once:true})
    },{advance:tickButton,choose,endedAt,original,proceed})
    await button.click()
    // 量測超限也須留下原始時間。等待上限不作效能判準。
    const result=await page.waitForFunction(()=>(window as ObservedWindow).turnTiming,undefined,{timeout:180000})
    const {reading,error}=await result.jsonValue()??{}
    await result.dispose()
    if(!reading)throw Error(error??'未能讀取回合時間')
    if(reading.action==='推進')turns++
    rows.push(reading)
    if(values.journal)appendFileSync(values.journal,JSON.stringify(reading)+'\n')
    if(values.layouts){
      for(const w of [...[320,360,390,430,768,1366].filter(w=>w!==width),width])
        layouts.push({row:rows.length-1,...await layout(page,w)})
    }
    if(values.progress&&(rows.length%20===0||reading.ms>3000))console.error(rows.length,reading.after,reading.button,reading.ms)
  }
  const ended=!!await page.locator(endedAt).count()
  const advances=rows.filter(v=>v.action==='推進')
  const duration=(r:Reading)=>tick(r.after)-tick(r.before)
  if(advances.some(r=>duration(r)<1)||rows.some(r=>r.action==='決定'&&duration(r)!==0))throw Error('推進起訖有誤')
  const long=advances.filter(r=>duration(r)>=24),ordinary=advances.filter(r=>duration(r)<24)
  const threeYears=long.filter(r=>r.life&&duration(r)===72)
  const late=ordinary.filter(r=>tick(r.before)-(year===1979?0:300)>=720)
  const crossings=advances.filter(v=>v.before.slice(0,4)!==v.after.slice(0,4))
  function summary(samples:Reading[]){
    const sorted=samples.toSorted((a,b)=>a.ms-b.ms)
    const percentile=(p:number)=>sorted[Math.ceil(p*sorted.length)-1]?.ms??null
    return {count:samples.length,belowFold:samples.filter(v=>!v.nextInViewport).length,maxOverflow:Math.max(0,...samples.map(v=>v.overflowPx)),medianMs:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),slowest:sorted.at(-1)??null,
      atLeastThreeSeconds:samples.filter(v=>v.ms>=3000).length}
  }
  const date=await page.locator('.st-clockhead strong').innerText(),grade=await page.locator('.st-clockhead em').innerText()
  const files=values.files?await checkFiles(page,createOverflowPx):undefined
  return {start:year,seed,difficulty:'標準',step,width,height,run:round,limit:values.limit?limit:null,ended,date,grade,createMs,createOverflowPx,files,heap:files?.heap??await memory(page),
    ordinary:summary(ordinary),early:summary(ordinary.filter(r=>!late.includes(r))),after30Years:summary(late),long:summary(long),
    lifeThreeYears:summary(threeYears),otherLong:summary(long.filter(r=>!threeYears.includes(r))),
    advance:summary(advances),crossYear:summary(crossings),decision:summary(rows.filter(v=>v.action==='決定')),
    slow:rows.filter(v=>v.ms>=3000),rows:values.details||values.layouts?rows.map(r=>({...r,periods:duration(r)})):undefined,
    layouts:values.layouts?layouts:undefined}
}
const {build}=published()
const declared=values.commit??process.env.GITHUB_SHA
const pinned=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(build.commit)
if(declared&&pinned)assert.equal(declared,build.commit,'聲明提交與站點建置識別不同')
const server=await preview({preview:{host,port,strictPort:true,open:false}})
try{
  const browser=await chromium.launch({executablePath})
  try{
    const page=await browser.newPage({viewport:{width,height}})
    const errors:string[]=[]
    page.on('pageerror',err=>errors.push(err.message))
    const output=await run(page)
    if(errors.length)throw Error(errors.join('\n'))
    assert.deepEqual(published().build,build,'測量途中建置已變更')
    const environment={browser:'Chromium '+browser.version(),node:process.version,platform:process.platform,
      arch:process.arch,cpu:cpus()[0]?.model,logicalCpus:availableParallelism(),memory:totalmem()}
    console.log(JSON.stringify({chromium:browser.version(),node:process.version,environment,build,
      commit:declared??(pinned?build.commit:null),commitMatchesBuild:pinned,...output},null,2))
  }finally{await browser.close()}
}finally{await server.close()}
