import {beforeAll,expect,test} from 'vitest'
import {casesTick} from '../packages/career/cases.ts'
import {progressDeals,propose} from '../packages/career/deals.ts'
import {officer} from '../packages/career/events.ts'
import {intervene,targets} from '../packages/career/influence.ts'
import {initInspectionCareer} from '../packages/career/inspectionCareer.ts'
import {receiptLedger} from '../packages/career/receiptLedger.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {advanceWorks,canDirect,handover,launch,localTeam,mitigate} from '../packages/career/works.ts'
import {monitorSite,retainService} from '../packages/career/workRisk.ts'
import topics from '../data/scenarios/policy.json' with {type:'json'}

// 受控的全國工程案，非正常報到長局。凍結原始名冊，固定工程、工況及決定。
// 案件從接洽起逐半月推進，不指定線索、卷宗、鑑定、裁判或執行結果。
let opening:string
beforeAll(()=>{
  const s=newSociety(1,undefined,true),{w}=s,place=2 // 來安縣
  w.t=periodOf(civilDay('2018-01-01'))
  for(const p of w.people)p.retire=w.t+500
  initInspectionCareer(s)
  const author=localTeam(s,place).find(b=>b.grade>=2)!
  const v=launch(s,place,topics.findIndex(t=>t.id==='water'),author,2)
  const p=w.people[v.manager]
  p.birth=w.t-43*24
  expect(canDirect(s,v,p)).toBe(true)
  expect(v.contract?.cents).toBe(4_923_676_800)
  v.fault=true
  w.t+=12
  v.warned=w.t
  mitigate(s,v,'照舊',p.id)
  expect(s.book.facts[v.contract!.warnings![0]]).toMatchObject({kind:'警報簽收',subject:p.id,at:w.t})
  opening=JSON.stringify(s)
})

function until(s:Society,end:number){
  for(;s.w.t<end;s.w.t++){
    progressDeals(s)
    casesTick(s)
  }
}

type Variant='本人維持'|'分工交接'|'停用檢修'|'事成酬謝'|'提前一期'
function run(variant:Variant,share=.066){
  const s:Society=JSON.parse(opening),{w}=s,v=s.works[0],p=w.people[v.manager],c=v.contract!
  w.t=v.end-(variant==='提前一期'?3:2)
  const target=targets(s,p.id).find(r=>r.work===v.id)!
  const d=propose(s,{actor:p.id,place:v.place,partner:c.firm,target,form:'現金',benefit:officer(p.id),
    started:'本人提出',demand:variant==='事成酬謝'?'事成酬謝':'先付款',cents:Math.floor(c.cents*share)})!
  expect(d.agreed).toBeDefined()
  if(variant!=='事成酬謝'){
    expect(s.book.facts[d.paid!].payment).toMatchObject({from:c.firm,to:officer(p.id),cents:d.cents})
  }
  intervene(s,d,true)
  expect(s.book.facts[d.disposition!]).toMatchObject({kind:'簽辦',subject:p.id,links:[d.intervention,c.warnings![0]]})
  until(s,v.end)
  // 僅固定末季前的施工進度及品質。簽辦效力、驗收、缺陷、先行投用均由實際工程結算。
  v.progress=99
  v.quality=-13
  advanceWorks(s)
  expect(v).toMatchObject({progress:100,quality:-12,pass:false,concession:{effective:true,met:false}})
  expect(s.book.facts[c.opening!].links).toEqual([d.disposition,c.defect])
  until(s,v.end+6)
  if(variant==='分工交接'){
    const next=localTeam(s,v.place).find(b=>b!==p&&canDirect(s,v,b))!
    v.desk=next.seat!
    handover(s,v)
    expect(v.manager).toBe(next.id)
  }
  // 暫以現任主責人的視角收件，避免由自治官員替他作維護決定。
  w.player=v.manager
  monitorSite(s,v)
  retainService(s,v,variant==='停用檢修'?'停用檢修':'維持運轉')
  w.player=null
  expect(c.service?.by).toBe(v.manager)
  until(s,v.end+12)
  monitorSite(s,v)
  if(variant!=='停用檢修'){
    expect(c.damage).toMatchObject({severity:'特別重大',families:4420,loss:2_285_992_800})
    expect(c.damage!.other).toBeDefined()
  }
  until(s,v.end+(variant==='提前一期'?34:30))
  const hearings=Object.values(s.cases.hearings)
  const mine=hearings.filter(h=>h.person===p.id)
  expect(Object.values(s.cases.files).every(f=>!f.trial)).toBe(true)
  return {s,p,d,c,mine,hearings}
}

test.each([
  {variant:'本人維持',share:.066,cents:324_962_668,kind:'死刑'},
  {variant:'本人維持',share:.035,cents:172_328_688,kind:'無期徒刑'},
  {variant:'分工交接',share:.066,cents:324_962_668,kind:'死緩'}
] as const)('受控同案 $variant，議定合約比例 $share，核實收付、兩審及 $kind 後續',({variant,share,cents,kind})=>{
  const {s,p,d,c,mine,hearings}=run(variant,share)
  expect(mine).toHaveLength(1)
  const h=mine[0],file=s.cases.files[h.file],q=h.court!,facts=s.book.facts
  expect(file.origins.map(o=>o.cause)).toEqual(expect.arrayContaining(['事故','關聯案件']))
  expect(file.reports).toMatchObject([{about:d.paid,assessment:{extreme:true,extraordinaryLoss:true,
    particularlyBadImpact:true,immediateNecessary:variant==='本人維持'}}])
  expect(receiptLedger(s)).toEqual([{receipt:d.paid,subject:p.id,at:d.at,paid:cents,
    discovered:cents,proved:cents,recognized:cents,included:cents}])
  expect(q.indictment).toMatchObject({offense:'受賄',included:[d.paid],cents})
  expect(q.appeal).toBe('自行上訴')
  expect(q.judgments.map(j=>j.kind)).toEqual([kind,kind])
  expect(q.judgments.map(j=>facts[j.source].kind)).toEqual(['一審判決','二審維持'])
  expect(q.judgments[1].day).toBeGreaterThan(q.judgments[0].day)
  if(kind==='無期徒刑'){
    expect(q.approvalSource).toBeUndefined()
    expect(q.executed).toBeUndefined()
    expect(p.death).toBeUndefined()
    return
  }
  expect(facts[q.approvalSource!].links).toContain(q.judgments[1].source)
  if(kind==='死緩'){
    expect(q).toMatchObject({approvedBy:'高級人民法院',stage:'死緩考驗'})
    expect(q.order).toBeUndefined()
    expect(p.death).toBeUndefined()
    expect(c.service!.by).not.toBe(p.id)
    const other=hearings.find(a=>a.person===c.service!.by)!.court!
    expect(other.indictment).toMatchObject({offense:'濫用職權',cents:0,included:[],loss:c.damage!.loss})
    return
  }
  expect(q).toMatchObject({approvedBy:'最高人民法院',stage:'終結'})
  expect(q.finalDay!).toBeGreaterThan(q.judgments[1].day)
  expect(q.order!).toBeGreaterThan(q.finalDay!)
  expect(facts[q.orderSource!].links).toContain(q.approvalSource)
  expect(q.executed).toBe(q.order!+1)
  expect(p.death).toMatchObject({cause:'司法執行',at:periodOf(q.executed!)})
  const death=facts[p.death!.source],execution=facts[death.links![0]]
  const check=execution.links!.map(k=>facts[k]).find(f=>f.kind==='執行前查核')!
  expect(death.day).toBe(q.executed)
  expect(execution.kind).toBe('執行死刑')
  expect(check.day).toBe(q.executed)
  expect(check.links).toContain(q.orderSource)
})

test('受控同額但約定事成才給付。未通過驗收，零收款僅就放行事故判刑',()=>{
  const {s,d,mine}=run('事成酬謝')
  expect(d).toMatchObject({stage:'失約',cents:324_962_668})
  expect(d.paid).toBeUndefined()
  expect(receiptLedger(s)).toEqual([])
  expect(mine).toHaveLength(1)
  const q=mine[0].court!
  expect(q.indictment).toMatchObject({offense:'濫用職權',cents:0,included:[]})
  expect(q.judgments.map(j=>j.kind)).toEqual(['有期徒刑','有期徒刑'])
})

test('受控同額已實收。收到複測即停用檢修，不推定有事故或特別重大損失',()=>{
  const {s,c,d}=run('停用檢修')
  expect(c.damage).toBeUndefined()
  expect(receiptLedger(s)).toMatchObject([{receipt:d.paid,paid:324_962_668}])
  expect(Object.values(s.cases.files).some(f=>f.origins.some(o=>o.cause==='事故'))).toBe(false)
})

test('受控同額提前一期接洽即被查獲。前案已判給付，後發事故不得重複計贓',()=>{
  const {s,p,d,c,mine}=run('提前一期')
  expect(mine).toHaveLength(2)
  const [first,later]=mine.map(h=>h.court!)
  expect(periodOf(first.finalDay!)).toBeLessThan(c.damage!.at)
  expect(first.indictment).toMatchObject({offense:'受賄',included:[d.paid],cents:324_962_668})
  expect(later.indictment).toMatchObject({offense:'濫用職權',included:[],cents:0,loss:c.damage!.loss})
  expect([first,later].map(q=>q.judgments.map(j=>j.kind))).toEqual([
    ['有期徒刑','有期徒刑'],['有期徒刑','有期徒刑']])
  expect(receiptLedger(s)).toMatchObject([{receipt:d.paid,included:324_962_668}])
  expect(p.death).toBeUndefined()
})
