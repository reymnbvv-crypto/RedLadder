import {expect,test} from 'vitest'
import {defaults,type Scenario} from '../packages/career/api.ts'
import {start,step,pending} from '../packages/career/game.ts'
import {type Game} from '../packages/career/life.ts'
import {ballot,councilPromises,councilStep,councilView,hasMeeting,meetingPlace,openMeeting} from '../packages/career/council.ts'
import {boss,committee,holder,local,provincial} from '../packages/career/officials.ts'
import {political,coalition} from '../packages/career/network.ts'
import {pick,sponsor} from '../packages/career/officials/appointments.ts'
import {shortlist} from '../packages/career/officials/review.ts'
import {me,hooks,town} from '../packages/career/society.ts'

const play=(scenario:Scenario)=>start({...defaults,year:1991,scenario,seed:311})
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const first=(g:Game)=>choose(g,pending(g)!.options.find(o=>!o.disabled)!.id)
const nominate=(g:Game)=>choose(g,pending(g)!.options.find(o=>o.id.startsWith('meeting-name-')&&!o.disabled)!.id)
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
test('會前首項只交辦一席，已送達的各案都要手動答覆，委託範圍與任命日不變',()=>{
  const g=play('slate'),w=g.w,[one,two]=cases(g)
  const c=one.opening!.contest!,later=two.opening!.contest!
  const {decision,start}=c,t=w.t
  step(g,{type:'meeting',mode:'委託日常'})
  const letter=pending(g)!
  expect(letter.options[0]).toMatchObject({id:'meeting-auto',title:'依組織意見辦理'})
  expect(letter.options.slice(1).map(o=>o.id)).toEqual(c.candidates.map(row=>'meeting-name-'+row.id))
  expect(()=>next(g)).toThrow('決定')
  expect(c.consult?.stage).toBe('會前')
  first(g)
  expect(c.consult).toMatchObject({method:'授權',stage:'已議'})
  expect(c.consult?.nominee).toBeUndefined()
  expect(c.consult?.vote).toBeUndefined()
  expect(c.winner).toBeUndefined()
  expect(c).toMatchObject({decision,start})
  expect(one.person).toBeNull()
  expect(w.t).toBe(t)
  expect(g.orders.人事).toBe('委託日常')
  expect(w.council?.mode).toBe('委託日常')
  expect(later.consult?.stage).toBe('會前')
  expect(pending(g)?.title).not.toBe(letter.title)
  expect(pending(g)?.options[0].id).toBe('meeting-auto')
  expect(()=>next(g)).toThrow('決定')
},90000)
test('同一缺額、同一名單，分歧擱置、查證通過和協調換人有不同交接',()=>{
  const g=play('finance'),[s]=cases(g),v=me(g)
  const c=s.opening!.contest!,[ally,alternative]=c.candidates
  expect(c.consult?.other).toBe(alternative.id)
  expect(g.w.people[ally.id].recommend?.by).toBe(v.id)
  expect(()=>next(g)).toThrow('決定')
  expect(()=>choose(g,'meeting-verify')).toThrow()
  nominate(g)
  expect(pending(g)?.facts.some(f=>f.label.includes('縣長')&&f.value.includes('有異議'))).toBe(true)
  expect(pending(g)?.facts.find(f=>f.label==='會前徵詢彙整')?.value).toContain('會前意見不等於表決結果')
  const used=copy(g);used.visits=[1,2,3]
  expect(()=>choose(used,'meeting-verify')).toThrow()
  const stall=branch(g,'press'),file=branch(g,'verify'),other=branch(g,'yield')
  expect(file.w.council!.follow.some(r=>r.by===v.id&&r.id===ally.id&&r.from===c.start)).toBe(true)
  expect(other.w.council!.follow.some(r=>r.by===c.consult!.peer&&r.id===alternative.id&&r.from===c.start)).toBe(true)
  expect(stall.w.seats[s.id].opening?.contest).toBeUndefined()
  expect(stall.w.council!.minutes.at(-1)?.value).toContain('退回')
  expect(stall.w.council!.minutes.at(-1)?.value).toContain(g.w.people[ally.id].name+' 4 票')
  expect(file.w.council!.minutes.at(-1)?.value).toContain(g.w.people[ally.id].name+' 7 票')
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
test('名冊成形後因處分離職，會前撤下人選，已提出的議案退回複核',()=>{
  const g=play('finance'),c=cases(g)[0].opening!.contest!
  const [firstRow,second]=c.candidates
  const started=copy(g)
  nominate(started)
  for(const state of [g,started]){
    const p=state.w.people[firstRow.id]
    state.w.seats[p.seat!].person=null
    p.seat=null
  }
  const choices=pending(g)!.options.map(o=>o.id)
  expect(choices).toContain('meeting-name-'+second.id)
  expect(choices).not.toContain('meeting-name-'+firstRow.id)
  expect(()=>choose(g,'meeting-name-'+firstRow.id)).toThrow()
  expect(pending(started)!.options.map(o=>o.id)).toEqual(['meeting-auto'])
  choose(started,'meeting-auto')
  expect(c.candidates[0]).toBe(firstRow)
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
  const auto=copy(g)
  expect(pending(auto)?.options[0]).toMatchObject({id:'meeting-auto',detail:expect.stringContaining(g.w.people[p.name!].name)})
  first(auto)
  expect(cases(auto)[1].opening!.contest!.consult?.nominee).toBeUndefined()
  expect(auto.w.council!.promises.some(x=>x.by===auto.w.player)).toBe(true)
  first(auto)
  next(auto)
  expect(auto.w.council!.minutes.some(x=>x.label.includes('履約'))).toBe(true)
  expect(auto.w.council!.promises.some(x=>x.by===auto.w.player)).toBe(false)
  expect(cases(auto).every(s=>s.person===null)).toBe(true)
  for(const kept of [true,false]){
    const b=copy(g)
    choose(b,'meeting-name-'+p.name)
    choose(b,'meeting-press')
    choose(b,kept?'meeting-vote-'+p.name:'meeting-abstain')
    nominate(b)
    choose(b,'meeting-delay')
    expect(pending(b)).toBeNull()
    next(b)
    expect(b.w.council!.promises.some(x=>x.by===b.w.player)).toBe(false)
    expect(b.w.council!.minutes.some(x=>x.label.includes(kept?'履約':'失約'))).toBe(true)
    expect(b.w.seats[seats[2].id].opening?.contest).toBeUndefined()
    expect(b.w.council!.minutes.filter(e=>e.label.endsWith('議決')).length).toBe(3)
  }
},60000)
test('委託日常與依組織意見都不冒名提案，接任前的個人責任仍保留',()=>{
  const g=play('arrival'),w=g.w,p=me(g)
  const records=()=>w.council!.follow.filter(x=>x.by===p.id)
  const previous=[...records()]
  expect(previous.length).toBeGreaterThan(0)
  choose(g,'meeting-auto')
  step(g,{type:'meeting',mode:'委託日常'})
  expect(records()).toEqual(previous)
  for(let i=0;i<48;i++){
    while(pending(g)){
      if(pending(g)!.options.some(o=>o.id==='meeting-auto'))choose(g,'meeting-auto')
      else first(g)
    }
    next(g)
    expect(records().every(x=>previous.includes(x))).toBe(true)
  }
  expect(records()).toEqual([])
},60000)
test('整批暫緩沒有票數、主官分歧或約談，回報人選在再議前保留，到期中性解除',()=>{
  const g=play('slate'),w=g.w,place=town(g),seats=cases(g)
  const original=JSON.stringify(w.council!.conflict[place])
  const all=copy(g)
  for(const s of seats){
    choose(all,'meeting-name-'+s.opening!.contest!.consult!.other)
    choose(all,'meeting-delay')
  }
  next(all)
  expect(JSON.stringify(all.w.council!.conflict[place])).toBe(original)
  const latest=all.w.council!.minutes.filter(m=>m.label.endsWith('議決'))
  expect(latest).toHaveLength(3)
  for(const log of latest){
    expect(log.value).toContain('未表決')
    expect(log.value).not.toContain('票')
  }
  const [a,b]=seats,firstCase=a.opening!.contest!,secondCase=b.opening!.contest!
  choose(g,'meeting-name-'+firstCase.candidates.find(row=>row.id!==firstCase.consult!.other)!.id)
  choose(g,'meeting-deal')
  first(g)
  const pact=w.council!.promises.find(o=>o.by===w.player)!
  expect(councilPromises(w)[0]).toMatchObject({person:pact.peer,value:expect.stringContaining('待首案')})
  choose(g,'meeting-name-'+pact.name)
  choose(g,'meeting-delay')
  choose(g,'meeting-auto')
  next(g)
  expect(b.opening?.contest).toBeUndefined()
  expect(w.council!.promises).toContain(pact)
  expect(pact.pendingFrom).toBeUndefined()
  expect(councilPromises(w)[0].value).toContain('待兌現')
  expect(w.council!.minutes.some(m=>m.label.includes('失約'))).toBe(false)
  const expired=copy(g)
  expired.w.council!.promises.find(p=>p.by===expired.w.player)!.until=expired.w.t
  const before=me(expired).trust
  councilStep(expired.w,hooks(expired,()=>{}),new Set())
  expect(me(expired).trust).toBe(before)
  expect(councilPromises(expired.w)).toEqual([])
  expect(expired.w.council!.minutes.at(-1)?.value).toContain('期限')
  // 同一缺額重新提名，委託日常仍會送案，履約條件指向原人選。
  const h=hooks(g,()=>{})
  w.council!.mode='委託日常'
  const later=b.opening!.contest=shortlist(w,b,secondCase.candidates,h)
  openMeeting(w,b,later,h)
  expect(pending(g)?.facts.find(f=>f.label==='先前承諾')?.value).toContain(w.people[pact.name!].name)
  choose(g,'meeting-auto')
  w.t=later.decision
  ballot(w,b,later,later.candidates,h)
  expect(councilPromises(w)).toEqual([])
  expect(w.council!.minutes.some(m=>m.label.includes('履約'))).toBe(true)
},60000)
test('交換要核對兩人的實際立場，自己撤票與對方改投分別問責，未獲任仍可履約',()=>{
  const base=play('finance')
  for(const path of ['自己棄權','對方改投','雙方支持仍落選','人選失格','本人迴避']){
    const g=copy(base),w=g.w,s=cases(g)[0],c=s.opening!.contest!,p=me(g)
    const target=c.candidates.find(row=>row.id!==c.consult!.other)!.id
    const peer=w.people[c.consult!.peer!],other=c.consult!.other!
    choose(g,'meeting-name-'+target)
    choose(g,'meeting-deal')
    choose(g,path==='自己棄權'?'meeting-abstain':'meeting-vote-'+target)
    const meBefore=p.trust,peerBefore=peer.trust
    const events:[number,number,string][]=[]
    const h=hooks(g,()=>{})
    // 控制複核差距，使其餘五人投給另一位，並能獨立切換對方是否支持。
    h.speaker=(v,id)=>id===(v===peer.id&&path!=='對方改投'?target:other)?20:0
    h.political=(a,b,kind)=>events.push([a,b,kind])
    if(path==='本人迴避')w.spouse=other
    w.t=c.decision
    const pool=c.candidates.filter(row=>row.id!==target||path!=='人選失格').map(row=>({...row,verified:0}))
    const result=ballot(w,s,c,pool,h)
    expect(p.trust).toBe(meBefore-(path==='自己棄權'?4:0))
    expect(peer.trust,path).toBe(peerBefore-(path==='對方改投'?4:0))
    if(path==='雙方支持仍落選'){
      expect(result?.id).toBe(other)
      expect(events).toContainEqual([peer.id,p.id,'支持'])
      expect(councilPromises(w)[0]?.value).toContain('待兌現')
      expect(w.council!.minutes.at(-1)?.value).toContain(w.people[target].name+' 2 票')
    }else{
      expect(events.some(e=>e[2]==='支持')).toBe(false)
      expect(councilPromises(w)).toEqual([])
      expect(w.council!.minutes.some(m=>m.label.includes(path==='自己棄權'||path==='對方改投'?'失約':'解除'))).toBe(true)
    }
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
  const [nominee,other]=c.candidates
  Object.assign(c.consult!,{stage:'已議',method:'照案',nominee:nominee.id,vote:nominee.id})
  const pool=c.candidates.map(row=>({...row,verified:0}))
  // 模擬兩名主官各持己見，四比三的提名遭行政首長退回。暫緩不再製造僵局。
  const supporters=[p,...committee(w,place).filter(v=>v!==p&&v!==mayor).slice(0,3)]
  h.speaker=(v,id)=>id===(supporters.includes(w.people[v])?nominee:other).id?20:0
  for(let i=0;i<4;i++){
    w.t++
    while(committee(w,place).some(v=>pick(w.seed,v.id,w.t,390+s.id,100)<4))w.t++
    s.opening!.since=w.t
    expect(ballot(w,s,c,pool,h)).toBeUndefined()
    if(i===1)expect(w.council!.conflict[place].warning).toBe(w.t)
  }
  const time=w.council!.conflict[place].change!
  expect(time).toBeGreaterThan(w.t)
  w.t=time;p.holdUntil=time+1;mayor.holdUntil=time+24
  councilStep(w,h,new Set())
  expect(me(g).seat).toBe(old.id)
  w.t=w.council!.conflict[place].change!
  for(const limits of [{lateralUntil:w.t+1},{deferred:{scope:'local',place,until:w.t+1}}]){
    const limited=copy(g)
    Object.assign(limited.w,limits)
    councilStep(limited.w,hooks(limited,()=>{}),new Set())
    expect(me(limited).seat).toBe(old.id)
  }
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
  nominate(g)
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
  expect(supported.w.council?.minutes.at(-1)?.value).toMatch(new RegExp(w.people[id].name+' [5-7] 票'))
},60000)

test('自治班子調整只剩一對合格席位時，任一方正辦辭職都不能交換',()=>{
  const g=play('finance'),place=town(g),a=me(g),old=a.seat!
  const mayor=committee(g.w,place).find(v=>v!==a&&g.w.seats[v.seat!].chief)!
  const t=g.w.t+=26
  a.trust=10;mayor.trust=80;a.holdUntil=t;mayor.holdUntil=t+30
  g.w.council!.conflict={[place]:{secretary:a.id,mayor:mayor.id,level:8,last:t-2,warning:t-6,change:t}}
  g.w.player=null
  function exchange(other?:number,resigning?:number){
    const path=copy(g),w=path.w
    if(resigning!==undefined)w.resignation={person:resigning,at:t+1,move:false}
    const reserved=new Set(w.people.filter(p=>other!==undefined&&p.id!==a.id&&p.id!==other).map(p=>p.id))
    councilStep(w,hooks(path,()=>{}),reserved)
    return w.seats[old].person!
  }
  const b=exchange()
  expect(b).not.toBe(a.id)
  expect(exchange(b)).toBe(b)
  expect(exchange(b,a.id)).toBe(a.id)
  expect(exchange(b,b)).toBe(a.id)
},60000)
