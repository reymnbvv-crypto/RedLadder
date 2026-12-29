import {afterEach,expect,test,vi} from 'vitest'
import {lineageAt,type Lineage} from '../packages/domain/lineage.ts'
import {openArchive} from '../packages/runtime/archive.ts'
import {approved,digest,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'

afterEach(()=>vi.unstubAllGlobals())
const [old,north,south,joined]=['old','north','south','joined'].map(x=>({place:'test-'+x,seat:'seat-'+x}))
const split:Lineage={source:'split-order',before:[old],after:[north,south]}
const merge:Lineage={source:'merge-order',before:[north,south],after:[joined]}
const divided='1990-01-16',closed='1995-02-01',opened='1995-02-16'
function fixture(){
  const data=approved()
  for(const id of [split.source,merge.source,'schedule','parent','prior','next','agent']){
    data.sources.push({id,kind:'公報',title:'隔離資料',detail:'拆併對照',url:'https://example.org/'+id})
  }
  for(const id of ['prior','next','agent'])data.people.push({id,name:'同名甲',original:'同名甲',source:id})
  for(const s of [old,north,south,joined]){
    data.places.push({id:s.place,name:'同名縣',lon:118,lat:26})
    data.seats.push({id:s.seat,place:s.place,org:'測試機關',post:'正職',exclusive:true,powers:['簽發','覆核'],
      ruleSource:'schedule',established:s===old?'1980-01-01':s===joined?opened:divided,
      abolished:s===old?divided:s===joined?undefined:closed})
    data.authorities.push({id:'parent-'+s.place,place:s.place,parent:s===old?'甲地區':'乙市',note:'測試隸屬',source:'parent',
      start:s===old?'1980-01':s===joined?'1995-02':'1990-01',end:s===old?'1990-02':s===joined?'2000-12':'1995-02'})
  }
  for(const q of [split,merge])for(const {place} of [...q.before,...q.after]){
    data.events.push({id:q.source+'-'+place,title:'批准調整',kind:'批准',place,source:q.source,
      when:q===split?'1989-12-31':'1994-12-01'})
  }
  data.careers.push({id:'service-old',seat:old.seat,person:'prior',role:'正職',type:'任職',source:'prior',
    start:'1985-05',end:'1990-01',relieved:divided},
    {id:'service-south',seat:south.seat,person:'next',role:'正職',type:'任職',source:'next',
      start:'1990-01',effective:divided,end:'1995-02'})
  data.vacancies.push({id:'vacant',seat:north.seat,source:'next',from:divided,until:closed,generatable:false})
  for(const [s,from,until] of [[old,'1989-09-01',divided],[joined,'1995-03-01','1995-06-01']] as const){
    data.grants.push({id:'proxy-'+s.seat,seat:s.seat,person:'agent',from,until,issuer:'上級機關',powers:['簽發'],source:'agent'})
  }
  return data
}

test('同名舊縣一分為二。批准日與實際交接日分開，原代理與正式職權在舊席撤銷時同時終止',()=>{
  const pack=rebuild(fixture()),before=digest(JSON.stringify(pack))
  const early=lineageAt(pack,split,'1989-12-30','簽發')
  expect(early).toMatchObject({status:'批准前',offices:[{seat:old.seat,actor:'agent',source:'agent',parent:'甲地區'}]})
  expect(early).not.toHaveProperty('change')
  expect(lineageAt(pack,split,'1990-01-15','覆核')).toMatchObject({status:'待交接',
    change:{kind:'拆分',approval:'1989-12-31',source:split.source},offices:[{actor:'prior',source:'prior'}]})
  expect(lineageAt(pack,split,divided,'簽發')).toMatchObject({status:'已交接',offices:[
    {seat:north.seat,actor:null,status:'確定空缺'},
    {seat:south.seat,actor:'next',parent:'乙市',source:'next',ruleSource:'schedule',parentSource:'parent'}]})
  expect(digest(JSON.stringify(pack))).toBe(before)
})

test('兩縣合併時保留交接空檔，新席未具名不能沿用前任，代理只限新明授的職掌與期間',()=>{
  const pack=rebuild(fixture())
  const at=(day:string)=>lineageAt(pack,merge,day,'簽發')
  expect(at('1995-01-31')).toMatchObject({status:'待交接',offices:[{actor:null},{actor:'next'}]})
  expect(at(closed)).toMatchObject({status:'交接中',offices:[]})
  expect(at(opened)).toMatchObject({status:'已交接',change:{kind:'合併'},offices:[{seat:joined.seat,status:'姓名待查',actor:null}]})
  expect(at('1995-03-01').offices[0]).toMatchObject({actor:'agent',reason:'代理授權'})
  expect(lineageAt(pack,merge,'1995-03-01','覆核').offices[0].actor).toBeNull()
  expect(at('1995-06-01').offices[0].actor).toBeNull()
  const bad=fixture()
  bad.grants[0].until='1990-01-17'
  expect(()=>rebuild(bad)).toThrow('代理授權無效')
})

test('缺席、缺憑據、撤設日待核與批准記載衝突分別保留，均不能取得部分職權',()=>{
  const data=fixture()
  const conflict=structuredClone(data),missing=structuredClone(data),uncertain=structuredClone(data)
  const event=conflict.events.find(e=>e.id===split.source+'-'+south.place)!
  event.when='1989-12-29'
  missing.events=missing.events.filter(e=>e.id!==event.id)
  delete uncertain.seats.find(s=>s.id===old.seat)!.abolished
  for(const [input,status] of [[conflict,'來源衝突'],[missing,'缺件'],[uncertain,'待核']] as const){
    expect(lineageAt(rebuild(input),split,divided,'簽發')).toMatchObject({status,offices:[]})
  }
  expect(lineageAt(data,{...split,before:[{...old,seat:'missing'}]},divided,'簽發').status).toBe('缺件')
  expect(lineageAt(data,{...split,before:[{...old,seat:joined.seat}]},divided,'簽發').status).toBe('來源衝突')
  expect(lineageAt(data,{...split,source:'unknown'},divided,'簽發').status).toBe('缺件')
  expect(()=>lineageAt(data,merge,'1995-02-29','簽發')).toThrow('日期')
})

test('月末隸屬快照不得倒填，批文佐證須逐地可查，隸屬互斥時不授權',()=>{
  const data=fixture()
  data.events.push({id:'boundary',kind:'區劃快照',place:south.place,when:'1990-01',source:'parent',title:'月末隸屬'})
  const event=data.events.find(e=>e.id===split.source+'-'+south.place)!
  event.source='schedule'
  data.witnesses.push({id:'split-proof',event:event.id,source:split.source})
  const pack=rebuild(data)
  expect(lineageAt(pack,split,divided,'簽發')).toMatchObject({status:'待核',offices:[]})
  expect(lineageAt(pack,split,'1990-01-31','簽發').offices[1]).toMatchObject({actor:'next',parentSource:'parent'})
  data.authorities.push({id:'dispute',place:south.place,start:'1990-01',end:'1991-01',source:'schedule',
    parent:'丙市',note:'相同期間有第二份隸屬紀錄'})
  expect(lineageAt(data,split,'1990-01-31','簽發')).toMatchObject({status:'來源衝突',offices:[]})
  expect(()=>rebuild(data)).toThrow('隸屬重疊')
})

test('分包與整包核對相同。跨區舊批文缺包保留前次查詢，補齊後能就地再查，不需載入無關名冊',async()=>{
  const pack=rebuild(fixture()),files=new Map<string,string>(),requested:string[]=[]
  const {manifest}=release(pack,undefined,(path,text)=>files.set(path,text))
  const json=JSON.stringify(manifest)
  files.set('manifest.json',json)
  vi.stubGlobal('fetch',async(url:string)=>{
    const path=url.split('?')[0].slice('/archive/'.length)
    requested.push(path)
    return files.has(path)?new Response(files.get(path)):new Response(null,{status:404})
  })
  const path=(id:string)=>manifest.partitions!.find(p=>p.id===id)!.path
  const db=await openArchive('/',pack.version,digest(json))
  const first=await db.regionAt(old.place,'1990-01-15')
  const part=path('period-test-north-1985'),body=files.get(part)!
  files.delete(part)
  await expect(db.lineage(split,divided,'簽發')).rejects.toThrow('資料缺漏')
  expect(db.at(old.place,'1990-01-15')).toEqual(first)
  expect(db.at(south.place,divided).status).toBe('未載入')
  files.set(part,body)
  for(const [q,day] of [[split,divided],[merge,'1995-03-01'],[split,'1989-12-30']] as const){
    expect(await db.lineage(q,day,'簽發')).toEqual(lineageAt(pack,q,day,'簽發'))
  }
  expect(requested).not.toContain(path('term-20'))
  expect(requested).not.toContain('data.json')
  expect(await db.complete()).toEqual(pack)
})
