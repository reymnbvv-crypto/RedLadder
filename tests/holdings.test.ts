import {quotation} from '../packages/career/housing.ts'
import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {known,officer,record} from '../packages/career/events.ts'
import {marry,moneyFlow,rates} from '../packages/career/family.ts'
import {cashOf} from '../packages/career/finance.ts'
import {parseAction,start,step} from '../packages/career/game.ts'
import {assetAction,holdingsTick,holdingsView,sharesOverview,syncHoldings,type AssetAction} from '../packages/career/holdings.ts'
import {partnerId,syncKin} from '../packages/career/kin.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me} from '../packages/career/society.ts'
import {roll} from '../packages/career/time.ts'

// 每條分支從同一份完整報到快照讀回；不讓重建無關的兩省官員影響查帳測試。
const opening=JSON.stringify(start({...defaults,married:true,background:'高幹子弟',seed:181}))
const fresh=():Game=>JSON.parse(opening)
function market(g:Game,product:string,account:'本人'|'共同'='共同'){
  const quote=holdingsView(g).quotes.find(q=>q.name===product)!
  return quote.choices.find(o=>o.action.account===account)!.action
}
function command(g:Game,mode:AssetAction['mode'],id=g.holdings.items[0].id){
  assetAction(g,{type:'asset',id,mode})
}
function funded(g:Game){
  g.w.t=(1999-1979)*24
  home(g).cash=home(g).arrangement!.own=rates(g.w.t)[0]*160
  return rates(g.w.t)[0]
}

test('當期報價只能成交一次，價格與持有人不得由指令指定，查閱與同版重播不改帳',()=>{
  const g=fresh(),f=home(g),before=f.cash
  expect(holdingsView(g).quotes.map(q=>q.name)).toEqual(['郵票收藏'])
  const quote=holdingsView(g).quotes[0].choices.find(q=>q.action.account==='共同')!
  const buy=market(g,'郵票收藏')
  expect(()=>parseAction({...buy,cents:1})).toThrow()
  expect(()=>parseAction({...buy,account:'配偶'})).toThrow()
  step(g,parseAction(buy))
  const item=g.holdings.items[0]
  expect(g.visits).toHaveLength(1)
  expect(f.cash).toBe(before-item.price)
  expect(quote.cost).toBe(moneyFlow('共同帳',before,-item.price))
  expect(item.titles[0].shares.map(s=>s.percent)).toEqual([50,50])
  expect(g.book.facts[item.events[0]].payment?.cents).toBe(item.price)
  const previous=JSON.stringify([g.book,g.holdings,f.cash])
  expect(()=>assetAction(g,buy)).toThrow()
  expect(holdingsView(g)).toEqual(holdingsView(g))
  expect(JSON.stringify([g.book,g.holdings,f.cash])).toBe(previous)
  const replay=fresh()
  step(replay,buy)
  expect(replay.holdings).toEqual(g.holdings)
  const sale=holdingsView(g).items[0].actions.find(o=>o.label==='出售')!
  command(g,'出售')
  const proceeds=g.book.facts[item.events.at(-1)!].payment!.cents
  expect(f.cash).toBe(before-item.price+proceeds)
  expect(sale.income).toBe(moneyFlow('共同帳',before-item.price,proceeds))
  expect(proceeds).toBeLessThan(item.price)
  expect(()=>command(g,'出售')).toThrow()
})

test('承接住房僅登記變動，按揭自住房與新購多套住宅分列，個人投資只動自身帳戶',()=>{
  const inherited=fresh(),old=home(inherited)
  old.assets=27000
  const prior=old.cash
  syncHoldings(inherited)
  syncHoldings(inherited)
  expect(inherited.holdings.housing).toHaveLength(1)
  expect(inherited.holdings.items).toHaveLength(0)
  expect(old.cash).toBe(prior)
  const g=fresh(),f=home(g),base=funded(g)
  step(g,{type:'spend',id:'home'})
  const original=f.assets,quote=quotation(f.home,g.w.t)
  expect(original).toBe(quote.house.price)
  expect(holdingsView(g).dwelling).toBe(original/100)
  expect(g.book.facts[g.holdings.housing[0]].links).toEqual(['expense-'+f.major.at(-1)!.id])
  const familyCash=f.cash,personal=f.arrangement!.own
  assetAction(g,market(g,'商品住宅'))
  assetAction(g,market(g,'商品住宅','本人'))
  assetAction(g,market(g,'國債','本人'))
  const holdings=holdingsView(g)
  expect(holdings.items.filter(x=>x.name==='商品住宅').map(x=>x.number)).toEqual([2,1])
  expect(sharesOverview(g)).toBe(42*base)
  expect(f.cash).toBe(familyCash-42*base)
  expect(f.arrangement!.own).toBe(personal-43*base)
  expect(f.assets).toBe(original)
  expect(f.debt).toBe(quote.house.principal)
  g.w.t+=24
  holdingsTick(g)
  const jointHouse=g.holdings.items[0]
  expect(jointHouse.valued).toBe(g.w.t)
  expect(sharesOverview(g)).toBe(jointHouse.value)
  expect(g.book.facts[jointHouse.events.at(-1)!].payment).toBeUndefined()
  expect(f.assets).toBe(original)
  const bond=g.holdings.items.find(x=>x.product==='國債'&&x.id.startsWith('lot'))!
  expect(bond.value).toBeGreaterThan(bond.price)
  const savings=f.cash
  command(g,'出售',bond.id)
  expect(f.cash).toBe(savings)
  expect(f.arrangement!.own).toBeGreaterThan(personal-42*base)
})

test('逐案親議可處置明顯折舊。委託保養須先授權，費用不得動用最低保障或重複入帳',()=>{
  const g=fresh()
  funded(g)
  assetAction(g,market(g,'家用汽車'))
  command(g,'授權保養')
  const item=g.holdings.items[0],auth=item.upkeep!,start=home(g).cash
  const review=structuredClone(g),short=structuredClone(g),cancelled=structuredClone(g)
  g.orders['財產']=short.orders['財產']=cancelled.orders['財產']='委託日常'
  review.orders['財產']='逐案親議'
  home(short).cash=auth.cap
  command(cancelled,'撤回保養')
  for(const s of [g,review,short,cancelled]){
    s.w.t+=24
    holdingsTick(s)
    holdingsTick(s)
  }
  const care=item.events.map(id=>g.book.facts[id]).filter(f=>f.kind==='委託保養')
  expect(care).toHaveLength(1)
  expect(care[0].links).toContain(auth.id)
  expect(care[0].payment?.to).toBe(auth.agent)
  expect(home(g).cash).toBe(start-auth.cap)
  expect(home(short).cash).toBe(auth.cap)
  expect(home(cancelled).cash).toBe(start)
  expect(item.value).toBeGreaterThan(review.holdings.items[0].value)
  expect(item.value).toBeLessThan(item.price)
  const option=review.agenda.find(d=>d.kind==='財產')!.options.find(o=>o.title==='出售')!
  step(review,{type:'choose',id:option.id})
  expect(review.holdings.items[0].closed).toBe(review.w.t)
  expect(item.closed).toBeUndefined()
})

test('離婚沿用監護協議。再婚後仍須按原權屬結清，折價用本人積蓄，變賣兩份入帳同成同敗',()=>{
  const g=fresh(),f=home(g),former=partnerId(f.id,f.spouse!)
  f.children.push(g.w.t)
  assetAction(g,market(g,'郵票收藏'))
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-keep'})
  const item=g.holdings.items[0]
  expect(item.dispute).toMatchObject({former,percent:40})
  expect(item.titles.at(-1)!.shares[0].percent).toBe(60)
  expect(()=>command(g,'出售')).toThrow()
  const wait=g.agenda[0].options.find(o=>o.id.startsWith('asset-保留'))!
  step(g,{type:'choose',id:wait.id})
  g.w.t+=12
  marry(f,g.w.seed,g.w.t)
  syncKin(g)
  syncHoldings(g)
  const next=partnerId(f.id,f.spouse!),balance=cashOf(g,next),formerBalance=cashOf(g,former)
  expect(next).not.toBe(former)
  expect(sharesOverview(g)).toBe(0)
  expect(()=>command(g,'折價承接')).toThrow(/本人帳存款/)
  const keep=structuredClone(g),a=home(keep).arrangement!
  a.own=item.value
  command(keep,'折價承接')
  expect(a.own).toBe(item.value*0.6)
  expect(cashOf(keep,former)).toBe(formerBalance+item.value*0.4)
  expect(keep.holdings.items[0].titles.at(-1)!.shares).toEqual([{owner:officer(f.id),percent:100}])
  const failed=structuredClone(g)
  record(failed,{id:'asset-'+item.id+'-divide-other',at:g.w.t,kind:'測例',text:'重號',actors:[former]})
  const before=JSON.stringify([failed.book,failed.holdings,home(failed).arrangement])
  expect(()=>command(failed,'變賣分帳')).toThrow()
  expect(JSON.stringify([failed.book,failed.holdings,home(failed).arrangement])).toBe(before)
  command(g,'變賣分帳')
  const realized=item.value-Math.round(item.value*0.06)
  expect(f.arrangement!.own+cashOf(g,former)-formerBalance).toBe(realized)
  expect(cashOf(g,next)).toBe(balance)
  expect(holdingsView(g).items).toHaveLength(0)
  expect(()=>command(g,'變賣分帳')).toThrow()
})

test('按揭自住房、另購共有住宅及個人住宅並存，估值後分戶到折價結清均守恆',()=>{
  const g=fresh(),f=home(g),base=funded(g),a=f.arrangement!
  const former=partnerId(f.id,f.spouse!)
  f.children.push(g.w.t)
  const purchase=quotation(f.home,g.w.t).house
  step(g,{type:'spend',id:'home'})
  step(g,market(g,'商品住宅'))
  step(g,market(g,'商品住宅','本人'))
  const [shared,sole]=g.holdings.items
  step(g,{type:'asset',id:shared.id,mode:'授權保養'})
  g.w.t+=24
  g.visits=[]
  holdingsTick(g)
  expect(sharesOverview(g)).toBe(shared.value)
  expect(shared.value).not.toBe(shared.price)
  expect(shared.upkeep).toBeDefined()
  // 本戶和前配偶合併計價。另購的兩套各計一次，前配偶分得的現金已進個人帳。
  const total=()=>f.cash+a.own+cashOf(g,former)+f.assets-f.debt+shared.value+sole.value+
    a.previous.reduce((sum,ex)=>sum+ex.assets-ex.debt,0)
  const net=total()
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-away'})
  const ex=a.previous[0]
  expect(ex.guardian).toBe('對方')
  expect(ex.assets).toBe(Math.floor(purchase.price*60/100))
  expect(ex.debt+f.debt).toBe(purchase.principal)
  expect(ex.assets+f.assets).toBe(purchase.price)
  expect(holdingsView(g).dwelling).toBe(f.assets/100)
  expect(sharesOverview(g)).toBe(0)
  expect(shared.dispute).toMatchObject({former,percent:60})
  expect(shared.upkeep).toBeUndefined()
  expect(sole.dispute).toBeUndefined()
  expect(total()).toBe(net)
  const compensation=Math.floor(shared.value*60/100)
  const before=cashOf(g,former)
  step(g,{type:'choose',id:g.agenda[0].options.find(o=>o.title==='折價承接')!.id})
  expect(cashOf(g,former)).toBe(before+compensation)
  expect(shared.titles.at(-1)!.shares).toEqual([{owner:officer(f.id),percent:100}])
  expect(total()).toBe(net)
})

test('親屬自費買賣不動共同帳。尚未告知不顯示，知情也不能代售',()=>{
  const g=fresh(),k=g.kin.people.find(x=>x.role==='手足')!,who=officer(me(g).id)
  k.trust=0
  let t=23
  while(roll(g.w.seed,k.birth,t,825,100)>=35)t+=24
  g.w.t=t
  k.cash=rates(t)[0]*20
  const own=k.cash,joint=home(g).cash
  holdingsTick(g)
  const item=g.holdings.items.find(x=>x.account===k.id)!
  expect(cashOf(g,k.id)).toBe(own-item.price)
  const id=item.events[0]
  expect(known(g,who,id)).toEqual([])
  expect(JSON.stringify(holdingsView(g))).not.toContain(k.name)
  expect(()=>command(g,'出售',item.id)).toThrow()
  g.w.t++
  k.trust=70
  step(g,{type:'relative',mode:'ask',id:k.id})
  expect(holdingsView(g).history).toContainEqual(expect.objectContaining({at:t+1,text:expect.stringContaining(g.book.facts[id].text)}))
  expect(holdingsView(g).items).toHaveLength(0)
  expect(()=>command(g,'出售',item.id)).toThrow()
  g.w.t=t+24
  k.cash=0
  holdingsTick(g)
  expect(item.closed).toBe(t+24)
  expect(cashOf(g,k.id)).toBeGreaterThan(0)
  expect(home(g).cash).toBe(joint)
  assetAction(g,market(g,'郵票收藏'))
  expect(holdingsView(g).items[0].number).toBe(1)
})
