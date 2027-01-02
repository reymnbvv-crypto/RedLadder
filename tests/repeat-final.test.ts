import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {assess} from '../packages/career/adjudication.ts'
import {casesTick,lodge,newCases,type FileCase} from '../packages/career/cases.ts'
import {newDeals} from '../packages/career/deals.ts'
import {disputes} from '../packages/career/defense.ts'
import {newBook,officer,record,tenure,unit} from '../packages/career/events.ts'
import {contractor,newFinance,transfer} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {hearings,justiceView} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me,town} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'

// 僅取職務及分帳底本，不推演長年世界。每案分開收件、調取原件、申辯及審查起訴。
let base:Game
beforeAll(()=>{base=start({...defaults,year:1979,party:false})},25000)
function prepare(date='2009-03-01'){
  const at=periodOf(civilDay(date)),p=structuredClone(me(base)),subject=p.id
  p.birth=at-32*24;p.retire=at+28*24
  const g:Game={...base,book:newBook(),cases:newCases(),deals:newDeals(),finance:newFinance(),log:[],
    w:{...base.w,t:at,people:base.w.people.slice()},families:base.families.slice()}
  g.w=structuredClone(g.w)
  g.inspectionCareer=undefined
  g.agenda=[]
  g.w.people[subject]=p
  g.families[subject]=structuredClone(home(base))
  const place=town(g),other=g.w.people.find(x=>x.id!==subject&&x.seat!==null&&tenure(g.w,x))!
  const deal='gift',mine=officer(subject),actors=[mine,officer(other.id)],payer=contractor(g)
  const cents=600000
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
    success:false,revision:1,talks:1,next:at+1})
  // 初次移交僅限原收據及當時已取得的約定、關說、答覆和分配結果。後續新款須另交原件。
  const c=lodge(g,{at,subject,place,deal,cause:'舉報',issue:'利益交換',mandatory:true,fact:'paid',
    extra:['promise','contact','reply','result']})
  g.book.signals=[]
  return {g,c,p,payer,other:g.w.people[other.id],gift:g.deals.rows[0]}
}
function repeat(g:Game,c:FileCase,id:string,separate=false,receipt='paid'){
  const origin=c.origins[0],at=g.w.t
  record(g,{id,at,kind:'正式反映',text:'補附原給付收據。',actors:[unit('反映人')],
    subject:origin.subject,deal:origin.deal,links:[receipt],attachments:[receipt]})
  return lodge(g,{...origin,at,fact:id},separate)
}
function right(g:Game){
  const {file,round,revision}=justiceView(g)[0]
  return {type:'right' as const,file,round,revision}
}
function admit(g:Game,c:FileCase){
  const picks=disputes(g,c,me(g).id).flatMap((d,topic)=>d.options.filter(o=>o.reply.ground!=='無異議')
    .map(({reply},index)=>({reply,index,topic})))
  const {topic,index}=picks.find(({reply:r})=>r.ground==='承認'&&r.source&&g.book.files[c.id].pieces[r.source].fact==='paid')!
  step(g,{...right(g),mode:'陳述',topic,index})
}
// 推進案件本身與實際本人答覆。其餘單位的任職、人事及世界時鐘不參與這組測例。
function close(g:Game,c:FileCase,mode?:'上訴陳述'|'新反證'){
  let supplement=false
  for(let i=0;i<25&&c.stage!=='結案';i++){
    g.w.t++
    casesTick(g)
    if(mode==='新反證'&&c.stage==='申辯'&&!supplement){
      assess(g,c,me(g).id,'paid','原給付另有歸屬，供有權機關核實。',{excluded:true})
      supplement=true
    }
    for(let n=0;n<10;n++){
      const q=pending(g)
      if(!q)break
      const o=q.options.find(o=>['-agree','-counsel','-decline','-appeal'].some(k=>o.id.endsWith(k)))??q.options[0]
      if(mode==='上訴陳述'){
        if(o.id.endsWith('-agree'))step(g,{...right(g),mode:'主動繳回'})
        if(o.id.endsWith('-appeal'))admit(g,c)
      }
      step(g,{type:'choose',id:o.id})
    }
  }
  expect(c.stage).toBe('結案')
  return hearings(g,c)[0]
}
test('一般生涯繳回原款，上訴期承認該筆給付，二審依法重算免刑',()=>{
  const {g,c}=prepare('1999-03-01'),h=close(g,c,'上訴陳述')
  expect(c.trial).toBeUndefined()
  expect(c.reports).toBeUndefined()
  expect(h.court!.judgments.map(v=>[g.book.facts[v.source].kind,v.kind,v.months])).toEqual([
    ['一審判決','有期徒刑',24],['二審改判','免予刑事處罰',0]])
  expect(h.effect?.decision.judicial).toBe('免刑')
})
test('同款三輪重查與新反證均不抹掉開除及原裁判，舊檔能回建本人索引',()=>{
  const {g,c,p}=prepare(),h=close(g,c)
  expect(h.effect?.decision.administration).toBe('開除')
  const original=structuredClone(h),custody=structuredClone(p.custody)
  delete g.cases.judicialByPerson
  delete h.court!.matters
  delete original.court!.matters
  for(const id of ['再次反映','附新反證']){
    expect(repeat(g,c,id)).toBe(c)
    const current=close(g,c,id==='附新反證'?'新反證':undefined)
    expect(current.court).toBeUndefined()
    expect(current.effect?.decision).toEqual(original.effect!.decision)
    expect(current.reviewOnly).toBe(true)
    expect(p.custody).toEqual(custody)
    expect(p.additionalCustody).toBeUndefined()
    expect(p.departure?.reason).toBe('開除')
    expect(justiceView(g)[0].rulings.map(v=>v.kind)).toHaveLength(2)
  }
  expect(h).toEqual(original)
  expect(g.cases.judicialByPerson?.[p.id]).toEqual([h.id])
  expect(g.cases.treasury.charges[h.keys[0]].taken).toBe(600000)
  expect(g.book.facts[hearings(g,c)[0].id+'/judicial-review'].links).toContain(c.reports!.at(-1)!.source)
})
test('同款在另一卷同時審查，分開收件只移送一次',()=>{
  const {g,c,p}=prepare(),another=repeat(g,c,'另卷反映',true)
  expect(another.id).not.toBe(c.id)
  close(g,c)
  if(another.stage!=='結案')close(g,another)
  const rows=[...hearings(g,c),...hearings(g,another)]
  expect(rows.filter(h=>h.court)).toHaveLength(1)
  expect(p.additionalCustody).toBeUndefined()
  expect(JSON.stringify(justiceView(g))).not.toContain(c.id)
})
test.each(['1999-03-01','2009-03-01'])('%s 後續取得的新原件與已判收據同爭點，只就新款另行審判',date=>{
  const {g,c,p,payer,gift}=prepare(date)
  payer.cash=700000
  const mine=officer(p.id)
  expect(transfer(g,{id:'second',from:payer.id,to:mine,benefit:mine,subject:p.id,deal:gift.id,
    cents:700000,kind:'利益款項',text:'另交一筆款項。'})).toBe(true)
  g.book.signals=[]
  const first=close(g,c)
  gift.links.push('second')
  expect(repeat(g,c,'補交收據',false,'second')).toBe(c)
  const next=close(g,c)
  if(date==='2009-03-01')expect(c.routes.at(-1)?.agency.power).toBe('偵查')
  expect(next.court?.judgments.map(v=>v.months)).toEqual([36,36])
  expect(next.rows[0].proceeds).toBe(700000)
  expect(next.rows[0].facts).not.toContain('paid')
  expect(next.court?.matters?.[0].paid).toEqual(['second'])
  expect(g.cases.treasury.charges[first.keys[0]].charged).toBe(600000)
  expect(g.cases.treasury.charges[next.keys[0]].charged).toBe(700000)
  expect(justiceView(g)[0].rulings).toHaveLength(4)
  expect(g.cases.judicialByPerson?.[p.id]).toEqual([first.id,next.id])
})
test('同一往來由另一人另行受託及經手，依其個人原件查核，不沿用前人的裁判',()=>{
  const {g,c,p,other,payer,gift}=prepare(),at=g.w.t
  other.birth=at-32*24
  other.retire=at+28*24
  const mine=officer(p.id),by=officer(other.id),actors=[by,mine,payer.id]
  record(g,{id:'other-promise',kind:'達成約定',actors,subject:other.id,at,deal:gift.id,
    text:'第二人另受請託，指明由第一人收款。'},actors)
  record(g,{id:'other-step',kind:'關說',actors,subject:other.id,at,deal:gift.id,office:tenure(g.w,other),
    text:'第二人另行關說。',links:['other-promise','paid']},actors)
  g.book.signals=[]
  const first=close(g,c)
  gift.links.push('other-promise','other-step')
  const another=lodge(g,{...c.origins[0],at:g.w.t,subject:other.id,fact:'other-step',extra:['paid','other-promise']})
  const second=close(g,another)
  expect(second.person).toBe(other.id)
  expect(second.court?.matters?.[0].paid).toEqual(['paid'])
  expect(g.cases.judicialByPerson?.[other.id]).toEqual([second.id])
  expect(g.cases.judicialByPerson?.[p.id]).toEqual([first.id])
})
