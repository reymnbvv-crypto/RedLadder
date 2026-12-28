import {expect,test} from 'vitest'
import {addOffice,type Request,viewDraft} from '../apps/editor/offices.ts'
import {approved,rebuild} from '../tools/history/library.ts'
import {archiveBook,officeAt,resolveAuthority,holding} from '../packages/domain/offices.ts'

const r:Request={
  seat:'zd-s',mode:'席次與職掌',id:'test',source:'xi',powers:['收文','簽發'],
  person:'wk-hn',capacity:1,grade:'',note:'測例',from:'1985-06-01',until:'1985-06-18'
}
test('編輯名額、新增兼任、席次重複或不相容不得進入草稿',()=>{
  const data=approved()
  const seats=addOffice(data,[],{...r,seat:'xm-d',capacity:3})
  const jobs=addOffice(data,seats,{...r,mode:'任職或兼任',seat:'xm-d-2'})
  const merged=archiveBook(rebuild(viewDraft(data,jobs)))
  expect(holding(merged,'xi','1985-06-05')).toHaveLength(2)
  expect(officeAt(merged,'xm-d-3','1985-06-05').status).toBe('姓名待查')
  expect(()=>addOffice(data,jobs,{...r,mode:'任職或兼任',id:'duplicate',seat:'xm-d-3'})).toThrow(/不相容/)
  expect(data).toEqual(approved())
})
test('同批確認出缺、限期代理、正式接任，舊收件人及其他兼任保留',()=>{
  const data=approved()
  const seat=addOffice(data,[],r)
  const gap=addOffice(data,seat,{...r,mode:'確認出缺'})
  const grant=addOffice(data,gap,{...r,mode:'限期代理',id:'agent',powers:['收文'],until:'1985-06-08'})
  const transfer=addOffice(data,grant,{...r,mode:'正式交接',person:'wk-pla',id:'new',from:'1985-06-08'})
  const merged=archiveBook(rebuild(viewDraft(data,transfer)))
  expect(['1985-05-31','1985-06-06','1985-06-08'].map(d=>resolveAuthority(merged,'zd-s',d,'收文').actor))
    .toEqual(['xi','wk-hn','wk-pla'])
  expect(resolveAuthority(merged,'zd-s','1985-06-06','簽發').actor).toBeNull()
  expect(()=>addOffice(data,grant,{...r,mode:'限期代理',id:'overlap',powers:['收文']})).toThrow(/重疊/)
  expect(()=>addOffice(data,seat,{...r,mode:'正式交接'})).toThrow(/前任/)
})
test('精確交接保存原始任職出處和離任依據，缺來源或時間未明不得交接',()=>{
  const data=approved()
  const prior=data.careers.find(c=>c.id==='xi-04')!
  const next=addOffice(data,[],{...r,mode:'正式交接',source:'foot',from:'1985-05-21'})
  const merged=rebuild(viewDraft(data,next))
  expect(merged.careers.find(c=>c.id===prior.id)).toMatchObject({source:prior.source,detailSource:prior.detailSource,relieved:'1985-05-21',reliefSource:'foot'})
  expect(()=>addOffice(data,[],{...r,mode:'正式交接',from:'1983-05-01'})).toThrow(/待確認/)
  expect(()=>addOffice(data,[],{...r,source:'missing'})).toThrow(/來源/)
})
