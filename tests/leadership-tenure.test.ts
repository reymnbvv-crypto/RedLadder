import {expect,test} from 'vitest'
import {initialize,scheduleRetirement} from '../packages/career/officials/generation.ts'
import {leave,index,regionId,recordResult,retireTick,reviewContinuation,staffStep,termCalendar,type Hooks} from '../packages/career/officials.ts'
import {roomToServe} from '../packages/career/officials/appointments.ts'
import {retirementForecast} from '../packages/career/separation.ts'
import {personPost,type Society} from '../packages/career/society.ts'
import {sanctionTick} from '../packages/career/sanctions.ts'

const h:Hooks={event:()=>{},newcomer:()=>{},family:()=>0}
function context(year:number,grade=6){
  const t=(year-1979)*24
  const w=initialize(65,t,undefined,true)
  const s=index(w).byGrade[grade].find(x=>x.party&&x.place!==regionId('central')&&(grade>6||x.chief))!
  const p=w.people[s.person!]
  w.player=p.id
  w.difficulty='標準'
  w.departures[p.retire]=w.departures[p.retire].filter(id=>id!==p.id)
  const birth=t+12-(grade===6?60*24:retireTick(0,'男',grade,true))
  Object.assign(p,{sex:'男',birth,retire:t+12,party:true,partyFrom:t-360,merit:90,trust:80,integrity:76})
  p.terms.at(-1)!.from=t-90
  recordResult(p,t-3,p.field,true,true)
  scheduleRetirement(w,p)
  return {w,p,s,t}
}
test('市委書記臨近原定到齡仍可升任，交接當日已到齡不得調任',()=>{
  const {w,p,t}=context(2010)
  expect(roomToServe(w,p,6,t+2)).toBe(false)
  expect(roomToServe(w,p,7,t+2)).toBe(true)
  expect(roomToServe(w,p,7,t+12)).toBe(false)
})
test.each([[1980,6,0],[1991,6,24],[2010,6,0],[1991,7,48],[2010,7,24]])('%i 年 %i 級限期留任，舊日程撤銷且不得自動續辦',(year,grade,extension)=>{
  const {w,p,s,t}=context(year,grade)
  const original=p.retire
  reviewContinuation(w,s,p,h)
  expect(p.retire).toBe(original+extension)
  expect(retirementForecast(p,t)).toBe(p.retire)
  expect(w.departures[p.retire].filter(id=>id===p.id)).toHaveLength(1)
  if(!extension)return
  expect(w.departures[original]).not.toContain(p.id)
  expect(p.terms.at(-1)?.extension).toMatchObject({from:original,until:p.retire,at:t})
  w.t=original+extension-12
  reviewContinuation(w,s,p,h)
  expect(p.retire).toBe(original+extension)
  expect(roomToServe(w,p,grade,w.t+2)).toBe(false)
})
test('審查中或組織部實任缺位不自動晚退',()=>{
  const {w,p,s}=context(2010,7)
  reviewContinuation(w,s,p,{...h,underInquiry:id=>id===p.id})
  expect(p.terms.at(-1)?.extension).toBeUndefined()
  index(w).byPlaceGrade[regionId('central')][8].find(x=>x.field==='組織')!.person=null
  reviewContinuation(w,s,p,h)
  expect(p.terms.at(-1)?.extension).toBeUndefined()
})
test('換屆先退居二線，交職當期不領退休身分，到齡才記一次退休',()=>{
  const {w,p,s,t}=context(2010)
  const handoff=termCalendar(s,t)!.next
  w.t=handoff-1
  p.retire=handoff+8
  staffStep(w,handoff,h)
  const society={w,cases:{}} as Society
  sanctionTick(society)
  expect(p.seat).toBeNull()
  expect(p.terms.at(-1)?.to).toBe(handoff)
  expect(personPost(w,p)).toBe('退居二線')
  expect(w.reassignments).toContain(p.id)
  w.reassignments=[p.id] // 本例只核對此人。同期可能有其他待職者也到齡。
  const count=w.totals.retired
  w.t=p.retire
  sanctionTick(society)
  sanctionTick(society)
  expect(w.totals.retired).toBe(count+1)
  expect(p.departure).toEqual({at:p.retire,reason:'退休'})
})

test('女幹部依新職的到齡條件核算，留任後卸任不攜走原職批件',()=>{
  const {w,p,s,t}=context(2018,7)
  const org=index(w).byPlaceGrade[regionId('central')][8].find(x=>x.field==='組織')!
  w.spouse=org.person!
  reviewContinuation(w,s,p,h)
  expect(p.terms.at(-1)?.extension).toBeUndefined()
  delete w.spouse
  reviewContinuation(w,s,p,h)
  expect(p.retire).toBe(t+36)
  w.t=t+18
  leave(w,p)
  expect(p.retire).toBe(w.t+1)
  expect(w.departures[t+36]).not.toContain(p.id)
  const woman={...p,sex:'女' as const,grade:2,birth:t+12-55*24,retire:t+12,terms:[]}
  expect(roomToServe(w,woman,3,t+2)).toBe(true)
})
