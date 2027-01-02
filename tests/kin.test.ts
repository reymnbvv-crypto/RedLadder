import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {firm,inform,known,officer,record,relative} from '../packages/career/events.ts'
import {maintenance,money,rates} from '../packages/career/family.ts'
import {contractor,financeView,medicalCost,settleBill} from '../packages/career/finance.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {canShare,changeKin,kinAction,kinCash,kinTick,kinView,partnerId,syncKin,type Kin} from '../packages/career/kin.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me} from '../packages/career/society.ts'
import {date} from '../packages/career/time.ts'

// 每個情境重讀同一份報到資料，經由實際介紹與成家指令分支。
const opening=JSON.stringify(start(defaults))
function fresh(spouse?:'一般'|'幹部'){
  const g:Game=JSON.parse(opening)
  if(spouse){
    step(g,{type:'spend',id:'match'})
    const id=spouse==='一般'?'marry':pending(g)!.options.find(o=>o.id.startsWith('marry-officer-'))!.id
    step(g,{type:'choose',id})
  }
  return g
}
const find=(g:Game,role:string)=>g.kin.people.find(k=>k.role===role)!
const read=(g:Game,k:Kin)=>kinView(g).people.find(v=>v.id===k.id)!
const snapshot=(g:Game)=>JSON.stringify([g.kin,g.book,g.visits,g.energy,g.log])
function until(g:Game,t:number){
  while(g.w.t<t||pending(g)){
    const d=pending(g)
    if(d)step(g,{type:'choose',id:d.options.find(o=>!o.disabled)!.id})
    else step(g,{type:'advance',ticks:t-g.w.t})
  }
}
test('長輩和手足按本局的家庭編號辨識，同名不合併。查閱不改帳，無權操作也不扣時段',()=>{
  const g=fresh(),f=home(g),father=find(g,'父親')
  for(const role of ['父親','母親','手足'])expect(find(g,role).id).toBe(relative(f.id,role))
  const sibling=find(g,'手足')
  sibling.name=father.name
  f.children.push(g.w.t)
  syncKin(g)
  const child=find(g,'子女'),prior=snapshot(g)
  syncKin(g)
  expect(read(g,child).options).toHaveLength(0)
  expect(JSON.stringify(kinView(g))).not.toContain('knownCash')
  const a={type:'relative',mode:'ask',id:father.id} as const
  for(const invalid of [{id:firm('父親')},{id:father.name},{mode:'取款'},{trust:100}])
    expect(()=>parseAction({...a,...invalid})).toThrow()
  for(const id of [officer(me(g).id),child.id,relative(f.id,'未知')])expect(()=>step(g,{...a,id})).toThrow()
  expect(snapshot(g)).toEqual(prior)
  const energy=g.energy
  step(g,parseAction(a))
  expect([g.visits.length,g.energy]).toEqual([1,energy-2])
  expect(read(g,father).balance).toContain(money(kinCash(g,father)))
  expect(read(g,sibling).balance).toContain('尚未')
  const after=snapshot(g)
  expect(()=>step(g,a)).toThrow()
  expect(snapshot(g)).toEqual(after)
  record(g,{id:'kin-report:'+father.id+':0:explain',at:0,kind:'重號',actors:[father.id],text:'舊原件'})
  const collision=snapshot(g)
  expect(()=>step(g,{...a,mode:'explain'})).toThrow()
  expect(snapshot(g)).toEqual(collision)
})

test('先拒談再說明，只告知家人親歷的財務，保留知情日期。私下轉職、帳目變動不更新舊信',()=>{
  const g=fresh(),k=find(g,'父親'),self=officer(me(g).id),trader=contractor(g)
  k.trust=30
  const initial=kinView(g),cost=medicalCost(g),cash=trader.cash
  record(g,{id:'file',at:0,kind:'調查',actors:[k.id],text:'案件原件'},[k.id])
  record(g,{id:'rumour',at:0,kind:'親屬置產',actors:[k.id,trader.id],text:'他人私宅'},[trader.id])
  inform(g,'rumour',k.id,'傳聞','聽聞置產',trader.id)
  settleBill(g,'bill',k.id,cost,trader,true,['file'])
  record(g,{id:'shop',at:0,kind:'創業',actors:[k.id],text:'開設商號'},[k.id])
  record(g,{id:'sales',at:0,kind:'經營',actors:[k.id],text:'生意往來'},[k.id])
  expect(kinView(g)).toEqual(initial)
  step(g,{type:'relative',mode:'ask',id:k.id})
  expect(known(g,self,'bill')).toEqual([])
  expect(financeView(g).bills).toHaveLength(0)
  expect(read(g,k).balance).toContain('尚未')
  until(g,1)
  k.trust=70
  step(g,{type:'relative',mode:'explain',id:k.id})
  for(const id of ['bill','shop','sales']){
    expect(known(g,self,id,0)).toEqual([])
    expect(known(g,self,id)).toEqual([expect.objectContaining({by:k.id,how:'告知',at:1})])
  }
  for(const id of ['file','rumour'])expect(known(g,self,id)).toEqual([])
  expect(financeView(g).bills).toHaveLength(1)
  expect(trader.cash).toBe(cash-cost)
  const prior=read(g,k)
  expect(prior.balance).toContain(date(1))
  expect(prior.balance).toContain(money(k.cash))
  const shop=prior.letters.find(r=>r.text.includes('開設商號'))!
  expect(shop.text).toContain(date(0))
  expect(shop.date).toBe(date(1))
  expect(JSON.stringify(prior)).not.toMatch(/案件原件|他人私宅|聽聞置產/)
  k.job='商號經理'
  changeKin(g,k,-500)
  syncKin(g)
  expect(read(g,k)).toEqual(prior)
  step(g,{type:'relative',mode:'ask',id:k.id})
  expect(read(g,k).job).toBe(k.job)
  expect(read(g,k).balance).toContain(money(k.cash))
  expect(known(g,self,'bill')).toHaveLength(1)
})

test('同住、分居與實際聯絡會影響主動告知的意願。收到一筆交易不代表持有人其他帳目也已公開',()=>{
  const g=fresh('一般'),k=find(g,'配偶'),f=home(g),player=officer(f.id)
  f.arrangement!.trust=80
  syncKin(g)
  expect(canShare(g,k)).toBe(true)
  const id='private'
  record(g,{id,at:0,kind:'親屬置產',actors:[k.id],text:'個人出資買入郵票'},[k.id])
  expect(read(g,k).letters.some(l=>l.text.includes('郵票'))).toBe(false)
  inform(g,id,player,'告知','告知購入郵票',k.id)
  expect(read(g,k).letters[0].text).toBe('告知購入郵票')
  expect(read(g,k).balance).toContain('尚未')
  f.home++
  expect(canShare(g,k)).toBe(false)
  step(g,{type:'relative',mode:'ask',id:k.id})
  expect(canShare(g,k)).toBe(true)
  expect(read(g,k).letters.filter(l=>l.text.includes('郵票'))).toHaveLength(1)
  g.w.t=24
  expect(canShare(g,k)).toBe(false)
})

test('商議後每季說明，信任不足暫停，約滿或死亡後停止。重讀與反覆查詢不新增告知',()=>{
  const g=fresh(),k=find(g,'母親')
  k.trust=65
  expect(canShare(g,k)).toBe(false)
  step(g,{type:'relative',mode:'agree',id:k.id})
  expect(canShare(g,k)).toBe(true)
  expect(k.knownAt).toBe(0)
  expect(()=>step(g,{type:'relative',mode:'agree',id:k.id})).toThrow()
  const branch:Game=JSON.parse(JSON.stringify(g))
  for(const world of [g,branch]){
    const parent=find(world,'母親')
    for(let t=1;t<=24;t++){
      world.w.t=t
      parent.trust=t===12?30:67
      kinTick(world)
      if(world===branch){kinView(world);kinTick(world)}
      expect(parent.knownAt).toBe(t<6?0:t<18?6:18)
    }
    expect(canShare(world,parent)).toBe(false)
    expect(read(world,parent).agreement).toBe('')
  }
  expect(snapshot(g)).toBe(snapshot(branch))
  k.dead=g.w.t
  const last=k.cash
  expect(()=>kinAction(g,{type:'relative',mode:'ask',id:k.id})).toThrow()
  g.w.t++
  kinTick(g)
  expect(read(g,k).relation).toBe('已故')
  expect(k.cash).toBe(last)
})

test('親屬自有收入、日常生活費和外來贈與按分結算，只保留近十二月明細。成年且離校後開始自立',()=>{
  const g=fresh(),k=find(g,'手足'),opening=k.cash
  home(g).children.push(-22*24+2)
  syncKin(g)
  const child=find(g,'子女')
  expect(child.job).toBe('在學')
  for(let t=1;t<=47;t++){
    g.w.t=t
    if(t===1)changeKin(g,k,315)
    kinTick(g)
    if(t===1)expect(child.cash).toBe(0)
    if(t===3)expect(child.cash).toBeGreaterThan(0)
    if(t===23)changeKin(g,k,-123)
  }
  expect(k.monthly).toHaveLength(12)
  expect(k.annual).toHaveLength(2)
  let total=opening
  for(const [,income,out,balance] of k.annual){
    expect(Number.isSafeInteger(income)).toBe(true)
    expect(out).toBeGreaterThanOrEqual(12*rates(0)[1])
    total+=income-out
    expect(balance).toBe(total)
  }
  expect(kinCash(g,k)).toBe(total)
  expect(k.monthly.at(-1)![3]).toBe(total)
  expect(()=>changeKin(g,k,-total-1)).toThrow()
  expect(()=>changeKin(g,k,1.5)).toThrow()
  expect(kinCash(g,k)).toBe(total)
})

test.each(['一般','幹部'] as const)('%s配偶的個人帳、雙生子女和舊信在離婚、再婚後接續，扶養不重複入帳',spouseType=>{
  const g=fresh(spouseType),f=home(g),s=f.spouse!,a=f.arrangement!
  const k=find(g,'配偶'),id=partnerId(f.id,s)
  expect(k.id).toBe(s.officer===undefined?relative(f.id,s.id):officer(s.officer))
  const oldCash=kinCash(g,k),oldTrust=k.trust
  changeKin(g,k,101)
  expect(s.reserve).toBe(oldCash+101)
  if(s.officer!==undefined)expect(g.families[s.officer].cash).toBe(s.reserve)
  k.trust++
  syncKin(g)
  expect(a.trust).toBe(oldTrust+1)
  a.trust=80
  f.childDue=-1
  f.children.push(0,0)
  syncKin(g)
  const twins=g.kin.people.filter(k=>k.role==='子女')
  expect(new Set(twins.map(k=>k.id)).size).toBe(2)
  expect(k.trust).toBe(80)
  step(g,{type:'relative',mode:'agree',id})
  const knownBalance=read(g,k).balance
  expect(knownBalance).toContain(money(oldCash+101))
  step(g,{type:'spend',id:'separate'})
  step(g,{type:'choose',id:'divorce-away'})
  const ex=a.previous[0]
  expect(find(g,'前配偶')).toBe(k)
  expect(k.ties.map(x=>x.role)).toEqual(['配偶','前配偶'])
  expect(k.agreement).toBeUndefined()
  expect(kinCash(g,k)).toBe(oldCash+101+ex.cash)
  expect(f.children).toHaveLength(0)
  for(const child of twins){
    expect(child.ties.map(t=>t.guardian)).toEqual([officer(f.id),id])
    expect(read(g,child).residence).toContain('隨前配偶')
  }
  const from=kinCash(g,k)
  changeKin(g,k,-100)
  expect(s.officer===undefined?ex.balance:g.families[s.officer].cash).toBe(from-100)
  until(g,1)
  if(s.officer===undefined){
    const [base,living]=rates(1)
    const infant=Math.round(living*.25)+Math.round(base*.6*.38/12)
    expect(ex.balance).toBe(from-100+Math.round(base*s.rate/100)-living-2*infant+maintenance(ex,1))
  }
  until(g,12)
  step(g,{type:'spend',id:'match'})
  step(g,{type:'choose',id:'marry'})
  until(g,15)
  const next=find(g,'配偶')
  expect(next.id).not.toBe(id)
  expect(g.kin.people.filter(k=>k.role==='子女').map(c=>c.id)).toEqual(twins.map(c=>c.id))
  expect(read(g,k).balance).toBe(knownBalance)
  expect(read(g,next).balance).toContain('尚未')
  expect(ex.received).toBe(8*maintenance(ex,15))
  expect(k.cash).toBe(s.officer===undefined?ex.balance:g.families[s.officer].cash)
})
