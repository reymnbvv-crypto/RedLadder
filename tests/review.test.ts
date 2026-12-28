import { test, expect } from 'vitest'
import { mkdirSync, mkdtempSync, copyFileSync } from 'node:fs'
import { desk, problem } from '../tools/history/review.ts'
import { approved, rebuild } from '../tools/history/library.ts'

function create(){
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/spec-')
  copyFileSync('data/approved/core.json',dir+'/core.json')
  return {dir,...desk(dir,dir+'/inbox')}
}
const edits=[{table:'people',id:'wk-hn',value:{...approved().people.find(p=>p.id==='wk-hn'),hint:'測試註記'}}]
const item={source:'文獻',edition:'1',location:'頁一',rights:'測試',parser:'text-v1',body:'候選',edits}
test('可續跑、去重、來源新版留待複核、缺文不覆寫',()=>{
  const store=create()
  const lines=[item,{...item,edition:'2',body:'nan'}].map(x=>JSON.stringify(x)).join('\n')
  expect(store.ingest(lines,1)).toBe(1)
  expect(store.ingest(lines)).toBe(1)
  expect(store.ingest(lines)).toBe(0)
  const {queue,version}=store.state()
  expect(queue.drafts[1].issue).toBe('來源缺文')
  expect(()=>store.decide({action:'採用',key:queue.drafts[1].key,reason:'確認',expected:version,edits})).toThrow(/來源/)
  expect(store.state().version).toBe(version)
  expect(problem('甲 乙',3)).toBe('名額不符')
  expect(problem('　')).toBe('來源缺文')
  expect(problem('王?')).toBe('姓名或正文缺字')
})
test('從來源文字產生候選，先審核再寫入',()=>{
  const store=create()
  const batch={...item,source:'xi',target:{prefix:'candidate',person:'xi'},edits:[],body:'1982.03-1983年 正定县委副书记'}
  store.ingest(JSON.stringify(batch))
  const {queue,data}=store.state()
  expect(queue.drafts[0].edits[0].value).toMatchObject({person:'xi',start:'1982-03',end:'1983',role:'正定縣委副書記'})
  expect(data.careers.some(c=>c.id==='candidate-1')).toBe(false)
})
test('舊版衝突、外鍵失敗整批回滾、重啟辨識與追加撤回',()=>{
  const store=create()
  const base=rebuild(store.state().data)
  store.ingest(JSON.stringify(item))
  const {queue,version}=store.state()
  const req={action:'採用',key:queue.drafts[0].key,expected:version,reason:'驗證',edits}
  expect(()=>store.decide({...req,edits:[...edits,{table:'people',id:'xi',value:null}]})).toThrow()
  store.decide(req)
  expect(()=>store.decide(req)).toThrow(/前版/)
  const after=desk(store.dir,store.dir+'/inbox').state()
  expect(after.queue.drafts[0].status).toBe('已採用')
  expect(rebuild(after.data).version).not.toBe(base.version)
  store.decide({...req,key:after.revisions[0].id,action:'撤回',expected:after.version,edits:[]})
  expect(rebuild(store.state().data)).toEqual(base)
  expect(store.state().queue.drafts[0].status).toBe('待查')
  store.decide({...req,key:'r0000002',action:'撤回',expected:store.state().version,edits:[]})
  expect(store.state().queue.drafts[0].status).toBe('已採用')
})
