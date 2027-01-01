import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {beforeAll,expect,test,vi} from 'vitest'
import {Deals} from '../apps/preview/career/Deals.tsx'
import type {Play} from '../apps/preview/career/ui.tsx'
import {defaults,yuan} from '../packages/career/api.ts'
import {dealAction,dealAlerts,dealsView,progressDeals,propose,type Deal,type DealAction} from '../packages/career/deals.ts'
import {family,known,officer,record,relative,unit} from '../packages/career/events.ts'
import {contractor,financeView,medicalCost,reimburse} from '../packages/career/finance.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {holdingsView} from '../packages/career/holdings.ts'
import {authority,isRecused,targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {orderScope,personalReason} from '../packages/career/orderScope.ts'
import {index} from '../packages/career/officials.ts'
import {home,me,meet} from '../packages/career/society.ts'
import {canDirect,localTeam,story} from '../packages/career/works.ts'

let base:string
beforeAll(()=>{
  const g=start({...defaults,year:1991,seed:323,scenario:'takeover'})
  step(g,{type:'choose',id:'ack'})
  base=JSON.stringify(g)
},30000)
const fresh=():Game=>JSON.parse(base)
const job=(g:Game)=>targets(g,me(g).id).find(t=>t.work===g.works.find(w=>w.player?.follow)!.id)!
function incoming(g:Game,form:Deal['form']='代付'){
  const p=me(g),target=job(g),medical=form==='代付'
  const d=propose(g,{actor:p.id,place:target.place,target,
    started:medical?'家屬牽線':'對方接洽',form,benefit:medical?relative(p.id,'父親'):officer(p.id),
    cents:medical?medicalCost(g):form==='承諾'?0:700,demand:form==='承諾'?'事成酬謝':'先付款'})
  return d!
}
function answer(g:Game,d:Deal,mode:DealAction['mode']){
  step(g,{type:'deal',id:d.id,version:d.revision,mode})
}
function disclose(g:Game,d:Deal){
  g.w.t=d.next
  progressDeals(g)
  expect(pending(g)?.title).toContain('託人來談')
}
test('同一筆先行代付與工程，知情前看不到請託；婉拒、報告、承諾和干預不重算金額',()=>{
  const g=fresh(),p=me(g),mine=officer(p.id),c=contractor(g),before=c.cash,balance=home(g).cash
  const d=incoming(g)
  expect(d.paid).toBeDefined()
  expect(c.cash).toBe(before-medicalCost(g))
  expect(home(g).cash).toBe(balance)
  expect(known(g,mine,d.paid!)).toEqual([])
  expect(dealsView(g).rows.some(r=>r.id===d.id)).toBe(false)
  expect(financeView(g).bills).toEqual([])
  expect(()=>answer(g,d,'接受')).toThrow()
  disclose(g,d)
  expect(known(g,mine,d.paid!)[0]).toMatchObject({how:'告知',at:d.at+2})
  const raw=JSON.stringify(g)
  for(const id of ['no','report','yes','wait']){
    const x:Game=JSON.parse(raw),a=x.deals.rows.at(-1)!
    step(x,{type:'choose',id:'contact-'+d.id+'-'+id})
    expect(a.stage).toBe(({no:'拒絕',report:'迴避',yes:'已約定',wait:'接洽'} as Record<string,string>)[id])
    expect(isRecused(x,p.id,d.target.work!)).toBe(id==='report')
    expect(a.intervention).toBeUndefined()
    expect(contractor(x).cash).toBe(before-medicalCost(x))
    expect(x.book.facts[d.paid!]).toEqual(g.book.facts[d.paid!])
    if(id==='yes'){
      answer(x,a,'履行')
      expect(a.signedBy).toBe(p.id)
      expect(x.book.facts[a.intervention!].links).toContain(d.paid)
      expect(()=>answer(x,a,'履行')).toThrow()
    }else expect(()=>answer(x,a,'履行')).toThrow()
  }
})
test('親屬自行接受醫療代付，委託日常不替本人承諾，知情後說明受益人、來由和退款帳戶',()=>{
  const g=fresh(),p=me(g),f=home(g),before=f.cash
  g.orders.人際='委託日常'
  const prior=JSON.stringify(financeView(g))
  const d=incoming(g)
  expect(JSON.stringify(financeView(g))).toBe(prior)
  expect(known(g,officer(p.id),d.paid!)).toHaveLength(0)
  disclose(g,d)
  const q=pending(g)!,b=financeView(g).bills[0]
  expect(q.kind).toBe('利益往來')
  expect(q.body).toContain('共同帳')
  expect(b.text).toContain('父親')
  expect(b.text).toContain('自行同意')
  expect(personalReason(q,g.orders)).toContain('已受益')
  expect(orderScope.人際).toContain('婉拒')
  step(g,{type:'choose',id:'contact-'+d.id+'-report'})
  expect(f.cash).toBe(before)
  expect(dealsView(g).rows.find(q=>q.id===d.id)?.advance).toContain('本人已報告迴避')
  expect(dealsView(g).rows.find(q=>q.id===d.id)?.advance).toContain('尚未退款')
  expect(d.agreed??d.refunded).toBeUndefined()
  f.cash=d.cents*2
  step(g,{type:'finance',mode:'退還代付',id:d.paid})
  expect(f.cash).toBe(d.cents)
  expect(g.book.facts[d.refunded!].text).toContain('共同帳')
  expect(dealsView(g).rows.find(q=>q.id===d.id)?.advance).toContain('已由共同帳退還')
  expect(g.book.facts[d.refunded!].payment).toMatchObject({from:family(p.id),to:d.partner,cents:d.cents})
})
test('退還原件在收付與往來簿同步，兩條操作路徑不得重複退款',()=>{
  const g=fresh(),d=incoming(g)
  expect(dealsView(g).refunds.payments).toBe(0)
  disclose(g,d)
  step(g,{type:'choose',id:'contact-'+d.id+'-report'})
  const amount=medicalCost(g)
  home(g).cash=amount*2
  const receipt=structuredClone(g.book.facts[d.paid!])
  const page=()=>{
    vi.stubGlobal('location',{hash:'#career/ties/deal/'+d.id})
    const play={busy:false,view:{deals:dealsView(g),active:true,orders:g.orders,t:g.w.t,visits:0,energy:g.energy,region:{cards:[]}}} as unknown as Play
    try{return renderToStaticMarkup(createElement(Deals,play))}
    finally{vi.unstubAllGlobals()}
  }
  const before=page()
  expect(before).toContain('未結約定 0 筆')
  expect(before).toContain('可退還款項 1 筆 · '+yuan(amount/100))
  expect(before).toContain('#career/ties/promises/refund')
  expect(before).toContain('本人已報告迴避')
  const c=contractor(g).cash
  const second:Game=JSON.parse(JSON.stringify(g))
  answer(g,d,'退還')
  expect(()=>reimburse(g,d.paid!)).toThrow()
  expect(home(g).cash).toBe(amount)
  expect(contractor(g).cash).toBe(c+amount)
  expect(dealsView(g).rows[0].paid).toBe('已退還')
  expect(g.book.facts[d.paid!]).toEqual(receipt)
  expect(page()).toContain('可退還款項 0 筆')
  expect(page()).not.toContain('#career/ties/promises/refund')
  expect(g.book.facts[d.refunded!].links).toContain(d.paid)
  const other=second.deals.rows.at(-1)!
  step(second,{type:'finance',mode:'退還代付',id:d.paid})
  expect(()=>answer(second,other,'退還')).toThrow()
  expect(home(second).cash).toBe(amount)
  expect(dealsView(second).refunds.payments).toBe(0)
  expect(other.links).toEqual(d.links)
})
test('主動索求能修改條件、還價、拒絕與接受，重放舊提議、過期身分、冒名和改額均不得入帳',()=>{
  const g=fresh(),v=dealsView(g),p=me(g),c=contractor(g)
  c.trust=100
  c.cash=100*v.base
  const q=v.requests.find(r=>r.label===job(g).label)!
  const a:DealAction={type:'deal',mode:'提議',version:g.w.t,id:q.id,partner:c.id,
    benefit:family(p.id),form:'現金',cents:50*v.base,demand:'先付款'}
  for(const trial of [{id:'任意席位'},{broker:p.id},{benefit:officer(0)},{cents:0},{version:0}]){
    expect(()=>step(g,{...a,...trial})).toThrow()
  }
  expect(()=>parseAction({...a,actor:0})).toThrow()
  expect(g.visits).toHaveLength(0)
  const funds=home(g).cash
  step(g,parseAction(a))
  const d=g.deals.rows.at(-1)!
  expect(d.stage).toBe('議價')
  expect(()=>step(g,a)).toThrow()
  step(g,{type:'deal',mode:'還價',id:d.id,version:d.revision,form:'現金',cents:200,benefit:a.benefit,demand:'先付款'})
  expect(d.stage).toBe('已約定')
  expect(home(g).cash).toBe(funds+200)
  expect(d.links.map(id=>g.book.facts[id].kind)).toContain('還價')
  const before=JSON.stringify(g)
  expect(()=>answer(g,d,'接受')).toThrow()
  expect(JSON.stringify(g)).toBe(before)
  p.restrictions=[{scope:'履職',from:g.w.t,until:g.w.t+24,source:'suspended'}]
  expect(authority(g,d).direct).toBe(false)
  expect(()=>answer(g,d,'履行')).toThrow()
  const poor=fresh()
  step(poor,{...a,cents:5_000_000_000})
  expect(poor.deals.rows.at(-1)?.stage).toBe('拒絕')
  expect(home(poor).cash).toBe(funds)
})
test('實物留下權屬，退還原物後不能再售。非本人舉報不在往來簿洩漏',()=>{
  const g=fresh(),d=incoming(g,'實物')
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  const item=holdingsView(g).items[0]
  expect(item.name).toBe('郵票收藏')
  expect(item.price).toBe(7)
  const id=d.id+'/outside'
  const visible=dealsView(g)
  record(g,{id,kind:'正式反映',text:'私人反映原文不可見',at:g.w.t,actors:[d.partner,unit('受理機關')]},[d.partner])
  d.reported=id;d.links.push(id)
  expect(dealsView(g)).toEqual(visible)
  answer(g,d,'退還')
  expect(holdingsView(g).items.some(a=>a.id===item.id)).toBe(false)
  expect(()=>step(g,{type:'asset',mode:'出售',id:item.id})).toThrow()
  expect(()=>dealAction(g,{type:'deal',id:d.id,version:d.revision,mode:'退還'})).toThrow()
})
test('不作為直到約定過期，已有利益不會自動消失，快轉與單步一致',()=>{
  const a=fresh(),d=incoming(a,'現金')
  step(a,{type:'choose',id:'contact-'+d.id+'-yes'})
  const b:Game=JSON.parse(JSON.stringify(a))
  const go=(g:Game,n:number)=>{
    while(g.w.t<d.until){
      const entry=pending(g)
      step(g,entry?{type:'choose',id:entry.options.find(x=>!x.disabled)!.id}:{type:'advance',ticks:Math.min(n,d.until-g.w.t)})
    }
  }
  go(a,1);go(b,24)
  expect(JSON.stringify(a)).toEqual(JSON.stringify(b))
  expect(d.stage).toBe('失約')
  expect(d.intervention).toBeUndefined()
  expect(a.book.facts[d.paid!].payment?.cents).toBe(700)
},30000)

test('工程請託列出公示案由及最後可辦理的半月。只在尚能經手時提醒，簽辦後等待原案',()=>{
  const g=fresh(),v=g.works[job(g).work!]
  v.end=Math.ceil((g.w.t+1)/6)*6
  const d=incoming(g,'現金')
  expect(pending(g)?.body).toContain(story(v).issue)
  expect(pending(g)?.facts.map(f=>f.label)).toContain('辦理期限')
  expect(dealAlerts(g)).toEqual([])
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  const row=dealsView(g).rows[0]
  expect(row).toMatchObject({status:'待我辦理',workId:v.id,due:v.end-1,direct:'簽具附條件驗收意見'})
  expect(row.subject).not.toContain(story(v).find)
  g.w.t=v.end-1
  expect(dealAlerts(g)).toEqual([{id:d.id,target:d.target.label,due:g.w.t}])
  const copy:Game=JSON.parse(JSON.stringify(g))
  delete copy.book.heard[officer(d.actor)]![d.proposed!]
  expect(dealAlerts(copy)).toEqual([])
  answer(g,d,'履行')
  expect(dealsView(g).rows[0]).toMatchObject({actionable:false,status:'進行中',due:undefined})
  expect(dealAlerts(g)).toEqual([])
})

test('關說指明在任人選，婉拒後不可重抽，原給付可另退還',()=>{
  const g=fresh(),v=g.works[job(g).work!],p=me(g),d=incoming(g,'現金')
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  const dest=(v.place+1)%18
  p.assignment={place:dest,seat:index(g.w).byPlace[dest][0].id,from:g.w.t,until:g.w.t+24,kind:'掛職'}
  const peer=localTeam(g,v.place).find(b=>b.id!==p.id&&b.id!==g.w.spouse&&canDirect(g,v,b))!
  p.links=[];g.circle=[];delete g.network
  expect(dealsView(g).rows[0].status).toBe('等待時機')
  meet(g,peer.id,'曾經協辦',6)
  peer.integrity=100;peer.ambition=0
  const row=dealsView(g).rows[0]
  expect(row.people).toContain(peer.id)
  expect(row.lobby).toContain(peer.name)
  expect(row.actions).not.toContain('履行')
  answer(g,d,'關說')
  const after=dealsView(g).rows[0]
  expect(after.next).toContain('婉拒')
  expect(after.people).toContain(peer.id)
  expect(after.actions).not.toContain('關說')
  expect(after.refund).toContain('退還')
})

test('表決早於原約期限。推薦履約與投票分開，逾期不再算待我辦理',()=>{
  const g=start({...defaults,year:1991,scenario:'finance',seed:323}),actor=me(g).id
  const seat=g.w.pending.find(i=>g.w.seats[i].opening?.contest?.consult)!
  const target=targets(g,actor).find(r=>r.seat===seat)!
  const d=propose(g,{actor,place:target.place,target,form:'承諾',cents:0,demand:'事成酬謝',started:'對方接洽',benefit:officer(actor)})!
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  step(g,{type:'choose',id:'meeting-auto'})
  const before=dealsView(g).rows[0]
  expect(before).toMatchObject({status:'待我辦理',due:g.w.t,person:target.person,seat})
  expect(before.direct).toContain(g.w.people[target.person!].name)
  expect(dealAlerts(g)[0]?.id).toBe(d.id)
  expect(d.until).toBeGreaterThan(g.w.t+1)
  step(g,{type:'advance',ticks:1})
  const after=dealsView(g).rows[0]
  expect(after).toMatchObject({status:'已結束',due:undefined,actionable:false,open:true})
  expect(after.next).toContain('已失去辦理機會')
  expect(after.paid).toBe('尚未獲引薦')
  expect(dealAlerts(g)).toEqual([])
},60000)

test('同意先付款仍須按實收核帳，現金、實物及家屬代付分列，不把談判額算成收入',()=>{
  for(const form of ['現金','實物','代付'] as const){
    const g=fresh(),d=incoming(g,form)
    if(form==='代付')disclose(g,d)
    const o=pending(g)!.options.find(o=>o.id.endsWith('-yes'))!
    expect(o.income).toBeUndefined()
    expect(o.cost).toBeUndefined()
    if(form==='代付')expect(o.forecast).toBeUndefined()
    else expect(o.forecast).toContain(form==='現金'?'若交付，本人帳 +7.00 元':'郵票收藏估值 7.00 元')
    const initial=home(g).arrangement!.own
    step(g,{type:'choose',id:o.id})
    expect(home(g).arrangement!.own).toBe(initial+(form==='現金'?700:0))
    expect(g.briefing).toContain(form==='現金'?'本人帳實收 7.00 元':form==='實物'?'郵票收藏，估值 7.00 元':'本次不再收款')
    if(form==='現金')expect(g.wording?.receipts?.[g.log.length-1]).toContain('本人帳 ')
  }
})

test('退款須核對受益帳戶，餘額不足時不預告負數或改從其他帳戶扣款',()=>{
  const g=fresh(),d=incoming(g,'現金')
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-yes'))!.id})
  home(g).arrangement!.own=699
  const row=()=>dealsView(g).rows.find(r=>r.id===d.id)!
  expect(row().refundBlocked).toBe('本人帳餘額不足。')
  expect(dealsView(g).refunds).toMatchObject({payments:0,total:0,blocked:1})
  expect(row().refundCost).toContain('需 7.00 元（現有 6.99 元）')
  const shared=home(g).cash
  expect(()=>answer(g,d,'退還')).toThrow()
  expect(home(g).cash).toBe(shared)
  home(g).arrangement!.own=700
  expect(dealsView(g).refunds).toMatchObject({payments:1,total:7,blocked:0})
  expect(row().refundBlocked).toBeUndefined()
  expect(row().refundCost).toContain('7.00 → 0.00 元')
  answer(g,d,'退還')
  expect(home(g).arrangement!.own).toBe(0)
  expect(home(g).cash).toBe(shared)
})
