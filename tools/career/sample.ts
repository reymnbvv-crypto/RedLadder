// 驗收工具只送合法指令，統計只讀局末任期、案卷與司法決定。
import {appendFileSync,existsSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {key,play,world,type Move,type Plan} from './sample/policy.ts'
import {plans} from './sample/plan.ts'
import {baseline,measure} from './sample/metrics.ts'
import {archive,pack,readRuns,replay,type Run} from './sample/record.ts'
import {aggregate,report} from './sample/summary.ts'

const help=`用法  node tools/career/sample.ts <plan|run|merge|verify|archive|replay> [參數] [分片檔…]
  plan    僅列出起點、種子、難度、路線及委託，不建立遊戲
  run     逐局輸出 JSONL。用 --out 在每局結束後追加，--resume 可跳過相同版本已完成場次
  merge   合併分片為 JSON，--report 同時輸出 Markdown，--require-default 檢查標準清單
  verify  依一筆設定重跑，核對操作及結果摘要。需指定 --id
  archive 封存同版 --trail 分片的逐筆指令及期末摘要。需指定新檔 --out
  replay  依封存檔逐筆執行，核對每筆日期及整局狀態。需指定 --id
  --suite baseline（五路線比較）|career（十路線 46 年）
  --year 1979|1991|both   --count 100 或 --seed 2   --shard 1/20
  --route 清廉|涉險|長期謀利|紀檢|退休|無玩家|固定首項 或完整生涯路線名   --difficulty 暢玩|寬鬆|標準|寫實
  --years auto|15|50|80|life   --orders mixed|重點親議|逐案親議|委託日常|paired
  --trail 保留每步輸入   --out 路徑   --report 路徑
預設每起點 100 種子，混排五路線三檔難度。auto 退休路線 32 年，其餘 15 年。
無玩家沿用自治世界，無本人醫療與家事選擇，請使用固定年數。
標準清單示例
  node tools/career/sample.ts plan --shard 1/20
  nice -n 18 node tools/career/sample.ts run --shard 1/20 --out s01.jsonl --trail
  node tools/career/sample.ts merge s*.jsonl --out all.json --report all.md
  nice -n 18 node tools/career/sample.ts verify s01.jsonl --id 1979/2/標準/涉險/重點親議/15
  node tools/career/sample.ts archive s*.jsonl --out inputs.json
  node tools/career/sample.ts replay inputs.json --id 1979/2/標準/涉險/重點親議/15`
function simulate(plan:Plan,trail:boolean){
  const moves:Move[]=[]
  const s=world(plan),prior=baseline(s),from=s.w.t
  try{
    play(s,plan,moves)
    return pack(plan,measure(plan,s,from,prior,moves),trail?moves:undefined)
  }catch(e){
    throw Error(key(plan)+' · 第 '+s.w.t+' 期 · '+(e instanceof Error?e.message:String(e))+
      ' · 最近操作 '+JSON.stringify(moves.slice(-4)),{cause:e})
  }
}
function output(data:string,out?:string){
  if(out)writeFileSync(out,data,{flag:'wx'})
  else process.stdout.write(data)
}
function main(){
  const word={type:'string'} as const,flag={type:'boolean'} as const
  const {values:v,positionals:[cmd,...files]}=parseArgs({allowPositionals:true,options:{
    suite:word,year:word,seed:word,count:word,shard:word,route:word,difficulty:word,years:word,orders:word,
    out:word,report:word,id:word,trail:flag,resume:flag,help:flag,'require-default':flag
  }})
  if(!cmd||v.help){console.log(help);return}
  if(cmd==='archive'){
    if(!v.out||!files.length||Object.keys(v).some(k=>k!=='out'))throw Error('封存只需分片檔及 --out 新檔名。')
    if(existsSync(v.out))throw Error('輸出路徑已存在，請另選檔名。')
    output(JSON.stringify(archive(files))+'\n',v.out)
    return
  }
  if(cmd==='replay'){
    if(!v.id||files.length!==1||Object.keys(v).some(k=>k!=='id'))throw Error('重播只需一份封存檔及 --id。')
    const row=replay(JSON.parse(readFileSync(files[0],'utf8')),v.id)
    console.log('逐筆重播與期末狀態一致 · '+row.id+' · '+row.moves.length+' 筆 · 第 '+row.from+'～'+row.until+' 期 · '+row.stateDigest)
    return
  }
  if(v.suite&&v.suite!=='baseline'&&v.suite!=='career')throw Error('驗收組請選 baseline 或 career。')
  const selection=['year','seed','count','shard','route','difficulty','years','orders']
  if(cmd==='merge'||cmd==='verify'){
    if(Object.keys(v).some(k=>selection.includes(k))||v.trail||v.resume||!files.length)throw Error('請提供分片檔，不可重新指定抽樣條件。')
    const data=readRuns(files)
    if(cmd==='verify'){
      if(!v.id||v.out||v.report||v['require-default'])throw Error('重跑單一場次只需 --id 及分片檔。')
      const prev=data.get(v.id)
      if(!prev)throw Error('查無原始場次。')
      const next=simulate(prev.plan,false)
      if(prev.checksum!==next.checksum)throw Error('操作或統計重跑分歧 · '+prev.id)
      console.log('重跑結果一致 · '+prev.id)
      return
    }
    if(v.id||v.report&&v.out&&resolve(v.report)===resolve(v.out))throw Error('請分開指定合併資料與報表路徑。')
    if(v.report&&existsSync(v.report)||v.out&&existsSync(v.out))throw Error('輸出路徑已存在，請另選檔名。')
    const summary=aggregate([...data.values()],v.suite==='career'?'career':'baseline')
    output(JSON.stringify(summary,null,2)+'\n',v.out)
    if(v.report)output(report(summary),v.report)
    if(v['require-default']&&(summary.coverage.missing.length||summary.coverage.extra.length))
      throw Error('與標準清單不符，缺 '+summary.coverage.missing.length+' 局，另有 '+summary.coverage.extra.length+' 局。')
    return
  }
  if(cmd!=='run'&&cmd!=='plan')throw Error(help)
  if(v.report||v.id||files.length||v['require-default']||cmd==='plan'&&(v.trail||v.resume))
    throw Error('不適用的參數，請看 --help。')
  const queue=plans(v)
  if(cmd==='plan'){
    output(JSON.stringify({count:queue.length,games:queue.map(p=>({id:key(p),...p}))},null,2)+'\n',v.out)
    return
  }
  const done=new Map<string,Run>()
  if(v.resume){
    if(!v.out||!existsSync(v.out))throw Error('續跑需要既有的 --out 分片檔。')
    const ids=new Set(queue.map(key))
    for(const [id,row] of readRuns([v.out])){
      if(!ids.has(id)||!!row.trail!==!!v.trail)throw Error('分片場次或操作保留方式不符 · '+id)
      done.set(id,row)
    }
  }else if(v.out&&existsSync(v.out))throw Error('輸出路徑已存在，請使用 --resume 或新檔名。')
  let opened=!!v.resume
  let separator=v.resume&&v.out&&!readFileSync(v.out,'utf8').endsWith('\n')?'\n':''
  for(const [i,p] of queue.entries()){
    const id=key(p)
    if(done.has(id))continue
    console.error('['+(i+1)+'/'+queue.length+'] '+id)
    let row:Run
    try{row=simulate(p,!!v.trail)}
    catch(e){
      // 單一失敗不可偽裝為完成。保留已完成列，整批回傳失敗，其他種子仍可重現。
      process.exitCode=1
      console.error('場次失敗 '+id,e)
      continue
    }
    const line=JSON.stringify(row)+'\n'
    if(v.out){
      appendFileSync(v.out,separator+line,{flag:opened?'a':'wx'})
      separator=''
      opened=true
    }else process.stdout.write(line)
  }
}
main()
