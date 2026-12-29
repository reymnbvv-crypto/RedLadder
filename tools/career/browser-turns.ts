// 先 npm run build，再 node tools/career/browser-turns.ts。--limit=3 只量前三次推進。
// 用獨立 Chromium 存檔，實際點擊已建置的頁面。量測不含建置、開局、載入或重播。
import {existsSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {chromium,type Page} from '@playwright/test'
import {preview} from 'vite'

const {values}=parseArgs({options:{limit:{type:'string'},details:{type:'boolean'}}})
const limit=values.limit===undefined?Infinity:Number(values.limit)
if(values.limit!==undefined&&(!Number.isSafeInteger(limit)||limit<1))throw Error('--limit 應為正整數')
if(!existsSync('dist/index.html'))throw Error('請先執行 npm run build')
const host='127.0.0.1',port=5298
const executablePath=process.env.CHROME_BIN||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
const advance='.st-memo .st-clock button.st-primary:enabled'
const choose='.st-memo .st-choices button:enabled'
const retirement='.st-memo .st-actions a[href="#career/life"]'
type Reading={action:'推進'|'決定';before:string;after:string;button:string;title:string;next:string;ms:number}
type Output={reading?:Reading;error?:string}
type ObservedWindow=Window & {turnTiming?:Output}

async function open(page:Page){
  await page.goto('http://'+host+':'+port+'/RedLadder/#career')
  await page.getByRole('link',{name:'建立人物',exact:true}).click()
  if(await page.locator('.st-crop b').innerText()!=='1979')throw Error('起始時間不符')
  await page.getByLabel('世界種子').fill('1979')
  await page.getByRole('button',{name:'標準',exact:true}).click()
  await page.getByRole('button',{name:'確認報到',exact:true}).click()
  await page.locator('.st-content[aria-busy="false"] '+advance).waitFor({timeout:120000})
  if(!(await page.locator('.st-clockhead').innerText()).includes('1979 年 1 月上半月')||
     !(await page.locator('.st-summary').innerText()).includes('標準'))throw Error('劇本或難度不符')
}

async function run(page:Page){
  await open(page)
  const rows:Reading[]=[]
  let turns=0
  while(turns<limit&&!await page.locator(retirement).count()){
    if(rows.length>=1500)throw Error('生涯尚未結束，請檢查是否有反覆觸發的待辦')
    const button=page.locator(advance+','+choose).first()
    await button.evaluate((target,selectors)=>{
      const w=window as ObservedWindow
      delete w.turnTiming
      const text=(css:string)=>document.querySelector(css)?.textContent?.trim()??''
      const title=()=>text('.st-memo h1')
      const date=()=>text('.st-clockhead strong')
      const memo=document.querySelector('.st-memo')
      const content=document.querySelector('.st-content')!
      const before=date(),old=title(),button=target.getAttribute('aria-label')??target.textContent!.trim()
      const action=target.matches(selectors.advance)?'推進':'決定'
      // 從點擊事件到新畫面第一個可操作幀。在瀏覽器內計時，不計 Playwright 的等待與往返。
      target.addEventListener('click',()=>{
        const start=performance.now()
        let busy=false
        const observer=new MutationObserver(records=>{
          if(records.some(record=>record.oldValue==='true')||content.getAttribute('aria-busy')==='true')busy=true
        })
        observer.observe(content,{attributeFilter:['aria-busy'],attributeOldValue:true})
        function frame(){
          const alert=text('[role="alert"]')
          const ready=document.querySelector(selectors.advance+','+selectors.choose+','+selectors.retirement)
          if(alert){
            observer.disconnect()
            w.turnTiming={error:alert}
          }else if(content.getAttribute('aria-busy')==='false'&&ready&&ready.getClientRects().length&&
                   (busy||!memo?.isConnected)&&(action==='決定'||before!==date())){
            observer.disconnect()
            w.turnTiming={reading:{action,before,after:date(),button,title:old,next:title(),ms:Math.round((performance.now()-start)*10)/10}}
          }else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      },{capture:true,once:true})
    },{advance,choose,retirement})
    await button.click()
    const result=await page.waitForFunction(()=>(window as ObservedWindow).turnTiming,undefined,{timeout:60000})
    const {reading,error}=await result.jsonValue()??{}
    await result.dispose()
    if(!reading)throw Error(error??'未能讀取回合時間')
    if(reading.action==='推進')turns++
    rows.push(reading)
  }
  const ended=!!await page.locator(retirement).count()
  const advances=rows.filter(v=>v.action==='推進')
  const crossings=advances.filter(v=>v.before.slice(0,4)!==v.after.slice(0,4))
  function summary(samples:Reading[]){
    const sorted=samples.toSorted((a,b)=>a.ms-b.ms)
    const percentile=(p:number)=>sorted[Math.ceil(p*sorted.length)-1]?.ms??null
    return {count:samples.length,medianMs:percentile(.5),p95Ms:percentile(.95),slowest:sorted.at(-1)??null,
      atLeastThreeSeconds:samples.filter(v=>v.ms>=3000).length}
  }
  return {start:1979,seed:1979,difficulty:'標準',ended,date:await page.locator('.st-clockhead strong').innerText(),
    grade:await page.locator('.st-clockhead em').innerText(),
    advance:summary(advances),crossYear:summary(crossings),decision:summary(rows.filter(v=>v.action==='決定')),
    all:summary(rows),slow:rows.filter(v=>v.ms>=3000),rows:values.details?rows:undefined}
}
const server=await preview({preview:{host,port,strictPort:true,open:false}})
try{
  const browser=await chromium.launch({executablePath})
  try{
    const page=await browser.newPage({viewport:{width:1366,height:890}})
    const errors:string[]=[]
    page.on('pageerror',err=>errors.push(err.message))
    const output=await run(page)
    if(errors.length)throw Error(errors.join('\n'))
    console.log(JSON.stringify({chromium:browser.version(),...output},null,2))
  }finally{await browser.close()}
}finally{await server.close()}
