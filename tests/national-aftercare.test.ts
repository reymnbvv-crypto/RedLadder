import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {biography} from '../packages/career/biography.ts'
import {lodge} from '../packages/career/cases.ts'
import {coordination,directiveAction} from '../packages/career/directives.ts'
import {estateLiving,settleEstate} from '../packages/career/estate.ts'
import {inform,officer,readFile,record,unit} from '../packages/career/events.ts'
import {start,step} from '../packages/career/game.ts'
import {governanceView,provinceAction} from '../packages/career/governance.ts'
import {initInspectionCareer,inspectors} from '../packages/career/inspectionCareer.ts'
import type {Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {holder,index,regionId} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {procedure} from '../packages/career/officials/review.ts'
import {exitAction,exitTick,exitView} from '../packages/career/separation.ts'
import {home,me} from '../packages/career/society.ts'
import {acceptOpening,assignCase,caseCandidates,opening,teamDuty} from '../packages/career/taskforce.ts'
import {firstDay} from '../packages/career/time.ts'

let entry:string,roster:string
beforeAll(()=>{
  entry=JSON.stringify(start(defaults))
  roster=JSON.stringify(initialize(25,960,undefined,true))
},90000)
const open=():Game=>JSON.parse(entry)

// 2019 年在任名冊換觀察身分，只驗各席的實際職權、交接與留卷，沒有替玩家設置升遷捷徑。
function office(agency:string|undefined,grade:number){
  const g=open(),f=home(g)
  g.w=JSON.parse(roster)
  const w=g.w,area=regionId(agency?'central':'ah')
  const s=index(w).byPlace[area].find(s=>s.grade===grade&&!s.party&&
    (agency?s.agency===agency:s.field===(grade>=7?'綜合':'財政')))!
  const p=holder(w,s,false)!
  w.player=p.id
  g.families[p.id]=f
  g.inspectionCareer=undefined
  g.contacts=[];g.circle=[];g.visits=[];g.agenda=[];g.joined=w.t
  return {g,w,s,p}
}
function apply(g:Game,mode:'辭去公職'|'提前退休'){
  exitAction(g,exitView(g).options.find(o=>o.action.mode===mode)!.action)
}
function tick(g:Game){g.w.t++;exitTick(g)}

test('省級選任職一年門檻、中央任免權限及機關領導的辭公職期限分開核對',()=>{
  for(const [agency,grade,who,days,elected] of [
    [undefined,8,'本級人大',90,true],[undefined,7,'本級人大',90,true],
    [undefined,6,'任免機關',90,false],['finance',8,'全國人大',90,false],
    ['finance',7,'國務院',90,false],['court',6,'任免機關',30,false]
  ] as const){
    const {g,p,w}=office(agency,grade)
    p.terms.at(-1)!.from=w.t-8
    const v=exitView(g)
    expect(v.detail[0]).toContain(who)
    expect(v.options.some(o=>o.action.mode==='卸任')).toBe(!elected)
    if(elected)expect(v.detail.join('')).toContain('選任領導職尚未滿一年')
    apply(g,'辭去公職')
    expect(g.exit.request?.deadline).toBe(firstDay(w.t)+days)
  }
},30000)

test('中央部長交回職權後只領一次核定待遇，任用程序、換屆和親辦協調案在傳記可查',()=>{
  const {g,w,s,p}=office('finance',8),term=p.terms.at(-1)!
  term.procedure=procedure(s,term.from)
  term.reviews=[{at:w.t,result:'留任',basis:'本屆考察與班子評議'}]
  const key=coordination(g).options.find(o=>!o.disabled)!.id
  directiveAction(g,key)
  const id=g.directives![0].evidence[0]
  apply(g,'提前退休')
  tick(g)
  expect(g.exit.request?.stage).toBe('交接')
  expect(s.person).toBe(p.id)
  tick(g)
  expect(s.person).toBeNull()
  expect(s.opening?.previous).toBe(p.id)
  expect(p.departure).toEqual({at:w.t,reason:'提前退休'})
  expect(p.pension?.permille).toBeGreaterThan(0)
  expect(coordination(g).options).toEqual([])
  expect(()=>directiveAction(g,key)).toThrow()
  exitTick(g)
  expect(g.exit.entries.filter(r=>g.book.facts[r.source].kind==='退休待遇')).toHaveLength(1)
  const b=biography(g)
  expect(b.sources[b.places.at(-1)!.ref-1].original).toContain(term.procedure)
  expect(b.chapters[1].lines.some(x=>x.kind==='換屆'&&x.text.includes('留任'))).toBe(true)
  expect(b.chapters[3].lines.filter(x=>x.text===g.book.facts[id].text)).toHaveLength(1)
},30000)

test('省級重點和專案引用同一原件只編一次，退後的傳聞不得補成原文',()=>{
  const {g,p,w}=office(undefined,8)
  provinceAction(g,governanceView(g).annual.find(o=>!o.disabled)!.id)
  provinceAction(g,governanceView(g).projects.find(o=>!o.disabled)!.id)
  const [annual,project]=g.province!.projects[0].evidence
  expect(annual).toBe(g.province!.annual[0].source)
  const who=officer(p.id)
  delete g.book.heard[who]![project]
  inform(g,project,who,'傳聞','據稱款項已經下撥')
  apply(g,'提前退休')
  tick(g);tick(g)
  expect(governanceView(g).role).toBe('')
  const first=biography(g)
  expect(first.sources.filter(s=>s.original.includes(g.book.facts[annual].text))).toHaveLength(1)
  expect(JSON.stringify(first)).not.toContain('據稱款項已經下撥')
  expect(JSON.stringify(first)).not.toContain(g.book.facts[project].text)
  const received='收到省級專案移交回執。'
  inform(g,project,who,'通知',received)
  const next=biography(g)
  expect(next.chapters[3].lines).toContainEqual(expect.objectContaining({kind:'省級施政',text:received}))
  expect(JSON.stringify(next)).not.toContain(g.book.facts[project].text)
  expect(w.t).toBe(962)
},30000)

test('全國局核准交接後身故，呈請與核准留卷、本人日程終止，身後一年不重結遺產',()=>{
  const g=open(),p=me(g),w=g.w,seat=w.seats[p.seat!]
  apply(g,'辭去公職')
  tick(g)
  expect(g.exit.request?.stage).toBe('交接')
  const original=structuredClone(g.exit.entries)
  const id='死亡證明'
  record(g,{id,at:w.t,text:'確認病故。',kind:'死亡證明',actors:[unit('醫院')],subject:p.id})
  expect(death(g,p.id,'病故',id)).toBe(true)
  expect(p.handover).toBeUndefined()
  expect(g.exit.request).toBeUndefined()
  expect(g.exit.entries).toEqual(original)
  expect(exitView(g).options).toEqual([])
  expect(seat.opening?.previous).toBe(p.id)
  expect(w.pending.filter(i=>i===seat.id)).toHaveLength(1)
  expect(death(g,p.id,'病故',id)).toBe(false)
  const account=settleEstate(g),first=biography(g)
  expect(settleEstate(g)).toEqual(account)
  const before=JSON.stringify([p,home(g),account])
  step(g,{type:'after',years:1})
  expect(JSON.stringify([p,home(g),g.estate.settlement])).toBe(before)
  const next=biography(g)
  expect(next.sources.slice(0,first.sources.length)).toEqual(first.sources)
  expect(next.sources.filter(s=>s.register==='遺產管理人報表')).toHaveLength(1)
},30000)

test('同日先登記本人死亡再登記幹部配偶死亡，兩人各自析產，身後續記不向死者分配',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部',party:true}),w=g.w,p=me(g),q=w.people[w.spouse!]
  const t=w.t=5,day=firstDay(t+1)-1,peer=officer(q.id)
  for(const person of [p,q]){
    const id='病故證明-'+person.id
    record(g,{id,at:t,day,kind:'死亡證明',text:'診斷後登記。',actors:[unit('醫院')],subject:person.id})
    expect(death(g,person.id,'病故',id,day)).toBe(true)
  }
  const account=settleEstate(g)
  expect(g.estate.successions[peer]?.some(x=>x.owner===officer(p.id))).toBe(false)
  expect(account.awards.some(x=>x.owner===peer)).toBe(false)
  expect(estateLiving(g,peer,t)).toBe(false)
  const notice=Object.values(g.book.facts).find(f=>f.kind==='親屬死亡')!
  expect(notice.links).toContain(q.death!.source)
  expect(g.book.heard[officer(p.id)]?.[notice.id]).toBeUndefined()
  step(g,{type:'after',years:1})
  expect(estateLiving(g,peer,t+24)).toBe(false)
},90000)

test('中央卷的省級協查員身故，按當日收回委派與專案，其他承辦人繼續核閱',()=>{
  const {g,w,s,p}=office('finance',8),at=w.t,day=firstDay(at)+3
  initInspectionCareer(g)
  const fact='中央案件原件'
  record(g,{id:fact,kind:'正式反映',at,subject:p.id,actors:[unit('收件處')],text:'收到具名反映。'})
  const c=lodge(g,{fact,cause:'舉報',issue:'利益交換',place:s.place,subject:p.id,at,mandatory:false})
  const peer=inspectors(g,regionId('ah')).find(a=>opening(g,c,a)==='申請協查')!
  const m=acceptOpening(g,c,peer.person,'申請協查')
  const other=assignCase(g,c,caseCandidates(g,c,'調查')[0],'調查')
  expect(teamDuty(g,c,peer.person)).toBe('調查')
  expect(g.inspectionCareer!.missions[peer.person].source).toBe(m.source)
  const source='醫療證明'
  record(g,{id:source,kind:'死亡證明',actors:[unit('醫院')],subject:peer.person,text:'登記病故。',at,day})
  expect(death(g,peer.person,'病故',source,day)).toBe(true)
  expect(g.inspectionCareer!.missions[peer.person]).toBeUndefined()
  expect(g.inspectionCareer!.active[peer.person]).toBeUndefined()
  expect(g.book.files[c.id].grants[m.grant].until).toBe(at)
  expect(c.team!.members.find(x=>x.source===m.source)?.until).toBe(at)
  expect(c.entries.at(-1)).toMatchObject({kind:'收回委派',actor:peer.person,day})
  expect(()=>readFile(g,c.id,peer.person)).toThrow()
  expect(teamDuty(g,c,other.person)).toBe('調查')
},30000)
