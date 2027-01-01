import {beforeAll,expect,test} from 'vitest'
import {budgets,defaults} from '../packages/career/api.ts'
import {propose} from '../packages/career/deals.ts'
import {family,known,officer,unit} from '../packages/career/events.ts'
import {estimate,expenses,familyView,household,money,rates,salary,settle,spend,type Member} from '../packages/career/family.ts'
import {ledgerChoices,transfer} from '../packages/career/finance.ts'
import {start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {holder,regionId} from '../packages/career/officials.ts'
import {principal} from '../packages/career/proceeds.ts'
import {home,me,town} from '../packages/career/society.ts'

const member:Member={id:1,birth:-528,entered:0,grade:0}
const setup={...defaults,party:true,background:'高幹子弟'} as const

test('待遇生效前後及同級轉正只算一次，地區薪資、異地費和家庭階段按實際條件變化',()=>{
  const p:Member={...member,payStep:{from:24,grade:1,name:'享受待遇'}}
  const here=regionId('ah-fengyang'),there=regionId('gd-guangning')
  expect(salary(p,23,here)).toBe(salary(member,23,here))
  expect(salary(p,24,here)).toBeGreaterThan(salary(member,24,here))
  expect(salary(p,24,here,1)).toBe(salary(p,24,here))
  expect(salary(p,24,here,2)).toBe(salary({...member,grade:2},24,here))
  expect(p.grade).toBe(0)
  p.restrictions=[{from:24,until:30,scope:'降低薪級',source:'處分'}]
  expect(salary(p,25,here)).toBe(salary(member,25,here))
  for(const t of [0,300,(2025-1979)*24]){
    const q={...member,birth:t-528,entered:t}
    const f=household(q,here,t,setup.seed,setup)
    const ordinary=estimate(q,f,t,here)
    expect(ordinary.delta).toBeGreaterThan(0)
    expect(ordinary.pay).toBe(rates(t)[0])
    const spouse=household(q,here,t,setup.seed,{...setup,married:true})
    spouse.children=[t-15*24]
    const away=estimate(q,spouse,t,there)
    expect(away.pay).toBeGreaterThan(ordinary.pay)
    expect(away.housing).toBeGreaterThan(rates(t)[2])
    expect(away.tuition).toBeGreaterThan(0)
    expect(estimate(q,spouse,t,there,'move').housing).toBe(0)
    expect(estimate(q,spouse,t+7*24,there).tuition).toBe(0)
    const ranks=budgets.map(budget=>estimate({...q,grade:8},{...f,budget},t,there))
    expect(ranks.every((m,i)=>!i||m.costs>ranks[i-1].costs)).toBe(true)
    expect(ranks.at(-1)!.costs).toBeGreaterThan(2*ranks.at(-1)!.pay)
  }
})

test('子女書籍、長輩照護及出遊按共同帳實付，適用家庭成員、間隔與和睦上限都生效',()=>{
  const f=household(member,0,0,setup.seed,{...setup,married:true})
  f.harmony=95
  const ids=(t:number)=>expenses(f,t,0).map(o=>o.id)
  expect(ids(0)).not.toContain('books')
  f.children=[-12*24]
  for(const [at,id] of [[0,'books'],[2,'elder-help'],[4,'outing']] as const){
    const before=f.cash,option=expenses(f,at,0).find(o=>o.id===id)!
    spend(f,at,id,0)
    expect(option.cost).toContain(money(before-f.cash))
    expect(f.major.at(-1)?.amount).toBe(before-f.cash)
    expect(f.major.at(-1)?.beneficiary).toBe(({books:'子女','elder-help':'父母',outing:'家庭'})[id])
    expect(ids(at+2)).not.toContain(id)
  }
  expect(f.harmony).toBe(100)
  expect(ids(12)).toContain('books')
  f.arrangement!.parentsLostAt=12
  expect(ids(12)).not.toContain('elder-help')
  expect(expenses(f,16,1).some(o=>o.id==='outing')).toBe(false)
  f.cash=1
  expect(()=>spend(f,16,'outing',0)).toThrow()
  expect([f.cash,f.debt]).toEqual([1,0])
})

test('超高用度的短缺分列基本缺口和自選升級，授信用畢後只將實付列作當月支出',()=>{
  const f=household(member,0,0,setup.seed,defaults)
  f.budget='奢華'
  const m=estimate(member,f,1,0)
  expect(m.basicGap).toBe(0)
  expect(m.upgradeGap).toBe(-m.delta)
  const unpaid={...member,custody:{kind:'在押' as const,from:1,source:'停薪'}}
  const short=estimate(unpaid,f,1,0)
  expect(short.basicGap).toBe(short.expenses-short.upgrade)
  expect(short.upgradeGap).toBe(short.upgrade)
  f.cash=0
  f.debt=6*rates(1)[0]
  settle(member,f,1,0,1979,true,true)
  expect(f.living?.[0]).toMatchObject({borrowed:0,unpaid:-m.delta,comfort:0})
  expect(f.monthly[0][2]).toBe(m.income)
  expect(f.unpaid).toBe(-m.delta)
  expect(f.living![0].gap).toBeUndefined()
  const due=estimate(unpaid,f,3,0)
  settle(unpaid,f,3,0,1979,true,true)
  expect(f.living![1]).toMatchObject({basicGap:due.basicGap,upgradeGap:due.upgradeGap,
    gap:{income:0,housing:0,travel:0,care:due.care,tuition:0,maintenance:0}})
})

let initial:string
beforeAll(()=>{initial=JSON.stringify(start(setup))},30000)
const fresh=():Game=>JSON.parse(initial)

test('正式開局主動添置家具，有收據、一次扣款與實際效果，五檔月費及年末選擇使用同一試算',()=>{
  const g=fresh(),p=me(g),f=home(g),here=town(g)
  const cash=f.cash,harmony=f.harmony,local={...g.locals[here]}
  const view=familyView(p,f,0,here)
  expect(view.budgetOptions.map(v=>v.budget)).toEqual(budgets)
  for(const {budget,costs,balance} of view.budgetOptions){
    const m=estimate(p,{...f,budget},0,here)
    expect(costs).toContain(money(m.costs))
    expect(balance).toContain(money(Math.abs(m.delta)))
    expect(ledgerChoices(g).find(o=>o.id==='ledger-'+budget)).toMatchObject({cost:costs,forecast:'共同帳'+balance})
  }
  expect(view.options.find(o=>o.id==='furnish')?.cost).toContain('一次付清')
  step(g,{type:'spend',id:'furnish'})
  expect([f.cash,f.harmony]).toEqual([cash-9600,harmony+4])
  const receipt=g.book.facts['expense-'+f.major.at(-1)!.id]
  expect(receipt.payment).toMatchObject({from:family(p.id),cents:9600})
  expect(receipt.text).toContain('家庭和睦 +4 點')
  expect(g.locals[here]).toEqual(local)
  expect(()=>step(g,{type:'spend',id:'furnish'})).toThrow()
  expect(expenses(f,22,here).some(o=>o.id==='furnish')).toBe(false)
  expect(expenses(f,24,here).some(o=>o.id==='furnish')).toBe(true)
  step(g,{type:'budget',budget:'奢華'})
  expect(f.cash).toBe(cash-9600)
  step(g,{type:'advance',ticks:1})
  expect(f.cash).toBe(cash-9600-15440)
  expect(f.monthly[0][2]).toBe(9600+19200+240)
})

test('隔離比較合法財產和利益款：同額轉入後維持奢華兩年消耗積蓄，調低後回升，原件與責任不消失',()=>{
  // 僅控制所得來源和金額，先走收款及轉帳，再隔離其他事件，連跑實際家計月結。
  function run(illicit:boolean){
    const g=fresh(),p=me(g),f=home(g),here=town(g),mine=officer(p.id),cents=400000
    let source='合法投資收回'
    if(illicit){
      const id=g.contacts.find(i=>{
        const q=g.w.people[i],s=g.w.seats[q.seat!]
        return q.grade>=2&&s?.place===here&&!s.party&&holder(g.w,s,false)===q
      })!
      step(g,{type:'visit',id,intent:'請益'})
      const target=targets(g,p.id).find(q=>q.kind==='資源分配')!
      const d=propose(g,{actor:p.id,place:target.place,target,started:'對方接洽',form:'現金',benefit:mine,cents,demand:'先付款'})!
      step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
      source=d.paid!
    }else transfer(g,{id:source,from:unit('投資機構'),to:mine,cents,kind:'收回投資',text:'合法投資到期，收回本金。'})
    const original=structuredClone(g.book.facts[source])
    expect(original.payment).toMatchObject({to:mine,cents})
    expect(known(g,mine,source).length).toBeGreaterThan(0)
    step(g,{type:'finance',mode:'轉入家計',cents})
    step(g,{type:'budget',budget:'奢華'})
    expect(f.arrangement!.own).toBe(0)
    const cash=f.cash
    for(let t=1;t<=47;t+=2){
      g.w.t=t
      const before=f.cash,m=estimate(p,f,t,here)
      settle(p,f,t,here,g.w.seed,true,true)
      settle(p,f,t,here,g.w.seed,true,true)
      expect(f.cash).toBe(before+m.delta)
      expect(f.cash).toBeLessThan(before)
    }
    expect(f.living).toHaveLength(24)
    expect(f.annual).toHaveLength(2)
    expect(f.living?.some(row=>row.comfort===3)).toBe(true)
    expect(f.living?.every(row=>row.basicGap===0&&row.upgradeGap>0)).toBe(true)
    expect(f.cash).toBeLessThan(cash/5)
    expect(f.cash).toBeGreaterThan(0)
    expect(f.debt).toBe(0)
    // 同一時點停止外來收入，再追三年。困難應出在自選支出，不該誤報基本生活不足。
    const continued=structuredClone(f)
    for(let t=49;t<=119;t+=2)settle(p,continued,t,here,g.w.seed,true,true)
    expect(continued.cash).toBe(0)
    expect(continued.debt).toBeGreaterThan(0)
    expect(continued.unpaid).toBeGreaterThan(0)
    expect(continued.living!.slice(-36).every(m=>!m.basicGap&&m.upgradeGap>0)).toBe(true)
    expect(continued.living!.at(-1)!.comfort).toBe(0)
    const low=f.cash
    step(g,{type:'budget',budget:'適中'})
    g.w.t=49
    settle(p,f,49,here,g.w.seed,true,true)
    expect(f.cash).toBeGreaterThan(low)
    expect(f.living!.at(-1)?.upgrade).toBe(0)
    expect(g.book.facts[source]).toEqual(original)
    if(illicit)expect(principal(g,source)).toBe(cents)
    else expect(g.deals.rows.some(d=>d.actor===p.id)).toBe(false)
    const ledger=familyView(p,f,49,here).ledger
    expect(ledger.some(row=>row.kind==='年結'&&row.text.includes('自選升級'))).toBe(true)
    for(let t=51;t<=119;t+=2)settle(p,f,t,here,g.w.seed,true,true)
    expect(f.cash).toBeGreaterThan(low)
    expect(f.debt+(f.unpaid??0)).toBe(0)
    return {months:f.living,annual:f.annual,continued:continued.annual}
  }
  expect(run(true)).toEqual(run(false))
},15000)

test('同一基層薪俸維持五年適中生活，不靠轉入、借款或延付',()=>{
  const g=fresh(),f=home(g),p=me(g),here=town(g),cash=f.cash
  for(let t=1;t<=119;t+=2)settle(p,f,t,here,g.w.seed,true,true)
  expect(f.annual).toHaveLength(5)
  expect(f.living).toHaveLength(60)
  expect(f.living?.every(m=>m.budget==='適中'&&!m.basicGap&&!m.upgrade&&!m.borrowed&&!m.unpaid)).toBe(true)
  expect(f.cash).toBeGreaterThan(cash)
  expect(f.debt+(f.unpaid??0)).toBe(0)
})
