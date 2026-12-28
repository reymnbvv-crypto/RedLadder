import {expect,test} from 'vitest'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'
import {begin,advanceGame,finale,action,ordinal,shift,scene,unavailable} from '../packages/runtime/canal.ts'
import {inspect,path79,runPath,sample79,beforeTransfer,handover} from '../packages/runtime/inspection.ts'
import {legacy,restore,snapshot} from '../packages/runtime/saves.ts'
import {origins} from '../packages/runtime/world.ts'
const b=release(rebuild(approved()))
const first=begin(b,'spring','張文',7,'demo')
const second=begin(b,'south','張文',7,'new')

test('正式包執行全部回歸，純查閱不寫存檔',async()=>{
  const report=await inspect(b)
  expect(report.filter(r=>!r.pass)).toEqual([])
  expect(()=>handover({...beforeTransfer(),installed:'player'})).toThrow(/不符/)
})
test('半月跳轉、快轉中斷及同一事件只結算一次',()=>{
  expect(ordinal(origins.south)-ordinal(origins.spring)).toBe(300)
  expect(shift('1984-12-16')).toBe('1985-01-01')
  expect(shift('1984-02-16')).toBe('1984-03-01')
  expect(advanceGame(b,first,finale)).toEqual(first)
  expect(()=>advanceGame(b,first,'1979-02-06')).toThrow()
  expect(()=>advanceGame(b,first,finale,'build')).toThrow()
  const next=advanceGame(b,first,finale,'entrust')
  expect(next.pending).toBe('grain')
  expect(next.debt).toBe(true)
  expect(()=>advanceGame(b,next,finale,'entrust')).toThrow()
  const filed=advanceGame(b,next,finale,'help')
  expect(filed.debt).toBe(false)
  expect(first.log.length).toBe(1)
  expect(filed.history.seats.find(s=>s.id==='zd-s')?.holders).toEqual(['xi'])
  expect(()=>advanceGame(b,filed,first.day)).toThrow(/範圍/)
})
test('交接不消除舊案，人事與家庭分流，關係可影響借閱及證人',()=>{
  const employed=runPath(b,first,['submit','brief','move'])
  const trusted=runPath(b,first,['verify','help','file'])
  expect(employed.playerSigned).toBe(true)
  expect(employed.owner).toBe('許桂蘭')
  expect(employed.officer).not.toBe(trusted.officer)
  expect(employed.staff).toEqual(trusted.staff)
  expect(employed.streams.county).toBe(trusted.streams.county)
  const lacking=advanceGame(b,employed,finale,'stores')
  expect(()=>advanceGame(b,lacking,finale,'attach')).toThrow(/抄件/)
  expect(()=>runPath(b,lacking,['rush','bypass'])).toThrow(/實測/)
  const audit=runPath(b,lacking,['rush','build'])
  expect(unavailable(audit,'testify')).toBeTruthy()
  expect(advanceGame(b,audit,finale,'silent').outcome?.title).toBe('留卷再查')
  expect(runPath(b,first,path79).outcome?.title).toBe('渠水繞廠而過')
})
test('兩代人面對同一張圖，召集權限與家庭選擇保留各自的後果',()=>{
  const senior=runPath(b,first,['verify','family','move','sluice'])
  const junior=runPath(b,second,['archive','sluice'])
  expect(senior.day).toBe(junior.day)
  expect(senior.history).toEqual(junior.history)
  expect(scene(senior)?.body).toContain('新來的辦事員')
  expect(scene(junior)?.body).toContain('第一份報告')
  const finish=['measure','bypass','disclose']
  const a=runPath(b,senior,finish),c=runPath(b,junior,finish)
  expect(a.stats.budget).toBe(c.stats.budget+1)
  expect(a.outcome?.family).not.toEqual(c.outcome?.family)
  expect(a.outcome?.account).not.toEqual(c.outcome?.account)
  const paths=[path79,['hide','help','file','home','attach','bypass','disclose'],
    ['hide','brief','move','home','rush','build','silent'],[...path79.slice(0,5),'build','silent'],
    [...path79.slice(0,5),'relocate','silent']]
  expect(new Set(paths.map(keys=>runPath(b,first,keys).outcome?.title)).size).toBe(5)
})
test('讀回跨年局與日內前後快照，舊格式轉換保留原資料，版本或決定損壞拒讀',async()=>{
  for(const s of [first,sample79(b,'1984-12-16'),runPath(b,first,path79),second]){
    const raw=JSON.parse(JSON.stringify(await snapshot(s)))
    raw.snapshot=Object.fromEntries(Object.entries(raw.snapshot).reverse())
    expect(await restore(b,raw)).toEqual(s)
    const old=legacy(s)
    expect(await restore(b,old)).toEqual(s)
    expect(old.format).toBe(1)
    await expect(restore(b,{...old,revision:'absent'})).rejects.toThrow(/需要/)
    await expect(restore(b,{...old,format:99})).rejects.toThrow(/格式/)
    await expect(restore(b,{...old,progress:{...old.progress,choices:['hide','foo']}})).rejects.toThrow()
    raw.snapshot.stats.jobs=42
    await expect(restore(b,raw)).rejects.toThrow(/不符/)
    await expect(restore(b,await snapshot(raw.snapshot))).rejects.toThrow(/不符/)
  }
})
test('新局不帶入舊帳，所有結局可重播，跨年保留本局政策',async()=>{
  const ends=new Set<string>()
  for(const start of [first,second])for(let n=0;n<24;n++){
    let s=start
    let p=n
    while(!s.outcome){
      const opts=scene(s)!.options.filter(c=>!unavailable(s,c.id))
      expect(opts.length).toBeGreaterThan(0)
      const key=opts[p%opts.length].id
      p=Math.floor(p/2)+1
      s=advanceGame(b,s,finale,key)
    }
    expect(s.history.asOf).toBe('1992-12-31')
    expect(s.day).toBe(finale)
    if(s.origin==='south')expect(s.playerSigned||action(s,'verify')).toBe(false)
    ends.add(s.outcome.title)
    expect(await restore(b,legacy(s))).toEqual(s)
  }
  expect(ends.size).toBeGreaterThanOrEqual(4)
})
