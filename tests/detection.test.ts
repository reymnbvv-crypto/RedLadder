import {expect,test} from 'vitest'
import {casesTick,lodge,newCases} from '../packages/career/cases.ts'
import {newDeals,type Deal} from '../packages/career/deals.ts'
import {oversightRates} from '../packages/career/supervision.ts'
import {roll} from '../packages/career/time.ts'
import {discover,follow,inspectOrigins} from '../packages/career/detection.ts'
import {family,firm,known,newBook,officer,record,relative,tenure,unit,type Fact} from '../packages/career/events.ts'
import {rates} from '../packages/career/family.ts'
import {contractor,newFinance,transfer} from '../packages/career/finance.ts'
import {regionKey} from '../packages/career/officials/regions.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {advanceWorks,launch,story} from '../packages/career/works.ts'

const base=newSociety(383)
const [person,other]=base.w.people.filter(p=>p.seat!==null&&p.grade<4).map(p=>p.id)
const levels=['寬鬆','標準','寫實'] as const
const place=base.w.seats[base.w.people[person].seat!].place,away=place===0?1:0
// 配對時只更換種子、難度及玩家身分。各局均有自己的材料、交易及監督紀錄。
function sample(seed=1,difficulty:typeof levels[number]='標準',player:number|null=person):Society{
  return {...base,w:{...base.w,seed,difficulty,player},book:newBook(),works:[],deals:newDeals(),
    cases:newCases()}
}
function bill(s:Society,id='代付醫療費',who=person,area=place){
  const from=firm('承包商'),to=unit('醫院'),benefit=relative(who,'父親'),actors=[from,to,benefit]
  record(s,{id,at:s.w.t,kind:'第三方代付',actors,text:'承包商替父親結清住院費。',place:regionKey(area),
    payment:{from,to,cents:7200,benefit}},actors)
}
function signal(s:Society,kind:string,more:Partial<Fact>={}){
  record(s,{kind,id:kind,at:s.w.t,text:kind,actors:[unit('收件')],subject:person,place:regionKey(place),...more})
}
function deal(s:Society,id='agreement'){
  const d:Deal={id,at:s.w.t,until:s.w.t+30,actor:person,partner:firm('承包商'),benefit:relative(person,'父親'),
    target:{kind:'資源分配',place,label:'器材分配'},started:'本人提出',form:'代付',cents:7200,demand:'先付款',
    stage:'已約定',links:[],agreed:id+'/e0',revision:1,talks:1,next:s.w.t+1}
  s.deals.rows.push(d)
  d.links.push(d.agreed!)
  signal(s,'達成約定',{id:d.agreed!,deal:d.id,actors:[officer(person),d.partner]})
  return d
}
function seek(matches:(s:Society)=>boolean){
  for(let seed=1;seed<=512;seed++){
    const s=sample(seed)
    if(matches(s))return s
  }
  throw Error('配對組內未出現預期分支')
}

test('同一代付配對三檔與兩種身分，分開比較發現率、已發現後跟進率及每次機會的被查率',()=>{
  const total=1024
  function run(mode:'例行監督'|'主動監督'|'巡視',player:number|null){
    return levels.map(level=>{
      const outcomes:number[]=[]
      let opportunities=0,found=0,considered=0,pursued=0
      for(let seed=1;seed<=total;seed++){
        const s=sample(seed,level,player)
        bill(s)
        const [o]=mode==='例行監督'?discover(s):inspectOrigins(s,place,mode,person)
        outcomes.push(o?follow(s,o)?2:1:0)
        const stats=s.cases.watch.stats
        opportunities+=stats.opportunities
        found+=stats.found
        considered+=stats.considered
        pursued+=stats.pursued
      }
      expect(opportunities).toBe(total)
      expect(considered).toBe(found)
      expect(found).toBeGreaterThan(0)
      expect(pursued).toBeLessThan(found)
      return {outcomes,found:found/opportunities,followed:pursued/considered,checked:pursued/opportunities}
    })
  }
  const rows=(['例行監督','主動監督','巡視'] as const).map(mode=>{
    const results=run(mode,person)
    expect(run(mode,null)).toEqual(results)
    for(const key of ['found','followed','checked'] as const){
      expect(results[0][key]).toBeLessThan(results[1][key])
      expect(results[1][key]).toBeLessThan(results[2][key])
    }
    return results
  })
  for(let i=0;i<levels.length;i++){
    expect(rows[1][i].found).toBeGreaterThan(rows[0][i].found)
    expect(rows[2][i].found).toBeGreaterThan(rows[0][i].found)
  }
},30000)

test('正式移交、舉報、自報、事故及機關收到的干預同樣必辦，與巡視抽查分開且不洩露原件',()=>{
  const fixed=[['正式反映','舉報'],['指定移送','指定移送'],['關聯案件','關聯案件'],['審計移送','審計'],
    ['巡視移交','巡視'],['自報','自報'],['工程事故','事故'],['干預案件','關聯案件']]
  for(const level of levels){
    const s=sample(7,level)
    for(const [kind] of fixed)signal(s,kind)
    s.book.signals.push('正式反映')
    const before=structuredClone(s.book)
    expect(inspectOrigins(s,place,'巡視')).toEqual([])
    const items=discover(s)
    expect(items.map(o=>[o.fact,o.cause])).toEqual(fixed)
    expect(items.every(o=>o.mandatory&&follow(s,o))).toBe(true)
    expect(items.find(o=>o.fact==='干預案件')?.issue).toBe('干預案件')
    expect(items.find(o=>o.fact==='工程事故')?.issue).toBe('失職')
    expect(s.cases.watch.stats).toEqual({opportunities:0,found:0,considered:0,pursued:0,mandatory:fixed.length})
    expect(discover(s)).toEqual([])
    expect(s.book).toEqual(before)
  }
})

test('集團與當事人的反映分別收件，即使交易欄位只保留第一份。不得把舉報人當被反映人',()=>{
  const s=sample(),d=deal(s)
  d.reported=d.id+'/e1'
  for(const id of [d.reported,'bloc:report:second']){
    record(s,{id,at:s.w.t,kind:'正式反映',text:'送交經手材料。',actors:[officer(other),unit('受理機關')],links:[d.agreed!]})
    d.links.push(id)
  }
  s.book.signals.push(d.reported)
  const items=discover(s)
  expect(items.map(o=>o.fact)).toEqual([d.reported,'bloc:report:second'])
  expect(items.every(o=>o.mandatory&&o.deal===d.id&&o.subject===person&&o.issue==='利益交換')).toBe(true)
  expect(s.cases.watch.stats.opportunities).toBe(0)
  expect(known(s,officer(person),d.reported)).toEqual([])
})

test('承包商實際支付家屬住院費，帳務一次入帳及推送。附原件的反映優先於同張收據的抽查',()=>{
  const s=sample()
  s.finance=newFinance()
  const c=contractor(s,place),before=c.cash,benefit=relative(person,'父親')
  const tx={id:'院方收據',kind:'第三方代付',from:c.id,to:unit('醫院'),benefit,cents:5400,
    text:'代家屬支付住院費。',witnesses:[benefit]}
  expect(transfer(s,tx)).toBe(true)
  expect(transfer(s,tx)).toBe(false)
  expect(c.cash).toBe(before-tx.cents)
  expect(s.book.signals).toEqual([tx.id])
  record(s,{id:'代付舉報',kind:'正式反映',at:s.w.t,text:'送交醫院收據。',actors:[officer(other),unit('受理機關')],
    office:tenure(s.w,s.w.people[other]),links:[tx.id]})
  expect(discover(s)).toEqual([{fact:'代付舉報',subject:person,issue:'違規收受',cause:'舉報',mandatory:true,at:s.w.t,place}])
  expect(s.cases.watch.stats.opportunities).toBe(0)
  expect(known(s,officer(person),tx.id)).toEqual([])
  expect(c.cash).toBe(before-tx.cents)
})

test('單份反映附不同當事人憑據，逐人受理並保留原地。不將另一人的交易或其他親屬列入',()=>{
  const s=sample(),d=deal(s)
  bill(s,'乙父住院費',other,away)
  bill(s,'乙父另一筆住院費',other,away)
  record(s,{id:'共同反映',kind:'正式反映',at:s.w.t,text:'附三張原件。',actors:[unit('受理機關')],
    links:[d.agreed!,'乙父住院費','乙父另一筆住院費']})
  casesTick(s)
  expect(s.cases.watch.stats).toMatchObject({mandatory:2,opportunities:0})
  const [a,b]=Object.values(s.cases.files)
  expect(a.origins).toMatchObject([{subject:person,place,deal:d.id,issue:'利益交換',fact:'共同反映'}])
  expect(b.origins).toMatchObject([{subject:other,place:away,issue:'違規收受',fact:'共同反映'}])
  expect(b.origins[0].deal).toBeUndefined()
  expect(a.related).toContain(b.id)
  expect(b.subjects).toEqual([other])
  expect(known(s,officer(other),'乙父住院費')).toEqual([])
})

test('指名移送不沿用第一張無關憑據，舊集團反映未附編號仍可由往來原件定位',()=>{
  const s=sample(),d=deal(s)
  bill(s,'收據',other,away)
  record(s,{id:'移送',kind:'指定移送',at:s.w.t,subject:other,actors:[unit('受理機關')],links:[d.agreed!,'收據'],text:'移送。'})
  record(s,{id:'既有集團揭發',kind:'正式反映',at:s.w.t,actors:[d.partner,unit('受理機關')],text:'反映經手原件。'})
  d.links.push('既有集團揭發')
  const [petition,disclosure]=discover(s)
  expect(petition).toEqual({subject:other,cause:'指定移送',fact:'移送',issue:'違規收受',place:away,mandatory:true,at:s.w.t})
  expect(disclosure).toMatchObject({subject:person,deal:d.id,mandatory:true,fact:'既有集團揭發'})
  expect(s.cases.watch.stats).toMatchObject({mandatory:2,opportunities:0})
})

test('同一人同一反映附兩筆不同交易時，同卷保留兩個爭點並只收一次相同附件',()=>{
  const s=sample(),a=deal(s,'甲交易'),b=deal(s,'乙交易')
  signal(s,'正式反映',{links:[a.agreed!,b.agreed!,a.agreed!]})
  casesTick(s)
  const files=Object.values(s.cases.files)
  expect(files).toHaveLength(1)
  expect(files[0].origins.map(o=>o.deal)).toEqual([a.id,b.id])
  expect(s.cases.watch.stats).toMatchObject({mandatory:2,opportunities:0})
  expect(s.cases.stats.received).toBe(1)
})

test('接受他人關說並簽辦另有待查線索，直接經手、無關文書或婉拒均不添加簽辦案',()=>{
  for(const mode of ['簽辦','婉拒關說','親辦','一般公文']){
    const s=sample(),d=deal(s),actors=[officer(person),officer(other)]
    const request=mode==='親辦'?'職權干預':'關說',signer=mode==='親辦'?person:other
    signal(s,request,{actors,deal:d.id,office:tenure(s.w,s.w.people[person]),links:[d.agreed!]})
    signal(s,mode==='婉拒關說'?mode:'簽辦',{actors,subject:signer,deal:d.id,office:tenure(s.w,s.w.people[signer]),
      links:[mode==='一般公文'?d.agreed!:request]})
    discover(s)
    const leads=Object.values(s.cases.watch.pool).map(v=>v.origin)
    expect(leads.filter(o=>o.subject===person)).toHaveLength(1)
    const independent=leads.filter(o=>o.subject===other)
    if(mode==='簽辦')expect(independent).toMatchObject([{fact:'簽辦',deal:d.id,cause:'關聯案件',issue:'失職',mandatory:false}])
    else expect(independent).toEqual([])
  }
})

test('同一交易只抽最強的一份，暫未跟進後同年有更強行為也不能另抽',()=>{
  const s=sample()
  const d=deal(s)
  bill(s,d.id+'/paid')
  d.links.push(d.id+'/paid')
  signal(s,'職權干預',{deal:d.id})
  discover(s)
  expect(s.cases.watch.stats.opportunities).toBe(1)
  expect(Object.values(s.cases.watch.pool)[0].origin).toMatchObject({fact:'職權干預',deal:d.id,subject:person})
  const retry=seek(g=>{
    deal(g)
    const [o]=discover(g)
    return !!o&&!follow(g,o)
  })
  const early=Object.values(retry.cases.watch.pool)[0].origin
  expect(follow(retry,early)).toBe(false)
  expect(retry.cases.watch.stats.considered).toBe(1)
  retry.book.signals=[]
  retry.w.t++
  signal(retry,'關說',{deal:d.id})
  discover(retry)
  expect(retry.cases.watch.stats.opportunities).toBe(1)
  expect(Object.values(retry.cases.watch.pool)[0].origin.fact).toBe('關說')
  expect(discover(retry)).toEqual([])
})

test('有實際給付的申報迴避進入自報，僅拒絕邀約並迴避不增列必辦',()=>{
  const s=sample(),paid=deal(s),refused=deal(s,'second')
  paid.paid=paid.id+'/paid'
  bill(s,paid.paid)
  paid.links.push(paid.paid)
  signal(s,'申報迴避',{deal:paid.id,links:paid.links})
  signal(s,'申報迴避',{deal:refused.id,id:'婉拒並迴避',links:refused.links})
  const required=discover(s).filter(o=>o.mandatory)
  expect(required).toHaveLength(1)
  expect(required[0]).toMatchObject({cause:'自報',deal:paid.id,issue:'利益衝突'})
})

test('自主回查保留原件日期和原地，重播後同時點發現，三次未中即停，仍可定向巡視',()=>{
  const pending=seek(s=>{bill(s);return !discover(s).length})
  pending.book.signals=[]
  const replay={...pending,w:{...pending.w},cases:{...pending.cases,watch:JSON.parse(JSON.stringify(pending.cases.watch))}}
  for(const t of [23,24,71,72,120]){
    pending.w.t=replay.w.t=t
    expect(discover(pending)).toEqual(discover(replay))
    expect(pending.cases.watch).toEqual(replay.cases.watch)
  }
  const late=seek(s=>{
    bill(s)
    if(discover(s).length)return false
    s.book.signals=[]
    s.w.t=24
    return !!discover(s).length
  })
  expect(late.cases.watch.stats.opportunities).toBe(2)
  expect(late.book.facts['代付醫療費'].at).toBe(0)
  expect(Object.values(late.cases.watch.pool)[0].found).toBe(24)
  const dormant=seek(s=>{
    bill(s)
    for(const t of [0,24,72,200]){
      s.w.t=t
      if(discover(s).length)return false
      s.book.signals=[]
    }
    return !!inspectOrigins(s,place,'巡視',person).length
  })
  expect(dormant.cases.watch.stats).toMatchObject({opportunities:4,found:1})
  expect(known(dormant,officer(person),'代付醫療費')).toEqual([])
})

test('定向監督限制地區及對象，同期換名再查不新增機會，也不掃描無關歷史原件',()=>{
  const s=sample()
  bill(s)
  const facts=s.book.facts
  s.book.facts=new Proxy(facts,{ownKeys(){throw Error('不應掃描歷史檔案')}})
  expect(inspectOrigins(s,place,'主動監督',other)).toEqual([])
  expect(inspectOrigins(s,away,'巡視')).toEqual([])
  expect(s.cases.watch.stats.opportunities).toBe(0)
  inspectOrigins(s,place,'巡視',person)
  expect(inspectOrigins(s,place,'主動監督',person)).toEqual([])
  expect(s.cases.watch.stats.opportunities).toBe(1)
})

test('權力干預另記施壓者。私下施壓仍待發現，機關收到後必辦，不沿用原交易當事人',()=>{
  const s=sample(),d=deal(s)
  for(const kind of ['私下施壓','干預案件'])signal(s,kind,{subject:other,links:[d.agreed!]})
  const [required]=discover(s).filter(o=>o.mandatory)
  expect(required).toEqual({subject:other,place,at:s.w.t,issue:'干預案件',cause:'關聯案件',fact:'干預案件',mandatory:true})
  const lead=Object.values(s.cases.watch.pool).find(v=>v.origin.subject===other)!
  expect(lead.origin).toMatchObject({fact:'私下施壓',issue:'干預案件',mandatory:false})
  expect(lead.origin.deal).toBeUndefined()
})

test('工程後果與責任分人。已追蹤、單純未達標不產生指控，隱患未報、任後回查仍可受查',()=>{
  const s=sample()
  s.works.push({id:0,place,topic:0,from:0,end:24,plan:1,cost:1,loan:0,author:person,chair:person,
    original:0,desk:0,manager:person,executor:other,yes:2,total:3,fault:true,progress:80,quality:50})
  signal(s,'工程未達標',{work:0,conduct:{role:'主責',omitted:false}})
  signal(s,'工程追蹤',{work:0,conduct:{role:'主責',refutes:['工程未達標']}})
  expect(discover(s)).toEqual([])
  expect(s.cases.watch.stats.opportunities).toBe(0)
  s.w.t=25
  signal(s,'隱患未報',{work:0,subject:other,conduct:{role:'承辦',noticeAt:1,omitted:true}})
  signal(s,'任後回查',{work:0,conduct:{role:'主責',noticeAt:2,omitted:true,loss:5300}})
  discover(s)
  expect(s.cases.watch.stats.opportunities).toBe(2)
  expect(Object.values(s.cases.watch.pool).every(v=>v.origin.issue==='失職'&&v.origin.work===0)).toBe(true)
  signal(s,'工程事故',{work:0,conduct:{role:'主責',omitted:false}})
  expect(discover(s)).toMatchObject([{cause:'事故',fact:'工程事故',mandatory:true,subject:person,work:0}])
})

test('工程驗收實際產生事故必辦原件，兩年後的新回查不受舊收件抑制',()=>{
  const s=structuredClone(base),v=launch(s,place,0,s.w.people[person],0)
  v.plan=story(v).weak
  v.fault=true
  v.end=s.w.t=7
  v.warned=1
  v.response='照舊'
  v.handled={at:1,person:v.manager,notice:1,omitted:true}
  advanceWorks(s)
  const fact=v.inspection!
  expect(s.book.facts[fact]).toMatchObject({subject:v.handled.person,work:v.id,kind:'工程事故'})
  casesTick(s)
  expect(Object.values(s.cases.files)[0].origins).toMatchObject([{cause:'事故',mandatory:true,fact,work:v.id}])
  const q=s.locals[place]
  q.budget=q.stability=0
  q.debt=100
  s.w.t+=48
  advanceWorks(s)
  expect(s.book.facts[fact+'-later']).toMatchObject({kind:'任後回查',links:[fact]})
  discover(s)
  expect(s.cases.watch.stats).toMatchObject({opportunities:1,mandatory:1})
  expect(Object.values(s.cases.watch.pool)[0].origin).toMatchObject({fact:fact+'-later',subject:v.handled.person,issue:'失職'})
})

test('正常存款、家庭與企業活動不推斷違規。大額親屬資助及貸款只形成來源核對',()=>{
  const s=sample(),amount=rates(s.w.t)[0],to=family(person)
  for(const kind of ['薪資','利息','創業','經營','親屬置產','購買資產','拒絕請託'])signal(s,kind)
  const transfer=(kind:string,amount:number,from:ReturnType<typeof unit>)=>{
    record(s,{kind,id:kind+amount,text:'匯入家計。',at:s.w.t,actors:[from,to],payment:{from,to,cents:amount}})
  }
  transfer('銀行借款',3*amount-1,unit('信用社'))
  transfer('親屬贈與',2*amount-1,relative(person,'手足'))
  discover(s)
  expect(s.cases.watch.stats.opportunities).toBe(0)
  transfer('銀行借款',3*amount,unit('信用社'))
  transfer('親屬贈與',2*amount,relative(person,'手足'))
  discover(s)
  expect(s.cases.watch.stats.opportunities).toBe(1)
  const sources=Object.values(s.cases.watch.pool)
  expect(sources.every(v=>v.origin.subject===person&&v.origin.issue==='來源核對'&&!v.origin.mandatory)).toBe(true)
})

function received(s:Society,id:string,months:number,d?:Deal,area=place){
  const from=firm('承包商'),to=officer(person)
  signal(s,'利益款項',{id,actors:[from,to],deal:d?.id,place:regionKey(area),
    payment:{from,to,cents:months*rates(s.w.t)[0]}})
  d?.links.push(id)
}

test('每人十二個月只用一個抽樣值，新實收只上調額度，同約跨區按授權查各地原件',()=>{
  const s=seek(g=>roll(g.w.seed,person,0,922,100000)>90000)
  const d=deal(s)
  signal(s,'職權干預',{deal:d.id})
  expect(discover(s)).toEqual([])
  const window=()=>Object.values(s.cases.watch.windows)[0]
  const initial=window().chance
  s.w.t=1
  received(s,'甲',3,d,away)
  discover(s)
  s.w.t=2
  received(s,'乙',3,d,away)
  discover(s)
  expect(window().chance).toBe(initial+4)
  s.w.t=23
  received(s,'另一約',1)
  discover(s)
  expect(window().chance).toBe(initial+7)
  expect(s.cases.watch.stats.opportunities).toBe(1)
  const visible:string[]=[]
  inspectOrigins(s,away,'巡視',person,o=>{visible.push(o.fact);return true})
  expect(visible).toEqual(['乙'])
  s.w.t=24
  received(s,'新一輪',1)
  discover(s)
  expect(s.cases.watch.latest[person]).toBe(24)
  s.w.t=74
  received(s,'隔了三年',1)
  discover(s)
  expect(s.cases.watch.recent[person]).toEqual(['另一約','新一輪','隔了三年'])
})

test('當期、一年與三年後只分配同一總額度，三年後的本件仍有明確金額',()=>{
  const hits=new Set<number>()
  for(let seed=1;seed<=512;seed++){
    const s=sample(seed)
    received(s,'專款',600)
    const rate=oversightRates(s,person,0,[s.book.facts['專款']]).find
    const draw=roll(seed,person,0,922,100000)
    const due=draw<rate*700?0:draw<rate*900?24:draw<rate*1000?72:-1
    hits.add(due)
    for(const t of [0,12,24,48,72,96]){
      s.w.t=t
      const found=discover(s)
      expect(found.length).toBe(t===due?1:0)
      if(t===72&&due===72){
        const [o]=found
        const salt=[...'專款'].reduce((a,b)=>Math.imul(a,31)+b.charCodeAt(0),924)
        expect(follow(s,o)).toBe(roll(seed,person,72,salt,10000)/100<oversightRates(s,person,72,[s.book.facts['專款']],0).follow)
      }
    }
    expect(s.cases.watch.windows).toEqual({})
    expect(s.cases.watch.stats.found).toBe(due<0?0:1)
  }
  expect(hits).toEqual(new Set([-1,0,24,72]))
})

test('只收約定時不把同約未揭露的實收送給跟進者，正式送達仍須受理離任後新給付',()=>{
  for(let seed=1;seed<=100;seed++){
    const a=sample(seed),b=sample(seed),d=deal(a),q=deal(b)
    received(a,'隱藏給付',600,d)
    const o={fact:q.agreed!,at:0,mandatory:false,subject:person,place,cause:'例行監督',issue:'利益交換',deal:q.id} as const
    expect(follow(a,o)).toBe(follow(b,o))
  }
  const s=sample(),d=deal(s)
  signal(s,'正式反映',{deal:d.id,links:[d.agreed!]})
  discover(s)
  s.w.t=100
  received(s,'離任後給付',600,d)
  discover(s)
  expect(Object.values(s.cases.watch.pool)[0].origin.fact).toBe('離任後給付')
  expect(s.cases.watch.stats).toMatchObject({opportunities:1,mandatory:1})
})

test('暫存後新線索自行判斷跟進，舊必辦不能沿用。正式登記可升格一次',()=>{
  const s=sample(),d=deal(s)
  signal(s,'正式反映',{deal:d.id})
  const [old]=discover(s),c=lodge(s,old)
  c.stage='暫存'
  s.w.t=1
  signal(s,'新材料',{deal:d.id})
  const o={...old,at:1,fact:'新材料',mandatory:false}
  lodge(s,o)
  s.w.t=2
  casesTick(s)
  expect(s.cases.watch.stats.considered).toBe(1)
  c.stage='暫存'
  const formal={...o,at:2,mandatory:true}
  expect(lodge(s,formal)).toBe(c)
  expect(c.stage).toBe('受理')
  const n=s.cases.stats.reopened
  expect(lodge(s,formal)).toBe(c)
  expect(s.cases.stats.reopened).toBe(n)
  s.w.t=3
  casesTick(s)
  expect(c.stage).toBe('初核')
  expect(s.cases.watch.stats.considered).toBe(1)
})
