// 僅本機執行。npm run build 後先 seal，run 指定編號，archive 只收齊全的兩年代樣本。
// 每局自報到起使用前台解析器及正式世界，指令簿可續接。check 離線核對全冊，不開新局。
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {edition,type Action} from '../../packages/career/api.ts'
import {parseAction,parseSetup,step,summary} from '../../packages/career/game.ts'
import {rules} from '../../packages/career/service.ts'
import {home,me} from '../../packages/career/society.ts'
import {maxActions} from '../../packages/career/storage/codec.ts'
import {age,date} from '../../packages/career/time.ts'
import {published} from './heavy-fixture.ts'
import {caseRecorder} from './sample/cases1f.ts'
import {familyRecorder} from './sample/family1f.ts'
import {fingerprint} from './sample/record.ts'
import {digest} from './sample/record1e.ts'
import {plans,strategy,terminal,type Sample} from './sample/strategy1f.ts'

const dir='.local/1f/',schema='career-1f-1',seal=dir+'roster.json',patch=dir+'correction.json'
type Move=[number,Action]
const path=(id:string,kind:string)=>dir+id+'.'+kind+'.json'
const read=<T>(file:string):T=>JSON.parse(readFileSync(file,'utf8'))
function write(file:string,value:unknown){
  const tmp=file+'.'+process.pid+'.tmp'
  writeFileSync(tmp,JSON.stringify(value)+'\n')
  renameSync(tmp,file)
}
function build(){
  assert.equal(edition,'1F.8')
  const {bundle,build}=published(),config=rules(bundle)
  const roster={schema,version:config.version,world:digest(config.world),worker:build.workerHash,
    engine:fingerprint(),plans:plans.map(p=>({...p,setup:parseSetup(p.setup)}))}
  return {config,roster}
}
type Roster=ReturnType<typeof build>['roster']
// 只准集中一次修訂，保留初版及修正後的建置識別。世界、起點、方法及已走的每一步均須相同。
function seals(){
  const roster=read<Roster>(seal)
  const corrected=existsSync(patch)?read<Roster>(patch):undefined
  if(corrected)assert.deepEqual(corrected,{...roster,worker:corrected.worker,engine:corrected.engine})
  return {roster,corrected}
}
type Journal={id:string;seal:string;moves:Move[];commands:string}
function run(sample:Sample){
  const {id}=sample,log=path(id,'journal'),result=path(id,'result'),lock=path(id,'pid')
  assert(!existsSync(result),'該局已完成，不重抽')
  const {config,roster}=build()
  const original=seals()
  assert.deepEqual(original.corrected??original.roster,roster,'樣本、工具或版本曾變動，請先核對封存資料')
  const stamp=digest(roster),prior=existsSync(log)?read<Journal>(log):undefined,moves=prior?.moves??[]
  if(prior){
    assert(prior.seal===stamp||prior.seal===digest(original.roster))
    assert.deepEqual(prior,{id,seal:prior.seal,moves,commands:digest(moves)})
  }
  if(existsSync(lock)){
    const pid=read<number>(lock)
    try{process.kill(pid,0);throw Error('該局尚在執行')}
    catch(e){if((e as NodeJS.ErrnoException).code!=='ESRCH')throw e}
    unlinkSync(lock)
  }
  writeFileSync(lock,String(process.pid),{flag:'wx'})
  const save=():Journal=>({id,seal:stamp,moves,commands:digest(moves)})
  const events=path(id,'events')
  let i=0,at=-1,proposed:Action|undefined
  function trace(info:unknown){write(events,[...existsSync(events)?read<unknown[]>(events):[],info])}
  try{
    if(prior)trace({resumed:moves.length,from:prior.seal,to:stamp,commands:prior.commands})
    else write(log,save())
    const g=config.start(parseSetup(sample.setup)),next=strategy(sample)
    const family=familyRecorder(g),cases=caseRecorder(g),p=me(g)
    let n=0
    while(!terminal(g,sample)){
      if(at!==g.w.t){at=g.w.t;n=0}
      assert(++n<=300&&at-g.joined<140*24&&i<maxActions,'指令或生涯安全上限')
      proposed=parseAction(next(g))
      const command:Move=[at,proposed],resume=i<moves.length
      if(resume)assert.deepEqual(command,moves[i],'續接前的指令不符 '+i)
      config.preflight(g,proposed)
      step(g,structuredClone(proposed))
      if(!resume)moves.push(command)
      i++
      proposed=undefined
      family.observe()
      cases.observe()
      if(resume&&i===moves.length){
        const f=home(g),last=f.monthly.at(-1)
        trace({confirmed:i,at:g.w.t,latestTerm:p.terms.at(-1)?.from,months:f.monthly.length,living:f.living?.length,
          last:last?.slice(0,5),yearToDate:[f.income,f.out],balance:[f.cash,f.debt,f.unpaid??0]})
      }
      if(!resume&&i%64===0)write(log,save())
      if(Math.floor(g.w.t/120)>Math.floor(at/120))console.error(id,i,date(g.w.t),summary(g).post)
    }
    assert.equal(i,moves.length)
    assert(p.death||p.departure)
    const outcome={player:p.id,from:g.joined,until:g.w.t,age:age(p.birth,g.w.t),summary:summary(g),
      terms:p.terms.map(q=>({from:q.from,until:q.to,grade:g.w.seats[q.seat].grade,reason:q.reason})),
      departure:p.departure,death:p.death,family:family.finish(),cases:cases.finish(),state:digest(g)}
    const row={...save(),outcome}
    write(result,row)
    return {id,actions:i,age:outcome.age,until:g.w.t,reason:p.departure?.reason,death:!!p.death,issues:outcome.family.issues}
  }catch(e){
    write(log,save())
    trace({i,at,proposed,error:String(e)})
    throw e
  }finally{unlinkSync(lock)}
}
type Budget=ReturnType<ReturnType<typeof familyRecorder>['finish']>
type Outcome={state:string;family:Budget;cases:ReturnType<ReturnType<typeof caseRecorder>['finish']>}
type Audit={state:string;commands:string;seal:string;family:Budget}
// 析產等非經常收付須對原局重新分帳。只吃已完成的指令，逐期與終局都須相符，保留首次統計。
function audit(sample:Sample){
  const {id}=sample,row=read<Journal&{outcome:Outcome}>(path(id,'result'))
  assert(row.id===id&&row.commands===digest(row.moves)&&row.outcome.family.issues.length)
  const {config,roster}=build()
  assert.deepEqual(seals().corrected,roster)
  const g=config.start(parseSetup(sample.setup)),recorder=familyRecorder(g)
  for(const [t,action] of row.moves){
    assert.equal(g.w.t,t)
    const a=parseAction(action)
    config.preflight(g,a)
    step(g,a)
    recorder.observe()
  }
  const state=digest(g),family=recorder.finish()
  assert.equal(state,row.outcome.state)
  assert.deepEqual(family.issues,[])
  write(path(id,'audit'),{state,commands:row.commands,seal:digest(roster),family})
  return {id,state,excluded:row.outcome.family.regular.expenses-family.regular.expenses}
}
type Packed={id:string;seal:string;commands:string;tape:[number,number][];outcome:Outcome;events:unknown[]}
type Book={roster:Roster;corrected?:Roster;actions:Action[];rows:Packed[];checksum:string}
function archive(){
  const {roster,corrected}=seals()
  assert.deepEqual(corrected??roster,build().roster)
  const actions:Action[]=[],indexes=new Map<string,number>()
  const rows=plans.map(({id}):Packed=>{
    const row=read<Journal&{outcome:Outcome}>(path(id,'result')),events=path(id,'events')
    assert(row.outcome&&row.id===id&&row.commands===digest(row.moves)
      &&(row.seal===digest(roster)||corrected&&row.seal===digest(corrected)))
    const tape=row.moves.map(([t,a]):[number,number]=>{
      const key=JSON.stringify(a)
      if(!indexes.has(key)){indexes.set(key,actions.length);actions.push(a)}
      return [t,indexes.get(key)!]
    })
    const history=existsSync(events)?read<unknown[]>(events):[]
    if(row.outcome.family.issues.length){
      const audited=read<Audit>(path(id,'audit'))
      assert(corrected&&audited.seal===digest(corrected)&&audited.state===row.outcome.state&&audited.commands===row.commands)
      assert.deepEqual(audited.family.issues,[])
      history.push({audit:audited.seal,state:audited.state,initial:row.outcome.family})
      row.outcome.family=audited.family
    }
    return {id,seal:row.seal,commands:row.commands,tape,outcome:row.outcome,events:history}
  })
  const content={roster,corrected,actions,rows}
  const file=dir+'CAREER_1F.json'
  write(file,{...content,checksum:digest(content)})
  return check(file)
}
function check(file:string,replay?:string){
  const {checksum,...content}=read<Book>(file)
  assert.equal(checksum,digest(content))
  assert.equal(content.roster.schema,schema)
  assert.deepEqual(content.roster.plans,plans.map(p=>({...p,setup:parseSetup(p.setup)})))
  const release=content.corrected??content.roster
  assert.deepEqual(release,{...content.roster,worker:release.worker,engine:release.engine})
  assert.deepEqual(content.rows.map(r=>r.id),plans.map(p=>p.id))
  if(replay)assert(plans.some(p=>p.id===replay))
  let count=0
  for(const row of content.rows){
    const moves=row.tape.map(([t,i]):Move=>[t,parseAction(content.actions[i])])
    assert.equal(digest(moves),row.commands)
    const {family,cases}=row.outcome
    assert.deepEqual(family.issues,[])
    for(const key of Object.keys(family.regular) as (keyof Budget['regular'])[]){
      assert.equal(family.regular[key],Object.values(family.annual).reduce((n,a)=>n+a[key],0),row.id+' '+key)
    }
    assert.equal(family.regular.income-family.regular.expenses,family.regular.savings)
    assert.equal(cases.cents,cases.deals.reduce((n,d)=>n+(d.receipt?.paid??0),0))
    assert(row.seal===digest(content.roster)||row.seal===digest(release))
    for(const item of row.events){
      const event=item as {resumed?:number;commands?:string;audit?:string;state?:string}
      if(event.resumed!==undefined)assert.equal(digest(moves.slice(0,event.resumed)),event.commands)
      if(event.audit)assert(event.audit===digest(release)&&event.state===row.outcome.state)
    }
    count+=moves.length
    if(row.id!==replay)continue
    const {roster,config}=build()
    assert.equal(content.roster.world,roster.world)
    assert.equal(release.worker,roster.worker)
    const sample=plans.find(s=>s.id===row.id)!
    const g=config.start(parseSetup(sample.setup))
    for(const [t,a] of moves){
      assert.equal(g.w.t,t)
      config.preflight(g,a)
      step(g,a)
    }
    assert(terminal(g,sample))
    assert.equal(digest(g),row.outcome.state)
  }
  return {checksum,rows:content.rows.length,count,replay}
}

function main(){
  const [cmd,id,file]=process.argv.slice(2)
  if(cmd==='check')return check(id??'docs/validation/CAREER_1F.json')
  if(process.env.CI)throw Error('生涯樣本只在本機操作')
  mkdirSync(dir,{recursive:true})
  if(cmd==='seal'){
    const {roster}=build()
    if(existsSync(seal))assert.deepEqual(read(seal),roster)
    else write(seal,roster)
    return {roster:digest(roster),plans:plans.map(s=>[s.id,s.name,s.setup.seed,s.setup.difficulty,s.lifetime])}
  }
  if(cmd==='amend'){
    const {roster}=build(),before=read<Roster>(seal)
    assert.deepEqual(roster,{...before,worker:roster.worker,engine:roster.engine})
    assert.notEqual(digest(roster),digest(before))
    if(existsSync(patch))assert.deepEqual(roster,read(patch))
    else write(patch,roster)
    return {from:digest(before),to:digest(roster)}
  }
  if(cmd==='archive')return archive()
  const sample=plans.find(s=>s.id===id)
  assert(sample,'請指定原編號，例如 run 1979-1')
  if(cmd==='run')return run(sample)
  if(cmd==='audit')return audit(sample)
  if(cmd==='replay')return check(file??'docs/validation/CAREER_1F.json',id)
  throw Error('僅接受 seal、amend、run、audit、archive、check 及 replay')
}
console.log(JSON.stringify(main()))
