import {expect,test} from 'vitest'
import topics from '../data/scenarios/policy.json' with {type:'json'}
import waterLinks from '../data/scenarios/waterLinks.json' with {type:'json'}
import {newBook} from '../packages/career/events.ts'
import {newFinance} from '../packages/career/finance.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {baseRegions,isCentral,placeName,regionId,regions} from '../packages/career/officials/regions.ts'
import type {Society} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {launch,localTeam,mitigate} from '../packages/career/works.ts'
import {monitorSite,retainService,siteTest} from '../packages/career/workRisk.ts'

test('模擬水系按地區識別碼配對，只收不同的同級地方，不重複列入反向配對',()=>{
  const seen=new Set<string>()
  for(const {a,b,basin} of waterLinks.links){
    const from=regionId(a),to=regionId(b),key=[a,b].sort().join('/')
    expect(basin.trim()).not.toBe('')
    expect(from).not.toBe(to)
    expect(isCentral(from)||isCentral(to)).toBe(false)
    expect(regions[from].level).toBe(regions[to].level)
    expect(seen.has(key)).toBe(false)
    seen.add(key)
  }
})

// 受控工程對照。只固定施工進度、缺陷與維護決定，沿用當地班子、合約、簽收和損害核算。
const at=periodOf(civilDay('2020-09-01'))
function incident(key:string,when=at,progress=100,national=true){
  const place=regionId(key),w=initialize(25,when-54,undefined,national)
  const locals=(national?regions:baseRegions).map(()=>({
    budget:54,service:54,support:54,safety:54,stability:54,debt:30,economy:54,work:54
  }))
  const s={w,locals,works:[],book:newBook(),finance:newFinance(),contacts:[],circle:[],detail:[]} as unknown as Society
  const team=localTeam(s,place)
  for(const p of team)p.retire=when+48
  const v=launch(s,place,topics.findIndex(q=>q.id==='water'),team.find(p=>p.grade>=2)!,2)
  const c=v.contract!
  w.t+=12
  v.warned=w.t
  v.fault=true
  mitigate(s,v,'照舊',v.manager)
  w.t=v.done=v.end
  v.quality=-70
  v.progress=progress
  siteTest(s,v)
  expect(c.opening).toBeDefined()
  w.t+=6
  w.player=v.manager
  monitorSite(s,v)
  retainService(s,v,'維持運轉')
  const before=structuredClone(locals)
  w.t+=6
  expect(w.t).toBe(when)
  monitorSite(s,v)
  const damage=c.damage!,facts=s.book.facts,notice=facts[damage.reaction]
  const report=facts[v.inspection!]
  expect(notice.conduct?.affected).toBe(damage.families)
  expect(notice.conduct?.impact).toBe(report.conduct?.impact)
  expect(report.conduct?.chain?.damage).toBe(damage.source)
  expect(facts[damage.source].conduct?.loss).toBe(damage.loss)
  return {s,v,c,place,damage,notice,report,before}
}

test('省級事故只計同一份損失及受災戶，兩省各受一次影響，不再往下加計地市、縣',()=>{
  const {s,v,c,place,damage,notice,report,before}=incident('fj')
  const other=damage.other!
  expect(['gd','zj']).toContain(regions[other].key)
  expect(notice.text).toContain('模擬連通')
  expect(notice.text).toContain(placeName(other,s.w.t))
  expect(report.conduct).toMatchObject({impact:'跨地區',harm:'特別重大'})
  expect(damage.loss).toBe(damage.units*c.unitCost)
  expect(damage.families).toBe(damage.units*340)
  const replay=JSON.parse(JSON.stringify(s)) as Society
  monitorSite(replay,replay.works[v.id])
  expect(replay.locals).toEqual(s.locals)
  expect(Object.values(replay.book.facts).filter(f=>f.kind==='現場損失清冊')).toHaveLength(1)
  for(const [id,local] of s.locals.entries()){
    if(id!==place&&id!==other)expect(local).toEqual(before[id])
    else{
      expect(local.support).toBe(before[id].support-14)
      expect(local.stability).toBe(before[id].stability-14)
      expect(local.service).toBe(before[id].service-14)
    }
  }
})

test.each(['xj-urumqi','sn-yanchang','hi'])('沒有合適連通地區時，%s 仍保留原有特別重大事故和當地責任',key=>{
  const {s,place,damage,notice,report,before}=incident(key)
  expect(damage.other).toBeUndefined()
  expect(damage.families).toBeGreaterThanOrEqual(3000)
  expect(report.conduct).toMatchObject({harm:'特別重大',grave:true,impact:'當地',loss:damage.loss})
  expect(notice.text).not.toContain('波及')
  expect(s.locals.filter((q,i)=>q.support!==before[i].support)).toEqual([s.locals[place]])
})

test('同一條嘉陵江模擬連通按事故當期生效，重慶直轄以前不以四川省替代渝中區',()=>{
  const start=periodOf(civilDay('1997-06-01'))
  const before=incident('sc-nanchong',start-1),after=incident('sc-nanchong',start)
  expect(before.damage.other).toBeUndefined()
  expect(before.report.conduct?.impact).toBe('當地')
  expect(after.damage.other).toBe(regionId('cq-yuzhong'))
  expect(after.notice.text).toContain('嘉陵江')
  expect(after.report.conduct?.impact).toBe('跨地區')
})

test('試點只取局內代表地區，承包件數相同仍以實際損壞構件核算波及範圍',()=>{
  const small=incident('ah-laian',at,20,false)
  const large=incident('ah-laian',at,22,false)
  expect(small.c.units).toBe(large.c.units)
  expect(small.damage.families).toBe(1700)
  expect(small.damage.other).toBeUndefined()
  expect(large.damage.families).toBe(2040)
  expect(large.damage.other).toBe(regionId('ah-dingyuan'))
  expect(large.report.conduct).toMatchObject({impact:'跨地區',harm:'重大'})
  expect(incident('nd',at,100,false).damage.other).toBe(regionId('fj-nanping'))
})
