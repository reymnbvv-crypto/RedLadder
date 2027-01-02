import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {assess} from '../packages/career/adjudication.ts'
import {caseAction,lodge,newCases} from '../packages/career/cases.ts'
import {newDeals} from '../packages/career/deals.ts'
import {disputes} from '../packages/career/defense.ts'
import {beforeAdvance,newBook,officer,record,tenure,unit} from '../packages/career/events.ts'
import {investigate} from '../packages/career/evidence.ts'
import {contractor,newFinance,transfer} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {advanceCourt,answerAppeal,answerComplaint,courtDefense} from '../packages/career/judiciary.ts'
import {hearings,justiceStep,justiceView,openHearing} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me,town} from '../packages/career/society.ts'
import {civilDay,firstDay,periodOf} from '../packages/career/time.ts'
import {auditStay} from '../tools/career/justice-audit.ts'

// 僅取職務及分帳底本，不推演長年世界。每案分開收件、調取原件、申辯及審查起訴。
let base:Game
beforeAll(()=>{base=start({...defaults,year:1979,party:false})},25000)
function file(date:string,option:{partial?:boolean;refuse?:boolean;exclude?:boolean;success?:boolean;admitOther?:boolean;whole?:boolean;
  selfReport?:boolean;cents?:number}={}){
  const at=periodOf(civilDay(date)),p=structuredClone(me(base)),subject=p.id
  p.birth=at-32*24;p.retire=at+28*24
  const g:Game={...base,book:newBook(),cases:newCases(),deals:newDeals(),finance:newFinance(),log:[],
    w:{...base.w,t:at,people:base.w.people.slice()},families:base.families.slice()}
  if(option.whole)g.w=structuredClone(g.w)
  g.w.people[subject]=p
  g.families[subject]=structuredClone(home(base))
  const place=town(g),other=g.w.people.find(x=>x.id!==subject&&x.seat!==null&&tenure(g.w,x))!
  const deal='gift',mine=officer(subject),actors=[mine,officer(other.id)],payer=contractor(g)
  const cents=option.cents??(date<'1997-10-01'?250000:date<'2015-11-01'?600000:3500000)
  payer.cash=cents
  home(g).arrangement!.own=0
  expect(transfer(g,{id:'paid',from:payer.id,to:mine,benefit:mine,subject,deal,cents,kind:'利益款項',text:'交付財物。'})).toBe(true)
  record(g,{id:'promise',kind:'達成約定',actors:[mine,payer.id],subject,at,deal,text:'答應關說。'},[mine,payer.id])
  record(g,{id:'contact',kind:'關說',actors,subject,at,deal,office:tenure(g.w,p),
    conduct:{mediation:'職務工作聯繫'},text:'核實雙方有職務工作聯繫，利用該關係出面關說。',links:['promise','paid']},actors)
  record(g,{id:'reply',kind:'婉拒關說',actors,subject:other.id,at,deal,office:tenure(g.w,other),text:'拒絕干預。',links:['contact']},actors)
  record(g,{id:'result',kind:'資源分配結果',actors,subject,at,deal,text:'已核對分配結果。',links:['reply']},actors)
  g.deals.rows.push({id:deal,at,until:at+1,actor:subject,partner:payer.id,benefit:mine,stage:'結清',
    target:{kind:'資源分配',place,label:'設備'},started:'對方接洽',form:'現金',cents,demand:'先付款',
    links:['paid','promise','contact','reply','result'],paid:'paid',agreed:'promise',outcome:'result',
    success:!!option.success,revision:1,talks:1,next:at+1})
  if(option.selfReport)caseAction(g,{type:'case',mode:'自行說明',id:'paper-1'})
  // 司法試驗從已移交的收據、約定、關說、答覆與辦理結果開始，逐件經各自的查證程序。
  const c=lodge(g,{at,subject,place,deal,cause:option.selfReport?'自報':'舉報',issue:'利益交換',mandatory:true,
    fact:option.selfReport?'explain-'+subject+'-paid':'paid',extra:['promise','contact','reply','result']})
  c.stage='初核'
  for(const channel of ['查帳','談話','職權','現場','反證'] as const)investigate(g,c,channel)
  openHearing(g,c)
  const h=hearings(g,c)[0]
  expect(h.rows[0]).toMatchObject({liability:'利益交換',outcome:!!option.success,proceeds:cents})
  const right=()=>{
    const {file,round,revision}=justiceView(g)[0]
    return {type:'right' as const,file,round,revision}
  }
  const fact=option.admitOther?'promise':'paid'
  const picks=disputes(g,c,subject).flatMap((d,topic)=>d.options.filter(o=>o.reply.ground!=='無異議')
    .map(({reply},index)=>({reply,index,topic})))
  const {topic,index}=picks.find(({reply:r})=>r.ground==='承認'&&r.source&&g.book.files[c.id].pieces[r.source].fact===fact)!
  step(g,{...right(),mode:'陳述',topic,index})
  if(option.partial)home(g).arrangement!.own=cents-1
  step(g,{...right(),mode:'主動繳回'})
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-send'))!.id})
  if(option.refuse||option.exclude||date>='2016-04-18')assess(g,c,subject,'paid','核實原收據及個人責任。',
    {noProsecution:option.refuse?false:undefined,excluded:option.exclude,reducedHarm:true})
  if(option.whole){
    for(let i=0;i<8&&!h.court?.complaint;i++){
      if(h.applications.some(x=>x.asked===undefined&&x.declined===undefined)){
        const o=pending(g)!.options.find(x=>x.id.endsWith('-decline'))!
        step(g,{type:'choose',id:o.id})
      }
      g.w.t++
      justiceStep(g,c)
    }
  }else{
    c.stage='司法'
    h.court={stage:'審查起訴',transfer:firstDay(at),next:at,judgments:[],supplements:0}
    p.custody={source:h.id,from:at,kind:'在押'}
    advanceCourt(g,c,h)
  }
  return {g,c,h,p,q:h.court!,day:firstDay(g.w.t)}
}
test('免予起訴送達後解除本案羈押。須由本人選擇，七日內提出才進入檢察復查',()=>{
  const {g,c,h,p,q,day}=file('1991-05-16')
  expect(q.complaint).toMatchObject({kind:'免予起訴',served:day,deadline:day+7})
  expect(p.custody?.until).toBe(g.w.t)
  expect(beforeAdvance(g,p.id)).toMatchObject({kind:'不起訴申訴',day:day+7})
  const decision=pending(g)!
  expect(JSON.stringify(decision)).not.toContain(c.id)
  expect(()=>step(g,{type:'advance',ticks:24})).toThrow()
  const id=decision.options.find(o=>o.id.endsWith('-complain'))!.id
  expect(()=>step(g,{type:'choose',id:'right-'+c.id+'-r1-complain'})).toThrow()
  step(g,{type:'choose',id})
  expect(beforeAdvance(g,p.id)).toBeUndefined()
  expect(()=>answerComplaint(g,c,h,'提出申訴')).toThrow()
  g.w.t++;advanceCourt(g,c,h)
  expect(q.complaint).toMatchObject({answer:'提出申訴',result:'維持'})
  expect(q.stage).toBe('終結')
  expect(q.appeal).toBeUndefined()
})
test('酌定不起訴經申訴復查排除本人責任，兩份決定均留存',()=>{
  const {g,c,h,q}=file('1999-05-01')
  expect(q.complaint?.kind).toBe('酌定不起訴')
  expect(justiceView(g)[0].topics.length>0).toBe(true)
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  g.w.t++
  expect(justiceView(g)[0].topics).toEqual([])
  assess(g,c,h.person,'paid','更正原件，排除本人。',{excluded:true})
  advanceCourt(g,c,h)
  expect(q.complaint?.result).toBe('更正')
  expect(q.judgments.map(v=>v.kind)).toEqual(['酌定不起訴','不起訴'])
  expect(q.stage).toBe('終結')
})
test('本人可選不申訴，其他情形不得以一審判決上訴或一般裁定期限代替',()=>{
  const {g,c,h,q}=file('2014-06-01')
  expect(q.complaint?.deadline).toBe(firstDay(g.w.t)+7)
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-forgo'))!.id})
  expect(q.stage).toBe('不起訴申訴期')
  g.w.t++;advanceCourt(g,c,h)
  expect(q.stage).toBe('終結')
  expect(q.complaint?.result).toBeUndefined()
  expect(q.deadline).toBeUndefined()
})
test('僅部分繳回、只承認約定、請託已成、明確不酌免，均不能由免刑條件直接轉入申訴',()=>{
  for(const opt of [{partial:true},{admitOther:true},{success:true},{refuse:true}]){
    const {q}=file('1999-05-01',opt)
    expect(q.stage).toBe('一審')
    expect(q.complaint).toBeUndefined()
  }
})
test('普通卷由自報、供述和足額自繳接到法院緩刑審查，核對原件，無須注入緩刑鑑定',()=>{
  const {g,c,h,p,q}=file('1994-01-01',{selfReport:true,cents:600000,whole:true})
  expect(c.reports??[]).toHaveLength(0)
  expect(q.stage).toBe('一審')
  const item=pending(g)!.options.find(o=>o.id.endsWith('-admit'))!
  step(g,{type:'choose',id:item.id})
  g.w.t++;justiceStep(g,c)
  expect(q.judgments[0]).toMatchObject({kind:'有期徒刑',months:12,probationMonths:18})
  const report=g.book.facts[q.suspensionReview!]
  expect(report).toMatchObject({kind:'緩刑審查',subject:p.id})
  expect(report.actors).toContain(unit('人民法院'))
  expect(report.links).toEqual(expect.arrayContaining(['paid','reply','result','explain-'+p.id+'-paid',h.effect!.decision.source]))
  expect(report.links?.some(k=>g.book.facts[k].kind==='主動繳回')).toBe(true)
  expect(g.book.facts[q.judgments[0].source].links).toContain(report.id)
  expect(g.book.files[c.id].pieces[report.id]?.fact).toBe(report.id)
  answerAppeal(g,c,h,'服判')
  g.w.t++;justiceStep(g,c)
  expect(p.probation?.source).toBe(h.id)
  expect(p.custody).toBeUndefined()
})
test.each(['未自報','未全繳','僅承認約定','未當庭核對','已有不利鑑定','明示欠缺悔改','社區影響未核'] as const)(
  '普通緩刑逐項驗證，不以無人反對或部分資料推定符合。%s',why=>{
    const modern=why==='社區影響未核',date=modern?'2024-02-01':'1994-01-01'
    const {g,c,h,p,q}=file(date,{selfReport:why!=='未自報',cents:modern?3500000:600000,partial:why==='未全繳',
      admitOther:why==='僅承認約定',whole:true,refuse:modern})
    expect(q.stage).toBe('一審')
    if(why==='已有不利鑑定')assess(g,c,p.id,'paid','核有再犯風險。',{suspension:{lessSerious:true,noRepeatRisk:false}})
    if(why==='明示欠缺悔改')assess(g,c,p.id,'paid','不具真實悔改表現。',{remorse:false})
    if(modern)assess(g,c,p.id,'paid','撤回調整損害的認定。',{reducedHarm:false},c.reports![0].source)
    courtDefense(g,c,h,why==='未當庭核對'?'委託辯護人':'如實供述')
    g.w.t++;justiceStep(g,c)
    expect(['有期徒刑','拘役']).toContain(q.judgments[0].kind)
    expect(q.judgments[0].probationMonths).toBeUndefined()
    expect(q.suspensionReview).toBeUndefined()
  })
test('自行上訴跨刑種不能撤緩改收監，原已執行的本案羈押解除',()=>{
  const {g,c,h,q,p}=file('2024-01-01',{partial:true,refuse:true})
  expect(q.stage).toBe('一審')
  const r=assess(g,c,p.id,'paid','審判委員會核准緩刑條件。',
    {remorse:true,suspension:{noRepeatRisk:true,noCommunityHarm:true,lessSerious:true,committeeApproved:true}},c.reports![0].source)
  courtDefense(g,c,h,'委託辯護人')
  g.w.t++;advanceCourt(g,c,h)
  expect(q.judgments[0]).toMatchObject({kind:'有期徒刑',months:11,probationMonths:18})
  answerAppeal(g,c,h,'自行上訴')
  g.w.t++
  assess(g,c,p.id,'paid','覆核確認立功及減少損害，撤下原緩刑意見。',{merit:true,reducedHarm:true},r.source)
  advanceCourt(g,c,h)
  expect(q.stage).toBe('終結')
  expect(q.judgments.at(-1)).toMatchObject({kind:'有期徒刑',months:11,probationMonths:18})
  expect(p.probation?.source).toBe(h.id)
  expect(p.custody?.until).toBe(g.w.t)
})
test('監委移送的普通不起訴另須上級檢察院批准，沒有輕罪申訴選項',()=>{
  for(const date of ['2019-05-01','2025-06-01']){
    const {g,q}=file(date,{exclude:true})
    expect(q.stage).toBe('終結')
    expect(q.complaint).toBeUndefined()
    const approval=g.book.facts[q.approval!]
    expect(approval.actors).toContain(unit('上一級人民檢察院'))
    expect(approval.text).toContain(date<'2025-06-01'?'第四十七條':'第五十四條')
    expect(g.book.facts[q.judgments[0].source].links).toContain(approval.id)
  }
})
test('生效死緩遇期內另案未核准，2015 年後重算考驗期，不能簽發執行令',()=>{
  // 本例只測生效後的程序銜接，原判與高院核准都是受控底本。
  const {g,c,h,q,p,day}=file('2024-01-01',{refuse:true})
  const court=unit('高級人民法院'),source=h.id+'/judicial/前判',approval=h.id+'/judicial/核准'
  record(g,{id:source,kind:'一審判決',subject:p.id,at:g.w.t,day,text:'死緩。',actors:[court]})
  record(g,{id:approval,kind:'核准裁判',subject:p.id,at:g.w.t,day,text:'核准。',actors:[court],links:[source]})
  q.judgments=[{kind:'死緩',months:24,reason:'受控原判',basis:[],day,source,fine:0,confiscate:false,lifelong:false}]
  q.stage='死緩考驗'
  q.approvedBy='高級人民法院'
  q.approvalSource=approval
  q.finalDay=q.pronounced=day
  p.custody={kind:'死緩',source:h.id,from:g.w.t}
  g.w.t++
  const at=firstDay(g.w.t)
  assess(g,c,p.id,'paid','期間故意犯罪，未獲核准。',{egregious:true,faultDay:at,reject:true},c.reports![0].source)
  advanceCourt(g,c,h)
  expect(q).toMatchObject({stage:'死緩考驗',recommenced:at,probationEnd:civilDay('2026-01-16')})
  expect(q.order).toBeUndefined()
  expect(q.executed).toBeUndefined()
  expect(c.entries.some(e=>e.kind==='重算死緩')).toBe(true)
  g.w.t=q.next
  advanceCourt(g,c,h)
  expect(q.judgments.at(-1)?.kind).toBe('無期徒刑')
})
test('核實材料晚於期首三日，同期宣判、送達及本人上訴均不得早於該材料',()=>{
  const {g,c,h,p,q}=file('2024-01-01',{partial:true,refuse:true})
  courtDefense(g,c,h,'自行辯護')
  g.w.t++
  const at=firstDay(g.w.t)+3,first=c.reports![0].source
  const count=c.reports!.length
  expect(()=>assess(g,c,p.id,'paid','日期不符。',{faultDay:at+1},first,at)).toThrow()
  expect(c.reports).toHaveLength(count)
  assess(g,c,p.id,'paid','補送核實材料。',{remorse:true},first,at)
  advanceCourt(g,c,h)
  expect(q.judgments[0].day).toBe(at)
  expect(q.deadline).toBe(at+10)
  expect(()=>answerAppeal(g,c,{...h},'自行上訴')).toThrow()
  expect(q.appeal).toBeUndefined()
  answerAppeal(g,c,h,'自行上訴')
  expect(q.appealedAt).toBe(at)
  expect(c.entries.filter(e=>e.at===g.w.t&&e.source).every(e=>e.day>=at)).toBe(true)
})
test('交接時點不明時保留待核，不推定已取得監委移送案的不起訴批准',()=>{
  const {q}=file('2017-12-01',{exclude:true})
  expect(q.stage).toBe('待核')
  expect(q.approval).toBeUndefined()
  expect(q.judgments).toEqual([])
})
test('監察交接期未核實管轄，已有實證也不能受案、起訴或繼續本案羈押',()=>{
  for(const options of [{partial:true},{refuse:true},{whole:true,success:true}]){
    const {g,c,h,q,p}=file('2017-12-01',options)
    expect(q).toMatchObject({stage:'待核',referral:'待核',progress:'移送時的司法管轄待核。',judgments:[]})
    expect(q.charged).toBeUndefined()
    expect(q.investigation).toBeUndefined()
    expect(q.finalDay).toBeUndefined()
    expect(auditStay(g,h,'交接')).toMatchObject({stage:'程序待核',ownHold:false})
    expect(c.entries.filter(e=>['受案','起訴','羈押','不起訴'].includes(e.kind))).toEqual([])
    if(p.custody)expect(p.custody.until).toBeLessThanOrEqual(g.w.t)
    if(options.whole){
      expect(g.book.facts[q.referralSource!]).toMatchObject({subject:p.id,day:q.transfer,kind:'移送'})
      expect(c.entries.filter(e=>e.kind==='程序待核')).toHaveLength(2)
      expect(h.applications.some(a=>a.declined!==undefined&&a.declined>=q.transfer)).toBe(true)
    }
    g.w.t=periodOf(civilDay('2018-07-01'))
    advanceCourt(g,c,h)
    expect(q.stage).toBe('待核')
  }
})
test('在正常申辯、審理、批准及移送後獨立審查起訴，原處分救濟不代替免予起訴申訴',()=>{
  const {g,c,h,q}=file('1991-05-16',{whole:true})
  expect(q.referral).toBe('檢察偵辦')
  expect(q.complaint?.kind).toBe('免予起訴')
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  g.w.t++
  justiceStep(g,c)
  expect(q.complaint?.result).toBe('維持')
  expect(q.stage).toBe('終結')
  expect(h.judicialDecision).toBe(firstDay(g.w.t))
})
test('不得逾期或憑已更換的檢察決定申訴',()=>{
  const {g,c,h,q}=file('1999-05-01')
  const source=q.complaint!.source
  q.complaint!.source='paid'
  expect(()=>answerComplaint(g,c,h,'提出申訴')).toThrow()
  q.complaint!.source=source
  g.w.t++
  expect(()=>answerComplaint(g,c,h,'提出申訴')).toThrow()
  expect(q.complaint?.answer).toBeUndefined()
})
