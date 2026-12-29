import {expect,test} from 'vitest'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {approved,rebuild} from '../tools/history/library.ts'
import {desk} from '../tools/history/review.ts'
import {loadEra} from '../tools/history/release.ts'
import {historyAt} from '../packages/runtime/world.ts'
import {roll} from '../packages/domain/index.ts'
import {Roster} from '../apps/preview/Roster.tsx'
import {connect,termTitle} from '../apps/preview/shared.tsx'

// 僅驗證機制。日期、名額、姓名及網址為本機測試資料。
const event={id:'sampleElection',term:13,kind:'當選' as const,when:'1988-03-15',
  title:'合成選舉',source:'sampleList',members:2,alternates:0}
const list={id:event.source,kind:'名單' as const,title:'測試名單',detail:'測試',url:'https://example.org/list'}
const draft={source:list.id,body:'甲 乙',edition:'1',location:'頁一',rights:'測試',parser:'測試',count:2,
  target:{prefix:'sample',term:event.term,rank:'委員'}}

test('第三屆次從來源、候選到核定，按事件日期查名冊和開局，未核定時顯示待核',()=>{
  const data=approved()
  data.sources.push(list)
  data.events.push(event)
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/terms-')
  writeFileSync(dir+'/data.json',JSON.stringify(data))
  const store=desk(dir,dir+'/inbox')
  const view=()=>renderToStaticMarkup(createElement(Roster,{initial:'13',q0:''}))
  connect(rebuild(data))
  expect(view()).toContain('名冊仍待核')
  store.ingest(JSON.stringify(draft))
  const {version,queue}=store.state()
  const {edits,key,issue}=queue.drafts[0]
  expect(issue).toBe('')
  expect(edits).toHaveLength(4)
  store.decide({key,action:'採用',reason:'測試',expected:version,edits})
  const pack=rebuild(store.state().data)
  expect(roll(pack,13,'1988-03-14')).toEqual([])
  expect(roll(pack,13,'2017-10-24')).toEqual([])
  expect(historyAt(pack,loadEra(),event.when).committee.map(r=>r.id)).toEqual(['sample-1','sample-2'])
  connect(pack)
  expect(view()).toContain('十三屆 · 1988')
  expect(view()).toContain('#sources/sampleList')
  expect(view()).toContain('甲')
  expect([9,10,19,20,21].map(termTitle)).toEqual(['九屆','十屆','十九屆','二十屆','二十一屆'])
})

test('缺少當選依據、錯誤來源及殘缺名冊不得核定',()=>{
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/unknown-term-')
  const store=desk(dir,dir+'/inbox')
  store.ingest(JSON.stringify(draft))
  expect(store.state().queue.drafts[0].issue).toContain('當選事件')
  const data=approved()
  data.sources.push(list)
  data.events.push({...event,members:undefined})
  expect(()=>rebuild(data)).toThrow('名額缺漏')
  data.events.pop()
  data.events.push({...event,source:'term19'})
  expect(()=>rebuild(data)).toThrow('來源不符')
  data.events.pop()
  data.events.push(event)
  data.entries.push({...data.entries[0],id:'sampleEntry',term:event.term,source:list.id})
  expect(()=>rebuild(data)).toThrow('名額或原序')
})
