import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {approachStep} from '../packages/career/approach.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {network} from '../packages/career/network.ts'
import {holder,index} from '../packages/career/officials.ts'
import {town} from '../packages/career/society.ts'
import {date} from '../packages/career/time.ts'

test('經手地可收合，已查明線索與各方案實際代價不藏進附件',()=>{
  const g=start({...defaults,party:true})
  step(g,{type:'advance',ticks:1})
  const d=pending(g)!
  expect(d.facts.find(f=>f.key==='place')?.section).toBe('attachment')
  const clue=d.facts.find(f=>f.key?.startsWith('finding_'))!
  expect(clue.section??'basis').toBe('basis')
  const cost=d.options[0].cost,energy=g.energy,q=g.locals[town(g)],budget=q.budget
  step(g,{type:'choose',id:d.options[0].id})
  expect(cost).toBe('地方財力 '+budget+' → '+q.budget+' 點 · 精力 '+energy+' → '+g.energy+' 點')
},30000)

test('人事交換分開顯示補核成本、回報條件與失信風險',()=>{
  const g=start({...defaults,year:1991,scenario:'slate',seed:311})
  step(g,{type:'choose',id:pending(g)!.options.find(o=>o.id.startsWith('meeting-name-')&&!o.disabled)!.id})
  const d=pending(g)!
  expect(d.facts.find(f=>f.key==='stance')?.section).toBe('position')
  expect(d.options.find(o=>o.id==='meeting-verify')?.cost).toBe('剩餘時段 3 → 2 個時段')
  const exchange=d.options.find(o=>o.id==='meeting-deal')!
  expect(exchange.next).toContain('才須回報')
  expect(exchange.risk).toContain('反悔')
  step(g,{type:'choose',id:exchange.id})
  expect(pending(g)?.facts.find(f=>f.key==='exchange')?.section).toBe('position')
  expect(pending(g)?.options.find(o=>o.id==='meeting-abstain')?.confirm).toContain('信用')
},60000)

test('工程財力更名後仍更新，維持警報原案的風險先於確認視窗可見',()=>{
  const g=start({...defaults,year:1991,scenario:'hazard',seed:323})
  step(g,{type:'choose',id:'ack'})
  step(g,{type:'advance',ticks:1})
  const entry=g.agenda.find(d=>d.kind==='中期查驗')!
  entry.facts.find(f=>f.key==='budget')!.label='現有公帑'
  g.locals[town(g)].budget=37
  const d=pending(g)!
  expect(d.facts.find(f=>f.key==='budget')).toMatchObject({label:'現有公帑',value:'37 點'})
  const keep=d.options.find(o=>o.id.startsWith('retain-'))!
  expect(keep.risk).toContain('先行使用')
  expect(keep.confirm).toContain('事故')
  expect(d.options.find(o=>o.id.startsWith('rectify-'))?.cost).toContain('地方財力 37 → 32 點')
},60000)

test('同僚爭取背書，每個選項保留個別履約對象、競爭者及後續開銷',()=>{
  const g=start(defaults)
  g.contacts=index(g.w).byPlace[town(g)].flatMap(s=>s.person!==g.w.player&&s.grade===0&&holder(g.w,s,false)?[s.person!]:[])
  for(let seed=0;seed<12;seed++){
    network(g).lastVisit=-72
    g.w.seed=seed
    approachStep(g)
    if(g.agenda[0]?.options[1].id.startsWith('approach-back-'))break
    g.agenda=[]
  }
  const d=pending(g)!
  expect(d.facts.find(f=>f.key==='deadline')?.value).toBe(date(g.w.t+11))
  expect(d.facts.find(f=>f.key==='visitor')?.section).toBe('position')
  const pair=d.options.filter(o=>o.id.startsWith('approach-back-'))
  expect(pair).toHaveLength(2)
  for(const option of pair){
    const [, ,id,rival]=option.id.split('-')
    expect(option.cost).toBeUndefined()
    expect(option.next).toContain(g.w.people[+id].name)
    expect(option.next).toContain('5 點精力')
    expect(option.risk).toContain(g.w.people[+rival].name)
  }
},30000)

test('閱件期間已用掉精力，重新核算本案代價及風險，不另扣調研情報',()=>{
  const g=start({...defaults,party:true})
  step(g,{type:'advance',ticks:1})
  const d=pending(g)!,insight=g.insight
  g.energy=1
  const now=pending(g)!
  expect(now.options[0]).toMatchObject({id:d.options[0].id,cost:expect.stringContaining('精力 1'),risk:expect.stringContaining('仍不足')})
  expect(now.facts.some(f=>f.key==='fatigue')).toBe(true)
  expect(g.insight).toBe(insight)
  step(g,{type:'choose',id:now.options[0].id})
  expect(g.energy).toBe(0)
})
