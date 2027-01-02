import {createHash} from 'node:crypto'
import {eventAction,eventType} from '../../../packages/career/eventTypes.ts'
import {nextItem} from '../../../packages/career/council.ts'
import {workOrders} from '../../../packages/career/assignments.ts'
import {intentView} from '../../../packages/career/directory.ts'
import {governanceView} from '../../../packages/career/governance.ts'
import {policyView} from '../../../packages/career/policy.ts'
import {coordination} from '../../../packages/career/directives.ts'
import {expenses} from '../../../packages/career/family.ts'
import {contactActions} from '../../../packages/career/network.ts'
import {boss,trainingNeed,eligibility,index} from '../../../packages/career/officials.ts'
import {needsRotation} from '../../../packages/career/officials/appointments.ts'
import choices from './choices.json' with {type:'json'}
import {defaults,domains,type Intent,type Action,type Decision,type Setup,type Orders} from '../../../packages/career/api.ts'
import {receivedFile} from '../../../packages/career/cases.ts'
import {dealsView} from '../../../packages/career/deals.ts'
import {pending,start,step,parseAction,visiting} from '../../../packages/career/game.ts'
import {initInspectionCareer,inspectionCareerView} from '../../../packages/career/inspectionCareer.ts'
import type {Game} from '../../../packages/career/life.ts'
import {detained,mayServe,type Contest,type Offer} from '../../../packages/career/officials/model.ts'
import {teamDuty} from '../../../packages/career/taskforce.ts'
import {assignedFile,deskView} from '../../../packages/career/oversight.ts'
import {exitView} from '../../../packages/career/separation.ts'
import {hooks as societyHooks,me,home,town,newSociety,societyStep,type Society} from '../../../packages/career/society.ts'

export const routes=['清廉','涉險','長期謀利','紀檢','退休'] as const
export const careers=['消極任職','一般工作','積極升遷','熟練遊玩','清廉獨立','人際經營','高風險謀利','紀檢監察','家庭優先','無玩家'] as const
export type Route=typeof routes[number]|typeof careers[number]|'固定首項'
export const extended=(p:Plan)=>p.route==='固定首項'||careers.some(k=>k===p.route)
export type Plan={
  year:Setup['year'];seed:number;difficulty:NonNullable<Setup['difficulty']>
  route:Route;orders:Orders['人事']|'自治';years:number|'餘生'
}
export const key=(p:Plan)=>[p.year,p.seed,p.difficulty,p.route,p.orders,p.years].join('/')
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export const config=(p:Plan):Setup=>({...defaults,year:p.year,seed:p.seed,difficulty:p.difficulty,
  ...(p.route==='高風險謀利'?{background:'高幹子弟' as const,major:'法律' as const}:{}),
  ...(p.route==='退休'?{age:29,sex:'女' as const,name:'沈明慧'}:{}),
  place:-1,married:true,party:true,mortality:'標準'})
export function world(p:Plan){
  if(p.route!=='無玩家')return start(config(p))
  if(p.years==='餘生')throw Error('無玩家場次請指定年數。')
  const s=newSociety(p.seed,undefined,true)
  // 1991 報到前史沿用 start 的無玩家預推。抽樣窗口及難度均從報到日開始。
  if(p.year===1991)for(let i=1;i<=300;i++)societyStep(s,i)
  s.w.difficulty=p.difficulty
  initInspectionCareer(s)
  return s
}

type Comparison={id:number;grade:number;source:'提拔'|'同級';gap:number}
type Election={grade:number;sourceGrade?:number;kind:string;seat:number;key:string;decision:number;accepted:boolean;start:number
  nomination?:{opened:number;since:number;shortlist:number[];opponents?:Comparison[]}}
type Assessment={seat:number;since:number;decision:number;verified:number[];winner?:number;procedure?:string}
type Intake={local:number;assist:number;ready:boolean}
type Commission={source:string;from:number;plannedUntil:number}
export type Move={at:number;action:Action;intake?:Intake;commission?:Commission;prompt?:string;file?:string;election?:Election;assessment?:Assessment;periods?:Period[];decision?:string;major?:string;matter?:string;manualReceipt?:string;office?:{energy:number;insight:number;health:number;detail:number;contacts:number}}
type Goal={next:number;proposals:number;attempted:number;follow:boolean;desk:number;lastContact?:number;lastExpense?:number;lastAim?:number;lastPlan?:number;lastLocal?:number;lastStudy?:number;consult?:number}
type Focus=Game['focus']
function ambitious(plan:Plan){
  return ['積極升遷','熟練遊玩','高風險謀利','人際經營'].includes(plan.route)
}
function needExchange(g:Game){
  const p=me(g)
  return p.seat!==null&&p.retire>g.w.t&&needsRotation(g.w,p,g.w.t)
}
function arrange(g:Game,plan:Plan){
  const p=me(g),t=g.w.t,active=ambitious(plan),route=plan.route
  const planOf=(a:Focus,b:Focus,c:Focus):Action=>({type:'plan',focus:a,schedule:[a,b,c]})
  if(g.energy<36||g.exhaustion>0||g.health<85)return planOf('休養調整','照顧家庭','實地調研')
  if(route==='消極任職')return planOf('照顧家庭','實地調研','休養調整')
  if(home(g).harmony<42||g.promise>=t)return planOf('照顧家庭','照顧家庭','主持工作')
  if(route==='家庭優先')return planOf('照顧家庭','主持工作','實地調研')
  const study=p.grade<8&&p.training<Math.max(trainingNeed(p,t,p.grade+1),active?18:0)
  if(active&&study)return planOf('進修培訓','進修培訓','主持工作')
  if(route==='人際經營')return planOf('經營人脈','主持工作','經營人脈')
  if(route==='熟練遊玩'&&g.insight<2)return planOf('主持工作','實地調研','實地調研')
  if(route==='積極升遷')return planOf('主持工作','主持工作','實地調研')
  if(active)return planOf('主持工作','經營人脈','主持工作')
  if(route==='清廉獨立')return planOf('主持工作','實地調研',study?'進修培訓':'主持工作')
  return planOf('主持工作','實地調研','照顧家庭')
}
function relationships(g:Game,p:Plan,state:Goal):Action|undefined{
  const w=g.w,player=me(g),head=boss(w,player.id),t=w.t
  if(g.energy<36||state.consult===t)return
  // 主持交卷期限短於一次例行拜訪間隔。交辦成立後先看往來簿是否有可邀的協辦人。
  if(g.network?.pledges.length)for(const order of workOrders(g)){
    for(const {id} of order.assistants){
      if(visiting(g,id)||!contactActions(g,id).some(o=>o.id==='邀請協辦'&&!o.disabled))continue
      state.lastContact=t
      return {type:'visit',id,intent:'邀請協辦'}
    }
  }
  if(t-(state.lastContact??-24)<(p.route==='人際經營'?4:6))return
  state.consult=t
  const quarter=Math.floor((t-g.joined)/6)
  const intentions:Intent[]=p.route==='人際經營'?
    ['合作','爭取推薦','公開支持','請益','探詢消息','承接要務','邀請協辦','培養後進']:
    ['承接要務','邀請協辦','合作','爭取推薦','培養後進','探詢消息']
  // 現職同僚來自同地名錄。先遍查能合法接受這項接洽的對象，不能用上司替代下屬。
  const colleagues=index(w).byPlace[town(g)].flatMap(s=>s.person===null?[]:[s.person])
  const senior=head?[head.id]:[]
  const peers=[...new Set([...g.contacts,...colleagues])].filter(i=>i!==w.spouse&&i!==player.id)
  const goal=intentions[quarter%intentions.length]
  for(const selected of [goal,'請益','合作'] as const){
    const ids=selected==='培養後進'||selected==='邀請協辦'||selected==='合作'?peers:[...new Set([...senior,...g.contacts])]
    for(const id of ids){
      if(id===player.id||visiting(g,id))continue
      if(!contactActions(g,id).some(o=>o.id===selected&&!o.disabled))continue
      state.lastContact=t
      return {type:'visit',id,intent:selected}
    }
  }
}
function serve(g:Game,plan:Plan,state:Goal):Action|undefined{
  const t=g.w.t
  if(t-(state.lastAim??-12)>=6){
    state.lastAim=t
    const aim=intentView(g)
    if(!aim.current){
      const options=aim.options.filter(o=>!o.blocked)
      const target=options.find(o=>o.key.startsWith('post/'))??
        (needExchange(g)?options.find(o=>o.key.startsWith('agency/')):undefined)
      if(target)return {type:'aim',key:target.key}
    }
  }
  if(plan.route!=='熟練遊玩'||g.energy<40)return
  if(t-(state.lastLocal??-12)>=6){
    state.lastLocal=t
    const v=governanceView(g)
    const job=[...v.inspect,...v.projects,...v.annual].find(o=>!o.disabled)
    if(job)return {type:'province',key:job.id}
  }
  if(t-(state.lastPlan??-12)>=12){
    state.lastPlan=t
    const v=policyView(g),q=v.topics.find(a=>a.recommended!==undefined)
    const fund=v.funds.find(a=>a.id===1&&a.cost+20<=v.budget)??v.funds.find(a=>a.id===0&&a.cost<=v.budget)
    if(!v.blocked&&q?.recommended!==undefined&&fund)
      return {type:'policy',topic:q.id,lead:q.recommended,fund:fund.id}
  }
  if(t-(state.lastStudy??-24)>=24){
    state.lastStudy=t
    const proposal=coordination(g).options.find(o=>!o.disabled)
    if(proposal)return {type:'directive',key:proposal.id}
  }
}
function strategy(g:Game,plan:Plan,state:Goal):Action|undefined{
  const p=me(g),t=g.w.t
  if(!extended(plan)||plan.route==='固定首項'||p.seat===null||!mayServe(p,t)||detained(p,t))return
  if(ambitious(plan)){
    const value=needExchange(g)?'爭取交流':'主動爭取'
    if(value!==g.w.preference)return {type:'preference',value}
  }
  const routine=arrange(g,plan)
  if(routine.type==='plan'&&(g.focus!==routine.focus||g.schedule.join()!==routine.schedule.join()))return routine
  if(g.visits.length>=3||g.energy<5)return
  if(plan.route==='熟練遊玩'||plan.route==='積極升遷'){
    const assignment=serve(g,plan,state)
    if(assignment)return assignment
  }
  if(plan.route==='家庭優先'&&t-(state.lastExpense??-24)>=24){
    const ready=expenses(home(g),t,town(g))
    for(const id of ['books','elder-help','outing','furnish']){
      if(!ready.some(o=>o.id===id&&!o.disabled))continue
      state.lastExpense=t
      return {type:'spend',id}
    }
  }
  if(plan.route==='人際經營'||plan.route==='熟練遊玩')return relationships(g,plan,state)
}
// 原始觀察只放驗收輸出，不回流決策。按在職半月分母另計候選機會、能量及調研狀態。
export type Period={grade:number;t:number;low:number;highLoad:number;lowAtHighLoad:number;highEnergySum:number;empty:number;full:number;energy:number;minimum:number
  noVacancy:number;unready:number;available:number;blocks:Record<string,number>}
export function observe(g:Game,periods:Period[]){
  const w=g.w,p=me(g),grade=p.grade
  if(p.seat===null||!mayServe(p,w.t))return
  const r=periods[grade]??={grade,t:0,low:0,highLoad:0,lowAtHighLoad:0,highEnergySum:0,empty:0,full:0,energy:0,minimum:100,
    noVacancy:0,unready:0,available:0,blocks:{}}
  r.t++;r.energy+=g.energy;r.minimum=Math.min(r.minimum,g.energy)
  if((g.load??0)>=5){
    r.highLoad++;r.highEnergySum+=g.energy
    if(g.energy<30)r.lowAtHighLoad++
  }
  if(g.energy<30)r.low++
  if(!g.insight)r.empty++
  if(g.insight===6)r.full++
  if(grade===8)return
  let first='',any=false
  const hooks=societyHooks(g,()=>{})
  for(const i of w.pending){
    const s=w.seats[i],o=s.opening
    if(!o||s.grade!==grade+1||s.closedAt!==undefined&&s.closedAt<=w.t||
      o.contest?.winner!==undefined||o.placement&&w.t<=o.placement.until)continue
    any=true
    const missing=eligibility(w,p.id,i,o.contest?.start??w.t+2,hooks)
    if(!missing){r.available++;return}
    if(!first)first=missing.replace(/\d+(?:\.\d+)?/g,'…')
  }
  if(!any)r.noVacancy++
  else{r.unready++;r.blocks[first]=(r.blocks[first]??0)+1}
}
function fileId(g:Game,id:string){
  const receipt=id.match(/^(?:right|inquiry-(?:ok|more))-(receipt-\d+)(?=-|$)/)?.[1]
  const desk=id.match(/^inspect-(docket-\d+)-/)?.[1]
  return receipt?receivedFile(g,receipt).id:desk?assignedFile(g,desk).c.id:undefined
}

// 答覆只看本次呈現且可選的選項。每次正式通知都保留一條輸入，不更改存檔中的待辦。
// 既有五路線保留原決策，另設固定首項對照。完整生涯每類先比對行動名稱，同類多案再按穩定 ID。
export function response(plan:Plan,d:Decision,offer?:string,ready=true){
  const available=d.options.filter(o=>!o.disabled)
  if(!available.length)throw Error('沒有可答覆的選項 · '+d.kind+' '+d.title)
  if(plan.route==='固定首項')return available[0].id
  if(!extended(plan))return reply(plan,d)
  const type=eventType(d),risk=plan.route==='高風險謀利'
  const passive=plan.route==='消極任職',family=plan.route==='家庭優先'
  const active=['熟練遊玩','積極升遷','人際經營','高風險謀利'].includes(plan.route)
  let options=(choices as Record<string,string>)[type]??''
  if(type==='career.offer'){
    if(offer==='平調'&&active&&ready)options='lateral defer local refuse'
    else if((passive||family)&&offer!=='提拔')options='defer local refuse'
    else if(!active&&offer==='借調')options='defer refuse'
  }else if(type==='career.review'&&!active)options='pass'
  else if(type==='career.training'&&passive)options='decline'
  else if(type.startsWith('visit.')&&(passive||family||plan.route==='清廉獨立'))options='pass'
  else if(type.startsWith('council.')&&passive)options='auto'
  else if(type.startsWith('deal.')&&risk)options='agree receive tacit check'
  else if(type.startsWith('deal.')&&plan.route==='清廉獨立')options='report decline refund'
  else if(type==='family.budget'&&family)options='ample normal save'
  else if(type==='project.major'&&!active)options='plan'
  else if(type==='project.service'&&risk)options='continue'
  const order=options.split(' ').filter(Boolean)
  const ranks=new Map(order.map((a,i)=>[a,i]))
  function score(o:Decision['options'][number]){
    const key=eventAction(type,o.id)
    if(type==='policy.work'&&!passive){
      const known=o.risk?.includes('實地調研已核實')
      return (known?50:0)+(o.risk?.includes('財力不足')?8:0)+(o.condition?.includes('不足，須加派')?4:0)-
        (o.condition?.includes('分工對口')?2:0)-(o.condition?.includes('有利執行')?1:0)
    }
    return ranks.get(key)??100
  }
  return available.sort((a,b)=>score(a)-score(b)||(a.id<b.id?-1:a.id>b.id?1:0))[0].id
}
function reply(plan:Plan,d:Decision){
  const options=d.options.filter(o=>!o.disabled)
  if(!options.length)throw Error('沒有可答覆的選項 · '+d.kind+' '+d.title)
  const priorities=d.kind==='利益往來'?[plan.route==='長期謀利'?'yes':plan.route==='清廉'?'report':'no']:
    d.kind==='辦案'?['登記干預','整理報告','送覆核','核簽','拒絕請託']:
    d.kind==='紀律'?['review','send','challenge','appeal','counsel','ok']:
    d.kind==='健康'?['hospital','consult','rest','basic']:[]
  for(const end of priorities){
    const o=options.find(o=>o.id.endsWith('-'+end))
    if(o)return o.id
  }
  return options[0].id
}

function bargain(g:Game,p:Plan,state:Goal):Action|undefined{
  const t=g.w.t,once=p.route==='涉險'
  if(once&&state.proposals&&!state.follow)return
  const view=dealsView(g)
  const previous=view.rows.find(r=>r.open&&(!once||r.started==='本人提出')&&
    (r.actions.includes('履行')||r.actions.includes('關說')||r.actions.includes('接受')))
  if(previous){
    const mode=previous.actions.includes('履行')?'履行':previous.actions.includes('關說')?'關說':'接受'
    state.follow=mode==='接受'
    return {type:'deal',mode,id:previous.id,version:previous.version}
  }
  state.follow=false
  if(once&&state.proposals||t<state.attempted+12)return
  const offers=view.requests.filter(r=>r.route.startsWith('本人署名')||r.route.startsWith('請'))
  const request=offers.find(r=>r.route.startsWith('本人署名'))??offers[0]
  const benefit=view.forms.find(f=>f.form==='現金')?.people[0]
  const partner=view.companies[state.proposals%view.companies.length]
  if(!request||!partner||!benefit)return
  state.proposals++
  state.follow=true
  state.attempted=t
  return {type:'deal',mode:'提議',id:request.id,version:t,partner:partner.id,
    form:'現金',benefit:benefit.id,demand:'先付款',cents:view.base*(once?1:2)}
}
// 補員通知只在當期有效，不能等到下次例行查卷。先按本人看得到的匿名選項申請，
// 同一半月至多申請一件，優先承辦，再申請協查。同類以匿名識別碼決定，不能預讀案卷。
export function recruitment(g:Game){
  const p=me(g),t=g.w.t
  const choices=deskView(g).offers.map(o=>o.action).sort((a,b)=>{
    const x=String(a.file),y=String(b.file)
    return Number(a.mode==='申請協查')-Number(b.mode==='申請協查')||(x<y?-1:x===y?0:1)
  })
  const ready=g.visits.length<3&&g.energy>=2&&p.seat!==null&&mayServe(p,t)&&!detained(p,t)
  const local=choices.filter(a=>a.mode==='申請承辦').length
  return {intake:{local,assist:choices.length-local,ready},apply:ready?choices[0]:undefined}
}
// 申請動作本身不證明有授權。正式辦完後才核對當期回執、委派原件和有效期間。
function commission(g:Game,mode:'申請承辦'|'申請協查'):Commission{
  const p=me(g),t=g.w.t
  for(const id of g.cases.active){
    const c=g.cases.files[id],receipt=c.handling?.actions.at(-1)
    if(receipt?.mode!==mode||receipt.at!==t||receipt.person!==p.id)continue
    const grant=c.team?.members.find(m=>m.person===p.id&&m.from===t&&m.until>t)
    if(grant&&teamDuty(g,c,p.id)==='調查'&&g.book.facts[receipt.source]?.links?.includes(grant.source))
      return {source:grant.source,from:grant.from,plannedUntil:grant.until}
  }
  throw Error('補員申請缺少同批有效委派 · '+mode+' · '+t)
}
export function inspector(g:Game,state:Pick<Goal,"desk">):Action|undefined{
  const t=g.w.t,career=inspectionCareerView(g,me(g).id)
  const actions=career.options.map(o=>o.action)
  const transfer=actions.find(a=>a.mode==='轉入'||a.mode==='回歸')
  if(transfer)return transfer
  const study=actions.find(a=>a.mode==='培訓')
  if(!career.post||!career.post.qualified)return study
  if(g.energy>=3){
    const v=deskView(g)
    const file=v.files.flatMap(c=>c.options).find(o=>o.action.mode==='調閱'||o.action.mode==='會商')
    if(file)return file.action
    if(v.places.length){
      const place=v.places[state.desk++%v.places.length].place
      return {type:'oversight',mode:'提請監督',at:t,place}
    }
  }
  return study
}
function initiate(g:Game,plan:Plan,state:Goal):Action|undefined{
  const p=me(g),t=g.w.t
  if(t<state.next)return
  state.next=t+6
  if(detained(p,t)||g.visits.length>=3||g.energy<2||p.seat===null)return
  if(plan.route==='退休'&&t-p.entered>=480){
    const option=exitView(g).options.find(o=>o.action.mode==='提前退休')
    if(option&&t>=state.attempted+24){
      state.attempted=t
      return option.action
    }
  }
  if(!mayServe(p,t))return
  if(plan.route==='紀檢'||plan.route==='紀檢監察')return inspector(g,state)
  if(plan.route==='涉險'||plan.route==='長期謀利'||plan.route==='高風險謀利'){
    const action=bargain(g,plan,state)
    if(action&&state.follow)state.next=t
    return action
  }
}

// 本人已選定答覆後才讀初榜。固定提名時的現級，不能用終局職務推測當年來源。
// 只在驗收記錄留本人相對每位對手的初評分差，原分數以百分之一分為單位。
function initialOpponents(g:Game,offer:Offer,contest:Contest){
  const mine=contest.candidates.find(c=>c.id===g.w.player),target=g.w.seats[offer.seat].grade
  const opponents:Comparison[]=[]
  if(!mine||!Number.isFinite(mine.score)||contest.decision!==offer.decision)return opponents
  for(const id of offer.candidates){
    if(id===mine.id)continue
    const row=contest.candidates.find(c=>c.id===id),grade=g.w.people[id]?.grade
    if(!row||!Number.isFinite(row.score)||grade!==target&&grade!==target-1&&!(grade===target-2&&row.exception?.leap))continue
    opponents.push({id,grade,source:grade===target?'同級':'提拔',gap:(mine.score-row.score)/100})
  }
  return opponents
}

// 餘生只在死亡時算完成。極限用於報錯，不能在生日到達時自動判本人死亡。
export function play(s:Society,plan:Plan,trail:Move[]){
  const from=s.w.t,until=from+24*(plan.years==='餘生'?140:plan.years)
  if(!('agenda' in s)){
    while(s.w.t<until)societyStep(s,s.w.t+1)
    return
  }
  const g=s as Game
  function submit(action:Action,prompt?:Decision,intake?:Intake){
    const a=parseAction(action),at=g.w.t
    const claim=a.type==='oversight'&&(a.mode==='申請承辦'||a.mode==='申請協查')?a.mode:undefined
    const file=a.type==='choose'?fileId(g,a.id):a.type==='oversight'&&a.file&&!claim?assignedFile(g,a.file).c.id:undefined
    const office=a.type==='advance'&&me(g).seat!==null&&mayServe(me(g),at)?
      {energy:g.energy,insight:g.insight,health:g.health,detail:g.detail.length,contacts:g.contacts.length}:undefined
    const o=g.w.offer
    const offer=o&&prompt&&a.type==='choose'&&eventType(prompt)==='career.offer'?o:undefined
    const sourceGrade=offer?.kind==='提拔'?me(g).grade:undefined
    const opening=offer&&g.w.seats[offer.seat].opening,contest=opening?.contest
    const nomination=offer?.kind==='提拔'&&opening&&contest?{
      opened:opening.since,since:contest.since,shortlist:[...offer.candidates],opponents:initialOpponents(g,offer,contest)
    }:undefined
    const periods:Period[]=[]
    const decision=prompt?eventType(prompt):undefined
    const major=prompt&&prompt.options.filter(x=>!x.disabled).length>1?decision||prompt.kind:undefined
    const council=decision?.startsWith('council.')?nextItem(g.w):undefined
    const manualReceipt=council&&a.type==='choose'&&a.id==='meeting-auto'?
      'delegate-人事-'+at+'-'+(council.s.key??council.s.id)+'-'+council.c.since:undefined
    // 一次只能接受一件徵詢。議事退回會當期移除名冊，先保留原件參照，推進後才讀取複核結果。
    const review=decision==='career.review'||a.type==='advance'?g.w.pending.find(i=>{
      const c=g.w.seats[i].opening?.contest
      return c?.answer==='accept'&&c.decision>at&&(a.type==='advance'||!c.review)&&c.candidates.some(row=>row.id===g.w.player)
    }):undefined
    const hearing=review===undefined?undefined:g.w.seats[review].opening?.contest
    // 只按本次來文取原件號。先查再決、複核後重答各留每次操作，同卷只算一件。
    const id=a.type==='choose'?a.id:'',work=decision?.startsWith('project.')?id.match(/-(\d+)$/)?.[1]:undefined
    const original=decision==='project.major'?g.agenda[0]?.original:
      work!==undefined?g.works[Number(work)]?.originalFile:undefined
    const caseId=original?'work/'+original.at+'-'+original.serial:work!==undefined?'project/'+work:
      id.match(/^(?:crisis|joint|petition|grant)-\d+/)?.[0]??(id.startsWith('mandate-')?'mandate/'+id.split('-')[2]:undefined)
    // 同一缺額退回補查可重開考察。原缺額只算一次，逐次表態與各輪回執仍按原件編號。
    const source=council?'council/'+council.s.id+'-'+council.s.opening!.since:
      offer?'offer/'+offer.seat+'-'+offer.decision:decision==='career.review'&&hearing?'offer/'+review+'-'+hearing.decision:
      file?'file/'+file:caseId
    // 施政同題可再派，初答讀本次新增的立卷號，回查沿用來文所載原卷號。
    const nextProject=g.projects.length
    const recalled=decision==='policy.recall'||decision==='policy.receipt'?g.agenda[0]?.file:undefined
    step(g,a,a.type==='advance'?()=>observe(g,periods):undefined)
    const project=decision==='policy.work'?g.projects[nextProject]?.serial:recalled
    const matter=project===undefined?source:'portfolio/'+project
    // 決定日才抄錄通過複核者與實際採用的任用程序。初榜及複核附註均不傳入行動或策略。
    const assessment=a.type==='advance'&&review!==undefined&&hearing&&hearing.decision<=g.w.t?
      {seat:review,since:hearing.since,decision:hearing.decision,
        verified:hearing.candidates.filter(r=>r.verified!==undefined).map(r=>r.id),winner:hearing.winner,
        ...(hearing.winner!==undefined&&{procedure:hearing.procedure})}:undefined
    // 申報利益後可能同案再答一次。只按徵詢正式結束時寫入的決定計算本人取捨。
    const election=offer&&!g.w.offer?{grade:g.w.seats[offer.seat].grade,kind:offer.kind,seat:offer.seat,key:offer.seat+'-'+offer.decision,
      decision:offer.decision,start:contest?.requestedStart??offer.start,accepted:contest?.answer==='accept'||g.w.pendingTour?.seat===offer.seat,
      ...(nomination&&{nomination,sourceGrade})}:undefined
    if(a.type==='advance'&&at>=g.w.t)throw Error('推進未改變日期')
    trail.push({at,action:a,...(intake?{intake}:{}),...(claim?{commission:commission(g,claim)}:{}),...(election?{election}:{}),...(assessment?{assessment}:{}),...(periods.length?{periods:periods.filter(Boolean)}:{}),
      ...(decision?{decision}:{}),...(major?{major}:{}),...(matter?{matter}:{}),...(manualReceipt?{manualReceipt}:{}),...(office?{office}:{}),...(prompt?{prompt:prompt.kind}:{}),...(file?{file}:{})})
  }
  if(plan.orders!=='自治'&&plan.orders!=='重點親議')for(const area of domains)
    submit({type:'order',mode:plan.orders,area})
  const state:Goal={next:from,proposals:0,attempted:from-24,follow:false,desk:0}
  let last=from,count=0,seen=-1
  while(!g.ended){
    if(last!==g.w.t){last=g.w.t;count=0}
    if(++count>300)throw Error('同半月超過 300 次操作，需查核待辦。')
    const prompt=pending(g)
    if(prompt){
      const id=response(plan,prompt,g.w.offer?.kind,!needExchange(g))
      submit({type:'choose',id},prompt)
      if(prompt.kind==='利益往來'&&id.endsWith('-yes'))state.next=g.w.t
      continue
    }
    if(g.w.t>=until)break
    const notice=plan.route==='紀檢監察'&&g.inspectionCareer?.invited===g.w.t&&seen!==g.w.t?recruitment(g):undefined
    if(notice)seen=g.w.t
    const action=notice?.apply??strategy(g,plan,state)??initiate(g,plan,state)
    if(action){submit(action,undefined,notice?.intake);continue}
    const dynamic=extended(plan)&&plan.route!=='固定首項'||plan.route==='紀檢'||plan.route==='長期謀利'||plan.route==='涉險'&&!state.proposals||
      plan.route==='退休'&&me(g).seat!==null&&g.w.t-me(g).entered>=474
    // 主樣本與固定首項和前台相同，多期遇新撞期提醒即停。舊基準保留原推進指令。
    const ticks=Math.min(until-g.w.t,dynamic?Math.max(1,state.next-g.w.t):24)
    submit(extended(plan)&&ticks>1?{type:'advance',ticks,watch:true}:{type:'advance',ticks},undefined,notice?.intake)
  }
  if(plan.years==='餘生'&&!me(g).death)throw Error('餘生達到安全上限，尚未有死亡登記。')
}
