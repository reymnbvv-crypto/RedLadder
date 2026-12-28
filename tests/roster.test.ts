import { expect, test } from 'vitest'
import { approved, rebuild } from '../tools/history/library.ts'
import { intervals, nominees } from '../tools/history/extract.ts'
import { roll } from '../packages/domain/index.ts'
import { report } from '../packages/domain/report.ts'

const pack=rebuild(approved())
test('四張名單原序無缺，跨屆與同名身分分開',()=>{
  for(const [term,n,m] of [[19,204,172],[20,205,171]]) {
    const rows=roll(pack,term,term===19?'2017-10-24':'2022-10-22')
    for(const [rank,len] of [['委員',n],['候補委員',m]] as const) {
      expect(rows.filter(r=>r.rank===rank).map(e=>e.position)).toEqual(Array.from({length:len},(_,i)=>i+1))
    }
    expect(rows.filter(r=>r.person==='xi')).toHaveLength(1)
  }
  for(const name of ['王寧','鄧小剛','王凱']){
    const ids=pack.people.filter(p=>p.name===name&&p.hint).map(p=>p.id)
    expect(new Set(ids).size).toBe(2)
    const entries=pack.entries.filter(r=>ids.includes(r.person))
    const ranks=name==='王凱'?['委員','委員']:name==='王寧'?['委員','候補委員']:['候補委員','候補委員']
    expect(entries.map(e=>e.rank)).toEqual(ranks)
    if(name==='鄧小剛') expect(entries.map(e=>e.position)).toEqual([97,159])
  }
})
test('僅公報記載三人當日變更一次',()=>{
  expect(roll(pack,20,'2022-10-21')).toHaveLength(0)
  expect(roll(pack,19,'2022-10-22')).toHaveLength(0)
  expect(roll(pack,20,'2024-07-17').filter(r=>r.change)).toHaveLength(0)
  const later=roll(pack,20,'2024-07-18').filter(r=>r.change)
  expect(later.map(e=>e.position)).toEqual([1,3,4])
  expect(later.map(e=>pack.people.find(p=>p.id===e.person)?.name)).toEqual(['丁向群','于立軍','于吉紅'])
  expect(later.every(r=>r.effective==='委員'&&r.rank==='候補委員')).toBe(true)
  const copy={...pack.promotions[0],id:'duplicate'}
  expect(()=>rebuild({...pack,promotions:[...pack.promotions,copy]})).toThrow(/UNIQUE/)
})
test('十七屆缺字與十八屆空文均阻擋，保留括註及日期精度',()=>{
  for(const name of ['马?（女）','沈素?（女）','nan','']) expect(()=>nominees(name,1)).toThrow()
  expect(nominees('王凯（河南）　王凯（解放军）',2)[1]).toMatchObject({hint:'解放军',position:2})
  expect(intervals('1979－1982年 甲（1980-1981年 註）(1990-1993年 另註)1982.03-1983.10乙')).toEqual([
    {start:'1979',end:'1982',text:'甲'},{start:'1982-03',end:'1983-10',text:'乙'}])
})
test('30 人分母、缺月、漏段與交叉抽查',()=>{
  const r=report(pack)
  expect(r.cases).toHaveLength(30)
  expect(r.cases.filter(c=>!c.rows.length).map(c=>c.person.id)).toEqual(['wk-pla'])
  expect(r.cases.filter(c=>c.mismatch)).toEqual([])
  expect([r.count,r.missing,r.checked]).toEqual([196,110,53])
})
