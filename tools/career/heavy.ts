// Node.js 24。先照專案流程建置，再執行 node tools/career/heavy.ts --commit <受測提交> > report.json
// 快速查驗單一路線可用 --years=1991 --kinds=turnover --widths=320 --runs=1。
// 只讀 dist。Vite preview 僅綁定本機，沒有額外路由，準備用的假頁只在 Playwright 新環境內。
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {availableParallelism,cpus,totalmem} from 'node:os'
import {parseArgs} from 'node:util'
import {chromium} from '@playwright/test'
import {preview} from 'vite'
import {fixtures,published,type Fixture,type Kind,type Period} from './heavy-fixture.ts'
import {observe,type Row} from './heavy-browser.ts'

const {values}=parseArgs({options:{
  port:{type:'string',default:'5387'},seed:{type:'string',default:'761'},runs:{type:'string',default:'2'},
  widths:{type:'string',default:'1366,320'},years:{type:'string',default:'1991,2021'},
  kinds:{type:'string',default:'turnover,cases'},ticks:{type:'string',default:'24'},commit:{type:'string'}
}})
function integer(v:string,min:number,max:number){
  const n=Number(v)
  assert(Number.isSafeInteger(n)&&n>=min&&n<=max,'參數超出範圍 '+v)
  return n
}
function names<T extends string|number>(raw:string,valid:T[]){
  const list=raw.split(',').map(s=>valid.find(v=>String(v)===s))
  assert(list.every(x=>x!==undefined)&&new Set(list).size===list.length,'清單重複或不支援 '+raw)
  return list as T[]
}
const seed=integer(values.seed,1,999999),runs=integer(values.runs,1,50),ticks=integer(values.ticks,1,120)
const host='127.0.0.1',port=integer(values.port,1024,65535),base='/RedLadder/'
const years=names<Period>(values.years,[1991,2021]),kinds=names<Kind>(values.kinds,['turnover','cases'])
const widths=values.widths.split(',').map(v=>integer(v,320,3840))
assert.equal(new Set(widths).size,widths.length,'請勿使用重複寬度')
const executablePath=process.env.CHROME_BIN||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
type Session=Awaited<ReturnType<typeof observe>>
type Reading=Row&Pick<Session,'year'|'kind'|'width'|'run'>
function stats(rows:Reading[]){
  const sorted=rows.toSorted((a,b)=>a.ms-b.ms)
  const n=sorted.length,percentile=(p:number)=>sorted[Math.ceil(n*p)-1]?.ms??null
  const medianMs=percentile(.5),p95Ms=percentile(.95),p99Ms=percentile(.99),maxMs=percentile(1)
  return {n,medianMs,p95Ms,p99Ms,maxMs,highPercentilesAreMaximum:n>0&&p95Ms===maxMs&&p99Ms===maxMs,
    p99IsMaximum:n>0&&p99Ms===maxMs,over10s:sorted.filter(row=>row.ms>10000).length}
}
function grouped(rows:Reading[]){
  const advances=rows.filter(r=>r.action==='advance'),heavy=stats(advances)
  const phaseNames=[...new Set(advances.map(r=>r.phase))]
  return {heavy,byPhase:phaseNames.map(phase=>({phase,...stats(advances.filter(r=>r.phase===phase))})),
    decisions:stats(rows.filter(r=>r.action==='choose')),belowFold:rows.filter(r=>!r.nextInViewport).length,
    overflow:rows.filter(r=>r.overflowPx>1).length,withinLimits:heavy.p95Ms!==null&&heavy.p95Ms<=5000&&
      heavy.p99Ms!==null&&heavy.p99Ms<=10000}
}
function describe(f:Fixture){
  const {kind,year,setup,affected,crossProvince,regions,initialSeats,initialPeople,initialCases,
    startHash,planHash,viewHash,finalHash,blocks}=f
  return {kind,year,setup,affected,crossProvince,regions,initialSeats,initialPeople,initialCases,
    startHash,planHash,viewHash,finalHash,checkpointBytes:blocks[1].ref.bytes,
    advances:f.plan.filter(row=>row.action.type==='advance').length,
    settlements:f.plan.reduce((sum,row)=>sum+(row.counts.newlyClosed??0),0)}
}
function report(sessions:Session[]){
  const rows=sessions.flatMap(({width,year,kind,run,rows})=>rows.map(r=>({...r,width,year,kind,run})))
  const overs=rows.filter(r=>r.ms>10000)
  return {overall:grouped(rows),byWidth:widths.map(width=>({width,...grouped(rows.filter(r=>r.width===width))})),
    bySample:kinds.flatMap(kind=>years.flatMap(year=>widths.map(width=>({kind,year,width,
      ...grouped(rows.filter(r=>r.kind===kind&&r.width===width&&r.year===year))})))),
    over10s:overs.map(r=>({...r,review:'須追查。忙碌狀態與最長幀間隔僅供定位，尚未核定原因。'}))}
}

const {bundle,build}=published()
const declared=values.commit??process.env.GITHUB_SHA
const pinned=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(build.commit)
if(declared&&pinned)assert.equal(declared,build.commit,'聲明提交與站點建置識別不同')
const server=await preview({configFile:false,base,publicDir:false,logLevel:'error',
  preview:{host,port,strictPort:true,cors:false,open:false}})
const sessions:Session[]=[],plans:ReturnType<typeof describe>[]=[]
let browserVersion='',failure:undefined|string[],attempt=''
try{
  const browser=await chromium.launch({executablePath})
  try{
    browserVersion=browser.version()
    for await(const fixture of fixtures(bundle,seed,years,kinds,ticks)){
      const plan=describe(fixture)
      plans.push(plan)
      console.error(JSON.stringify({prepared:fixture.year,kind:fixture.kind,planHash:plan.planHash,advances:plan.advances}))
      for(let run=1;run<=runs;run++)for(const width of widths){
        attempt=[fixture.kind,fixture.year,run,width].join('/')
        const session=await observe(browser,'http://'+host+':'+port+base,build.careerWorker,fixture,width,run)
        sessions.push(session)
        console.error(JSON.stringify({finished:attempt,clicks:session.rows.length}))
      }
      attempt=''
    }
    assert.equal(sessions.length,years.length*kinds.length*widths.length*runs)
    assert.deepEqual(published().build,build,'測量期間正式建置已更換，不能合併結果')
  }finally{await browser.close()}
}catch(e){
  failure=[]
  for(let v:unknown=e;v;v=v instanceof Error?v.cause:null)failure.push(v instanceof Error?v.message:String(v))
}finally{await server.close()}
const summary=report(sessions)
const incomplete=!!failure
const investigate=summary.over10s.some(r=>r.action==='advance')||summary.bySample.some(s=>!s.withinLimits||s.overflow>0)
const missingSettlement=plans.some(p=>p.kind==='cases'&&!p.settlements)
console.log(JSON.stringify({complete:!incomplete,failedAttempt:failure?attempt:undefined,failure,
  investigate,missingSettlement,commit:declared??(pinned?build.commit:null),commitMatchesBuild:pinned,build,
  environment:{browser:'Chromium '+browserVersion,node:process.version,platform:process.platform,
    arch:process.arch,cpu:cpus()[0]?.model,logicalCpus:availableParallelism(),memory:totalmem()},
  parameters:{seed,runs,widths,years,kinds,caseTicks:ticks},
  notes:[
    '正式 dist 的 React、Worker、資料及 IndexedDB 寫入。每輪獨立瀏覽器環境，停用服務工作者。320 為桌機 Chromium 窄視窗，不代表實機效能。',
    '1991 報到，選第一個可用選項，2021 延續同局。以合成衝擊建立臨時起點，時間點與操作皆在量測前排定。只驗收衝擊後的點擊。',
    '集中換屆以同日交卸模擬，最多每地三席，固定觀察六個半月。200 人審計同時送達，逐案依權限處理，當期有結案才列為案件結算。',
    '每次點按推進半個月。從真正點擊至第一個可見新日期、標題且可操作的動畫幀。下一步按鈕若在折頁下，另須有可見可點擊的手動存檔鈕，記入 belowFold。',
    '主表只合計推進，每次點擊僅計一次。同一年份、場景和寬度整組推進均核對 5 秒和 10 秒門檻。選項另列，準備、建局、讀檔與末段驗證在計時之外。百分位採最近秩，小樣本的高分位可能就是最大值。',
    'counts 為同版事前重播的業務計數。逐輪用正式 Worker 核對實際操作、讀回畫面與完整落盤狀態。重複輪是同一份場景，不能視為不同種子的獨立樣本。',
    'commitMatchesBuild 只在建置識別本身為完整提交值時成立。建置識別若是臨時 UUID，另列呼叫方提供的提交，不代為證明來源。',
    '本報表不包含其他長推進。若樣本不足、未觀察到結案、存在逾時或執行中斷，不可據此單獨宣布驗收通過。'
  ],plans,...summary,sessions},null,2))
if(incomplete||investigate||missingSettlement)process.exitCode=1
