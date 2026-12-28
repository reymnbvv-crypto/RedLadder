import { expect, test } from 'vitest'
import { approved, rebuild } from '../tools/history/library.ts'
import { getRoster, getCareer } from '../packages/domain/index.ts'

test('重建與重讀不改變身分或任職', () => {
  const input = approved()
  const a = rebuild(input)
  input.people.reverse()
  expect(rebuild(input)).toEqual(a)
  const data = JSON.parse(JSON.stringify(a)) as typeof a
  expect(data.people.filter(p => p.name === '王凱').map(p => p.id)).toEqual(['wk-hn','wk-pla'])
  const at = (month: string) => getRoster(data,'zd',month).find(s => s.seat.post === '書記')!
  expect(at('1983-05').status).toBe('交接待考')
  expect(at('1984-12').current[0].person).toBe('xi')
  expect(at('1985-05').current).toHaveLength(1)
  expect(at('1985-06').status).toBe('姓名待查')
  const person = getRoster(data,'fz','1991-07')[0].current[0].person
  expect(getCareer(data,person).some(c => c.seat === 'zd-s')).toBe(true)
  expect(getRoster(data,'xm','1986-10').filter(s => s.current.length)).toHaveLength(2)
})
test('席次、日期、欄位與外鍵異常均不得發布', () => {
  const data = approved()
  const base = data.careers.find(c => c.seat === 'zd-s')!
  const fail = (patch: object) => () => rebuild({...data, careers: [...data.careers, {...base,id:'bad',...patch}]})
  expect(fail({ person: 'wk-hn' })).toThrow(/重疊/)
  expect(fail({ person: 'missing' })).toThrow(/FOREIGN KEY/)
  expect(fail({ raw:'PRIVATE' })).toThrow()
  expect(fail({ end: '1978' })).toThrow(/起訖/)
})
