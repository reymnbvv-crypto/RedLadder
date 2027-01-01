import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {start,pending,step} from '../packages/career/game.ts'
import {calendar,newSummit,summitStep,summitView} from '../packages/career/summit.ts'
import {nationalPolicyTick,answerNationalPolicy} from '../packages/career/centralPolicy.ts'
import {hooks,me} from '../packages/career/society.ts'
import {index} from '../packages/career/officials.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {vitalState} from '../packages/career/vitality.ts'
import type {Game} from '../packages/career/life.ts'

// 受控名冊只用於日期與職權邊界的單測，沿用實際官員、地方及存檔結構。
const base=start({...defaults,party:true,seed:42})
const h=(g:Game)=>hooks(g,()=>{})
test('獨立推演下一封先列交辦答覆、實際接手與支出，原始紀事仍在',()=>{
  let s=newSummit({year:2012,seed:2007})
  for(let i=0;i<45&&s.phase!=='施政';i++)s=summitStep(s,summitView(s).options[0].id)
  s=summitStep(s,'policy-2012-plan-risk')
  s.people[1].energy=0
  const report=summitView(summitStep(s,'policy-2012-team-1'))
  expect(report.detail[0]).toMatch(/婉拒前期會商.*實際接手 · 主管部門.*支出 8 點/)
  expect(report.history.some(q=>q.text.includes('婉拒前期會商'))).toBe(true)
  expect(report.history.some(q=>q.text.includes('地方支出'))).toBe(true)
})
function roster(g:Game,year:number,ids:number[]){
  const w=g.w,c=calendar(year),fromDay=civilDay(c.congress),from=periodOf(fromDay)
  w.t=from
  w.roster={at:from,term:c.term,full:ids.length,alternate:0,principals:ids,reserves:[],vacancies:0,day:c.congress}
  w.leadership??={terms:[]}
  for(const r of w.leadership.terms)if(!r.to)r.to=c.plenum
  for(const [i,id] of ids.entries()){
    const p=w.people[id]
    Object.assign(p,{party:true,partyFrom:from-500,birth:from-52*24,retire:from+420,trust:93,integrity:95,merit:90,skill:92,goal:'專業深耕'})
    ;(p.central??=[]).push({term:c.term,fromDay,from,role:'中央委員',route:'當選'})
    const offices=['政治局委員','政治局常委','總書記'] as const
    for(const office of offices.slice(0,i?2:3))w.leadership.terms.push({
      year,person:id,office,seat:i,from:c.plenum,procedure:'受控選任',renewed:false
    })
  }
  g.centre={year,serial:g.centre?.serial??0,queue:[],history:[],session:{effort:0,mode:'參選'},
    promises:g.centre?.promises??[],amendment:{historical:false,result:'待議',total:0}}
}
function setup(){
  const g=structuredClone(base)
  const ids=index(g.w).byGrade[8].filter(r=>r.person!==null&&r.person!==me(g).id).slice(0,3).map(r=>r.person!)
  roster(g,2037,[me(g).id,...ids])
  return g
}
function when(g:Game,date:string){
  g.w.t=periodOf(civilDay(date))
  nationalPolicyTick(g,h(g))
  return g.centre!.letter
}
function act(g:Game,mode:string,agree=true){
  const c=g.centre!,id='high-policy-'+c.year+'-'+mode+'-'+c.serial,at=g.w.t
  const committee=h(g)
  if(mode.startsWith('team-'))committee.speaker=()=>agree?10:-10
  answerNationalPolicy(g,committee,id)
  expect(g.w.t).toBe(at)
  return id
}
const cycle=(g:Game)=>g.nationalPolicy!.cycles[0]
function propose(g:Game,mode='risk'){
  when(g,'2038-04-01')
  act(g,'plan-'+mode)
  act(g,'read')
  expect(g.centre!.letter).toBeUndefined()
  expect(when(g,'2038-04-16')?.kind).toBe('簽署')
  expect(g.nationalPolicy!.ballot).toBeUndefined()
}
function decide(g:Game,date:string,mode:string){
  when(g,date)
  act(g,mode)
  act(g,'read')
}
test('普通生涯藉由當期選項觸發常委及政治局實際會商，重播不再撥款',()=>{
  const g=setup()
  when(g,'2038-04-01')
  function select(mode:string){
    const d=pending(g)!
    expect(d.kind).toBe('中央施政')
    const id=d.options.find(a=>a.id.includes('-'+mode+'-'))!.id
    step(g,{type:'choose',id})
    return id
  }
  select('plan-risk')
  select('read')
  when(g,'2038-04-16')
  const id=select('team-office')
  const record=g.nationalPolicy!.ballot!
  expect(record.text).toMatch(/政治局常委贊成 \d+／4.*政治局委員贊成 \d+／4/)
  expect(pending(g)!.body).toContain(record.text)
  expect(!!cycle(g).started).toBe(record.passed)
  const budget=cycle(g).balance
  expect(()=>step(g,{type:'choose',id})).toThrow()
  expect(cycle(g).balance).toBe(budget)
})
test('2037 後仍可接班，原案逐期決定並延續到離任後的真實地方與現任回查',()=>{
  const g=setup(),p=me(g),energy=g.energy,count=g.w.people.length
  expect(when(g,'2038-03-16')).toBeUndefined()
  propose(g)
  const team=g.centre!.letter!.decision.options.find(q=>q.id.includes('-team-')&&!q.id.includes('-office-'))!
  expect(team.detail).toContain('52 歲')
  const id=Number(team.id.split('-').at(-2)),delegate=g.w.people[id]
  const row=cycle(g).sites[0],area=g.locals[row.place]
  area.debt=0
  area.budget=1
  area.safety=95
  expect(g.energy).toBe(energy-3)
  expect(cycle(g).started).toBeUndefined()
  const chosen=act(g,'team-'+id),body=g.centre!.letter!.decision.body
  expect(body).toMatch(/^.+接受前期會商.*實際接手.*支出 8 點.*政治局常委贊成 4／4/)
  expect(cycle(g).lead).toBe(id)
  expect(delegate.vital?.fatigue).toBe(7)
  expect(area.budget).toBe(0)
  expect(area.debt).toBe(cycle(g).sites[0].loan)
  expect(()=>answerNationalPolicy(g,h(g),chosen)).toThrow()
  expect(g.nationalPolicy!.history.every(q=>q.date<='2038-04-16')).toBe(true)
  expect(g.nationalPolicy!.history.some(q=>q.text.includes('汛情'))).toBe(false)
  act(g,'read')
  expect(when(g,'2039-07-16')).toBeUndefined()
  expect(cycle(g).disaster).toBeUndefined()
  decide(g,'2039-08-01','flood-self')
  expect(g.energy).toBe(energy-19)
  expect(cycle(g).disaster?.date).toBe('2039-08-01')
  const service=area.service,merit=delegate.merit,trust=delegate.trust
  decide(g,'2040-10-01','check-inspect')
  expect(delegate.merit).not.toBe(merit)
  expect(delegate.trust).not.toBe(trust)
  expect(cycle(g).reform?.effective).toBeUndefined()
  expect(area.service).toBe(service)
  when(g,'2041-04-01')
  expect(cycle(g).reform?.effective).toBe('2041-04-01')
  expect(area.service).toBe(service+2)
  when(g,'2041-04-01')
  expect(area.service).toBe(service+2)
  const succession=when(g,'2042-04-16')!.decision
  expect([succession.body,...succession.options.map(r=>r.detail)].join('')).not.toMatch(/(支持|實績)\s*\d/)
  act(g,'promise-'+id)
  act(g,'read')
  expect(g.centre!.promises).toEqual([{person:p.id,office:'總書記',year:2042}])
  expect(g.centre!.successor).toBe(id)
  expect(g.centre!.successorYear).toBe(2042)
  const chair=g.w.roster!.principals.find(x=>x!==p.id&&x!==id)!
  roster(g,2042,[chair])
  const before=structuredClone(cycle(g))
  const receipt=when(g,'2043-04-01')!
  expect(receipt.kind).toBe('回執')
  expect(receipt.decision.body).toContain(g.w.people[chair].name+'主持')
  expect(receipt.decision.options).toHaveLength(1)
  expect(cycle(g)).toEqual({...before,follow:{date:'2043-04-01',chair,passed:expect.any(Number)}})
  const after=structuredClone(area)
  act(g,'receipt')
  expect(g.centre!.letter).toBeUndefined()
  expect(area).toEqual(after)
  expect(g.w.people.length).toBe(count)
  expect(me(g)).toBe(p)
})
test('婉拒與反對均保留，未通過不動支，重讀不再追記',()=>{
  const g=setup()
  propose(g)
  const team=g.centre!.letter!.decision.options[1],id=Number(team.id.split('-').at(-2))
  vitalState(g,g.w.people[id]).fatigue=75
  const copy=JSON.parse(JSON.stringify(g)) as Game
  for(const each of [g,copy]){
    const before=cycle(each).sites.map(r=>({...each.locals[r.place]}))
    act(each,'team-'+id,false)
    expect(each.centre!.letter!.decision.body).toMatch(/婉拒.*實際接手.*主管部門.*支出 0 點.*政治局委員贊成 1／4/)
    expect(cycle(each).started).toBeUndefined()
    expect(cycle(each).lead).toBeUndefined()
    expect(cycle(each).decision).toBe('未通過')
    expect(cycle(each).sites.map(r=>each.locals[r.place])).toEqual(before)
    act(each,'read')
  }
  expect(copy.nationalPolicy).toEqual(g.nationalPolicy)
})
test('來文送達後本期立案，先撤回才可查閱，不記票、動支或重發同一封',()=>{
  const g=setup()
  propose(g)
  const original=pending(g)!,id=original.options[0].id,energy=g.energy
  expect(original.body).not.toMatch(/(支持|實績)\s*\d/)
  const before=structuredClone(cycle(g)),local=before.sites.map(r=>({...g.locals[r.place]}))
  const committee={...h(g),underInquiry:(id:number)=>id===me(g).id}
  answerNationalPolicy(g,committee,id)
  expect(g.nationalPolicy!.ballot).toBeUndefined()
  expect(g.centre!.letter?.kind).toBe('查閱')
  expect(pending(g)?.body).toContain('已撤回')
  expect(g.energy).toBe(energy)
  expect(cycle(g)).toEqual(before)
  expect(before.sites.map(r=>g.locals[r.place])).toEqual(local)
  act(g,'read')
  nationalPolicyTick(g,h(g))
  expect(g.centre!.letter).toBeUndefined()
  expect(()=>answerNationalPolicy(g,h(g),id)).toThrow()
})
test('補批、覆核及改革分年生效，續任者須先收回執再立新案',()=>{
  const g=setup()
  propose(g,'survey')
  act(g,'team-office')
  act(g,'read')
  decide(g,'2039-08-01','flood-local')
  const flood=cycle(g).disaster
  decide(g,'2040-10-01','check-approve')
  expect(cycle(g).started).toBe('2040-10-01')
  expect(cycle(g).findings).toBeUndefined()
  expect(cycle(g).reform).toBeUndefined()
  decide(g,'2041-10-01','check-office')
  expect(cycle(g).reform?.due).toBe('2042-02-01')
  expect(cycle(g).disaster).toEqual(flood)
  when(g,'2042-02-01')
  expect(cycle(g).reform?.due).toBeUndefined()
  decide(g,'2042-04-16','collective')
  roster(g,2042,g.w.roster!.principals)
  expect(when(g,'2043-04-01')?.kind).toBe('回執')
  act(g,'receipt')
  expect(g.centre!.letter?.kind).toBe('選擇')
  act(g,'plan-match')
  expect(g.nationalPolicy!.cycles.map(a=>a.year)).toEqual([2037,2042])
})
test('屆中已交出職權，原簽不能代表新任，後任按原工程續辦',()=>{
  const g=setup(),p=me(g)
  propose(g)
  act(g,'team-office')
  act(g,'read')
  const terms=g.w.leadership!.terms,old=terms.find(r=>r.office==='總書記')!
  old.to='2039-02-01'
  terms.push({...old,person:g.w.roster!.principals[1],from:old.to,to:undefined})
  const energy=g.energy
  expect(when(g,'2039-08-01')).toBeUndefined()
  expect(cycle(g).owner).toBe(p.id)
  expect(cycle(g).disaster?.mode).toBe('local')
  expect(g.energy).toBe(energy)
  expect(when(g,'2040-10-01')).toBeUndefined()
  expect(cycle(g).findings?.date).toBe('2040-10-01')
  expect(when(g,'2042-04-16')).toBeUndefined()
})
