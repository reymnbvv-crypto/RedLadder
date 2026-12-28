import {expect,test} from 'vitest'
import {approved,rebuild} from '../tools/history/library.ts'
import {getJurisdiction,getRoster,roll} from '../packages/domain/index.ts'
import {localEvents,committeeEvents,eventSources} from '../packages/domain/events.ts'

test('批准日、年底隸屬、轉任年和月精度各自保留',()=>{
  const pack=rebuild(approved())
  const list=localEvents(pack)
  expect(list.map(e=>e.id).slice(-2)).toEqual(['fd-decision','fd97'])
  expect(getJurisdiction(pack,'fd','1997-12-20')).toBeUndefined()
  expect(getJurisdiction(pack,'fd','1997-12-31')?.parent).toBe('重慶市')
  expect(getJurisdiction(pack,'zd','1986-04-05')).toBeUndefined()
  expect(list.find(e=>e.id==='county')?.when).toBe('1983')
  expect(getRoster(pack,'zd','1985-06').flatMap(r=>r.current)).toHaveLength(0)
  expect(getRoster(pack,'xm','1985-06').flatMap(r=>r.current).map(c=>c.person)).toEqual(['xi','xi'])
})
test('出席與轉載只增加證據，遞補取公報生效一次',()=>{
  const data=approved()
  const attendance=committeeEvents(data).find(e=>e.kind==='出席')!
  expect(roll(data,20,attendance.when)).toEqual(roll(data,20,'2022-10-22'))
  const change=data.events.find(e=>e.kind==='遞補')!
  const before=roll(data,20,change.when)
  data.sources.push({...data.sources.find(s=>s.id===change.source)!,id:'another',title:'測試轉載'})
  data.witnesses.push({id:'evidence',source:'another',event:change.id})
  const pack=rebuild(data)
  expect(eventSources(pack,change)).toEqual(['plenum','another'])
  expect(roll(data,20,change.when)).toEqual(before)
  expect(roll(data,20,change.when).filter(e=>e.change)).toHaveLength(3)
  data.events.push({...change,id:'again',source:'another'})
  expect(()=>rebuild(data)).toThrow(/重複登記/)
})
test('遞補需對應當屆公報，任職需有正確地點的履歷',()=>{
  const input=approved()
  input.promotions[0].day='2024-07-17'
  expect(()=>rebuild(input)).toThrow(/公報/)
  const next=approved()
  next.events.find(e=>e.kind==='任職')!.place='fd'
  expect(()=>rebuild(next)).toThrow(/履歷/)
})
