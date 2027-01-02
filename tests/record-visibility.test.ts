import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {caseAction,casesTick,casesView,lodge} from '../packages/career/cases.ts'
import {dealAction,dealsView,progressDeals,propose} from '../packages/career/deals.ts'
import {estateView,settleEstate} from '../packages/career/estate.ts'
import {inform,known,officer,record,relative,unit} from '../packages/career/events.ts'
import {contractor,financeView,medicalCost,reimburse,settleBill,transfer} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import {hearings,justiceView,rightAction} from '../packages/career/justice.ts'
import {kinView} from '../packages/career/kin.ts'
import type {Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {home,me,meet,town} from '../packages/career/society.ts'

let opening:string
beforeAll(()=>{opening=JSON.stringify(start({...defaults,party:true,background:'高幹子弟',seed:323}))},30000)
const fresh=():Game=>JSON.parse(opening)

test('局部通知與傳聞不開放財務原件、代付退款或自報，當日收到完整憑證才可辦理',()=>{
  const g=fresh(),who=officer(me(g).id),father=relative(me(g).id,'父親')
  const payer=contractor(g),id='代墊',amount=medicalCost(g)
  const visible=()=>[financeView(g),casesView(g).receipts]
  const before=visible()
  settleBill(g,id,father,amount,payer,true)
  const text=g.book.facts[id].text
  inform(g,id,who,'傳聞',text,father)
  inform(g,id,who,'通知','本次只告知回診時間。',unit('醫院'))
  expect(visible()).toEqual(before)
  const paper='paper-'+(Object.keys(g.book.heard[who]!).indexOf(id)+1)
  const report={type:'case' as const,id:paper,mode:'自行說明' as const}
  const cash=home(g).cash
  expect(()=>reimburse(g,id)).toThrow()
  expect(()=>caseAction(g,report)).toThrow()
  expect(home(g).cash).toBe(cash)
  expect(g.finance.bills[0].refund).toBeUndefined()
  inform(g,id,who,'告知','父親說，'+text,father)
  expect(financeView(g).bills[0]).toMatchObject({price:amount/100,text:'父親說，'+text})
  expect(casesView(g).receipts[0].id).toBe(paper)
  caseAction(g,report)
  reimburse(g,id)
  expect(home(g).cash).toBe(cash-amount)
  expect(()=>reimburse(g,id)).toThrow()
})

test('轉述人須親歷原件，向父親要求說明後同日可退還，保留片段知情日期',()=>{
  const g=fresh(),who=officer(me(g).id),father=g.kin.people.find(k=>k.role==='父親')!
  const payer=contractor(g),id='住院費',price=medicalCost(g),cash=home(g).cash
  father.trust=75
  settleBill(g,id,father.id,price,payer,true)
  const original=g.book.facts[id]
  inform(g,id,who,'告知',original.text,unit('旁人'))
  inform(g,id,who,'告知','只說已入院。',father.id)
  expect(financeView(g).bills).toEqual([])
  expect(casesView(g).receipts).toEqual([])
  expect(()=>step(g,{type:'finance',mode:'退還代付',id})).toThrow()
  step(g,{type:'relative',mode:'explain',id:father.id})
  const notice=known(g,who,id).at(-1)!
  expect(notice).toMatchObject({at:g.w.t,how:'告知',by:father.id})
  expect(notice.text).toContain(original.text)
  expect(known(g,who,id).map(r=>r.text)).toContain('只說已入院。')
  expect(kinView(g).people.find(k=>k.id===father.id)!.letters.some(l=>l.text==='只說已入院。')).toBe(false)
  expect(financeView(g).bills[0].text).toBe(notice.text)
  step(g,{type:'finance',mode:'退還代付',id})
  expect(home(g).cash).toBe(cash-price)
  expect(financeView(g).bills[0].returned).toBe(true)
})

test('私下代付只有片段消息，正式接洽時仍補送憑證。僅傳聞或片段不開放原請託與回覆',()=>{
  const g=fresh(),id=me(g).id,who=officer(id),father=relative(id,'父親')
  const peer=g.w.seats.find(s=>s.place===town(g)&&!s.party&&s.grade>=2&&s.person!==null&&s.person!==id)!
  meet(g,peer.person!,'請益',5)
  const target=targets(g,id).find(x=>x.kind==='資源分配')!
  const d=propose(g,{actor:id,place:target.place,target,started:'家屬牽線',form:'代付',
    benefit:father,cents:medicalCost(g),demand:'先付款'})!
  inform(g,d.paid!,who,'告知','只說住院手續已辦妥。',father)
  g.w.t=d.next
  progressDeals(g)
  expect(financeView(g).bills[0].text).toContain('住院費')
  step(g,{type:'choose',id:'contact-'+d.id+'-wait'})
  const request=d.proposed!,text=g.book.facts[request].text
  const answer={type:'deal' as const,id:d.id,version:d.revision,mode:'接受' as const}
  delete g.book.heard[who]![request]
  inform(g,request,who,'傳聞',text,d.partner)
  inform(g,request,who,'告知','有人想託你辦事。',d.partner)
  expect(dealsView(g).rows).toEqual([])
  expect(casesView(g).warnings).toEqual([])
  expect(()=>dealAction(g,answer)).toThrow()
  expect(d.agreed).toBeUndefined()
  inform(g,request,who,'通知',text,d.partner)
  expect(dealsView(g).rows[0].target).toBe(target.label)
  expect(casesView(g).warnings[0].text).toContain('有已知受益')
  const receipt=known(g,who,d.paid!).at(-1)!
  delete g.book.heard[who]![d.paid!]
  inform(g,d.paid!,who,'告知','先等家人說明。',father)
  expect(casesView(g).warnings[0].text).not.toContain('有已知受益')
  expect(dealsView(g).rows[0].actions).not.toContain('退還')
  expect(dealsView(g).rows[0].paid).not.toContain('已受益')
  inform(g,d.paid!,who,'告知',receipt.text,d.partner)
  expect(dealsView(g).rows[0].actions).toContain('退還')
  dealAction(g,answer)
  expect(d.agreed).toBeDefined()
})

function recovery(){
  const g=fresh(),id=me(g).id,who=officer(id),fact='受款'
  g.w.seed=11 // 固定已取得本人陳述的調查分支，另核對決定是否送達。
  transfer(g,{id:fact,from:contractor(g).id,to:who,benefit:who,cents:1800,kind:'利益款項',text:'本人收取工程行款項。'})
  expect(casesView(g).receipts.some(r=>r.label.includes('本人收取'))).toBe(true)
  home(g).arrangement!.own=0
  const file=lodge(g,{subject:id,place:town(g),at:g.w.t,cause:'舉報',issue:'違規收受',mandatory:true,fact})
  for(let n=0;n<24&&!hearings(g,file)[0]?.effect;n++){
    const q=pending(g)
    if(q)step(g,{type:'choose',id:q.options.find(o=>!o.disabled)!.id})
    else {g.w.t++;casesTick(g)}
  }
  const hearing=hearings(g,file)[0]
  expect(hearing.effect?.decision.recovery).toBe(1800)
  const source=file.entries.find(e=>e.kind==='處理決定')!.source!
  const receipt=known(g,who,source)[0]
  expect(receipt.at).toBe(g.w.t)
  return {g,who,source,receipt}
}

test('生前估計按本人已收到的追繳決定，同日送達即計入，原收款和同案其他通知不能代替決定',()=>{
  const {g,who,source,receipt}=recovery()
  const estimate=()=>estateView(g).detail[1]
  expect(estimate()).toContain('未清款 18.00 元')
  const original=justiceView(g),{file,round,revision}=original[0]
  expect(original[0].decision).toContain('追繳')
  delete g.book.heard[who]![source]
  expect(justiceView(g)).toEqual([])
  expect(()=>rightAction(g,{type:'right',mode:'繳納',file,round,revision,index:0})).toThrow()
  expect(casesView(g).files[0].log.length).toBeGreaterThan(0)
  expect(estimate()).toContain('未清款 0.00 元')
  inform(g,source,who,'通知','已接到機關來電，內容待核。',receipt.by)
  expect(estimate()).toContain('未清款 0.00 元')
  expect(justiceView(g)).toEqual([])
  const partial=casesView(g).files[0]
  expect(partial.log.find(e=>e.text==='已接到機關來電，內容待核。')?.kind).toBe('通知')
  expect(partial.status).toBe('救濟告知')
  const appeal={type:'right' as const,mode:'提出救濟' as const,file,round,revision,index:original[0].remedies[0].number}
  expect(()=>rightAction(g,appeal)).toThrow()
  inform(g,source,who,'通知',receipt.text,receipt.by)
  expect(justiceView(g)).toEqual(original)
  expect(estimate()).toContain('未清款 18.00 元')
  expect(()=>rightAction(g,appeal)).not.toThrow()
})

test('生前未知不影響身後實帳，管理人依已核追繳原款清償一次',()=>{
  const {g,who,source}=recovery()
  delete g.book.heard[who]![source]
  expect(estateView(g).detail[1]).toContain('未清款 0.00 元')
  record(g,{id:'死亡登記',at:g.w.t,kind:'死亡證明',text:'死亡登記。',actors:[unit('醫院')]})
  death(g,me(g).id,'病故','死亡登記')
  const sheet=settleEstate(g)
  expect(sheet.charges.find(a=>a.kind==='追繳')).toMatchObject({due:1800,paid:1800})
  expect(settleEstate(g)).toEqual(sheet)
})
