import {expect,test} from 'vitest'
import {firstDay} from '../packages/career/time.ts'
import {record,unit} from '../packages/career/events.ts'
import type {Society} from '../packages/career/society.ts'
import {start} from '../packages/career/game.ts'
import {key,play,routes,config,type Move,type Plan} from '../tools/career/sample/policy.ts'
import {plans} from '../tools/career/sample/plan.ts'
import {decisionLedger,measure} from '../tools/career/sample/metrics.ts'
import {engineeringAudit} from '../tools/career/engineering.ts'
import {aggregate,report} from '../tools/career/sample/summary.ts'
import type {Run} from '../tools/career/sample/record.ts'

test('固定兩起點各一百種子，五路線各二十局，三種難度在各路線相差至多一局',()=>{
  const queue=plans()
  expect(new Set(queue.map(key)).size).toBe(200)
  for(const y of [1979,1991]){
    const group=queue.filter(p=>p.year===y)
    expect(group.map(p=>p.seed)).toEqual(Array.from({length:100},(_,i)=>i+1))
    for(const route of routes){
      const games=group.filter(p=>p.route===route)
      expect(games).toHaveLength(20)
      for(const d of ['寬鬆','標準','寫實'])expect([6,7]).toContain(games.filter(p=>p.difficulty===d).length)
    }
  }
  for(const n of [1,2,4,17,20,33,100]){
    const shards=Array.from({length:n},(_,i)=>plans({shard:(i+1)+'/'+n})).flat()
    expect(shards).toEqual(queue)
  }
})

test('自訂觀察長度、無玩家與同條件委託配對，拒絕空分片及無玩家餘生',()=>{
  for(const span of [50,80]){
    const p=plans({year:'1991',seed:'77',route:'無玩家',years:String(span)})
    expect(p).toMatchObject([{seed:77,year:1991,orders:'自治',years:span}])
  }
  const pair=plans({year:'1979',seed:'23',years:'life',orders:'paired'})
  expect(pair.map(p=>p.orders)).toEqual(['逐案親議','委託日常'])
  expect({...pair[0],orders:pair[1].orders}).toEqual(pair[1])
  expect(pair[0].years).toBe('餘生')
  expect(()=>plans({route:'無玩家',years:'life'})).toThrow()
  expect(()=>plans({shard:'2/1'})).toThrow()
  expect(()=>plans({count:'1',shard:'1/2'})).toThrow()
  expect(()=>plans({year:'1984'})).toThrow()
})

const plan=plans({year:'1979',seed:'1'})[0]
const prior={received:3,preliminary:1,opened:2,transferred:3,reopened:1}
const file='file-1-0-1',other='file-0-1-0',notice=file+'/notice/0'
const decision=(source:string,at:number,seat:number|null)=>({
  decision:{source,at,party:'警告',administration:'記過',organization:'無'},before:{seat}})
const trail:Move[]=['紀律','辦案','辦案'].map((prompt,i)=>({at:5,prompt,file,action:{type:'choose',id:'answer-'+i}}))

// 只建統計要讀的欄位。兩人一案、同日卸任、同份原件重複、一次更正、二審及減刑分開。
function sample(){
  return {
    w:{t:24,player:0,totals:{moved:1,crossed:0,exchanges:0,hired:2,retired:0},seats:[{grade:0,place:0,field:'農業',title:'縣農業部門辦事員'},
      {grade:3,chief:true,place:0,field:'綜合',title:'縣長'}],
      people:[{id:0,grade:0,tours:[],terms:[{from:0,seat:0,reason:'報到'}]},{id:1,grade:3,terms:[{from:0,seat:1,to:10}]}]},
    detail:[0],contacts:[],blocs:{groups:{},byOfficer:{}},families:[{cash:200,debt:10,harmony:60,annual:[[23,50,60]]}],
    energy:45,health:82,insight:0,appraisal:'稱職',deals:{rows:[]},log:[],inspectionCareer:{profiles:{0:{terms:[{seat:0,term:0,from:7,until:14,track:'紀檢',qualified:true}]}},active:{}},
    book:{facts:{old:{kind:'處理決定',at:10},cor:{kind:'更正決定',at:11,links:['old']},j1:{kind:'二審改判',at:15},
      j2:{kind:'減刑裁定',at:16},[notice]:{kind:'立案通知',subject:0}}},
    cases:{
      stats:{received:4,preliminary:3,opened:3,transferred:4,reopened:1},active:[],byPerson:{0:[file]},
      files:{
        [file]:{id:file,origins:[{subject:1,fact:'f1'},{subject:0,fact:'f2'}],
          entries:[{at:0,kind:'線索'},{at:1,kind:'線索',source:'f1'},{at:2,kind:'補入線索',source:'f2'},
            {at:3,kind:'初核'},{at:5,kind:'立案'},{at:5,kind:'立案通知',source:notice}],
          team:{members:[{person:0,from:1,until:5},{person:0,from:5,until:7}]}},
        [other]:{id:other,origins:[{subject:0}],entries:[],team:{members:[{person:0,from:4,until:6}]}}},
      hearings:{h:{id:'h',person:1,history:[decision('old',10,1),decision('old',10,1)],effect:decision('cor',11,null),
        court:{transfer:firstDay(10),stage:'終結',appeal:'自行上訴',finalDay:firstDay(12),judgments:[{source:'j1',kind:'有期徒刑'},{source:'j2',kind:'無罪'}]}}}}
  } as unknown as Society
}
test('半月人年扣掉報到前史，跨年代與紀檢分工不重複，離任後改判另列',()=>{
  const result=measure(plan,sample(),0,prior,trail),{stats}=result
  expect(result.player?.journey.posts).toMatchObject([{from:0,seat:0,grade:0,reason:'報到',central:false,
    post:'安徽省滁縣地區鳳陽縣 縣革委會農業口幹事'}])
  expect(result.officerPeriods).toBe(33)
  expect(result.changes.moved).toBe(1)
  expect(result.player?.household).toMatchObject({cash:200,debt:10,deficit:1,years:1})
  expect(stats.cells.find(v=>v.post==='紀檢')?.periods).toBe(7)
  expect(stats.cells.filter(v=>v.decade===1980)).toMatchObject([{post:'一般業務',periods:1}])
  expect(stats.raw).toEqual({線索:1,初核:1,立案:1,處分:1,移送:1,改判:1})
  expect(stats.judicial).toEqual([{stage:'終結',appeal:'自行上訴',last:'無罪',final:true}])
  expect(stats.offDuty).toEqual({線索:0,初核:0,立案:0,處分:0,移送:0,改判:1})
  expect(stats).toMatchObject({named:2,filed:2,sanctioned:1,corrected:1,added:1,newTrial:0,agencyTransfers:1,preliminarySteps:2})
  expect(stats.cells.find(v=>v.post==='主官')?.events).toMatchObject({處分:1,移送:1,改判:0})
  expect(result.player?.crew.years).toMatchObject([{stops:1,choices:3,peak:2,assigned:6,caseStops:1,assignee:2,subject:1}])
  expect(result.player?.crew.byFile[other]).toEqual({subject:0,assignee:0,voluntary:0})
})

const run=(s:Society,from=0,before=prior):Run=>({id:key(plan),plan,result:measure(plan,s,from,before,[]),
  edition:'試',schema:'試',engine:'試',checksum:'試'})

test('免職原件沿用不複計，更正開除後仍可從工程和生涯抽樣找回原決定',()=>{
  const s=sample(),h=s.cases.hearings.h
  for(const d of h.history)d.decision.organization='免職'
  h.effect!.decision.administration='開除'
  const summary=aggregate([run(s)])
  expect(summary.total).toMatchObject({organizational:1,organizationCorrections:0,organizationCurrent:0,corrections:1})
  expect(report(summary)).toContain('含組織處理的原決定 1 件')
  expect(decisionLedger(s,10).map(d=>d.kind)).toEqual(['更正決定'])
  expect(decisionLedger(s,11)).toEqual([])
  s.works=[]
  s.cases.files={}
  h.rows=[]
  // 舊卷保留未更正快照，新卷更正後不再有組織處理。兩輪均須可追溯。
  const original=structuredClone(h.history[0])
  h.prior='first'
  h.history[0].corrected=11
  s.cases.hearings={first:{...h,id:'first',prior:undefined,history:[],effect:original,court:undefined},h}
  const audit=engineeringAudit(s,0)
  expect(audit.decisionHistory).toMatchObject({original:{total:1,organization:{免職:1}},
    corrections:{total:1,organization:{無:1}},effective:{total:1,government:{開除:1}}})
  expect(audit.decisions).toEqual(audit.decisionHistory.effective)
  expect(audit.rows.organization).toMatchObject([{hearing:'first',source:'old',current:false},
    {hearing:'h',source:'cor',previous:'old',current:true}])
})

test('更正後增加免職，沿用同一份決定，期末有效數只計一次',()=>{
  const s=sample(),h=s.cases.hearings.h
  h.effect!.decision.organization='免職'
  h.history.push(structuredClone(h.effect!))
  expect(run(s).result.stats).toMatchObject({control:0,controlCorrections:1,controlCurrent:1})
  h.effect!.corrected=12
  expect(run(s).result.stats).toMatchObject({control:0,controlCorrections:1,controlCurrent:0})
})

test('程序待核與執行待核分列，續核不增加移送筆數或重複計算確定裁判',()=>{
  const s=sample(),q=s.cases.hearings.h.court!
  q.stage='待核'
  delete q.finalDay
  expect(run(s).result.stats.judicial).toMatchObject([{stage:'程序待核',final:false}])
  q.finalDay=firstDay(12)
  q.executionReview={stage:'死緩考驗',day:firstDay(23),source:'續核',basis:['原判'],attempt:2}
  const item=run(s)
  expect(item.result.stats.judicial).toMatchObject([{stage:'執行待核',final:true}])
  expect(item.result.stats.raw.移送).toBe(1)
  expect(report(aggregate([item]))).toContain('執行待核已有生效裁判')
})

test('首期免職和移送按執行前席位，不把前史計入分母，無該職人年保留件數',()=>{
  const s=sample()
  s.w.player=null
  const entry=run(s,9,s.cases.stats),{stats,officerPeriods}=entry.result
  expect(officerPeriods).toBe(15)
  expect(stats.cells.find(c=>c.post==='主官')).toMatchObject({periods:0,events:{處分:1,移送:1}})
  expect(stats.offDuty).toMatchObject({處分:0,移送:0,改判:1})
  const summary=aggregate([entry]),chief=summary.strata.find(v=>v.post==='主官')
  expect(chief?.perThousand.移送).toBeNull()
  expect(summary.total.perThousand.處分).toBe(1600)
  expect(report(summary)).toContain('主官 | '+plan.difficulty+' | 0 | —')
})

test('報到當期主動提議併首年，同筆同年只標一次，跨年答應按約定原件歸年',()=>{
  const s=sample()
  s.w.t=72
  delete s.inspectionCareer
  function add(id:string,at:number,own:boolean,agreed:number){
    s.deals.rows.push({id,actor:0,at,started:own?'本人提出':'家屬牽線',proposed:id+'-p',agreed:id+'-a'} as Society['deals']['rows'][number])
    const ref={subject:0,deal:id}
    Object.assign(s.book.facts,{[id+'-p']:{...ref,kind:own?'主動索求':'請託',at},
      [id+'-a']:{...ref,kind:'達成約定',at:agreed}})
  }
  add('arrival',0,true,0)
  add('family',23,false,25)
  add('later',48,true,49)
  const entry=run(s)
  expect(entry.result.player).toMatchObject({proposals:2,agreed:3})
  expect(entry.result.player?.crew.years.map(y=>y.risk)).toEqual([1,2,1])
  expect(aggregate([entry]).total.player?.quietYears).toBe(0)
  s.book.facts['family-a'].deal='other'
  expect(()=>run(s)).toThrow('往來原件不符')
})

test('分案母子卷各記一次，子卷建卷仍入受理台帳，併卷與首收另列',()=>{
  const s=sample(),parent=s.cases.files[file],child=s.cases.files[other]
  const marker={at:4,day:firstDay(4),kind:'分案',text:'按人分案'}
  parent.entries.push(marker)
  child.at=4
  child.splitFrom=file
  child.entries.push({...marker,kind:'線索',source:'f2'},marker,{...marker,kind:'移併',at:6,day:firstDay(6)})
  s.cases.stats.received++
  const entry=run(s),summary=aggregate([entry])
  expect(entry.result.stats).toMatchObject({split:1,merged:1,named:2,raw:{線索:2}})
  expect(summary.total).toMatchObject({split:1,initialFiles:1,merged:1,additions:1})
  expect(report(summary)).toContain('首次收件建卷 1 件及分案子卷 1 件')
  delete child.splitFrom
  expect(()=>run(s)).toThrow('分案紀錄不符')
  child.splitFrom='missing'
  expect(()=>run(s)).toThrow('分案缺少原卷')
})

test('每千人年罕見非零事件保留密度，原始表另列各難度及離職後改判',()=>{
  const entry=run(sample())
  entry.result.stats.cells[0].periods=960_000_000
  const summary=aggregate([entry]),text=report(summary)
  expect(summary.total.perThousand.線索).toBeGreaterThan(0)
  expect(summary.total.perThousand.線索).toBeLessThan(0.00005)
  expect(summary.byDifficulty[0].raw.改判).toBe(1)
  expect(summary.byDifficulty[0].events.改判).toBe(0)
  expect(text).toContain('＜0.005')
  expect(text).toContain('難度（含無當期任職）')
  expect(text).toContain(plan.difficulty+' | 1 | 1 | 1 | 1 | 1 | 1')
})

test('剔除重複場次及來源分歧，委託差只用共同完整年份，無玩家沒有操作數',()=>{
  const make=(p:Plan,moves:Move[]):Run=>{
    const s=sample()
    if(p.route==='無玩家')s.w.player=null
    return {id:key(p),plan:p,result:measure(p,s,0,prior,moves),edition:'試',schema:'試',engine:'試',checksum:'試'}
  }
  const [a,b]=plans({seed:'1',year:'1979',orders:'paired'})
  const x=make(a,trail),y=make(b,[])
  const sum=aggregate([x,y])
  expect(aggregate([y,x])).toEqual(sum)
  expect(sum.delegation).toMatchObject({years:1,choiceDelta:-3,stopDelta:-1,caseStopDelta:-1})
  expect(sum.total.player).toMatchObject({cases:4,clicks:3,withoutClick:3})
  expect(sum.total.perThousand.線索).toBeCloseTo(24000/33,4)
  expect(report(sum)).toContain('共同完整年 1 年')
  expect(()=>aggregate([x,x])).toThrow()
  expect(()=>aggregate([x,{...y,engine:'另一版'}])).toThrow()
  const auto=aggregate([make({...a,route:'無玩家',orders:'自治'},[])])
  expect(auto.total.player).toBeNull()
  expect(auto.coverage.extra).toHaveLength(1)
  expect(()=>measure(a,sample(),0,{...prior,received:0},[])).toThrow('原件與累計台帳不符')
  expect(()=>measure(a,sample(),0,prior,[{...trail[0],file:'missing'}])).toThrow('無法確認待辦案號')
})


// 兩組沿用皖閩種子 54 的實際收款、關說、簽辦與工程結果。固定兩次審計送件，以免司法回歸依賴普通抽查。
function reopenedWork(workedTogether:boolean){
  const [plan]=plans({year:'1979',seed:'54',route:'紀檢',difficulty:'寫實',orders:'重點親議',years:'5'})
  const s=start(config(plan),undefined,'皖閩對照')
  const until=(at:number)=>play(s,{...plan,years:(at-s.w.t)/24},[])
  until(48)
  if(workedTogether)s.w.people[1511].links.push([s.w.t,'共事',968])
  until(56)
  const d=s.deals.rows.find(d=>d.at===55&&d.actor===1511)!
  expect(d.signedBy).toBe(968)
  expect(d.outcome).toBeUndefined()
  const transfer=(id:string,links:string[])=>record(s,{id,at:s.w.t,actors:[unit('審計機關')],kind:'審計移送',
    subject:d.actor,deal:d.id,work:d.target.work,issue:'利益交換',links,text:id})
  transfer('移送工程往來',[d.paid!,d.agreed!,d.intervention!,d.disposition!])
  until(80)
  expect(s.book.facts[d.outcome!].kind).toBe('工程驗收結果')
  expect(s.cases.files[s.cases.byFact['移送工程往來'][0]].stage).toBe('結案')
  transfer('補交工程驗收結果',[d.outcome!])
  until(120)
  expect(s.w.t).toBe(120)
  expect(s.cases.byFact['補交工程驗收結果']).toEqual(s.cases.byFact['移送工程往來'])
  return s
}
test('寫實紀檢種子 54 未證明關說的職務聯繫。原款不起訴後驗收補到，送原司法程序核對，不二次追繳',()=>{
  const s=reopenedWork(false)
  const second=Object.values(s.cases.hearings).find(h=>h.prior&&h.person===1511)!
  const old=s.cases.hearings[second.prior!],r=old.rows[0]
  expect(r.outcome).toBeUndefined()
  expect(s.book.facts[r.intervention!].conduct?.mediation).toBeUndefined()
  expect(old.court?.judgments.at(-1)?.kind).toBe('不起訴')
  expect(second.linkedCourts).toEqual([old.id])
  expect(second.reviewOnly).toBe(true)
  expect(second.effect?.decision).toEqual(old.effect?.decision)
  expect(s.book.facts[second.id+'/judicial-review'].kind).toBe('司法核對')
  expect(second.keys).toHaveLength(0)
  expect(old.keys).toHaveLength(1)
  expect(s.cases.treasury.charges[old.keys[0]].charged).toBe(r.proceeds)
},45000)
test('種子 54 職務聯繫對照。斡旋依據待核，工程驗收補入後重審紀律，追繳仍只有一筆',()=>{
  const s=reopenedWork(true)
  const second=Object.values(s.cases.hearings).find(h=>h.prior&&h.rows.some(r=>r.outcome))!
  const old=s.cases.hearings[second.prior!],original=old.rows[0],now=second.rows[0]
  expect(old.person).toBe(1511)
  expect(s.book.facts[original.intervention!].conduct?.mediation).toBe('職務工作聯繫')
  expect(old.court?.stage).toBe('待核')
  expect(old.court?.progress).toContain('斡旋')
  expect(now.proceeds).toBe(original.proceeds)
  expect(original.outcome).toBeUndefined()
  expect(now.facts.filter(id=>!original.facts.includes(id)).map(id=>s.book.facts[id].kind)).toContain('工程驗收結果')
  expect(old.effect?.decision.administration).toBe('降級')
  expect(second.effect?.decision.administration).toBe('撤職')
  const ledger=decisionLedger(s,0)
  expect(ledger.find(v=>v.outcome.decision.source===old.effect!.decision.source)?.current).toBe(false)
  expect(ledger.find(v=>v.outcome.decision.source===second.effect!.decision.source))
    .toMatchObject({current:true,previous:old.effect!.decision.source})
  expect(second.keys).toHaveLength(1)
  expect(second.keys).toEqual(old.keys)
  expect(s.cases.treasury.charges[second.keys[0]].charged).toBe(original.proceeds)
},45000)
