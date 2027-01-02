import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {settleChildCredit,studentView} from '../packages/career/childSupport.ts'
import {aidRequest,childCosts,graduate,monthlyFee,stageOf,studyChoice} from '../packages/career/education.ts'
import {family} from '../packages/career/events.ts'
import {carePolicy,estimate,familyView,money,rates,settle} from '../packages/career/family.ts'
import {parseAction,start,step} from '../packages/career/game.ts'
import {familyTick,syncHousehold} from '../packages/career/household.ts'
import {kinTick,syncKin} from '../packages/career/kin.ts'
import {home,me,town} from '../packages/career/society.ts'

const fixture=start({...defaults,married:true,spouseType:'一般'})
const at=(year:number)=>(year-1979)*24
function child(years:number,year=2010,twins=false){
  const g=structuredClone(fixture),f=home(g),a=f.arrangement!,t=g.w.t=at(year)
  f.cash=rates(t)[0]*80
  f.children=[t-years*24];f.childDue=-1;f.nextCare=t+100
  if(twins)f.children.push(f.children[0])
  syncKin(g)
  const p=a.pupils![0],k=g.kin.people.find(k=>k.id===p.id)!
  const option=(key:string,i=0)=>studentView(g)[i]?.options.find(o=>o.id.endsWith('-'+key))!
  const choose=(key:string,i=0)=>step(g,parseAction({type:'spend',id:option(key,i).id}))
  return {g,f,a,p,k,t,option,choose}
}

test('托育、義務教育、高中、大學與自立各有切換日期，基本費用反映年代差異',()=>{
  const base=120000,living=60000,t=at(2010)
  for(const [years,stage] of [[0,'嬰幼兒照護'],[3,'學前托育'],[6,'小學'],[12,'初中'],[15,'高中'],[18,'大學']] as const){
    expect(stageOf(years).title).toBe(stage)
    const birth=t-years*24
    const {total,subsistence,fees,premium}=childCosts([birth],t,base,living)
    expect(total).toBe(subsistence+fees)
    expect(subsistence).toBeGreaterThan(0)
    expect(fees).toBe(monthlyFee(stageOf(years),t,base,0))
    expect(premium).toBe(0)
    if(years)expect(childCosts([birth],t-1,base,living).fees).not.toBe(fees)
  }
  expect(childCosts([t-22*24],t,base,living).total).toBe(0)
  expect(childCosts([t+1],t,base,living).total).toBe(0)
  expect(monthlyFee(stageOf(6),at(2008),base,0)).toBeLessThan(monthlyFee(stageOf(6),at(2007),base,0))
  expect(monthlyFee(stageOf(18),at(1998),base,0)).toBeGreaterThan(monthlyFee(stageOf(18),at(1991),base,0))
})
test('雙生子各自選擇。讀取和切換不扣款，月結照預估只記一次，升學後不沿用幼年高預算',()=>{
  const {g,f,a,p,t,choose}=child(5,2010,true),place=town(g),cash=f.cash
  const initial=estimate(me(g),f,t,place)
  choose('1');choose('2')
  const selected=estimate(me(g),f,t+1,place),[base]=rates(t)
  expect(f.cash).toBe(cash)
  expect(p.practice).toBe(0)
  expect(selected.tuition-initial.tuition).toBe(selected.education.premium)
  expect(selected.education.fees).toBe(monthlyFee(stageOf(5),t,base,0)+monthlyFee(stageOf(5),t,base,2))
  expect(selected.expenses-initial.expenses).toBe(selected.education.premium)
  expect(familyView(me(g),f,t,place).breakdown.find(r=>r.label==='托育及教育')?.value).toContain(money(selected.education.fees))
  for(let i=0;i<2;i++)settle(me(g),f,t+1,place,g.w.seed,true,true)
  expect(f.cash-cash).toBe(selected.delta)
  expect(f.living?.at(-1)?.childFee).toBe(selected.education.fees)
  expect(a.pupils!.map(p=>p.practice)).toEqual([2,0])
  expect(estimate(me(g),f,t+24,place).education.premium).toBe(0)
})
test('分戶後子女預算由照顧戶安排，原家庭不得動用或重扣',()=>{
  const {g,f,p,t,choose,option}=child(4,1984)
  choose('1')
  const id=option('2').id
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-away'})
  expect(p.here).toBe(false)
  expect(studentView(g)).toHaveLength(0)
  expect(()=>step(g,{type:'spend',id})).toThrow()
  const m=estimate(me(g),f,t,town(g))
  expect(m.tuition).toBe(0)
  expect(m.outgoing).toBeGreaterThan(0)
})
test('自費留學看年代、學生意願與升學去向，家庭無法代選',()=>{
  const {p,g,f,t,choose,option}=child(18,1991)
  p.entry='繼續升學';p.interest=85
  expect(option('3').disabled).toContain('年代')
  expect(()=>choose('3')).toThrow()
  const later=child(18,2000)
  later.p.entry='繼續升學';later.p.interest=40
  expect(later.option('3').disabled).toContain('國內')
  later.p.interest=85
  later.choose('3')
  const m=estimate(me(later.g),later.f,later.t,town(later.g))
  expect(m.education.fees*12).toBeGreaterThan(20*rates(later.t)[0])
  expect(m.upgradeGap).toBeGreaterThan(0)
  expect(estimate(me(g),f,t,town(g)).education.premium).toBe(0)
  p.entry='學徒訓練'
  expect(option('3')).toBeUndefined()
  expect(studentView(g)[0].title).toContain('職業準備')
})
test('親自照護須履約才有幫助，能力、意願及個人表現仍能改變升學結果',()=>{
  const {g,p,a,choose}=child(3)
  p.ability=60;p.interest=80
  expect(studyChoice(p,50)).toBe('準備招考')
  choose('care')
  expect(p.company).toBe(0)
  expect(()=>choose('care')).toThrow()
  g.w.t=a.repair;g.care=carePolicy.companionship
  familyTick(g,town(g))
  expect(p.company).toBe(1)
  expect(studyChoice(p,50)).toBe('繼續升學')
  expect(studyChoice(p,55)).toBe('準備招考')
  p.practice=120
  expect(studyChoice(p,55)).toBe('繼續升學')
  expect(studyChoice({...p,interest:0},0)).toBe('學徒訓練')
  expect(studyChoice({...p,ability:0},55)).toBe('準備招考')
  expect(graduate(p,99)).toBe('一般就業')
  expect(graduate({...p,entry:'繼續升學'},70)).toBe('一般就業')
  expect(graduate({...p,entry:'繼續升學',training:100},70)).toBe('完成高等教育')
  const missed=child(2)
  missed.choose('care');missed.g.w.t=missed.a.repair
  familyTick(missed.g,town(missed.g))
  expect(missed.p.company).toBe(0)
})
test('18 歲分流與 22 歲獨立使用原親屬，終止共同帳支出後才計個人月薪',()=>{
  const {g,f,p,k}=child(17)
  p.interest=5;p.ability=99
  g.w.t=p.birth+18*24
  const before=estimate(me(g),f,g.w.t,town(g))
  kinTick(g)
  expect(k.study).toBe('學徒訓練')
  expect(estimate(me(g),f,g.w.t,town(g)).tuition).toBe(before.tuition)
  g.w.t=p.birth+22*24-1
  kinTick(g)
  expect(k.cash).toBe(0)
  g.w.t++
  kinTick(g)
  expect(p.qualification).toBeDefined()
  expect(estimate(me(g),f,g.w.t,town(g)).tuition).toBe(0)
  g.w.t++
  kinTick(g)
  expect(k.monthly).toHaveLength(1)
  expect(k.cash).toBeGreaterThan(0)
})
test.each(['full','half','loan','refuse'])('成人深造或安頓資助 %s 經雙方帳戶一次收付，答覆不重複、資金不足不得墊付',key=>{
  const {g,f,k,p,t,choose,option}=child(22)
  p.interest=99;p.qualification='完成高等教育'
  const total=rates(t)[0]*5,paid=key==='refuse'?0:key==='half'?total/2:total
  const id=option(key).id
  f.cash=0
  expect(()=>choose('full')).toThrow()
  const cash=f.cash=total,other=k.cash,out=f.out
  choose(key)
  expect([f.cash,k.cash,f.out]).toEqual([cash-paid,other+paid,out+paid])
  expect(()=>step(g,{type:'spend',id})).toThrow()
  expect(p.help).toHaveLength(1)
  expect(studentView(g)[0].options).toHaveLength(0)
  const h=p.help![0]
  if(paid)expect(g.book.facts[h.source!].payment).toEqual({from:family(f.id),to:k.id,cents:paid})
  else expect(h.source).toBeUndefined()
  g.w.t=p.birth+25*24
  expect(studentView(g)[0].title).toContain('購屋頭款')
  expect(aidRequest(p,g.w.t,true)?.title).toBe('婚後安家')
  expect(aidRequest({...p,interest:12},g.w.t,false)?.title).toBe('創業本金')
})
test('子女借款按年還本，保留基本生活費，雙方收支、連結與剩餘本金一致',()=>{
  const {g,f,k,p,t,choose}=child(25)
  p.interest=80
  choose('loan')
  const loan=p.help![0]
  const cash=f.cash,other=k.cash,amount=loan.paid/5
  settleChildCredit(g)
  expect(loan.remaining).toBe(loan.paid)
  g.w.t=t+24
  settleChildCredit(g);settleChildCredit(g)
  expect([f.cash,k.cash,loan.remaining]).toEqual([cash+amount,other-amount,loan.paid-amount])
  expect(g.book.facts[k.letters.at(-1)!].links).toEqual([loan.source])
  g.w.t=t+48;k.cash=rates(g.w.t)[0]*2+55
  settleChildCredit(g)
  expect(k.cash).toBe(rates(g.w.t)[0]*2)
  expect(f.cash).toBe(cash+amount+55)
  k.dead=g.w.t
  settleChildCredit(g)
  expect(loan.remaining).toBe(0)
  expect(studentView(g)).toHaveLength(0)
})

test.each(['一般','幹部'] as const)('%s 前配偶按轉戶雙生子各自的職訓及升學費用結帳，原戶不付第二次',spouseType=>{
  const g=start({...defaults,married:true,spouseType}),f=home(g),a=f.arrangement!
  f.children=[0,0];f.childDue=-1
  syncKin(g)
  const [first,second]=a.pupils!
  first.interest=0;second.interest=99;second.entryDraw=0
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-away'})
  const ex=a.previous[0]
  g.w.t=18*24
  kinTick(g)
  expect(a.pupils!.map(p=>p.entry)).toEqual(['學徒訓練','繼續升學'])
  const t=++g.w.t,[base,living]=rates(t)
  const expected=2*Math.round(living*.4)+monthlyFee(stageOf(18,first),t,base,0)+monthlyFee(stageOf(18,second),t,base,0)
  syncHousehold(g)
  expect(estimate(me(g),f,t,town(g)).tuition).toBe(0)
  if(ex.partner.officer===undefined)expect(ex.expenses?.tuition).toBe(expected)
  else{
    const other=g.families[ex.partner.officer]
    expect(estimate(g.w.people[ex.partner.officer],other,t,other.home).tuition).toBe(expected)
  }
})
