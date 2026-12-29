import {expect,test} from 'vitest'
import {archiveBook,intersections,officeAt,resolveAuthority,transfer,validateOffices} from '../packages/domain/offices.ts'
import {careerAsOf,getCareer,getRoster,indexPublished,readBook,stateAt} from '../packages/domain/index.ts'
import {report} from '../packages/domain/report.ts'
import {initialBook} from '../packages/runtime/scenario.ts'
import {historyAt} from '../packages/runtime/world.ts'
import {approved,rebuild} from '../tools/history/library.ts'
import {loadEra} from '../tools/history/release.ts'
import {addOffice,viewDraft} from '../apps/editor/offices.ts'
import {connect,matches,matchesPerson,years} from '../apps/preview/shared.tsx'

test('交集與巢狀任期都不得透露查詢日之後的卸任時間',()=>{
  const book=initialBook()
  const [row]=intersections(book,'old','acting','2003-06-06')
  expect(row).toMatchObject({kind:'後者隸屬前者',end:null,left:{until:null},right:{until:null}})
  expect(intersections(book,'old','acting','2006-04-01')[0]).toMatchObject({
    end:'2006-04-01',left:{until:null},right:{until:'2006-04-01'}
  })
  expect(book.terms[0].until).toBe('2008-03-01')
})

test('僅知轉任年時，十二月也不授予職權，履歷與開局查詢的精度一致',()=>{
  const pack=rebuild(approved())
  const book=archiveBook(pack)
  const record=pack.careers.find(c=>c.id==='xi-04')!
  const era=loadEra()
  for(const day of ['1983-11-30','1983-12-01','1983-12-31']){
    for(const seat of ['zd-d','zd-s'])expect(officeAt(book,seat,day).status).toBe('交接待考')
    expect(stateAt(record,day.slice(0,7))).toBe('交接待考')
    expect(careerAsOf(pack,'xi',day).some(r=>r.id===record.id)).toBe(false)
    expect(historyAt(pack,era,day).careers).not.toContain('xi-04')
  }
  expect(officeAt(book,'zd-s','1984-01-01').status).toBe('正式在任')
  expect(historyAt(pack,era,'1984-01-01').careers).toContain('xi-04')
  expect(careerAsOf(pack,'xi','1984-01')).toEqual(careerAsOf(pack,'xi','1984-01-01'))
  const exact={start:'1984-01',effective:'1984-01-16',end:'1984-01',relieved:'1984-01-20'}
  expect(['1984-01','1984-01-16','1984-01-20'].map(t=>stateAt(exact,t))).toEqual(['尚未開始','期間內','已結束'])
})

test('同年短任可待考，混合月日的同一交接點能辨別前後任',()=>{
  const book=initialBook()
  const first={id:'one',seat:'mayor',person:'old',source:'test',from:'1983',until:'1983'}
  const second={...first,id:'two',person:'a',from:'1983',until:'1985'}
  book.terms=[first,second]
  validateOffices(book)
  expect(officeAt(book,'mayor','1983-12-25').possible).toHaveLength(2)
  expect(intersections(book,'old','a','1983-04-01')[0].kind).toContain('待考')
  first.until='1983-05'
  second.from='1983-05-01'
  validateOffices(book)
  expect(intersections(book,'old','a','1983-04-30')).toEqual([])
  expect(intersections(book,'old','a','1983-05-01')[0]).toMatchObject({kind:'同席前後任',start:'1983-05-01'})
})

test('同日交接可依日內次序查職權，明訂任期仍須避開已排後任',()=>{
  const date='2003-06-06'
  const first=transfer(initialBook(),'mayor',date,'old',{id:'in',person:'a',source:'transfer',fromOrder:5})
  const second=transfer(first,'mayor',date,'a',{id:'out',person:'b',source:'transfer',until:'2004-01-01'})
  expect([4,5,6].map(n=>resolveAuthority(second,'mayor',date,'收文',n).actor)).toEqual(['old','a','b'])
  expect(officeAt(second,'mayor','2004-01-01').status).toBe('姓名待查')
  second.terms.push({id:'future',seat:'mayor',person:'fixed',source:'test',from:'2004-06-01',until:'2005-01-01'})
  expect(()=>transfer(second,'mayor',date,'b',{id:'over',person:'old',source:'test',until:'2005-01-01'})).toThrow('重疊')
  expect(officeAt(second,'mayor',date).current[0].person).toBe('b')
  for(const fromOrder of [0.25,Number.MAX_SAFE_INTEGER+1]){
    expect(()=>transfer(initialBook(),'mayor',date,'old',{id:'bad',person:'a',source:'test',fromOrder})).toThrow('任期起訖錯誤')
  }
})

test('同地同名職位屬不同機關時，編輯名額各自生效',()=>{
  const data=approved()
  const seat=data.seats.find(s=>s.id==='zd-s')!
  data.seats.unshift({...seat,id:'other',unit:'another'})
  const edits=addOffice(data,[],{mode:'席次與職掌',capacity:2,source:'xi',seat:seat.id,
    id:'test',person:'xi',powers:[],from:'',until:'',grade:'',note:''})
  expect(edits.map(e=>e.id)).toEqual(['zd-s','zd-s-2'])
  expect(viewDraft(data,edits).seats[0].capacity).toBeUndefined()
})

test('發布索引查詢不變，未做索引的草稿依最新資料查詢',()=>{
  const data=approved()
  const roster=getRoster(data,'zd','1984-01')
  const rows=getCareer(data,'xi')
  const copy=structuredClone(data)
  indexPublished(data)
  expect(readBook(data)).toBe(readBook(data))
  expect(getRoster(data,'zd','1984-01')).toEqual(roster)
  expect(getCareer(data,'xi')).toEqual(rows)
  copy.careers=[]
  expect(getCareer(copy,'xi')).toHaveLength(0)
  expect(getRoster(copy,'zd','1984-01').every(r=>!r.current.length)).toBe(true)
})

test('繁簡搜尋不合併同名原始人物，月份選單可追溯第一段履歷',()=>{
  const pack=rebuild(approved())
  connect(pack)
  expect(matches('重庆','重慶市')).toBe(true)
  expect(matches('凤阳','鳳陽縣')).toBe(true)
  expect(pack.people.filter(p=>matchesPerson('王凯',p)).map(p=>p.id)).toEqual(['wk-hn','wk-pla'])
  expect(years).toContain(1969)
  expect(years).toContain(2024)
})

test('缺失的樣本沒有假造履歷或來源，仍列入分母與待查',()=>{
  const input=approved()
  input.people=input.people.filter(p=>p.id!=='xi')
  const partial=report(input,{sample:[{id:'xi',original:'习近平',expected:9}],proof:[]})
  expect(partial.cases).toHaveLength(1)
  expect(partial.held[0]).toMatchObject({absent:true,mismatch:true,rows:[],person:{id:'xi',source:''}})
  expect(report(input).cases).toHaveLength(30)
})
