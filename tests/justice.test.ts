import {createHash} from 'node:crypto'
import {beforeAll,expect,test} from 'vitest'
import {defaults,difficulties,trials,type Trial,type Action} from '../packages/career/api.ts'
import {assess,collectPayment,obligation,restorePayment} from '../packages/career/adjudication.ts'
import {casesView,journal,lodge} from '../packages/career/cases.ts'
import {officer,record,unit} from '../packages/career/events.ts'
import {pending,start,step,parseAction,parseSetup} from '../packages/career/game.ts'
import {hearings,justiceView} from '../packages/career/justice.ts'
import {answerAppeal,releaseDue} from '../packages/career/judiciary.ts'
import type {Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {detained,mayHold,mayServe} from '../packages/career/officials/model.ts'
import {home,me} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'
import {trialNext} from '../packages/career/trial.ts'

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

test('固定同一卷證、職權與選擇，更換三檔難度不影響處分、上訴、覆核與死亡日期',()=>{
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
  if(earlier)expect(c.reports![0]).toMatchObject({subject,about:d.paid,assessment:{extreme:true,immediateNecessary:false}})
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
