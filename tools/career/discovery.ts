import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {defaults,difficulties,edition} from '../../packages/career/api.ts'
import {casesTick,lodge,newCases,terminal,type FileCase} from '../../packages/career/cases.ts'
import {newDeals,propose} from '../../packages/career/deals.ts'
import {discoveryRates} from '../../packages/career/supervision.ts'
import {discover,follow,inspectOrigins} from '../../packages/career/detection.ts'
import {firm,known,newBook,officer,record,relative,tenure,unit} from '../../packages/career/events.ts'
import {rates} from '../../packages/career/family.ts'
import {pending,start,step} from '../../packages/career/game.ts'
import {targets} from '../../packages/career/influence.ts'
import {hearings} from '../../packages/career/justice.ts'
import type {Game} from '../../packages/career/life.ts'
import {holder,regionKey} from '../../packages/career/officials.ts'
import {me,newSociety,societyStep,type Society} from '../../packages/career/society.ts'
import {date,year} from '../../packages/career/time.ts'

// Node.js 24。相同任期、原件、時點、抽樣種子逐一配對。既不把回查混入初次機會，也不把必辦算作裁量。
// node tools/career/discovery.ts --samples 1024 --first-seed 1
const args=parseArgs({options:{samples:{type:'string',default:'1024'},'first-seed':{type:'string',default:'1'}}})
const samples=Number(args.values.samples),firstSeed=Number(args.values['first-seed']),lastSeed=firstSeed+samples-1
assert(Number.isSafeInteger(samples)&&samples>=64&&samples<=8192,'每組種子數須為 64 到 8192 的整數')
assert(Number.isSafeInteger(firstSeed)&&firstSeed>0&&lastSeed<=2147483647,'種子範圍無效')
const historySeed=383
// 四檔分別對照普通發現及可裁量跟進。固定程序另驗難度不影響證據與裁判。
const levels=difficulties
type Level=typeof levels[number]
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')

// 固定程序從在任者接受請託開始。由實際原件觸發受理，不直接寫入案卷、認定、鑑定或判決。
function petition(){
  const g=start({...defaults,year:1991,scenario:'takeover',seed:323})
  step(g,{type:'choose',id:'ack'})
  const actor=me(g).id,work=g.works.find(w=>w.player?.follow)
  const target=targets(g,actor).find(t=>work&&t.work===work.id)
  assert(target)
  const d=propose(g,{actor,target,place:target.place,form:'現金',benefit:officer(actor),cents:1200000,
    demand:'先付款',started:'對方接洽'})
  assert(d)
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  step(g,{type:'deal',id:d.id,mode:'履行',version:d.revision})
  assert(d.paid&&d.agreed&&d.intervention)
  const id=d.id+'/petition',actors=[d.partner,unit('主管機關')]
  record(g,{id,kind:'正式反映',subject:actor,place:regionKey(target.place),deal:d.id,
    text:'工程行反映付款與承諾，請核對原始材料。',issue:'利益交換',actors,at:g.w.t,links:[d.paid,d.agreed,d.intervention],attachments:[d.paid,d.agreed,d.intervention]},actors)
  assert(!g.cases.byFact[id])
  return {id,actor,opening:JSON.stringify(g),evidence:digest([id,d.paid,d.agreed,d.intervention].map(key=>g.book.facts[key]))}
}
function procedure({opening,id,actor}:ReturnType<typeof petition>,level:Level,player:boolean){
  const g:Game=JSON.parse(opening)
  g.w.difficulty=g.start.difficulty=level
  if(!player)g.w.player=null
  const steps:string[]=[],stages:{at:number;stage:string}[]=[]
  let file:FileCase|undefined
  // 每輪只推案件，凍結無關任免、人脈、公務和其他來源。玩家簽收、無異議、委託辯護、自行上訴。
  for(let t=0;t<96;t++,g.w.t++){
    casesTick(g)
    const ids=g.cases.byFact[id]
    assert.equal(ids?.length,1,'正式反映須獨立登記一次')
    file=g.cases.files[ids[0]]
    assert(file.origins.some(o=>o.fact===id&&o.mandatory&&o.subject===actor))
    if(stages.at(-1)?.stage!==file.stage)stages.push({at:g.w.t,stage:file.stage})
    if(player){
      for(let i=0;i<8;i++){
        const question=pending(g)
        if(!question)break
        const choice=question.options.find(o=>!o.disabled&&
          (o.id.startsWith('inquiry-ok-')||/^right-.*-(agree|decline|counsel|appeal)$/.test(o.id)))
        assert(choice,'程序遇到未指定的答覆 '+question.options.map(o=>o.id).join('、'))
        steps.push(choice.id)
        step(g,{type:'choose',id:choice.id})
      }
    }
    if(terminal(file))break
  }
  assert(file&&file.stage==='結案','未能走完受理至司法程序 '+JSON.stringify(stages))
  const h=hearings(g,file).find(h=>h.person===actor)
  assert(h?.court?.judgments.length&&h.rows.length,'須有核實認定及實際裁判')
  for(const name of ['受理','初核','立案','審理','司法','結案'])assert(stages.some(v=>v.stage===name),name)
  const checks={
    受理及程序:digest([file.origins,file.routes,file.entries,stages]),
    取證及授權:digest([g.book.files[file.id],file.team,file.handling]),
    行動:digest([steps,h.submissions,h.applications,h.court.defense,h.court.appeal]),
    責任認定:digest([file.result,h.rows,h.effect]),
    裁判:digest(h.court)
  }
  return {level,checks,steps,stages,agency:file.primary,
    findings:h.rows.map(r=>({issue:r.issue,liability:r.liability,cents:r.proceeds})),
    judgments:h.court.judgments.map(r=>({kind:r.kind,day:r.day,months:r.months,fine:r.fine}))}
}
function fixedProcedure(){
  const fixture=petition()
  return {source:fixture.id,actor:fixture.actor,evidenceHash:fixture.evidence,
    comparisons:[true,false].map(player=>{
      const rows=levels.map(level=>procedure(fixture,level,player))
      const {level,checks,...outcome}=rows[0]
      for(const row of rows.slice(1))assert.deepEqual(row.checks,checks,'同一身分、材料和行動的程序受難度影響')
      return {role:player?'玩家':'自治官員',...outcome,checksByLevel:rows.map(({level,checks})=>({level,checks}))}
    })}
}

const modes=['例行監督','主動監督','巡視'] as const
const signals=['銀行借款','第三方代付','隱患未報'] as const
type Mode=typeof modes[number]
type Signal=typeof signals[number]
type Seat={person:number;place:number;grade:number;key:string}
const material='控制組原件'
function select(s:Society,high:boolean):Seat{
  const seat=s.w.seats.find(a=>{
    if(a.person===null||!a.key||high!==(a.grade>=4))return false
    const p=holder(s.w,a,false)
    return p&&!p.assignment&&p.retire>s.w.t+2&&p.terms.at(-1)!.from<s.w.t
  })
  assert(seat?.key&&seat.person!==null,'缺少對應職級的實際在任人')
  return {person:seat.person,place:seat.place,key:seat.key,grade:seat.grade}
}
// 各機會只讀前史職位。收件、授權及線索冊各自獨立；正式人手和分案另於上方完整程序核對。
function isolate(base:Society,seat:Seat,level:Level,player:boolean):Society{
  return {...base,w:{...base.w,player:player?seat.person:null,difficulty:level},
    book:newBook(),deals:newDeals(),cases:newCases(),works:[],inspectionCareer:undefined}
}
function emit(s:Society,seat:Seat,kind:Signal,below=false){
  const {person}=seat,who=officer(person),at=s.w.t,place=regionKey(seat.place)
  const f={id:material,at,kind,place}
  if(kind==='銀行借款'){
    const from=unit('信用社'),actors=[from,who]
    record(s,{...f,text:'核對本人借款來源。',actors,payment:{from,to:who,cents:3*rates(at)[0]-Number(below)}},actors)
  }else if(kind==='第三方代付'){
    const from=firm('承包商'),to=unit('醫院'),benefit=relative(person,'父親'),actors=[from,to,benefit]
    record(s,{...f,text:'承包商替父親結清住院費。',actors,payment:{from,to,cents:7200,benefit}},actors)
    assert.equal(known(s,who,material).length,0,'未告知的代付不應自動變成本人親歷')
  }else{
    const office=tenure(s.w,s.w.people[person]),actors=[who,unit('工程辦')]
    assert.equal(office?.seat,seat.key)
    record(s,{...f,text:'承辦人收到書面隱患通知，未按期報告。',office,subject:person,
      actors,conduct:{role:'承辦',omitted:true,noticeAt:at-1}},actors)
  }
}
function controls(base:Society,seat:Seat){
  const kinds=['正式反映','指定移送','關聯案件','審計移送','巡視移交','巡察移交','派駐移交','自報','工程事故','干預案件']
  let arms=0
  for(const player of [true,false])for(const level of levels){
    const s=isolate(base,seat,level,player)
    emit(s,seat,'銀行借款',true)
    assert.deepEqual(discover(s),[])
    for(const kind of kinds)record(s,{id:kind,at:s.w.t,kind,subject:seat.person,place:regionKey(seat.place),
      actors:[unit('收件')],text:kind+'已送達。'})
    s.book.signals.push(kinds[0])
    assert.deepEqual(inspectOrigins(s,seat.place,'巡視'),[])
    const fixed=discover(s)
    assert.deepEqual(fixed.map(o=>o.fact),kinds)
    assert(fixed.every(o=>o.mandatory&&follow(s,o)))
    assert.deepEqual(discover(s),[],'重送不得另開相同必辦線索')
    assert.deepEqual(s.cases.watch.stats,{opportunities:0,found:0,considered:0,pursued:0,mandatory:kinds.length})
    arms++
  }
  return {year:year(base.w.t),seat,arms,kinds,requiredPerArm:kinds.length,repeated:0,belowThresholdOpportunities:0}
}

// 0 未發現，1 發現但未選擇跟進，2 發現且依裁量跟進。巡視另按正式移交的強制受理規則走到初核。
type Observation={draw:0|1|2;checked:boolean}
function opportunity(s:Society,seat:Seat,mode:Mode):Observation{
  const items=mode==='例行監督'?discover(s):inspectOrigins(s,seat.place,mode,seat.person)
  const [o]=items,watch=s.cases.watch.stats
  assert.equal(watch.opportunities,1)
  assert.equal(watch.mandatory,0)
  assert.equal(watch.found,items.length)
  if(!o)return {draw:0,checked:false}
  assert(items.length===1&&o.subject===seat.person&&!o.mandatory&&o.fact===material)
  const transfer=mode==='巡視'
  if(transfer){
    // 比照 detection 測例，只在另一份空白跟進簿試算裁量。已正式移交者在原局依法必辦。
    const key='已送達巡視移交'
    record(s,{id:key,at:s.w.t,kind:'巡視移交',actors:[unit('巡視組')],subject:o.subject,
      place:regionKey(o.place),issue:o.issue,text:'按授權移交已發現的原件。',links:[o.fact]})
    casesTick(s)
    assert.equal(watch.mandatory,1)
    assert.equal(s.cases.byFact[key]?.length,1)
  }else lodge(s,o)
  const file=s.cases.files[s.cases.active[0]]
  assert(file&&file.stage==='受理'&&s.cases.stats.received===1)
  s.w.t++
  casesTick(s)
  assert.equal(watch.opportunities,1,'同一機會不得多抽')
  assert.equal(watch.considered,Number(!transfer))
  const selected=follow(transfer?{...s,cases:newCases()}:s,o)
  assert.equal(watch.pursued,Number(!transfer&&selected))
  const stage=s.cases.files[file.id].stage,checked=stage==='初核'
  if(!transfer&&!selected)assert.equal(stage,'暫存')
  else assert(checked||file.entries.at(-1)?.kind==='待核權限','已跟進案件須進初核或等待有權機關')
  return {draw:selected?2:1,checked}
}

type Count={opportunities:number;found:number;pursued:number;required:number;checked:number;waiting:number}
const counts=():Count=>({opportunities:0,found:0,pursued:0,required:0,checked:0,waiting:0})
function accumulate(c:Count,o:Observation,mode:Mode){
  c.opportunities++
  if(!o.draw)return
  c.found++
  if(o.draw===2)c.pursued++
  if(mode==='巡視')c.required++
  if(o.checked)c.checked++
  else if(o.draw===2||mode==='巡視')c.waiting++
}
const rate=(n:number,d:number)=>d?Number((n/d).toFixed(6)):null
function summarize(c:Count,level:Level){
  return {level,...c,foundRate:rate(c.found,c.opportunities),followRate:rate(c.pursued,c.found),
    discretionaryRate:rate(c.pursued,c.opportunities),checkedRate:rate(c.checked,c.opportunities)}
}
const metrics=['foundRate','followRate','discretionaryRate','checkedRate'] as const
function direction(rows:ReturnType<typeof summarize>[]){
  return Object.fromEntries(metrics.map(key=>{
    const values=rows.map(r=>r[key])
    if(values.some(n=>n===null))return [key,'缺分母']
    const changes=values.slice(1).map((v,i)=>v!-values[i]!)
    return [key,changes.some(x=>x<0)?'逆序':changes.includes(0)?'持平':'遞增']
  }))
}
// 延伸觀察按正式排程讓未發現者回查。先發現但暫存的個案不會自動取得同一輪回查。
function later(s:Society,at:number,first:Observation){
  if(first.draw)return {round:0,draw:first.draw}
  for(const [i,delay] of [24,72].entries()){
    s.w.t=at+delay
    const [o]=discover(s)
    assert.equal(s.cases.watch.stats.opportunities,i+2)
    if(o)return {round:i+1,draw:follow(s,o)?2:1}
  }
  return {round:2,draw:0}
}
function rechecks(){
  return {rows:levels.map(level=>({level,series:[0,24,72].map(delay=>({delay,opportunities:0,found:0,pursued:0}))})),
    transitions:levels.slice(1).map((to,i)=>({from:levels[i],to,earlyDeferrals:0,gained:0,example:undefined as
      {seed:number;seat:string;period:number;signal:Signal;earlier:number;later:number}|undefined}))}
}
function measure(base:Society,seat:Seat,signal:Signal,mode:Mode,retries:ReturnType<typeof rechecks>){
  const pairs=levels.slice(1).map((to,i)=>({from:levels[i],to,newFound:0,bothFound:0,
    lowerFollowed:0,higherFollowedInCommon:0,newChecked:0}))
  const byRole=[true,false].map(player=>({player,arms:levels.map(level=>isolate(base,seat,level,player)),
    counters:levels.map(counts),outcomes:[] as number[]}))
  const draws:number[]=[]
  for(let seed=firstSeed;seed<=lastSeed;seed++){
    const [left,right]=byRole.map(role=>role.arms.map((s,i)=>{
      s.w.t=base.w.t
      s.w.seed=seed
      s.book=newBook()
      s.cases=newCases()
      emit(s,seat,signal)
      const observed=opportunity(s,seat,mode)
      role.outcomes.push(observed.draw+4*Number(observed.checked))
      accumulate(role.counters[i],observed,mode)
      const end=mode==='例行監督'?later(s,base.w.t,observed):undefined
      return {...observed,end}
    }))
    for(const [i,o] of left.entries()){
      assert(o.draw===right[i].draw&&o.checked===right[i].checked,'交換玩家及自治身分後不符，種子 '+seed)
      if(o.end){
        const {round,draw}=o.end
        assert(draw===right[i].end?.draw&&round===right[i].end?.round,'回查結果與身分有關，種子 '+seed)
        const series=retries.rows[i].series
        for(let n=0;n<=round;n++)series[n].opportunities++
        if(draw)series[round].found++
        if(draw===2)series[round].pursued++
        const previous=left[i-1]?.end,transition=retries.transitions[i-1]
        if(previous?.draw===2&&draw!==2){
          assert(draw===1&&round<previous.round)
          transition.earlyDeferrals++
          transition.example??={seed,seat:seat.key,period:year(base.w.t),signal,earlier:series[round].delay,later:series[previous.round].delay}
        }else if(previous&&previous.draw!==2&&draw===2)transition.gained++
      }
      draws.push(o.draw)
      if(i===0)continue
      const prev=left[i-1],p=pairs[i-1]
      assert(o.draw>=prev.draw&&(!prev.checked||o.checked),'提高難度卻放棄相同機會，種子 '+seed)
      if(o.draw&&!prev.draw)p.newFound++
      if(prev.draw){
        p.bothFound++
        if(prev.draw===2)p.lowerFollowed++
        if(o.draw===2)p.higherFollowedInCommon++
      }
      if(o.checked&&!prev.checked)p.newChecked++
    }
  }
  const rows=levels.map((level,i)=>summarize(byRole[0].counters[i],level))
  const roleHashes=byRole.map(role=>({role:role.player?'玩家':'自治官員',sha256:digest(role.outcomes)}))
  assert.deepEqual(byRole[0].counters,byRole[1].counters)
  return {period:year(base.w.t),date:date(base.w.t),seat,signal,mode,rows,pairs,direction:direction(rows),
    drawHash:digest(draws),roleHashes}
}
type Cell=ReturnType<typeof measure>
function pool(cells:Cell[]){
  const rows=levels.map((level,i)=>{
    const c=counts()
    for(const cell of cells)for(const key of Object.keys(c) as (keyof Count)[])c[key]+=cell.rows[i][key]
    return summarize(c,level)
  })
  return {rows,direction:direction(rows)}
}
function study(){
  const base=newSociety(historySeed),cells:Cell[]=[],mandatory:ReturnType<typeof controls>[]=[]
  const retries=rechecks()
  let identicalSearches=0
  for(const period of [1991,2005,2021]){
    const at=(period-1979)*24+12
    for(let t=base.w.t+1;t<=at;t++)societyStep(base,t,undefined,undefined,'1AB 試玩前史')
    for(const high of [false,true]){
      const seat=select(base,high)
      mandatory.push(controls(base,seat))
      for(const signal of signals){
        const trio=modes.map(mode=>measure(base,seat,signal,mode,retries))
        cells.push(...trio)
        if(trio[1].drawHash===trio[2].drawHash)identicalSearches++
      }
    }
  }
  const all=pool(cells),discretionary=pool(cells.filter(c=>c.mode!=='巡視'))
  const exceptions=cells.flatMap(c=>metrics.flatMap(metric=>c.direction[metric]==='遞增'?[]:[{
    period:c.period,seat:c.seat.key,signal:c.signal,mode:c.mode,metric,
    pattern:c.direction[metric],rates:c.rows.map(r=>r[metric])
  }]))
  const accepted=[all,discretionary].every(row=>metrics.every(metric=>row.direction[metric]==='遞增'))
  const cumulative=retries.rows.map(({level,series})=>{
    const opportunities=series[0].opportunities,pursued=series.reduce((sum,r)=>sum+r.pursued,0)
    return {level,initialLeads:opportunities,pursued,eventualRate:rate(pursued,opportunities)}
  })
  return {accepted,all,discretionary,rechecks:{...retries,cumulative},
    byMode:modes.map(mode=>({mode,...pool(cells.filter(c=>c.mode===mode))})),
    bySignal:signals.map(signal=>({signal,...pool(cells.filter(c=>c.signal===signal))})),
    identity:{comparisons:cells.length*levels.length*samples,differences:0},
    balance:{identicalSearches,searchPairs:cells.length/modes.length,exceptions},mandatory,cells}
}

const procedureCheck=fixedProcedure()
const result=study()
console.log(JSON.stringify({edition,historySeed,firstSeed,lastSeed,samples,discoveryRates,
  scope:[
    '各格固定原職、時間、原件與曝光，同一種子配對四檔及兩種身分。以玩家組列數，自治組逐筆核對，不重複加總。',
    '主表只測取得同一次初始機會後的規則。巡視及主動監督為給定機會，不推定各地當年均能派隊。未推算自由局抽查頻率或人手等候時間。',
    'rechecks 另列例行監督當期、一年及三年回查。以初始線索為分母累計實際跟進意向，不計為立案。earlyDeferrals 為較高難度較早發現卻暫存，較低難度於後一輪跟進。',
    'foundRate 是發現數除以機會數。followRate 是按裁量規則跟進數除以發現數，discretionaryRate 是該數除以機會數。無分母時列 null。',
    'checkedRate 是已進入初核數除以機會數。waiting 是已決定追查或必辦、仍待權限核對數。受理、初核與立案分開。',
    '巡視同時列出裁量試算及假定發現後全部正式移交的結果。已送達者依法必辦，實際初核分支不採用裁量試算。discretionary 排除巡視。',
    'pairs 在共同發現的子集另比跟進。balance 列出不嚴格遞增的小組，以及主動監督和巡視抽樣結果完全相同的組數。各組種子重用，不能視為獨立樣本。',
    '固定程序使用同一份接任劇本付款、承諾及簽辦原件，分身分固定答覆，逐檔比較各階段的紀錄摘要。'
  ],...result,procedureCheck},null,2))
if(!result.accepted)process.exitCode=1
