import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {credit,estimate,expenses,familyView,household,post,rates,settle,spend,type Member} from '../packages/career/family.ts'
import {syncHousehold} from '../packages/career/household.ts'
import {quotation} from '../packages/career/housing.ts'
import {regionId} from '../packages/career/officials/regions.ts'
import {start,step} from '../packages/career/game.ts'
import {record,unit} from '../packages/career/events.ts'
import {settleEstate} from '../packages/career/estate.ts'
import {firstDay} from '../packages/career/time.ts'
import {death} from '../packages/career/mortality.ts'
import {home,me,town} from '../packages/career/society.ts'

const t=(year:number)=>24*(year-1979)
const p:Member={id:26,home:0,birth:-528,entered:0,grade:4,seat:1}
function familyAt(y:number){
  const f=household(p,0,t(y),55,{...defaults,married:true})
  f.cash=rates(t(y))[0]*200
  return f
}

test('宿舍、同住、分房及房改購買均按當年資格，房改五年內限制租售',()=>{
  const f=familyAt(1979)
  expect(estimate(p,f,0,0).shelter.kind).toBe('單位宿舍')
  const low={...p,grade:0}
  expect(expenses(f,0,0,low).find(o=>o.id==='home-unit')?.disabled).toBeTruthy()
  expect(()=>spend(f,0,'home-unit',0,undefined,low)).toThrow()
  spend(f,0,'home-parents',0,undefined,p)
  expect(estimate(p,f,1,0).shelter.kind).toBe('同住父母家')
  spend(f,t(1991),'home-large',0,undefined,p)
  expect(estimate(p,f,t(1991),0).shelter.kind).toBe('寬敞公房')
  expect(()=>spend(f,t(1991)+4,'home-reform',0,undefined,p)).toThrow()
  spend(f,t(1992),'home-reform',0,undefined,p)
  expect(f.dwelling?.left).toBe(180)
  expect(f.dwelling?.price).toBeLessThan(quotation(0,t(1992)).house.price)
  expect(()=>spend(f,t(1993),'home-sell',0)).toThrow()
  expect(()=>spend(f,t(1993),'home-let',0)).toThrow()
  spend(f,t(1997),'home-let',0)
  expect(estimate(p,f,t(1997),0).shelter.rentIn).toBeGreaterThan(0)
})

test('商品房按地區與年代定價，同戶在自住、出租、跨地及遷居時只收實際租金',()=>{
  const at=t(2010),f=familyAt(2010),base=rates(at)[0]
  const county=quotation(0,at),bj=quotation(regionId('bj'),at)
  expect(county.house.price).toBeGreaterThan(45*base)
  expect(bj.house.price).toBeGreaterThan(2*county.house.price)
  const rent=estimate(p,f,at,0).shelter.rate
  expect(rent).toBeGreaterThan(0)
  const before=f.cash
  spend(f,at,'home',0)
  const local=estimate(p,f,at,0),away=estimate(p,f,at,1),move=estimate(p,f,at,1,'move')
  expect(f.cash).toBe(before-county.down)
  expect(local.shelter.rate+local.housing).toBe(0)
  expect(away.shelter.rate).toBe(0)
  expect(away.housing).toBeGreaterThan(0)
  expect(move.housing).toBe(0)
  expect(move.shelter.rate).toBeGreaterThan(0)
  f.home=1
  expect(estimate(p,f,at,0)).toMatchObject({housing:0,away:true})
  spend(f,at+2,'home-let',0)
  const rented=estimate(p,f,at+2,0)
  expect(rented.shelter.rentIn).toBeGreaterThan(0)
  expect(rented.housing).toBeGreaterThan(0)
  expect(familyView(p,f,at+2,0).agreements.some(r=>r.label==='剩餘房貸')).toBe(true)
  spend(f,at+4,'home-back',0)
  expect(estimate(p,f,at+4,0).shelter.rentIn).toBe(0)
  const cash=f.cash
  spend(f,at+6,'home-sell',0)
  expect(f.cash).toBe(cash+county.down-Math.round(county.house.price*.03))
  expect(f.assets+f.debt).toBe(0)
  expect(f.dwelling).toBeUndefined()
})

test('按揭利息、本金及周轉授信分開，提前償還及讀回後不會重複扣款',()=>{
  const at=t(1998),f=familyAt(1998),base=rates(at)[0]
  spend(f,at,'home-grand',0)
  const d=f.dwelling!,debt=d.principal
  expect(d.left).toBe(360)
  expect(credit(f,at)).toBe(6*base)
  const m=estimate(p,f,at+1,0),cash=f.cash
  expect(m.shelter.interest).toBe(Math.round(debt*.05/12))
  expect(m.mortgage+m.shelter.interest).toBe(d.payment)
  settle(p,f,at+1,0,1,true,true)
  expect([f.cash,d.principal,f.debt]).toEqual([cash+m.delta,debt-m.mortgage,debt-m.mortgage])
  const copy=JSON.parse(JSON.stringify(f))
  settle(p,copy,at+1,0,1,true,true)
  expect(copy).toEqual(f)
  post(f,at+2,0,0,base)
  spend(f,at+2,'repay',0)
  expect(f.debt).toBe(debt-m.mortgage-2*base)
  expect(f.debt).toBe(d.principal)
  d.left=1
  const next=estimate(p,f,at+3,0)
  expect(next.mortgage).toBe(d.principal)
  settle(p,f,at+3,0,1,true,true)
  expect(f.debt+d.principal).toBe(0)
  expect(estimate(p,f,at+5,0).shelter.interest).toBe(0)
})

test('退休後仍按剩餘本金計息。年初估值可下跌，轉手不能為原帳增加第二份產權',()=>{
  const f=familyAt(2026),at=t(2026),next=t(2027)+1
  spend(f,at,'home-better',0)
  const retired:Member={...p,seat:null,departure:{reason:'退休',at},pension:{service:35,from:at,permille:900}}
  const value=f.assets,cash=f.cash,m=estimate(retired,f,next,0)
  expect(m.mortgage).toBeGreaterThan(0)
  settle(retired,f,next,0,1,true,true)
  expect(f.assets).toBeLessThan(value)
  expect(f.cash).toBe(cash+m.delta)
  expect(f.assets).toBe(f.dwelling?.value)
})

test('離婚後按本戶持分估值，死亡只清算本戶資產與負債',()=>{
  const g=start({...defaults,married:true,seed:1}),at=t(2001),p=me(g),f=home(g)
  g.w.t=at;f.cash=rates(at)[0]*150
  step(g,{type:'spend',id:'home'})
  const value=f.assets,debt=f.debt
  expect(g.book.facts[g.holdings.housing[0]].links).toContain('expense-'+f.major.at(-1)!.id)
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-keep'})
  const ex=f.arrangement!.previous[0]
  expect(f.dwelling?.value).toBe(value-ex.assets)
  expect(f.dwelling?.principal).toBe(debt-ex.debt)
  g.w.t=t(2002)+1
  settle(p,f,g.w.t,town(g),g.w.seed,true,true)
  expect(f.assets).toBe(f.dwelling?.value)
  expect(f.assets).toBeLessThan(quotation(town(g),g.w.t).house.price)
  const day=firstDay(g.w.t),source='死亡文件'
  record(g,{id:source,at:g.w.t,day,text:'戶籍核對',kind:'死亡證明',actors:[unit('醫院')]})
  const remaining=f.assets,principal=f.debt
  expect(death(g,p.id,'病故',source,day)).toBe(true)
  const row=settleEstate(g)
  expect(row.housing).toBe(remaining)
  expect(row.charges.find(c=>c.kind==='家庭借款')?.due).toBe(principal)
  expect(f.dwelling).toBeUndefined()
})

test('零收入時未清房貸本金留待下月，借款及未付不再記一次本金',()=>{
  const at=t(2000),f=familyAt(2000),dismissed:Member={...p,departure:{reason:'開除',at}}
  f.spouse=null
  spend(f,at,'home',0)
  const debt=f.debt
  f.cash=0
  const m=estimate(dismissed,f,at+1,0)
  expect(m.income+m.mortgage).toBe(0)
  settle(dismissed,f,at+1,0,1,true,true)
  expect(f.dwelling!.principal).toBe(debt)
  expect(f.dwelling!.overdue).toBe(m.shelter.principal)
  expect(f.debt-debt+(f.unpaid??0)).toBe(m.expenses)
  f.cash=rates(at)[0]*5
  settle(dismissed,f,at+3,0,1,true,true)
  expect(f.dwelling!.overdue).toBe(0)
  expect(f.dwelling!.principal).toBe(debt-2*m.shelter.principal)
})

test('配偶婚前自住房可共同居住，估值及還本仍只在權利人的帳戶',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'}),f=home(g),other=g.families[g.w.spouse!]
  const place=f.home,at=t(2000)
  g.w.t=at
  other.cash=rates(at)[0]*200
  spend(other,at,'home',place)
  const price=other.assets,debt=other.debt
  syncHousehold(g)
  expect(estimate(me(g),f,at,place).shelter).toMatchObject({kind:'配偶住房',rate:0,principal:0})
  expect(f.debt+f.assets).toBe(0)
  settle(g.w.people[other.id],other,t(2001)+1,place,1,true)
  expect(other.assets).not.toBe(price)
  expect(other.debt).toBeLessThan(debt)
  expect(other.dwelling?.principal).toBe(other.debt)
  other.dwelling!.let=true
  syncHousehold(g)
  expect(estimate(me(g),f,at,place).shelter.rate).toBeGreaterThan(0)
})

test('額外還款扣完周轉金後優先抵逾期本金，下月不再追繳同筆',()=>{
  const f=familyAt(2000),at=t(2000)
  spend(f,at,'home',0)
  const d=f.dwelling!,before=d.principal
  d.overdue=100
  post(f,at,0,0,200)
  post(f,at,0,150,0,150)
  expect(d.overdue).toBe(100)
  post(f,at,0,150,0,150)
  expect(d.overdue).toBe(0)
  expect(d.principal).toBe(before-100)
  const m=estimate(p,f,at+1,0)
  expect(m.mortgage+m.shelter.interest).toBe(d.payment)
})

test('售房原件連回權屬，扣費後的房款只收一次',()=>{
  const g=start(defaults),at=t(2001),f=home(g)
  g.w.t=at;f.cash=rates(at)[0]*150
  step(g,{type:'spend',id:'home'})
  const {cash,debt,assets}=f,source=g.holdings.housing.at(-1)
  g.w.t+=2
  step(g,{type:'spend',id:'home-sell'})
  const receipt=g.book.facts['sale-'+f.id+'-'+g.w.t]
  expect(receipt.links).toContain(source)
  expect(receipt.payment?.cents).toBe(assets-Math.round(assets*.03))
  expect(f.cash).toBe(cash+receipt.payment!.cents-debt)
  expect(f.debt+f.assets).toBe(0)
})
