// 從設定及操作重跑平穩年超過兩次涉案必停的場次。只讀本機抽樣，不載入玩家存檔。
// node tools/career/quiet-years.ts career1.jsonl career2.jsonl career3.jsonl
import assert from 'node:assert/strict'
import {config} from './sample/policy.ts'
import {baseline,measure} from './sample/metrics.ts'
import {pack,readRuns} from './sample/record.ts'
import {pending,start,step} from '../../packages/career/game.ts'
import {originConductAt} from '../../packages/career/evidence.ts'

const runs=readRuns(process.argv.slice(2))
if(!runs.size)throw Error('請提供用 --trail 產生的生涯抽樣分片。')
const reports=[]
const repeated=[]
let total=0
for(const [id,{plan,result,trail,checksum}] of runs){
  if(!result.player)continue
  const quiet=result.player.crew.years.filter(y=>y.periods===24&&y.inOffice===24&&!y.investigator&&!y.risk)
  total+=quiet.length
  const windows=quiet.filter(y=>y.caseStops>2)
  if(!windows.length)continue
  if(!trail)throw Error(id+' 缺逐步指令，須以 --trail 重跑。')
  const g=start(config(plan)),from=g.w.t,prior=baseline(g)
  const observed=new Map<string,number>()
  const years=windows.map(y=>({since:y.since,expected:y.caseStops,choices:[] as {
    at:number;file:string;conduct:number;title:string;answer:string;rights:string[];detail:string[]
  }[]}))
  for(const {at,prompt,action,file} of trail){
    assert.equal(g.w.t,at,id+' 推進日期不一致')
    if(action.type==='choose'){
      const p=pending(g)
      assert(p&&p.kind===prompt,id+' 本期待辦不符')
      const selected=p.options.find(o=>o.id===action.id&&!o.disabled)
      assert(selected,id+' 本期答覆不可用')
      const current=years.find(y=>at>=y.since&&at<y.since+24)
      if(current&&(prompt==='紀律'||prompt==='辦案')){
        assert(file&&g.cases.files[file],id+' 待辦無對應案件')
        const c=g.cases.files[file]
        const matters=c.origins.filter(o=>o.subject===result.player!.id)
        const conduct=Math.min(...(matters.length?matters:c.origins).map(o=>originConductAt(g,o)))
        assert(Number.isSafeInteger(conduct)&&conduct<=at,id+' 事項日期待核')
        const rights=p.facts.filter(f=>f.label.startsWith('救濟 ')).map(f=>f.label+' · '+f.value)
        // 不把兩次「提出所有可用救濟」視為同一權利。逐一核對卷、輪次、項次、機關及期限。
        for(const line of rights){
          const round=action.id.match(/-r(\d+)-/)?.[1]
          assert(round,id+' 救濟待辦缺輪次')
          const key=JSON.stringify([file,round,line])
          if(observed.has(key))repeated.push({id,file,round,line,first:observed.get(key),again:at})
          observed.set(key,at)
        }
        current.choices.push({at,file,conduct,title:p.title,answer:selected.title,rights,
          detail:p.facts.filter(f=>!f.label.startsWith('救濟 ')).map(f=>f.label+' · '+f.value)})
      }
    }
    step(g,action)
  }
  assert.equal(pack(plan,measure(plan,g,from,prior,trail)).checksum,checksum,id+' 重播結果不同')
  for(const row of years)assert.equal(new Set(row.choices.map(c=>c.at)).size,row.expected,id+' 停點數不符')
  reports.push({id,years})
  console.error(id+' · '+windows.length+' 年通過')
}
console.log(JSON.stringify({games:runs.size,quiet:total,replayed:reports.length,
  overTwo:reports.reduce((n,r)=>n+r.years.length,0),repeated,reports},null,2))
if(repeated.length)process.exitCode=1
