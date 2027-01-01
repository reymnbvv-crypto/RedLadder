import {expect,test} from 'vitest'
import {newCases} from '../packages/career/cases.ts'
import {newBook} from '../packages/career/events.ts'
import {canJoin,initInspectionCareer,inspectionPost} from '../packages/career/inspectionCareer.ts'
import {holder,leave,type Hooks} from '../packages/career/officials.ts'
import {dossier,eligibility,nominees,priority} from '../packages/career/officials/appointments.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {recordResult,shortlist} from '../packages/career/officials/review.ts'
import type {Society} from '../packages/career/society.ts'

const hooks:Hooks={event:()=>{},newcomer:()=>{},family:()=>0}

// 固定同一份 1991 年實任名冊和兩名有外調意願的自治幹部。其餘人選列為另案占用，
// 只比較同一人、同一缺在不同徵詢日的結果，不另給推薦、後備資格或指定去向。
function vacancy(agency:string){
  const w=initialize(1,300,undefined,true)
  w.difficulty='標準'
  const s=w.seats.find(q=>q.agency===agency&&q.grade===3)!
  const old=w.seats.find(q=>q.key==='ah-funan/工業/縣工業部門主任/1')!
  const p=holder(w,old,false)!
  leave(w,holder(w,s,false)!)
  const opening=s.opening!
  opening.viaExchange=true
  function report(delay=24,who=p){
    w.t=opening.since+delay
    const busy=new Set(w.people.filter(r=>r.id!==who.id).map(r=>r.id))
    return nominees(w,s,w.t,hooks,busy,[],new Map())
  }
  return {w,s,old,p,opening,report}
}

test.each(['discipline','supervision'])('%s 副處滿一年擴查相近工作，仍按原考題核實，徵詢不改職權',agency=>{
  const {w,s,old,p,opening,report}=vacancy(agency)
  const society={w,book:newBook(),cases:newCases()} as Society
  initInspectionCareer(society)
  const focus=priority(w,s,hooks)
  recordResult(p,269,p.field,true,true)
  // 專項按實際主題，例行工作按原業務線。主持與相近工作可分別有據。
  if(agency==='discipline')recordResult(p,293,p.field,true,false,'組織協調')
  else recordResult(p,293,'財政',true,false)
  const before=structuredClone(p)
  expect(report(23)).toEqual([])
  expect(eligibility(w,p.id,s.id,w.t+2,hooks)).toBe('')
  expect(opening.priority).toBe(focus)
  const rows=report(24)
  expect(rows.map(r=>r.id)).toEqual([p.id])
  const contest=shortlist(w,s,rows,hooks)
  expect(contest.priority).toBe(focus)
  expect(dossier(w,p,s,w.t,focus)).toMatchObject({ledHere:true,span:24,matchedHere:false})
  expect(eligibility(w,p.id,s.id,contest.start,hooks)).toBe('')
  expect(p).toEqual(before)
  expect(holder(w,old,false)).toBe(p)
  expect(s.person).toBeNull()
  expect(inspectionPost(society,p.id)).toBeUndefined()
  expect(canJoin(society,p.id,'專案',s.place)).toBe(false)
  p.holdUntil=contest.start+1
  expect(eligibility(w,p.id,s.id,contest.start,hooks)).toContain('留任')
  expect(report()).toEqual([])
})

test('久缺擴查仍須本級成功、主持和相隔一年，專項不借原業務線充作相近工作',()=>{
  const {p,report}=vacancy('supervision')
  const compare=(span:number,lead:boolean,related?:()=>void)=>{
    p.results=[]
    p.achievements=[]
    recordResult(p,269,p.field,true,lead)
    related?.()
    recordResult(p,269+span,p.field,true,false)
    return report().map(r=>r.id)
  }
  const valid=()=>recordResult(p,281,'組織',true,false)
  expect(compare(24,true,valid)).toEqual([p.id])
  expect(compare(23,true,valid)).toEqual([])
  expect(compare(24,false,valid)).toEqual([])
  expect(compare(24,true)).toEqual([])
  expect(compare(24,true,()=>recordResult(p,281,'財政',false,false))).toEqual([])
  expect(compare(24,true,()=>recordResult(p,281,'財政',true,false,'經濟'))).toEqual([])
  expect(compare(24,true,()=>recordResult(p,281,'財政',true,false,undefined,p.inGrade-1))).toEqual([])
})

test('中央紀委保留培養幹部考題，仍以交接日核足一年黨齡',()=>{
  const {w,s,p,opening,report}=vacancy('discipline')
  opening.priority='培養幹部'
  recordResult(p,269,'綜合',true,true)
  recordResult(p,293,p.field,true,false)
  expect(report(23)).toEqual([])
  const start=opening.since+24+2
  p.partyFrom=start-23
  expect(report(24)).toEqual([])
  expect(eligibility(w,p.id,s.id,start,hooks)).toContain('黨務年資')
  p.partyFrom=start-24
  expect(report(24).map(r=>r.id)).toEqual([p.id])
  expect(opening.priority).toBe('培養幹部')
  expect(dossier(w,p,s,w.t,opening.priority)).toMatchObject({matchedHere:false,ability:false})
})

test.each(['discipline','supervision'])('%s 真正對口可提前徵詢，平調騰出的久缺不能再平調',agency=>{
  const {w,s,p,opening,report}=vacancy(agency)
  recordResult(p,269,p.field,true,true)
  recordResult(p,293,'紀檢監察',true,false,'廉政履職')
  expect(report(23).map(r=>r.id)).toEqual([p.id])
  expect(dossier(w,p,s,w.t,opening.priority!).matchedHere).toBe(true)
  const lateral=holder(w,w.seats.find(q=>q.key==='fj-wuping/綜合/副縣長（綜合）/1')!,false)!
  expect(lateral.grade).toBe(s.grade)
  expect(report(24,lateral)).toEqual([])
  delete opening.viaExchange
  expect(report(24,lateral).map(r=>r.id)).toEqual([lateral.id])
})

test('普通中央機關副處久缺不適用紀檢監察的擴查來源',()=>{
  const {p,report}=vacancy('education')
  recordResult(p,269,'財政',true,true)
  recordResult(p,293,'綜合',true,false)
  expect(report()).toEqual([])
  recordResult(p,294,'文教',true,false)
  expect(report().map(r=>r.id)).toEqual([p.id])
})
