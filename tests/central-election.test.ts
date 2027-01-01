import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {start,pending,step} from '../packages/career/game.ts'
import {centralTick,centralReport} from '../packages/career/centralElection.ts'
import {calendar} from '../packages/career/summit.ts'
import {index,leave} from '../packages/career/officials.ts'
import {closeCentralRoles,centralRoles} from '../packages/career/officials/centralService.ts'
import {hooks,home,me} from '../packages/career/society.ts'
import {civilDay,firstDay,periodOf} from '../packages/career/time.ts'
import type {Game} from '../packages/career/life.ts'

// 已完成閉幕投票的受控分支。與普通基層長局分開，不由正式存檔匯入名冊或職務。
const base=start({...defaults,party:true,difficulty:'暢玩',seed:42})
const h=(g:Game)=>hooks(g,()=>{})
function congress(g:Game,y:number,ids?:number[]){
  const w=g.w,p=me(g),cfg=calendar(y),day=civilDay(cfg.congress)
  w.t=periodOf(day)
  ids??=[p.id,...index(w).byGrade[8].filter(a=>a.person!==null&&a.person!==p.id).slice(0,cfg.bureau+cfg.standing-1).map(a=>a.person!)]
  w.roster={term:cfg.term,at:w.t,full:ids.length,alternate:0,principals:ids,reserves:[],vacancies:0,day:cfg.congress}
  for(const id of ids){
    const q=w.people[id],old=q.central?.at(-1)
    if(old){old.to=w.t;old.toDay=day;old.vacated='屆滿'}
    ;(q.central??=[]).push({term:cfg.term,fromDay:day,from:w.t,role:'中央委員',route:old?'連任':'當選'})
    Object.assign(q,{party:true,partyFrom:w.t-600,birth:w.t-24*54,retire:w.t+340})
    if(id!==p.id)Object.assign(q,{skill:76,trust:75,merit:78,integrity:80})
  }
  centralTick(g,h(g))
}
function setup(y=2022,strong=true){
  const g=structuredClone(base),w=g.w,p=me(g)
  w.t=periodOf(civilDay(calendar(y).congress))-8
  const seat=index(w).byGrade[8].find(a=>a.chief&&a.party&&a.person!==null)!
  leave(w,p)
  leave(w,w.people[seat.person!])
  w.pending=w.pending.filter(id=>id!==seat.id)
  delete seat.opening
  seat.person=p.id
  p.seat=seat.id
  p.terms.push({seat:seat.id,from:w.t,reason:'受控前職'})
  Object.assign(p,{grade:8,merit:strong?100:30,skill:strong?99:42,trust:strong?98:50,integrity:90})
  g.energy=g.health=95
  congress(g,y)
  return g
}
function act(g:Game,prefix=''){
  const d=pending(g)!
  expect(d?.kind).toBe('中央選任')
  const id=d.options.find(a=>!a.disabled&&a.id.startsWith('high-'+prefix))!.id
  step(g,{type:'choose',id})
  return id
}
function finish(g:Game){
  let n=0
  while(g.centre?.letter){
    if(++n>36)throw Error('程序未結束')
    act(g)
  }
}
function when(g:Game,date:string){
  g.w.t=periodOf(civilDay(date))
  centralTick(g,h(g))
}
test('當屆名冊依序入局入常及特殊接班，交職可讀回，黨職與國家職按各自日期議決',()=>{
  const g=setup(),w=g.w,p=me(g),former=p.seat!,family=home(g),files=g.cases,count=w.people.length
  const first=act(g,'prepare')
  expect(()=>step(g,{type:'choose',id:first})).toThrow()
  act(g,'run')
  expect(centralRoles(w,p).map(a=>a.office)).toEqual(['政治局委員'])
  expect(p.seat).toBe(former)
  const copy=JSON.parse(JSON.stringify(g)) as Game
  for(const run of [g,copy]){
    finish(run)
    const r=run.w,q=me(run)
    const held=centralRoles(r,q)
    expect(held.map(a=>a.office)).toContain('總書記')
    expect(held.map(a=>a.office)).toContain('政治局常委')
    expect(held.every(a=>a.from==='2022-10-23')).toBe(true)
    expect(q.central).toHaveLength(1)
    expect(q.seat).toBeNull()
    expect(r.seats[former].opening?.previous).toBe(q.id)
    expect(r.people.length).toBe(count)
    expect(r.leadership!.terms.some(a=>a.office==='中央委員')).toBe(false)
    expect(run.centre!.history.some(a=>a.outcome?.includes('特殊接班'))).toBe(true)
    centralTick(run,h(run))
    expect(run.centre?.letter).toBeUndefined()
    when(run,'2023-03-10')
    finish(run)
    expect(centralRoles(r,q).find(a=>a.office==='國家主席')?.from).toBe('2023-03-10')
    expect(r.leadership!.terms.filter(a=>a.office==='國務院總理')).toHaveLength(1)
    expect(r.leadership!.terms.find(a=>a.office==='國務院總理')?.person).not.toBe(q.id)
  }
  expect(centralReport(g)).toEqual(centralReport(copy))
  expect(w.leadership).toEqual(copy.w.leadership)
  expect(home(g)).toBe(family)
  expect(g.cases).toBe(files)
  expect(pending(g)).toBeNull()
  const t=w.t
  step(g,{type:'advance',ticks:1})
  expect(w.t).toBe(t+1)
  expect(centralRoles(w,p).some(q=>q.office==='總書記')).toBe(true)
})
test('未入圍或婉辭不跳過當屆常委條件，原席照舊，無缺額不重選',()=>{
  for(const strong of [false,true]){
    const g=setup(2017,strong),w=g.w,p=me(g),seat=p.seat
    act(g,'consent')
    act(g,strong?'withdraw':'run')
    finish(g)
    expect(centralRoles(w,p).map(a=>a.office)).toEqual(strong?['黨軍委主席']:[])
    expect(p.seat).toBe(seat)
    expect(g.centre!.history.find(a=>a.office==='政治局委員')?.outcome).toContain(strong?'不參選':'落選')
    const n=w.leadership!.terms.length
    w.t++
    centralTick(g,h(g))
    expect(w.leadership!.terms).toHaveLength(n)
  }
})
test('屆中身故僅補實際缺額，留任者不重複交班，當期讀回不重投',()=>{
  const g=setup(),w=g.w,p=me(g)
  finish(g)
  const original=centralRoles(w,p).find(r=>r.office==='政治局委員')!
  const other=w.leadership!.terms.find(a=>a.office==='政治局委員'&&a.person!==p.id&&
    !w.leadership!.terms.some(b=>b.person===a.person&&b.office==='政治局常委'))!
  const q=w.people[other.person]
  closeCentralRoles(w,q,firstDay(w.t+1)-1,'身故')
  q.death={at:w.t,cause:'受控身故',source:'紀錄'}
  w.t++
  centralTick(g,h(g))
  expect(g.centre!.letter?.kind).toBe('查閱')
  finish(g)
  expect(original.to).toBeUndefined()
  expect(g.centre!.history.at(-1)).toMatchObject({office:'政治局委員',outcome:'本人仍在任，原任期不變。'})
  const n=w.leadership!.terms.length
  centralTick(g,h(g))
  expect(w.leadership!.terms).toHaveLength(n)
})
test('上屆常委按本屆身分續任，主動全面交班後不再爭取任何一職',()=>{
  const g=setup(2017),w=g.w,p=me(g)
  finish(g)
  when(g,'2018-03-17')
  finish(g)
  const ids=w.roster!.principals
  congress(g,2022,ids)
  finish(g)
  expect(centralRoles(w,p).find(a=>a.office==='總書記')).toMatchObject({year:2022,renewed:true})
  when(g,'2023-03-10')
  finish(g)
  congress(g,2027,ids)
  act(g,'retire')
  finish(g)
  expect(centralRoles(w,p).some(a=>a.office==='總書記')).toBe(false)
  expect(centralRoles(w,p).some(a=>a.office==='國家主席')).toBe(true)
  when(g,'2028-03-10')
  finish(g)
  expect(centralRoles(w,p)).toEqual([])
  expect(p.awaitingPost).toBeDefined()
})
test('未能通過健康與精力考察，不記成本人自願退出',()=>{
  const g=setup(2017)
  finish(g)
  g.energy=10
  congress(g,2022,g.w.roster!.principals)
  finish(g)
  const result=g.centre!.history.findLast(q=>q.office==='總書記')
  expect(result?.outcome).toContain('精力不足')
  expect(result?.outcome).not.toContain('主動')
})
test('僅交回總書記，當屆仍有其他職務可參加考察',()=>{
  const g=setup(2017),p=me(g)
  while(g.centre!.letter){
    const d=pending(g)!
    act(g,d.title.includes('黨軍委主席')&&d.options.some(q=>q.id.includes('withdraw'))?'withdraw':'')
  }
  expect(centralRoles(g.w,p).filter(a=>a.office.includes('軍委'))).toHaveLength(0)
  congress(g,2022,g.w.roster!.principals)
  while(!pending(g)?.title.startsWith('總書記'))act(g)
  act(g,'withdraw')
  act(g,'confirm')
  expect(pending(g)?.title).toContain('黨軍委主席')
  act(g,'run')
  finish(g)
  expect(centralRoles(g.w,p).some(a=>a.office==='黨軍委主席')).toBe(true)
})

function law(g:Game,mode:string){
  const d=pending(g)!
  expect(d.kind).toBe('中央修憲')
  const id=d.options.find(o=>o.id.startsWith('high-law-'+mode+'-'))!.id
  step(g,{type:'choose',id})
}
test('修正案逐筆建議、提議、表決及公布，改變第三屆主席資格，不影響總書記續任',()=>{
  for(const approve of [true,false]){
    const g=setup(2017),w=g.w,p=me(g)
    finish(g)
    when(g,'2018-01-19')
    law(g,approve?'wide':'keep')
    if(approve){
      law(g,'committee')
      expect(g.centre!.amendment.result).toBe('已提議')
      when(g,'2018-03-11')
      law(g,'vote')
      expect(g.centre!.amendment.result).toBe('待公布')
      expect(g.centre!.amendment.effective).toBeUndefined()
      law(g,'publish')
      expect(g.centre!.amendment.effective).toBe('2018-03-11')
    }
    when(g,'2018-03-17')
    finish(g)
    for(const year of [2022,2027]){
      congress(g,year,w.roster!.principals)
      finish(g)
      when(g,calendar(year).national)
      finish(g)
    }
    expect(centralRoles(w,p).some(q=>q.office==='總書記'&&q.renewed)).toBe(true)
    expect(centralRoles(w,p).some(q=>q.office==='國家主席'&&q.year===2027)).toBe(approve)
  }
})
test('未介入任期條款時循史實逐步生效，交班承諾只按當屆本人是否參選核銷',()=>{
  const ordinary=setup(2017,false)
  finish(ordinary)
  when(ordinary,'2018-01-19')
  expect(ordinary.centre!.amendment.result).toBe('已提議')
  when(ordinary,'2018-03-11')
  expect(ordinary.centre!.amendment).toMatchObject({result:'已生效',historical:true,yes:2958})
  for(const retire of [false,true]){
    const g=setup(2017)
    finish(g)
    g.centre!.promises.push({person:me(g).id,office:'總書記',year:2022})
    congress(g,2022,g.w.roster!.principals)
    act(g,retire?'retire':'prepare')
    if(!retire){
      while(!pending(g)?.title.startsWith('總書記'))act(g)
      expect(pending(g)!.options[0].confirm).toContain('失信')
    }
    finish(g)
    expect(g.centre!.promises[0].result).toBe(retire?'履約':'失信')
  }
})
