import {expect,test} from 'vitest'
import {collectPayment,obligation} from '../packages/career/adjudication.ts'
import {defaults} from '../packages/career/api.ts'
import {businessAction,enterpriseValue,enterpriseView} from '../packages/career/enterprise.ts'
import {
  estateAction,estateAfter,estateBusinessRecord,estateCredit,estateKin,estateLiving,estateSchema,estateSuccessors,estateTick,estateTime,
  estateView,newEstate,settleEstate,type EstateAction
} from '../packages/career/estate.ts'
import {family,firm,known,officer,record,unit} from '../packages/career/events.ts'
import {marry,rates} from '../packages/career/family.ts'
import {start} from '../packages/career/game.ts'
import {assetAction,holdingsView,syncHoldings} from '../packages/career/holdings.ts'
import {kinCash,partnerId,syncKin} from '../packages/career/kin.ts'
import type {Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {home,me} from '../packages/career/society.ts'
import {civilDay,firstDay,periodOf} from '../packages/career/time.ts'

const opening=JSON.stringify(start({...defaults,married:true,background:'經商家庭'}))
function fresh(iso='2019-03-01'){
  const g=JSON.parse(opening) as Game
  g.w.t=periodOf(civilDay(iso))
  g.estate=newEstate()
  return g
}
const kin=(g:Game,role:string)=>g.kin.people.find(x=>x.role===role)!
const legal=(g:Game,mode:EstateAction['mode'],role?:string)=>estateView(g).options.find(
  x=>x.action.mode===mode&&(!role||x.action.id===kin(g,role).id))!.action
function die(g:Game,day=firstDay(g.w.t)){
  const p=me(g),source='醫院終局紀錄'
  record(g,{id:source,at:g.w.t,day,text:'病例及戶籍資料已核對。',actors:[unit('醫院')],kind:'死亡證明'})
  expect(death(g,p.id,'病故',source,day)).toBe(true)
  const result=settleEstate(g)
  const manager=unit('遺產管理')
  const balance=Object.values(g.book.facts).reduce((sum,f)=>{
    const payment=f.payment
    if(!payment)return sum
    return sum+(payment.to===manager?payment.cents:payment.from===manager?-payment.cents:0)
  },0)
  expect(balance).toBe(result.awards.reduce((sum,row)=>sum+row.held,0))
  expect(result.paid+result.net+result.fees).toBe(result.gross)
  return result
}
function child(g:Game,age:number){
  const b=g.w.t-age*24
  home(g).children.push(b)
  syncKin(g)
  return g.kin.people.find(k=>k.birth===b&&k.role==='子女')!
}
const familyCash=(g:Game)=>g.kin.people.reduce((n,k)=>n+kinCash(g,k),0)
const household=(g:Game)=>JSON.stringify([home(g),g.kin,g.finance,g.holdings,g.enterprise,g.book])
test('持分、應付、已收與仍待收的追繳分開，清償只動本人份，死亡重入不重發',()=>{
  const g=fresh(),f=home(g),p=me(g),other=kin(g,'手足')
  f.cash=10003;f.debt=401;f.unpaid=43;f.assets=30003;f.arrangement!.own=1700
  syncHoldings(g)
  const owner=officer(p.id),payment='本人既往收款'
  record(g,{id:payment,at:g.w.t,kind:'收受財物',text:'已核',actors:[unit('付款人'),owner],
    payment:{from:unit('付款人'),to:owner,cents:1900}})
  const charge=obligation(g,p.id,payment,1900)
  expect(collectPayment(g,charge)).toBe(1700)
  const personal=familyCash(g),privateBalance=kinCash(g,other)
  const result=die(g,firstDay(g.w.t)+3)
  expect(result.personal).toBe(0)
  expect(result.spouse).toEqual({cash:5001,housing:15001,debt:200,unpaid:21})
  expect(result.gross).toBe(5002+15002)
  expect(result.paid).toBe(200+201+22)
  expect(result.priorRecovery).toBe(1700)
  expect(charge.taken).toBe(1900)
  expect(f.cash).toBe(5001)
  expect(f.assets).toBe(15001)
  expect(f.debt).toBe(200)
  expect(f.unpaid).toBe(21)
  expect(familyCash(g)-personal).toBe(5002-result.paid)
  expect(kinCash(g,other)).toBe(privateBalance)
  expect(result.awards.map(x=>x.owner).sort()).toEqual(['配偶','父親','母親'].map(role=>kin(g,role).id).sort())
  const snap=JSON.stringify([g.estate,household(g)])
  expect(settleEstate(g)).toEqual(result)
  expect(JSON.stringify([g.estate,household(g)])).toBe(snap)
  expect(estateView(g).options).toEqual([])
})
test('不足額只留清償缺口，親屬另案追繳、配偶獨有款及未核傳聞不進本人遺產',()=>{
  const g=fresh(),f=home(g)
  f.cash=101;f.debt=1200;f.arrangement!.own=50
  const recipient=kin(g,'配偶')
  f.spouse!.reserve=7777
  const original=familyCash(g),other=g.w.people.find(p=>p.id!==me(g).id)!
  record(g,{id:'未核',at:g.w.t,text:'傳聞',actors:[officer(other.id)],kind:'待查'})
  const q=obligation(g,other.id,'未核',3500)
  const s=die(g)
  expect(s.net).toBe(0)
  expect(s.shortfall).toBe(499)
  expect(s.awards).toEqual([])
  expect(kinCash(g,recipient)).toBe(7777)
  expect(familyCash(g)).toBe(original)
  expect(q.taken).toBe(0)
  expect(estateView(g).detail.join('')).not.toContain('傳聞')
})
test('定存按實際到期日結算。共同產權只承接本人部分，已售品不重算',()=>{
  const g=fresh(),f=home(g),p=me(g),base=rates(g.w.t)[0]
  f.cash=base*10;f.arrangement!.own=base*6
  function buy(account:'本人'|'共同'){
    const action=holdingsView(g).quotes[0].choices.find(x=>x.action.account===account)!.action
    assetAction(g,action)
  }
  buy('本人')
  const sold=g.holdings.items[0]
  assetAction(g,{type:'asset',mode:'出售',id:sold.id})
  buy('共同')
  const item=g.holdings.items[1]
  const earlier=structuredClone(item.titles[0]),spouse=kin(g,'配偶')
  g.finance.deposits=[
    {id:'已到期',at:g.w.t-24,end:g.w.t,principal:500,rate:500,owner:officer(p.id)},
    {id:'尚未到期',at:g.w.t-10,end:g.w.t+14,principal:900,rate:500,owner:officer(p.id)},
    {id:'先前解約',at:g.w.t-40,end:g.w.t-16,closed:g.w.t-16,principal:9000,rate:500,owner:officer(p.id)}]
  const previously=kinCash(g,spouse)
  estateAction(g,legal(g,'立遺囑','母親'))
  const s=die(g)
  expect(s.deposit).toBe(1425)
  expect(s.property).toBe(item.value-Math.floor(item.value/2))
  expect(sold.titles.at(-1)!.shares).toEqual([])
  expect(item.titles[0]).toEqual(earlier)
  expect(item.titles.at(-1)!.shares).toEqual([{owner:spouse.id,percent:50},{owner:kin(g,'母親').id,percent:50}])
  expect(g.finance.deposits.every(d=>d.closed!==undefined)).toBe(true)
  expect(kinCash(g,spouse)).toBe(previously)
  expect(g.estate.people[spouse.id]!.investment+g.estate.people[kin(g,'母親').id]!.investment).toBe(item.value)
})
test('1985 年前後、生前撤回與無權命令。家屬未被告知前不能查閱遺囑',()=>{
  const old=fresh('1985-09-16')
  expect(estateView(old).options.some(x=>x.action.mode==='立遺囑')).toBe(false)
  expect(die(old).basis).toContain('待核')
  const g=fresh('1985-10-01')
  const original=legal(g,'立遺囑','父親')
  expect(estateSchema.safeParse({...original,cents:9999}).success).toBe(false)
  expect(()=>settleEstate(g)).toThrow()
  estateAction(g,original)
  const previous=g.estate.will[0]
  expect(known(g,kin(g,'父親').id,previous.source)).toEqual([])
  expect(()=>estateAction(g,original)).toThrow()
  estateAction(g,legal(g,'立遺囑','配偶'))
  estateAction(g,legal(g,'撤回遺囑'))
  const s=die(g)
  expect(s.basis).toContain('繼承法')
  expect(s.method).toBe('法定繼承')
  expect(g.estate.will).toHaveLength(3)
  expect(g.book.facts[previous.source]).toBeDefined()
  expect(()=>estateAction(g,original)).toThrow()
})
test('2021 年後對無生活來源的未成年子女保留必要份額，不因遺囑或債務全數剝奪',()=>{
  const g=fresh('2021-01-01'),kid=child(g,9),f=home(g)
  const reserve=6*rates(g.w.t)[1]
  f.cash=2*(reserve+101);f.debt=2*(reserve+500)
  estateAction(g,legal(g,'立遺囑','配偶'))
  const s=die(g)
  expect(s.basis).toContain('民法典')
  expect(s.reserved).toBe(reserve)
  expect(s.paid).toBe(101)
  expect(s.awards).toEqual([expect.objectContaining({owner:kid.id,cash:reserve})])
})

test('身後爭議款提存、調解及領回，僅改家族續帳，當世時鐘與死亡日原件不動',()=>{
  const g=fresh(),f=home(g)
  f.cash=100002;f.arrangement!.own=2000
  const mother=kin(g,'母親'),father=kin(g,'父親')
  father.trust=21
  estateAction(g,legal(g,'立遺囑','母親'))
  const s=die(g)
  expect(s.dispute?.resolved).toBeUndefined()
  expect(g.estate.trust[mother.id]).toBe(Math.floor(s.net/2))
  const original=household(g),clone=JSON.parse(JSON.stringify(g)) as Game
  estateAfter(g,1)
  expect(g.estate.trust[mother.id]).toBe(0)
  expect(s.dispute?.resolved).toMatch(/^estate-after-/)
  expect(g.estate.facts[s.dispute!.resolved!].at).toBe(g.w.t+24)
  const snap=JSON.stringify(g.estate)
  estateAfter(g,1)
  expect(JSON.stringify(g.estate)).toBe(snap)
  for(const bad of [0,1.1,31,-1])expect(()=>estateAfter(g,bad)).toThrow()
  for(const n of [5,10,30])estateAfter(g,n)
  estateAfter(clone,30)
  expect(estateTime(g)).toBe(s.at+720)
  expect(g.w.t).toBe(s.at)
  expect(household(g)).toBe(original)
  expect(JSON.stringify(g.estate)).toBe(JSON.stringify(clone.estate))
  for(const r of estateView(g).records){
    const fact=r.source.startsWith('estate-after-')?g.estate.facts[r.source]:g.book.facts[r.source]
    expect(fact.at).toBe(r.at)
  }
})
test('家族企業按出資持分承接。分紅有唯一來源且不能跨帳重入',()=>{
  const g=fresh('1980-03-01'),f=home(g),father=kin(g,'父親')
  const base=rates(g.w.t)[0]
  father.cash=base*8;f.cash=base*9
  businessAction(g,{type:'business',mode:'商議創業',id:father.id})
  businessAction(g,enterpriseView(g).firms[0].choices.find(x=>x.action.mode==='共同出資')!.action)
  const c=g.enterprise.firms[0],cash=c.cash,shared=enterpriseValue(g,true),first=c.statements[0].id
  const s=die(g)
  expect(s.company).toBe(Math.floor(shared/2))
  expect(c.cash).toBe(cash)
  expect(c.shares.some(x=>x.owner===family(f.id)||x.owner===officer(f.id))).toBe(false)
  expect(c.shares.reduce((n,x)=>n+x.units,0)).toBe(150)
  expect(c.statements[0].id).toBe(first)
  estateAfter(g,1)
  const next=g.estate.people[father.id]!,before=next.cash!,at=estateTime(g)
  const version=g.estate.serial
  for(const missing of ['無此原件','constructor','__proto__'])
    expect(()=>estateBusinessRecord(g,at,[firm('新商號')],'年報',[missing])).toThrow()
  expect(g.estate.serial).toBe(version)
  const source=estateBusinessRecord(g,at,[firm('新商號')],'年報',[s.source])
  estateCredit(g,father.id,120,at,source,'家庭商號派發分紅。')
  estateCredit(g,father.id,120,at,source,'家庭商號派發分紅。')
  expect(next.cash).toBe(before+120)
  expect(()=>estateCredit(g,father.id,121,at,source,'金額不符')).toThrow()
  expect(()=>estateCredit(g,father.id,120,at-24,'年報/2','錯期')).toThrow()
})

test('成年子女自主成家和進入不同職業，先亡子女由其後代代位，原家庭只承接一次',()=>{
  const g=fresh('2012-12-16'),son=child(g,24),f=home(g)
  for(let i=0;i<14;i++){
    estateTick(g)
    const snapshot=JSON.stringify(g.estate)
    estateTick(g)
    expect(JSON.stringify(g.estate)).toBe(snapshot)
    if(estateKin(g,g.w.t).some(x=>g.estate.people[x.id]?.gen===2))break
    g.w.t+=24
  }
  const descendants=estateKin(g,g.w.t).filter(x=>g.estate.people[x.id]?.parents.includes(son.id))
  expect(descendants.length).toBeGreaterThan(0)
  expect(g.estate.people[son.id]?.spouse).toBeDefined()
  son.dead=g.w.t-1
  f.cash=2000000
  const s=die(g)
  expect(s.awards.some(x=>x.owner===son.id)).toBe(false)
  expect(s.awards.some(x=>x.owner===descendants[0].id)).toBe(true)
  expect(estateLiving(g,son.id,g.w.t)).toBe(false)
  expect(estateSuccessors(g,officer(f.id)).some(x=>x.owner===descendants[0].id)).toBe(true)
})

test('子女隨前配偶分戶仍為同一繼承人，舊配偶的個人帳和離婚協議不受再婚影響',()=>{
  const g=fresh(),f=home(g),prior=f.spouse!,ex=partnerId(f.id,prior)
  const kid=child(g,23)
  estateAction(g,legal(g,'立遺囑','配偶'))
  f.arrangement!.previous.push({partner:prior,until:g.w.t-72,guardian:'對方',children:f.children,
    cash:100,assets:1111,debt:60,unpaid:3,balance:987654321,paid:0,received:0})
  f.children=[]
  f.spouse=null
  marry(f,g.w.seed,g.w.t-24)
  syncKin(g)
  f.cash=6013
  const newPartner=partnerId(f.id,f.spouse!)
  const previous=structuredClone(f.arrangement!.previous)
  expect(estateView(g).detail.join('')).not.toContain('9,876,543.21')
  const s=die(g)
  expect(s.method).toContain('回歸法定繼承')
  expect(s.awards.filter(x=>x.owner===kid.id)).toHaveLength(1)
  expect(s.awards.some(x=>x.owner===newPartner)).toBe(true)
  expect(s.awards.some(x=>x.owner===ex)).toBe(false)
  expect(f.arrangement!.previous).toEqual(previous)
  expect(kinCash(g,kin(g,'前配偶'))).toBe(987654321)
})
test('清償變現扣銷轉售費，只出售本人持分。合法共有人的一半產權原樣保留',()=>{
  const g=fresh(),f=home(g),spouse=kin(g,'配偶')
  f.cash=3*rates(g.w.t)[0]
  assetAction(g,holdingsView(g).quotes[0].choices.find(x=>x.action.account==='共同')!.action)
  const x=g.holdings.items[0],mine=x.value-Math.floor(x.value/2)
  f.cash=0;f.debt=x.value*3
  const s=die(g)
  expect(s.gross).toBe(mine)
  expect(s.fees).toBe(Math.round(mine*.06))
  expect(s.paid+s.fees).toBe(mine)
  expect(s.net).toBe(0)
  expect(x.closed).toBeUndefined()
  expect(x.titles.at(-1)?.shares).toContainEqual({owner:spouse.id,percent:50})
  expect(x.titles.at(-1)?.shares).not.toContainEqual({owner:officer(f.id),percent:50})
  expect(g.estate.people[spouse.id]?.investment).toBe(Math.floor(x.value/2))
})
test('已由執行機關追繳原物時，遺產清冊不再列入，也不重扣現金',()=>{
  const g=fresh(),f=home(g)
  f.arrangement!.own=2*rates(g.w.t)[0]
  assetAction(g,holdingsView(g).quotes[0].choices.find(x=>x.action.account==='本人')!.action)
  const item=g.holdings.items[0]
  const charge=obligation(g,f.id,item.events[0],item.price)
  expect(collectPayment(g,charge)).toBe(item.price)
  expect(item.closed).toBe(g.w.t)
  const cash=f.arrangement!.own
  const s=die(g)
  expect(s.property).toBe(0)
  expect(s.personal).toBe(cash)
  expect(s.priorRecovery).toBe(item.price)
  expect(s.paid).toBe(0)
  expect(charge.items).toHaveLength(1)
})
test('無在世第一順序親屬時由手足承繼。生前不得切換而死亡後不得回退',()=>{
  const g=fresh(),f=home(g),sibling=kin(g,'手足')
  for(const k of g.kin.people)if(k.id!==sibling.id)k.dead=g.w.t-1
  expect(()=>estateAfter(g,1)).toThrow()
  const original=f.cash
  const s=die(g)
  expect(s.awards).toEqual([expect.objectContaining({owner:sibling.id,cash:original})])
  expect(estateSuccessors(g,officer(f.id))).toEqual([{owner:sibling.id,units:original}])
  const snapshot=household(g)
  estateAfter(g,30)
  expect(household(g)).toBe(snapshot)
  expect(()=>estateAfter(g,5)).toThrow()
})

test('下海持份先計淨值，獨資缺口由本人清償，有限責任借款不另列。接班後年報與分紅有獨立來源',()=>{
  const g=fresh(),f=home(g),mine=officer(f.id),kid=child(g,28)
  f.cash=0;f.debt=0;f.arrangement!.own=0
  function company(name:string,cash:number,debt:number,kind:'有限責任'|'獨資'){
    const id=firm(name),source='公司登記-'+name
    record(g,{at:g.w.t,id:source,text:'原始登記',actors:[mine,id],kind:'持份'})
    g.finance.traders.push({id,name,cash,place:0,trust:70,leverage:0})
    g.ventures.firms.push({id,source,name,from:g.w.t-48,kind,field:'工業',manager:mine,place:0,debt,
      owners:[{owner:mine,units:100}],retained:0,direction:'技改',order:0,last:g.w.t-12})
    return g.ventures.firms.at(-1)!
  }
  const profitable=company('獨資甲',4500,500,'獨資'),deficit=company('獨資乙',100,1200,'獨資')
  const limited=company('合營丙',500,2000,'有限責任')
  estateAction(g,legal(g,'立遺囑','子女'))
  const s=die(g)
  expect(s.gross).toBe(4000)
  expect(s.limitedDebt).toBe(2000)
  expect(s.paid).toBe(1100)
  expect(s.net).toBe(2900)
  expect(s.awards).toEqual([expect.objectContaining({owner:kid.id,venture:2880,cash:20})])
  expect(deficit.debt).toBe(100)
  expect(limited.debt).toBe(2000)
  expect(profitable.owners).toContainEqual({owner:kid.id,units:72})
  expect(profitable.owners).toContainEqual({owner:unit('股權受讓人'),units:28})
  const old=household(g)
  estateAfter(g,10)
  expect(household(g)).toBe(old)
  const reports=Object.values(g.estate.facts).filter(x=>x.kind==='企業續記')
  expect(reports).toHaveLength(30)
  const dividends=Object.values(g.estate.facts).filter(x=>x.kind==='企業分紅')
  expect(dividends.length).toBeGreaterThan(0)
  for(const dividend of dividends){
    const source=g.estate.facts[dividend.links![0]]
    expect(source.kind).toBe('企業續記')
    expect(source.at).toBe(dividend.at)
    expect(source.actors).toContain(dividend.payment!.from)
  }
})

test('父親先歿而家業暫停分派。原本應由本人承接的持份須納入清冊清償，未動其他親屬持份',()=>{
  const g=fresh('1991-12-16'),father=kin(g,'父親'),f=home(g)
  const base=rates(g.w.t)[0]
  father.cash=8*base
  father.job='店務'
  father.birth=g.w.t-105*24
  businessAction(g,{type:'business',mode:'商議創業',id:father.id})
  const c=g.enterprise.firms[0],value=c.cash
  estateTick(g)
  expect(father.dead).toBe(g.w.t)
  expect(c.paused).toBe(g.w.t)
  expect(g.estate.successions[father.id]?.some(x=>x.owner===officer(f.id))).toBe(true)
  f.debt=base*10;f.cash=0
  const result=die(g)
  expect(result.company).toBeGreaterThan(0)
  expect(result.company).toBeLessThan(value)
  expect(result.net).toBe(0)
  expect(result.company+c.cash).toBe(value)
  expect(c.shares.some(x=>x.owner===father.id||x.owner===officer(f.id))).toBe(false)
  expect(c.shares.some(x=>x.owner===kin(g,'母親').id)).toBe(true)
})
