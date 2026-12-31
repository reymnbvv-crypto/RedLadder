import {afterEach,expect,test,vi} from 'vitest'
import data from '../data/scenarios/officials.json' with {type:'json'}
import type {OfficeWorld} from '../packages/career/officials/model.ts'

// 每組測例在模組載入前替換獨立的劇本副本，連同地區、席位、家計及任免索引一起重建。
type District=Omit<typeof data.districts[number],'countyKeys'>&{countyKeys:Record<string,string|undefined>}
function scenario(extra=0){
  const districts:District[]=structuredClone(data.districts)
  const last=districts.at(-1)!
  for(let i=0;i<extra;i++){
    const name='試驗'+i+'縣'
    last.counties.push(name)
    last.countyKeys[name]='test-'+i
  }
  return {...data,districts}
}
async function load(config=scenario()){
  vi.resetModules()
  vi.doMock('../data/scenarios/officials.json',()=>({default:config}))
  return import('../packages/career/officials.ts')
}
afterEach(()=>{
  vi.doUnmock('../data/scenarios/officials.json')
  vi.resetModules()
})

test('第十九縣按縣級薪資與生活費結算，地市與省直仍加成一成二',async()=>{
  const {regionId,local,provincial,parentOf,placeName}=await load(scenario(1))
  const {household,estimate,salary,settle}=await import('../packages/career/family.ts')
  const county=regionId('test-0'),city=parentOf(county),province=parentOf(city)
  expect(county).toBe(18)
  expect(local(county)).toBe(true)
  expect(provincial(province)).toBe(true)
  expect(placeName(county,0)).toBe('福建省南平地區試驗0縣')
  const p={id:7,birth:-20*24,entered:0,grade:0}
  for(const place of [0,county,city,province]){
    const f=household(p,place,0,71),before=f.cash
    const [pay,costs]=place===0||place===county?[4000,2400]:[4480,2688]
    expect(salary(p,1,place)).toBe(pay)
    expect(estimate(p,f,1,place)).toMatchObject({pay,costs})
    settle(p,f,1,place,71,true)
    expect(f.cash).toBe(before+pay-costs-240)
  }
})

test('擴區、調序、地市更名仍可用原識別碼找到同地、同席，史料席不生成',async()=>{
  const original=await load(),seats=original.buildPosts()
  const config=scenario(7)
  config.districts.reverse()
  const d=config.districts.at(-1)!
  d.counties.reverse()
  d.city='改稱市'
  const changed=await load(config),posts=changed.buildPosts()
  const keys=new Set(posts.map(s=>s.key))
  expect(posts.every(s=>s.key)).toBe(true)
  expect(keys.size).toBe(posts.length)
  expect(seats.every(s=>keys.has(s.key))).toBe(true)
  for(const r of original.regions){
    const next=changed.regionId(original.regionKey(r.id))
    expect(changed.regions[next]).toMatchObject({key:r.key,level:r.level,parentKey:r.parentKey})
  }
  const town=changed.regionId('ah-fengyang'),city=changed.parentOf(town)
  expect(town).not.toBe(0)
  expect(changed.districtName(town,335)).toBe('滁縣地區')
  expect(changed.districtName(town,336)).toBe('改稱市')
  expect(changed.regionalReforms(336)).toMatchObject([{place:city}])
  expect(posts.some(s=>s.chief&&s.party&&s.place===changed.regionId('nd'))).toBe(false)
  expect(()=>changed.regionId('unknown')).toThrow('地區識別碼')
  expect(()=>changed.regionKey(-1)).toThrow('地區編號')
})

test('缺漏、重複的地區識別碼不得建立錯置索引',async()=>{
  const config=scenario(1)
  config.districts.at(-1)!.countyKeys['試驗0縣']='ah-fengyang'
  await expect(load(config)).rejects.toThrow('地區識別碼')
  delete config.districts.at(-1)!.countyKeys['試驗0縣']
  await expect(load(config)).rejects.toThrow('地區識別碼')
})

test('跨省同名地市各有隸屬與沿革，以地區鍵保留書記席不影響另一地',async()=>{
  const config=scenario()
  config.districts[5].city=config.districts[0].city
  const {regionId,province,parentOf,districtName,buildPosts}=await load(config)
  const a=regionId('ah-fengyang'),b=regionId('fj-pucheng')
  expect(province[a]).not.toBe(province[b])
  expect(parentOf(a)).not.toBe(parentOf(b))
  expect(districtName(a,0)).toBe('滁縣地區')
  expect(districtName(b,0)).toBe('南平地區')
  const reserved=buildPosts(['ah-chuzhou'])
  const hasChief=(place:number)=>reserved.some(s=>s.place===place&&s.party&&s.chief)
  expect(hasChief(parentOf(a))).toBe(false)
  expect(hasChief(parentOf(b))).toBe(true)
})

// 隔離少數席位，確保只有指定人選能接任，其他地區的人員不會掩蓋跨省迴避錯誤。
async function fixture(count:number){
  const api=await load(scenario(count-26))
  const {enroll}=await import('../packages/career/officials/generation.ts')
  const t=(2019-1979)*24
  const w:OfficeWorld={seed:914,t,seats:[],people:[],player:null,offer:null,nextOffer:0,departures:{},pending:[],
    totals:{hired:0,retired:0,promoted:0,moved:0,crossed:0,exchanges:0,vacancies:[],maxActing:0,gaps:0},
    supply:{demand:0,matched:0,qualified:0,gaps:[]},shortage:{}}
  const posts=api.buildPosts()
  function seat(place:number,grade:number){
    const source=posts.find(s=>s.place===place&&s.grade===grade&&!s.party&&s.field==='綜合')!
    const s={...source,id:w.seats.length}
    w.seats.push(s)
    return s
  }
  function officer(place:number,grade:number){
    const home=api.local(place)?place:api.places.find(r=>api.province[r.id]===api.province[place])!.id
    const p=enroll(w,t-144,seat(place,grade),false,{name:'試員'+w.people.length,birth:t-34*24,home,
      sex:'男',education:'大學',party:true,skill:90,trust:90})
    p.goal='跨省歷練'
    p.ambition=100
    p.training=12
    return p
  }
  expect(api.baseRegions).toHaveLength(count)
  return {w,t,api,seat,officer}
}

test.each([32,33,65])('%i 個地區可分辨省界、預測連鎖缺額並完成跨省交接',async count=>{
  const {w,t,api,officer}=await fixture(count)
  const target=api.regionId('fj')
  expect(target).toBe(count-1)
  const outgoing=officer(target,2),next=officer(0,1),junior=officer(0,0)
  const old=w.seats[next.seat!],vacant=api.leave(w,outgoing)
  const saved=structuredClone(w)
  expect(api.gradeForecast(w,t,()=>45)).toEqual({demand:1,qualified:0,matched:0,gaps:[{place:target,grade:2,count:1}]})
  expect(api.gradeForecast(w,t,()=>44)).toEqual({demand:2,qualified:2,matched:2,gaps:[]})
  expect(w).toEqual(saved)
  const hooks={family:()=>44,event:()=>{},newcomer:()=>{}}
  while(w.t<t+48&&old.person!==junior.id)api.staffStep(w,w.t+1,hooks)
  expect(vacant.person).toBe(next.id)
  expect(next.terms.at(-1)?.predecessor).toBe(outgoing.id)
  expect(old.person).toBe(junior.id)
  expect(w.totals.crossed).toBe(1)
  while(saved.t<w.t)api.staffStep(saved,saved.t+1,hooks)
  expect(w).toEqual(saved)
})

test('第 0 與第 32 號縣互不混淆，跨省返鄉也要查配偶職務及成長地迴避',async()=>{
  const {w,t,api,seat,officer}=await fixture(65)
  const p=officer(0,1),target=seat(32,2)
  expect(api.province[0]).not.toBe(api.province[32])
  expect(api.gradeForecast(w,t,()=>80).matched).toBe(0)
  p.home=32
  expect(api.gradeForecast(w,t,()=>80).matched).toBe(1)
  w.player=p.id
  w.spouse=officer(32,0).id
  expect(api.eligibility(w,p.id,target.id,t)).toContain('配偶')
  expect(api.gradeForecast(w,t).matched).toBe(0)

  const other=await fixture(65)
  const deputy=other.officer(0,3),chief=other.seat(32,4)
  other.officer(other.api.regionId('fj'),4)
  deputy.tours.push({kind:'掛職',from:t-36,until:t-12,seat:chief.id,place:32})
  deputy.home=32
  expect(other.api.eligibility(other.w,deputy.id,chief.id,t)).toBe('成長地迴避')
  expect(other.api.gradeForecast(other.w,t)).toMatchObject({qualified:0,matched:0})
  deputy.home=0
  expect(other.api.gradeForecast(other.w,t).matched).toBe(1)
})

test('跨省人選須留給外省，增廣後同省人選只補本省，兩席各得一人',async()=>{
  const {w,t,api,seat,officer}=await fixture(65)
  const cross=officer(1,0)
  officer(2,0)
  seat(0,1)
  seat(32,1)
  expect(api.gradeForecast(w,t,()=>45).gaps).toEqual([{place:32,grade:1,count:1}])
  expect(api.gradeForecast(w,t,id=>id===cross.id?44:45)).toEqual({demand:2,qualified:2,matched:2,gaps:[]})
})

test('正式保留席從核定寧德地區鍵進場，不封住另一省同名地市或容許未核映射',async()=>{
  const config=scenario(),city=config.districts.find(d=>d.key==='nd')!
  const other=config.districts.find(d=>d.provinceKey!==city.provinceKey)!
  other.city=city.city
  const {regionId,buildPosts}=await load(config)
  const {protection}=await import('../packages/career/history.ts')
  const {release}=await import('../tools/history/release.ts')
  const {approved,rebuild}=await import('../tools/history/library.ts')
  const bundle=release(rebuild(approved()))
  for(const year of [1979,1991] as const){
    const reserved=protection(bundle,year)
    expect(reserved).toEqual([city.key])
    const posts=buildPosts(reserved)
    const hasChief=(key:string)=>posts.some(s=>s.place===regionId(key)&&s.party&&s.chief)
    expect(hasChief(city.key)).toBe(false)
    expect(hasChief(other.key)).toBe(true)
  }
  expect(()=>buildPosts([city.city])).toThrow('識別碼')
  expect(()=>buildPosts([city.provinceKey])).toThrow('地市')
  const wrong=structuredClone(bundle)
  wrong.archive.seats.find(s=>s.id==='nd-s')!.place=other.key
  expect(()=>protection(wrong,1991)).toThrow()
},30000)
