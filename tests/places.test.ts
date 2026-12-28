import { expect,test } from 'vitest'
import { approved, rebuild } from '../tools/history/library.ts'
import { getJurisdiction, getRoster } from '../packages/domain/index.ts'
test('改隸僅影響該時段。批覆與實際交接分開。',()=>{
  const data=rebuild(approved())
  const parent=(place:string,date:string)=>getJurisdiction(data,place,date)?.parent
  expect(parent('zd','1984-12')).toBe('河北省石家莊地區')
  expect(parent('zd','1986-04')).toBeUndefined()
  expect(parent('zd','1986-12')).toBe('河北省石家莊市')
  expect(getRoster(data,'zd','1986-12').every(r=>!r.current.length)).toBe(true)
  expect(parent('fd','1996-12')).toBe('四川省涪陵市')
  expect(parent('fd','1997-05')).toBeUndefined()
  expect(parent('fd','1997-12')).toBe('重慶市')
  expect(parent('nd','1999-01')).toBeUndefined()
})
