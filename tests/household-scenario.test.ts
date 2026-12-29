import {expect,test} from 'vitest'
import {defaults,type Fact,type Option} from '../packages/career/api.ts'
import {estimate,familyView,household,maintenance,payFor,rates,settle,spend,willing} from '../packages/career/family.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {offerFacts,transferOptions} from '../packages/career/household.ts'
import type {Game} from '../packages/career/life.ts'
import {conflicts,conflictsInPost} from '../packages/career/officials.ts'
import {home,me,town} from '../packages/career/society.ts'

const request=(g:Game,id:string)=>step(g,{type:'spend',id})
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const replay=(g:Game):Game=>JSON.parse(JSON.stringify(g))
function until(g:Game,t:number){
  while(g.w.t<t||pending(g)){
    const d=pending(g)
    if(d)choose(g,d.options.find(o=>!o.disabled)!.id)
    else step(g,{type:'advance',ticks:t-g.w.t})
  }
}
const member={id:9,grade:0,birth:-530,entered:0}
test('購房借款只撥一次，年結後同日支出回補當年，月帳及次年可逐分對帳',()=>{
  const t=456,base=rates(t)[0],initial=30*base
  const f=household(member,0,t,99,defaults)
  f.cash=initial
  spend(f,t,'home',0)
  expect(f.cash).toBe(initial-18*base)
  for(let n=t+1;n<=t+23;n+=2)settle(member,f,n,0,99,true,true)
  const old=f.cash
  spend(f,t+23,'parents',0)
  expect(f.cash).toBe(old-rates(t)[1])
  const [,i,o,c,d,finance,paid,price]=f.annual[0]
  expect([finance,price,d]).toEqual([20*base,38*base,20*base-paid])
  expect(initial+i+finance-o).toBe(c)
  expect(f.monthly.at(-1)![3]).toBe(f.cash)
  expect(f.out).toBe(0)
  for(let n=t+25;n<=t+47;n+=2)settle(member,f,n,0,99,true,true)
  let cash=initial,debt=0
  for(const [,inflow,outflow,balance,owing,loan,repay] of f.monthly){
    cash+=inflow+loan-outflow;debt+=loan-repay
    expect([cash,debt]).toEqual([balance,owing])
  }
  expect([cash,debt]).toEqual([f.cash,f.debt])
  expect(f.annual[1][5]).toBe(0)
})
test('無力支付時先受周轉額度限制，留存未付款，收入恢復後優先補繳',()=>{
  const f=household(member,0,0,1,defaults)
  const base=rates(0)[0]
  payFor(f,0,8*base,'看護',0,'父母')
  expect([f.cash,f.debt,f.unpaid]).toEqual([0,6*base,base])
  const projection=estimate(member,f,1,0)
  expect(projection.arrears).toBeGreaterThan(0)
  expect(projection.loan).toBe(0)
  settle(member,f,1,0,1,true,true)
  expect(f.unpaid).toBe(base-projection.arrears)
  expect(f.monthly[0][2]).toBe(7*base+projection.expenses)
})
test('幹部配偶沿用現職人物及任期，夫妻薪資只計一次，無法透過隨遷更換配偶職務',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'})
  const f=home(g),id=g.w.spouse!,q=g.w.people[id],other=g.families[id]
  expect(f.spouse!.name).toBe(q.name)
  expect(other.spouse!.officer).toBe(g.w.player)
  expect(conflicts(g.w,g.w.player!,id)).toBe(true)
  expect(conflictsInPost(g.w,g.w.seats[q.seat!],g.w.seats[me(g).seat!],0)).toBe(false)
  expect(familyView(me(g),f,0,town(g)).spouseId).toBe(q.id)
  const cash=()=>f.cash+f.arrangement!.own+other.cash
  const m=estimate(me(g),f,1,town(g)),old=cash()
  until(g,1)
  expect(cash()-old).toBe(m.pay+m.spouse-m.expenses)
  expect(f.spouse!.reserve).toBe(other.cash)
  expect(willing(f,1)).toBe(false)
  expect(()=>request(g,'move')).toThrow()
  request(g,'split');choose(g,'share-need')
  until(g,3)
  expect(other.contributions!.shared).toBe(estimate(me(g),f,3,town(g)).shared)
})
test('離婚可選擇照顧方，財產債務守恆，前配偶繼續任職，重讀再婚後扶養費仍逐月相符',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'})
  const id=g.w.spouse!,terms=structuredClone(g.w.people[id].terms),f=home(g)
  f.childDue=-1;f.children.push(0);f.assets=12000;f.debt=2301;f.unpaid=701;f.cash=10001
  const total=(s:Game)=>[home(s),s.families[id]].reduce((sum,h)=>sum+h.cash+h.assets-h.debt-(h.unpaid??0),0)
  const opening=total(g)
  request(g,'separate')
  const b=replay(g)
  choose(g,'divorce-away');choose(b,'divorce-keep')
  for(const branch of [g,b]){
    expect(total(branch)).toBe(opening)
    expect(branch.w.spouse).toBeUndefined()
    expect(branch.w.people[id].terms).toEqual(terms)
    expect([...home(branch).children,...branch.families[id].children]).toEqual([0])
    expect(branch.families[id].spouse).toBeNull()
    until(branch,12)
    request(branch,'match');choose(branch,'marry')
    expect(home(branch).spouse!.officer).toBeUndefined()
    until(branch,15)
  }
  const due=maintenance(f.arrangement!.previous[0],15)
  expect(f.arrangement!.previous[0].received).toBe(8*due)
  expect(home(b).arrangement!.previous[0].paid).toBe(8*due)
  expect(estimate(me(g),f,15,town(g)).outgoing).toBe(due)
  expect(estimate(me(b),home(b),15,town(b)).incoming).toBe(due)
  expect(estimate(me(g),f,18*24,town(g)).outgoing).toBe(0)
  expect(familyView(me(g),f,15,town(g)).children).toContain(g.w.people[id].name)
})
test('自行結識只在同意後成家，重讀保留介紹信。未婚可選停止安排',()=>{
  const g=start(defaults)
  request(g,'match')
  const b=replay(g),choice=pending(g)!.options.find(o=>o.id.startsWith('marry-officer-'))!
  choose(g,choice.id);choose(b,'stay-single')
  expect(home(g).spouse!.officer).toBe(Number(choice.id.split('-').at(-1)))
  expect(home(b).spouse).toBeNull()
  expect(home(b).nextMarriage).toBe(-1)
})
test('同地平調不重問分居，跨地先看房租、搬遷與配偶意願。失約和履約產生不同結果',()=>{
  const g=start({...defaults,married:true}),f=home(g)
  f.spouse!.mobile=true
  const options:Option[]=[{id:'ack',title:'辦理交接',detail:''}],facts:Fact[]=[]
  offerFacts(g,1,0,facts)
  expect(facts.map(o=>o.label)).toEqual(expect.arrayContaining(['異地居住月費','一次搬遷費','配偶意向']))
  f.home=1
  transferOptions(g,0,options,[])
  expect(options.map(o=>o.id)).toEqual(['ack'])
  transferOptions(g,2,options,[])
  expect(options.map(o=>o.id)).toContain('semester')
  f.home=0
  request(g,'together');choose(g,'house-repair')
  const b=replay(g)
  b.w.difficulty='寫實'
  until(g,12);until(b,12)
  expect(f.arrangement!.trust).toBeGreaterThan(home(b).arrangement!.trust)
  expect(home(b).arrangement!.misses).toBe(1)
  expect(f.arrangement!.careAt).toBe(6)
  expect(f.changes.at(-1)![1]).toContain('依約')
})
