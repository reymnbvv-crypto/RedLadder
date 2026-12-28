import { test, expect } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { approved, rebuild } from '../tools/history/library.ts'
import { batches, checkpoint, reviewLines } from '../tools/history/collection.ts'
import { desk } from '../tools/history/review.ts'

function fresh(){
  mkdirSync('.local',{recursive:true})
  const root=mkdtempSync('.local/checkout-')
  for(const name of ['approved','collection','candidates']) cpSync('data/'+name,root+'/'+name,{recursive:true})
  const data=approved(root+'/approved')
  const load=()=>batches(data,root).find(x=>x.plan.id==='pilot-07')!
  return {root,data,load}
}

test('僅靠版本化檔案還原本機審核，不公開原文、不影響核定包',()=>{
  const {root,data,load}=fresh()
  const pack=rebuild(data)
  const first=load()
  expect(first.summary.unresolved).toContainEqual({task:'zd-transition',state:'deferred',reason:'缺月'})
  const local=desk(root+'/approved',root+'/scratch')
  const text=reviewLines(first)
  expect(local.ingest(text)).toBe(first.summary.candidates)
  expect(local.ingest(reviewLines(load()))).toBe(0)
  expect(local.state().queue.drafts[0].edits[0].id).toBe('fz-council-term')
  expect(rebuild(local.state().data)).toEqual(pack)
  expect(JSON.stringify(pack)).not.toContain('pilot-07')
})

test('游標、識別碼、來源與公開欄位受檢查，同一進度只能寫入一次',()=>{
  const {root,data}=fresh()
  const plan={format:1,id:'isolated',title:'測試',parser:'manual-1',tasks:[
    {id:'attempt',source:'xi',topic:'驗證',location:'L55'},
    {id:'pending',source:'xi',topic:'留待下次',location:'L55'}
  ]}
  writeFileSync(root+'/collection/isolated.json',JSON.stringify(plan))
  const read=()=>batches(data,root).find(x=>x.plan.id==='isolated')!
  const a=read(),b=read()
  const row={task:'attempt',state:'failed',batch:plan.id,previous:a.summary.previous,publishable:true,
    reason:'缺文',retryAfter:'2027-01-31'}
  for(const patch of [{body:'private'},{previous:'0'.repeat(64)},{task:'pending'},{publishable:false},{state:'candidate',edits:[]}]){
    expect(()=>checkpoint(a,{...row,...patch})).toThrow()
  }
  checkpoint(a,row)
  expect(()=>checkpoint(b,row)).toThrow(/EEXIST/)
  const second=read()
  expect(second.summary.next?.id).toBe('pending')
  expect(second.summary.unresolved[0].retryAfter).toBe('2027-01-31')
  checkpoint(second,{...row,task:'pending',previous:second.summary.previous})
  expect(read().summary.next).toBeNull()
  const name=a.folder+'/000001.json'
  writeFileSync(name,readFileSync(name,'utf8').replace('缺文','缺字'))
  expect(read).toThrow(/前版/)
})

test('公開席位與代理候選須標同一來源，接續後只成為本機草稿',()=>{
  const {root,data}=fresh()
  const tasks=[{id:'slot',source:'xi',location:'L55',topic:'測試席位'}]
  const plan={format:1,id:'seat-test',title:'測例',parser:'manual-1',tasks}
  writeFileSync(root+'/collection/seat-test.json',JSON.stringify(plan))
  const read=()=>batches(data,root).find(b=>b.plan.id===plan.id)!
  const b=read()
  const row={task:'slot',state:'candidate',batch:plan.id,previous:b.summary.previous,publishable:true}
  const seat={...data.seats[0],ruleSource:'xi',powers:['收文']}
  const grant={id:'sample',person:'wk-hn',seat:seat.id,source:'xi',issuer:'測例',powers:['收文'],
    from:'1984-06-06',until:'1984-06-08'}
  expect(()=>checkpoint(b,{...row,edits:[{table:'seats',value:{...seat,ruleSource:'foot'}}]})).toThrow(/來源不符/)
  checkpoint(b,{...row,edits:[{table:'seats',value:seat},{table:'grants',value:grant}]})
  const local=desk(root+'/approved',root+'/scratch')
  expect(local.ingest(reviewLines(read()))).toBe(1)
  expect(local.state().queue.drafts[0].edits).toHaveLength(2)
  expect(local.state().data.grants).toHaveLength(0)
})
