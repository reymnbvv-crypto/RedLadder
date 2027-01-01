// 1D.8 集中驗收。採固定種子前段，另保留 sample.ts 原有的兩套 200 局清單。
import {readFileSync,realpathSync} from 'node:fs'
import {isAbsolute,relative,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual,parseArgs} from 'node:util'
import {domains,edition,origins} from '../../packages/career/api.ts'
import {parseAction} from '../../packages/career/game.ts'
import {plans} from './sample/plan.ts'
import {hash,key,type Plan} from './sample/policy.ts'
import {fingerprint,readRuns,type Run} from './sample/record.ts'

type Suite='career'|'baseline'
const help=`node tools/career/acceptance1d8.ts plan --suite career|baseline
node tools/career/acceptance1d8.ts check --suite career|baseline 分片.jsonl …
每個起點的完整生涯用種子 1～30，前版配對用 1～10。分片須由當版 sample.ts run --trail 產生。
本工具只核對清單與輸入。逐筆重播及整局狀態比對另用 sample.ts archive、replay。`
const root=fileURLToPath(new URL('../../',import.meta.url))
function local(file:string){
  const path=realpathSync(file),name=relative(root,path)
  if(isAbsolute(name)||name.split(sep)[0]==='..')throw Error('只讀取專案內的驗收檔案。')
  return path
}

// 舊版 digest 包含當時的觀察附註，無法只憑動作字典重算。核對封存原件整體摘要，
// 再以含起點、種子、難度、策略、委託及年限的完整識別碼配對，不載入舊版引擎。
function matchBaseline(queue:Plan[]){
  const file=fileURLToPath(new URL('../../docs/validation/CAREER_1D_BASELINE.json',import.meta.url))
  const source=JSON.parse(readFileSync(local(file),'utf8'))
  if(hash(JSON.stringify(source))!=='336755a0405e2be690630438a3545459f2fbfe42654378846387f0a731bba2e7'||
    source.edition!=='1C.8.6'||source.rows.length!==200)throw Error('1C.8.6 基準原件與封存紀錄不符。')
  const rows=new Map<string,number>()
  for(const r of source.rows){
    if(rows.has(r.id))throw Error('基準場次重複 · '+r.id)
    rows.set(r.id,r.until)
  }
  for(const q of queue){
    if(rows.get(key(q))!==(q.year===1979?0:300)+24*Number(q.years))throw Error('無對應的前版基準 · '+key(q))
  }
}
export function acceptancePlans(suite:Suite){
  const queue=plans({suite,count:suite==='career'?'30':'10'})
  if(suite==='baseline')matchBaseline(queue)
  return queue
}

function checkInputs({id,result,plan,trail}:Run,suite:Suite){
  const {from,until,periods,player,stateDigest}=result
  const end=from+24*Number(plan.years),auto=plan.route==='無玩家'
  if(!trail)throw Error('缺操作紀錄，請用 --trail · '+id)
  if(typeof stateDigest!=='string'||!/^[0-9a-f]{64}$/.test(stateDigest))throw Error('期末狀態摘要格式不符 · '+id)
  if(from!==(plan.year===1979?0:300)||!Number.isSafeInteger(until)||until<=from||until>end||
    periods!==until-from||until<end&&!(typeof player?.died==='string'&&player.died.trim()))
    throw Error('觀察起訖或提前終止原因不符 · '+id)
  if(auto){
    if(player!==null||trail.length)throw Error('自治局不應有玩家或操作 · '+id)
    return
  }
  if(!player||!Number.isSafeInteger(player.id)||!trail.length||trail[0].at!==from)throw Error('缺本人或報到操作 · '+id)
  const orders=plan.orders==='重點親議'?[]:domains
  for(const [i,{at,action}] of trail.entries()){
    const where=id+' · 第 '+(i+1)+' 筆'
    const next=i+1<trail.length?trail[i+1].at:until
    let a
    try{a=parseAction(action)}
    catch(e){throw Error('無效的生涯操作 · '+where,{cause:e})}
    if(i<orders.length?a.type!=='order'||a.area!==orders[i]||a.mode!==plan.orders:a.type==='order')
      throw Error('委託與清單不符 · '+where)
    if(!Number.isSafeInteger(at)||(a.type==='advance'?next<=at||next>at+a.ticks||at+a.ticks>end:next!==at))
      throw Error('操作日期不符 · '+where)
    if(a.type==='advance'&&!!a.watch!==(suite==='career'&&a.ticks>1))
      throw Error('推進方式與驗收組不符 · '+where)
  }
}

export function checkAcceptance(suite:Suite,files:string[]){
  if(!files.length)throw Error('請提供 --trail 分片檔。')
  const queue=acceptancePlans(suite)
  // readRuns 共用同版、規則指紋、場次與操作摘要、筆數、分片內外重複檢查。
  const got=readRuns(files.map(local))
  const expected=new Map(queue.map(q=>[key(q),q]))
  const missing=[...expected.keys()].filter(id=>!got.has(id))
  const extra=[...got.keys()].filter(id=>!expected.has(id))
  if(missing.length||extra.length)
    throw Error('應有 '+expected.size+' 局，缺 '+missing.length+' 局，另有 '+extra.length+' 局 · '+[...missing,...extra].join('、'))
  let actions=0,autonomous=0
  for(const [id,row] of got){
    if(!isDeepStrictEqual(row.plan,expected.get(id)))throw Error('場次設定不符 · '+id)
    checkInputs(row,suite)
    actions+=row.result.actions
    if(row.plan.route==='無玩家')autonomous++
  }
  return {edition,engine:fingerprint(),suite,expected:expected.size,matched:got.size,
    byYear:origins.map(year=>({year,count:queue.filter(q=>q.year===year).length})),
    players:got.size-autonomous,autonomous,actions,...(suite==='baseline'&&{paired:got.size})}
}

export function acceptance(args:string[]){
  const {values,positionals:[cmd,...files]}=parseArgs({args,allowPositionals:true,
    options:{suite:{type:'string',multiple:true},help:{type:'boolean'}}})
  if(values.help)return help
  const [suite,...more]=values.suite??[]
  if(more.length||suite!=='career'&&suite!=='baseline')throw Error('請指定一個 --suite career 或 --suite baseline。')
  if(cmd==='check')return JSON.stringify(checkAcceptance(suite,files),null,2)
  if(cmd!=='plan'||files.length)throw Error(help)
  const queue=acceptancePlans(suite)
  return JSON.stringify({count:queue.length,games:queue.map(p=>({id:key(p),...p}))},null,2)
}
if(import.meta.main){
  try{console.log(acceptance(process.argv.slice(2)))}
  catch(e){console.error(e instanceof Error?e.message:String(e));process.exitCode=1}
}
