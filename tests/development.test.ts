import {expect,test} from 'vitest'
import {initialize} from '../packages/career/officials/generation.ts'
import {answerOffer,index,leave,province,recordResult,regionId,reviewDevelopment,staffStep,type Hooks,type OfficeWorld,type Seat} from '../packages/career/officials.ts'
import {evaluate,careerGuidance,developmentRoute,tenureDue} from '../packages/career/officials/appointments.ts'

const hooks:Hooks={newcomer:()=>{},event:()=>{},family:()=>0}
// 1979 入仕，2007 年約 50 歲。隔離原職、任期、原件與現成編制，不推定外部存檔的實際狀況。
function secretary(mode:OfficeWorld['difficulty']='寬鬆'){
  const t=28*24,w=initialize(1979,t,undefined,true)
  const ix=index(w),area=regionId('ah')
  const cities=ix.byGrade[6].filter(s=>s.party&&s.chief&&province[s.place]===area)
  const seat=cities[0],p=w.people[seat.person!]
  w.player=p.id
  w.difficulty=mode
  w.preference='服從安排'
  Object.assign(p,{birth:t-50*24,entered:0,sex:'男',inGrade:t-180,retire:t+240,holdUntil:t-72,
    education:'大學',party:true,partyFrom:24,training:20,skill:96,merit:98,trust:95,integrity:95,ambition:95,field:'綜合',setbacks:2})
  p.terms=[{seat:ix.byGrade[0][0].id,from:0,to:t-180,reason:'報到'},{seat:seat.id,from:t-180,reason:'提拔'}]
  for(const at of [t-60,t-38,t-8,t-4])recordResult(p,at,'綜合',true,true)
  const target=ix.byPlaceGrade[area][7].find(s=>s.field==='綜合'&&!s.party)!
  return {w,t,p,cities,target,seat}
}
function vacant(w:OfficeWorld,s:Seat,aim=false){
  const before=w.people[s.person!]
  leave(w,before)
  if(aim)w.aim={key:'本次',place:s.place,kind:'職位',seat:s.id,since:w.t,from:w.t,until:w.t+24}
  return before
}
function appoint(w:OfficeWorld,s:Seat){
  staffStep(w,w.t+1,hooks)
  expect(w.offer?.seat).toBe(s.id)
  answerOffer(w,w.t,'accept',hooks)
  staffStep(w,w.t+1,hooks)
  staffStep(w,w.t+1,hooks)
  expect(s.person).toBe(w.player)
}
test.each(['暢玩','寬鬆'] as const)('%s 主動調卷取得真正副省部缺，仍須答覆、審議及到任',mode=>{
  const {w,t,p,target,seat}=secretary(mode)
  expect(developmentRoute(w,p,t)).toBe('地方主政')
  const previous=vacant(w,target)
  appoint(w,target)
  expect(p.grade).toBe(7)
  expect(p.inGrade).toBe(t+3)
  expect(p.terms.at(-1)).toMatchObject({seat:target.id,predecessor:previous.id,assessed:t+1,decided:t+2})
  expect(seat.opening?.previous).toBe(p.id)
  expect(p.retire).toBe(p.birth+63*24)
})
test('寬鬆連續兩任培養交流，同級資歷和等待接續，異動後次期仍能參加提拔',()=>{
  const {w,p,cities,target}=secretary()
  const since=p.inGrade
  for(const s of cities.slice(1,3)){
    vacant(w,s,true)
    appoint(w,s)
    expect(p.inGrade).toBe(since)
    expect(p.setbacks).toBe(2)
    expect(p.terms.at(-1)?.development).toBe(true)
    expect(tenureDue(p,7)).toBe(w.t+1)
    expect(tenureDue(p,6)).toBe(w.t+72)
    expect(w.nextOffer).toBe(w.t+1)
    if(s===cities[1]){
      // 下一次平調仍須到本任滿三年，另備本期真實主持原件。已交的前缺交由其他測例查補。
      w.t+=72
      for(const at of [w.t-48,w.t-12,w.t-3])recordResult(p,at,'綜合',true,true)
    }
  }
  expect(cities.length).toBeGreaterThanOrEqual(3)
  vacant(w,target)
  appoint(w,target)
  expect(p.grade).toBe(7)
})
test('無合適二線去向或有調查不動原任，合格才協調，婉拒後由自治官員接補',()=>{
  const {w,p,t,target,seat}=secretary('暢玩')
  for(const s of index(w).byGrade[7])w.people[s.person!].retire=t+96
  const old=w.people[target.person!]
  reviewDevelopment(w,hooks,new Set())
  expect(w.pending).toEqual([])
  expect(careerGuidance(w,p,t).hints.find(a=>a.label==='組織談話')?.value).toContain('尚無合適')
  Object.assign(old,{sex:'男',birth:t+10-63*24,retire:t+10})
  old.terms.at(-1)!.from=t-96
  p.retire=t+3
  reviewDevelopment(w,hooks,new Set())
  expect(target.person).toBe(old.id)
  p.retire=t+240
  reviewDevelopment(w,{...hooks,underInquiry:id=>id===old.id},new Set())
  expect(target.person).toBe(old.id)
  expect(w.pending).toEqual([])
  reviewDevelopment(w,hooks,new Set())
  expect(w.pending).toEqual([target.id])
  expect(old.terms.at(-1)!.to).toBe(t)
  expect(old.awaitingPost?.secondLine).toBe(true)
  expect(old.retire).toBe(t+10)
  expect(target.opening?.previous).toBe(old.id)
  expect(p.seat).toBe(seat.id)
  staffStep(w,t+1,hooks)
  expect(w.offer?.kind).toBe('提拔')
  answerOffer(w,t+1,'refuse',hooks)
  staffStep(w,t+2,hooks)
  staffStep(w,t+3,hooks)
  expect(target.person).not.toBeNull()
  expect(w.people[target.person!].terms.at(-1)).toMatchObject({predecessor:old.id,from:t+3})
  expect(p.seat).toBe(seat.id)
  expect(w.seats.filter(s=>s.person===target.person)).toHaveLength(1)
})
test('一般運作與履歷不足不啟動主動培養，實缺優先，不為培養挪動在任者',()=>{
  const {w,p,t,target}=secretary('標準')
  expect(developmentRoute(w,p,t)).toBeUndefined()
  w.difficulty='寫實'
  expect(developmentRoute(w,p,t)).toBeUndefined()
  w.difficulty='暢玩'
  vacant(w,target)
  reviewDevelopment(w,hooks,new Set())
  expect(w.pending).toEqual([target.id])
  expect(p.coordinatedSince).toBeUndefined()
  p.results=[]
  expect(developmentRoute(w,p,t)).toBeUndefined()
})

test('主動爭取須有組織調卷與本級成果才增加採認，四檔仍按實績比較',()=>{
  const {w,p,target,t}=secretary('標準')
  w.preference='主動爭取'
  const score=()=>evaluate(w,p,target,t,'主持全局').score
  const normal=score()
  w.difficulty='寬鬆'
  const relaxed=score()
  w.difficulty='暢玩'
  expect(score()).toBeGreaterThan(relaxed)
  expect(relaxed).toBeGreaterThan(normal)
  w.preference='服從安排'
  expect(score()).toBe(normal)
  w.preference='主動爭取'
  p.results=[]
  const empty=score()
  w.difficulty='寫實'
  expect(score()).toBe(empty)
})
