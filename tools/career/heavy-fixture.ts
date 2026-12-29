// 本機驗收專用。用正式規則建立人物和合成衝擊，從點擊前的固定進度產生參考操作及時點。
// 這份初始快照只供全新測試環境，未將合成衝擊加入可匯入的玩家指令。
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {defaults,edition,type Action,type Setup} from '../../packages/career/api.ts'
import {record,officer,unit} from '../../packages/career/events.ts'
import {contractor,transferBatch,type Transfer} from '../../packages/career/finance.ts'
import {parseAction,pending,step,summary} from '../../packages/career/game.ts'
import type {Game} from '../../packages/career/life.ts'
import {holder,leave,province,reconcileActing,regions} from '../../packages/career/officials.ts'
import {rules} from '../../packages/career/service.ts'
import {encode,type Block} from '../../packages/career/storage/codec.ts'
import {makeRecord,type Journal,type RecordPair} from '../../packages/career/storage/library.ts'
import {date} from '../../packages/career/time.ts'
import {display} from '../../packages/career/view.ts'
import type {Bundle,Release} from '../../packages/runtime/world.ts'

export type Kind='turnover'|'cases'
export type Period=1991|2021
type Command=Extract<Action,{type:'advance'}|{type:'choose'}>
export type Plan={
  action:Command;index:number;button:string;before:string;after:string;nextDecision:string|null;ended:boolean
  phase:string;counts:Record<string,number>
}
export type Fixture={
  kind:Kind;year:Period;setup:Setup;records:RecordPair;blocks:Block[]
  startHash:string;viewHash:string;plan:Plan[];planHash:string;affected:number;regions:number
  crossProvince:number;initialCases:number;initialSeats:number;initialPeople:number;finalHash:string
}
const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex')
export const fingerprint=(v:unknown)=>hash(JSON.stringify(v))

// 只讀現有發布產物。測試工具既不重建頁面，也不把驗收入口編進正式站。
export function published(){
  const version=JSON.parse(readFileSync('dist/version.json','utf8')) as {
    career:string;careerWorker:string;commit:string;version:string;world:string
  }
  const raw=readFileSync('dist/archive/manifest.json','utf8')
  const manifest:Release=JSON.parse(raw)
  const html=readFileSync('dist/index.html','utf8')
  assert.equal(edition,version.career,'工具與生涯版本不同，請先建置同版正式站')
  assert.equal(manifest.data,version.version)
  assert.equal(manifest.revision,version.world)
  assert.equal(fingerprint(manifest.files).slice(0,16),version.world)
  assert(html.includes('name="shitu-build" content="'+version.commit+'"'))
  assert(/^assets\/careerWorker-[\w-]+\.js$/.test(version.careerWorker))
  const worker=readFileSync('dist/'+version.careerWorker)
  assert(worker.includes(edition),'缺少同版生涯 Worker')
  function read(name:'world'|'data'){
    const body=readFileSync('dist/archive/'+name+'.json')
    assert.equal(body.byteLength,manifest.files[name].bytes)
    assert.equal(hash(body),manifest.files[name].sha256)
    return JSON.parse(body.toString('utf8'))
  }
  const bundle:Bundle={archive:read('data'),world:read('world'),manifest}
  return {bundle,build:{...version,workerHash:hash(worker),pageHash:hash(html),manifestHash:hash(raw),
    partitions:manifest.partitions?.length??0,counts:manifest.counts}}
}
const batch='合成專項審計'
const caseSize=200
function eligible(g:Game,grade:number){
  const w=g.w
  const reserved=new Set(w.pending.flatMap(id=>w.seats[id].opening?.contest?.candidates.map(a=>a.id)??[]))
  return regions.map(place=>w.seats.filter(s=>{
    if(s.place!==place.id||s.grade<grade||s.person===null||s.person===w.player||s.person===w.spouse||
        g.inspectionCareer?.active[s.person]||reserved.has(s.person))return false
    const p=holder(w,s,false)
    return p&&!p.assignment&&p.retire>w.t+2&&g.families[p.id]&&p.terms.at(-1)!.from<w.t
  }).sort((a,b)=>grade?Number(b.chief)-Number(a.chief)||b.grade-a.grade||a.id-b.id:a.grade-b.grade||a.id-b.id))
}
function turnover(g:Game){
  const w=g.w
  // 各地同日交卸至多三席，先取主官。保留屆次、任期與後續提名條件；不給定接班者。
  const seats=eligible(g,2).flatMap(group=>group.slice(0,3))
  assert(seats.length>=regions.length,'不夠同日交接的在任席位')
  for(const seat of seats){
    const p=w.people[seat.person!]
    leave(w,p)
    p.resigned=w.t
    p.departure={at:w.t,reason:'辭職'}
    w.totals.resigned=(w.totals.resigned??0)+1
    w.departures[p.retire]=(w.departures[p.retire]??[]).filter(id=>id!==p.id)
  }
  reconcileActing(w)
  return {seats:seats.map(s=>s.id),affected:seats.length,regions:new Set(seats.map(s=>s.place)).size,crossProvince:0}
}
function audit(g:Game){
  // 與 case-stress 相同的輪取及三種收據。這裡保留玩家與自然人事變動，不預置受理、查證或司法結果。
  const groups=eligible(g,0),payments:Transfer[]=[],places=new Set<number>(),subjects=new Set<number>()
  let crossProvince=0
  for(let rank=0;payments.length<caseSize;rank++){
    assert(groups.some(group=>group[rank]),'在任收款人不足')
    for(const group of groups){
      const a=group[rank]
      if(!a||payments.length===caseSize)continue
      const person=a.person!,i=payments.length,who=officer(person)
      const source=i%3===0?regions.find(r=>province[r.id]!==province[a.place])!.id:a.place
      const loan=i%3===1,medical=i%3===2,kind=loan?'銀行借款':medical?'第三方代付':'利益款項'
      if(province[source]!==province[a.place])crossProvince++
      payments.push({id:batch+'/收據/'+person,from:loan?unit('信用社'):contractor(g,source).id,
        to:medical?unit('醫院'):who,benefit:who,cents:500+i,kind,text:'合成查帳收據 '+i+' · '+kind})
      subjects.add(person)
      places.add(a.place)
    }
  }
  assert.equal(subjects.size,caseSize)
  assert(transferBatch(g,payments))
  const auditor=unit('專項審計組')
  record(g,{id:batch,actors:[auditor],at:g.w.t,kind:'審計移送',text:'逐一核對收據及本人身分。',links:payments.map(p=>p.id)},[auditor])
  return {seats:[] as number[],affected:subjects.size,regions:places.size,crossProvince}
}

function command(g:Game,ticks=1){
  const d=pending(g)
  const index=d?d.options.findIndex(o=>!o.disabled):-1
  if(d&&index<0)throw Error('缺少可答覆的來文 '+d.kind)
  const button=d?d.options[index].title:'推進半個月'
  const action:Command=d?{type:'choose',id:d.options[index].id}:{type:'advance',ticks}
  return {button,index,action}
}

function caseCounts(g:Game){
  const ids=g.cases.byFact[batch]??[],active=new Set(g.cases.active),at=g.w.t
  const files=ids.map(id=>g.cases.files[id])
  const subjects=new Set(files.flatMap(c=>c.origins.filter(o=>o.fact===batch).map(o=>o.subject)))
  const stages:Record<string,number>={}
  for(const c of files)stages[c.stage]=(stages[c.stage]??0)+1
  return {subjects:subjects.size,files:files.length,active:ids.filter(id=>active.has(id)).length,
    newlyClosed:files.filter(c=>c.stage==='結案'&&c.closed===at).length,newlyFiled:files.filter(c=>c.filed===at).length,
    granted:files.filter(c=>!!c.team?.members.some(m=>m.from<=at&&m.until>at)).length,...stages}
}
function officeCounts(g:Game,seats:number[]){
  const {w}=g,at=w.t
  const batch=seats.map(id=>w.seats[id])
  const polls=batch.flatMap(a=>a.opening?.contest?[a.opening.contest]:[])
  return {open:w.pending.length,initialStillOpen:seats.filter(id=>!!w.seats[id].opening).length,
    nominees:polls.filter(c=>c.since===at).reduce((n,c)=>n+c.candidates.length,0),
    proposals:polls.filter(c=>c.since===at).length,winners:polls.filter(c=>c.decision===at&&c.winner!==undefined).length,
    handovers:batch.filter(s=>s.person!==null&&w.people[s.person].terms.at(-1)?.from===at).length}
}
const cycles=['首輪提名','首輪決定','首輪交接','遞補提名','遞補決定','遞補交接']
function preflight(g:Game,kind:Kind,seats:number[],caseTicks:number){
  const plan:Plan[]=[],start=g.w.t
  const until=start+(kind==='turnover'?cycles.length:caseTicks)
  // 固定首輪及一次遞補。移送案從整批收件起，最長追蹤指定期數，到沒有在辦的本批案件即止。
  while(g.w.t<until){
    assert(!g.ended&&plan.length<800,'未能完成預定觀察窗口')
    const next=command(g),at=g.w.t
    step(g,parseAction(next.action))
    const advance=next.action.type==='advance'
    assert.equal(g.w.t-at,Number(advance))
    let phase='決定',counts:Record<string,number>={}
    if(advance&&kind==='cases'){
      const batchCounts=caseCounts(g)
      assert.equal(batchCounts.subjects,caseSize,'移送件未涵蓋全部具名收款人')
      counts=batchCounts
      phase=at===start?'整批受理':batchCounts.newlyClosed?'案件結算':'核查及審理'
    }else if(advance){
      counts=officeCounts(g,seats)
      phase=cycles[at-start]
    }
    plan.push({...next,before:date(at),after:date(g.w.t),nextDecision:pending(g)?.title??null,ended:g.ended,phase,counts})
    if(advance&&kind==='cases'&&!counts.active)break
  }
  if(kind==='turnover'){
    assert(plan.some(p=>p.counts.proposals>0)&&plan.some(p=>p.counts.handovers>0),'集中出缺後沒有可核的提名或交接')
  }
  return plan
}

export async function* fixtures(bundle:Bundle,seed:number,years:Period[],kinds:Kind[],caseTicks:number){
  const config=rules(bundle),world=await encode(config.world)
  const setup=config.parseSetup({...defaults,year:1991,seed,party:true,married:true,difficulty:'標準'})
  const player=config.start(structuredClone(setup))
  let steps=0
  for(const year of years.toSorted((a,b)=>a-b)){
    const at=(year-1979)*24+12
    while(player.w.t<at||pending(player)){
      assert(!player.ended&&steps++<10000,'角色未能在指定時點繼續履職或生活，請保留該種子查核')
      step(player,parseAction(command(player,Math.min(240,at-player.w.t)).action))
    }
    assert.equal(player.w.t,at)
    const baseline=JSON.stringify(player)
    for(const kind of kinds){
      const g:Game=JSON.parse(baseline)
      const {seats,...shock}=kind==='turnover'?turnover(g):audit(g)
      const snapshot=await encode(g)
      const journal:Journal={version:config.version,world:world.ref,setup,checkpoint:snapshot.ref,chapters:[],tail:[]}
      const records=await makeRecord({key:'auto-'+randomUUID(),mode:'自動',version:config.version,time:Date.now(),...summary(g)},journal)
      const before={initialCases:Object.keys(g.cases.files).length,initialSeats:g.w.seats.length,initialPeople:g.w.people.length}
      const plan=preflight(g,kind,seats,caseTicks)
      const fixture:Fixture={kind,year,setup,records,blocks:[world,snapshot],...shock,...before,
        startHash:snapshot.ref.id,viewHash:fingerprint(display(g,bundle)),finalHash:fingerprint(g),
        plan,planHash:fingerprint(plan)}
      yield fixture
    }
  }
}
