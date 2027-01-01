import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {disputeDecision,disputesView,disputeStep} from '../packages/career/disputes.ts'
import {casesTick} from '../packages/career/cases.ts'
import {eventType} from '../packages/career/eventTypes.ts'
import {findings,investigate} from '../packages/career/evidence.ts'
import {known,officer} from '../packages/career/events.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {recordTie} from '../packages/career/network.ts'
import {boss,holder,leave} from '../packages/career/officials.ts'
import {me,updateCircle} from '../packages/career/society.ts'

let snapshot:string
beforeAll(()=>{snapshot=JSON.stringify(start(defaults))},90000)
const fresh=():Game=>JSON.parse(snapshot)
const choice=(g:Game,key:string)=>disputesView(g).options.find(o=>o.id.endsWith('/'+key))!
const answer=(g:Game,key?:string)=>{
  const d=pending(g)!
  const option=d.options.find(o=>!o.disabled&&(!key||o.id.endsWith('-'+key)))!
  step(g,{type:'choose',id:option.id})
}
function submit(g:Game,mode:string){
  const item=choice(g,mode)
  expect(item.disabled).toBeFalsy()
  const a=parseAction({type:'dispute',key:item.id})
  step(g,a)
  expect(()=>step(g,a)).toThrow()
  return g.disputes![0]
}
function audit(g:Game){
  step(g,{type:'advance',ticks:1})
  while(pending(g))answer(g)
  step(g,{type:'advance',ticks:1})
}

test('本人看到的同事可以核對，任期或被反映人變更須重取原選項，正常核對無犯罪推定',()=>{
  const g=fresh()
  const o=choice(g,'核對'),trust=me(g).trust
  expect(()=>step(g,{type:'dispute',key:o.id.replace('/核對','/冒名')})).toThrow()
  const r=submit(g,'核對')
  expect(g.energy).toBe(81)
  expect(g.visits).toEqual([-1])
  expect(me(g).trust).toBe(trust)
  expect(disputesView(g).history[0].value).not.toContain('未認定')
  audit(g)
  expect(r.result).toBe('核對完成')
  expect(disputesView(g).history[0].value).toContain('確已到任')
  expect(r.referred).toBeUndefined()
  expect(g.cases.byFact[r.allegation]).toBeUndefined()
  const conflict=fresh()
  conflict.w.inLaws=[r.target]
  expect(()=>step(conflict,{type:'dispute',key:o.id})).toThrow()
  const detached=fresh()
  me(detached).supervision={at:0,title:'實際監督分工'}
  expect(disputesView(detached).options).toEqual([])
  const earlier=fresh()
  earlier.w.t++
  expect(()=>step(earlier,{type:'dispute',key:o.id})).toThrow()
},90000)

test('同一反映依次收件、澄清、說明、初核、調查及救濟，更正保留原簽，重播不重複追責',()=>{
  const g=fresh(),r=submit(g,'失實')
  audit(g)
  expect(eventType(pending(g)!)).toBe('petition.statement')
  expect(r.referred).toBeUndefined()
  expect(g.cases.byFact[r.allegation]).toBeUndefined()
  const copy:Game=JSON.parse(JSON.stringify(g))
  for(const s of [g,copy]){
    const a=s.disputes![0]
    const old=pending(s)!.options[0].id
    answer(s,'correct')
    expect(()=>step(s,{type:'choose',id:old})).toThrow()
    const c=s.cases.files[a.referred!]
    expect(c.subjects).toEqual([a.by])
    expect(c.stage).toBe('受理')
    expect(c.result).toBeUndefined()
    expect(s.book.facts[a.allegation].kind).toBe('具名失實反映')
    expect(s.book.facts[a.correction!].links).toContain(a.allegation)
    while(a.stage!=='已結'&&s.w.t<32){
      if(pending(s))answer(s)
      else step(s,{type:'advance',ticks:s===g?1:4})
    }
    expect(c.stage).toBe('結案')
    expect(c.entries.map(x=>x.kind)).toEqual(expect.arrayContaining(['核實','立案通知','事實告知','申訴結果','結案']))
    const f=c.result!.find(a=>a.subject===r.by)!
    expect(f.liability).toBe('誣告陷害')
    expect(f.facts).toEqual(expect.arrayContaining([r.roster,r.allegation]))
    expect(f.proceeds).toBe(0)
    expect(a.papers.filter(k=>s.book.facts[k].kind==='反映追責')).toHaveLength(1)
    const before=me(s).trust
    disputeStep(s)
    expect(me(s).trust).toBe(before)
  }
  expect(copy.disputes).toEqual(g.disputes)
},120000)

test.each(['原任期','親歷','受理'])('欠缺%s的爭點不按人際分歧推定誣告',bad=>{
  const g=fresh(),r=submit(g,'失實')
  audit(g)
  answer(g,'maintain')
  const c=g.cases.files[r.referred!]
  if(bad==='原任期')g.book.facts[r.roster].office!.from--
  if(bad==='親歷')g.book.heard[officer(r.by)]![r.roster][0].how='傳聞'
  if(bad!=='受理'){
    c.stage='初核'
    investigate(g,c,'職權')
  }
  expect(findings(g,c).some(a=>a.liability==='誣告陷害')).toBe(false)
},90000)

function hostile(supervisor=false){
  const g=fresh(),p=me(g)
  g.w.t=24
  const chief=boss(g.w,p.id)!
  // 普通名冊中的低操守同事只補競逐紀錄，主管分支另用受控性格。
  const candidate=supervisor?chief:g.w.people[33]
  if(supervisor){candidate.ambition=97;candidate.integrity=70}
  else expect(candidate).toMatchObject({integrity:69,ambition:87})
  for(let i=0;i<36&&!g.disputes?.length;i++){
    g.w.t+=6
    recordTie(g,candidate.id,'分歧','當期有分歧')
    disputeStep(g)
  }
  expect(g.disputes?.[0]?.by).toBe(candidate.id)
  return g
}
function explain(){
  const g=hostile(),r=g.disputes![0],lead=r.seen!
  expect(lead).toBeDefined()
  expect(boss(g.w,r.target)?.id).toBe(lead)
  for(const key of [r.roster,r.allegation])expect(known(g,officer(lead),key)).toEqual([])
  answer(g,'record')
  g.w.t=r.due
  return {g,r,lead}
}
function document(g:Game,kind:string){
  const r=g.disputes![0],key=r.papers.find(k=>g.book.facts[k].kind===kind)!
  expect(key).toBeDefined()
  for(const id of [r.by,r.target])expect(known(g,officer(id),key)).toHaveLength(1)
  return key
}
// 對照同職級調任，兩人的原任、調出與接任均保留。反映信、主管選擇及送達走原程序。
function exchange(g:Game,id:number){
  const {w}=g,p=w.people[id],current=w.seats[p.seat!]
  const other=w.seats.find(s=>s.grade===current.grade&&s.field===current.field&&!!s.party===!!current.party&&
    s.place!==current.place&&holder(w,s,false)&&!w.people[s.person!].supervision)!
  const replacement=holder(w,other,false)!
  for(const [person,next,previous] of [[p,other,replacement],[replacement,current,p]] as const){
    person.terms.at(-1)!.to=w.t
    person.terms.push({seat:next.id,from:w.t,reason:'平調',predecessor:previous.id})
    person.seat=next.id
    next.person=person.id
    expect(holder(w,next,false)).toBe(person)
  }
  return replacement.id
}
test.each(['停職','領導職受限','姻親','反映人配偶'])('第三人主管收件後遇到%s，不能收到澄清原件或通知',reason=>{
  const {g,r,lead}=explain(),manager=g.w.people[lead]
  if(reason==='姻親')g.w.inLaws=[lead]
  else if(reason==='反映人配偶'){
    const spouse=g.families.find(f=>f?.spouse)?.spouse!
    g.families[r.by].spouse={...spouse,officer:lead,name:manager.name}
  }else manager.restrictions=[{scope:reason==='停職'?'履職':'領導職',from:g.w.t,source:'當期組織決定'}]
  disputeStep(g)
  const key=document(g,'反映澄清')
  expect(known(g,officer(lead),key)).toEqual([])
  expect(g.book.facts[key].actors).not.toContain(officer(lead))
})
test('澄清前主管換人，接任者只收結果通知，原任及新任不得調取反映信',()=>{
  const {g,r,lead}=explain(),next=exchange(g,lead)
  expect(boss(g.w,r.target)?.id).toBe(next)
  disputeStep(g)
  const key=document(g,'反映澄清')
  expect(known(g,officer(lead),key)).toEqual([])
  expect(known(g,officer(next),key)).toMatchObject([{how:'通知',at:g.w.t}])
  for(const id of [lead,next])for(const k of [r.roster,r.allegation,r.reply!])expect(known(g,officer(id),k)).toEqual([])
})
test('本人離開原任期後可得個人澄清，調入地的主管無原分工閱覽權',()=>{
  const {g,r,lead}=explain()
  exchange(g,r.target)
  const next=boss(g.w,r.target)!
  expect(next.id).not.toBe(lead)
  disputeStep(g)
  const key=document(g,'反映澄清')
  for(const id of [lead,next.id])expect(known(g,officer(id),key)).toEqual([])
})
test('署理主管未取得實任分工，第三人不能讀失效的待答正文',()=>{
  const g=hostile(),r=g.disputes![0],lead=r.seen!,entry=g.agenda[0]
  g.w.player=lead
  const stale=disputeDecision(g,entry)
  expect(stale.options[0].id).toBe('notice-expired-petition')
  expect(stale.facts).toEqual([])
  expect(stale.body).not.toContain(entry.body)
  g.w.player=r.target
  answer(g,'record')
  g.w.t=r.due
  const seat=leave(g.w,g.w.people[lead])
  const agent=g.w.seats.find(s=>s.place===seat.place&&!!s.party===!!seat.party&&s.grade===seat.grade-1&&
    holder(g.w,s,false)&&s.person!==r.target&&s.person!==r.by)!.person!
  seat.opening!.agent=agent
  expect(holder(g.w,seat)?.id).toBe(agent)
  expect(holder(g.w,seat,false)).toBeUndefined()
  expect(boss(g.w,r.target)?.id).toBe(agent)
  disputeStep(g)
  const key=document(g,'反映澄清')
  for(const id of [lead,agent])expect(known(g,officer(id),key)).toEqual([])
})
test('已收到澄清的主管在結案前調離，保留已知結果，具名追責改送當期有權者',()=>{
  const {g,r,lead}=explain()
  disputeStep(g)
  const clarification=document(g,'反映澄清'),first=known(g,officer(lead),clarification)
  expect(first).toMatchObject([{how:'通知',at:r.due}])
  const c=g.cases.files[r.referred!]
  g.w.t++
  const next=exchange(g,lead)
  expect(boss(g.w,r.target)?.id).toBe(next)
  for(let i=0;i<60&&r.stage!=='已結';i++){
    casesTick(g)
    disputeStep(g)
    g.w.t++
  }
  expect(c.stage).toBe('結案')
  const result=document(g,'反映追責')
  expect(known(g,officer(lead),clarification)).toEqual(first)
  expect(known(g,officer(lead),result)).toEqual([])
  expect(known(g,officer(next),clarification)).toEqual([])
  expect(known(g,officer(next),result)).toMatchObject([{how:'通知',at:r.closed}])
  expect(known(g,officer(next),r.allegation)).toEqual([])
},90000)
test('外科室副職署理本部門正職，即使實職高於本人仍不得藉署理閱卷',()=>{
  const {g,r}=explain(),{w}=g,job=w.seats[me(g).seat!]
  const desk=w.seats.find(s=>s.place===job.place&&s.field===job.field&&s.grade===2&&!s.party)!
  for(const seat of w.seats){
    if(seat.place!==job.place||seat.party||seat.field!==job.field||seat.grade<1||seat.grade>2)continue
    if(seat.person!==null)leave(w,w.people[seat.person])
    seat.opening!.agent=null
  }
  const current=boss(w,r.target,false)!
  const agent=w.seats.find(s=>s.place===job.place&&!s.party&&s.grade===1&&s.field!==job.field&&
    holder(w,s,false)&&s.person!==r.by&&s.person!==current.id)!.person!
  desk.opening!.agent=agent
  expect(w.people[agent].grade).toBeGreaterThan(job.grade)
  expect(boss(w,r.target)?.id).toBe(agent)
  expect(boss(w,r.target,false)).toBe(current)
  disputeStep(g)
  expect(known(g,officer(agent),document(g,'反映澄清'))).toEqual([])
  expect(desk.opening!.agent).toBe(agent)
})
test('自治同事誣告，只送本人摘由。可依分工申辯，第三人查詢不擴大知情',()=>{
  const g=hostile(),r=g.disputes![0]
  expect(r.mode).toBe('失實')
  expect(eventType(pending(g)!)).toBe('petition.reply')
  const original=g.book.facts[r.allegation].text
  const shown=JSON.stringify([disputesView(g).history,pending(g)])
  expect(shown).not.toContain(g.w.people[r.by].name)
  expect(shown).not.toContain(original)
  expect(new Set(disputesView(g,true).options.map(o=>o.disabled)).size).toBe(1)
  const silent:Game=JSON.parse(JSON.stringify(g))
  answer(g,'record');answer(silent,'reserve')
  expect(new Set(disputesView(g).options.map(o=>o.disabled)).size).toBe(1)
  expect(silent.disputes![0].due).toBeGreaterThan(r.due)
  g.w.t++
  disputeStep(g)
  expect(disputesView(g).history[0].value).toContain('未認定冒領')
  expect(g.cases.files[r.referred!].subjects).toEqual([r.by])
  const someone=g.contacts.find(i=>![r.by,r.seen,r.target].includes(i))!
  g.w.player=someone;updateCircle(g)
  expect(disputesView(g).history).toEqual([])
})
test('主管失和後批示排斥，實際核對分工及主管責任，無權改動人事名冊',()=>{
  const g=hostile(true),r=g.disputes![0],seat=me(g).seat
  expect(r.mode).toBe('排斥')
  answer(g,'explain')
  g.w.t=r.due
  disputeStep(g)
  const c=g.cases.files[r.referred!]
  expect(c.origins[0].issue).toBe('打擊報復')
  expect(me(g).seat).toBe(seat)
  for(let i=0;i<60&&c.stage!=='結案';i++){
    g.w.t++
    casesTick(g)
    disputeStep(g)
  }
  expect(c.result?.[0].liability).toBe('打擊報復')
  expect(g.disputes![0].result).toBe('打擊報復')
  expect(me(g).seat).toBe(seat)
})
