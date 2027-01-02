import {beforeAll,expect,test} from 'vitest'
import {acquire} from '../packages/career/acquisition.ts'
import {defaults,mirrors,type Mirror} from '../packages/career/api.ts'
import {auditPivots,auditTransfers} from '../packages/career/caseNetwork.ts'
import {scope,casesTick,casesView,closeInquiry,jointAuthority,lodge,mergeFiles,newCases,seek,type FileCase} from '../packages/career/cases.ts'
import {known,officer,readFile,record,relative,tenure,unit,withdraw,type Actor} from '../packages/career/events.ts'
import {findings,relay} from '../packages/career/evidence.ts'
import {financeView} from '../packages/career/finance.ts'
import {parseAction,parseSetup,pending,start,step} from '../packages/career/game.ts'
import {initInspectionCareer,inspectionPost,inspectors,newInspectionCareer,inspectionCareerTick} from '../packages/career/inspectionCareer.ts'
import {hearings} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {mirrorNext} from '../packages/career/mirror.ts'
import {deskAction,deskView,inquiryView,type DeskAction} from '../packages/career/oversight.ts'
import {province,regionKey} from '../packages/career/officials.ts'
import {firstDay} from '../packages/career/time.ts'
import {me} from '../packages/career/society.ts'
import {acceptOpening,assignCase,opening,syncTeam,teamDuty,teamSize} from '../packages/career/taskforce.ts'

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
  expect(g.inspectionCareer!.profiles[id].credits.at(-1)).toMatchObject({file:c.id,kind:'失誤',quality:'不當介入'})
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
  const old=b.origins[0].fact
  b.origins[0]={...b.origins[0],fact:c.origins[0].fact,work:undefined}
  // 只換登記首頁會與原委派不符，不能以主管身分繼續派工。
  const assignees=b.team!.members.filter(m=>m.until>g.w.t)
  expect(assignees.length).toBeGreaterThan(0)
  expect(assignees.every(m=>teamDuty(g,b,m.person)===undefined)).toBe(true)
  expect(deskView(g).dispatch).toHaveLength(1)
  // 對照兩份均按同一批審計首頁簽發的委派，收據、當事人與各別交辦仍不合併。
  for(const m of assignees){
    const grant=g.book.facts[m.source]
    expect(grant.links).toContain(old)
    grant.links=grant.links!.map(k=>k===old?c.origins[0].fact:k)
  }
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

function graph(g:Game){
  const file=deskView(g).files[0]
  return inquiryView(g,file.id,file.version)
}
test('調查網絡只循可讀原件，轉述去重。撤權、變更分工和讀檔不能回看舊圖',()=>{
  const g=fresh('代付調查'),c=subject(g),id=me(g).id
  const piece=Object.values(g.book.files[c.id].pieces)[0]
  relay(g,c,piece.id,unit('轉呈單位'))
  const before=JSON.stringify(g)
  const q=graph(g),row=q.sheets[0].matters[0]
  expect(row.status).toBe('涉及線索')
  expect(row.items).toHaveLength(1)
  expect(row.items[0]).toMatchObject({copies:2,points:[]})
  expect(row.checks.every(x=>x.status==='未知')).toBe(true)
  expect(JSON.stringify(q)).not.toMatch(/7,200|巡視組|mirror-|轉呈單位|firm:|file-/)
  expect(JSON.stringify(g)).toEqual(before)
  step(g,option(g,'調閱','查帳'))
  expect(()=>inquiryView(g,q.file,q.version)).toThrow()
  const after=graph(g),checked=after.sheets[0].matters[0]
  expect(checked.status).toBe('待核')
  expect(checked.items.some(x=>x.points.some(p=>p.role==='支付'))).toBe(true)
  expect(checked.checks.find(x=>x.label==='款項')?.status).toBe('核實')
  expect(checked.checks.find(x=>x.label==='知情')?.status).toBe('未知')
  expect(JSON.stringify(after)).not.toMatch(/firm:|kin:|mirror-|file-/)
  expect(JSON.stringify(after)).toContain('7,200.00')
  const replay=JSON.parse(JSON.stringify(g)) as Game
  expect(graph(replay)).toEqual(after)
  withdraw(replay,c.id,id)
  expect(()=>inquiryView(replay,after.file,after.version)).toThrow()
  step(g,option(g,'申請迴避'))
  expect(()=>inquiryView(g,after.file,after.version)).toThrow()
  expect(deskView(g).offers).toHaveLength(0)
  expect(()=>inquiryView(fresh('代付審理'),after.file,after.version)).toThrow()
  expect(graph(fresh('代付審理')).sheets[0].matters[0].status).toBe('核實')
},15000)

test('主管依收件關聯分配甲乙兩組，成員不得重複調度或事先借閱另一卷，重播一致',()=>{
  const g=fresh('代付分工'),c=subject(g),b=g.cases.files[c.related[0]]
  const batches=deskView(g).dispatch[0].batches
  const a=batches.find(o=>o.action.related)!.action
  expect(a.mode).toBe('專案分組')
  expect(JSON.stringify(batches)).not.toMatch(/7,200|mirror-|file-/)
  expect(()=>step(g,{...a,assistant:a.person})).toThrow()
  expect(()=>step(g,{...a,relatedVersion:a.relatedVersion!+1})).toThrow()
  expect(()=>step(g,{...a,related:b.id})).toThrow()
  expect(()=>inquiryView(g,a.file!,a.version!)).toThrow()
  expect(g.visits).toHaveLength(0)
  const replay=JSON.parse(JSON.stringify(g)) as Game
  for(const q of [g,replay])step(q,parseAction(a))
  expect(JSON.stringify(g.cases)).toBe(JSON.stringify(replay.cases))
  expect(g.visits).toHaveLength(1)
  expect(c.handling!.projects![0]).toMatchObject({group:'甲',worker:a.person,peer:b.id,channel:'查帳'})
  expect(b.handling!.projects![0]).toMatchObject({group:'乙',worker:a.assistant,peer:c.id,channel:'職權'})
  expect(c.handling!.projects![0].source).toBe(b.handling!.projects![0].source)
  expect(()=>step(g,a)).toThrow()
  expect(deskView(g).dispatch).toEqual([])
  expect(()=>readFile(g,c.id,me(g).id)).toThrow()
  expect(()=>readFile(g,b.id,a.person!)).toThrow()
  expect(c.subjects).toHaveLength(1)
  expect(b.subjects).toHaveLength(1)
  expect(findings(g,b)[0].liability).toBe('未證實')
  expect(JSON.stringify(g.log.at(-1))).not.toContain('7,200')
  next(g)
  expect(c.stage).toBe('立案')
  expect(b.filed).toBeUndefined()
},15000)

test('同一份立案通知下可請求查證或不當請託。表態、失勢和反映另有原件，不改代付',()=>{
  const base=fresh('代付當事人')
  expect(casesView(base).files).toHaveLength(0)
  answer(base,'yes')
  next(base)
  const personal=casesView(base).files[0],id=personal.contacts[0].id
  const action={type:'case',id:personal.id,mode:'爭取支持',at:base.w.t,person:id} as const
  expect(()=>step(base,{...action,person:me(base).id})).toThrow()
  expect(()=>step(base,{...action,at:base.w.t-1})).toThrow()
  const original=JSON.stringify(base.book.facts['mirror-bill'])
  for(const mode of ['支持','保護','反映','限制'] as const){
    const g=JSON.parse(JSON.stringify(base)) as Game,c=subject(g),q=g.w.people[id]
    g.circle.find(x=>x.id===id)!.respect=85
    q.integrity=mode==='反映'?99:20
    if(mode==='限制'){
      me(g).custody={kind:'在押',from:g.w.t,source:'限制'}
      expect(casesView(g).files[0].contacts).toHaveLength(0)
      expect(()=>step(g,action)).toThrow()
      continue
    }
    const request={...action,mode:mode==='支持'?'爭取支持' as const:'請託干預' as const}
    const energy=g.energy
    step(g,parseAction(request))
    expect(g.energy).toBe(energy-2)
    expect(()=>step(g,request)).toThrow()
    expect(casesView(g).files[0].contacts).toEqual([])
    expect(JSON.stringify(g.book.facts['mirror-bill'])).toBe(original)
    if(mode==='支持'){
      expect(c.entries.at(-1)?.kind).toBe('政治協調')
      expect(teamSize(g,c)).toBe(3)
      q.discipline=g.w.t+1
      expect(teamSize(g,c)).toBe(2)
      expect(g.network!.ties[id].events.at(-1)?.kind).toBe('支持')
    }else if(mode==='保護'){
      expect(g.book.facts[c.pressure!]).toMatchObject({subject:id,kind:'私下施壓'})
      expect(c.escalated).toBe(true)
      expect(c.next).toBe(g.w.t+1)
    }else{
      expect(g.network!.ties[id].events.at(-1)?.kind).toBe('分歧')
      next(g)
      expect(g.cases.byPerson[me(g).id].some(key=>key!==c.id&&g.cases.files[key].origins.some(o=>o.issue==='干預案件'))).toBe(true)
    }
  }
},20000)

function newLetter(g:Game,c:FileCase){
  const o=c.origins[0],at=g.w.t,fact='另函'
  const paid=g.deals.rows.find(d=>d.id===o.deal)!.paid!
  record(g,{id:fact,kind:'來函',at,actors:[unit('工程來函')],text:'另卷未公開內容',subject:o.subject,deal:o.deal,
    links:[paid],attachments:[paid]})
  return lodge(g,{...o,at,fact},true)
}
test('申請承辦前只見匿名補缺。兩卷須各有給付原件才連線，撤權後即使主卷版次不變也不能回讀',()=>{
  const g=fresh('代付調查'),c=subject(g),id=me(g).id,b=newLetter(g,c)
  const offer=deskView(g).offers[0]
  expect(offer.action.mode).toBe('申請承辦')
  expect(JSON.stringify(offer)).not.toMatch(/file-|另函|另卷|7,200|江世平|利益交換|2011/)
  expect(()=>inquiryView(g,offer.action.file!,offer.action.version!)).toThrow()
  expect(()=>step(g,{...offer.action,mode:'申請協查'})).toThrow()
  expect(()=>step(g,{...offer.action,version:100})).toThrow()
  step(g,parseAction(offer.action))
  expect(teamDuty(g,b,id)).toBe('調查')
  expect(()=>step(g,offer.action)).toThrow()
  expect(graph(g).sheets).toHaveLength(1)
  b.stage='初核'
  seek(g,c,'查帳',id)
  seek(g,b,'查帳',id)
  const q=graph(g)
  expect(q.sheets).toHaveLength(2)
  expect(q.sheets[1].common).toContain('同一原件')
  withdraw(g,b.id,id)
  expect(inquiryView(g,q.file,q.version).sheets).toHaveLength(1)
  expect(()=>inquiryView(g,q.sheets[1].file,b.revision)).toThrow()
},10000)

test('跨區申請協查須正式指定，不繼承調查權。缺件、到期及轉職均使委派失效',()=>{
  const g=fresh('代付調查'),c=subject(g),id=me(g).id
  step(g,option(g,'申請迴避'))
  const b=newLetter(g,c),t=g.w.t,by=province[b.origins[0].place],source='專案指定'
  b.designation={kind:'行政監察',by,to:by,source,fromDay:firstDay(t),untilDay:firstDay(t+2)}
  const j=scope(g,b)
  b.routes.push({at:t,agency:j.primary,reason:'提辦',notes:j.notes})
  b.primary=j.primary.name
  expect(deskView(g).offers).toHaveLength(0)
  record(g,{id:source,kind:'提辦決定',at:t,actors:[unit(b.primary)],text:'報請提辦',links:[b.origins[0].fact]})
  const a=deskView(g).offers[0].action
  expect(a.mode).toBe('申請協查')
  expect(()=>step(g,{...a,mode:'申請承辦'})).toThrow()
  step(g,parseAction(a))
  expect(g.inspectionCareer!.missions[id]).toMatchObject({kind:'專案',until:t+2})
  expect(teamDuty(g,c,id)).toBeUndefined()
  const q=graph(g)
  const clone=JSON.parse(JSON.stringify(g)) as Game
  me(clone).terms.at(-1)!.from++
  expect(()=>inquiryView(clone,q.file,q.version)).toThrow()
  g.w.t+=2
  expect(()=>inquiryView(g,q.file,q.version)).toThrow()
  expect(()=>step(g,a)).toThrow()
},10000)

function auditScene(seed:number){
  const g=fresh('代付調查'),c=subject(g)
  expect(deskView(g).files[0].options.some(o=>o.action.mode==='循款協查')).toBe(false)
  step(g,option(g,'調閱','查帳'))
  expect(deskView(g).files[0].options.some(o=>o.action.mode==='循款協查')).toBe(false)
  next(g)
  // 固定委派及已取得的兩份本卷原件，只改後續協查的抽樣，重新取得本人操作憑證。
  g.w.seed=seed
  const request=option(g,'循款協查'),d=g.deals.rows.find(x=>x.id===c.origins[0].deal)!
  const place=9,at=g.w.t
  const people=g.w.people.filter(p=>p.seat!==null&&g.w.seats[p.seat].place===place&&p.grade<=1&&
    !p.party&&!g.w.seats[p.seat].party&&!g.inspectionCareer?.active[p.id]&&!p.assignment&&p.retire>at+10)
  const [other,innocent]=people
  // 受控異地帳證。沿用同一實際付款企業，另造與原案無關的約定及兩位具名人。
  const deal='異地往來',paid='異地新收據',agreed='異地新約定',fact='初次反映'
  const subjectId=other.id,who=officer(subjectId),actors=[who,d.partner],address={subject:subjectId,deal,place:regionKey(place),at,actors}
  record(g,{...address,id:fact,kind:'來函',text:'沒有附上付款原件。'})
  record(g,{...address,id:agreed,kind:'達成約定',text:'移交的約定原件。'},actors)
  record(g,{...address,id:paid,kind:'利益款項',text:'其他當事人的收款原件。',links:[agreed],
    payment:{from:d.partner,to:who,benefit:who,cents:20000}},actors)
  const target={...d.target,place,work:undefined}
  g.deals.rows.push({...d,at,target,id:deal,actor:subjectId,paid,agreed,links:[paid,agreed],benefit:who},
    {...d,at,target,id:'僅同企業',actor:innocent.id,agreed:undefined,links:[]})
  const old=lodge(g,{at,subject:subjectId,place,deal,fact,cause:'舉報',issue:'利益交換',mandatory:true})
  old.result=[]
  closeInquiry(g,old,'未取得給付材料。')
  g.cases.active=g.cases.active.filter(k=>k!==old.id)
  expect(option(g,'循款協查')).toEqual(request)
  const targetDeal=g.deals.rows.find(o=>o.id===deal)!
  const acquired=[paid,agreed].map(k=>acquire(g,c,c.origins,[],g.book.facts[k],targetDeal))
  return {g,c,request,paid,agreed,old,other,innocent,targetDeal,acquired}
}

test.each([[3,true,false],[1,false,true]] as const)('循款只取得一份原件不移送，玩家及自治重查結果一致，種子 %i',(seed,payment,agreement)=>{
  const {g,c,request,old,acquired}=auditScene(seed),id=me(g).id
  expect(acquired).toEqual([payment,agreement])
  const before=JSON.stringify([old,c,graph(g)])
  for(const player of [id,null,id]){
    const paired={...g,w:{...g.w,player}}
    expect(auditTransfers(paired,c,id)).toEqual({count:0,cross:0})
  }
  expect(JSON.stringify([old,c,graph(g)])).toBe(before)
  step(g,request)
  expect(old.stage).toBe('結案')
  expect(c.related).not.toContain(old.id)
  expect(c.handling!.actions.at(-1)?.text).toContain('未收到可另行移送的新材料')
  expect(JSON.stringify(graph(g))).not.toMatch(/異地新收據|異地新約定|其他當事人的收款原件/)
},15000)

test('循款查得異地新給付才重啟舊卷。空有同企業或同名角色不轉送，兩地另核管轄和責任',()=>{
  const {g,c,request,paid,agreed,old,other,innocent,targetDeal,acquired}=auditScene(323)
  expect(acquired).toEqual([true,true])
  targetDeal.broker=me(g).id
  expect(auditTransfers(g,c,me(g).id)).toEqual({count:0,cross:0})
  expect(old.stage).toBe('結案')
  delete targetDeal.broker
  const before=JSON.stringify(g.book.facts[paid])
  step(g,parseAction(request))
  expect(old.reopening).toBe(true)
  expect(old.origins.at(-1)).toMatchObject({fact:paid,extra:[agreed],mandatory:true,via:c.id})
  expect(old.archived![0].findings).toEqual([])
  expect(old.primary).not.toBe(c.primary)
  expect(old.entries.at(-1)?.kind).toBe('跨區移送')
  expect(old.related).toContain(c.id)
  expect(teamDuty(g,old,me(g).id)).toBeUndefined()
  expect(()=>seek(g,old,'查帳',me(g).id)).toThrow()
  expect(JSON.stringify(graph(g))).not.toContain('其他當事人的收款原件')
  expect(g.cases.byPerson[innocent.id]??[]).toHaveLength(0)
  expect(()=>step(g,request)).toThrow()
  expect(JSON.stringify(g.book.facts[paid])).toBe(before)
  expect(findings(g,c)[0].proceeds).toBe(720000)
  old.stage='初核'
  seek(g,old,'查帳')
  seek(g,old,'談話')
  expect(findings(g,old)[0]).toMatchObject({subject:other.id,proceeds:20000})
},15000)

test('同卷同一組原件，上級承辦可函調，限卷協查成員不能另查其他給付',()=>{
  const g=start({...defaults,year:1991,seed:323,mirror:'代付調查'}),c=subject(g)
  // 同筆代付在受理時先按一般卷申請，補充必辦通知後按原卷程序核對。
  c.origins[0].mandatory=false
  const helper=inspectors(g).find(p=>opening(g,c,p)==='申請協查')!
  expect(acceptOpening(g,c,helper.person,'申請協查').assistance).toBe(true)
  c.origins[0].mandatory=true
  for(let i=0;i<8&&c.stage!=='立案';i++)next(g)
  expect(c.stage).toBe('立案')
  expect(teamDuty(g,c,helper.person)).toBe('調查')
  expect(auditPivots(g,c,me(g).id).length).toBeGreaterThan(0)
  expect(auditPivots(g,c,helper.person)).toEqual([])
  expect(()=>auditTransfers(g,c,helper.person)).toThrow()
},15000)

test('自治承辦循款也須先查得兩份不同來源的原件。本人有調查委派時保留決定',()=>{
  const g=fresh('代付當事人'),c=subject(g)
  answer(g,'yes')
  const audits=(o:FileCase)=>o.handling?.actions.filter(a=>a.mode==='循款協查')??[]
  expect(audits(c)).toEqual([])
  for(let i=0;i<8&&c.stage!=='核對';i++)next(g)
  expect(c.stage).toBe('核對')
  expect(audits(c)).toHaveLength(1)
  const audit=audits(c)[0],refs=findings(g,c)[0].references.filter(r=>r.at<=audit.at)
  expect(refs.some(r=>g.book.facts[r.fact].payment)).toBe(true)
  expect(new Set(refs.map(r=>r.source)).size).toBeGreaterThanOrEqual(2)
  expect(g.book.facts[audit.source].subject).toBe(audit.person)
  expect(c.team!.members.some(m=>m.person===audit.person&&m.role==='調查'&&m.from<=audit.at&&m.until>audit.at)).toBe(true)
  const personal=fresh('代付調查'),b=subject(personal)
  next(personal)
  expect(pending(personal)?.kind).toBe('辦案')
  expect(option(personal,'循款協查').at).toBe(personal.w.t)
  expect(audits(b)).toEqual([])
},12000)

function additionalPayment(g:Game,c:FileCase,target:Actor){
  const d=g.deals.rows.find(q=>q.id===c.origins[0].deal)!,who=g.w.people[d.actor]
  const id='另筆實付',actors=[d.partner,target]
  record(g,{id,deal:d.id,subject:who.id,at:g.w.t,actors,kind:'利益款項',text:'付款憑據。',
    payment:{from:d.partner,to:target,benefit:target,cents:3000},
    ...(target===officer(who.id)?{office:tenure(g.w,who)}:{})},actors)
  d.links.push(id)
  return id
}

test('同一人任職及收款分列，未經委派者查帳前後均無權得知是否能循款核查',()=>{
  const g=fresh('代付調查'),c=subject(g),p=g.w.people[c.subjects[0]]
  additionalPayment(g,c,officer(p.id))
  expect(()=>auditPivots(g,c,p.id)).toThrow()
  seek(g,c,'查帳',me(g).id)
  expect(()=>auditPivots(g,c,p.id)).toThrow()
  const bill=graph(g).sheets[0].matters[0].items.find(i=>i.label==='利益款項')!
  expect(bill.points.filter(q=>q.label===p.name).map(q=>q.role)).toEqual(['當時任職','收取及受益'])
})

test('同卷甲組查出乙組親屬有直接利害，保留已收帳證、另派乙組，不能繼續取證',()=>{
  const g=fresh('代付分工'),c=subject(g)
  const a=deskView(g).dispatch[0].batches.find(o=>!o.action.related&&o.action.channel==='查帳')!.action
  const id=additionalPayment(g,c,relative(a.assistant!,'父親'))
  expect(teamDuty(g,c,a.assistant!)).toBe('調查')
  step(g,parseAction(a))
  const papers=Object.values(g.book.files[c.id].pieces)
  expect(papers.some(e=>e.fact===id&&e.evidence?.channel==='查帳')).toBe(true)
  expect(papers.some(e=>e.evidence?.channel==='職權')).toBe(false)
  expect(c.handling!.actions.at(-1)?.text).toContain('另派')
  expect(teamDuty(g,c,a.assistant!)).toBeUndefined()
  expect(()=>readFile(g,c.id,a.assistant!)).toThrow()
  expect(()=>step(g,a)).toThrow()
})

test('當事人的給付原件被更正排除，承辦人的補正仍記入考評，後續查證不能再領同一件功績',()=>{
  const g=fresh('代付調查'),c=subject(g),d=g.deals.rows.find(q=>q.id===c.origins[0].deal)!
  const prior=JSON.stringify(g.book.facts[d.paid!])
  step(g,option(g,'調閱','查帳'))
  const id='原機關更正'
  record(g,{id,kind:'更正',actors:[unit('核對機關')],links:[d.paid!],deal:d.id,subject:d.actor,
    at:g.w.t,conduct:{refutes:[d.paid!]},text:'收款原件另有爭議，不能採作本案給付證明。'})
  d.links.push(id)
  step(g,option(g,'調閱','反證'))
  step(g,option(g,'調閱','談話'))
  const credits=g.inspectionCareer!.profiles[me(g).id].credits.filter(e=>e.file===c.id)
  expect(credits.map(e=>e.quality)).toEqual(['覆核程序','補正錯誤','交叉查證'])
  expect(credits.filter(e=>e.kind==='立功')).toEqual([credits[1]])
  expect(deskView(g).career.detail.join('')).toContain('補正錯誤 1')
  expect(findings(g,c)[0].proceeds).toBe(0)
  expect(findings(g,c)[0].excluded.length).toBeGreaterThan(0)
  expect(JSON.stringify(g.book.facts[d.paid!])).toBe(prior)
})
