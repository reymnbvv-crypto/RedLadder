import {expect,test} from 'vitest'
import {casesTick,newCases} from '../packages/career/cases.ts'
import {inspectOrigins} from '../packages/career/detection.ts'
import {collect,duty,firm,known,officer,readFile,record,relative,unit} from '../packages/career/events.ts'
import {
  initInspectionCareer,inspectionCareerTick,inspectionMission,inspectors,newInspectionCareer
} from '../packages/career/inspectionCareer.ts'
import {index,prefecture,province,regionKey} from '../packages/career/officials/regions.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {civilDay,dayLabel,firstDay,periodOf} from '../packages/career/time.ts'
import {
  newVisits,visitAction,visitBusinessBarred,visitBusy,visitConflict,visitDue,visitSchema,visitTick,visitView,type VisitAction
} from '../packages/career/visit.ts'
import {launch} from '../packages/career/works.ts'

const base=newSociety(383)
const target=0,city=prefecture[target],region=province[target]
function scene(iso='2019-03-01'){
  const s=structuredClone(base)
  s.w.t=periodOf(civilDay(iso))
  for(const p of s.w.people){p.retire+=s.w.t;p.training=16}
  s.inspectionCareer=newInspectionCareer()
  initInspectionCareer(s)
  // 本組測例派往鳳陽，先固定省組長為外縣籍。地域迴避另作配對。
  s.w.people[title(s,region)].home=9
  s.patrol=newVisits()
  return s
}
const manager=(s:Society)=>index(s.w).byPlace[target].find(x=>x.party&&x.chief)!.person!
const local=(s:Society,field='財政')=>index(s.w).byPlace[target].find(x=>x.field===field&&!x.party&&x.grade===0&&x.person!==null)!.person!
const title=(s:Society,sender:number,which:'黨紀'|'監察'='黨紀',role:'主管'|'派駐'='主管')=>
  inspectors(s,sender,role).find(p=>which==='黨紀'?p.track==='紀檢':p.track==='監察')!.person
function send(s:Society,sender=region,special=false,track:'黨紀'|'監察'='監察'){
  const station=sender===target,kind=station?'派駐':sender===region?'巡視':'巡察'
  const id=station?title(s,target,track,'派駐'):title(s,sender)
  const label=station?'財政部門 · 派駐':'鳳陽縣 · '+(special?'工程專項':'')+kind
  const choice=visitView(s,id).offers.find(x=>x.label.endsWith(label))!
  expect(choice,label).toBeDefined()
  visitAction(s,choice.action,id)
  const v=s.patrol.rows[s.patrol.active[0]]
  expect(v.target).toBe(target)
  expect(v.kind).toBe(kind)
  expect(v.team[0].person).toBe(id)
  return {id,v}
}
function action(s:Society,id:number,mode:VisitAction['mode']){
  const item=visitView(s,id).tasks.flatMap(x=>x.actions).find(x=>x.action.mode===mode)
  if(!item)throw Error(id+' 無此操作 '+mode)
  return item.action
}
const run=(s:Society,id:number,mode:VisitAction['mode'])=>visitAction(s,action(s,id,mode),id)
function next(s:Society,n=1){
  for(let i=0;i<n;i++){
    s.w.t++
    inspectionCareerTick(s)
    visitTick(s)
  }
}
function report(s:Society,id:number){
  run(s,id,'接待群眾')
  run(s,id,'查閱資料')
  run(s,id,'提出報告')
  next(s)
}
function bill(s:Society,person=local(s),id='代付醫療費'){
  const from=firm('承包商'),to=unit('醫院'),benefit=relative(person,'父親'),actors=[from,to,benefit]
  record(s,{id,at:s.w.t,kind:'第三方代付',text:'私下代付父親住院費。',actors,place:regionKey(target),
    payment:{from,to,benefit,cents:7200}},actors)
}
// 同版配對，只挑一個會在本次巡視取得該原件的種子。抽樣不影響受測局。
function found(s:Society,fact='代付醫療費'){
  for(let seed=1;seed<=100;seed++){
    const probe={...s,w:{...s.w,seed},cases:newCases()}
    if(inspectOrigins(probe,target,'巡視').some(o=>o.fact===fact)){s.w.seed=seed;return}
  }
  throw Error('未取得指定原件')
}
test('省級巡視、市縣巡察及行政監察派駐分別核對有效制度與轄區',()=>{
  const old=scene('1991-05-01')
  expect(visitView(old,title(old,region)).offers).toHaveLength(0)
  expect(visitView(old,title(old,target,'監察','派駐')).offers.some(x=>x.label.endsWith('派駐'))).toBe(true)
  const before=scene('2016-09-01')
  expect(visitView(before,title(before,city)).offers.some(x=>x.label.endsWith('巡察'))).toBe(false)
  const s=scene()
  const central=visitView(s,title(s,region)).offers
  expect(central.some(x=>x.label.includes('福建省'))).toBe(false)
  expect(central.some(x=>x.label.endsWith('工程專項巡視'))).toBe(true)
  expect(visitView(s,title(s,city)).offers.filter(x=>x.label.endsWith('巡察')).every(x=>x.label.includes('滁州市'))).toBe(true)
  expect(visitView(s,title(s,target)).offers.some(x=>x.label.includes('部門 · 巡察'))).toBe(true)
  expect(visitView(s,local(s)).offers).toEqual([])
})
test('代付只以巡視待核摘要入卷，報告無立案權，移交後收回團員授權並強制收件',()=>{
  const s=scene(),{id,v}=send(s),who=local(s),leader=manager(s)
  bill(s,who)
  found(s)
  const before=structuredClone(s.book.facts['代付醫療費'])
  expect(v.team.map(m=>m.role)).toEqual(['組長','副組長','組員'])
  for(const m of v.team){
    expect(duty(s,v.folder,m.person)).toBe('巡視')
    expect(inspectionMission(s,m.person)?.source).toBe(v.folder)
    expect(visitBusy(s,m.person)).toBe(true)
    expect(visitView(s,m.person).offers).toHaveLength(0)
  }
  run(s,id,'查閱資料')
  expect(v.leads).toHaveLength(1)
  expect(visitView(s,id).tasks[0].records.join('')).toContain('第三方代付')
  expect(JSON.stringify(visitView(s,id))).not.toContain('私下代付父親')
  for(const person of [who,leader]){
    expect(JSON.stringify(visitView(s,person))).not.toMatch(/代付|醫院|承包商|父親|待核材料/)
    expect(known(s,officer(person),'代付醫療費')).toEqual([])
    expect(()=>readFile(s,v.folder,person)).toThrow()
  }
  expect(()=>collect(s,v.folder,id,{id:'調查證物',at:s.w.t,kind:'原件',fact:'代付醫療費',text:'',source:'原件',audience:['調查']})).toThrow()
  run(s,id,'接待群眾')
  run(s,id,'提出報告')
  expect(v.phase).toBe('報告')
  expect(s.cases.active).toEqual([])
  next(s)
  expect(v.phase).toBe('移交')
  const handoff=action(s,id,'移交')
  expect(()=>visitAction(s,handoff,v.team[1].person)).toThrow()
  visitAction(s,handoff,id)
  expect(()=>visitAction(s,handoff,id)).toThrow()
  expect(v.transfers).toHaveLength(1)
  expect(s.cases.active).toEqual([])
  expect(s.book.facts[v.transfers[0]].links).toEqual(['代付醫療費'])
  casesTick(s)
  const c=s.cases.files[s.cases.byFact[v.transfers[0]][0]]
  expect(c.origins[0]).toMatchObject({subject:who,mandatory:true,issue:'違規收受',cause:'巡視'})
  expect(c.filed).toBeUndefined()
  for(const m of v.team){
    expect(visitBusy(s,m.person)).toBe(false)
    expect(visitConflict(s,m.person,c)).toBe(true)
    expect(()=>readFile(s,v.id,m.person)).toThrow()
    expect(()=>readFile(s,c.id,m.person)).toThrow()
  }
  expect(s.book.facts['代付醫療費']).toEqual(before)
  next(s)
  expect(v.progressDay).toBe(firstDay(s.w.t))
})
test('省級巡視限定專項工程，未被選中的獨立代付款保留後續核對機會',()=>{
  const s=scene(),{id,v}=send(s,region,true),who=local(s)
  launch(s,target,0,s.w.people[who],1)
  record(s,{id:'隱患',kind:'隱患未報',work:0,subject:who,place:regionKey(target),actors:[officer(who)],text:'隱患',at:s.w.t})
  bill(s,who)
  found(s,'隱患')
  run(s,id,'走訪工程')
  run(s,id,'查閱資料')
  expect(v.leads.map(x=>x.fact)).toEqual(['隱患'])
  const watch=Object.values(s.cases.watch.pool)
  expect(watch.find(l=>l.origin.fact==='代付醫療費')!.inspected).toBeUndefined()
  expect(s.cases.watch.stats.opportunities).toBe(1)
})

test('市級巡察按本次授權移交，組員不能自行提報或變更對象',()=>{
  const s=scene(),{id,v}=send(s,city)
  const first=action(s,id,'接待群眾')
  const before=JSON.stringify(s.patrol)
  expect(visitSchema.safeParse({...first,target:3}).success).toBe(false)
  expect(()=>visitAction(s,{...first,mode:'立案'} as unknown as VisitAction,id)).toThrow()
  expect(()=>visitAction(s,{...first,id:'__proto__'},id)).toThrow()
  expect(()=>visitAction(s,first,manager(s))).toThrow()
  expect(JSON.stringify(s.patrol)).toBe(before)
  bill(s)
  found(s)
  visitAction(s,first,id)
  expect(()=>visitAction(s,first,id)).toThrow()
  run(s,id,'查閱資料')
  const sendReport=action(s,id,'提出報告')
  expect(()=>visitAction(s,sendReport,v.team[2].person)).toThrow()
  visitAction(s,sendReport,id)
  next(s)
  expect(v.calendar).toContain('劇本排程')
  run(s,id,'移交')
  casesTick(s)
  expect(s.book.facts[v.transfers[0]].kind).toBe('巡察移交')
  expect(s.cases.watch.stats.mandatory).toBe(1)
})
test('派駐只監督駐在部門，負責人不得分管當地業務，移交後退出本次派駐',()=>{
  const s=scene(),{id,v}=send(s,target),other=local(s,'水利')
  expect(visitBusinessBarred(s,id,target,'財政')).toBe(true)
  expect(visitBusinessBarred(s,id,target,'水利')).toBe(false)
  expect(visitBusinessBarred(s,id,city,'財政')).toBe(false)
  expect(visitBusinessBarred(s,v.team[1].person,target,'財政')).toBe(false)
  bill(s)
  bill(s,other,'水利代付')
  found(s)
  report(s,id)
  expect(v.leads.map(o=>o.fact)).toEqual(['代付醫療費'])
  expect(Object.values(s.cases.watch.pool).find(x=>x.origin.fact==='水利代付')!.inspected).toBeUndefined()
  run(s,id,'移交')
  casesTick(s)
  expect(s.book.facts[v.transfers[0]].kind).toBe('派駐移交')
  expect(s.cases.files[s.cases.byFact[v.transfers[0]][0]].origins[0]).toMatchObject({cause:'主動監督',mandatory:true})
  expect(visitBusinessBarred(s,id,target)).toBe(false)
})
test('配偶涉案時跳過該件，不占抽查機會。提出迴避後不能憑原令重讀巡視卷',()=>{
  const s=scene(),{id,v}=send(s),deputy=v.team[1].person
  s.w.player=deputy
  s.w.spouse=local(s)
  bill(s)
  found(s)
  run(s,id,'查閱資料')
  expect(v.leads).toHaveLength(0)
  expect(s.cases.watch.stats.opportunities).toBe(0)
  const pending=action(s,deputy,'接待群眾')
  run(s,deputy,'申請迴避')
  expect(inspectionMission(s,deputy)).toBeUndefined()
  expect(()=>visitAction(s,pending,deputy)).toThrow()
  expect(()=>readFile(s,v.folder,deputy)).toThrow()
  expect(visitView(s,deputy).tasks[0].role).toBe('已交回任務')
  expect(inspectOrigins(s,target,'巡視').map(o=>o.fact)).toEqual(['代付醫療費'])
})
test('組長調離後舊操作立即失效，已取得的原件由派出機關接續移交',()=>{
  const s=scene(),{id,v}=send(s)
  bill(s)
  found(s)
  run(s,id,'查閱資料')
  const a=action(s,id,'接待群眾'),term=s.w.people[id].terms.at(-1)!
  term.to=s.w.t
  expect(()=>visitAction(s,a,id)).toThrow()
  expect(visitBusy(s,id)).toBe(false)
  expect(()=>readFile(s,v.id,id)).toThrow()
  next(s,4)
  expect(v.transfers).toHaveLength(1)
  expect(v.team.every(m=>m.left!==undefined)).toBe(true)
  expect(s.book.facts[v.transfers[0]].links).toEqual(['代付醫療費'])
})
test('對巡視組要求隱匿的施壓另案收件，原案仍須依據原件獨立移交',()=>{
  const s=scene(),{id,v}=send(s),head=manager(s)
  bill(s)
  found(s)
  run(s,head,'陳述現況')
  run(s,head,'要求隱匿')
  expect(visitView(s,head).tasks[0].actions.map(x=>x.action.mode)).not.toContain('要求隱匿')
  report(s,id)
  run(s,id,'移交')
  casesTick(s)
  const issues=Object.values(s.cases.files).flatMap(c=>c.origins)
  expect(issues).toHaveLength(2)
  expect(issues.find(o=>o.issue==='干預案件')).toMatchObject({subject:head,mandatory:true})
  expect(issues.find(o=>o.issue==='違規收受')).toMatchObject({subject:local(s),mandatory:true})
  expect(s.book.facts['代付醫療費'].payment?.cents).toBe(7200)
})
test('整改責任交接不移轉涉案原件，回訪另組另卷，按實際預算和指標確認成效',()=>{
  const s=scene(),{id,v}=send(s),head=manager(s)
  const old={...s.locals[target]}
  run(s,head,'陳述現況')
  report(s,id)
  run(s,id,'移交')
  expect(v.transfers).toHaveLength(0)
  casesTick(s)
  expect(s.cases.active).toHaveLength(0)
  const pending=action(s,head,'提交方案')
  s.w.people[head].terms.at(-1)!.to=s.w.t
  const replacement=index(s.w).byPlace[target].find(x=>x.chief&&!x.party)!.person!
  expect(()=>visitAction(s,pending,head)).toThrow()
  run(s,replacement,'提交方案')
  const preview=visitView(s,replacement).tasks.flatMap(row=>row.actions).find(o=>o.action.mode==='報告整改')
  expect(preview?.detail).toContain('地方財力 '+old.budget+' → '+(old.budget-1)+' 點')
  expect(preview?.detail).toContain('預期公共服務 ↑')
  run(s,replacement,'報告整改')
  expect(s.locals[target].service).toBe(old.service+2)
  expect(s.locals[target].budget).toBe(old.budget-1)
  expect(s.cases.watch.stats.mandatory).toBe(0)
  next(s)
  expect(v.phase).toBe('回訪')
  const returning=v.team.find(m=>m.folder===v.folder)!.person
  expect(v.folder).not.toBe(v.id)
  expect(()=>readFile(s,v.id,returning)).toThrow()
  expect(visitView(s,returning).tasks[0].records.join('')).not.toMatch(/接待群眾|待核材料/)
  run(s,returning,'實地回訪')
  expect(v.phase).toBe('辦結')
  expect(inspectionMission(s,returning)).toBeUndefined()
  expect(visitView(s,replacement).tasks[0].summary).toContain('已核對')
})
test('經費短缺時如實報告，同一不足經兩次回訪移督辦，不生成個人罪名',()=>{
  const s=scene(),{id,v}=send(s),head=manager(s)
  s.locals[target].budget=0
  report(s,id)
  run(s,id,'移交')
  run(s,head,'提交方案')
  for(let pass=1;pass<=2;pass++){
    run(s,head,'報告整改')
    next(s)
    run(s,v.team.find(m=>m.folder===v.folder)!.person,'實地回訪')
    expect(v.visits).toBe(pass)
  }
  expect(v.phase).toBe('督辦')
  expect(s.locals[target].service).toBe(v.before)
  casesTick(s)
  expect(s.cases.active).toEqual([])
  expect(s.cases.watch.stats.mandatory).toBe(0)
})
test('整改與受移交機關回報各從實際通知日起算，工作日可明示調休日',()=>{
  expect(dayLabel(visitDue(civilDay('2023-12-31'),{count:2,unit:'月'}))).toBe('2024-02-29')
  const friday=civilDay('2010-02-05')
  expect(dayLabel(visitDue(friday,{count:1,unit:'工作日'}))).toBe('2010-02-08')
  expect(dayLabel(visitDue(friday,{count:1,unit:'工作日'},{open:[friday+1]}))).toBe('2010-02-06')
  expect(dayLabel(visitDue(friday,{count:1,unit:'工作日'},{closed:[friday+3]}))).toBe('2010-02-09')
  const older=scene('2010-03-01'),a=send(older)
  expect(a.v.phase).toBe('通知')
  expect(visitView(older,a.id).tasks[0].actions.map(x=>x.action.mode)).toEqual(['申請迴避'])
  expect(a.v.entry).toBe(visitDue(firstDay(older.w.t),{count:10,unit:'工作日'}))
  next(older,a.v.next-older.w.t)
  expect(firstDay(older.w.t)).toBeGreaterThanOrEqual(a.v.entry!)
  report(older,a.id)
  expect(a.v.calendar).toContain('週休二日試算')
  expect(a.v.correction).toBe(visitDue(a.v.feedbackDay!,{count:60,unit:'工作日'}))
  run(older,a.id,'移交')
  run(older,manager(older),'提交方案')
  expect(a.v.correction).toBe(visitDue(a.v.planDay!,{count:12,unit:'月'}))
  for(const [iso,correct,progress] of [['2019-03-01',2,3],['2024-03-01',6,6]] as const){
    const s=scene(iso),{id,v}=send(s)
    bill(s)
    found(s)
    report(s,id)
    s.w.t++
    run(s,id,'移交')
    expect(v.transferDay).toBeGreaterThan(v.feedbackDay!)
    expect(v.correction).toBe(visitDue(v.feedbackDay!,{count:correct,unit:'月'}))
    expect(v.progress).toBe(visitDue(v.transferDay!,{count:progress,unit:'月'}))
  }
})
test('自治組隊按半月推進，查閱與存取副本不改變後續任務',()=>{
  const s=scene()
  visitTick(s)
  expect(s.patrol.active).toHaveLength(1)
  const id=s.patrol.active[0],p=s.patrol.rows[id].team[0].person
  const b=structuredClone(s)
  for(let i=0;i<18;i++){
    visitView(s,p)
    visitTick(s)
    next(s)
    next(b)
  }
  expect(s.patrol.rows[id].phase).toBe('辦結')
  expect(s.patrol).toEqual(b.patrol)
  expect(s.book.facts).toEqual(b.book.facts)
  expect(s.locals).toEqual(b.locals)
})

test('籍貫迴避在任務核准前重核，不能沿用原先可選的參組申請',()=>{
  const s=scene(),id=title(s,region)
  const proposal=visitView(s,id).offers.find(x=>x.label.endsWith('鳳陽縣 · 巡視'))!
  s.w.people[id].home=target
  expect(visitView(s,id).offers.some(x=>x.label.endsWith('鳳陽縣 · 巡視'))).toBe(false)
  expect(()=>visitAction(s,proposal.action,id)).toThrow()
  expect(s.patrol.active).toEqual([])
  expect(inspectionMission(s,id)).toBeUndefined()
})
test('2024 年集中整改尚未屆滿，已報階段性成效仍須繼續監督',()=>{
  const s=scene('2024-03-01'),{id,v}=send(s),chief=manager(s)
  report(s,id)
  run(s,id,'移交')
  run(s,chief,'提交方案')
  run(s,chief,'報告整改')
  expect(v.next-s.w.t).toBe(12)
  next(s,11)
  expect(v.visits).toBe(0)
  expect(visitView(s,chief).tasks.find(t=>t.id===v.id)?.due).toContain('集中整改')
  next(s)
  expect(v.visits).toBe(1)
})
test('2022 年後派駐發現線索當期提出處置意見，尚未正式移交不取得辦案權',()=>{
  const s=scene('2024-06-01')
  next(s,2)
  const {id,v}=send(s,target,false,'黨紀')
  bill(s)
  found(s)
  run(s,id,'查閱資料')
  expect(v.leads).toHaveLength(1)
  const opinion=v.minutes.map(k=>s.book.facts[k]).find(f=>f.kind==='派駐處置意見')!
  expect(opinion.links).toEqual(['代付醫療費'])
  expect(opinion.text).toContain(dayLabel(visitDue(firstDay(s.w.t),{count:1,unit:'月'})))
  expect(duty(s,v.id,id)).toBe('巡視')
  expect(s.cases.active).toHaveLength(0)
})

test('任務中配偶出任被巡主官，舊操作即刻失效並撤回常設授權',()=>{
  const s=scene(),{v}=send(s),member=v.team[1].person
  s.w.player=member
  const stale=action(s,member,'接待群眾')
  s.w.spouse=manager(s)
  expect(visitView(s,member).tasks.flatMap(t=>t.actions)).toEqual([])
  expect(()=>readFile(s,v.folder,member)).toThrow()
  expect(()=>visitAction(s,stale,member)).toThrow()
  visitTick(s)
  expect(v.avoid).toContain(member)
  expect(()=>readFile(s,v.folder,member)).toThrow()
})
test('回饋後移交不能再要求隱匿。第一次逾期在補正後留作歷史，不縮短新期限',()=>{
  const s=scene(),{v,id}=send(s),head=manager(s)
  s.w.player=head
  const stale=action(s,head,'要求隱匿')
  report(s,id)
  const card=visitView(s,head).tasks.find(t=>t.id===v.id)!
  expect(card.phase).toBe('移交')
  expect(card.actions.map(o=>o.action.mode)).not.toContain('要求隱匿')
  expect(()=>visitAction(s,stale,head)).toThrow()
  run(s,id,'移交')
  v.correction=firstDay(s.w.t+1)
  next(s,3)
  expect(v.phase).toBe('回訪')
  const late=v.late
  expect(late).toBeDefined()
  run(s,v.team.find(m=>m.folder===v.folder)!.person,'實地回訪')
  expect(v.priorRounds?.at(-1)?.late).toBe(late)
  expect(v.late).toBeUndefined()
  next(s,2)
  expect(v.phase).toBe('整改')
  expect(v.late).toBeUndefined()
})
