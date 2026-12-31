import {beforeAll,expect,test} from 'vitest'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'
import {display} from '../packages/career/view.ts'
import {defaults} from '../packages/career/api.ts'
import {blocsView,blocSupport} from '../packages/career/blocs.ts'
import {dealsView} from '../packages/career/deals.ts'
import {lodge} from '../packages/career/cases.ts'
import {officer,record,tenure,unit} from '../packages/career/events.ts'
import {cashOf,contractor} from '../packages/career/finance.ts'
import {rates,salary} from '../packages/career/family.ts'
import {parseAction,parseSetup,pending,start,step} from '../packages/career/game.ts'
import {careWarning} from '../packages/career/household.ts'
import type {Game} from '../packages/career/life.ts'
import {regionKey,retireTick} from '../packages/career/officials.ts'
import {resumeOffice} from '../packages/career/sanctions.ts'
import {answerExit,checkRetirements,exitAction,exitTick,exitView,minimumMonths,type ExitAction} from '../packages/career/separation.ts'
import {home,me,town} from '../packages/career/society.ts'
import {civilDay,dayLabel,firstDay,periodOf} from '../packages/career/time.ts'
import {venturesView} from '../packages/career/ventures.ts'
import {diagnose} from '../packages/career/vitality.ts'

let snap:string
beforeAll(()=>{snap=JSON.stringify(start({...defaults,year:1991,route:'提前退休',seed:323}))},120000)
const fresh=():Game=>JSON.parse(snap)
const advance=(g:Game,ticks=240)=>step(g,{type:'advance',ticks})
const option=(g:Game,mode:ExitAction['mode'])=>exitView(g).options.find(o=>o.action.mode===mode)?.action
function file(g:Game,mode:ExitAction['mode']){
  const action=option(g,mode)
  expect(action).toBeTruthy()
  step(g,parseAction(action))
}
const period=(day:string)=>periodOf(civilDay(day))

test('同一份前史，兩種申請。准予和交接分期，原件留存，只有退休者從次月領待遇',()=>{
  const a=fresh(),b=start({...defaults,year:1991,route:'辭職下海',seed:323})
  const seat=me(a).seat!,t=a.w.t
  expect(me(a)).toEqual(me(b))
  expect(home(a)).toEqual(home(b))
  for(const g of [a,b]){
    const p=me(g)
    expect(p.name).toBe('田志富')
    expect(tenure(g.w,p)).toBeTruthy()
    file(g,g===a?'提前退休':'辭去公職')
    expect(p.seat).toBe(seat)
    expect(g.visits).toHaveLength(1)
    expect(g.energy).toBe(83)
    expect(g.exit.request?.deadline).toBe(g===b?firstDay(t+6):undefined)
    advance(g)
    expect(g.w.t).toBe(t+1)
    expect(g.exit.request?.stage).toBe('交接')
    expect(option(g,'撤回申請')).toBeUndefined()
    expect(g.w.seats[seat].person).toBe(p.id)
    advance(g)
    expect(g.w.t).toBe(t+2)
    expect(p.seat).toBeNull()
    expect(g.w.seats[seat].opening?.previous).toBe(p.id)
    expect(tenure(g.w,p)).toBeUndefined()
    expect(tenure(g.w,p,t)).toBeTruthy()
    expect(g.legacy.registered[p.id]).toBe(t+2)
    expect(g.ended).toBe(false)
    expect(g.exit.entries.every(e=>g.book.facts[e.source].subject===p.id)).toBe(true)
    expect(()=>step(g,{type:'meeting',mode:'逐案親議'})).toThrow('履職')
    expect(()=>advance(g,1)).not.toThrow()
  }
  expect(me(a).departure?.reason).toBe('提前退休')
  expect(me(b).resigned).toBe(t+2)
  expect(me(b).pension).toBeUndefined()
  const pension=me(a).pension!
  expect(pension).toMatchObject({from:t+4,permille:900,service:36})
  expect(salary(me(a),pension.from-1,town(a))).toBe(0)
  expect(salary(me(a),pension.from,town(a))).toBeGreaterThan(0)
  expect(salary(me(b),pension.from,town(b))).toBe(0)
  const funds=home(b).cash,self=officer(me(b).id),reserve=cashOf(b,self),base=rates(b.w.t)[0]
  const partner=b.kin.people.find(k=>k.role==='配偶')!,other=cashOf(b,partner.id)
  const proposal=venturesView(b).options.find(o=>o.action.mode==='分帳')!.action
  step(b,parseAction(proposal))
  expect(cashOf(b,self)).toBe(reserve+2*base)
  expect(cashOf(b,partner.id)).toBe(other+2*base)
  expect(home(b).cash).toBe(funds-4*base)
  expect(()=>step(b,proposal)).toThrow()
  const action=venturesView(b).options.find(o=>o.action.mode==='創業')!.action
  step(b,parseAction(action))
  expect(b.ventures.firms).toHaveLength(1)
  expect(home(b).cash).toBe(funds-4*base)
  expect(cashOf(b,self)).toBe(reserve)
  expect(cashOf(b,b.ventures.firms[0].id)).toBe(2*base)
  expect(()=>step(b,action)).toThrow()
  expect(b.ventures.firms).toHaveLength(1)
},30000)

test('退休或辭職後仍能終止本人原約、具名反映。不能再商議聲援或重複反映',()=>{
  for(const mode of ['提前退休','辭去公職'] as const){
    const g=fresh(),p=me(g),seat=p.seat!,request=dealsView(g).requests.find(r=>r.kind==='資源分配')!
    step(g,parseAction({type:'deal',mode:'提議',id:request.id,version:g.w.t,partner:contractor(g).id,
      benefit:officer(p.id),form:'承諾',demand:'事成酬謝',cents:0}))
    const id=blocsView(g).items[0].id,original=structuredClone(g.book.facts['bloc:join:'+id])
    const options=()=>blocsView(g).items.find(i=>i.id===id)!.options.map(o=>o.id)
    expect(options()).toContain('爭取聲援')
    file(g,mode)
    advance(g,1)
    advance(g,1)
    expect(p.seat).toBeNull()
    expect(blocSupport(g,p.id,seat)).toBe(0)
    expect(options()).toEqual(['停止互助','具名反映'])
    const visits=g.visits.length,energy=g.energy
    for(const mode of ['讓出聲援','爭取聲援','探詢近況'] as const)
      expect(()=>step(g,{type:'bloc',mode,id})).toThrow('履職')
    p.additionalCustody=[{kind:'在押',from:g.w.t,source:'另案羈押'}]
    expect(options()).toEqual([])
    expect(()=>step(g,{type:'bloc',mode:'停止互助',id})).toThrow('人身受限')
    delete p.additionalCustody
    if(mode==='提前退休'){
      step(g,{type:'bloc',mode:'停止互助',id})
      expect(options()).toEqual(['具名反映'])
      expect(()=>step(g,{type:'bloc',mode:'停止互助',id})).toThrow()
    }
    step(g,{type:'bloc',mode:'具名反映',id})
    expect(options()).toEqual([])
    const row=dealsView(g).rows.find(r=>r.id===id)!
    expect(row.actions).not.toContain('反映線索')
    expect(()=>step(g,{type:'deal',mode:'反映線索',id,version:row.version})).toThrow()
    const cost=mode==='提前退休'?2:1
    expect([g.visits.length,g.energy]).toEqual([visits+cost,energy-2*cost])
    expect(g.book.facts['bloc:join:'+id]).toEqual(original)
    expect(g.book.facts['bloc:exit:'+id].links).toContain(original.id)
  }
},30000)

test('撤回即失效，舊文書不能重送，未獲授權的交接不能偽造',()=>{
  const g=fresh(),a=option(g,'提前退休')!
  step(g,a)
  file(g,'撤回申請')
  expect(()=>step(g,a)).toThrow()
  expect(g.visits).toHaveLength(2)
  expect(me(g).handover).toBeUndefined()
  expect(g.exit.entries).toHaveLength(2)
  expect(()=>parseAction({...a,allow:true})).toThrow()
  expect(()=>parseSetup({...defaults,route:'辭職下海'})).toThrow()
  expect(()=>parseSetup({...defaults,mortality:'不死'})).toThrow()
  expect(()=>step(g,{type:'after',years:1})).toThrow('在世')
})

test('卸下本職保留人事關係，另任需要合適空缺，不能原地復職或代舊席決策',()=>{
  const g=fresh(),p=me(g),seat=g.w.seats[p.seat!]
  file(g,'卸任')
  advance(g)
  advance(g)
  expect(p.awaitingPost?.former).toBe(seat.id)
  expect(p.departure?.reason).toBe('卸任')
  expect(p.pension).toBeUndefined()
  expect(venturesView(g).options).toHaveLength(0)
  expect(resumeOffice(g,p.id,seat.id)).toBe(false)
  const alt=g.w.seats.find(s=>s.id!==seat.id&&s.grade===p.grade&&s.place===seat.place&&!s.party&&s.person!==null)!
  expect(resumeOffice(g,p.id,alt.id)).toBe(false)
  // 單獨製造同地同級的下一期空缺。
  const old=g.w.people[alt.person!]
  g.w.t++
  old.seat=alt.person=null
  old.terms.at(-1)!.to=g.w.t
  alt.opening={previous:old.id,since:g.w.t,next:g.w.t+1,agent:null,expires:g.w.t+6}
  g.w.pending.push(alt.id)
  expect(resumeOffice(g,p.id,alt.id)).toBe(true)
  exitTick(g)
  expect(p.terms.at(-1)).toMatchObject({seat:alt.id,from:g.w.t})
  expect(g.exit.entries.at(-1)?.text).toContain('重新任職')
  expect(g.w.seats[seat.id].person).toBeNull()
})

test('離職審計可提出書面異議，復核與申訴不自動交接，補核後再批',()=>{
  const g=fresh(),p=me(g)
  g.w.t=period('2021-05-01')
  p.retire=g.w.t+80
  p.birth=p.retire-60*24
  g.exit.auditUntil=g.w.t+3
  expect(option(g,'提前退休')).toBeUndefined()
  exitAction(g,option(g,'辭去公職')!)
  expect(g.exit.request!.deadline).toBe(firstDay(g.w.t)+90)
  g.w.t++
  exitTick(g)
  expect(pending(g)?.body).toContain('審計')
  expect(pending(g)?.facts.at(-1)?.value).toBe(dayLabel(firstDay(g.w.t)+30))
  expect(()=>advance(g)).toThrow('決定')
  const review=pending(g)!.options[0].id
  answerExit(g,review)
  expect(()=>answerExit(g,review)).toThrow()
  g.w.t++
  exitTick(g)
  expect(g.exit.request?.deadline).toBe(firstDay(g.w.t)+15)
  const appeal=pending(g)!.options[0]
  expect(appeal.title).toBe('提起申訴')
  answerExit(g,appeal.id)
  expect(p.seat).not.toBeNull()
  g.w.t++
  exitTick(g)
  expect(g.exit.request?.stage).toBe('交接')
  expect(p.seat).not.toBeNull()
})

test('一般工作年限、距到齡不足五年與機關最低服務年限分開核對',()=>{
  const g=fresh(),p=me(g)
  g.w.t=period('2022-06-01')
  p.sex='男'
  p.birth=g.w.t+120-60*24
  p.retire=g.w.t+120
  p.entered=g.w.t-20*24
  expect(option(g,'提前退休')).toBeUndefined()
  g.w.t++
  expect(option(g,'提前退休')).toBeDefined()
  p.entered=g.w.t-20*24+1
  expect(option(g,'提前退休')).toBeUndefined()
  p.entered=g.w.t-30*24
  expect(option(g,'提前退休')).toBeDefined()
  p.entered=g.w.t-2*24
  expect(exitView(g).detail.join()).toContain('最低服務年限尚差 3 年')
  g.w.t=period('1993-09-16')
  p.entered=g.w.t-30*24
  expect(option(g,'提前退休')).toBeUndefined()
  g.w.t++
  expect(option(g,'提前退休')).toBeDefined()
})

test('延退按出生月計，不能早於原齡、繳費門檻及三個月書面告知',()=>{
  const g=fresh(),p=me(g)
  expect(retireTick(period('1965-01-01'),'男',2)).toBe(period('2025-02-01'))
  expect(retireTick(period('1970-05-01'),'女',2)).toBe(period('2025-07-01'))
  expect(retireTick(period('1960-02-01'),'女',3)).toBe(period('2015-02-01'))
  expect(retireTick(period('1960-03-01'),'女',3)).toBe(period('2020-03-01'))
  expect(retireTick(period('1980-01-01'),'男',2)).toBe(period('2043-01-01'))
  expect([2029,2030,2039,2040].map(minimumMonths)).toEqual([180,186,240,240])
  g.w.t=period('2029-10-01')
  p.birth=period('1970-01-01')
  p.sex='男'
  p.retire=retireTick(p.birth,p.sex,p.grade)
  g.exit.contribution=182
  expect(option(g,'彈性提前退休')).toBeUndefined()
  g.exit.contribution++
  exitAction(g,option(g,'彈性提前退休')!)
  expect(g.exit.request?.retire).toBe(period('2030-01-01'))
  g.w.t++
  exitTick(g)
  expect(g.exit.request?.handover).toBe(period('2030-01-01'))
})

test('暫時住院不等於病退。持續失能滿一年再行鑑定',()=>{
  const g=fresh(),p=me(g)
  diagnose(g,p.id,{condition:'腦血管疾病',severity:95})
  expect(option(g,'病退鑑定')).toBeUndefined()
  p.vital!.disability!.from-=24
  exitAction(g,option(g,'病退鑑定')!)
  g.w.t++
  exitTick(g)
  expect(g.exit.request?.medical).toBe('病退')
  g.w.t++
  exitTick(g)
  expect(p.departure?.reason).toBe('病退')
  expect(p.seat).toBeNull()
})

test.each(['本案','另案','未拘束'] as const)('核准彈性提前退休後再次審查交接資格及待遇 · %s',mode=>{
  const g=fresh(),p=me(g)
  g.w.t=period('2029-10-01')
  p.birth=period('1970-01-01');p.sex='男'
  p.retire=retireTick(p.birth,p.sex,p.grade)
  g.exit.contribution=183
  exitAction(g,option(g,'彈性提前退休')!)
  g.w.t++;exitTick(g)
  expect(g.exit.request?.stage).toBe('交接')
  const from=g.w.t=period('2030-01-01')
  const order={kind:'在押' as const,source:'拘束',from,until:from+2}
  if(mode==='本案')p.custody=order
  if(mode==='另案'){
    p.custody={...order,source:'已解除',from:from-2,until:from}
    p.additionalCustody=[order]
  }
  exitTick(g)
  if(mode==='未拘束'){
    expect(p.departure?.reason).toBe('提前退休')
    expect(p.pension).toBeDefined()
    return
  }
  expect(p.departure??p.pension).toBeUndefined()
  expect(p.seat).not.toBeNull()
  expect(salary(p,from,town(g))).toBe(0)
  expect(g.exit.entries.at(-1)?.text).toContain('拘束')
  expect(option(g,'提前退休')).toBeUndefined()
  g.w.t=from+2
  exitTick(g)
  expect(p.departure?.reason).toBe('提前退休')
  expect(p.departure?.at).toBe(from+2)
})
test('到齡時另案仍在押，保留原到齡時點，解除後不重排；有效考驗不領原職全薪',()=>{
  const g=fresh(),p=me(g),t=g.w.t
  p.retire=t
  g.w.departures[t]=[p.id]
  p.additionalCustody=[{kind:'在押',source:'另案',from:t,until:t+1}]
  checkRetirements(g,t)
  expect([p.retirementHeld,p.retire]).toEqual([t,t+1])
  checkRetirements(g,t+1)
  expect(p.retire).toBe(t+1)
  const pay=salary(p,t+1,town(g))
  expect(pay).toBeGreaterThan(0)
  p.additionalProbation=[{source:'考驗',from:t+1,until:t+3,months:1}]
  expect(salary(p,t+1,town(g))).toBe(0)
  expect(salary(p,t+3,town(g))).toBe(pay)
})
test.each([2,3,5])('病退鑑定看複查後持續失能，復健 %i 次不構成單獨否決事由',n=>{
  const g=fresh(),p=me(g)
  diagnose(g,p.id,{condition:'腦血管疾病',severity:95})
  const d=p.vital!.disability!
  d.from-=24;d.rehab=n
  exitAction(g,option(g,'病退鑑定')!)
  g.w.t++;exitTick(g)
  expect(g.exit.request?.medical).toBe('病退')
})
test('治療後已解除失能，不能沿用原核准辦理病退',()=>{
  const g=fresh(),p=me(g)
  diagnose(g,p.id,{condition:'腦血管疾病',severity:95})
  p.vital!.disability!.from-=24
  exitAction(g,option(g,'病退鑑定')!)
  g.w.t++;exitTick(g)
  delete p.vital!.disability
  g.w.t++;exitTick(g)
  expect(p.departure).toBeUndefined()
  expect(g.exit.request?.stage).toBe('駁回')
})

test('配偶未同意、家庭負債或餘額不足，均不得動共同積蓄出資，半年內不反覆請求',()=>{
  for(const reason of ['關係','欠款','餘額']){
    const g=fresh(),f=home(g),p=me(g)
    file(g,'辭去公職')
    advance(g);advance(g)
    if(reason==='關係')f.arrangement!.trust=38
    if(reason==='欠款')f.debt=f.cash
    if(reason==='餘額')f.cash=4*rates(g.w.t)[0]
    const partner=g.kin.people.find(k=>k.role==='配偶')!
    const funds=()=>[f.cash,cashOf(g,officer(p.id)),cashOf(g,partner.id)]
    const before=funds()
    const proposal=()=>venturesView(g).options.find(o=>o.action.mode==='分帳')
    step(g,parseAction(proposal()!.action))
    expect(funds()).toEqual(before)
    expect(g.ventures.division?.accepted).toBe(false)
    expect(proposal()).toBeUndefined()
    expect(g.ventures.records.at(-1)?.text).toContain('沒有同意')
  }
})

test('收到反映仍可申請，立案期間暫緩到齡，未結每期續排，結案後只交接一次',()=>{
  const g=fresh(),p=me(g),w=g.w,t=w.t=period('2021-01-01')
  const place=town(g),agency=unit('監察機關'),fact='機關反映'
  p.retire=t+1
  w.departures[t+1]=[p.id]
  record(g,{id:fact,at:t,place:regionKey(place),kind:'正式反映',actors:[agency],text:'原任地財物往來待核。',subject:p.id,
    issue:'利益交換'},[agency])
  const file=lodge(g,{subject:p.id,place,at:t,fact,mandatory:true,cause:'舉報',issue:'利益交換'})
  expect(file.routes.at(-1)?.agency.kind).toBe('國家監察')
  expect(option(g,'辭去公職')).toBeDefined()
  checkRetirements(g,t+1)
  expect(p.retire).toBe(t+1)
  file.filed=t
  file.stage='調查'
  expect(option(g,'辭去公職')).toBeUndefined()
  for(let next=t+1;next<=t+2;next++){
    checkRetirements(g,next)
    expect(p.retire).toBe(next+1)
    expect(p.retirementHeld).toBe(t+1)
    expect(w.departures[next+1].filter(id=>id===p.id)).toHaveLength(1)
    w.t=next
    exitTick(g)
  }
  expect(g.exit.entries.filter(e=>e.text.includes('原定'))).toHaveLength(1)
  file.stage='結案'
  checkRetirements(g,t+3)
  expect(p.retire).toBe(t+3)
  expect(w.departures[t+3].filter(id=>id===p.id)).toHaveLength(1)
})

function to(g:Game,stop:number){
  for(let n=0;n<150&&!g.ended&&g.w.t<stop;n++){
    const d=pending(g)
    if(d)step(g,{type:'choose',id:d.options.find(x=>!x.disabled)!.id})
    else advance(g,stop-g.w.t)
  }
  expect(g.w.t).toBe(stop)
}
test('辭職後原工作仍回查，可以成家、實際照顧長輩，父母去世不再匯款',()=>{
  const g=start(defaults),p=me(g),f=home(g)
  advance(g,1)
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  const original=g.projects[0]
  file(g,'辭去公職')
  to(g,3)
  expect(p.resigned).toBe(3)
  f.nextMarriage=4
  advance(g,1)
  expect(pending(g)?.options.some(o=>o.id==='marry')).toBe(true)
  step(g,{type:'choose',id:'marry'})
  f.nextCare=5
  advance(g,1)
  step(g,{type:'choose',id:'care'})
  to(g,Math.max(original.due,17))
  expect(original.result).toBeTruthy()
  expect(g.log.some(line=>line.text.includes('依約完成長輩照護'))).toBe(true)
  for(const k of g.kin.people)if(k.role==='父親'||k.role==='母親')k.dead=g.w.t
  const cash=f.cash
  expect(()=>step(g,{type:'spend',id:'parents'})).toThrow('已故')
  expect(f.cash).toBe(cash)
  expect(p.seat).toBeNull()
},15000)

function careAfterLeave(status:'停權'|'提前退休'){
  const g=fresh(),p=me(g),f=home(g)
  g.start.difficulty=g.w.difficulty='寫實'
  if(status==='提前退休'){
    file(g,'提前退休')
    advance(g)
    advance(g)
    expect(p.departure?.reason).toBe('提前退休')
    expect(p.seat).toBeNull()
  }else{
    p.restrictions=[{scope:'履職',from:g.w.t,until:g.w.t+24,source:'暫停履職'}]
    expect(p.seat).not.toBeNull()
  }
  // 同住，排除季末探親；同一半月答應照護長輩和陪伴家人。
  f.home=town(g)
  f.arrangement!.visits=false
  f.nextCare=g.w.t+2
  to(g,f.nextCare)
  const elder=pending(g)!.options.find(o=>o.id==='care')!
  step(g,{type:'choose',id:elder.id})
  step(g,{type:'spend',id:'together'})
  const family=pending(g)!.options.find(o=>o.id==='house-repair')!
  step(g,{type:'choose',id:family.id})
  expect(g.promise).toBe(g.w.t+12)
  expect(f.arrangement!.repair).toBe(g.promise)
  expect(()=>step(g,{type:'plan',focus:'照顧家庭',schedule:[]})).toThrow('履職')
  return {g,details:[elder.detail,family.detail]}
}

test.each(['停權','提前退休'] as const)('寫實檔%s後不能自行排班，月底各留一格給同日到期的兩份承諾',status=>{
  const {g,details}=careAfterLeave(status),a=home(g).arrangement!,t=g.w.t
  const credits:number[][]=[]
  for(let month=1;month<=6;month++){
    g.visits.push(-1)
    to(g,t+month*2-1)
    credits.push([g.care,a.careAt])
    to(g,t+month*2)
    expect([g.care,a.careAt]).toEqual(credits.at(-1))
  }
  expect.soft(details.join('')).not.toMatch(/自行排入|自己排入|照顧家庭方針/)
  expect.soft(credits).toEqual([[1,1],[2,2],[3,3],[4,4],[5,5],[5,6]])
  expect(g.log.some(line=>line.text.includes('依約完成長輩照護'))).toBe(true)
  expect(g.log.some(line=>line.text.includes('依約完成陪伴約定'))).toBe(true)
},15000)

test('交職後兩份承諾只剩一個空格時不重算，時段全滿或其後在押均不補記',()=>{
  const {g}=careAfterLeave('提前退休'),a=home(g).arrangement!,t=g.w.t
  g.visits.push(-1,-1)
  to(g,t+2)
  expect([g.care,a.careAt]).toEqual([1,0])
  g.visits.push(-1,-1,-1)
  expect(careWarning(g)).toContain('時段已滿')
  to(g,t+4)
  expect([g.care,a.careAt]).toEqual([1,0])
  me(g).custody={kind:'在押',from:g.w.t,until:t+10,source:'羈押決定'}
  expect(careWarning(g)).toBe('')
  to(g,t+9)
  expect([g.care,a.careAt]).toEqual([1,0])
},15000)

test('幹部夫妻中一人離任，終止舊團聚調動，配偶的任期不變',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'}),p=me(g),q=g.w.people[g.w.spouse!]
  const seat=q.seat
  g.nextWork=30
  file(g,'辭去公職')
  advance(g)
  g.w.reunion={who:'雙方',place:5,until:g.w.t+24}
  advance(g)
  expect(p.departure?.reason).toBe('辭職')
  expect(q.seat).toBe(seat)
  expect(g.w.reunion).toBeUndefined()
  expect(home(g).changes.some(([,text])=>text.includes('結束原團聚'))).toBe(true)
})

test('1991／323 提前退休後重病，一次推進一年在首次失能停下，下一次不因同病反覆中斷',()=>{
  const g=fresh()
  file(g,'提前退休')
  advance(g)
  advance(g)
  expect(me(g).departure?.reason).toBe('提前退休')
  diagnose(g,me(g).id,{condition:'腦血管疾病',severity:84})
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-basic'))!.id})
  const slow=freshCopy(g)
  for(let i=0;i<24&&!me(slow).vital?.disability&&!slow.ended&&!pending(slow);i++)advance(slow,1)
  expect(me(slow).vital?.disability?.from).toBe(slow.w.t)
  advance(g,24)
  expect(g.w.t).toBe(slow.w.t)
  expect(me(g).vital).toEqual(me(slow).vital)
  expect(g.ended).toBe(false)
  advance(g,24)
  expect(g.w.t).toBeGreaterThan(slow.w.t+1)
  function freshCopy(state:Game):Game{return JSON.parse(JSON.stringify(state))}
})

test('提前退休完成交接後保留難度，撤去履職意向及考察提示',()=>{
  const g=fresh(),book=release(rebuild(approved()))
  const before=display(g,book)
  expect(before.bio.find(f=>f.label==='難度與去向')?.value).toContain(g.w.preference)
  expect(before.me.bio.some(f=>f.label==='目前意向')).toBe(true)
  step(g,before.exit.options.find(o=>o.action.mode==='提前退休')!.action)
  advance(g)
  advance(g)
  const after=display(g,book)
  expect(after.active).toBe(false)
  expect(after.bio.find(f=>f.label==='難度')?.value).toBe(g.w.difficulty)
  expect([...after.bio,...after.me.bio].filter(f=>/去向|意願|意向|培養動向|暫緩安排/.test(f.label))).toEqual([])
})
