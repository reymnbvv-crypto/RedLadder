import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {cashOutlook,estimate,familyView,household,rates,settle} from '../packages/career/family.ts'
import {regionId} from '../packages/career/officials.ts'

const here=regionId('ah-fengyang')
const p={id:4,grade:0,birth:-22*24,entered:0}
for(const start of [1979,1985,1992,1998,2008,2018,2026])test(start+' 年單雙薪、育兒和地區試算分項與實扣相符',()=>{
  const t=(start-1979)*24+1
  const q={...p,entered:t-1,birth:t-24*29}
  const f=household(q,here,t,3,{...defaults,married:true})
  f.spouse!.rate=100
  f.children=[t-7*24]
  const m=estimate(q,f,t,here),r=m.routine
  expect(m.delta).toBeGreaterThan(0)
  expect(m.delta/m.income).toBeLessThan(.21)
  expect(r.food+r.transit+r.upkeep+r.gifts).toBe(m.costs)
  expect(estimate(q,{...f,children:[]},t,here).costs).toBeLessThan(m.costs)
  expect(estimate(q,{...f,spouse:{...f.spouse!,resume:t+2}},t,here).delta).toBeLessThan(0)
  expect(estimate(q,{...f,spouse:null,children:[]},t,here).delta).toBeGreaterThan(0)
  expect(estimate(q,f,t,regionId('bj')).costs).toBeGreaterThan(m.costs)
  const cash=f.cash
  settle(q,f,t,here,3,true,true)
  settle(q,f,t,here,3,true,true)
  expect(f.cash).toBe(cash+m.delta)
  expect(familyView(q,f,t,here).breakdown.find(v=>v.label.includes(r.era))?.value).toContain('人情')
})
test('升級造成的持續赤字在借款前預警，調回正常生活後解除',()=>{
  const f=household(p,here,0,3,defaults)
  f.budget='奢華'
  const m=estimate(p,f,1,here)
  f.cash=-m.delta*4
  for(const t of [1,3])settle(p,f,t,here,3,true,true)
  expect(f.debt).toBe(0)
  expect(cashOutlook(f,m)).toMatchObject({urgent:true,months:2})
  expect(m.basicGap).toBe(0)
  expect(m.upgradeGap).toBe(-m.delta)
  f.budget='適中'
  settle(p,f,5,here,3,true,true)
  expect(f.deficitMonths).toBeUndefined()
  expect(cashOutlook(f,estimate(p,f,5,here)).urgent).toBe(false)
  expect(f.cash).toBeGreaterThan(rates(5)[0])
})
