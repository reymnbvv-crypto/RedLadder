import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {partnerIncome} from '../packages/career/couple.ts'
import {estateSuccessors,estateTick,settleEstate} from '../packages/career/estate.ts'
import {officer,record,unit} from '../packages/career/events.ts'
import {estimate,expenses,formerPupils,maintenance,rates,schooling,settle,spend} from '../packages/career/family.ts'
import {financeView} from '../packages/career/finance.ts'
import {start,step} from '../packages/career/game.ts'
import {livingParent,syncHousehold} from '../packages/career/household.ts'
import {kinAction,kinCash,kinTick,kinView,syncKin} from '../packages/career/kin.ts'
import {death} from '../packages/career/mortality.ts'
import {checkRetirements} from '../packages/career/separation.ts'
import {home,me,town} from '../packages/career/society.ts'

const fixture=start({...defaults,year:1979,seed:7,difficulty:'寬鬆',married:true,party:true,spouseType:'一般'})
function fresh(){
  const g=structuredClone(fixture),f=home(g),p=me(g)
  g.w.t=69
  f.children=[69];f.childDue=-1
  syncKin(g)
  estateTick(g)
  const k=g.kin.people.find(k=>k.role==='配偶')!,child=g.kin.people.find(k=>k.role==='子女')!
  return {g,p,f,a:f.arrangement!,k,child}
}
function divorce(payRate?:number){
  const state=fresh(),{g,f,a}=state
  if(payRate!==undefined)f.spouse!.rate=payRate
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-away'})
  const ex=a.previous[0]
  return {...state,ex}
}
// 全國名冊會改變配偶的初始薪資。固定為基準的九成，可付生活費但最後一個在學月仍有缺口。
function studentHome(){
  const state=divorce(90),{g,ex,child}=state
  ex.balance=0
  g.w.t=child.birth+22*24-2
  return state
}
test('1979／7 分戶，滿 18 歲扶養停止、教育續至 22 歲，短缺列未付，日後收入補繳',()=>{
  const {g,f,p,ex,k,child}=studentHome()
  const t=g.w.t,[base,living]=rates(t),pay=Math.round(base*ex.partner.rate/100)
  const tuition=schooling(ex.children,t,undefined,formerPupils(home(g),ex))
  const adult=child.birth+18*24
  expect(maintenance(ex,adult-1)).toBeGreaterThan(0)
  expect(maintenance(ex,adult)).toBe(0)
  expect(tuition).toBeGreaterThan(0)
  const short=living+tuition-pay
  expect(short).toBeGreaterThan(0)
  syncHousehold(g)
  expect(estimate(p,f,t,town(g)).outgoing).toBe(0)
  expect([ex.balance,kinCash(g,k),ex.unpaid,ex.received]).toEqual([0,0,short,0])
  syncHousehold(g);kinTick(g)
  expect(ex.unpaid).toBe(short)
  k.trust=70
  kinAction(g,{type:'relative',mode:'explain',id:k.id})
  const letter=kinView(g).people.find(p=>p.id===k.id)!.letters[0].text
  expect(letter).toContain('教育')
  expect(letter).toContain('未付')
  g.w.t+=2
  expect(schooling(ex.children,g.w.t)).toBe(0)
  syncHousehold(g);kinTick(g)
  expect(ex.balance-ex.unpaid).toBe(pay-living-short)
  expect(ex.balance).toBeGreaterThanOrEqual(0)
  expect(ex.unpaid).toBeLessThan(short)
})
test('共同帳額度用盡，未付的扶養費不先入對方帳，補付時才記實收',()=>{
  const {g,p,f,ex}=divorce()
  const t=g.w.t=71,[base]=rates(t),due=maintenance(ex,t)
  expect(due).toBeGreaterThan(0)
  f.debt=base*6;f.cash=0
  p.custody={kind:'在押',source:'假設本期在押',from:t,until:t+1}
  syncHousehold(g);settle(p,f,t,town(g),g.w.seed,true,true);kinTick(g)
  expect(ex.received).toBe(0)
  expect(f.unpaid).toBeGreaterThanOrEqual(due)
  const unpaid=f.unpaid!
  g.w.t=73
  const m=estimate(p,f,73,town(g))
  syncHousehold(g);settle(p,f,73,town(g),g.w.seed,true,true);kinTick(g)
  expect(ex.received).toBe(maintenance(ex,73)+Math.min(due,m.arrears))
  expect(f.unpaid).toBe(unpaid-m.arrears)
})
test('一般前配偶先亡，分戶先清欠款，餘款只交親生子女，停付扶養費',()=>{
  const {g,f,k,child,a,ex,p}=divorce()
  ex.balance=1100;ex.unpaid=120;ex.debt=80
  const saved=a.own,common=f.cash,before=kinCash(g,child)
  g.estate.people[k.id]!.birth=k.birth=-120*24
  g.w.t=71
  estateTick(g)
  expect(k.dead).toBe(71)
  expect(ex.deceased).toBe(71)
  expect(estateSuccessors(g,k.id).map(x=>x.owner)).toEqual([child.id])
  expect(kinCash(g,child)).toBe(before+900)
  expect(kinCash(g,k)+ex.debt+ex.unpaid).toBe(0)
  expect(f.children).toEqual([69])
  expect(maintenance(ex,73)).toBe(0)
  expect(child.ties.at(-1)).toMatchObject({from:71,guardian:officer(p.id)})
  expect([a.own,f.cash]).toEqual([saved,common])
  g.w.t=95
  estateTick(g)
  expect(kinCash(g,child)).toBe(before+900)
})
test('一般配偶先亡，先析夫妻共有，原配偶私帳只入遺產一次，未成年子女留本戶',()=>{
  const {g,f,k,child,a,p}=fresh()
  const s=f.spouse!
  f.cash=2000;s.reserve=1000;f.unpaid=0;f.debt=100
  g.estate.people[k.id]!.birth=k.birth=-120*24
  const before=a.own
  g.w.t=71
  estateTick(g)
  expect(f.spouse).toBeNull()
  expect(f.children).toEqual([69])
  expect([a.widowed,k.dead,s.reserve,f.cash,f.debt]).toEqual([71,71,0,1000,50])
  expect([a.own-before,kinCash(g,child)]).toEqual([975,975])
  expect(estateSuccessors(g,k.id).map(x=>x.owner)).toEqual([officer(p.id),child.id])
  expect(estimate(p,f,73,town(g)).spouse).toBe(0)
})
test('分戶教育費有欠款，本人先亡時獨立帳不倒扣，不把負現金重算一次',()=>{
  const {g,ex,k,p}=studentHome()
  const t=g.w.t,[base,living]=rates(t)
  const short=living+schooling(ex.children,t,undefined,formerPupils(home(g),ex))-Math.round(base*ex.partner.rate/100)
  expect(short).toBeGreaterThan(0)
  syncHousehold(g);kinTick(g)
  expect(ex.unpaid).toBe(short)
  record(g,{id:'證明',kind:'臨終診斷',at:t,subject:p.id,actors:[unit('醫院')],text:'經搶救無效。'})
  death(g,p.id,'病故','證明')
  settleEstate(g)
  expect(g.estate.people[k.id]).toMatchObject({debt:short,cash:0})
})
test('父母最後一位去世後，次月停止贍養預算與扣款',()=>{
  const {g,f,p}=fresh()
  const parents=g.kin.people.filter(k=>k.role==='父親'||k.role==='母親')
  g.estate.people[parents[0].id]!.birth=parents[0].birth=-120*24
  g.w.t=71
  estateTick(g)
  expect(livingParent(g)).toBe(true)
  expect(estimate(p,f,73,town(g)).care).toBeGreaterThan(0)
  g.estate.people[parents[1].id]!.birth=parents[1].birth=-120*24
  g.w.t=95
  estateTick(g)
  expect(livingParent(g)).toBe(false)
  g.w.t=97
  const m=estimate(p,f,97,town(g)),before=f.cash
  expect(m.care).toBe(0)
  settle(p,f,97,town(g),g.w.seed,true,true)
  expect(f.cash).toBe(before+m.income-m.costs-m.tuition)
})
test('還款與提前還款共用本月生活費底限，多一分拒絕，足額只扣一次',()=>{
  const g=structuredClone(fixture),p=me(g),f=home(g)
  const {costs}=estimate(p,f,0,town(g))
  f.cash=costs+500;f.debt=1000
  const other=structuredClone(f)
  expect(financeView(g).repayable).toBe(5)
  expect(()=>step(g,{type:'finance',mode:'還款',cents:501})).toThrow()
  expect([f.cash,f.debt,g.visits.length]).toEqual([costs+500,1000,0])
  step(g,{type:'finance',mode:'還款',cents:500})
  expect([f.cash,f.debt]).toEqual([costs,500])
  expect(expenses(f,0,town(g)).find(o=>o.id==='repay')?.disabled).toBeTruthy()
  spend(other,0,'repay',town(g))
  expect([other.cash,other.debt]).toEqual([costs,500])
})
test('幹部配偶交職前另案拘束，終止隨遷和辭職，不影響本人薪資，解禁後照常計薪',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'}),f=home(g),q=g.w.people[g.w.spouse!],s=f.spouse!
  const t=g.w.t+1,seat=q.seat,p=me(g),own=estimate(p,f,t,town(g)).pay
  g.w.resignation={person:q.id,at:t,move:true}
  s.stage='交接'
  const free=structuredClone(g)
  checkRetirements(free,t)
  expect(free.w.resignation?.person).toBe(q.id)
  q.additionalCustody=[{kind:'在押',source:'另案拘束',from:t,until:t+1}]
  checkRetirements(g,t)
  expect(g.w.resignation??s.stage).toBeUndefined()
  g.w.t=t
  syncHousehold(g)
  expect(q.seat).toBe(seat)
  expect(estimate(p,f,t,town(g))).toMatchObject({pay:own,spouse:0})
  expect(partnerIncome(q,s,t+1,f.home)).toBeGreaterThan(0)
},30000)
