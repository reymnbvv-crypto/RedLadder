import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {personalState} from '../packages/career/game.ts'
import {projectDecision,resolve,scheduleEvents,type Game} from '../packages/career/life.ts'
import {me,newSociety,type Society} from '../packages/career/society.ts'
import {policyView,policyDecision,policyEvidence,policyStep,proposePolicy,workOnPolicy} from '../packages/career/policy.ts'
import {boss,holder,index,regionId,type Seat} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {workAdvice} from '../packages/career/view.ts'
import {recordResult} from '../packages/career/officials/review.ts'
import dossiers from '../data/scenarios/portfolios.json' with {type:'json'}

let world:Society
beforeAll(()=>{world=newSociety(1979)},30000)
// 隔離試點，以同一份前史選取實際在任者，測試各席位即時可行使的權限。
function asOfficial(select:(s:Seat)=>boolean,place=0):Game{
  const s=structuredClone(world),w=s.w
  const post=index(w).byPlace[place].find(seat=>select(seat)&&holder(w,seat,false))
  if(!post)throw Error('缺少試點席位')
  w.player=post.person
  return {...s,...personalState(),start:defaults,joined:0,agenda:[],projects:[],visits:[],energy:85,insight:0,exhaustion:0,health:100,focus:'主持工作',schedule:[],
    nextWork:1,promise:-1,care:0,partyReview:14,exam:-1,documents:0,appraisal:'',reputation:0,log:[],briefing:'',ended:false}
}
function decide(g:Game,id:string){
  const option=g.agenda[0].options.find(opt=>opt.id===id&&!opt.disabled)
  if(!option)throw Error('選項不可用 '+id)
  resolve(g,option.id)
  g.agenda.shift()
}
const chief=(seat:Seat)=>seat.chief&&!seat.party
const secretary=(seat:Seat)=>seat.chief&&!!seat.party
function assign(g:Game,fund=1){
  const lead=policyView(g).leads.find(a=>a.field==='水利')!
  proposePolicy(g,{type:'policy',lead:lead.id,topic:'levee',fund})
}
// 在全國名冊的同一時點抽取真實席位，只控制待核期間的履職資格。
function national(){
  const g=asOfficial(chief)
  g.w=initialize(25,960,undefined,true)
  for(const q of g.locals)for(const k of Object.keys(q) as (keyof typeof q)[])q[k]=48
  g.w.player=index(g.w).byPlace[0].find(s=>s.field==='財政'&&s.grade===2)!.person
  return g
}
test('本級主持提醒按實際考察期間、提案資格及已安排的主持工作收起',()=>{
  const g=national(),p=me(g),t=g.w.t
  p.terms.at(-1)!.from=p.inGrade=t-18
  g.focus='實地調研'
  const advice=()=>workAdvice(g,{decision:null,active:true,policy:policyView(g)})
  expect(advice()?.proposal).toContain('本級主持')
  g.energy=1
  expect(advice()).toBeUndefined()
  g.energy=80
  proposePolicy(g,{type:'policy',topic:'audit',lead:policyView(g).leads[0].id,fund:1})
  expect(advice()).toBeUndefined()
  decide(g,'mandate-vote-0')
  expect(advice()?.host).toContain('本級還缺主持成果')
  const mandate=g.mandates![0]
  mandate.progress=100
  expect(advice()).toBeUndefined()
  g.projects.push({id:0,owner:p.id,seat:p.seat!,place:mandate.place,from:t,serial:1,due:t+1,
    supervisor:null,method:0,capacity:1,lead:true,followed:0})
  expect(advice()).toBeUndefined()
  g.projects[0].due=t+3
  expect(advice()?.host).toContain('再跟辦 3 期')
  g.projects.length=0
  mandate.progress=0
  g.schedule=['實地調研','主持工作','經營人脈']
  expect(advice()).toBeUndefined()
  g.schedule=[]
  recordResult(p,t-2,p.field,true,true,undefined,p.inGrade-1)
  recordResult(p,t-1,p.field,true,false)
  expect(advice()?.host).toBeTruthy()
  recordResult(p,t,p.field,true,true)
  expect(advice()).toBeUndefined()
})

test('送核後主管缺簽，不能代簽或扣款，同地別部門也不能替代，退回後可另案重提',()=>{
  const g=national(),w=g.w,p=me(g),q=g.locals[0]
  const action={type:'policy' as const,topic:'audit',lead:policyView(g).leads[0].id,fund:1}
  proposePolicy(g,action)
  const m=g.mandates![0],energy=g.energy
  const choices=()=>policyDecision(g,g.agenda[0]).options.filter(o=>!o.disabled).map(o=>o.id)
  const original=boss(w,p.id)!
  expect(choices()).toContain('mandate-vote-0')
  for(const a of w.people)if(a.grade>p.grade)a.restrictions=[{scope:'履職',from:w.t,until:w.t+1,source:'複核'}]
  expect(boss(w,p.id)).toBeUndefined()
  expect(choices()).toEqual(['mandate-return-0'])
  for(const id of ['mandate-vote-0','mandate-share-0'])expect(()=>resolve(g,id)).toThrow()
  const water=index(w).byPlace[0].find(s=>s.grade===3&&s.field==='水利')!
  w.people[water.person!].restrictions=[]
  expect(boss(w,p.id)?.id).toBe(water.person)
  expect(choices()).toEqual(['mandate-return-0'])
  resolve(g,'mandate-return-0')
  g.agenda.shift()
  expect([m.status,g.energy,q.budget]).toEqual(['退回',energy,48])
  expect(m.record.at(-1)?.value).toContain('無合資格主管')
  expect(g.log.some(row=>row.kind==='核閱')).toBe(false)
  expect(policyView(g).blocked).toContain('重新提案')
  w.t+=12
  proposePolicy(g,action)
  decide(g,'mandate-vote-1')
  expect(g.mandates![1].status).toBe('執行中')
  expect(g.log.find(row=>row.kind==='核閱')?.person).toBe(original.id)
  expect(q.budget).toBe(44)
})
test('主管領導職受限或轉辦監察不得核閱，恢復分工即撤下舊退回選項，按當任具名簽核',()=>{
  const g=national(),w=g.w,manager=boss(w,me(g).id)!
  proposePolicy(g,{type:'policy',topic:'audit',lead:policyView(g).leads[0].id,fund:1})
  const choices=()=>policyDecision(g,g.agenda[0]).options.filter(o=>!o.disabled).map(o=>o.id)
  for(const a of w.people)if(a!==manager&&a.grade>me(g).grade)a.restrictions=[{scope:'履職',from:w.t,until:w.t+1,source:'複核'}]
  manager.restrictions=[{scope:'領導職',from:w.t,until:w.t+1,source:'複核'}]
  expect(choices()).toEqual(['mandate-return-0'])
  manager.restrictions=[]
  manager.supervision={at:w.t,title:'協查'}
  expect(choices()).toEqual(['mandate-return-0'])
  delete manager.supervision
  expect(choices()).toEqual(['mandate-vote-0','mandate-share-0'])
  expect(()=>resolve(g,'mandate-return-0')).toThrow()
  // 原分管人離崗，改由現有主管核閱，並非重用開案當時的人名。
  manager.restrictions=[{scope:'履職',from:w.t,until:w.t+1,source:'複核'}]
  const next=w.people[index(w).byPlace[0].find(chief)!.person!]
  next.restrictions=[]
  expect(next.id).not.toBe(manager.id)
  decide(g,'mandate-share-0')
  expect(g.log.find(row=>row.kind==='核閱')?.person).toBe(next.id)
  expect(g.locals[0].budget).toBe(44)
  const m=g.mandates![0]
  me(g).restrictions=[{scope:'履職',from:w.t+1,until:w.t+2,source:'複核'}]
  w.t++
  policyStep(g)
  expect(m.receiver).toBeNull()
  expect(policyView(g).history[0].current).toBe(false)
  w.t++
  policyStep(g)
  expect(m.receiver).toBeUndefined()
  expect(policyView(g).history[0].current).toBe(true)
  expect(m.record.at(-1)?.label).toContain('復職')
})
test('全國局省長不提組織輪訓，省直正職只能依業務選人提案，送議後不足三人可退回',()=>{
  const g=national(),w=g.w,place=regionId('ah')
  const serve=(select:(s:Seat)=>boolean)=>{
    w.player=index(w).byPlace[place].find(select)!.person
    return policyView(g)
  }
  const party=serve(s=>s.grade===7&&s.field==='組織')
  expect(party.topics.map(o=>o.id)).toContain('cadres')
  expect(party.topics.map(o=>o.id)).not.toContain('levee')
  const governor=serve(s=>!s.party&&s.grade===8)
  expect(governor.topics.map(o=>o.id)).not.toContain('cadres')
  expect(()=>proposePolicy(g,{type:'policy',topic:'cadres',lead:governor.leads[0].id,fund:0})).toThrow()
  const finance=serve(s=>!s.party&&s.grade===6&&s.field==='財政')
  expect(finance.topics.map(o=>o.id)).not.toContain('levee')
  expect(finance.leads.length).toBeGreaterThan(0)
  expect(finance.leads.every(a=>a.field==='財政')).toBe(true)
  const foreign=governor.leads.find(a=>a.field!=='財政')!
  expect(()=>proposePolicy(g,{type:'policy',topic:'audit',lead:foreign.id,fund:0})).toThrow()
  proposePolicy(g,{type:'policy',topic:'audit',lead:finance.leads[0].id,fund:0})
  for(const a of finance.members.slice(2))w.people[a.id].restrictions=[{scope:'履職',from:w.t,until:w.t+1,source:'複核'}]
  expect(policyDecision(g,g.agenda[0]).options.filter(o=>!o.disabled).map(o=>o.id)).toEqual(['mandate-return-0'])
  expect(()=>resolve(g,'mandate-vote-0')).toThrow()
  resolve(g,'mandate-return-0')
  expect(g.locals[place].budget).toBe(48)
})
test('經辦人僅能選調研，交流期間不取得主官權限，省直只做部務協調',()=>{
  const g=asOfficial(s=>s.grade===0&&s.field==='農業')
  const v=policyView(g)
  expect(v.members).toHaveLength(0)
  expect(v.leads.map(p=>p.id)).toEqual([me(g).id])
  expect(v.funds.map(f=>f.cost)).toEqual([0])
  const action={type:'policy' as const,lead:me(g).id,topic:'grain',fund:0}
  expect(()=>proposePolicy(g,{...action,topic:'investment'})).toThrow()
  expect(()=>proposePolicy(g,{...action,fund:1})).toThrow()
  proposePolicy(g,action)
  decide(g,'mandate-vote-0')
  expect(policyView(g).budget).toBe(v.budget)
  expect(()=>proposePolicy(g,action)).toThrow('本任')
  const exchange=asOfficial(chief)
  me(exchange).assignment={kind:'掛職',place:2,seat:index(exchange.w).byPlace[2].find(chief)!.id,from:0,until:24}
  expect(policyView(exchange).blocked).toContain('回任')
  expect(()=>proposePolicy(exchange,action)).toThrow('回任')
  const province=asOfficial(s=>s.grade===5,world.locals.length-1)
  expect(policyView(province).role).toContain('部務協調')
})
test('半年施政只認實辦時段，個人調研可混排主持和調研，不受結算時的整期方針影響',()=>{
  const initial=asOfficial(s=>s.grade===0&&s.field==='農業')
  proposePolicy(initial,{type:'policy',lead:me(initial).id,topic:'grain',fund:0})
  decide(initial,'mandate-vote-0')
  function run(slots:number,focus:Game['focus']){
    const g=structuredClone(initial),m=g.mandates![0]
    g.focus=focus
    for(let at=1;at<=12;at++){
      if(at<=slots)workOnPolicy(g,at%2?'實地調研':'主持工作')
      g.w.t=at
      policyStep(g)
    }
    expect(m.record.at(-1)?.value).toContain('本期主持與調研共 '+slots+' 個時段')
    expect(m.slots).toBe(0)
    return m.progress
  }
  const base=run(0,'主持工作')
  expect(run(0,'實地調研')).toBe(base)
  expect(run(5,'實地調研')).toBe(base)
  expect(run(6,'休養調整')).toBe(base+1)
  expect(run(12,'照顧家庭')).toBe(base+2)
})
test('部門專案及班子案均只計主持，無履職資格期間不增加投入',()=>{
  const unit=asOfficial(s=>s.grade===1&&!s.party),board=asOfficial(chief)
  const v=policyView(unit)
  proposePolicy(unit,{type:'policy',lead:v.leads[0].id,topic:v.topics[0].id,fund:0})
  assign(board)
  for(const g of [unit,board]){
    decide(g,'mandate-share-0')
    const m=g.mandates![0]
    expect(m.status).toBe('執行中')
    workOnPolicy(g,'實地調研')
    workOnPolicy(g)
    expect(m.slots).toBe(1)
    me(g).assignment={kind:'掛職',place:2,seat:index(g.w).byPlace[2].find(chief)!.id,from:0,until:24}
    workOnPolicy(g)
    expect(m.slots).toBe(1)
  }
})
test('當任班子議事，配偶迴避，書記可承諾成效，行政首長可預留經費',()=>{
  const g=asOfficial(secretary)
  const members=policyView(g).members
  const spouse=members.find(a=>a.id!==me(g).id&&a.post.includes('部長'))!
  g.w.spouse=spouse.id
  const v=policyView(g)
  expect(v.members).toHaveLength(members.length-1)
  expect(v.leads.some(s=>s.id===spouse.id)).toBe(false)
  expect(()=>proposePolicy(g,{type:'policy',topic:'levee',lead:spouse.id,fund:1})).toThrow()
  assign(g)
  expect(g.agenda[0].kind).toBe('班子議事')
  expect(g.agenda[0].options.map(o=>o.id)).toContain('mandate-chair-0')
  decide(g,'mandate-chair-0')
  expect(g.mandates![0].votes.map(row=>row.id)).not.toContain(spouse.id)
  const local=asOfficial(chief)
  assign(local)
  expect(local.agenda[0].options.map(o=>o.id)).not.toContain('mandate-chair-0')
  expect(local.agenda[0].options.map(o=>o.id)).toContain('mandate-reserve-0')
})
test('表決有人保留仍可通過，跨年複驗並保留原任署名、預算及同版分支結果',()=>{
  const g=asOfficial(chief)
  const funds=g.locals[0].budget
  assign(g)
  const saved:Game=JSON.parse(JSON.stringify(g))
  const absent:Game=JSON.parse(JSON.stringify(g))
  for(const branch of [g,saved,absent]){
    expect(branch.locals[0].budget).toBe(funds)
    decide(branch,'mandate-share-0')
    const m=branch.mandates![0]
    expect(m.status).toBe('執行中')
    expect(m.votes.filter(v=>v.support).length).toBeGreaterThan(m.votes.length/2)
    expect(branch.locals[0].budget).toBe(funds-m.cost)
    expect(policyEvidence(branch,m.seat)).toBe(0)
    for(let at=1;at<=m.due;at++){
      if(branch!==absent)workOnPolicy(branch)
      branch.w.t=at
      policyStep(branch)
      if(at===36)decide(branch,'mandate-field-0')
    }
    if(branch===absent){
      expect(m.status).toBe('未達標')
      expect(policyEvidence(branch,m.seat)).toBe(0)
      expect(m.record.some(r=>r.value.includes('協調延誤'))).toBe(true)
      continue
    }
    expect(m.status).toBe('達標')
    expect(policyEvidence(branch,m.seat)).toBeGreaterThan(0)
    expect(branch.w.people[m.lead].results?.at(-1)).toEqual([m.due,'水利',true,true])
    expect(branch.network?.ties[m.lead]?.events[0]?.kind).toBe('提攜')
    branch.w.t+=72
    expect(policyEvidence(branch,m.seat)).toBe(0)
  }
  expect(g.mandates).toEqual(saved.mandates)
})
test('按承辦人專長預選，會前合併重複關切、列出來源，投票結果不洩漏',()=>{
  const g=asOfficial(chief)
  for(const lead of policyView(g).leads)g.w.people[lead.id].field='農業'
  const other=policyView(g).leads.find(p=>p.field!=='水利')!
  g.w.people[other.id].field='水利'
  const v=policyView(g),issue=v.topics.find(t=>t.id==='levee')!
  expect(issue.recommended).toBe(other.id)
  const members=v.members.filter(p=>p.id!==me(g).id)
  for(const p of members)g.w.people[p.id].goal='安穩任滿'
  g.w.people[members.at(-1)!.id].goal='培養後進'
  proposePolicy(g,{type:'policy',lead:other.id,topic:issue.id,fund:1})
  const remarks=g.agenda[0].facts.filter(f=>f.label==='會前意見')
  expect(remarks).toHaveLength(2)
  expect(remarks[0].value).toContain('應急經費')
  expect(remarks[1].value).toContain('具名負責')
  for(const p of members)expect(remarks.some(f=>f.value.includes(p.name))).toBe(true)
  expect(g.mandates![0].votes).toEqual([])
})
test('本人兼任承辦人時，調離同時留下接續與承辦分工',()=>{
  const g=asOfficial(s=>s.grade===0&&s.field==='農業')
  const p=me(g),w=g.w
  proposePolicy(g,{type:'policy',lead:p.id,topic:'grain',fund:0})
  decide(g,'mandate-vote-0')
  const m=g.mandates![0],other=index(w).byPlace[1].find(s=>s.grade===0&&holder(w,s,false))!
  const next=w.people[other.person!]
  w.t=1
  next.seat=m.seat;w.seats[m.seat].person=next.id
  p.seat=other.id;other.person=p.id
  for(const official of [next,p]){
    official.terms.at(-1)!.to=1
    official.terms.push({seat:official.seat!,from:1,reason:'平調'})
  }
  policyStep(g)
  expect(m.receiver).toBe(next.id)
  expect(m.operator).toBe(next.id)
  expect(m.record.filter(r=>r.label.endsWith('分工'))).toHaveLength(1)
  expect(m.record.filter(r=>r.label.endsWith('接續'))).toHaveLength(1)
})
test('財力不足可使提案退回，退回不扣地方經費，半年後才能重提',()=>{
  const g=asOfficial(chief)
  const max=policyView(g).funds.at(-1)!.cost
  g.locals[0].budget=max
  for(const a of policyView(g).members)g.w.people[a.id].goal='安穩任滿'
  assign(g,2)
  decide(g,'mandate-vote-0')
  expect(g.mandates![0].status).toBe('退回')
  expect(g.locals[0].budget).toBe(max)
  expect(policyView(g).blocked).toContain('重新提案')
  g.w.t=12
  expect(policyView(g).blocked).toBe('')
})
test('跨地交接時由接任者接續，原提案人無權督辦，結果計在原任地',()=>{
  const g=asOfficial(chief)
  assign(g)
  decide(g,'mandate-share-0')
  const m=g.mandates![0],w=g.w,p=me(g)
  const next=index(w).byPlace[1].find(chief)!,replacement=w.people[next.person!]
  const before=structuredClone(g.locals[1])
  w.t=1
  w.seats[m.seat].person=replacement.id
  replacement.seat=m.seat
  replacement.terms.at(-1)!.to=1
  replacement.terms.push({seat:m.seat,from:1,reason:'平調'})
  next.person=p.id
  p.seat=next.id
  p.terms.at(-1)!.to=1
  p.terms.push({seat:next.id,from:1,reason:'平調'})
  for(;w.t<=m.due;w.t++)policyStep(g)
  expect(m.receiver).toBe(replacement.id)
  expect(m.record.some(r=>r.value.includes(replacement.name))).toBe(true)
  expect(m.owner).toBe(p.id)
  expect(g.agenda).toHaveLength(0)
  expect(g.locals[1]).toEqual(before)
  expect(p.results?.at(-1)?.[0]).toBe(m.due)
})
test('同時回查兩地舊卷時，補救按唯一案號生效，不污染另一地',()=>{
  const g=asOfficial(chief)
  const p=me(g)
  g.nextWork=300
  g.w.t=36
  for(const place of [0,1])g.projects.push({
    serial:place+1,id:place,from:1,due:36,seat:p.seat!,place,owner:p.id,
    supervisor:null,method:0,capacity:-100,lead:true
  })
  scheduleEvents(g)
  const before=g.locals.map(q=>q.support)
  decide(g,'field')
  expect(g.locals[0].support).toBe(before[0]+4)
  expect(g.locals[1].support).toBe(before[1])
  decide(g,'correct')
  expect(g.projects.map(s=>s.amendment?.action)).toEqual(['field','correct'])
})
test('後期連續二十份日常卷宗優先派未見題目，年代外的開局題不混入',()=>{
  const g=asOfficial(chief)
  g.w.t=(2012-1979)*24
  for(let i=0;i<20;i++){
    scheduleEvents(g)
    decide(g,g.agenda[0].options[0].id)
    const signed=g.projects.at(-1)!
    signed.result='達標'
    const year=1979+Math.floor(g.w.t/24)
    expect(dossiers[signed.id].fromYear).toBeLessThanOrEqual(year)
    expect(dossiers[signed.id].toYear).toBeGreaterThanOrEqual(year)
    g.w.t=g.nextWork
  }
  expect(new Set(g.projects.map(row=>row.id)).size).toBe(20)
},30000)
test('全題庫在各自年代皆能派案，三種具體作法、代價及現場情報都可用',()=>{
  const g=asOfficial(chief)
  const findings=new Set<string>()
  expect(dossiers.length).toBeGreaterThanOrEqual(45)
  for(const [id,d] of dossiers.entries()){
    g.w.t=g.nextWork=Math.max(1,(d.fromYear-1979)*24)
    // 把其餘題目記為已見，使目標成為唯一未見題目，不改選案規則。
    g.projects=dossiers.flatMap((_,i)=>i===id?[]:[{id:i,serial:i+1,seat:me(g).seat!,place:0,owner:me(g).id,
      from:0,due:0,result:'達標',supervisor:null,method:0,capacity:60,lead:true}])
    const plans=d.plans
    if(!Array.isArray(plans))throw Error('缺少三項處置')
    expect(plans).toHaveLength(3)
    for(const plan of plans){
      for(const key of [plan.needs,plan.gain,plan.risk])expect(g.locals[0]).toHaveProperty(key)
      expect(plan.gain).not.toBe(plan.risk)
      findings.add(plan.finding)
    }
    g.insight=2
    scheduleEvents(g)
    expect(g.insight).toBe(1)
    const item=g.agenda.shift()!
    expect(item.title).toBe(d.title)
    expect(item.options.map(o=>o.id)).toEqual([0,1,2].map(k=>'work-'+id+'-'+k))
    expect(item.options.every((o,k)=>!o.disabled&&o.detail.includes(plans[k].story)&&o.cost&&o.forecast&&o.condition)).toBe(true)
    expect(plans.some(x=>item.facts.some(f=>f.value.includes(x.finding)))).toBe(true)
  }
  expect(findings.size).toBe(dossiers.length*3)
},30000)
function grain(){
  const g=asOfficial(s=>s.grade===0&&s.field==='農業')
  g.w.t=1
  me(g).field='農業'
  me(g).merit=me(g).skill=me(g).trust=60
  return g
}
test('同一民意案與同一批人，服務和就業條件相反時，甲乙得失也反轉',()=>{
  const base=grain()
  for(const services of [true,false]){
    const branches=[structuredClone(base),structuredClone(base)]
    for(const [k,g] of branches.entries()){
      const q=g.locals[0]
      q.service=services?90:10
      q.work=services?10:90
      const before={...q}
      scheduleEvents(g)
      expect(g.agenda[0].facts.find(f=>f.label==='首要壓力')?.value).toBe('民意支持')
      expect(g.agenda[0].options[services?1:0].condition).toContain('不足')
      decide(g,'work-0-'+k)
      if(k===0){
        expect(q.stability).toBeGreaterThan(before.stability)
        expect(q.economy).toBeLessThan(before.economy)
      }else{
        expect(q.stability).toBeLessThan(before.stability)
        expect(q.economy).toBeGreaterThan(before.economy)
      }
    }
    expect(branches[0].projects[0].capacity>branches[1].projects[0].capacity).toBe(services)
  }
})
test('實地調研先查明本案隱患，無情報仍遇同一事實，低精力另損工作品質',()=>{
  const informed=grain(),blind=structuredClone(informed),tired=structuredClone(informed)
  informed.insight=1
  tired.energy=29
  for(const g of [informed,blind,tired])scheduleEvents(g)
  expect(informed.insight).toBe(0)
  expect(blind.agenda[0].facts.at(-1)?.value).toContain('尚未核實')
  expect(tired.agenda[0].facts.at(-1)?.label).toBe('精力不濟')
  const hints=dossiers[0].plans
  if(!Array.isArray(hints))throw Error('缺案情')
  const hazard=hints.findIndex(x=>informed.agenda[0].facts.at(-1)?.value.includes(x.finding))
  expect(hazard).toBeGreaterThanOrEqual(0)
  for(const g of [informed,blind,tired])decide(g,'work-0-'+hazard)
  expect(blind.projects).toEqual(informed.projects)
  expect(tired.projects[0].capacity).toBeLessThan(blind.projects[0].capacity)
  const loaded:Game=JSON.parse(JSON.stringify(informed))
  for(const g of [informed,blind,loaded]){
    g.w.t=g.projects[0].due
    scheduleEvents(g)
    expect(g.log.find(r=>r.kind==='復核')?.text).toContain(hints[hazard].finding)
  }
  expect(loaded.projects).toEqual(informed.projects)
})
test('同一份試點材料在科員及縣長手上，分工改變預算、精力與具名責任',()=>{
  const clerk=grain(),mayor=asOfficial(chief)
  mayor.w.t=clerk.w.t
  me(mayor).field='農業'
  me(mayor).skill=me(clerk).skill
  for(const g of [clerk,mayor])scheduleEvents(g)
  expect(clerk.agenda[0].body).toContain('擬具報告送核')
  expect(mayor.agenda[0].body).toContain('統籌預算並提案')
  expect(clerk.agenda[0].options[0].condition).toContain('分工對口')
  expect(mayor.agenda[0].options[0].condition).not.toContain('分工對口')
  for(const g of [clerk,mayor])decide(g,'work-0-0')
  expect(clerk.energy).toBeGreaterThan(mayor.energy)
  expect(clerk.locals[0].budget).toBeGreaterThan(mayor.locals[0].budget)
  expect(clerk.projects[0].capacity).toBeGreaterThan(mayor.projects[0].capacity)
  expect(clerk.projects[0].lead).toBe(false)
  expect(mayor.projects[0].lead).toBe(true)
})

test('財力變動重算應急經費與縮編，交接後退回不會動支原地預算',()=>{
  const g=asOfficial(chief)
  assign(g)
  const original=g.agenda[0],q=g.locals[0],m=g.mandates![0]
  const options=()=>policyDecision(g,original).options
  q.budget=m.cost
  expect(options().find(o=>o.id==='mandate-reserve-0')?.disabled).toContain('財力不足')
  expect(()=>resolve(g,'mandate-reserve-0')).toThrow()
  q.budget+=3
  expect(options().find(o=>o.id==='mandate-reserve-0')?.disabled).toBeUndefined()
  q.budget=m.cost-1
  expect(options().filter(o=>!o.disabled).map(o=>o.id)).toEqual(['mandate-trim-0'])
  me(g).assignment={kind:'掛職',place:2,seat:index(g.w).byPlace[2].find(chief)!.id,from:0,until:24}
  expect(options().filter(o=>!o.disabled).map(o=>o.id)).toEqual(['mandate-return-0'])
  expect(()=>resolve(g,'mandate-trim-0')).toThrow()
  resolve(g,'mandate-return-0')
  expect([q.budget,m.status]).toEqual([m.cost-1,'退回'])
})

test('任中督辦須留足八點精力，拒絕送件不會增加進度',()=>{
  const g=asOfficial(chief)
  assign(g)
  decide(g,'mandate-share-0')
  for(let t=1;t<=36;t++){g.w.t=t;policyStep(g)}
  const m=g.mandates![0],progress=m.progress
  g.energy=7
  expect(policyDecision(g,g.agenda[0]).options[0].disabled).toContain('8 點')
  expect(()=>resolve(g,'mandate-field-0')).toThrow()
  expect([m.progress,g.energy]).toEqual([progress,7])
  g.energy=8
  decide(g,'mandate-field-0')
  expect(g.energy).toBe(0)
  expect(m.progress).toBeGreaterThan(progress)
})


test('選戶與救濟保留完整敘事，民意只影響執行，預期和回執按同一案結算',()=>{
  const g=grain(),q=g.locals[0]
  Object.assign(q,{support:57,budget:49,service:65,stability:56})
  g.energy=84
  scheduleEvents(g)
  const d=g.agenda[0],view=()=>projectDecision(g,d).options[2]
  expect(view()).toMatchObject({
    id:'work-0-2',detail:'由生產隊長決定試點名單，另派幹部核實缺糧戶，優先保障基本口糧。',
    condition:'民意支持 57，略利執行，分工對口',
    cost:'地方財力 49 → 47 點 · 精力 84 → 77 點',
    forecast:'公共服務 ↑↑ · 社會穩定 ↓'
  })
  // 查驗前的隱患和世界種子不可左右預覽。臨時用掉精力或地方達標則要即時更正。
  const original=view()
  g.w.seed++
  expect(view()).toEqual(original)
  q.stability=0;q.service=100;g.energy=1
  expect(view().forecast).toBe('公共服務 持平 · 社會穩定 持平')
  expect(view().risk).toContain('仍不足')
  q.stability=56;q.service=65;g.energy=84
  expect(view().risk).toBeUndefined()
  decide(g,'work-0-2')
  expect([q.budget,g.energy,q.support,q.service,q.stability]).toEqual([47,77,57,69,55])
  expect(g.briefing).toContain('地方財力 49 → 47 點、精力 84 → 77 點。公共服務 65 → 69 點、社會穩定 56 → 55 點')
})

test('地方債務改善向下、風險向上，財力耗盡或指標觸頂後按實際幅度顯示',()=>{
  const g=grain(),q=g.locals[0]
  const preview=(id:number)=>projectDecision(g,{
    kind:'施政',title:'',body:'',topic:'portfolio.'+id,facts:[],
    options:[{id:'work-'+id+'-0',title:'',detail:''}]
  }).options[0]
  q.budget=50;q.debt=23
  expect(preview(2).forecast).toContain('地方債務 ↓↓')
  expect(preview(1).forecast).toContain('地方債務 ↑↑')
  q.budget=0;q.debt=1
  expect(preview(2).forecast).toContain('地方債務 ↓ ·')
  expect(preview(2).risk).toContain('只能縮減執行')
  q.debt=100
  expect(preview(1).forecast).toContain('地方債務 持平')
})

test('班子送議區分已用精力、核准後動支、應急預留及退回仍計的回訪',()=>{
  const g=asOfficial(chief),q=g.locals[0]
  q.budget=55
  assign(g)
  const m=g.mandates![0],d=policyDecision(g,g.agenda[0]),option=(name:string)=>d.options.find(o=>o.id==='mandate-'+name+'-0')!
  expect(d.facts.find(f=>f.key==='proposal')!.value).toContain('精力 85 → 79 點')
  expect(option('vote').cost).toBe('通過後 地方財力 55 → '+(55-m.cost)+' 點')
  expect(option('reserve').cost).toBe('通過後 地方財力 55 → '+(55-m.cost-3)+' 點')
  expect(option('reserve').next).toContain('款內預留 3 點')
  expect(option('share').cost).toContain('精力 79 → 75 點（退回仍計）')
  expect([q.budget,g.energy,m.votes.length]).toEqual([55,79,0])
  decide(g,'mandate-share-0')
  expect(g.energy).toBe(75)
  expect(q.budget).toBe(m.status==='執行中'?55-m.cost:55)
  expect(m.record.some(r=>r.value.includes('精力 79 → 75 點'))).toBe(true)
})
