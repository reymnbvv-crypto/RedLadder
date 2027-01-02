import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {criminalInput,reviewImpact} from '../packages/career/adjudication.ts'
import {lodge,type FileCase} from '../packages/career/cases.ts'
import {propose} from '../packages/career/deals.ts'
import {discover} from '../packages/career/detection.ts'
import {findings,investigate,relay,type Finding} from '../packages/career/evidence.ts'
import {firm,officer,record,tenure,unit} from '../packages/career/events.ts'
import {parseAction,parseSetup,pending,start,step} from '../packages/career/game.ts'
import {targets} from '../packages/career/influence.ts'
import {oldWorkStep,regionView,workDecision} from '../packages/career/leadership.ts'
import type {Game} from '../packages/career/life.ts'
import {receiptLedger} from '../packages/career/receiptLedger.ts'
import {sentence} from '../packages/career/sentencing.ts'
import {newSociety,me} from '../packages/career/society.ts'
import {firstDay,periodOf,civilDay} from '../packages/career/time.ts'
import {advanceWorks,canDirect,launch,localTeam,mitigate} from '../packages/career/works.ts'
import {monitorSite,retainService,siteTest} from '../packages/career/workRisk.ts'
import topics from '../data/scenarios/policy.json' with {type:'json'}
import {replayRiskInputs} from '../tools/career/high-risk.ts'

test('3510 診所保留七季進度及施工事故，後來的設備毀損另核，財力不折價',()=>{
  const s=newSociety(3510),place=2,topic=topics.findIndex(q=>q.id==='clinic')
  const v=launch(s,place,topic,localTeam(s,place).find(p=>p.grade>=2)!,2)
  const b=s.w.people[v.executor],p=s.w.people[v.manager]
  // 受控的跨專業低端組。固定任期，避免原承辦第 24 期退休。
  v.fault=true;b.field='水利';b.skill=46;b.retire=80
  p.trust=18;p.integrity=45;p.ambition=99
  const progress=[]
  for(let t=6;t<=42;t+=6){s.w.t=t;advanceWorks(s);progress.push(v.progress)}
  expect(progress).toEqual([9,18,28,37,46,55,64])
  expect(v.response).toBe('照舊')
  expect(s.book.facts[v.inspection!]).toMatchObject({kind:'工程事故',conduct:{grave:false}})
  expect(v.contract?.damage).toBeUndefined()
  for(const t of [48,54]){s.w.t=t;advanceWorks(s)}
  expect(v.contract?.damage).toMatchObject({severity:'一般',units:4,loss:4*v.contract!.unitCost,families:224})
})

let opening:string
beforeAll(()=>{
  const g=start(parseSetup({...defaults,year:1991,scenario:'hazard',seed:323}))
  step(g,parseAction({type:'choose',id:'ack'}))
  opening=JSON.stringify(g)
},60000)
const fresh=():Game=>JSON.parse(opening)
test('在任主管可查本期供水備援範圍，不預報事發地區和受災戶數。停職後不列調度名單',()=>{
  const g=fresh(),v=g.works.at(-1)!
  const backup=()=>regionView(g).cards.find(a=>a.id===v.id)!.site.find(f=>f.label==='跨區供水備援')
  const before=JSON.stringify(g)
  expect(backup()?.value).toContain('模擬水系')
  expect(backup()?.value).not.toMatch(/受災|毀損|\d+ 戶/)
  expect(JSON.stringify(g)).toBe(before)
  me(g).custody={kind:'在押',from:g.w.t,source:'另卷'}
  expect(backup()).toBeUndefined()
})
test('涉險重播還原未接洽的原因，只做封存操作，分支前不套用新金額',()=>{
  const g=fresh(),v=g.works.at(-1)!,t=g.w.t
  v.end=Math.ceil((t+1)/6)*6
  const plan={targeted:true,guarded:true,field:true,seed:323,rate:6.6,minimum:50_000_000,lead:v.end-t,
    staff:false,early:false,counter:false,later:false,repair:false,repay:false,appeal:true}
  // 同日操作兩次，觀察兩次仍只留一筆連續的未達金額紀錄，不可看到第二項才執行第一項。
  const rows=[{t,action:{type:'preference',value:'留在本地'}},{t,action:{type:'preference',value:'主動爭取'}}] as const
  const branch=structuredClone(g),expected=structuredClone(g)
  for(const {action} of rows)step(expected,action)
  const result=replayRiskInputs(g,plan,[...rows])
  expect(result.trace).toEqual(rows)
  expect(result.diary!.sites.get(v.id)?.limits).toEqual([{at:t,until:t,reason:'按契約試算未達指定金額'}])
  const end=JSON.stringify(expected)
  expect(JSON.stringify(g)).toBe(end)
  const copy=replayRiskInputs(branch,{...plan,branch:{at:t+1,actions:'原局'}},[...rows],t+1)
  expect(copy.diary!.sites.get(v.id)?.limits).toEqual([])
  expect(JSON.stringify(branch)).toBe(end)
  expect(()=>replayRiskInputs(g,plan,[{...rows[0],t:t+1}])).toThrow()
})
function payment(g:Game){
  const v=g.works.at(-1)!,actor=me(g).id
  const target=targets(g,actor).find(t=>t.work===v.id)!
  const d=propose(g,{actor,target,place:v.place,form:'現金',benefit:officer(actor),cents:500000,
    demand:'先付款',started:'對方接洽'})!
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  step(g,{type:'deal',mode:'履行',id:d.id,version:d.revision})
  expect(d.paid).toBeDefined()
  return d
}
function finish(g:Game,mode:'修正'|'照舊',successor=false){
  const v=g.works.at(-1)!
  v.player!.ignored=mode==='照舊'
  mitigate(g,v,mode)
  v.done=g.w.t=Math.ceil(v.end/6)*6
  v.progress=100
  if(v.concession)v.concession.effective=true
  siteTest(g,v)
  if(successor){
    const next=localTeam(g,v.place).find(b=>b.id!==g.w.player&&canDirect(g,v,b))!
    v.desk=next.seat!
  }
  g.w.t+=6
  monitorSite(g,v)
  return v
}
function examine(g:Game,c:FileCase){
  c.stage='調查'
  for(const channel of ['查帳','職權','談話','現場','反證'] as const)investigate(g,c,channel)
  return findings(g,c)
}
test('同一份警報、同進度，四種組合獨立核對承包、給付與毀損',()=>{
  for(const paid of [false,true])for(const repaired of [false,true]){
    const g=fresh(),d=paid?payment(g):undefined
    const v=finish(g,repaired?'修正':'照舊'),c=v.contract!
    if(!repaired)retainService(g,v,'維持運轉')
    g.w.t+=6
    monitorSite(g,v)
    expect(v.progress).toBe(100)
    expect(!!c.damage).toBe(!repaired)
    expect(c.cents).toBe(c.units*c.unitCost)
    // 四種組合共用能查得付款、約定及簽辦的調查分支。事故仍只憑損害鏈另核。
    g.w.seed=52
    const items=discover(g).filter(o=>o.work===v.id&&o.mandatory)
    expect(items.some(i=>i.cause==='事故')).toBe(!repaired)
    if(repaired){expect(c.opening).toBeUndefined();continue}
    expect(c.damage!.loss).toBe(c.damage!.units*c.unitCost)
    const file=items.map(o=>lodge(g,o))[0]
    const rows=examine(g,file)
    const accident=rows.find(r=>r.liability==='失職')!
    expect(accident).toMatchObject({loss:c.damage!.loss,grave:true,subject:me(g).id})
    expect(rows.reduce((n,r)=>n+r.proceeds,0)).toBe(d?.cents??0)
    reviewImpact(g,file,rows)
    expect(file.reports?.length??0).toBe(Number(paid))
    if(d){
      const piece=Object.values(g.book.files[file.id].pieces).find(p=>p.kind==='原件'&&p.fact===d.paid)!
      relay(g,file,piece.id,unit('稽核'))
      expect(receiptLedger(g).filter(v=>v.receipt===d.paid)).toEqual([
        {subject:d.actor,receipt:d.paid,at:d.at,paid:d.cents,discovered:d.cents,proved:d.cents,recognized:0,included:0}])
      const before=criminalInput(g,file,d.actor,findings(g,file),firstDay(g.w.t))
      expect(before.input.acts[0].majorLoss).toBe(true)
      // 缺警報原件時，後來的報告不能代替個人的簽收。
      const doc=g.book.files[file.id]
      for(const piece of Object.values(doc.pieces))if(c.warnings!.includes(piece.fact))delete doc.pieces[piece.id]
      const missing=findings(g,file)
      expect(missing.some(r=>r.loss||r.grave)).toBe(false)
      expect(criminalInput(g,file,d.actor,missing,firstDay(g.w.t)).input.acts[0].majorLoss).toBeFalsy()
    }
  }
},30000)
test('交接後只寄舊回執，接任檢修不追責。未簽收者沒有放行決定',()=>{
  const g=fresh(),v=finish(g,'照舊',true),c=v.contract!
  oldWorkStep(g)
  expect(pending(g)?.options[0].id).toBe('sendcopy-'+v.id)
  expect(()=>step(g,{type:'choose',id:'maintain-'+v.id})).toThrow()
  const by=g.w.seats[v.desk].person!
  g.w.people[by].integrity=99
  g.w.people[by].ambition=15
  step(g,{type:'choose',id:'sendcopy-'+v.id})
  expect(c.service).toMatchObject({by,mode:'停用檢修'})
  g.w.t+=6;monitorSite(g,v)
  expect(c.damage).toBeUndefined()
  expect(c.sent).toBeTruthy()
  const blank=fresh(),job=blank.works.at(-1)!
  delete job.warned
  delete job.contract!.warnings
  finish(blank,'照舊')
  expect(job.contract!.decision).toBeUndefined()
  expect(job.contract!.opening).toBeUndefined()
  expect(job.contract!.tested).toBeLessThan(70)
})
test('來文送達後羈押，無權繼續指揮。退回現任不改原決定、不消耗財力',()=>{
  const g=fresh(),v=finish(g,'照舊'),budget=g.locals[v.place].budget
  oldWorkStep(g)
  const entry=g.agenda[0]
  expect(workDecision(g,entry).options[0].id).toBe('maintain-'+v.id)
  me(g).custody={kind:'在押',from:g.w.t,source:'另卷'}
  expect(workDecision(g,entry).options.map(o=>o.id)).toEqual(['return-file'])
  expect(()=>step(g,{type:'choose',id:'maintain-'+v.id})).toThrow()
  expect(g.locals[v.place].budget).toBe(budget)
  const card=regionView(g).cards.find(a=>a.id===v.id)!
  expect(card.site.some(f=>f.label.includes('承包'))).toBe(false)
  expect(card.site.some(f=>f.label.includes('簽收'))).toBe(true)
})
test('在職約定、已簽辦及離退後實收要逐份核對，職務斡旋與私人往來分開',()=>{
  const g=fresh(),p=me(g),signed=periodOf(civilDay('2018-04-01'))
  g.w.t=signed
  const subject=p.id,who=officer(subject),actors=[who,firm('甲')],office=tenure(g.w,p)!
  const at=g.w.t
  record(g,{id:'agree',at,subject,office,actors,kind:'達成約定',text:'在職約定離任後收款。',conduct:{deferred:true}},actors)
  record(g,{id:'intervene',at,subject,office,actors,kind:'職權干預',text:'實際經手。',links:['agree']},actors)
  g.w.t+=2
  p.terms.at(-1)!.to=at+1;p.departure={at:at+1,reason:'退休'}
  record(g,{id:'paid',at:g.w.t,subject,actors,kind:'利益款項',text:'退休後收款。',
    payment:{from:actors[1],to:who,cents:4_000_000},links:['agree','intervene']},actors)
  const c=lodge(g,{subject,place:2,at:g.w.t,fact:'paid',cause:'舉報',issue:'利益交換',mandatory:true})
  const r:Finding={group:'甲',subject,issue:'利益交換',liability:'利益交換',facts:['paid','intervene','agree'],
    pieces:[],references:[],sources:[],reasons:[],benefits:[who],proceeds:4_000_000,returned:0,loss:0,grave:false,
    disputed:[],excluded:[],conductAt:g.w.t,intervention:'intervene',outcome:true}
  const calculate=()=>sentence(criminalInput(g,c,subject,[r],firstDay(g.w.t)).input)
  expect(calculate()).toMatchObject({status:'可追訴',included:['paid']})
  delete g.book.facts.agree.conduct
  expect(calculate().status).toBe('不構成')
  delete p.terms.at(-1)!.to;delete p.departure
  const action=g.book.facts.intervene
  action.kind='關說';action.conduct={mediation:'私人往來'}
  expect(calculate().status).toBe('不構成')
  action.conduct={mediation:'職務工作聯繫'}
  expect(calculate().status).toBe('可追訴')
})
