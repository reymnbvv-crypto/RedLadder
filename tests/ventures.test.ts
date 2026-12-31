import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {biography} from '../packages/career/biography.ts'
import {lodge} from '../packages/career/cases.ts'
import {progressDeals} from '../packages/career/deals.ts'
import {businessAction,enterpriseTick,enterpriseValue} from '../packages/career/enterprise.ts'
import {estateAfter,settleEstate} from '../packages/career/estate.ts'
import {known,officer,record} from '../packages/career/events.ts'
import {findings,investigate} from '../packages/career/evidence.ts'
import {money,moneyFlow,rates} from '../packages/career/family.ts'
import {cashOf} from '../packages/career/finance.ts'
import {start} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {leave,province} from '../packages/career/officials.ts'
import {home,me,meet,town} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {answerVenture,businessAfter,businessSuccessor,liquidateVenture,settleVentureDebt,
  ventureAssets,ventureDecision,ventureRestriction,venturesAction,venturesSchema,venturesTick,venturesView,
  type VenturesAction} from '../packages/career/ventures.ts'

const opening=JSON.stringify(start({...defaults,married:true,background:'經商家庭',party:true}))
const period=(iso:string)=>periodOf(civilDay(iso))
const fresh=():Game=>JSON.parse(opening)
const person=(g:Game)=>officer(me(g).id)
const parent=(g:Game)=>g.kin.people.find(k=>k.role==='父親')!
const belonging=(g:Game)=>cashOf(g,person(g))
const firm=(g:Game,n=0)=>g.ventures.firms[n]
const wallet=(g:Game,n=0)=>g.finance.traders.find(c=>c.id===firm(g,n).id)!
const choice=(g:Game,mode:VenturesAction['mode'],title='')=>venturesView(g).options.find(o=>o.action.mode===mode&&o.label.includes(title))
function act(g:Game,mode:VenturesAction['mode'],title=''){
  const o=choice(g,mode,title)
  if(!o)throw Error('缺少 '+mode+' '+title)
  venturesAction(g,o.action)
}
function funded(g:Game,date='2021-03-01'){
  g.w.t=period(date)
  const [base]=rates(g.w.t)
  home(g).arrangement!.own=base*32
  parent(g).trust=100
  parent(g).cash=base*4
  return base
}
function leaveOffice(g:Game,reason:'退休'|'辭職'|'提前退休'='辭職'){
  const p=me(g),seat=leave(g.w,p)
  p.departure={at:g.w.t,reason}
  if(reason==='辭職')p.resigned=g.w.t
  return seat
}
function death(g:Game){
  const p=me(g)
  p.death={at:g.w.t,source:'death',cause:'病故'}
  record(g,{id:'death',at:g.w.t,subject:p.id,actors:[person(g)],kind:'死亡',text:'死亡登記。'})
}
function tick(g:Game,advance:number){
  g.w.t+=advance
  venturesTick(g)
}
const state=(g:Game)=>JSON.stringify([g.ventures,g.finance,g.enterprise,g.book,home(g),g.kin])

test('公職仍在，借名經營須留下本人任期、出資原件與本人知情，依法調查後才可認定',()=>{
  const g=fresh(),p=me(g),base=funded(g),before=belonging(g)
  expect(choice(g,'創業')).toBeUndefined()
  const proposal=choice(g,'變相經營')!.action
  expect(()=>venturesSchema.parse({...proposal,cents:1})).toThrow()
  expect(()=>venturesAction(g,{...proposal,mode:'創業'})).toThrow()
  venturesAction(g,proposal)
  const c=firm(g),source=g.book.facts[c.source]
  expect(source).toMatchObject({kind:'違規經商',subject:p.id,office:{holder:person(g)},conduct:{role:'經營'}})
  expect(g.book.facts[source.links![0]].payment).toMatchObject({from:person(g),to:c.id,cents:base})
  expect(known(g,person(g),c.source)[0].how).toBe('親歷')
  expect(belonging(g)).toBe(before-base)
  const prior=state(g)
  expect(()=>venturesAction(g,proposal)).toThrow()
  expect(venturesView(g)).toEqual(venturesView(g))
  expect(state(g)).toBe(prior)
  const f=lodge(g,{subject:p.id,place:town(g),at:g.w.t,cause:'審計',issue:'違規經商',mandatory:true,fact:c.source})
  f.stage='初核'
  expect(findings(g,f)[0].liability).toBe('未證實')
  investigate(g,f,'職權')
  expect(findings(g,f)[0]).toMatchObject({liability:'違規經商',conductAt:g.w.t,proceeds:0})
})
test('暫行條例按原機關隸屬與辭職日判斷，核准前後分開，退休不套辭職限制',()=>{
  const g=fresh()
  funded(g,'1994-02-01')
  me(g).trust=me(g).integrity=90
  const s=leaveOffice(g)
  const original={mode:'受聘' as const,affiliate:s.id,field:s.field,place:s.place}
  expect(ventureRestriction(g,original).risk).toBe('須核准')
  expect(ventureRestriction(g,{...original,affiliate:s.id+1}).risk).toBe('一般')
  const old=choice(g,'受聘','原機關')!.action
  act(g,'請准')
  tick(g,1)
  expect(ventureRestriction(g,original).risk).toBe('須核准')
  tick(g,1)
  expect(ventureRestriction(g,original).risk).toBe('一般')
  expect(()=>venturesAction(g,old)).toThrow()
  act(g,'受聘','原機關')
  expect(g.book.facts[g.ventures.jobs[0].source].links).toContain(g.ventures.approval!.source)
  const h=fresh()
  funded(h,'1994-02-01')
  leaveOffice(h,'退休')
  expect(choice(h,'請准')).toBeUndefined()
  expect(ventureRestriction(h,original).risk).toBe('一般')
})
test('2006 年、2019 年切換兩年與三年，調動前業務按 2020 年規定回查，離職後不得冒用職權',()=>{
  for(const [date,until] of [['2005-12-16',0],['2006-01-01',48],['2019-06-01',72]] as const){
    const g=fresh()
    funded(g,date)
    const s=leaveOffice(g,'提前退休')
    const prior=g.w.seats.find(a=>a.grade===3&&!a.chief&&!a.party&&a.title.includes('處副處長'))!
    me(g).terms.at(-1)!.seat=prior.id
    const offer={mode:'受聘' as const,field:prior.field,place:prior.place}
    const check=ventureRestriction(g,offer)
    expect(check.risk).toBe(until?'衝突':'一般')
    if(until){
      expect(check.until).toBe(g.w.t+until)
      g.w.t+=until
      expect(ventureRestriction(g,offer).risk).toBe('一般')
    }
    expect(s.person).toBeNull()
    expect(choice(g,'申報')).toBeUndefined()
  }
  const g=fresh()
  funded(g)
  const p=me(g),s=leaveOffice(g)
  const previous=g.w.seats.find(a=>a.chief&&province[a.place]!==province[s.place])!
  p.terms[0].from=g.w.t-71
  p.terms.unshift({seat:previous.id,from:g.w.t-90,to:g.w.t-71,reason:'調任'})
  const job={mode:'受聘' as const,field:previous.field,place:previous.place}
  expect(ventureRestriction(g,job)).toMatchObject({risk:'衝突',until:g.w.t+72,report:true})
  p.terms[0].to=p.terms[1].from=g.w.t-72
  expect(ventureRestriction(g,job)).toMatchObject({risk:'一般',until:g.w.t+48})
  act(g,'受聘','本地')
  expect(g.book.facts[g.ventures.jobs[0].source].office).toBeUndefined()
  act(g,'申報')
  expect(choice(g,'申報')).toBeUndefined()
  tick(g,24)
  expect(choice(g,'申報')).toBeDefined()
  tick(g,24)
  expect(choice(g,'申報')).toBeUndefined()
})
test('離任監察官依實際資格與卸任時間獨立計期，異地聘任仍查案件關聯',()=>{
  const g=fresh()
  funded(g,'2024-05-01')
  const s=leaveOffice(g,'退休'),p=me(g),post={kind:'國家監察',qualified:true,until:g.w.t-5}
  Object.assign(g,{inspectionCareer:{profiles:{[p.id]:{terms:[post]}}}})
  const offer={mode:'受聘' as const,caseWork:true,field:'案件諮詢',place:s.place}
  expect(ventureRestriction(g,offer)).toMatchObject({risk:'衝突',until:post.until+72})
  post.qualified=false
  expect(ventureRestriction(g,offer).risk).toBe('一般')
  post.qualified=true
  g.w.t=post.until+72
  expect(ventureRestriction(g,offer).risk).toBe('一般')
})

test('辭職後自資、借貸、競標、年報及退資各沿一個公司帳，不能重送或偽造價格',()=>{
  const g=fresh(),base=funded(g),before=belonging(g)
  leaveOffice(g)
  g.orders.企業='逐案親議'
  expect(choice(g,'創業','異地')!.description).toContain(moneyFlow('本人帳',before,-2*base))
  const stale=choice(g,'創業','異地')!.action
  act(g,'創業','異地')
  const c=firm(g),acct=wallet(g)
  expect(ventureAssets(g)).toEqual({equity:base*2,unlimitedDebt:0,limitedDebt:0})
  expect(acct.cash+belonging(g)).toBe(before)
  expect(enterpriseValue(g)).toBe(0)
  expect(g.holdings.items).toHaveLength(0)
  expect(()=>venturesAction(g,stale)).toThrow()
  const proposal=choice(g,'借款')!
  expect(proposal.description).toContain(moneyFlow('企業現金',2*base,2*base))
  expect(proposal.description).toContain('企業負債 +'+money(2*base))
  act(g,'借款')
  expect(acct.cash).toBe(4*base)
  expect(ventureAssets(g).equity).toBe(2*base)
  act(g,'技改')
  act(g,'競標')
  expect(acct.cash).toBe(3*base-Math.ceil(base/4))
  expect(choice(g,'競標')).toBeUndefined()
  expect([0,base]).toContain(c.order)
  expect(choice(g,'公開接洽')!.description).toContain(moneyFlow('企業現金',acct.cash,-Math.ceil(base/5)))
  act(g,'公開接洽')
  expect(acct.cash).toBe(3*base-Math.ceil(base/4)-Math.ceil(base/5))
  expect(g.deals.rows.some(d=>d.partner===c.id)).toBe(false)
  tick(g,24)
  const after=state(g)
  tick(g,0)
  expect(state(g)).toBe(after)
  expect(c.order).toBe(0)
  const review=ventureDecision(g)!
  expect(review.options[0].id).toMatch(/^venture-/)
  expect(()=>answerVenture(g,review.options[0].id+'tampered')).toThrow()
  answerVenture(g,review.options[0].id)
  expect(ventureDecision(g)).toBeNull()
  expect(()=>answerVenture(g,review.options[0].id)).toThrow()
  if(ventureAssets(g).unlimitedDebt){
    expect(choice(g,'退出')).toBeUndefined()
    return
  }
  const net=ventureAssets(g).equity,cash=belonging(g)
  act(g,'退出')
  expect(acct.cash).toBe(0)
  expect(c.debt).toBe(0)
  expect(ventureAssets(g).equity).toBe(0)
  expect(belonging(g)).toBe(cash+net)
})
test('合夥須另一人同意並實付。交接只移經營權，持份、日常盈虧、分紅、還本分開',()=>{
  const g=fresh(),base=funded(g),k=parent(g),before=belonging(g),other=k.cash
  leaveOffice(g,'退休')
  k.cash=base-1
  act(g,'合夥',k.name)
  expect(g.ventures.firms).toHaveLength(0)
  expect(belonging(g)).toBe(before)
  k.cash=other
  act(g,'合夥',k.name)
  const c=firm(g),owners=JSON.stringify(c.owners)
  expect(wallet(g).cash).toBe(2*base)
  expect(k.cash).toBe(other-base)
  expect(ventureAssets(g).equity+belonging(g)).toBe(before)
  act(g,'借款')
  act(g,'還本')
  expect(c.debt).toBe(0)
  expect(wallet(g).cash).toBe(2*base)
  act(g,'交棒',k.name)
  expect(c.manager).toBe(k.id)
  expect(JSON.stringify(c.owners)).toBe(owners)
  expect(choice(g,'借款')).toBeUndefined()
  const account=wallet(g)
  tick(g,24)
  expect(c.last).toBe(g.w.t)
  expect(account.cash-2*base).toBe(c.retained)
  expect(Math.abs((belonging(g)-before)-(k.cash-other))).toBeLessThanOrEqual(1)
  const equity=ventureAssets(g).equity,prior=belonging(g)
  act(g,'退出')
  expect(belonging(g)).toBe(prior+equity)
  expect(c.owners).toEqual([{owner:k.id,units:500000}])
  const log=g.ventures.records.length
  tick(g,24)
  expect(g.ventures.records).toHaveLength(log)
})
test('受聘收入逐月入本人帳，兼有有限股權，債務不足僅按出資額損失，拘押後停薪',()=>{
  const g=fresh(),base=funded(g)
  leaveOffice(g)
  act(g,'受聘','外地')
  act(g,'投資')
  const c=firm(g),salary=g.ventures.jobs[0],prior=belonging(g)
  expect(c.kind).toBe('有限責任')
  expect(ventureAssets(g).equity).toBe(base)
  expect(choice(g,'競標')).toBeUndefined()
  tick(g,1)
  tick(g,0)
  expect(belonging(g)).toBe(prior+salary.pay)
  tick(g,1)
  expect(belonging(g)).toBe(prior+salary.pay)
  me(g).custody={from:g.w.t,kind:'在押',source:'拘押'}
  tick(g,1)
  expect(salary.until).toBe(g.w.t)
  expect(belonging(g)).toBe(prior+salary.pay)
  expect(venturesView(g).options).toEqual([])
  c.debt=8*base
  expect(ventureAssets(g)).toEqual({equity:0,unlimitedDebt:0,limitedDebt:2*base})
})
test('家族企業委任可以競標，日常出納及原股權仍歸親屬，不重建公司或重複列入持份',()=>{
  const g=fresh(),k=parent(g)
  businessAction(g,{type:'business',mode:'商議創業',id:k.id})
  const company=g.enterprise.firms[0],shares=JSON.stringify(company.shares)
  funded(g)
  company.cash=rates(g.w.t)[0]*2
  leaveOffice(g)
  act(g,'家業')
  act(g,'競標')
  expect(JSON.stringify(company.shares)).toBe(shares)
  expect(company.manager).toBe(k.id)
  expect(g.ventures.firms).toHaveLength(0)
  expect(ventureAssets(g).equity).toBe(0)
  expect(g.book.facts[company.statements.at(-1)!.id].kind).toBe('受託經營')
  expect(choice(g,'競標')).toBeUndefined()
  g.w.t+=24
  enterpriseTick(g)
  venturesTick(g)
  expect(company.last).toBe(g.w.t)
  act(g,'辭任')
  expect(choice(g,'競標')).toBeUndefined()
})

test('同一名真實舊識的私下請託，對方婉拒、已付而調度失敗、實際取得設備分開核對',()=>{
  const prepare=()=>{
    const g=fresh(),base=funded(g,'1990-01-01')
    const s=leaveOffice(g)
    g.circle=[]
    me(g).links=[]
    const actor=g.w.seats.find(a=>a.place===s.place&&!a.party&&a.grade>=2&&a.person!==null&&a.person!==g.w.spouse)!
    const other=g.w.people[actor.person!]
    other.retire=g.w.t+100
    other.integrity=0
    other.ambition=100
    expect(targets(g,other.id).some(t=>t.kind==='資源分配'&&t.place===s.place)).toBe(true)
    act(g,'創業','自資')
    expect(choice(g,'私下請託')).toBeUndefined()
    meet(g,other.id,'曾經共事',25)
    act(g,'私下請託')
    const d=g.deals.rows.at(-1)!
    expect(d.partner).toBe(firm(g).id)
    expect(d.actor).toBe(other.id)
    expect(d.paid).toBeUndefined()
    expect(g.book.facts[d.proposed!].office?.holder).toBe(officer(other.id))
    expect(choice(g,'退出')).toBeUndefined()
    return {g,base,d,other}
  }
  const refusal=prepare()
  refusal.other.integrity=100
  refusal.other.ambition=0
  progressDeals(refusal.g)
  tick(refusal.g,0)
  expect(refusal.d.paid).toBeUndefined()
  expect(firm(refusal.g).request).toBeUndefined()
  expect(firm(refusal.g).order).toBe(0)
  expect(wallet(refusal.g).cash).toBe(refusal.base*2)
  for(const success of [true,false]){
    const {g,d,base}=prepare(),local=g.locals[d.target.place]
    local.budget=success?10:0
    progressDeals(g)
    expect(d.paid).toBeDefined()
    expect(g.book.facts[d.paid!].payment).toMatchObject({from:firm(g).id,cents:base})
    expect(d.intervention).toBeDefined()
    expect(d.outcome).toBeUndefined()
    expect(firm(g).order).toBe(0)
    expect(wallet(g).cash).toBe(base)
    g.w.t++
    progressDeals(g)
    venturesTick(g)
    expect(d.success).toBe(success)
    expect(local.budget).toBe(success?6:0)
    expect(firm(g).order).toBe(success?base*2:0)
    expect(wallet(g).cash).toBe(base)
    expect(g.book.facts[g.ventures.records.at(-1)!.source!].links).toEqual(expect.arrayContaining([d.paid,d.outcome]))
  }
})
test('清冊按實際持份變現，個人無限債務只扣一次，清償不借道死者手中帳',()=>{
  const g=fresh(),base=funded(g)
  leaveOffice(g)
  act(g,'創業')
  act(g,'投資')
  const c=firm(g)
  c.debt=base*3
  const old=ventureAssets(g),cash=belonging(g),accounts=g.finance.traders.map(t=>t.cash)
  expect(old).toEqual({equity:base,unlimitedDebt:base,limitedDebt:0})
  expect(()=>liquidateVenture(g,base,g.w.t)).toThrow()
  death(g)
  expect(venturesView(g).options).toHaveLength(0)
  const sale=liquidateVenture(g,Math.floor(base/4),g.w.t)
  expect(sale).toBeGreaterThanOrEqual(Math.floor(base/4))
  expect(sale+ventureAssets(g).equity).toBe(old.equity)
  settleVentureDebt(g,sale,g.w.t)
  expect(sale+ventureAssets(g).unlimitedDebt).toBe(old.unlimitedDebt)
  expect(()=>settleVentureDebt(g,old.unlimitedDebt,g.w.t)).toThrow()
  expect(belonging(g)).toBe(cash)
  expect(g.finance.traders.map(t=>t.cash)).toEqual(accounts)
})
test('完整清冊移交持份，年報、轉繼承與按股分紅只登身後紀錄，當世與死者名下各帳保持封存',()=>{
  const g=fresh()
  funded(g,'2019-03-01')
  leaveOffice(g,'退休')
  act(g,'創業','異地')
  act(g,'投資')
  act(g,'借款')
  const net=ventureAssets(g).equity,c=firm(g)
  death(g)
  const s=settleEstate(g),t=g.w.t
  expect(s.venture).toBe(net)
  expect(ventureAssets(g).equity).toBe(0)
  expect(c.owners.some(a=>a.owner===person(g))).toBe(false)
  expect(c.owners.reduce((n,o)=>n+o.units,0)).toBe(1_000_000)
  const initial=JSON.stringify(c.owners)
  businessSuccessor(g,[{owner:parent(g).id,units:1}],t)
  expect(JSON.stringify(c.owners)).toBe(initial)
  expect(ventureDecision(g)).toBeNull()
  const snapshot=()=>JSON.stringify([g.w.t,g.book,g.kin,g.finance,home(g),g.enterprise])
  const frozen=snapshot()
  estateAfter(g,15)
  const et=g.estate
  expect(c.last).toBe(t+15*24)
  expect(snapshot()).toBe(frozen)
  const reports=Object.values(et.facts).filter(f=>f.kind==='企業續記')
  expect(reports.length).toBe(30)
  const dividends=Object.values(et.facts).filter(f=>f.kind==='企業分紅')
  expect(dividends.length).toBeGreaterThan(0)
  for(const fact of dividends){
    expect(fact.payment!.to).not.toBe(person(g))
    expect(et.facts[fact.links![0]]).toMatchObject({at:fact.at,kind:'企業續記'})
  }
  const before=JSON.stringify([g.estate,g.ventures])
  businessAfter(g,et.at!)
  estateAfter(g,15)
  expect(JSON.stringify([g.estate,g.ventures])).toBe(before)
  expect(()=>businessAfter(g,et.at!+48)).toThrow()
})

test('合夥人先亡，生前繼承持份或死亡前尚未登記的持份均先清償本人債務，企業存款不動',()=>{
  for(const registered of [true,false]){
    const g=fresh(),base=funded(g,'2019-04-01'),k=parent(g)
    leaveOffice(g,'退休')
    act(g,'合夥',k.name)
    k.dead=g.w.t
    g.estate.successions[k.id]=[{owner:person(g),units:1}]
    if(registered)tick(g,1)
    const original=state(g)
    expect(ventureAssets(g).equity).toBe(base*2)
    expect(state(g)).toBe(original)
    home(g).cash=home(g).arrangement!.own=home(g).assets=home(g).debt=0
    home(g).unpaid=base*3
    death(g)
    const settlement=settleEstate(g)
    expect(settlement.venture).toBe(base*2)
    expect(settlement.paid).toBe(base*1.5)
    expect(settlement.net).toBe(base/2)
    expect(wallet(g).cash).toBe(base*2)
    expect(firm(g).owners.some(s=>s.owner===k.id||s.owner===person(g))).toBe(false)
    expect(firm(g).owners.some(s=>s.owner==='unit:股權受讓人')).toBe(true)
  }
})
test('只核實任內實際經手的業務，異地與離職後接手的案件不倒算到原職',()=>{
  const g=fresh()
  funded(g)
  const s=leaveOffice(g),p=me(g)
  const offer={mode:'創業' as const,field:'水利',place:s.place}
  expect(s.field).not.toBe(offer.field)
  expect(ventureRestriction(g,offer).risk).toBe('一般')
  const t=g.w.t
  const v={id:0,topic:3,place:s.place,from:t-15,end:t+15,plan:0,cost:1,loan:0,author:-1,chair:-1,
    original:-1,desk:s.id,manager:-1,executor:-1,yes:1,total:1,fault:false,progress:0,quality:50}
  g.works.push({...v,transfers:[[t,p.id,-1]]})
  expect(ventureRestriction(g,offer).risk).toBe('一般')
  g.works[0].transfers=[[t-1,-1,p.id],[t,-1,-1]]
  expect(ventureRestriction(g,offer).risk).toBe('衝突')
  expect(ventureRestriction(g,{...offer,place:province[s.place]}).risk).toBe('一般')
})
test('年度申報可及時送達，漏報只留待查線索，未核實不能視作違規經營',()=>{
  const g=fresh()
  funded(g,'2021-12-01')
  leaveOffice(g)
  tick(g,1)
  const late=g.book.facts[g.ventures.records.at(-1)!.source!]
  expect(late.kind).toBe('利益衝突')
  expect(late.conduct).toBeUndefined()
  tick(g,1)
  act(g,'申報')
  const n=g.ventures.records.length
  tick(g,23)
  expect(g.ventures.records).toHaveLength(n)
})

test('尚在世時合夥人的持份轉到家譜旁支，年報實際分紅只付該分支一次',()=>{
  const g=fresh(),base=funded(g),k=parent(g)
  leaveOffice(g)
  act(g,'合夥',k.name)
  const id='kin:987:旁支' as const
  const branch=g.estate.people[id]={id,name:'旁支',birth:g.w.t-20*24,role:'親屬',job:'店務',gen:2,
    parents:[],cash:100,debt:0,home:0,investment:0,capital:0,accounts:[]}
  k.dead=g.w.t
  g.estate.successions[k.id]=[{owner:id,units:1}]
  const old=k.cash
  firm(g).order=base*3
  tick(g,24)
  const fact=Object.values(g.book.facts).find(r=>r.payment?.benefit===id)!
  expect(fact.payment).toMatchObject({from:firm(g).id,to:'unit:家譜收付'})
  expect(branch.cash).toBe(100+fact.payment!.cents)
  tick(g,0)
  expect(branch.cash).toBe(100+fact.payment!.cents)
  expect(k.cash).toBe(old)
})

test.each(['同日交接','另案拘束','前期受限'] as const)('年底沒有申報機會先暫緩，補報只交對應年度 · %s',mode=>{
  const g=fresh(),p=me(g)
  funded(g,mode==='同日交接'?'2021-12-16':'2021-12-01')
  leaveOffice(g)
  const t=period('2021-12-16')
  if(mode!=='同日交接')p.additionalCustody=[{kind:'在押',from:t-1,until:mode==='前期受限'?t:t+1,source:'拘束'}]
  tick(g,t-g.w.t)
  expect(g.ventures.records.some(r=>g.book.facts[r.source!].kind==='利益衝突')).toBe(false)
  if(mode==='另案拘束'){
    expect(choice(g,'申報')).toBeUndefined()
    expect(ventureDecision(g)).toBeNull()
    tick(g,1)
  }
  const decision=ventureDecision(g)!
  expect(decision.title).toContain('2021')
  const id=decision.options.find(o=>o.title.includes('申報')&&!o.title.includes('不'))!.id
  answerVenture(g,id)
  expect(g.ventures.reports).toEqual([2021])
  expect(()=>answerVenture(g,id)).toThrow()
  if(g.w.t===t)tick(g,1)
  expect(choice(g,'申報')).toBeDefined()
})
test('年底主動提醒給一次選擇，已見而未申報才在到期列待核',()=>{
  const g=fresh()
  funded(g,'2021-03-01');leaveOffice(g)
  tick(g,period('2021-12-01')-g.w.t)
  const q=ventureDecision(g)!
  expect(q.title).toContain('2021')
  answerVenture(g,q.options.find(o=>o.title.includes('不'))!.id)
  expect(ventureDecision(g)).toBeNull()
  tick(g,1)
  const row=g.book.facts[g.ventures.records.at(-1)!.source!]
  expect(row.kind).toBe('利益衝突')
  expect(row.conduct).toBeUndefined()
})

test('交棒後獨資股東能補虧、還本和退出，不能代經理改方向或爭取訂單',()=>{
  const g=fresh(),base=funded(g),k=parent(g)
  leaveOffice(g)
  act(g,'創業','異地');act(g,'借款');act(g,'交棒',k.name)
  const c=firm(g),own=belonging(g),family=home(g).cash
  wallet(g).cash=base
  expect(choice(g,'競標')??choice(g,'擴張')??choice(g,'借款')??choice(g,'退出')).toBeUndefined()
  act(g,'增資')
  expect([c.manager,belonging(g),home(g).cash]).toEqual([k.id,own-base,family])
  act(g,'還本')
  expect([c.debt,wallet(g).cash]).toEqual([0,0])
  act(g,'退出')
  expect(c.closed).toBe(g.w.t)
})
test('投標按季和週轉能力限量，按約交貨只核一次履約成本，投標費不重扣',()=>{
  const g=fresh(),base=funded(g)
  leaveOffice(g)
  act(g,'創業','異地');act(g,'借款')
  const c=firm(g),acct=wallet(g),begin=acct.cash
  acct.trust=100
  let bids=0
  for(let i=0;i<24;i++){
    if(choice(g,'競標')){act(g,'競標');bids++}
    if(i<23)tick(g,1)
  }
  expect(bids).toBeLessThanOrEqual(4)
  expect(c.order).toBeGreaterThan(0)
  expect(acct.cash).toBe(begin-bids*Math.ceil(base/4))
  const copy=structuredClone(g),pending=c.order
  firm(copy).order=0
  tick(g,1);tick(copy,1)
  const cost=(s:Game)=>Object.values(s.book.facts).find(r=>r.kind==='年度經營成本')!.payment!.cents
  expect(cost(g)-cost(copy)).toBeGreaterThan(0)
  expect(cost(g)-cost(copy)).toBeLessThan(pending)
  expect(c.order).toBe(0)
  const once=state(g)
  tick(g,0)
  expect(state(g)).toBe(once)
})
test('身故當期企業交接在傳記引用遺產管理原件，未把本人列為親歷',()=>{
  const g=fresh()
  funded(g);leaveOffice(g);act(g,'創業','異地')
  death(g);settleEstate(g)
  const source=firm(g).continuation!.source,original=g.book.facts[source]
  expect(known(g,person(g),source)).toEqual([])
  expect(biography(g).sources.filter(s=>s.original.includes(original.text))).toHaveLength(1)
  estateAfter(g,1)
  expect(biography(g).sources.filter(s=>s.original.includes(original.text))).toHaveLength(1)
  expect(known(g,person(g),source)).toEqual([])
})
test('獨資虧空可自願增資補足，先還本再退出，不挪用其他帳戶',()=>{
  const g=fresh(),base=funded(g)
  leaveOffice(g)
  act(g,'創業','異地')
  act(g,'借款')
  const c=firm(g),own=belonging(g),family=home(g).cash
  wallet(g).cash=base
  expect(choice(g,'退出')).toBeUndefined()
  act(g,'增資')
  expect(belonging(g)).toBe(own-base)
  expect(c.debt).toBe(2*base)
  expect(ventureAssets(g).unlimitedDebt).toBe(0)
  act(g,'退出')
  expect(home(g).cash).toBe(family)
  expect(c.debt).toBe(0)
  expect(wallet(g).cash).toBe(0)
})
