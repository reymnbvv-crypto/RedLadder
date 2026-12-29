import {expect,test} from 'vitest'
import {acceptance,quantiles} from '../tools/career/acceptance.ts'

// 純合成讀數，不啟動瀏覽器或生涯引擎。每個起點各 50 次滿一年、兩次短推進、一次選項。
const hash=(c:string)=>c.repeat(64)
const commit='b'.repeat(40),world=hash('a')
function base(){
  return {
    commit,commitMatchesBuild:true,
    environment:{browser:'Chromium 150',node:'v24',platform:'linux',arch:'x64',cpu:'測試機',logicalCpus:4,memory:2**32},
    build:{commit,career:'測試',careerWorker:'assets/test.js',version:'abc',format:1,rules:'測試',world:'abcd',
      workerHash:hash('1'),manifestHash:hash('2'),pageHash:hash('3'),partitions:4,
      counts:{people:5,places:2,seats:3,careers:4,entries:12,sources:1,authorities:5,promotions:0,vacancies:0,grants:0,events:4,witnesses:2}}
  }
}
const date=(t:number)=>Math.floor(t/24)+' 年 '+(Math.floor(t%24/2)+1)+' 月'+(t%2?'下':'上')+'半月'
function turns(start:number,width:number,years=50,ms=300,annual:(i:number)=>number=()=>2200,first=24){
  let t=start*24+(start===1979?0:12)
  const rows=[1,0,first,...Array<number>(years-1).fill(24),23].map((periods,i)=>{
    const before=date(t)
    t+=periods
    return {ms:periods===0?1050:periods>=24?annual(i-2):ms,action:periods?'推進':'決定',before,after:date(t),periods,
      title:'工作簡報',next:'工作簡報',button:periods?'推進一年':'答覆',nextInViewport:true,overflowPx:0}
  })
  function summary(list:typeof rows){
    const {medianMs,p95Ms,p99Ms,n}=quantiles(list.map(row=>row.ms))
    return {count:n,medianMs,p95Ms,p99Ms,belowFold:0,maxOverflow:0,slowest:list.toSorted((a,b)=>a.ms-b.ms).at(-1)??null,
      atLeastThreeSeconds:list.filter(row=>row.ms>=3000).length}
  }
  const original={slots:3,slotBytes:250,sharedBlocks:400,checkpoint:200,pendingActions:1,quota:1000000,originBytes:500}
  const heap={pageHeap:50000,workerHeap:100000}
  const advance=rows.filter(r=>r.periods),ordinary=advance.filter(r=>r.periods<24)
  return {...base(),chromium:'150',node:'v24',start,width,height:720,grade:'幹部',run:1,limit:null,seed:start,difficulty:'標準',
    ended:true,date:date(t),step:first>24?'next':'annual',createMs:300,createOverflowPx:0,heap,
    files:{saveMs:100,loadMs:130,replayMs:13000,portableBytes:1000,actions:rows.length+Math.ceil(first/24)-1,original,heap,
      after:{...original,slots:5,pendingActions:0},maxOverflowPx:0,
      verified:{world,originalHash:hash('f'),loadHash:hash('f'),replayHash:hash('f'),loadViewMatches:true,replayViewMatches:true}},
    ordinary:summary(ordinary),advance:summary(advance),early:summary([ordinary[0]]),after30Years:summary([ordinary[1]]),
    crossYear:summary(advance.filter(r=>r.before.slice(0,4)!==r.after.slice(0,4))),
    long:summary(advance.filter(r=>r.periods>=24)),decision:summary([rows[1]]),slow:rows.filter(r=>r.ms>=3000),rows}
}

function heavy(receipt=100){
  const kinds=['turnover','cases'],widths=[320,1366],year=1991,seed=761
  const plans=kinds.map(kind=>({kind,year,setup:{year,seed,difficulty:'標準'},affected:kind==='cases'?200:60,regions:20,
    crossProvince:kind==='cases'?50:0,initialPeople:2000,initialCases:100,initialSeats:1000,
    startHash:hash('a'),viewHash:hash('b'),planHash:hash('c'),finalHash:hash('d'),checkpointBytes:200,
    advances:kind==='cases'?3:6,settlements:kind==='cases'?12:0}))
  const sessions=kinds.flatMap(kind=>widths.map(width=>{
    const phases=kind==='turnover'?['首輪提名','首輪決定','首輪交接','遞補提名','遞補決定','遞補交接']:['整批受理','核查及審理','案件結算']
    const rows=phases.map((phase,i)=>({
      number:i+1,ms:phase==='整批受理'?receipt:100,busyMs:4,idleMs:90,maxFrameGapMs:20,frames:5,nextInViewport:true,overflowPx:0,
      before:date(year*24+12+i),after:date(year*24+13+i),button:'推進半個月',action:'advance',phase,
      counts:kind==='cases'?{subjects:200,active:100,newlyClosed:i===2?12:0}:{proposals:i===0?30:0,handovers:i===2?10:0}
    }))
    return {width,height:740,run:1,kind,year,rows,verified:{world,savedBytes:500,checkpointBytes:200,chapters:0,
      tail:rows.length,checkedCommands:rows.length,stateHash:hash('d'),viewHash:hash('b')}}
  }))
  function summary(list:typeof sessions){
    const rows=list.flatMap(s=>s.rows)
    return {belowFold:0,overflow:0,withinLimits:(quantiles(rows.map(r=>r.ms)).p95Ms??0)<=5000,heavy:quantiles(rows.map(r=>r.ms)),decisions:quantiles([]),
      byPhase:[...new Set(rows.map(r=>r.phase))].map(phase=>({phase,...quantiles(rows.filter(r=>r.phase===phase).map(r=>r.ms))}))}
  }
  return {...base(),complete:true,investigate:false,missingSettlement:false,plans,sessions,over10s:[],
    parameters:{seed,runs:1,widths,kinds,years:[year],caseTicks:3},overall:summary(sessions),
    byWidth:widths.map(width=>({width,...summary(sessions.filter(s=>s.width===width))})),
    bySample:sessions.map(s=>({width:s.width,year,kind:s.kind,...summary([s])}))}
}
const merge=(...inputs:unknown[])=>acceptance(inputs.map((data,i)=>({name:'sample-'+i+'.json',data})))
test('最近秩、前後期、分組與合計均取原始點擊，每一筆最多計一次',()=>{
  expect(quantiles(Array.from({length:100},(_,i)=>100-i))).toEqual({n:100,medianMs:50,p95Ms:95,p99Ms:99,maxMs:100,over10s:0})
  const report=merge(turns(1979,320),turns(1991,1366),heavy())
  expect(report.issues).toEqual([])
  for(const line of ['一般推進 | 4','未滿 30 年 | 2','已滿 30 年 | 2','長推進 | 100','集中換屆 | 12',
    '案件結算 | 2','長推進及集中事件 | 114','收案與核查 | 4','一般選項 | 2','匯入重播 | 2'])expect(report.markdown).toContain('| 全部 | '+line+' |')
  expect(report.markdown).toContain('含跨年未滿 24 個半月 2 次')
  expect(report.markdown).toContain('待改善')
  expect(report.markdown).toContain('F1 | 匯入重播 |')
  expect(report.markdown).toContain('手動檔 | 快照 | 待播')
  expect(report.markdown).toContain('1→0')
})
test('集中收案與真正結案分組，兩者各自查驗大型事件延遲',()=>{
  const report=merge(turns(1979,320),turns(1991,1366),heavy(5500))
  expect(report.issues.join()).toContain('收案與核查 延遲超標')
  expect(report.issues.join()).toContain('整組推進延遲超標')
  expect(report.issues.join()).not.toContain('案件結算 延遲超標')
})
test('相同場次不能湊滿長推進，缺少資料與異版雜湊不合併',()=>{
  const a=turns(1979,320),b=turns(1991,1366,49),c=turns(1991,1366)
  c.build.workerHash=hash('e')
  const result=merge(a,b,a,c,{...b,rows:undefined})
  for(const issue of ['未滿 100 次','重複場次','雜湊','缺欄','缺少集中換屆','缺少案件結算'])expect(result.markdown).toContain(issue)
  expect(result.markdown).toContain('| 全部 | 長推進 | 99 |')
  const other=turns(1991,1366)
  other.environment.cpu='另一部機器'
  expect(merge(a,other,heavy()).issues.join()).toContain('裝置或瀏覽器環境不同')
})
test('核實原始日期、摘要、存讀、預演結果和橫溢，並拒絕缺少裝置',()=>{
  const a=turns(1979,320),h=heavy()
  a.rows[1].periods=24
  a.files.verified.replayHash=hash('a')
  a.files.maxOverflowPx=1
  a.ordinary.count++
  h.sessions[0].verified.stateHash=hash('0')
  h.sessions[2].rows.at(-1)!.phase='核查及審理'
  h.sessions[3].rows.pop()
  h.sessions=h.sessions.filter(s=>s.width===320)
  const {markdown}=merge(a,h)
  for(const issue of ['日期','摘要','匯入後畫面','橫溢','預演不符','結案數','漏報','1366 缺少'])expect(markdown).toContain(issue)
})
test('一般推進的 3 秒界線不含等號，超過 10 秒逐筆定位，匯入耗時分列',()=>{
  const run=(ms:number)=>merge(turns(1979,320,50,ms),turns(1991,1366),heavy())
  expect(run(2999.9).issues).toEqual([])
  expect(run(3000).issues.join()).toContain('一般推進 延遲超標')
  const slow=run(10001)
  expect(slow.markdown).toContain('F1 #1 | 一般推進 | 1979 年 1 月上半月')
  expect(slow.issues.join()).toContain('超過 10 秒')
})

test('長推進 P95 含 5 秒，P99 含 10 秒，不能利用多次重測掩蓋單筆逾時',()=>{
  const run=(p95:number,max:number)=>merge(turns(1979,320,100,300,i=>i===99?max:i>=95?10000:p95),turns(1991,1366),heavy())
  expect(run(5000,10000).issues).toEqual([])
  expect(run(5000.1,10000).issues.join()).toContain('320 長推進 延遲超標')
  const over=run(5000,10000.1)
  expect(over.issues.join()).toContain('推進超過 10 秒')
  expect(over.markdown).toContain('| 320 | 長推進 | 100 | 5000 | 5000 | 10000 | 10000.1 | 1 |')
})

test('分頁寬度不同時，同種子及策略的可攜檔仍須一致',()=>{
  const a=turns(1979,320),b=turns(1979,1366)
  b.files.verified.originalHash=b.files.verified.loadHash=b.files.verified.replayHash=hash('e')
  expect(merge(a,b,turns(1991,1366),heavy()).issues.join()).toContain('決定鏈或匯出內容不同')
})

test('下一件事跨兩年半個月會分三段保存，報告只計一次點擊且不可漏任何指令',()=>{
  const a=turns(1979,320,50,300,()=>1900,49)
  const run=()=>merge(a,turns(1991,1366),heavy())
  expect(run().issues).toEqual([])
  expect(run().markdown).toContain('| 全部 | 長推進 | 100 |')
  a.files.actions--
  expect(run().issues.join()).toContain('指令數')
})
