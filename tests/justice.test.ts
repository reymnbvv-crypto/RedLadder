import {createHash} from 'node:crypto'
import {beforeAll,expect,test} from 'vitest'
import {defaults,difficulties,trials,type Trial,type Action} from '../packages/career/api.ts'
import {assess,collectPayment,obligation,restorePayment} from '../packages/career/adjudication.ts'
import {casesView,journal,lodge} from '../packages/career/cases.ts'
import {propose} from '../packages/career/deals.ts'
import {officer,record,unit} from '../packages/career/events.ts'
import {pending,start,step,parseAction,parseSetup} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import {hearings,justiceStep,justiceView,openHearing} from '../packages/career/justice.ts'
import {answerAppeal,releaseDue} from '../packages/career/judiciary.ts'
import type {Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {detained,mayHold,mayServe} from '../packages/career/officials/model.ts'
import {home,me,town} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'
import {trialNext} from '../packages/career/trial.ts'
import {auditStay} from '../tools/career/justice-audit.ts'

const setup=(trial:Trial)=>({...defaults,year:1991 as const,scenario:'takeover' as const,seed:323,trial})
const file=(g:Game)=>Object.values(g.cases.files).find(c=>c.trial)!
const hearing=(g:Game)=>hearings(g,file(g))[0]
const court=(g:Game)=>hearing(g).court!
function preview(trial:Trial){
  const g=start(setup(trial))
  for(let i=0;i<90;i++){
    const a=trialNext(g,pending(g))
    if(!a)return g
    step(g,parseAction(a))
  }
  throw Error('未到達'+trial)
}
function next(g:Game,span=1){
  const o=pending(g)?.options.find(v=>!v.disabled)
  step(g,o?{type:'choose',id:o.id}:{type:'advance',ticks:span})
}
function walk(g:Game,done:()=>boolean,span=1){
  for(let n=0;n<180&&!g.ended&&!done();n++)next(g,span)
  expect(done()).toBe(true)
}
function command(g:Game){
  const {file,round,revision}=justiceView(g)[0]
  return {type:'right' as const,file,round,revision}
}
let opened:string
beforeAll(()=>{opened=JSON.stringify(preview('重案申辯'))},45000)
const fresh=():Game=>JSON.parse(opened)
test('一般生涯由接洽、自報、主動繳回到法院審查普通緩刑，未指定鑑定或裁判',()=>{
  const g=start({...defaults,year:1991,scenario:'takeover',seed:323})
  step(g,{type:'choose',id:'ack'})
  const p=me(g),place=town(g),benefit=officer(p.id)
  const target=targets(g,p.id).find(t=>t.kind==='資源分配'&&t.place!==place&&t.field==='綜合')!
  // 僅指定一次外來接洽。之後依本人權限辦理，照常推進其他事務與卷內程序。
  const d=propose(g,{actor:p.id,place,target,started:'對方接洽',form:'現金',demand:'事成酬謝',cents:39300,benefit})!
  for(let n=0;n<2&&!d.paid;n++)
    step(g,{type:'deal',mode:'還價',id:d.id,version:d.revision,cents:500000,form:'現金',demand:'先付款',benefit})
  expect(d.paid).toBeDefined()
  step(g,{type:'deal',mode:'關說',id:d.id,version:d.revision})
  expect(g.book.facts[d.disposition!].kind).toBe('婉拒關說')
  const receipt=casesView(g).receipts.find(o=>o.label===g.book.facts[d.paid!].text)!
  step(g,{type:'case',mode:'自行說明',id:receipt.id})
  // 自報收據並不等同交出約定。再以本人可用的實際時段補交原約。
  for(let n=0;n<12&&(g.visits.length>=3||pending(g));n++)next(g)
  const contract=casesView(g).receipts.find(o=>o.label===g.book.facts[d.agreed!].text)!
  step(g,{type:'case',mode:'自行說明',id:contract.id})
  const paper='explain-'+p.id+'-'+d.paid
  const self=()=>Object.values(g.cases.files).find(c=>c.origins.some(x=>x.fact===paper))
  const subject=()=>{const c=self();return c?hearings(g,c)[0]:undefined}
  for(let n=0;n<60&&!subject()?.court?.judgments.length;n++){
    const dec=pending(g)
    if(dec?.title==='當事人陳述與申辯'){
      const rows=justiceView(g)[0].topics,topic=rows.findIndex(x=>x.options.some(o=>o.confirm))
      const index=rows[topic].options.findIndex(o=>o.confirm)
      step(g,{...command(g),mode:'陳述',topic,index})
      step(g,{...command(g),mode:'主動繳回'})
      step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-send'))!.id})
    }else{
      const option=dec?.options.find(o=>o.id.endsWith('-admit')||o.id.endsWith('-decline'))
      if(option)step(g,{type:'choose',id:option.id})
      else next(g)
    }
  }
  const c=self()!,q=subject()!.court!
  expect(c.trial).toBeUndefined()
  expect(c.reports?.length??0).toBe(0)
  expect(q.judgments[0]).toMatchObject({kind:'有期徒刑',months:12,probationMonths:18})
  expect(g.book.facts[q.suspensionReview!].kind).toBe('緩刑審查')
  const source=q.judgments[0].source
  expect(g.book.facts[source].links).toContain(q.suspensionReview!)
  expect(c.entries.filter(e=>e.kind==='一審判決'&&e.source&&g.book.facts[e.source].links?.includes(source))).toHaveLength(1)
},45000)
test('特別劇本不混入正常起局，鑑定、他人爭點、期限與刑度不可由指令偽造',()=>{
  expect(()=>parseSetup({...defaults,trial:'死刑覆核'})).toThrow()
  const g=fresh(),h=hearing(g),c=file(g),a=command(g)
  expect(()=>parseAction({...a,mode:'提出救濟',reject:true})).toThrow()
  expect(()=>step(g,{...a,mode:'陳述',topic:999,index:0})).toThrow()
  expect(()=>step(g,{...a,mode:'陳述',topic:0,index:0,round:2})).toThrow()
  expect(()=>assess(g,c,h.person,c.origins[0].fact,'來源非核實原件',{extreme:true})).toThrow()
  expect(()=>assess(g,c,h.person+1,c.trial!.paid,'錯人',{excluded:true})).toThrow()
  const view=justiceView(g)
  expect(view[0].file).toBe(casesView(g).files[0].id)
  expect(JSON.stringify([pending(g),view])).not.toContain(c.id)
  expect(()=>step(g,{...a,file:c.id,mode:'陳述',topic:0,index:0})).toThrow()
  journal(g,c,'僅內部流轉','不送達的第三方線索')
  expect(justiceView(g)).toEqual(view)
  expect(JSON.stringify(casesView(g))).not.toContain('不送達的第三方線索')
  expect(h.submissions).toHaveLength(0)
})
test('逐項申辯與迴避獨立留痕，送出後不得續改。自願繳回採個人帳一次結算',()=>{
  const g=fresh(),f=home(g),h=hearing(g),effort=[g.energy,g.visits.length]
  const a:Action={...command(g),mode:'陳述',topic:0,index:0}
  step(g,a)
  expect(h.submissions[0].ground).toBe('申請迴避')
  expect(()=>step(g,a)).toThrow()
  step(g,{...command(g),mode:'陳述',topic:1,index:0})
  expect(h.submissions[1]).toMatchObject({ground:'不知情',accepted:false})
  const cash=f.cash,own=f.arrangement!.own
  step(g,{...command(g),mode:'主動繳回'})
  expect([f.cash,f.arrangement!.own]).toEqual([cash,own-1200000])
  expect([g.energy,g.visits.length]).toEqual(effort)
  expect(()=>step(g,{...command(g),mode:'主動繳回'})).toThrow()
  next(g)
  expect(justiceView(g)[0].topics).toEqual([])
  expect(casesView(g).files[0].options).toEqual([])
  walk(g,()=>!!h.effect)
  const receipt=g.cases.treasury.charges[h.keys[0]]
  expect(receipt).toMatchObject({taken:1200000,charged:1200000})
  expect(receipt.items).toHaveLength(1)
  expect(h.confession).toBeUndefined()
})
test('首次處分與救濟結果分開送達，逐線列出上次答覆和下一級機關',()=>{
  const g=fresh(),c=file(g),h=hearing(g)
  walk(g,()=>!!h.effect)
  const first=pending(g)!
  expect(first.title).toBe('收到處理決定')
  expect(first.facts.some(f=>f.label==='前次救濟')).toBe(false)
  expect(first.options[0].title).toBe('提出所有可用救濟')
  const source=h.effect!.decision.source
  next(g)
  g.w.t++;justiceStep(g,c)
  const follow=pending(g)!
  expect(follow.title).toBe('救濟結果已送達')
  expect(follow.body).toContain('可提出黨紀再申訴、行政複核')
  expect(follow.facts.filter(f=>f.label==='前次救濟').map(f=>f.value)).toEqual([
    expect.stringMatching(/^黨紀申訴 .*維持/),expect.stringMatching(/^行政申訴 .*維持/)])
  expect(follow.facts.map(f=>f.value)).toEqual(expect.arrayContaining([
    expect.stringContaining('黨紀 · 再申訴 · 上級黨組織'),expect.stringContaining('行政 · 複核 · 上級行政監察機關')]))
  expect(follow.options[0].title).toBe('提出所有後續救濟')
  expect(h.effect!.decision.source).toBe(source)
  expect(h.history).toHaveLength(0)
  const one=justiceView(g)[0].remedies.find(r=>r.canApply)!
  step(g,{...command(g),mode:'不申請',index:one.number})
  expect(pending(g)!.body).not.toContain('黨紀再申訴')
  expect(pending(g)!.facts.filter(f=>f.label==='前次救濟').map(f=>f.value)).toEqual([expect.stringMatching(/^行政申訴 /)])
})
test('多線救濟有各自時限，單獨提出與明示放棄分開，新增排除鑑定時追繳返還',()=>{
  const g=fresh(),c=file(g),h=hearing(g)
  walk(g,()=>!!h.effect)
  const first=justiceView(g)[0].remedies
  expect(first.length).toBeGreaterThan(1)
  const a=command(g)
  step(g,{...a,mode:'提出救濟',index:first[0].number})
  expect(h.applications[0].asked).toEqual(firstDay(g.w.t))
  expect(()=>step(g,{...a,mode:'不申請',index:first[1].number})).toThrow()
  step(g,{...command(g),mode:'不申請',index:first[1].number})
  expect(h.applications[1].declined).toBeDefined()
  const key=h.keys[0]
  assess(g,c,me(g).id,c.trial!.paid,'原鑑定辨識錯誤，排除本爭點。',{excluded:true},c.trial!.original)
  walk(g,()=>c.stage==='結案')
  expect(h.applications[0].result).toContain('更正')
  expect(h.history[0].corrected).toBeDefined()
  expect(h.effect!.decision.conclusion).toBe('澄清')
  expect(g.cases.treasury.charges[key]).toMatchObject({taken:0,active:false})
  expect(court(g).judgments[0].kind).toBe('不起訴')
  expect(g.book.calendar.filter(t=>t.personal===officer(me(g).id))).toEqual([])
})

test.each([17500,1200000])('退補重開仍核對供述原件與主動繳回 %i 分，澄清後只退一次',amount=>{
  const g=fresh(),c=file(g),p=me(g),h=hearing(g),account=home(g).arrangement!
  account.own=amount
  const rows=justiceView(g)[0].topics
  const topic=rows.findIndex(d=>d.options.some(o=>o.confirm)),index=rows[topic].options.findIndex(o=>o.confirm)
  step(g,{...command(g),mode:'陳述',topic,index})
  step(g,{...command(g),mode:'主動繳回'})
  const key=h.keys[0],ledger=g.cases.treasury.charges[key]
  expect(ledger.taken).toBe(amount)
  next(g)
  const before=JSON.stringify(h)
  g.w.t++
  openHearing(g,c)
  const review=hearing(g)
  expect(review.round).toBe(2)
  expect(review.keys).toEqual([key])
  expect(review.restitution).toBe(h.restitution)
  expect(review.confession).toBe(h.confession)
  expect(JSON.stringify(h)).toBe(before)
  expect(justiceView(g)[0].replies.some(r=>r.kind==='承認')).toBe(true)
  next(g)
  assess(g,c,p.id,c.trial!.paid,'排除本人責任。',{excluded:true},c.trial!.original)
  for(let i=0;i<7&&!review.effect;i++){g.w.t++;justiceStep(g,c)}
  expect(review.effect?.decision.conclusion).toBe('澄清')
  expect(ledger).toMatchObject({taken:0,active:false})
  expect(account.own).toBe(amount)
  expect(ledger.items.map(k=>g.book.facts[k].kind)).toEqual(['主動繳回','退還追繳'])
  restorePayment(g,ledger)
  expect(account.own).toBe(amount)
})

test.each(['自首','全額退還','澄清'] as const)('處分後收到新證據 %s，重核責任、減輕、款項及後續救濟',why=>{
  const g=fresh(),c=file(g),p=me(g),h=hearing(g),paid=c.trial!.paid
  walk(g,()=>!!h.effect)
  const key=h.keys[0],debit=g.cases.treasury.charges[key]
  expect(h.effect!.decision.administration).toBe('降級')
  next(g)
  if(why==='全額退還'){
    // 補入先前尚未入卷、同一筆收款當時即退還的證明，並非再付一次。
    const f=g.book.facts[paid],a=f.payment!,d=g.deals.rows.find(x=>x.id===f.deal)!,id='原始退還收據'
    record(g,{id,kind:'退還款項',at:f.at,deal:d.id,subject:p.id,actors:[a.to,a.from],links:[paid],
      text:'原付款人確認已收回。',payment:{from:a.to,to:a.from,cents:a.cents}},[a.to,a.from])
    d.links.push(id)
    d.refunded=id
  }else assess(g,c,p.id,paid,'補充核實。',why==='澄清'?{excluded:true}:{surrender:true},c.trial!.original)
  g.w.t++;justiceStep(g,c)
  expect(h.effect!.decision.administration).toBe(why==='澄清'?'無':'記大過')
  expect(h.effect!.decision.recovery).toBe(why==='自首'?1200000:0)
  expect(debit.taken).toBe(why==='自首'?1200000:0)
  expect(h.history).toHaveLength(1)
  expect(h.applications.some(a=>a.result?.includes('更正'))).toBe(true)
  if(why==='澄清'){
    expect(justiceView(g)[0].remedies.some(r=>r.canApply)).toBe(false)
    expect(g.book.calendar.some(t=>t.subject===h.id)).toBe(false)
  }else{
    const follow=pending(g)!
    expect(follow.title).toBe('救濟結果已送達')
    expect(follow.body).toMatch(/更正後的處理.*行政處分 記大過/)
    expect(follow.facts.find(f=>f.label==='更正前決定')?.value).toContain('行政處分 降級')
    expect(follow.facts.filter(f=>f.label==='前次救濟').map(f=>f.value)).toEqual([
      expect.stringMatching(/^黨紀申訴 .*更正/),expect.stringMatching(/^行政申訴 .*維持更正後的處理/)])
    // 僅存本次更正的送達件，不能藉此讀出未送達的原處分。
    const prior=h.history.at(-1)!.decision.source,heard=g.book.heard[officer(p.id)]!
    delete heard[prior]
    for(const e of c.entries)if(e.source&&e.kind==='處理決定'&&g.book.facts[e.source].links?.includes(prior))delete heard[e.source]
    expect(pending(g)!.facts.some(f=>f.label==='更正前決定')).toBe(false)
  }
})

test('已核准死刑停止執行，無平行救濟仍依重新裁判更正處分與款項',()=>{
  const g=fresh(),c=file(g),p=me(g),h=hearing(g),paid=c.trial!.paid
  const original=assess(g,c,p.id,paid,'停止執行待查。',{majorLoss:true,extreme:true,immediateNecessary:true,remorse:true,stop:true},c.trial!.original)
  walk(g,()=>h.court?.stage==='停止執行')
  const q=court(g),first=q.finalDay,key=h.keys[0]
  expect(detained(p,g.w.t)).toBe(true)
  while(pending(g)?.options.some(o=>o.id.endsWith('-challenge')))step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-decline'))!.id})
  assess(g,c,p.id,paid,'新證據排除原受查人。',{excluded:true},original.source)
  walk(g,()=>c.stage==='結案')
  expect(q.judgments.at(-1)?.kind).toBe('無罪')
  expect(h.judicialDecision).toBe(q.finalDay)
  expect(q.finalDay).toBeGreaterThan(first!)
  expect(h.effect?.decision).toMatchObject({party:'無',administration:'無',conclusion:'澄清',recovery:0})
  expect(g.cases.treasury.charges[key]).toMatchObject({taken:0,active:false})
  expect(detained(p,g.w.t)).toBe(false)
})
test('上訴期可無職申辯。上訴後調取反證，改判無罪，原判與更正均可回顧',()=>{
  const g=fresh(),c=file(g),h=hearing(g),p=me(g)
  walk(g,()=>h.court?.stage==='上訴期')
  const q=court(g)
  expect(q.deadline).toBe(firstDay(g.w.t)+10)
  expect(g.book.calendar.find(t=>t.kind==='上訴')?.day).toBe(q.deadline)
  expect(()=>step(g,{type:'advance',ticks:120})).toThrow()
  next(g)
  expect(q.stage).toBe('二審')
  expect(()=>answerAppeal(g,c,h,'服判')).toThrow()
  assess(g,c,p.id,c.trial!.paid,'覆查身分資料後排除本人責任。',{excluded:true},c.trial!.original)
  const receipt=h.keys[0]
  walk(g,()=>c.stage==='結案')
  expect(justiceView(g)[0].rulings.map(r=>r.kind)).toEqual([expect.stringMatching(/^死刑/),'無罪'])
  expect(g.cases.treasury.charges[receipt].taken).toBe(0)
  expect(p.death).toBeUndefined()
  expect(p.custody).toBeUndefined()
})
test('刑事證據不足改判無罪，僅憑刑罰加重的處分須撤改，原件獨立成立的違紀與款項另予說明',()=>{
  const g=fresh(),c=file(g),p=me(g),h=hearing(g),paid=c.trial!.paid
  const original=assess(g,c,p.id,paid,'執行前發現疑點。',{majorLoss:true,extreme:true,immediateNecessary:true,stop:true},c.trial!.original)
  walk(g,()=>h.court?.stage==='停止執行')
  expect(h.effect?.decision.administration).toBe('撤職')
  while(pending(g)?.options.some(o=>o.id.endsWith('-challenge')))step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-decline'))!.id})
  const charge=g.cases.treasury.charges[h.keys[0]],before=charge.items.slice()
  assess(g,c,p.id,paid,'刑事認定仍有合理疑問，收據及簽辦經核無誤。',{doubt:true},original.source)
  walk(g,()=>c.stage==='結案')
  expect(court(g).judgments.at(-1)?.kind).toBe('無罪')
  expect(h.effect?.decision.administration).toBe('降級')
  expect(h.effect?.decision.recovery).toBe(1200000)
  expect(charge.items).toEqual(before)
  expect(casesView(g).files[0].log.some(e=>e.kind==='獨立處理依據'&&e.text.includes('利益交換'))).toBe(true)
  expect(detained(p,g.w.t)).toBe(false)
})
test('補充偵查有次數限制，證據疑義沒有排除即不起訴',()=>{
  const g=fresh(),c=file(g),h=hearing(g)
  assess(g,c,h.person,c.trial!.paid,'原件來源仍待查明。',{doubt:true},c.trial!.original)
  walk(g,()=>c.stage==='結案')
  expect(court(g).supplements).toBeLessThanOrEqual(2)
  expect(court(g).judgments.map(r=>r.kind)).toEqual(['不起訴'])
})
test('判決後沒收僅及本人帳，罰金不足保留欠額，更正後按實收返還',()=>{
  const g=fresh(),f=home(g),p=me(g),cash=f.cash,own=f.arrangement!.own
  const charge=obligation(g,p.id,file(g).trial!.paid,own+50,'罰金')
  expect(collectPayment(g,charge)).toBe(own)
  expect(collectPayment(g,charge)).toBe(0)
  restorePayment(g,charge)
  restorePayment(g,charge)
  expect(charge.items).toHaveLength(2)
  expect([f.cash,f.arrangement!.own]).toEqual([cash,own])
})
test.each(trials.slice(1))('可直接重播的同案入口 %s，真實指令經過處分、司法與職務交接',trial=>{
  const g=preview(trial),p=me(g),q=court(g),c=file(g)
  expect(g.book.facts[c.trial!.paid].payment?.cents).toBe(1200000)
  expect(p.death).toBeUndefined()
  const stamp=g.book.facts[c.trial!.paid].office
  if(trial==='死緩'){
    walk(g,()=>q.stage==='死緩考驗')
    expect(p.seat).toBeNull()
    expect(q.probationEnd).toBeGreaterThan(q.pronounced!+720)
    expect(p.custody?.kind).toBe('死緩')
  }
  walk(g,()=>c.stage==='結案')
  expect(g.book.facts[c.trial!.paid].office).toEqual(stamp)
  expect(p.seat).toBeNull()
  expect(mayHold(p,g.w.t)||mayServe(p,g.w.t)).toBe(false)
  if(trial==='死刑覆核'){
    expect(q.approvedBy).toBe('最高人民法院')
    expect(q.executed).toBe(q.order!+1)
    expect(p.death?.cause).toBe('司法執行')
    expect(g.book.facts[p.death!.source].day).toBe(q.executed)
    expect(death(g,p.id,'其他原因',q.judgments[0].source)).toBe(false)
    expect(()=>step(g,{type:'plan',focus:'休養調整',schedule:[]})).toThrow()
    return
  }
  expect(q.executed).toBeUndefined()
  expect(p.death).toBeUndefined()
  if(trial==='服刑'||trial==='上訴改判'){
    expect(q.judgments[0].kind).toBe(trial==='服刑'?'有期徒刑':'死刑')
    expect(q.judgments.at(-1)!.kind).toBe('有期徒刑')
    expect(p.custody!.until).toBe(p.custody!.from+2*q.judgments.at(-1)!.months)
    g.w.t=p.custody!.until!
    releaseDue(g);releaseDue(g)
    expect(casesView(g).files.flatMap(f=>f.log).filter(e=>e.kind==='刑滿釋放')).toHaveLength(1)
  }else{
    if(trial==='不予核准')expect(c.entries.some(e=>e.kind==='不核准')).toBe(true)
    if(trial==='停止執行')expect(q.stopped).toBeDefined()
    if(trial==='死緩')expect(q.judgments.at(-1)!.day).toBeGreaterThanOrEqual(q.probationEnd!)
    expect(q.judgments.at(-1)!.kind).toBe('無期徒刑')
    expect(p.custody!.until).toBeUndefined()
  }
},20000)
test('判決送達後存讀，選擇同樣的上訴或服判，比對追繳、處分、裁判及下一個提示',()=>{
  const g=preview('上訴改判'),fast:Game=JSON.parse(JSON.stringify(g)),accept:Game=JSON.parse(JSON.stringify(g))
  const a=pending(accept)!.options.find(o=>o.id.endsWith('-accept'))!
  step(accept,{type:'choose',id:a.id})
  walk(accept,()=>file(accept).stage==='結案')
  expect(me(accept).death?.cause).toBe('司法執行')
  const stop=g.w.t+4
  for(const copy of [g,fast]){
    for(let n=0;n<50&&copy.w.t<stop;n++)next(copy,copy===g?1:stop-copy.w.t)
    expect(copy.w.t).toBe(stop)
  }
  const digest=(v:Game)=>createHash('sha256').update(JSON.stringify([v.cases,v.book,pending(v),home(v)])).digest('hex')
  expect(digest(g)).toBe(digest(fast))
  expect(court(g).judgments.map(j=>j.kind)).toEqual(['死刑','有期徒刑'])
  expect(hearing(g).rows[0].liability).toBe('利益交換')
},20000)

test('固定同一卷證、職權與選擇，更換四檔難度不影響處分、上訴、覆核與死亡日期',()=>{
  const results=difficulties.map(difficulty=>{
    const g=fresh()
    g.w.difficulty=g.start.difficulty=difficulty
    walk(g,()=>file(g).stage==='結案')
    const h=hearing(g)
    return JSON.stringify([h.effect?.decision,h.court,me(g).death])
  })
  expect(new Set(results).size).toBe(1)
},20000)
test.each([true,false])('由非試玩專項核實連接簽辦與真實事故，僅限本人知情在先 %s',earlier=>{
  const g=start(setup('服刑')),c=file(g),subject=me(g).id,d=g.deals.rows.find(d=>d.paid===c.trial!.paid)!
  delete c.trial
  step(g,{type:'advance',ticks:1})
  const fact='impact-hydraulic',at=g.w.t,work=d.target.work!,actors=[officer(subject),unit('工程查驗')]
  record(g,{id:fact,kind:'工程事故',subject,work,at,actors,text:'照舊施工，發生跨區損失。',
    issue:'失職',conduct:{grave:true,omitted:true,harm:'特別重大',role:'主責',impact:'跨地區',noticeAt:earlier?at-2:at},
    links:[d.disposition!]},[actors[1]])
  expect(lodge(g,{subject,place:d.target.place,work,at,issue:'失職',cause:'事故',fact,mandatory:true})).toBe(c)
  for(let i=0;i<40&&c.stage!=='申辯';i++)next(g)
  expect(c.stage).toBe('申辯')
  expect(c.reports?.length??0).toBe(earlier?1:0)
  if(!earlier)return
  expect(c.reports![0]).toMatchObject({subject,about:d.paid,assessment:{extreme:true,immediateNecessary:false}})
  // 除工程事故原件以外均沿一般程序。不指定悔改鑑定、不直接指定刑種或覆核結果。
  const h=hearings(g,c)[0]
  walk(g,()=>h.court?.stage==='死緩考驗')
  const q=h.court!
  const expired=q.next
  walk(g,()=>q.stage==='待核',6)
  expect(g.w.t).toBe(expired)
  expect(auditStay(g,h,'事故')).toMatchObject({stage:'執行待核',ownHold:true,otherHold:false})
  expect(q.progress).toContain('教育')
  expect(pending(g)?.title).toContain('執行待核')
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-await'))!.id})
  walk(g,()=>q.stage==='終結')
  expect(q.executed).toBeUndefined()
  expect(q.judgments.at(-1)?.kind).toBe('無期徒刑')
  expect(q.education&&g.book.facts[q.education].kind).toBe('期滿教育複查')
  expect(detained(me(g),g.w.t)).toBe(true)
  expect(g.book.facts[q.education!].day).toBeGreaterThanOrEqual(q.probationEnd!)
},25000)

test('核准死緩後缺悔改證據，待核保留原判、另案、申請權和續核日期。新報後依法轉刑',()=>{
  const g=fresh(),c=file(g),p=me(g),h=hearing(g),paid=c.trial!.paid
  const report=assess(g,c,p.id,paid,'無悔改認定。',{extreme:true,majorLoss:true,remorse:false},c.trial!.original)
  walk(g,()=>h.court?.stage==='死緩考驗')
  const q=court(g),approved=q.finalDay
  expect(q.judgments.at(-1)?.kind).toBe('死緩')
  p.additionalCustody=[{source:'另案',kind:'服刑',from:g.w.t,until:q.next+4}]
  g.w.t=q.next;justiceStep(g,c)
  expect(q.stage).toBe('待核')
  expect(c.stage).toBe('司法')
  expect(q.finalDay).toBe(approved)
  expect(p.custody).toMatchObject({kind:'死緩',source:h.id})
  expect(p.custody?.until).toBeUndefined()
  expect(q.next).toBe(g.w.t+1)
  expect(h.closed).toBeUndefined()
  expect(auditStay(g,h,'雙案')).toMatchObject({ownHold:true,otherHold:true})
  p.custody!.until=g.w.t
  expect(()=>auditStay(g,h,'雙案')).toThrow(/本輪拘束/)
  delete p.custody!.until
  const deceased:Game=JSON.parse(JSON.stringify(g))
  death(deceased,p.id,'病故',q.approvalSource!)
  expect(auditStay(deceased,hearing(deceased),'病故')).toMatchObject({ownHold:false,otherHold:false})
  expect(pending(g)?.title).toContain('執行待核')
  const ask=pending(g)!.options.find(o=>o.title.includes('申請'))!
  step(g,{type:'choose',id:ask.id})
  expect(()=>step(g,{type:'choose',id:ask.id})).toThrow()
  expect(p.additionalCustody?.[0].source).toBe('另案')
  assess(g,c,p.id,paid,'已核實執行期間確有悔改。',{extreme:true,majorLoss:true,remorse:true},report.source)
  const saved:Game=JSON.parse(JSON.stringify(g))
  for(const copy of [g,saved]){
    copy.w.t++
    justiceStep(copy,file(copy))
    expect(court(copy).judgments.at(-1)?.kind).toBe('無期徒刑')
    expect(court(copy).executed).toBeUndefined()
    expect(detained(me(copy),copy.w.t)).toBe(true)
    expect(me(copy).additionalCustody?.[0].source).toBe('另案')
  }
  expect(court(saved)).toEqual(q)
})

test('舊制抗拒改造與另案犯罪的日期各自核實，不能用另案日期或缺少核准的鑑定改判死刑',()=>{
  const g=fresh(),h=hearing(g),c=file(g),p=me(g),paid=c.trial!.paid
  const first=assess(g,c,p.id,paid,'核對判決。',{extreme:true,majorLoss:true},c.trial!.original)
  walk(g,()=>h.court?.stage==='死緩考驗')
  const q=court(g),breach=q.finalDay!+1
  g.w.t=q.next
  const missing=assess(g,c,p.id,paid,'另案行為日，抗拒日期未核。',{resisted:true,faultDay:breach,egregious:true},first.source)
  justiceStep(g,c)
  expect(q.stage).toBe('待核')
  expect(q.progress).toContain('抗拒改造')
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  const checked=assess(g,c,p.id,paid,'抗拒日期單獨核實。',{resisted:true,resistanceDay:breach,egregious:true},missing.source)
  g.w.t=q.next
  justiceStep(g,c)
  expect(q.stage).toBe('待核')
  expect(q.progress).toContain('最高人民法院')
  expect(q.executionReview?.attempt).toBe(2)
  expect(q.order).toBeUndefined()
  expect(q.executed).toBeUndefined()
  expect(p.death).toBeUndefined()
  assess(g,c,p.id,paid,'撤銷不實抗拒記載，確認悔改。',{remorse:true},checked.source)
  g.w.t=q.next
  justiceStep(g,c)
  expect(q.judgments.at(-1)?.kind).toBe('無期徒刑')
  expect(q.executionReview).toBeUndefined()
})

test('前案無期不因後案有期而覆寫。分別到期及死亡均只變更適用的拘束',()=>{
  const g=preview('服刑'),p=me(g),c=file(g),h=hearing(g)
  const previous={kind:'服刑' as const,from:g.w.t-2,source:'另案已生效無期'}
  p.custody=previous
  walk(g,()=>c.stage==='結案')
  expect(p.custody).toEqual(previous)
  expect(p.additionalCustody).toMatchObject([{kind:'服刑',source:h.id}])
  expect(c.entries.some(e=>e.kind==='併執行待核')).toBe(true)
  const release=p.additionalCustody![0].until!
  expect(release).toBeGreaterThan(g.w.t)
  const other:Game=JSON.parse(JSON.stringify(g))
  const alt=me(other),at=other.w.t
  death(other,alt.id,'病故',court(other).judgments[0].source)
  expect(alt.custody!.until).toBe(at)
  expect(alt.additionalCustody![0].until).toBe(at)
  expect(detained(alt,at)).toBe(false)
  g.w.t=release
  releaseDue(g)
  releaseDue(g)
  const log=casesView(g).files[0].log
  expect(log.filter(e=>e.kind==='本案刑期屆滿')).toHaveLength(1)
  expect(log.some(e=>e.kind==='刑滿釋放')).toBe(false)
  expect(detained(p,release)).toBe(true)
  expect(()=>step(g,{type:'plan',focus:'主持工作',schedule:[]})).toThrow()
},30000)

test('僅存另案拘束欄，後案收監不得漏掉原判，後案單獨期滿也不誤放',()=>{
  const g=preview('服刑'),p=me(g),c=file(g),h=hearing(g)
  const before={kind:'服刑' as const,from:g.w.t-2,source:'先案裁判'}
  delete p.custody
  p.additionalCustody=[before]
  walk(g,()=>c.stage==='結案')
  expect(p.custody).toEqual(before)
  const current=p.additionalCustody!.find(v=>v.source===h.id)!
  g.w.t=current.until!
  releaseDue(g)
  expect(detained(p,g.w.t)).toBe(true)
  expect(c.entries.some(v=>v.kind==='刑滿釋放')).toBe(false)
  expect(c.entries.some(v=>v.kind==='本案刑期屆滿')).toBe(true)
},30000)
test('僅存本案附列拘束，實際期滿當期通知刑滿釋放且只辦一次',()=>{
  const g=preview('服刑'),p=me(g),c=file(g)
  walk(g,()=>c.stage==='結案')
  const item=p.custody!
  delete p.custody
  p.additionalCustody=[item]
  g.w.t=item.until!
  releaseDue(g);releaseDue(g)
  expect(detained(p,g.w.t)).toBe(false)
  expect(casesView(g).files[0].log.filter(e=>e.kind==='刑滿釋放')).toHaveLength(1)
},30000)

test('本案已核羈押可折抵完整刑期時，當期辦理釋放且不漏發或重發通知',()=>{
  const g=preview('服刑'),p=me(g),c=file(g),h=hearing(g),q=court(g)
  q.custody=g.w.t-q.judgments.at(-1)!.months*2
  answerAppeal(g,c,h,'服判')
  walk(g,()=>c.stage==='結案')
  expect(detained(p,g.w.t)).toBe(false)
  releaseDue(g)
  const log=casesView(g).files[0].log
  expect(log.filter(e=>e.kind==='刑滿釋放')).toHaveLength(1)
  expect(log.some(e=>e.text.includes('已無餘刑'))).toBe(true)
},30000)
