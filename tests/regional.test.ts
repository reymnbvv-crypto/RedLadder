import {expect,test} from 'vitest'
import {defaults,scenarios,type Setup} from '../packages/career/api.ts'
import {parseAction,pending,start,step,visiting} from '../packages/career/game.ts'
import {home,me,town} from '../packages/career/society.ts'
import {sceneWorld} from '../packages/career/scenes.ts'
import {regionView,workStep} from '../packages/career/leadership.ts'
import {resolve,scheduleEvents} from '../packages/career/life.ts'
import {canDirect,concern,hiddenRisk,operatives,responsibility,selectTopic,story,topicOf} from '../packages/career/works.ts'
import {policyView} from '../packages/career/policy.ts'
import {inspectionPost} from '../packages/career/inspectionCareer.ts'
import {type Game} from '../packages/career/life.ts'
import {index} from '../packages/career/officials.ts'
import {contactActions} from '../packages/career/network.ts'
import {date,roll,span} from '../packages/career/time.ts'
import {choose as strategyChoice,routine} from '../tools/career/strategy.ts'
import dossiers from '../data/scenarios/portfolios.json' with {type:'json'}
import topics from '../data/scenarios/policy.json' with {type:'json'}
import stories from '../data/scenarios/works.json' with {type:'json'}

const sample=(scenario:Setup['scenario']='takeover')=>start({...defaults,scenario,year:1991,married:true})
const copy=(g:Game):Game=>JSON.parse(JSON.stringify(g))
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
function walk(g:Game,end:number){
  while(g.w.t<end&&!g.ended){
    const d=pending(g)
    if(d)choose(g,d.options.find(o=>!o.disabled)!.id)
    else step(g,{type:'advance',ticks:end-g.w.t})
  }
}
test('接任沿用當地既有工程、原住址、家庭、年結和資產，開卷、查清冊不修改歷史',()=>{
  const base=sceneWorld()
  for(const id of scenarios){
    const g=sample(id),p=me(g),f=home(g)
    const before=base.families[p.id]
    expect(g.start.married).toBe(!!before.spouse)
    expect({...f,arrangement:null}).toEqual({...before,arrangement:null})
    expect(p.entered).toBe(base.w.people[p.id].entered)
    expect(g.works.length).toBe(base.works.length+Number(id==='hazard'))
    expect(g.works.slice(0,base.works.length).map(v=>[v.author,v.chair,v.place,v.loan,v.progress])).toEqual(base.works.map(v=>[v.author,v.chair,v.place,v.loan,v.progress]))
    if(id==='hazard'){
      const v=g.works.at(-1)!
      expect(v.author).toBe(p.id)
      expect(v.from).toBe(g.joined)
      expect(v.contract?.warnings?.length).toBe(1)
      expect(v.contract?.damage).toBeUndefined()
    }
    const snapshot=JSON.stringify(g.works)
    regionView(g)
    expect(JSON.stringify(g.works)).toBe(snapshot)
  }
},90000)
test('原工程已有換手與借款，簽收後才可處置，親辦與委派按時段、證據及警報分責',()=>{
  const g=sample(),v=g.works.find(v=>v.player?.follow)!
  expect(v.manager).toBe(me(g).id)
  expect(v.chair).not.toBe(v.manager)
  expect(v.loan).toBeGreaterThan(0)
  expect(v.transfers?.some(x=>x[1]===v.manager)).toBe(true)
  expect(regionView(g).cards.find(c=>c.id===v.id)?.facts.at(-2)?.value).toBe('尚未查核')
  const direct=parseAction({type:'works',mode:'direct',id:v.id})
  expect(()=>step(g,direct)).toThrow('先答覆')
  choose(g,'ack')
  const a=copy(g),b=copy(g),owner=me(g)
  const qualified=operatives(g,v,owner).find(p=>p.id!==v.executor&&p.field===topicOf(v).field)!
  expect(qualified).toBeDefined()
  expect(()=>step(g,{type:'works',mode:'assign',id:v.id,person:owner.id})).toThrow('分工')
  expect(g.visits).toHaveLength(0)
  step(a,{type:'works',mode:'inspect',id:v.id})
  expect(regionView(a).cards.find(c=>c.id===v.id)?.facts.at(-2)?.value).toBe(concern(v))
  step(a,direct)
  expect(a.visits).toHaveLength(2)
  expect(a.energy).toBe(g.energy-16)
  step(b,{type:'works',mode:'assign',id:v.id,person:qualified.id})
  expect(b.works[v.id].executor).toBe(qualified.id)
  expect(()=>step(b,direct)).toThrow('調整分工')
  const replay=copy(b)
  for(const path of [a,b,replay]){
    walk(path,g.w.t+1)
    expect(pending(path)?.kind).toBe('中期查驗')
    choose(path,(path===a?'rectify-':'retain-')+v.id)
    walk(path,v.end+7)
    expect(path.works[v.id].done).toBeDefined()
    expect(path.works[v.id].author).toBe(v.author)
  }
  expect(b.works).toEqual(replay.works)
  expect(b.locals).toEqual(replay.locals)
  expect(a.works[v.id].pass).toBe(true)
  expect(b.works[v.id].pass).toBe(false)
  expect(responsibility(b.works[v.id])).toContain('警報')
  expect(savedResult(a,v.id)).toContain('親辦')
  walk(a,a.works[v.id].done!+48)
  expect(a.works[v.id].later).toBeDefined()
  expect(a.log.some(l=>l.text.includes('任後回查')&&l.text.includes(story(v).name))).toBe(true)
},90000)
function savedResult(g:Game,id:number){
  return regionView(g).cards.find(c=>c.id===id)!.history.map(h=>h.value).join(' ')
}
test('離任失去調度權，只有往來過的舊部可受託，拒絕後不能重抽',()=>{
  const g=sample()
  choose(g,'ack')
  const p=me(g),v=g.works.find(v=>v.player?.follow)!,old=town(g)
  const b=operatives(g,v,p).find(b=>b.id!==v.executor)!
  step(g,{type:'works',mode:'assign',id:v.id,person:b.id})
  const dest=(old+1)%18,seat=index(g.w).byPlace[dest][0]
  p.assignment={place:dest,seat:seat.id,from:g.w.t,until:g.w.t+12,kind:'掛職'}
  workStep(g,old)
  expect(canDirect(g,v,p)).toBe(false)
  expect(()=>step(g,{type:'works',id:v.id,mode:'direct'})).toThrow('無權')
  expect(v.manager).not.toBe(p.id)
  const operator=v.executor
  b.trust=0;b.goal='安穩任滿'
  step(g,{type:'works',id:v.id,mode:'appeal'})
  expect(v.player?.advice).toContain('婉拒')
  expect(v.executor).toBe(operator)
  expect(()=>step(g,{type:'works',id:v.id,mode:'appeal'})).toThrow('無權')
},90000)
test('16 個主題均有適用年代、三案及查核原件，調研不會重抽，基層只有建議權',()=>{
  const g=start({...defaults,party:true}),p=me(g)
  expect(Object.keys(stories).sort()).toEqual(topics.map(x=>x.id).sort())
  for(const d of Object.values(stories)){
    expect(new Set(d.plans).size).toBe(3)
    expect(d.find).not.toBe(d.clear)
    expect(d.plans[d.weak]).toBeTruthy()
    expect(d.turn&&d.repair&&d.after).toBeTruthy()
  }
  const seen=new Set<number>()
  const base=g.w.t
  for(let t=0;t<=24*50;t+=2){
    g.w.t=t
    const i=selectTopic(g,town(g),p,true,topics[(t/2)%topics.length].field)!
    seen.add(i)
    expect(topics[i].from).toBeLessThanOrEqual(1979+Math.floor(t/24))
    expect(topics[i].to).toBeGreaterThanOrEqual(1979+Math.floor(t/24))
  }
  expect(seen.size).toBe(topics.length)
  g.w.t=base
  while(pending(g)?.kind!=='重大卷宗'&&g.w.t<120){
    const d=pending(g)
    if(d)choose(g,d.options.find(o=>!o.disabled)!.id)
    else step(g,{type:'advance',ticks:1})
  }
  // 另建受控分支，挑選在債務 30 和 35 之間會翻轉的案子。兩次判斷都走真正的收件流程。
  const branch=copy(g),place=town(branch),local=branch.locals[place]
  local.debt=30
  for(let seed=0;seed<2000;seed++){
    branch.agenda=[];branch.w.seed=seed
    workStep(branch,place)
    const file=branch.agenda[0].original!
    if(roll(seed,place,branch.w.t,350+file.topic,100)===50)break
  }
  const savedFile=branch.agenda[0].original!
  expect(savedFile.fault).toBe(false)
  choose(branch,'survey-'+savedFile.topic)
  local.debt=35
  expect(hiddenRisk(branch,place,savedFile.topic)).toBe(true)
  choose(branch,pending(branch)!.options[0].id)
  expect(branch.works.at(-1)!.fault).toBe(false)
  expect(branch.works.at(-1)!.originalFile!.local.debt).toBe(30)
  const research=pending(g)!.options.find(o=>o.id.startsWith('survey-'))!
  const i=Number(research.id.split('-')[1])
  const expected=hiddenRisk(g,town(g),i),original=g.agenda[0].original!
  const decision=pending(g)!
  expect(decision).not.toHaveProperty('original')
  expect(decision.facts.some(f=>f.label==='查核筆錄')).toBe(false)
  expect(research.detail).toContain('30')
  g.energy=29
  const clues=g.insight
  expect(()=>choose(g,research.id)).toThrow('不具備條件')
  expect([g.insight,g.energy]).toEqual([clues,29])
  g.energy=30
  g.agenda.push({kind:'家事',title:'另一件事',body:'',facts:[],options:[{id:'ack',title:'確認',detail:''}]})
  const q=g.locals[town(g)],debt=q.debt
  q.debt=expected?0:100
  choose(g,research.id)
  expect([g.insight,g.energy]).toEqual([clues-1,25])
  expect(pending(g)?.title).toBe(decision.title)
  expect(pending(g)?.facts.slice(0,decision.facts.length)).toEqual(decision.facts)
  expect(pending(g)?.options.some(o=>o.id===research.id)).toBe(false)
  expect(()=>choose(g,decision.options[0].id)).toThrow()
  const evidence=pending(g)!.facts.find(f=>f.label==='查核筆錄')!.value
  const saved=copy(g)
  for(const path of [g,saved])choose(path,pending(path)!.options[0].id)
  expect(pending(g)?.title).toBe('另一件事')
  const v=g.works.find(v=>v.player?.consulted)!
  expect(saved.works[v.id]).toEqual(v)
  expect(v.originalFile).toEqual({...original,checked:g.w.t})
  expect(v.originalFile!.local.debt).toBe(debt)
  expect(v.fault).toBe(expected)
  expect(concern(v)).toBe(evidence)
  expect(canDirect(g,v,p)).toBe(false)
  expect(g.projects).toHaveLength(2)
},60000)
test('春荒三案的提示與查驗依核定方案，地方借款和最初建議都不能當借糧單',()=>{
  const g=start({...defaults,year:1979,major:'農業',party:true})
  for(let i=0;i<2;i++){
    g.w.t=g.nextWork
    scheduleEvents(g)
    while(g.agenda.length){
      resolve(g,g.agenda[0].options[0].id)
      g.agenda.shift()
    }
  }
  const place=town(g)
  Object.assign(g.locals[place],{safety:0,work:90,budget:90,support:90,service:90})
  workStep(g,place)
  const d=pending(g)!
  expect(d.title).toBe(stories.grain.name)
  const tips=d.options.slice(0,3).map(o=>o.detail)
  expect(tips[0]).toContain('舊冊')
  expect(tips[1]).toContain('翻曬')
  expect(tips[2]).toContain('秋收後歸還')
  choose(g,d.options[2].id)
  const v=g.works.at(-1)!
  expect(v.player?.proposed).toBe(2)
  // 對照同一卷三種核定結果。另有財政借款，只有第三案涉及糧食歸還。
  v.loan=7
  v.warned=++g.w.t
  for(const [plan,word] of ['補報名單','逐戶過秤','催還借糧'].entries()){
    v.plan=plan
    delete v.player!.alert
    g.agenda=[]
    workStep(g,place)
    const review=pending(g)!
    expect(review.kind).toBe('中期查驗')
    expect(review.body).toContain(word)
    expect(review.body).toContain(stories.grain.plans[plan])
    expect(review.body.includes('還借糧')).toBe(plan===2)
    expect(savedResult(g,v.id)).toContain(word)
  }
})
test('主持工作消耗精力，長期過勞會降上限，改排休養逐期回復',()=>{
  const g=start({...defaults,party:true})
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
  walk(g,26)
  expect(g.energy).toBeLessThan(30)
  expect(g.exhaustion).toBeGreaterThanOrEqual(4)
  expect(g.health).toBeLessThan(100)
  step(g,{type:'plan',focus:'休養調整',schedule:[]})
  walk(g,50)
  expect(g.exhaustion).toBe(0)
  expect(g.health).toBe(100)
  expect(g.energy).toBeGreaterThan(75)
},45000)
test('來安工業分工完整送議可退回，縮編才通過，個案仍按原班人員實際表決',()=>{
  const g=sample('policy'),view=policyView(g),lead=view.topics.find(a=>a.id==='township')!.recommended!
  const opened=g.w.t
  expect(inspectionPost(g,lead)).toBeUndefined()
  step(g,{type:'policy',topic:'township',lead,fund:2})
  const b=copy(g)
  choose(g,'mandate-vote-0')
  choose(b,'mandate-trim-0')
  expect(g.mandates![0].status).toBe('退回')
  expect(b.mandates![0].status).toBe('執行中')
  expect(g.mandates![0].votes.map(v=>v.id)).toEqual(b.mandates![0].votes.map(v=>v.id))
  // 次期轉入監察後保留原署名，不能再按原行政職務累積承辦或主持政績。
  const m=b.mandates![0]
  for(const t of [opened+1,opened+2]){
    walk(b,t)
    expect(inspectionPost(b,lead)).toMatchObject({from:opened+1,track:'監察'})
    expect(m).toMatchObject({lead,status:'執行中',operator:null,work:[]})
    expect(m.record.filter(row=>row.label.endsWith('分工'))).toHaveLength(1)
  }
},60000)

test('查驗按案件所在地重驗財力、時段、過勞、線索與職權，失效點擊無副作用',()=>{
  const g=sample()
  choose(g,'ack')
  walk(g,g.w.t+1)
  const v=g.works.find(v=>v.player?.follow)!,q=g.locals[v.place]
  const option=(name:string)=>pending(g)!.options.find(o=>o.id===name+'-'+v.id)!
  g.agenda=[];delete v.player!.alert
  g.energy=2;q.budget=2;g.insight=0
  workStep(g,town(g))
  expect(option('reserve').disabled).toContain('預備費')
  expect(option('rectify').disabled).toContain('精力')
  g.energy=80;q.budget=50
  expect(option('reserve').disabled).toBeUndefined()
  expect(option('rectify').disabled).toBeUndefined()
  expect(option('auditwork').disabled).toContain('線索')
  g.insight=2;g.energy=29
  expect(option('auditwork').disabled).toContain('30')
  g.energy=30;g.visits=[1,2,3]
  expect(option('auditwork').disabled).toContain('時段')
  expect(()=>choose(g,'auditwork-'+v.id)).toThrow()
  expect([g.energy,g.insight]).toEqual([30,2])
  g.visits=[]
  expect(option('auditwork').disabled).toBeUndefined()
  const from=g.w.t,place=(v.place+1)%18,seat=index(g.w).byPlace[place][0].id
  me(g).assignment={place,seat,from,until:from+12,kind:'掛職'}
  for(const funds of [0,50]){
    g.locals[place].budget=funds
    expect(option('reserve').disabled).toContain('處置權')
    expect(pending(g)?.facts.find(f=>f.label==='地方財力')?.value).toBe('50 點')
    expect(()=>choose(g,'reserve-'+v.id)).toThrow()
    expect([g.energy,q.budget,g.locals[place].budget,v.response]).toEqual([30,50,funds,undefined])
  }
  choose(g,'return-file')
  expect(g.agenda).toHaveLength(0)
},60000)

test.each([[22,3],[24,4]])('第 %i 期提案及兩次請益後餘 %i 點，須足四點才能回訪，仍可照原案送議',(at,left)=>{
  const g=start({...defaults,party:true})
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
  walk(g,at)
  while(pending(g))choose(g,pending(g)!.options.find(o=>!o.disabled)!.id)
  const view=policyView(g),topic=view.topics[0]
  step(g,{type:'policy',topic:topic.id,lead:topic.recommended??view.leads[0].id,fund:view.funds[0].id})
  const share=()=>pending(g)!.options.find(o=>o.id.startsWith('mandate-share-'))!
  expect(share().disabled).toBeUndefined()
  for(let i=0;i<2;i++){
    const id=g.contacts.find(id=>!visiting(g,id)&&contactActions(g,id).some(o=>!o.disabled&&o.id==='請益'))!
    step(g,{type:'visit',id,intent:'請益'})
  }
  expect(g.energy).toBe(left)
  if(left===4){
    expect(share().disabled).toBeUndefined()
    choose(g,share().id)
    expect(g.energy).toBe(0)
    expect(g.mandates![0].shared).toBe(true)
    return
  }
  expect(share().disabled).toContain('4 點')
  expect(()=>choose(g,share().id)).toThrow()
  expect(g.mandates![0].status).toBe('送議')
  choose(g,'mandate-vote-0')
  expect(g.energy).toBe(left)
  expect(g.mandates![0].shared).toBe(false)
},60000)

test('休養使過勞從七降到四時不重扣上限，也不重發過勞警告',()=>{
  const g=start({...defaults,party:true})
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
  walk(g,25)
  expect([g.exhaustion,g.health]).toEqual([7,98])
  expect(g.log.filter(v=>v.kind==='過勞').at(-1)?.date).toBe(date(22))
  expect(routine(g,'熟練')).toBe('休養調整')
  expect(routine(g,'調研')).toBe('實地調研')
  step(g,{type:'plan',focus:'休養調整',schedule:[]})
  walk(g,26)
  expect([g.exhaustion,g.health]).toEqual([4,98])
  expect(g.log.some(v=>v.date===date(26)&&v.kind==='過勞')).toBe(false)
},60000)

test('模擬沿用可見線索與分工，未核實時不讀隱情，調研基線仍選首項',()=>{
  const g=start({...defaults,party:true})
  while(pending(g)?.kind!=='施政'&&g.w.t<60){
    const d=pending(g)
    if(d)choose(g,d.options.find(o=>!o.disabled)!.id)
    else step(g,{type:'advance',ticks:1})
  }
  const d=pending(g)!
  expect(d.facts.some(f=>f.label==='實地調研 · 已核實')).toBe(true)
  const preferred=strategyChoice(g,d,'熟練',false).id
  const first=d.options[0].id
  expect(strategyChoice(g,d,'調研',false).id).toBe(first)
  const clear={...d,facts:[],options:d.options.map((o,i)=>({...o,condition:i===1?'分工對口。':''}))}
  expect(strategyChoice(g,clear,'熟練',false).id).toBe(d.options[1].id)
  const plans=dossiers[Number(d.options[1].id.split('-')[1])].plans
  if(!Array.isArray(plans))throw Error('缺少卷宗方案')
  const checked={...clear,facts:[{key:'finding_1',label:'調查資料',value:plans[1].finding+'。用去 1 條調研線索。'}]}
  expect(strategyChoice(g,checked,'熟練',false).id).not.toBe(d.options[1].id)
  expect(strategyChoice(g,d,'失誤',true).id).not.toBe(preferred)
},60000)

test('任期間距把月與半月連讀，保留不足一月與跨年',()=>{
  expect([0,1,2,3,24,25,199].map(span)).toEqual(['未滿半月','半個月','1 個月','1 個半月','1 年','1 年 半個月','8 年 3 個半月'])
})

test('複驗財力不足時按缺口借款，債務觸頂仍保留實借額，支出與回執一致',()=>{
  const g=sample()
  choose(g,'ack')
  walk(g,g.w.t+1)
  const v=g.works.find(v=>v.player?.follow)!,q=g.locals[v.place],debt=v.loan
  q.budget=2;q.debt=99;g.energy=41
  const rectify=pending(g)!.options.find(o=>o.id==='rectify-'+v.id)!
  expect(rectify.cost).toBe('精力 41 → 33 點 · 地方財力 2 → 0 點 · 借款 3 點（地方債務 99 → 100 點）')
  expect(rectify.disabled).toBeUndefined()
  choose(g,rectify.id)
  expect([g.energy,q.budget,q.debt,v.loan]).toEqual([33,0,100,debt+3])
  expect(g.briefing).toContain('地方財力 2 → 0 點 · 借款 3 點（地方債務 99 → 100 點）')
},60000)
