import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {businessAction,businessConflict,enterpriseTick,enterpriseValue,enterpriseView,syncEnterprise,type BusinessAction} from '../packages/career/enterprise.ts'
import {family,inform,known,officer,unit} from '../packages/career/events.ts'
import {marry,money,rates} from '../packages/career/family.ts'
import {cashOf,financeView} from '../packages/career/finance.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {kinAction,kinCash,partnerId,syncKin} from '../packages/career/kin.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me} from '../packages/career/society.ts'

let opening:string
beforeAll(()=>{opening=JSON.stringify(start({...defaults,married:true,background:'經商家庭'}))},60000)
const fresh=():Game=>JSON.parse(opening)
const kin=(g:Game,role:string)=>g.kin.people.find(k=>k.role===role)!
const ask=(g:Game,role='父親')=>step(g,{type:'business',mode:'商議創業',id:kin(g,role).id})
const choice=(g:Game,mode:BusinessAction['mode'])=>enterpriseView(g).firms[0].choices.find(o=>o.action.mode===mode)!
function joint(){
  const g=fresh()
  ask(g)
  step(g,choice(g,'共同出資').action)
  return g
}
const tick=(g:Game,t:number)=>{g.w.t=t;enterpriseTick(g)}
const snapshot=(g:Game)=>JSON.stringify([g.enterprise,g.book,g.kin,home(g),g.visits,g.energy,g.agenda])

test('先詢問有意願的創業人。出資須另議，保留共同帳、配偶代表與在任本人職務',()=>{
  const g=fresh(),f=home(g),p=me(g),k=kin(g,'父親'),s=kin(g,'配偶')
  const before=f.cash,own=kinCash(g,k),[base]=rates(0)
  ask(g)
  const c=g.enterprise.firms[0]
  expect(c.name).toContain('家庭')
  expect(c.manager).toBe(k.id)
  expect(c.cash).toBe(1.5*base)
  expect(kinCash(g,k)+c.cash).toBe(own)
  expect(f.cash).toBe(before)
  const a=choice(g,'共同出資').action
  expect(parseAction(a)).toEqual(a)
  const prior=snapshot(g)
  expect(()=>parseAction({...a,manager:officer(p.id)})).toThrow()
  expect(()=>parseAction({...a,guest:k.id})).toThrow()
  expect(()=>parseAction({...a,mode:'邀請合資'})).toThrow()
  expect(()=>step(g,{...a,id:c.id})).toThrow()
  expect(()=>ask(g)).toThrow()
  expect(snapshot(g)).toBe(prior)
  step(g,a)
  expect(c.cash).toBe(2.25*base)
  expect(f.cash).toBe(before-.75*base)
  expect(c.shares).toEqual([{owner:k.id,units:100},{owner:family(p.id),via:s.id,units:50}])
  const tx=Object.values(g.book.facts).find(r=>r.kind==='共同出資')!
  expect(tx.payment).toMatchObject({from:family(p.id),to:c.id,cents:.75*base})
  expect(tx.actors).toEqual(expect.arrayContaining([k.id,officer(p.id),s.id]))
  expect(tx.office?.holder).toBe(officer(p.id))
  expect(enterpriseView(g).firms[0].amount).toBe(.75*base/100)
  expect(enterpriseValue(g,true)).toBe(.75*base)
  expect(g.visits).toHaveLength(2)
  const after=snapshot(g)
  expect(()=>step(g,a)).toThrow()
  expect(snapshot(g)).toBe(after)
})

test('親屬自行開業，傳聞與信任改變均不公開報表。實際告知時只能看當時的餘額',()=>{
  const g=fresh(),p=officer(me(g).id),k=kin(g,'父親')
  const prior=financeView(g).history
  // 按每年的自主開業窗口推進，不把特定名冊中的開店月份當作收到通知的日期。
  for(let t=11;t<5*24&&!g.enterprise.firms.some(c=>c.manager===k.id);t+=24)tick(g,t)
  const c=g.enterprise.firms.find(c=>c.manager===k.id)!
  const report=c.statements[0].id,amount=c.cash
  expect(enterpriseView(g).firms).toEqual([])
  expect(known(g,p,report)).toEqual([])
  expect(financeView(g).history).toEqual(prior)
  k.trust=100
  inform(g,report,p,'傳聞','聽說有新店。',k.id)
  expect(enterpriseView(g).firms).toEqual([])
  g.w.t++
  kinAction(g,{type:'relative',mode:'ask',id:k.id})
  const initial=enterpriseView(g).firms[0]
  expect(initial.cash).toBe(amount/100)
  expect(initial.asOf).not.toBe(initial.heard)
  expect(initial.choices).toEqual([])
  k.trust=20
  tick(g,c.since+24)
  expect(c.cash).not.toBe(amount)
  expect(enterpriseView(g).firms[0]).toEqual(initial)
  expect(known(g,p,c.statements.at(-1)!.id)).toEqual([])
  const before=snapshot(g)
  expect(()=>businessAction(g,{type:'business',mode:'協議退資',id:c.statements.at(-1)!.id})).toThrow()
  expect(snapshot(g)).toBe(before)
})

test('未持份也能按曾收到的報表申報，不能從迴避申請看見未告知的年報或代為提款',()=>{
  const g=fresh(),p=me(g),seat=g.w.seats[p.seat!],k=kin(g,'父親')
  ask(g)
  const c=g.enterprise.firms[0],report=c.statements[0]
  k.trust=20
  tick(g,24)
  const hidden=c.statements.at(-1)!
  expect(hidden.id).not.toBe(report.id)
  expect(known(g,officer(p.id),hidden.id)).toEqual([])
  seat.chief=true
  syncEnterprise(g)
  expect(g.agenda).toHaveLength(0)
  const v=enterpriseView(g).firms[0]
  expect(v.choices.map(o=>o.label)).toEqual(['提出迴避'])
  expect(v.cash).toBe(report.cash/100)
  expect(g.book.facts[c.overlap!.id].links).toEqual([report.id])
  const filing=parseAction(v.choices[0].action)
  const stale=structuredClone(g)
  stale.w.seats[p.seat!].chief=false
  expect(()=>step(stale,filing)).toThrow()
  const before=c.cash
  step(g,filing)
  expect(c.cash).toBe(before)
  expect(enterpriseView(g).firms[0].reported).toBe(true)
  expect(enterpriseView(g).firms[0].cash).toBe(report.cash/100)
  expect(known(g,officer(p.id),hidden.id)).toEqual([])
  expect(()=>step(g,{type:'business',mode:'協議退資',id:hidden.id})).toThrow()
})

test('親屬自有資金合夥可以拒絕，拒絕後舊邀請失效。本人不能代替出資人提款',()=>{
  const g=fresh(),k=kin(g,'母親'),f=home(g)
  ask(g)
  const a=choice(g,'邀請合資').action
  expect(a.guest).toBe(k.id)
  const c=g.enterprise.firms[0],cash=k.cash,before=f.cash,value=c.cash
  const decline=structuredClone(g)
  kin(decline,'母親').trust=0
  step(decline,a)
  expect(kin(decline,'母親').cash).toBe(cash)
  expect(decline.enterprise.firms[0].shares).toHaveLength(1)
  expect(()=>step(decline,a)).toThrow()
  expect(()=>step(g,{...a,guest:officer(me(g).id)})).toThrow()
  step(g,a)
  expect(c.shares[1]).toEqual({owner:k.id,units:50})
  expect(c.cash+k.cash).toBe(cash+value)
  expect(f.cash).toBe(before)
  expect(enterpriseView(g).firms[0].choices).toEqual([])
  expect(()=>step(g,{type:'business',mode:'協議退資',id:c.statements.at(-1)!.id})).toThrow()
})

test('追加分紅按當期週轉需求留底，分出可分配部分，沒有餘款不能再提',()=>{
  const g=joint(),c=g.enterprise.firms[0],f=home(g)
  // 隔離當地旺市，讓年報實際產生大於週轉需求的現金，不直接填寫盈餘或報價。
  g.locals[c.place].economy=90
  for(let t=24;t<=24*10;t+=24)tick(g,t)
  const [base]=rates(g.w.t)
  const before=f.cash,amount=c.cash-base,retained=c.retained
  expect(c.cash-retained).toBe(9000)
  expect(base).toBe(11900)
  expect(amount).toBeGreaterThan(0)
  expect(amount).toBeLessThan(retained)
  const o=choice(g,'商議分紅')
  expect(o.detail).toContain(money(amount))
  expect(o.forecast).toContain('同意後共同帳 +'+money(Math.floor(amount/3)))
  expect(o.income).toBeUndefined()
  businessAction(g,o.action)
  expect(g.briefing).toContain('共同帳實收 '+money(Math.floor(amount/3)))
  expect([c.cash,c.retained,f.cash-before]).toEqual([base,retained-amount,Math.floor(amount/3)])
  expect(choice(g,'商議分紅')).toBeUndefined()
  expect(()=>businessAction(g,o.action)).toThrow()
})

test('年度盈虧、分紅與退資對帳。重讀與重複結算不改變餘額，重大決策以外由委託程度控制',()=>{
  const g=joint(),c=g.enterprise.firms[0],f=home(g),k=kin(g,'父親')
  const detailed=structuredClone(g)
  detailed.orders['企業']='逐案親議'
  tick(detailed,24)
  expect(pending(detailed)?.kind).toBe('企業')
  const choiceId=pending(detailed)!.options.find(o=>o.title==='商議分紅')!.id
  const additional=detailed.enterprise.firms[0].retained
  expect(additional).toBeGreaterThan(0)
  const cash=home(detailed).cash
  step(detailed,{type:'choose',id:choiceId})
  expect(home(detailed).cash).toBe(cash+Math.floor(additional/3))
  expect(detailed.enterprise.firms[0].retained).toBe(0)
  expect(pending(detailed)).toBeNull()

  const replay=JSON.parse(JSON.stringify(g)) as Game
  const profits:number[]=[]
  for(const t of [24,48,72,96,120]){
    const start=c.cash,house=f.cash,personal=k.cash
    tick(g,t)
    tick(replay,t)
    const {sales,cost,distributed}=c.statements.at(-1)!.result!
    profits.push(sales-cost)
    expect(g.agenda).toHaveLength(0)
    expect(c.cash).toBe(start+sales-cost-distributed)
    expect(f.cash+k.cash-personal-house).toBe(distributed)
    expect(f.cash-house).toBe(Math.floor(distributed/3))
    expect(snapshot(replay)).toEqual(snapshot(g))
    const settled=snapshot(g)
    enterpriseView(g)
    tick(g,t)
    expect(snapshot(g)).toBe(settled)
  }
  expect(Math.min(...profits)).toBeLessThan(0)
  expect(Math.max(...profits)).toBeGreaterThan(0)
  const original=c.cash+f.cash,exit=choice(g,'協議退資').action
  step(g,exit)
  expect(c.shares).toEqual([{owner:k.id,units:100}])
  expect(c.cash+f.cash).toBe(original)
  expect(()=>step(g,exit)).toThrow()
  const entries=Object.values(g.book.facts).filter(x=>x.payment?.from===unit('市場')&&x.payment?.to===c.id)
  expect(entries).toHaveLength(5)
})

test('分戶按照顧子女的約定分配收益權。再婚後各收各的分紅，原經營人不變',()=>{
  const g=joint(),f=home(g),c=g.enterprise.firms[0],self=officer(me(g).id),former=partnerId(f.id,f.spouse!)
  f.children.push(0)
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-away'})
  expect(c.shares).toEqual([{owner:kin(g,'父親').id,units:100},{owner:self,units:20},{owner:former,units:30}])
  expect(enterpriseValue(g,true)).toBe(0)
  expect(enterpriseValue(g)).toBe(Math.floor(c.cash*20/150))
  expect(c.statements.at(-2)!.shares[1].owner).toBe(family(f.id))
  const once=snapshot(g)
  syncEnterprise(g)
  expect(snapshot(g)).toBe(once)
  expect(pending(g)?.title).toContain('分戶')
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  g.w.t=12
  marry(f,g.w.seed,g.w.t)
  syncKin(g)
  syncEnterprise(g)
  const next=partnerId(f.id,f.spouse!),house=f.cash,mine=cashOf(g,self),then=cashOf(g,former),now=cashOf(g,next)
  tick(g,24)
  const paid=c.statements.at(-1)!.result!.distributed
  expect(paid).toBeGreaterThan(0)
  expect(cashOf(g,self)).toBe(mine+Math.floor(paid*20/150))
  expect(cashOf(g,former)).toBe(then+Math.floor(paid*30/150))
  expect(cashOf(g,next)).toBe(now)
  expect(f.cash).toBe(house)
  expect(c.manager).toBe(kin(g,'父親').id)
  const due=Math.floor(c.cash*20/150),personal=cashOf(g,self)
  businessAction(g,choice(g,'協議退資').action)
  expect(cashOf(g,self)).toBe(personal+due)
  expect(c.shares.map(s=>s.owner)).toEqual([c.manager,former])
  expect(f.cash).toBe(house)
})

test('分管範圍重疊會擋下新增出資，任職變動則須本人決定迴避。委託日常無法代答',()=>{
  const g=fresh(),p=me(g),seat=g.w.seats[p.seat!]
  ask(g)
  const a=choice(g,'共同出資').action,c=g.enterprise.firms[0]
  const old=seat.field
  seat.field=c.field
  expect(businessConflict(g,c)).toBeDefined()
  expect(choice(g,'共同出資').disabled).toContain('迴避')
  const before=snapshot(g)
  expect(()=>step(g,a)).toThrow()
  expect(snapshot(g)).toBe(before)
  seat.field=old
  step(g,a)
  g.orders['企業']='委託日常'
  seat.chief=true
  g.w.t=24
  syncEnterprise(g)
  syncEnterprise(g)
  enterpriseTick(g)
  expect(g.agenda).toHaveLength(1)
  expect(pending(g)!.options.find(o=>o.title==='協議退資')?.income).toContain(money(enterpriseValue(g)))
  const option=pending(g)!.options.find(o=>o.title==='提出迴避')!
  step(g,{type:'choose',id:option.id})
  expect(pending(g)).toBeNull()
  const receipt=g.book.facts[c.overlap!.filed!]
  expect(receipt.links).toEqual([c.overlap!.id])
  expect(enterpriseView(g).firms[0].reported).toBe(true)
  expect(enterpriseView(g).firms[0].choices.some(o=>o.label==='提出迴避')).toBe(false)
  expect(()=>step(g,{type:'choose',id:option.id})).toThrow()
})

test('無意願、機關幹部、無足額、過期提議均不能投資。1991 年採用當期幣值',()=>{
  const g=fresh()
  const k=kin(g,'父親')
  k.trust=0
  ask(g)
  expect(g.enterprise.firms).toHaveLength(0)
  g.w.t=300
  k.trust=65
  k.job='機關幹部'
  ask(g)
  expect(g.enterprise.firms).toHaveLength(0)
  k.job='店務'
  const [base]=rates(300)
  k.cash=3*base
  g.w.t++
  ask(g)
  expect(enterpriseView(g).year).toBe('家族企業')
  expect(g.enterprise.firms[0].cash).toBe(Math.floor(1.5*base))
  const a=choice(g,'共同出資')
  expect(a.disabled).toContain('基準薪資')
  expect(()=>businessAction(g,a.action)).toThrow()
  home(g).cash=5*base
  g.w.t+=6
  expect(()=>businessAction(g,a.action)).toThrow()
})
