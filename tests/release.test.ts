import {expect,test,vi} from 'vitest'
import {rebuild,approved,digest} from '../tools/history/library.ts'
import {coverage,loadEra,release} from '../tools/history/release.ts'
import {careerInWorld,enter,historyAt,origins,readWorld} from '../packages/runtime/world.ts'
import notices from '../data/approved/era/bulletins.json' with {type:'json'}

const archive=rebuild(approved())
const bundle=release(archive)
test('版本可重建，兩起點獨立，時點前不透露後任，已過日程不重排',()=>{
  expect(release(rebuild(approved()))).toEqual(bundle)
  expect(enter(bundle,'spring').cursor).toBe(2)
  const south=enter(bundle,'south')
  expect(south).toEqual(historyAt(archive,bundle.world,origins.south))
  expect(south.seats.find(s=>s.id==='fz-s')?.holders).toEqual(['xi'])
  expect(south.committee).toEqual([])
  expect(bundle.world.bulletins[south.cursor].printed).toBe('1991-07-06')
  expect(careerInWorld(bundle,'xi',origins.spring).some(r=>r.id==='xi-03')).toBe(false)
  expect(careerInWorld(bundle,'xi',origins.south).at(-1)?.end).toBeNull()
  south.seats.length=0
  expect(enter(bundle,'south').seats.length).toBeGreaterThan(0)
})
test('缺漏按劇本阻擋，拒絕重複報刊、未知欄位及倒置見報日',()=>{
  const early=loadEra(notices.filter(n=>n.printed!=='1978-12-24'))
  expect(coverage(archive,early).blocked).toEqual(['spring'])
  expect(()=>release(archive,early)).toThrow(/spring/)
  const missing=structuredClone(archive)
  missing.careers=missing.careers.filter(c=>c.id!=='xi-04')
  expect(()=>release(missing)).toThrow(/south/)
  expect(()=>loadEra([...notices,notices[0]])).toThrow(/重號/)
  expect(()=>loadEra([{...notices[0],body:'不得發布'}])).toThrow()
  expect(()=>loadEra([{...notices[0],occurred:'1992-07-08'}])).toThrow(/日期/)
})
test('瀏覽器載入前核對清單及兩份檔案內容',async()=>{
  const manifest=JSON.stringify(bundle.manifest)
  const hash=digest(manifest)
  let body=JSON.stringify(bundle.world)
  vi.stubGlobal('fetch',async(path:string)=>new Response(path.includes('manifest')?manifest:body))
  try{
    expect(await readWorld('/',archive,hash)).toEqual(bundle)
    await expect(readWorld('/',archive,'wrong')).rejects.toThrow(/校驗/)
    await expect(readWorld('/',{...archive,entries:[]},hash)).rejects.toThrow(/版本/)
    body+=' '
    await expect(readWorld('/',archive,hash)).rejects.toThrow(/校驗/)
  }finally{vi.unstubAllGlobals()}
})
