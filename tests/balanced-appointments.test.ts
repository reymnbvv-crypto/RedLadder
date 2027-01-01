import {expect,test} from 'vitest'
import {answerOffer,leave,staffStep,type Hooks,type OfficeWorld,type Person} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {careerGuidance,develop,eligibility,evaluate,mayReportEarly,needsRotation,nominees} from '../packages/career/officials/appointments.ts'
import {recordResult} from '../packages/career/officials/review.ts'

const hooks:Hooks={family:()=>0,newcomer:()=>{},event:()=>{}}
// 同一個 1991 年生成名冊，只交還一席，保留所有現任人選、年資及退休日期。
// 未指定難度時沿用開局前史程序，方便在同一個實缺逐一對照。
function vacancy(seat:number,id:number,difficulty?:OfficeWorld['difficulty']){
  const w=initialize(1979,302,undefined,true),s=w.seats[seat],p=w.people[id]
  w.player=id
  w.preference='服從安排'
  if(difficulty)w.difficulty=difficulty
  leave(w,w.people[s.person!])
  return {w,s,p}
}
function advance(w:OfficeWorld,t:number){
  while(w.t<t){
    staffStep(w,w.t+1,hooks)
    if(w.offer)answerOffer(w,w.t,'accept',hooks)
  }
}

// 逐缺對照開放同級調入，以及同級調動剛騰出的缺。後者須向下一級補徵。
test.each([
  [945,915,131,1340],[2542,219,1712,2150],[1972,1459,2459,1761],
  [2692,2717,2479,2717],[2699,2479,2271,2686]
])('多人材料均弱的職缺 %i 先補徵，實際擴查、議決和交接後由合格者接任',(seat,id,lateralId,juniorId)=>{
    const original=vacancy(seat,id)
    advance(original.w,303)
    const first=original.s.opening!.contest!
    expect(first.candidates.length).toBeGreaterThan(1)
    expect(first.candidates.every(r=>r.score<(original.s.grade>=5?7000:6500))).toBe(true)
    expect(first.candidates.every(r=>!r.record?.file)).toBe(true)
    advance(original.w,305)
    expect(original.s.person).toBe(id)

    for(const lateral of [true,false]){
      const winner=lateral?lateralId:juniorId
      const {w,s,p}=vacancy(seat,id,'標準')
      if(!lateral)s.opening!.viaExchange=true
      const old=p.seat
      advance(w,305)
      expect(s.opening?.priority).toBe(first.priority)
      expect(s.opening?.contest).toBeUndefined()
      expect(s.person).toBeNull()
      expect(p.seat).toBe(old)
      advance(w,309)
      if(!lateral&&seat===2542){
        // 出缺已滿三個月，單一提拔人選仍要有本級依據。待有第二人入圍才取得可比較的名冊。
        expect(s.opening?.contest).toBeUndefined()
        expect(s.person).toBeNull()
        advance(w,313)
        expect(s.opening!.contest!.candidates.map(a=>a.id)).toEqual([2150,2146])
      }
      if((!lateral&&seat===2692)||(lateral&&seat===2699)){
        // 第一輪無決議，實缺延續，續查時另核名單及原職是否可交接。
        const initial=s.opening!.contest!
        expect(initial.candidates.map(r=>r.id)).toEqual(lateral?[2271,2661,2693]:[2717,2720,2726])
        advance(w,initial.decision)
        expect(initial.winner).toBeUndefined()
        expect(s.person).toBeNull()
        expect(p.seat).toBe(old)
        expect(s.opening?.next).toBe(312)
        advance(w,312)
      }
      const c=s.opening!.contest!
      expect(c.candidates.some(r=>r.id===winner)).toBe(true)
      expect(eligibility(w,winner,s.id,c.start,hooks)).toBe('')
      const source=w.seats[w.people[winner].seat!]
      expect(source.grade).toBe(lateral?s.grade:s.grade-1)
      advance(w,c.decision)
      expect(c.winner).toBe(winner)
      expect(s.person).toBeNull()
      advance(w,c.start)
      expect(s.person).toBe(winner)
      expect(source.person).toBeNull()
      expect(!!source.opening?.viaExchange).toBe(lateral)
      expect(w.people[winner].terms.at(-1)).toMatchObject({seat,reason:lateral?'平調':'提拔',assessed:c.since,decided:c.decision,from:c.start})
    }
  })

test('跨省自動徵詢先看工作依據，明示意願可爭取入圍，任內實績才改變比較結果',()=>{
  const {w,s,p}=vacancy(2699,2479,'標準')
  w.t++
  const rival=w.people[2492]
  const results=(who:typeof p,prior=false)=>{
    for(const ago of [30,26,3])recordResult(who,w.t-ago,s.field,true,true,undefined,prior?who.inGrade-ago:undefined)
  }
  // 原兩名都未達省部級初報要求。給雙方相同的基本考評，讓已有當級實績的後備者可發起初議。
  for(const who of [p,rival])Object.assign(who,{merit:95,skill:95,integrity:95,trust:95})
  rival.reserve={at:w.t-1,grade:rival.grade,place:w.seats[rival.seat!].place}
  results(rival)
  const list=()=>nominees(w,s,w.t,hooks,new Set()).map(r=>r.id)
  expect(eligibility(w,p.id,s.id,w.t+2,hooks)).toBe('')
  expect(list()).not.toContain(p.id)
  // 同樣三件、同一組達標日，前一級的經手原件不能單獨作為跨省考察依據。
  const prior=structuredClone(p)
  results(prior,true)
  w.people[p.id]=prior
  expect(list()).not.toContain(p.id)
  expect(careerGuidance(w,prior,w.t).hints.some(r=>r.label==='本級考察')).toBe(true)
  w.people[p.id]=p
  w.aim={key:'ministry',kind:'職位',place:s.place,seat:s.id,from:w.t,since:s.opening!.since,until:w.t+2}
  expect(list().slice(0,2)).toEqual([rival.id,p.id])
  delete w.aim
  results(p)
  expect(careerGuidance(w,p,w.t).hints.some(r=>r.label==='本級考察')).toBe(false)
  const competing=list()
  expect(competing.slice(0,2)).toEqual([p.id,rival.id])
  const score=evaluate(w,p,s,w.t).score
  w.player=null
  expect(list()).toEqual(competing)
  expect(evaluate(w,p,s,w.t).score).toBe(score)
  p.holdUntil=w.t+10
  expect(list()).not.toContain(p.id)
  w.player=p.id
  expect(list()).not.toContain(p.id)
})

test('三檔考察同一實缺均重視本級達標原件。等待或前一職級的成績不能取代本級表現',()=>{
  const {w,s,p}=vacancy(2542,219,'標準')
  w.t++
  const focus='對口實績'
  const first={...p,inGrade:w.t-40}
  const earlier={...first},current={...first}
  recordResult(earlier,w.t-42,s.field,true,true)
  recordResult(current,w.t-38,s.field,true,true)
  for(const d of ['寬鬆','標準','寫實'] as const){
    w.difficulty=d
    const score=(who:typeof p)=>evaluate(w,who,s,w.t,focus).score
    expect(score(earlier)).toBeGreaterThan(score(first))
    expect(score(earlier)).toBeLessThan(score(current))
    expect(careerGuidance(w,earlier,w.t).hints.some(r=>r.label==='本級考察')).toBe(true)
    expect(careerGuidance(w,current,w.t).hints.some(r=>r.label==='本級考察')).toBe(false)
  }
})

test('擬任省部級考察本級主持、對口與持續性。既有公職和任職資格不因單份原件改變',()=>{
  const {w,s,p}=vacancy(1565,2479,'標準')
  w.t++
  expect(s.grade).toBe(8)
  expect(p.grade).toBe(7)
  const reason=eligibility(w,p.id,s.id,w.t+2,hooks)
  const contrast=(ago:number,lead=true,gradeFrom=w.t-48)=>{
    const x={...p,results:[],achievements:[],inGrade:gradeFrom}
    recordResult(x,w.t-ago,'交通',true,lead,'危機處置')
    recordResult(x,w.t-2,'財政',true,false,'財政')
    const row=evaluate(w,x,s,w.t,'財力整頓')
    expect(x.grade).toBe(7)
    return row.score
  }
  const brief=contrast(25),full=contrast(26)
  expect(full).toBeGreaterThan(brief)
  expect(full).toBeGreaterThan(contrast(26,false))
  expect(full).toBeGreaterThan(contrast(26,true,w.t-25))
  expect(eligibility(w,p.id,s.id,w.t+2,hooks)).toBe(reason)
  expect(careerGuidance(w,p,w.t).hints.some(r=>r.value.includes('相隔一年'))).toBe(true)
})

test('同一對達標日，前級原簽延後回查仍留在履歷，本級實際主持兩次才有破格申報依據',()=>{
  const w=initialize(1979,600,undefined,true),t=w.t
  w.difficulty='標準'
  const current=w.seats.find(s=>s.grade===4&&s.person!==null)!
  const next=w.seats.find(s=>s.grade===5&&s.field==='農業')!
  const p:Person={...w.people[current.person!],inGrade:552,terms:[{seat:current.id,from:552,reason:'提拔'}],
    merit:95,integrity:95,trust:95,retire:t+200,results:[],achievements:[]}
  w.player=p.id
  const proof=(first:number,second:number)=>{
    const who=structuredClone(p)
    recordResult(who,554,'農業',true,true,undefined,first)
    recordResult(who,582,'農業',true,true,'經濟',second)
    return JSON.parse(JSON.stringify(who)) as Person
  }
  const old=proof(518,548),mixed=proof(518,561),now=proof(552,561)
  expect(old.results).toEqual([[554,'農業',true,true,null,518],[582,'農業',true,true,'經濟',548]])
  expect(now.results).toEqual([[554,'農業',true,true,null,552],[582,'農業',true,true,'經濟',561]])
  expect(old.achievements).toEqual(now.achievements)
  expect(mayReportEarly(w,old,5,t)).toBe(false)
  expect(mayReportEarly(w,mixed,5,t)).toBe(false)
  expect(mayReportEarly(w,now,5,t)).toBe(true)
  const missing=(who:Person)=>careerGuidance(w,who,t).hints.some(r=>r.label==='本級考察')
  expect(missing(old)).toBe(true)
  expect(missing(mixed)).toBe(false)
  const score=(who:Person)=>evaluate(w,who,next,t,'對口實績').score
  expect(score(old)).toBeGreaterThan(score(p))
  expect(score(old)).toBeLessThan(score(now))
  w.player=null
  expect(mayReportEarly(w,old,5,t)).toBe(false)
  expect(mayReportEarly(w,now,5,t)).toBe(true)
  // 同一批自治者作年度比較，前級延後驗收的工作也不能替代當級後備所需的原件。
  const reserve=(who:Person)=>{
    const copy=structuredClone(w)
    copy.people[who.id]=structuredClone(who)
    develop(copy,t,hooks)
    return copy.people[who.id].reserve
  }
  expect(reserve(old)).toBeUndefined()
  expect(reserve(now)).toMatchObject({at:t,grade:4})
})

test('2019 年後依提拔級別核對同級交流或已完成掛職，正省部級同級交流不再是提拔要求',()=>{
  const w=initialize(25,960,undefined,true),t=w.t
  const single=(grade:number):Person=>{
    const s=w.seats.find(q=>q.grade===grade&&q.person!==null)!
    return {...w.people[s.person!],inGrade:t-48,retire:t+120,terms:[{seat:s.id,from:t-48,reason:'提拔'}],tours:[]}
  }
  expect(needsRotation(w,single(1),t)).toBe(false)
  expect(needsRotation(w,single(8),t)).toBe(false)
  for(const grade of [5,6,7]){
    const senior=single(grade)
    expect(needsRotation(w,senior,t)).toBe(true)
    expect(careerGuidance(w,senior,t).goal).toContain('同級交流經驗')
    expect(careerGuidance(w,senior,t).goal).not.toContain('同級交流或掛職')
  }
  const p=single(2),other=w.seats.find(s=>s.grade===p.grade&&s.id!==p.seat)!
  expect(needsRotation(w,p,t-1)).toBe(false)
  expect(needsRotation(w,p,t,p.grade)).toBe(false)
  expect(needsRotation(w,p,t)).toBe(true)
  p.tours.push({kind:'掛職',seat:other.id,place:other.place,from:t-80,until:t-56})
  p.tours.push({kind:'掛職',seat:other.id,place:other.place,from:t-23,until:t+1})
  expect(needsRotation(w,p,t)).toBe(true)
  expect(needsRotation(w,p,t+1)).toBe(false)
  p.terms[0].from=t-24
  p.terms.unshift({seat:p.seat!,from:t-48,to:t-24,reason:'續任'})
  expect(needsRotation(w,p,t)).toBe(true)
  p.terms[0].seat=other.id
  expect(needsRotation(w,p,t)).toBe(false)
})

// 把其餘人員列為另案已占用，只留一名合資格且有明確意願的人選。不同級別使用同一組考察條件。
test.each([[56,13,3,12],[1353,73,5,24],[1568,1370,7,24]])('單人提名 %i 在久懸時仍核實本級成果、間隔及後備依據',(seat,id,grade,n)=>{
  const {w,s,p}=vacancy(seat,id,'標準')
  w.t=309
  expect(s.grade).toBe(grade)
  expect(p.grade).toBe(grade-1)
  s.opening!.viaExchange=true
  s.opening!.priority='對口實績'
  w.aim={key:'target',kind:'職位',place:s.place,seat:s.id,from:w.t,since:s.opening!.since,until:w.t+2}
  const reserved=new Set(w.people.filter(q=>q.id!==p.id).map(q=>q.id))
  expect(eligibility(w,p.id,s.id,w.t+2,hooks)).toBe('')
  expect(careerGuidance(w,p,w.t).hints.some(r=>r.label==='單人提名')).toBe(true)
  function contrast(span:number,backed=false,lead=true,prior=false){
    p.results=[]
    delete p.reserve
    if(backed)p.reserve={at:w.t-1,place:w.seats[p.seat!].place,grade:p.grade}
    recordResult(p,w.t-1-span,s.field,true,lead,undefined,prior?p.inGrade-1:undefined)
    if(span>0)recordResult(p,w.t-1,s.field,true,lead)
    return nominees(w,s,w.t,hooks,reserved).map(r=>r.id)
  }
  expect(contrast(0)).toEqual([])
  expect(contrast(n-1)).toEqual([])
  expect(contrast(n)).toEqual([id])
  expect(contrast(n,false,true,true)).toEqual([])
  expect(contrast(0,true)).toEqual([id])
  expect(contrast(0,true,false)).toEqual(grade===3?[id]:[])
  expect(p.grade).toBe(grade-1)
  expect(s.person).toBeNull()
})
