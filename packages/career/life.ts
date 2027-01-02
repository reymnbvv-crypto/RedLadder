import {civicLabels as metrics,balance,type Decision,type RecordLine,type Setup,type View} from './api.ts'
import type {Original} from './works.ts'
import {type Civic,type Society,me,town,meet,civicTrend} from './society.ts'
import {date,firstDay,limit,roll,year,ym} from './time.ts'
import {mayJoin,mayServe,mayVote,detained,type Person} from './officials/model.ts'
import {conflicts} from './officials/regions.ts'
import {businessExcluded} from './interests.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {boss,holder,isCentral,placeName,recordResult,regionKey,title} from './officials.ts'
import {drawEvent,dueWork,inform,officer,openWindow,record,schedule,tenure,type Tenure,unit,unschedule} from './events.ts'
import {delegated,officeAssistant} from './orders.ts'
import {resolveDirective} from './directives.ts'
import {resolveCrisis} from './crisis.ts'
import {resolveAllocation} from './governance.ts'
import {type Mandate,agendaField,policyStep,resolvePolicy} from './policy.ts'
import {type Network,recordTie} from './network.ts'
import dossiers from '../../data/scenarios/portfolios.json' with {type:'json'}

type Project={
  id:number;from:number;due:number;seat:number;place:number;owner:number;supervisor:number|null;method:number
  capacity:number;host?:number;result?:string;serial:number;lead:boolean;followed?:number;lastWork?:number;amendment?:{at:number;action:string}
}
export type Game=Society & Pick<View,'start'|'focus'|'schedule'|'energy'|'briefing'|'lastSchedule'|'log'|'ended'> & {
  pursuits?:View['pursuits']
  mutedAdvice?:{seat:number;from:number}
  withdrawnPosts?:{key:string;until:number}[]
  centre?:import('./centralElection.ts').CentralAgenda
  nationalPolicy?:import("./centralPolicy.ts").NationalPolicy
  wording?:{until?:Record<string,number>;receipts?:Record<number,string>}
  vitality:import('./vitality.ts').Vitality
  ventures:import('./ventures.ts').Ventures
  estate:import('./estate.ts').Estate
  legacy:import('./legacy.ts').Legacy
  exit:import('./separation.ts').ExitFile
  kin:import('./kin.ts').KinBook
  holdings:import('./holdings.ts').Holdings
  enterprise:import('./enterprise.ts').EnterpriseBook
  orders:import('./api.ts').Orders
  orderId:number
  insight:number;exhaustion:number;health:number
  fieldwork?:{place:number;seat:number;since:number;division?:string;found:number[];last?:number}
  load?:number;lastRecovery?:number
  joined:number;agenda:(Decision & {file?:number;original?:Original;assigned?:Tenure;approval?:Tenure})[];projects:Project[];nextWork:number;visits:number[];promise:number;care:number
  disputes?:import('./disputes.ts').Representation[]
  directives?:import('./directives.ts').Directive[]
  crises?:import('./crisis.ts').Crisis[]
  province?:import('./governance.ts').ProvinceFile
  mandates?:Mandate[];network?:Network;study?:number
  course?:{target:number;due:number};offeredCourse?:string
  appraisal:string;partyReview:number;exam:number;documents:number;reputation:number
}
// 作出立卷決定就承擔原簽責任。主持成績另看原任期實際跟辦，三期即可，
// 同一半月多格不重複。接任者自己的工作另記，不能為原任補記時段。
export function followingProject(g:Game){
  const p=me(g)
  if(!g.w.national||p.assignment||p.seat===null||!g.projects.length||projectOfficer(g)!==p)return
  return g.projects.find(v=>v.followed!==undefined&&v.followed<3&&!v.result&&v.due>g.w.t&&
    v.owner===p.id&&v.seat===p.seat&&v.from>=p.terms.at(-1)!.from&&
    !businessExcluded(g,p.id,v.place,dossiers[v.id].field))
}
export function followProject(g:Game){
  const v=followingProject(g)
  if(v&&v.lastWork!==g.w.t){v.followed=(v.followed??0)+1;v.lastWork=g.w.t}
}
export function appraisalCase(project:Project){
  const d=dossiers[project.id]
  return ym(project.from)+'「'+d.title+'」採取「'+d.plans[project.method].title+'」，'+(project.result??'仍待回查')+'。'
}
export function note(g:Game,kind:string,text:string,person?:number,at=g.w.t){
  const row:RecordLine={date:date(at),kind,text}
  if(person!==undefined)row.person=person
  g.log.push(row)
  g.briefing=text
}
export function enqueue(g:Game,kind:string,title:string,body:string,options:Decision['options'],facts:Decision['facts']=[],file?:number){
  g.agenda.push({kind,title,body,options,facts,...(file===undefined?{}:{file})})
}
// 只重排同一半月已送達的來文。不同階段的申辯、任命生效等先後關係仍由 pending 和 tick 處理。
function urgency(d:Decision){
  const id=d.options[0]?.id
  if(id?.startsWith('rescue-')||id?.startsWith('crisis-'))return 0
  if(['紀律','分工核對','具名說明','舊案','舊案回訪','中期查驗'].includes(d.kind))return 1
  if(['任免','回任','交流','交接','重大卷宗','班子議事','任內分工','任中評議'].includes(d.kind))return 2
  if(id==='ack-result'||id==='reviewed-work')return 4
  return 3
}
export function orderAgenda(g:Game){
  if(!g.w.national||g.agenda.length<2)return
  // 同層保留已排定的送達順序。到期舊卷在日曆中已按期限、立卷次序排列。
  g.agenda.sort((a,b)=>urgency(a)-urgency(b))
}
// 同一手段可用在不同案上，但得失由案情決定，壓力標籤不進評分。
const routes={
  核查:{cost:2,energy:8,ability:'skill'},分期:{cost:3,energy:5,ability:'skill'},
  趕辦:{cost:4,energy:8,ability:'merit'},調度:{cost:3,energy:6,ability:'merit'},
  合辦:{cost:2,energy:7,ability:'trust'},協商:{cost:1,energy:9,ability:'trust'},
  墊付:{cost:6,energy:4,ability:'merit'},整建:{cost:7,energy:8,ability:'skill'}
} as const
type Metric=keyof Civic
// 存檔的題號和處置槽與題庫逐筆核對。改寫案名或選項不會更動結算路徑。
for(const [i,d] of dossiers.entries()){
  if(d.id!=='portfolio.'+i||d.fromYear>d.toYear||d.plans.length!==3||d.plans.some((plan,k)=>plan.slot!==k||!plan.story?.trim()||!Object.hasOwn(routes,plan.route)||
      ![plan.needs,plan.gain,plan.risk].every(metric=>Object.hasOwn(metrics,metric))||plan.gain===plan.risk))
    throw Error('施政卷宗編號、年代、指標或處置位置不符 '+d.id)
}
type Plan={route:keyof typeof routes;needs:Metric;gain:Metric;risk:Metric;story:string;finding:string}
const plans=(id:number)=>dossiers[id].plans as Plan[]
const footing=(q:Civic,k:Metric)=>k==='debt'?limit(70-q.debt):q[k]
function impact(q:Civic,k:Metric,before:number){
  return q[k]===before?metrics[k]+'持平':balance(metrics[k],before,q[k])
}
const target=(q:Civic,k:Metric,delta:number)=>limit(q[k]+(k==='debt'?-delta:delta))
function change(q:Civic,k:Metric,delta:number){
  const before=q[k]
  q[k]=target(q,k,delta)
  return impact(q,k,before)
}
// 哪個環節有隱患在來文時就確定。調研只揭示這一事實，缺乏情報不改變同一案件的真相。
const fault=(g:Game,id:number,place:number,t:number)=>roll(g.w.seed,id,t,710+place,3)
function division(g:Game,id:number,plan:Plan){
  const p=me(g),seat=g.w.seats[p.assignment?.seat??p.seat!]
  const joint=routes[plan.route].ability==='trust',expert=seat.field===dossiers[id].field||p.field===dossiers[id].field
  const fits=p.assignment?plan.route==='核查'||plan.route==='合辦':
    seat.chief?(seat.party?joint:plan.route==='調度'||plan.route==='墊付'||plan.route==='整建'):
    seat.grade<=1?plan.route==='核查'||plan.route==='分期':expert||plan.route==='調度'
  return {joint,expert,fits}
}
function estimate(g:Game,id:number,k:number){
  const p=me(g),place=town(g),q=g.locals[place]
  const plan=plans(id)[k],way=routes[plan.route],need=footing(q,plan.needs)
  const {joint,expert,fits}=division(g,id,plan)
  const priority=agendaField(g)===dossiers[id].field
  const price=way.cost+(p.grade>=5&&!p.assignment?2:0)+(need<40?2:0)-(fits&&way.cost>=3?1:0)
  const energy=way.energy+(need<40?2:0)-(fits?1:0)
  const short=q.budget<price
  const skill=Math.round((Math.min(80,p[way.ability])-55)/3)
  const local=Math.max(-14,Math.min(11,Math.round((need-50)/2)))
  const exposed=fault(g,id,place,g.w.t)===k
  const quality=61+skill+local+(expert?3:0)+(fits?5:0)+(priority?4:0)
    -(short?19:0)-(g.energy<30?9:0)-(g.energy<energy?6:0)-(exposed?(need>=60?7:15):0)
  return {plan,joint,fits,need,local,price,cost:Math.min(q.budget,price),short,energy,quality,
    gain:short?1:fits?4:3,loss:plan.route==='趕辦'||plan.route==='墊付'?-3:-1}
}
function projectOptions(g:Game,i:number){
  const q=g.locals[town(g)]
  const trend=(k:Metric,delta:number)=>civicTrend(k,q[k],target(q,k,delta))
  return plans(i).map((plan,k)=>{
    const {gain,loss,cost,energy,local,need,price,fits,short}=estimate(g,i,k)
    const basis=metrics[plan.needs]+' '+q[plan.needs]+(plan.needs==='debt'?'（看舉債餘地）':'')
    // 用執行評估中實際採計的地方條件，不把尚未查明的隱患或最終品質透露給玩家。
    const effect=need<40?'不足，須加派人手':need>=60?'有利執行':
      local>0?'略利執行':local<0?'略礙執行':'不影響執行'
    const risk=[short?'地方財力不足，原需 '+price+' 點，只能縮減執行。':'',
      g.energy<energy?'需 '+energy+' 點精力，現有精力用盡仍不足，執行品質會再下降。':''].join('')
    return {id:'work-'+i+'-'+k,title:dossiers[i].plans[k].title,detail:plan.story+'。',
      condition:basis+'，'+effect+(fits?'，分工對口':''),
      cost:balance(metrics.budget,q.budget,q.budget-cost)+' · '+balance('精力',g.energy,limit(g.energy-energy)),
      forecast:trend(plan.gain,gain)+' · '+trend(plan.risk,loss),risk:risk||undefined}
  })
}
// 例行卷宗的每個方案都涉及地方財力，調整財政分工後也要避開其他業務的動支。
function mayProcess(g:Game,p:Person,place:number){
  return p.seat!==null&&(!g.w.seats[p.seat].party||mayVote(p,g.w.t))&&
    !businessExcluded(g,p.id,place,'財政')&&p.supervision?.at!==g.w.t&&!inspectionPost(g,p.id)
}
// 借掛職者保留原職，只能提議。核閱由接收席的實任者負責，不能順延給代理人或其他上級。
function projectOfficer(g:Game){
  const p=me(g),{w}=g,a=p.assignment
  if(p.seat===null||!mayProcess(g,p,town(g)))return
  const original=w.seats[p.seat]
  if(!a)return holder(w,original,false)===p?p:undefined
  const host=w.seats[a.seat],term=p.terms.at(-1)
  if(a.from>w.t||a.until<=w.t||host?.place!==a.place||host.party&&!mayVote(p,w.t)||
    original.person!==p.id||(original.closedAt??Infinity)<=w.t||p.retire<=w.t||!mayServe(p,w.t)||
    term?.seat!==p.seat||term.from>w.t||(term.to??Infinity)<=w.t)return
  const signer=holder(w,host,false)
  if(signer&&signer!==p&&!conflicts(w,p.id,signer.id)&&mayProcess(g,signer,a.place))return signer
}
function sameDuty(before?:Tenure,now?:Tenure){
  return !!before&&!!now&&before.holder===now.holder&&before.seat===now.seat&&before.from===now.from&&
    before.region===now.region&&before.tour===now.tour
}
function canFile(g:Game,id:number,assigned?:Tenure,approval?:Tenure){
  const p=me(g),{w}=g
  if(p.seat===null||!dossiers[id]||businessExcluded(g,p.id,town(g),dossiers[id].field))return false
  if(!w.national)return true
  const signer=projectOfficer(g)
  return !!signer&&sameDuty(assigned,tenure(w,p))&&(!p.assignment||sameDuty(approval,tenure(w,signer)))
}
// 來文待答時仍可拜訪同僚或支出。重核成本與限制，不重抽題目、不再扣調研線索。
export function projectDecision(g:Game,{assigned,approval,...d}:Game['agenda'][number]):Decision{
  const i=Number(d.topic?.split('.')[1])
  if(!canFile(g,i,assigned,approval))return {...d,options:[{id:'notice-expired-work-'+i,title:'交回原單位另辦',
    detail:'本案須迴避或經辦分工已變，本人不再簽辦，不動支地方財力。'}]}
  const options=projectOptions(g,i)
  const facts=d.facts.filter(f=>f.key!=='fatigue').map(f=>f.key==='budget'?{...f,value:g.locals[town(g)].budget+' 點'}:f)
  if(g.energy<30)facts.push({key:'fatigue',label:'精力不濟',value:'材料容易漏項，本案執行品質受影響。'})
  return {...d,facts,options:d.options.map(o=>{
    const row={...o,...options.find(x=>x.id===o.id)}
    // 只在隨文有已核實材料時標明關聯方案。重開比較或重讀來文不會再消耗線索。
    const finding=facts.find(f=>f.key==='finding_'+o.id.split('-')[2])
    if(g.w.national&&finding)row.risk=(row.risk??'')+'實地調研已核實與本方案相關的隱患，詳見隨文資料。'
    return row
  })}
}
function newProject(g:Game,t:number){
  const p=me(g),signer=g.w.national?projectOfficer(g):undefined
  if(g.w.national&&!signer)return
  const leader=p.assignment&&signer?signer:boss(g.w,p.id),place=town(g)
  const seat=g.w.seats[p.assignment?.seat??p.seat!],q=g.locals[place]
  // 未見優先，避開最近七案。地方缺口、可動用的分工和調研發現會影響哪一件先送達。
  const seen=g.projects.map(row=>row.id)
  const priority=agendaField(g)
  const available=dossiers.flatMap((d,i)=>{
    if(year(t)<d.fromYear||year(t)>d.toYear||businessExcluded(g,p.id,place,d.field))return []
    const choices=plans(i)
    const deficit=Math.max(0,...choices.map(x=>50-footing(q,x.gain)))
    const exposed=choices[fault(g,i,place,t)]
    const suited=choices.some(plan=>division(g,i,plan).fits)
    const score=(seen.includes(i)?0:200)+(priority===d.field?36:0)+(seat.field===d.field?14:0)+
      (suited?9:0)+Math.round(deficit/2)+(g.insight>0&&footing(q,exposed.needs)<45?12:0)+roll(g.w.seed,i,t,54,23)
    return [{d,i,score}]
  }).sort((a,b)=>b.score-a.score||a.i-b.i)
  // 兩次機會相隔 29～46 個半月，沒有可辦的卷宗也不在次期立刻補抽。
  g.nextWork=t+29+roll(g.w.seed,p.id,t,51,18)
  if(!available.length)return
  const first=g.projects.length===0
  const opening=first?(g.start.year===1991&&['ah-fengyang','ah-dingyuan','ah-laian'].includes(regionKey(place))?8:
    g.start.year===1979&&p.field==='農業'?0:-1):-1
  function select(){
    // 皖閩試玩沿用指定前史的派案次序。全國局以業務分族，新增同業務題目只影響族內選擇。
    if(!g.w.national)return available.find(row=>!seen.slice(-7).includes(row.i))??available[0]
    const recent=seen.slice(-7),last=seen.at(-1)
    const groups=new Map<string,typeof available>()
    for(const row of available){
      const group=groups.get(row.d.field)??[]
      group.push(row)
      groups.set(row.d.field,group)
    }
    return drawEvent(g.w,p.id,4111,[...groups].map(([field,items])=>{
      const fresh=items.filter(row=>!seen.includes(row.i)),rest=items.filter(row=>!recent.includes(row.i))
      const pool=fresh.length?fresh:rest.length?rest:items
      const weight=24+(priority===field?36:0)+(seat.field===field?14:0)-(last!==undefined&&dossiers[last].field===field?18:0)
      return {id:field,weight,items:pool.map(row=>{
        // 同一題自立卷起兩年不再選入，不影響原案到期回查。
        const previous=g.projects.findLast(v=>v.id===row.i)
        return {id:row.d.id,weight:1+row.score,readyAt:previous&&previous.from+48,value:row}
      })}
    }))
  }
  const choice=available.find(row=>row.i===opening)??select()
  if(!choice)return
  const {i,d}=choice
  const role=p.assignment?'提供交流組意見':p.grade===0?'擬具報告送核':p.grade<=2?'擬定執行方案':
    seat.chief?(seat.party?'主持班子協商':'統籌預算並提案'):p.grade<=4?'協調承辦單位':'召集跨區會商'
  const head=leader?leader.name+'請你'+role:'由你'+role
  const options=projectOptions(g,i)
  const facts:Decision['facts']=[
    {key:'place',section:'attachment',label:'經手地',value:placeName(place,t)},
    {key:'budget',label:metrics.budget,value:q.budget+' 點'},
    {key:'pressure',label:'首要壓力',value:d.pressure},
    {key:'follow_up',section:'attachment',label:'後續查驗',value:d.review}]
  if(p.assignment&&signer)facts.push({key:'approval',label:'接收單位核閱',value:'由'+signer.name+'核閱採納後動支，本人只協辦。'})
  if(g.insight>0){
    g.insight--
    const k=fault(g,i,place,t)
    facts.push({key:'finding_'+k,label:'實地調研 · 已核實',value:plans(i)[k].finding+'。用去 1 條調研線索。'})
  }else facts.push({key:'unverified',section:'attachment',label:'現場情況',value:'尚未核實。安排實地調研，可在下次來文時掌握隱患。'})
  if(g.energy<30)facts.push({key:'fatigue',label:'精力不濟',value:'材料容易漏項，本案執行品質受影響。'})
  if(priority===d.field)facts.push({key:'priority',label:'任期分工',value:'與正在推進的任期目標對口，可沿用現有安排。'})
  enqueue(g,'施政',d.title,head+'。'+d.body,options,facts)
  g.agenda.at(-1)!.topic=d.id
  if(g.w.national)g.agenda.at(-1)!.assigned=tenure(g.w,p)
  if(p.assignment&&signer)g.agenda.at(-1)!.approval=tenure(g.w,signer)
}
const projectKey=(v:Project)=>'portfolio/'+v.owner+'/'+String(v.serial).padStart(6,'0')
function file(g:Game,id:number,method:number){
  const entry=g.agenda[0]
  if(!canFile(g,id,entry?.assigned,entry?.approval)||g.w.national&&entry?.topic!==dossiers[id].id)
    throw Error('本案須迴避或經辦分工已變。')
  const {w}=g,t=w.t,p=me(g),place=town(g),who=p.assignment&&w.national?projectOfficer(g):boss(w,p.id),q=g.locals[place]
  const task=dossiers[id],{cost,energy,quality:capacity,plan,joint,gain,loss,short,fits}=estimate(g,id,method)
  const initialFunds=q.budget,initialEnergy=g.energy
  const lead=!p.assignment&&p.grade>=2
  const due=t+27+roll(w.seed,place,t,56,17)
  const v:Project={id,serial:g.projects.length+1,from:t,due,place,seat:p.seat!,owner:p.id,host:p.assignment?.seat,supervisor:who?.id??null,method,capacity,lead}
  if(w.national){
    const key=projectKey(v),person=officer(p.id),region=regionKey(place)
    const role=p.assignment?p.assignment.kind+'協辦':title(w.seats[v.seat],t)
    const text=date(t)+'，'+placeName(place,t)+' · '+role+'。經手「'+task.title+'」，'+(p.assignment?'建議':'採用')+'「'+task.plans[method].title+'」。'
    record(g,{id:key,kind:'施政立卷',at:t,office:tenure(w,p),subject:p.id,place:region,
      actors:[person,unit(region)],text},[person])
    if(p.assignment&&who){
      const reviewer=officer(who.id)
      record(g,{id:key+'/approval',kind:'接收單位核閱',at:t,office:tenure(w,who),subject:who.id,place:region,
        actors:[reviewer,person,unit(region)],links:[key],
        text:who.name+'核閱採納「'+task.title+'」的「'+task.plans[method].title+'」，由接收單位動支地方財力 '+cost+' 點。'},[reviewer,person])
    }
    schedule(g,{id:key+'/review',subject:String(v.serial),kind:'施政回查',day:firstDay(due)})
  }
  if(w.national&&lead)v.followed=0
  g.projects.push(v)
  q.budget=limit(q.budget-cost)
  const benefit=change(q,plan.gain,gain)
  const sacrifice=change(q,plan.risk,loss)
  p.merit=limit(p.merit+(short?0:plan.route==='趕辦'?3:fits?2:1))
  g.energy=limit(g.energy-energy)
  if(who){
    meet(g,who.id,'一同經手「'+task.title+'」',joint?5:2)
    p.links.push([t,'共事',who.id]);who.links.push([t,'共事',p.id])
    recordTie(g,who.id,joint?'合作':'共事',(joint?'共同協調':'一同經手')+'「'+task.title+'」')
  }
  g.documents++
  note(g,'立卷','「'+task.title+'」'+(lead?'議定':'單位採納你的建議')+'「'+task.plans[method].title+'」。'+
    balance(metrics.budget,initialFunds,q.budget)+'、'+balance('精力',initialEnergy,g.energy)+'。'+
    benefit+'、'+sacrifice+'。'+ym(due)+' 回查'+task.review+'。'+
    (v.followed!==undefined?'在本任內安排三期「主持工作」跟辦，達標後可計主持實績。':''),who?.id)
}
// 只協助低階職員擬具例行報告。待同一期的重大來文都排定才辦，不改變原本的立卷順序。
// 選案只看可見的條件及已揭示的調研結果，不讀隱藏的執行品質或尚未查明的隱患。
export function fileRoutine(g:Game){
  const a=g.agenda[0],{w}=g,p=me(g)
  if(g.orders.施政!=='委託日常'||a?.kind!=='施政'||g.agenda.length!==1||g.energy<30||
    p.grade>1||p.assignment||p.seat===null||p.supervision)return
  const seat=w.seats[p.seat]
  if(seat.chief||!boss(w,p.id))return
  const agent=officeAssistant(g)
  if(!agent)return
  for(const opt of a.options){
    const [,id,method]=/^work-(\d+)-(\d+)$/.exec(opt.id)??[]
    if(!id||opt.disabled||!canFile(g,+id,a.assigned,a.approval))continue
    const {plan,fits,need,short,cost}=estimate(g,+id,+method)
    if((plan.route!=='核查'&&plan.route!=='分期')||!fits||need<40||short||cost>3||
      a.facts.some(f=>f.key==='finding_'+method))continue
    file(g,+id,+method)
    g.agenda.shift()
    delegated(g,'施政',String(g.projects.length),officer(agent.id),agent.name+'協助擬具「'+a.title+'」的「'+
      opt.title+'」報告送核。仍按原分工列入本人考核，地方財力、精力及日後回查照計。')
    return
  }
}
function canCorrectHere(g:Game,v:Project){
  const p=me(g)
  return v.owner===p.id&&p.seat===v.seat&&v.host===undefined&&town(g)===v.place&&p.supervision?.at!==g.w.t&&
    (!g.w.national||mayProcess(g,p,v.place))&&
    holder(g.w,g.w.seats[v.seat],false)===p&&!inspectionPost(g,p.id)&&!businessExcluded(g,p.id,v.place,dossiers[v.id].field)
}
const receipt=()=>({id:'file-receipt',title:'簽收來函，交現任處理',detail:'無權調度原單位。未補交材料，當年責任按原卷核對。'})
// 送達時可協調，答覆前卻可能已卸任或受限。保留本人說明義務，不沿用來文時的權限。
export function recallDecision(g:Game,entry:Game['agenda'][number]){
  if(entry.kind!=='舊案'||!entry.options.some(o=>o.id==='field'))return entry
  const v=g.projects.find(row=>row.serial===entry.file)
  if(v&&canCorrectHere(g,v))return entry
  const options=entry.options.filter(o=>o.id!=='field')
  if(!detained(me(g),g.w.t)&&!options.some(o=>o.id==='file-receipt'))options.push(receipt())
  return {...entry,options}
}
function review(g:Game,v:Project,t:number){
  const p=me(g),q=g.locals[v.place],d=dossiers[v.id]
  const plan=plans(v.id)[v.method]
  const local=(footing(q,plan.needs)+footing(q,plan.gain))/2
  const pass=v.capacity+Math.round((local-50)/6)>=43+roll(g.w.seed,v.place,v.from,62,38)
  const successor=holder(g.w,g.w.seats[v.host??v.seat],!g.w.national)
  const now=successor&&(!g.w.national||mayProcess(g,successor,v.place))&&successor.supervision?.at!==t&&!inspectionPost(g,successor.id)&&
    !businessExcluded(g,successor.id,v.place,d.field)?successor.id:undefined
  const next=town(g)!==v.place||p.seat!==v.seat||p.assignment?.seat!==v.host
  const manager=now===undefined?'原單位':g.w.people[now].name
  const lead=next?(p.assignment&&p.seat===v.seat&&v.host===undefined?'你正在外交流，原單位代為跟進。':'你已調離，由'+manager+'接卷。'):''
  v.result=pass?'達標':'限期整改'
  const finding=fault(g,v.id,v.place,v.from)===v.method?'查明'+plan.finding+'。':''
  const before={...q},metric=pass?plan.gain:plan.risk
  change(q,metric,pass?2:-3)
  q.support=limit(q.support+(pass?4:-5));q.budget=limit(q.budget+(pass?3:-3))
  const effects=[...new Set<Metric>([metric,'support','budget'])].map(k=>impact(q,k,before[k])).join('、')
  const led=v.lead&&(v.followed??3)>=3
  const result=lead+ym(v.from)+'「'+d.title+'」回查'+d.review+'。'+finding+
    (pass?'成果達標，列入考核。':'未達承諾，原經手人須說明。')+
    (v.followed===undefined?'':'原任跟辦 '+v.followed+'／3 期，'+(led?'按主持工作核查。':'只列經手，原簽責任仍在。'))+(next?'原任地':'當地')+effects+'。'
  const facts:Decision['facts']=[{key:'origin',label:'原任地',value:placeName(v.place,v.from)},
    {key:'registered',section:'attachment',label:'登記時間',value:date(t)}]
  if(g.w.national){
    const key=projectKey(v),id=key+'/review',place=regionKey(v.place),owner=officer(v.owner)
    record(g,{id,kind:'施政復核',at:t,subject:v.owner,place,links:v.host===undefined?[key]:[key,key+'/approval'],
      actors:now===undefined?[unit(place)]:[unit(place),officer(now)],text:result})
    inform(g,id,owner,'通知',result)
    facts.push({key:'signed',section:'attachment',label:'原始經手紀錄',value:g.book.facts[key].text})
    if(!pass){
      schedule(g,{id:key+'/answer',subject:id,kind:'原經手人說明',day:firstDay(t+1)-1,personal:owner})
      facts.push({key:'deadline',label:'答覆期限',value:date(t)+' 內由本人答覆'})
    }
  }
  const partial=v.followed!==undefined&&!led
  p.merit=limit(p.merit+(pass?partial?2:4:-7));p.trust=limit(p.trust+(pass?partial?1:2:-4))
  const dimension=!g.w.national?undefined:plan.gain==='stability'?'穩定':plan.gain==='budget'||plan.gain==='debt'?'財政':undefined
  recordResult(p,t,d.field,pass,led,dimension,v.lastWork??v.from,
    pass&&v.owner===p.id?{kind:'project',id:v.serial}:undefined)
  note(g,'復核',result,now??undefined)
  if(pass&&g.orders.施政==='逐案親議')enqueue(g,'施政復核','核閱「'+d.title+'」查驗結果',result,[
    {id:'reviewed-work',title:'收悉查驗結果',detail:'留存原案及查驗結果，不另占用主動時段。'}
  ],g.w.national?facts:[],v.serial)
  if(!pass)enqueue(g,'舊案','「'+d.title+'」的來函',result,[
    {id:'correct',title:'附上原始材料，說明責任',detail:'整理當年的紀錄，組織評價回升。',cost:'精力 8'},
    ...(canCorrectHere(g,v)?[{id:'field',title:'聯繫原班子一起補救',detail:'以現職協調受影響的一方，爭取挽回民意。',forecast:civicTrend('support',q.support,limit(q.support+4))}]:
      !detained(p,t)?[receipt()]:[])
  ],facts,v.serial)
}
export function reviewProjects(g:Game){
  if(!g.w.national){
    for(const v of g.projects)if(!v.result&&v.due===g.w.t)review(g,v,g.w.t)
    return
  }
  for(const task of dueWork(g)){
    if(task.kind!=='施政回查')continue
    const v=g.projects[Number(task.subject)-1]
    if(!v||v.owner!==me(g).id||task.id!==projectKey(v)+'/review'||firstDay(v.due)!==task.day)
      throw Error('回查與原始經手紀錄不符。')
    if(!v.result)review(g,v,g.w.t)
    unschedule(g,task.id)
  }
}
export function scheduleEvents(g:Game){
  const p=me(g),t=g.w.t
  if(g.w.national&&!openWindow(g,'routine'))return
  policyStep(g)
  reviewProjects(g)
  if(!p.supervision&&!isCentral(town(g))&&t>=g.nextWork)newProject(g,t)
  if(!g.start.scenario&&!g.start.route&&!g.start.mirror&&t===g.joined+24){
    p.trust=limit(p.trust+3)
    note(g,'考核','入職滿年。'+(g.start.year===1979?'單位確認留用，轉入正式幹部名冊。':'見習鑑定完成，正式定職。'))
  }
  if(!p.party&&t>=g.partyReview&&t>g.exam&&mayJoin(p,t)){
    enqueue(g,'組織','支部徵詢入黨意願','支部願意安排培養聯絡人。近年的工作和群眾評價將隨材料一併考察。',[
      {id:'join',title:'遞交申請',detail:'由支部安排培養。',cost:'精力 8',next:'滿一年後考察。'},
      {id:'wait',title:'先專心業務',detail:'保留目前身分。',next:'三年後重新考慮。'}
    ])
  }
  if(t===g.exam){
    if(mayJoin(p,t)&&p.trust>=43&&g.documents){
      p.party=true;p.partyFrom=t
      note(g,'組織','培養考察通過，黨內年資自本月起算。')
    }else{g.partyReview=t+48;note(g,'組織','工作紀錄或組織評價不足，兩年後再議。')}
  }
}
export function resolve(g:Game,id:string){
  const p=me(g),t=g.w.t
  if(id.startsWith('joint-'))return resolveDirective(g,id)
  if(id.startsWith('crisis-'))return resolveCrisis(g,id)
  if(id.startsWith('grant-'))return resolveAllocation(g,id)
  if(id.startsWith('mandate-'))return resolvePolicy(g,id)
  if(id.startsWith('work-')){
    const [,n,k]=id.split('-')
    file(g,Number(n),Number(k))
    return
  }
  switch(id){
    case 'join':
      g.exam=t+24;g.energy=limit(g.energy-8)
      note(g,'組織','支部已收件，將於 '+ym(g.exam)+' 進行考察。');break
    case 'wait':g.partyReview=t+72;note(g,'組織','暫緩申請，保留精力投入業務。');break
    case 'file-receipt':
    case 'field':
    case 'correct': {
      const v=g.projects.find(a=>a.serial===g.agenda[0]?.file)
      if(!v||v.owner!==p.id||v.amendment||v.result!=='限期整改')throw Error('舊卷已處理或案號不符。')
      if(id==='field'&&!canCorrectHere(g,v))throw Error('原任業務已交接，須由現任處理。')
      if(g.w.national){
        const key=projectKey(v),answer=key+'/answer',owner=officer(v.owner),place=regionKey(v.place)
        const due=g.book.calendar.find(task=>task.id===answer)
        if(!due||due.personal!==owner||due.subject!==key+'/review'||due.day!==firstDay(t+1)-1)throw Error('本期沒有這項答覆義務。')
        if(id==='correct'&&g.energy<8)throw Error('精力不足，無法補交材料。')
        const text=id==='correct'?'附原始材料說明責任。':id==='field'?'以現職聯繫原班子補救。':'僅簽收來函，按原卷核對。'
        record(g,{id:answer,kind:'舊案答覆',at:t,subject:v.owner,place,actors:[owner,unit(place)],links:[due.subject],
          ...(id==='field'?{office:tenure(g.w,p)}:{}),text},[owner])
        unschedule(g,answer)
      }
      v.amendment={at:t,action:id}
      if(id==='file-receipt'){
        note(g,'舊案','已簽收「'+dossiers[v.id].title+'」來函，未補交材料，按原卷核對。')
        break
      }
      let changeText=''
      if(id==='field'){
        const q=g.locals[v.place]
        changeText=balance(metrics.support,q.support,limit(q.support+4))
        q.support=limit(q.support+4)
        p.merit=limit(p.merit+2)
      }else{
        changeText=balance('精力',g.energy,limit(g.energy-8))
        p.trust=limit(p.trust+2)
        g.energy=limit(g.energy-8)
      }
      note(g,'補件',placeName(v.place,v.from)+'「'+dossiers[v.id].title+'」收到'+(id==='field'?'補救方案':'補充說明')+'。'+changeText+'，原始經手責任仍保留。')
      break
    }
    case 'reviewed-work':note(g,'施政復核',g.agenda[0].title+'，回執已存卷。');break
    case 'ack-result':note(g,'人事','已閱考察意見，保留原職與資歷。');break
    case 'ack':note(g,'交接','交接清單已讀。新公文按本期分工送達，過去簽署的文件仍可追查。');break
    default:throw Error('找不到對應的決定')
  }
}
