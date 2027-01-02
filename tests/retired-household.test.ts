import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {lodge} from '../packages/career/cases.ts'
import {beforeAdvance,family,officer,tenure} from '../packages/career/events.ts'
import {investigate} from '../packages/career/evidence.ts'
import {estimate,familyView,money,rates,salary,settle} from '../packages/career/family.ts'
import {contractor,transfer} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {syncHousehold} from '../packages/career/household.ts'
import {hearings,openHearing,rightsDecision} from '../packages/career/justice.ts'
import {regionView} from '../packages/career/leadership.ts'
import {reviewProjects,scheduleEvents,type Game} from '../packages/career/life.ts'
import {boss,dutySeat,holder,index,leave,regionId,regionKey} from '../packages/career/officials.ts'
import {resumeOffice} from '../packages/career/sanctions.ts'
import {checkRetirements,exitTick} from '../packages/career/separation.ts'
import {home,me,meet,societyStep,town} from '../packages/career/society.ts'
import {display,dossier,findPeople} from '../packages/career/view.ts'
import {launch,localTeam} from '../packages/career/works.ts'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'

let initial:string
beforeAll(()=>{initial=JSON.stringify(start({...defaults,married:true,party:true,spouseType:'幹部'}))},90000)

// 沿用兩個實席。本人原籍與任地不同，分居分支只對調配偶與另一位同級實任者。
function setup(apart=false){
  const g:Game=JSON.parse(initial),{w}=g,p=me(g),f=home(g),q=w.people[w.spouse!],place=town(g)
  p.home=regionId('gd-guangning')
  f.cash=100*rates(0)[0]
  expect(f.home).toBe(place)
  if(apart){
    const old=w.seats[q.seat!]
    const target=index(w).byPlaceGrade[p.home][q.grade].find(s=>!s.party&&holder(w,s,false)&&!w.people[s.person!].supervision)!
    const other=w.people[target.person!]
    old.person=other.id;other.seat=old.id;other.terms.at(-1)!.seat=old.id
    target.person=q.id;q.seat=target.id;q.terms.at(-1)!.seat=target.id
    syncHousehold(g)
    f.arrangement!.visits=true
    expect(f.home).toBe(p.home)
  }
  const move={type:'spend',id:'retire-home'} as const
  const option=()=>familyView(p,f,w.t,town(g)).options.find(o=>o.id===move.id)
  return {g,w,p,f,q,place,move,option}
}
function tick(g:Game){
  checkRetirements(g,g.w.t+1)
  societyStep(g,g.w.t+1,undefined,{evidence:()=>0,departure:()=>exitTick(g),sync:()=>syncHousehold(g)})
}
function retire(g:Game){
  const {w}=g,p=me(g),seat=p.seat!
  // 固定到齡日及年資，沿原排程交職、核定待遇及月結。
  p.retire=w.t+1
  p.birth=p.retire-60*24;p.entered=p.retire-35*24
  ;(w.departures[p.retire]??=[]).push(p.id)
  tick(g)
  expect(p.departure?.reason).toBe('退休')
  expect(p.pension).toMatchObject({from:2,place:w.seats[seat].place,service:35,permille:900})
  expect(p.seat).toBeNull()
  expect(dutySeat(w,p)).toBeUndefined()
  expect(boss(w,p.id)).toBeUndefined()
  expect(tenure(w,p)).toBeUndefined()
  expect(tenure(w,p,0)).toBeTruthy()
}

test('已隨遷同住的家庭退休後不憑空分居，不多收異地住費或重複月結',()=>{
  const {g,w,p,f,place,move,option}=setup()
  retire(g)
  const m=estimate(p,f,w.t,town(g))
  expect([town(g),f.home,f.apart,m.housing,m.travel]).toEqual([place,place,0,0,0])
  expect(p.home).not.toBe(place)
  expect(option()).toBeUndefined()
  expect(()=>step(g,move)).toThrow()
  const before=JSON.stringify(f)
  settle(p,f,w.t,town(g),w.seed,true,true)
  expect(JSON.stringify(f)).toBe(before)
  tick(g);tick(g)
  expect(f.apart).toBe(0)
  expect(f.living).toHaveLength(2)
  expect(estimate(p,f,w.t,town(g)).pay).toBeGreaterThan(0)
  const source='cash-'+p.id+'-'+w.t+'-'+g.finance.serial
  step(g,{type:'finance',mode:'修繕'})
  expect(g.book.facts[source]).toMatchObject({place:regionKey(place),kind:'修繕'})
  expect(g.book.facts[source].office).toBeUndefined()
})

test('兩地不自動搬家。退休後可往仍在任的配偶處團聚，原核定地、收入及職權互不借用',()=>{
  const {g,w,p,f,q,place,move,option}=setup(true)
  const former=boss(w,p.id)!
  meet(g,former.id,'請益',1)
  expect(option()).toBeUndefined()
  expect(()=>step(g,move)).toThrow()
  retire(g)
  const m=estimate(p,f,w.t,town(g))
  expect([town(g),f.apart]).toEqual([place,1])
  expect(m.housing).toBeGreaterThan(0)
  expect(m.travel).toBeGreaterThan(0)
  const pay=salary(p,3,place),other={...p,pension:{...p.pension!,place:f.home}}
  expect(pay).not.toBe(salary(other,3,f.home))
  const cost=2*rates(w.t)[2],before=f.cash,seat=q.seat,source=g.exit.entries.at(-1)!.source
  const record=JSON.stringify(g.book.facts[source])
  expect(option()?.cost).toContain(money(cost))
  step(g,{type:'spend',id:'split'})
  const book=release(rebuild(approved()))
  expect(display(g,book).family.options.find(o=>o.id===move.id)?.disabled).toContain('先答覆')
  expect(()=>step(g,move)).toThrow()
  step(g,{type:'choose',id:'house-cancel'})
  expect(display(g,book).family.options.find(o=>o.id===move.id)?.disabled).toBeUndefined()
  f.cash=cost-1
  expect(()=>step(g,move)).toThrow()
  f.cash=before
  step(g,move)
  expect([town(g),f.apart,f.arrangement!.visits,q.seat,p.seat,f.cash]).toEqual([f.home,0,false,seat,null,before-cost])
  expect(holder(w,w.seats[seat!],false)).toBe(q)
  expect(tenure(w,p)).toBeUndefined()
  const stranger=index(w).byPlace[f.home].map(s=>holder(w,s,false)).find(r=>r&&r!==q&&!g.circle.some(c=>c.id===r.id))!
  const file=dossier(g,stranger.id)
  expect(file.relation).toBe('未曾接洽')
  expect(file.canVisit).toBe(false)
  expect(findPeople(g,stranger.name).some(v=>v.id===stranger.id)).toBe(true)
  const groups=display(g,book).relations.directory.groups
  const contacts=(label:string)=>groups.find(v=>v.label===label)!.rows
  expect(contacts('領導班子')).toEqual([])
  expect(contacts('下屬')).toEqual([])
  expect(contacts('競爭者').some(v=>v.role==='潛在競爭者')).toBe(false)
  expect(contacts('老領導與舊識').some(v=>v.id===former.id)).toBe(true)
  expect(g.book.facts['expense-'+f.major.at(-1)!.id].payment).toMatchObject({from:family(p.id),cents:cost})
  expect(()=>step(g,move)).toThrow()
  expect(f.cash).toBe(before-cost)
  tick(g);tick(g)
  expect(estimate(p,f,w.t,town(g))).toMatchObject({pay,housing:0,travel:0})
  expect(f.apart).toBe(0)
  expect(JSON.stringify(g.book.facts[source])).toBe(record)
})

test('短期待崗不視為退休或搬家，正式回任後才取新職分工',()=>{
  const {g,w,p,f,place,move,option}=setup(true)
  w.t++
  const old=leave(w,p)
  p.departure={at:w.t,reason:'卸任'}
  p.awaitingPost={source:'卸任原件',from:w.t,former:old.id,grade:p.grade,restored:false}
  expect(town(g)).toBe(place)
  expect(option()).toBeUndefined()
  expect(()=>step(g,move)).toThrow()
  expect(tenure(w,p)).toBeUndefined()
  const target=index(w).byPlaceGrade[place][p.grade].find(s=>!s.party&&holder(w,s,false)&&s.person!==w.spouse)!
  leave(w,w.people[target.person!])
  w.t++
  expect(resumeOffice(g,p.id,target.id)).toBe(true)
  expect(tenure(w,p)).toBeTruthy()
  expect(dutySeat(w,p)).toBe(target)
  expect(f.home).not.toBe(town(g))
  expect(option()).toBeUndefined()
})

test('退休留原地只見經手工程，仍須答覆原案，不能動用現任職權',()=>{
  const {g,w,p,place}=setup()
  const author=localTeam(g,place).find(v=>v.grade>=2)!
  const mine=launch(g,place,0,author,1)
  step(g,{type:'works',id:mine.id,mode:'inspect'})
  g.nextWork=0
  scheduleEvents(g)
  step(g,{type:'choose',id:pending(g)!.options[0].id})
  const project=g.projects[0]
  retire(g)
  const unseen=launch(g,place,1,author,1)
  const cards=regionView(g).cards
  expect(cards.some(v=>v.id===unseen.id)).toBe(false)
  const card=cards.find(v=>v.id===mine.id)!
  expect(card.status).toBe('原任經手')
  expect(card.facts.find(f=>f.label==='你的職權')?.value).toContain('已交職')
  expect(card.commands).toEqual([])
  expect(()=>step(g,{type:'works',id:unseen.id,mode:'inspect'})).toThrow('未在職')
  project.capacity=-1000
  w.t=project.due
  reviewProjects(g)
  expect(beforeAdvance(g,p.id)?.kind).toBe('原經手人說明')
  expect(pending(g)?.options.map(o=>o.id)).not.toContain('field')
  expect(()=>step(g,{type:'choose',id:'field'})).toThrow()
  const previous=structuredClone(g.locals[place])
  step(g,{type:'choose',id:'correct'})
  expect(beforeAdvance(g,p.id)).toBeUndefined()
  expect(project.amendment?.action).toBe('correct')
  expect(g.locals[place]).toEqual(previous)
})

test.each(['先搬家','先送達'])('退休後仍須就原任收款答覆，原件不變也不恢復職權 · %s',order=>{
  const {g,w,p,place,move}=setup(true)
  const who=officer(p.id),id='原任地收款'
  w.seed=8 // 兩種搬遷順序都採取得本人筆錄的受控情境。
  expect(transfer(g,{id,from:contractor(g).id,to:who,benefit:who,cents:1800,kind:'利益款項',text:'本人收款。'})).toBe(true)
  const original=JSON.stringify(g.book.facts[id])
  retire(g)
  if(order==='先搬家')step(g,move)
  const c=lodge(g,{subject:p.id,place,at:w.t,cause:'舉報',issue:'違規收受',mandatory:true,fact:id})
  c.stage='初核'
  investigate(g,c,'查帳')
  investigate(g,c,'談話')
  openHearing(g,c)
  const h=hearings(g,c)[0],d=rightsDecision(g)!
  expect(d.kind).toBe('紀律')
  const choice=d.options.find(o=>o.id.endsWith('-review'))!
  expect(()=>step(g,{type:'advance',ticks:1})).toThrow()
  if(order==='先送達'){
    expect(()=>step(g,move)).toThrow('先答覆')
    expect(town(g)).toBe(place)
  }
  step(g,{type:'choose',id:choice.id})
  expect(h.answered).toBeDefined()
  expect(rightsDecision(g)).toBeNull()
  if(order==='先送達')step(g,move)
  expect(town(g)).not.toBe(place)
  expect(JSON.stringify(g.book.facts[id])).toBe(original)
  expect(tenure(w,p)).toBeUndefined()
})

test('退休後已添置的耐用品仍在半月恢復生效，沒有普通席位也只加一次',()=>{
  const {g}=setup()
  retire(g)
  g.energy=43
  const control=structuredClone(g)
  step(g,{type:'spend',id:'appliance'})
  for(const game of [g,control])step(game,{type:'advance',ticks:1})
  expect(g.w.t).toBe(control.w.t)
  expect(g.energy).toBe(control.energy+1)
})
