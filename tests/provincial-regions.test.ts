import {expect,test} from 'vitest'
import config from '../data/scenarios/officials.json' with {type:'json'}
import topics from '../data/scenarios/policy.json' with {type:'json'}
import {activeRegions,isCentral,regionActive,regionalEffect,regionalProfile,regionId} from '../packages/career/officials/regions.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {advanceWorks,launch,localTeam} from '../packages/career/works.ts'

const at=(year:number)=>(year-1979)*24
const sectors=[...config.fields,...config.smallFields]
const hazards=['洪澇','乾旱','風災','山災','冰雪']

test('省、地、縣都用當期取材，長局的地區條件與政策修正有界',()=>{
  for(const y of [1979,1991,2002,2020,2080]){
    const t=at(y)
    const active=activeRegions({national:true,t}).filter(r=>!isCentral(r.id))
    expect(active.filter(r=>r.level==='province')).toHaveLength(y<1988?29:y<1997?30:31)
    for(const {id} of active){
      const p=regionalProfile(id,t)
      expect(hazards).toContain(p.hazard)
      expect(sectors).toContain(p.field)
      expect(p.industry.trim()).toBeTruthy()
      expect([p.transport,p.urban,p.fiscal].every(n=>Number.isInteger(n)&&n>=0&&n<=100)).toBe(true)
      expect(Number.isInteger(p.flow)&&Math.abs(p.flow)<=10).toBe(true)
      const effects=[...sectors,'組織'].map(field=>regionalEffect(id,t,field))
      expect(effects.every(n=>Number.isInteger(n)&&Math.abs(n)<=3)).toBe(true)
    }
  }
})

test.each([['hi','hi-haikou','1988-04-01'],['cq','cq-yuzhong','1997-06-01']])(
  '建制啟用前不代入 %s 的條件及政策成效',(area,city,date)=>{
    const t=periodOf(civilDay(date))
    for(const name of [area,city]){
      const id=regionId(name)
      expect(regionActive(id,t-1)).toBe(false)
      expect(()=>regionalProfile(id,t-1)).toThrow('查無當期地方條件')
      expect(regionalEffect(id,t-1,'交通')).toBe(0)
      expect(regionalProfile(id,t).industry).toBeTruthy()
    }
  })

test('中央不當作地方，同一省內山縣與海縣的水利、交通和風險也不同',()=>{
  const mountain=regionId('fj-pingnan'),coast=regionId('fj-xiapu')
  expect(()=>regionalProfile(regionId('central'),0)).toThrow('查無當期地方條件')
  expect(regionalEffect(regionId('central'),0,'水利')).toBe(0)
  expect(regionalEffect(coast,0,'待核')).toBe(0)
  expect(regionalProfile(mountain,0).hazard).toBe('山災')
  expect(regionalProfile(coast,0).hazard).toBe('風災')
  expect(regionalProfile(mountain,0).transport).toBeLessThan(regionalProfile(coast,0).transport)
  expect(regionalEffect(mountain,0,'水利')).toBeLessThan(regionalEffect(coast,0,'水利'))
})

test('產業重心及流動人口跨期轉變，先查後期不會改寫舊年的判斷',()=>{
  const gd=regionId('gd'),ln=regionId('ln')
  const first=regionalProfile(gd,0),now=regionalProfile(gd,at(2020))
  expect(now.industry).not.toEqual(first.industry)
  expect(now.urban).toBeGreaterThan(first.urban)
  expect(now.flow).toBeGreaterThan(first.flow)
  expect(regionalProfile(ln,at(2020)).flow).toBeLessThan(0)
  expect(regionalEffect(gd,at(2020),'工業')).toBeGreaterThan(regionalEffect(gd,0,'工業'))
  expect(regionalProfile(gd,0)).toEqual(first)
})

// 對照同一項鄉鎮企業工程的實測結果，保留自治班子真實提案、公議與執行者。
function project(s:Society,name:string,quality=50){
  const place=regionId(name),topic=topics.findIndex(t=>t.id==='township')
  const author=localTeam(s,place).find(p=>p.grade>=2)!
  const work=launch(s,place,topic,author,2,undefined,true)
  Object.assign(work,{fault:false,progress:90,quality})
  const q=s.locals[place]
  Object.assign(q,{economy:50,service:50,budget:50,debt:0})
  return {work,q,author}
}

test('全國自治工程依驗收當期與本局建設結算，地方收益不顛倒驗收或另發功勞',()=>{
  const s=newSociety(3510,undefined,true)
  const east=project(s,'sh'),west=project(s,'gz'),cross=project(s,'nm-baotou'),failed=project(s,'js',-25)
  const strong=project(s,'gd'),weak=project(s,'gd-zhaoqing')
  Object.assign(strong.q,{service:70,budget:70})
  Object.assign(weak.q,{service:30,budget:5,debt:20})
  const t=s.w.t=cross.work.end
  expect(regionalEffect(cross.work.place,0,'工業')).not.toEqual(regionalEffect(cross.work.place,t,'工業'))
  expect(regionalEffect(strong.work.place,t,'工業')).toEqual(regionalEffect(weak.work.place,t,'工業'))
  advanceWorks(s,true)
  for(const {work,q,author} of [east,west,cross]){
    expect(work.pass).toBe(true)
    expect(q.economy).toBe(54+regionalEffect(work.place,t,'工業'))
    expect(author.results?.filter(r=>r[0]===t&&r[1]==='工業')).toHaveLength(1)
  }
  expect(east.q.economy).toBeGreaterThan(west.q.economy)
  expect(strong.q.economy).toBeGreaterThan(weak.q.economy)
  expect(failed.work.pass).toBe(false)
  expect(failed.q.economy).toBe(47)
  const past=east.q.economy
  s.w.t+=6;advanceWorks(s,true)
  expect(east.q.economy).toBe(past+Math.round((46-past)*.14))
},30000)

test('皖閩試玩不套用全國工程收益',()=>{
  const s=newSociety(3510),{work,q}=project(s,'ah-dingyuan')
  s.w.t=work.end
  expect(regionalEffect(work.place,s.w.t,'工業')).not.toBe(0)
  advanceWorks(s,true)
  expect(work.pass).toBe(true)
  expect(q.economy).toBe(54)
},30000)
