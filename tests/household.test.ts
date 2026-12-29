import {test,expect} from 'vitest'
import {household,settle,estimate,relocate,spend,pressure,familyView,payFor,rates} from '../packages/career/family.ts'
import {defaults} from '../packages/career/api.ts'
import {age,month,ym,date,isoEnd} from '../packages/career/time.ts'
const p={id:657,birth:-536,entered:0,grade:0}
test('跨年不提前增歲，半月邊界及閏年隨曆法',()=>{
  expect(ym(p.birth)).toBe('1956.09')
  expect(age(p.birth,0)).toBe(22)
  expect(age(p.birth,16)).toBe(23)
  expect(date(300)).toBe('1991 年 7 月上半月')
  expect(month(-1)).toBe(12)
  expect(isoEnd(26)).toBe('1980-02-15')
  expect(isoEnd(27)).toBe('1980-02-29')
})
test('查看、重載或調換明細對象不改變五十年家庭紀錄',()=>{
  const a=household(p,1,0,567)
  let b=structuredClone(a)
  for(let t=1;t<=1200;t++){
    const place=t>490?2:1
    settle(p,a,t,place,567,false)
    settle(p,b,t,place,567,t<600)
    if(t===501)b=JSON.parse(JSON.stringify(b))
    if(t===777)familyView(p,b,t,place)
    if(t%2===1)settle(p,b,t,place,567,true)
  }
  expect(a.annual).toHaveLength(50)
  expect(b.monthly).toHaveLength(300)
  expect(a.major.length).toBeGreaterThan(1)
  expect({...b,monthly:[]}).toEqual(a)
})
test('配偶保留個人收入，調動成本、失業及復職可核對，住房貸款與存款分帳',()=>{
  const f=household(p,0,0,42,{...defaults,married:true})
  const before=f.cash, own=f.spouse!.reserve
  const m=estimate(p,f,1,0)
  settle(p,f,1,0,42,true,true)
  expect(f.cash).toBe(before+m.delta)
  expect(f.spouse!.reserve).toBe(own+m.spouse-m.shared)
  expect(estimate(p,f,2,1).delta).toBe(m.delta-rates(2)[2])
  relocate(f,1,2)
  expect(estimate(p,f,2,1).spouse).toBe(0)
  expect(estimate(p,f,f.spouse!.resume,1).spouse).toBeGreaterThan(0)
  f.cash=100000000
  const net=f.cash-f.debt+f.assets
  spend(f,600,'home',1)
  expect(f.assets).toBeGreaterThan(0)
  expect(f.cash-f.debt+f.assets).toBe(net)
  expect(()=>spend(f,601,'home',1)).toThrow()
  payFor(f,616,f.cash+1000,'醫療',1,'配偶')
  expect(f.cash).toBe(0)
  expect(pressure(f)).toBeGreaterThan(0)
})
