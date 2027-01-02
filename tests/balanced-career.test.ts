import {expect,test} from 'vitest'
import {defaults,type Action} from '../packages/career/api.ts'
import {start,step,pending,fieldwork} from '../packages/career/game.ts'
import {me,home,town,newSociety} from '../packages/career/society.ts'
import {advanceWorks,launch,localTeam} from '../packages/career/works.ts'
import topics from '../data/scenarios/policy.json' with {type:'json'}
import {plannedTime,workOrders} from '../packages/career/assignments.ts'
import {atRisk} from '../packages/career/commitmentTime.ts'
import {boss} from '../packages/career/officials.ts'
import {initVitality} from '../packages/career/vitality.ts'
import {carePolicy} from '../packages/career/family.ts'
import type {Game} from '../packages/career/life.ts'
import {plans} from '../tools/career/sample/plan.ts'
import {careers,key,response} from '../tools/career/sample/policy.ts'

test('原議達標留在經手履歷，原簽、委派及親辦分別認定，自治官員也要按實際分工記功',()=>{
  const base=newSociety(3510,undefined,true),place=2,topic=topics.findIndex(q=>q.id==='clinic')
  base.w.difficulty='標準'
  const team=localTeam(base,place)
  const author=team.find(p=>p.grade===1)!
  const row=launch(base,place,topic,author,2)
  expect(row.manager).not.toBe(author.id)
  const check=(role:'自治'|'原議'|'委派'|'親辦')=>{
    const s=structuredClone(base)
    const v=s.works[row.id],p=s.w.people[author.id]
    v.quality=100
    v.progress=100
    v.end=s.w.t+6
    if(role!=='自治'){
      s.w.player=p.id
      v.player={from:s.w.t,role:'原議',consulted:true,supervised:s.w.t+3,marks:[]}
      if(role==='委派')Object.assign(v.player,{assigned:v.executor,staffed:s.w.t+1})
      if(role==='親辦')Object.assign(v.player,{led:true,ledAt:s.w.t+2})
    }
    s.w.t=v.end
    advanceWorks(s)
    expect(v.pass).toBe(true)
    expect(v.author).toBe(p.id)
    return p.results!.at(-1)!
  }
  const source={kind:'work',id:row.id}
  expect(check('自治')).toEqual([row.from+6,topics[topic].field,true,false,null,row.from])
  expect(check('原議')).toEqual([row.from+6,topics[topic].field,true,false,null,row.from,source])
  for(const role of ['委派','親辦'] as const)
    expect(check(role)).toEqual([row.from+6,topics[topic].field,true,true,null,row.from+(role==='委派'?1:2),source])
})

function clear(g:Game){
  for(let d=pending(g);d;d=pending(g)){
    const id=d.options.find(o=>!o.disabled)!.id
    step(g,{type:'choose',id})
  }
}
const open=()=>start({...defaults,seed:1980})
function period(g:Game,read?:()=>void){
  clear(g)
  step(g,{type:'advance',ticks:1},read)
}
const plan=(g:Game,focus:Game['focus'],schedule:Game['schedule']=[])=>{
  clear(g)
  step(g,{type:'plan',focus,schedule})
}
test('半月三格培訓、混排與全期同一事務分開顯示預定和實辦，季報按當期結果',()=>{
  const g=open(),p=me(g),initial=p.training
  plan(g,'實地調研',['進修培訓','進修培訓','進修培訓'])
  expect(g.briefing).toContain('半月日程，本期預定　進修培訓 ／ 進修培訓 ／ 進修培訓')
  expect(g.lastSchedule).toBeUndefined()
  period(g)
  expect(g.lastSchedule).toContain('進修培訓 × 3。培訓累計 '+initial+' 個月，另 3／6')
  period(g)
  expect(p.training).toBe(initial+1)
  const receipt=g.lastSchedule
  plan(g,'實地調研',['休養調整','主持工作','進修培訓'])
  expect(g.lastSchedule).toBe(receipt)
  for(let i=0;i<3;i++)period(g)
  const report=g.log.find(l=>l.kind==='季報')!.text
  expect(report).toContain('本期實辦　休養調整 ／ 主持工作 ／ 進修培訓')
  expect(report).not.toContain('實地調研')
  plan(g,'實地調研')
  expect(g.briefing).toContain('本期預定　實地調研 ／ 實地調研 ／ 實地調研')
  period(g)
  expect(g.lastSchedule).toContain('實地調研 × 3')
  expect(g.lastSchedule).not.toContain('培訓')
})
test('接洽、照護與選派按實辦順序入簡報，三格已滿不虛報培訓',()=>{
  const g=start({...defaults,difficulty:'暢玩'})
  g.visits.push(boss(g.w,me(g).id)!.id)
  g.promise=10
  g.course={target:me(g).training+1,due:4}
  plan(g,'主持工作',['實地調研','主持工作','休養調整'])
  expect(g.briefing).toContain('人際接洽 ／ 家庭照護（預留） ／ 進修培訓（選派）')
  period(g)
  expect(g.lastSchedule).toContain('人際接洽 ／ 家庭照護（預留） ／ 進修培訓（選派）')
  expect(g.study).toBe(1)
  clear(g)
  g.visits=[-1,-1,-1]
  period(g)
  expect(g.lastSchedule).toContain('已占用 × 3')
  expect(g.study).toBe(1)
})
test('同人一般輪值不須逐期補精力。連續主持工作才累積疲勞，休養可減負，健康另算',()=>{
  const busy=open(),balanced=open(),history:number[]=[]
  plan(busy,'主持工作')
  plan(balanced,'實地調研',['實地調研','主持工作','進修培訓'])
  for(let i=0;i<24;i++){
    period(busy,()=>history.push(busy.energy))
    period(balanced)
  }
  expect(history).toHaveLength(24)
  expect(history.slice(0,3).every(n=>n>60)).toBe(true)
  expect(balanced.energy).toBeGreaterThan(50)
  expect(balanced.load).toBeLessThan(5)
  expect(busy.load).toBeGreaterThanOrEqual(5)
  expect(busy.energy).toBeLessThan(30)
  expect(busy.log.some(x=>x.kind==='工作負荷')).toBe(true)
  expect(busy.health).toBeLessThan(100)
  plan(busy,'休養調整')
  const {energy,health,load}=busy
  period(busy)
  expect(busy.energy).toBeGreaterThan(energy)
  expect(busy.load).toBe(load!-4)
  expect(busy.health).toBe(health)
},180000)
test('同樣忙碌，年長、健康不佳和奔波分別拖慢恢復。低負荷可卸下累積負擔',()=>{
  const first=open()
  plan(first,'主持工作')
  first.load=6
  first.lastRecovery=first.energy=70
  const [older,sick,away,quiet]=Array.from({length:4},()=>structuredClone(first))
  me(older).birth=-56*24
  sick.health=75
  const distant=first.w.people.find(p=>p.seat!==null&&first.w.seats[p.seat].place!==me(first).home)!
  away.visits.push(distant.id)
  quiet.schedule=['照顧家庭','實地調研','進修培訓']
  for(const g of [first,older,sick,away,quiet])period(g)
  expect(older.energy).toBeLessThan(first.energy)
  expect(sick.energy).toBeLessThan(first.energy)
  expect(away.load).toBeGreaterThan(first.load!)
  expect(quiet.load).toBeLessThan(6)
},90000)
test('半年調研時效只淘汰未查實的線索。較早材料優先耗用，調任或另一期任命不可帶走',()=>{
  const g=open(),p=me(g)
  p.skill=90
  for(let t=1;t<=12;t++)fieldwork(g,t,3)
  expect(g.fieldwork?.found).toEqual([1,3,5,7,9,11])
  expect(g.insight).toBe(6)
  g.insight--
  fieldwork(g,12)
  expect(g.fieldwork?.found).toEqual([3,5,7,9,11])
  fieldwork(g,15)
  expect(g.fieldwork?.found).toEqual([5,7,9,11])
  const book=JSON.stringify(g.book)
  p.terms.at(-1)!.from=16
  fieldwork(g,16)
  expect(g.insight).toBe(0)
  expect(g.log.at(-1)?.kind).toBe('調研')
  expect(JSON.stringify(g.book)).toBe(book)
  fieldwork(g,17,1)
  fieldwork(g,18,1)
  expect(g.insight).toBe(1)
  fieldwork(g,29)
  expect(g.insight).toBe(0)
  fieldwork(g,30,1)
  p.seat=null
  fieldwork(g,31)
  expect(g.insight).toBe(0)
  expect(g.fieldwork).toBeUndefined()
})
test('按期記錄不改變正常推進。存讀、逐期、快轉及原操作再播仍有同一調研狀態',()=>{
  const g=open(),ticks:number[]=[],actions:Action[]=[]
  const command=(a:Action)=>{
    actions.push(a)
    step(g,a,()=>ticks.push(g.w.t))
  }
  command({type:'plan',focus:'實地調研',schedule:[]})
  while(g.w.t<8){
    const d=pending(g)
    if(d)command({type:'choose',id:d.options.find(o=>!o.disabled)!.id})
    else command({type:'advance',ticks:8-g.w.t})
  }
  const replay=open()
  for(const a of actions)step(replay,a)
  expect(JSON.stringify(replay)).toBe(JSON.stringify(g))
  expect(ticks).toEqual([1,2,3,4,5,6,7,8])
  let slow=open()
  step(slow,actions[0])
  while(slow.w.t<8){
    period(slow)
    if(slow.w.t===3)slow=JSON.parse(JSON.stringify(slow))
  }
  expect(slow.fieldwork).toEqual(g.fieldwork)
  expect(slow.energy).toBe(g.energy)
  expect(slow.insight).toBe(g.insight)
  expect(slow.load).toBe(g.load)
},120000)
test('主樣本兩起點各一百局，十種玩法分開；首項對照另列，主策略不隨人事選項排序改變',()=>{
  const list=plans({suite:'career'})
  expect(new Set(list.map(key)).size).toBe(200)
  for(const year of [1979,1991]){
    for(const route of careers){
      const rows=list.filter(p=>p.year===year&&p.route===route)
      expect(rows).toHaveLength(10)
      expect(rows.every(p=>p.years===46&&p.orders===(route==='無玩家'?'自治':'重點親議'))).toBe(true)
      expect(new Set(rows.map(p=>p.difficulty)).size).toBe(3)
    }
  }
  const p=list.find(x=>x.route==='積極升遷')!,baseline=plans({route:'固定首項'})[0]
  const options=['meeting-auto','meeting-name'].map(id=>({id,title:id,detail:id}))
  const d={kind:'議事',title:'議事',body:'',facts:[],options}
  const flipped={...d,options:options.slice().reverse()}
  expect(response(p,d)).toBe(response(p,flipped))
  expect(response(baseline,d)).not.toBe(response(baseline,flipped))
})


test('自訂排班和接洽覆蓋休養時，精力、疲勞和季度習慣都按實際完成結算',()=>{
  const g=open()
  clear(g)
  initVitality(g)
  g.w.t=5
  g.visits=[-1]
  g.energy=25
  Object.assign(me(g).vital!,{habits:48,fatigue:15})
  const results=[0,1,2].map(n=>{
    const current=structuredClone(g)
    current.focus=n===0?'主持工作':'休養調整'
    current.schedule=n===2?['主持工作','休養調整','主持工作']:['休養調整','主持工作','主持工作']
    period(current)
    const {habits,fatigue}=me(current).vital!
    return {habits,fatigue,energy:current.energy}
  })
  expect(results[0]).toEqual(results[1])
  expect(results[1].habits).toBe(47)
  expect(results[2].habits).toBe(49)
  expect(results[2].fatigue).toBeLessThan(results[1].fatigue)
})
test('異地任職後第一次探親的奔波按當下居住地判定，不等下次月結',()=>{
  const g=start({...defaults,married:true})
  plan(g,'照顧家庭')
  const away=structuredClone(g)
  const f=home(away)
  expect(f.spouse).not.toBeNull()
  f.home=town(g)===0?1:0
  f.apart=0
  g.lastRecovery=away.lastRecovery=g.energy=away.energy=60
  const estimate=plannedTime(away,1)
  expect(estimate.energy).toBe(54)
  expect(plannedTime(g,1).energy).toBe(63)
  period(g)
  period(away)
  expect(away.energy).toBeLessThan(g.energy)
  expect(away.load).toBeGreaterThan(g.load!)
})
test('陪伴最後一格完成後不再預留，晚兩期到期的主持工作可如期交卷',()=>{
  const g=start({...defaults,married:true,difficulty:'標準'})
  step(g,{type:'visit',id:boss(g.w,me(g).id)!.id,intent:'承接要務'})
  g.w.t=2
  g.visits=[]
  const job=g.network!.pledges[0]
  Object.assign(job,{done:4,due:5})
  const a=home(g).arrangement!
  a.repair=5
  a.careAt=carePolicy.companionship-1
  a.lastCare=g.care=0
  plan(g,'主持工作',['主持工作','實地調研','實地調研'])
  expect(workOrders(g)[0]).toMatchObject({next:0,forecast:6,eta:5})
  expect(a.careAt).toBe(carePolicy.companionship-1)
  for(const n of [4,5,6]){
    period(g)
    expect(job.done).toBe(n)
  }
  expect(g.w.t).toBe(5)
})
test('缺精力延後上課擠去最後照護時段，日期推進前就要提示',()=>{
  const g=start({...defaults,married:true,difficulty:'標準'})
  plan(g,'照顧家庭',['主持工作','主持工作','照顧家庭'])
  const a=home(g).arrangement!
  a.careNeed=1
  a.lastCare=g.care=0
  g.promise=1
  g.energy=5
  g.course={target:me(g).training+1,due:4}
  const day=plannedTime(g,1)
  expect(day.slots.map(s=>s.task)).toEqual(['體力不足','體力不足','進修培訓'])
  expect(atRisk(g).some(o=>o.id==='elder')).toBe(true)
  period(g)
  expect(g.lastSchedule).toContain('體力不足 ／ 體力不足 ／ 進修培訓（選派）')
  expect(g.care).toBe(0)
  expect(g.study).toBe(1)
})
test('隨文只提示已核實的對應方案，重讀不再扣線索',()=>{
  const g=open()
  g.nextWork=1
  fieldwork(g,0,1)
  period(g)
  const a=pending(g)!,b=pending(g)!
  const finding=a.facts.find(f=>f.key?.startsWith('finding_'))
  expect(finding).toBeDefined()
  const affected=a.options.filter(o=>o.risk?.includes('實地調研已核實'))
  expect(affected.map(o=>o.id)).toEqual(['work-'+a.topic!.split('.')[1]+'-'+finding!.key!.split('_')[1]])
  expect(b).toEqual(a)
  expect(g.insight).toBe(0)
})
