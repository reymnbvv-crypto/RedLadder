import {civicLabels,effort,type Decision,type Fact,type Option} from './api.ts'
import {crisisView} from './crisis.ts'
import {officer,record,tenure,unit} from './events.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {businessExcluded} from './interests.ts'
import {enqueue,note,type Game} from './life.ts'
import {alignment,recordTie} from './network.ts'
import {committee,conflicts,holder,index,isCentral,local,parentOf,placeName,province,provincial,
  recordResult,regionActive,regionKey,regionalEffect,regionalProfile,regions,title,type Person,type Seat} from './officials.ts'
import {mayLead,mayServe,mayVote} from './officials/model.ts'
import {me,meet,town,type Civic} from './society.ts'
import {limit,roll,year,ym} from './time.ts'
import topics from '../../data/scenarios/policy.json' with {type:'json'}

type Topic=typeof topics[number]
type Petition={
  place:number;seat:number;applicant:number;asked:number;grant:number
  work:{by:number;at:number;method:string;change:number}[]
}
type Priority={topic:string;owner:number;place:number;seat:number;term:number;from:number;source:string}
type Project=Priority&{
  id:number;requests:Petition[];cost:number;due:number;progress:number;state:'會商'|'保留'|'執行'|'達標'|'未達標'
  decision?:string;signer?:number;receiver?:number;through?:number;lead:number;operators:number[]
  reviews:{by:number;at:number;source:string}[];evidence:string[];votes:{id:number;yes:boolean}[]
}
export type ProvinceFile={annual:Priority[];projects:Project[]}
export type GovernanceView={profile:Fact[];role:string;advice:string;annual:Option[];projects:Option[];inspect:Option[];history:Fact[];crises:Fact[]}
const issue=(a:Priority)=>topics.find(q=>q.id===a.topic)!
const location=(g:Game,place:number)=>placeName(place,g.w.t)
const key=(s:Seat,p:Person)=>s.id+'-'+p.terms.at(-1)!.from
const same=(g:Game,m:Priority)=>m.owner===g.w.player&&me(g).seat===m.seat&&me(g).terms.at(-1)?.from===m.term
const priority=(g:Game,s:Seat)=>g.province?.annual.findLast(m=>m.place===s.place&&year(m.from)===year(g.w.t))
function onDuty(g:Game,p:Person){
  const t=g.w.t
  return !p.assignment&&p.supervision?.at!==t&&!inspectionPost(g,p.id)&&mayLead(p,t)&&mayServe(p,t)
}
function authority(g:Game){
  const {w}=g,p=me(g),s=p.seat===null?undefined:w.seats[p.seat]
  if(!w.national||g.ended||!s||!provincial(s.place)||isCentral(s.place)||p.grade<5||
    !onDuty(g,p)||holder(w,s,false)!==p||s.party&&!mayVote(p,w.t))return
  return s
}
function portfolio(g:Game,s:Seat,q:Topic){
  return (q.field!=='組織'||s.party)&&(s.grade===8||s.field==='綜合'||q.field===s.field||q.field==='綜合')&&
    !businessExcluded(g,me(g).id,s.place,q.field)
}
function topicsFor(g:Game,s:Seat){
  const y=year(g.w.t)
  return topics.filter(q=>q.from<=y&&y<=q.to&&portfolio(g,s,q))
}
function available(g:Game,s:Seat,topic:Topic,budget=false){
  return committee(g.w,s.place).filter(b=>!conflicts(g.w,b.id,me(g).id)&&onDuty(g,b)&&
    !businessExcluded(g,b.id,s.place,topic.field)&&(!budget||!businessExcluded(g,b.id,s.place,'財政')))
}
function proposals(g:Game,s:Seat,topic:Topic){
  const {w}=g,t=w.t,metric=topic.metric as keyof Civic
  // 每個地市僅送一份當期具名申請。名額有限，按需要與現職挑選真正承辦人。
  const rows:Petition[]=[]
  for(const area of regions){
    if(area.level!=='prefecture'||parentOf(area.id)!==s.place||!regionActive(area.id,t))continue
    const q=g.locals[area.id]
    if(q.budget>=100)continue
    const offices=index(w).byPlace[area.id].filter(x=>!x.party&&x.grade>=4)
      .sort((a,b)=>Number(b.field===topic.field)-Number(a.field===topic.field)||b.grade-a.grade)
    for(const seat of offices){
      const applicant=holder(w,seat,false)
      if(!applicant||!onDuty(g,applicant)||conflicts(w,applicant.id,me(g).id)||
         businessExcluded(g,applicant.id,area.id,topic.field)||businessExcluded(g,applicant.id,area.id,'財政'))continue
      rows.push({place:area.id,seat:seat.id,applicant:applicant.id,asked:Math.min(100-q.budget,
        4+Number(q[metric]<50)+Number(q.debt>25)+Number(q.budget<45)),grant:0,work:[]})
      break
    }
  }
  return rows.sort((a,b)=>aScore(b)-aScore(a)||a.place-b.place).slice(0,2)
  function aScore(r:Petition){
    const q=g.locals[r.place]
    return r.asked*10-q[metric]-q.budget/2+q.debt/2
  }
}
function practical(g:Game,place:number){
  const {w}=g
  if(!w.national||isCentral(place)||!regionActive(place,w.t))return []
  const p=regionalProfile(place,w.t)
  return [
    {label:location(g,place),value:p.industry+' · '+(p.flow>0?'人口流入':p.flow<0?'人口外流':'人口大致穩定')+' · 防範'+p.hazard},
    {label:'本地條件',value:'城鎮化 '+p.urban+' · 交通 '+p.transport+' · 財政基礎 '+p.fiscal+'（本局推演）'}
  ]
}
function authorized(g:Game,s:Seat,o:Project){
  return o.place===s.place&&portfolio(g,s,issue(o))&&(s.grade>=7||o.lead===s.id)
}
const mode=(s:Seat)=>s.grade<7?'省直協辦':s.party?s.chief?'省委統籌':'省委分管':s.chief?'政府統籌':'政府分管'
function docket(g:Game,o:Project,viewer:Seat|undefined):Fact[]{
  const {w}=g
  const live=viewer&&authorized(g,viewer,o)
  if(!live&&o.owner!==w.player&&!o.operators.includes(w.player!))return []
  const entries=o.evidence.map(k=>g.book.facts[k]).filter(f=>live||f.actors.includes(officer(w.player!)))
  if(!entries.length)return []
  const summary=live?' · '+o.state+(o.state==='執行'?' '+o.progress+'% · '+ym(o.due)+' 驗收':''):' · 經手紀錄'
  return [{label:issue(o).name+summary,value:entries.slice(-5).map(v=>ym(v.at)+' '+v.text).join(' ') }]
}
export function governanceView(g:Game,blocked=false):GovernanceView{
  const w=g.w,t=w.t,s=authority(g)
  const view:GovernanceView={role:'',advice:'',annual:[],projects:[],inspect:[],history:[],
    profile:me(g).seat===null?[]:practical(g,town(g)),crises:w.national?crisisView(g):[]}
  if(!w.national)return view
  const all=g.province?.projects??[]
  view.history=all.toReversed().flatMap(m=>docket(g,m,s))
  if(!s)return view
  const p=me(g),a=priority(g,s),file=key(s,p)
  const active=all.filter(m=>m.place===s.place&&m.state==='執行')
  view.role=mode(s)+' · '+location(g,s.place)
  view.advice=(s.grade<7?'三月及九月彙整地市需求。班子議定後，依分工核對進度及督辦，不能分配省級財力。':
    s.party?'由省委提議方向、協調部門和地市，會商後交政府核撥。':'政府按分工提報資源方案，班子議定後執行。')+
    '年度重點、任期目標與重大專案分開。可用財力 '+g.locals[s.place].budget+' 點。'
  const reason=blocked?'請先處理來文。':g.visits.length>=3?'本半月時段已用完。':''
  if(a)view.history.unshift({label:year(t)+' 年度重點',value:issue(a).name+' · '+w.people[a.owner].name+'提議，換任後延續至年末。'})
  if(!a&&s.grade>=7)view.annual=topicsFor(g,s).map(q=>({
    id:'plan/'+file+'/'+year(t)+'/'+q.id,title:q.name,detail:q.goal+'。'+q.risk+'。',cost:effort(4,1),
    disabled:reason||(g.energy<4?'需 4 點精力。':available(g,s,q).length<3?'須有三名無迴避的班子成員。':undefined)
  }))
  if(a&&s.grade>=7&&!businessExcluded(g,p.id,s.place,'財政')&&topicsFor(g,s).includes(issue(a))&&!all.some(m=>m.place===s.place&&year(m.from)===year(t))){
    const q=issue(a),rows=proposals(g,s,q)
    view.projects.push({id:'open/'+file+'/'+a.from,title:'提請會商「'+q.name+'」',detail:rows.length?
      rows.map(r=>location(g,r.place)+'申請 '+r.asked+' 點').join('、')+'。一次至多核撥 6 點，另案表態。':'目前沒有合資格的具名申請。',
      cost:effort(6,1),disabled:reason||(!rows.length?'尚無可議的具名申請。':g.energy<6?'需 6 點精力。':
        available(g,s,q,true).length<3?'到會人數不足。':active.length>=2?'先驗收一項在辦專案。':undefined)})
  }
  for(const o of active){
    if(!authorized(g,s,o))continue
    const last=o.reviews.at(-1)?.at??o.from
    view.inspect.push({id:'inspect/'+file+'/'+o.id,title:'督辦「'+issue(o).name+'」',cost:effort(5,1),
      detail:'核對地市執行與省直承辦。半年內不重複督辦，不能代替驗收。',disabled:reason||(
        t<last+12?ym(last+12)+' 起可核查。':g.energy<5?'需 5 點精力。':undefined)})
  }
  return view
}
function stamp(g:Game,p:Priority,id:string,kind:string,text:string,people:number[],links:string[]=[],official?:Person){
  const only=[...new Set(people)]
  const actors=only.map(officer)
  const fact={id,at:g.w.t,kind,text,place:regionKey(p.place),office:official&&tenure(g.w,official),
    actors:[...actors,unit(regionKey(p.place))],links,subject:official?.id}
  record(g,fact,actors)
  if(only.includes(me(g).id))note(g,kind,text)
  return id
}
function add(g:Game,o:Project,kind:string,text:string,people:number[],official?:Person){
  const source=stamp(g,o,'province-'+o.id+'-'+o.evidence.length,kind,text,people,[o.evidence.at(-1)!],official)
  o.evidence.push(source)
  return source
}

// 年度方向不預扣財力。每次提議均取得實際出席者意見，撥款尚須核對可用餘額與現任簽批人。
export function provinceAction(g:Game,choice:string,waiting=false){
  const view=governanceView(g,waiting)
  const option=[...view.annual,...view.projects,...view.inspect].find(r=>r.id===choice)
  if(!option||option.disabled)throw Error(option?.disabled||'省級分工、當年重點或在辦專案已變更。')
  const s=authority(g)!,p=me(g),{w}=g,t=w.t
  const file=g.province??={annual:[],projects:[]}
  const what=choice.split('/')[0],item=choice.split('/').at(-1)!
  const current={place:s.place,seat:s.id,term:p.terms.at(-1)!.from,owner:p.id,from:t}
  if(what==='plan'){
    const a={...current,source:'priority-'+s.place+'-'+year(t),topic:item}
    const q=issue(a),members=available(g,s,q)
    const response=members.filter(b=>b.goal==='安穩任滿'&&g.locals[s.place].budget<20&&b.id!==p.id)
    const text=location(g,s.place)+'本年以「'+q.name+'」為重點。'+members.length+' 人會商，'+
      (response.length?response.map(b=>b.name).join('、')+'要求保留應急財力。':'各部門先送地方需求，再議資源。')
    stamp(g,a,a.source,'年度重點',text,[p.id,...members.map(b=>b.id)],[],p)
    file.annual.push(a)
    g.energy-=4
  }else if(what==='open'){
    const a=priority(g,s)!,q=issue(a)
    const seats=index(w).byPlace[s.place].filter(x=>!x.party&&x.grade>=4&&x.grade<=6)
    seats.sort((x,y)=>Number(y.field===q.field)-Number(x.field===q.field)||y.grade-x.grade)
    const desk=seats.find(x=>{
      const lead=holder(w,x,false)
      return lead&&onDuty(g,lead)&&!businessExcluded(g,lead.id,s.place,q.field)&&!conflicts(w,p.id,lead.id)
    })
    const requests=proposals(g,s,q)
    const o:Project={...current,topic:q.id,source:a.source,id:file.projects.length,requests,lead:desk?.id??s.id,
      progress:0,cost:0,due:t+48,state:'會商',evidence:[a.source],operators:[],reviews:[],votes:[]}
    add(g,o,'地市請示',requests.map(r=>location(g,r.place)+'由'+w.people[r.applicant].name+'申請 '+r.asked+' 點').join('，')+
      '。請會商「'+q.name+'」。',[p.id,...requests.map(r=>r.applicant)],p)
    file.projects.push(o)
    g.energy-=6
    enqueue(g,'省級財力會商',q.name+' · 地市爭取支援',q.goal+'。'+q.risk+'。',[
      {id:'grant-'+o.id+'-first',title:'核對請示',detail:'查當期財力與分工。'}],[],o.id)
  }else{
    const o=file.projects[Number(item)],lead=holder(w,w.seats[o.lead],false)
    const actual=lead&&onDuty(g,lead)&&!businessExcluded(g,lead.id,s.place,issue(o).field)
    const source=add(g,o,'省級督辦','「'+issue(o).name+'」'+(actual?'由'+lead.name+'依實報核查，補列執行缺口。':'承辦分工暫缺，請另行會商。'),
      actual?[p.id,lead.id]:[p.id],p)
    o.reviews.push({at:t,by:p.id,source})
    if(actual)o.progress=limit(o.progress+3)
    g.energy-=5
  }
  g.visits.push(-1)
}
function signer(g:Game,o:Project){
  const q=issue(o),{w}=g
  const desks=index(w).byPlace[o.place].filter(s=>!s.party&&s.grade>=7)
  desks.sort((x,y)=>y.grade-x.grade)
  for(const desk of desks){
    const p=holder(w,desk,false)
    if(p&&onDuty(g,p)&&!conflicts(w,p.id,me(g).id)&&!businessExcluded(g,p.id,o.place,'財政')&&!businessExcluded(g,p.id,o.place,q.field))return p
  }
}
function currentRequest(g:Game,o:Project,r:Petition){
  const p=holder(g.w,g.w.seats[r.seat],false)
  if(p?.id===r.applicant&&onDuty(g,p)&&!businessExcluded(g,p.id,r.place,issue(o).field)&&
    !businessExcluded(g,p.id,r.place,'財政')&&!conflicts(g.w,p.id,o.owner))return Math.min(r.asked,100-g.locals[r.place].budget)
  return 0
}
function allocate(g:Game,o:Project,mode:string){
  const amount=Math.min(g.locals[o.place].budget,6)
  return o.requests.map((r,i)=>Math.min(currentRequest(g,o,r),
    mode==='share'?Math.floor(amount/2):mode===(i?'second':'first')?amount:0))
}
export function allocationDecision(g:Game,entry:Decision):Decision{
  const o=g.province?.projects[(entry as {file?:number}).file??-1]
  const s=authority(g),id='grant-'+(o?.id??0)+'-'
  if(!o||o.state!=='會商'||!same(g,o)||!s||!authorized(g,s,o)||businessExcluded(g,me(g).id,o.place,'財政'))return {
    ...entry,body:'原任已交接或職務受限，不能再核定這一筆支出。',facts:[],
    options:[{id:id+'handover',title:'交由現任複核',detail:'保留提議與申請原件，本次不撥款。'}]
  }
  const q=issue(o),members=available(g,s,q,true),sign=signer(g,o)
  const facts:Fact[]=[{key:'budget',label:'省級財力',value:g.locals[o.place].budget+' 點 · 本次最多 6 點'},
    {key:'board',label:'會商與核撥',value:members.length+' 名具表決權成員 · '+(sign?sign.name+'核簽':'暫無合資格核簽人')},
    ...o.requests.map((r,i)=>({key:i?'secondPetition':'firstPetition',label:location(g,r.place),value:g.w.people[r.applicant].name+'申請 '+r.asked+
      ' 點，目前財力 '+g.locals[r.place].budget+' 點，'+civicLabels[q.metric as keyof Civic]+' '+g.locals[r.place][q.metric as keyof Civic]+' 點。'}))]
  const options:Option[]=[]
  for(const method of o.requests.length>1?['first','second','share']:['first']){
    const grants=allocate(g,o,method)
    const names=o.requests.flatMap((r,i)=>grants[i]?[location(g,r.place)+' '+grants[i]+' 點']:[])
    const total=grants.reduce((a,b)=>a+b,0)
    options.push({id:id+method,title:method==='share'?'分給兩地':'優先支援'+location(g,o.requests[method==='first'?0:1].place),
      detail:names.join('、')+'。須過半同意並由政府核簽，地市自行安排執行。',cost:'通過後省級財力 −'+total+' 點',
      disabled:!sign?'政府簽批人待補或須迴避。':members.length<3?'班子不足三人。':
        !total||method==='share'&&names.length<2?'原申請已變更或無可用額度。':undefined})
  }
  options.push({id:id+'hold',title:'保留應急財力',detail:'本次不撥款，原請示及會商意見仍可查。'})
  return {...entry,facts,options}
}
export function resolveAllocation(g:Game,id:string){
  const entry=g.agenda[0],o=g.province?.projects[entry?.file??-1]
  if(!o||o.state!=='會商'||!allocationDecision(g,entry).options.some(a=>a.id===id&&!a.disabled))throw Error('財力議案已失效。')
  const how=id.split('-').at(-1)!,p=me(g)
  if(how==='handover'||how==='hold'){
    o.state='保留'
    o.decision=add(g,o,'保留財力',how==='hold'?'班子暫緩核撥，保留應急財力。':'原任已交接，請現任重新核查。',[p.id],how==='hold'?p:undefined)
    return
  }
  approveProject(g,o,how,p,authority(g)!,signer(g,o)!)
}
function approveProject(g:Game,o:Project,how:string,p:Person,s:Seat,sign:Person){
  const {w}=g,q=issue(o),members=available(g,s,q,true),grants=allocate(g,o,how)
  const own=p.id===w.player
  const clerk=assigned(g,o.lead,q)
  const total=grants.reduce((a,b)=>a+b,0),remaining=g.locals[s.place].budget-total
  o.votes=members.map(b=>{
    const figure=56+(b.field===q.field?12:0)+(how==='share'?6:0)+(own?alignment(g,b.id)*3:0)-
      (remaining<15?30:0)-(b.goal==='安穩任滿'&&remaining<25?18:0)
    return {id:b.id,yes:b.id===p.id||roll(w.seed,b.id,o.from,3100+o.id,100)<figure}
  })
  const yes=o.votes.filter(v=>v.yes).length
  const summary=o.votes.length+' 人會商，'+yes+' 人同意。'
  const panel=members.map(b=>b.id)
  if(clerk)panel.push(clerk.id)
  if(yes*2<=o.votes.length){
    o.state='保留'
    o.decision=add(g,o,'會商退回',summary+'未過半，省級財力不動。',[p.id,...panel],p)
    return
  }
  const detail=o.requests.flatMap((r,i)=>grants[i]?[location(g,r.place)+' '+grants[i]+' 點']:[]).join('、')
  o.decision=add(g,o,'專案核撥',summary+sign.name+'核撥'+detail+'。由省直承辦與地市分頭執行。',[p.id,sign.id,...panel],sign)
  o.signer=sign.id
  o.cost=total
  o.state='執行'
  g.locals[o.place].budget=remaining
  for(const [i,r] of o.requests.entries()){
    const amount=r.grant=grants[i]
    if(!amount)continue
    g.locals[r.place].budget+=amount
    const text='「'+q.name+'」已撥給'+location(g,r.place)+' '+amount+' 點，按收到的公函辦理。'
    add(g,o,'地市收訖',text,[r.applicant,p.id,sign.id])
    // 只為收到公函且知道經手人的申請人保留互動，不轉成派系、承諾或保證支持。
    if(own){
      meet(g,r.applicant,'專案撥款',amount>=4?3:1)
      recordTie(g,r.applicant,'聯辦',text)
    }
  }
}

function assigned(g:Game,seat:number,q:Topic){
  const s=g.w.seats[seat],p=holder(g.w,s,false)
  if(p&&onDuty(g,p)&&(!s.party||mayVote(p,g.w.t))&&!businessExcluded(g,p.id,s.place,q.field))return p
}
// 省直任職也能收到本職掌的具名專案，不以曾任省領導為先決條件。上級自行議決，承辦人不代班子表態。
function assignDepartment(g:Game){
  const s=authority(g),{w}=g,t=w.t
  if(!s||s.grade>=7||businessExcluded(g,me(g).id,s.place,'財政'))return
  const files=g.province?.projects.filter(o=>o.place===s.place)??[]
  if(files.some(o=>year(o.from)===year(t))||files.filter(o=>o.state==='執行').length>=2||g.locals[s.place].budget<12)return
  const prior=priority(g,s),topics=topicsFor(g,s).filter(q=>!prior||q.id===prior.topic)
  const q=topics.sort((a,b)=>Number(b.field===s.field)-Number(a.field===s.field)||
    g.locals[s.place][a.metric as keyof Civic]-g.locals[s.place][b.metric as keyof Civic])[0]
  if(!q)return
  const members=available(g,s,q,true)
  if(members.length<3)return
  const owner=members.find(p=>{
    const seat=p.seat===null?undefined:w.seats[p.seat]
    return seat&&seat.grade>=7&&seat.place===s.place&&holder(w,seat,false)===p&&portfolio(g,seat,q)&&(!seat.party||mayVote(p,t))
  })
  if(!owner)return
  const seat=w.seats[owner.seat!],requests=proposals(g,seat,q)
  if(!requests.length)return
  const current={owner:owner.id,term:owner.terms.at(-1)!.from,from:t,seat:seat.id,place:s.place,topic:q.id}
  const a=prior??{...current,source:'priority-'+s.place+'-'+year(t)}
  const o:Project={...current,source:a.source,id:g.province?.projects.length??0,requests,lead:s.id,progress:0,cost:0,
    due:t+48,state:'會商',evidence:[a.source],operators:[],reviews:[],votes:[]}
  const sign=signer(g,o)
  if(!sign)return
  const file=g.province??={annual:[],projects:[]},clerk=me(g).id
  if(!prior){
    stamp(g,a,a.source,'年度重點',location(g,s.place)+'由'+owner.name+'提請會商，以「'+q.name+'」為年度重點。',
      [clerk,...members.map(b=>b.id)],[],owner)
    file.annual.push(a)
  }
  file.projects.push(o)
  add(g,o,'地市請示',requests.map(r=>location(g,r.place)+'由'+w.people[r.applicant].name+'申請 '+r.asked+' 點').join('，')+
    '。會商「'+q.name+'」，如獲核撥由'+title(s,t)+'承辦。',[owner.id,clerk,...requests.map(r=>r.applicant)],owner)
  const share=requests.length===2&&requests[1].asked>=requests[0].asked-1
  approveProject(g,o,share?'share':'first',owner,seat,sign)
}
// 任前的建設、地市本身的財力和這一次的協調都會起作用。下屬由當期真實席位接手。
export function governanceStep(g:Game){
  const {w}=g,t=w.t
  if(w.national&&t%12===4)assignDepartment(g)
  for(const o of g.province?.projects??[]){
    // 已立案的專案沿用原題，不受新案徵集年代影響。同一期只收一份進度與支出。
    if(o.state!=='執行'||(o.through??o.from)>=t)continue
    o.through=t
    const q=issue(o),head=assigned(g,o.seat,q),desk=assigned(g,o.lead,q)
    if((o.receiver??o.owner)!==(head?.id??-1)){
      o.receiver=head?.id??-1
      add(g,o,'專案交接','「'+q.name+'」'+(head?'由'+head.name+'接續督辦。':'暫交單位保管。')+'原簽與已撥額度保留。',
        [...head?[head.id]:[],...desk?[desk.id]:[]],head)
    }
    if(t<=o.from||(t-o.from)%12)continue
    const participants=new Set<number>()
    if(head)participants.add(head.id)
    if(desk)participants.add(desk.id)
    const report:string[]=[]
    let step=0
    for(const r of o.requests){
      if(!r.grant)continue
      const local=assigned(g,r.seat,q),c=g.locals[r.place]
      if(!local||businessExcluded(g,local.id,r.place,'財政')){report.push(location(g,r.place)+'待有權承辦人接手');continue}
      participants.add(local.id)
      const fit=local.field===q.field||desk?.field===q.field
      const effort=local.goal==='爭取主政'||local.goal==='培養後進'||fit
      const extra=c.budget>=12&&effort&&c.debt<55
      const spend=Math.min(c.budget,extra?2:1)
      c.budget-=spend
      const method=!spend?'無款待辦':extra?'追加人手':c.debt>50?'調整進度':'按期推進'
      const district=regionalEffect(r.place,t,q.field)
      const progress=spend?Math.max(0,18+(extra?4:0)+(fit?2:0)+Math.round((local.skill-60)/10)+district+
        (r.grant>=r.asked?2:0)+roll(w.seed,o.id,t,r.place+633,5)-2):0
      r.work.push({by:local.id,at:t,method,change:progress})
      step+=progress*r.grant
      report.push(location(g,r.place)+local.name+method+'，實支 '+spend+' 點，完成 '+progress+' 個百分點')
    }
    const gain=Math.round(step/o.cost)+(head?1:-3)+(desk?1:-3)
    o.progress=limit(o.progress+Math.max(0,gain))
    o.operators=[...new Set([...o.operators,...participants])]
    add(g,o,'半年進度',report.join('。')+'。省級核驗累計 '+o.progress+'%。',[...participants],desk)
    if(t<o.due)continue
    const pass=o.progress>=100
    o.state=pass?'達標':'未達標'
    const metric=q.metric as keyof Civic
    const results=new Map<number,{success:boolean;lead:boolean;at:number}>()
    for(const r of o.requests){
      if(!r.grant)continue
      const c=g.locals[r.place],localSuccess=r.work.reduce((sum,x)=>sum+x.change,0)>=94
      c[metric]=limit(c[metric]+(localSuccess?5:-2))
      if(metric!=='support')c.support=limit(c.support+(localSuccess?2:-1))
      for(const item of r.work)results.set(item.by,{success:localSuccess,lead:false,at:item.at})
    }
    const former=w.people[o.owner],ownerTerm=former.terms.find(a=>a.seat===o.seat&&a.from===o.term)
    // 主持須在該職實際經手半年。先前的地方執行不能因驗收時剛接任省級職務改列主持。
    if(desk&&t-desk.terms.at(-1)!.from>=12)results.set(desk.id,{success:pass,lead:false,at:t})
    if(ownerTerm&&Math.min(t,ownerTerm.to??t)-o.from>=12)
      results.set(o.owner,{success:pass,lead:true,at:o.from})
    if(head&&head.id!==o.owner&&t-head.terms.at(-1)!.from>=12)results.set(head.id,{success:pass,lead:true,at:t})
    for(const [id,{success,lead,at}] of results){
      const p=w.people[id]
      if(!p.death)recordResult(p,t,q.field,success,lead,lead?'組織協調':undefined,at)
    }
    const c=g.locals[o.place]
    c[metric]=limit(c[metric]+(pass?3:-2))
    c.stability=limit(c.stability+(pass?1:-1))
    add(g,o,'省級驗收','「'+q.name+'」'+o.state+'。原提案人'+former.name+'，'+(head?'現任'+head.name:'主持席待補')+
      '。按實際經手期限、地方執行及驗收結果分列考察，原簽可回查。',
      [...participants,...results.keys(),...(!former.death?[o.owner]:[])],head)
  }
}
// 已核驗、與職缺相符的成績才隨履歷帶走。接辦一兩個半月不能認領整案功勞。
export function provinceEvidence(g:Game,id:number,seat:number){
  const {w}=g
  let value=0
  for(const o of g.province?.projects??[]){
    if(o.state!=='達標'||o.due<=w.t-72||o.due>w.t)continue
    const term=w.people[id]?.terms.find(a=>a.seat===o.seat&&a.from<o.due&&(a.to??o.due)>o.from)
    const lead=term&&Math.min(o.due,term.to??o.due)-Math.max(o.from,term.from)>=12
    const assigned=o.requests.some(r=>r.work.filter(x=>x.by===id&&x.change>0).length>=2&&
      r.work.reduce((sum,x)=>sum+x.change,0)>=94)
    const clerk=o.operators.includes(id)&&w.people[id]?.terms.some(a=>a.seat===o.lead&&
      Math.min(o.due,a.to??o.due)-Math.max(o.from,a.from)>=12)
    if(lead||assigned||clerk)value=Math.max(value,(lead?3:1)+Number(issue(o).field===w.seats[seat].field))
  }
  return value
}
