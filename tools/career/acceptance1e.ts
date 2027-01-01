// 在專案根目錄先 npm run build，再 node tools/career/acceptance1e.ts plan。
// run 1979-1 只啟動指定的一局，重複呼叫續接中斷。verify 查正式存讀，replay 核對完整終局。
// 不掛入 CI。命令、失敗與核對紀錄先留 .local/1e，archive 後才取 CAREER_1E.json 封存。
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {edition,type Action} from '../../packages/career/api.ts'
import {biography} from '../../packages/career/biography.ts'
import {parseSetup} from '../../packages/career/game.ts'
import {rules} from '../../packages/career/service.ts'
import {me} from '../../packages/career/society.ts'
import {maxActions} from '../../packages/career/storage/codec.ts'
import {date} from '../../packages/career/time.ts'
import {published} from './heavy-fixture.ts'
import {fingerprint} from './sample/record.ts'
import {digest,recorder} from './sample/record1e.ts'
import {plans,strategy} from './sample/strategy1e.ts'
import {verify,type Move,type Recording} from './sample/verify1e.ts'

const dir='.local/1e/',schema='career-1e-1'
type Sample=typeof plans[number]
type Journal=Omit<Recording,'outcome'>
const path=(id:string,suffix:string)=>dir+id+'.'+suffix+'.json'
function read<T>(file:string):T{return JSON.parse(readFileSync(file,'utf8'))}
function load<T>(id:string,suffix:string){const f=path(id,suffix);return existsSync(f)?read<T>(f):undefined}
function save(file:string,row:unknown){
  const temp=file+'.'+process.pid+'.tmp'
  writeFileSync(temp,JSON.stringify(row)+'\n')
  renameSync(temp,file)
}
function brief(r:Recording){
  const o=r.outcome
  return {id:r.id,actions:r.moves.length,until:o.summary.date,age:o.age,highest:Math.max(...o.terms.map(t=>t.grade)),
    promotion:o.promotion,lateral:o.lateral,central:o.central?.length??0,secretary:o.secretary,death:o.death,
    state:o.stateDigest}
}
function trace(id:string,note:unknown){
  const file=path(id,'log')
  save(file,[...load<unknown[]>(id,'log')??[],note])
}
function lock(id:string){
  const file=path(id,'pid')
  const pid=load<number>(id,'pid')
  if(pid){
    try{process.kill(pid,0);throw Error(id+' 尚在執行，請勿重複啟動。')}
    catch(e){if((e as NodeJS.ErrnoException).code!=='ESRCH')throw e}
    trace(id,{interrupted:pid})
    unlinkSync(file)
  }
  writeFileSync(file,String(process.pid),{flag:'wx'})
  return ()=>unlinkSync(file)
}

function build(){
  assert.equal(edition,'1E.6','只在 1E.6 正式抽樣')
  const {bundle,build}=published(),config=rules(bundle)
  return {config,worker:build.careerWorker,identity:{version:config.version,world:digest(config.world),
    worker:build.workerHash,engine:fingerprint()}}
}
function run(sample:Sample){
  const {id}=sample,done=load<Recording>(id,'result')
  if(done)return brief(done)
  const {config,identity}=build(),setup=config.parseSetup(sample.setup)
  const initial={id,setup,...identity},prior=load<Journal>(id,'journal')
  const moves=prior?.moves??[]
  if(prior){
    assert.deepEqual(prior,{...initial,moves,commands:digest(moves)},'指令已損壞或中斷後版本有變，請先核對原始紀錄。')
    trace(id,{resume:moves.length})
  }
  function checkpoint(){save(path(id,'journal'),{...initial,moves,commands:digest(moves)})}
  const g=config.start(structuredClone(setup)),record=recorder(g),next=strategy(sample.plan)
  let index=0,last=g.w.t,n=0,proposed:Action|undefined
  if(!prior)checkpoint()
  try{
    while(!g.ended){
      const t=g.w.t
      if(t!==last){last=t;n=0}
      if(++n>300||t-g.joined>=140*24||index>=maxActions)throw Error('超過指令或生涯安全上限')
      proposed=config.parseAction(next(g))
      const command:Move=[t,proposed]
      const resumed=index<moves.length
      if(resumed)assert.deepEqual(command,moves[index],'中斷前後指令不符，第 '+index+' 筆')
      config.preflight(g,proposed)
      record.execute(structuredClone(proposed),index++)
      if(!resumed)moves.push(command)
      proposed=undefined
      if(!resumed&&(index%24===0||g.ended))checkpoint()
      if(t!==g.w.t&&Math.floor(t/120)!==Math.floor(g.w.t/120))
        console.error(id,index,date(g.w.t),config.summary(g).post,me(g).grade,'級',me(g).merit,'實績')
    }
    assert.equal(index,moves.length)
    const row={...initial,moves,commands:digest(moves),outcome:record.finish()}
    save(path(id,'result'),row)
    return brief(row)
  }catch(e){
    checkpoint()
    trace(id,{index,at:g.w.t,proposed,error:String(e)})
    throw e
  }
}

function archive(){
  const dict:Action[]=[],codes=new Map<string,number>()
  const rows=plans.map(({id})=>{
    const done=load<Recording>(id,'result'),journal=done??load<Journal>(id,'journal')
    const log=load<unknown[]>(id,'log')
    if(!journal)return {id,log}
    const {moves,...metadata}=journal
    assert.equal(digest(moves),metadata.commands)
    const tape=moves.map(([t,a])=>{
      const key=JSON.stringify(a)
      if(!codes.has(key)){codes.set(key,dict.length);dict.push(a)}
      return [t,codes.get(key)!] as const
    })
    return {...metadata,tape,log,verify:load(id,'verify'),replay:load(id,'replay')}
  })
  const data={schema,dict,rows}
  save(dir+'CAREER_1E.json',{...data,digest:digest(data)})
  return {file:dir+'CAREER_1E.json',done:rows.filter(r=>'outcome' in r).length,digest:digest(data)}
}
function archived(id:string,file:string):Recording{
  type Row=Omit<Recording,'moves'>&{tape:[number,number][]}
  const {digest:checksum,...data}=read<{schema:string;dict:Action[];rows:Row[];digest:string}>(file)
  assert.equal(data.schema,schema)
  assert.equal(digest(data),checksum,'封存檔檢核失敗')
  const r=data.rows.find(q=>q.id===id)
  assert(r?.outcome,'封存檔中缺少本局結果')
  return {...r,moves:r.tape.map(([t,i])=>[t,data.dict[i]])}
}
async function compare(sample:Sample,command:'replay'|'verify',archive?:string){
  const {id}=sample,row=archive?archived(id,archive):load<Recording>(id,'result')
  assert(row,'尚未完成 '+id)
  const {config,identity,worker}=build()
  assert.equal(row.id,id)
  assert.deepEqual(config.parseSetup(sample.setup),row.setup)
  assert.equal(row.version,identity.version)
  assert.equal(row.world,identity.world)
  assert.equal(row.worker,identity.worker,'正式 Worker 有變，請核對同版建置')
  assert.equal(digest(row.moves),row.commands)
  if(command==='verify')return verify(row,worker,4310+plans.indexOf(sample))
  const g=config.start(structuredClone(row.setup))
  for(const [t,a] of row.moves){
    assert.equal(g.w.t,t)
    config.step(g,config.parseAction(a))
  }
  assert(g.ended&&me(g).death)
  const state=digest(g),life=digest(biography(g))
  assert.equal(state,row.outcome.stateDigest,'終局世界不符')
  assert.equal(life,row.outcome.biography,'傳記不符')
  return {commands:row.commands,state,biography:life,summary:config.summary(g),actions:row.moves.length}
}
async function main(){
  const [command='plan',id,file,...extra]=process.argv.slice(2)
  assert(!extra.length)
  if(command==='plan')return plans.map(({id,setup})=>({id,...parseSetup(setup)}))
  if(command==='status')return plans.map(({id})=>{
    const done=load<Recording>(id,'result')
    const q=!done&&load<Journal>(id,'journal')
    return done?{...brief(done),verified:!!load(id,'verify'),replayed:!!load(id,'replay')}:
      {id,actions:q&&q.moves.length,at:q&&q.moves.at(-1)?.[0],log:load(id,'log')}
  })
  if(process.env.CI)throw Error('完整生涯驗收僅供本機手動執行。')
  mkdirSync(dir,{recursive:true})
  if(command==='archive')return archive()
  const sample=plans.find(q=>q.id===id)
  assert(sample,'請用 plan 查看固定編號，例如 run 1979-1')
  const release=lock(id)
  try{
    if(command==='run'&&!file)return run(sample)
    if(command==='replay'||command==='verify'){
      const result=await compare(sample,command,file)
      if(!file)save(path(id,command),result)
      return result
    }
    throw Error('請使用 plan、status、run ID、verify ID、replay ID 或 archive。')
  }finally{release()}
}
console.log(JSON.stringify(await main(),null,2))
