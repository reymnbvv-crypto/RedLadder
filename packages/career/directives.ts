import data from '../../data/scenarios/directions.json' with {type:'json'}
import {civicLabels,effort,type Decision,type Fact,type Option} from './api.ts'
import {inform,known,officer,record,tenure,unit,type Tenure} from './events.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {businessExcluded} from './interests.ts'
import {type Game,enqueue,note} from './life.ts'
import {recordTie} from './network.ts'
import {agencyName,dutySeat,holder,index,isCentral,local,parentOf,placeName,province,provincial,
  recordResult,regionActive,regionId,regionKey,regionalEffect,regions,title,type Person,type Seat} from './officials.ts'
import {mayLead,mayServe,mayVote} from './officials/model.ts'
import {me,meet,town,type Civic} from './society.ts'
import {year,ym,limit,roll} from './time.ts'

type Program=typeof data.programs[number]
type Stage='部門調研'|'試點會商'|'部門會簽'|'分歧上報'|'地方承接'|'請示核覆'|'執行'|'成效回報'|'歸檔'
type Request='fund'|'delay'|'suggest'
type Method='active'|'routine'|'adapt'
type LocalTask={level:'省直協調'|'地市組織'|'基層執行';at:number;seat?:number;place:number;by?:number;method?:Method
  before?:number;after?:number;source?:string;score?:number}
type Options={agency:string;place:number;key:string;option:Option;advisory?:string}
export type Coordination={central:boolean;agency:string;role:string;advice:string;options:Option[];history:Fact[];brief:Fact[]}
export type Directive={
  id:number;program:string;place:number;origin:Tenure;owner:number;from:number;revision:number
  stage:Stage;next:number;advisory?:string;quality:number;round:number;signed?:number;coSigned?:number
  signedAt?:number;coSignedAt?:number;localAt?:number
  local?:number;method?:Method;petition?:Request;reply?:string;delay?:number;transfers?:{at:number;amount:number}[];expanded?:boolean
  outcome?:number;conclusion?:string;pending?:Tenure;last?:number
  tasks?:LocalTask[];task?:number
  evidence:string[];changes:{place:number;before:number;after:number;at:number}[]
}
const program=(d:Directive)=>data.programs.find(a=>a.agency===d.program)!
const central=regionId('central')
const location=(g:Game,i:number)=>placeName(i,g.w.t)
const field=(d:Directive)=>program(d).field
const agency=(g:Game,k:string)=>agencyName(k,g.w.t)??'原機關'
const metric=(d:Directive)=>program(d).metric as keyof Civic
const active=(g:Game,p:Person,s:Seat)=>holder(g.w,s,false)===p&&mayServe(p,g.w.t)&&(!s.party||mayVote(p,g.w.t))&&
  !p.assignment&&p.supervision?.at!==g.w.t&&(!s.grade||mayLead(p,g.w.t))&&!inspectionPost(g,p.id)&&!['discipline','supervision'].includes(s.agency??'')
function inOffice(g:Game,s:Seat,q:Program,fiscal=false){
  const p=holder(g.w,s,false)
  if(p&&active(g,p,s)&&!businessExcluded(g,p.id,s.place,q.field)&&
    (!fiscal||!businessExcluded(g,p.id,s.place,'財政')))return p
}
function bureau(g:Game,k:string,q:Program){
  const {w}=g
  if(!agencyName(k,w.t))return
  // 代管者、司局工作人員、掛職者不因身在中央取得部委簽批權。
  const seats=index(w).byPlace[central].filter(s=>s.agency===k&&s.grade>=7).sort((a,b)=>b.grade-a.grade)
  for(const s of seats){
    const p=inOffice(g,s,q,true)
    if(p)return p
  }
}
function provincialDesk(g:Game,d:Directive){
  const q=program(d),party=['organization','publicity','secretariat'].includes(d.program)
  return index(g.w).byPlace[d.place].filter(s=>s.grade>=5&&s.grade<=6&&!!s.party===party&&
    (s.field===q.field||s.field==='綜合'||party&&s.field==='組織')).sort((a,b)=>
      Number(b.field===q.field)-Number(a.field===q.field)||b.grade-a.grade)
}
function localLead(g:Game,d:Directive,at=d.place){
  const threshold=provincial(at)?7:local(at)?3:5
  const party=['organization','publicity','secretariat'].includes(d.program)
  const rows=index(g.w).byPlace[at].filter(x=>x.grade>=threshold&&!!x.party===party&&
    (x.chief||x.field===field(d)||x.field==='綜合')).sort((a,b)=>b.grade-a.grade)
  for(const s of rows){
    const p=inOffice(g,s,program(d),true)
    if(p)return p
  }
}
function origin(g:Game,d:Directive){
  const p=g.w.people[d.owner],s=p?.seat==null?undefined:g.w.seats[p.seat]
  if(!s||s.key!==d.origin.seat||p.terms.at(-1)?.from!==d.origin.from)return
  return inOffice(g,s,program(d),true)
}
function quota(g:Game){
  return Math.max(0,data.annual-(g.directives??[]).reduce((n,d)=>n+(d.transfers??[]).reduce((sum,m)=>sum+(year(m.at)===year(g.w.t)?m.amount:0),0),0))
}
function source(g:Game,d:Directive){
  if(d.task!==undefined)return operator(g,d,d.tasks![d.task])
  const q=program(d)
  if(d.stage==='部門調研')return origin(g,d)
  if(d.stage==='部門會簽')return bureau(g,q.joint,q)
  if(d.stage==='地方承接'||d.stage==='執行')return localLead(g,d)
  return bureau(g,q.agency,q)
}
function stage(g:Game,d:Directive,next:Stage,wait=1){
  d.revision++
  d.stage=next
  d.next=g.w.t+wait
  delete d.pending
}
function archive(g:Game,d:Directive,conclusion:string){
  d.conclusion=conclusion
  stage(g,d,'歸檔')
}
function paper(g:Game,d:Directive,kind:string,text:string,by?:Person,others:(Person|undefined)[]=[],place=d.place){
  const id='joint-'+d.id+'-'+d.evidence.length
  const participants=[...new Set([by,...others].filter((p):p is Person=>!!p&&!p.death).map(p=>p.id))]
  const actors=participants.map(officer)
  const preceding=d.evidence.at(-1)
  record(g,{id,at:g.w.t,kind,text,actors:[...actors,unit(d.program),unit(regionKey(place))],
    office:by&&tenure(g.w,by),place:regionKey(place),subject:by?.id,links:preceding?[preceding]:[]},actors)
  d.evidence.push(id)
  if(participants.includes(g.w.player!))note(g,kind,text,by?.id)
}
// 同一地方的再申請沿用本局八項指標。只能選當時已設機關與已生效的地區。
function needs(g:Game,q:Program){
  const metric=q.metric as keyof Civic
  const provinces=regions.filter(r=>r.level==='province'&&!isCentral(r.id)&&regionActive(r.id,g.w.t))
  return provinces.sort((a,b)=>g.locals[a.id][metric]-g.locals[b.id][metric]||a.id-b.id).slice(0,3)
}
function choices(g:Game,blocked=false):Options[]{
  const {w}=g,p=me(g),s=p.seat===null?undefined:w.seats[p.seat]
  if(!w.national||g.ended||!s||!active(g,p,s))return []
  const dept=s.agency&&data.consult.find(v=>v.agency===s.agency)
  const head=dept?dept.host:s.agency
  const open=(g.directives??[]).findLast(a=>a.owner===p.id)
  const limitAt=(open?.from??-Infinity)+(head?24:48)
  const until=limitAt>w.t?ym(limitAt)+' 起可再提。':''
  const reason=blocked?'請先處理來文。':open&&open.stage!=='歸檔'?'已有在辦的協調事項。':until||
    (g.visits.length>=3?'本期時段已用完。':g.energy<5?'需 5 點精力。':'')
  const list=data.programs.filter(q=>agencyName(q.agency,w.t)&&agencyName(q.joint,w.t)&&
    (head?q.agency===head:(s.field===q.field||s.field==='綜合'&&q.field==='綜合'||s.chief||s.party&&q.field==='組織'))&&
    !businessExcluded(g,p.id,s.place,q.field)&&!businessExcluded(g,p.id,s.place,'財政'))
  const byNeed=(a:Program)=>g.locals[s.place][a.metric as keyof Civic]
  if(!head)list.sort((a,b)=>Number(b.field===s.field)-Number(a.field===s.field)||byNeed(a)-byNeed(b))
  return list.slice(0,head?1:3).flatMap(q=>{
    const locations=head?needs(g,q).map(x=>x.id):[s.place]
    return locations.map(place=>{
      const key=[s.id,p.terms.at(-1)!.from,q.agency,regionKey(place)].join('/')
      const label=dept?dept.subject+' · '+location(g,place):head?'調研'+location(g,place):'提報'+agency(g,q.agency)
      const metric=q.metric as keyof Civic
      const conditions=head?'地方報表顯示'+civicLabels[metric]+' '+g.locals[place][metric]+' 點。':''
      return {agency:q.agency,place,key,advisory:dept?dept.agency:undefined,
        option:{id:key,title:label+' · '+q.topic,detail:conditions+q.goal+'。'+q.risk+'。'+(dept?'僅送研究意見。':!head?'按原任機關送核，不保證入選。':''),
          cost:effort(5,1),disabled:reason||(!bureau(g,q.agency,q)?'牽頭機關簽批人待補。':undefined)}}
    })
  })
}
export function coordination(g:Game,blocked=false):Coordination{
  const {w}=g,p=me(g),s=dutySeat(w,p)
  const central=!!s&&isCentral(s.place)
  const v:Coordination={central,agency:'',role:'',advice:'',history:[],options:[],brief:[]}
  if(!w.national)return v
  if(central&&s?.agency){
    const k=s.agency
    v.agency=agency(g,k)
    const q=data.programs.find(a=>a.agency===k),consult=data.consult.find(a=>a.agency===k)
    v.role=p.assignment?p.assignment.kind+'協辦':title(s,w.t)
    v.advice=p.assignment?'交流期間協助辦理，帶教席不隨本人移轉。':consult?consult.role+'。不核撥行政財力。':
      !q?'紀檢監察工作依當期分工與專案委派，另到紀檢仕途查核。':
      (s.grade>=7?'依當期分工辦理部門會商與批示。':'可提報調研。核定由本部門有權主管辦理。')+'補助與家庭資金分開。'
    if(q)v.brief.push({label:q.topic,value:q.goal+'。會簽機關為'+agency(g,q.joint)+'，本年可用補助 '+quota(g)+' 點。'})
  }
  v.options=choices(g,blocked).map(a=>a.option)
  if(!central&&v.options.length){
    v.role='地方提案'
    v.advice='向主管提報試點建議。中央會商、地方執行和成效回報分期辦理。'
  }
  for(const d of (g.directives??[]).toReversed()){
    const entries=d.evidence.flatMap(id=>{
      const letter=known(g,officer(p.id),id).find(k=>k.how==='親歷'||k.how==='通知')
      return letter?[{...letter,kind:letter.how==='通知'?'成效通知':g.book.facts[id].kind}]:[]
    })
    if(!entries.length)continue
    const last=entries.at(-1)!
    v.history.push({label:program(d).topic+' · '+ym(last.at)+' '+last.kind,value:entries.slice(-5).map(f=>f.text).join(' ')})
  }
  return v
}
export function directiveAction(g:Game,key:string,blocked=false){
  const choice=choices(g,blocked).find(c=>c.key===key)
  if(!choice||choice.option.disabled)throw Error(choice?.option.disabled||'工作分工或可調研地區已改變。')
  const {w}=g,p=me(g),office=tenure(w,p)
  if(!office)throw Error('請重新核對任期。')
  const files=g.directives??=[]
  const d:Directive={id:files.length,origin:office,owner:p.id,from:w.t,stage:'部門調研',program:choice.agency,
    place:choice.place,advisory:choice.advisory,next:w.t,revision:1,quality:0,round:0,evidence:[],changes:[]}
  files.push(d)
  g.energy-=5;g.visits.push(-1)
  paper(g,d,'提出調研',location(g,d.place)+'「'+program(d).topic+'」'+(choice.advisory?'研究意見':'調研提案')+'已登記。',p)
  offer(g,d,p)
}

const modes:Record<Exclude<Stage,'執行'|'歸檔'>,[string,string,string][]> = {
  部門調研:[
    ['survey','實地聽取意見','核對現場需求與財力，保留地方意見。'],
    ['desk','彙整已有報表','依現有資料提報，留出外勤精力。'],
    ['stop','暫停這項研究','保留已整理的原卷，不再送核。']],
  試點會商:[
    ['pilot','提出試點方案','按調研情況送對口部門會簽，尚未撥款。'],
    ['revise','補查後送會','延後兩個月，核實地方承擔能力，再送會簽。'],
    ['stop','本期不採行','終止本次會商，將意見退回提報單位。']],
  部門會簽:[
    ['sign','同意試點','依牽頭機關送來的範圍會簽。'],
    ['amend','縮小範圍後會簽','增加準備時間，保留地方調整空間。'],
    ['object','列明分歧','退回牽頭機關協調，未核定前地方不執行。']],
  分歧上報:[
    ['adjust','修訂後再送會','補充配套與地方負擔說明，會簽方仍可保留異議。'],
    ['report','呈報上級協調','依會商意見裁定。支持不足可能停辦。'],
    ['stop','撤回原案','保留分歧記錄，結束本次試點。']],
  地方承接:[
    ['routine','依原案推行','動用本地財力 2 點，半年後回報。'],
    ['active','追加人手','動用本地財力 4 點，提前兩個月回報，仍需核驗成果。'],
    ['adapt','因地調整','動用本地財力 1 點，按交通、人口及產業差異調整做法。'],
    ['fund','請求補助','請上級補助 3 點，核覆前不先入帳。'],
    ['delay','請求延期','提出延後三個月的理由，照實際核覆排期。'],
    ['suggest','建議修改方案','呈報執行困難，等回覆再決定是否按建議辦理。']],
  請示核覆:[
    ['approve','照請示辦理','同意地方提出的支援或調整方案。'],
    ['condition','附條件同意','部分支持，保留驗收條件。'],
    ['deny','維持原案','不追加資源或期限，地方按實有條件辦理。']],
  成效回報:[
    ['expand','擇地推廣','選另一個有相同需求的地區，依當地條件另行執行。'],
    ['revise','修正後再試','按本次實績調整，重新會簽。'],
    ['stop','到此結案','保留試點經驗與結果，本次不再推廣。']]
}
const effortCost=(mode:string)=>mode==='survey'?6:mode==='active'?4:mode==='adjust'?3:0
const spent=(mode:Method)=>mode==='active'?4:mode==='routine'?2:1
const prefix=(d:Directive)=>'joint-'+d.id+'-'+d.revision+'-'
function actions(g:Game,d:Directive):Option[]{
  if(d.task!==undefined)return [
    {id:prefix(d)+'routine',title:'按交辦落實',detail:'依原核定範圍辦理，不再扣款。'},
    {id:prefix(d)+'adapt',title:'按實際條件調整',detail:'有地方債務或交通限制時調整執行次序，不另擴大預算。'},
    {id:prefix(d)+'active',title:'集中人手辦理',detail:'本人加強統籌，查驗時按實際效果回報。',cost:effort(4),disabled:g.energy<4?'精力不足。':undefined}
  ]
  if(d.stage==='執行'||d.stage==='歸檔')return []
  const cash=g.locals[d.place].budget
  const localReply=!!d.reply&&d.stage==='地方承接'
  const official=source(g,d)
  return modes[d.stage].filter(([mode])=>!localReply||!['delay','fund','suggest'].includes(mode)).map(([mode,name,detail])=>{
    const energy=effortCost(mode)
    const method=['routine','active','adapt'].includes(mode)?mode as Method:undefined
    const count=method?spent(method):0
    const grant=d.stage==='請示核覆'&&d.petition==='fund'?(mode==='approve'?3:mode==='condition'?1:0):0
    const available=Math.min(quota(g),100-cash)
    const disabled=mode==='report'&&!principal(g,d)?'會商意見須由未經手此案的在任人員傳達，暫無合適人選。':grant>0&&!localLead(g,d)?'地方承接人選待補，不能核撥。':official?.id===g.w.player&&energy>g.energy?'精力不足。':grant>available?'可撥額度或當地可收餘額不足。':
      mode==='adjust'&&d.round>=2?'已兩度修訂，須呈報或停辦。':
      mode==='expand'&&d.expanded?'已做第二地複驗。':mode==='expand'&&(d.outcome??0)<2?'實績未達推廣條件。':
      d.stage==='成效回報'&&mode==='revise'&&d.round>=2?'修正試點已達兩次。':
      count>cash&&mode!=='adapt'?'本地財力不足。':undefined
    const wait=mode==='adapt'&&!cash
    const cost=[energy?effort(energy):'',grant?'補助額度 −'+grant+' 點':'',count&&!wait?'本地財力 −'+count+' 點':''].filter(Boolean).join(' · ')
    return {id:prefix(d)+mode,title:wait?'報明無款，暫不動工':name,
      detail:wait?'登記缺口，本次無法實施，按實際狀況回報。':detail,cost:cost||undefined,disabled}
  })
}
function facts(g:Game,d:Directive):Fact[]{
  if(d.task!==undefined){
    const a=d.tasks![d.task],c=g.locals[a.place],m=metric(d)
    return [{key:'case',label:'原核定',value:location(g,d.place)+'「'+program(d).topic+'」已列支，'+ym(d.next)+' 核驗。'},
      {key:'local',label:a.level,value:location(g,a.place)+' · '+civicLabels[m]+' '+c[m]+' 點 · 地方債務 '+c.debt+' 點'}]
  }
  const q=program(d),c=g.locals[d.place],what=metric(d)
  const info=[{label:'本案',value:location(g,d.place)+' · '+agency(g,q.agency)+'牽頭 · '+agency(g,q.joint)+'會簽'},
    {label:'地方回報',value:civicLabels[what]+' '+c[what]+' 點 · 財力 '+c.budget+' 點 · 債務 '+c.debt+' 點'}]
  if(d.stage==='請示核覆')info.push({label:'地方請示',value:d.petition==='fund'?'補助 3 點 · 今年可用 '+quota(g)+' 點':d.petition==='delay'?'延期三個月':'修改執行方法'})
  if(d.stage==='成效回報')info.push({label:'試點結果',value:civicLabels[what]+' 實際變動 '+(d.outcome??0)+' 點。'+(unstaffed(d)?'各層分辦均未落實，不能推廣。':'')})
  const last=g.book.facts[d.evidence.at(-1)!]
  if(last)info.push({label:'上次來文',value:ym(last.at)+' · '+last.text})
  return info.map((row,i)=>({...row,key:['case','local','current','response','reference'][i]}))
}
function offer(g:Game,d:Directive,p:Person){
  const q=program(d)
  d.pending=tenure(g.w,p)
  if(!d.pending)throw Error('部門送達時無有效任期。')
  const label=d.task===undefined?d.stage:'地方承接'
  const task=d.task===undefined?label:d.tasks![d.task].level
  enqueue(g,label,q.topic+' · '+task,q.goal+'。'+q.risk+'。',actions(g,d),facts(g,d),d.id)
}
function stillAssigned(g:Game,d:Directive){
  const actor=source(g,d),x=d.pending,y=actor&&tenure(g.w,actor)
  return !!actor&&actor.id===g.w.player&&!!x&&!!y&&x.holder===y.holder&&x.seat===y.seat&&x.from===y.from&&x.tour===y.tour
}
export function directiveDecision(g:Game,entry:Decision):Decision{
  const d=g.directives?.[(entry as {file?:number}).file??-1]
  if(!d||!d.pending||!entry.options[0]?.id.startsWith(prefix(d)))throw Error('政策案號或版次已變更。')
  if(!stillAssigned(g,d))return {...entry,facts:[],body:'原分工已轉交，不能再按原職處理。',options:[
    {id:prefix(d)+'forward',title:'移交現任複核',detail:'未獲核定的請示、資源或方案不會先行生效。'}]}
  return {...entry,options:actions(g,d),facts:facts(g,d)}
}
function pay(g:Game,d:Directive,mode:string,p:Person){
  const granted=mode==='approve',limited=mode==='condition',local=localLead(g,d)
  const c=g.locals[d.place]
  const amt=d.petition==='fund'&&local?(granted?3:limited?1:0):0
  const received=Math.min(amt,quota(g),100-c.budget)
  d.reply=mode
  if(d.petition==='delay')d.delay=granted?6:limited?2:0
  if(d.petition==='suggest'&&(limited||granted))d.quality+=granted?2:1
  const text=(granted?'同意':limited?'附條件同意':'不批准')+(d.petition==='fund'?'補助申請，實撥 '+received+' 點。':
    d.petition==='delay'?'延期申請，實際順延 '+(d.delay??0)/2+' 個月。':'調整執行方法。')
  paper(g,d,'上級核覆',text,p,[local])
  if(received&&local){
    ;(d.transfers??=[]).push({at:g.w.t,amount:received})
    c.budget+=received
    const other=p.id===g.w.player?local:local.id===g.w.player?p:undefined
    if(other){
      meet(g,other.id,'試點支援',2)
      recordTie(g,other.id,'聯辦',text)
    }
  }
  // 核覆只確定可用財力、期限與修訂意見。回到現任地方主官另決定實施方式。
  stage(g,d,'地方承接')
}
// 依省份實際開放的行政層級選一處試行。直接受理的縣案就在原縣辦理，未開放的縣不虛構單位。
function dispatch(g:Game,d:Directive){
  const {w}=g,q=program(d),metricName=metric(d)
  const tier=(parent:number,level:'prefecture'|'county')=>regions.filter(a=>
    a.level===level&&parentOf(a.id)===parent&&regionActive(a.id,w.t))
    .sort((a,b)=>g.locals[a.id][metricName]-g.locals[b.id][metricName]||a.id-b.id)[0]?.id
  const offices:LocalTask[]=[]
  function assign(place:number,level:LocalTask['level'],seat?:number){
    offices.push({place,level,seat,at:w.t+2*(offices.length+1)})
  }
  let city=local(d.place)?undefined:d.place
  if(provincial(d.place)){
    const desks=provincialDesk(g,d)
    if(desks.length)assign(d.place,'省直協調',desks.find(s=>inOffice(g,s,q))?.id)
    city=tier(d.place,'prefecture')
    if(city!==undefined)assign(city,'地市組織',localLead(g,d,city)?.seat??undefined)
  }
  if(city!==undefined){
    const county=tier(city,'county')
    if(county!==undefined)assign(county,'基層執行',localLead(g,d,county)?.seat??undefined)
  }
  d.tasks=offices
  return offices.map(a=>a.level+'交'+location(g,a.place)).join('，')
}
function operator(g:Game,d:Directive,o:LocalTask){
  const seat=o.seat===undefined?undefined:g.w.seats[o.seat]
  if(!regionActive(o.place,g.w.t))return
  const desk=o.level==='省直協調',q=program(d)
  // 原席有人接任時沿原分工。懸缺、停職或須迴避時，依派交當日相同職權另覓當地承辦。
  if(seat&&seat.place===o.place){
    const current=inOffice(g,seat,q,!desk)
    if(current)return current
  }
  if(!desk)return localLead(g,d,o.place)
  for(const row of provincialDesk(g,d)){
    const person=inOffice(g,row,q)
    if(person)return person
  }
}
function proceed(g:Game,d:Directive,a:LocalTask,p:Person,method:Method){
  const {w}=g,q=program(d),c=g.locals[a.place],service=metric(d)
  if(p.id===w.player)g.energy-=effortCost(method)
  const fit=regionalEffect(a.place,w.t,q.field)
  const initiative=method==='active'?1:method==='adapt'&&(fit<0||c.debt>50)?2:0
  const gain=Math.max(-1,Math.min(2,Math.round((p.skill-55)/18)+Math.sign(fit)+initiative-Number(c.debt>50)))
  a.by=p.id;a.method=method;a.before=c[service]
  // 同級省直組織工作只影響最後驗收。上級已支付本案費用，下級不再扣款或申領補助。
  if(a.place!==d.place)c[service]=limit(c[service]+gain)
  a.after=c[service]
  a.score=a.place===d.place?gain:a.after-a.before
  const label=method==='active'?'集中人手':method==='adapt'?'按本地條件調整':'常規落實'
  const result=a.place===d.place?'送地市分辦':civicLabels[service]+' '+a.before+' → '+a.after
  const handover=a.seat!==p.seat?'重核分工後由':''
  paper(g,d,a.level,location(g,a.place)+handover+p.name+'辦理「'+q.topic+'」，'+label+'，'+result+'。',p,
    [localLead(g,d),bureau(g,d.program,q)],a.place)
  a.source=d.evidence.at(-1)
}
function carryOut(g:Game,d:Directive){
  const {w}=g
  for(const [n,a] of (d.tasks??[]).entries()){
    if(a.source||a.at>w.t)continue
    const p=operator(g,d,a)
    if(!p){
      // 省級已分送各地。某席待補時保留其原件，其他層級各按原期限辦理。
      if(w.t<d.next)continue
      paper(g,d,'分辦未果',location(g,a.place)+'未及補實分工，該段未執行。',undefined,[localLead(g,d)],a.place)
      a.source=d.evidence.at(-1);a.score=-1
      continue
    }
    if(p.id===w.player){
      d.task=n;d.revision++
      offer(g,d,p)
      return true
    }
    const adapt=g.locals[a.place].debt>50||regionalEffect(a.place,w.t,field(d))<0
    proceed(g,d,a,p,adapt?'adapt':p.goal==='爭取主政'?'active':'routine')
  }
  return false
}
function begin(g:Game,d:Directive,p:Person,method:Method){
  const c=g.locals[d.place],amount=spent(method)
  if(c.budget<amount){
    paper(g,d,'執行困難','當地無力支付最低開銷，登記缺口，未動支。',p,[bureau(g,d.program,program(d))])
    d.outcome=0
    stage(g,d,'成效回報')
    return
  }
  c.budget-=amount
  d.local=p.id
  d.localAt=g.w.t
  d.method=method
  const duration=(method==='active'?8:12)+(d.delay??0),places=dispatch(g,d)
  paper(g,d,'地方啟動',location(g,d.place)+(method==='active'?'追加人手':method==='adapt'?'因地調整':'依核定方案辦理')+
    '。實支 '+amount+' 點，'+ym(g.w.t+duration)+' 核驗。'+(places?places+'。':''),p)
  stage(g,d,'執行',duration)
}
const unstaffed=(d:Directive)=>!!d.tasks?.length&&d.tasks.every(a=>a.by===undefined)
function effect(g:Game,d:Directive,place:number,by:Person,secondary=false){
  const c=g.locals[place],what=metric(d),before=c[what]
  const region=regionalEffect(place,g.w.t,field(d))
  const score=Math.round((by.skill-60)/12)+Math.trunc((c.service-c.debt)/25)+region+d.quality+
    (d.method==='active'?2:d.method==='adapt'&&region<0?2:0)-(secondary?2:0)+roll(g.w.seed,place,d.from,937+d.round,5)-2
  const localEffort=Math.sign((d.tasks??[]).reduce((n,a)=>n+(a.score??0),0))
  // 有實際派交卻無一人執行，已列支的錢照記，不能靠原有地方條件取得功績。
  const gain=unstaffed(d)?0:Math.max(-4,Math.min(7,score-2+localEffort))
  c[what]=limit(before+gain)
  if(what!=='support')c.support=limit(c.support+Math.sign(gain))
  d.changes.push({place,before,after:c[what],at:g.w.t})
  return c[what]-before
}
function results(g:Game,d:Directive,p:Person){
  const w=g.w,q=program(d),n=effect(g,d,d.place,p),success=n>0
  d.outcome=n
  const lead=bureau(g,d.program,q),present=origin(g,d),counter=bureau(g,q.joint,q)
  paper(g,d,'成效查驗',location(g,d.place)+'「'+q.topic+'」'+civicLabels[metric(d)]+'實際變動 '+n+' 點。'+
    (unstaffed(d)?'各層分辦均未落實，已支款不退，不能推廣。':'')+
    (d.local!==p.id?'現任接手驗收，保留原簽。':''),p,[lead,present,counter?.id===d.coSigned?counter:undefined])
  const source=d.evidence.at(-1)!,fact=g.book.facts[source]
  for(const a of d.tasks??[]){
    if(a.by===undefined||w.people[a.by].death||[d.owner,d.local,d.signed,d.coSigned].includes(a.by))continue
    const at=a.source?g.book.facts[a.source]?.at:undefined
    if((a.score??0)!==0)recordResult(w.people[a.by],w.t,q.field,a.score!>0,false,'組織協調',at??a.at)
    if(!fact.actors.includes(officer(a.by))){
      const text='「'+q.topic+'」已驗收，'+location(g,a.place)+a.level+'的辦理結果已回報。'
      inform(g,source,officer(a.by),'通知',text,officer(p.id))
      if(a.by===w.player)note(g,'分辦回報',text)
    }
  }
  for(const id of new Set([d.owner,d.local,d.signed,d.coSigned])){
    if(id===undefined||w.people[id].death)continue
    // 同人兼數職只記一次，日期與所列分工匹配。驗收在場不重設原簽日期。
    const at=id===d.signed?d.signedAt:id===d.coSigned?d.coSignedAt:id===d.local?d.localAt:d.from
    const dimension=id===d.signed||id===d.coSigned?'組織協調':d.round?'改革':undefined
    recordResult(w.people[id],w.t,q.field,success,id===d.signed,dimension,at??d.from)
    // 經手者只收自己須負責的核驗結果。交接後不列為驗收在場人，也不取得原件或後續議決權。
    if(!fact.actors.includes(officer(id))){
      const text='「'+q.topic+'」在'+location(g,d.place)+'驗收，'+civicLabels[metric(d)]+'變動 '+n+' 點。僅通知原經手人。'
      inform(g,source,officer(id),'通知',text,officer(p.id))
      if(id===w.player)note(g,'任後回查',text)
    }
  }
  stage(g,d,'成效回報')
}

function principal(g:Game,d:Directive){
  const q=program(d),host=bureau(g,q.agency,q),peer=bureau(g,q.joint,q)
  // 上級已議決，由機關另派在任者傳達。牽頭與會簽恰為中辦、中組部時，仍須另找未經手的分管人。
  const involved=new Set([host?.id,peer?.id,d.owner,d.signed,d.coSigned,g.w.player])
  for(const name of ['secretariat','organization']){
    if(!agencyName(name,g.w.t))continue
    const seats=index(g.w).byPlace[central].filter(s=>s.agency===name&&s.grade>=7).sort((a,b)=>b.grade-a.grade)
    for(const seat of seats){
      const person=inOffice(g,seat,q,true)
      if(person&&!involved.has(person.id))return person
    }
  }
}
function consult(g:Game,d:Directive,p:Person,mode:string){
  const {w}=g,t=w.t,q=program(d),author=origin(g,d),localPerson=localLead(g,d)
  const host=bureau(g,q.agency,q),counter=bureau(g,q.joint,q)
  if(mode==='stop'){
    paper(g,d,'結案',q.topic+'在'+d.stage+'結束，未再安排下一輪。',p,[author])
    archive(g,d,'結案')
    return
  }
  switch(d.stage){
    case '部門調研':{
      if(p.id===w.player)g.energy-=effortCost(mode)
      const local=location(g,d.place)
      d.quality=(mode==='survey'?2:0)+Number(p.field===q.field)+Number(p.skill>=72)
      const msg=mode==='survey'?local+'實地意見隨卷送核。':'整理'+local+'報表，保留待查欄。'
      paper(g,d,'調研送核',msg+(d.advisory?agency(g,d.advisory)+'只送研究意見。':''),p,[isCentral(w.seats[p.seat!].place)?host:localPerson])
      if(!isCentral(w.seats[p.seat!].place)&&localPerson?.id!==p.id){
        const support=localPerson&&(p.grade>=3||p.merit+d.quality*8+roll(w.seed,p.id,t,602,30)>=72)
        if(!support){
          paper(g,d,'地方退回','地方未能確認執行條件，本次未送部門會商。',localPerson,[p])
          archive(g,d,'地方退回')
          return
        }
        paper(g,d,'地方爭取',local+'同意具名轉提試點，待牽頭機關核閱。',localPerson,[p,host])
      }
      stage(g,d,'試點會商',2)
      break
    }
    case '試點會商':
      d.signed=p.id;d.signedAt=t
      if(mode==='revise')d.quality++
      paper(g,d,'試點徵詢',agency(g,q.agency)+(mode==='revise'?'補查地方條件後':'按調研範圍')+'請'+agency(g,q.joint)+'會簽。',p,[counter,author])
      stage(g,d,'部門會簽',mode==='revise'?4:1)
      break
    case '部門會簽':
      if(mode==='object'){
        paper(g,d,'會簽異議',agency(g,q.joint)+'對配套能力保留意見，請調整後再議。',p,[host])
        stage(g,d,'分歧上報')
      }else{
        if(mode==='amend')d.quality++
        d.coSigned=p.id;d.coSignedAt=t
        paper(g,d,'會簽意見',agency(g,q.joint)+(mode==='amend'?'要求縮小試點範圍，依修正方案執行。':'同意試點。'),p,[host,localPerson])
        stage(g,d,'地方承接',mode==='amend'?3:1)
      }
      break
    case '分歧上報':
      if(mode==='adjust'){
        if(p.id===w.player)g.energy-=effortCost(mode)
        d.quality++;d.round++;d.signed=p.id;d.signedAt=t
        paper(g,d,'修訂','縮小規模，補列地方人力與財力，送第二次會簽。',p,[counter])
        stage(g,d,'部門會簽',2)
      }else{
        const by=principal(g,d)
        if(!by)throw Error('會商意見須由未經手此案的在任人員傳達，暫無合適人選。')
        const agree=d.quality+Number(by.trust>55)+roll(w.seed,d.id,t,932,5)>=5
        paper(g,d,'上報處理','牽頭機關上報分歧。'+by.name+'傳達會商結果。'+(agree?'上級協調後同意限地試辦。':'上級未同意承辦方案，停止推行。'),by,[p,author,counter])
        if(agree){d.signed=p.id;d.signedAt=t;stage(g,d,'地方承接',2)}
        else archive(g,d,'未核准')
      }
      break
    case '地方承接':
      if(['fund','delay','suggest'].includes(mode)){
        d.petition=mode as Request
        paper(g,d,'地方請示',location(g,d.place)+(mode==='fund'?'請增補助 3 點。':mode==='delay'?'請延期三個月。':'建議依當地條件修訂。'),p,[host])
        stage(g,d,'請示核覆',2)
      }else{
        if(p.id===w.player)g.energy-=effortCost(mode)
        begin(g,d,p,mode as Method)
      }
      break
    case '請示核覆':
      pay(g,d,mode,p)
      break
    case '成效回報':
      if(mode==='expand'){
        const other=needs(g,q).find(x=>x.id!==d.place&&!d.changes.some(c=>c.place===x.id)&&localLead(g,d,x.id))
        if(!other){
          paper(g,d,'暫緩推廣','其餘地區尚無可承接的實任分工。',p,[author])
          archive(g,d,'無承接地')
          break
        }
        paper(g,d,'擇地推廣',q.topic+'有成效，請'+location(g,other.id)+'按當地條件再報實績。',p,[author,localLead(g,d,other.id)])
        d.place=other.id
        d.expanded=true;d.signed=p.id;d.signedAt=t
        d.quality=Math.max(0,d.quality-1)
        stage(g,d,'地方承接',2)
      }else{
        d.round++;d.quality++;d.signed=p.id;d.signedAt=t
        paper(g,d,'再試','根據已報成效修訂方案，重新徵求會簽，不沿用上次核准。',p,[counter,author])
        stage(g,d,'部門會簽',3)
      }
      delete d.petition;delete d.reply;delete d.delay;delete d.local;delete d.method;delete d.coSigned;delete d.tasks
      delete d.localAt;delete d.coSignedAt
  }
}
function autonomous(g:Game,d:Directive,p:Person){
  const c=g.locals[d.place],q=program(d),{w}=g
  const n=roll(w.seed,p.id,d.from,1420+d.round*11+d.revision,100)
  const ambitious=p.goal==='爭取主政'||p.field===q.field
  switch(d.stage){
    case '部門調研':return ambitious?'survey':'desk'
    case '試點會商':return d.quality+Number(ambitious)>=2?'pilot':n<60?'revise':'stop'
    case '部門會簽':return n<Math.max(7,39+Number(c.budget<15)*25-d.quality*7)?'object':p.goal==='安穩任滿'?'amend':'sign'
    case '分歧上報':return d.round<2&&n<67?'adjust':d.quality>=2?'report':'stop'
    case '地方承接':
      if(d.reply)return c.budget<2||d.petition==='suggest'&&d.reply!=='deny'?'adapt':'routine'
      if(c.budget<10||c.debt>46)return 'fund'
      if(c.stability<35&&n<45)return 'delay'
      if(regionalEffect(d.place,w.t,q.field)<0&&n<60)return 'suggest'
      if(ambitious&&c.budget>26)return 'active'
      return n<30?'adapt':'routine'
    case '請示核覆':return n<22?'deny':d.quality>=2&&n>43?'approve':'condition'
    case '成效回報':return !d.expanded&&(d.outcome??0)>=2?'expand':d.round<1&&(d.outcome??0)<=0?'revise':'stop'
    default:return 'stop'
  }
}
export function resolveDirective(g:Game,id:string){
  const entry=g.agenda[0],d=g.directives?.[entry?.file??-1]
  if(!d||!entry||!directiveDecision(g,entry).options.some(a=>a.id===id&&!a.disabled))throw Error('政策來文或職權已變動。')
  delete d.pending
  const mode=id.slice(prefix(d).length)
  if(d.task!==undefined){
    const task=d.tasks![d.task]
    if(mode==='forward')paper(g,d,'移交','原任已交接，依當前職掌重核分辦。',undefined,[me(g)],task.place)
    else proceed(g,d,task,me(g),mode as Method)
    delete d.task
    d.revision++
    return
  }
  if(mode==='forward'){
    paper(g,d,'移交','原任分工已變，交現任複核，沒有代簽或預支。',undefined,[me(g)])
    if(d.stage==='部門調研')archive(g,d,'提報人離任')
    else stage(g,d,d.stage)
  }else consult(g,d,me(g),mode)
}
// 地方需求自然送到對口部門。有現案時不重複送，未到任者不憑推薦取得案卷。
function proposal(g:Game){
  const {w}=g,p=me(g),s=p.seat===null?undefined:w.seats[p.seat]
  if(!s||!active(g,p,s)||w.t-p.terms.at(-1)!.from<12||p.grade<(s.agency?7:local(s.place)?3:provincial(s.place)?7:5))return
  if(g.directives?.some(d=>d.stage!=='歸檔'||w.t-d.from<24))return
  const possible=data.programs.filter(q=>bureau(g,q.agency,q)&&bureau(g,q.joint,q)&&
    (s.agency?q.joint===s.agency:s.party?['organization','publicity','secretariat'].includes(q.agency):
      !['organization','publicity','secretariat'].includes(q.agency)))
  if(!possible.length)return
  const q=possible[roll(w.seed,p.id,w.t,866,possible.length)]
  const place=s.agency?needs(g,q)[0]?.id:s.place
  if(place===undefined)return
  const owner=bureau(g,q.agency,q)!
  const files=g.directives??=[]
  const d:Directive={id:files.length,origin:tenure(w,owner)!,owner:owner.id,from:w.t,
    program:q.agency,place,signed:owner.id,stage:'部門會簽',next:w.t,quality:2,revision:1,round:0,evidence:[],changes:[]}
  const receiving=localLead(g,d)
  if((s.agency?source(g,d):receiving)?.id!==p.id||!receiving)return
  files.push(d)
  paper(g,d,'徵求會簽',location(g,place)+'反映'+civicLabels[metric(d)]+'需求，'+agency(g,q.agency)+'擬試行「'+q.topic+'」。',owner,[receiving,bureau(g,q.joint,q)])
}
export function directiveStep(g:Game){
  const {w}=g
  if(!w.national||g.ended)return
  if(w.t>g.joined&&w.t%36===7)proposal(g)
  for(const d of g.directives??[]){
    if(d.stage==='歸檔'||d.pending||d.last===w.t)continue
    if(d.stage==='執行'&&carryOut(g,d)){d.last=w.t;continue}
    if(d.next>w.t)continue
    d.last=w.t
    const p=source(g,d)
    if(!p){
      if(w.t-d.next<6&&d.stage!=='部門調研')continue
      paper(g,d,'暫緩辦理','有權經手人未到任或須迴避，退回原議，未增加撥付。',undefined,[origin(g,d)])
      archive(g,d,'未補實')
      continue
    }
    if(d.stage==='執行'){results(g,d,p);continue}
    if(p.id===w.player){offer(g,d,p);continue}
    const options=actions(g,d),choice=autonomous(g,d,p)
    const legal=options.find(o=>o.id===prefix(d)+choice&&!o.disabled)?choice:options.findLast(o=>!o.disabled)!.id.slice(prefix(d).length)
    consult(g,d,p,legal)
  }
}
