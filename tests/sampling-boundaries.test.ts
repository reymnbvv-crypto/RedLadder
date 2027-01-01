import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {atRisk} from '../packages/career/commitmentTime.ts'
import {network} from '../packages/career/network.ts'
import {lodge} from '../packages/career/cases.ts'
import {readFile,record,unit} from '../packages/career/events.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {initInspectionCareer,inspectionCareerTick,inspectionPost} from '../packages/career/inspectionCareer.ts'
import {deskView,supervisionTick} from '../packages/career/oversight.ts'
import {teamTick} from '../packages/career/taskforce.ts'
import {workStep} from '../packages/career/leadership.ts'
import {reviewProjects,scheduleEvents,type Game} from '../packages/career/life.ts'
import {committee,eligibility,holder,index,leave,placeName,title} from '../packages/career/officials.ts'
import {shortlist} from '../packages/career/officials/review.ts'
import {date} from '../packages/career/time.ts'
import {delegated} from '../packages/career/orders.ts'
import {home,hooks,me,town} from '../packages/career/society.ts'
import {baseline,measure} from '../tools/career/sample/metrics.ts'
import {observe,play,type Move,type Period,type Plan} from '../tools/career/sample/policy.ts'
import {pack} from '../tools/career/sample/record.ts'
import {aggregate,report} from '../tools/career/sample/summary.ts'

let opening:string
beforeAll(()=>{opening=JSON.stringify(start({...defaults,party:true}))})
const fresh=():Game=>JSON.parse(opening)
// 僅處理已送達的決定，停在原半月，分母從報到起算。
const plan:Plan={year:1979,seed:defaults.seed,difficulty:'標準',route:'熟練遊玩',orders:'重點親議',years:0}

// 隔離報到期及普通卷收件。保留原職與實際訓練，從當期匿名前端選項送件。
function openingSample(grade:number){
  const g=fresh(),{w}=g,p=me(g),place=town(g)
  w.t=300
  p.entered=p.inGrade=p.terms[0].from=w.t
  initInspectionCareer(g,'監察')
  const prior=baseline(g)
  for(let n=0;n<2;n++){w.t++;inspectionCareerTick(g)}
  expect(inspectionPost(g,p.id)?.qualified).toBe(true)
  const seat=index(w).byPlace[place].find(s=>s.grade===grade&&!s.party&&s.person!==null&&holder(w,s,false)&&
    !inspectionPost(g,s.person)&&w.people[s.person].retire>w.t+8)!
  const fact='opening-sample',subject=seat.person!,at=w.t
  record(g,{id:fact,kind:'正式反映',at,subject,actors:[unit('收件處')],text:'普通卷反映原件。'})
  const file=lodge(g,{fact,cause:'舉報',issue:'利益交換',place,subject,at,mandatory:false})
  teamTick(g)
  supervisionTick(g)
  return {g,file,prior}
}

test.each([[1,'申請承辦'],[3,'申請協查']] as const)('紀檢監察在普通卷 %i 級反映時收到通知後%s，送件和授權原件分開核對',(grade,mode)=>{
  const {g,prior,file}=openingSample(grade),copy=structuredClone(g)
  const route:Plan={...plan,route:'紀檢監察',years:1/24},trail:Move[]=[]
  const offer=deskView(g).offers.find(v=>v.action.mode===mode)!.action
  expect(offer.file).toMatch(/^opening-/)
  expect(()=>readFile(g,file.id,me(g).id)).toThrow()
  play(g,route,trail)
  const claims=trail.filter(m=>m.commission)
  expect(claims).toHaveLength(1)
  expect(claims[0]).toMatchObject({at:302,action:offer,commission:{from:302,plannedUntil:306}})
  expect(claims[0].file).toBeUndefined()
  const grant=g.book.facts[claims[0].commission!.source]
  expect(grant).toMatchObject({kind:'個案委派',at:302})
  const result=measure(route,g,300,prior,trail),stats=aggregate([pack(route,result)])
  expect(stats.total.player!.careers.recruitment).toEqual({
    notices:1,available:1,local:Number(grade===1),assist:Number(grade===3),
    appliedLocal:Number(grade===1),appliedAssist:Number(grade===3),commissioned:1
  })
  expect(result.player!.crew.years[0].voluntary).toBe(0)
  expect(report(stats)).toContain('核有委派原件 1 次')
  for(const m of trail)step(copy,m.action)
  expect(JSON.stringify(g)===JSON.stringify(copy)).toBe(true)
})

test('當期三格已用完只計匿名通知，舊紀檢基準仍不申請',()=>{
  const {g,prior}=openingSample(1),old=structuredClone(g),trail:Move[]=[]
  const route:Plan={...plan,route:'紀檢監察',years:1/24}
  g.visits=[-1,-1,-1]
  play(g,route,trail)
  const result=measure(route,g,300,prior,trail)
  expect(result.player!.journey.recruitment).toEqual({offers:[{at:302,local:1,assist:0,ready:false}],claims:[]})
  const before:Move[]=[]
  play(old,{...route,route:'紀檢'},before)
  expect(before.some(m=>m.intake||m.commission)).toBe(false)
  expect(before.some(m=>m.action.type==='oversight'&&m.action.mode==='申請承辦')).toBe(false)
})

function vacancy(){
  const g=fresh(),{w}=g
  w.t=120
  me(g).training=12
  const seat=index(w).byPlaceGrade[1][1].find(s=>!s.party&&s.field==='綜合'&&s.person!==null)!
  leave(w,w.people[seat.person!])
  w.pending=[seat.id]
  return {g,seat}
}
function period(g:Game){
  const rows:Period[]=[]
  observe(g,rows)
  return rows[me(g).grade]
}
test('跨區提拔在正式立案後暫緩，僅收件或已結案時仍有機會',()=>{
  const {g}=vacancy(),at=g.w.t,subject=me(g).id
  const fact='sample-petition'
  record(g,{id:fact,kind:'正式反映',at,subject,text:'查核原件。',actors:[unit('送件機關')]})
  const c=lodge(g,{subject,fact,at,place:town(g),cause:'舉報',issue:'利益交換',mandatory:true})
  expect(period(g)).toMatchObject({t:1,available:1,unready:0,noVacancy:0})
  c.filed=at
  c.stage='調查'
  expect(period(g)).toMatchObject({t:1,available:0,unready:1,noVacancy:0,blocks:{'跨區調任暫緩，須先核實履職條件':1}})
  c.stage='結案'
  expect(period(g)).toMatchObject({t:1,available:1,unready:0,noVacancy:0})
})
test('全國有合資格待補缺額不等於本人已入圍或進入表決',()=>{
  const {g,seat}=vacancy(),prior=baseline(g),from=g.w.t
  seat.opening!.next=from+4
  g.w.t++
  const trail:Move[]=[{at:from,action:{type:'advance',ticks:1},periods:[period(g)]}]
  const result=measure(plan,g,from,prior,trail)
  expect(aggregate([pack(plan,result)]).total.player!.careers.grade[0]).toMatchObject({
    periods:1,available:1,invited:0,openings:0,offers:0,proceedings:{reviewed:0}
  })
})

test('換屆安置預留期含截止日，不算可爭取的待補缺額，期限過後才重計',()=>{
  const {g,seat}=vacancy(),{w}=g
  const person=index(w).byPlaceGrade[1][1].find(s=>s.person!==null)!.person!
  seat.opening!.placement={person,until:w.t+1}
  expect(period(g)).toMatchObject({noVacancy:1,available:0,unready:0})
  w.t++
  expect(period(g)).toMatchObject({noVacancy:1,available:0,unready:0})
  w.t++
  expect(period(g)).toMatchObject({noVacancy:0,available:1,unready:0})
})

function chief(){
  const g=fresh(),{w}=g,arrangement=home(g).arrangement
  g.inspectionCareer=undefined
  w.player=committee(w,0).find(p=>{
    const s=w.seats[p.seat!]
    return s.chief&&!s.party
  })!.id
  home(g).arrangement=arrangement
  g.kin.people=[]
  return g
}
test('人際經營在帶教時點能找同機關下屬，無須由上級請益替代',()=>{
  const g=chief(),trail:Move[]=[]
  // 第八季安排帶教。只跑一個半月，驗證對象篩選與實際送出，對方可拒絕。
  g.joined=g.w.t-42
  const grade=me(g).grade
  play(g,{...plan,route:'人際經營',years:1/24},trail)
  const visit=trail.map(m=>m.action).find(a=>a.type==='visit')
  expect(visit?.intent).toBe('培養後進')
  expect(g.w.people[visit!.id].grade).toBeLessThan(grade)
})
test('會前手動依組織意見辦理保留回執，僅另一案的自動交辦列入系統委託',()=>{
  const g=chief(),{w}=g
  w.t=2
  const seat=w.seats.find(s=>s.place===0&&s.grade===1&&!s.party&&s.person!==null&&!s.opening)!
  const candidates=w.seats.filter(s=>s.place===0&&s.grade===0&&holder(w,s,false)).slice(0,2)
    .map(s=>({id:s.person!,score:10,reason:'原任工作紀錄',sponsor:null}))
  leave(w,w.people[seat.person!])
  w.pending=[seat.id]
  seat.opening!.contest={since:w.t,decision:w.t+1,start:w.t+2,procedure:'審議',priority:'任職經歷',candidates}
  step(g,{type:'order',area:'人事',mode:'逐案親議'})
  expect(pending(g)?.options[0].id).toBe('meeting-auto')
  const prior=baseline(g),trail:Move[]=[],passive:Plan={...plan,route:'消極任職'}
  play(g,passive,trail)
  expect(trail).toHaveLength(1)
  expect(trail[0].action).toEqual({type:'choose',id:'meeting-auto'})
  expect(g.book.facts[trail[0].manualReceipt!]?.kind).toBe('人事委託')
  const counts=()=>measure(passive,g,0,prior,trail).player!.crew.years[0]
  expect(counts()).toMatchObject({manual:1,council:1,delegated:0,choices:1})
  delegated(g,'人事','another-meeting',unit('組織部門會務組'),'另一案依委託範圍彙整。')
  expect(counts()).toMatchObject({manual:1,council:1,delegated:1,choices:1})
})

test('兩件施政各自立卷，跨年回查保留原件，舊案補救另記決定，單純收悉只記操作',()=>{
  const g=fresh(),prior=baseline(g),trail:Move[]=[]
  g.orders.施政='逐案親議'
  for(const t of [1,2]){
    g.w.t=g.nextWork=t
    scheduleEvents(g)
    play(g,plan,trail)
  }
  expect(trail.map(m=>m.matter)).toEqual(['portfolio/1','portfolio/2'])
  g.projects[0].capacity=-100
  g.projects[1].capacity=100
  for(const due of [...new Set(g.projects.map(v=>v.due))].sort((a,b)=>a-b)){
    g.w.t=due
    reviewProjects(g)
    play(g,plan,trail)
  }
  expect(trail.find(m=>m.decision==='policy.recall')).toMatchObject({major:'policy.recall',matter:'portfolio/1'})
  const ack=trail.find(m=>m.decision==='policy.receipt')
  expect(ack?.matter).toBe('portfolio/2')
  expect(ack?.major).toBeUndefined()
  const years=measure(plan,g,0,prior,trail).player!.crew.years
  expect(years[0]).toMatchObject({choices:2,major:2,matters:2})
  expect(years[1]).toMatchObject({choices:2,major:1,matters:0})
})

test('重大卷宗先查再決保留兩次選擇，同一原件仍只佔一件和一次必停',()=>{
  const g=fresh(),prior=baseline(g),trail:Move[]=[]
  // 完成兩件例行政務，觸發本人的第一份重大卷宗。
  for(const t of [1,2]){
    g.w.t=g.nextWork=t
    scheduleEvents(g)
    const routine=pending(g)!
    expect(routine.kind).toBe('施政')
    step(g,{type:'choose',id:routine.options[0].id})
  }
  g.insight=1
  workStep(g,town(g))
  expect(pending(g)?.kind).toBe('重大卷宗')
  play(g,plan,trail)
  expect(trail.map(m=>m.action)).toMatchObject([
    {type:'choose',id:expect.stringMatching(/^survey-/)},
    {type:'choose',id:expect.stringMatching(/^major-.*-1$/)}
  ])
  expect(trail[0].matter).toBeTruthy()
  expect(trail[1].matter).toBe(trail[0].matter)
  expect(measure(plan,g,0,prior,trail).player!.crew.years[0]).toMatchObject({
    stops:1,choices:2,major:2,matters:1
  })
})

test('破格依交接登記計一次提拔，同級調動不計，個人與全國的同一觀察期可對帳',()=>{
  const g=fresh(),p=me(g),w=g.w,prior=baseline(g)
  const seats=(grade:number)=>index(w).byGrade[grade].filter(s=>!s.party)
  const add=(grade:number,i:number,at:number,reason:string)=>{
    const role=seats(grade)[i]
    w.t=at
    leave(w,p,'調任')
    leave(w,w.people[role.person!])
    delete role.opening
    w.pending=w.pending.filter(k=>k!==role.id)
    role.person=p.id
    p.seat=role.id;p.grade=grade
    p.terms.push({seat:p.seat,from:at,reason,...(reason==='破格提拔'?{exception:{by:7,at:at-2,reason:'核准提早一級'}}:{})})
  }
  add(1,0,96,'提拔')
  add(1,1,174,'平調')
  add(2,0,336,'提拔')
  add(3,0,395,'破格提拔')
  w.t++
  const sample=measure(plan,g,0,prior,[])
  expect(sample.player!.crew.years.every(y=>y.band==='科員至正處')).toBe(true)
  expect(sample.allPromotions).toBe(3)
  expect(sample.player).toMatchObject({promotions:3,firstPromotion:96,journey:{lateral:1}})
  const rows=sample.player!.journey.chances
  expect(rows[1]).toMatchObject({promoted:1,early:0,first:336})
  expect(rows[2]).toMatchObject({promoted:1,early:1,first:395})
  expect(rows[3]).toMatchObject({promoted:0,early:0})

  add(4,0,472,'提拔')
  const from=p.seat!
  add(6,0,562,'破格提拔')
  const seat=p.seat!,term=p.terms.at(-1)!
  term.assessed=560
  term.decided=561
  term.exception={by:7,at:560,reason:'核准越級考察',leap:{from,to:seat,since:552}}
  const trail:Move[]=[{at:560,action:{type:'choose',id:'accept'},
    election:{seat,grade:6,sourceGrade:4,kind:'提拔',key:seat+'-561',accepted:true,decision:561,start:562,
      nomination:{opened:552,since:560,shortlist:[p.id]}}}]
  w.t++
  const after=measure(plan,g,0,prior,trail)
  expect(after.allPromotions).toBe(5)
  const chances=after.player!.journey.chances
  expect(chances[4]).toMatchObject({offers:1,appointed:1,promoted:1,early:1,first:562})
  expect(chances[5]).toMatchObject({offers:0,appointed:0,promoted:0,early:0})
})


test('負荷與精力按半月交叉計數，忙碌時的低點不混入一般工作',()=>{
  const g=fresh(),rows:Period[]=[]
  g.load=4;g.energy=80;observe(g,rows)
  g.load=5;g.energy=30;observe(g,rows)
  g.load=7;g.energy=18;observe(g,rows)
  expect(rows[me(g).grade]).toMatchObject({t:3,low:1,minimum:18,energy:128,
    highLoad:2,lowAtHighLoad:1,highEnergySum:48})
})

function nomination(overdue:boolean){
  const g=fresh(),{w}=g,p=me(g),trail:Move[]=[]
  const seat=index(w).byPlaceGrade[0][1].find(s=>!s.party&&s.person!==null&&w.people[s.person].terms.at(-1)!.from<0)!
  const opened=leave(w,w.people[seat.person!]).opening!
  // 同一職位分別走久懸協調及一般表決。初評較高的同級對手在入圍後才受限。
  opened.since=w.t-(overdue?10:1)
  p.entered=p.inGrade=w.t-96
  p.holdUntil=w.t
  const others=[0,1].map(grade=>index(w).byGrade[grade].find(s=>
    s.person!==null&&s.person!==p.id&&!eligibility(w,s.person,seat.id,w.t+2))!.person!)
  const ids=[p.id,...others]
  const c=opened.contest=shortlist(w,seat,ids.map((id,i)=>({id,score:[9000,6000,9213][i],sponsor:null,reason:'對口經歷'})),hooks(g,()=>{}))
  w.people[others[1]].holdUntil=w.t+8
  w.offer={seat:seat.id,kind:'提拔',reason:'提拔考察',decision:c.decision,start:c.start,candidates:ids}
  const prior=baseline(g),copy=structuredClone(g)
  const sample=()=>measure(plan,g,0,prior,trail).player!.journey.chances[0]
  return {g,seat,p,ids,c,prior,copy,trail,sample}
}

test('提拔徵詢按原名單、複核及實際交接分期記錄，觀察不改變重播',()=>{
  const {g,seat,p,ids,c,copy,trail,sample}=nomination(true)
  play(g,plan,trail)
  expect(sample()).toMatchObject({accepted:1,pendingVote:1,pendingStart:0,appointed:0,expanded:{offers:1,shortlisted:3,reviewed:0}})
  const half={...plan,years:1/24}
  play(g,half,trail)
  expect(sample()).toMatchObject({pendingVote:0,pendingStart:1,appointed:0,expanded:{reviewed:1,rivals:1,alone:0}})
  play(g,half,trail)
  const r=sample()
  expect(r).toMatchObject({pendingStart:0,appointed:1,promoted:1,unresolved:0})
  expect(r.rounds).toEqual([{seat:seat.id,opened:-10,since:0,decision:1,start:2,accepted:true,expanded:true,
    shortlist:ids,verified:ids.slice(0,2),winner:p.id,rivals:1,outcome:'提拔到任',procedure:c.procedure,method:'上級接補',
    opponents:[{id:ids[1],grade:0,source:'提拔',gap:30},{id:ids[2],grade:1,source:'同級',gap:-2.13}],bestGap:-2.13}])
  expect(r.comparison).toMatchObject({shortlist:{promoting:1,lateral:1,unknown:0},verified:{promoting:1,lateral:0,unknown:0},
    comparable:1,behind:1,ahead:0,tied:0,gapSum:-2.13})
  expect(r.proceedings).toMatchObject({reviewed:1,voted:0,upper:1,upperAppointments:1,unknown:0})
  expect(trail.every(m=>!('opponents' in m.action)&&!('procedure' in m.action))).toBe(true)
  for(const m of trail)step(copy,m.action)
  expect(JSON.stringify(g)===JSON.stringify(copy)).toBe(true)
})

test('一般表決按勝出人與任用程序分類，對手來源及初評分差可以彙總',()=>{
  const {g,ids,c,prior,trail,sample}=nomination(false)
  play(g,{...plan,years:2/24},trail)
  const r=sample()
  expect(r.rounds[0]).toMatchObject({method:'表決通過',procedure:c.procedure,outcome:'提拔到任'})
  expect(r.proceedings).toMatchObject({reviewed:1,voted:1,votedAppointments:1,upper:0,unknown:0})
  expect(r.rounds[0].opponents[0]).toMatchObject({id:ids[1],grade:0,source:'提拔'})
  const summary=aggregate([pack(plan,measure(plan,g,0,prior,trail))])
  expect(summary.total.player!.careers.grade[0]).toMatchObject({invited:1,openings:1,offers:1,comparison:r.comparison,proceedings:r.proceedings})
  expect(report(summary)).toContain('| 0 | 1 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | -2.13 |')
})

test('原缺重提依提名日分輪，議事退回、未參評及尚無證據各有分母',()=>{
  const {g,seat}=vacancy(),prior=baseline(g),p=me(g),trail:Move[]=[]
  const other=index(g.w).byGrade[0].find(s=>s.person!==null&&s.person!==p.id)!.person!
  function add(since:number,ids:number[],verified?:number[],winner?:number,accepted=true){
    const decision=since+1,start=since+2
    trail.push({at:since,action:{type:'choose',id:accepted?'accept':'defer'},
      election:{seat:seat.id,grade:1,kind:'提拔',key:seat.id+'-'+decision,accepted,decision,start,
        nomination:{opened:120,since,shortlist:ids}}})
    if(verified)trail.push({at:since,action:{type:'advance',ticks:1},assessment:{seat:seat.id,since,decision,verified,winner}})
  }
  function notice(at:number,reason:string){
    g.log.push({kind:'落選',date:date(at),text:placeName(seat.place,at)+' '+title(seat,at)+reason})
  }
  add(123,[p.id],[p.id]);notice(124,'暫未表決，重新考察。原職保留。')
  add(127,[p.id,other],[p.id,other]);notice(128,'未形成任用決定，重新考察。原職保留。')
  add(131,[p.id,other],[other],other);notice(132,'資格複核未通過，考察暫停。原職保留。')
  add(135,[p.id,other],[p.id,other],other)
  add(139,[p.id],[p.id],p.id);notice(141,'交接條件改變，本次任用未生效。')
  add(143,[p.id],undefined,undefined,false)
  add(160,[p.id])
  g.log.push({kind:'落選',date:date(161),text:'其他職缺暫未表決，重新考察。原職保留。'})
  g.w.t=163
  const result=measure(plan,g,0,prior,trail),r=result.player!.journey.chances[0]
  expect(r).toMatchObject({offers:7,accepted:6,declined:1,noVote:1,noDecision:1,qualification:1,competition:1,
    handover:1,appointed:0,pendingVote:0,pendingStart:0,unresolved:1,
    initial:{offers:1,shortlisted:1,single:1,reviewed:1,rivals:0,alone:1},
    expanded:{offers:6,shortlisted:9,single:3,reviewed:3,rivals:2,alone:1}})
  const summary=aggregate([pack(plan,result)])
  expect(summary.total.player!.careers.grade[0]).toMatchObject({accepted:6,noVote:1,noDecision:1,unresolved:1,expanded:r.expanded,
    invited:1,openings:1,offers:7,comparison:{comparable:0,shortlist:{unknown:3},verified:{unknown:2}},
    proceedings:{reviewed:4,notVoted:1,failedVote:1,voted:0,upper:0,unknown:2}})
  // 135 期已是久懸缺，但只有勝出編號，不能推定由上級接補。
  expect(r.rounds[3].method).toBeUndefined()
  const two=aggregate([pack(plan,result),pack({...plan,seed:plan.seed+1},result)])
  expect(two.total.player!.careers.grade[0]).toMatchObject({invited:2,openings:2,offers:14})
  expect(report(summary)).toContain('| 0 | 擴查期 | 6 | 9 | 3 | 3 | 2 | 0.67 | 1 | 0 |')
})

test.each(['一般工作','固定首項','清廉'] as const)('「%s」多期推進按各自規則處理撞期，單步沿用原指令',route=>{
  const g=fresh(),trail:Move[]=[]
  step(g,{type:'advance',ticks:1})
  step(g,{type:'choose',id:pending(g)!.options.find(o=>!o.disabled)!.id})
  const [id,rival]=index(g.w).byPlace[town(g)].flatMap(s=>
    s.person!==g.w.player&&s.grade===me(g).grade&&holder(g.w,s,false)?[s.person!]:[])
  const start=g.w.t,due=start+3
  network(g).promiseTo={id,rival,due,action:'公開支持'}
  expect(atRisk(g)).toEqual([])
  play(g,{...plan,route,years:3/24},trail)
  const moves=trail.filter(m=>m.action.type==='advance')
  if(route==='清廉')expect(moves.map(m=>m.action)).toEqual([{type:'advance',ticks:3}])
  else{
    expect(moves.map(m=>m.action)).toEqual([{type:'advance',ticks:3,watch:true},{type:'advance',ticks:1}])
    expect(moves[1].at).toBe(due-1)
  }
  expect(g.w.t).toBe(due)
})
