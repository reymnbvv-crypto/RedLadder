import { expect,test } from 'vitest'
import { approved,rebuild } from '../tools/history/library.ts'
import { archiveBook, holding, intersections, officeAt, resolveAuthority, transfer, validateOffices } from '../packages/domain/offices.ts'
import { careerAsOf, getRoster, sharedTerms } from '../packages/domain/index.ts'
import { initialBook } from '../packages/runtime/scenario.ts'

const at='2003-06-06'
test('三席只知兩名，空缺、待查與可生成相互獨立',()=>{
  const b=initialBook()
  const deputies=b.seats.filter(s=>s.post==='副市長').map(s=>officeAt(b,s.id,at))
  expect(deputies.map(d=>d.status)).toEqual(['正式在任','正式在任','姓名待查'])
  expect(deputies.some(d=>d.canGenerate)).toBe(false)
  expect(officeAt(b,'new',at).status).toBe('尚未設立或已撤銷')
  expect(officeAt(b,'reserve',at).canGenerate).toBe(true)
  expect(officeAt(b,'chief','1993-03-10').canGenerate).toBe(false)
  expect(()=>transfer(b,'vice-3',at,null,{id:'forced',person:'a',source:'test'})).toThrow(/交接/)
  expect(()=>validateOffices({...b,seats:b.seats.filter(s=>s.id!=='vice-3')})).toThrow()
})
test('兼任不重建人物，代理只在指定時間內行使指定職權',()=>{
  const b=initialBook()
  const vacancy=transfer(b,'mayor',at,'old',{id:'vacate',person:null,source:'test'})
  vacancy.grants.push({id:'proxy',source:'sample',seat:'mayor',person:'acting',from:at,
    until:'2003-06-08',powers:['收文'],issuer:'測試授權'})
  const changed=transfer(vacancy,'mayor','2003-06-08',null,{id:'new-term',person:'a',source:'test'})
  const actor=(d:string)=>resolveAuthority(changed,'mayor',d,'收文').actor
  expect(['2003-06-05',at,'2003-06-07','2003-06-08'].map(actor)).toEqual(['old','acting','acting','a'])
  expect(officeAt(changed,'mayor',at).status).toBe('確定空缺')
  expect(resolveAuthority(changed,'mayor',at,'覆核').actor).toBeNull()
  expect(holding(changed,'acting',at)).toHaveLength(2)
  expect(holding(changed,'acting',at)[1].personalGrade).not.toBe(holding(changed,'acting',at)[1].seat.grade)
  expect(intersections(b,'old','acting',at)[0].kind).toBe('後者隸屬前者')
  expect(intersections(b,'acting','deputy',at)[0].kind).toBe('同機關任職')
  expect(intersections(b,'player','b',at)[0].kind).toBe('同席前後任')
  expect(()=>validateOffices({...vacancy,grants:[...vacancy.grants,{...vacancy.grants[0],id:'clash'}]})).toThrow(/重疊/)
  expect(()=>transfer(vacancy,'mayor','2003-06-08',null,{id:'wrong',person:'acting',source:'test'})).toThrow(/不相容/)
  expect(officeAt(vacancy,'mayor','2003-06-08').status).toBe('確定空缺')
  expect(officeAt(b,'mayor','2003-06-08').current[0].person).toBe('old')
})
test('史料按證據精度查班子，同屆不算共事，未知分工不推定權限',()=>{
  const data=rebuild(approved())
  const book=archiveBook(data)
  expect(officeAt(book,'zd-s','1983-05-01').status).toBe('交接待考')
  expect(holding(book,'xi','1987-04-01')).toHaveLength(2)
  expect(resolveAuthority(book,'zd-s','1984-12-01','簽發').reason).toBe('權限待核')
  const career=careerAsOf(data,'xi','1984-12-01')
  expect(career.at(-1)).toMatchObject({id:'xi-04',end:null})
  expect(career.some(c=>c.role.includes('廈門'))).toBe(false)
  expect(sharedTerms(data,'wk-hn','wk-pla','2022-10-21')).toHaveLength(0)
  expect(sharedTerms(data,'wk-hn','wk-pla','2022-10-22')).toHaveLength(1)
  expect(intersections(book,'wk-hn','wk-pla','2022-10-22')).toHaveLength(0)
})
test('同月精確交接與資料庫授權可重建，互斥上下級不可循環',()=>{
  const data=approved()
  const seat=data.seats.find(s=>s.id==='zd-s')!
  Object.assign(seat,{powers:['收文','覆核'],ruleSource:'xi'})
  data.grants.push({id:'acting',source:'xi',seat:'zd-s',person:'wk-pla',from:'1985-06-01',until:'1985-06-08',issuer:'僅供測試',powers:['收文']})
  data.vacancies.push({id:'open',source:'xi',seat:'zd-s',from:'1985-06-01',until:'1985-06-08',generatable:false})
  data.careers.push({id:'m1',person:'wk-hn',type:'任職',role:'測例',seat:'zd-s',source:'xi',
    start:'1985-06',end:'1985-06',effective:'1985-06-08',relieved:'1985-06-20'})
  const pack=rebuild(data)
  expect(getRoster(pack,'zd','1985-06-07')[0].agents[0].person).toBe('wk-pla')
  expect(getRoster(pack,'zd','1985-06-08')[0].current[0].person).toBe('wk-hn')
  expect(getRoster(pack,'zd','1985-06-20')[0].status).toBe('姓名待查')
  seat.reportsTo='zd-s'
  expect(()=>rebuild(data)).toThrow(/循環/)
})
