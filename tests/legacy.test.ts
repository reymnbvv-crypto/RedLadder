import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {blocsTick,recruit} from '../packages/career/blocs.ts'
import {casesTick,lodge,notice} from '../packages/career/cases.ts'
import {dealFact,type Deal} from '../packages/career/deals.ts'
import {findings,investigate} from '../packages/career/evidence.ts'
import {firm,inform,known,officer,record,tenure,unit} from '../packages/career/events.ts'
import {start} from '../packages/career/game.ts'
import {answerLegacy,legacyAction,legacyDecision,legacySchema,legacySummary,legacyTick,legacyView,rememberDeparture,type LegacyAction} from '../packages/career/legacy.ts'
import type {Game} from '../packages/career/life.ts'
import {holder,leave,regionKey,staffStep,type Person} from '../packages/career/officials.ts'
import {link,sponsor} from '../packages/career/officials/appointments.ts'
import {hooks,me} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'

const opening=JSON.stringify(start(defaults))
function scene(){
  const g:Game=JSON.parse(opening),{w}=g,p=me(g)
  w.t++
  g.network=undefined
  g.circle=[]
  const peers=w.people.filter(x=>x.seat!==null&&x!==p&&holder(w,w.seats[x.seat],false)===x&&x.retire>w.t+72)
  const q=peers.find(x=>x.grade>=2)!,place=w.seats[q.seat!].place
  const b=peers.find(x=>x.grade<q.grade&&w.seats[x.seat!].place===place)!
  for(const row of [p,q,b]){
    row.links=[]
    delete row.recommend
    row.merit=row.skill=row.trust=100
    row.integrity=90
  }
  q.goal='培養後進'
  link(w,p.id,q.id,'共事')
  link(w,p.id,b.id,'指導','受教')
  return {g,w,p,q,b,place}
}
function retire(g:Game,p:Person,reason:NonNullable<Person['departure']>['reason']='退休'){
  const s=leave(g.w,p)
  p.departure={reason,at:g.w.t}
  return s
}
function action(g:Game,mode:LegacyAction['mode'],id:number){
  const option=legacyView(g).options.find(o=>o.action.mode===mode&&o.action.person===id)
  expect(option,mode+' '+id).toBeDefined()
  return option!.action
}
function oldCase(g:Game,p:Person,deal?:string,attachment?:string){
  const t=g.w.t,place=g.w.seats[p.seat!].place
  const fact='old-source'
  record(g,{id:fact,kind:'先前材料',actors:[unit('舊單位')],at:t,text:'非公開筆錄。',place:regionKey(place),subject:p.id,deal,
    ...(attachment?{links:[attachment],attachments:[attachment]}:{})})
  return lodge(g,{subject:p.id,place,fact,issue:deal?'利益交換':'來源核對',deal,at:t,cause:'舉報',mandatory:true})
}
function next(g:Game,p:Person){
  rememberDeparture(g,p.id)
  const due=Object.entries(g.legacy.due).find(([,ids])=>ids.includes(p.id))!
  g.w.t=+due[0]
  legacyTick(g)
}

test('交接後可按實際往來探訪，不能用舊席位、陌生人、羈押中或死亡人物',()=>{
  const {g,w,p,q}=scene()
  expect(legacyView(g).options).toEqual([])
  expect(()=>legacyAction(g,{type:'legacy',mode:'探望',person:q.id})).toThrow()
  const s=retire(g,p,'開除'),a=action(g,'探望',q.id)
  const old=JSON.stringify(g.legacy)
  expect(legacySchema.safeParse({...a,seat:s.id}).success).toBe(false)
  expect(()=>legacyAction(g,{...a,person:p.id})).toThrow()
  expect(JSON.stringify(g.legacy)).toBe(old)
  legacyAction(g,a)
  const [row]=legacyView(g).records
  expect(known(g,officer(q.id),row.source!)[0].text).toBe(row.text)
  expect(g.book.facts[row.source!].office).toBeUndefined()
  expect(s.person).toBeNull()
  expect(()=>legacyAction(g,a)).toThrow()
  p.custody={from:w.t,kind:'服刑',source:row.source!}
  expect(legacyView(g).options).toEqual([])
  delete p.custody
  p.death={at:w.t,source:row.source!,cause:'疾病'}
  expect(legacyView(g).options).toEqual([])
})
test('舊識自主具名，門生只取得現任者推薦，交接失效且留有新舊原件',()=>{
  const {g,w,p,q,b}=scene()
  const old=retire(g,p)
  legacyAction(g,action(g,'引薦',q.id))
  expect(b.recommend).toEqual({at:w.t,by:q.id})
  expect(sponsor(w,b,w.t)).toBe(q.id)
  expect(old.person).toBeNull()
  expect(w.pending).toContain(old.id)
  const records=legacyView(g).records
  const signed=g.book.facts[records[1].source!]
  expect(signed.links).toEqual([records[0].source])
  expect(signed.office?.holder).toBe(officer(q.id))
  expect(known(g,officer(b.id),records[0].source!)).toEqual([])
  expect(known(g,officer(b.id),signed.id)).toHaveLength(1)
  w.t++
  retire(g,q)
  expect(sponsor(w,b,w.t)).toBeNull()
})
test('現任者可婉拒，又須核實本地任職、迴避、履職限制和後輩的任用限制',()=>{
  const {g,w,p,q,b}=scene()
  retire(g,p,'辭職')
  const a=action(g,'引薦',q.id)
  g.w.spouse=q.id
  expect(()=>legacyAction(g,a)).toThrow()
  delete w.spouse
  q.restrictions=[{scope:'履職',from:w.t,source:'暫停'}]
  expect(()=>legacyAction(g,a)).toThrow()
  delete q.restrictions
  b.restrictions=[{scope:'任用',from:w.t,source:'暫停'}]
  expect(()=>legacyAction(g,a)).toThrow()
  delete b.restrictions
  b.merit=5
  legacyAction(g,a)
  expect(b.recommend).toBeUndefined()
  expect(legacyView(g).records.at(-1)?.text).toContain('婉拒')
})
test('離職後聲望逐年衰退，故交只剩探視機會，帶教不得冒作培訓時數',()=>{
  const {g,w,p,q,b}=scene()
  retire(g,p)
  const a=action(g,'引薦',q.id),hours=b.training
  legacyAction(g,action(g,'指點',b.id))
  expect(b.training).toBe(hours)
  q.retire=b.retire=w.t+720
  w.t+=300
  expect(()=>legacyAction(g,a)).toThrow()
  expect(action(g,'探望',q.id)).toBeDefined()
  expect(legacyView(g).detail.join('')).toContain('疏遠')
})
test('當事人只能就已送達事項說情，受理機關另核干預原件，不調動舊案結果',()=>{
  const {g,w,p,q}=scene(),c=oldCase(g,p)
  retire(g,p)
  expect(legacyView(g).options.some(o=>o.action.mode==='說情')).toBe(false)
  notice(g,c,p.id,'收件通知','請核對有關材料。',firstDay(w.t)+2)
  const a=action(g,'說情',q.id)
  expect(a).toMatchObject({notice:'receipt-1-1'})
  expect(JSON.stringify(legacyView(g))).not.toContain(c.id)
  const original=c.entries.at(-1)!.source!
  if(a.mode==='說情')expect(()=>legacyAction(g,{...a,notice:original})).toThrow()
  expect(JSON.stringify(legacyView(g))).not.toContain('非公開筆錄')
  legacyAction(g,a)
  const pressure=legacyView(g).records[0].source!
  expect(g.book.facts[pressure].links).toContain(original)
  expect(g.book.facts[pressure].office).toBeUndefined()
  expect(g.book.facts[pressure].day).toBe(firstDay(w.t)+2)
  expect(JSON.stringify(legacyView(g))).not.toContain('提交親歷')
  expect(c.pressure).toBeUndefined()
  expect(c.stage).toBe('受理')
  casesTick(g)
  const other=Object.values(g.cases.files).filter(x=>x.subjects.includes(p.id)&&x!==c)
  expect(other).toHaveLength(1)
  const fresh=other[0]
  expect(fresh.origins[0]).toMatchObject({subject:p.id,mandatory:true,issue:'干預案件'})
  expect(fresh.result).toBeUndefined()
  fresh.stage='初核'
  expect(investigate(g,fresh,'職權')).toBeGreaterThan(0)
  expect(findings(g,fresh).some(f=>f.liability==='干預案件')).toBe(true)
})


test('自治退休者透過同一套規則向在任玩家請託，不能代答，附和者也有獨立干預紀錄',()=>{
  const {g,w,p,q,b}=scene(),c=oldCase(g,p)
  notice(g,c,p.id,'受理通知','已收件。')
  retire(g,p)
  p.integrity=20;p.ambition=95
  p.links=p.links.filter(r=>r[2]!==b.id)
  w.player=q.id
  next(g,p)
  const decision=legacyDecision(g)!
  expect(decision.title).toContain('說情')
  expect(legacySummary(g).records.find(r=>r.text===decision.body)?.pending).toBe(true)
  expect(decision.options.every(o=>o.id.startsWith('legacy-'))).toBe(true)
  expect(()=>answerLegacy(g,'legacy-假的回覆')).toThrow()
  const yes=decision.options.find(o=>o.title==='附和')!.id
  answerLegacy(g,yes)
  expect(legacyDecision(g)).toBeNull()
  expect(()=>answerLegacy(g,yes)).toThrow()
  expect(legacySummary(g).records.some(r=>r.pending)).toBe(false)
  const latest=g.book.facts[legacyView(g).records.at(-1)!.source!]
  expect(latest).toMatchObject({kind:'干預案件',subject:q.id,issue:'干預案件',office:{holder:officer(q.id)}})
  expect(g.book.facts[latest.links![0]].subject).toBe(p.id)
  expect(known(g,officer(p.id),latest.id)).toEqual([])
  expect(c.stage).toBe('受理')
})
test('自治引薦也由現任玩家決定。拒絕後不會在同一時點重抽，讀檔後結果一致',()=>{
  const {g,w,p,q,b}=scene()
  p.goal='培養後進'
  retire(g,p)
  w.player=q.id
  rememberDeparture(g,p.id)
  rememberDeparture(g,p.id)
  expect(Object.values(g.legacy.due).flat()).toEqual([p.id])
  const twin:Game=JSON.parse(JSON.stringify(g))
  next(g,p)
  next(twin,twin.w.people[p.id])
  expect(legacyDecision(twin)).toEqual(legacyDecision(g))
  const d=legacyDecision(g)!
  expect(d.title).toContain('引薦')
  answerLegacy(g,d.options[0].id)
  expect(b.recommend).toBeUndefined()
  answerLegacy(twin,d.options[1].id)
  expect(twin.w.people[b.id].recommend?.by).toBe(q.id)
  const before=JSON.stringify(g.legacy)
  legacyTick(g)
  expect(JSON.stringify(g.legacy)).toBe(before)
})
test('舊日競爭者可排擠和施壓，沒有具體材料不創造案件，退讓只限其要求的門生',()=>{
  const {g,w,p,q,b,place}=scene()
  const colleague=w.people.find(x=>x!==p&&x!==q&&x!==b&&x.seat!==null&&w.seats[x.seat].place===place&&
    x.grade>b.grade&&x.retire>w.t+72&&holder(w,w.seats[x.seat],false)===x)!
  link(w,p.id,colleague.id,'共事')
  link(w,p.id,q.id,'競逐')
  q.ambition=95;q.integrity=20
  retire(g,p)
  next(g,p)
  const d=legacyDecision(g)!
  expect(d.title).toContain('排擠')
  expect(legacyView(g).options).toEqual([])
  answerLegacy(g,d.options[1].id)
  expect(legacyView(g).options.some(o=>o.action.mode==='引薦'&&o.action.junior===b.id)).toBe(false)
  expect(action(g,'探望',b.id)).toBeDefined()
  expect(action(g,'指點',b.id)).toBeDefined()
  expect(g.cases.byPerson[p.id]).toBeUndefined()
  expect(g.cases.byPerson[q.id]).toBeUndefined()
  expect(b.recommend).toBeUndefined()
  w.t+=24
  expect(action(g,'引薦',colleague.id)).toBeDefined()
})
function closed(proof:'親歷'|'傳聞'|'已核'){
  const {g,w,p,q,b,place}=scene()
  const d:Deal={id:'former-deal',at:w.t,actor:p.id,broker:q.id,benefit:officer(p.id),partner:firm('甲'),
    until:w.t+24,revision:1,talks:1,next:w.t+1,target:{kind:'資源分配',place,label:'物資'},
    stage:'已約定',started:'同僚引介',demand:'事成酬謝',form:'承諾',cents:0,links:[],office:tenure(w,p)}
  g.deals.rows.push(d)
  const source=dealFact(g,d,'達成約定','私下商議物資條件。',proof==='傳聞'?[officer(p.id),d.partner]:undefined)
  if(proof==='傳聞')inform(g,source,officer(q.id),'傳聞','據說有人參加。')
  const c=oldCase(g,p,d.id,proof==='已核'?source:undefined)
  if(proof==='已核'){
    c.stage='初核'
    investigate(g,c,'談話')
    expect(findings(g,c)[0].facts).toContain(source)
  }
  c.stage='結案';c.closed=w.t;c.result=[]
  g.cases.active=[]
  g.book.signals=[]
  p.links=p.links.filter(r=>r[2]!==b.id)
  link(w,p.id,q.id,'競逐')
  retire(g,p)
  return {g,w,p,q,d,c,source}
}
test('競爭者補送自己親歷的未核原件，機關獨立重查舊案，保存原結論且不洩密',()=>{
  const {g,p,q,d,c,source}=closed('親歷')
  next(g,p)
  const report=g.book.facts[d.reported!]
  expect(report).toMatchObject({kind:'正式反映',subject:p.id,links:[source]})
  expect(known(g,officer(q.id),report.id)).toHaveLength(1)
  expect(known(g,officer(p.id),report.id)).toEqual([])
  expect(legacyView(g).records).toEqual([])
  expect(c.stage).toBe('結案')
  casesTick(g)
  expect(c.reopening).toBe(true)
  expect(c.archived).toHaveLength(1)
  expect(c.origins).toHaveLength(2)
  expect(c.result).toBeUndefined()
  expect(g.cases.stats.reopened).toBe(1)
})
test.each(['傳聞','已核'] as const)('舊卷只有%s材料時不重複立件',proof=>{
  const {g,p,d,c}=closed(proof)
  next(g,p)
  expect(c.stage).toBe('結案')
  expect(d.reported).toBeUndefined()
  expect(g.legacy.submitted).toEqual({})
})


test('一般人事交接會在刪除退休排程前登記故舊往來，再任後再次離職不重複觸發',()=>{
  const g:Game=JSON.parse(opening),{w}=g,t=w.t+1
  const old=w.people.find(p=>p.id!==w.player&&p.seat!==null&&holder(w,w.seats[p.seat],false)===p)!
  old.retire=t
  ;(w.departures[t]??=[]).push(old.id)
  staffStep(w,t,hooks(g,e=>{
    if(e.kind==='退休'||e.kind==='辭職')rememberDeparture(g,e.people[0])
  }))
  expect(old.seat).toBeNull()
  expect(w.departures[t]).toBeUndefined()
  expect(g.legacy.registered[old.id]).toBe(t)
  const former=g.legacy.scheduled[old.id]
  w.t=former-1
  old.departure={at:w.t,reason:'辭職'}
  rememberDeparture(g,old.id)
  const latest=g.legacy.scheduled[old.id]
  expect(latest).toBeGreaterThan(former)
  w.t=former
  legacyTick(g)
  expect(g.legacy.scheduled[old.id]).toBe(latest)
  expect(g.legacy.letters[old.id]).toBeUndefined()
})
test('只有名錄、未實際往來的同事與隱藏的共同盟友都不能替主角出面',()=>{
  const {g,w,p,q}=scene()
  retire(g,p)
  p.links=[]
  g.circle.push({id:q.id,last:w.t,met:w.t,times:0,respect:90,reason:'同單位名錄'})
  g.blocs.byOfficer[p.id]=g.blocs.byOfficer[q.id]=[firm('共同行業')]
  expect(legacyView(g).options).toEqual([])
  expect(()=>legacyAction(g,{type:'legacy',mode:'探望',person:q.id})).toThrow()
  expect(g.legacy.serial).toBe(0)
})


test('卸任後原班底改換受援者，故舊頁沿用本人所收的信，不揭露別人身分',()=>{
  const {g,w,p,q,place}=scene()
  const d:Deal={id:'bloc-origin',at:w.t,actor:p.id,broker:q.id,benefit:officer(p.id),partner:firm('甲'),
    until:w.t+24,revision:1,talks:1,next:w.t+1,target:{kind:'資源分配',place,label:'設備'},
    stage:'已約定',started:'同僚引介',demand:'事成酬謝',form:'承諾',cents:0,links:[],office:tenure(w,p)}
  g.deals.rows.push(d)
  d.agreed=dealFact(g,d,'達成約定','當面商議。')
  recruit(g,d)
  expect(g.blocs.groups[d.partner]?.favored).toBe(p.id)
  retire(g,p)
  w.t+=6-w.t%6
  blocsTick(g)
  expect(g.blocs.groups[d.partner]?.favored).toBe(q.id)
  const [change]=legacyView(g).records
  expect(change.text).toContain('已終止')
  expect(change.text).not.toContain(q.name)
  expect(g.book.facts[change.source!].text).toContain(q.name)
  expect(known(g,officer(p.id),change.source!)[0].text).toBe(change.text)
})
