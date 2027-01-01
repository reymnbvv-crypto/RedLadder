import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {estimate,salary} from '../packages/career/family.ts'
import {start} from '../packages/career/game.ts'
import {familyResolve,syncHousehold} from '../packages/career/household.ts'
import type {Game} from '../packages/career/life.ts'
import {dutySeat,regionId,settleCentralPosts,type Hooks} from '../packages/career/officials.ts'
import {servingOffice,type CentralService} from '../packages/career/officials/centralService.ts'
import {resumeOffice,sanctionTick} from '../packages/career/sanctions.ts'
import {checkRetirements,exitTick} from '../packages/career/separation.ts'
import {home,me,personPost,societyStep,town} from '../packages/career/society.ts'
import {isoEnd} from '../packages/career/time.ts'
import {diagnose,vitalityDecision,vitalityTick} from '../packages/career/vitality.ts'

// 僅在交職邊界輸入分職決議。薪給、婚姻、健康、退離和補缺走本局實際程序。
type Mandate=CentralService['terms'][number]
function mandate(person:number,office:Mandate['office'],from:number,to?:number):Mandate{
  return {person,office,year:1979,seat:0,from:isoEnd(from),to:to===undefined?undefined:isoEnd(to),procedure:'受控交接',renewed:false}
}
const central=regionId('central')
let fixture:Game
function opening(){
  fixture??=start({...defaults,year:1979,seed:1979,party:true,married:true,spouseType:'幹部'})
  const g=structuredClone(fixture),w=g.w,p=me(g)
  return {g,w,p,f:home(g),q:w.people[w.spouse!],old:w.seats[p.seat!]}
}
function tick(g:Game){
  checkRetirements(g,g.w.t+1)
  societyStep(g,g.w.t+1,undefined,{evidence:()=>0,departure:()=>exitTick(g),sync:()=>syncHousehold(g)})
}
test('總書記當期到任交還新席，同期讀檔再議軍委職務只通知新決議',()=>{
  const {w,p,old}=opening(),events:string[]=[]
  const h:Hooks={family:()=>0,event:e=>events.push(e.kind),newcomer:()=>{}}
  expect(p.terms.at(-1)!.from).toBe(0)
  w.leadership={terms:[mandate(p.id,'總書記',0)]}
  settleCentralPosts(w,h)
  expect(p.seat).toBeNull()
  expect(dutySeat(w,p)).toBeUndefined()
  expect(old.opening).toMatchObject({since:0,next:1,previous:p.id})
  expect(p.terms.at(-1)!.to).toBe(1)
  const copy=JSON.parse(JSON.stringify(w)) as typeof w
  settleCentralPosts(copy,h)
  copy.leadership!.terms.push(mandate(p.id,'黨軍委主席',0))
  settleCentralPosts(copy,h)
  settleCentralPosts(copy,h)
  expect(events).toEqual(['任免','中央任免','中央任免'])
  expect(copy.pending.filter(id=>id===old.id)).toHaveLength(1)
})
test('地方到齡後分職卸任，年資與薪俸只計一次，最後一職交接才按中央任地核退',()=>{
  const {g,w,p,f}=opening()
  w.leadership={terms:[mandate(p.id,'總書記',1,3),mandate(p.id,'黨軍委主席',1,5)]}
  p.retire=2
  ;(w.departures[2]??=[]).push(p.id)
  g.exit.service=300;g.exit.contribution=150
  tick(g);exitTick(g);syncHousehold(g)
  expect([g.exit.service,g.exit.contribution]).toEqual([301,151])
  expect(f.monthly).toHaveLength(1)
  expect(f.monthly[0][1]).toBe(estimate(p,f,1,central).income)
  tick(g);tick(g)
  expect(personPost(w,p)).toBe('黨軍委主席')
  expect(servingOffice(w,p)).toBe(true)
  expect(p.departure).toBeUndefined()
  expect(p.pension).toBeUndefined()
  tick(g);tick(g);exitTick(g)
  expect(p.departure).toEqual({at:5,reason:'退休'})
  expect(p.pension).toMatchObject({place:central,from:6})
  expect(town(g)).toBe(central)
  expect(g.exit.entries.filter(row=>row.text.includes('原任 黨軍委主席'))).toHaveLength(1)
})
test('幹部配偶與自治家庭改任中央後仍有薪資，身兼數職不重複月結',()=>{
  const {g,w,p,f,q}=opening(),other=g.families[q.id]
  const official=w.people.find(a=>a.id!==p.id&&a.id!==q.id&&a.seat!==null&&a.retire>12)!
  const family=g.families[official.id]
  g.detail.push(official.id)
  w.leadership={terms:[mandate(q.id,'國家主席',1,3),mandate(q.id,'國家軍委主席',1,3),
    mandate(official.id,'國務院總理',1,5)]}
  q.retire=2
  ;(w.departures[2]??=[]).push(q.id)
  tick(g);syncHousehold(g)
  expect(q.seat).toBeNull()
  expect(f.home).toBe(central)
  expect(f.spouse!.job).toContain('國家主席')
  expect(f.spouse!.stage).not.toBe('退休')
  expect(f.spouse!.salary).toBe(salary(q,1,central))
  expect(other.monthly).toHaveLength(1)
  expect(other.monthly[0][1]).toBe(f.spouse!.salary)
  expect(family.monthly).toHaveLength(1)
  expect(family.monthly[0][1]).toBe(estimate(official,family,1,central).income)
  tick(g);tick(g)
  expect(f.spouse!.stage).toBe('退休')
  expect(f.spouse!.salary).toBe(Math.round(salary(q,3,central)*.65))
})
test('中央履職中舊案復職不能再佔普通席，病歷延續至卸任待職',()=>{
  const {g,w,p,old}=opening()
  w.leadership={terms:[mandate(p.id,'總書記',1,2)]}
  tick(g)
  p.awaitingPost={source:'原案',from:0,former:old.id,grade:p.grade,restored:true}
  w.reassignments=[p.id]
  expect(resumeOffice(g,p.id,old.id)).toBe(false)
  sanctionTick(g)
  expect(p.awaitingPost).toBeUndefined()
  expect(p.seat).toBeNull()
  diagnose(g,p.id,{condition:'呼吸道感染',severity:65})
  expect(vitalityDecision(g)?.facts.find(a=>a.key==='situation')?.value).toBe('任職期間')
  tick(g)
  expect(p.vital?.episode?.condition).toBe('呼吸道感染')
  expect(p.awaitingPost).toMatchObject({from:2,rotation:true,former:old.id})
  expect(servingOffice(w,p)).toBe(false)
  expect(old.person).not.toBe(p.id)
})
test('分戶後的中央幹部保留本人生活費，未在委員名冊仍接受健康追蹤',()=>{
  const {g,w,q}=opening(),other=g.families[q.id]
  familyResolve(g,'divorce-keep')
  w.leadership={terms:[mandate(q.id,'國家副主席',1,8)]}
  g.detail=g.detail.filter(id=>id!==q.id)
  g.circle=g.circle.filter(row=>row.id!==q.id)
  tick(g);tick(g);tick(g)
  expect(other.monthly.at(-1)?.[1]).toBe(salary(q,3,central))
  expect(other.monthly.at(-1)?.[2]).toBeGreaterThan(0)
  tick(g);tick(g);tick(g)
  vitalityTick(g)
  expect(q.vital?.through).toBe(30)
})
