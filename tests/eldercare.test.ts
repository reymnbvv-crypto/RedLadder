import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {benefits,episode,medicalBill,nursingCost,upkeep,type Elder} from '../packages/career/eldercare.ts'
import {estimate,familyView,household,money,rates,settle} from '../packages/career/family.ts'
import {delivery,pending,start,step} from '../packages/career/game.ts'
import {familyTick,homePromises} from '../packages/career/household.ts'
import {kinView,syncElders} from '../packages/career/kin.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me,town} from '../packages/career/society.ts'

let fixture:Game
beforeAll(()=>{fixture=start({...defaults,year:1979,seed:7,married:true,spouseType:'一般'})})
function branch(){
  const g=structuredClone(fixture),f=home(g)
  const father=g.kin.people.find(k=>k.role==='父親')!,sibling=g.kin.people.find(k=>k.role==='手足')!
  return {g,f,father,sibling}
}
function prompt(g:Game){
  home(g).nextCare=g.w.t
  familyTick(g,town(g))
  return pending(g)!
}
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
test('同一筆手術扣除年代保障、自付及手足分攤。本人私帳與家屬餘額不進入來信',()=>{
  const {g,f,father,sibling}=branch()
  const [base,living]=rates(0)
  const e:Elder={role:'父親',birth:-70*24,track:'農戶',origin:0,treatment:{kind:2,at:0,start:1,until:25}}
  const official:Elder={...e,track:'公職'},modern=(2020-1979)*24
  const rural=medicalBill(e,0,base,living,father,sibling)
  expect(rural.insured).toBe(0)
  expect(benefits(e,modern).coverage).toBeGreaterThan(benefits(e,0).coverage)
  expect(upkeep(e,0,living)).toBeGreaterThan(upkeep(official,0,living))
  expect(medicalBill(official,0,base,living,father,sibling).joint).toBeLessThan(rural.joint)
  father.cash=sibling.cash=0
  expect(medicalBill(e,0,base,living,father,sibling)).toMatchObject({joint:rural.total,own:0,other:0})
  father.cash=100011;sibling.cash=100022
  const initial=f.cash=100033
  const mother=g.kin.people.find(k=>k.role==='母親')!
  mother.dead=0
  const d=prompt(g),ill=f.arrangement!.elders![0]
  const bill=medicalBill(ill,0,base,living,{...father,cash:100011},{...sibling,cash:100022})
  expect(bill.own+bill.other+bill.insured+bill.joint).toBe(bill.total)
  expect([100011-father.cash,100022-sibling.cash,initial-f.cash]).toEqual([bill.own,bill.other,bill.joint])
  expect(JSON.stringify(d)).not.toContain(money(100011))
  expect(delivery(g,d).decision.event?.type).toBe('family.care')
  familyTick(g,town(g))
  expect(f.major).toHaveLength(1)
  expect(g.agenda).toHaveLength(1)
})

test.each(['care','care-pair','care-home','care-kin','care-local','nurse'] as const)('照護方案 %s 可執行，時段、費用預覽與月結一致',id=>{
  const {g,f}=branch(),p=me(g)
  f.cash=100000
  f.spouse!.stage='顧家'
  const d=prompt(g),choice=d.options.find(o=>o.id===id)!
  const before=f.cash
  choose(g,id)
  const r=f.arrangement!.elders!.find(e=>e.treatment)!.treatment!
  expect(r.plan).toBe(id)
  expect(before-f.cash).toBe((id==='nurse'?3:id==='care-home'?1:0)*rates(0)[1])
  expect(homePromises(g).find(h=>h.key==='elder')?.need).toBe(({care:5,'care-pair':2,'care-home':3,'care-local':undefined,'care-kin':undefined,nurse:undefined})[id])
  const m=estimate(p,f,1,town(g))
  expect(choice.forecast).toContain(money(m.nursing))
  expect(familyView(p,f,1,town(g)).breakdown.find(b=>b.label==='長輩醫療及照護')?.value).toBe(money(m.nursing))
  const cash=f.cash
  settle(p,f,1,town(g),g.w.seed,true,true)
  settle(p,f,1,town(g),g.w.seed,true,true)
  expect(f.cash-cash).toBe(m.delta)
  expect(f.living?.at(-1)?.nursing).toBe(m.nursing)
  if(id==='care-home')expect(kinView(g).people.some(k=>k.residence.includes('療程中'))).toBe(true)
})

test('看護半年預付，按月藥費及後續接手分開。療程結束後停止',()=>{
  const e:Elder={role:'母親',birth:-72*24,track:'教職',origin:1,treatment:{kind:5,at:0,start:1,until:73,plan:'nurse'}}
  const base=rates(0)[0],drug=Math.round(base*episode(5).monthly)
  expect(nursingCost(e,11,base,0)).toBe(drug)
  expect(nursingCost(e,13,base,0)).toBeGreaterThan(drug)
  expect(nursingCost(e,73,base,0)).toBe(0)
  expect(nursingCost(e,1,base,0,'care')).toBeGreaterThan(nursingCost(e,1,base,1,'care'))
})

test('診療入帳只一次，現有周轉額度不足保留欠付。照護中的長輩去世後停止該人的費用與時段',()=>{
  const {g,f}=branch(),p=me(g)
  f.cash=0;f.debt=6*rates(0)[0]-50
  prompt(g)
  expect(f.major[0].paid).toBe(50)
  expect(f.unpaid).toBe(f.major[0].amount-50)
  choose(g,'care')
  const elder=f.arrangement!.elders!.find(e=>e.treatment)!
  const k=g.kin.people.find(k=>k.role===elder.role)!
  expect(estimate(p,f,1,town(g)).nursing).toBeGreaterThan(0)
  k.dead=0
  syncElders(g)
  expect(g.promise).toBe(-1)
  const m=estimate(p,f,1,town(g))
  expect(m.nursing).toBe(0)
  expect(m.care).toBeGreaterThan(0)
  for(const k of g.kin.people)if(k.role==='父親'||k.role==='母親')k.dead=0
  syncElders(g)
  expect(estimate(p,f,1,town(g)).care).toBe(0)
})
test('本人尚未答覆時長輩身故，只撤該張照護來文，已實付醫療費保留',()=>{
  const {g,f}=branch()
  prompt(g)
  const patient=f.arrangement!.elders!.find(e=>e.treatment)!
  g.kin.people.find(k=>k.role===patient.role)!.dead=0
  syncElders(g)
  expect(g.agenda).toHaveLength(0)
  expect(f.major).toHaveLength(1)
})
test('自然月結產生的醫療帳單及回函可從同一進度重放。兩次查閱不重扣',()=>{
  const {g,f}=branch()
  g.nextWork=60;f.nextCare=1
  step(g,{type:'advance',ticks:1})
  const row=f.major[0]
  expect(g.book.facts['expense-'+row.id].payment?.cents).toBe(row.paid??row.amount)
  const replay:Game=JSON.parse(JSON.stringify(g))
  for(const run of [g,replay]){
    pending(run);pending(run)
    choose(run,'care-local')
    expect(home(run).major).toHaveLength(1)
  }
  expect(JSON.stringify(home(replay))).toBe(JSON.stringify(f))
})

test('自治家庭與具名長輩共用保障、診療與月費，配偶交家用時不再重複計收',()=>{
  const p={id:7,grade:2,birth:-34*24,entered:-12*24},t=1,seed=13
  const f=household(p,0,0,seed)
  f.nextCare=t
  const partner=structuredClone(f)
  partner.contributions={pay:4000,shared:1800}
  settle(p,partner,t,0,seed,true)
  expect(partner.major).toHaveLength(0)
  expect(partner.autoCare).toBeUndefined()
  settle(p,f,t,0,seed,true)
  const e=f.autoCare!
  const [base,living]=rates(t)
  const bill=medicalBill(e,t,base,living)
  expect(f.major[0]).toMatchObject({amount:bill.total-bill.insured,beneficiary:e.role})
  expect(estimate(p,f,t,0).nursing).toBe(0)
  expect(estimate(p,f,t+2,0).nursing).toBe(nursingCost(e,t+2,base,0))
})

test('外地任職時以本人原籍作為父母原居地，陪診試算計入異地交通',()=>{
  const {g,f}=branch()
  delete f.arrangement!.elders
  me(g).home=town(g)===0?1:0
  f.home=town(g)
  syncElders(g)
  expect(f.arrangement!.elders!.map(e=>e.origin)).toEqual([me(g).home,me(g).home])
  expect(prompt(g).options.find(o=>o.id==='care')?.detail).toContain('交通費')
})

test.each(['求職','再就業','羈押','失去配偶'] as const)('配偶分工後遇到%s，約定解除且只計當地服務費一次',reason=>{
  const {g,f}=branch()
  f.spouse!.stage='顧家'
  prompt(g)
  choose(g,'care-pair')
  expect(homePromises(g).some(h=>h.key==='elder')).toBe(true)
  const e=f.arrangement!.elders!.find(x=>x.treatment)!
  const before=f.cash
  if(reason==='失去配偶')f.spouse=null
  else if(reason==='羈押'){
    const q=g.w.people.find(p=>p.id!==me(g).id)!
    f.spouse!.officer=q.id
    q.custody={kind:'在押',from:g.w.t,source:'司法'}
  }else f.spouse!.stage=reason
  syncElders(g)
  syncElders(g)
  expect(e.treatment!.plan).toBe('care-local')
  expect(g.promise).toBe(-1)
  expect(f.arrangement!.careNeed).toBeUndefined()
  expect(f.cash).toBe(before)
  expect(f.changes.filter(([,msg])=>msg.includes('改由原居地'))).toHaveLength(1)
  expect(estimate(me(g),f,1,town(g)).nursing).toBe(nursingCost(e,1,rates(1)[0],town(g),'care-local'))
})

test('住在父母家不用再次付費接回同住',()=>{
  const {g,f}=branch()
  const place=town(g)
  me(g).home=place
  for(const e of f.arrangement!.elders!)e.origin=place
  f.home=place
  f.residence={kind:'同住父母家',place}
  const options=prompt(g).options.map(o=>o.id)
  expect(options).toContain('care')
  expect(options).not.toContain('care-home')
})
