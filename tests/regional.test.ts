import {expect,test} from 'vitest'
import {defaults,scenarios,type Setup} from '../packages/career/api.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import {home,me,town} from '../packages/career/society.ts'
import {sceneWorld} from '../packages/career/scenes.ts'
import {regionView,workStep} from '../packages/career/leadership.ts'
import {canDirect,concern,hiddenRisk,operatives,responsibility,selectTopic,story,topicOf} from '../packages/career/works.ts'
import {policyView} from '../packages/career/policy.ts'
import {type Game} from '../packages/career/life.ts'
import {index} from '../packages/career/officials.ts'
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
    expect(g.works.map(v=>[v.author,v.chair,v.place,v.loan,v.progress])).toEqual(base.works.map(v=>[v.author,v.chair,v.place,v.loan,v.progress]))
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
  const research=pending(g)!.options.find(o=>o.id.startsWith('survey-'))!
  const i=Number(research.id.split('-')[1])
  const expected=hiddenRisk(g,town(g),i)
  choose(g,research.id)
  const evidence=pending(g)!.facts.find(f=>f.label==='查核筆錄')!.value
  choose(g,pending(g)!.options[0].id)
  const v=g.works.find(v=>v.player?.consulted)!
  expect(v.fault).toBe(expected)
  expect(concern(v)).toBe(evidence)
  expect(canDirect(g,v,p)).toBe(false)
  expect(g.projects).toHaveLength(2)
},60000)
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
  step(g,{type:'policy',topic:'township',lead,fund:2})
  const b=copy(g)
  choose(g,'mandate-vote-0')
  choose(b,'mandate-trim-0')
  expect(g.mandates![0].status).toBe('退回')
  expect(b.mandates![0].status).toBe('執行中')
  expect(g.mandates![0].votes.map(v=>v.id)).toEqual(b.mandates![0].votes.map(v=>v.id))
},60000)
