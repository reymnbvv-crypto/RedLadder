import {expect,test} from 'vitest'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'
import {advanceGame,begin,finale,type Game} from '../packages/runtime/canal.ts'
import {runPath} from '../packages/runtime/inspection.ts'
import {CanalDesk} from '../apps/preview/CanalDesk.tsx'
import {displayRecord,ledgerDisplay,validCanalTarget} from '../apps/preview/canalDisplay.ts'

const b=release(rebuild(approved()))
const first=begin(b,'spring','程安',79,'first')
const second=begin(b,'south','陸舟',91,'second')
const render=(s:Game)=>renderToStaticMarkup(createElement(CanalDesk,{s,b,busy:false,move:()=>{},controls:null,restart:()=>{}}))

test('原簿已縫入補頁，清點、紀事和結案回看沿用同一份交接說明',()=>{
  const transfer=runPath(b,first,['verify','help'])
  expect(render(transfer)).toContain('補頁已縫入原簿')
  expect(render(transfer)).not.toContain('三張散頁')
  const filed=advanceGame(b,transfer,transfer.day,'file')
  expect(render(filed)).not.toContain('散頁')
  const final=runPath(b,advanceGame(b,filed,finale),['sluice','attach','bypass','disclose'])
  expect(render(final)).not.toContain('散頁')
  expect(ledgerDisplay(final)).toMatchObject({current:'九十六工日',status:'已補登',appended:false})
})

test('壓件仍留原責，申請與補正分時認列，續查不補登',()=>{
  const review=runPath(b,first,['hide','brief','move','stores','measure','bypass'])
  const pending=advanceGame(b,review,review.day,'disclose')
  expect(ledgerDisplay(pending)).toMatchObject({signed:'程安',status:'待核定',current:'八十四工日'})
  const final=advanceGame(b,pending,finale)
  const before=structuredClone(final)
  expect(ledgerDisplay(final)).toMatchObject({original:'八十四工日 · 壓件',status:'已補正',current:'九十六工日',appended:true})
  expect(final).toEqual(before)
  expect(ledgerDisplay(advanceGame(b,review,finale,'silent')).status).toBe('續查中')
})

test('代核人、原簽字、協助補件與出面作證分別記載',()=>{
  expect(ledgerDisplay(advanceGame(b,first,finale,'entrust')).signed).toBe('許桂蘭代核')
  const review=runPath(b,second,['archive','stores','attach','bypass'])
  const filed=advanceGame(b,review,review.day,'disclose')
  expect(ledgerDisplay(filed)).toMatchObject({signed:'到任前，原經手另查',current:'原帳另查'})
  expect(render(filed)).toContain('協助三戶補件')
  const testified=advanceGame(b,review,review.day,'testify')
  expect(displayRecord(testified,testified.log.at(-1)!)).toContain('你只說明到任後')
  expect(ledgerDisplay(testified).supplement).toContain('許桂蘭作證')
})

test('年月選單可選下一個半月，拒絕無效格式、過去與超出結案日',()=>{
  const s=advanceGame(b,first,first.day,'verify')
  expect(render(s)).toContain('指定年份')
  expect(validCanalTarget(s.day,'1979-01','16')).toBe(true)
  expect(validCanalTarget(s.day,'1993-01','16')).toBe(true)
  for(const m of ['1979-01','1991-7','1991-13','1991-00','1993-02','x'])expect(validCanalTarget(s.day,m,'01')).toBe(false)
})
