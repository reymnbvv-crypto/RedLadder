// Node.js 24。node tools/career/acceptance.ts [--strict] <browser-turns --details --files 或 heavy 產生的 JSON> ...
// 只讀量測結果。嚴格模式會先印出報表及缺項，再以非零狀態結束。
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same,parseArgs} from 'node:util'
import {z} from 'zod'

const word=z.string().min(1),nat=z.int().nonnegative(),pos=z.int().positive(),ms=z.number().nonnegative()
const bool=z.boolean(),hash=z.string().regex(/^[a-f0-9]{64}$/),width=z.int().min(320)
const counts=z.object({people:pos,places:pos,careers:pos,seats:pos,entries:pos,sources:pos,
  authorities:nat,promotions:nat,vacancies:nat,grants:nat,events:nat,witnesses:nat}).catchall(nat)
// 舊版試跑缺少雜湊和重讀證明，仍可列出實測值，但絕不能通過驗收。
const build=z.object({
  career:word,careerWorker:word,commit:word,version:word,format:pos,rules:word,world:word,
  pageHash:hash.optional(),workerHash:hash.optional(),manifestHash:hash.optional(),
  partitions:pos.optional(),counts:counts.optional()
})
const environment=z.object({browser:word,node:word,platform:word,arch:word,cpu:word,logicalCpus:pos,memory:pos})
const common={build,environment:environment.optional(),commit:word.nullish(),commitMatchesBuild:bool.optional()}
const fileSize=z.object({slots:pos,slotBytes:pos,sharedBlocks:pos,checkpoint:pos,pendingActions:nat,
  quota:pos,originBytes:nat})
const heap=z.object({pageHeap:pos,workerHeap:pos.nullable()})
const files=z.object({
  saveMs:ms,loadMs:ms,replayMs:ms,portableBytes:pos,actions:nat,original:fileSize,after:fileSize,heap,
  maxOverflowPx:nat.optional(),
  verified:z.object({world:hash,originalHash:hash,loadHash:hash,replayHash:hash,loadViewMatches:bool,replayViewMatches:bool}).optional()
})
const day=z.string().regex(/^\d{4} 年 ([1-9]|1[0-2]) 月[上下]半月$/)
const point={before:day,after:day,button:word,ms,nextInViewport:bool,overflowPx:nat}
const reading=z.object({...point,action:z.enum(['推進','決定']),title:word,next:word})
const percentiles={medianMs:ms.nullable(),p95Ms:ms.nullable(),p99Ms:ms.nullable()}
const summary=z.object({...percentiles,count:nat,belowFold:nat,maxOverflow:nat,slowest:reading.nullable(),atLeastThreeSeconds:nat})
const normal=z.object({
  ...common,start:z.literal([1979,1991]),step:z.enum(['annual','next','half']),seed:pos,difficulty:word,
  width,height:pos.optional(),run:pos.optional(),limit:pos.nullish(),ended:bool,date:day,grade:word,createMs:ms,createOverflowPx:nat.optional(),
  chromium:word,node:word,files:files.optional(),heap,
  ordinary:summary,early:summary,after30Years:summary,long:summary,advance:summary,crossYear:summary,decision:summary,
  slow:z.array(reading),rows:z.array(reading.extend({periods:nat})).nonempty()
})
const kind=z.enum(['turnover','cases']),year=z.literal([1991,2021])
const plan=z.object({kind,year,setup:z.object({year:z.literal(1991),seed:pos,difficulty:word}),
  affected:pos,regions:pos,crossProvince:nat,initialCases:nat,initialPeople:pos,initialSeats:pos,
  startHash:hash,planHash:hash,viewHash:hash,finalHash:hash,checkpointBytes:pos,advances:pos,settlements:nat})
const session=z.object({width,height:pos,run:pos,year,kind,
  verified:z.object({savedBytes:pos,checkpointBytes:pos,chapters:nat,tail:nat,checkedCommands:pos,
    world:hash,viewHash:hash,stateHash:hash}),
  rows:z.array(z.object({...point,number:pos,action:z.enum(['advance','choose']),phase:word,counts:z.record(word,nat),
    frames:pos,maxFrameGapMs:ms,idleMs:ms.nullable(),busyMs:ms.nullable()})).nonempty()})
const stats=z.object({...percentiles,n:nat,maxMs:ms.nullable(),over10s:nat})
const totals=z.object({heavy:stats,decisions:stats,belowFold:nat,overflow:nat,withinLimits:bool,
  byPhase:z.array(stats.extend({phase:word}))})
const heavy=z.object({...common,complete:bool,investigate:bool,missingSettlement:bool,failure:z.array(word).optional(),
  parameters:z.object({seed:pos,runs:pos.max(50),widths:z.array(width).nonempty(),kinds:z.array(kind).nonempty(),
    years:z.array(year).nonempty(),caseTicks:pos.max(120)}),
  plans:z.array(plan),sessions:z.array(session),overall:totals,byWidth:z.array(totals.extend({width})),
  bySample:z.array(totals.extend({kind,year,width})),over10s:z.array(z.object({width,year,kind,run:pos,number:pos,ms}))})
type Normal=z.infer<typeof normal>
type Heavy=z.infer<typeof heavy>
type Session=z.infer<typeof session>
type Plan=z.infer<typeof plan>
type Row=Normal['rows'][number]|Session['rows'][number]
type Group='一般推進'|'長推進'|'集中換屆'|'案件結算'|'收案與核查'|'一般選項'|'專項選項'
type Sample={id:string;width:number;group:Group;late:boolean;number:number;row:Row}
type Source={name:string;data:unknown}

const tick=(s:string)=>Number(s.slice(0,4))*24+(Number(s.split(' ')[2])-1)*2+Number(s.endsWith('下半月'))
const origin=(year:number)=>year*24+(year===1979?0:12)
const advances=(r:Row)=>r.action==='advance'||r.action==='推進'
const span=(r:Row)=>tick(r.after)-tick(r.before)
const longGroup=(s:Sample)=>s.group==='長推進'||s.group==='集中換屆'||s.group==='案件結算'
const late=(r:Row,year:number)=>tick(r.before)-origin(year)>=720

// 最近秩只取原始樣本，不對不同場次已計算的百分位再取平均。
export function quantiles(times:number[]){
  const sorted=times.toSorted((a,b)=>a-b)
  const n=sorted.length,at=(p:number)=>sorted[Math.ceil(n*p/100)-1]??null
  return {n,medianMs:at(50),p95Ms:at(95),p99Ms:at(99),maxMs:at(100),over10s:times.filter(t=>t>10000).length}
}
function auditNormal(r:Normal,fail:(message:string)=>void){
  const {rows,files:f}=r
  if(r.run===undefined||r.height===undefined||r.limit===undefined)fail('缺少 run、height 或 limit')
  if(r.environment&&(r.environment.browser!=='Chromium '+r.chromium||r.environment.node!==r.node))fail('瀏覽器或 Node 版本記錄矛盾')
  let at=origin(r.start)
  for(const [i,row] of rows.entries()){
    const periods=span(row)
    if(at!==tick(row.before)||row.periods!==periods||
      (advances(row)?periods<1||periods>({half:1,annual:24,next:240})[r.step]:periods!==0))
      fail('第 '+(i+1)+' 筆日期、推進跨度或操作類型矛盾')
    at=tick(row.after)
  }
  const all=rows.filter(advances),ordinary=all.filter(row=>span(row)<24)
  if(tick(r.date)!==at||!all.length||(!r.ended&&r.limit!==undefined&&all.length!==r.limit)||(r.limit&&all.length>r.limit))
    fail('結束日期或推進數不符，請檢查截斷與漏報')
  function check(key:'early'|'after30Years'|'ordinary'|'advance'|'crossYear'|'long'|'decision',items:Normal['rows']){
    const {n,medianMs,p95Ms,p99Ms}=quantiles(items.map(row=>row.ms))
    const slowest=items.toSorted((a,b)=>a.ms-b.ms).at(-1)
    if(!same(r[key],{count:n,medianMs,p95Ms,p99Ms,slowest:slowest?reading.parse(slowest):null,
      belowFold:items.filter(row=>!row.nextInViewport).length,maxOverflow:Math.max(0,...items.map(row=>row.overflowPx)),
      atLeastThreeSeconds:items.filter(row=>row.ms>=3000).length}))fail(key+' 摘要與原始逐筆資料不符')
  }
  check('advance',all)
  check('crossYear',all.filter(row=>row.before.slice(0,4)!==row.after.slice(0,4)))
  check('long',all.filter(row=>span(row)>=24))
  check('ordinary',ordinary)
  check('early',ordinary.filter(row=>!late(row,r.start)))
  check('after30Years',ordinary.filter(row=>late(row,r.start)))
  check('decision',rows.filter(row=>!advances(row)))
  if(!same(r.slow,rows.filter(row=>row.ms>=3000).map(row=>reading.parse(row))))fail('slow 漏報或與原始讀數不符')
  if(!f){fail('缺少 files，請加 --files');return}
  const v=f.verified
  if(!v)fail('缺少 files.verified 讀檔與匯入驗證')
  else if(!v.loadViewMatches||!v.replayViewMatches||v.originalHash!==v.loadHash||v.originalHash!==v.replayHash)
    fail('讀檔或匯入後畫面、操作記錄不一致')
  if(r.createOverflowPx===undefined||f.maxOverflowPx===undefined)fail('缺少 createOverflowPx 或 files.maxOverflowPx')
  if(r.createOverflowPx||f.maxOverflowPx)fail('建局或存讀橫溢 '+Math.max(r.createOverflowPx??0,f.maxOverflowPx??0)+' px')
  // 一次點擊在途中每滿一年各自落盤。計時仍涵蓋最後一段，不能拆成多筆較快的推進。
  const steps=rows.reduce((n,r)=>n+(advances(r)?Math.ceil(span(r)/24):1),0)
  if(f.actions!==steps||f.after.slots!==f.original.slots+2||f.after.pendingActions!==0||
    f.original.pendingActions>f.actions||[f.original,f.after].some(s=>s.checkpoint>s.slotBytes||s.checkpoint>s.sharedBlocks))
    fail('存讀的指令數、分支數或容量不符')
  if(!same(r.heap,f.heap)||r.heap.workerHeap===null)fail('頁面或 Worker 記憶體缺漏或不一致')
}

function auditHeavy(r:Heavy,fail:(message:string)=>void){
  const {parameters:p,sessions,plans}=r
  if(!r.complete||r.failure||r.investigate||r.missingSettlement)
    fail('原始專項未完成、需追查或未觀察到結案 '+(r.failure?.join('、')??''))
  for(const list of [p.widths,p.years,p.kinds])if(new Set<string|number>(list).size!==list.length)fail('專項參數重複')
  if(plans.length!==p.kinds.length*p.years.length||sessions.length!==plans.length*p.widths.length*p.runs||
     r.byWidth.length!==p.widths.length||r.bySample.length!==plans.length*p.widths.length)fail('預定專項、輪次或分組漏報')
  const all=sessions.flatMap(s=>s.rows)
  function check(key:string,summary:z.infer<typeof totals>|undefined,rows:Session['rows']){
    const moves=rows.filter(advances)
    const advance=quantiles(moves.map(x=>x.ms))
    const decisions=quantiles(rows.filter(x=>!advances(x)).map(x=>x.ms))
    const phases=[...new Set(moves.map(row=>row.phase))].map(phase=>({phase,...quantiles(moves.filter(x=>x.phase===phase).map(x=>x.ms))}))
    if(!summary||!same(summary.heavy,advance)||!same(summary.decisions,decisions)||!same(summary.byPhase,phases)||
       summary.belowFold!==rows.filter(x=>!x.nextInViewport).length||
       summary.overflow!==rows.filter(x=>x.overflowPx>1).length||
       summary.withinLimits!==((advance.p95Ms??Infinity)<=5000&&(advance.p99Ms??Infinity)<=10000))
      fail(key+' 專項摘要與逐筆資料不符')
  }
  check('合計',r.overall,all)
  for(const width of p.widths)check(String(width),r.byWidth.find(x=>x.width===width),
    sessions.filter(x=>x.width===width).flatMap(x=>x.rows))
  for(const kind of p.kinds)for(const year of p.years){
    const key=kind+' '+year
    const plan=plans.find(x=>x.kind===kind&&x.year===year)
    if(!plan||plan.setup.seed!==p.seed||
       (kind==='cases'?plan.affected!==200||!plan.settlements||!plan.crossProvince||plan.advances>p.caseTicks:
         plan.advances!==6||plan.affected<plan.regions||plan.affected>plan.regions*3))fail(key+' 預定衝擊規模或計畫不符')
    for(const width of p.widths){
      const match=(s:{width:number;kind:string;year:number})=>s.width===width&&s.kind===kind&&s.year===year
      const group=sessions.filter(match)
      const sample=r.bySample.find(match)
      check(key+' '+width,sample,group.flatMap(x=>x.rows))
      if(sample&&!sample.withinLimits)fail(key+' '+width+' 整組推進延遲超標，須追查及複測')
      if(group.length!==p.runs||new Set(group.map(s=>s.run)).size!==p.runs||group.some(s=>s.run>p.runs))
        fail(key+' '+width+' 漏報或重複輪次')
    }
  }
  const over=sessions.flatMap(({kind,year,width,run,rows})=>rows.filter(x=>x.ms>10000)
    .map(({ms,number})=>({width,year,kind,run,ms,number})))
  if(!same(over,r.over10s))fail('專項超過 10 秒的讀數漏報或不一致')
}

function auditSession(s:Session,p:Plan,ticks:number,fail:(message:string)=>void){
  const {verified:v,rows}=s
  if(v.checkedCommands!==rows.length||v.stateHash!==p.finalHash||v.viewHash!==p.viewHash||
    v.tail>rows.length||v.savedBytes<v.checkpointBytes)fail('專項命令、落盤狀態或重讀畫面與預演不符')
  let at=origin(s.year),count=0,closed=0
  const phases=['首輪提名','首輪決定','首輪交接','遞補提名','遞補決定','遞補交接']
  for(const [i,row] of rows.entries()){
    const move=advances(row)
    if(row.number!==i+1||tick(row.before)!==at||span(row)!==Number(move))fail('第 '+(i+1)+' 筆次序或日期不符')
    at=tick(row.after)
    if(!move){
      if(row.phase!=='決定'||Object.keys(row.counts).length)fail('選項與推進分類不符')
      continue
    }
    if(s.kind==='turnover'){
      if(row.phase!==phases[count]||row.counts.proposals===undefined||row.counts.handovers===undefined)
        fail('集中換屆的階段或交接計數不符')
    }else{
      const c=row.counts
      const expected=count===0?'整批受理':c.newlyClosed?'案件結算':'核查及審理'
      if(c.subjects!==200||c.active===undefined||c.newlyClosed===undefined||row.phase!==expected)
        fail('200 人同時牽連、實際結案數或預定階段不符')
      closed+=c.newlyClosed
    }
    count++
  }
  if(count!==p.advances||closed!==p.settlements||
    (s.kind==='cases'?count<ticks&&rows.at(-1)?.counts.active!==0:
      !rows.some(x=>x.counts.proposals>0)||!rows.some(x=>x.counts.handovers>0)))
    fail('實測推進、提名交接或案件結算與計畫不符')
}

function clean(value:unknown){
  return String(value??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('|','&#124;').replace(/[\r\n]+/g,' ')
}
const table=(header:string[],rows:unknown[][])=>[header,header.map(()=>'---'),...rows]
  .map(row=>'| '+row.map(clean).join(' | ')+' |').join('\n')
const mib=(bytes:number|null)=>bytes===null?'—':(bytes/1048576).toFixed(2)
const viewport=(w:number,h?:number)=>w+'×'+(h??'?')
const steps={annual:'一年',next:'下一件',half:'半月'}
const kinds={turnover:'集中換屆',cases:'200 人案件'}
const join=(fields:(string|number)[])=>fields.join(' / ')

export function acceptance(sources:Source[]){
  const issues=new Set<string>()
  const samples:Sample[]=[],normalRuns:Normal[]=[],devices:z.infer<typeof environment>[]=[]
  const records:unknown[][]=[],storage:unknown[][]=[],scenes:unknown[][]=[],fileDelays:unknown[][]=[]
  const seen=new Set<string>(),plans=new Map<string,Plan>(),sequences=new Map<string,unknown>()
  let version:z.infer<typeof build>|undefined,world:string|undefined
  for(const [n,source] of sources.entries()){
    const name='F'+(n+1),issue=(s:string)=>issues.add(name+' '+source.name+' · '+s)
    const data=source.data
    const type=data&&typeof data==='object'&&('sessions' in data||'plans' in data)?heavy:normal
    const parsed=type.safeParse(data)
    if(!parsed.success){
      issue('缺欄或格式錯誤 '+parsed.error.issues.slice(0,8).map(i=>i.path.join('.')).join('、')+
        (parsed.error.issues.length>8?' 等 '+parsed.error.issues.length+' 項':'')+'。一般場次須加 --details --files')
      continue
    }
    const r=parsed.data,b=r.build
    if(!r.commitMatchesBuild||!r.commit||r.commit!==b.commit||!/^([a-f0-9]{40}|[a-f0-9]{64})$/i.test(b.commit))
      issue('未能核對提交與建置識別')
    const missing=(['workerHash','pageHash','manifestHash','partitions','counts'] as const).filter(k=>b[k]===undefined)
    if(missing.length)issue('缺少建置證據 '+missing.join('、'))
    const earlier=version
    if(earlier&&Object.entries(b).some(([k,v])=>{
      const old=earlier[k as keyof typeof earlier]
      return old!==undefined&&!same(old,v)
    })){
      issue('提交、版本、雜湊或核定筆數不同，整份排除')
      continue
    }
    version={...earlier,...b}
    const env=r.environment
    if(!env)issue('缺少 environment 裝置記錄')
    else if(!devices.some(d=>same(d,env)))devices.push(env)
    const device=env?'D'+(1+devices.findIndex(d=>same(d,env))):'?'
    function add(id:string,key:string,width:number,rows:Row[],start:number,group?:Session['kind']){
      if(seen.has(key)){issue('重複場次，已排除 '+key);return false}
      seen.add(key)
      rows.forEach((row,i)=>{
        const seq=id+' 第 '+(i+1)+' 次'
        if(row.overflowPx>0)issue(seq+' 橫溢 '+row.overflowPx+' px')
        if(row.ms>10000&&advances(row))issue(seq+' 推進超過 10 秒，須追查及複測')
        const type:Group=!advances(row)?(group?'專項選項':'一般選項'):group==='turnover'?'集中換屆':
          group==='cases'?('phase' in row&&row.phase==='案件結算'&&row.counts.newlyClosed>0?'案件結算':'收案與核查'):
          span(row)>=24?'長推進':'一般推進'
        samples.push({id,width,group:type,late:late(row,start),number:i+1,row})
      })
      return true
    }
    function checkWorld(value:string){
      world??=value
      if(world!==value)issue('存檔世界原文雜湊不符，已排除')
      return world===value
    }
    if('rows' in r){
      auditNormal(r,issue)
      if(r.files?.verified&&!checkWorld(r.files.verified.world))continue
      const key=join([r.start,r.seed,r.difficulty,r.step,r.width,r.run??1])
      if(!add(name,key,r.width,r.rows,r.start))continue
      normalRuns.push(r)
      const f=r.files
      const route=join([r.start,r.seed,r.difficulty,r.step,r.limit??'完整'])
      const trace={file:f?.verified?.originalHash,commands:r.rows.map(x=>[x.before,x.after,x.action,x.button,x.next])}
      if(sequences.has(route)&&!same(sequences.get(route),trace))issue('相同起局、種子及策略的決定鏈或匯出內容不同')
      sequences.set(route,trace)
      for(const [op,time] of [['建局',r.createMs],['手動存檔',f?.saveMs],['讀檔',f?.loadMs],['匯入重播',f?.replayMs]] as const)
        if(time&&time>10000)fileDelays.push([name,op,op==='建局'?r.start:r.date,'—',time,'存讀另計'])
      const moves=r.rows.filter(advances),short=moves.filter(x=>span(x)<24).length
      records.push([name,device+' '+viewport(r.width,r.height),r.start+'–'+r.date.slice(0,4),r.seed,r.run,
        r.difficulty+' · '+steps[r.step],r.ended?'結局':'限 '+(r.limit??'?'),short,moves.length-short,r.rows.length-moves.length])
      if(f)storage.push([name,f.original.slots+'→'+f.after.slots,mib(f.original.slotBytes),mib(f.original.checkpoint)+'→'+mib(f.after.checkpoint),
        f.original.pendingActions+'→'+f.after.pendingActions,mib(f.original.sharedBlocks)+'→'+mib(f.after.sharedBlocks),f.portableBytes,
        mib(f.after.originBytes)+' / '+mib(f.after.quota),mib(r.heap.pageHeap)+' / '+mib(r.heap.workerHeap)])
      continue
    }
    auditHeavy(r,issue)
    for(const [i,s] of r.sessions.entries()){
      const id=name+'.'+(i+1)
      const p=r.plans.find(a=>a.kind===s.kind&&a.year===s.year)
      if(!p){issue(id+' 找不到場景計畫');continue}
      const key=join([s.kind,s.year,r.parameters.seed]),scope=key+' / '+r.parameters.caseTicks
      if(plans.has(scope)&&!same(plans.get(scope),p))issue(id+' 同場景預演雜湊或人數不同')
      plans.set(scope,p)
      auditSession(s,p,r.parameters.caseTicks,msg=>issue(id+' '+msg))
      const sequence=s.rows.map(({before,after,button,action,phase,counts})=>({before,after,button,action,phase,counts}))
      if(sequences.has(scope)&&!same(sequence,sequences.get(scope)))issue(id+' 同場景操作或業務結果分歧')
      sequences.set(scope,sequence)
      if(!checkWorld(s.verified.world))continue
      if(!add(id,join([key,s.width,s.run]),s.width,s.rows,p.setup.year,s.kind))continue
      scenes.push([id,device+' '+viewport(s.width,s.height),s.year,p.setup.seed,s.run,kinds[s.kind],p.affected,
        p.initialPeople+' / '+p.initialSeats+' / '+p.initialCases,p.advances,p.settlements,
        mib(s.verified.checkpointBytes)+' / '+mib(s.verified.savedBytes)])
    }
  }

  const durations:unknown[][]=[],operations:unknown[][]=[]
  if(devices.length>1)issues.add('裝置或瀏覽器環境不同，須分開核對各組百分位')
  const longs=samples.filter(x=>x.group==='長推進')
  for(const year of [1979,1991])if(!normalRuns.some(r=>r.start===year))issues.add('缺少 '+year+' 年起點')
  if(longs.length<100)issues.add('實際推進至少 24 個半月僅 '+longs.length+' 次，未滿 100 次')
  if(!samples.some(s=>s.group==='一般選項'))issues.add('沒有可核對的一般選項讀數')
  const widths=[...new Set([320,1366,...samples.map(s=>s.width)])].sort((a,b)=>a-b)
  for(const w of [0,...widths]){
    const scope=w?samples.filter(s=>s.width===w):samples,name=w?String(w):'全部'
    const required=[0,320,1366].includes(w)
    function summarize(label:string,items:Sample[],band:'一般'|'大型'|'參考',needed=false){
      if(!items.length&&needed&&required)issues.add(name+' 缺少'+label+'讀數')
      const {n,medianMs,p95Ms,p99Ms,maxMs,over10s}=quantiles(items.map(s=>s.row.ms))
      if(n&&p95Ms!==null&&p99Ms!==null&&
        (band==='一般'&&!(p95Ms<3000&&p99Ms<=5000)||band==='大型'&&!(p95Ms<=5000&&p99Ms<=10000)))
        issues.add(name+' '+label+' 延遲超標，須定位、修正及複測')
      const peak=items.find(s=>s.row.ms===maxMs)
      const target=label==='一般選項'&&p95Ms!==null?(p95Ms<=1000?'達標':'待改善'):''
      durations.push([name,label,n,medianMs,p95Ms,p99Ms,maxMs,over10s,
        items.filter(s=>!s.row.nextInViewport).length,peak?peak.id+' #'+peak.number:'—',target])
    }
    const ordinary=scope.filter(s=>s.group==='一般推進')
    summarize('一般推進',ordinary,'一般',true)
    summarize('未滿 30 年',ordinary.filter(s=>!s.late),'一般',!w)
    summarize('已滿 30 年',ordinary.filter(s=>s.late),'一般',!w)
    summarize('長推進及集中事件',scope.filter(longGroup),'大型')
    for(const group of ['長推進','集中換屆','案件結算'] as const)
      summarize(group,scope.filter(s=>s.group===group),'大型',group!=='長推進')
    summarize('收案與核查',scope.filter(s=>s.group==='收案與核查'),'大型')
    summarize('一般選項',scope.filter(s=>s.group==='一般選項'),'參考')
    if(scope.some(s=>s.group==='專項選項'))summarize('專項選項',scope.filter(s=>s.group==='專項選項'),'參考')
    const runs=normalRuns.filter(r=>!w||r.width===w)
    for(const [op,read] of [
      ['建局',(r:Normal)=>r.createMs],['手動存檔',(r:Normal)=>r.files?.saveMs],
      ['讀檔',(r:Normal)=>r.files?.loadMs],['匯入重播',(r:Normal)=>r.files?.replayMs]
    ] as const){
      const {n,medianMs,p95Ms,p99Ms,maxMs,over10s}=quantiles(runs.map(read).filter(x=>x!==undefined))
      operations.push([name,op,n,medianMs,p95Ms,p99Ms,maxMs,over10s])
    }
  }
  const excess=samples.filter(x=>x.row.ms>10000).map(({id,number,group,row})=>[
    id+' #'+number,group,row.before+' → '+row.after,row.button,row.ms,
    'phase' in row?row.phase+' · 忙碌解除 '+(row.idleMs??'未知')+' · 最長幀間隔 '+row.maxFrameGapMs:row.title+' → '+row.next])
  const crossed=samples.filter(s=>s.group==='一般推進'&&s.row.before.slice(0,4)!==s.row.after.slice(0,4)).length
  const lines=['# 《仕途》瀏覽器等待時間驗收',
    issues.size?'**未通過** · '+issues.size+' 項需核對或補測':'**通過本次瀏覽器等待時間驗收**',
    ...issues.size?[Array.from(issues,v=>'- '+clean(v)).join('\n')]:[],
    '## 版本與設備',
    ...version?[
      '建置 '+clean(version.commit)+' · 生涯 '+clean(version.career)+' · 規則 '+clean(version.rules)+
        ' · 史料 '+clean(version.version)+' · 世界 '+clean(version.world)+' · 分包 '+(version.partitions??'未提供'),
      table(['查驗項','SHA-256'],[['頁面',version.pageHash],['生涯 Worker',version.workerHash],['發布清單',version.manifestHash],['存檔世界',world]]),
      ...version.counts?['核定資料筆數　'+Object.entries(version.counts).map(([k,v])=>clean(k)+' '+v).join('、')]:[]
    ]:[],
    table(['裝置','平台','處理器','可用核心','記憶體 MiB','瀏覽器','Node'],devices.map((d,i)=>
      ['D'+(i+1),d.platform+' '+d.arch,d.cpu,d.logicalCpus,mib(d.memory),d.browser,d.node])),
    '計時由實際操作至可見結果且能再次操作的第一幀。320 為桌機瀏覽器窄視窗。折頁下表示下一步需捲動，但仍可見手動存檔操作。',
    '## 推進及選項（毫秒）',
    '最近秩取第 ⌈樣本數 × 百分位⌉ 筆。未滿 20 筆時 P95 等於最大值，未滿 100 筆時 P99 等於最大值。',
    '一般推進 P95 低於 3,000、P99 不超過 5,000。長推進及集中事件 P95 不超過 5,000、P99 不超過 10,000。選項 P95 以 1,000 為改善目標。',
    table(['寬度','分組','次數','中位','P95','P99','最大','逾 10 秒','折頁下','最慢場次','選項目標'],durations),
    '一般推進按起局後的實際經過時間分前後期，含跨年未滿 24 個半月 '+crossed+' 次。長推進按實際跨度至少 24 個半月計 '+longs.length+' 次。合計只取長推進、集中換屆和當期確有結案的推進，每次點擊只計一次。收案與核查另列，同樣核對大型事件門檻。專項另依年份、場景和寬度核對整組推進。',
    '## 量測場次',
    '場次對應輸入順序，專項另附場內序號。各策略均選第一個可用選項，步長表示預定值。',
    table(['場次','裝置與視窗','起訖年','種子','輪','難度與步長','終點','一般','長推進','選項'],records),
    '專項以 1991 年標準難度開局，每次推進半個月。人數、席位和案卷來自預演起點，重複輪沿用相同衝擊。存檔量以 MiB 計。',
    table(['場次','裝置與視窗','測年','種子','輪','場景','牽涉','人／席／卷','推進','結案','快照／已存'],scenes),
    '## 建局與存讀（毫秒）',
    '一般場次核對手動讀檔與匯入後的畫面、版本及匯出操作序列。專項另核對重讀後的完整狀態與預演摘要。',
    table(['寬度','操作','次數','中位','P95','P99','最大','逾 10 秒'],operations),
    '容量以 MiB 計。箭頭由本次讀取的手動檔至匯入後的新自動檔。待播為快照後尚須重播的操作數。網站用量為瀏覽器估計，頁面與 Worker 堆積記憶體採存讀前的單次讀數，未測峰值。',
    table(['場次','檔數','手動檔','快照','待播','共用資料段','匯出 B','用量／配額','頁面／Worker'],storage),
    '## 超過 10 秒的操作',
    excess.length||fileDelays.length?'以下為定位資料，原因仍待查證。\n\n'+table(['場次','分組','日期','按鈕','毫秒','畫面或幀紀錄'],[...excess,...fileDelays]):'輸入的逐筆操作中未見超過 10 秒的讀數。',
    '輸入檔　'+sources.map(({name},i)=>'F'+(i+1)+' '+clean(name)).join('、')]
  return {markdown:lines.join('\n\n')+'\n',issues:[...issues]}
}

if(import.meta.main){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{strict:{type:'boolean'}}})
  if(!positionals.length)throw Error('請提供至少一份 browser-turns 或 heavy JSON 報表。')
  const report=acceptance(positionals.map(name=>{
    try{return {name,data:JSON.parse(readFileSync(name,'utf8'))}}
    catch(e){throw Error('無法讀取 JSON 報表 '+name,{cause:e})}
  }))
  process.stdout.write(report.markdown)
  if(values.strict&&report.issues.length)process.exitCode=1
}
