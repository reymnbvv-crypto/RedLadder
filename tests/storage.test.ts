import {expect,test,vi} from 'vitest'
import {makeStorage} from '../packages/career/storage.ts'
import {decode,encode,maxActions,maxFileBytes,parsePortable,portable} from '../packages/career/storage/codec.ts'

test('可重現的生涯檔只輸出設定與決定，拒讀錯版、損毀和過量內容',async()=>{
  const progress={version:'1b.1',world:'sample',setup:{name:'王某'},actions:[{ticks:1},{choice:2}]}
  const json=await portable(progress)
  expect(await parsePortable(json)).toEqual(progress)
  expect(await parsePortable(JSON.stringify(JSON.parse(json),null,2))).toEqual(progress)
  await expect(parsePortable(json.replace('王某','陳某'))).rejects.toThrow('校驗')
  await expect(parsePortable(json.replace('shitu-career','shitu-canal'))).rejects.toThrow('辨識')
  await expect(parsePortable(JSON.stringify({...JSON.parse(json),snapshot:{}}))).rejects.toThrow('辨識')
  await expect(parsePortable( '甲'.repeat(Math.ceil(maxFileBytes/3)) )).rejects.toThrow('MiB')
  await expect(parsePortable(JSON.stringify({...JSON.parse(json),actions:Array(maxActions+1).fill(0)}))).rejects.toThrow('辨識')
})

test('相同資料可共用年度快照，不支援壓縮時仍能保存讀回，缺段及毀損回報錯誤',async()=>{
  const state={recruits:[1,2,3],history:Array(6000).fill('生涯履歷')}
  const compressed=await encode(state)
  expect(compressed.encoding).toBe('gzip')
  expect(compressed.ref.bytes).toBeLessThan(1024)
  expect(await decode(compressed.ref,compressed)).toEqual(state)
  await expect(decode(compressed.ref)).rejects.toThrow('缺少')
  vi.stubGlobal('CompressionStream',undefined)
  try{
    const fallback=await encode(state)
    expect(fallback.encoding).toBe('json')
    expect(fallback.ref.id).toBe(compressed.ref.id)
    expect(await decode(fallback.ref,fallback)).toEqual(state)
    new Uint8Array(fallback.body)[2]^=1
    await expect(decode(fallback.ref,fallback)).rejects.toThrow('校驗')
  }finally{vi.unstubAllGlobals()}
})

test('匯入只接受同版本的世界和合法決定，即使重算封套摘要也須通過遊戲規則',async()=>{
  const start=vi.fn((name:string)=>({name}))
  const db=makeStorage({
    version:'v1',world:'資料',
    start,parseSetup:String,
    parseAction:(n:unknown)=>{
      if(typeof n!=='number')throw Error('選項格式')
      return n
    },
    step:(_,n)=>{if(n===0)throw Error('現在不可選')},
    summary:({name})=>({year:1991,date:'1991-07',post:'文書',name})
  })
  const progress={version:'v1',world:(await encode('資料')).ref.id,setup:'王某'}
  await expect(db.importFile(await portable({...progress,version:'v2',actions:[]}))).rejects.toThrow('相容')
  await expect(db.importFile(await portable({...progress,world:'別局',actions:[]}))).rejects.toThrow('相容')
  await expect(db.importFile(await portable({...progress,actions:[1,{}]}))).rejects.toThrow('選項格式')
  expect(start).not.toHaveBeenCalled()
  await expect(db.importFile(await portable({...progress,actions:[1,0]}))).rejects.toThrow('不可選')
})
