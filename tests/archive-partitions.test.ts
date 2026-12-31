import {afterEach,expect,test,vi} from 'vitest'
import {approved,digest,rebuild} from '../tools/history/library.ts'
import {archiveAssets} from '../tools/history/offline.ts'
import {release} from '../tools/history/release.ts'
import {getJurisdiction,getRoster} from '../packages/domain/index.ts'
import {archiveBook,resolveAuthority} from '../packages/domain/offices.ts'
import {keys,type Pack} from '../packages/domain/schema.ts'
import {openArchive,readPack,readPartitionedWorld} from '../packages/runtime/archive.ts'
import {begin} from '../packages/runtime/canal.ts'
import {runPath,path79} from '../packages/runtime/inspection.ts'
import {readWorld} from '../packages/runtime/world.ts'
import {defaults,type Action} from '../packages/career/api.ts'
import {biography} from '../packages/career/biography.ts'
import {known,officer} from '../packages/career/events.ts'
import {rates} from '../packages/career/family.ts'
import {pending} from '../packages/career/game.ts'
import {historyFacts,protection} from '../packages/career/history.ts'
import {places} from '../packages/career/officials.ts'
import {rules} from '../packages/career/service.ts'
import {me} from '../packages/career/society.ts'
import {makeStorage} from '../packages/career/storage.ts'
import {parsePortable,portable,type Block} from '../packages/career/storage/codec.ts'
import * as library from '../packages/career/storage/library.ts'
import {display} from '../packages/career/view.ts'

const pack=rebuild(approved())
const base='/RedLadder/'
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})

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
  expect(await seat('test-b','1994-12-01')).toMatchObject({status:'姓名待查',vacant:undefined,canGenerate:false})
  expect(await seat('test-b','1995-01-02')).toMatchObject({status:'確定空缺',vacant:{id:'gap'},canGenerate:false,agents:[{id:'agent'}]})
  expect((await seat('test-b','1995-02-01')).agents).toEqual([])
  expect((await seat('test-b','1995-09-01')).status).toBe('姓名待查')
  expect(await db.complete()).toEqual(trial.bundle.archive)
  // 此包只有經席位引用的履歷。兩地同名，誤列到前一任地仍須拒絕。
  trial.byId('period-test-b-1990').region='test-a'
  const wrong=await trial.offline().open()
  await expect(wrong.regionAt('test-a','1993-07-01')).rejects.toThrow(/地區或期間/)
  expect(wrong.at('test-a','1993-07-01').status).toBe('未載入')
})

test('分包原件未變，清單重算摘要但誤列任期或換屆日時，已讀地區與整包均須重新核實',async()=>{
  const x=publish()
  x.byId('period-nd-1985').until='1989-01-01'
  const {open,play}=x.offline(),db=await open()
  const prior=await db.regionAt('fd','1997-12-31')
  // 這次查詢確實命中誤製的期包，拒絕發表尚未核實的名冊。
  await expect(db.regionAt('nd','1988-12-31')).rejects.toThrow(/地區或期間/)
  expect(db.at('nd','1988-12-31').status).toBe('未載入')
  await expect(db.complete()).rejects.toThrow(/地區或期間/)
  await expect(play()).rejects.toThrow(/地區或期間/)
  expect(db.at('fd','1997-12-31')).toEqual(prior)
  const later=publish()
  later.byId('period-zd-1980').from='1982-04-01'
  await expect((await later.offline().open()).complete()).rejects.toThrow(/地區或期間/)
  const vote=publish()
  vote.byId('term-19').until='2022-10-21'
  await expect((await vote.offline().open()).complete()).rejects.toThrow(/地區或期間/)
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

test('同版史料重建清單後也要有兩個完整起點，委員、履歷、制度與日程應能由原件重算',async()=>{
  const x=publish(),initial=structuredClone(x.bundle.world)
  for(const change of [
    ()=>Reflect.deleteProperty(x.bundle.world.openings,'south'),
    ()=>x.bundle.world.openings.spring.cursor++,
    ()=>x.bundle.world.openings.south.careers.push('missing-career'),
    ()=>x.bundle.world.openings.south.committee.push({id:'future-member',rank:'委員'}),
    ()=>x.bundle.world.openings.south.policies.push('missing-policy'),
    ()=>x.bundle.world.bulletins.reverse()
  ]){
    x.bundle.world=structuredClone(initial)
    change()
    const raw=JSON.stringify(x.bundle.world)
    x.files.set('world.json',raw)
    x.manifest.files.world={path:'world.json',sha256:digest(raw),bytes:Buffer.byteLength(raw)}
    x.manifest.revision=digest(JSON.stringify(x.manifest.files)).slice(0,16)
    const {play,hash}=x.offline()
    await expect(play()).rejects.toThrow(/起點|日程/)
    await expect(readWorld(base,pack,hash)).rejects.toThrow(/起點|日程/)
  }
})

test('收到回應後才離線也應明示可重試，不能把流中斷當作空資料',async()=>{
  const {parts,offline}=publish()
  const {play}=offline()
  const original=fetch
  vi.stubGlobal('fetch',(url:string)=>url.includes(parts[0].path)?
    Promise.resolve(new Response(new ReadableStream({start(c){c.error(Error('stream interrupted'))}}))):original(url))
  await expect(play()).rejects.toThrow(/連線|重試/)
  vi.stubGlobal('fetch',original)
  expect((await play()).archive).toEqual(pack)
})

// Node 沒有瀏覽器的 IndexedDB。只替代最外層的交易，真實交易的衝突、回退及回收另由 storage.spec 驗證。
function memory(){
  const rows=new Map<string,library.RecordPair>(),parts=new Map<string,Block>()
  const writes=vi.spyOn(library,'commit').mockImplementation(async(records,blocks)=>{
    for(const item of records)rows.set(item.header.slot.key,structuredClone(item))
    for(const block of blocks)parts.set(block.ref.id,structuredClone(block))
  })
  vi.spyOn(library,'read').mockImplementation(async(key,withSnapshot)=>{
    const {header,journal}=structuredClone(rows.get(key)!)
    return {header,journal,chapters:journal.chapters.map(p=>parts.get(p.id)),
      checkpoint:withSnapshot?parts.get(journal.checkpoint.id):undefined,
      world:withSnapshot?parts.get(journal.world.id):undefined}
  })
  return {rows,parts,writes}
}

test('預檢拒絕不重播，部分寫入失敗從可信快照回退，損毀及他頁進度以本局指令復原',async()=>{
  const {rows,parts,writes}=memory(),starts=vi.fn(()=>({value:0}))
  const run=vi.fn((s:{value:number},n:number)=>{
    s.value+=n
    if(n<0)throw Error('模擬部分寫入')
  })
  const db=makeStorage({version:'A1',start:starts,parseSetup:String,parseAction:Number,
    preflight:(_,n)=>{if(!n)throw Error('失效')},step:run,
    summary:s=>({name:'測試',post:'公職',date:String(s.value),year:Math.floor(s.value/24)})})
  const g=await db.create('測試')
  await db.act(g,24)
  await db.act(g,1)
  const key=g.slot.key,local=await db.exportFile(g)
  await expect(db.act(g,0)).rejects.toThrow('失效')
  expect(run).toHaveBeenCalledTimes(2)
  await expect(db.act(g,-3)).rejects.toThrow('部分寫入')
  expect(g.state.value).toBe(25)
  expect(starts).toHaveBeenCalledTimes(1)
  expect(run).toHaveBeenCalledTimes(4)
  const saved=rows.get(key)!
  const token=saved.header.token
  saved.header.token='他頁已存'
  await expect(db.act(g,-2)).rejects.toThrow('部分寫入')
  expect(starts).toHaveBeenCalledTimes(2)
  saved.header.token=token
  const snap=parts.get(saved.journal.checkpoint.id)!
  const backup=structuredClone(snap)
  new Uint8Array(snap.body).fill(0)
  await expect(db.act(g,-4)).rejects.toThrow('部分寫入')
  expect(starts).toHaveBeenCalledTimes(3)
  expect(await db.exportFile(g)).toBe(local)
  expect(g.dirty).toBe(false)
  expect(writes).toHaveBeenCalledTimes(3)
  parts.set(backup.ref.id,backup)
  await db.act(g,1)
  expect((await db.load(key)).state.value).toBe(26)
})

test('離線跨區分包進入真實生涯，跨年快照、尾段、逐期、讀檔和匯入同局，越權送件不入帳，後補真人不移接同名虛構舊案',async()=>{
  const {offline,files,byId}=publish(),{play,hash}=offline()
  const bundle=await play(),full=await readWorld(base,await readPack(base,pack.version),hash)
  const {rows,parts,writes}=memory(),config=rules(bundle)
  const db=makeStorage({...config,deferSnapshots:false})
  const place=places.find(p=>p.province.includes('福建'))!.id
  const session=await db.create({...defaults,seed:1979,place,party:true,married:true})
  const slow=rules(full).start(session.setup)
  const same=(v:unknown)=>digest(JSON.stringify(v))
  async function command(a:Action){
    await db.act(session,a)
    if(a.type==='advance'){
      while(slow.w.t<session.state.w.t)config.step(slow,{type:'advance',ticks:1})
    }else config.step(slow,a)
    expect(same(slow)).toBe(same(session.state))
  }
  await command({type:'finance',mode:'借款',cents:rates(0)[0]*3})
  for(let i=0;session.state.w.t<26&&i<36;i++){
    const q=pending(session.state)
    await command(q?{type:'choose',id:q.options.find(o=>!o.disabled)!.id}:
      {type:'advance',ticks:session.state.w.t<24?24-session.state.w.t:1})
  }
  const g=session.state,key=session.slot.key,{journal}=rows.get(key)!
  expect(g.w.t).toBe(26)
  expect(journal.chapters).toHaveLength(1)
  expect(journal.tail.length).toBeGreaterThan(0)
  expect(Object.keys(g.cases.files).length).toBeGreaterThan(0)
  const json=await db.exportFile(key),progress=await parsePortable(json)
  const other=makeStorage(rules(full))
  // 清單版本相同，劇本內容不同仍不可載入。無論失敗在哪一層，先前決定須能單獨匯出。
  const changed=makeStorage({...config,world:{...config.world,costs:{...config.world.costs,test:'同版異價'}}})
  const n=writes.mock.calls.length
  await expect(changed.load(key)).rejects.toThrow(/世界資料版/)
  await expect(changed.importFile(json)).rejects.toThrow(/世界資料版/)
  expect(await changed.exportFile(key)).toBe(json)
  const dep=byId('area-zd').path,source=files.get(dep)!
  files.delete(dep)
  await expect(play()).rejects.toThrow(/缺漏/)
  expect(await db.exportFile(session)).toBe(json)
  files.set(dep,source)
  const hidden=Object.values(g.book.facts).find(f=>f.payment&&!known(g,officer(me(g).id),f.id).length)!
  const foreign=Object.values(g.cases.files).find(c=>!c.subjects.includes(me(g).id))!
  const denied:Action={type:'case',mode:'送件',id:foreign.id,source:hidden.id}
  const original=same(g)
  const visible=(state:typeof g)=>JSON.stringify([display(state,bundle),biography(state),pending(state)])
  expect(visible(g)).not.toContain(hidden.id)
  expect(json).not.toContain(hidden.id)
  expect(visible(g)).not.toContain(foreign.id)
  expect(json).not.toContain(foreign.id)
  await expect(db.act(session,denied,true)).rejects.toThrow(/未獲告知/)
  await expect(other.importFile(await portable({...progress,actions:[...progress.actions,denied]}))).rejects.toThrow(/未獲告知/)
  expect(same(session.state)).toBe(original)
  expect(session.dirty).toBe(false)
  expect(writes.mock.calls).toHaveLength(n)
  expect(await db.exportFile(key)).toBe(json)

  // 以合成人物模擬後補史料，只在記憶體重建。取本局已成案者的姓名，不更動其身分、帳目或原件。
  const origin=foreign.origins[0],accused=g.w.people[origin.subject],prior=g.book.facts[origin.fact]
  expect(foreign.subjects).toContain(accused.id)
  expect(prior).toBeDefined()
  const revised=approved(),sourceId='fixture-late-source',seat='nd-s',region='nd'
  const first='fixture-late-first',second='fixture-late-second',agent='fixture-late-agent',grant='fixture-late-grant'
  revised.sources.push({id:sourceId,kind:'簡歷',title:'隔離合成資料',detail:'模擬後補任職',url:'https://example.org/late'})
  for(const id of [first,second,agent])revised.people.push({id,name:accused.name,original:accused.name,source:sourceId})
  const slot=revised.seats.find(s=>s.id===seat)!
  slot.ruleSource=sourceId
  slot.powers=['簽發','覆核']
  const term={type:'任職' as const,role:'隔離測例書記',source:sourceId,seat}
  revised.careers.push({...term,id:'fixture-first-term',person:first,start:'1979-01',effective:'1979-01-01',end:'1982-01'},
    {...term,id:'fixture-second-term',person:second,start:'1991-07',effective:'1991-07-01',end:'1992-01'})
  revised.grants.push({id:grant,seat,person:agent,from:'1979-01-01',until:'1979-02-01',powers:['簽發'],issuer:'隔離測例',source:sourceId})
  const late=await publish(rebuild(revised)).offline().play()
  expect(late.archive.version).not.toBe(bundle.archive.version)
  for(const [year,key,person] of [[1979,'spring',first],[1991,'south',second]] as const){
    expect(protection(late,year)).toContain(region)
    const opening=late.world.openings[key],row=opening.seats.find(s=>s.id===seat)!
    expect(row).toMatchObject({status:'已記載',holders:[person],agents:year===1979?[grant]:[]})
    const current=getRoster(late.archive,region,opening.asOf).find(r=>r.seat.id===seat)!.current
    expect(current).toEqual([expect.objectContaining({person,source:sourceId})])
    const wrong=structuredClone(late),bad=wrong.world.openings[key].seats.find(s=>s.id===seat)!
    bad.holders=[year===1979?second:first]
    expect(()=>protection(wrong,year)).toThrow('交接對應失效')
    bad.holders=[person]
    bad.agents=year===1979?[]:[grant]
    expect(()=>protection(wrong,year)).toThrow('交接對應失效')
  }
  const book=archiveBook(late.archive)
  expect(resolveAuthority(book,seat,'1979-01-01','簽發').actor).toBe(agent)
  expect(resolveAuthority(book,seat,'1979-01-01','覆核').actor).toBe(first)
  expect(resolveAuthority(book,seat,'1979-02-01','簽發').actor).toBe(first)
  expect(historyFacts(late,g.w.t).some(x=>x.value.includes(accused.name))).toBe(true)
  const originalRecords=JSON.stringify([g.cases,g.book])
  for(const id of [first,second,agent]){
    expect(bundle.archive.people.some(p=>p.id===id)).toBe(false)
    expect(originalRecords).not.toContain(id)
  }
  expect(JSON.stringify(late.archive)).not.toContain(foreign.id)
  const updated=makeStorage(rules(late))
  await expect(updated.load(key)).rejects.toThrow(/世界資料版/)
  await expect(updated.importFile(json)).rejects.toThrow(/世界資料版/)
  expect(await updated.exportFile(key)).toBe(json)
  expect(writes.mock.calls).toHaveLength(n)
  expect(same(g)).toBe(original)

  // 切回原清單及其分包。保留舊版決定後，原世界能獨立回放到同一人及同一份案源。
  offline()
  const fromDisk=await other.load(key)
  expect(same(fromDisk.state)).toBe(original)
  const lost=journal.checkpoint.id
  parts.delete(lost)
  await expect(db.load(key)).rejects.toThrow(/缺少/)
  expect(await db.exportFile(key)).toBe(json)
  const restored=await makeStorage(rules(await play())).importFile(json)
  expect(same(restored.state)).toBe(original)
  expect(restored.state.cases.files[foreign.id].origins[0]).toEqual(origin)
  expect(restored.state.w.people[origin.subject].name).toBe(accused.name)
  expect(restored.state.book.facts[origin.fact]).toEqual(prior)
  expect(same(visible(restored.state))).toBe(same(visible(fromDisk.state)))
  expect(same(visible(restored.state))).toBe(same(visible(g)))
},210000)
