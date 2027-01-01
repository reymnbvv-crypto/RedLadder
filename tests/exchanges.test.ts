import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {councilStep,exchangesView,recuseNomination} from '../packages/career/council.ts'
import {propose} from '../packages/career/deals.ts'
import {officer} from '../packages/career/events.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {hooks,me} from '../packages/career/society.ts'

let slate:string
beforeAll(()=>{slate=JSON.stringify(start({...defaults,year:1991,scenario:'slate',seed:311}))},60000)
const fresh=():Game=>JSON.parse(slate)
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
function first(g:Game){
  const options=pending(g)!.options.filter(o=>!o.disabled)
  choose(g,(options.find(o=>o.id.startsWith('meeting-name-'))??options[0]).id)
}
const title=(g:Game,id:string)=>pending(g)!.options.find(o=>o.id===id)!.title
const cases=(g:Game)=>g.w.pending.map(i=>g.w.seats[i]).filter(s=>s.opening?.contest?.consult).sort((a,b)=>a.id-b.id)

test('同批先後表態，回報可早於首案開票。實投、改投和棄權各留本人可查的結果',()=>{
  const g=fresh(),[s,b]=cases(g)
  first(g)
  choose(g,'meeting-deal')
  const a=s.opening!.contest!.consult!.nominee!,p=g.w.council!.promises.find(p=>p.by===g.w.player)!
  const firstView=exchangesView(g)[0]
  expect(firstView).toMatchObject({stage:'首案待表決',target:a,actionable:true,due:g.w.t})
  expect(pending(g)!.facts.find(f=>f.label==='首案約定')?.value).toContain(g.w.people[a].name)
  expect(title(g,'meeting-vote-'+a)).toContain('符合首案約定')
  expect(title(g,'meeting-abstain')).toContain('失約')
  choose(g,'meeting-vote-'+a)
  const [reply]=exchangesView(g)
  expect(reply).toMatchObject({id:firstView.id,stage:'回報待表決',target:p.name,actionable:true})
  expect(reply.value).toContain('待首案')
  expect(title(g,'meeting-name-'+p.name)).toContain('約定人選')
  const other=b.opening!.contest!.candidates.find(row=>row.id!==p.name)!.id
  choose(g,'meeting-name-'+other)
  choose(g,'meeting-press')
  expect(title(g,'meeting-vote-'+p.name)).toContain('符合先前約定')
  expect(title(g,'meeting-vote-'+other)).toContain('失約')
  expect(pending(g)!.options.find(o=>o.id==='meeting-abstain')?.confirm).toContain('信用')
  for(const id of ['meeting-vote-'+p.name,'meeting-vote-'+other,'meeting-abstain']){
    const branch:Game=JSON.parse(JSON.stringify(g))
    choose(branch,id)
    expect(exchangesView(branch)[0]).toMatchObject({stage:'等待開票',actionable:false,closed:false})
    choose(branch,'meeting-auto')
    step(branch,{type:'advance',ticks:1})
    const [settled]=exchangesView(branch)
    expect(settled).toMatchObject({id:firstView.id,closed:true,stage:id==='meeting-vote-'+p.name?'履約':'失約'})
    expect(settled.value).toContain(g.w.people[p.name!].name)
  }
},60000)

test('暫緩不表示應再找同僚背書。再議前只等議案，期滿中性解除',()=>{
  const g=fresh()
  first(g);choose(g,'meeting-deal');first(g)
  const p=g.w.council!.promises.find(p=>p.by===g.w.player)!
  first(g);choose(g,'meeting-delay');choose(g,'meeting-auto')
  step(g,{type:'advance',ticks:1})
  expect(exchangesView(g)[0]).toMatchObject({stage:'等待議案',actionable:false,closed:false})
  p.until=g.w.t
  councilStep(g.w,hooks(g,()=>{}),new Set())
  expect(exchangesView(g)[0]).toMatchObject({stage:'解除',actionable:false,closed:true})
  expect(exchangesView(g)[0].value).toContain('期限')
},30000)

test('同一輪兩種約定，交換前即提示利益衝突，投票仍不代簽。舊名冊、未得知及他人往來不可見',()=>{
  const g=fresh(),id=me(g).id,[,s]=cases(g),c=s.opening!.contest!
  const person=c.candidates.at(-1)!.id,target=targets(g,id).find(r=>r.seat===s.id&&r.person===person)!
  const d=propose(g,{actor:id,place:s.place,target,started:'對方接洽',form:'承諾',
    benefit:officer(id),cents:0,demand:'事成酬謝'})!
  choose(g,'contact-'+d.id+'-yes')
  first(g)
  expect(pending(g)?.options.find(o=>o.id==='meeting-deal')?.detail).toContain('回報案另有請託')
  choose(g,'meeting-deal');first(g)
  const [p]=exchangesView(g)
  expect(p.target).not.toBe(person)
  const brief=pending(g)!
  const notice=brief.facts.find(f=>f.label==='約定衝突')!.value
  expect(notice).toContain(g.w.people[person].name)
  expect(notice).toContain(g.w.people[p.target!].name)
  expect(brief.dealIds).toEqual([d.id])
  for(const change of [{actor:person},{proposed:undefined},{target:{...target,since:c.since-1}},{agreed:undefined}]){
    const b:Game=JSON.parse(JSON.stringify(g))
    Object.assign(b.deals.rows.find(o=>o.id===d.id)!,change)
    expect(pending(b)?.dealIds).toBeUndefined()
    expect(pending(b)?.facts.some(f=>f.label==='約定衝突')).toBe(false)
  }
  const recused:Game=JSON.parse(JSON.stringify(g))
  recuseNomination(recused.w,id,s.id,c.since)
  expect(exchangesView(recused)[0].actionable).toBe(false)
  expect(pending(recused)?.dealIds).toBeUndefined()
  choose(g,'meeting-name-'+person);choose(g,'meeting-press')
  const vote=pending(g)!.options.find(o=>o.id==='meeting-vote-'+person)!
  expect(vote.title).toContain('失約')
  expect(vote.detail).toContain('企業請託人選')
  choose(g,vote.id)
  expect(d.intervention).toBeUndefined()
  choose(g,'meeting-auto')
  step(g,{type:'deal',mode:'履行',id:d.id,version:d.revision})
  expect(d.intervention).toBeDefined()
},60000)
