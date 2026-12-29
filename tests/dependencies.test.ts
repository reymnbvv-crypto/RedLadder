import {expect,test} from 'vitest'
import declared from '../data/scenarios/dependencies.json' with {type:'json'}
import officers from '../data/scenarios/officials.json' with {type:'json'}
import {approved,rebuild} from '../tools/history/library.ts'
import {coverage,loadEra,release} from '../tools/history/release.ts'
import {districtName,local,parentOf,places,provincial,regions} from '../packages/career/officials/regions.ts'

const pack=rebuild(approved())
const era=loadEra()
const all=['spring','south']

test('缺共同後段則兩局受影響，缺年初前史僅限制宣告依賴的開局',()=>{
  for(const [part,expected] of [[declared.shared,all],[declared.byOrigin.spring,['spring']]] as const){
    for(const id of part.bulletins){
      const partial={...era,bulletins:era.bulletins.filter(n=>n.id!==id)}
      expect(coverage(pack,partial).blocked).toEqual(expected)
    }
    for(const when of part.observations){
      const county={...era.county,observations:era.county.observations.filter(o=>o.when!==when)}
      expect(coverage(pack,{...era,county}).blocked).toEqual(expected)
    }
  }
  const wrong={...era.county,district:'其他地區'}
  expect(coverage(pack,{...era,county:wrong}).blocked).toEqual(all)
  const south={...declared.byOrigin.south,bulletins:['news-1991-08-01-10']}
  const missing={...declared,byOrigin:{...declared.byOrigin,south}}
  expect(coverage(pack,era,missing).blocked).toEqual(['south'])
  expect(()=>coverage(pack,era,{...declared,byOrigin:{spring:declared.byOrigin.spring}})).toThrow()
})

test('同日另一則報導、同編號不同席位及無任職者的經歷均不能補足依賴',()=>{
  const key=declared.shared.bulletins[0]
  const changed={...era,bulletins:era.bulletins.map(n=>n.id===key?{...n,id:n.id+'-other'}:n)}
  expect(()=>release(pack,changed)).toThrow(/spring、south/)
  const required=declared.shared.careers[0]
  const noSeat={...pack,seats:pack.seats.filter(s=>s.id!==required.seat)}
  const noPerson={...pack,people:pack.people.filter(p=>p.id!==required.person)}
  const redirected={...pack,careers:pack.careers.map(c=>c.id===required.id?{...c,seat:declared.shared.careers[1].seat}:c)}
  for(const partial of [noSeat,noPerson,redirected])expect(coverage(partial,era).blocked).toEqual(all)
  const alternative=structuredClone(declared)
  alternative.shared.careers.shift()
  expect(coverage(redirected,era,alternative).blocked).toEqual([])
})

test('同一地點編號只計一次，重名異地分列，編號衝突阻擋發行',()=>{
  const {id,name}=declared.county
  const add=(key:string,label:string)=>coverage({...pack,places:[...pack.places,{id:key,name:label,lon:117.5,lat:32.8}]},era)
  const original=coverage(pack,era)
  expect(add(id,name)).toEqual(original)
  expect(add(id+'-unrelated',name).places).toBeGreaterThan(original.places)
  expect(add(id,'其他縣').blocked).toEqual(all)
  expect(release(pack).manifest.coverage.blocked).toEqual([])
})

test('兩省試點的縣、地市、省各自可回溯。地市改名沿用同一機關並保留舊稱',()=>{
  const seen=new Set<string>()
  for(const d of officers.districts){
    for(const county of d.counties){
      const path=[d.province,d.city,county].join('/')
      expect(seen.has(path)).toBe(false)
      seen.add(path)
      const matches=places.filter(r=>r.province===d.province&&r.city===d.city&&r.county===county)
      expect(matches).toHaveLength(1)
      const place=matches[0].id
      const city=parentOf(place)
      const province=parentOf(city)
      expect(local(place)).toBe(true)
      expect(local(city)||provincial(city)).toBe(false)
      expect(provincial(province)).toBe(true)
      expect(regions[province].province).toBe(d.province)
      expect(regions[city].city).toBe(d.city)
      const change=(d.change-1979)*24
      for(const id of [place,city]){
        expect(districtName(id,change-1)).toBe(d.old)
        expect(districtName(id,change)).toBe(d.city)
      }
    }
  }
  expect(seen.size).toBe(places.length)
  const town=places.find(p=>p.county===era.county.name&&p.province===era.county.province)!
  for(const o of era.county.observations){
    const t=(Number(o.when.slice(0,4))-1979)*24+(Number(o.when.slice(5,7))-1)*2
    expect(districtName(town.id,t)).toBe(era.county.district)
  }
})
