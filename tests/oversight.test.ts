import {beforeAll,expect,test} from 'vitest'
import {defaults,mirrors,type Mirror} from '../packages/career/api.ts'
import {casesView} from '../packages/career/cases.ts'
import {known,officer,readFile} from '../packages/career/events.ts'
import {financeView} from '../packages/career/finance.ts'
import {parseAction,parseSetup,pending,start,step} from '../packages/career/game.ts'
import {inspectionPost} from '../packages/career/inspectionCareer.ts'
import {hearings} from '../packages/career/justice.ts'
import type {Game} from '../packages/career/life.ts'
import {mirrorNext} from '../packages/career/mirror.ts'
import {deskView,type DeskAction} from '../packages/career/oversight.ts'
import {me} from '../packages/career/society.ts'
import {teamDuty} from '../packages/career/taskforce.ts'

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
  expect(()=>step(g,action)).toThrow()
  expect(g.visits).toHaveLength(1)
})

test('主管僅分配案件，取得核簽授權前不看原件、不得直接取證或調入外人',()=>{
  const g:Game=JSON.parse(allocation),c=subject(g)
  const work=deskView(g).dispatch.find(o=>o.id===c.id)!
  expect(work.actions.length).toBeGreaterThan(0)
  const action=work.actions[0].choices[0].action
  expect(deskView(g).files.some(o=>o.id===c.id)).toBe(false)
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
  expect(casesView(a).files[0].options[0].id).toBe('mirror-receipt')
  step(a,{type:'case',mode:'送件',id:c.id,source:'mirror-receipt'})
  expect(close(a)).toEqual(['澄清'])
  expect(close(b)).toEqual(['失職'])
  expect(c.archived).toEqual(subject(b).archived)
  for(const id of ['mirror-incident','mirror-receipt','mirror-report','mirror-reopen'])expect(a.book.facts[id]).toEqual(b.book.facts[id])
},20000)
