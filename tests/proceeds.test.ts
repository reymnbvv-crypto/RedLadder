import {beforeAll,expect,test} from 'vitest'
import {collectPayment,obligation,recovery,restorePayment} from '../packages/career/adjudication.ts'
import {defaults} from '../packages/career/api.ts'
import {lodge} from '../packages/career/cases.ts'
import {dealAction,dealsView,progressDeals,propose} from '../packages/career/deals.ts'
import {officer,record,relative,unit} from '../packages/career/events.ts'
import {findings,investigate,type Finding} from '../packages/career/evidence.ts'
import {contractor,financeView,settleBill,transfer,transferBatch} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import {hearings,justiceView,openHearing,rightAction} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {leave} from '../packages/career/officials.ts'
import {home,me,town} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'

let base:string
beforeAll(()=>{
  const g=start({...defaults,year:1991,seed:323,scenario:'takeover'})
  step(g,{type:'choose',id:'ack'})
  base=JSON.stringify(g)
},120000)
const fresh=():Game=>JSON.parse(base)
const self=(g:Game)=>officer(me(g).id)
const ledger=(g:Game)=>JSON.stringify([home(g),g.finance,g.book,g.cases.treasury,g.holdings])
function bill(g:Game){
  const p=me(g)
  home(g).cash=8000
  home(g).arrangement!.own=8000
  settleBill(g,'代付單',relative(p.id,'父親'),500,contractor(g))
  return ()=>step(g,{type:'finance',mode:'退還代付',id:'代付單'})
}
function offer(g:Game,form:'現金'|'實物'){
  const actor=me(g).id,target=targets(g,actor).find(t=>t.work===g.works.find(w=>w.player?.follow)!.id)!
  const d=propose(g,{actor,target,place:target.place,form,started:'對方接洽',benefit:self(g),cents:700,demand:'先付款'})!
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  return {source:d.paid!,send:()=>dealAction(g,{type:'deal',id:d.id,mode:'退還',version:d.revision})}
}
function cash(g:Game,id='給付'){
  transfer(g,{id,from:contractor(g).id,to:self(g),benefit:self(g),cents:1800,kind:'利益款項',text:'本人收款。'})
}
function portion(g:Game,id:string,cents:number){
  return {id,from:self(g),to:contractor(g).id,benefit:self(g),cents,kind:'退還款項',links:['給付'],text:'退還部分。'}
}
function hearing(g:Game){
  // 沿用接任情境，固定能取得本人收款證言的分支後，依查帳與談話結果辦理追繳。
  g.w.seed=11
  const p=me(g)
  cash(g)
  const c=lodge(g,{subject:p.id,place:town(g),at:g.w.t,cause:'舉報',issue:'違規收受',mandatory:true,fact:'給付'})
  c.stage='初核'
  investigate(g,c,'查帳')
  investigate(g,c,'談話')
  openHearing(g,c)
  return {c,h:hearings(g,c)[0]}
}
function pay(g:Game,mode:'主動繳回'|'繳納'){
  const {file,round,revision}=justiceView(g)[0]
  rightAction(g,{type:'right',file,round,revision,mode,...(mode==='繳納'?{index:0}:{})})
}
test('先退代付，後續追繳含其他當事人也不可再收，另判罰金分列',()=>{
  const g=fresh(),id=me(g).id
  bill(g)()
  for(const who of [id,id-1]){
    const charge=obligation(g,who,'代付單',500)
    expect(charge.active).toBe(false)
    expect(collectPayment(g,charge)).toBe(0)
  }
  const fine=obligation(g,id,'代付單',500,'罰金')
  expect(collectPayment(g,fine)).toBe(500)
  expect([home(g).cash,home(g).arrangement!.own]).toEqual([7500,7500])
})
test.each([0,175,500])('代付追繳實收 %i 分，未清或已繳均不能又扣共同帳。更正按實收返還',amount=>{
  const g=fresh(),paid=bill(g),f=home(g),id=me(g).id
  f.arrangement!.own=amount
  const charge=obligation(g,id,'代付單',500)
  expect(collectPayment(g,charge)).toBe(amount)
  const before=ledger(g)
  expect(financeView(g).bills.find(b=>b.id==='代付單')!.blocked).toBeTruthy()
  expect(paid).toThrow()
  expect(collectPayment(g,charge)).toBe(0)
  expect(ledger(g)).toBe(before)
  restorePayment(g,charge)
  restorePayment(g,charge)
  expect([f.cash,f.arrangement!.own]).toEqual([8000,amount])
  paid()
  expect(f.cash).toBe(7500)
  expect(paid).toThrow()
  expect(obligation(g,id,'代付單',500).charged).toBe(0)
})
test('同批、跨批部分退還合計不超額，原子失敗，不接受未核的付款人或受益對象',()=>{
  const g=fresh()
  cash(g)
  const before=ledger(g)
  expect(()=>transferBatch(g,[portion(g,'甲',1300),portion(g,'乙',501)])).toThrow()
  expect(()=>transfer(g,{...portion(g,'甲',1),benefit:relative(me(g).id,'父親')})).toThrow()
  expect(()=>transfer(g,{...portion(g,'甲',1),links:[]})).toThrow()
  expect(ledger(g)).toBe(before)
  expect(transfer(g,portion(g,'甲',1300))).toBe(true)
  expect(transfer(g,portion(g,'甲',1300))).toBe(false)
  const after=ledger(g)
  expect(()=>transfer(g,portion(g,'乙',501))).toThrow()
  expect(ledger(g)).toBe(after)
  expect(obligation(g,me(g).id,'給付',1800).charged).toBe(500)
})
test('付款沿用本期較晚的文書日。後續同批憑證須按日序，整批拒絕不改餘額',()=>{
  const g=fresh(),day=firstDay(g.w.t)+3,from=unit('財政專戶'),to=self(g)
  const tx={id:'轉入',from,to,cents:100,kind:'轉入',text:'依法轉入。',day}
  const next={...tx,id:'續收',links:[tx.id],day:undefined}
  const before=ledger(g)
  expect(()=>transferBatch(g,[tx,{...next,day:day-1}])).toThrow()
  expect(ledger(g)).toBe(before)
  expect(transferBatch(g,[tx,next])).toBe(true)
  expect(g.book.facts[next.id].day).toBe(day)
  record(g,{id:'判決',kind:'二審改判',subject:me(g).id,actors:[from],at:g.w.t,day:day+2,text:'併處罰金。'},[from])
  const fine=obligation(g,me(g).id,'判決',100,'罰金')
  expect(collectPayment(g,fine)).toBe(100)
  restorePayment(g,fine)
  expect(fine.items.map(k=>g.book.facts[k].day)).toEqual([day+2,day+2])
})
test('未入卷的退款只限制實收，不冒充機關已核實。主動繳回、欠款及續繳共用一張原單',()=>{
  const g=fresh(),{c,h}=hearing(g),f=home(g)
  expect(h.rows[0].receipts).toEqual([{fact:'給付',proceeds:1800,returned:0}])
  transfer(g,portion(g,'甲',800))
  expect(findings(g,c)[0].returned).toBe(0)
  f.arrangement!.own=250
  pay(g,'主動繳回')
  const charge=g.cases.treasury.charges[h.keys[0]]
  expect(charge).toMatchObject({charged:1000,taken:250})
  const before=ledger(g)
  expect(()=>transfer(g,portion(g,'乙',1))).toThrow()
  expect(()=>pay(g,'主動繳回')).toThrow()
  expect(ledger(g)).toBe(before)
  const replay:Game=JSON.parse(JSON.stringify(g))
  home(replay).arrangement!.own=1000
  pay(replay,'繳納')
  expect(home(replay).arrangement!.own).toBe(250)
  expect(()=>pay(replay,'主動繳回')).toThrow()
  expect(()=>pay(replay,'繳納')).toThrow()
  expect(recovery(replay,h.person,h.rows,h.keys,1800)).toEqual(h.keys)
  expect(replay.cases.treasury.charges[charge.id]).toMatchObject({charged:1000,taken:1000})
  expect(home(replay).arrangement!.own).toBe(250)
})
test('合併材料依查明的每張原單執行，已退原件與無關收款不分攤，新舊案不重扣',()=>{
  const g=fresh(),{h}=hearing(g)
  cash(g,'無關')
  cash(g,'另一張')
  const row:Finding={...h.rows[0],facts:['無關','給付','另一張'],proceeds:3600,returned:1800,
    receipts:[{fact:'給付',proceeds:1800,returned:1800},{fact:'另一張',proceeds:1800,returned:0}]}
  const keys=recovery(g,h.person,[row,row],[],3600)
  expect(keys).toEqual([h.person+'/追繳/另一張'])
  const before=ledger(g)
  expect(recovery(g,h.person,[row],[],1800)).toEqual(keys)
  expect(ledger(g)).toBe(before)
  expect(obligation(g,h.person-1,'另一張',1800).charged).toBe(0)
})
test.each(['現金','實物'] as const)('%s 退還在先，不能再按舊認定追繳',form=>{
  const g=fresh(),{source,send}=offer(g,form)
  send()
  const charge=obligation(g,me(g).id,source,700)
  expect(charge.charged).toBe(0)
  expect(collectPayment(g,charge)).toBe(0)
  expect(send).toThrow()
})
test.each(['現金','實物'] as const)('%s 先主動繳回，不能另退廠商或交付整件，更正後可退一次',form=>{
  const g=fresh(),{source,send}=offer(g,form)
  home(g).arrangement!.own=1000
  const charge=obligation(g,me(g).id,source,700)
  expect(collectPayment(g,charge,true)).toBe(700)
  expect(charge.property).toBeUndefined()
  expect(send).toThrow()
  expect(collectPayment(g,charge)).toBe(0)
  restorePayment(g,charge)
  expect(home(g).arrangement!.own).toBe(1000)
  send()
  expect(send).toThrow()
})
test('原物追繳後部分更正先還原件，再按本人款清償，二次撤銷不會拿到原物外加全額現金',()=>{
  const g=fresh(),{source,send}=offer(g,'實物'),f=home(g)
  const charge=obligation(g,me(g).id,source,700),item=g.holdings.items.find(l=>l.events[0]===source)!
  f.arrangement!.own=25
  expect(collectPayment(g,charge)).toBe(700)
  expect(item.closed).toBe(g.w.t)
  expect(send).toThrow()
  restorePayment(g,charge,300)
  expect(item.closed).toBeUndefined()
  expect(charge).toMatchObject({charged:300,taken:25})
  expect(f.arrangement!.own).toBe(0)
  expect(send).toThrow()
  restorePayment(g,charge)
  expect(f.arrangement!.own).toBe(25)
  expect(charge.items.map(i=>g.book.facts[i].kind)).toEqual(['原物追繳','發還原物','追繳','退還追繳'])
  send()
  expect(collectPayment(g,charge)).toBe(0)
})
test('另卷仍有效時撤銷本卷只返還差額，最後一卷撤銷才結清，同卷重查不再發還',()=>{
  const g=fresh(),{h}=hearing(g),f=home(g)
  f.arrangement!.own=2000
  const rows=h.rows,id=h.person
  const a=recovery(g,id,rows,[],1800,false,'甲卷')
  const b=recovery(g,id,rows,[],1300,false,'乙卷')
  expect(a).toEqual(b)
  expect(f.arrangement!.own).toBe(200)
  recovery(g,id,[],a,0,false,'甲卷')
  expect(f.arrangement!.own).toBe(700)
  const remaining=g.cases.treasury.charges[b[0]]
  expect(remaining).toMatchObject({active:true,taken:1300,charged:1300})
  recovery(g,id,[],b,0,false,'乙卷')
  recovery(g,id,[],b,0,false,'乙卷')
  expect(remaining).toMatchObject({active:false,taken:0,charged:0})
  expect(f.arrangement!.own).toBe(2000)
})

test('離任或停職只保留已知往來的退還和具名反映，在押不得處理',()=>{
  const g=fresh()
  offer(g,'現金')
  const p=me(g),order=g.deals.rows.at(-1)!
  p.discipline=g.w.t+1
  expect(dealsView(g).negotiating).toBe(false)
  expect(dealsView(g).rows[0].actions).toEqual(['退還','反映線索'])
  g.w.t++
  leave(g.w,p)
  const item=()=>dealsView(g).rows.find(x=>x.id===order.id)!
  const act=(mode:'履行'|'撤回'|'反映線索'|'退還')=>step(g,{type:'deal',id:order.id,mode,version:order.revision})
  expect(dealsView(g).requests).toEqual([])
  expect(item().actions).toEqual(['退還','反映線索'])
  expect(()=>act('履行')).toThrow()
  expect(()=>act('撤回')).toThrow()
  const slots=g.visits.length,energy=g.energy
  act('退還')
  expect(g.visits.length).toBe(slots+1)
  expect(g.energy).toBe(energy-2)
  expect(item().paid).toBe('已退還')
  p.custody={kind:'服刑',from:g.w.t,source:'另案'}
  expect(item().actions).toEqual([])
  expect(()=>act('反映線索')).toThrow()
  delete p.custody
  act('反映線索')
  expect(item().actions).toEqual([])
})
test('先代付後告知，任期已結束便不能再發同意請託的待辦',()=>{
  const g=fresh(),actor=me(g).id,target=targets(g,actor).find(t=>t.work===g.works.find(w=>w.player?.follow)!.id)!
  const d=propose(g,{actor,target,place:target.place,form:'代付',started:'家屬牽線',
    benefit:relative(actor,'父親'),cents:500,demand:'先付款'})!
  expect(dealsView(g).rows.some(x=>x.id===d.id)).toBe(false)
  g.w.t=d.next
  leave(g.w,me(g))
  progressDeals(g)
  expect(pending(g)?.options.some(x=>x.id==='contact-'+d.id+'-yes')).toBeFalsy()
  expect(dealsView(g).rows.find(x=>x.id===d.id)!.actions).toEqual(['退還','反映線索'])
})

test('重查期間只先繳回新單，舊單須留到正式撤銷並按原實收返還',()=>{
  const g=fresh(),{h}=hearing(g),f=home(g)
  cash(g,'新單')
  f.arrangement!.own=3000
  const a=recovery(g,h.person,h.rows,[],1800,false,h.file)
  const row={...h.rows[0],facts:['新單'],receipts:[{fact:'新單',proceeds:1800,returned:0}]}
  const prior=recovery(g,h.person,[row],a,1800,true,h.file)
  expect(prior).toHaveLength(2)
  expect(f.arrangement!.own).toBe(0)
  const next=recovery(g,h.person,[row],prior,1800,false,h.file)
  expect(next).toHaveLength(1)
  expect(g.cases.treasury.charges[a[0]].taken).toBe(0)
  expect(f.arrangement!.own).toBe(1800)
})
