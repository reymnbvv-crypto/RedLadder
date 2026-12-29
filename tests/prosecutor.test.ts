import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {assess} from '../packages/career/adjudication.ts'
import {lodge,newCases} from '../packages/career/cases.ts'
import {newDeals} from '../packages/career/deals.ts'
import {disputes} from '../packages/career/defense.ts'
import {beforeAdvance,newBook,officer,record,tenure,unit} from '../packages/career/events.ts'
import {investigate} from '../packages/career/evidence.ts'
import {contractor,newFinance,transfer} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {advanceCourt,answerComplaint} from '../packages/career/judiciary.ts'
import {hearings,justiceStep,justiceView,openHearing} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me,town} from '../packages/career/society.ts'
import {civilDay,firstDay,periodOf} from '../packages/career/time.ts'

// 僅取職務及分帳底本，不推演長年世界。每案分開收件、調取原件、申辯及審查起訴。
let base:Game
beforeAll(()=>{base=start({...defaults,year:1979,party:false})},25000)
function file(date:string,option:{partial?:boolean;refuse?:boolean;exclude?:boolean;success?:boolean;admitOther?:boolean;whole?:boolean}={}){
  const at=periodOf(civilDay(date)),p=structuredClone(me(base)),subject=p.id
  p.birth=at-32*24;p.retire=at+28*24
  const g:Game={...base,book:newBook(),cases:newCases(),deals:newDeals(),finance:newFinance(),log:[],
    w:{...base.w,t:at,people:base.w.people.slice()},families:base.families.slice()}
  if(option.whole)g.w=structuredClone(g.w)
  g.w.people[subject]=p
  g.families[subject]=structuredClone(home(base))
  const place=town(g),other=g.w.people.find(x=>x.id!==subject&&x.seat!==null&&tenure(g.w,x))!
  const deal='gift',mine=officer(subject),actors=[mine,officer(other.id)],payer=contractor(g)
  const cents=date<'1997-10-01'?250000:date<'2015-11-01'?600000:3500000
  payer.cash=cents
  home(g).arrangement!.own=0
  expect(transfer(g,{id:'paid',from:payer.id,to:mine,benefit:mine,subject,deal,cents,kind:'利益款項',text:'交付財物。'})).toBe(true)
  record(g,{id:'promise',kind:'達成約定',actors:[mine,payer.id],subject,at,deal,text:'答應關說。'},[mine,payer.id])
  record(g,{id:'contact',kind:'關說',actors,subject,at,deal,office:tenure(g.w,p),text:'出面關說。',links:['promise','paid']},actors)
  record(g,{id:'reply',kind:'婉拒關說',actors,subject:other.id,at,deal,office:tenure(g.w,other),text:'拒絕干預。',links:['contact']},actors)
  record(g,{id:'result',kind:'資源分配結果',actors,subject,at,deal,text:'已核對分配結果。',links:['reply']},actors)
  g.deals.rows.push({id:deal,at,until:at+1,actor:subject,partner:payer.id,benefit:mine,stage:'結清',
    target:{kind:'資源分配',place,label:'設備'},started:'對方接洽',form:'現金',cents,demand:'先付款',
    links:['paid','promise','contact','reply','result'],paid:'paid',agreed:'promise',outcome:'result',
    success:!!option.success,revision:1,talks:1,next:at+1})
  const c=lodge(g,{at,subject,place,deal,cause:'舉報',issue:'利益交換',mandatory:true,fact:'paid'})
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
