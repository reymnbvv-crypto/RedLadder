import {expect,test} from 'vitest'
import {defaults, type Setup} from '../packages/career/api.ts'
import {start,pending,step,parseSetup,parseAction} from '../packages/career/game.ts'
import {boss,index} from '../packages/career/officials.ts'
import {me} from '../packages/career/society.ts'
import {recordTie,alignment,visibleNetwork,backing} from '../packages/career/network.ts'
import {historyFacts,pressAt,protection} from '../packages/career/history.ts'
import {release} from '../tools/history/release.ts'
import {approved,rebuild} from '../tools/history/library.ts'
import {display} from '../packages/career/view.ts'
import {activeAt,canTransfer,mandate} from '../packages/domain/authority.ts'
import type {Game} from '../packages/career/life.ts'

const archive=release(rebuild(approved()))
const copy=<T,>(state:T):T=>JSON.parse(JSON.stringify(state))
const begin=(settings:Partial<Setup>={})=>start({...defaults,...settings})
function advance(g:Game,ticks:number){
  const end=g.w.t+ticks
  while(g.w.t<end){
    const d=pending(g)
    if(d)step(g,{type:'choose',id:d.options.find(o=>!o.disabled)!.id})
    else step(g,{type:'advance',ticks:end-g.w.t})
  }
}
test('同日交接順序、未核空缺及史料保留席',()=>{
  expect(activeAt('1983-05-06','1983-05-06','1983-05-06',1,1,2)).toBe(true)
  expect(activeAt('1983-05-06','1983-05-06','1983-05-06',2,1,2)).toBe(false)
  expect(mandate(0,1,false)).toBeNull()
  expect(mandate(null,0)).toBe(0)
  expect(canTransfer(undefined,null,0)).toBe(false)
  expect(canTransfer(null,null,0)).toBe(true)
  expect(protection(archive,1979)).toEqual(['nd'])
  expect(protection(archive,1991)).toEqual(['nd'])
  expect(historyFacts(archive,9*24)[0].value).toContain('交接待考')
  expect(historyFacts(archive,10*24)[0].value).toContain('習近平')
  const protectedPost=historyFacts(archive,14*24)[0]
  expect(protectedPost.label).toBe('中共寧德地委書記')
  expect(protectedPost.value).toContain('未開放任用')
  expect(protectedPost.value).not.toContain('習近平')
  const bad=structuredClone(archive)
  bad.world.openings.south.seats.find(x=>x.id==='nd-s')!.holders=['other']
  expect(()=>protection(bad,1991)).toThrow('對應失效')
})
test('兩省時報只見當日以前的消息，跨省報導與福建本地報導都有出處',()=>{
  const fj=pressAt(archive,13*24+5,'福建省'),ah=pressAt(archive,13*24+5,'安徽省')
  expect(fj.filter(n=>n.kind==='報刊 · 福建')).toHaveLength(7)
  expect(fj.some(n=>n.text.includes('水毀設施'))).toBe(false)
  for(const rows of [fj,ah])expect(rows.some(n=>n.text.includes('東方風來'))).toBe(true)
  expect(ah.some(n=>n.text.includes('寧德地區夏收'))).toBe(false)
  expect(pressAt(archive,13*24+4,'福建省').some(n=>n.text.includes('東方風來'))).toBe(false)
  expect(fj.every(n=>n.source?.includes('#L'))).toBe(true)
})
test('所有未占用培訓時段等價，接洽及補件扣除時段，不改年資',()=>{
  const initial=begin()
  expect(()=>parseSetup({...defaults,difficulty:'無限制'})).toThrow()
  expect(()=>parseAction({type:'policy',topic:'a',lead:2,fund:3})).toThrow()
  for(const n of [0,1,2,3]){
    const g=copy(initial)
    step(g,{type:'plan',focus:'進修培訓',schedule:[0,1,2].map(i=>i===n||n===3?'進修培訓':'照顧家庭')})
    advance(g,6)
    expect(me(g).training).toBe(n===3?3:1)
    expect(me(g).inGrade).toBe(me(initial).inGrade)
  }
  const lead=boss(initial.w,me(initial).id)!
  step(initial,{type:'plan',focus:'進修培訓',schedule:[]})
  step(initial,{type:'visit',id:lead.id,intent:'請益'})
  advance(initial,2)
  expect([me(initial).training,initial.study]).toEqual([0,5])
},30000)
test('共事不自動入派，承接要務後履約與失約留下不同紀錄，局部圖不暴露內部判斷',()=>{
  const g=begin(),id=boss(g.w,me(g).id)!.id
  expect(visibleNetwork(g).people).toHaveLength(0)
  expect(()=>step(g,{type:'visit',id,intent:'公開支持'})).toThrow('請益')
  step(g,{type:'visit',id,intent:'承接要務'})
  const keep=copy(g),broken=copy(g)
  step(keep,{type:'plan',focus:'主持工作',schedule:[]})
  advance(keep,6);advance(broken,6)
  expect(alignment(keep,id)).toBeGreaterThan(alignment(broken,id))
  expect(visibleNetwork(keep).promises).toHaveLength(0)
  expect(visibleNetwork(keep).people[0].events[0].label).toContain('履約')
  expect(visibleNetwork(broken).people[0].events[0].label).toContain('失約')
  advance(keep,4)
  step(keep,{type:'visit',id,intent:'公開支持'})
  expect(visibleNetwork(keep).perception).toContain(g.w.people[id].name)
  expect(display(keep,archive).relations).not.toHaveProperty('help')
  expect(visibleNetwork(copy(keep))).toEqual(visibleNetwork(keep))
  const chief=index(g.w).byPlace[0].find(s=>s.chief&&s.person!==null)!
  recordTie(g,chief.person!,'履約','具名接卷')
  expect(backing(g,me(g).id,me(g).seat!)).toBeGreaterThan(0)
  g.w.spouse=chief.person!
  expect(backing(g,me(g).id,me(g).seat!)).toBe(0)
},30000)
test('實際徵詢的同版分支能因原卷核實翻盤，接受到任前仍無新職權',()=>{
  const g=begin({year:1991,scenario:'review'})
  expect(pending(g)?.kind).toBe('組織徵詢')
  step(g,{type:'choose',id:'accept'})
  const old=me(g).seat
  const seat=g.w.pending.find(s=>g.w.seats[s].opening?.contest?.answer==='accept')!
  expect(g.w.seats[seat].title).toBe('財政部門正職')
  const rows=g.w.seats[seat].opening!.contest!.candidates
  expect(rows[0].id).not.toBe(g.w.player)
  expect(rows[0].score).toBeGreaterThan(rows.find(r=>r.id===g.w.player)!.score)
  const view=display(g,archive)
  expect(view.relations.people.some(row=>row.events.some(e=>e.label.includes('共事')))).toBe(true)
  expect(view.decision?.kind).toBe('考察核實')
  expect(JSON.stringify(view)).not.toMatch(/"candidates"|"score"|"verified"/)
  for(const id of ['review-file','review-cross','review-pass']){
    const branch=copy(g)
    step(branch,{type:'choose',id})
    expect(branch.visits.length).toBe(id==='review-pass'?0:1)
    advance(branch,1)
    expect(me(branch).seat).toBe(old)
    advance(branch,1)
    expect(me(branch).seat).toBe(id==='review-file'?seat:old)
  }
},45000)

test('親自邀請同僚協辦，交卷分功與失約各留三方紀錄，不重複計算同次往來',()=>{
  // 在全國名冊中取雙方可共同交卷的一局，比對獨辦、分功與失約。
  const g=begin({seed:1}),p=me(g),lead=boss(g.w,p.id)!
  const peer=index(g.w).byPlace[0].find(s=>s.grade===0&&s.field===p.field&&s.person!==null&&s.person!==p.id)!
  const id=peer.person!
  step(g,{type:'visit',id,intent:'請益'})
  advance(g,6) // 沿用首份調研報告後的交辦時間，核對同一批履約結果。
  step(g,{type:'visit',id:lead.id,intent:'承接要務'})
  const alone=copy(g)
  step(g,{type:'visit',id,intent:'邀請協辦'})
  expect(visibleNetwork(g).promises[0].value).toContain(g.w.people[id].name)
  const failed=copy(g)
  for(const branch of [g,alone]){
    step(branch,{type:'plan',focus:'主持工作',schedule:[]})
    advance(branch,6)
  }
  advance(failed,6)
  expect(g.w.people[id].merit).toBe(alone.w.people[id].merit+1)
  expect(g.network!.help[id][lead.id].slice(0,2)).toEqual([1,1])
  expect(visibleNetwork(g).connections).toContainEqual({from:id,to:lead.id,reason:expect.stringContaining('分功')})
  expect(visibleNetwork(failed).connections).toContainEqual({from:id,to:lead.id,reason:expect.stringContaining('延誤')})
  expect(failed.network?.help[id]?.[lead.id]).toBeUndefined()
  expect(visibleNetwork(copy(g))).toEqual(visibleNetwork(g))
},30000)

test('同一年度選派可接受或放棄，入班不直接給資歷，六個時段才折一個月',()=>{
  const g=begin({scenario:'study',year:1991})
  expect(pending(g)?.title).toBe('年度在職進修選派')
  const base=me(g).training,old=me(g).seat,skip=copy(g)
  step(skip,{type:'choose',id:'course-decline'})
  step(g,{type:'choose',id:'course-attend'})
  expect(me(g).training).toBe(base)
  advance(g,2)
  expect([me(g).training,g.study]).toEqual([base,4])
  advance(g,1)
  advance(skip,3)
  expect([me(g).training,me(skip).training]).toEqual([base+1,base])
  expect([me(g).seat,me(skip).seat]).toEqual([old,old])
  expect(g.course?.target).toBeGreaterThan(base+1)
  advance(g,9)
  expect(me(g).training).toBe(base+4)
  expect(g.course).toBeUndefined()
  expect(g.log.some(r=>r.text.includes('進修結業'))).toBe(true)
},60000)
