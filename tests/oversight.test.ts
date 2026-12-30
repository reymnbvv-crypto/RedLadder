import {beforeAll,expect,test} from 'vitest'
import {defaults,mirrors,type Mirror} from '../packages/career/api.ts'
import {scope,casesTick,casesView,jointAuthority,lodge,mergeFiles,newCases,seek,type FileCase} from '../packages/career/cases.ts'
import {known,officer,readFile,record,unit} from '../packages/career/events.ts'
import {financeView} from '../packages/career/finance.ts'
import {parseAction,parseSetup,pending,start,step} from '../packages/career/game.ts'
import {initInspectionCareer,inspectionPost,inspectors,newInspectionCareer,inspectionCareerTick} from '../packages/career/inspectionCareer.ts'
import {hearings} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {mirrorNext} from '../packages/career/mirror.ts'
import {deskAction,deskView,type DeskAction} from '../packages/career/oversight.ts'
import {province} from '../packages/career/officials.ts'
import {firstDay} from '../packages/career/time.ts'
import {me} from '../packages/career/society.ts'
import {assignCase,syncTeam,teamDuty} from '../packages/career/taskforce.ts'

const saved:Partial<Record<Mirror,string>>={}
let allocation:string
const subject=(g:Game)=>Object.values(g.cases.files).find(c=>c.origins.some(o=>o.fact.startsWith('mirror-')))!
const fresh=(scene:Mirror):Game=>JSON.parse(saved[scene]!)
const option=(g:Game,mode:DeskAction['mode'],channel?:DeskAction['channel'])=>deskView(g).files[0].options
  .find(o=>o.action.mode===mode&&o.action.channel===channel)!.action
function answer(g:Game,mode:string){
  const id=pending(g)!.options.find(o=>o.id.endsWith('-'+mode))!.id
  step(g,{type:'choose',id})
}
function next(g:Game){
  const d=pending(g)
  step(g,d?{type:'choose',id:d.options.find(o=>!o.disabled)!.id}:{type:'advance',ticks:1})
}
function close(g:Game){
  const c=subject(g)
  for(let i=0;i<55&&c.stage!=='結案';i++)next(g)
  expect(c.stage).toBe('結案')
  return c.result!.map(r=>r.liability)
}
beforeAll(()=>{
  for(const mirror of mirrors){
    const g=start({...defaults,year:1991,seed:323,mirror})
    for(let i=0;i<80;i++){
      const a=mirrorNext(g,pending(g))
      if(!a){saved[mirror]=JSON.stringify(g);break}
      if(mirror==='代付批准'&&subject(g).stage==='初核'&&g.w.t===g.joined+2)allocation=JSON.stringify(g)
      step(g,parseAction(a))
    }
    expect(saved[mirror]).toBeDefined()
  }
},120000)

test('新進紀檢按制度恢復，報到分工不能提前取得地方施政權或卷宗',()=>{
  expect(()=>parseSetup({...defaults,party:false,inspection:'紀檢'})).toThrow()
  expect(()=>parseSetup({...defaults,inspection:'監察'})).toThrow()
  const g=start({...defaults,party:true,inspection:'紀檢'})
  expect(inspectionPost(g,me(g).id)).toMatchObject({kind:'籌備',qualified:false})
  expect(deskView(g)).toMatchObject({places:[],files:[],dispatch:[]})
  step(g,{type:'advance',ticks:3})
  expect(g.projects).toEqual([])
  expect(g.agenda.some(a=>a.kind==='重大卷宗')).toBe(false)
  expect(()=>step(g,{type:'oversight',mode:'提請監督',at:g.w.t,place:g.start.place})).toThrow()
},15000)

test('同一筆代付從四個位置進入，巡視移交不等於本人知情，未通知案件不顯示',()=>{
  const views=mirrors.slice(0,4).map(fresh)
  const [self,investigator,review,chief]=views,original=subject(self)
  const id=me(self).id,bill=self.book.facts['mirror-bill'].links![0]
  expect(new Set(views.map(g=>me(g).id)).size).toBe(4)
  for(const g of views){
    expect(subject(g).id).toBe(original.id)
    expect(g.book.facts[bill]).toEqual(self.book.facts[bill])
    expect(g.book.facts['mirror-bill']).toEqual(self.book.facts['mirror-bill'])
    expect(known(g,officer(id),bill,g.joined)).toHaveLength(0)
    expect(known(g,officer(id),bill,g.joined+2)[0]).toMatchObject({how:'告知'})
  }
  expect(views.map(g=>teamDuty(g,subject(g),me(g).id))).toEqual([undefined,'調查','審理','批准'])
  expect(casesView(self).files).toHaveLength(0)
  expect(deskView(self).files).toHaveLength(0)
  expect(financeView(self).bills[0]).toMatchObject({id:bill,price:7200,returned:false})
  for(const g of [investigator,review,chief])expect(financeView(g).bills).toEqual([])
  expect(deskView(investigator).files[0].materials.map(o=>o.text).join('')).not.toContain('7,200')
  expect(deskView(review).files[0].disposition.join('')).toContain('7,200')
  answer(self,'no')
  expect(close(self)).toEqual(['澄清'])
},20000)

test('先調閱、查證及會商。舊版次拒送，時段用罄仍能迴避，交回後不再可閱',()=>{
  const g=fresh('代付調查'),c=subject(g),id=me(g).id
  const first=option(g,'調閱','查帳')
  expect(first.file).toMatch(/^docket-\d+$/)
  expect(JSON.stringify([deskView(g).files,pending(g)])).not.toContain(c.id)
  expect(()=>step(g,{...first,file:c.id})).toThrow()
  const before=g.energy
  step(g,parseAction(first))
  expect(g.energy).toBe(before-2)
  expect(deskView(g).files[0].materials.some(o=>o.text.includes('7,200.00'))).toBe(true)
  expect(()=>step(g,first)).toThrow()
  expect(g.visits).toHaveLength(1)
  step(g,option(g,'會商'))
  step(g,option(g,'調閱','職權'))
  expect(()=>step(g,option(g,'調閱','談話'))).toThrow('時段')
  step(g,option(g,'申請迴避'))
  expect(()=>readFile(g,c.id,id)).toThrow()
  expect(c.team?.excluded).toContain(id)
  expect(deskView(g).files).toHaveLength(0)
  expect(g.energy).toBe(before-6)
})

test('主動監督核對轄區和對象，無法用相同半月反覆探查或假借對象擴權',()=>{
  const g=fresh('代付調查')
  const v=deskView(g),target=v.places.find(o=>o.people.length)!
  const action={type:'oversight',mode:'提請監督',at:g.w.t,place:target.place,person:target.people[0].id} as const
  expect(()=>step(g,{...action,place:1000})).toThrow()
  expect(()=>step(g,{...action,person:me(g).id})).toThrow()
  expect(g.visits).toHaveLength(0)
  step(g,action)
  expect(g.log.at(-1)?.kind).toBe('主動監督')
  expect(deskView(g).places.some(p=>p.place===target.place)).toBe(false)
  expect(()=>step(g,action)).toThrow('本期已核閱')
  expect(g.visits).toHaveLength(1)
})

test('主管僅分配案件，取得核簽授權前不看原件、不得直接取證或調入外人',()=>{
  const g:Game=JSON.parse(allocation),c=subject(g)
  const work=deskView(g).dispatch[0]
  expect(work.id).toMatch(/^dispatch-\d+$/)
  expect(JSON.stringify(deskView(g).dispatch)).not.toContain(c.id)
  expect(work.actions.length).toBeGreaterThan(0)
  const action=work.actions[0].choices[0].action
  expect(deskView(g).files.some(o=>o.id===c.id)).toBe(false)
  expect(()=>step(g,{...action,file:c.id})).toThrow()
  expect(()=>step(g,{...action,person:c.subjects[0]})).toThrow()
  expect(()=>step(g,{...action,mode:'調閱',person:undefined})).toThrow()
  step(g,action)
  expect(c.entries.some(r=>r.kind==='核實'&&r.actor===action.person)).toBe(true)
  expect(c.handling?.actions.at(-1)?.mode).toBe('交辦')
  expect(()=>readFile(g,c.id,me(g).id)).toThrow()
  expect(()=>step(g,action)).toThrow()
})

test.each(['包庇','選擇性處理'] as const)('承辦人要求%s後自原案退出，同人以獨立卷宗受調查',mode=>{
  const g=fresh('代付調查'),c=subject(g),id=me(g).id
  const before=JSON.stringify(g.book.facts['mirror-bill'])
  step(g,option(g,mode))
  expect(teamDuty(g,c,id)).toBeUndefined()
  expect(c.team!.excluded).toContain(id)
  next(g)
  const other=g.cases.byPerson[id].map(k=>g.cases.files[k]).find(v=>v.origins.some(o=>o.issue==='干預案件'))!
  expect(other.id).not.toBe(c.id)
  expect(other.subjects).toContain(id)
  expect(JSON.stringify(g.book.facts['mirror-bill'])).toBe(before)
  expect(close(g)).toContain('利益交換')
},20000)

test.each([['代付審理','退補','送覆核'],['代付批准','退回重審','核簽']] as const)('%s顯示擬處、退回及限次再核。沒有代簽或直接判刑', (scene,back,sign)=>{
  const g=fresh(scene),c=subject(g)
  const before=JSON.stringify(g)
  expect(deskView(g).files[0].disposition.join('')).toContain('另行移送司法機關')
  expect(JSON.stringify(g)).toBe(before)
  expect(()=>step(g,{type:'oversight',at:g.w.t,mode:'調閱',channel:'查帳',file:c.id,version:c.revision})).toThrow()
  expect(()=>step(g,{type:'advance',ticks:1})).toThrow()
  expect(pending(g)?.options.some(o=>o.title.includes('刑'))).toBe(false)
  if(sign==='核簽'){
    step(g,{type:'order',area:'辦案',mode:'委託日常'})
    expect(pending(g)?.kind).toBe('辦案')
  }
  answer(g,back)
  expect(deskView(g).files.some(v=>v.id===c.id)).toBe(false)
  for(let i=0;i<14&&pending(g)?.kind!=='辦案';i++)next(g)
  expect(pending(g)?.options.some(o=>o.id.endsWith('-'+back))).toBe(false)
  expect(hearings(g,c).every(h=>!h.effect&&!h.court)).toBe(true)
  answer(g,sign)
  expect(close(g)).toContain('利益交換')
  expect(c.handling!.actions.filter(a=>a.person===me(g).id&&a.mode===sign)).toHaveLength(1)
  expect(c.entries.filter(r=>r.kind==='移送司法').length).toBeLessThanOrEqual(1)
},20000)

test.each(['登記干預','拒絕請託','包庇'] as const)('舊案現查遇說情，%s留下本人決定及可核原件',mode=>{
  const g=fresh('舊案現查'),c=subject(g),pressure=c.handling!.pressure!
  expect(pending(g)?.title).toBe('有人來說情')
  expect(JSON.stringify(deskView(g).files)).not.toContain('本人留存的查核回執')
  answer(g,mode)
  expect(g.book.facts[pressure.answer!].kind).toBe(mode)
  expect(g.book.facts[pressure.source].kind).toBe('私下施壓')
  if(mode==='登記干預')expect(g.cases.byPerson[pressure.by].some(k=>g.cases.files[k].origins
    .some(o=>o.issue==='干預案件'&&o.fact===pressure.source))).toBe(true)
  if(mode==='包庇')expect(c.team!.excluded).toContain(me(g).id)
})

test('十年前同一件舊案只改交件決定。新證據改變責任，原處理、當年任期與事故均保留',()=>{
  const a=fresh('舊案前任'),b=fresh('舊案前任')
  const c=subject(a)
  expect(c.reopening).toBe(true)
  expect(a.book.facts['mirror-reopen'].at-a.book.facts['mirror-incident'].at).toBe(240)
  const file=casesView(a).files[0],source=file.options[0].id
  expect(source).toMatch(/^paper-\d+$/)
  expect(()=>step(a,{type:'case',mode:'送件',id:file.id,source:'mirror-receipt'})).toThrow()
  step(a,{type:'case',mode:'送件',id:file.id,source})
  expect(c.entries.at(-1)!.source).toBe('mirror-receipt')
  expect(close(a)).toEqual(['澄清'])
  expect(close(b)).toEqual(['失職'])
  expect(c.archived).toEqual(subject(b).archived)
  for(const id of ['mirror-incident','mirror-receipt','mirror-report','mirror-reopen'])expect(a.book.facts[id]).toEqual(b.book.facts[id])
},20000)

test('同一代付案的調閱精力依難度為一至三點，授權材料及當事人程序相同',()=>{
  const results=[]
  for(const [index,difficulty] of (['寬鬆','標準','寫實'] as const).entries()){
    const g=fresh('代付調查')
    g.start.difficulty=g.w.difficulty=difficulty
    const cost=index+1,before=deskView(g)
    expect(before.cost).toBe(cost)
    const read=option(g,'調閱','查帳')
    g.energy=cost-1
    expect(()=>step(g,read)).toThrow('精力不足')
    expect(deskView(g).files).toEqual(before.files)
    g.energy=cost
    step(g,read)
    expect(g.energy).toBe(0)
    results.push({files:deskView(g).files,served:g.cases.notified})
  }
  expect(results[0]).toEqual(results[1])
  expect(results[1]).toEqual(results[2])
})

test('主管按兩份初核登記併案和分卷，原調查委派收回，分卷不再抽查或反覆合併',()=>{
  const g=fresh('代付分工'),c=subject(g),id=me(g).id
  const second=g.cases.files[c.related[0]],other=second.subjects[0]
  const work=deskView(g).dispatch.flatMap(r=>r.plans)
  expect(work).toHaveLength(1)
  const a=work[0].action
  expect(a.mode).toBe('併案')
  expect(a.related).toMatch(/^dispatch-\d+$/)
  const summary=JSON.stringify(work)
  for(const secret of [c.id,second.id,g.w.people[other].name,'mirror-bill','7,200'])expect(summary).not.toContain(secret)
  expect(()=>step(g,{...a,related:second.id})).toThrow()
  expect(()=>step(g,{...a,relatedVersion:a.relatedVersion!+1})).toThrow()
  expect(()=>step(g,{...a,related:undefined})).toThrow()
  expect(()=>step(g,{...a,person:id})).toThrow()
  const clerk=c.team!.members[0].person,energy=g.energy
  expect(teamDuty(g,c,clerk)).toBe('調查')
  const stale=deskView(g).dispatch[0].actions[0].choices[0].action
  step(g,parseAction(a))
  expect(c.subjects).toHaveLength(2)
  expect(c.entries.at(-1)?.kind).toMatch(/併案|移交|協查/)
  expect(second).toMatchObject({stage:'合併',into:c.id})
  expect(g.energy).toBe(energy-2)
  expect(g.visits).toHaveLength(1)
  expect(teamDuty(g,c,clerk)).toBeUndefined()
  expect(()=>readFile(g,c.id,id)).toThrow()
  expect(()=>step(g,stale)).toThrow()
  expect(()=>step(g,a)).toThrow()
  step(g,{type:'advance',ticks:1})
  const joint=JSON.parse(JSON.stringify(g)) as Game
  const split=deskView(g).dispatch.flatMap(r=>r.plans).find(r=>r.action.mode==='分案')!
  expect(split).toBeDefined()
  const branch=JSON.parse(JSON.stringify(g)) as Game
  for(const state of [g,branch])step(state,parseAction(split.action))
  expect(JSON.stringify(g.cases)).toBe(JSON.stringify(branch.cases))
  const child=Object.values(g.cases.files).find(v=>v.splitFrom===c.id)!
  expect(child).toMatchObject({stage:'初核',subjects:[other]})
  expect(c.subjects).not.toContain(other)
  expect(child.entries.filter(e=>e.kind==='分案')).toHaveLength(1)
  expect(child.entries.find(e=>e.kind==='分案批示')?.actor).toBe(id)
  expect(()=>step(g,split.action)).toThrow()
  expect(()=>readFile(g,child.id,id)).toThrow()
  for(let i=0;i<12;i++){
    expect(deskView(g).dispatch.flatMap(r=>r.plans)).toHaveLength(0)
    next(g)
  }
  expect(child.entries.filter(e=>e.kind==='暫存')).toHaveLength(0)
  expect(c.entries.some(e=>e.kind==='立案')).toBe(true)
  close(joint)
  const linked=Object.values(joint.cases.files).find(v=>v.splitFrom===c.id)!
  expect(linked.filed).toBeUndefined()
  expect(linked.entries.some(e=>e.kind==='立案通知')).toBe(false)
  expect(joint.cases.byPerson[other]).not.toContain(c.id)
  expect(joint.cases.notified[other]??[]).not.toContain(c.id)
  const verdicts=[...joint.cases.files[c.id].result!,...linked.result!].map(r=>r.liability)
  for(let i=0;i<45&&(c.stage!=='結案'||child.stage!=='結案');i++)next(g)
  expect([c.stage,child.stage]).toEqual(['結案','結案'])
  expect(verdicts).toEqual(['利益交換','未證實'])
  expect([...c.result!,...child.result!].map(r=>r.liability)).toEqual(verdicts)
  expect(child.result![0].subject).toBe(other)
},30000)

test('同批審計原件下的獨立收據不足以授權併案',()=>{
  const g=fresh('代付分工'),c=subject(g),b=g.cases.files[c.related[0]]
  expect(deskView(g).dispatch.flatMap(r=>r.plans)).toHaveLength(1)
  b.origins[0]={...b.origins[0],fact:c.origins[0].fact,work:undefined}
  const before=deskView(g).dispatch
  expect(before).toHaveLength(2)
  expect(before.flatMap(r=>r.plans)).toHaveLength(0)
  g.w.player=null
  for(let n=0;n<4;n++){g.w.t++;casesTick(g)}
  expect(b.into).toBeUndefined()
  expect(c.subjects).toHaveLength(1)
})

test('主管為自治人物時，同筆約定可合辦初核，查明另一責任類型後分卷，不以重併拖延',()=>{
  const g=fresh('代付分工'),c=subject(g),b=g.cases.files[c.related[0]],chief=me(g).id
  // 合成兩份來函均指向同一約定的對照。其餘任期、授權和證據保持不變。
  b.origins[0].deal=c.origins[0].deal
  g.book.facts[b.origins[0].fact].deal=c.origins[0].deal
  g.cases.byDeal[c.origins[0].deal!].push(b.id)
  g.w.player=null
  for(let n=0;n<4;n++){g.w.t++;casesTick(g)}
  expect(b.stage).toBe('合併')
  expect(c.entries.filter(e=>e.kind==='併案')).toHaveLength(1)
  expect(c.entries.filter(e=>e.kind==='分案')).toHaveLength(1)
  expect(c.entries.find(e=>e.kind==='併案批示')?.actor).toBe(chief)
  expect(c.entries.find(e=>e.kind==='分案批示')?.actor).toBe(chief)
  expect(c.stage).toBe('立案')
  const child=Object.values(g.cases.files).find(v=>v.splitFrom===c.id)!
  expect(child.subjects).toEqual(b.subjects)
})

test('承辦、失去職權或另一卷正在受干預時，不得靠分工號取得調卷權',()=>{
  const g=fresh('代付分工'),c=subject(g),id=me(g).id
  const other=g.cases.files[c.related[0]]
  const a=deskView(g).dispatch.flatMap(r=>r.plans)[0].action
  const clerk=c.team!.members[0].person
  g.w.player=clerk
  expect(()=>step(g,a)).toThrow()
  g.w.player=id
  other.pressure='mirror-other'
  expect(deskView(g).dispatch.flatMap(d=>d.plans)).toHaveLength(0)
  expect(()=>step(g,a)).toThrow()
  delete other.pressure
  me(g).discipline=g.w.t+3
  expect(()=>step(g,a)).toThrow()
  expect(c.subjects).toHaveLength(1)
  expect(g.visits).toHaveLength(0)
})

test('失職函先到仍查另一人的帳目、談話與任期。無實證者不因同卷收到立案通知',()=>{
  const g=fresh('代付分工'),c=subject(g),b=g.cases.files[c.related[0]]
  const main=c.subjects[0],other=b.subjects[0]
  mergeFiles(g,b,c)
  for(let i=0;i<30&&b.stage!=='結案';i++)next(g)
  const child=Object.values(g.cases.files).find(f=>f.splitFrom===b.id)!
  expect(child.subjects).toEqual([main])
  expect(b.filed).toBeUndefined()
  expect(b.entries.some(r=>r.kind==='立案通知')).toBe(false)
  expect(g.cases.byPerson[other]).not.toContain(child.id)
  expect(b.result?.map(r=>r.liability)).toEqual(['未證實'])
  expect(child.filed).toBeDefined()
  for(const ch of ['現場','查帳','談話','職權'])
    expect(b.entries.some(e=>e.kind==='核實'&&e.text.startsWith(ch))).toBe(true)
},20000)

test.each([2011,2021])('%s 次位對象跨省調任，以當期制度決定原機關續查或收回委派分送兩地',year=>{
  const g=fresh('代付分工')
  let c:FileCase
  if(year===2011){
    c=subject(g)
    step(g,deskView(g).dispatch.flatMap(r=>r.plans)[0].action)
    step(g,{type:'advance',ticks:1})
  }else{
    // 另造 2021 年核定管轄的收件情境。沿用席位，清除前一組來函與職務分工。
    const w=g.w
    w.player=null
    g.cases=newCases()
    w.t=1020
    delete g.inspectionCareer
    initInspectionCareer(g)
    const place=0
    const [a,b]=w.people.filter(p=>p.seat!==null&&w.seats[p.seat].place===place&&!w.seats[p.seat].party&&
      p.retire>w.t+3&&!g.inspectionCareer!.active[p.id]&&p.grade<=1&&!p.assignment)
    const actors=[unit('核對移送')]
    record(g,{id:'cross',at:w.t,kind:'正式反映',actors,text:'關聯線索'})
    const make=(subject:number)=>lodge(g,{at:w.t,subject,place,fact:'cross',cause:'舉報',issue:'失職',mandatory:true})
    c=make(a.id)
    mergeFiles(g,c,make(b.id))
    syncTeam(g,c)
    w.t++
  }
  expect(jointAuthority(g,c)).toBe(true)
  const clerk=c.team!.members.find(m=>teamDuty(g,c,m.person)==='調查')!.person
  const p=g.w.people[c.subjects[1]],slot=g.w.seats[p.seat!]
  const other=g.w.seats.find(s=>s.place===9&&s.grade===slot.grade&&s.party===slot.party&&s.person!==null&&g.w.people[s.person].retire>g.w.t)!
  const q=g.w.people[other.person!]
  for(const [who,dest] of [[p,other],[q,slot]] as const){
    who.terms.at(-1)!.to=g.w.t
    who.terms.push({from:g.w.t,seat:dest.id,reason:'平調'})
    who.seat=dest.id
    dest.person=who.id
  }
  if(year===2011){
    // 行政監察按行為時職務定位，原機關續辦，不能直接套後來的管理權限規則。
    expect(jointAuthority(g,c)).toBe(true)
    expect(teamDuty(g,c,clerk)).toBe('調查')
    expect(deskView(g).dispatch.flatMap(x=>x.plans)[0].action.mode).toBe('分案')
    return
  }
  expect(jointAuthority(g,c)).toBe(false)
  expect(teamDuty(g,c,clerk)).toBeUndefined()
  expect(()=>seek(g,c,'查帳',clerk)).toThrow()
  expect(()=>seek(g,c,'查帳')).toThrow()
  g.book.signals=[]
  casesTick(g)
  const child=Object.values(g.cases.files).find(f=>f.splitFrom===c.id)!
  expect(child.subjects).toEqual([p.id])
  expect(c.subjects).not.toContain(p.id)
  expect(child.primary).not.toBe(c.primary)
})

test('2024 派駐取得委派能看在卷材料，另報派出機關核准才可查五項來源',()=>{
  const g=fresh('代付分工'),w=g.w
  const t=24*(2024-1979)+2
  w.t=t-2
  g.cases=newCases()
  w.player=null
  w.offer=null
  g.agenda=[]
  g.visits=[]
  g.energy=100
  for(const p of w.people){p.retire+=t;p.training=16;p.education='大學';delete p.supervision}
  g.inspectionCareer=newInspectionCareer()
  initInspectionCareer(g)
  while(w.t<t){w.t++;inspectionCareerTick(g)}
  const id=inspectors(g,0,'派駐').find(x=>x.kind==='國家監察'&&x.qualified)!.person
  const target=w.people.find(p=>p.seat!==null&&w.seats[p.seat].place===0&&!w.seats[p.seat].party&&!p.party&&p.grade<=1&&!g.inspectionCareer?.active[p.id])!
  const fact='駐點反映'
  record(g,{id:fact,kind:'正式反映',at:t,subject:target.id,actors:[unit('受理單位')],text:'待核線索'})
  const c=lodge(g,{at:t,subject:target.id,place:0,fact,cause:'舉報',issue:'來源核對',mandatory:true})
  const by=province[0],source=c.id+'/指定'
  c.designation={kind:'國家監察',by,to:by,source,fromDay:firstDay(t),untilDay:firstDay(t+3)}
  const j=scope(g,c)
  c.routes.push({at:t,agency:j.primary,reason:'提辦',notes:j.notes})
  c.primary=j.primary.name
  record(g,{id:source,kind:'提辦決定',text:'上級提辦',actors:[unit(c.primary)],at:t,links:[fact]})
  c.stage='初核'
  w.player=id
  const seat=assignCase(g,c,id,'調查')
  const options=()=>deskView(g).files[0].options.filter(o=>o.action.mode==='調閱')
  expect(readFile(g,c.id,id)).toHaveLength(1)
  expect(options()).toHaveLength(0)
  expect(deskView(g).files[0].approval.join('')).toContain('派出機關')
  expect(()=>seek(g,c,'談話',id)).toThrow()
  const request=option(g,'報請核閱')
  deskAction(g,request)
  expect(options()).toHaveLength(5)
  expect(()=>deskAction(g,request)).toThrow()
  expect(deskView(g).files[0].options.some(o=>['調取','談話'].includes(o.action.mode))).toBe(false)
  const check=option(g,'調閱','查帳')
  deskAction(g,check)
  expect(options()).toHaveLength(4)
  w.t=seat.until
  expect(()=>seek(g,c,'談話',id)).toThrow()
})
