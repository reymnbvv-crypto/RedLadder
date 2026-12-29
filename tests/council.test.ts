import {expect,test} from 'vitest'
import {defaults,type Scenario} from '../packages/career/api.ts'
import {start,step,pending} from '../packages/career/game.ts'
import {type Game} from '../packages/career/life.ts'
import {ballot,councilStep,councilView,hasMeeting,meetingPlace} from '../packages/career/council.ts'
import {boss,committee,holder,local,provincial} from '../packages/career/officials.ts'
import {political,coalition} from '../packages/career/network.ts'
import {sponsor} from '../packages/career/officials/appointments.ts'
import {me,hooks,town} from '../packages/career/society.ts'

const play=(scenario:Scenario)=>start({...defaults,year:1991,scenario,seed:311})
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const first=(g:Game)=>choose(g,pending(g)!.options.find(o=>!o.disabled)!.id)
const next=(g:Game)=>step(g,{type:'advance',ticks:1})
const copy=(g:Game):Game=>JSON.parse(JSON.stringify(g))
function cases(g:Game){
  return g.w.pending.map(id=>g.w.seats[id]).filter(s=>s.opening?.contest?.consult).sort((a,b)=>a.id-b.id)
}
function branch(g:Game,method:string){
  const q=copy(g)
  choose(q,'meeting-'+method)
  first(q)
  next(q)
  return q
}
test('同一缺額、同一名單，分歧擱置、查證通過和協調換人有不同交接',()=>{
  const g=play('finance'),[s]=cases(g),v=me(g)
  const c=s.opening!.contest!,[ally,alternative]=c.candidates
  expect(c.consult?.other).toBe(alternative.id)
  expect(g.w.people[ally.id].recommend?.by).toBe(v.id)
  expect(()=>next(g)).toThrow('決定')
  expect(()=>choose(g,'meeting-verify')).toThrow()
  first(g)
  expect(pending(g)?.facts.some(f=>f.label.includes('縣長')&&f.value.includes('有異議'))).toBe(true)
  const used=copy(g);used.visits=[1,2,3]
  expect(()=>choose(used,'meeting-verify')).toThrow()
  const stall=branch(g,'press'),file=branch(g,'verify'),other=branch(g,'yield')
  expect(stall.w.seats[s.id].opening?.contest).toBeUndefined()
  expect(stall.w.council!.minutes.at(-1)?.value).toContain('退回')
  for(const [path,id] of [[file,ally.id],[other,alternative.id]] as const){
    const post=path.w.seats[s.id]
    expect(post.opening?.contest?.winner).toBe(id)
    expect(post.opening?.contest?.procedure).toContain('人大常委會')
    expect(post.person).toBeNull()
    const old=path.w.people[id].seat!
    while(pending(path))first(path)
    next(path)
    expect(holder(path.w,post,false)?.id).toBe(id)
    expect(path.w.seats[old].opening?.previous).toBe(id)
  }
  expect(JSON.stringify(councilView(g.w))).not.toMatch(/verified|score|integrity|ambition|speaker/)
},90000)
test('整批調整逐案表態，承諾他案支持可兌現也能反悔，同版重讀指向同一人',()=>{
  const g=play('slate'),seats=cases(g)
  expect(seats.length).toBe(3)
  const c=seats[0].opening!.contest!
  const preferred=c.candidates.find(a=>a.id!==c.consult?.other)!
  choose(g,'meeting-name-'+preferred.id)
  choose(g,'meeting-deal')
  first(g)
  const p=g.w.council!.promises.find(o=>o.by===g.w.player)!
  expect(p.seat).toBe(seats[1].id)
  expect(p.name).toBeDefined()
  expect(pending(g)?.facts.some(f=>f.label==='先前承諾')).toBe(true)
  expect(pending(copy(g))).toEqual(pending(g))
  for(const kept of [true,false]){
    const b=copy(g)
    choose(b,'meeting-name-'+p.name)
    choose(b,'meeting-press')
    choose(b,kept?'meeting-vote-'+p.name:'meeting-abstain')
    first(b)
    choose(b,'meeting-delay')
    expect(pending(b)).toBeNull()
    next(b)
    expect(b.w.council!.promises.some(x=>x.by===b.w.player)).toBe(false)
    expect(b.w.council!.minutes.some(x=>x.label.includes(kept?'履約':'失約'))).toBe(true)
    expect(b.w.seats[seats[2].id].opening?.contest).toBeUndefined()
    expect(b.w.council!.minutes.filter(e=>e.label.endsWith('議決')).length).toBe(3)
  }
},60000)
test('受理權依職務而變，配偶迴避、掛職、主官調離後不能繼續簽原案',()=>{
  const g=play('arrival'),p=me(g),s=cases(g)[0],w=g.w
  expect(hasMeeting(w)).toBe(true)
  expect(meetingPlace(s)).toBe(town(g))
  expect(local(meetingPlace(w.seats[p.seat!]))).toBe(false)
  expect(provincial(meetingPlace(w.seats[p.seat!]))).toBe(false)
  const former=w.seats[p.terms.at(-2)!.seat]
  expect(former.place).not.toBe(town(g))
  w.spouse=s.opening!.contest!.candidates[0].id
  expect(hasMeeting(w)).toBe(false)
  delete w.spouse
  p.assignment={place:former.place,seat:former.id,kind:'掛職',from:w.t,until:w.t+24}
  expect(hasMeeting(w)).toBe(false)
  expect(()=>step(g,{type:'meeting',mode:'逐案親議'})).toThrow()
  delete p.assignment
  step(g,{type:'meeting',mode:'委託日常'})
  expect(councilView(w)?.mode).toBe('委託日常')
  expect(hasMeeting(w)).toBe(true)
},60000)
test('持續僵持先約談，再由上級安排雙向合格的平調，留任期仍然有效',()=>{
  const g=play('finance'),s=cases(g)[0],w=g.w,p=me(g),c=s.opening!.contest!
  const place=town(g),old=w.seats[p.seat!],h=hooks(g,()=>{})
  const mayor=committee(w,place).find(v=>v!==p&&w.seats[v.seat!].chief)!
  p.trust=10;mayor.trust=80
  c.consult!.stage='已議';c.consult!.method='擱置'
  const pool=c.candidates.map(row=>({...row,verified:row.score}))
  const start=w.t
  for(let i=0;i<4;i++){
    w.t=start+i
    expect(ballot(w,s,c,pool,h)).toBeUndefined()
    if(i===1)expect(w.council!.conflict[place].warning).toBe(w.t)
  }
  const time=w.council!.conflict[place].change!
  expect(time).toBeGreaterThan(w.t)
  w.t=time;p.holdUntil=time+1;mayor.holdUntil=time+24
  councilStep(w,h,new Set())
  expect(me(g).seat).toBe(old.id)
  w.t=w.council!.conflict[place].change!
  councilStep(w,h,new Set())
  expect(me(g).terms.at(-1)?.reason).toBe('班子調整')
  expect(me(g).grade).toBe(old.grade)
  expect(w.seats[p.seat!].chief).toBe(false)
  expect(old.person).not.toBe(p.id)
  expect(p.holdUntil).toBe(w.t+48)
  expect(hasMeeting(w)).toBe(false)
},60000)
test('三人爭一缺仍需接受考察，老領導退休使推薦失效但保留來往',()=>{
  const g=play('race'),w=g.w
  expect(w.offer?.candidates.length).toBe(3)
  expect(w.seats[w.offer!.seat].grade).toBe(me(g).grade+1)
  const old=me(g).seat
  choose(g,'accept')
  expect(pending(g)?.kind).toBe('考察核實')
  expect(me(g).seat).toBe(old)
  const r=play('retirement'),p=me(r),lead=boss(r.w,p.id)!
  expect(sponsor(r.w,p,r.w.t)).toBe(lead.id)
  first(r);next(r)
  expect(lead.seat).toBeNull()
  expect(sponsor(r.w,p,r.w.t)).toBeNull()
  expect(p.links.some(link=>link[2]===lead.id&&link[1]==='獲薦')).toBe(true)
},60000)

test('主持人能補提同批通過初查的後輩，過期推薦與另一席已占用者不列入',()=>{
  const g=play('finance'),w=g.w,s=cases(g)[0],c=s.opening!.contest!
  // 將已通過原單位查核的人選列入本案備選，模擬初排沒有進入組織部前三名。
  const person=c.candidates.shift()!,p=w.people[person.id]
  c.alternates=[person]
  const proposed=()=>pending(g)?.options.find(o=>o.id==='meeting-extra-'+p.id)
  expect(proposed()).toBeDefined()
  p.recommend!.at=w.t-48
  expect(proposed()).toBeUndefined()
  p.recommend!.at=w.t-1
  const other=w.pending.map(i=>w.seats[i].opening?.contest).find(a=>a&&a!==c)!
  other.candidates.push(person)
  expect(proposed()).toBeUndefined()
  other.candidates.pop()
  choose(g,proposed()!.id)
  expect(c.consult?.nominee).toBe(p.id)
  expect(c.candidates.at(-1)?.record).toBeDefined()
  expect(s.person).toBeNull()
  expect(pending(g)?.kind).toContain('協調')
},60000)

test('固定同一名冊、材料與提議，只有確實多次互援的班底才能改變此案結果',()=>{
  const g=play('finance'),s=cases(g)[0],w=g.w,t=w.t
  const id=s.opening!.contest!.candidates[0].id
  const [a,b]=committee(w,s.place).filter(p=>!w.seats[p.seat!].chief)
  first(g)
  const normal=copy(g)
  // 只補入兩次過往相助的證據。候選人能力、職位、初排和亂數保持相同。
  for(const at of [t-16,t-4]){
    w.t=at
    for(const [u,v] of [[a,b],[b,a]]){
      political(g,u.id,id,'提攜','邀請協辦')
      political(g,id,v.id,'履約','交卷')
      political(g,v.id,u.id,'履約','具名分功')
    }
  }
  w.t=t
  expect(coalition(g,id,a.id)).toBe(true)
  expect(s.opening!.contest!.candidates).toEqual(normal.w.seats[s.id].opening!.contest!.candidates)
  const alone=branch(normal,'press'),supported=branch(g,'press')
  expect(alone.w.seats[s.id].opening!.contest).toBeUndefined()
  expect(supported.w.seats[s.id].opening!.contest?.winner).toBe(id)
  expect(supported.w.council?.minutes.at(-1)?.value).toContain('6 票')
},60000)
