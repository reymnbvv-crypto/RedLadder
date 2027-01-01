import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {afterAll,expect,test} from 'vitest'
import {originalDifficulties,domains,edition,origins} from '../packages/career/api.ts'
import {acceptance,acceptancePlans,checkAcceptance} from '../tools/career/acceptance1d8.ts'
import {plans} from '../tools/career/sample/plan.ts'
import {careers,hash,key,routes,type Move,type Plan} from '../tools/career/sample/policy.ts'
import type {Result} from '../tools/career/sample/metrics.ts'
import {pack,type Run} from '../tools/career/sample/record.ts'

const tmp=mkdtempSync('.acceptance1d8-')
afterAll(()=>rmSync(tmp,{recursive:true,force:true}))
let seq=0
function shard(rows:Run[]){
  const file=join(tmp,++seq+'.jsonl')
  writeFileSync(file,rows.map(r=>JSON.stringify(r)).join('\n')+'\n',{flag:'wx'})
  return file
}
// 只構造核對清單所用的欄位。實際遊戲與期末狀態另由重播測試核對。
function fixture(plan:Plan,edit?:(trail:Move[],result:Result)=>void){
  const from=plan.year===1979?0:300,periods=Number(plan.years)*24,until=from+periods
  const auto=plan.route==='無玩家',career=plan.years===46
  const trail:Move[]=[]
  if(!auto){
    if(plan.orders==='逐案親議'||plan.orders==='委託日常'){
      for(const area of domains)trail.push({at:from,action:{type:'order',area,mode:plan.orders}})
    }
    const ticks=career?6:24
    for(let at=from;at<until;at+=ticks)
      trail.push({at,action:career?{type:'advance',ticks,watch:true}:{type:'advance',ticks}})
  }
  const result={from,until,periods,player:auto?null:{id:1},stateDigest:hash('測試期末')} as Result
  edit?.(trail,result)
  result.actions=trail.length
  result.actionDigest=hash(JSON.stringify(trail))
  return pack(plan,result,trail)
}
const baseline=acceptancePlans('baseline')
const samples=baseline.map(q=>fixture(q))
const rest=shard(samples.slice(1))
const replace=(row:Run)=>checkAcceptance('baseline',[shard([row]),rest])

test('兩個起點分別完整覆蓋三檔難度與十路線，通用主樣本清單仍為 200 局',()=>{
  const queue=acceptancePlans('career')
  expect(queue).toHaveLength(60)
  expect(plans({suite:'career'})).toHaveLength(200)
  for(const year of origins){
    const part=queue.filter(p=>p.year===year)
    expect(part.map(p=>p.seed)).toEqual(Array.from({length:30},(_,i)=>i+1))
    for(const difficulty of originalDifficulties)for(const route of careers)
      expect(part.filter(p=>p.difficulty===difficulty&&p.route===route)).toHaveLength(1)
  }
  const rows=queue.map(q=>fixture(q))
  expect(checkAcceptance('career',[shard(rows.slice(19)),shard(rows.slice(0,19))])).toMatchObject({
    edition,expected:60,matched:60,players:54,autonomous:6,byYear:origins.map(year=>({year,count:30}))
  })
})
test('前版 200 局中配對二十局，保留各年原委託、難度與退休年限',()=>{
  const queue=JSON.parse(acceptance(['plan','--suite','baseline']))
  const expected=plans().filter(p=>p.seed<=10)
  expect(plans()).toHaveLength(200)
  expect(queue).toEqual({count:20,games:expected.map(p=>({id:key(p),...p}))})
  for(const year of origins)for(const route of routes)
    expect(baseline.filter(p=>p.year===year&&p.route===route)).toHaveLength(2)
  expect(JSON.parse(acceptance(['check','--suite','baseline',shard(samples)]))).toMatchObject({
    expected:20,matched:20,paired:20,players:20,autonomous:0
  })
})
test('身故可提早收局，無玩家須跑滿觀察期且操作為空',()=>{
  const early=fixture(baseline[0],(t,r)=>{
    t.pop();r.until-=24;r.periods-=24
    r.player!.died='疾病'
  })
  expect(replace(early).paired).toBe(20)
  const queue=acceptancePlans('career'),idle=queue.find(p=>p.route==='無玩家')!
  const other=shard(queue.filter(p=>p!==idle).map(q=>fixture(q)))
  const shortened=fixture(idle,(_,r)=>{r.until--;r.periods--})
  const acted=fixture(idle,(t,r)=>t.push({at:r.from,action:{type:'advance',ticks:1}}))
  expect(()=>checkAcceptance('career',[shard([shortened]),other])).toThrow('起訖')
  expect(()=>checkAcceptance('career',[shard([acted]),other])).toThrow('自治局')
})
test('拒絕未知、重複驗收組和改選種子，檢查不得缺分片或重複場次',()=>{
  for(const args of [['plan'],['plan','--suite','mixed'],['plan','--suite','career','--suite','baseline'],
    ['plan','--suite','career','--seed','1'],['plan','--suite','career',rest],['check','--suite','career']])
    expect(()=>acceptance(args)).toThrow()
  expect(()=>checkAcceptance('baseline',[rest])).toThrow('缺 1 局')
  expect(()=>checkAcceptance('baseline',[rest,rest])).toThrow('重複場次')
})
test('總數相同也要逐局比對策略、年限、難度及欄位型別',()=>{
  const q=baseline[0]
  for(const change of [{route:'退休'},{years:16},{difficulty:'寫實'},{orders:'逐案親議'}] as const)
    expect(()=>replace(fixture({...q,...change}))).toThrow('缺 1 局，另有 1 局')
  expect(()=>replace(fixture({...q,seed:'1' as unknown as number}))).toThrow('場次設定不符')
})
test('混版、規則不同、結果或輸入有更動及未附操作的分片一律拒絕',()=>{
  const row=samples[0]
  for(const change of [{edition:'1C.8.6'},{engine:'舊規則'},{schema:'其他'}])
    expect(()=>replace({...row,...change})).toThrow('版本不同')
  expect(()=>replace({...row,result:{...row.result,until:3}})).toThrow('摘要不符')
  expect(()=>replace(fixture(baseline[0],(_,r)=>{r.stateDigest='缺'}))).toThrow('期末狀態摘要格式')
  expect(()=>replace({...row,trail:row.trail!.slice(1)})).toThrow('摘要不符')
  expect(()=>replace({...row,trail:undefined})).toThrow('--trail')
})
test('摘要重算後仍查指令格式、時序、委託、推進模式及提前終止原因',()=>{
  const q=baseline[0]
  expect(()=>replace(fixture(q,t=>{t[0].action={type:'advance',ticks:0}}))).toThrow('無效的生涯操作')
  expect(()=>replace(fixture(q,t=>{t[1].at++}))).toThrow('操作日期不符')
  expect(()=>replace(fixture(q,t=>{t[0].action={type:'advance',ticks:24,watch:true}}))).toThrow('推進方式')
  expect(()=>replace(fixture(q,(t,r)=>{t.pop();r.until-=24;r.periods-=24}))).toThrow('提前終止')
  const noOrder=fixture(baseline[1],t=>{t.shift()})
  expect(()=>checkAcceptance('baseline',[shard([noOrder,samples[0],...samples.slice(2)])])).toThrow('委託')
})
