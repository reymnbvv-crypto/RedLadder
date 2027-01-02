import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {planning} from '../packages/career/assignments.ts'
import {start,step,visiting} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {network,routineContact,visibleNetwork} from '../packages/career/network.ts'
import {boss} from '../packages/career/officials.ts'
import {me,updateCircle} from '../packages/career/society.ts'
import {previewSchedule} from '../packages/career/timetable.ts'

let initial:Game
beforeAll(()=>{initial=start(defaults)},60000)
const fresh=()=>structuredClone(initial)
const lead=(g:Game)=>boss(g.w,me(g).id)!
const arrange=(g:Game)=>step(g,{type:'plan',focus:'經營人脈',schedule:['經營人脈','經營人脈','經營人脈']})

test('三個人脈時段分別接洽，上級請益與同僚合作各入一次往來簿，精力只按日程扣',()=>{
  const g=fresh(),chief=lead(g),p=me(g)
  chief.goal='培養後進'
  g.circle.find(c=>c.id===chief.id)!.respect=80
  arrange(g)
  const forecast=previewSchedule(planning(g),g.schedule)
  step(g,{type:'advance',ticks:1})
  const receipts=g.log.filter(x=>x.kind==='人際委託')
  expect(new Set(receipts.map(x=>x.person)).size).toBe(3)
  expect(receipts[0]).toMatchObject({person:chief.id,text:expect.stringContaining('請益')})
  expect(g.energy).toBe(forecast.recovered)
  expect(g.lastSchedule).toContain(chief.name)
  const view=visibleNetwork(g)
  for(const row of receipts){
    const id=row.person!,other=g.w.people[id]
    expect(g.lastSchedule).toContain(other.name)
    expect(view.people.find(x=>x.id===id)?.events.filter(e=>e.value.includes('日常接洽'))).toHaveLength(1)
    expect(g.circle.find(c=>c.id===id)?.times).toBe(1)
    expect(visiting(g,id)).toContain('兩個月')
  }
  const peer=g.w.people[receipts[1].person!]
  expect(network(g).ties[peer.id]).toMatchObject({work:1,public:0})
  expect(p.links).toContainEqual([initial.w.t,'共事',peer.id])
  expect(peer.links).toContainEqual([initial.w.t,'共事',p.id])
  expect(p.recommend).toBeUndefined()
  expect(network(g).pledges).toEqual([])
})

test('手動接洽優先占一格，當期不重訪，精力不足的時段不發生接洽',()=>{
  const g=fresh(),chief=lead(g)
  arrange(g)
  step(g,{type:'visit',id:chief.id,intent:'請益'})
  const forecast=previewSchedule(planning(g),g.schedule)
  step(g,{type:'advance',ticks:1})
  const delegated=g.log.filter(x=>x.kind==='人際委託')
  expect(delegated).toHaveLength(2)
  expect(delegated.some(r=>r.person===chief.id)).toBe(false)
  expect(g.energy).toBe(forecast.recovered)
  const tired=fresh()
  arrange(tired)
  tired.energy=2
  step(tired,{type:'advance',ticks:1})
  expect(tired.log.some(x=>x.kind==='人際委託')).toBe(false)
  expect(tired.lastSchedule).toContain('體力不足')
})

test('同一任期請益後可再談合作，不代辦提攜、站隊或承接，不另改個人評價',()=>{
  const g=fresh(),chief=lead(g),p=me(g),before=p.trust
  g.contacts=[chief.id]
  chief.goal='培養後進'
  network(g).promiseTo={id:chief.id,action:'公開支持',due:g.w.t+12}
  expect(routineContact(g)).toMatchObject({id:chief.id,intent:'請益'})
  g.w.t+=3
  expect(routineContact(g)).toBeUndefined()
  g.w.t++
  const copy=structuredClone(g)
  expect(routineContact(g)).toMatchObject({id:chief.id,intent:'合作'})
  expect(routineContact(copy)?.text).toContain('確認分工')
  expect(copy.network).toEqual(g.network)
  expect(network(g).ties[chief.id]).toMatchObject({work:1,private:1,public:0,credit:0})
  expect(network(g).promiseTo?.id).toBe(chief.id)
  expect(network(g).pledges).toEqual([])
  expect(p.recommend).toBeUndefined()
  expect(p.trust).toBe(before)
})

test('有直屬下屬時會輪替聯繫，分工未談妥只能留下分歧',()=>{
  const g=fresh(),{w}=g
  w.player=lead(g).id
  updateCircle(g)
  const contacts=[routineContact(g),routineContact(g),routineContact(g)]
  const direct=contacts.find(x=>x&&boss(w,x.id)===me(g))
  expect(direct?.text).toContain('下屬')
  const failed=fresh(),chief=lead(failed),p=me(failed)
  failed.contacts=[chief.id]
  chief.field='綜合'
  chief.trust=0
  chief.goal='專業深耕'
  expect(routineContact(failed)?.text).toContain('須先補齊材料')
  expect(network(failed).ties[chief.id]).toMatchObject({work:-1,private:0})
  expect(p.links.some(row=>row[2]===chief.id)).toBe(false)
})

test('迴避、停職、卸任及已接洽的對象均不可由日程繞過',()=>{
  const g=fresh(),chief=lead(g)
  g.contacts=[chief.id]
  g.visits=[chief.id]
  expect(routineContact(g)).toBeUndefined()
  g.visits=[]
  g.w.spouse=chief.id
  expect(routineContact(g)).toBeUndefined()
  delete g.w.spouse
  chief.discipline=g.w.t+1
  expect(routineContact(g)).toBeUndefined()
  delete chief.discipline
  chief.seat=null
  expect(routineContact(g)).toBeUndefined()
  expect(g.circle.find(c=>c.id===chief.id)?.times).toBe(0)
})
