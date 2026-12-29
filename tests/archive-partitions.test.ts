import {afterEach,expect,test,vi} from 'vitest'
import {approved,digest,rebuild} from '../tools/history/library.ts'
import {archiveAssets} from '../tools/history/offline.ts'
import {release} from '../tools/history/release.ts'
import {getJurisdiction,getRoster} from '../packages/domain/index.ts'
import {keys,type Pack} from '../packages/domain/schema.ts'
import {openArchive,readPack,readPartitionedWorld} from '../packages/runtime/archive.ts'
import {begin} from '../packages/runtime/canal.ts'
import {runPath,path79} from '../packages/runtime/inspection.ts'
import {readWorld} from '../packages/runtime/world.ts'

const pack=rebuild(approved())
const base='/RedLadder/'
afterEach(()=>vi.unstubAllGlobals())

// 同一建包函式輸出至隔離的記憶體，讀取只可命中離線清單的完整網址。
function publish(data:Pack=pack){
  const files=new Map<string,string>()
  const bundle=release(data,undefined,(path,body)=>files.set(path,body))
  const {manifest,world}=bundle
  const parts=manifest.partitions!
  files.set('data.json',JSON.stringify(data))
  files.set('world.json',JSON.stringify(world))
  const byId=(id:string)=>parts.find(p=>p.id===id)!
  function amend(id:string,change:(file:{version:string;rows:Pack})=>void){
    const p=byId(id)
    const file=JSON.parse(files.get(p.path)!)
    change(file)
    const raw=JSON.stringify(file)
    files.set(p.path,raw)
    p.sha256=digest(raw)
    p.bytes=Buffer.byteLength(raw)
  }
  function offline(){
    const raw=JSON.stringify(manifest)
    const hash=digest(raw)
    files.set('manifest.json',raw)
    const cached=new Set(archiveAssets(manifest,hash).map(key=>base+key))
    const requested:string[]=[]
    vi.stubGlobal('fetch',async(url:string)=>{
      if(!cached.has(url))throw Error('未快取的網址')
      const name=url.split('?')[0].slice((base+'archive/').length)
      requested.push(name)
      const body=files.get(name)
      return body===undefined?new Response(null,{status:404}):new Response(body)
    })
    return {hash,requested,open:()=>openArchive(base,data.version,hash),play:()=>readPartitionedWorld(base,data.version,hash)}
  }
  return {bundle,manifest,parts,files,byId,amend,offline}
}

test('逐表筆數與公開原件相符，分包重建順序不受採集順序影響',()=>{
  const {manifest,parts,files}=publish()
  const reversed=approved()
  for(const k of keys)reversed[k].reverse()
  const other=publish(rebuild(reversed))
  expect(other.manifest).toEqual(manifest)
  expect(other.files).toEqual(files)
  for(const k of keys){
    expect(manifest.counts![k]).toBe(pack[k].length)
    expect(parts.reduce((n,p)=>n+p.counts[k],0)).toBe(pack[k].length)
  }
  expect(manifest.counts!.entries).toBe(manifest.coverage.entries)
  for(const p of parts){
    const text=files.get(p.path)!
    expect(digest(text)).toBe(p.sha256)
    expect(Buffer.byteLength(text)).toBe(p.bytes)
    expect(text).not.toMatch(/pilot-07|demo-07|候選摘要|裁決理由|queue\.json/)
  }
})

test('寧德按日只讀當期和跨區原件，同時重查共用請求，查閱不改寫已載入資料',async()=>{
  const {offline,byId}=publish()
  const {requested,open}=offline()
  const db=await open()
  const day='1989-05-12'
  expect(db.at('nd',day).status).toBe('未載入')
  expect(db.at('absent',day).status).toBe('未知地區')
  await expect(db.regionAt('nd','1989-02-29')).rejects.toThrow(/日期/)
  const [current,again]=await Promise.all([db.regionAt('nd',day),db.regionAt('nd',day)])
  const expected={status:'已載入',roster:getRoster(pack,'nd',day),jurisdiction:getJurisdiction(pack,'nd',day)}
  expect(current).toEqual(expected)
  expect(again).toEqual(expected)
  if(current.status==='已載入')current.roster[0].current.length=0
  expect(db.at('nd',day)).toEqual(expected)
  expect(byId('period-nd-1985').dependsOn).toContain('area-zd')
  expect(new Set(requested)).toEqual(new Set(['manifest.json',...['catalog','area-nd','area-zd','period-nd-1985'].map(id=>byId(id).path)]))
  expect(requested).toHaveLength(5)
  expect(db.at('zd','1984-08-01').status).toBe('未載入')
  for(const at of ['1984-08-01','1985-03-01','1986-12-01','1986-12-31']){
    expect(await db.regionAt('zd',at)).toEqual({status:'已載入',roster:getRoster(pack,'zd',at),jurisdiction:getJurisdiction(pack,'zd',at)})
  }
  expect(await db.complete()).toEqual(pack)
})

test('同名異地、跨期任職、交接待考、核定空缺與個別代理依穩定編號及期間處理',async()=>{
  const data=approved()
  const source='isolated'
  data.sources.push({id:source,kind:'簡歷',title:'隔離測例',detail:'隔離測例',url:'https://example.org/test'})
  data.people.push({id:'fiction',name:'測試員',original:'測試員',source})
  for(const id of ['test-a','test-b']){
    data.places.push({id,name:'同名縣',lat:25,lon:118})
    data.seats.push({id:id+'-s',place:id,org:'測試署',post:'主管',exclusive:true,powers:['簽發'],ruleSource:source,
      ...(id==='test-b'?{reportsTo:'test-a-s'}:{})})
  }
  const term={source,person:'fiction',role:'測試主管',type:'任職' as const}
  data.careers.push({...term,id:'first',seat:'test-a-s',start:'1983-05',end:'1990-02'},
    {...term,id:'later',seat:'test-b-s',start:'1991',end:'1994-12'})
  data.vacancies.push({id:'gap',source,seat:'test-b-s',from:'1995-01-01',until:'1995-09-01',generatable:false})
  data.grants.push({id:'agent',source,seat:'test-b-s',from:'1995-01-02',until:'1995-02-01',
    person:'fiction',powers:['簽發'],issuer:'測試署'})
  const trial=publish(rebuild(data))
  const {open,requested}=trial.offline()
  const db=await open()
  const seat=async(region:string,when:string)=>{
    const result=await db.regionAt(region,when)
    if(result.status!=='已載入')throw Error('測試分區未載入')
    return result.roster[0]
  }
  expect((await seat('test-a','1989-12-31')).current[0].id).toBe('first')
  expect((await seat('test-b','1991-07-01')).status).toBe('交接待考')
  expect(requested).not.toContain(trial.byId('period-test-b-1995').path)
  expect((await seat('test-b','1993-07-01')).current[0].id).toBe('later')
  expect((await seat('test-b','1994-12-01')).status).toBe('姓名待查')
  expect(await seat('test-b','1995-01-02')).toMatchObject({status:'確定空缺',canGenerate:false,agents:[{id:'agent'}]})
  expect((await seat('test-b','1995-02-01')).agents).toEqual([])
  expect((await seat('test-b','1995-09-01')).status).toBe('姓名待查')
  expect(await db.complete()).toEqual(trial.bundle.archive)
})

test('缺跨區原件或同版內容損壞時拒絕整次操作，舊查詢可用，補齊後可重試',async()=>{
  const {offline,files,byId}=publish()
  const {open,play,requested}=offline()
  const db=await open()
  const old=await db.regionAt('fd','1997-12-31')
  const dep=byId('area-zd')
  const original=files.get(dep.path)!
  files.delete(dep.path)
  await expect(db.regionAt('nd','1989-10-01')).rejects.toThrow(/缺漏/)
  expect(db.at('nd','1989-10-01').status).toBe('未載入')
  expect(db.at('fd','1997-12-31')).toEqual(old)
  await expect(play()).rejects.toThrow(/缺漏/)
  expect(requested).not.toContain('data.json')
  expect(requested).not.toContain(byId('term-20').path)
  files.set(dep.path,original.replace('正定縣','正字縣'))
  await expect(db.complete()).rejects.toThrow(/校驗/)
  expect(db.at('fd','1997-12-31')).toEqual(old)
  files.set(dep.path,original)
  expect(await db.complete()).toEqual(pack)
})

test('拒絕錯版、重號、缺來源、清單筆數不合、缺依賴及越界檔名',async()=>{
  const wrong=publish()
  wrong.amend('area-zd',file=>{file.version='ffffffffffff'})
  await expect(wrong.offline().play()).rejects.toThrow(/版本/)
  const duplicate=publish()
  duplicate.amend('area-nd',file=>{file.rows.seats[0].id='zd-s'})
  await expect(duplicate.offline().play()).rejects.toThrow(/重複/)
  const source=publish()
  source.amend('area-zd',file=>{file.rows.people[0].source='unknown'})
  await expect(source.offline().play()).rejects.toThrow(/引用或來源/)
  const bad=publish()
  bad.byId('term-19').counts.entries++
  await expect(bad.offline().open()).rejects.toThrow(/筆數/)
  const missing=publish()
  missing.byId('period-nd-1985').dependsOn=['area-nd','catalog']
  const db=await missing.offline().open()
  await expect(db.regionAt('nd','1989-05-01')).rejects.toThrow(/引用或來源/)
  const traversal=publish()
  traversal.parts[0].path='../private.json'
  const {open,requested}=traversal.offline()
  await expect(open()).rejects.toThrow(/清單/)
  expect(requested).toEqual(['manifest.json'])
})

test('兩起點先核對必要分區，補齊離線分包後與完整包同版、同摘要、同決定重播一致',async()=>{
  const {offline,byId,bundle,parts}=publish()
  const {play,requested,hash}=offline()
  const loaded=await play()
  expect(requested).not.toContain('data.json')
  expect(requested.indexOf(byId('period-nd-1985').path)).toBeLessThan(requested.indexOf(byId('term-20').path))
  expect(requested).toHaveLength(parts.length+2)
  const full=await readWorld(base,await readPack(base,pack.version),hash)
  expect(JSON.stringify(loaded)).toBe(JSON.stringify(bundle))
  expect(JSON.stringify(loaded)).toBe(JSON.stringify(full))
  for(const [origin,path] of [['spring',path79],['south',['archive','sluice']]] as const){
    const start=begin(full,origin,'測試員',7,'same')
    expect(runPath(loaded,start,[...path])).toEqual(runPath(full,start,[...path]))
  }
})

test('僅有舊格式清單時可驗證並讀取完整包，新清單不可退回未驗分包',async()=>{
  const old=publish()
  delete old.manifest.partitions
  delete old.manifest.counts
  const {play,requested,hash}=old.offline()
  expect(await play()).toEqual(old.bundle)
  expect(requested).toContain('data.json')
  await expect(readPartitionedWorld(base,'wrong',hash)).rejects.toThrow(/版本/)
  const broken=publish()
  delete broken.manifest.partitions
  await expect(broken.offline().play()).rejects.toThrow(/清單/)
})
