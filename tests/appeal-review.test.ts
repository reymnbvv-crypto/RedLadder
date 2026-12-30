import {expect,test} from 'vitest'
import {appealOutcome,heavierOnAppeal,type Judgment} from '../packages/career/judiciary.ts'

const first:Judgment={kind:'有期徒刑',months:18,fine:12000000,confiscate:false,lifelong:false,
  day:18000,reason:'原判理由',source:'一審原件',basis:[]}

test('二審僅更動日期、案由說明或原件編號，刑罰主文未變仍為維持',()=>{
  expect(appealOutcome(first,{...first,day:18016,reason:'補核理由',basis:['核對原件'],source:'二審原件'})).toBe('二審維持')
  expect(appealOutcome(first,{...first,probationMonths:0})).toBe('二審維持')
})
test('二審須比較刑種、刑期、罰金、沒收、緩刑考驗期及死緩併終身監禁',()=>{
  const fixed:Judgment={...first,months:120,fine:0,confiscate:true}
  const suspended:Judgment={...first,kind:'死緩',months:24,lifelong:true}
  expect(appealOutcome(first,{...first,kind:'無罪',months:0,fine:0})).toBe('二審改判')
  expect(appealOutcome(first,{...first,months:12})).toBe('二審改判')
  expect(appealOutcome(first,{...first,fine:10000000})).toBe('二審改判')
  expect(appealOutcome(fixed,{...fixed,confiscate:false})).toBe('二審改判')
  expect(appealOutcome(first,{...first,probationMonths:24})).toBe('二審改判')
  expect(appealOutcome({...first,probationMonths:36},{...first,probationMonths:24})).toBe('二審改判')
  expect(appealOutcome(suspended,{...suspended,lifelong:false})).toBe('二審改判')
})
test('只有被告上訴時，跨刑種核對收監、緩刑考驗期與附加刑，不以主刑降低抵銷',()=>{
  const prior={...first,months:16,probationMonths:22}
  const next={kind:'拘役' as const,months:4,fineCents:0,confiscate:false,lifeWithoutParole:false}
  expect(heavierOnAppeal(prior,next)).toBe(true)
  expect(heavierOnAppeal(prior,{...next,probationMonths:8})).toBe(false)
  expect(heavierOnAppeal(prior,{...next,kind:'有期徒刑',probationMonths:23})).toBe(true)
  expect(heavierOnAppeal(first,{...next,confiscate:true})).toBe(true)
  expect(heavierOnAppeal(first,{...next,fineCents:first.fine+1})).toBe(true)
  expect(heavierOnAppeal(prior,{...next,kind:'無罪',months:0})).toBe(false)
  expect(heavierOnAppeal({...prior,kind:'死緩'}, {...next,kind:'死緩',lifeWithoutParole:true})).toBe(true)
})
