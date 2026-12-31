import {expect,test} from 'vitest'
import {initialize} from '../packages/career/officials/generation.ts'
import {boss,committee,conflictsInPost,index,provincial} from '../packages/career/officials/regions.ts'
import {careerGuidance,develop,eligibility,evaluate,nominees,pick,recordSetback} from '../packages/career/officials/appointments.ts'
import {adjudicate,recordResult,shortlist} from '../packages/career/officials/review.ts'
import type {Hooks} from '../packages/career/officials/model.ts'

const hooks:Hooks={newcomer:()=>{},event:()=>{},family:()=>0}
const fiscal:Hooks={...hooks,needs:()=>({budget:12,work:65,service:75,safety:60,support:58})}
// 在同地同級留下四位履歷相仿、志願一致的候選者，單獨改變材料進行對照。
function fixture(){
  const w=initialize(751,0)
  const seats=index(w).byPlace[0]
  const s=seats.find(a=>a.grade===4&&!a.party)!
  const group=seats.filter(a=>a.grade===3&&!a.party).map(a=>w.people[a.person!])
  for(const p of group){
    Object.assign(p,{goal:'爭取主政',ambition:95,merit:80,skill:80,integrity:80,trust:80,
      field:'文教',entered:-260,inGrade:-160,holdUntil:-20,retire:1800,education:'大學',home:0})
    p.terms.at(-1)!.from=-160
  }
  const previous=s.person!
  w.people[previous].seat=null
  w.people[previous].terms.at(-1)!.to=0
  s.person=null
  s.opening={previous,since:0,next:0,agent:null,expires:6}
  w.pending.push(s.id)
  const p=group.at(-1)!
  w.player=p.id
  const reserved=new Set(w.people.filter(person=>!group.includes(person)).map(a=>a.id))
  return {w,s,p,group,reserved}
}

test('省直行政正職參與部務會商，綜合部門副職不代替正職列席',()=>{
  const w=initialize(338,0)
  for(const [place,seats] of index(w).byPlace.entries()){
    if(!provincial(place)||!seats.length)continue
    const board=committee(w,place)
    const heads=seats.filter(s=>!s.party&&s.grade===6)
    expect(heads).toHaveLength(2)
    for(const seat of heads){
      expect(seat.chief).toBe(true)
      expect(board.some(p=>p.id===seat.person)).toBe(true)
      const deputy=seats.find(s=>!s.party&&s.grade===5&&s.field===seat.field)!
      expect(boss(w,deputy.person!)?.id).toBe(seat.person)
      expect(conflictsInPost(w,seat,deputy,0)).toBe(true)
      expect(conflictsInPost(w,heads.find(a=>a!==seat)!,deputy,0)).toBe(false)
    }
    expect(board.filter(p=>!w.seats[p.seat!].party&&p.grade===5)).toEqual([])
    w.people[heads[0].person!].discipline=1
    expect(committee(w,place).length).toBe(board.length-1)
  }
})

test('履歷先列一般任職條件，個別成長地及配偶迴避獨立說明',()=>{
  const {w,p,s,group}=fixture()
  w.t=24*(2019-1979)
  p.training=0
  w.spouse=group[1].id
  const status=careerGuidance(w,p,w.t)
  expect(status.need).toBe(2)
  expect(status.goal).toContain('培訓尚缺 2 個月')
  expect(status.goal).toContain('同級交流')
  expect(status.goal).not.toContain('迴避')
  expect(status.hints.find(x=>x.label==='個別職缺')?.value).toMatch(/成長地.+配偶/)
  expect(eligibility(w,p.id,s.id,w.t)).toContain('成長地')
})

test('先以當地需要定題，再按對口實績比較前三名，補徵時不重抽條件',()=>{
  const {w,s,p,reserved}=fixture()
  const base=nominees(w,s,w.t,fiscal,reserved)
  expect(s.opening!.priority).toBe('財力整頓')
  expect(base).toHaveLength(3)
  expect(base.some(c=>c.id===p.id)).toBe(false)
  recordResult(p,w.t,'財政',true,true)
  const after=nominees(w,s,w.t,hooks,reserved)
  expect(after[0].id).toBe(p.id)
  expect(after[0].reason).toContain('財力整頓')
  expect(shortlist(w,s,after,hooks).priority).toBe('財力整頓')
})

test('早年主持成果影響初排，補件只收近三年原卷，失敗扣分不當作勝因',()=>{
  const {w,p,s}=fixture()
  s.opening!.priority='對口實績'
  const initial=evaluate(w,p,s,w.t)
  recordResult(p,-80,'綜合',true,true)
  const rich=evaluate(w,p,s,w.t)
  expect(rich.score).toBeGreaterThan(initial.score)
  recordResult(p,-2,'綜合',false,true)
  const c=shortlist(w,s,[evaluate(w,p,s,w.t)],hooks)
  c.answer='accept'
  expect(c.candidates[0].record).toMatchObject({file:0,failed:1})
  w.t++
  const first=adjudicate(w,s,c,hooks)[0]
  expect(first.verified).toBeLessThan(first.score)
  expect(first.proof).not.toContain('未達標')
})

test('材料薄弱的單人案先退回擴查，延後評議仍不能繞過資格',()=>{
  const {w,p,s,group,reserved}=fixture()
  for(const a of group)if(a!==p)reserved.add(a.id)
  p.merit=38
  expect(nominees(w,s,0,fiscal,reserved)).toEqual([])
  expect(nominees(w,s,6,fiscal,reserved).map(c=>c.id)).toEqual([p.id])
  p.discipline=9
  expect(nominees(w,s,6,fiscal,reserved)).toEqual([])
})

test('年度培養按同級實績比較，短期同類落選會受影響，補實績能提前恢復',()=>{
  const {w,p,s,group}=fixture()
  s.opening!.priority='財力整頓'
  for(const a of group)if(a!==p)a.merit=40
  p.merit=p.skill=p.trust=98
  const before=evaluate(w,p,s,w.t)
  develop(w,w.t,hooks)
  expect(p.reserve?.grade).toBe(3)
  const after=evaluate(w,p,s,w.t)
  expect(after.score).toBeGreaterThan(before.score)
  expect(careerGuidance(w,p,w.t).hints.some(v=>v.value.includes('肯定'))).toBe(true)
  recordSetback(w,p,s,'財力整頓')
  expect(p.setbacks).toBe(1)
  expect(evaluate(w,p,s,w.t).score).toBeLessThan(after.score)
  expect(careerGuidance(w,p,w.t).hints.some(v=>v.label==='考察回饋')).toBe(true)
  w.t++
  recordResult(p,w.t,'財政',true,false)
  expect(evaluate(w,p,s,w.t).score).toBeGreaterThan(after.score)
  expect(careerGuidance(w,p,w.t).hints.some(v=>v.label==='考察回饋')).toBe(false)
  expect(JSON.stringify(careerGuidance(w,p,w.t))).not.toMatch(/reserve|score|rank|ambition/)
})

test('跨縣職缺先查名冊，後備與主動表態各有管道，仍須遵守去向及迴避',()=>{
  const {w,p}=fixture()
  const ix=index(w),s=ix.byPlace[1].find(a=>a.grade===4&&!a.party)!
  const rival=w.people[ix.byPlace[1].find(a=>a.grade===3&&!a.party)!.person!]
  Object.assign(rival,{field:'綜合',merit:85,skill:85,trust:85,goal:'爭取主政',ambition:98,entered:-240,
    inGrade:-120,holdUntil:-72,retire:1200})
  rival.terms.at(-1)!.from=-120
  const blocked=new Set(w.people.filter(o=>o!==rival&&o!==p).map(o=>o.id))
  // 選擇一般異地抽查未覆蓋本人的一期，再分別測試培養和主動表態。
  const roster=ix.byGrade[p.grade]
  const slot=roster.findIndex(a=>a.person===p.id)
  const t=Array.from({length:48},(_,i)=>i).find(i=>{
    const start=pick(w.seed,s.id,i,p.grade,roster.length)
    return (slot-start+roster.length)%roster.length>=24&&pick(w.seed,p.id,i,190+s.id,100)<50
  })!
  expect(t).toBeDefined()
  w.t=t
  s.opening={since:t,previous:s.person!,agent:null,next:t,expires:t+6,priority:'對口實績'}
  s.person=null
  const listed=()=>nominees(w,s,t,hooks,blocked).map(c=>c.id)
  w.preference='服從安排'
  expect(listed()).toEqual([rival.id])
  w.preference='主動爭取'
  expect(listed()).toContain(p.id)
  w.preference='服從安排'
  p.reserve={at:t,place:0,grade:p.grade}
  expect(listed()).toContain(p.id)
  w.preference='留在本地'
  expect(listed()).not.toContain(p.id)
  w.preference='主動爭取'
  w.spouse=rival.id
  expect(listed()).not.toContain(p.id)
})

test('同局不同難度只調整其他幹部的培養投入，玩家仍須自行安排時段',()=>{
  const {w,p}=fixture()
  for(const a of w.people)a.training=0
  const run=(difficulty:NonNullable<typeof w.difficulty>)=>{
    const world=structuredClone(w)
    world.difficulty=difficulty
    develop(world,0,hooks)
    expect(world.people[p.id].training).toBe(0)
    return world.people.filter(a=>a.training>0).length
  }
  const standard=run('標準')
  expect(run('寫實')).toBeGreaterThan(standard)
  expect(run('寬鬆')).toBeLessThan(standard)
})
