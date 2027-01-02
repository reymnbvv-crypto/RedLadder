import {stageOverlap} from './enterprise.ts'
// 試玩局接手當期在任的虛構幹部。只布置初始關係、卷宗及待議名冊，
// 其後的考察、投票、接補和交接全部走正常半月結算。
import {canDirect,story} from './works.ts'
import {stageHazard} from './leadership.ts'
import scenes from '../../data/scenarios/careerScenes.json' with {type:'json'}
import {type Scenario,type Setup,defaults} from './api.ts'
import {type Game,enqueue,note} from './life.ts'
import {type Society,newSociety,societyStep,atWork,me,meet,hooks,town,updateCircle} from './society.ts'
import {committee,boss,eligibility,index,holder,local,placeName,provincial,province,title,leave,recordResult,
  type OfficeWorld,type Person,type Seat} from './officials.ts'
import {evaluate,link} from './officials/appointments.ts'
import {scheduleRetirement} from './officials/generation.ts'
import {shortlist} from './officials/review.ts'
import {openMeeting} from './council.ts'
import {recordTie} from './network.ts'
import {month,age} from './time.ts'
import {reviewCase,reviewRoster} from './reviewScenario.ts'

export const scenarioTime=scenes.t
// 接任情境共用同一份無玩家前史。只快取不可變的序列化資料，每次接任都還原為獨立世界。
let openingWorld:{key:string;json:string}|undefined
export function sceneWorld(protectedCities?:readonly string[]):Society{
  const key=JSON.stringify(protectedCities??[])
  if(openingWorld?.key!==key){
    const base=newSociety(scenes.seed,protectedCities)
    // 1AB 的手工接任題保留原來的前史，讓同一份清冊與候選名冊可供回歸。
    // 接任生效後照常啟動利益往來。兩個正常報到年代均不走此路徑。
    for(let t=1;t<=scenarioTime;t++)societyStep(base,t,undefined,undefined,'1AB 試玩前史')
    openingWorld={key,json:JSON.stringify(base)}
  }
  return JSON.parse(openingWorld.json)
}
function booked(w:OfficeWorld){
  return new Set(w.pending.flatMap(id=>w.seats[id].opening?.contest?.candidates.map(c=>c.id)??[]))
}
function available(w:OfficeWorld,s:Seat,skip:Set<number>){
  return s.person!==null&&!skip.has(s.person)&&holder(w,s,false)&&w.people[s.person].retire>w.t+48&&w.people[s.person].terms.at(-1)!.from<w.t
}
function fit(w:OfficeWorld,s:Seat,skip:Set<number>,level=s.grade-1){
  return index(w).byGrade[level].filter(other=>available(w,other,skip)&&!eligibility(w,other.person!,s.id,w.t+2))
    .sort((a,b)=>Number(b.place===s.place)-Number(a.place===s.place)||Number(b.field===s.field)-Number(a.field===s.field)||
      Number(province[b.place]===province[s.place])-Number(province[a.place]===province[s.place])||a.id-b.id).map(a=>w.people[a.person!])
}
function office(w:OfficeWorld,place:number,field:string,skip:Set<number>){
  const grade=local(place)?2:4
  return index(w).byPlace[place].find(s=>!s.party&&s.grade===grade&&s.field===field&&available(w,s,skip))
}
// 兩種離職路線共用真實前史，接手同一位具備工作年限且仍未到齡的行政幹部。
export function takeExitRole(s:Society,route:import('./api.ts').LifeRoute){
  const {w}=s,skip=booked(w)
  const options=w.seats.filter(v=>{
    if(v.party||!local(v.place)||!available(w,v,skip))return false
    const p=w.people[v.person!]
    return w.t-p.entered>=720&&w.t-p.terms.at(-1)!.from>=24&&p.grade>=1&&s.families[p.id].cash>0
  })
  const seat=options.sort((a,b)=>s.families[b.person!].cash-s.families[a.person!].cash||a.id-b.id)[0]
  if(!seat)throw Error('未找到符合離職試玩條件的原任幹部。')
  const p=w.people[seat.person!]
  w.player=p.id
  w.nextOffer=w.t+12
  w.joinedCounts={hired:w.totals.hired,retired:w.totals.retired,crossed:w.totals.crossed}
  const setup:Setup={...defaults,year:1991,seed:scenes.seed,name:p.name,route,married:true,party:p.party,sex:p.sex,place:seat.place,
    age:age(p.birth,w.t),month:month(p.birth),education:p.education as Setup['education'],major:'財經'}
  return {setup,p}
}
// 代付對照要核查現任縣長能否簽辦這項工程，不要求任內恰好換過縣長。
// 和交接試玩共用接任條件，另核實本人職權與尚未辦結的工程。
export function paymentManager(s:Society){
  const {w}=s,skip=booked(w)
  const jobs=s.works.filter(v=>local(v.place)&&v.done===undefined&&!v.concession&&v.end>=w.t+12)
    .sort((a,b)=>b.loan-a.loan||b.end-a.end)
  for(const work of jobs){
    const p=w.people[work.manager]
    if(p.seat===null||!p.party)continue
    const seat=w.seats[p.seat]
    if(seat.person===p.id&&seat.chief&&!seat.party&&seat.place===work.place&&available(w,seat,skip)&&canDirect(s,work,p))
      return {p,work}
  }
}
export function takeRole(s:Society,id:Scenario){
  const {w}=s,skip=booked(w),seats=w.seats.filter(v=>available(w,v,skip))
  const player=()=>{
    if(id==='review')return reviewRoster(w,skip).role
    // 1995 年來安縣工業線的原班人馬，原有財力可支持兩種送議規模。
    if(id==='policy')return seats.find(v=>v.place===2&&v.grade===3&&v.field==='工業'&&!v.party)
    if(id==='takeover'||id==='hazard'){
      const jobs=s.works.filter(v=>local(v.place)&&!v.done&&v.manager!==v.chair&&v.end>=w.t+12&&v.warned)
        .sort((a,b)=>b.loan-a.loan||b.end-a.end)
      for(const v of jobs){
        const a=seats.find(r=>r.person===v.manager&&r.chief&&!r.party&&r.place===v.place)
        if(a)return a
      }
      return seats.find(r=>r.chief&&!r.party&&local(r.place)&&s.works.some(v=>v.place===r.place&&!v.done&&v.manager!==v.chair))
    }
    if(id==='study'||id==='retirement')return seats.find(v=>{
      if(!local(v.place)||v.grade!==2||v.party)return false
      const p=w.people[v.person!],supervisor=boss(w,p.id)
      return p.party&&w.t-p.inGrade>=24&&supervisor&&supervisor.seat!==null&&available(w,w.seats[supervisor.seat],skip)
    })
    if(id==='race'||id==='overlap'){
      for(const seat of seats){
        if(seat.grade!==4||seat.party||!seat.chief)continue
        const pool=fit(w,seat,skip).filter(p=>w.seats[p.seat!].place===seat.place)
        if(pool.length>=3)return w.seats[pool[0].seat!]
      }
    }
    return seats.filter(v=>{
      if(!v.party||!v.chief||provincial(v.place)||local(v.place)===(id==='slate'))return false
      if(id==='slate'&&!title(v,w.t).startsWith('市委'))return false
      const group=committee(w,v.place)
      if(group.length<5||!group.some(p=>w.seats[p.seat!].chief&&!w.seats[p.seat!].party))return false
      if(!office(w,v.place,id==='arrival'?'工業':'財政',skip))return false
      if(id==='slate'&&(!office(w,v.place,'水利',skip)||!office(w,v.place,'工業',skip)))return false
      const p=w.people[v.person!],former=p.terms.at(-2)
      return id!=='arrival'||former&&w.seats[former.seat].place!==v.place
    }).sort((a,b)=>w.people[b.person!].terms.at(-1)!.from-w.people[a.person!].terms.at(-1)!.from)[0]
  }
  const seat=player()
  if(!seat)throw Error('未找到可接任的試玩職位。')
  const p=w.people[seat.person!]
  w.player=p.id
  w.nextOffer=w.t+12
  w.joinedCounts={hired:w.totals.hired,retired:w.totals.retired,crossed:w.totals.crossed}
  if(id==='study'){
    p.education='中專';p.training=2;p.merit=88;p.trust=82
    p.reserve={place:seat.place,grade:p.grade,at:w.t}
  }
  const fields:Record<string,Setup['major']>={財政:'財經',農業:'農業',工業:'工業',水利:'工業',交通:'工業',文教:'中文'}
  const setup:Setup={...defaults,year:1991,seed:scenes.seed,name:p.name,scenario:id,married:true,party:p.party,sex:p.sex,place:seat.place,
    age:age(p.birth,w.t),month:month(p.birth),education:p.education as Setup['education'],major:fields[p.field]??'法律'}
  return {setup,p}
}
function opening(g:Game,s:Seat,skip:Set<number>,pool:Person[]){
  const {w}=g,t=w.t,player=me(g),incumbent=w.people[s.person!]
  if(!pool.length||pool.some(p=>skip.has(p.id)||eligibility(w,p.id,s.id,t+2)))throw Error('試玩名冊的任職條件已變動。')
  // 本批提前退休。舊的到齡排程會在執行時核對當事人是否仍在職。
  incumbent.retire=t
  leave(w,incumbent)
  w.totals.retired++
  const o=s.opening!
  o.priority=s.chief?'主持全局':'對口實績'
  for(const p of pool)skip.add(p.id)
  const h=hooks(g,()=>{})
  const rows=pool.map(p=>evaluate(w,p,s,t,o.priority))
  const c=o.contest=shortlist(w,s,rows,h)
  o.next=c.decision
  if(pool.includes(player)){
    w.offer={seat:s.id,decision:c.decision,start:c.start,kind:'提拔',candidates:pool.map(p=>p.id),
      reason:'原任提前退休，三名副處幹部入圍。這次看重「'+c.priority+'」，接受後仍須查證過往主持工作。'}
  }else openMeeting(w,s,c,h,true)
  return c
}
function brief(g:Game,scene:Scenario){
  const w=g.w,t=w.t,place=town(g),p=me(g),skip=booked(w),player=w.seats[p.seat!]
  if(scene==='review')return reviewCase(g,skip,opening)
  if(scene==='policy'){
    note(g,'情境試玩','縣裡正等你擬定工業方案。請在「任期目標」選扶植集體工廠，對照全面推行和縮小規模的表決結果。')
    return
  }
  if(scene==='takeover'){
    const v=g.works.filter(v=>v.place===place&&!v.done&&v.manager!==v.chair).sort((a,b)=>b.loan-a.loan||b.end-a.end)[0]
    const d=story(v)
    const former=w.people[v.chair].name
    v.player={from:t,role:'接手縣長',follow:true,marks:[[t,'接手覆核。前次處置 · '+(v.response??'未辦結')+'。']]}
    // 試玩額外來文。新增一次異常，保留先前處置已付的成本、進度及年度考察。
    v.warned=t
    delete v.response
    const text=former+'任內立案的「'+d.name+'」再次上報。'+d.turn
    note(g,'情境試玩',text)
    enqueue(g,'交接','接過前任的帳本',text+' 先簽收，在「地方專案」查核、親辦或委派。下半月承辦人會來請示。',[
      {id:'ack',title:'簽收交接清冊',detail:'可在辦公桌手動存檔，比較不同分工的結果。'}
    ],[{key:'current',section:'basis',label:'現任',value:placeName(place,t)+' · '+title(player,t)},{key:'author',section:'position',label:'原議人',value:w.people[v.author].name},
      {key:'loan',section:'basis',label:'累計借款',value:String(v.loan)},{key:'plan',section:'basis',label:'原定方案',value:d.plans[v.plan]},{key:'progress',section:'basis',label:'進度',value:v.progress+'%'}])
    return
  }
  const info=scenes.samples.find(v=>v.id===scene)!
  note(g,'情境試玩',info.name+' · 接手'+placeName(place,t)+' '+title(player,t)+'。'+info.hint)
  if(scene==='study')return
  if(scene==='retirement'){
    const lead=boss(w,p.id)!
    lead.retire=t+1
    scheduleRetirement(w,lead)
    p.recommend={by:lead.id,at:t-12}
    link(w,p.id,lead.id,'獲薦','推薦')
    meet(g,lead.id,'老領導')
    recordTie(g,lead.id,'引薦',lead.name+'曾以原單位名義推薦你。')
    enqueue(g,'交接','老領導退休',lead.name+'下半月提前退休。原推薦隨職權交還而失效，曾經共事和指導的事實仍然保留。可先在人事名冊請益，再結束交接。',[
      {id:'ack',title:'送別老領導',detail:'回到辦公桌，推進半個月查看交接與接班。'}
    ],[{key:'sponsor',section:'position',label:'推薦人',value:title(w.seats[lead.seat!],t)+' '+lead.name}])
    g.agenda.at(-1)!.people=[{id:lead.id,name:lead.name}]
    return
  }
  if(scene==='race'){
    const seat=index(w).byPlace[place].find(s=>s.chief&&!s.party)!
    const pool=fit(w,seat,skip).filter(x=>x!==p)
    recordResult(p,t-2,p.field,true,true)
    const base=evaluate(w,p,seat,t,'主持全局').score
    const near=(x:Person)=>Math.abs(evaluate(w,x,seat,t,'主持全局').score-base)
    pool.sort((a,b)=>near(a)-near(b))
    opening(g,seat,skip,[p,...pool.slice(0,2)])
    return
  }
  const mayor=committee(w,place).find(x=>!w.seats[x.seat!].party&&w.seats[x.seat!].chief)!
  for(const field of scene==='slate'?['財政','水利','工業']:[scene==='arrival'?'工業':'財政']){
    const target=office(w,place,field,skip)!
    let pool=fit(w,target,skip)
    if(scene==='slate'&&field==='水利'){
      const transfer=fit(w,target,skip,4).find(x=>atWork(w,x)!==place&&!w.seats[x.seat!].chief)
      if(transfer)pool=[transfer,...pool]
    }
    const [ally,rival,third]=pool
    if(field==='財政'&&scene!=='arrival'){
      ally.recommend={by:p.id,at:t-1};rival.recommend={by:mayor.id,at:t-1}
      link(w,p.id,ally.id,'推薦','獲薦');link(w,mayor.id,rival.id,'推薦','獲薦')
      meet(g,ally.id,'曾經帶教的部下',16)
      recordTie(g,ally.id,'提攜','曾協辦財政專項，由你提攜。')
      // 縣長有自己推薦的人，但過去雙方守約交卷，願意聽取原卷佐證。
      if(scene==='finance')recordTie(g,mayor.id,'履約','上次核對專項支出，你按約送交了逐戶核算的撥款清冊。')
      // 同期受評的兩人，一人曾協辦專項，一人有主持和對口經驗。
      for(const x of [ally,rival]){
        x.results=[];delete x.feedback;delete x.reserve
        x.skill=78;x.trust=69;x.ambition=68;x.integrity=84
        x.merit=scene==='slate'?(x===rival?84:72):(x===rival?76:88)
        x.field='財政'
        recordResult(x,t-7,'財政',true,true)
        recordResult(x,t-2,'財政',true,x===rival)
      }
      note(g,'會前',ally.name+'是你曾推薦的部下，'+title(w.seats[mayor.seat!],t)+mayor.name+'另薦'+rival.name+'。',ally.id)
    }
    opening(g,target,skip,[ally,rival,third])
  }
}
export function stageScenario(g:Game){
  g.nextWork=g.w.t+8
  const scene=g.start.scenario!
  if(scene==='hazard')stageHazard(g)
  else brief(g,scene==='overlap'?'race':scene)
  if(scene==='overlap')stageOverlap(g)
  updateCircle(g)
}
