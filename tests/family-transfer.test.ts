import {expect,test} from 'vitest'
import {defaults,type Decision} from '../packages/career/api.ts'
import {estimate,money,rates,spend} from '../packages/career/family.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {familyDecision,familyTick,transferOptions} from '../packages/career/household.ts'
import {home,me,town} from '../packages/career/society.ts'

const text=(d:Decision,key:string)=>d.facts.find(row=>row.key===key)?.value

test('未婚徵詢與交接仍比較新舊薪資及房租，交接通知沿用既有選項',()=>{
  const g=start({...defaults,married:false}),p=me(g),f=home(g),here=town(g),{w}=g
  const s=w.seats.find(v=>v.place!==here&&v.grade>p.grade&&!v.party)!
  w.offer={kind:'提拔',reason:'跨地任用',seat:s.id,decision:w.t+1,start:w.t+2,candidates:[p.id]}
  const before=estimate(p,f,w.t,here),after=estimate(p,f,w.t,s.place,'current',s.grade)
  const offer=pending(g)!
  expect(text(offer,'transferIncome')).toContain(money(before.pay))
  expect(text(offer,'transferIncome')).toContain(money(after.income))
  expect(text(offer,'transferHousing')).toContain(money(after.shelter.rate))
  expect(text(offer,'transferPartner')).toBeUndefined()
  expect(text(offer,'transferSchool')).toBeUndefined()
  expect(text(offer,'thereBalance')).toBe(money(after.delta))
  const entry:Decision={kind:'任免',title:'到任',body:'交接',options:[{id:'ack',title:'交接',detail:''}],facts:[]}
  p.seat=s.id;p.grade=s.grade
  transferOptions(g,here,entry.options,entry.facts,before)
  expect(text(entry,'hereBalance')).toBe(money(before.delta))
  expect(text(entry,'monthlyBalance')).toBe(money(after.delta))
  expect(entry.options.map(o=>o.id)).toEqual(['ack'])
},30_000)

test('雙薪調職按原方案比較房貸、教育、異地照護。分居與隨遷各試算一次，不動帳或透露親屬存款',()=>{
  const g=start({...defaults,married:true,spouseType:'一般'}),{w}=g,p=me(g),f=home(g),here=town(g)
  const t=w.t=(2011-1979)*24,base=rates(t)[0]
  const s=w.seats.find(v=>v.place!==here&&v.grade===p.grade&&!v.party)!
  f.cash=base*100
  spend(f,t,'home',here)
  f.children=[t-14*24]
  f.spouse!.mobile=true
  f.spouse!.reserve=77883345
  const a=f.arrangement!
  a.trust=100
  a.elders=[{role:'母親',origin:here,birth:t-70*24,track:'農戶',treatment:{kind:5,plan:'care',at:t,start:t+1,until:t+73}}]
  g.promise=t+12;g.care=2
  const prior=estimate(p,f,t,here)
  const next=estimate(p,f,t,s.place),move=estimate(p,f,t,s.place,'move')
  const trip=estimate(p,{...f,arrangement:{...a,visits:true}},t,s.place,'apart')
  w.offer={kind:'平調',reason:'異地交流',seat:s.id,decision:t+1,start:t+2,candidates:[p.id]}
  const snapshot=JSON.stringify(f),offer=pending(g)!
  expect(text(offer,'transferPartner')).toContain(f.spouse!.job)
  expect(text(offer,'transferPartner')).toContain(money(next.shared))
  expect(text(offer,'transferMove')).toContain(money(move.shelter.rate))
  expect(text(offer,'transferHousing')).toContain(money(next.housing))
  expect(text(offer,'transferHousing')).toContain(money(next.mortgage+next.shelter.interest))
  expect(text(offer,'transferSchool')).toContain(money(next.education.fees))
  expect(text(offer,'transferSchool')).toContain('學期')
  expect(next.nursing).toBeGreaterThan(prior.nursing)
  expect(text(offer,'transferElders')).toContain(money(next.nursing))
  expect(text(offer,'transferElders')).toContain('3 個照護時段')
  expect(JSON.stringify(offer)).not.toContain(money(f.spouse!.reserve))
  expect(text(offer,'moveFirstBalance')).toBe(money(move.delta-2*rates(t)[2]))
  p.seat=s.id
  const entry:Decision={kind:'任免',title:'到任',body:'交接',options:[],facts:[]}
  transferOptions(g,here,entry.options,entry.facts,prior)
  const ready=familyDecision(g,entry)
  const forecast=(id:string)=>ready.options.find(o=>o.id===id)!.forecast
  expect(forecast('apart')).toContain(money(trip.delta))
  expect(forecast('semester')).toContain(money(next.delta))
  expect(forecast('move')).toContain(money(move.delta))
  expect(forecast('move')).toContain(money(move.delta-2*rates(t)[2]))
  expect(JSON.stringify(f)).toBe(snapshot)
},30_000)

test('交接先分配照護時段，待答購房後重算月供，隨遷先付搬家費再試算本金缺口',()=>{
  const g=start({...defaults,married:true,spouseType:'一般'}),p=me(g),f=home(g),old=town(g)
  const t=g.w.t=(2011-1979)*24,base=rates(t)[0],fee=2*rates(t)[2],a=f.arrangement!
  f.children=[t-5*24];f.cash=base*100;f.spouse!.mobile=true;f.nextCare=t+40
  a.trust=100;a.schoolCompanion=0;a.repair=t+6
  g.promise=t+12;g.care=2
  const prior=estimate(p,f,t,old)
  p.seat=g.w.seats.find(s=>s.place!==old&&s.grade>p.grade&&!s.party)!.id
  p.grade=g.w.seats[p.seat].grade
  const here=town(g)
  g.agenda.push({kind:'任免',title:'到任',body:'辦理交接',options:[],facts:[]})
  familyTick(g,old,false,prior)
  const first=pending(g)!
  expect(text(first,'transferElders')).toContain('5 個照護時段')
  expect(text(first,'transferSchool')).toContain('4 個時段')
  expect(text(first,'transferMove')).not.toContain('房貸')
  step(g,{type:'spend',id:'home'})
  f.cash=fee;f.dwelling!.overdue=base*10
  const snapshot=JSON.stringify(f),notice=pending(g)!
  const after=estimate(p,{...f,cash:0},t,here,'move')
  const bill=after.shelter.principal+after.shelter.interest
  const short=after.shelter.principal-after.mortgage
  expect(short).toBeGreaterThan(0)
  expect(after.delta).not.toBe(estimate(p,f,t,here,'move').delta)
  expect(text(notice,'hereBalance')).toBe(money(prior.delta))
  expect(text(notice,'transferIncome')).toContain(money(prior.pay))
  expect(text(notice,'transferHousing')).toContain(money(bill))
  expect(text(notice,'transferMove')).toContain(money(bill))
  expect(text(notice,'transferMove')).toContain('未付本金 '+money(short))
  expect(text(notice,'moveFirstBalance')).toBe(money(after.delta-fee))
  expect(notice.options.find(o=>o.id==='move')?.forecast).toContain(money(after.delta))
  expect(JSON.stringify(f)).toBe(snapshot)
  expect(pending(JSON.parse(JSON.stringify(g)))).toEqual(notice)
},30_000)
