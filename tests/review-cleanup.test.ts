import {test,expect,vi} from 'vitest'
import {copyFileSync,linkSync,mkdirSync,mkdtempSync,readdirSync} from 'node:fs'
import {desk} from '../tools/history/review.ts'

vi.mock(import('node:fs'),async original=>{
  const fs=await original()
  return {...fs,linkSync:vi.fn(fs.linkSync)}
})

test('裁決連結建立失敗時不留暫存，舊版仍可重讀和重試',()=>{
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/review-test-')
  copyFileSync('data/approved/core.json',dir+'/core.json')
  const d=desk(dir,dir+'/inbox')
  const p=d.state().data.people[0]
  const edits=[{table:'people',id:p.id,value:{...p,hint:'試驗'}}]
  d.ingest(JSON.stringify({source:p.source,edition:'1',location:'一',rights:'試驗',parser:'測試',body:'試驗',edits}))
  const {queue,version}=d.state()
  const req={action:'採用',key:queue.drafts[0].key,expected:version,reason:'試驗',edits}
  vi.mocked(linkSync).mockImplementationOnce(()=>{throw Error('無法建立連結')})
  expect(()=>d.decide(req)).toThrow('無法建立連結')
  expect(readdirSync(dir+'/changes')).toEqual([])
  expect(d.state().version).toBe(version)
  d.decide(req)
  expect(readdirSync(dir+'/changes')).toEqual(['r0000001.json'])
})
