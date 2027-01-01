import {readdirSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {edition,type Action} from '../../../packages/career/api.ts'
import {parseAction,step} from '../../../packages/career/game.ts'
import type {Game} from '../../../packages/career/life.ts'
import {societyStep} from '../../../packages/career/society.ts'
import {key,hash,world,type Move,type Plan} from './policy.ts'
import {plans} from './plan.ts'
import {compare,type Result} from './metrics.ts'

export type Entry={id:string;plan:Plan;result:Result;trail?:Move[]}
export type Run=Entry&{edition:string;schema:string;engine:string;checksum:string}
const schema='career-sample-1'

let engineId:string|undefined
export function fingerprint(){
  if(engineId)return engineId
  const root=fileURLToPath(new URL('../../../',import.meta.url))
  const paths=['tools/career/sample.ts']
  for(const dir of ['packages','data/scenarios','tools/career/sample']){
    for(const file of readdirSync(join(root,dir),{recursive:true,encoding:'utf8'}))if(/\.(ts|json)$/.test(file))
      paths.push((dir+'/'+file).replaceAll('\\','/'))
  }
  engineId=hash(paths.sort().map(f=>f+' '+hash(readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n'))).join('\n'))
  return engineId
}
export function pack(plan:Plan,result:Result,trail?:Move[]):Run{
  const meta={schema,edition,engine:fingerprint(),plan,id:key(plan),result}
  return {...meta,...(trail?{trail}:{}),checksum:hash(JSON.stringify(meta))}
}
export function readRuns(paths:string[]){
  const ids=new Map<string,Run>()
  for(const path of paths){
    const lines=readFileSync(path,'utf8').trimEnd().split('\n')
    for(const [index,line] of lines.entries()){
      const where=path+' 第 '+(index+1)+' 行'
      let row:Run
      try{row=JSON.parse(line) as Run}
      catch{throw Error(where+' 不是完整 JSON，請核對分片。')}
      if(!row||row.engine!==fingerprint()||row.schema!==schema||row.edition!==edition)
        throw Error(where+' 與本機驗收工具或規則版本不同。')
      if(!row.plan||!row.result||row.id!==key(row.plan)||pack(row.plan,row.result).checksum!==row.checksum||
        row.trail!==undefined&&(!Array.isArray(row.trail)||hash(JSON.stringify(row.trail))!==row.result.actionDigest||row.trail.length!==row.result.actions))
        throw Error(where+' 場次、操作或結果摘要不符。')
      if(ids.has(row.id))throw Error('重複場次不可合併 · '+row.id)
      ids.set(row.id,row)
    }
  }
  return ids
}

// 原場次 checksum 及 actionDigest 可與合併清冊對讀。digest 只含操作前半月與實際輸入，
// 不含當期觀察、候選資格、題目等統計附註，無須重跑策略即可從字典獨立核對。
const inputSchema='career-inputs-1'
type Recording=Pick<Run,'id'|'plan'|'checksum'>&Pick<Result,'from'|'until'|'actionDigest'|'stateDigest'>&{
  moves:[number,number][];digest:string
}
function check(row:Recording,dict:Action[]){
  const {plan,id,from,until,moves}=row
  const [year,seed,difficulty,route,orders,years]=id.split('/')
  const expected=plans({year,seed,difficulty,route,orders:orders==='自治'?undefined:orders,years})[0]
  if(!isDeepStrictEqual(plan,expected)||id!==key(plan))throw Error('場次設定不符 · '+id)
  const end=from+24*(plan.years==='餘生'?140:plan.years),auto=plan.route==='無玩家'
  if(from!==(plan.year===1979?0:300)||!Number.isSafeInteger(until)||until<from||until>end||
    !Array.isArray(moves)||(auto?moves.length!==0||until!==end:!moves.length))
    throw Error('場次起訖或操作數不符 · '+id)
  let previous=from
  const inputs=moves.map((move,i)=>{
    if(!Array.isArray(move)||move.length!==2)throw Error('操作格式不符 · '+id)
    const [at,index]=move
    if(!Number.isSafeInteger(at)||at<previous||at>until||!Number.isSafeInteger(index)||!dict[index])
      throw Error('第 '+(i+1)+' 筆操作日期或字典索引不符 · '+id)
    previous=at
    return [at,dict[index]]
  })
  if(row.digest!==hash(JSON.stringify(inputs))||![row.stateDigest,row.actionDigest,row.checksum].every(h=>/^[0-9a-f]{64}$/.test(h)))
    throw Error('操作或結果摘要不符 · '+id)
}
export function archive(paths:string[]){
  const dict:Action[]=[],indices=new Map<string,number>(),rows:Recording[]=[]
  for(const {id,plan,result,checksum,trail} of [...readRuns(paths).values()].sort((a,b)=>compare(a.id,b.id))){
    if(!trail)throw Error('缺操作軌跡，請用 --trail 產生分片 · '+id)
    const {from,until,actionDigest,stateDigest}=result
    if(result.periods!==until-from||(result.player===null)!==(plan.route==='無玩家'))throw Error('場次統計不符 · '+id)
    const moves=trail.map(({at,action}):[number,number]=>{
      const token=JSON.stringify(action)
      let index=indices.get(token)
      if(index===undefined){
        index=dict.length
        dict.push(parseAction(action))
        indices.set(token,index)
      }
      return [at,index]
    })
    const digest=hash(JSON.stringify(trail.map(({at,action})=>[at,action])))
    const row={id,plan,from,until,checksum,actionDigest,stateDigest,digest,moves}
    check(row,dict)
    rows.push(row)
  }
  if(!rows.length)throw Error('沒有可封存的場次。')
  const data={schema:inputSchema,edition,engine:fingerprint(),dict,rows}
  return {...data,checksum:hash(JSON.stringify(data))}
}
export function replay(file:ReturnType<typeof archive>,id:string){
  if(!file||file.schema!==inputSchema||file.edition!==edition||file.engine!==fingerprint())
    throw Error('封存檔與本機驗收工具或規則版本不同。')
  const {checksum,...data}=file
  if(!Array.isArray(file.dict)||!Array.isArray(file.rows)||checksum!==hash(JSON.stringify(data)))
    throw Error('封存檔摘要不符。')
  const seen=new Set<string>()
  for(const row of file.rows){
    if(seen.has(row.id))throw Error('重複場次 · '+row.id)
    seen.add(row.id)
    check(row,file.dict)
  }
  const row=file.rows.find(r=>r.id===id)
  if(!row)throw Error('查無原始場次。')
  const s=world(row.plan)
  if(s.w.t!==row.from)throw Error('報到日期不符 · '+id)
  if(row.plan.route==='無玩家'){
    while(s.w.t<row.until)societyStep(s,s.w.t+1)
  }else for(const [i,[at,index]] of row.moves.entries()){
    const where=id+' · 第 '+(i+1)+' 筆操作'
    if(s.w.t!==at)throw Error(where+' 日期分歧，應為第 '+at+' 期，實際第 '+s.w.t+' 期。')
    try{step(s as Game,parseAction(file.dict[index]))}
    catch(e){throw Error(where+' · 第 '+at+' 期無法執行。',{cause:e})}
  }
  if(s.w.t!==row.until||row.stateDigest!==hash(JSON.stringify(s)))throw Error('重播期末或整局狀態分歧 · '+id)
  return row
}
