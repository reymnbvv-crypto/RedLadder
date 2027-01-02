import {expect,test} from 'vitest'
import {defaults,reviewCost} from '../packages/career/api.ts'
import {caseAction,casesTick,lodge} from '../packages/career/cases.ts'
import {inform,officer,record,unit} from '../packages/career/events.ts'
import {contractor,transfer} from '../packages/career/finance.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {initInspectionCareer,inspectors} from '../packages/career/inspectionCareer.ts'
import {deskDecision} from '../packages/career/oversight.ts'
import {home,me,newSociety,town} from '../packages/career/society.ts'
import {assignCase} from '../packages/career/taskforce.ts'
import {date} from '../packages/career/time.ts'

test('核對與補查保留辦理狀態，申辯案由只能引用本人已收到的完整通知',()=>{
  const g=start({...defaults,party:true,background:'高幹子弟',seed:323}),id=me(g).id,who=officer(id)
  g.w.seed=11 // 同追繳送達測例，先取得本人親歷的收款陳述。
  transfer(g,{id:'受款',from:contractor(g).id,to:who,benefit:who,cents:1800,kind:'利益款項',text:'本人收取工程行款項。'})
  const file=lodge(g,{subject:id,place:town(g),at:g.w.t,cause:'舉報',issue:'違規收受',mandatory:true,fact:'受款'})
  function nextLetter(){
    for(let n=0;n<12&&!pending(g);n++){g.w.t++;casesTick(g)}
    return pending(g)!
  }
  const q=nextLetter()
  expect(q.facts.map(f=>f.key)).toEqual(['served','agency','subject'])
  expect(q.facts.find(f=>f.key==='subject')).toMatchObject({section:'basis',value:expect.stringContaining('違規收受')})
  caseAction(g,{type:'case',mode:'補查',id:'receipt-1'})
  expect(pending(g)!.facts.at(-1)).toMatchObject({key:'supplement',section:'basis'})
  expect(pending(g)!.options).toHaveLength(1)
  step(g,{type:'choose',id:q.options[0].id})
  const statement=nextLetter()
  expect(statement.facts.find(f=>f.key==='subject')?.value).toContain('擬認定收受')
  const source=file.entries.findLast(e=>e.kind==='事實告知')!.source!
  const notices=g.book.heard[who]![source]!
  delete g.book.heard[who]![source]
  inform(g,source,who,'通知','原件仍待送達。',unit(file.primary))
  expect(pending(g)!.facts.some(f=>f.key==='subject')).toBe(false)
  expect(JSON.stringify(pending(g))).not.toContain('擬認定收受')
  g.book.heard[who]![source]=notices
  step(g,{type:'choose',id:statement.options[0].id})
  const decision=nextLetter()
  expect(decision.facts.some(f=>f.key?.startsWith('remedy')&&f.value.includes('1979-'))).toBe(true)
  expect(decision.facts.every(f=>f.section==='basis')).toBe(true)
  expect(decision.options.find(o=>o.id.endsWith('-decline'))?.risk).toContain('分項')
},15000)

test('調查分工列明交回授權日，另調材料才適用難度成本，交報告不扣時段和精力',()=>{
  const state=newSociety(761),opening=start(defaults)
  state.w.t=288
  initInspectionCareer(state)
  const g={...opening,...state}
  const id=inspectors(g,0,'調查').find(p=>p.kind==='行政監察'&&p.qualified)!.person
  g.w.player=id
  home(g).arrangement=home(opening).arrangement
  const person=g.w.people.find(p=>p.seat!==null&&g.w.seats[p.seat].place===0&&!g.w.seats[p.seat].party&&
    p.retire>g.w.t&&p.grade<=1&&!g.inspectionCareer?.active[p.id])!
  const subject=person.id,at=g.w.t
  record(g,{id:'文件',kind:'正式反映',at,subject,text:'未入卷的原始線索。',actors:[unit('送件機關')]})
  const c=lodge(g,{subject,fact:'文件',at,place:0,cause:'舉報',issue:'利益交換',mandatory:true})
  c.stage='立案'
  const grant=assignCase(g,c,id,'調查')
  g.w.difficulty='寫實'
  const ask=deskDecision(g)!
  expect(ask.facts.find(f=>f.key==='authority')).toMatchObject({section:'basis',value:expect.stringContaining(date(grant.until))})
  expect(ask.facts.find(f=>f.key==='reviewCost')?.value).toContain(reviewCost('寫實')+' 點精力')
  expect(JSON.stringify(ask)).not.toContain('未入卷')
  const before=g.energy
  step(g,{type:'choose',id:ask.options[0].id})
  expect([g.energy,g.visits.length]).toEqual([before,0])
},15000)
