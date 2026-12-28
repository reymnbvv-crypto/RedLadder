import {expect,test} from 'vitest'
import {resolveAuthority, officeAt} from '../packages/domain/offices.ts'
import {getDueEvents} from '../packages/runtime/calendar.ts'
import {procedureAt, shortlist} from '../packages/runtime/appointment.ts'
import {agenda, start, advance, replay, explainOutcome} from '../packages/runtime/replay.ts'

const end='2003-06-15'
const at=(id:string)=>agenda.find(e=>e.id===id)!
test('日程依時點、前提及固定編號排序，先後倒置、重號與循環皆攔截',()=>{
  const a=at('offer')
  const b={...a,id:'a',needs:[a.id]}
  const c={...a,id:'c'}
  expect(getDueEvents([b,a,c],[],a).map(e=>e.id)).toEqual(['c',a.id,'a'])
  expect(getDueEvents([b,c,a],['c',a.id],a)).toEqual([b])
  expect(()=>getDueEvents([b],[],a)).toThrow(/前提/)
  expect(()=>getDueEvents([a,a],[],a)).toThrow(/重複/)
  expect(()=>getDueEvents([a,{...b,order:0}],[],a)).toThrow(/倒置/)
  expect(()=>getDueEvents([b,{...a,needs:['a']}],[],a)).toThrow(/循環/)
  expect(()=>replay('2003-02-29')).toThrow(/日期/)
})
test('遇到選擇先停，逐筆及快轉一致，不能回寫原局或重複生效',()=>{
  const initial=start()
  const paused=advance(initial,end)
  expect(paused.pending).toBe('offer')
  expect(paused.log).toEqual([])
  const fast=advance(paused,end,'promote')
  let steps=advance(paused,at('offer'),'promote')
  for(const e of agenda)steps=advance(steps,e)
  expect(advance(steps,end)).toEqual(fast)
  expect(advance(fast,end)).toEqual(fast)
  expect(fast.log.map(e=>e.id)).toEqual(agenda.map(e=>e.id))
  expect(initial).toEqual(start())
  expect(()=>advance(fast,end,'direct')).toThrow(/對照局/)
  expect(()=>advance(fast,at('offer'))).toThrow(/重播/)
  expect(()=>advance({...paused,rules:'other'},end,'direct')).toThrow(/版本/)
})
test('十年後僅補足的必要履歷改變資格，原任調離、河北任免與會期相同',()=>{
  const normal=replay(end)
  const promoted=replay(end,'promote')
  expect(normal.installed).toBe('b')
  expect(promoted.installed).toBe('a')
  expect(promoted.selection?.list[1]).toMatchObject({admitted:true,changed:true,records:['county-term']})
  expect(promoted.selection?.nominator).toBe('prefect')
  expect(explainOutcome(promoted,'assume').map(e=>e.id)).toEqual(['offer','approval','serve','credit','leave','nominate','decide','assume'])
  expect(explainOutcome(normal,'assume').map(e=>e.id)).toEqual(['leave','nominate','decide','assume'])
  for(const id of ['leave','parallel'])expect(normal.log.find(e=>e.id===id)).toEqual(promoted.log.find(e=>e.id===id))
  expect(normal.log.at(-1)).toMatchObject({day:end,actor:'b'})
  expect(promoted.log.at(-1)).toMatchObject({day:end,actor:'a'})
})
test('推薦、獲准、到職、補足資格、當選分開處理',()=>{
  const rejected=replay(end,'rejected')
  const absent=replay(end,'noStart')
  expect(rejected).toMatchObject({supported:true,appointed:false})
  expect(absent).toMatchObject({supported:true,appointed:true})
  for(const s of [rejected,absent,replay(end,'promote',{equivalent:true})]){
    expect(s.decision?.contender).toBeUndefined()
    expect(s.installed).toBe('b')
    expect(explainOutcome(s,'assume').some(e=>e.id==='offer')).toBe(false)
  }
  const lost=replay(end,'promote',{votes:50})
  expect(lost.decision).toMatchObject({winner:'b',contender:'a',votes:50})
  expect(lost.log.find(e=>e.id==='assume')?.changed).toBe(false)
  expect(replay(end,'promote',{votes:51}).installed).toBe('a')
  expect(()=>replay(end,'direct',{votes:101})).toThrow(/票數/)
})
test('本人直接參選、屆中調離與正式換屆適用不同程序，缺規則與規則衝突拒絕任命',()=>{
  const mid=replay(end,'direct')
  const regular=replay(end,'direct',{vacancy:'任期屆滿'})
  expect(explainOutcome(mid,'assume').map(e=>e.id)).toEqual(['leave','run','nominate','decide','assume'])
  expect(mid).toMatchObject({installed:'player',procedure:{decide:'interim'}})
  expect(regular).toMatchObject({installed:'player',procedure:{decide:'vote'}})
  const p=mid.procedure!
  expect(()=>procedureAt('mayor','屆中調離',p.until)).toThrow(/缺漏/)
  expect(()=>procedureAt('mayor','屆中調離',end,[p,p])).toThrow(/互斥/)
  expect(()=>shortlist(mid.book,p,end,'direct')).toThrow(/缺額/)
  const vacant=replay(at('leave'))
  expect(()=>shortlist(vacant.book,{...p,requiredPost:'mayor'},at('leave').day,'promote')).toThrow(/原定任職前提/)
})
test('先離任再授權，公文留前任簽名，任命未生效不可用權，通知另有日期',()=>{
  const left=replay(at('leave'))
  expect(officeAt(left.book,'mayor',left.time.day).status).toBe('確定空缺')
  expect(left.file.owner).toBeUndefined()
  const waiting=replay('2003-06-07','promote')
  expect(waiting.decision?.winner).toBe('a')
  expect(waiting.installed).toBeUndefined()
  expect(waiting.file).toEqual({signer:'old',owner:'acting',delegate:'acting'})
  expect(resolveAuthority(waiting.book,'mayor',waiting.time.day,'覆核').actor).toBeNull()
  const installed=advance(waiting,'2003-06-08')
  expect(installed.file.owner).toBe('a')
  expect(installed.notified).toBeUndefined()
  const final=advance(installed,end)
  expect(final.notified).toBe('a')
  expect(final.file).toEqual({signer:'old',delegate:'acting',owner:'a',recipient:'a',reviewer:'a'})
})
test('缺覆核權時整段交接不生效，原局與紙本責任不變',()=>{
  const prior=replay('2003-06-07')
  prior.book.seats.find(s=>s.id==='mayor')!.powers=['收文','主持會議']
  const backup=structuredClone(prior)
  expect(()=>advance(prior,end)).toThrow(/職掌/)
  expect(prior).toEqual(backup)
})
test('人際種子只改變反應，無介入時不影響重要人事或職權',()=>{
  const a=replay(end)
  const b=replay(end,'control',{seed:8})
  expect(a.reaction).not.toEqual(b.reaction)
  expect(a.log).toEqual(b.log)
  expect(a.book).toEqual(b.book)
})
