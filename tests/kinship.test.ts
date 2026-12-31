import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {blocsTick,blocsView} from '../packages/career/blocs.ts'
import {dealsView,progressDeals,propose} from '../packages/career/deals.ts'
import {businessAction,businessOffer,enterpriseTick,enterpriseView,orderMarket,representationBarred,syncEnterprise} from '../packages/career/enterprise.ts'
import {estateTick} from '../packages/career/estate.ts'
import {family,known,knownOriginal,officer,relative,unit} from '../packages/career/events.ts'
import {cashOf,contractor,contractCapacity,medicalCost,paymentCapacity,tradeTick} from '../packages/career/finance.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import {businessExcluded,relatedOfficer} from '../packages/career/interests.ts'
import {kinAction,kinView} from '../packages/career/kin.ts'
import {workDecision} from '../packages/career/leadership.ts'
import {answerLegacy,legacyDecision,legacyTick,legacyView,rememberDeparture} from '../packages/career/legacy.ts'
import type {Game} from '../packages/career/life.ts'
import {contactActions} from '../packages/career/network.ts'
import {holder,leave} from '../packages/career/officials.ts'
import {link} from '../packages/career/officials/appointments.ts'
import {prefecture,province} from '../packages/career/officials/regions.ts'
import {policyView,proposePolicy} from '../packages/career/policy.ts'
import {home,me,town} from '../packages/career/society.ts'
import {roll} from '../packages/career/time.ts'
import {venturesAction,venturesTick,venturesView} from '../packages/career/ventures.ts'
import {canDirect,launch,selectTopic,topicOf} from '../packages/career/works.ts'

let opening:string,entered:string
const fresh=(source=opening):Game=>JSON.parse(source)
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
function enter(g:Game,id:string,check?:()=>void){
  choose(g,id)
  check?.()
  expect(me(g).grade).toBe(3)
  if(id!=='refuse')choose(g,'review-file')
  step(g,{type:'advance',ticks:2})
  if(id!=='refuse')choose(g,'ack')
}
beforeAll(()=>{
  const g=start({...defaults,year:1991,seed:323,scenario:'overlap',married:true,party:true})
  opening=JSON.stringify(g)
  enter(g,'interest-hide')
  entered=JSON.stringify(g)
},60000)
test('同一份提拔徵詢完成考察後才核定分工，五種選擇分別保留實際經手、知情及家計',()=>{
  for(const id of ['interest-file','interest-exit','interest-reassign','interest-hide','refuse']){
    const g=fresh(),p=me(g),c=g.enterprise.firms[0],who=officer(p.id)
    const balance=cashOf(g,who),stake=enterpriseView(g).firms[0].amount!*100,company=c.cash
    const old=p.seat,offered=g.w.offer!.seat,original=c.statements.at(-1)!
    expect(stake).toBe(14934)
    expect(c.manager).toBe(relative(p.id,'手足'))
    expect(knownOriginal(g,who,original.id)).toBeDefined()
    expect(pending(g)?.options.map(o=>o.id)).not.toContain('accept')
    expect(pending(g)?.options.find(o=>o.id==='interest-hide')?.confirm).toBeTruthy()
    enter(g,id,()=>expect(cashOf(g,who)).toBe(balance+(id==='interest-exit'?stake:0)))
    expect(p.seat).toBe(id==='refuse'?old:offered)
    expect(p.grade).toBe(id==='refuse'?3:4)
    expect(c.cash).toBe(company-(id==='interest-exit'?stake:0))
    expect(g.book.facts[original.id]).toBeDefined()
    if(id==='refuse'){
      expect(g.w.businessPlans).toHaveLength(1)
      expect(g.book.facts['business:offer:'+offered+':400'].kind).toBe('婉拒任職')
      continue
    }
    const plan=g.w.businessPlans!.at(-1)!,arrived=g.book.facts[plan.confirmed!]
    expect(arrived.office?.seat).toBe(g.w.seats[offered].key)
    expect(g.book.facts[plan.source].links).toContain(original.id)
    expect(arrived.kind).toBe(id==='interest-hide'?'利益衝突':'分工核定')
    for(const field of ['水利','綜合']){
      const w=g.works.find(v=>v.place===town(g)&&v.done===undefined&&topicOf(v).field===field)!
      const barred=field==='水利'&&(id==='interest-reassign'||id==='interest-file')
      expect(businessExcluded(g,p.id,w.place,field)).toBe(barred)
      expect(canDirect(g,w,p)).toBe(!barred)
      expect(w.manager===p.id).toBe(!barred)
    }
    expect(businessExcluded(g,p.id,town(g),'財政')).toBe(id==='interest-reassign')
    expect(policyView(g).topics).toHaveLength(id==='interest-file'?11:id==='interest-reassign'?10:13)
    if(id==='interest-exit'){
      expect(c.shares.some(x=>x.owner===who)).toBe(false)
      expect(c.relocation?.through).toBe(c.since+48)
      for(let i=1;i<=3;i++){
        g.w.t=c.since+24*i
        enterpriseTick(g)
        expect((c.statements.at(-1)?.result?.transition??0)>0).toBe(i<=2)
        expect(businessExcluded(g,p.id,c.place,'水利')).toBe(i>2)
      }
    }
  }
},30000)
test('退資外遷後落選，原職仍可辦一般政務，保留自家企業迴避，期滿只重核一次',()=>{
  const g=fresh(),p=me(g),c=g.enterprise.firms[0],seat=p.seat,original=g.w.businessPlans![0]
  const filed=g.book.facts[original.confirmed!]!.text
  const barred=()=>['商業','水利'].map(field=>businessExcluded(g,p.id,c.place,field))
  expect(barred()).toEqual([true,true])
  choose(g,'interest-exit')
  expect(barred()).toEqual([false,false])
  choose(g,'review-pass')
  step(g,{type:'advance',ticks:2})
  expect(p.seat).toBe(seat)
  expect(p.grade).toBe(3)
  expect(g.w.businessPlans!.at(-1)!.confirmed).toBeUndefined()
  expect(barred()).toEqual([false,false])
  expect(representationBarred(g,c)).toBe(true)
  const view=enterpriseView(g).firms[0]
  expect(view).toMatchObject({exited:true,reported:true,conflict:undefined})
  expect(view.assigned).toContain('外地接單期間可辦一般政務')
  expect(view.history.some(h=>h.text===filed)).toBe(true)
  expect(g.book.facts[original.confirmed!]!.text).toBe(filed)
  const move=c.relocation!
  g.w.t=move.through
  syncEnterprise(g)
  expect(barred()).toEqual([false,false])
  g.w.t++
  syncEnterprise(g)
  syncEnterprise(g)
  expect(barred()).toEqual([true,true])
  expect(g.w.businessPlans!.filter(a=>a.source===move.returned)).toHaveLength(1)
  expect(enterpriseView(g).firms[0].assigned).toContain('已核定迴避')
})
test('同職多項分工，退出只終止該企業的行業迴避，其他企業及另行調整的分工不變',()=>{
  const g=fresh(),p=me(g),c=g.enterprise.firms[0],old=g.w.businessPlans![0]
  old.duties.push({firm:'firm:other',places:[c.place],fields:['商業']})
  g.w.businessPlans!.push({...old,mode:'調整分工',duties:[{firm:c.id,places:[c.place],fields:['財政']}]})
  choose(g,'interest-exit')
  expect(businessExcluded(g,p.id,c.place,'水利')).toBe(false)
  expect(businessExcluded(g,p.id,c.place,'商業')).toBe(true)
  expect(businessExcluded(g,p.id,c.place,'財政')).toBe(true)
})
test('經營人不同意退出時不移轉持份，不接受任用，仍可改選申報',()=>{
  const g=fresh(),c=g.enterprise.firms[0],balance=c.cash,p=me(g)
  g.kin.people.find(k=>k.id===c.manager)!.trust=20
  expect(pending(g)?.options.find(o=>o.id==='interest-exit')?.disabled).toBeFalsy()
  choose(g,'interest-exit')
  expect(c.cash).toBe(balance)
  expect(c.shares).toHaveLength(2)
  expect(g.w.offer).toBeDefined()
  expect(pending(g)?.options.find(o=>o.id==='interest-exit')?.disabled).toBeTruthy()
  expect(()=>choose(g,'interest-exit')).toThrow()
  enter(g,'interest-file')
  expect(p.grade).toBe(4)
  expect(enterpriseView(g).firms[0].reported).toBe(true)
})
test('調整職務後保留一般施政，重疊行業及財政不可從新立項、已收卷宗或推薦繞道經手',()=>{
  const g=fresh()
  enter(g,'interest-reassign')
  const p=me(g),place=town(g),topic=g.works.find(v=>v.place===place&&topicOf(v).field==='水利')!.topic
  const file={serial:1,place,topic,seat:p.seat!,at:g.w.t,local:{...g.locals[place]},fault:false}
  const before=g.locals[place].budget
  const fields=policyView(g).topics.map(a=>a.field)
  expect(fields).toContain('綜合')
  expect(fields).not.toContain('水利')
  expect(fields).not.toContain('財政')
  expect(selectTopic(g,place,p,true)).toBeDefined()
  expect(()=>launch(g,place,topic,p,1,file)).toThrow()
  expect(g.locals[place].budget).toBe(before)
  const decision=workDecision(g,{kind:'重大卷宗',title:'送議',body:'先前收件',facts:[],original:file,
    options:[{id:'major-'+topic+'-0-0',title:'送議',detail:'經手原案'}]})
  expect(decision.options.filter(o=>!o.disabled).map(o=>o.id)).toEqual(['return-file'])
  const junior=g.w.people.find(q=>q.seat!==null&&g.w.seats[q.seat].place===place&&g.w.seats[q.seat].field==='水利'&&q.grade<p.grade)!
  expect(contactActions(g,junior.id).find(o=>o.id==='推薦')?.disabled).toContain('迴避')
})
test('另交財政後能以原班人力回訪，不能更換經費規模或增列應急款',()=>{
  const g=fresh()
  enter(g,'interest-reassign')
  const view=policyView(g),topic=view.topics.find(v=>v.field==='綜合')!
  const before=g.locals[town(g)].budget
  const order={type:'policy' as const,topic:topic.id,lead:topic.recommended!,fund:0}
  expect(view.funds.map(f=>f.cost)).toEqual([0])
  expect(()=>proposePolicy(g,{...order,fund:1})).toThrow()
  proposePolicy(g,order)
  const ids=pending(g)!.options.filter(o=>!o.disabled).map(o=>o.id)
  expect(ids).not.toContain('mandate-reserve-0')
  expect(ids).toContain('mandate-vote-0')
  choose(g,'mandate-vote-0')
  expect(g.mandates![0]).toMatchObject({cost:0,paper:true})
  expect(g.locals[town(g)].budget).toBe(before)
})
test('退資後的親屬關係仍可補報。已核定的分工、隱瞞原件及非持份者的財務界線各自保留',()=>{
  for(const original of ['interest-file','interest-hide']){
    const g=fresh()
    enter(g,original)
    const c=g.enterprise.firms[0],p=me(g),arrival=g.w.businessPlans!.at(-1)!.confirmed!
    step(g,enterpriseView(g).firms[0].choices.find(o=>o.label==='協議退資')!.action)
    const v=enterpriseView(g).firms[0]
    expect(v.amount).toBeUndefined()
    expect(v.exited).toBe(true)
    expect(v.rights).toContain('獨資經營')
    expect(v.reported).toBe(original==='interest-file')
    expect(v.choices.map(o=>o.label)).toEqual(original==='interest-hide'?['提出迴避']:[])
    expect(businessExcluded(g,p.id,c.place,'水利')).toBe(v.reported)
    if(original==='interest-hide'){
      const filing=parseAction(v.choices[0].action)
      const before=c.cash
      step(g,filing)
      expect(c.cash).toBe(before)
      expect(g.book.facts[arrival].kind).toBe('利益衝突')
      expect(enterpriseView(g).firms[0].reported).toBe(true)
      expect(businessExcluded(g,p.id,c.place,'水利')).toBe(true)
      expect(()=>step(g,filing)).toThrow()
    }
  }
})
test('外地接單按實際市場檢查新徵詢。期滿重核僅約束當前職權，保留原協議與既往知情',()=>{
  const g=fresh(),offer=g.w.offer!
  enter(g,'interest-exit')
  const p=me(g),c=g.enterprise.firms[0],m=c.relocation!,view=enterpriseView(g).firms[0]
  expect(orderMarket(c,g.w.t)).not.toBe(c.place)
  expect(view.relocation).toContain('期滿重核')
  expect(view.history.some(h=>h.kind==='業務調整')).toBe(true)
  expect(view.reported).toBe(true)
  expect(view.conflict).toBeUndefined()
  expect(venturesView(g).options.some(o=>o.action.mode==='變相經營'&&o.label.includes(c.name))).toBe(false)
  g.w.offer={...offer,start:g.w.t+2}
  expect(businessOffer(g)).toBeUndefined()
  g.w.offer.seat=g.w.seats.find(s=>s.place===m.market&&s.chief)!.id
  expect(businessOffer(g)?.options.find(o=>o.id==='interest-exit')?.disabled).toContain('尚未到期')
  g.w.offer=null
  g.w.t=m.through+1
  const left=fresh(JSON.stringify(g)),prior=left.w.businessPlans!.length
  leave(left.w,me(left))
  syncEnterprise(left)
  expect(enterpriseView(left).firms[0].conflict).toBeUndefined()
  expect(left.w.businessPlans).toHaveLength(prior)
  expect(left.book.facts[left.enterprise.firms[0].relocation!.returned!].actors).not.toContain(unit('任職機關'))
  const closed=fresh(JSON.stringify(g)),firm=closed.enterprise.firms[0]
  firm.paused=g.w.t-1
  syncEnterprise(closed)
  expect(closed.book.facts[firm.relocation!.returned!].text).toContain('暫停營業')
  expect(closed.w.businessPlans).toHaveLength(prior)
  syncEnterprise(g)
  syncEnterprise(g)
  expect(orderMarket(c,g.w.t)).toBe(c.place)
  expect(enterpriseView(g).firms[0].history.filter(h=>h.kind==='業務重核')).toHaveLength(1)
  expect(enterpriseView(g).firms[0].reported).toBe(true)
  expect(businessExcluded(g,p.id,c.place,'水利')).toBe(true)
  expect(businessExcluded(g,p.id,c.place,'綜合')).toBe(false)
  expect(g.book.facts[m.returned!].links).toContain(m.source)
})
function exchange(g:Game,local=false){
  const p=me(g),c=g.enterprise.firms[0]
  const s=g.w.seats.find(s=>s.grade===5&&s.field==='綜合'&&
    (local?s.place===prefecture[c.place]:province[s.place]!==province[c.place]))!
  g.w.t=(c.relocation?.through??g.w.t+48)+1
  p.assignment={kind:local?'借調':'掛職',seat:s.id,place:s.place,from:g.w.t-3,until:g.w.t+(local?9:21)}
  syncEnterprise(g)
  return s
}
function returnToOffice(g:Game){
  const p=me(g),a=p.assignment!
  g.w.t=a.until
  p.tours.push(a)
  delete p.assignment
  syncEnterprise(g)
}
test('退資後外地協議期滿，僅原職重疊則先登記，回到同一任期才核定並交辦',()=>{
  const g=fresh()
  enter(g,'interest-exit')
  const p=me(g),c=g.enterprise.firms[0],host=exchange(g),plan=g.w.businessPlans!.at(-1)!
  expect(plan).toMatchObject({seat:p.seat,start:p.terms.at(-1)!.from,tour:false,source:c.relocation!.returned})
  expect(plan.confirmed).toBeUndefined()
  expect(businessExcluded(g,p.id,host.place,'水利')).toBe(false)
  expect(businessExcluded(g,p.id,c.place,'水利')).toBe(false)
  const view=enterpriseView(g).firms[0]
  expect(view).toMatchObject({reported:true,exited:true,choices:[]})
  expect(view.assigned).toContain('僅原職重疊')
  expect(view.assigned).toContain('交流地分工不變')
  const other=fresh(JSON.stringify(g)),q=me(other)
  q.terms.at(-1)!.to=q.assignment!.until
  q.terms.push({seat:q.seat!,from:q.assignment!.until,reason:'另次任用'})
  returnToOffice(other)
  expect(other.w.businessPlans!.at(-1)!.confirmed).toBeUndefined()
  expect(businessExcluded(other,q.id,c.place,'水利')).toBe(false)
  expect(enterpriseView(other).firms[0].reported).toBe(false)
  returnToOffice(g)
  syncEnterprise(g)
  expect(g.book.facts[plan.confirmed!].office?.tour).toBeUndefined()
  expect(g.book.facts[plan.confirmed!].at).toBe(g.w.t)
  expect(businessExcluded(g,p.id,c.place,'水利')).toBe(true)
  expect(businessExcluded(g,p.id,c.place,'綜合')).toBe(false)
  const back=enterpriseView(g).firms[0]
  expect(back.reported).toBe(true)
  expect(back.history.filter(h=>h.kind==='業務重核')).toHaveLength(1)
  expect(back.assigned).toContain('已核定迴避')
})
test('借調上級也命中同一企業，外地協議期滿須分別依交流和原職任期核定',()=>{
  const g=fresh()
  enter(g,'interest-exit')
  const p=me(g),c=g.enterprise.firms[0],host=exchange(g,true)
  const [tour,original]=g.w.businessPlans!.filter(a=>a.source===c.relocation!.returned)
  expect(tour).toMatchObject({seat:host.id,start:p.assignment!.from,tour:true})
  expect(g.book.facts[tour.confirmed!].office?.tour).toBe(p.assignment!.from)
  expect(businessExcluded(g,p.id,host.place,'水利')).toBe(true)
  expect(original.confirmed).toBeUndefined()
  returnToOffice(g)
  expect(g.book.facts[original.confirmed!].at).toBe(g.w.t)
  expect(businessExcluded(g,p.id,host.place,'水利')).toBe(false)
  expect(businessExcluded(g,p.id,c.place,'水利')).toBe(true)
})
test('異地掛職不重複要求原職申報。任前隱瞞後在外補報，也只約束原職',()=>{
  for(const id of ['interest-file','interest-hide']){
    const g=fresh()
    enter(g,id)
    const p=me(g),c=g.enterprise.firms[0],host=exchange(g)
    const v=enterpriseView(g).firms[0],file=v.choices.find(o=>o.label==='提出迴避')
    if(id==='interest-file'){
      expect(v.reported).toBe(true)
      expect(file).toBeUndefined()
    }else{
      expect(file!.detail).toContain('回任')
      businessAction(g,file!.action)
      expect(enterpriseView(g).firms[0].reported).toBe(true)
    }
    expect(businessExcluded(g,p.id,host.place,'水利')).toBe(false)
    returnToOffice(g)
    expect(businessExcluded(g,p.id,c.place,'水利')).toBe(true)
    expect(enterpriseView(g).firms[0].reported).toBe(true)
  }
},30000)
test('企業依淨值承攬、保留還本與週轉來源，年報可由期初現金逐筆重算',()=>{
  const g=fresh(entered),c=contractor(g),a=c.account!
  expect(a.owners.reduce((n,x)=>n+x.percent,0)).toBe(100)
  expect(a.owners.some(x=>x.owner===a.manager)).toBe(true)
  for(let i=0;i<20;i++){
    g.w.t+=23-g.w.t%24+(i?24:0)
    const debt=a.debt,cash=c.cash,equipment=a.equipment,total=a.years.length,capacity=contractCapacity(g,c)
    tradeTick(g)
    tradeTick(g)
    const r=a.years.at(-1)!
    expect(a.years).toHaveLength(total+1)
    expect(r.sales).toBeLessThanOrEqual(capacity)
    expect(r.opening).toBe(cash)
    expect(r.cash).toBe(cash+r.sales-r.cost-r.interest+r.credit-r.principal-r.equipment-r.dividend)
    expect(c.cash).toBe(r.cash)
    expect(a.debt).toBe(debt+r.credit-r.principal)
    expect(a.equipment).toBe(equipment+r.equipment)
    expect(paymentCapacity(g,c)).toBeLessThan(c.cash)
  }
  c.cash=100
  a.debt=1_000_000_000_000
  expect(contractCapacity(g,c)).toBe(0)
  expect(paymentCapacity(g,c)).toBe(0)
})
function request(g:Game,demand:'先付款'|'離任後給付',benefit=officer(me(g).id)){
  const c=contractor(g),q=dealsView(g).requests.find(r=>r.kind==='資源分配'&&r.route.includes('本人署名'))!
  step(g,{type:'deal',mode:'提議',id:q.id,partner:c.id,version:g.w.t,form:'現金',cents:1000,demand,benefit})
  return g.deals.rows.at(-1)!
}
test('交易不能動用週轉金，也不能替不願收款的親屬作主',()=>{
  for(const bankrupt of [true,false]){
    const g=fresh(entered),c=contractor(g),k=g.kin.people.find(k=>k.role==='父親')!
    c.trust=100
    if(bankrupt)c.cash=1000
    else k.trust=20
    const before=c.cash
    const d=request(g,'先付款',bankrupt?officer(me(g).id):k.id)
    expect(d.stage).toBe('拒絕')
    expect(d.agreed??d.paid).toBeUndefined()
    expect(c.cash).toBe(before)
  }
})
test('冒名、核對、默許、退款與親簽各有來源，知情之前看不到私下代付',()=>{
  const g=fresh(entered),p=me(g),who=officer(p.id),c=contractor(g),f=home(g)
  const target=targets(g,p.id).find(r=>r.kind==='資源分配'&&r.place===town(g)&&r.field==='綜合')!
  const before=c.cash,joint=f.cash,cents=medicalCost(g)
  const d=propose(g,{actor:p.id,target,place:target.place,form:'代付',demand:'先付款',
    started:'家屬牽線',benefit:relative(p.id,'父親'),cents,impersonate:true})!
  expect(c.cash).toBe(before-cents)
  expect(dealsView(g).rows.some(r=>r.id===d.id)).toBe(false)
  expect(known(g,who,d.impersonated!)).toEqual([])
  g.w.t=d.next
  progressDeals(g)
  expect(known(g,who,d.impersonated!)).toEqual([])
  expect(pending(g)?.kind).toBe('利益往來')
  const saved=JSON.stringify(g)
  for(const action of ['check','return','tacit','yes']){
    const x=fresh(saved),r=x.deals.rows.at(-1)!
    choose(x,'contact-'+r.id+'-'+action)
    expect(r.intervention).toBeUndefined()
    expect(!!r.agreed).toBe(action==='yes')
    expect(!!r.tolerated).toBe(action==='tacit')
    expect(known(x,who,r.impersonated!).length).toBe(action==='check'?1:0)
    expect(home(x).cash).toBe(joint-(action==='return'?cents:0))
    expect(contractor(x).cash).toBe(before-(action==='return'?0:cents))
    if(action==='return')expect(x.book.facts[r.refunded!].payment).toMatchObject({from:family(p.id),to:c.id,cents})
    if(action==='yes'){
      step(x,{type:'deal',mode:'履行',id:r.id,version:r.revision})
      expect(r.signedBy).toBe(p.id)
      expect(x.book.facts[r.intervention!].links).toContain(d.paid)
    }
  }
},20000)
test('離職後給付分開核對約定、經手、交接與收款，原企業受聘追溯親簽原件',()=>{
  const g=fresh(entered),p=me(g),c=contractor(g),who=officer(p.id)
  c.trust=100
  g.locals[town(g)].budget=50
  const before=c.cash,personal=cashOf(g,who),d=request(g,'離任後給付')
  expect(g.book.facts[d.agreed!].conduct?.deferred).toBe(true)
  step(g,{type:'deal',mode:'履行',id:d.id,version:d.revision})
  g.w.t++
  progressDeals(g)
  expect(d.success).toBe(true)
  expect(d.paid).toBeUndefined()
  leave(g.w,p)
  p.departure={at:g.w.t,reason:'退休'}
  progressDeals(g)
  expect(d.presented).toBeUndefined()
  g.w.t++
  progressDeals(g)
  expect(pending(g)?.kind).toBe('利益往來')
  const rejected=fresh(JSON.stringify(g))
  choose(rejected,'contact-'+d.id+'-decline')
  expect(contractor(rejected,c.place).cash).toBe(before)
  expect(rejected.deals.rows.at(-1)?.paid).toBeUndefined()
  choose(g,'contact-'+d.id+'-receive')
  expect(c.cash).toBe(before-d.cents)
  expect(cashOf(g,who)).toBe(personal+d.cents)
  expect(g.book.facts[d.paid!].payment).toMatchObject({from:c.id,to:who,benefit:who,cents:d.cents})
  expect(g.book.facts[d.paid!].at).toBeGreaterThan(p.departure.at)
  expect(dealsView(g).requests).toEqual([])
  expect(()=>choose(g,'contact-'+d.id+'-receive')).toThrow()
  const offer=venturesView(g).options.find(o=>o.label.includes('原業務企業'))!
  venturesAction(g,offer.action)
  const j=g.ventures.jobs.at(-1)!
  expect(j.id).toBe(c.id)
  expect(g.book.facts[j.source].links).toContain(d.disposition)
  g.w.t+=47-g.w.t%24
  tradeTick(g)
  venturesTick(g)
  expect(g.ventures.records.at(-1)?.text).toContain('年度營收')
  expect(p.seat).toBeNull()
})
test('受控家譜中雙方結親才成立姻親迴避，晚輩仍可拒絕走親，家產不換職級',()=>{
  const g=fresh(entered),w=g.w,p=me(g),k=g.kin.people.find(k=>k.role==='手足')!
  // 固定同一年成家的兩名成年人。兩局僅改父母之間是否有正式往來。
  w.seed=50
  w.t=407
  const q=w.people.find(q=>q.id!==p.id&&!q.death&&q.birth<=k.birth-20*24&&g.families[q.id]&&roll(w.seed,q.id,w.t,1762,100)<80)!
  g.families[q.id].children=[k.birth]
  g.circle=[{id:q.id,met:w.t,last:w.t,times:1,respect:90,reason:'共事'}]
  expect(relatedOfficer(g,p.id,q.id)).toBe(false)
  const stranger=fresh(JSON.stringify(g))
  stranger.circle[0].times=0
  estateTick(stranger)
  expect(relatedOfficer(stranger,p.id,q.id)).toBe(false)
  const grade=p.grade,seat=p.seat
  estateTick(g)
  expect(k.marriage?.parent).toBe(q.id)
  expect(knownOriginal(g,officer(p.id),k.marriage!.source)).toBeDefined()
  expect(knownOriginal(g,officer(q.id),k.marriage!.source)).toBeDefined()
  expect(relatedOfficer(g,p.id,q.id)).toBe(true)
  expect(w.inLaws).toContain(q.id)
  expect(kinView(g).people.find(r=>r.id===k.id)?.inLaw).toContain(q.name)
  k.trust=10
  kinAction(g,{type:'relative',mode:'visit',id:k.id})
  const fact=g.book.facts[k.letters.at(-1)!]
  expect(fact.text).toContain('未能安排')
  expect(fact.actors).not.toContain(officer(q.id))
  expect(()=>kinAction(g,{type:'relative',mode:'visit',id:k.id})).toThrow()
  expect([p.grade,p.seat]).toEqual([grade,seat])
  g.estate.people[k.marriage!.spouse]!.deceased=++w.t
  estateTick(g)
  expect(relatedOfficer(g,p.id,q.id)).toBe(false)
  expect(w.inLaws).toBeUndefined()
})
function pupil(g:Game){
  const p=me(g),w=g.w
  const q=w.people.find(q=>q.id!==p.id&&q.seat!==null&&q.retire>w.t+96&&q.grade<p.grade&&
    holder(w,w.seats[q.seat],false)===q&&roll(w.seed,q.id,408,877,100)<90)!
  p.links=[]
  p.merit=p.trust=p.skill=95
  q.ambition=100
  q.integrity=q.trust=q.skill=65
  link(w,p.id,q.id,'指導','受教')
  return q
}
test('長期互助要有兩次不同履約，卸任後接續聯絡者須已參與，不能替門生安排任用',()=>{
  const g=fresh(entered),p=me(g),c=contractor(g),q=pupil(g),w=g.w
  c.trust=100
  g.locals[town(g)].budget=50
  const qGrade=q.grade
  const ids:string[]=[]
  for(let i=0;i<2;i++){
    const target=targets(g,p.id).find(r=>r.kind==='資源分配'&&r.place===town(g)&&r.field==='綜合')!
    const d=propose(g,{actor:p.id,target,place:target.place,started:'本人提出',form:'現金',demand:'先付款',
      broker:q.id,benefit:officer(p.id),cents:1300})!
    expect(d.stage).toBe('已約定')
    expect(d.basis?.prior).toBe(i)
    step(g,{type:'deal',mode:'履行',id:d.id,version:d.revision})
    w.t++
    progressDeals(g)
    expect(d.stage).toBe('結清')
    expect(blocsView(g).history.filter(r=>r.kind==='長期互助')).toHaveLength(i)
    ids.push('bloc:join:'+d.id)
  }
  const last=g.deals.rows.at(-1)!
  expect(g.book.facts['bloc:link:'+last.id].links).toEqual([...ids,last.paid])
  const position=q.seat
  leave(w,p)
  p.departure={at:w.t,reason:'退休'}
  w.t=408
  blocsTick(g)
  const takeover=Object.values(g.book.facts).find(f=>f.kind==='接續互助'&&f.actors.includes(officer(q.id)))!
  expect(takeover.links).toContain(ids.at(-1))
  expect(known(g,officer(p.id),takeover.id)).toEqual([])
  expect(legacyView(g).records.at(-1)?.text).toContain('已終止')
  expect(g.blocs.groups[c.id]?.favored).toBe(q.id)
  expect([q.grade,q.seat,p.seat]).toEqual([qGrade,position,null])
})
test('舊部來信只在原任期請益一次，答覆不具簽辦效力，換任後不代新任答覆',()=>{
  const g=fresh(entered),p=me(g),q=pupil(g),w=g.w,grade=q.grade
  w.t++
  leave(w,p)
  p.departure={at:w.t,reason:'退休'}
  rememberDeparture(g,p.id)
  w.t=g.legacy.scheduled[p.id]
  legacyTick(g)
  const decision=legacyDecision(g)!
  expect(decision.title).toContain('舊部請益')
  const reply=decision.options.find(o=>o.title==='分享經驗')!.id
  const stale=fresh(JSON.stringify(g))
  leave(stale.w,stale.w.people[q.id])
  expect(()=>answerLegacy(stale,reply)).toThrow()
  expect(legacyDecision(stale)?.options).toHaveLength(1)
  answerLegacy(g,reply)
  expect(q.skill).toBe(66)
  expect(q.grade).toBe(grade)
  expect(p.seat).toBeNull()
  expect(g.book.facts[legacyView(g).records.at(-1)!.source!].office).toBeUndefined()
  w.t=g.legacy.scheduled[p.id]
  legacyTick(g)
  expect(legacyDecision(g)).toBeNull()
})
