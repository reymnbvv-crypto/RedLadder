import {afterEach,expect,test,vi} from 'vitest'
import {makeStorage,type ReplayProgress} from '../packages/career/storage.ts'
import * as codec from '../packages/career/storage/codec.ts'
import * as library from '../packages/career/storage/library.ts'

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})

// Node 只代替最外層 IndexedDB。序列化、背景快照、尾段、可攜檔與核驗使用正式程式。
function store(packSnapshot?:typeof codec.compress,step=()=>{},afterReply?:(job:()=>void)=>void){
  const rows=new Map<string,library.RecordPair>(),blocks=new Map<string,codec.Block>()
  const commit=vi.spyOn(library,'commit').mockImplementation(async(writes,parts,previous)=>{
    if(previous&&rows.get(previous.slot.key)?.header.token!==previous.token)throw Error('另一個視窗已更新')
    for(const part of parts)blocks.set(part.ref.id,structuredClone(part))
    for(const record of writes)rows.set(record.header.slot.key,structuredClone(record))
  })
  vi.spyOn(library,'read').mockImplementation(async(key,withSnapshot)=>{
    const pair=structuredClone(rows.get(key)!)
    return {...pair,chapters:pair.journal.chapters.map(c=>blocks.get(c.id)),
      checkpoint:withSnapshot?blocks.get(pair.journal.checkpoint.id):undefined,
      world:withSnapshot?blocks.get(pair.journal.world.id):undefined}
  })
  const db=makeStorage({
    version:'test',world:{region:'只在檔內'},deferSnapshots:true,packSnapshot,afterReply,parseSetup:String,
    parseAction(a){
      if(typeof a!=='number')throw Error('指令格式不符')
      return a
    },
    start:(name:string)=>({name,tick:0,hidden:'未揭露原件'}),
    step(s,n:number){
      step()
      if(n<1)throw Error('無法執行指令')
      s.tick+=n
    },
    summary:s=>({name:s.name,year:1979+Math.floor(s.tick/24),date:String(s.tick),post:'幹部'})
  })
  return {db,rows,commit}
}

test('晚年連續推進時每年可重開，延後的舊快照不得混入下年度進度',async()=>{
  const later:(()=>void)[]=[],pack=vi.fn(codec.compress)
  const {db,rows}=store(pack,()=>{},job=>later.push(job))
  const game=await db.create('逐年核對'),key=game.slot.key
  for(let year=1;year<=3;year++){
    await db.act(game,24)
    const restored=await db.load(key)
    expect(restored.state.tick).toBe(24*year)
    expect(restored.actions).toEqual(Array(year).fill(24))
  }
  expect(later).toHaveLength(3)
  const encode=vi.spyOn(codec,'encode')
  later[0]();later[1]()
  expect(encode).not.toHaveBeenCalled()
  later[2]()
  await Promise.all(encode.mock.results.map(v=>v.value))
  expect(pack).toHaveBeenCalledTimes(1)
  await db.act(game,1,true)
  expect(rows.get(key)!.journal.tail).toEqual([1])
  expect((await db.load('before-'+key)).state.tick).toBe(72)
  expect((await db.load(key)).state.tick).toBe(73)
  expect(await db.exportFile(key)).toBe(await db.exportFile(game))
})

test('匯入只回報同版驗證後已完成的指令數，節流仍保留首末讀數，失敗不入帳',async()=>{
  let time=0
  vi.spyOn(performance,'now').mockImplementation(()=>time)
  const {db,commit}=store(undefined,()=>{time+=10})
  const s=await db.create('隔離測試人')
  const raw=await codec.parsePortable(await db.exportFile(s))
  const file=await codec.portable({...raw,actions:Array(12).fill(2)})
  const progress=vi.fn<ReplayProgress>()
  const restored=await db.importFile(file,progress)
  expect(progress.mock.calls).toEqual([[0,12],[5,12],[10,12],[12,12]])
  expect(restored.state.tick).toBe(24)
  expect(await db.exportFile(restored)).toBe(file)
  progress.mockClear()
  await db.load(restored.slot.key,progress)
  const count=commit.mock.calls.length
  await expect(db.importFile(await codec.portable({...raw,actions:[1],version:'old'}),progress)).rejects.toThrow('相容')
  await expect(db.importFile(await codec.portable({...raw,actions:[1],world:'wrong'}),progress)).rejects.toThrow('相容')
  await expect(db.importFile(await codec.portable({...raw,actions:[1,'x']}),progress)).rejects.toThrow('格式')
  await expect(db.importFile(file.replace('隔離','他人'),progress)).rejects.toThrow('校驗')
  expect(progress).not.toHaveBeenCalled()
  await expect(db.importFile(await codec.portable({...raw,actions:[2,2,2,2,2,-1]}),progress)).rejects.toThrow('無法執行')
  expect(progress.mock.calls).toEqual([[0,6],[5,6]])
  expect(commit.mock.calls).toHaveLength(count)
})

test('手動檔採用已完成的快照，保留較新的尾段。來源、決定前及下一次自動存不互相覆寫',async()=>{
  let release!:()=>void
  const wait=new Promise<void>(done=>{release=done})
  const replay=vi.fn()
  const {db,rows,commit}=store(async bytes=>{await wait;return codec.compress(bytes)},replay)
  const s=await db.create('測試員'),key=s.slot.key
  const encoding=vi.spyOn(codec,'encode')
  await db.act(s,24,true)
  const pending=encoding.mock.results.map(call=>call.value)
  await db.act(s,2)
  const original=structuredClone(rows.get(key)!),before=structuredClone(rows.get('before-'+key))
  const waiting=await db.manual(s)
  expect(rows.get(waiting.key)!.journal).toEqual(original.journal)
  release()
  await Promise.all(pending)
  commit.mockRejectedValueOnce(Error('空間不足'))
  await expect(db.manual(s)).rejects.toThrow('空間不足')
  expect(rows.size).toBe(3)
  const manual=await db.manual(s),branch=rows.get(manual.key)!
  expect(branch.journal.tail).toEqual([2])
  expect(branch.journal.chapters).toHaveLength(1)
  expect(rows.get(key)).toEqual(original)
  expect(rows.get('before-'+key)).toEqual(before)
  expect(await db.exportFile(manual.key)).toBe(await db.exportFile(key))
  const progress=vi.fn<ReplayProgress>()
  replay.mockClear()
  const restored=await db.load(manual.key,progress)
  expect(restored.state).toEqual(s.state)
  expect(replay).toHaveBeenCalledTimes(1)
  expect(progress.mock.calls).toEqual([[0,1],[1,1]])
  replay.mockClear()
  expect((await db.load(key)).state).toEqual(s.state)
  expect(replay).toHaveBeenCalledTimes(2)
  await db.act(s,3,true)
  expect(rows.get(key)!.journal.chapters).toEqual(branch.journal.chapters)
  expect(rows.get(key)!.journal.tail).toEqual([2,3])
  expect((await db.load('before-'+key)).state.tick).toBe(26)
  expect((await db.importFile(await db.exportFile(key))).state).toEqual(s.state)
  expect((await db.load(waiting.key)).state.tick).toBe(26)
  expect((await db.load(manual.key)).state.tick).toBe(26)
})

test('已有壓縮快照時仍校驗原局版本，不允許用過期視窗另建手動檔',async()=>{
  const {db,rows}=store()
  const s=await db.create('測試員')
  const encoding=vi.spyOn(codec,'encode')
  await db.act(s,24)
  await Promise.all(encoding.mock.results.map(call=>call.value))
  const latest=rows.get(s.slot.key)!
  latest.header.token='另一個視窗'
  await expect(db.manual(s)).rejects.toThrow('另一個視窗')
  expect(rows.size).toBe(1)
  expect(latest.journal.tail).toEqual([24])
})

test('跨年後立即手動保存可免重播整年，原局仍從原快照重播',async()=>{
  const count=vi.fn(),progress=vi.fn<ReplayProgress>()
  const {db,rows}=store(undefined,count)
  const s=await db.create('年度進度')
  const encoding=vi.spyOn(codec,'encode')
  for(let i=0;i<24;i++)await db.act(s,1)
  await Promise.all(encoding.mock.results.map(call=>call.value))
  const auto=structuredClone(rows.get(s.slot.key)!)
  expect(auto.journal.tail).toHaveLength(24)
  const manual=await db.manual(s)
  expect(rows.get(manual.key)!.journal.tail).toEqual([])
  expect(rows.get(s.slot.key)).toEqual(auto)
  count.mockClear()
  expect((await db.load(manual.key,progress)).state).toEqual(s.state)
  expect(progress).not.toHaveBeenCalled()
  expect(count).not.toHaveBeenCalled()
  expect((await db.load(s.slot.key)).state).toEqual(s.state)
  expect(count).toHaveBeenCalledTimes(24)
  expect(await db.exportFile(manual.key)).toBe(await db.exportFile(s.slot.key))
})
