import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {afterAll,beforeAll,expect,test} from 'vitest'
import {parseAction,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {plans} from '../tools/career/sample/plan.ts'
import {hash,play,world,type Move} from '../tools/career/sample/policy.ts'
import {baseline,measure} from '../tools/career/sample/metrics.ts'
import {archive,pack,replay,type Run} from '../tools/career/sample/record.ts'

const tmp=mkdtempSync('.sample-archive-')
afterAll(()=>rmSync(tmp,{recursive:true,force:true}))
function shard(name:string,row:Run){
  const path=join(tmp,name+'.jsonl')
  writeFileSync(path,JSON.stringify(row)+'\n',{flag:'wx'})
  return path
}
let run:Run,path:string
beforeAll(()=>{
  const plan=plans({year:'1979',seed:'4',route:'固定首項',years:'1'})[0]
  const s=world(plan) as Game,prior=baseline(s)
  // 先送一筆固定首項策略不會自行提交的操作。重選策略將遺失去向紀錄，無法通過完整期末核對。
  const action=parseAction({type:'preference',value:'主動爭取'})
  const trail:Move[]=[{at:s.w.t,action}]
  step(s,action)
  play(s,plan,trail)
  run=pack(plan,measure(plan,s,0,prior,trail),trail)
  path=shard('original',run)
},180000)

test('封存字典逐筆還原實際輸入，同半月保留次序，重播完整一年和原場次核對',()=>{
  const snapshot=archive([path]),row=snapshot.rows[0]
  const inputs=run.trail!.map(m=>[m.at,m.action])
  expect(row).toMatchObject({id:run.id,plan:run.plan,checksum:run.checksum,from:0,until:24,
    digest:hash(JSON.stringify(inputs)),actionDigest:run.result.actionDigest,stateDigest:run.result.stateDigest})
  expect(row.moves.map(([at,i])=>[at,snapshot.dict[i]])).toEqual(inputs)
  expect(snapshot.dict).toHaveLength(new Set(run.trail!.map(m=>JSON.stringify(m.action))).size)
  expect(row.moves.slice(0,2).map(m=>m[0])).toEqual([0,0])
  expect(replay(JSON.parse(JSON.stringify(snapshot)),run.id)).toEqual(row)
  expect(readFileSync(path,'utf8')).toBe(JSON.stringify(run)+'\n')
},180000)

test('不同版、重複場次、缺軌跡或原輸入變動均拒絕封存，原分片仍能讀取',()=>{
  expect(()=>archive([path,path])).toThrow('重複場次')
  expect(()=>archive([shard('wrong',{...run,engine:'另一版'})])).toThrow('版本不同')
  expect(()=>archive([shard('plain',pack(run.plan,run.result))])).toThrow('--trail')
  const changed=structuredClone(run)
  changed.trail![0].at++
  expect(()=>archive([shard('changed',changed)])).toThrow('摘要不符')
  expect(archive([path]).rows[0].id).toBe(run.id)
})

test('重播拒絕錯版、字典破損和未知場次，完整摘要有效也須核對實際輸入前時間',()=>{
  const file=archive([path])
  expect(()=>replay({...file,edition:'舊版'},run.id)).toThrow('版本不同')
  expect(()=>replay({...file,dict:[]},run.id)).toThrow('摘要不符')
  expect(()=>replay(file,'未封存')).toThrow('查無')
  // 操作數、摘要和日期順序均自洽，但第一筆只更改去向，第二筆開始前應仍在報到當期。
  const trail=structuredClone(run.trail!)
  for(const move of trail.slice(1))if(move.at===0)move.at=1
  const altered=pack(run.plan,{...run.result,actionDigest:hash(JSON.stringify(trail))},trail)
  expect(()=>replay(archive([shard('shifted',altered)]),run.id)).toThrow('第 2 筆操作 日期分歧')
},90000)

test('即使日期與操作完全吻合，期末完整狀態有差異也拒絕通過',()=>{
  const altered=pack(run.plan,{...run.result,stateDigest:'0'.repeat(64)},run.trail)
  const file=archive([shard('wrong-end',altered)])
  expect(()=>replay(file,run.id)).toThrow('整局狀態分歧')
},180000)
