import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {estimate,familyView,money,rates,salary,willing} from '../packages/career/family.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {familyTick,offerFacts,syncHousehold} from '../packages/career/household.ts'
import type {Game} from '../packages/career/life.ts'
import {destinationWait,offerTerms,offerWait,postOpportunity,reunionWait} from '../packages/career/officials/appointments.ts'
import {date} from '../packages/career/time.ts'
import {intentView} from '../packages/career/directory.ts'
import {eligibility,index,leave,recordResult,regionId} from '../packages/career/officials.ts'
import {checkRetirements} from '../packages/career/separation.ts'
import {home,me,personPost,societyStep,town} from '../packages/career/society.ts'

const ask=(g:Game)=>step(g,{type:'spend',id:'arrange'})
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const option=(g:Game,id:string)=>pending(g)!.options.find(o=>o.id===id)!
const copy=(g:Game):Game=>JSON.parse(JSON.stringify(g))

// 建立可控的兩地任職局。保留席位、人事日程、家庭帳和之後的真實提名流程。
// 每個分支都從同一份初始狀態重讀，避免依賴某個名字或自然開缺時點。
let fixture:Game
function apart(){
  fixture??=start({...defaults,year:1979,seed:1979,party:true,married:true,spouseType:'幹部'})
  const g=copy(fixture),{w}=g,p=me(g),q=w.people[w.spouse!],f=home(g),other=g.families[q.id]
  const old=w.seats[q.seat!],place=(town(g)+1)%18
  const arrival=index(w).byPlaceGrade[place][q.grade].find(s=>!s.party&&s.person!==null)!
  const swap=w.people[arrival.person!]
  swap.seat=old.id;old.person=swap.id;swap.terms.at(-1)!.seat=old.id
  q.seat=arrival.id;arrival.person=q.id;q.terms.at(-1)!.seat=arrival.id
  q.goal='返鄉安家';q.skill=100
  q.terms.at(-1)!.from=-80;q.holdUntil=0
  p.terms.at(-1)!.from=-80;p.entered=-80;p.holdUntil=0
  f.cash=100*rates(0)[0];f.home=place;f.apart=24;f.arrangement!.visits=true
  f.arrangement!.awayReview=24
  syncHousehold(g)
  const balance=()=>f.cash+f.arrangement!.own+other.cash-f.debt-other.debt
  return {g,w,p,q,f,other,place,balance}
}
function tick(g:Game){
  const last=town(g)
  societyStep(g,g.w.t+1,undefined,{evidence:()=>0,sync:()=>syncHousehold(g)})
  familyTick(g,last)
}
function blocked(g:Game,id:string){
  const state=()=>JSON.stringify([g.agenda,g.w.reunion,home(g),g.promise,g.care])
  const before=state()
  expect(()=>choose(g,id),id).toThrow()
  expect(pending(g)?.options.some(o=>o.id===id&&!o.disabled)??false,id).toBe(false)
  expect(state(),id).toBe(before)
}
function courseWindow(){
  const run=apart()
  run.q.terms.at(-1)!.from=1
  run.w.t=25
  return run
}
test('配偶平調只登記同級候缺，通過考察才同住，舊席由正常季補接班',()=>{
  const {g,w,q,f}=apart(),old=q.seat!
  expect(q.grade).toBe(0)
  const target=index(w).byPlaceGrade[town(g)][q.grade].find(s=>s.person!==null&&s.person!==w.player&&
    w.people[s.person].terms.at(-1)!.from<w.t&&!eligibility(w,q.id,s.id,3))!
  ask(g)
  expect(option(g,'reunion-spouse').disabled).toBeUndefined()
  choose(g,'reunion-spouse')
  expect(q.seat).toBe(old)
  expect(f.spouse!.application).toContain('配偶申請')
  leave(w,w.people[target.person!])
  w.pending.unshift(w.pending.pop()!)
  tick(g)
  expect(target.opening?.contest?.candidates.map(c=>c.id)).toContain(q.id)
  expect(q.seat).toBe(old)
  const changed=copy(g)
  changed.w.seats[me(changed).seat!].chief=true
  tick(changed);tick(changed)
  expect(changed.w.people[q.id].seat).toBe(old)
  expect(home(changed).spouse!.application).toContain('迴避')
  tick(g);tick(g)
  expect(q.seat).toBe(target.id)
  expect(q.terms.at(-1)!.reason).toBe('平調')
  expect([f.home,f.apart,w.reunion]).toEqual([town(g),0,undefined])
  expect(w.seats[old].opening?.previous).toBe(q.id)
  tick(g);tick(g);tick(g)
  expect(w.seats[old].person).not.toBeNull()
})
test('本人回調仍有組織徵詢，可以申請暫緩，接受後等任命交接才結束兩地生活',()=>{
  const {g,w,p,place,f}=apart(),old=p.seat!
  w.nextOffer=0
  const target=index(w).byPlaceGrade[place][p.grade].find(s=>s.person!==null&&s.person!==w.spouse&&
    w.people[s.person].terms.at(-1)!.from<w.t&&!eligibility(w,p.id,s.id,3))!
  ask(g);choose(g,'reunion-self')
  leave(w,w.people[target.person!])
  w.pending.unshift(w.pending.pop()!)
  tick(g)
  expect(w.offer?.seat).toBe(target.id)
  expect(w.offer?.kind).toBe('平調')
  const defer=copy(g)
  choose(defer,'defer');tick(defer)
  expect(me(defer).seat).toBe(old)
  expect(home(defer).spouse!.application).toContain('徵詢')
  choose(g,'accept');tick(g)
  expect(p.seat).toBe(old)
  tick(g)
  expect(p.seat).toBe(target.id)
  expect(p.grade).toBe(0)
  expect([f.apart,w.reunion]).toEqual([0,undefined])
})
test('配偶能拒絕辭職，迴避、地方編制、兩年暫緩及三年任期會影響申請，第三地不保證雙方到任',()=>{
  const {g,w,q,p,f,place}=apart()
  f.arrangement!.trust=35
  w.deferred={place:town(g),scope:'local',until:48}
  ask(g)
  expect(option(g,'resign-talk').disabled).toContain('陪伴')
  expect(option(g,'reunion-self').detail).toContain('暫緩')
  choose(g,'reunion-self')
  expect(w.reunion?.place).toBe(place)
  ask(g);choose(g,'reunion-cancel')
  expect(w.reunion).toBeUndefined()
  f.arrangement!.trust=75
  w.seats[p.seat!].chief=true
  q.terms.at(-1)!.from=-12
  ask(g)
  expect(option(g,'reunion-spouse').disabled).toContain('迴避')
  expect(option(g,'reunion-third').detail).toContain('三年')
  choose(g,'reunion-third')
  expect(w.reunion!.who).toBe('雙方')
  expect([town(g),place]).not.toContain(w.reunion!.place)
  w.reunion!.until=1
  tick(g)
  expect(w.reunion).toBeUndefined()
  expect(f.changes.some(x=>x[1].includes('屆期'))).toBe(true)
  expect(f.home).toBe(place)
})
test('確認後保留一個月辦交接，停止公職薪資並支付一次遷費，原職待補，留家與求職可分支重播',()=>{
  const {g,w,q,p,f,other,balance}=apart(),old=q.seat!,t=0
  ask(g);choose(g,'resign-talk')
  expect(pending(g)!.body).toContain('願意辭去'+personPost(w,q))
  expect(pending(g)!.facts.map(a=>a.label)).toContain('停薪同住月餘')
  const no=copy(g)
  choose(no,'house-cancel')
  expect(no.w.resignation).toBeUndefined()
  expect(option(no,'reunion-spouse').disabled).toBeUndefined()
  choose(g,'resign-confirm')
  const before=balance(),m=estimate(p,f,1,town(g))
  tick(g)
  expect(balance()-before).toBe(m.pay+m.spouse-m.expenses)
  expect(q.seat).toBe(old)
  tick(g)
  expect([q.seat,q.resigned,q.terms.at(-1)!.to]).toEqual([null,2,2])
  expect(w.totals.hired-w.totals.retired-w.totals.resigned!).toBe(w.seats.filter(x=>x.person!==null).length)
  expect([w.seats[old].opening?.previous,w.resignation]).toEqual([q.id,undefined])
  expect(f.spouse!.stage).toBe('待業')
  expect(f.changes.some(([,text])=>text.includes('可先到家庭帳商量配偶的工作'))).toBe(true)
  expect(f.home).toBe(town(g))
  expect(balance()-before).toBe(m.pay+m.spouse-m.expenses-2*rates(t)[2])
  expect(f.major.filter(row=>row.reason==='舉家搬遷')).toHaveLength(1)
  expect(estimate(p,f,3,town(g)).spouse).toBe(0)
  const otherCash=other.cash
  tick(g);tick(g)
  expect(other.cash).toBe(otherCash)
  expect(pending(g)?.title).toContain('離開機關')
  const stay=copy(g)
  choose(stay,'job-home')
  expect(home(stay).spouse!.salary).toBe(0)
  g.locals[f.home].work=100
  choose(g,'job-search')
  const again=copy(g)
  for(const branch of [g,again]){
    const due=home(branch).spouse!.jobReview!
    while(branch.w.t<due)tick(branch)
    expect(home(branch).spouse!.stage).toBe('再就業')
    expect(branch.w.people[q.id].seat).toBeNull()
    expect(home(branch).spouse!.salary).toBeGreaterThan(0)
  }
  expect(f).toEqual(home(again))
  expect(f.spouse!.reserve).toBe(other.cash)
  const facts:{label:string;value:string}[]=[],target=(town(g)+1)%18
  offerFacts(g,target,p.grade,facts)
  expect(facts.filter(v=>['一次搬遷費','搬遷支出'].includes(v.label))).toHaveLength(1)
  expect(facts.find(v=>v.label==='隨遷首月結餘')?.value).toBe(money(estimate(p,f,w.t,target,'move').delta-2*rates(w.t)[2]))
  const next=w.t+1,resumed=estimate(p,f,next,town(g)),cash=balance()
  tick(g)
  expect(balance()-cash).toBe(resumed.pay+resumed.spouse-resumed.expenses)
  q.retire=w.t+2
  tick(g)
  const beforeRetirement=balance(),wage=f.spouse!.salary!
  tick(g)
  const pension=Math.round(wage*.65),retired=estimate(p,f,w.t,town(g))
  expect([f.spouse!.stage,f.spouse!.pension,retired.spouse]).toEqual(['退休','再就業',pension])
  expect(familyView(p,f,w.t,town(g)).spouse).toContain('再就業退休收入')
  expect(other.contributions).toEqual({pay:pension,shared:retired.shared})
  expect(balance()-beforeRetirement).toBe(retired.pay+pension-retired.expenses)
  expect(willing(f,w.t)).toBe(true)
  f.home=target
  ask(g)
  expect(option(g,'move').detail).toContain('再就業退休收入照領')
  choose(g,'move')
  expect(f.spouse!.salary).toBe(pension)
  expect(f.spouse!.stage).toBe('退休')
})
test('退休配偶另議住所，可隨遷且不失原任地退休收入',()=>{
  const {g,w,q,p,f,place}=apart()
  const city=index(w).byPlace[18].find(s=>s.person!==null)!
  p.assignment={place:18,seat:city.id,kind:'借調',from:0,until:12}
  q.retire=1
  w.departures[1]??=[];w.departures[1].push(q.id)
  tick(g)
  expect(q.resigned).toBeUndefined()
  expect(f.spouse!.stage).toBe('退休')
  expect(willing(f,1)).toBe(true)
  expect(option(g,'move').detail).toContain('退休收入')
  const before=estimate(p,f,1,town(g),'move')
  choose(g,'move')
  const pension=Math.round(salary(q,1,place)*.65)
  expect(pension).not.toBe(Math.round(salary(q,1,town(g))*.65))
  expect([f.home,before.spouse,f.spouse!.salary]).toEqual([town(g),pension,pension])
  tick(g);tick(g)
  expect(estimate(p,f,3,town(g)).spouse).toBe(pension)
  expect(familyView(p,f,3,town(g)).spouse).toContain('保留退休收入')
})
test('退休配偶可分擔照護，兩份不同的家庭承諾不能用同一個時段履行',()=>{
  const {g,w,q,f}=apart()
  q.retire=1
  f.nextCare=1
  w.departures[1]??=[];w.departures[1].push(q.id)
  tick(g);choose(g,'care-pair')
  expect(f.arrangement!.careNeed).toBe(2)
  f.arrangement!.repair=15
  g.care=6;w.t=13;familyTick(g,town(g))
  expect(f.arrangement!.careAt).toBe(4)
  w.t=15;familyTick(g,town(g))
  expect(f.arrangement!.misses).toBe(1)
})
test('按季探親仍要面對長期分居、升學和進修，陪伴承諾會影響配偶培訓及信任',()=>{
  const {g,w,q,p,f}=apart(),a=f.arrangement!
  delete a.awayReview
  familyTick(g,town(g))
  expect(pending(g)?.title).toContain('分居已滿2年')
  choose(g,'distance-wait')
  familyTick(g,town(g))
  expect(pending(g)).toBeNull()
  f.children=[-14*24]
  familyTick(g,town(g))
  expect(pending(g)?.title).toContain('升學')
  choose(g,'school-help-14')
  familyTick(g,town(g))
  expect(pending(g)).toBeNull()
  q.terms.at(-1)!.from=1;w.t=25
  familyTick(g,town(g))
  expect(pending(g)?.title).toContain('進修')
  choose(g,'course-care')
  const failed=copy(g),initial=q.training
  g.care+=6
  for(const run of [g,failed]){
    run.w.t=37;familyTick(run,town(run))
  }
  expect(q.training).toBe(initial+6)
  expect(failed.w.people[q.id].training).toBe(initial)
  expect(a.trust).toBeGreaterThan(home(failed).arrangement!.trust)
  expect(familyView(p,f,w.t,town(g)).ledger.some(o=>o.text.includes('進修'))).toBe(true)
})

test('進修期間談離婚也不能改寫家務承諾，未履約不得認列半年培訓',()=>{
  const {g,w,q,f}=courseWindow(),a=f.arrangement!,initial=q.training
  familyTick(g,town(g));choose(g,'course-care')
  const task=a.task
  expect(task).toBeTruthy()
  expect([a.repair,f.spouse!.courseAt]).toEqual([37,37])
  w.t=26;step(g,{type:'spend',id:'separate'})
  blocked(g,'house-repair')
  choose(g,'house-cancel')
  expect([a.task,a.repair,f.spouse!.courseAt]).toEqual([task,37,37])
  w.t=37;familyTick(g,town(g))
  expect([q.training,f.spouse!.courseAt,a.repair,a.misses]).toEqual([initial,undefined,-1,1])
})
test('配偶到齡前後在押都不能共同輪班，交接與照護分別核對',()=>{
  for(const at of ['退休前','退休後來文前','收到來文後']){
    const {g,w,q,f}=apart()
    q.retire=1;f.nextCare=1
    w.departures[1]??=[];w.departures[1].push(q.id)
    const confine=()=>{q.custody={kind:'在押',source:'配偶在押',from:1}}
    if(at==='退休前')confine()
    const last=town(g)
    // 和正式推進相同，先複核交接權限，再結算人事和家庭。
    checkRetirements(g,1)
    societyStep(g,1,undefined,{evidence:()=>0,sync:()=>syncHousehold(g)})
    if(at==='退休前'){
      expect(q.retirementHeld).toBe(1)
      expect(q.retire).toBe(2)
      expect(q.seat).not.toBeNull()
      expect(f.spouse!.stage).toBeUndefined()
      expect(q.pension).toBeUndefined()
    }else{
      expect(q.seat).toBeNull()
      expect(f.spouse!.stage).toBe('退休')
    }
    if(at==='退休後來文前')confine()
    familyTick(g,last)
    if(at==='收到來文後'){
      expect(option(g,'care-pair').disabled).toBeUndefined()
      confine()
    }
    blocked(g,'care-pair')
    if(at==='收到來文後')choose(g,'nurse')
    else{
      choose(g,'care')
      expect(f.arrangement!.careNeed).toBe(5)
    }
    if(at==='退休前'){
      delete q.custody
      checkRetirements(g,2)
      tick(g)
      expect(q.seat).toBeNull()
      expect(f.spouse!.stage).toBe('退休')
    }
  }
})
for(const reason of ['在押','停職'] as const){
  function restrict({q,w}:ReturnType<typeof apart>){
    if(reason==='在押')q.custody={kind:'在押',source:reason,from:w.t}
    else q.restrictions=[{scope:'履職',source:reason,from:w.t}]
  }
  test('幹部配偶'+reason+'時不能新派進修，已收到的來文仍可延後',()=>{
    for(const queued of [false,true]){
      const run=courseWindow(),{g,f}=run
      if(!queued)restrict(run)
      familyTick(g,town(g))
      if(queued){
        expect(pending(g)?.title).toContain('進修')
        restrict(run)
      }
      blocked(g,'course-care')
      blocked(g,'course-help')
      if(queued||pending(g)?.title.includes('進修'))choose(g,'course-later')
      expect(f.spouse!.courseAt).toBeUndefined()
    }
  })
  test('家務已履約，幹部配偶結業時'+reason+'仍不得認列半年培訓',()=>{
    const run=courseWindow(),{g,w,q,f}=run,initial=q.training
    familyTick(g,town(g));choose(g,'course-care')
    g.care+=6
    w.t=37;restrict(run);familyTick(g,town(g))
    expect([q.training,f.spouse!.courseAt,f.arrangement!.misses]).toEqual([initial,undefined,0])
  })
}
test('本人在押時不得新申請團聚或按季探親，仍可保留兩地住所',()=>{
  const {g,w,p,f}=apart()
  f.arrangement!.visits=false
  ask(g)
  p.custody={kind:'在押',source:'本人在押',from:w.t}
  for(const id of ['reunion-self','reunion-spouse','reunion-third','apart'])blocked(g,id)
  choose(g,'semester')
  expect([w.reunion,f.arrangement!.visits]).toEqual([undefined,false])
})
test('本人在押後仍可撤回原先提出的團聚申請',()=>{
  const {g,w,p}=apart()
  ask(g);choose(g,'reunion-self')
  expect(w.reunion).toBeDefined()
  ask(g)
  p.custody={kind:'在押',source:'本人在押',from:w.t}
  choose(g,'reunion-cancel')
  expect(w.reunion).toBeUndefined()
})

test('辭職後待業、顧家和求職回覆當日到齡都停止求職，原公職待遇不恢復',()=>{
  const {g}=apart()
  ask(g);choose(g,'resign-talk');choose(g,'resign-confirm')
  tick(g);tick(g)
  for(const id of ['job-search','job-home','house-cancel']){
    const branch=copy(g),f=home(branch),s=f.spouse!,w=branch.w,q=w.people[s.officer!]
    ask(branch);choose(branch,id)
    q.retire=w.t+1
    s.jobReview=q.retire
    branch.locals[f.home].work=100
    tick(branch)
    expect([s.stage,s.pension,s.salary,s.jobReview,s.application]).toEqual(['退休','無',0,undefined,undefined])
    expect(pending(branch)).toBeNull()
    expect(familyView(me(branch),f,w.t,town(branch)).spouse).toContain('無退休收入')
    f.home=(town(branch)+1)%18
    ask(branch)
    expect(option(branch,'move').detail).toContain('無退休收入')
    expect(option(branch,'job-search')).toBeUndefined()
    choose(branch,'move')
    expect([f.home,s.salary]).toEqual([town(branch),0])
  }
})

test('收到求職來文後可以花錢或周轉，重新核對共同存款才能支付',()=>{
  const {g,w,f}=apart()
  ask(g);choose(g,'resign-talk');choose(g,'resign-confirm')
  tick(g);tick(g);tick(g)
  const loan=copy(g),low=home(loan)
  low.cash=0
  tick(g);tick(loan)
  f.cash=rates(w.t)[1]
  expect(option(g,'job-search').disabled).toBeUndefined()
  step(g,{type:'spend',id:'parents'})
  expect(f.cash).toBe(0)
  expect(pending(g)?.facts.find(v=>v.key==='jointCash')?.value).toBe(money(0))
  expect(option(g,'job-search').disabled).toContain('存款不足')
  expect(()=>choose(g,'job-search')).toThrow()
  expect(f.spouse!.stage).toBe('待業')
  expect(option(loan,'job-search').disabled).toContain('存款不足')
  step(loan,{type:'spend',id:'bridge'})
  expect(option(loan,'job-search').disabled).toBeUndefined()
  const before=low.cash
  choose(loan,'job-search')
  expect(low.cash).toBe(before-Math.round(rates(w.t)[1]/2))
  expect(low.spouse!.stage).toBe('求職')
})

test('同一份平調徵詢，半年內只暫緩平調仍可接提拔，暫緩一般徵詢則兩者都停',()=>{
  const {g,w,p,place}=apart()
  w.nextOffer=0
  const origin=town(g)
  const target=index(w).byPlaceGrade[place][p.grade].find(s=>s.person!==null&&s.person!==w.spouse&&
    w.people[s.person].terms.at(-1)!.from<w.t&&!eligibility(w,p.id,s.id,3))!
  ask(g);choose(g,'reunion-self')
  leave(w,w.people[target.person!])
  w.pending.unshift(w.pending.pop()!)
  tick(g)
  expect(w.offer?.kind).toBe('平調')
  const t=w.t,until=t+12
  for(const id of ['defer','defer-lateral'])expect(option(g,id).detail).toContain(date(until))
  w.deferred={scope:'province',place:origin,until:t+48}
  w.nextTour=t+40
  expect(pending(g)?.facts.filter(f=>['prior','tour'].includes(f.key??''))).toHaveLength(2)
  const general=copy(g)
  choose(general,'defer')
  step(g,parseAction({type:'choose',id:'defer-lateral'}))
  const saved=copy(g)
  expect(offerWait(w,p.grade,t)).toContain(date(until))
  expect(offerWait(w,p.grade+1,t)).toBe('')
  expect(offerWait(general.w,p.grade+1,t)).toContain(date(until))
  expect(offerWait(general.w,p.grade,t)).toContain('一般徵詢')
  expect(offerWait(w,p.grade,until-1)).toContain('暫緩平調')
  expect(offerWait(w,p.grade,until)).toBe('')
  expect(offerWait(general.w,p.grade+1,until)).toBe('')
  for(const s of [saved,g,general]){
    const a=s.w,b=me(s)
    expect(a.deferred).toEqual({scope:'province',place:origin,until:t+48})
    expect(a.nextTour).toBe(t+40)
    const waits=offerTerms(a)
    expect(intentView(s).limits).toEqual(waits)
    expect(waits.find(x=>x.key==='prior')?.value).toContain(date(t+48))
    expect(waits.find(x=>x.key==='tour')?.value).toContain(date(t+40))
    expect(reunionWait(a,b,place)).toContain(date(until))
    step(s,{type:'preference',value:'爭取交流'})
    expect(offerWait(a,b.grade,t)).toContain(date(until))
    expect(destinationWait(a,origin,t)).toBe('')
    expect(destinationWait(a,regionId('gd-guangning'),t)).toContain(date(t+48))
    expect(destinationWait(a,regionId('gd-guangning'),t+48)).toBe('')
    // 複核原平調後，騰出同一個本地副科實缺，按相同年資與成績走提名。
    tick(s)
    Object.assign(b,{merit:96,skill:96,trust:96,integrity:96,training:12,inGrade:-80})
    recordResult(b,t-30,b.field,true,true)
    recordResult(b,t-3,b.field,true,true)
    const job=index(a).byPlaceGrade[origin][1].find(x=>x.person!==null&&!x.party&&x.field===b.field)!
    leave(a,a.people[job.person!])
    a.pending.unshift(a.pending.pop()!)
    a.aim={kind:'職位',key:'promote',seat:job.id,place:origin,since:a.t,from:a.t,until:a.t+12}
    expect(eligibility(a,b.id,job.id,a.t+3)).toBe('')
    expect(!!postOpportunity(a,b,job,until).blocked).toBe(s===general)
    tick(s)
    expect(a.offer?.kind).toBe(s===general?undefined:'提拔')
    if(a.offer){
      expect(a.offer.seat).toBe(job.id)
      expect(option(s,'defer-lateral')).toBeUndefined()
      expect(()=>choose(s,'defer-lateral')).toThrow()
    }
  }
  expect(saved.w.offer).toEqual(g.w.offer)
})
