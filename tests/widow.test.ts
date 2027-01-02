import {expect,test} from 'vitest'
import {dealFact,progressDeals,type Deal} from '../packages/career/deals.ts'
import {contractor} from '../packages/career/finance.ts'
import {defaults} from '../packages/career/api.ts'
import {obligation} from '../packages/career/adjudication.ts'
import {careerProposal,careerStep,coupleOptions,partnerIncome} from '../packages/career/couple.ts'
import {estateLiving,estateSuccessors,estateTick,settleEstate,settlePartnerDeath} from '../packages/career/estate.ts'
import {officer,record,unit} from '../packages/career/events.ts'
import {estimate,familyView,maintenance,marry,rates,settle} from '../packages/career/family.ts'
import {start,step} from '../packages/career/game.ts'
import {assetAction,holdingsView,syncHoldings} from '../packages/career/holdings.ts'
import {familyResolve,syncHousehold} from '../packages/career/household.ts'
import {kinCash,kinTick,kinView,syncKin} from '../packages/career/kin.ts'
import {enqueue,type Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {leave} from '../packages/career/officials.ts'
import {home,me,town} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'

const fixture=JSON.stringify(start({...defaults,year:1979,seed:1979,party:true,married:true,spouseType:'幹部'}))
function pair(){
  const g=JSON.parse(fixture) as Game,{w}=g,p=me(g),f=home(g),s=f.spouse!,a=f.arrangement!
  const q=w.people[w.spouse!],key=officer(q.id),other=g.families[q.id]
  w.t=5
  f.children=[2]
  syncKin(g)
  const child=g.kin.people.find(k=>k.role==='子女')!
  return {g,w,p,f,s,a,q,key,other,child}
}
function die(g:Game,id:number,cause='病故'){
  const at=g.w.t,day=firstDay(at)+3,source='醫院-'+id
  record(g,{id:source,kind:'死亡證明',text:'核對身故者。',at,day,actors:[unit('醫院')]})
  expect(death(g,id,cause,source,day)).toBe(true)
  return source
}
test('幹部先亡即交卸公職、註銷舊申請及配偶待辦，任職與子女照護保留',()=>{
  const {g,w,p,f,s,a,q,key,other}=pair(),seat=w.seats[q.seat!]
  w.reunion={who:'配偶',place:town(g),until:w.t+10}
  w.resignation={person:q.id,at:w.t+1,move:true}
  a.repair=w.t+6;a.task='陪伴孩子就學'
  const opt=(id:string)=>({id,title:id,detail:id})
  enqueue(g,'家事','進修','',[opt('course-care')])
  enqueue(g,'家事','長輩','',[opt('care'),opt('care-pair')])
  enqueue(g,'任免','赴任','',[opt('apart'),opt('move')])
  const source=die(g,q.id)
  expect(q.seat).toBeNull()
  expect(seat.person).toBeNull()
  expect(w.spouse??w.reunion??w.resignation).toBeUndefined()
  expect(f.spouse).toBeNull()
  expect(familyView(p,f,w.t,town(g)).spouse).toBe('喪偶')
  expect(other.spouse).toBeNull()
  expect(other.contributions).toBeUndefined()
  expect(g.agenda.map(x=>x.options.map(o=>o.id))).toEqual([['care'],['ack']])
  expect(a.repair).toBe(w.t+6)
  expect(f.children).toEqual([2])
  expect(estateLiving(g,key,w.t)).toBe(false)
  expect(estateLiving(g,key,w.t-1)).toBe(true)
  const notice=Object.values(g.book.facts).find(f=>f.kind==='親屬死亡')!
  expect(notice.links).toContain(q.death!.source)
  expect(notice.day).toBe(firstDay(w.t)+3)
  expect(kinView(g).people.find(k=>k.id===key)).toMatchObject({relation:'已故',residence:'已故',options:[]})
  s.stage='再就業';s.rate=80
  expect(partnerIncome(q,s,w.t,f.home)).toBe(0)
  expect(coupleOptions(g)).toEqual([])
  expect(careerProposal(g)).toBe(false)
  careerStep(g)
  expect(death(g,q.id,'病故',source,firstDay(w.t)+3)).toBe(false)
  expect(settlePartnerDeath(g,q.id)).toBe(false)
  const before=JSON.stringify(other)
  w.t+=2
  syncHousehold(g);kinTick(g);estateTick(g)
  settle(q,other,w.t,f.home,w.seed,true)
  expect(JSON.stringify(other)).toBe(before)
  expect(estimate(p,f,w.t,town(g)).spouse).toBe(0)
  expect(()=>step(g,{type:'choose',id:'course-care'})).toThrow()
})

test('共有存款、住房與借款先析產，餘款由存活配偶和子女各得一次，日後本人清冊不重列',()=>{
  const {g,w,p,f,a,q,key,other,child}=pair()
  f.cash=10003;f.assets=30003;f.debt=401;f.unpaid=43;a.own=1700
  other.cash=1400;other.assets=0;other.debt=180
  syncHoldings(g)
  die(g,q.id)
  expect(f.cash).toBe(5002)
  expect(f.debt).toBe(201)
  expect(f.unpaid).toBe(22)
  expect(other.cash+other.debt).toBe(0)
  const rest=5001+1400-200-21-180
  expect(a.own).toBe(1700+rest/2)
  expect(kinCash(g,child)).toBe(rest/2)
  expect(f.assets).toBe(15002+7501)
  expect(g.estate.people[child.id]!.home).toBe(7500)
  expect(estateSuccessors(g,key).map(x=>x.owner)).toEqual([officer(p.id),child.id])
  const snap=JSON.stringify([a.own,f.cash,f.assets,child.cash,g.estate.successions])
  estateTick(g)
  expect(JSON.stringify([a.own,f.cash,f.assets,child.cash,g.estate.successions])).toBe(snap)
  w.t++
  die(g,p.id)
  const result=settleEstate(g)
  expect(result.spouse).toEqual({cash:0,housing:0,debt:0,unpaid:0})
  expect(result.gross).toBe(5002+22503+1700+rest/2)
  expect(result.awards.some(x=>x.owner===key)).toBe(false)
})
test('在押者先亡，追繳只取身故者的合法可清理份額，未清不扣他人私帳',()=>{
  const {g,w,q,key,f,a,child,other}=pair()
  f.cash=101;f.debt=2400;f.assets=0;a.own=5000
  other.cash=99;other.debt=300;other.assets=0
  child.cash=7000
  const from=unit('付款人')
  record(g,{id:'有據款項',kind:'收受財物',text:'已核',actors:[from,key],at:w.t,payment:{from,to:key,cents:800}})
  const charge=obligation(g,q.id,'有據款項',800)
  die(g,q.id,'執行死刑')
  expect(charge.taken).toBe(149)
  expect(f.cash).toBe(51)
  expect(f.debt).toBe(1200)
  expect(a.own).toBe(5000)
  expect(kinCash(g,child)).toBe(7000)
  expect(g.estate.people[key]?.debt).toBe(800+1200+300-149)
  expect(g.estate.records.at(-1)?.text).toContain('不轉扣家屬帳')
})

test('前配偶先亡只由親生子女承接，原扶養及教育費停止，監護時間不倒填',()=>{
  const {g,w,p,f,a,q,key,child,other}=pair()
  familyResolve(g,'divorce-away')
  syncKin(g)
  const ex=a.previous[0]
  expect(maintenance(ex,w.t)).toBeGreaterThan(0)
  w.t+=2
  const own=a.own,before=f.cash
  other.cash=901;other.debt=0
  die(g,q.id)
  expect(kinCash(g,child)).toBe(901)
  expect(child.ties.at(-1)).toMatchObject({guardian:officer(p.id),from:w.t})
  expect(estateSuccessors(g,key).map(x=>x.owner)).toEqual([child.id])
  expect(maintenance(ex,w.t)).toBe(0)
  expect(f.children).toEqual([2])
  expect(familyView(p,f,w.t,town(g)).children.match(/ 生，/g)).toHaveLength(1)
  expect(a.own).toBe(own)
  expect(f.cash).toBe(before)
  w.t+=2
  syncHousehold(g);syncKin(g)
  expect(other.cash).toBe(0)
  expect(ex.paid+ex.received).toBe(0)
})
test('退休與無職仍在世者不啟動繼承，另組家庭的前配偶只封存待核',()=>{
  const {g,w,q,key,f,other,child}=pair()
  leave(w,q)
  syncHousehold(g)
  expect(f.spouse?.stage).toBe('退休')
  expect(f.spouse?.salary).toBeGreaterThan(0)
  expect(settlePartnerDeath(g,q.id)).toBe(false)
  expect(estateLiving(g,key,w.t)).toBe(true)
  familyResolve(g,'divorce-away')
  syncKin(g)
  w.t+=2
  marry(other,w.seed,w.t)
  const before=other.cash
  die(g,q.id)
  expect(other.cash).toBe(before)
  expect(child.cash).toBe(0)
  expect(estateSuccessors(g,key)).toEqual([{owner:unit('無人繼承遺產待核'),units:1}])
})
test('共同實物依原持分續接，不能賣掉孩子的應有部分',()=>{
  const {g,q,f,child}=pair()
  f.cash=10*rates(g.w.t)[0]
  const opt=holdingsView(g).quotes[0].choices.find(o=>o.action.account==='共同')!
  assetAction(g,opt.action)
  const item=g.holdings.items[0],title=structuredClone(item.titles[0])
  die(g,q.id)
  expect(item.titles[0]).toEqual(title)
  expect(item.titles.at(-1)?.shares).toEqual([{owner:officer(me(g).id),percent:75},{owner:child.id,percent:25}])
  expect(()=>assetAction(g,{type:'asset',mode:'出售',id:item.id})).toThrow()
})

test('幹部生前已經手而身後才出結果，保留原約和辦理結果，不再向死者給付或引薦',()=>{
  for(const form of ['現金','承諾'] as const){
    const {g,w,q,key,other}=pair(),at=w.t,place=town(g),c=contractor(g,place)
    const d:Deal={id:'原約-'+form,actor:q.id,partner:c.id,benefit:key,at,until:at+12,started:'對方接洽',
      target:{kind:'資源分配',label:'調用公用設備',place},form,cents:form==='現金'?700:0,demand:'事成酬謝',
      stage:'已約定',links:[],revision:1,talks:0,next:at}
    d.proposed=dealFact(g,d,'請託','希望調用設備。')
    d.agreed=dealFact(g,d,'達成約定','事成後再交付。')
    d.intervention=dealFact(g,d,'關說','由其他人核辦。')
    g.deals.active.push(g.deals.rows.push(d)-1)
    die(g,q.id)
    const cash=c.cash
    w.t++
    d.outcome=dealFact(g,d,'資源分配結果','承辦人核辦完成。',[c.id])
    d.success=true
    progressDeals(g)
    expect(d.finished).toBe(w.t)
    expect(d.paid).toBeUndefined()
    expect(c.cash).toBe(cash)
    expect(other.cash).toBe(0)
    expect(g.book.facts[d.agreed].kind).toBe('達成約定')
    expect(g.book.facts[d.outcome].kind).toBe('資源分配結果')
  }
})

test('喪偶後仍可履行幼兒陪伴約定，保留原子女與期限',()=>{
  const {g,w,a,q,child}=pair()
  step(g,{type:'spend',id:'edu-0-'+w.t+'-care'})
  const due=a.repair
  die(g,q.id)
  expect(a.repair).toBe(due)
  expect(a.pupils?.[a.schoolCompanion!]?.id).toBe(child.id)
  expect(a.task).toContain(child.name)
})
