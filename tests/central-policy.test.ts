import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {coordination,directiveAction,directiveDecision,directiveStep,resolveDirective} from '../packages/career/directives.ts'
import {eventType} from '../packages/career/eventTypes.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {agencyName,holder,index,regionId,type Seat} from '../packages/career/officials.ts'
import {me,updateCircle} from '../packages/career/society.ts'
import {policyView} from '../packages/career/policy.ts'
import {known,knownOriginal,officer} from '../packages/career/events.ts'
import {leave} from '../packages/career/officials.ts'
import directions from '../data/scenarios/directions.json' with {type:'json'}

let snapshot:string
beforeAll(()=>{snapshot=JSON.stringify(start({...defaults,seed:1979}))},90000)
const open=():Game=>JSON.parse(snapshot)
const central=regionId('central'),ah=regionId('ah')
const file=(g:Game)=>g.directives![0]
const current=(g:Game)=>directiveDecision(g,g.agenda[0])
const mode=(g:Game,which:string)=>current(g).options.find(o=>o.id.endsWith('-'+which))!
function answer(g:Game,which:string){
  const choice=mode(g,which)
  expect(choice?.disabled).toBeUndefined()
  expect(eventType(current(g))).toMatch(/^joint\./)
  resolveDirective(g,choice.id)
  g.agenda.shift()
}
function staff(g:Game,agency:string,grade=8){
  return index(g.w).byPlace[central].find(s=>s.agency===agency&&s.grade===grade)!
}
function occupant(g:Game,seat:Seat){
  g.w.player=holder(g.w,seat,false)!.id
  return me(g)
}
function local(g:Game){return index(g.w).byPlace[ah].find(s=>!s.party&&s.grade===8)!}
function arrive(g:Game,seat:Seat){
  occupant(g,seat)
  g.w.t=file(g).next
  directiveStep(g)
  expect(g.agenda).toHaveLength(1)
}
function controlled(key='planning',t=960){
  // 此組用同一張在任名冊換觀察身分，不是正常生涯可取得的快速升遷。
  const g=open()
  g.w=initialize(25,t,undefined,true)
  g.inspectionCareer=undefined
  g.circle=[]
  g.contacts=[]
  g.visits=[]
  g.agenda=[]
  const s=staff(g,key,directions.consult.some(c=>c.agency===key)?6:8)
  occupant(g,s)
  for(const row of g.locals)for(const name of Object.keys(row) as (keyof typeof row)[])row[name]=48
  return g
}
function initiate(g:Game){
  const entry=coordination(g).options.find(o=>o.id.endsWith('/ah'))!
  directiveAction(g,entry.id)
  answer(g,'survey')
  arrive(g,staff(g,'planning'))
  answer(g,'pilot')
}
test('正常 1979 鳳陽從基層提報，留所在單位與上級意見，存讀不授權代簽',()=>{
  const g=open(),o=coordination(g).options.find(o=>o.title.includes('農業部'))!
  expect(o).toBeDefined()
  expect(coordination(g).central).toBe(false)
  expect(()=>step(g,parseAction({type:'directive',key:'0/0/finance/ah'}))).toThrow()
  step(g,parseAction({type:'directive',key:o.id}))
  expect(g.energy).toBe(80)
  expect(g.visits).toHaveLength(1)
  expect(pending(g)?.kind).toBe('部門調研')
  const another:Game=JSON.parse(JSON.stringify(g)),id=mode(g,'desk').id
  for(const item of [g,another]){
    step(item,{type:'choose',id})
    expect(()=>step(item,{type:'choose',id})).toThrow()
    expect(coordination(item).options[0].disabled).toBeTruthy()
    expect(file(item).origin.holder).toBe(officer(me(item).id))
    for(let n=0;n<8&&file(item).stage!=='歸檔';n++){
      const d=pending(item)
      if(d)step(item,{type:'choose',id:d.options.find(o=>!o.disabled)!.id})
      else step(item,{type:'advance',ticks:6})
    }
  }
  expect(g.directives).toEqual(another.directives)
  expect(file(g).evidence.map(k=>g.book.facts[k])).toEqual(file(another).evidence.map(k=>another.book.facts[k]))
  expect(file(g).signed).not.toBe(me(g).id)
  expect(file(g).evidence.length).toBeGreaterThan(2)
},90000)

test('中央紀檢監察編制未核定分工先查訓練，交接為中央專職不取得原職施政權',()=>{
  const g=controlled()
  occupant(g,staff(g,'discipline',4))
  expect(policyView(g)).toMatchObject({inspection:true,role:'紀檢監察分工待核',topics:[]})
  expect(policyView(g).advice).toContain('專業訓練及分工資格')
  expect(coordination(g).options).toEqual([])
  // 換到原部委正職核對專職交接後的讀取權限，未模擬選舉。
  const p=occupant(g,staff(g,'planning'))
  leave(g.w,p)
  g.w.leadership={terms:[{person:p.id,office:'國務院總理',seat:0,year:2019,from:'2019-01-01',procedure:'任命',renewed:false}]}
  expect(policyView(g)).toMatchObject({inspection:false,role:'國務院總理',topics:[]})
  expect(policyView(g).blocked).toContain('中央專職')
})

test('依年代與機關區分，地方試點不授予中央原行政職權，研究意見不代簽',()=>{
  const g=controlled('court')
  const v=coordination(g)
  expect(v.central).toBe(true)
  expect(v.advice).toContain('不干預個案')
  expect(new Set(v.options.map(o=>o.title)).size).toBe(3)
  expect(policyView(g).blocked).toContain('中央職務')
  directiveAction(g,v.options[0].id)
  answer(g,'desk')
  expect(file(g).advisory).toBe('court')
  expect(file(g).program).toBe('secretariat')
  g.w.t=file(g).next
  directiveStep(g)
  expect(g.agenda).toHaveLength(0)
  expect(file(g).signed).not.toBe(me(g).id)
  expect(agencyName('commerce',0)).toBeUndefined()
  expect(agencyName('industry',300)).toBeUndefined()
  expect(agencyName('planning',960)).toBe('國家發展和改革委員會')
  const posts=index(g.w).byPlace[central]
  for(const row of [...directions.consult,...directions.programs])expect(posts.some(s=>s.agency===row.agency)).toBe(true)
  updateCircle(g)
  expect(g.contacts.every(id=>g.w.seats[g.w.people[id].seat!].agency==='court')).toBe(true)
})
test('已立案後因財政迴避失去調研分工，不能用原選項續辦',()=>{
  const g=controlled('agriculture'),p=me(g)
  const choice=coordination(g).options[0]
  expect(choice.detail).toContain('48 點')
  directiveAction(g,choice.id)
  const old=mode(g,'survey').id,before=g.energy
  g.w.businessPlans=[{seat:p.seat!,mode:'調整分工',start:p.terms.at(-1)!.from,tour:false,source:'原申請',
    duties:[{firm:'firm:1',places:[central],fields:['財政']}]}]
  expect(coordination(g).options).toEqual([])
  expect(()=>resolveDirective(g,old)).toThrow()
  answer(g,'forward')
  expect(g.energy).toBe(before)
  expect(file(g).stage).toBe('歸檔')
})
test('會簽機關不能替原任或新任補簽，會簽中喪失分工只可移交，重發須新版本',()=>{
  const g=controlled()
  initiate(g)
  const d=file(g),old=d.signed
  arrive(g,staff(g,'finance'))
  const first=mode(g,'sign').id,seat=me(g).seat!
  me(g).restrictions=[{scope:'履職',from:g.w.t,until:g.w.t+1,source:'停權'}]
  expect(current(g).options.map(o=>o.id.split('-').at(-1))).toEqual(['forward'])
  expect(()=>resolveDirective(g,first)).toThrow()
  answer(g,'forward')
  expect(g.book.facts[d.evidence.at(-1)!].office).toBeUndefined()
  g.w.t=d.next
  directiveStep(g)
  expect(first).not.toBe(mode(g,'sign').id)
  expect(()=>resolveDirective(g,first)).toThrow()
  const deputy=staff(g,'planning',7)
  g.w.people[old!].restrictions=[{scope:'履職',from:g.w.t,until:g.w.t+12,source:'複核'}]
  answer(g,'sign')
  expect(d.signed).toBe(old)
  expect(d.signed).not.toBe(deputy.person)
  expect(d.coSigned).toBe(g.w.seats[seat].person)
})

test.each([['approve',3],['condition',1],['deny',0]] as const)('同一地方請款，%s 依核覆實撥 %i 點，核覆不代地方支用', (reply,n)=>{
  const g=controlled()
  initiate(g)
  arrive(g,staff(g,'finance'));answer(g,'sign')
  const place=local(g),before=g.locals[ah].budget
  arrive(g,place);answer(g,'fund')
  expect(g.locals[ah].budget).toBe(before)
  arrive(g,staff(g,'planning'))
  answer(g,reply)
  expect(g.locals[ah].budget).toBe(before+n)
  expect(file(g).transfers?.reduce((sum,r)=>sum+r.amount,0)??0).toBe(n)
  arrive(g,place)
  expect(mode(g,'fund')).toBeUndefined()
  answer(g,'routine')
  expect(g.locals[ah].budget).toBe(before+n-2)
  const d=file(g)
  g.w.t=d.next
  directiveStep(g)
  expect(g.book.facts[d.evidence.at(-1)!].actors).toContain(officer(d.coSigned!))
  const snapshot=structuredClone([g.locals,g.directives])
  directiveStep(g)
  expect([g.locals,g.directives]).toEqual(snapshot)
  arrive(g,staff(g,'planning'))
  expect(d.changes[0].after-d.changes[0].before).toBe(d.outcome)
  if((d.outcome??0)<2)expect(mode(g,'expand').disabled).toBeTruthy()
  answer(g,'stop')
  expect(d.stage).toBe('歸檔')
  for(const [i,key] of d.evidence.entries())if(i>0)expect(g.book.facts[key].links).toEqual([d.evidence[i-1]])
})
test('補助以同年每筆實撥計，地方空缺或財政迴避時不能先撥款，也不能用掛職進入會簽',()=>{
  const g=controlled()
  initiate(g)
  arrive(g,staff(g,'finance'));answer(g,'sign')
  arrive(g,local(g));answer(g,'fund')
  arrive(g,staff(g,'planning'))
  const d=file(g)
  d.transfers=[{at:960,amount:5},{at:961,amount:6},{at:935,amount:4}]
  expect(mode(g,'approve').disabled).toBeTruthy()
  expect(mode(g,'condition').disabled).toBeUndefined()
  for(const s of index(g.w).byPlace[ah])if(!s.party&&s.grade>=7&&s.person!==null)
    g.w.people[s.person].restrictions=[{scope:'履職',from:g.w.t,until:g.w.t+2,source:'複核'}]
  expect(mode(g,'condition').disabled).toBeTruthy()
  expect(()=>resolveDirective(g,mode(g,'condition').id)).toThrow()
  const p=me(g)
  g.w.businessPlans=[{seat:p.seat!,mode:'調整分工',start:p.terms.at(-1)!.from,tour:false,source:'原申請',
    duties:[{firm:'firm:1',places:[central],fields:['財政']}]}]
  expect(current(g).options[0].id).toContain('forward')
  g.w.businessPlans=[]
  const target=staff(g,'finance')
  p.assignment={seat:target.id,place:central,from:g.w.t,until:g.w.t+12,kind:'借調'}
  expect(coordination(g).options).toEqual([])
  expect(current(g).options[0].id).toContain('forward')
})

test.each([['secretariat','organization'],['organization','secretariat']])('牽頭機關 %s 與 %s 互為會簽方，上級會商由第三名在任分管人傳達',(host,peer)=>{
  const g=controlled(host)
  const proposal=coordination(g).options.find(o=>!o.disabled)!
  directiveAction(g,proposal.id)
  answer(g,'survey')
  arrive(g,staff(g,host))
  answer(g,'pilot')
  arrive(g,staff(g,peer))
  answer(g,'object')
  arrive(g,staff(g,host))
  const choice=mode(g,'report')
  expect(choice.disabled).toBeUndefined()
  const blocked=structuredClone(g)
  for(const agency of [host,peer])staff(blocked,agency,7).person=null
  expect(mode(blocked,'report').disabled).toContain('未經手')
  expect(()=>resolveDirective(blocked,choice.id)).toThrow()
  expect(mode(blocked,'stop').disabled).toBeUndefined()
  answer(g,'report')
  const source=file(g).evidence.map(k=>g.book.facts[k]).find(f=>f.kind==='上報處理')!
  expect(source.text).toContain('傳達會商結果')
  expect([staff(g,host).person,staff(g,peer).person]).not.toContain(source.subject)
  expect([staff(g,host,7).person,staff(g,peer,7).person]).toContain(source.subject)
})


test.each(['planning','finance','local'])('驗收前離任的 %s 經手人只收到查驗結果，沒有續任閱卷權',(post)=>{
  const g=controlled()
  initiate(g)
  arrive(g,staff(g,'finance'));answer(g,'sign')
  arrive(g,local(g));answer(g,'routine')
  const d=file(g),p=occupant(g,post==='local'?local(g):staff(g,post))
  leave(g.w,p,'調任')
  g.w.t=d.next
  directiveStep(g)
  const id=d.evidence.at(-1)!,f=g.book.facts[id]
  expect(f.kind).toBe('成效查驗')
  expect(f.actors).not.toContain(officer(p.id))
  expect(known(g,officer(p.id),id)).toMatchObject([{how:'通知',at:g.w.t}])
  expect(knownOriginal(g,officer(p.id),id)).toBeUndefined()
  expect(p.results?.at(-1)?.[0]).toBe(g.w.t)
  expect(coordination(g).history[0].label).toContain('成效通知')
  expect(coordination(g).history[0].value).toContain('僅通知原經手人')
  expect(g.log.at(-1)?.kind).toBe('任後回查')
  expect(g.agenda).toEqual([])
})


test('省級受領後按當年編制分辦至省直、地市和縣，一次列支、各按本人任期回報',()=>{
  const g=controlled(),{w}=g
  initiate(g)
  arrive(g,staff(g,'finance'));answer(g,'sign')
  arrive(g,local(g));answer(g,'routine')
  const d=file(g),tasks=d.tasks!,initial=g.locals.map(c=>c.budget)
  expect(tasks.map(x=>x.level)).toEqual(['省直協調','地市組織','基層執行'])
  expect(initial[ah]).toBe(46)
  for(const [i,row] of tasks.entries()){
    const p=occupant(g,w.seats[row.seat!])
    w.t=row.at
    const before=g.locals[row.place].economy
    directiveStep(g)
    expect(d.task).toBe(i)
    expect(eventType(current(g))).toBe('joint.local')
    expect(current(g).options).toHaveLength(3)
    const active=mode(g,'active')
    if(!i){
      const stale=structuredClone(g)
      const old=me(stale).terms.at(-1)!
      old.to=w.t
      me(stale).terms.push({...old,from:w.t,to:undefined})
      expect(()=>resolveDirective(stale,active.id)).toThrow()
      expect(current(stale).options.map(o=>o.id.split('-').at(-1))).toEqual(['forward'])
      answer(stale,'forward')
      expect(file(stale).tasks![0].by).toBeUndefined()
      expect(stale.locals[ah].budget).toBe(46)
    }
    const energy=g.energy
    answer(g,'active')
    expect(g.energy).toBe(energy-4)
    expect(row.by).toBe(p.id)
    expect(row.before).toBe(before)
    expect(row.after).toBe(g.locals[row.place].economy)
    expect(g.book.facts[row.source!].subject).toBe(p.id)
    expect(g.book.facts[row.source!].office?.from).toBe(p.terms.at(-1)!.from)
    expect(()=>resolveDirective(g,active.id)).toThrow()
    directiveStep(g)
    expect(g.locals.map(c=>c.budget)).toEqual(initial)
  }
  expect(tasks[0].before).toBe(tasks[0].after)
  expect(tasks[1].place).not.toBe(ah)
  expect(tasks[2].place).not.toBe(tasks[1].place)
  w.t=d.next
  directiveStep(g)
  expect(d.stage).toBe('成效回報')
  expect(d.changes).toHaveLength(1)
  expect(g.locals.map(c=>c.budget)).toEqual(initial)
})
