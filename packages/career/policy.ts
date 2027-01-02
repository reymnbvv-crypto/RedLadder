import {balance,civicLabels,type Action,type Decision,type Fact,type Option} from './api.ts'
import {type Game,enqueue,note} from './life.ts'
import {committee,conflicts,holder,index,local,parentOf,placeName,provincial,isCentral,regionalEffect,sameAgency,recordResult,reviewOptions,title,type Person,type Seat} from './officials.ts'
import {me,meet,type Civic} from './society.ts'
import {topicOf,story} from './works.ts'
import {mayLead,mayVote} from './officials/model.ts'
import {centralDuties} from './officials/centralService.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {alignment,recordTie} from './network.ts'
import {blocSpeaker} from './blocs.ts'
import {hasMeeting} from './council.ts'
import {officer} from './events.ts'
import {businessExcluded} from './interests.ts'
import {delegated} from './orders.ts'
import {limit,roll,year,ym} from './time.ts'
import topics from '../../data/scenarios/policy.json' with {type:'json'}
import dossiers from '../../data/scenarios/portfolios.json' with {type:'json'}

type Topic=typeof topics[number]
type MandateAction=Extract<Action,{type:'policy'}>
type Vote={id:number;support:boolean;reason:string}
type Status='送議'|'退回'|'執行中'|'達標'|'未達標'
export type Mandate={
  topic:string;seat:number;tenure:number;from:number;due:number;place:number;owner:number
  lead:number;desk:number;fund:number;cost:number;status:Status;progress:number
  collective:boolean;paper:boolean;votes:Vote[];record:Fact[]
  work:{id:number;ticks:number;last?:number}[]
  slots?:number;handover?:boolean;through?:number
  receiver?:number|null;operator?:number|null;shared?:boolean;revised?:boolean;guarantee?:'政策'|'經費'
}
type PersonRow={id:number;name:string;post:string;field:string;specialty:string}
const metricNames:Record<string,string>=civicLabels
const subject=(m:Mandate)=>topics.find(topic=>topic.id===m.topic)!
function policyHolder(g:Game,s:Seat){
  const p=holder(g.w,s,false)
  return p&&!inspectionPost(g,p.id)&&p.supervision?.at!==g.w.t&&(!s.grade||mayLead(p,g.w.t))&&(!s.party||mayVote(p,g.w.t))?p:undefined
}
// 全國局的任期目標和省級年度重點依同一分工。廳局正職並非全省主官。
function portfolio(g:Game,s:Seat,issue:Topic){
  if(g.w.national&&issue.field==='組織'&&!s.party)return false
  const general=g.w.national&&provincial(s.place)?s.grade===8:s.chief
  return general||s.field==='綜合'||issue.field===s.field||issue.field==='綜合'||
    !g.w.national&&s.party&&issue.field==='組織'
}
const sameTerm=(g:Game,m:Mandate)=>m.owner===g.w.player&&me(g).seat===m.seat&&me(g).terms.at(-1)?.from===m.tenure
const current=(g:Game,m:Mandate)=>sameTerm(g,m)&&policyHolder(g,g.w.seats[m.seat])===me(g)&&
  portfolio(g,g.w.seats[m.seat],subject(m))&&!businessExcluded(g,m.owner,m.place,subject(m).field)
const boardLevel=(seat:Seat)=>seat.grade>=(local(seat.place)?3:5)
const active=(g:Game)=>g.mandates?.find(m=>m.status==='執行中'&&current(g,m))
export function agendaField(g:Game){
  const m=active(g)
  return m&&!me(g).assignment?subject(m).field:undefined
}
// 每個實辦時段只記一次。個人調研案另接受實地調研，班子案仍只計主持。
export function workOnPolicy(g:Game,task:'主持工作'|'實地調研'='主持工作'){
  if(me(g).assignment)return
  const m=active(g)
  if(m&&(task==='主持工作'||m.paper&&!m.collective))m.slots=(m.slots??0)+1
}

// 與考察時已核實的個人紀錄取較高者。原單位的主持證明可隨調任攜帶，未結案不算成果。
export function policyEvidence(g:Game,seat:number){
  const office=g.w.seats[seat]
  if(!office)return 0
  let proof=0
  for(const m of g.mandates??[]){
    if(m.status!=='達標'||m.due<=g.w.t-72||m.due>g.w.t)continue
    const fit=subject(m).field===office.field
    proof=Math.max(proof,(m.paper?1:m.collective?3:2)+(fit?1:0)+(m.shared&&office.party?1:0))
  }
  return proof
}
export function scope(seat:Seat|undefined){
  if(!seat)return '離任回顧'
  if(!seat.grade)return '經辦調研'
  if(!boardLevel(seat))return seat.party?'黨務分工':'部門專案'
  if(isCentral(seat.place))return '中央機關分工'
  if(provincial(seat.place)&&seat.grade>=7)return seat.party?seat.chief?'主持省委議事':'省委分管工作':seat.chief?'省政府統籌':'省政府分管工作'
  if(provincial(seat.place))return '省直部務協調'
  if(seat.party)return seat.chief?'主持常委會':'提出黨委議案'
  return seat.chief?'統籌行政方案':'分管工作提案'
}
function jurisdiction(g:Game,seat:Seat|undefined){
  if(!seat)return '可查閱歷任提案和舊案。'
  if(me(g).assignment)return '交流期間可協辦原有案件，暫停行使原職的提案與分工權。'
  if(!seat.grade)return '可選一項調研工作，成果送上級核閱。無分配公帑或指派下屬的權限。'
  if(!boardLevel(seat))return '可選本部門的承辦人，向主管提交兩年工作計畫。只使用核准的部門額度。'
  if(isCentral(seat.place))return '中央部門的協調與地方執行分列，不動用省級財力。'
  if(g.w.national&&provincial(seat.place))return seat.grade<7?'省直部門按業務提出任期計畫，跨地區方案須報省級班子會商。':
    seat.party?'省委按分工提出方向和人選，由省級班子會商，政府及省直承接。財力取捨另案複核。':
    '統籌省直執行，按分工提出年度重點、協調專案與督辦。全省資源由班子議定。'
  if(provincial(seat.place))return '由省直綜合、財政部門正職及黨務代表會商。其餘分管副職可提案、列席說明，無表決權。試點只模擬部務會商，不涉及省委常委席位。'
  if(seat.party)return seat.chief?'主持常委會，協調各方同意任內重點，由政府及業務部門執行。':'向班子提出分工建議，執行經費須經集體討論。'
  return seat.chief?'提出行政方案及承辦人選，經班子討論後組織實施。':'可提交分管業務的預算與承辦人選，列席及表決資格依本期職務。'
}
function board(g:Game,place:number){
  return committee(g.w,place).filter(p=>p.seat!==null&&policyHolder(g,g.w.seats[p.seat])===p&&!conflicts(g.w,me(g).id,p.id))
}
function member(g:Game,p:Person):PersonRow{
  const s=g.w.seats[p.seat!]
  return {id:p.id,name:p.name,post:title(s,g.w.t),field:s.field,specialty:p.field}
}
function mayAssign(g:Game,seat:Seat,desk:Seat){
  if(seat.place!==desk.place||!sameAgency(desk,seat)||!seat.party&&desk.party)return false
  // 省直廳局提交班子會商，仍只可在本部門選派承辦人。
  if(!boardLevel(seat)||g.w.national&&provincial(seat.place)&&seat.grade<7)
    return desk.field===seat.field&&!!seat.party===!!desk.party
  return true
}
function officers(g:Game,seat:Seat){
  const owner=me(g)
  if(!owner.grade)return [member(g,owner)]
  const list:PersonRow[]=[]
  for(const s of index(g.w).byPlace[seat.place]){
    if(!mayAssign(g,seat,s))continue
    const p=policyHolder(g,s)
    if(!p||p.grade>=owner.grade||owner.grade-p.grade>2||conflicts(g.w,p.id,owner.id))continue
    list.push(member(g,p))
  }
  // 機關最基層的科長可能沒有編制內下屬；可親自承辦，但不能越級調人。
  return list.length?list:[member(g,owner)]
}
function preferredLead(leads:PersonRow[],field:string){
  return (leads.find(p=>p.specialty===field&&p.field===field)??leads.find(p=>p.specialty===field)??
    leads.find(p=>p.field===field)??leads[0])?.id
}
function budget(seat:Seat|undefined){
  if(!seat)return []
  if(!seat.grade)return [{id:0,name:'本人調研',cost:0,hint:'不動用地方財力，依報告及回訪核驗。'}]
  const base=boardLevel(seat)?seat.chief?5:4:2
  return [
    {id:0,name:'小規模試辦',cost:base,hint:'保留地方財力，進度較依賴承辦經驗。'},
    {id:1,name:'分區推行',cost:base*2,hint:boardLevel(seat)?'人手較足，跨區仍需協調。':'按期撥足經費，降低缺人帶來的延誤。'},
    ...(boardLevel(seat)?[{id:2,name:'全面推行',cost:base*4,hint:'達標效益最高，跨區協調較易延誤。地方財力不足或交接時尤其吃力。'}]:[])
  ]
}
function proposals(g:Game,seat:Seat){
  const list=topics.filter(a=>a.from<=year(g.w.t)&&a.to>=year(g.w.t)&&!businessExcluded(g,me(g).id,seat.place,a.field))
  const chosen=list.filter(a=>portfolio(g,seat,a))
  return chosen.sort((a,b)=>Number(b.field===seat.field)-Number(a.field===seat.field))
}
function eligibility(g:Game,seat:Seat|undefined,members:Person[],minimum:number,waiting:boolean){
  if(g.ended||!seat)return '目前沒有在任職務。'
  if(me(g).supervision?.at===g.w.t||inspectionPost(g,me(g).id))return '現任紀檢監察職務，原行政席位不再授予施政權。'
  if(me(g).assignment)return '回任後可再提案。'
  if(isCentral(seat.place))return '中央職務改由機關提出調研或會辦。過往地方卷宗仍可回查。'
  if(seat.party&&!mayVote(me(g),g.w.t))return '黨內職權受限，不能以原職提案或主持議事。'
  if(policyHolder(g,seat)!==me(g))return '目前無此席位的正式職權。'
  if(g.w.businessPlans&&!proposals(g,seat).length)return '已調整分工，本地施政提議交由其他同事。'
  const last=g.mandates?.findLast(m=>sameTerm(g,m))
  if(last&&last.status!=='退回')return '本任已有一項重點。'
  if(last&&g.w.t<last.from+12)return '退回後可於 '+ym(last.from+12)+' 重新提案。'
  if(waiting||g.w.offer||g.agenda.length||reviewOptions(g.w).length||hasMeeting(g.w))return '先處理辦公桌上的待辦。'
  if(g.visits.length>=3)return '本半月時段已滿，仍可查閱卷宗。'
  if(boardLevel(seat)&&members.length<3)return '扣除空缺與迴避，至少需三人到會。'
  if(g.locals[seat.place].budget<minimum)return '本期地方財力不敷最低支出。'
  if(g.energy<6)return '提案需 6 點精力。'
  return ''
}
export function policyView(g:Game,waiting=false){
  const {w}=g,p=me(g),seat=p.seat===null?undefined:w.seats[p.seat]
  // 專業分工與行政編制分開。初任即有職務，承辦資格和個案授權仍須分別核對。
  const post=inspectionPost(g,p.id)
  const inspection=!!seat&&(!!post||p.supervision?.at===w.t||seat.agency==='discipline'||seat.agency==='supervision')
  const course=g.inspectionCareer?.profiles[p.id]?.course
  const assigned=seat&&policyHolder(g,seat)===p
  const collective=!!seat&&boardLevel(seat)
  const members=seat&&collective&&!p.assignment&&assigned?board(g,seat.place):[]
  // 財政另交他人者，仍可就無迴避的一般業務提出不動支的調研與回訪。
  const funds=seat&&seat.grade&&businessExcluded(g,p.id,seat.place,'財政')?
    [{id:0,name:'日常回訪',cost:0,hint:'財政分工已移交，僅用現有人力，不得追加或預留經費。'}]:budget(seat)
  const central=seat?'':centralDuties(w,p)
  const blocked=central?'中央專職依現任職權辦理，原地方施政卷宗僅供查閱。':eligibility(g,seat,members,funds[0]?.cost??0,waiting)
  const leads=seat&&!blocked?officers(g,seat):[]
  const history=(g.mandates??[]).toReversed().map(m=>{
    const issue=subject(m)
    return {from:m.from,due:m.due,leadId:m.lead,guarantee:m.guarantee,collective:m.collective,paper:m.paper,slots:m.slots??0,
      name:issue.name,goal:issue.goal,status:m.status,progress:m.progress,record:m.record,
      post:title(w.seats[m.seat],m.from),place:placeName(m.place,m.from),period:ym(m.from)+' – '+ym(m.due),
      current:current(g,m),lead:g.w.people[m.lead].name,cost:m.cost,
      evidence:m.status==='達標'&&m.due>w.t-72&&m.due<=w.t}
  })
  const cases=g.projects.toReversed().map(v=>({
    name:dossiers[v.id].title,date:ym(v.from),place:placeName(v.place,v.from),
    action:dossiers[v.id].plans[v.method].title,result:(v.result??ym(v.due)+' 回查')+
      (v.amendment?' · '+ym(v.amendment.at)+(v.amendment.action==='field'?' 補救':v.amendment.action==='file-receipt'?' 簽收':' 說明'):'')
  }))
  const role=central?central:inspection?post?.title??'紀檢監察分工待核':
    seat&&!assigned?p.assignment?'交流協辦':'本期職權受限':scope(seat)
  const advice=central?blocked:inspection?post?.qualified?'分工已生效，辦案須另有逐案授權。':
    post?.kind==='籌備'?'目前只辦理籌備與收轉。':
    course?'職前訓練至 '+ym(course.until)+'，期滿核驗後才可接受委派。':
    '請先核對專業訓練及分工資格，取得委派後才能辦案。':
    seat&&!p.assignment&&!assigned?blocked:jurisdiction(g,seat)
  return {
    role,advice,inspection,blocked,collective,funds,history,cases,
    budget:g.locals[seat?.place??p.home].budget,
    filing:blocked?'':'時段 −1 · '+balance('精力',g.energy,g.energy-6),
    members:members.map(person=>member(g,person)),
    leads,
    topics:seat&&!blocked?proposals(g,seat).map(a=>({...a,metric:metricNames[a.metric],recommended:preferredLead(leads,a.field)})):[]
  }
}
export type PolicyView=ReturnType<typeof policyView>

function append(g:Game,m:Mandate,kind:string,text:string,person?:number){
  m.record.push({label:ym(g.w.t)+' '+kind,value:text})
  note(g,kind,'「'+subject(m).name+'」'+text,person)
}
function concerns(person:Person,issue:Topic,available:number,cost:number){
  if(person.goal==='安穩任滿'||available-cost<15)return '要求保留應急經費'
  if(person.goal==='培養後進')return '希望讓承辦幹部具名負責'
  if(person.goal==='爭取主政')return '關心能否擴大成果'
  if(person.field===issue.field)return '關注本職工作進度'
  return '要求明列驗收標準'
}
export function proposePolicy(g:Game,a:MandateAction,waiting=false){
  const view=policyView(g,waiting)
  if(view.blocked)throw Error(view.blocked)
  const issue=view.topics.find(s=>s.id===a.topic)
  const lead=view.leads.find(p=>p.id===a.lead)
  const plan=view.funds.find(f=>f.id===a.fund)
  if(!issue||!lead||!plan||plan.cost>view.budget)throw Error('請核對本期分工、人選與地方財力。')
  const p=me(g),seat=g.w.seats[p.seat!],t=g.w.t
  const m:Mandate={topic:a.topic,seat:seat.id,tenure:p.terms.at(-1)!.from,place:seat.place,owner:p.id,from:t,
    lead:lead.id,desk:g.w.people[lead.id].seat!,fund:plan.id,cost:plan.cost,status:'送議',progress:0,
    paper:plan.cost===0,collective:view.collective,votes:[],record:[],work:[],due:t+(view.collective?72:48)}
  const id=(g.mandates??=[]).push(m)-1
  const body=issue.goal+'。'+issue.risk+'。'
  const facts:Fact[]=[
    {key:'deadline',label:'目標複驗',value:ym(m.due)},
    {key:'lead',section:'position',label:'承辦',value:lead.name+' · '+lead.post},
    {key:'budget',label:civicLabels.budget,value:view.budget+' 點'},
    {key:'proposal',label:'提案已用',value:view.filing+'。答覆不另占時段。'},
    {key:'effect',label:'驗收預期',value:'達標後 '+issue.metric+' ↑ · 未達標 '+issue.metric+' ↓'+
      (issue.metric===civicLabels.support?'':'、民意支持 ↓')}
  ]
  const options:Option[]=[
    {id:'mandate-vote-'+id,title:m.collective?'按原案表決':'按原案送核',
      detail:m.collective?'至少 3 人到會，且到會人員過半同意才通過。':'由主管核閱，通過後登記為本任工作重點。',next:'若退回，半年後可再提案。'}
  ]
  if(m.collective){
    const boardMembers=board(g,m.place).filter(a=>a.id!==m.owner)
    const remarks=new Map<string,string[]>()
    for(const other of boardMembers){
      const concern=concerns(other,issue,view.budget,m.cost)
      const names=remarks.get(concern)??[]
      names.push(other.name)
      remarks.set(concern,names)
    }
    for(const [concern,names] of [...remarks].sort((a,b)=>b[1].length-a[1].length))
      facts.push({key:'stance',section:'position',label:'會前意見',value:concern+'（'+names.join('、')+'）'})
    if(m.fund)options.push({id:'mandate-trim-'+id,title:'縮小規模再表決',detail:'較易取得謹慎成員支持，驗收目標不變。'})
    if(seat.chief){
      if(seat.party)options.push({id:'mandate-chair-'+id,title:'以書記身分作出驗收承諾',detail:'親自為成效負責，爭取觀望成員支持。',risk:'未達標時組織評價另扣 6 點。'})
      else if(!m.paper)options.push({id:'mandate-reserve-'+id,title:'增列應急經費後表決',detail:'額外預留應急經費，減少執行風險。',
        next:'款內預留 3 點，達標後返還，未達標用於善後。'})
    }
  }
  options.push({id:'mandate-share-'+id,title:m.lead===p.id?'主動承諾入戶回訪':'讓承辦人具名匯報',
    detail:m.lead===p.id?'補訪後留下原始資料供核驗。':'向承辦人交底，由他分享成果，也一同承擔失敗責任。'})
  // 提案和送議後的答覆合計占一次。日後實際主持另依半月日程核算。
  g.visits.push(-1)
  g.energy-=6
  enqueue(g,m.collective?'班子議事':'任內分工',issue.name+' · '+view.role,body,options,facts)
  append(g,m,'提案',scope(seat)+'，擬由'+lead.name+'承辦。已用 '+view.filing+'。')
}
function ballot(g:Game,m:Mandate,voter:Person):Vote{
  const id=voter.id
  if(id===m.owner)return {id,support:true,reason:'本人提案'}
  const issue=subject(m),q=g.locals[m.place]
  const left=q.budget-m.cost
  const need=q[issue.metric as keyof Civic]
  // 與會者依能力分工、地方缺口、政治意向及既有往來作決定；各人對風險的態度在送議時固定。
  const caution=voter.goal==='安穩任滿'
  const motivation=(caution?3-m.fund*4:voter.goal==='爭取主政'?m.fund*3-2:
    voter.goal==='培養後進'&&m.shared?7:voter.field===issue.field?4:0)
  const assurance=m.guarantee==='政策'?3:m.guarantee==='經費'?(caution?6:2):0
  const score=(need<45?5:need>78?-3:0)+(left<10?-11:left<25?-3:0)+motivation+
    alignment(g,id)+2*blocSpeaker(g,id,m.owner)+assurance+(m.shared?2:0)+(m.revised?2:0)+(g.w.people[m.lead].field===issue.field?2:0)
  const support=score+roll(g.w.seed,id,m.from,702,19)>=8
  return {id,support,reason:concerns(voter,issue,q.budget,m.cost)}
}
function funding(g:Game,m:Mandate,method:string){
  if(m.paper&&method==='reserve')return
  return method==='trim'?budget(g.w.seats[m.seat])[m.fund-1]?.cost:m.cost+(method==='reserve'?3:0)
}
function supervisor(g:Game,m:Mandate){
  const {w}=g,origin=w.seats[m.seat],{byPlace}=index(w)
  // 日常請益可找代管人，簽核則逐級找本線實職主管或統籌該地的班子成員。
  for(let place=m.place;;place=parentOf(place)){
    let manager:Person|undefined,best=Infinity
    for(const office of byPlace[place]){
      const rank=office.grade*2+Number(office.field!==origin.field)
      if(office.grade<=origin.grade||rank>=best||
        !!office.party!==!!origin.party||!sameAgency(office,origin))continue
      if(office.field!==origin.field&&
        !(office.field==='綜合'&&(provincial(place)?office.grade>=7:boardLevel(office))))continue
      const person=policyHolder(g,office)
      if(person&&!conflicts(w,m.owner,person.id)&&!conflicts(w,m.lead,person.id)){
        manager=person
        best=rank
      }
    }
    if(manager||provincial(place))return manager
  }
}
function mandateBlock(g:Game,m:Mandate,method:string){
  const {w}=g,p=me(g)
  if(!current(g,m)||p.assignment||p.id!==m.owner||m.cost>0&&businessExcluded(g,p.id,m.place,'財政')||holder(w,w.seats[m.seat],false)!==p)return '提案職權已變。'
  const desk=w.seats[m.desk]
  const person=mayAssign(g,w.seats[m.seat],desk)?policyHolder(g,desk):undefined
  if(['field','staff','hold'].includes(method)){
    if(m.status!=='執行中')return '本案已結束。'
    if(method==='field'&&g.energy<8)return '精力不足，督辦需 8 點。'
    if(method==='staff'&&(!person||person===p||person.id!==(m.operator??m.lead)||conflicts(w,m.owner,person.id)))return '請核對現任承辦人。'
    return
  }
  if(m.status!=='送議'||person?.id!==m.lead||conflicts(w,m.owner,m.lead))return '原承辦人或案件已變動。'
  if(!m.collective&&!supervisor(g,m))return '目前無合資格主管核閱。'
  if(m.collective&&board(g,m.place).length<3)return '扣除空缺與迴避，至少需三人到會。'
  if(method==='share'&&g.energy<4)return '精力不足，需另付 4 點。'
  const cost=funding(g,m,method)
  if(cost===undefined||g.locals[m.place].budget<cost)return '地方財力不足。'
}
export function policyDecision(g:Game,entry:Decision):Decision{
  const id=entry.options[0]?.id
  if(!id?.startsWith('mandate-'))return entry
  const n=id.split('-')[2],m=g.mandates?.[Number(n)]
  const options:Option[]=entry.options.map(o=>{
    if(!m)return {...o,disabled:'查無原提案。'}
    const method=o.id.split('-')[1],disabled=mandateBlock(g,m,method)
    const terms:string[]=[]
    if(method==='share'||method==='field'){
      const energy=method==='share'?4:8
      terms.push((g.energy<energy?'需精力 '+energy+' 點':balance('精力',g.energy,g.energy-energy))+
        (method==='share'?'（退回仍計）':''))
    }
    if(m.status==='送議'){
      const price=funding(g,m,method),available=g.locals[m.place].budget
      if(price)terms.push('通過後 '+(available>=price?balance(civicLabels.budget,available,available-price):'需地方財力 '+price+' 點'))
    }
    const forecast=method==='field'||method==='staff'?'進度 ↑':undefined
    return {...o,disabled,...(terms.length?{cost:terms.join(' · ')}:{}),...(forecast?{forecast}:{})}
  })
  if(options.every(o=>o.disabled))options.push({id:'mandate-return-'+n,title:'退回重核',detail:'交回單位核對分工及地方財力，不動用經費。'})
  const facts=m?entry.facts.map(f=>f.key==='budget'?{...f,value:g.locals[m.place].budget+' 點'}:f):entry.facts
  return {...entry,options,facts}
}
function approve(g:Game,m:Mandate,method:string){
  const {w}=g,p=me(g),q=g.locals[m.place]
  const manager=m.collective?undefined:supervisor(g,m)
  if(!m.collective&&!manager)throw Error('目前無合資格主管核閱。')
  const cost=funding(g,m,method)!
  m.shared=method==='share'
  m.cost=cost
  if(method==='trim'){m.revised=true;m.fund--}
  else if(method==='chair')m.guarantee='政策'
  else if(method==='reserve')m.guarantee='經費'
  const energy=m.shared?'另用 '+balance('精力',g.energy,g.energy-4)+'。':''
  if(m.shared)g.energy-=4
  if(m.collective){
    m.votes=board(g,m.place).map(person=>ballot(g,m,person))
    const yes=m.votes.filter(a=>a.support).length
    const pass=m.votes.length>=3&&yes*2>m.votes.length
    m.record.push({label:'會議發言',value:m.votes.map(v=>w.people[v.id].name+'（'+(v.support?'同意':'保留')+'，'+v.reason+'）').join('、')})
    // 會上公開表態可作具名消息。一次投票本身不表示願意提攜或結盟。
    const concern=m.votes.find(v=>!v.support&&v.id!==m.lead)
    if(concern)recordTie(g,concern.id,'消息','在「'+subject(m).name+'」會上保留意見，'+concern.reason+'。')
    append(g,m,'會商',m.votes.length+' 人到會，'+yes+' 人同意，'+(pass?'通過。':'退回，未動用地方財力，半年後可重新提案。')+energy)
    if(!pass){m.status='退回';return}
  }else if(manager){
    const accepted=m.paper||q.budget-cost>=10||m.shared||manager.goal==='培養後進'
    append(g,m,'核閱',manager.name+(accepted?'同意工作安排。':'要求優先保留日常開支，未動用地方財力，半年後可再提案。')+energy,manager.id)
    if(!accepted){m.status='退回';return}
  }
  m.status='執行中'
  q.budget-=cost
  m.progress=m.shared?6:0
  if(m.lead!==p.id){
    const a=w.people[m.lead]
    meet(g,a.id,'受託承辦「'+subject(m).name+'」',m.shared?5:2)
    p.links.push([w.t,'指導',a.id]);a.links.push([w.t,'受教',p.id])
    recordTie(g,a.id,m.shared?'提攜':'合作',(m.shared?'具名主持':'負責執行')+'「'+subject(m).name+'」')
  }
  const conditions=m.revised?'縮小規模，':m.guarantee==='政策'?'書記具名承諾，':m.guarantee==='經費'?'含 3 點應急預留，':''
  append(g,m,'立項',conditions+(cost?balance(civicLabels.budget,q.budget+cost,q.budget):'未動用地方財力')+'，由'+w.people[m.lead].name+(m.shared&&!m.paper?'具名匯報':'承辦')+'，'+ym(m.due)+' 驗收。',m.lead)
}
export function resolvePolicy(g:Game,id:string){
  const entry=g.agenda[0]
  if(!entry||!policyDecision(g,entry).options.some(item=>item.id===id&&!item.disabled))throw Error('目前無權變更此項提案。')
  const [,method,n]=id.split('-'),m=g.mandates?.[Number(n)]
  if(method==='return'){
    if(m?.status==='送議'){
      const reason=mandateBlock(g,m,'vote')
      m.status='退回'
      append(g,m,'退回',(reason??'分工已變。')+'退回單位重核，未動用地方財力。')
    }else note(g,'退回','分工或可用財力已變，退回單位重核。')
    return
  }
  if(!m)throw Error('查無原提案。')
  if(['vote','trim','share','chair','reserve'].includes(method))return approve(g,m,method)
  if(method==='field'){
    g.energy-=8
    const before=m.progress,gain=m.progress<50?8:4
    m.progress=limit(m.progress+gain)
    append(g,m,'督辦','親自核對責任分工，'+balance('精力',g.energy+8,g.energy)+'，進度 '+before+'% → '+m.progress+'%。下一輪按原範圍查驗。')
  }else if(method==='staff'){
    const before=m.progress,person=policyHolder(g,g.w.seats[m.desk])
    if(person&&person.id!==m.owner&&!conflicts(g.w,m.owner,person.id)){
      m.shared=true
      m.progress=limit(m.progress+(person.field===subject(m).field?6:3))
      meet(g,person.id,'接手匯報「'+subject(m).name+'」',4)
      recordTie(g,person.id,'提攜','中期改由'+person.name+'具名匯報')
    }
    append(g,m,'分工','承辦單位負責後續匯報，依實際接手人登記成果。進度 '+before+'% → '+m.progress+'%。',person?.id)
  }else{
    followPlan(g,m)
  }
}
function followPlan(g:Game,m:Mandate){
  append(g,m,'督辦','維持原定計畫，保存精力處理其他任務。')
}

// 回到原席和接任前職是不同事件。未正式到任者不代替原任作政策決定。
function transfer(g:Game,m:Mandate){
  const {w}=g,seat=w.seats[m.seat]
  const onDuty=policyHolder(g,seat)
  const next=onDuty&&portfolio(g,seat,subject(m))&&!businessExcluded(g,onDuty.id,m.place,subject(m).field)?onDuty:undefined
  if(current(g,m)){
    if(m.receiver!==undefined){
      delete m.receiver
      append(g,m,'復職','已核實原任期與分工，由原提案人恢復督辦。',m.owner)
    }
  }else if(m.receiver!==(next?.id??null)){
    m.handover=true
    m.receiver=next?.id??null
    if(!next)append(g,m,'交接','原席待補，保留原卷和已動支的經費。')
    else{
      const slow=next.goal==='安穩任滿'&&g.locals[m.place].budget<30
      const press=next.goal==='爭取主政'||next.field===subject(m).field
      m.progress=limit(m.progress+(slow?-6:press?4:0))
      append(g,m,'接續',next.name+'接任'+title(seat,w.t)+'，'+(slow?'因財力吃緊而放慢推行。':press?'列作接任後的優先工作。':'按原計畫續辦。')+'原提案人責任保留。',next.id)
    }
  }
  const desk=w.seats[m.desk],person=mayAssign(g,seat,desk)?policyHolder(g,desk):undefined
  const operator=person&&!conflicts(w,m.owner,person.id)&&!businessExcluded(g,person.id,m.place,subject(m).field)?person:undefined
  if((m.operator===undefined?m.lead:m.operator)!==(operator?.id??null)){
    m.handover=true
    m.operator=operator?.id??null
    append(g,m,'分工',operator?'由'+operator.name+'接手，按後續分工核驗。':'原承辦人離任或須迴避，暫交單位保管。',operator?.id)
  }
  return operator
}
function finish(g:Game,m:Mandate){
  const issue=subject(m),pass=m.progress>=100,metric=issue.metric as keyof Civic
  const local=g.locals[m.place],p=me(g)
  const effect=pass?(m.paper?2:4+m.fund*3):-3
  if(m.guarantee==='經費'){
    const held=local.budget
    if(pass)local.budget=limit(local.budget+3)
    append(g,m,'結算',pass?'退回應急預留款 3 點，'+balance(civicLabels.budget,held,local.budget)+'。':'支用 3 點應急預留款辦理善後。')
  }
  if(!pass&&m.guarantee==='政策'){
    p.trust=limit(p.trust-6)
    append(g,m,'履約','未達到當年書記具名承諾，另扣組織評價六點。')
  }
  const before=local[metric],support=local.support
  local[metric]=limit(before+effect)
  if(!pass&&metric!=='support')local.support=limit(local.support-2)
  m.status=pass?'達標':'未達標'
  // 原提案人的責任隨人，地方業績留在當年的地區。承辦人具名後才列入主持成果。
  const dimension=issue.id==='cadres'?'培養幹部':issue.id==='views'?'穩定':issue.id==='audit'?'廉政履職':
    ['township','market','investment'].includes(issue.id)?'改革':m.collective&&m.shared?'組織協調':undefined
  recordResult(p,g.w.t,issue.field,pass,!m.paper,g.w.national?dimension:undefined,m.from)
  p.merit=limit(p.merit+(pass?(m.shared&&m.lead!==m.owner?4:6):-5))
  p.trust=limit(p.trust+(pass?3:-4))
  // 剛接手的人不獨占三年政績。按實際承辦時間保留貢獻，至少參與半年才列入考察。
  const worked=m.work.filter(row=>row.ticks>=12)
  const longest=Math.max(0,...worked.map(row=>row.ticks))
  for(const row of worked){
    const person=g.w.people[row.id],named=!!m.shared&&row.ticks===longest
    if(person.seat!==null){
      recordResult(person,g.w.t,issue.field,pass,named,g.w.national?dimension:undefined,row.last??m.from)
      person.merit=limit(person.merit+(pass?(named?6:2):named?-4:-1))
    }
    if(person.id===m.lead)recordTie(g,person.id,pass?'合作':'分歧','「'+issue.name+'」'+m.status)
  }
  if(m.work.length)m.record.push({label:'承辦期間',value:m.work.map(row=>g.w.people[row.id].name+' '+row.ticks/2+' 個月').join('、')})
  const actual=balance(metricNames[metric],before,local[metric])+
    (metric!=='support'&&local.support!==support?'、'+balance(civicLabels.support,support,local.support):'')
  append(g,m,'驗收',placeName(m.place,g.w.t)+'完成度 '+m.progress+'%，'+m.status+'。'+actual+'，結果列入原提案人的考察材料。',m.receiver??undefined)
}
export function policyStep(g:Game){
  const {w}=g,p=me(g)
  for(const [i,m] of (g.mandates??[]).entries()){
    if(m.status!=='執行中'||w.national&&(m.through??m.from)>=w.t)continue
    if(w.national)m.through=w.t
    const operator=transfer(g,m),elapsed=w.t-m.from
    if(elapsed>0&&operator&&operator.id!==m.owner){
      const row=m.work.find(r=>r.id===operator.id)
      if(row){row.ticks++;row.last=w.t}
      else m.work.push({id:operator.id,ticks:1,last:w.t})
    }
    if(!elapsed||elapsed%12)continue
    const issue=subject(m),q=g.locals[m.place]
    const here=current(g,m)&&!p.assignment
    const fit=operator?.field===issue.field
    const experience=operator?Math.round((operator.skill-60)/12)+(fit?2:0):-5
    const support=(m.collective&&m.votes.every(v=>v.support)?1:0)+(m.guarantee==='經費'?1:0)
    const slots=m.slots??0
    const priorities=slots>=12?2:slots>=6?1:0
    const link=g.projects.find(v=>v.due>w.t-12&&v.due<=w.t&&v.place===m.place&&v.result&&dossiers[v.id].field===issue.field)
    const works=g.works.filter(v=>v.place===m.place&&v.done!==undefined&&v.done>w.t-12&&v.done<=w.t&&topicOf(v).field===issue.field)
    const follow=works.reduce((n,v)=>n+(v.pass?3:-3),0)
    const effort=roll(w.seed,m.seat,w.t,714,11)-5
    // 班子案增加人手仍有跨區協調成本，交接與財力不足會放大風險。抽取只決定當期有無延誤。
    const risk=8+m.fund*10+(!fit?10:0)+(m.handover?16:0)+(q.budget<20?14:0)-
      (m.shared?8:0)-(m.guarantee==='經費'?12:0)
    const delay=m.collective&&roll(w.seed,m.seat,w.t,715,100)<risk
    const capacity=m.collective?12+Math.min(m.fund,1):22+m.fund*2
    const terrain=w.national?regionalEffect(m.place,w.t,issue.field):0
    const pace=terrain+capacity+follow+experience+support+priorities+effort+(link?link.result==='達標'?3:-3:0)-
      (q.budget<10?3:0)-(m.receiver===null?3:0)-(delay?4:0)
    m.progress=limit(m.progress+Math.max(0,pace))
    const progress='完成 '+m.progress+'%。'+(terrain?'本地產業、交通與財力條件使本期進度'+(terrain>0?'加快':'放緩')+'。':'')+(!operator?'承辦人待補。':fit?'承辦人有對口經驗。':'承辦單位跨業務協作。')+
      (m.paper&&!m.collective?'本期主持與調研共 ':'本期主持 ')+slots+' 個時段。'+(m.handover?'本期有人事交接。':'')+
      (q.budget<20?'地方財力吃緊。':'')+(delay?'協調延誤，少完成四個百分點。':'')+
      (link?'對口公文'+link.result+'，影響本期進度。':'')+
      works.map(v=>'「'+story(v).name+'」'+(v.pass?'驗收通過，進度加三。':'驗收未過，進度減三。')).join('')
    m.record.push({label:ym(w.t)+' 進度',value:progress})
    const routine=!delay&&!m.handover&&q.budget>=20&&m.progress>=50&&
      (!link||link.result==='達標')&&works.every(v=>v.pass)
    m.slots=0;m.handover=false
    if(w.t>=m.due){finish(g,m);continue}
    if(here&&elapsed===36&&m.collective&&m.progress<100){
      const delegate=operator&&operator.id!==p.id
      // 只接受原具名承辦人的例行匯報，原案、預算和責任都不變。改派、落後或出現警訊仍送本人。
      if(g.orders.施政==='委託日常'&&routine&&m.shared&&operator&&operator.id===m.lead&&!operator.supervision&&
        !mandateBlock(g,m,'staff')){
        followPlan(g,m)
        delegated(g,'施政','mandate-'+i+'-'+w.t,officer(operator.id),operator.name+'按原分工匯報「'+issue.name+
          '」半程進度 '+m.progress+'%，依原案續辦。')
        continue
      }
      enqueue(g,'任中評議',issue.name+' · 半程核對',progress+issue.risk+'。',[
        {id:'mandate-field-'+i,title:'親自督辦',detail:'帶隊核對進度。'+(m.progress<50?'落後過半目標，可集中補救。':'目前進度已過半，能追回的工期有限。')},
        ...(delegate?[{id:'mandate-staff-'+i,title:'交給'+operator.name+'匯報',detail:'培養接手人選，對口經驗有助趕上進度，結案時由雙方分享成果。'}]:[]),
        {id:'mandate-hold-'+i,title:'按原計畫續辦',detail:'保留原分工，把時間留給手頭其他工作。'}
      ],[{key:'deadline',label:'驗收期限',value:ym(m.due)},{key:'goal',label:'驗收項目',value:issue.goal}])
    }
  }
}
