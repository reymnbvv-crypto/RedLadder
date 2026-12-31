import dossiers from '../data/scenarios/portfolios.json' with {type:'json'}
import {beforeAll,expect,test} from 'vitest'
import {defaults,domains,meetingModes} from '../packages/career/api.ts'
import {lodge} from '../packages/career/cases.ts'
import {propose} from '../packages/career/deals.ts'
import {firm,known,officer,readFile,record,unit,type Actor} from '../packages/career/events.ts'
import {enterpriseTick,enterpriseView} from '../packages/career/enterprise.ts'
import {holdingsTick,holdingsView} from '../packages/career/holdings.ts'
import {rates} from '../packages/career/family.ts'
import {financeTick} from '../packages/career/finance.ts'
import {pending,step,start,stopForNotice} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import {initInspectionCareer,inspectors,type InspectionRole} from '../packages/career/inspectionCareer.ts'
import {hearings,openHearing} from '../packages/career/justice.ts'
import {serveJudgment} from '../packages/career/judiciary.ts'
import {fileRoutine,scheduleEvents,type Game} from '../packages/career/life.ts'
import {connections,originConflict} from '../packages/career/interests.ts'
import {patrolReminders,visitAction,visitView} from '../packages/career/visit.ts'
import {policyStep,policyView,proposePolicy} from '../packages/career/policy.ts'
import {committee,holder,leave,province} from '../packages/career/officials.ts'
import {officeAssistant,orderLinks} from '../packages/career/orders.ts'
import {deskDecision,deskView,answerDesk,processDesk} from '../packages/career/oversight.ts'
import {home,me,newSociety} from '../packages/career/society.ts'
import {assignCase,caseCandidates,leaveCase,management,syncTeam,teamDuty} from '../packages/career/taskforce.ts'
import {civilDay,dayLabel,firstDay,periodOf,roll} from '../packages/career/time.ts'

let opening:string,inspections:string,offices:string
beforeAll(()=>{
  const g=start(defaults)
  opening=JSON.stringify(g)
  offices=JSON.stringify({...g,...newSociety(1979)})
  const s=newSociety(761)
  s.w.t=288
  initInspectionCareer(s)
  inspections=JSON.stringify({...g,...s})
},30000)
const fresh=():Game=>JSON.parse(opening)
const copy=(g:Game):Game=>JSON.parse(JSON.stringify(g))
const delegated=(g:Game)=>Object.values(g.book.facts).filter(f=>f.id.startsWith('delegate-'))
const office=(g:Game,role:InspectionRole)=>inspectors(g,0,role).find(p=>p.kind==='行政監察'&&p.qualified)!.person
function inspector(role:InspectionRole){
  const g:Game=JSON.parse(inspections)
  g.w.player=office(g,role)
  home(g).arrangement=home(fresh()).arrangement
  g.kin.people=[]
  return g
}
function incoming(g:Game,subject=me(g).id,actors:Actor[]=[unit('送件機關')]){
  const at=g.w.t,id='orders-file-'+g.cases.serial
  record(g,{id,kind:'正式反映',at,subject,text:'查核原件。',actors})
  return lodge(g,{subject,fact:id,at,place:0,cause:'舉報',issue:'利益交換',mandatory:true},true)
}
function work(g:Game,actors?:Actor[]){
  const target=g.w.people.find(p=>p.seat!==null&&g.w.seats[p.seat].place===0&&!g.w.seats[p.seat].party&&
    p.retire>g.w.t&&p.grade<=1&&!g.inspectionCareer?.active[p.id])!
  return incoming(g,target.id,actors)
}
test('七域分別授權，設定本身不耗時段。低階施政比較本人及委託，沿用同一立卷與預算',()=>{
  const g=fresh(),direct=copy(g),id=me(g).id
  expect(domains.every(area=>g.orders[area]==='重點親議')).toBe(true)
  for(const area of domains){
    step(g,{type:'order',area,mode:'委託日常'})
    step(g,{type:'order',area,mode:'委託日常'})
  }
  expect(g.orderId).toBe(domains.length)
  expect(g.visits).toEqual([])
  for(const [i,area] of domains.entries())expect(orderLinks(g,area)).toEqual(['order-'+i])
  step(g,{type:'advance',ticks:1})
  expect(g.projects).toHaveLength(1)
  const item=g.projects[0],r=delegated(g).find(f=>f.kind==='施政委託')!
  expect(r.actors).toEqual([officer(id),officer(officeAssistant(g)!.id)])
  expect(r.links).toEqual(orderLinks(g,'施政'))
  expect(known(g,officer(id),r.id)).toHaveLength(1)
  step(direct,{type:'advance',ticks:1})
  expect(pending(direct)?.kind).toBe('施政')
  step(direct,{type:'choose',id:'work-'+item.id+'-'+item.method})
  expect(g.projects).toEqual(direct.projects)
  expect(g.locals).toEqual(direct.locals)
  expect(g.energy).toBe(direct.energy)
  expect(g.documents).toBe(direct.documents)
  expect(me(g)).toEqual(me(direct))
  expect(g.visits).toEqual(direct.visits)
  step(g,{type:'order',area:'施政',mode:'逐案親議'})
  expect(g.book.facts[r.id].links).toEqual(['order-1'])
  expect(g.orders.辦案).toBe('委託日常')
})
test('已通知才調低親議範圍、無可用代理人、財力不足或已揭示隱患，仍由本人選擇',()=>{
  const g=fresh()
  step(g,{type:'advance',ticks:1})
  const ask=pending(g)
  step(g,{type:'order',area:'施政',mode:'委託日常'})
  expect(pending(g)).toEqual(ask)
  const solo=copy(g),poor=copy(g),warned=copy(g)
  for(let p=officeAssistant(solo);p;p=officeAssistant(solo))p.discipline=solo.w.t+1
  poor.locals[0].budget=0
  const plans=dossiers[0].plans as {finding:string}[]
  for(const [k,plan] of plans.entries())warned.agenda[0].facts.push({key:'finding_'+k,label:'實地調研 · 已核實',value:plan.finding+'。'})
  for(const branch of [solo,poor,warned]){
    const decision=pending(branch)
    fileRoutine(branch)
    expect(pending(branch)).toEqual(decision)
    expect(()=>step(branch,{type:'advance',ticks:1})).toThrow()
    step(branch,{type:'choose',id:ask!.options[0].id})
    expect(branch.projects).toHaveLength(1)
    expect(delegated(branch)).toHaveLength(0)
  }
})
test('逐案回查只送一次，未達標時三種設定都不能代答原經手人的來函',()=>{
  const g=fresh()
  step(g,{type:'advance',ticks:1})
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  for(const mode of meetingModes){
    for(const pass of [true,false]){
      const branch=copy(g),v=branch.projects[0]
      branch.orders.施政=mode
      branch.w.t=v.due
      branch.exam=-1
      branch.partyReview=branch.nextWork=v.due+1
      v.capacity=pass?1000:-1000
      scheduleEvents(branch)
      scheduleEvents(branch)
      const reviews=branch.agenda.filter(a=>a.file===v.serial)
      expect(reviews).toHaveLength(pass&&mode!=='逐案親議'?0:1)
      if(pass&&mode==='逐案親議')step(branch,{type:'choose',id:'reviewed-work'})
      if(!pass)expect(reviews[0].kind).toBe('舊案')
    }
  }
})
test('年度家計只可代辦日常縮支，回執連回最近一次家事授權',()=>{
  const g=fresh(),f=home(g)
  for(const mode of ['委託日常','逐案親議','委託日常'] as const)step(g,{type:'order',area:'家事',mode})
  g.w.t=23
  f.budget='寬裕'
  f.debt=1000000
  f.children=[0,-1,-2,-3,-4]
  financeTick(g)
  financeTick(g)
  expect(f.budget).toBe('節儉')
  expect(g.book.facts['home-budget-23'].links).toEqual(['order-2'])
  expect(g.log.filter(r=>r.source==='home-budget-23')).toHaveLength(1)
})
function contact(g:Game,large=false){
  const p=me(g),target=targets(g,p.id).find(t=>t.kind==='資源分配')!
  return propose(g,{actor:p.id,place:target.place,target,form:'現金',benefit:officer(p.id),cents:rates(g.w.t)[0]*(large?2:1),
    started:'對方接洽',demand:'事成酬謝'})!
}
test('人際委託小額可婉拒，不能代收或代為承諾。達重要門檻仍須停下',()=>{
  const g=fresh()
  step(g,{type:'order',area:'人際',mode:'委託日常'})
  // 在任幹部也可能已調紀檢分工，只有仍經手設備的部門主管能接到這一案。
  const boss=g.w.seats.find(s=>s.place===0&&s.grade===2&&!s.party&&holder(g.w,s,false)&&
    !g.w.people[s.person!].supervision&&s.field==='農業')??g.w.seats.find(s=>s.place===0&&s.grade===2&&!s.party&&
      holder(g.w,s,false)&&!g.w.people[s.person!].supervision)!
  me(g).links.push([0,'共事',boss.person!])
  const large=copy(g),solo=copy(g)
  const d=contact(g),receipt=delegated(g)[0]
  expect(d.stage).toBe('拒絕')
  expect(d.agreed??d.paid).toBeUndefined()
  expect(g.book.facts[d.denied!].actors).toContain(receipt.actors[1])
  expect(receipt.links).toEqual(['order-0',d.denied])
  expect(pending(g)).toBeNull()
  expect(contact(large,true).stage).toBe('接洽')
  expect(pending(large)?.kind).toBe('利益往來')
  for(let p=officeAssistant(solo);p;p=officeAssistant(solo))p.discipline=1
  expect(contact(solo).stage).toBe('接洽')
  expect(pending(solo)?.kind).toBe('利益往來')
})
test.each([['承辦',1],['調查',2],['審理',2],['主管',3]] as const)('現職%s深入承辦上限為 %i 件，額滿不因委託擴權', (post,limit)=>{
  const g=inspector(post),id=me(g).id,role=post==='主管'?'批准':post==='審理'?'審理':'調查'
  for(let i=0;i<=limit;i++){
    const c=work(g)
    c.stage=role==='調查'?'立案':role
    if(i<limit)assignCase(g,c,id,role)
    else{
      expect(caseCandidates(g,c,role)).not.toContain(id)
      expect(()=>assignCase(g,c,id,role)).toThrow()
    }
  }
  expect(g.cases.active.filter(key=>teamDuty(g,g.cases.files[key],id))).toHaveLength(limit)
})
test('同組同權限才可代核閱，兩份委派均能追溯。原組員具名一次，不能代簽本人名義',()=>{
  const g=inspector('調查'),id=me(g).id,agent=office(g,'承辦')
  step(g,{type:'order',area:'辦案',mode:'委託日常'})
  const c=work(g)
  c.stage='立案'
  const grants=[id,agent].map(p=>assignCase(g,c,p,'調查').source)
  expect(deskDecision(g)).toBeNull()
  expect(processDesk(g,c)).toBe(false)
  expect(processDesk(g,c)).toBe(false)
  const receipt=delegated(g).filter(f=>f.kind==='辦案委託')
  expect(receipt).toHaveLength(1)
  expect(receipt[0].actors).toEqual([officer(id),officer(agent)])
  expect(receipt[0].links).toEqual(['order-0',...grants])
  expect(c.handling?.actions.map(a=>[a.mode,a.person])).toEqual([['委託核閱',id],['整理報告',agent]])
  expect(deskDecision(g)).toBeNull()
})
test('來文後調整範圍不沖掉通知。停權、迴避或無同組授權時手動答覆，不重問',()=>{
  const g=inspector('調查'),id=me(g).id,peer=office(g,'承辦'),c=work(g)
  c.stage='立案'
  assignCase(g,c,id,'調查')
  assignCase(g,c,peer,'調查')
  const before=deskDecision(g)!
  const alone=copy(g)
  alone.orders.辦案='委託日常'
  expect(deskDecision(alone)).toBeNull()
  leaveCase(alone,alone.cases.files[c.id],peer,true)
  expect(deskDecision(alone)).toEqual(before)
  expect(processDesk(alone,alone.cases.files[c.id])).toBe(true)
  step(g,{type:'order',area:'辦案',mode:'委託日常'})
  const saved=copy(g)
  expect(deskDecision(saved)).toEqual(before)
  for(const branch of [alone,saved]){
    expect(()=>step(branch,{type:'advance',ticks:120})).toThrow()
    const choice=before.options.find(a=>a.id.endsWith('-整理報告'))!
    step(branch,{type:'choose',id:choice.id})
    expect(deskDecision(branch)).toBeNull()
    expect(()=>answerDesk(branch,choice.id)).toThrow()
    expect(branch.visits).toEqual([])
  }
})
test('只有一席審理人員或依法須本人核簽，即使澄清也沒有代簽',()=>{
  for(const role of ['審理','批准'] as const){
    const g=inspector(role==='批准'?'主管':'審理'),c=work(g)
    g.orders.辦案='委託日常'
    c.stage=role
    c.origins[0].mandatory=false
    const id=me(g).id
    assignCase(g,c,id,role)
    expect(processDesk(g,c)).toBe(true)
    expect(c.handling?.actions).toBeUndefined()
    expect(deskDecision(g)?.kind).toBe('辦案')
    const mode=role==='批准'?'核簽':'送覆核'
    answerDesk(g,deskDecision(g)!.options.find(o=>o.id.endsWith('-'+mode))!.id)
    expect(c.handling?.actions.filter(a=>a.person===id&&a.mode===mode)).toHaveLength(1)
    expect(processDesk(g,c)).toBe(false)
    expect(deskDecision(g)).toBeNull()
  }
})
function serve(g:Game,iso:string){
  const day=civilDay(iso),at=g.w.t,subject=me(g).id,c=incoming(g)
  openHearing(g,c)
  const h=hearings(g,c)[0],source=h.id+'-verdict'
  c.stage='司法'
  h.answered=firstDay(at)
  record(g,{id:source,kind:'一審判決',subject,at,day,actors:[unit('人民法院'),officer(subject)],text:'一審判決。',links:[c.origins[0].fact]})
  h.court={stage:'一審',transfer:firstDay(at),supplements:0,next:at+1,judgments:[{
    kind:'有期徒刑',day,source,reason:'一審判決。',basis:[],months:12,fine:0,confiscate:false,lifelong:false
  }]}
  serveJudgment(g,c,h)
  const receipts=c.entries.filter(e=>e.kind==='一審判決'&&e.source&&g.book.facts[e.source].links?.includes(source))
  expect(receipts).toHaveLength(1)
  expect(known(g,officer(subject),receipts[0].source!)).toMatchObject([{at,how:'通知',text:'一審判決。'}])
  return h
}
test.each([['1991-11-27','1991-12-07'],['1991-12-27','1992-01-06']])('十日上訴跨期，%s 送達至 %s，不因委託、快轉或存讀跨過本人選擇',(iso,end)=>{
  const g=fresh()
  g.w.t=periodOf(civilDay(iso))
  for(const area of domains)step(g,{type:'order',area,mode:'委託日常'})
  const h=serve(g,iso),onFile=JSON.stringify(g.book.facts[h.court!.judgments[0].source])
  expect(dayLabel(h.court!.deadline!)).toBe(end)
  expect(pending(g)?.facts).toEqual([{key:'served',section:'basis',label:'本次送達',value:iso},{key:'deadline',section:'basis',label:'最遲提出',value:end}])
  const ask=pending(g)!
  const saved=copy(g)
  for(const branch of [g,saved]){
    const q=branch.cases.hearings[h.id].court!
    expect(pending(branch)).toEqual(ask)
    expect(()=>step(branch,{type:'advance',ticks:branch===g?1:1200})).toThrow()
    expect(q.appeal).toBeUndefined()
    expect(branch.book.calendar.some(a=>a.day===q.deadline&&a.subject===h.id)).toBe(true)
    step(branch,{type:'choose',id:ask.options.find(o=>o.id.endsWith('-appeal'))!.id})
    expect(q.stage).toBe('二審')
    expect(q.appealedAt).toBe(civilDay(iso))
    expect(branch.book.calendar.some(a=>a.subject===h.id)).toBe(false)
    expect(JSON.stringify(branch.book.facts[q.judgments[0].source])).toBe(onFile)
    expect(pending(branch)).toBeNull()
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved))
})
test('同期兩案先答覆最早到期者，服判只處理本人指明的一案',()=>{
  const g=fresh()
  g.w.t=periodOf(civilDay('1991-12-28'))
  const later=serve(g,'1991-12-28'),earlier=serve(g,'1991-12-23')
  expect(pending(g)?.facts[0].value).toBe('1991-12-23')
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.endsWith('-accept'))!.id})
  expect(earlier.court!.appeal).toBe('服判')
  expect(later.court!.appeal).toBeUndefined()
  expect(pending(g)?.facts[0].value).toBe('1991-12-28')
  expect(()=>step(g,{type:'advance',ticks:1})).toThrow()
})
function chief(party=false){
  const g:Game=JSON.parse(offices)
  g.inspectionCareer=undefined
  g.w.player=committee(g.w,0).find(v=>{
    const s=g.w.seats[v.seat!]
    return s.chief&&!!s.party===party
  })!.id
  home(g).arrangement=home(fresh()).arrangement
  g.kin.people=[]
  return g
}
test('人事來文已送達時更改範圍保留親議。會務組只能彙整意見，未代填提名或投票',()=>{
  const g=chief(),{w}=g
  const seat=w.seats.find(s=>s.place===0&&s.grade===1&&!s.party&&s.person!==null&&!s.opening&&
    w.people[s.person].terms.at(-1)!.from<w.t)!
  const candidates=w.seats.filter(s=>s.place===0&&s.grade===0&&holder(w,s,false)).slice(0,2)
    .map(s=>({id:s.person!,score:10,reason:'原任工作紀錄',sponsor:null}))
  leave(w,w.people[seat.person!])
  w.pending=[seat.id]
  seat.opening!.contest={since:w.t,decision:w.t+1,start:w.t+2,procedure:'審議',priority:'任職經歷',candidates}
  step(g,{type:'order',area:'人事',mode:'逐案親議'})
  const before=pending(g)!
  expect(before.options.some(o=>o.id==='meeting-auto')).toBe(true)
  step(g,{type:'order',area:'人事',mode:'委託日常'})
  expect(pending(g)?.title).toBe(before.title)
  step(g,{type:'choose',id:'meeting-auto'})
  const q=seat.opening!.contest.consult!
  expect(q.method).toBe('授權')
  expect(q.nominee).toBeUndefined()
  expect(q.vote).toBeUndefined()
  const receipt=delegated(g).find(o=>o.kind==='人事委託')!
  expect(receipt.actors).toEqual([officer(me(g).id),unit('組織部門會務組')])
  expect(receipt.links).toEqual(['order-1'])
})
test('班子議事仍親議。原承辦人只按既定計畫匯報，失去授權或經費不足仍須親議',()=>{
  const g=chief()
  step(g,{type:'order',area:'施政',mode:'委託日常'})
  const lead=policyView(g).leads.find(a=>a.field==='水利')!
  proposePolicy(g,{type:'policy',topic:'levee',lead:lead.id,fund:1})
  expect(pending(g)?.kind).toBe('班子議事')
  step(g,{type:'choose',id:'mandate-share-0'})
  const m=g.mandates![0]
  expect(m.status).toBe('執行中')
  const t=m.from+36
  // 對照組固定一次無延誤的半程檢查，保留原班子表決結果。
  g.w.t=t
  g.w.seed=Array.from({length:100},(_,i)=>i+1).find(seed=>roll(seed,m.seat,t,715,100)>90)!
  for(const p of [me(g),g.w.people[m.lead]])p.retire=Math.max(t+1,p.retire)
  m.progress=54
  g.locals[m.place].budget=60
  const other=copy(g),depleted=copy(g),revoked=copy(g),usual=copy(g)
  other.w.spouse=m.lead
  depleted.locals[m.place].budget=3
  revoked.w.people[m.lead].discipline=t+1
  usual.orders.施政='重點親議'
  const before=JSON.stringify(m.votes)
  policyStep(g)
  expect(delegated(g)[0].actors).toEqual([officer(me(g).id),officer(m.lead)])
  expect(g.agenda).toEqual([])
  expect(JSON.stringify(m.votes)).toBe(before)
  expect(g.locals[m.place].budget).toBe(60)
  for(const branch of [other,depleted,revoked,usual]){
    policyStep(branch)
    expect(pending(branch)?.kind).toBe('任中評議')
    expect(delegated(branch)).toEqual([])
  }
})
test('財產保養須同時有個別授權及一般範圍，保養行與支出根據均可查',()=>{
  const g=fresh()
  g.w.t=24*20
  home(g).cash=home(g).arrangement!.own=rates(g.w.t)[0]*160
  const buy=holdingsView(g).quotes.find(q=>q.name==='家用汽車')!.choices.find(o=>o.action.account==='共同')!.action
  step(g,buy)
  const item=g.holdings.items[0]
  const unset=copy(g)
  step(g,{type:'asset',id:item.id,mode:'授權保養'})
  const personal=copy(g)
  for(const branch of [g,unset])step(branch,{type:'order',area:'財產',mode:'委託日常'})
  const cash=home(g).cash
  for(const branch of [g,personal,unset]){
    branch.w.t+=24
    holdingsTick(branch)
    holdingsTick(branch)
    expect(home(branch).cash).toBe(cash-(branch===g?item.upkeep!.cap:0))
  }
  const receipts=item.events.map(k=>g.book.facts[k]).filter(r=>r.kind==='委託保養')
  expect(receipts).toHaveLength(1)
  expect(receipts[0].links).toEqual(expect.arrayContaining(['order-0',item.upkeep!.id]))
  expect(receipts[0].payment?.to).toBe(item.upkeep!.agent)
})
test('企業年結用同一套分紅規則，委託回執指向經營人與年報，逐案模式由本人決定後續',()=>{
  const g=start({...defaults,married:true,background:'經商家庭'})
  const father=g.kin.people.find(k=>k.role==='父親')!
  step(g,{type:'business',mode:'商議創業',id:father.id})
  step(g,enterpriseView(g).firms[0].choices.find(o=>o.action.mode==='共同出資')!.action)
  const personal=copy(g)
  step(g,{type:'order',area:'企業',mode:'委託日常'})
  step(personal,{type:'order',area:'企業',mode:'逐案親議'})
  for(const branch of [g,personal]){
    branch.w.t+=24
    enterpriseTick(branch)
    enterpriseTick(branch)
  }
  const c=g.enterprise.firms[0]
  expect(pending(personal)?.kind).toBe('企業')
  expect(c).toEqual(personal.enterprise.firms[0])
  expect(home(g).cash).toBe(home(personal).cash)
  const [row]=delegated(g)
  expect(row.actors).toContain(father.id)
  expect(row.links).toEqual(['order-0',c.statements.at(-1)!.id])
})
function ownCompany(g:Game,company:Actor,id=me(g).id){
  const t=g.w.t,self=officer(id),source='firm-'+t+'-'+id
  record(g,{id:source,at:t,kind:'創業',actors:[company,self],text:'隱名出資人原件。'},[self])
  g.ventures.firms.push({id:company,name:'隱名持份公司',from:t,manager:unit('受聘經理'),owners:[{owner:self,units:1}],
    kind:'有限責任',place:0,field:'財政',debt:0,retained:0,direction:'守成',order:0,last:t,source})
}
test('有新事業權益即排除涉企委派及續查，不能從授權變動看出隱名身分',()=>{
  const g=inspector('調查'),id=me(g).id,company=firm('名義企業')
  const c=work(g,[company])
  c.stage='初核'
  assignCase(g,c,id,'調查')
  expect(teamDuty(g,c,id)).toBe('調查')
  expect(originConflict(g,id,c.origins[0])).toBe(false)
  ownCompany(g,company)
  expect(connections(g,id).related(company)).toBe(true)
  expect(originConflict(g,id,c.origins[0])).toBe(true)
  expect(teamDuty(g,c,id)).toBeUndefined()
  expect(deskView(g).files).toEqual([])
  syncTeam(g,c)
  expect(()=>readFile(g,c.id,id)).toThrow()
  const worker=office(g,'承辦')
  expect(known(g,officer(worker),g.ventures.firms[0].source)).toEqual([])
  expect(JSON.stringify(c.entries)).not.toContain('隱名')
  expect(caseCandidates(g,work(g,[company]),'調查')).not.toContain(id)
})
test('主管與企業有利益衝突時也不能借交辦調閱。配偶經營和在職受聘各自判斷',()=>{
  const g=inspector('主管'),id=me(g).id,actor=firm('名義企業'),worker=office(g,'承辦')
  const c=work(g,[actor])
  c.stage='初核'
  assignCase(g,c,worker,'調查')
  expect(management(g,c,id)).toContain(worker)
  const employed=copy(g)
  const spouse=office(g,'審理')
  g.w.spouse=spouse
  ownCompany(g,actor,spouse)
  expect(management(g,c,id)).toEqual([])
  expect(deskView(g).dispatch).toEqual([])
  employed.ventures.jobs.push({id:actor,name:'受聘商號',from:g.w.t,source:c.origins[0].fact,pay:500,family:false,place:0,field:'財政'})
  expect(management(employed,employed.cases.files[c.id],id)).toEqual([])
})
test('派駐組長所見材料足以提報才提醒，提醒不會代送。只有新增職責或授權最後一期才再提醒',()=>{
  const g=inspector('派駐'),id=me(g).id
  const offer=visitView(g,id).offers.find(o=>o.label.endsWith('派駐'))!
  visitAction(g,offer.action,id)
  const v=g.patrol.rows[g.patrol.active[0]]
  const act=(mode:'查閱資料'|'接待群眾'|'提出報告')=>{
    const a=visitView(g,id).tasks.flatMap(task=>task.actions).find(o=>o.action.mode===mode)!
    visitAction(g,a.action,id)
  }
  expect(patrolReminders(g)).toBe(0)
  act('接待群眾')
  expect(patrolReminders(g)).toBe(0)
  act('查閱資料')
  expect(patrolReminders(g)).toBe(1)
  expect(v.phase).toBe('進駐')
  expect(g.log.at(-1)?.text).toContain('向派出機關提出報告')
  expect(patrolReminders(copy(g))).toBe(0)
  const waiting=copy(g)
  waiting.w.t=v.until-1
  expect(patrolReminders(waiting)).toBe(1)
  expect(patrolReminders(waiting)).toBe(0)
  act('提出報告')
  expect(v.phase).toBe('報告')
  expect(patrolReminders(g)).toBe(0)
})
test('兩份整改同時送達均有可回查提醒，未送出前不花公帑，不因讀檔或下期重問',()=>{
  const g=chief(true),t=g.w.t,actor=officer(me(g).id),budget=g.locals[0].budget
  for(const id of ['patrol/1','patrol/2']){
    const source=id+'/notice'
    record(g,{id:source,kind:'整改回饋',at:t,text:'已送達單位。',actors:[unit('巡視組'),actor]},[actor])
    g.patrol.rows[id]={id,kind:'巡視',sender:province[0],target:0,line:'黨紀',special:false,version:1,phase:'整改',
      from:t,next:t+1,until:t,folder:id,team:[],avoid:[],leads:[],transfers:[],seen:[],minutes:[source],public:[source],
      before:50,metric:'service',visits:0,round:0,feedbackDay:firstDay(t),correction:firstDay(t+3),calendar:'整改期限'}
    g.patrol.active.push(id)
    ;(g.patrol.byPlace[0]??=[]).push(id)
  }
  expect(patrolReminders(g)).toBe(2)
  expect(stopForNotice(g)).toBe(true)
  const rows=g.log.filter(l=>l.kind==='任務提醒')
  expect(rows.map(r=>g.book.facts[r.source!].links)).toEqual([['patrol/1/notice'],['patrol/2/notice']])
  expect(rows.every(r=>known(g,actor,r.source!)[0]?.how==='通知')).toBe(true)
  const replay=copy(g)
  replay.w.t=t+1
  expect(patrolReminders(replay)).toBe(0)
  expect(stopForNotice(replay)).toBe(false)
  replay.w.t=t+2
  expect(patrolReminders(replay)).toBe(2)
  expect(stopForNotice(replay)).toBe(true)
  expect(patrolReminders(replay)).toBe(0)
  expect(replay.locals[0].budget).toBe(budget)
  expect(replay.patrol.active.every(k=>replay.patrol.rows[k].planDay===undefined)).toBe(true)
})
test('保留席位時，快轉仍停在暫停履職及恢復履職的當期',()=>{
  const g=fresh(),p=me(g),t=g.w.t,seat=p.seat
  expect(seat).not.toBeNull()
  g.nextWork=t+24
  p.restrictions=[{scope:'履職',source:'核定停職',from:t+1,until:t+3}]
  step(g,{type:'advance',ticks:24})
  expect([g.w.t,p.seat,pending(g)]).toEqual([t+1,seat,null])
  const yearly=copy(g)
  step(yearly,{type:'advance',ticks:24})
  expect([yearly.w.t,me(yearly).seat]).toEqual([t+3,seat])
  for(let i=0;i<2;i++)step(g,{type:'advance',ticks:1})
  expect(JSON.stringify(yearly)===JSON.stringify(g)).toBe(true)
})
test('快轉跨過已授權的日常報告，下一次本人必決的時點、選項與逐期讀回一致',()=>{
  const direct=fresh()
  for(const area of domains)step(direct,{type:'order',area,mode:'委託日常'})
  direct.partyReview=4
  const fast=copy(direct)
  step(fast,{type:'advance',ticks:120})
  step(direct,{type:'advance',ticks:1})
  expect(pending(direct)).toBeNull()
  const replay=copy(direct)
  for(const branch of [direct,replay]){
    for(let i=0;i<6&&!pending(branch);i++)step(branch,{type:'advance',ticks:1})
    expect(branch.w.t).toBe(4)
    expect(branch.w.t).toBe(fast.w.t)
    expect(pending(branch)?.kind).toBe('組織')
    expect(pending(branch)).toEqual(pending(fast))
    expect(delegated(branch)).toEqual(delegated(fast))
    expect(delegated(branch)).toHaveLength(1)
    expect(branch.projects).toEqual(fast.projects)
    expect(branch.locals).toEqual(fast.locals)
    expect(branch.book.calendar).toEqual(fast.book.calendar)
  }
},20000)
test('羈押中無法聯繫原班子且精力不足時，仍能親自簽收，不補計績效、組織評價或精力',()=>{
  const g=fresh()
  step(g,{type:'advance',ticks:1})
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  const p=me(g),v=g.projects[0]
  g.w.t=v.due
  g.energy=1
  g.nextWork=g.partyReview=v.due+1
  p.custody={source:'先行羈押',kind:'在押',from:v.due}
  v.capacity=-1000
  scheduleEvents(g)
  const options=pending(g)!.options.filter(o=>!o.disabled)
  expect(options.map(o=>o.id)).toEqual(['file-receipt'])
  const before=[g.energy,p.merit,p.trust,g.locals[v.place].support]
  step(g,{type:'choose',id:'file-receipt'})
  expect(v.amendment?.action).toBe('file-receipt')
  expect([g.energy,p.merit,p.trust,g.locals[v.place].support]).toEqual(before)
  expect(pending(g)).toBeNull()
})
