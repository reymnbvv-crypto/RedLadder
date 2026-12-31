import {expect,test} from 'vitest'
import {dossier,evaluate,priority} from '../packages/career/officials/appointments.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {assessmentDimensions,type AssessmentDimension,type Hooks,type OfficeWorld} from '../packages/career/officials/model.ts'
import {assessmentSummary,recordResult,shortlist} from '../packages/career/officials/review.ts'

const t=960
const world=initialize(173,t,undefined,true)
const hooks:Hooks={newcomer:()=>{},event:()=>{},family:()=>0}

function subject(source:OfficeWorld=world){
  const s=source.seats.find(x=>x.grade===3&&!x.party&&x.field==='工業'&&x.person!==null)!
  const p=structuredClone(source.people[s.person!])
  const w={...source,people:source.people.slice(),player:p.id}
  w.people[p.id]=p
  const chief=w.seats.find(x=>x.place===s.place&&x.chief&&!x.party)!
  return {w,p,chief}
}

test('只讀本人近三年核實紀錄，不把個性、旁人經歷、未來或歷年代表作當成新卷',()=>{
  const {w,p}=subject()
  p.goal='培養後進';p.integrity=100
  const other=structuredClone(w.people[p.id+1])
  w.people[other.id]=other
  recordResult(other,t,'財政',true,true)
  recordResult(p,t-72,'財政',true,true)
  expect(assessmentSummary(w)).toEqual([])
  recordResult(p,t-11,'工業',true,false)
  recordResult(p,t-9,'財政',true,true)
  recordResult(p,t-8,'民政',false,false)
  recordResult(p,t-7,'綜合',true,true,'穩定')
  recordResult(p,t-6,'工業',true,false,'改革')
  recordResult(p,t-5,'水利',false,true,'危機處置')
  recordResult(p,t-4,'組織',true,false)
  recordResult(p,t-3,'組織',true,false,'培養幹部')
  recordResult(p,t-2,'紀檢監察',true,true)
  recordResult(p,t+1,'民政',true,true)
  const before=structuredClone(p),rows=assessmentSummary(w)
  expect(rows.map(r=>r.label)).toEqual(assessmentDimensions)
  expect(rows.find(r=>r.label==='民生')?.value).toContain('達標 0 件（其中主持 0 件），未達標 1 件')
  expect(rows.find(r=>r.label==='經濟')?.value).toContain('達標 1 件（其中主持 0 件）')
  expect(rows.find(r=>r.label==='廉政履職')?.value).toContain('達標 1 件（其中主持 1 件）')
  expect(assessmentSummary({...w,player:null})).toEqual([])
  expect(assessmentSummary({...w,national:false})).toEqual([])
  expect(p).toEqual(before)
})

test.each(assessmentDimensions)('考察重點為「%s」時，同業務線另案只算一般工作，未達標不列為成果',dimension=>{
  const {w,p,chief}=subject()
  const compare=(topic:AssessmentDimension,success=true)=>{
    const candidate=structuredClone(p)
    recordResult(candidate,t-3,'水利',success,false,topic)
    return dossier(w,candidate,chief,t,dimension)
  }
  const matched=compare(dimension),other=compare(dimension==='財政'?'改革':'財政')
  expect(matched.file).toBe(2)
  expect(other.file).toBe(1)
  expect(matched.selection).toBeGreaterThan(other.selection)
  expect(compare(dimension,false)).toMatchObject({file:0,failed:1,ability:false})
})

test('同一件調度驗收只入一卷，初評與補查均不重複疊加業務、危機和任期證明',()=>{
  const {w,p,chief}=subject()
  const s={...chief,person:null,opening:{since:t,next:t,agent:null,expires:t+12,priority:'民生安全'}}
  recordResult(p,t-2,'水利',true,true,'危機處置')
  const row=evaluate(w,p,s,t)
  const contest=shortlist(w,s,[row],{...hooks,evidence:()=>3})
  expect(contest.candidates[0].record?.file).toBe(3)
  expect(p.results).toHaveLength(1)
  expect(assessmentSummary(w).map(r=>r.label)).toEqual(['危機處置'])
  const old=dossier(w,p,s,t+70,'危機處置')
  expect(old.file).toBe(0)
  expect(old.selection).toBeGreaterThan(dossier(w,p,s,t+70,'改革').selection)
  expect(dossier(w,p,s,t+238,'危機處置')).toEqual(dossier(w,p,s,t+238,'改革'))
})

test('地方經濟與穩定依弱項擇一，中央同屬綜合的計畫與司法職缺也有不同需求',()=>{
  const {w,p,chief}=subject()
  const needs=(economy:number,stability:number)=>({...hooks,needs:()=>({budget:60,safety:60,work:60,service:60,support:60,economy,stability})})
  expect(priority(w,chief,needs(26,21))).toBe('穩定')
  expect(priority(w,chief,needs(21,26))).toBe('經濟')
  const planning=w.seats.find(s=>s.agency==='planning')!,court=w.seats.find(s=>s.agency==='court')!
  recordResult(p,t,'綜合',true,true,'改革')
  expect(dossier(w,p,planning,t,'對口實績').file).toBeGreaterThan(dossier(w,p,court,t,'對口實績').file)
})

test('試玩原有四欄紀錄、初評分數與補查權重維持舊制',()=>{
  const {w,p,chief}=subject(initialize(173,t))
  const branch=structuredClone(p)
  recordResult(p,t-4,'工業',true,true)
  recordResult(branch,t-4,'工業',true,true,'財政')
  expect(p.results).toEqual([[t-4,'工業',true,true]])
  expect(dossier(w,p,chief,t,'財力整頓')).toEqual(dossier(w,branch,chief,t,'財力整頓'))
  expect(evaluate(w,p,chief,t,'財力整頓')).toEqual(evaluate(w,branch,chief,t,'財力整頓'))
})
