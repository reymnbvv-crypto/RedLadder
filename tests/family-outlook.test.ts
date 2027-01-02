import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {companyNeed,estimate,expenses,familyView,household,money,paidRest,post,rates,settle,spend} from '../packages/career/family.ts'
import {assetAction,holdingsView} from '../packages/career/holdings.ts'
import {homePromises} from '../packages/career/household.ts'
import {householdRecovery,recover} from '../packages/career/assignments.ts'
import {home,me,town} from '../packages/career/society.ts'
import {start,step} from '../packages/career/game.ts'

const at=(y:number)=>24*(y-1979)
const p={id:7,grade:1,entered:0,birth:-24*24}
test('已付清才有改善生活的精力，單改選項沒有收益；借款及缺款時停止',()=>{
  const f=household(p,0,0,7,defaults)
  f.cash=100*rates(0)[0]
  f.budget='奢華'
  expect(paidRest(f,1)).toBe(0)
  settle(p,f,1,0,7,true,true)
  expect(paidRest(f,2)).toBe(2)
  f.budget='節儉'
  expect(paidRest(f,3)).toBe(2)
  settle(p,f,3,0,7,true,true)
  expect(paidRest(f,4)).toBe(0)
  f.cash=0;f.budget='奢華'
  settle(p,f,5,0,7,true,true)
  expect(f.debt).toBeGreaterThan(0)
  expect(paidRest(f,6)).toBe(0)
  expect(familyView(p,f,5,0).outlook).toMatchObject({available:0,warning:true})
})

test('單薪有房貸的家庭可見未繳本金、子女費用及可用現金，不以借入當作收入',()=>{
  const t=at(2018),base=rates(t)[0],f=household(p,0,t,7,{...defaults,married:true})
  f.cash=base*60;f.spouse!.resume=t+20;f.children=[t-11*24]
  spend(f,t,'home',0)
  const view=()=>familyView(p,f,t,0).outlook
  expect(view().future.join()).toContain('初中')
  const delta=estimate(p,f,t,0).delta
  expect(delta).toBeLessThan(0)
  expect(view().available).toBe((f.cash+delta)/100)
  const income=f.income
  post(f,t,0,0,base)
  expect(f.income).toBe(income)
  expect(view().details.find(x=>x.label==='年內現金增減')?.value).toContain(money(f.financing!))
  f.cash=0
  f.dwelling!.overdue=base*5
  expect(view().text).toContain('仍差房貸本金')
  expect(view().available).toBe(0)
})

test('十二月關帳後顯示當年實收與實支，次年不重複',()=>{
  const f=household(p,0,22,7,defaults)
  settle(p,f,23,0,7,true,true)
  const amounts=(t:number)=>familyView(p,f,t,0).outlook.details[0].value
  expect(amounts(23)).toBe(money(f.annual[0][1])+' ／ '+money(f.annual[0][2]))
  expect(amounts(24)).toBe(money(0)+' ／ '+money(0))
})

test('半年的節儉讓日用降低、和睦恢復略慢，家政只抵一次必要家務',()=>{
  const g=start({...defaults,married:true}),f=home(g),a=f.arrangement!
  const same=structuredClone(f)
  f.harmony=same.harmony=50;f.childDue=same.childDue=-1
  f.budget='節儉'
  for(let t=1;t<=11;t+=2)for(const h of [f,same])settle(me(g),h,t,town(g),1,true,true)
  expect(f.cash).toBeGreaterThan(same.cash)
  expect(f.harmony).toBe(same.harmony-1)
  g.w.t=at(1998);f.cash=rates(g.w.t)[0]*12
  a.repair=g.w.t+12;a.task='陪伴約定'
  expect(expenses(f,g.w.t).some(x=>x.id==='housework')).toBe(false)
  a.task='分擔進修期間的家務'
  const before=f.cash
  spend(f,g.w.t,'housework',town(g))
  expect(f.cash).toBeLessThan(before)
  expect(a.careAt).toBe(0)
  expect(companyNeed(a)).toBe(4)
  expect(homePromises(g).find(x=>x.key==='company')?.need).toBe(4)
  expect(expenses(f,g.w.t+2).some(o=>o.id==='housework')).toBe(false)
})

test('合法存款、家電與汽車有不同用途，同一趟旅程最多加一次便利',()=>{
  const g=start({...defaults,background:'高幹子弟',married:true}),f=home(g)
  step(g,{type:'spend',id:'appliance'})
  expect(f.major.at(-1)?.reason).toBe('添置自行車')
  expect(householdRecovery(g,1,0)).toBe(1)
  expect(householdRecovery(g,72,0)).toBe(1)
  expect(householdRecovery(g,73,0)).toBe(0)
  g.w.t=at(2000);f.cash=f.arrangement!.own=rates(g.w.t)[0]*150
  f.home=town(g)+1
  const before=f.cash
  step(g,{type:'finance',mode:'定存',cents:12000})
  expect(f.cash).toBe(before)
  const buy=()=>assetAction(g,holdingsView(g).quotes.find(q=>q.name==='家用汽車')!.choices[0].action)
  const travel=()=>recover(g,g.w.t+1,41,50,0,0,1,1).energy
  const normal=travel()
  buy()
  expect(travel()).toBe(normal+1)
  const route=g.w.seats.find(s=>s.person!==null&&s.place!==town(g))!
  g.visits.push(route.person!)
  expect(householdRecovery(g,g.w.t+1,1)).toBe(1)
  g.visits.pop()
  expect(householdRecovery(g,g.w.t+1,0)).toBe(0)
  expect(householdRecovery(g,g.w.t+1,1)).toBe(1)
  expect(g.finance.deposits[0].principal).toBe(12000)
})
