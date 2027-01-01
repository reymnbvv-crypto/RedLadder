import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {access,checkAim,directory,intentView,registerAim} from '../packages/career/directory.ts'
import {household} from '../packages/career/family.ts'
import {pending,start as begin,step as play} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {activePost,answerOffer,boss,committee,dutySeat,holder,isCentral,leave,recordResult,
  regionId,staffStep,title,type Hooks,type OfficeWorld,type Seat} from '../packages/career/officials.ts'
import {eligibility,evaluate,fitsAim,nominees,priority,recommendReason,requestedOffice} from '../packages/career/officials/appointments.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {me,societyStep,town} from '../packages/career/society.ts'
import {civilDay,periodOf,roll} from '../packages/career/time.ts'

const start=960
let snapshot:string
beforeAll(()=>{snapshot=JSON.stringify(begin({...defaults,party:true}))},90000)
const open=():Game=>JSON.parse(snapshot)
const hooks:Hooks={family:()=>0,event:()=>{},newcomer:()=>{}}
function gameWith(w:OfficeWorld,seat:Seat){
  w.player=seat.person
  return {w,circle:[],contacts:[]} as unknown as Game
}
const central=(w:OfficeWorld,agency:string,grade:number)=>w.seats.find(s=>s.agency===agency&&s.grade===grade)!
const list=(g:Game)=>directory(g,[],()=>[],()=>false)
const step=(w:OfficeWorld)=>staffStep(w,w.t+1,hooks)

test('安徽常務副省長經競逐轉入國家發改委，任滿三年後再經徵詢、表決與交接調任福建',()=>{
  const w=initialize(41,start,undefined,true)
  const deputy=(area:string)=>w.seats.find(s=>s.place===regionId(area)&&s.grade===7&&!s.party)!
  const origin=deputy('ah'),g=gameWith(w,origin),p=holder(w,origin,false)!
  const joinedGrade=p.inGrade,planning=central(w,'planning',7)
  // 將相同的實際徵詢送進辦公桌。家計只供頁面比較，任免由下方原名冊推進。
  const desk=open()
  desk.w=w
  desk.inspectionCareer=undefined
  desk.families[p.id]=household(p,origin.place,w.t,w.seed,defaults)
  // 受控的優秀在任者。兩次均由真實空缺起算，保留全國名冊競爭、資格與原有任期。
  Object.assign(p,{merit:99,trust:99,skill:98,integrity:99,training:24,ambition:90})
  function transfer(target:Seat,key:string){
    const old=w.seats[p.seat!],at=w.t,prior=target.person!
    for(const offset of [23,12,3])recordResult(p,at-offset,target.field,true,true,target===planning?'改革':'組織協調')
    leave(w,w.people[prior])
    registerAim(g,key)
    expect(eligibility(w,p.id,target.id,at+3,hooks)).toBe('')
    step(w)
    expect(w.offer).toMatchObject({kind:'平調',seat:target.id})
    expect(w.offer!.candidates.length).toBeGreaterThan(1)
    expect(w.offer!.candidates).toContain(p.id)
    const letter=pending(desk)!
    expect(letter.kind).toBe('組織徵詢')
    expect(letter.facts.some(f=>f.key==='offerPay')).toBe(true)
    const report=letter.facts.find(f=>f.key==='quarterly')
    if(target===planning)expect(report).toBeUndefined()
    else expect(report?.value).toContain('地方財力 '+desk.locals[target.place].budget+' 點')
    answerOffer(w,w.t,'accept',hooks)
    step(w)
    expect(target.opening!.contest!.winner).toBe(p.id)
    expect(holder(w,old,false)).toBe(p)
    expect(holder(w,target,false)).toBeUndefined()
    expect(committee(w,old.place,old)).toContain(p)
    expect(committee(w,target.place,target)).not.toContain(p)
    step(w)
    expect(holder(w,old,false)).toBeUndefined()
    expect(holder(w,target,false)).toBe(p)
    expect(committee(w,old.place,old)).not.toContain(p)
    expect(committee(w,target.place,target)).toContain(p)
    expect(p.terms.at(-2)).toMatchObject({seat:old.id,to:at+3})
    expect(p.terms.at(-1)).toMatchObject({seat:target.id,from:at+3,assessed:at+1,decided:at+2,predecessor:prior,reason:'平調'})
    expect(w.aim).toBeUndefined()
    expect(p.inGrade).toBe(joinedGrade)
  }
  transfer(planning,'agency/planning')
  expect(p.terms.at(-1)!.procedure).toContain('國務院任命')
  expect(committee(w,planning.place,central(w,'finance',7))).not.toContain(p)
  const joined=w.t
  while(w.t<joined+72){
    step(w)
    if(w.offer)answerOffer(w,w.t,'defer',hooks)
  }
  expect(holder(w,planning,false)).toBe(p)
  transfer(deputy('fj'),'area/fj')
  expect(p.terms.at(-1)!.procedure).toContain('省級人大')
  expect(w.totals.crossed).toBeGreaterThanOrEqual(2)
  // 同一職缺、同一人，比較有無中央實任這一段可核履歷。
  const next=w.seats.find(s=>s.place===regionId('fj')&&s.grade===8&&!s.party)!
  const limited={...p,terms:p.terms.filter(r=>r.seat!==planning.id)}
  expect(evaluate(w,p,next,w.t,'對口實績').score).toBeGreaterThan(evaluate(w,limited,next,w.t,'對口實績').score)
},60000)

test('同一人主持工作、實地調研，中央掛職照計實績，原任地與中央都不代領地方成效',()=>{
  const half=(away:boolean)=>{
    const g=open(),p=me(g),w=g.w,local=town(g),host=central(w,'planning',4)
    expect(holder(w,host,false)).toBeDefined()
    // 只控制本期排班和兩個工作時段都完成的抽樣，對照兩地的實際結算。
    let seed=0
    while(seed<10000&&(roll(seed,p.id,1,81,10)||roll(seed,p.id,1,91,16)))seed++
    expect(seed).toBeLessThan(10000)
    w.seed=seed
    if(away)p.assignment={kind:'掛職',from:w.t,until:w.t+24,seat:host.id,place:host.place}
    expect(town(g)).toBe(away?host.place:local)
    const prior={...g.locals[local]},center={...g.locals[host.place]},merit=p.merit
    play(g,{type:'plan',focus:'主持工作',schedule:['主持工作','實地調研','休養調整']})
    play(g,{type:'advance',ticks:1})
    expect(w.t).toBe(1)
    expect(p.merit).toBe(merit+2)
    expect(g.locals[host.place]).toEqual(center)
    expect(g.locals[local]).toEqual(away?prior:{...prior,work:prior.work+1,service:prior.service+1})
  }
  half(false)
  half(true)
},45000)

test('自治半年仍有中央共事，但不按虛構地方指標派工或改寫部委考察條件',()=>{
  const g=open(),w=g.w,seat=central(w,'finance',7)
  const local=w.seats.find(s=>s.place===0&&s.field==='財政'&&s.grade===2)!
  const needs:Hooks={...hooks,needs:place=>{
    expect(isCentral(place)).toBe(false)
    return {work:60,service:60,budget:0,support:60,safety:60}
  }}
  expect(priority(w,seat,needs)).toBe(priority(w,seat))
  expect(priority(w,local,needs)).toBe('財力整頓')
  const prior={...g.locals[seat.place]}
  w.player=null
  g.inspectionCareer=undefined
  for(let t=1;t<=12;t++)societyStep(g,t)
  expect(g.locals[seat.place]).toEqual(prior)
  expect(g.network?.rounds?.[seat.place]).toBeUndefined()
  expect(g.network?.rounds?.[local.place]?.at).toBe(12)
  const staff=w.seats.filter(s=>isCentral(s.place)&&s.person!==null).map(s=>w.people[s.person!])
  expect(staff.some(p=>p.links.some(([at,kind])=>at>0&&kind==='共事'))).toBe(true)
},45000)

test.each([['借調','省內'],['掛職','地方赴中央'],['借調','中央跨機關']])('%s（%s）保留原職，接收席只授帶教，實任與議事資格不移轉',(kind,route)=>{
  const w=initialize(41,start,undefined,true)
  const cross=route==='中央跨機關'
  const origin=cross?w.seats.find(s=>s.agency&&s.agency!=='planning'&&s.field==='綜合'&&s.grade===4&&
    w.people[s.person!].retire>start+26&&w.people[s.person!].inGrade<start-24)!:
    w.seats.find(s=>s.place===regionId('ah-chuzhou')&&s.grade===4&&s.field==='財政'&&!s.party)!
  const g=gameWith(w,origin),p=holder(w,origin,false)!,terms=p.terms.length
  w.preference='爭取交流'
  if(cross)registerAim(g,'agency/planning')
  if(kind==='掛職')registerAim(g,'agency/finance')
  step(w)
  expect(w.offer?.kind).toBe(kind)
  const host=w.seats[w.offer!.seat],guide=holder(w,host,false)!
  expect(isCentral(host.place)).toBe(kind==='掛職'||cross)
  if(cross)expect(host.agency).toBe('planning')
  if(kind==='掛職')expect(host.agency).toBe('finance')
  answerOffer(w,w.t,'accept',hooks)
  step(w);step(w)
  expect(p.assignment?.kind).toBe(kind)
  expect(p.seat).toBe(origin.id)
  expect(dutySeat(w,p)).toBe(host)
  expect(holder(w,origin,false)).toBeUndefined()
  expect(holder(w,host,false)).toBe(guide)
  expect(boss(w,p.id)).toBe(guide)
  expect(committee(w,host.place,host)).not.toContain(p)
  expect(eligibility(w,p.id,host.id,w.t,hooks)).toContain('回任')
  const until=p.assignment!.until
  while(w.t<until){
    // 接收機關可在借掛職中途輪調帶教人。只向接收席的當期主管報到。
    const current=holder(w,host,false)
    if(current)expect(boss(w,p.id)).toBe(current)
    expect(current).not.toBe(p)
    expect(holder(w,origin,false)).toBeUndefined()
    step(w)
  }
  expect(holder(w,origin,false)).toBe(p)
  expect(holder(w,host,false)).not.toBe(p)
  expect(p.tours.at(-1)).toMatchObject({kind,seat:host.id,until})
  expect(p.terms).toHaveLength(terms)
},30000)

test('同在中央按實際機關列名冊、晉升職務與消息，跨部委實缺不可略過調任複核',()=>{
  const w=initialize(41,start,undefined,true)
  const origin=central(w,'planning',7),target=central(w,'finance',7),unrelated=central(w,'education',7)
  const g=gameWith(w,origin),p=holder(w,origin,false)!,source=holder(w,central(w,'finance',6),false)!
  const directory=list(g)
  expect(directory.target).toContain(title(central(w,'planning',8),w.t))
  const bench=directory.groups.find(a=>a.label==='領導班子')!
  expect(bench.hint).toContain('國家發展和改革委員會')
  expect(bench.hint).not.toContain('省直')
  const staff=directory.groups.find(a=>a.label==='下屬')!
  for(const section of [bench,staff]){
    expect(section.rows.length).toBeGreaterThan(0)
    expect(section.rows.every(r=>w.seats[w.people[r.id].seat!].agency==='planning')).toBe(true)
  }
  expect(access(g,source.id)).toContain('引薦')
  expect(recommendReason(w,source.id,w.t)).toContain('同一機關')
  registerAim(g,'agency/finance')
  const sought=list(g)
  expect(sought.target).toContain('財政部')
  expect(sought.groups.find(a=>a.label==='升遷關係人')!.rows.some(r=>r.post.includes('教育部'))).toBe(false)
  expect(fitsAim(w,target,w.t)).toBe(true)
  expect(fitsAim(w,unrelated,w.t)).toBe(false)
  for(const post of [target,unrelated])leave(w,w.people[post.person!])
  const ids=()=>intentView(g).options.map(x=>x.key)
  const key=(s:Seat)=>'post/'+s.key+'/'+s.opening!.since
  expect(ids()).not.toContain(key(target))
  g.circle.push({id:source.id,met:w.t,last:w.t,times:1,respect:50,reason:'工作往來'})
  expect(access(g,source.id)).toBe('')
  expect(ids()).toContain(key(target))
  expect(ids()).not.toContain(key(unrelated))
  registerAim(g,key(target))
  expect(list(g).target).toContain(title(target,w.t))
  expect(eligibility(w,p.id,target.id,w.t+3,hooks)).toBe('')
  const inquiry={...hooks,underInquiry:(id:number)=>id===p.id}
  expect(eligibility(w,p.id,target.id,w.t+3,inquiry)).toContain('暫緩')
  expect(nominees(w,target,w.t,inquiry,new Set()).some(r=>r.id===p.id)).toBe(false)
  g.circle[0].last-=49
  expect(ids()).not.toContain(key(target))
  expect(()=>checkAim(g,key(target))).toThrow('消息已失效')
})

test('中央黨務與行政同屬綜合線，非黨員不能藉跨機關登記繞過任用條件',()=>{
  const w=initialize(41,start,undefined,true)
  const current=central(w,'planning',4),party=central(w,'secretariat',4),civil=central(w,'court',4)
  const g=gameWith(w,current),p=holder(w,current,false)!
  p.party=false;delete p.partyFrom;p.training=24
  expect(eligibility(w,p.id,civil.id,w.t+2,hooks)).toBe('')
  expect(eligibility(w,p.id,party.id,w.t+2,hooks)).toContain('黨務')
  expect(()=>registerAim(g,'agency/secretariat')).toThrow('黨員資格')
  expect(registerAim(g,'agency/court')).toContain('最高人民法院')
  expect(boss(w,p.id)?.seat).toBe(central(w,'planning',5).id)
})

test.each([['commerce','2003-03-01'],['industry','2008-07-01']])(
  '機關 %s 啟用前不接受登記，首批實缺分開核對首長保留期',(agency,date)=>{
    const t=periodOf(civilDay(date)),w=initialize(41,t-1,undefined,true)
    const g=gameWith(w,central(w,'finance',6))
    const id='agency/'+agency
    expect(()=>registerAim(g,id)).toThrow('消息已失效')
    step(w)
    const newPost=central(w,agency,6)
    expect(newPost.opening).toMatchObject({since:t,next:t+1})
    expect(holder(w,newPost,false)).toBeUndefined()
    registerAim(g,id)
    expect(fitsAim(w,newPost,t)).toBe(true)
    expect(activePost(newPost,t-1)).toBe(false)
    expect(activePost(newPost,t)).toBe(true)
    if(agency==='commerce')expect(central(w,agency,8)).toBeUndefined()
    else expect(central(w,agency,8).opening?.since).toBe(t)
  })

test('跟隨調任以具體部委和當次任期為準，離任後回原席也須重新接洽',()=>{
  const w=initialize(41,start,undefined,true)
  const post=central(w,'finance',8),other=central(w,'planning',8)
  const contact=holder(w,post,false)!
  w.player=central(w,'planning',6).person
  w.preference='爭取交流'
  w.follow={id:contact.id,seat:post.id,until:w.t+48}
  expect(requestedOffice(w)).toBe(post)
  expect(requestedOffice(w)?.agency).not.toBe(other.agency)
  w.t++
  leave(w,contact,'調任')
  expect(w.follow).toBeUndefined()
  w.t++
  contact.seat=post.id
  contact.terms.push({seat:post.id,from:w.t,reason:'回任'})
  post.person=contact.id
  delete post.opening
  w.pending=w.pending.filter(id=>id!==post.id)
  expect(holder(w,post,false)).toBe(contact)
  expect(requestedOffice(w)).toBeUndefined()
  expect(w.preference).toBe('爭取交流')
})
