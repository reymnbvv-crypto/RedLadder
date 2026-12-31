import {expect,test} from 'vitest'
import {defaults,type Action,type Decision,type View} from '../packages/career/api.ts'
import {eventReader,parseAction,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {mirrorNext} from '../packages/career/mirror.ts'
import {date} from '../packages/career/time.ts'
import {display} from '../packages/career/view.ts'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'

const archive=release(rebuild(approved()))
const read=(g:Game)=>display(g,archive)
const setup={...defaults,year:1991,seed:323} as const
const choose=(id:string):Action=>({type:'choose',id})
const budget=(g:Game)=>[g.energy,g.visits.length]
const actions=(d:Decision)=>d.options.map(({id,disabled,cost})=>({id,disabled,cost}))
function letter(g:Game,type:string){
  const original=pending(g)!,d=read(g).decision!
  expect(d.event?.type).toBe(type)
  expect(d.event?.question).toBeTruthy()
  expect(d.options.every(o=>!!o.action)).toBe(true)
  expect(actions(d)).toEqual(actions(original))
  expect(d.facts).toEqual(original.facts)
  expect(d.facts.every(f=>!!f.key)).toBe(true)
  return d
}

test('皖閩原名冊普通生涯從家事到跨地請託，承諾與經手各自結算，重讀和同版重播一致',()=>{
  // 這局在借調後才收到外地的資源請託。沒有植入案源或更動權限。
  const opening={...defaults,party:true,married:true,seed:15}
  const g=start(opening,undefined,'皖閩對照'),trail:Action[]=[]
  function play(a:Action){step(g,a);trail.push(a)}
  play({type:'spend',id:'together'})
  const care=letter(g,'family.support').options.find(o=>o.action==='repair')!
  play(choose(care.id))
  expect(care.next).toContain(date(read(g).homePromises.find(p=>p.key==='company')!.due))
  for(const type of ['policy.work','career.offer','career.assignment']){
    play({type:'advance',ticks:32-g.w.t})
    const d=letter(g,type)
    if(type==='career.assignment')expect(d.facts.find(f=>f.key==='spouseIntent')?.section).toBe('position')
    play(choose(d.options.find(o=>!o.disabled)!.id))
  }
  play({type:'advance',ticks:32-g.w.t})
  const saved=JSON.stringify(g),d=letter(g,'deal.contact')
  expect(d.event?.variant).toBe('deal.resources')
  expect(d.facts.find(f=>f.key==='reason')?.section).toBe('reason')
  expect(read(g).decision).toEqual(d)
  expect(JSON.stringify(g)===saved).toBe(true)
  const reopened:Game=JSON.parse(saved)
  expect(read(reopened).decision).toEqual(d)
  const agree=d.options.find(o=>o.action==='agree')!,before=budget(g)
  expect(agree.cost).toBeUndefined()
  expect(agree.next).toContain('1 個時段及 2 點精力')
  expect(agree.risk).toContain('查核')
  play(choose(agree.id))
  expect(budget(g)).toEqual(before)
  const v=read(g),deal=v.deals.rows.find(r=>r.agreed)!
  expect(deal.actions).toContain('關說')
  expect(deal.actions).not.toContain('履行')
  expect(agree.next).toContain(deal.lobby)
  expect(d.facts.find(f=>f.key==='deadline')?.value).toContain(date(deal.due!))
  expect(v.commitments.find(c=>c.deal===deal.id)).toMatchObject({status:'待我辦理',due:deal.due})
  play({type:'deal',id:deal.id,version:deal.version,mode:'關說'})
  expect(budget(g)).toEqual([before[0]-2,before[1]+1])
  const replay=start(opening,undefined,'皖閩對照')
  for(const a of JSON.parse(JSON.stringify(trail)))step(replay,parseAction(a))
  for(const a of trail.slice(-2))step(reopened,a)
  const end=JSON.stringify(g)
  for(const copy of [reopened,replay])expect(JSON.stringify(copy)===end).toBe(true)
},30000)

test('人事協調的補核只用一格，送會後不再顯示交換選項或預告票數',()=>{
  const g=start({...setup,scenario:'slate'})
  const startVote=letter(g,'council.nominate').options.find(o=>o.action==='nominate')!
  step(g,choose(startVote.id))
  const consult=letter(g,'council.consult'),verify=consult.options.find(o=>o.action==='verify')!
  expect(consult.options.find(o=>o.action==='exchange')?.next).toContain('才須回報')
  expect(verify.cost).toBe('剩餘時段 3 → 2 個時段')
  const before=budget(g)
  step(g,choose(verify.id))
  expect(budget(g)).toEqual([before[0],before[1]+1])
  expect(read(g).log[0].text).toContain('剩餘時段 3 → 2 個時段')
  const vote=letter(g,'council.vote')
  expect(vote.options.some(o=>o.action==='exchange')).toBe(false)
  expect(JSON.stringify(vote)).not.toMatch(/得票\s*\d|\d+\s*票贊成/)
},60000)

function oldFile(mirror:'舊案前任'|'舊案現查'){
  const g=start({...setup,mirror})
  for(let i=0;i<15;i++){
    const a=mirrorNext(g,pending(g))
    if(!a)return g
    step(g,a)
  }
  throw Error('未收到'+mirror+'的來文')
}
const papers=(v:View)=>JSON.stringify([v.decision,v.duty.files,v.cases.files,v.commitments])
test('同一份重啟舊案，查案人不能預讀前任回執，當事人的申辯函也不含私下施壓材料',()=>{
  const original=oldFile('舊案前任'),investigator=oldFile('舊案現查')
  const receipt=original.book.facts['mirror-receipt'],incident=original.book.facts['mirror-incident']
  const file=Object.values(original.cases.files).find(c=>c.origins.some(o=>o.fact==='mirror-reopen'))!
  const pressure=original.book.facts[file.pressure!]
  expect(investigator.book.facts[receipt.id]).toEqual(receipt)
  expect(investigator.book.facts[incident.id]).toEqual(incident)
  expect(investigator.book.facts[pressure.id]).toEqual(pressure)
  const prompt=letter(investigator,'duty.pressure'),v=read(investigator)
  expect(eventReader(investigator).office).toEqual([expect.stringMatching(/^(紀檢|監察)$/)])
  const speaker=prompt.facts.find(f=>f.key==='pressure')!
  expect(speaker.section).toBe('position')
  expect(papers(v)).not.toContain(receipt.text)
  expect(papers(v)).not.toContain(incident.text)
  const check=v.duty.files[0].options.find(o=>o.action.mode==='調閱'&&o.action.channel==='職權')!
  const before=budget(investigator)
  expect(prompt.facts.find(f=>f.key==='reviewCost')?.value).toContain('1 個時段、'+v.duty.cost+' 點精力')
  step(investigator,check.action)
  expect(budget(investigator)).toEqual([before[0]-v.duty.cost,before[1]+1])
  const spent=budget(investigator)
  step(investigator,choose(prompt.options.find(o=>o.action==='register')!.id))
  expect(budget(investigator)).toEqual(spent)
  step(investigator,{type:'advance',ticks:1})
  const follow=letter(investigator,'duty.investigate')
  expect(follow.facts.some(f=>f.key==='pressure')).toBe(false)
  const fileView=papers(read(investigator))
  expect(fileView).toContain(incident.text)
  expect(fileView).not.toContain(receipt.text)
  const inquiry=letter(original,'case.inquiry')
  // 兩次移交仍可追溯，交給當事人的案由只列一次。
  expect(file.origins.filter(o=>o.issue==='失職').length).toBeGreaterThan(1)
  expect(inquiry.facts.find(f=>f.key==='subject')?.value.match(/失職/g)).toHaveLength(1)
  const personal=papers(read(original))
  expect(personal).toContain(receipt.text)
  expect(personal).not.toContain(pressure.text)
  expect(personal).not.toContain(speaker.value)
  step(original,choose(inquiry.options.find(o=>o.action==='ok')!.id))
  step(original,{type:'advance',ticks:1})
  const statement=letter(original,'case.statement')
  expect(statement.facts.find(f=>f.key==='subject')?.value).toContain('失職')
  expect(statement.options.some(o=>o.action==='review')).toBe(true)
  const disclosed=papers(read(original))
  expect(disclosed).not.toContain(pressure.text)
  expect(disclosed).not.toContain(speaker.value)
  expect(()=>step(original,choose(prompt.options[0].id))).toThrow()
},60000)
