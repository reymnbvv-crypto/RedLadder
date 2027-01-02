import {beforeAll,expect,test} from 'vitest'
import {defaults,difficulties} from '../packages/career/api.ts'
import {casesTick,casesView,caseAction,closeInquiry,interfere,lodge,seek,mergeFiles,notice,separateFile,type FileCase,type Origin} from '../packages/career/cases.ts'
import {propose,dealsView,type Deal} from '../packages/career/deals.ts'
import {family,firm,known,officer,record,tenure,unit,readFile,delegate,duty} from '../packages/career/events.ts'
import {findings,investigate} from '../packages/career/evidence.ts'
import {financeAction,newFinance} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {intervene,targets} from '../packages/career/influence.ts'
import {canDirect,localTeam} from '../packages/career/works.ts'
import type {Game} from '../packages/career/life.ts'
import {regionKey,leave,index,province} from '../packages/career/officials.ts'
import {home,me,meet,town,updateCircle} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'

let base:string
beforeAll(()=>{
  const g=start({...defaults,year:1991,scenario:'takeover',seed:323})
  step(g,{type:'choose',id:'ack'})
  base=JSON.stringify(g)
},45000)
const fresh=():Game=>JSON.parse(base)
function deal(g:Game,later=false){
  const actor=me(g).id,target=targets(g,actor).find(t=>t.work===g.works.find(v=>v.player?.follow)!.id)!
  const d=propose(g,{actor,target,place:target.place,form:'現金',benefit:officer(actor),cents:3900,
    demand:'先付款',started:'對方接洽'})!
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  if(!later)step(g,{type:'deal',id:d.id,mode:'履行',version:d.revision})
  return d
}
function report(g:Game,d:Deal,subject=d.actor,cause:Origin['cause']='舉報',n=0):Origin{
  const fact=d.id+'/petition-'+subject+'-'+n,recipient=unit('主管機關')
  record(g,{id:fact,kind:'正式反映',subject,place:regionKey(d.target.place),deal:d.id,text:'匿名來源須另行核實',
    issue:'利益交換',actors:[d.partner,recipient],at:g.w.t,links:[d.paid!,d.agreed!,d.intervention!]},[d.partner,recipient])
  return {subject,fact,at:g.w.t,cause,issue:'利益交換',place:d.target.place,mandatory:true,deal:d.id,work:d.target.work}
}
function tick(g:Game,n=1){
  for(let i=0;i<n;i++){
    g.w.t++
    casesTick(g)
  }
}
test('同一主動舉報不重複收件，四檔和身分互換同程序。送達前畫面及直接送件均不得知案情',()=>{
  const a=fresh(),d=deal(a),o=report(a,d)
  const snapshot=JSON.stringify(a)
  const trials:string[]=[]
  for(const difficulty of difficulties)for(const player of [true,false]){
    const g:Game=JSON.parse(snapshot)
    g.start.difficulty=difficulty
    g.w.difficulty=difficulty
    const id=me(g).id
    const c=lodge(g,o)
    expect(lodge(g,o)).toBe(c)
    expect(g.cases.stats.received).toBe(1)
    expect(g.book.files[c.id].pieces).toBeDefined()
    expect(casesView(g).files).toHaveLength(0)
    expect(()=>readFile(g,c.id,id)).toThrow()
    expect(()=>caseAction(g,{type:'case',id:c.id,mode:'送件',source:d.paid})).toThrow()
    if(!player)g.w.player=null
    tick(g,2)
    expect(c.stage).toBe('立案')
    expect(known(g,officer(id),o.fact)).toEqual([])
    if(player){
      expect(casesView(g).files).toHaveLength(1)
      expect(JSON.stringify(casesView(g))).not.toContain('匿名來源')
    }
    tick(g,3)
    expect(c.stage).toBe('核對')
    expect(readFile(g,c.id,id).some(e=>e.text.includes('39.00'))).toBe(true)
    expect(findings(g,c)[0]).toMatchObject({subject:id,liability:'利益交換',proceeds:3900})
    if(player)expect(pending(g)?.title).toBe('核對調查材料')
    trials.push(JSON.stringify([c,g.book.files[c.id],findings(g,c)]))
  }
  expect(new Set(trials).size).toBe(1)
},20000)
test('未涉案同事和單純借款不因關係受罰，家庭主動說明一次，重送拒絕',()=>{
  const g=fresh(),id=me(g).id
  financeAction(g,{type:'finance',mode:'借款',cents:100})
  const bill=casesView(g).receipts.find(r=>r.label.includes('信用社'))!
  const a={type:'case' as const,id:bill.id,mode:'自行說明' as const}
  step(g,a)
  expect(()=>step(g,a)).toThrow()
  tick(g,5)
  const c=Object.values(g.cases.files).find(c=>c.subjects.includes(id))!
  expect(c.stage).toBe('結案')
  expect(c.filed).toBeUndefined()
  expect(c.subjects).toEqual([id])
  expect(c.result?.every(r=>r.liability==='澄清'||r.liability==='未證實')).toBe(true)
  expect(casesView(g).files[0].status).toBe('核查結果')
  expect(JSON.stringify(casesView(g))).not.toContain('立案通知')
})
test('同一省廳提辦兩人仍須逐案授權，併卷遭拒不更動原卷或委派',()=>{
  const g=fresh(),d=deal(g),a=lodge(g,report(g,d))
  const b=g.w.seats.filter(v=>v.place===town(g)&&v.person!==null&&v.person!==d.actor)
    .map(v=>lodge(g,report(g,d,v.person!,'舉報',2),true)).find(v=>v.primary===a.primary&&v.designation)!
  expect(a.designation?.source).toBeTruthy()
  expect(b.designation?.source).toBeTruthy()
  expect(b.designation?.source).not.toBe(a.designation?.source)
  expect(a.related).toContain(b.id)
  const [staff,local]=clerks(g)
  const c=lodge(g,report(g,d,local,'關聯案件',3),true)
  expect(c.primary).not.toBe(a.primary)
  delegate(g,a.id,staff,'調查',g.w.t+15)
  const prior=JSON.stringify([g.cases,g.book])
  expect(()=>mergeFiles(g,a,b)).toThrow()
  expect(()=>mergeFiles(g,b,a)).toThrow()
  expect(()=>mergeFiles(g,a,c)).toThrow()
  expect(duty(g,a.id,staff)).toBe('調查')
  expect(JSON.stringify([g.cases,g.book])).toBe(prior)
})
// 接任者本人的卷須另行提辦。以下用同縣兩名一般辦事員驗證普通管轄下的合併及分案。
function clerks(g:Game){
  const pair=g.w.seats.filter(s=>s.place===town(g)&&s.person!==null&&!s.party&&s.grade===0)
    .slice(0,2).map(s=>s.person!)
  expect(new Set(pair).size).toBe(2)
  return pair
}
test('同源分併卷保留舊件與收件日，終止授權。另一當事人不能讀取原來的卷宗',()=>{
  const g=fresh(),d=deal(g),[first,other]=clerks(g)
  const a=lodge(g,report(g,d,first)),b=lodge(g,report(g,d,other,'舉報',2),true)
  expect(a.related).toContain(b.id)
  const prior=JSON.stringify(g.book.files[b.id].pieces)
  const third=g.w.seats.find(v=>v.person!==null&&v.person!==first&&v.person!==other&&v.person!==me(g).id)!.person!
  delegate(g,a.id,third,'調查',g.w.t+15)
  expect(a.primary).toBe(b.primary)
  mergeFiles(g,a,b)
  expect(a.subjects).toHaveLength(2)
  expect(duty(g,a.id,third)).toBeUndefined()
  const person=a.subjects[1],separated=separateFile(g,a,person)
  expect(separated.subjects).toEqual([person])
  expect(a.subjects).toEqual([first])
  expect(Object.values(g.book.files[a.id].pieces).some(e=>e.evidence?.subject===person)).toBe(false)
  expect(Object.values(g.book.files[separated.id].pieces).some(e=>e.evidence?.subject===person)).toBe(true)
  expect(()=>delegate(g,separated.id,third,'審理',g.w.t+9)).toThrow()
  expect(()=>readFile(g,a.id,person)).toThrow()
  expect(JSON.stringify(g.book.files[b.id].pieces)).toBe(prior)
})
test('關說人與簽辦人逐人核實，婉拒者不自動成為關聯案件當事人',()=>{
  for(const accepts of [false,true]){
    const g=fresh(),p=me(g),d=deal(g,true),v=g.works[d.target.work!]
    const dest=index(g.w).byPlace.find(x=>x.length&&x[0].place!==v.place)![0]
    p.assignment={place:dest.place,seat:dest.id,from:g.w.t,until:g.w.t+24,kind:'掛職'}
    const other=localTeam(g,v.place).find(b=>canDirect(g,v,b)&&b.id!==g.w.spouse)!
    p.links=[];g.circle=[];delete g.network
    meet(g,other.id,'曾經協辦',6)
    other.integrity=accepts?0:100
    other.ambition=accepts?100:0
    intervene(g,d,false)
    expect(d.signedBy===other.id).toBe(accepts)
    const parent=lodge(g,report(g,d))
    tick(g,5)
    const child=parent.related.map(k=>g.cases.files[k]).find(c=>c.subjects.includes(other.id))
    if(accepts){
      expect(child?.origins.some(o=>o.cause==='關聯案件'&&o.mandatory)).toBe(true)
      expect(findings(g,child!)[0]).toMatchObject({subject:other.id,liability:'失職',proceeds:0})
    }else expect(child).toBeUndefined()
  }
})
test.each([false,true])('跨省調任重核承接機關，保留原職權原件，僅實際轉案撤回原組授權。監委已成立 %s',modern=>{
  const g=fresh(),d=deal(g),p=me(g)
  if(modern){
    g.w.t=24*(2018-1979)+8
    p.retire=g.w.t+30
  }
  const origin=report(g,d),c=lodge(g,origin),before=c.primary
  const third=g.w.people.find(a=>a.seat!==null&&a.id!==p.id&&a.retire>g.w.t+8)!
  delegate(g,c.id,third.id,'調查',g.w.t+8)
  const stamp=structuredClone(g.book.facts[d.intervention!].office)
  const dest=g.w.seats.find(a=>a.grade===p.grade&&province[a.place]!==province[origin.place]&&a.person!==null)!
  const incumbent=g.w.people[dest.person!],old=g.w.seats[p.seat!]
  g.w.t++
  for(const [who,seat] of [[p,dest],[incumbent,old]] as const){
    who.terms.at(-1)!.to=g.w.t
    who.terms.push({seat:seat.id,reason:'平調',from:g.w.t})
    who.seat=seat.id
    seat.person=who.id
  }
  casesTick(g)
  if(modern)expect(c.primary).not.toBe(before)
  else expect(c.primary).toBe(before)
  expect(c.routes.at(-1)!.notes.join(' ')).toContain('舊任地')
  expect(duty(g,c.id,third.id)).toBe(modern?undefined:'調查')
  tick(g,4)
  expect(g.book.facts[d.intervention!].office).toEqual(stamp)
  expect(findings(g,c)[0]).toMatchObject({subject:p.id,liability:'利益交換'})
  if(modern)expect(()=>readFile(g,c.id,third.id)).toThrow()
  else expect(readFile(g,c.id,third.id).length).toBeGreaterThan(0)
})
test('退休後具名新材料引發重查，不因原席失效清除舊案。另案干預不改寫原件',()=>{
  const g=fresh(),p=me(g),d=deal(g),c=lodge(g,report(g,d))
  const original=JSON.stringify(g.book.facts[d.intervention!])
  const supervisor=g.w.people.find(o=>o.seat!==null&&o.id!==p.id&&o.grade>p.grade)!
  const pressure=interfere(g,c,supervisor.id,'包庇',true)
  tick(g)
  expect(Object.values(g.cases.files).some(a=>a.id!==c.id&&a.subjects.includes(supervisor.id)&&a.origins.some(x=>x.fact===pressure))).toBe(true)
  expect(JSON.stringify(g.book.facts[d.intervention!])).toBe(original)
  tick(g,5)
  expect(c.stage).toBe('申辯')
  for(let n=0;n<24&&c.stage!=='結案';n++){
    const d=pending(g)
    if(d)step(g,{type:'choose',id:d.options.find(o=>!o.disabled)!.id})
    else tick(g)
  }
  expect(c.stage).toBe('結案')
  const review=c.result!
  if(p.seat!==null)leave(g.w,p)
  p.retire=g.w.t;p.departure={at:g.w.t,reason:'退休'}
  const next=report(g,d,p.id,'關聯案件',4)
  expect(lodge(g,next).id).toBe(c.id)
  expect(c.reopening).toBe(true)
  expect(c.archived?.[0].findings).toEqual(review)
  expect(g.cases.stats.reopened).toBeGreaterThan(0)
  expect(g.book.facts[d.intervention!].office).toBeDefined()
})
test('本人可查卷與申請補證，申請不扣主動時段，未知他人案件或原件一律退回',()=>{
  const g=fresh(),d=deal(g),c=lodge(g,report(g,d))
  tick(g,5)
  const v=casesView(g).files[0]
  expect(v.documents.length).toBeGreaterThan(0)
  const spent=g.visits.length
  expect(()=>step(g,{type:'case',mode:'送件',id:v.id,source:'someone-else'})).toThrow()
  expect(v.id).toMatch(/^receipt-\d+$/)
  expect(JSON.stringify([v,pending(g)])).not.toContain(c.id)
  expect(()=>step(g,{type:'choose',id:'inquiry-more-'+c.id})).toThrow()
  expect(()=>caseAction(g,{type:'case',id:c.id,mode:'補查'})).toThrow()
  const second=structuredClone(g)
  step(second,{type:'case',mode:'補查',id:v.id})
  expect(pending(second)?.options.map(o=>o.id)).toEqual(['inquiry-ok-'+v.id])
  step(second,{type:'choose',id:'inquiry-ok-'+v.id})
  step(g,{type:'choose',id:'inquiry-more-'+v.id})
  expect(c.more).toBe(g.w.t+1)
  expect(()=>caseAction(g,{type:'case',id:v.id,mode:'補查'})).toThrow()
  const item=v.options[0]
  step(g,{type:'case',mode:'送件',id:v.id,source:item.id})
  expect(g.visits.length).toBe(spent)
  expect(()=>caseAction(g,{type:'case',mode:'送件',id:v.id,source:item.id})).toThrow()
  tick(g)
  expect(c.stage).toBe('核對')
})

test('同源併卷時只用本人的收件次序。未送達的收件期、主案人及全局序號不進本人操作',()=>{
  const g=fresh(),d=deal(g),[first,otherClerk]=clerks(g)
  g.w.player=otherClerk
  const p=me(g),place=town(g),at=g.w.t,issuer=unit('受理機關')
  const fact='protected-referral'
  record(g,{id:fact,at,kind:'正式反映',text:'未向當事人披露的原始指控',actors:[issuer],issue:'利益交換'},[issuer])
  const petition=(subject:number):Origin=>({subject,fact,at,cause:'舉報',issue:'利益交換',place,mandatory:true})
  const sub=lodge(g,petition(p.id),true)
  const main=lodge(g,petition(first),true)
  mergeFiles(g,main,sub)
  notice(g,main,p.id,'立案通知','收到立案通知。')
  const original=casesView(g).files[0]
  expect(original).toMatchObject({id:'receipt-1',status:'立案通知',documents:[]})
  expect(JSON.stringify(original)).not.toContain(main.id)
  expect(JSON.stringify(original)).not.toContain('未向當事人披露')
  expect(known(g,officer(p.id),fact)).toEqual([])
  const other=lodge(g,report(g,d,p.id),true)
  notice(g,other,p.id,'收件','另件已收。')
  const saved=JSON.parse(JSON.stringify(g)) as Game
  expect(casesView(saved).files.map(v=>v.id)).toEqual(['receipt-2','receipt-1'])
  expect(casesView(saved).files[1]).toEqual(original)
  for(const id of [main.id,sub.id,'receipt-0','receipt-3','receipt-01','receipt--1'])
    expect(()=>caseAction(saved,{type:'case',mode:'補查',id})).toThrow()
})
test('跨區當事人跟進月帳但不擠入工作圈，離任後不會自動認識戶籍地同僚',()=>{
  const g=fresh(),p=me(g),d=deal(g),c=lodge(g,report(g,d))
  updateCircle(g)
  const contacts=g.contacts.slice(),stranger=g.w.people.find(o=>o.seat!==null&&!g.detail.includes(o.id))!
  const prior=g.circle.map(o=>o.id)
  c.subjects.push(stranger.id)
  updateCircle(g)
  expect(g.detail).toContain(stranger.id)
  expect(g.detail.length).toBeLessThanOrEqual(90)
  expect(g.contacts).toEqual(contacts)
  expect(g.circle.map(o=>o.id)).toEqual(prior)
  leave(g.w,p)
  updateCircle(g)
  expect(g.detail).toContain(stranger.id)
  expect(g.contacts.every(n=>contacts.includes(n))).toBe(true)
  expect(g.circle.map(o=>o.id)).toEqual(prior)
})

function direct(g:Game,issue:'違規經商'|'違規收受',links:string[]=[],received=true,day=firstDay(g.w.t)):Origin{
  const p=me(g),who=officer(p.id),from=firm('獨立往來'),actors=[who,from],fact=issue+'-'+g.w.t
  const base={id:fact,subject:p.id,actors,text:issue,issue,at:g.w.t,links,day}
  if(issue==='違規經商')record(g,{...base,kind:issue,office:tenure(g.w,p),conduct:{role:'經營'}},actors)
  else record(g,{...base,kind:'收受財物',payment:{from,to:who,cents:300000}},received?actors:[from])
  return {at:g.w.t,issue,place:town(g),subject:p.id,cause:'審計',mandatory:true,fact}
}
test.each(['違規經商','違規收受'] as const)('獨立%s按可追溯的簽辦或收款線索初核，不需先有利益交換',issue=>{
  const g=fresh()
  g.w.seed=7 // 獨立收款案有本人親歷筆錄，另測無法取得的情形。
  const c=lodge(g,direct(g,issue))
  tick(g,2)
  expect(c.stage).toBe('立案')
  expect(findings(g,c)[0].liability).toBe(issue==='違規收受'?'收受':issue)
})
test('帳證不能替代本人知情。死後仍可查帳，但不能憑生前親歷生成新口供',()=>{
  for(const received of [true,false]){
    const g=fresh(),o=direct(g,'違規收受',[],received),c=lodge(g,o)
    c.stage='初核'
    expect(()=>seek(g,c,'查帳',me(g).id)).toThrow()
    if(received)me(g).death={at:g.w.t,cause:'疾病',source:o.fact}
    // 分開機關無權續查與取證本身。即使有權機關核閱舊帳也不能補造口供。
    expect(investigate(g,c,'查帳')).toBe(1)
    expect(investigate(g,c,'談話')).toBe(0)
    expect(seek(g,c,'談話')).toBe(0)
    expect(findings(g,c)[0].liability).toBe('未證實')
    expect(Object.values(g.book.files[c.id].pieces).some(p=>p.evidence?.witness)).toBe(false)
  }
})
test('核對前併入的獨立收款只補過站渠道，未重複核實原案或漏記三千元',()=>{
  const g=fresh(),first=direct(g,'違規經商'),c=lodge(g,first)
  tick(g,3)
  expect(c.channel).toBe(2)
  const o=direct(g,'違規收受',[first.fact])
  expect(lodge(g,o)).toBe(c)
  tick(g)
  expect(findings(g,c).some(r=>r.liability==='收受'&&r.proceeds===300000)).toBe(true)
  expect(c.entries.filter(e=>e.kind==='併入補查').map(e=>e.text)).toEqual(['違規收受 · 查帳、談話'])
  expect(c.supplement).toBeUndefined()
})
test('同一期晚三天的原件收件與自報通知依日序，拒收失效附卷不動序號與索引',()=>{
  const g=fresh(),day=firstDay(g.w.t)+3,o=direct(g,'違規經商',[],true,day)
  o.cause='自報'
  const before=JSON.stringify(g.cases)
  expect(()=>lodge(g,{...o,extra:['不存在的原件']})).toThrow()
  expect(JSON.stringify(g.cases)).toBe(before)
  const c=lodge(g,o)
  expect(c.entries.every(e=>e.day>=day)).toBe(true)
  const receipt=c.entries.find(e=>e.kind==='自報收據')!
  expect(g.book.facts[receipt.source!].day).toBe(day)
  notice(g,c,o.subject,'補充鑑定','收到本人的更正鑑定。',day+2)
  closeInquiry(g,c,'核對後結案。')
  expect(c.entries.slice(-2).map(e=>[e.kind,e.day])).toEqual([['結案',day+2],['核查結果',day+2]])
})
