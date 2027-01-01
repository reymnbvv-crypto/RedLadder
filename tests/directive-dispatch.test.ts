import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {coordination,directiveAction,directiveDecision,directiveStep,resolveDirective} from '../packages/career/directives.ts'
import {known,knownOriginal,officer} from '../packages/career/events.ts'
import {start} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {holder,index,leave,regionId,regionKey} from '../packages/career/officials.ts'
import {me} from '../packages/career/society.ts'

// 同一份核定案只改變實職交接時點。各收件人均取自在任名冊，不補寫核准、授權或分辦資料。
const ah=regionId('ah'),center=regionId('central')
let initial:string
const open=():Game=>JSON.parse(initial)
const file=(g:Game)=>g.directives![0]
const current=(g:Game)=>directiveDecision(g,g.agenda[0])
const at=(g:Game,t:number)=>{g.w.t=t;directiveStep(g)}
function answer(g:Game,mode:string){
  const option=current(g).options.find(o=>!o.disabled&&o.id.endsWith('-'+mode))!
  resolveDirective(g,option.id)
  g.agenda.shift()
}
beforeAll(()=>{
  const g=start({...defaults,seed:1979})
  const w=g.w=initialize(25,960,undefined,true)
  g.inspectionCareer=undefined
  g.circle=[];g.contacts=[];g.visits=[];g.agenda=[]
  for(const q of g.locals)for(const k of Object.keys(q) as (keyof typeof q)[])q[k]=48
  const serve=(place:number,agency?:string)=>{
    const s=index(w).byPlace[place].find(a=>!a.party&&a.grade===8&&a.agency===agency)!
    w.player=holder(w,s,false)!.id
  }
  serve(center,'planning')
  directiveAction(g,coordination(g).options.find(o=>o.id.endsWith('/ah'))!.id)
  answer(g,'survey')
  at(g,file(g).next);answer(g,'pilot')
  serve(center,'finance');at(g,file(g).next);answer(g,'sign')
  serve(ah);at(g,file(g).next)
  expect(file(g).stage).toBe('地方承接')
  initial=JSON.stringify(g)
},60000)

test.each(['省直協調','地市組織','基層執行'])('%s 分辦前後原任調離，依同一職掌找到合資格人選，不可空等至逾期',level=>{
  const before=open(),after=open()
  answer(after,'routine')
  const task=(g:Game)=>file(g).tasks!.find(a=>a.level===level)!
  const seat=task(after).seat!,prior=after.w.seats[seat].person!
  for(const g of [before,after])leave(g.w,g.w.people[prior],'調任')
  answer(before,'routine')
  const other=before.w.seats[task(before).seat!].person!
  expect(other).not.toBe(prior)
  for(const g of [before,after]){
    const row=task(g),budgets=g.locals.map(c=>c.budget)
    expect(budgets[ah]).toBe(46)
    for(let t=g.w.t+1;t<=row.at;t++)at(g,t)
    expect(row.by).toBe(other)
    const source=g.book.facts[row.source!],p=g.w.people[other]
    expect(source).toMatchObject({kind:level,at:row.at,place:regionKey(row.place),subject:other,
      office:{holder:officer(other),seat:g.w.seats[p.seat!].key,from:p.terms.at(-1)!.from}})
    expect(knownOriginal(g,officer(other),source.id)).toBeDefined()
    expect(known(g,officer(prior),source.id)).toEqual([])
    at(g,row.at)
    expect(g.locals.map(c=>c.budget)).toEqual(budgets)
    expect(file(g).evidence.filter(id=>g.book.facts[id].kind===level)).toHaveLength(1)
  }
})

test('地市收到交辦才離職，舊答覆失效，移交後新分工另行核權，前任不得讀取新原件',()=>{
  const g=open(),{w}=g,d=file(g)
  answer(g,'routine')
  const [desk,city,county]=d.tasks!
  at(g,desk.at)
  const departed=w.player=w.seats[city.seat!].person!
  const deputy=index(w).byPlace[city.place].find(s=>!s.party&&s.grade===5&&s.field==='綜合')!
  at(g,city.at)
  const old=current(g).options.find(o=>o.id.endsWith('-active'))!,energy=g.energy,budgets=g.locals.map(c=>c.budget)
  leave(w,me(g),'調任')
  expect(current(g).facts).toEqual([])
  expect(current(g).options.map(o=>o.id.split('-').at(-1))).toEqual(['forward'])
  expect(()=>resolveDirective(g,old.id)).toThrow()
  answer(g,'forward')
  const sent=g.book.facts[d.evidence.at(-1)!]
  expect(sent.kind).toBe('移交')
  expect(sent.office).toBeUndefined()
  expect(city.source).toBeUndefined()
  expect(g.energy).toBe(energy)
  w.player=deputy.person
  at(g,city.at+1)
  expect(g.agenda).toHaveLength(1)
  expect(d.pending?.seat).toBe(deputy.key)
  expect(()=>resolveDirective(g,old.id)).toThrow()
  answer(g,'active')
  expect(g.energy).toBe(energy-4)
  expect(city.by).toBe(deputy.person)
  expect(known(g,officer(departed),city.source!)).toEqual([])
  w.player=departed
  at(g,county.at);at(g,d.next)
  expect(d.stage).toBe('成效回報')
  expect(g.locals.map(c=>c.budget)).toEqual(budgets)
  expect(known(g,officer(departed),county.source!)).toEqual([])
  expect(coordination(g).history[0].value).not.toContain(g.book.facts[city.source!].text)
})

test('地方收件後須迴避財政，不得照舊落實，移交由當期其他合資格人選具名',()=>{
  const g=open(),{w}=g,d=file(g)
  answer(g,'routine')
  const [desk,city]=d.tasks!
  at(g,desk.at)
  const id=w.player=w.seats[city.seat!].person!
  at(g,city.at)
  const stale=current(g).options[0].id,budgets=g.locals.map(c=>c.budget)
  w.businessPlans=[{seat:city.seat!,start:me(g).terms.at(-1)!.from,tour:false,mode:'申報迴避',source:'當期申報',
    duties:[{firm:'firm:local',places:[city.place],fields:['財政']}]}]
  expect(current(g).options.map(o=>o.id.split('-').at(-1))).toEqual(['forward'])
  expect(()=>resolveDirective(g,stale)).toThrow()
  answer(g,'forward')
  at(g,city.at+1)
  expect(city.by).toBeDefined()
  expect(city.by).not.toBe(id)
  const f=g.book.facts[city.source!],p=w.people[city.by!]
  expect(f.office?.seat).toBe(w.seats[p.seat!].key)
  expect(f.office?.region).toBe(regionKey(city.place))
  expect(known(g,officer(id),f.id)).toEqual([])
  expect(g.locals.map(c=>c.budget)).toEqual(budgets)
})

test('分辦人只收本段回報，離任仍可閱本人經手原件，不授予其他級別的原件或核驗權',()=>{
  const g=open(),{w}=g,d=file(g)
  answer(g,'routine')
  const tasks=d.tasks!,budgets=g.locals.map(c=>c.budget)
  for(const task of tasks)at(g,task.at)
  const city=w.people[tasks[1].by!]
  leave(w,city,'調任')
  w.player=city.id
  at(g,d.next)
  expect(d.stage).toBe('成效回報')
  const audit=d.evidence.at(-1)!,report=g.book.facts[audit]
  expect(report.kind).toBe('成效查驗')
  expect(knownOriginal(g,officer(d.local!),audit)).toBeDefined()
  expect(g.log.at(-1)?.kind).toBe('分辦回報')
  const count=d.evidence.length
  at(g,w.t)
  expect(d.evidence).toHaveLength(count)
  expect(g.locals.map(c=>c.budget)).toEqual(budgets)
  for(const a of tasks){
    const who=officer(a.by!)
    expect(knownOriginal(g,who,a.source!)).toBeDefined()
    for(const other of tasks)if(other!==a)expect(known(g,who,other.source!)).toEqual([])
    expect(report.actors).not.toContain(who)
    expect(knownOriginal(g,who,audit)).toBeUndefined()
    const notice=known(g,who,audit)
    expect(notice).toMatchObject([{how:'通知',at:w.t,by:officer(d.local!)}])
    expect(notice[0].text).toContain(a.level)
    expect(notice[0].text).not.toContain('實際變動')
    w.player=a.by!
    const history=coordination(g).history[0]
    expect(history.label).toContain('成效通知')
    expect(history.value).toContain(notice[0].text)
    expect(history.value).not.toContain(report.text)
  }
})

// 暫停該地行政線分辦席位的履職，不改省級領導、中央簽批人或既定派交與財力。
function suspend(g:Game,place:number){
  for(const s of index(g.w).byPlace[place]){
    if(s.party||s.grade>6||s.person===null)continue
    g.w.people[s.person].restrictions=[{scope:'履職',from:g.w.t,source:'停職複核'}]
  }
}

test('派交全部未果，既有地方條件和投入不能憑空形成驗收成績及推廣資格',()=>{
  const g=open(),d=file(g),province=g.locals[ah]
  province.service=76;province.debt=46
  const before=province.economy
  answer(g,'active')
  const tasks=d.tasks!,due=d.next,budgets=g.locals.map(c=>c.budget)
  expect(budgets[ah]).toBe(44)
  for(const task of tasks)suspend(g,task.place)
  for(let t=g.w.t+1;t<=due;t++)at(g,t)
  expect(d.stage).toBe('成效回報')
  for(const task of tasks){
    expect(task.by).toBeUndefined()
    expect(g.book.facts[task.source!]).toMatchObject({kind:'分辦未果',place:regionKey(task.place)})
  }
  expect(d.outcome).toBe(0)
  expect(province.economy).toBe(before)
  expect(g.book.facts[d.evidence.at(-1)!].text).toContain('各層分辦均未落實')
  for(const id of [d.owner,d.local!,d.signed!,d.coSigned!])
    expect(g.w.people[id].results?.filter(([t,,ok])=>t===due&&ok)??[]).toEqual([])
  g.w.player=d.owner
  at(g,d.next)
  const expand=current(g).options.find(o=>o.id.endsWith('-expand'))!
  expect(expand.disabled).toBeTruthy()
  expect(()=>resolveDirective(g,expand.id)).toThrow()
  answer(g,'stop')
  expect(d.stage).toBe('歸檔')
  expect(g.locals.map(c=>c.budget)).toEqual(budgets)
})

test('地市暫無有權人，不阻斷同案已核定的縣級分辦，至核驗才記該市未果',()=>{
  const g=open(),d=file(g)
  answer(g,'routine')
  const [desk,city,county]=d.tasks!,due=d.next,budgets=g.locals.map(c=>c.budget)
  suspend(g,city.place)
  g.w.player=g.w.seats[county.seat!].person!
  for(let t=g.w.t+1;t<=county.at;t++)at(g,t)
  expect(g.book.facts[desk.source!].at).toBe(desk.at)
  expect(city.source).toBeUndefined()
  expect(g.agenda).toHaveLength(1)
  expect(d.pending?.seat).toBe(g.w.seats[county.seat!].key)
  answer(g,'routine')
  expect(g.book.facts[county.source!]).toMatchObject({at:county.at,kind:'基層執行',subject:g.w.player})
  for(let t=g.w.t+1;t<=due;t++)at(g,t)
  expect(d.stage).toBe('成效回報')
  expect(city.by).toBeUndefined()
  expect(g.book.facts[city.source!]).toMatchObject({at:due,kind:'分辦未果',place:regionKey(city.place)})
  expect(d.evidence.filter(id=>g.book.facts[id].kind==='基層執行')).toHaveLength(1)
  expect(g.locals.map(c=>c.budget)).toEqual(budgets)
})
