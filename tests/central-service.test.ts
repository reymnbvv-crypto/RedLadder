import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {checkRetirements} from '../packages/career/separation.ts'
import {sanctionTick} from '../packages/career/sanctions.ts'
import {death} from '../packages/career/mortality.ts'
import {record,unit} from '../packages/career/events.ts'
import {boss,dutySeat,holder,index,isCentral,regionId,staffStep,type Hooks} from '../packages/career/officials.ts'
import {centralDuties,hasCentralPost,servingOffice,type CentralService} from '../packages/career/officials/centralService.ts'
import {answerCongress,centralOffice,congressStep,currentPrincipals} from '../packages/career/officials/congress.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {home,me,personPost,town} from '../packages/career/society.ts'
import {display} from '../packages/career/view.ts'
import {civilDay,isoEnd,periodOf} from '../packages/career/time.ts'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'

const archive=release(rebuild(approved()))
const h:Hooks={family:()=>0,event:()=>{},newcomer:()=>{}}
// 隔離驗證任期交接。任免決議作為 1D.7 同格式的已決輸入，不執行或代表普通登頂選舉。
function mandate(person:number,office:CentralService['terms'][number]['office'],from:number,to:number){
  return {person,office,year:2017,seat:0,from:isoEnd(from),to:isoEnd(to),procedure:'受控交接決議',renewed:false}
}
test('地方主官兼任中央委員，中央專職到期前不移交，分職卸任不回填原席',()=>{
  const at=periodOf(civilDay('2017-10-24')),w=initialize(27,at,undefined,true)
  const seat=index(w).byPlaceGrade[regionId('ah')][8].find(s=>s.chief&&s.party)!
  const p=w.people[seat.person!],id=p.id
  w.player=id
  p.central=[{role:'中央委員',term:19,route:'當選',from:at,fromDay:civilDay('2017-10-24')}]
  w.roster={term:19,at,principals:[id],full:1,reserves:[],alternate:0,vacancies:0}
  w.leadership={terms:[mandate(id,'政治局委員',at,at+8),mandate(id,'黨軍委主席',at+1,at+5),mandate(id,'國家主席',at+2,at+4)]}
  expect(hasCentralPost(w,p)).toBe(false)
  expect(currentPrincipals(w)).toContain(id)
  staffStep(w,at+1,h)
  expect(holder(w,seat,false)).toBe(p)
  expect(centralDuties(w,p)).toBe('黨軍委主席')
  expect(p.terms.at(-1)!.to).toBeUndefined()
  staffStep(w,at+2,h)
  expect(p.seat).toBeNull()
  expect(seat.opening).toMatchObject({since:at+2,previous:id})
  expect(p.terms.at(-1)?.to).toBe(at+2)
  expect(centralDuties(w,p)).toBe('黨軍委主席、國家主席')
  expect(dutySeat(w,p)).toBeUndefined()
  expect(boss(w,p.id)).toBeUndefined()
  expect(p.departure).toBeUndefined()
  expect(currentPrincipals(w)).toContain(id)
  const copy=JSON.parse(JSON.stringify(w)) as typeof w
  for(const world of [w,copy]){
    const q=world.people[id]
    staffStep(world,at+3,h)
    staffStep(world,at+4,h)
    expect(centralDuties(world,q)).toBe('黨軍委主席')
    expect(servingOffice(world,q)).toBe(true)
    expect(personPost(world,q)).toBe('黨軍委主席')
    q.restrictions=[{scope:'黨權',from:world.t,source:'暫停'}]
    expect(servingOffice(world,q)).toBe(false)
    delete q.restrictions
    staffStep(world,at+5,h)
    expect(q.awaitingPost).toMatchObject({former:seat.id,from:at+5})
    expect(centralOffice(q,world.t)?.role).toBe('中央委員')
    expect(servingOffice(world,q)).toBe(false)
    expect(world.seats[seat.id].person).not.toBe(q.id)
  }
  expect(w.pending).toEqual(copy.pending)
})
test('地方到齡先交職，仍有中央實職可再受當屆考察，最後一職結束才退休',()=>{
  const at=periodOf(civilDay('2022-10-22')),w=initialize(31,at-10,undefined,true)
  const s=index(w).byPlaceGrade[regionId('ah')][8].find(x=>x.chief&&x.party)!
  const p=w.people[s.person!]
  w.player=p.id
  Object.assign(p,{retire:at-9,skill:97,merit:99,trust:99,integrity:98})
  w.leadership={terms:[mandate(p.id,'國家軍委主席',at-10,at+3)]}
  staffStep(w,at-9,h)
  expect(p.seat).toBeNull()
  expect(p.departure).toBeUndefined()
  expect(servingOffice(w,p)).toBe(true)
  w.t=at-8
  congressStep(w,h)
  expect(w.congress!.field.filter(a=>a.id===p.id)).toHaveLength(1)
  answerCongress(w,'congress-consent',[])
  w.t=at-4
  congressStep(w,{...h,support:(id,seat)=>{
    if(w.seats[seat]?.person!==id)throw Error('不得按已交回的職務採計支持')
    return 0
  }})
  expect(w.congress!.field.filter(a=>a.id===p.id)).toHaveLength(1)
  w.t=at
  congressStep(w,h)
  expect(currentPrincipals(w)).toContain(p.id)
  w.t=at+2
  const retired=w.totals.retired
  w.departures[at+3]=[]
  const copy=structuredClone(w),q=copy.people[p.id]
  q.custody={kind:'在押',from:at+2,until:at+4,source:'強制措施'}
  const g={w:copy,cases:{byPerson:{}}} as unknown as Game
  checkRetirements(g,at+3)
  staffStep(copy,at+3,h)
  sanctionTick(g)
  expect(q.retirementHeld).toBe(at-9)
  expect(q.departure?.reason).toBe('卸任')
  expect(copy.totals.retired).toBe(retired)
  checkRetirements(g,at+4)
  staffStep(copy,at+4,h)
  sanctionTick(g)
  expect(q.departure).toEqual({at:at+4,reason:'退休'})
  expect(copy.totals.retired).toBe(retired+1)
  staffStep(w,at+3,h)
  expect(p.departure).toEqual({at:at+3,reason:'退休'})
  expect(w.totals.retired).toBe(retired+1)
  expect(servingOffice(w,p)).toBe(false)
})
test('普通回合交接後仍顯示中央履職，保留家庭，不得再按地方職權排日程',()=>{
  const g=start({...defaults,party:true}),w=g.w,p=me(g),family=home(g),s=w.seats[p.seat!]
  w.leadership={terms:[mandate(p.id,'國務院總理',1,8)]}
  expect(display(g,archive).bio.some(x=>x.label==='國務院總理')).toBe(false)
  step(g,{type:'advance',ticks:3})
  expect(w.t).toBe(1)
  expect(p.seat).toBeNull()
  expect(isCentral(town(g))).toBe(true)
  expect(s.opening?.previous).toBe(p.id)
  const v=display(g,archive)
  expect(v.active).toBe(true)
  expect(v.centralOnly).toBe(true)
  expect(v.me.post).toContain('國務院總理')
  expect(v.briefing).toContain('中央履職')
  expect(v.exit.options).toEqual([])
  expect(v.me.place).toContain('中央')
  expect(home(g)).toBe(family)
  expect(()=>step(g,{type:'plan',focus:'實地調研',schedule:[]})).toThrow()
  const copy=JSON.parse(JSON.stringify(g))
  expect(display(copy,archive).me).toEqual(v.me)
  expect(copy.w.leadership).toEqual(w.leadership)
  record(g,{id:'證明',at:w.t,kind:'診療',text:'突發重症。',actors:[unit('醫療機構')]})
  death(g,p.id,'病故','證明',civilDay(isoEnd(w.t)))
  expect(w.leadership.terms[0]).toMatchObject({to:isoEnd(w.t),reason:'身故'})
  expect(servingOffice(w,p)).toBe(false)
  expect(display(g,archive).bio.find(x=>x.label==='國務院總理')?.value).not.toContain('現任')
})
