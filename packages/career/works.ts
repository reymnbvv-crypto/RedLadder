// 地方專案由任職地持有。席位交接只更換現任分工，原議、經手及其後回查均保留。
import topics from '../../data/scenarios/policy.json' with {type:'json'}
import stories from '../../data/scenarios/works.json' with {type:'json'}
import {committee,conflicts,holder,index,local,provincial,parentOf,recordResult,type Person} from './officials.ts'
import {mayServe,mayVote} from './officials/model.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {jointWork,speaker} from './network.ts'
import {officer,record,tenure,type Tenure,unit} from './events.ts'
import {baseRegions,isCentral,regionActive,regionalEffect,regionKey} from './officials/regions.ts'
import {businessExcluded} from './interests.ts'
import type {Civic,Society} from './society.ts'
import {civicLabels,balance} from './api.ts'
import {limit,roll,year} from './time.ts'
import {type Contract,award,siteDecision,siteTest,monitorSite,acknowledgeWarning,routineResponse} from './workRisk.ts'
export {acknowledgeWarning}

// 收文時的原件隨本案歸檔。只有查核後才能在玩家畫面顯示隱情。
export type Original={
  serial:number;at:number;place:number;topic:number;seat:number;local:Civic;fault:boolean;checked?:number
}
export type Work={
  id:number;place:number;topic:number;from:number;end:number;plan:number;cost:number;loan:number
  author:number;chair:number;original:number;desk:number;manager:number;executor:number
  yes:number;total:number;opposed?:number;fault:boolean;progress:number;quality:number
  // 僅發生換人才記錄。日期、接手主責人、承辦人
  transfers?:[number,number,number][];originalFile?:Original
  recusals?:{id:number;source:string}[]
  // 附條件驗收保留署名原件，結案時另記職權是否仍有效及實測是否達標。
  concession?:{by:number;source:string;effective?:boolean;met?:boolean}
  warned?:number;response?:'修正'|'協調'|'照舊';done?:number;pass?:boolean;later?:boolean
  handled?:{at:number;person:number;notice:number;omitted:boolean};inspection?:string
  contract?:Contract
  player?:{from:number;role:string;proposed?:number;checked?:number;direct?:boolean;assigned?:number
    badFit?:boolean;supervised?:number;ignored?:boolean;alert?:number;informed?:number;backed?:number;reviewHost?:Tenure
    consulted?:boolean;follow?:boolean;advice?:string;led?:boolean;ledAt?:number;ordered?:number;staffed?:number;marks:[number,string][]}
}
export const topicOf=(v:Work)=>topics[v.topic]
export function story(v:Work){
  const d=stories[topicOf(v).id as keyof typeof stories]
  // 主管或班子可能改案。只認核定方案，地方財力借款不能作為借糧憑據。
  return 'byPlan' in d?{...d,turn:d.byPlan[v.plan]?.turn??d.turn}:d
}
export const concern=(v:Work)=>v.fault?story(v).find:story(v).clear
export const hiddenRisk=(s:Society,place:number,i:number)=>roll(s.w.seed,place,s.w.t,350+i,100)<44+s.locals[place].debt/5
const metric=(i:number)=>topics[i].metric as keyof Civic
const onDuty=(s:Society,p:Person)=>p.supervision?.at!==s.w.t&&(!s.w.national||
  (!s.w.seats[p.seat!].party||mayVote(p,s.w.t))&&!inspectionPost(s,p.id))
export const inOffice=(s:Society,id:number,place:number)=>{
  const {w}=s,p=w.people[id],a=p?.seat==null?null:w.seats[p.seat]
  return !!a&&a.place===place&&holder(w,a,false)===p&&onDuty(s,p)
}
// 技術督辦不等於可新增開支。調整財政分工後仍可辦其他業務，不改寫已發生的干預或迴避原件。
export const workFunds=(s:Society,id:number,place:number)=>!s.w.national||!businessExcluded(s,id,place,'財政')
// 交流人員只能向帶教席提意見。兩邊的原職與分工都須有效，沒有帶教人時不借用旁人名義。
export function workOffice(s:Society,p:Person,place:number){
  const {w}=s,a=p.assignment
  if(isCentral(place)||!regionActive(place,w.t))return
  if(!a)return inOffice(s,p.id,place)?p:undefined
  const home=p.seat===null?undefined:w.seats[p.seat],term=p.terms.at(-1),seat=w.seats[a.seat]
  if(!home||home.person!==p.id||term?.seat!==home.id||term.from>w.t||(term.to??Infinity)<=w.t||
    (home.closedAt??Infinity)<=w.t||p.retire<=w.t||!mayServe(p,w.t)||!onDuty(s,p)||
    a.from>w.t||a.until<=w.t||a.place!==place||seat?.place!==place||seat.party&&!mayVote(p,w.t))return
  const host=holder(w,seat,false)
  if(host&&host!==p&&!conflicts(w,p.id,host.id)&&onDuty(s,host))return host
}
export function localTeam(s:Society,place:number){
  const team:Person[]=[]
  for(const seat of index(s.w).byPlace[place]){
    const p=holder(s.w,seat,false)
    if(p&&onDuty(s,p))team.push(p)
  }
  return team
}
export const isRecused=(s:Society,id:number,work:number)=>{
  const v=s.works[work]
  return !!v&&(!!v.recusals?.some(r=>r.id===id)||id===s.w.player&&businessExcluded(s,id,v.place,topicOf(v).field))
}
export function recuseWork(s:Society,id:number,work:number,source:string){
  const v=s.works[work],fact=s.book.facts[source]
  if(!v||!s.w.people[id]||!fact?.actors.includes(officer(id)))throw Error('請核對工程、迴避人與申報原件。')
  if(isRecused(s,id,work))return
  ;(v.recusals??=[]).push({id,source})
  if(v.done!==undefined)return
  if(v.player&&s.w.player===id){
    v.player.direct=false
    v.player.marks.push([s.w.t,'申報迴避，後續分工、查核和驗收交由其他人處理。'])
  }
  if(v.manager===id||v.executor===id)handover(s,v)
}
export function currentSignature(s:Society,id:number,source:string){
  const p=s.w.people[id],original=s.book.facts[source]?.office
  if(p?.seat==null||!original||holder(s.w,s.w.seats[p.seat],false)!==p)return false
  const now=tenure(s.w,p)
  return !!now&&now.holder===original.holder&&now.seat===original.seat&&now.region===original.region&&
    now.from===original.from&&now.tour===original.tour
}
export const canDirect=(s:Society,v:Work,p:Person)=>{
  if(p.supervision||!inOffice(s,p.id,v.place)||isRecused(s,p.id,v.id)||
    v.done!==undefined&&!workFunds(s,p.id,v.place)||
    p.id===s.w.player&&businessExcluded(s,p.id,v.place,topicOf(v).field))return false
  const a=s.w.seats[p.seat!]
  return !!a.chief&&!provincial(v.place)||
    (a.field===topicOf(v).field||a.field==='綜合'&&a.chief)&&p.grade>=(local(v.place)?2:4)
}
export function operatives(s:Society,v:Work,manager:Person){
  const {w}=s,team=localTeam(s,v.place),office=w.seats[manager.seat!]
  return team.filter(p=>{
    const a=w.seats[p.seat!]
    return p.grade<manager.grade&&!conflicts(w,manager.id,p.id)&&!a.chief&&!isRecused(s,p.id,v.id)&&
      (office.chief&&!provincial(v.place)||a.field===office.field||a.field===topicOf(v).field&&office.chief)
  })
}
const active=(s:Society,place:number)=>s.works.filter(v=>!v.done&&v.place===place)
export function selectTopic(s:Society,place:number,lead:Person,player=false,priority?:string){
  const {w}=s,q=s.locals[place],t=w.t
  const recent=s.works.filter(v=>v.place===place).slice(-5)
  const seen=player?s.works.filter(v=>v.player?.consulted):[]
  const running=active(s,place)
  const score=(i:number)=>{
    const a=topics[i]
    const pressure=a.metric==='budget'?q.debt/3:0
    return 100-q[metric(i)]+pressure+(a.field===lead.field?24:0)+(priority===a.field?28:0)+
      (lead.goal==='爭取主政'&&a.metric==='work'?18:0)+(lead.goal==='安穩任滿'&&a.metric==='safety'?16:0)
      -recent.filter(v=>v.topic===i).length*70-seen.filter(v=>v.topic===i).length*220+roll(w.seed,i+place*20,t,316,35)
  }
  return topics.map((a,i)=>({a,i,value:score(i)})).filter(({a,i})=>a.from<=year(t)&&a.to>=year(t)&&
    !running.some(v=>v.topic===i)&&(!player||!businessExcluded(s,lead.id,place,a.field)))
    .sort((a,b)=>b.value-a.value||a.i-b.i)[0]?.i
}
export const planCost=(plan:number)=>[4,7,2][plan]
export const planDebt=(plan:number)=>[7,0,2][plan]
// 地方財力與地方債務是 0～100 指標。缺口另借，工程實借額可超過債務指標的剩餘刻度。
export const rectificationCost=5
export function workFunding(q:Civic,required:number,borrowing=0){
  const cost=Math.min(q.budget,required),loan=borrowing+required-cost
  return {cost,loan,budget:q.budget-cost,debt:limit(q.debt+loan)}
}
export function fundingText(q:Civic,required:number,borrowing=0){
  const {loan,budget,debt}=workFunding(q,required,borrowing)
  const funds=balance(civicLabels.budget,q.budget,budget)
  return loan?funds+' · 借款 '+loan+' 點（'+balance(civicLabels.debt,q.debt,debt)+'）':funds
}
export function spendOnWork(s:Society,v:Work,required:number){
  const q=s.locals[v.place],funds=workFunding(q,required)
  q.budget=funds.budget;q.debt=funds.debt;v.cost+=funds.cost;v.loan+=funds.loan
}
export function planEffect(q:Civic,plan:number){
  const metric=(['work','safety','support'] as const)[plan]
  return {metric,target:limit(q[metric]+(plan===0?3:2))}
}
// 有公議阻力的方案會被縮減。沒有表態的玩家不被記入自動表決。
export function launch(s:Society,place:number,topic:number,author:Person,plan:number,proposal?:Original,preset=false){
  const {w}=s,t=w.t,q=s.locals[place],team=localTeam(s,place),field=topics[topic].field
  if((proposal||author.id===w.player)&&w.player!==null&&(businessExcluded(s,w.player,place,field)||!workFunds(s,w.player,place)))
    throw Error('業務已申報迴避，請將來文退回辦公室。')
  if(proposal&&w.national){
    const p=w.player===null?undefined:w.people[w.player],desk=p&&workOffice(s,p,place)
    if(!p||!desk||proposal.place!==place||proposal.topic!==topic||proposal.seat!==(p.assignment?.seat??p.seat)||
      !team.includes(author)||conflicts(w,p.id,author.id)||
      (p.assignment?author!==desk:p.grade<(local(place)?2:4)?author.grade<=p.grade:author!==p))
      throw Error('工程送議分工或簽發人已變。')
  }
  const staff=team.filter(p=>p.id!==w.player&&!conflicts(w,author.id,p.id))
  if(!staff.length)throw Error('承辦分工待補。')
  const head=staff.find(p=>w.seats[p.seat!].chief&&!w.seats[p.seat!].party)??staff.reduce((a,b)=>a.grade>b.grade?a:b)
  const board=committee(w,place).filter(p=>!conflicts(w,author.id,p.id)&&(p.id!==w.player||proposal!==undefined))
  const voters=board.length>=3?board:staff.filter(p=>p.grade>=4).slice(0,7)
  const support=voters.filter(p=>p===author||p.id===w.player||
    50+speaker(s,p.id,author.id)*10+(p.field===field?12:0)+(plan===0?(p.goal==='爭取主政'?16:-q.debt/3):plan===1?(q.budget<20?-25:7):5)
      >=roll(w.seed,p.id,t,320+topic,100))
  const approved=2*support.length>voters.length
  const decision=approved?plan:plan===0?1:2
  const {cost,loan,budget,debt}=workFunding(q,planCost(decision),planDebt(decision))
  const operator=staff.filter(p=>p!==head&&p.grade<head.grade).sort((a,b)=>
    Number(w.seats[b.seat!].field===field)-Number(w.seats[a.seat!].field===field)||b.grade-a.grade||b.skill-a.skill)[0]??author
  const v:Work={id:s.works.length,place,topic,from:t,end:t+[36,48,42][decision],author:author.id,chair:head.id,desk:head.seat!,
    manager:head.id,original:operator.id,executor:operator.id,plan:decision,cost,loan,yes:support.length,total:voters.length,opposed:voters.find(p=>!support.includes(p))?.id,
    progress:0,quality:0,fault:proposal?.fault??hiddenRisk(s,place,topic)}
  if(proposal)v.originalFile=proposal
  // 玩家以在任主官身分正式提案才接手監督，基層擬稿不會取得主官權。
  if(proposal!==undefined&&canDirect(s,v,w.people[w.player!])){
    const p=w.people[w.player!]
    v.manager=p.id;v.desk=p.seat!
    if(w.seats[p.seat!].chief&&!w.seats[p.seat!].party)v.chair=p.id
  }
  q.budget=budget;q.debt=debt
  const {metric,target}=planEffect(q,decision)
  q[metric]=target
  if(!preset)award(s,v)
  s.works.push(v)
  return v
}
function propose(s:Society,place:number,preset:boolean){
  const {w}=s,t=w.t,q=s.locals[place]
  const minimum=local(place)?2:4
  let author:Person|undefined,best=-Infinity
  for(const seat of index(w).byPlace[place]){
    if(seat.person===null||seat.person===w.player)continue
    const p=w.people[seat.person]
    if(p.grade<minimum||holder(w,seat,false)!==p||!onDuty(s,p))continue
    const score=p.ambition/4+(p.goal==='爭取主政'?11:0)+roll(w.seed,p.id,t,313,60)
    if(score>best||score===best&&author&&p.id<author.id){author=p;best=score}
  }
  if(!author)return
  const proposer=author.id
  if(!localTeam(s,place).some(p=>p.id!==w.player&&!conflicts(w,proposer,p.id)))return
  const i=selectTopic(s,place,author)
  if(i===undefined)return
  const mode=q.debt>52||q.budget<14?2:author.goal==='爭取主政'||author.ambition>74?0:
    author.goal==='專業深耕'||author.goal==='安穩任滿'?1:roll(w.seed,place,t,315,3)
  launch(s,place,i,author,mode,undefined,preset)
}
export function handover(s:Society,v:Work){
  const {w}=s
  let supervising=holder(w,w.seats[v.desk],false)
  // 迴避只針對本人與本案。先由同地有權者代管，原職的下一任仍能正常接手。
  if(supervising&&(!onDuty(s,supervising)||isRecused(s,supervising.id,v.id))){
    supervising=localTeam(s,v.place).filter(p=>p.id!==w.player&&p.id!==v.executor&&
      canDirect(s,v,p)&&!conflicts(w,p.id,v.executor)).sort((a,b)=>b.grade-a.grade||a.id-b.id)[0]
  }
  const lost=!inOffice(s,v.executor,v.place)||isRecused(s,v.executor,v.id)||supervising?.id===w.player&&conflicts(w,w.player,v.executor)
  const old=v.manager
  if(!supervising&&old>=0&&!isRecused(s,old,v.id)&&s.w.people[old].seat===v.desk&&inOffice(s,old,v.place)&&!lost)return
  if(supervising)v.manager=supervising.id
  else v.manager=-1
  if(lost){
    const staff=localTeam(s,v.place).filter(p=>p.id!==w.player&&p.id!==v.manager&&!conflicts(w,v.manager,p.id)&&!isRecused(s,p.id,v.id))
    const fit=staff.filter(p=>w.seats[p.seat!].field===topicOf(v).field)
    v.executor=(fit.length?fit:staff).sort((a,b)=>b.grade-a.grade||a.id-b.id)[0]?.id??-1
  }
  if(old!==v.manager||lost){
    ;(v.transfers??=[]).push([w.t,v.manager,v.executor])
    if(v.player?.direct&&v.manager!==w.player){
      v.player.direct=false
      v.player.marks.push([w.t,'離任，親辦權交回現職。原分工仍列入考察。'])
    }
  }
}
export function mitigate(s:Society,v:Work,mode:NonNullable<Work['response']>,by=v.manager){
  if(v.response)return
  const q=s.locals[v.place]
  v.response=mode
  if(v.warned!==undefined&&by>=0){
    const player=by===s.w.player,warning=acknowledgeWarning(s,v,by)
    const notice=warning?s.book.facts[warning].at:player?v.player?.alert??s.w.t:s.w.t
    const omitted=player?!!v.player?.ignored:mode==='照舊'
    v.handled={at:s.w.t,person:by,notice,omitted}
    if(mode!=='照舊'||omitted)siteDecision(s,v,by)
  }
  if(mode==='修正'){
    spendOnWork(s,v,rectificationCost)
    v.quality+=16
    v.end+=6
  }else if(mode==='協調'){
    v.quality+=(s.w.people[v.executor]?.trust??0)>=58?10:1
    q.work=limit(q.work-1)
  }else {v.quality-=8;q.work=limit(q.work+2)}
}
const risky=(v:Work)=>v.fault&&story(v).weak===v.plan
function mark(p:Person|undefined,s:Society,v:Work,ok:boolean,lead:boolean,at:number,severity=1){
  if(!p)return
  recordResult(p,s.w.t,topicOf(v).field,ok,lead,undefined,at,
    ok&&p.id===s.w.player&&v.player&&v.done===s.w.t?{kind:'work',id:v.id}:undefined)
  if(p.seat===null)return
  p.merit=limit(p.merit+(ok?(lead?3:2):-2*severity))
  p.trust=limit(p.trust+(ok?1:-severity))
}
export function responsibility(v:Work){
  const p=v.player
  if(!p)return ''
  if(v.pass&&!p.led&&p.assigned===undefined&&!p.consulted&&p.supervised===undefined)return '交接在冊，依實際分工記功'
  if(v.pass)return p.led?'親辦主責，驗收記功':p.assigned!==undefined?'選人與督辦有功，承辦分記實績':p.consulted?'原議建議列入考察':'協辦記功'
  if(p.ignored)return '收到警報未處置，負監督責任'
  if(p.badFit&&!p.supervised)return '派用經驗不足且未覆核，負選人責任'
  if(p.proposed===v.plan&&risky(v)&&p.checked===v.from)return '已知隱患仍採原議，負決策責任'
  if(p.led)return '親自主持，須說明執行缺口及已辦的補救'
  if(p.supervised||p.informed)return '曾查核並追蹤，免負失察責任'
  return p.consulted?'原議評估不足，列入考察':'未經手該項決策，無額外歸責'
}
// 當時的簽署人與後來接任者分開。工程財力點沒有可核定的現金折價，不能拿來定罪或推算量刑。
function inspection(s:Society,v:Work,failed:boolean,later=false){
  if(!failed||!v.handled&&!v.concession&&!v.player)return
  const {w}=s,r=v.handled,p=v.player,site=unit('工程查驗')
  const persons=new Set([r?.person,v.concession?.by])
  if(p&&(p.ignored||p.supervised!==undefined||p.informed!==undefined)&&w.player!==null)persons.add(w.player)
  for(const subject of persons){
    if(subject===undefined||subject<0)continue
    const owner=subject===w.player,manager=r?.person===subject?r:undefined
    const followed=owner&&(p?.supervised!==undefined||p?.informed!==undefined)
    const omitted=owner?!!p?.ignored&&!followed:!!manager?.omitted
    const noticeAt=owner?p?.alert??manager?.notice:manager?.notice
    const incident=omitted&&v.fault&&risky(v)&&v.progress<65
    const kind=later?'任後回查':incident?'工程事故':'工程未達標'
    // 保留施工期一般事故。重大程度及現金損失須另憑實際毀損和受影響範圍核定。
    const who=officer(subject),id='work-'+v.id+'-'+subject,actors=[who,site]
    const source=v.concession?.source,links=source?[source]:[]
    const at=manager?.at??(source&&v.concession?.by===subject?s.book.facts[source]?.at:undefined)??noticeAt??w.t
    const address={subject,work:v.id,place:regionKey(v.place),office:tenure(w,w.people[subject],at)}
    const label='「'+story(v).name+'」'
    if(later&&s.book.facts[id])links.push(id)
    if(followed&&!s.book.facts[id+'-check']){
      const date=p!.supervised??p!.informed!
      record(s,{...address,office:tenure(w,w.people[subject],date),id:id+'-check',at:date,kind:'工程追蹤',actors,
        text:label+'經手人有查核或向上反映的紀錄。'},actors)
    }
    if(s.book.facts[id+'-check'])links.push(id+'-check')
    record(s,{...address,id:id+(later?'-later':''),at:w.t,kind,actors,links,issue:'失職',
      conduct:{role:manager?'主責':v.concession?.by===subject?'簽辦':'督辦',noticeAt,omitted,grave:false},
      text:label+kind+'。'+(omitted?'收到警報後仍維持原案，待調閱當時責任分工。':'需依原卷核對當時分工和處置。')},[site])
    if(!later)v.inspection=id
  }
}
// 工程達標才產生經濟收益。按竣工地及驗收時的產業、交通等條件，另看本局配套與債務負擔。
function economicGain(s:Society,v:Work,q:Civic){
  if(!s.w.national)return 4
  const base=regionalEffect(v.place,s.w.t,topicOf(v).field)
  const capacity=q.economy+q.service+q.budget-q.debt
  const backing=capacity>=165?1:capacity<80?-1:0
  return 4+Math.max(-3,Math.min(3,base+backing))
}
function finish(s:Society,v:Work){
  const {w}=s,q=s.locals[v.place],a=w.people[v.author],b=w.people[v.executor]
  const score=v.quality+v.progress-(risky(v)?18:0)-(v.response==='照舊'?6:0)
  const met=score>=105,opinion=v.concession
  if(opinion){
    opinion.met=met
    opinion.effective=currentSignature(s,opinion.by,opinion.source)&&canDirect(s,v,w.people[opinion.by])
  }
  const ok=met||!!opinion?.effective&&score>=95
  v.pass=ok;v.done=w.t
  siteTest(s,v)
  if(!v.contract?.opening||v.progress<65)inspection(s,v,!met)
  const key=metric(v.topic)
  // 署名能改變臨界案件的驗收結論，不能抹除地方實際承擔的損失。
  q.economy=limit(q.economy+(met?economicGain(s,v,q):-3));q[key]=limit(q[key]+(met?9:-7))
  q.support=limit(q.support+(met?4:-5));q.stability=limit(q.stability+(met?3:-4))
  if(!met)q.debt=limit(q.debt+4)
  if(met&&['debt','audit'].includes(topicOf(v).id))q.debt=limit(q.debt-8)
  // 正式官場分開原議與實際主持。原議人保留成績及責任，不能只憑署名取得主持紀錄。
  const distinguish=w.national&&w.difficulty!==undefined
  const roles=new Set([v.author,v.manager,v.executor])
  for(const id of roles){
    if(id===w.player||id<0)continue
    if(!ok&&id===v.manager&&v.response==='修正'&&id!==v.author&&id!==v.executor)continue
    // 本季由交接後的主責與承辦實際推進。只負責原議者按原簽入卷。
    const at=id===v.manager||id===v.executor?w.t:v.from
    mark(w.people[id],s,v,ok,id!==v.executor&&(!distinguish||id===v.manager),at)
  }
  if(v.player&&w.player!==null){
    const p=v.player,severe=p.ignored||p.badFit&&!p.supervised||p.checked===v.from&&risky(v)&&p.proposed===v.plan
    const decision=p.consulted||p.led||p.assigned!==undefined
    if(ok?decision||p.supervised!==undefined:severe||p.led||p.consulted&&!p.supervised&&!p.informed){
      const lead=!!p.led||p.assigned!==undefined||!distinguish&&v.author===w.player
      // 查驗或交回日常督辦不能把早年的原議、委派改作新職主持。
      const at=lead?Math.max(p.ledAt??p.from,p.staffed??p.from):distinguish&&p.consulted?p.from:p.supervised??p.from
      mark(w.people[w.player],s,v,ok,lead,at,severe?2:1)
    }
  }
  if(b&&a!==b&&a.id!==w.player&&b.id!==w.player&&!conflicts(w,a.id,b.id))jointWork(s,a,b,ok)
}
function followUp(s:Society,v:Work){
  const {w}=s,q=s.locals[v.place],maintenance=q.budget+q.stability/2-q.debt/3
  const service=v.contract?.service?.mode
  const ok=v.later=!v.contract?.damage&&maintenance+((v.concession?.met??v.pass)?30:0)+(v.response==='修正'?8:0)+
    (service==='停用檢修'?26:service==='限制使用'?8:0)>=35+roll(w.seed,v.id,w.t,362,50)
  if(!v.contract?.opening)inspection(s,v,!ok,true)
  q[metric(v.topic)]=limit(q[metric(v.topic)]+(ok?4:-5))
  q.budget=limit(q.budget+(ok?3:-2));q.debt=limit(q.debt+(ok?-1:3))
  if(!local(v.place)){
    for(const [i,c] of s.locals.entries())if(i!==v.place&&parentOf(i)===v.place)c[metric(v.topic)]=limit(c[metric(v.topic)]+(ok?2:-1))
  }
  if(v.pass!==ok){
    const owner=w.people[v.author]
    if(owner.id!==w.player||v.player?.consulted)mark(owner,s,v,ok,false,v.from)
  }
}
function quarter(s:Society,v:Work){
  const {w}=s,t=w.t
  handover(s,v)
  const b=w.people[v.executor],manager=w.people[v.manager]
  const skill=(b?.skill??10)+(b?.field===topicOf(v).field?9:0)+(manager?.trust??0)/5
  const pace=v.plan===0?17:v.plan===1?13:15
  v.progress=limit(v.progress+pace+Math.floor((skill-78)/9)+roll(w.seed,v.id,t,356,5)-2)
  v.quality+=Math.floor((skill-82)/10)+roll(w.seed,v.id,t,357,7)-3
  if(!v.warned&&t>=v.from+12&&(v.fault||v.progress<26||s.locals[v.place].debt>=50))v.warned=t
  if(v.warned&&!v.response&&manager)acknowledgeWarning(s,v,manager.id)
  if(v.warned&&!v.response&&t>=v.warned+6){
    const mode=manager&&v.contract?routineResponse(s,v,manager):
      manager&&manager.integrity>=65&&s.locals[v.place].budget>=8?'修正':(manager?.trust??0)>60?'協調':'照舊'
    mitigate(s,v,mode==='修正'&&manager&&!workFunds(s,manager.id,v.place)?'協調':mode)
  }
  if(t>=v.end)finish(s,v)
}
export function advanceWorks(s:Society,preset=false){
  const t=s.w.t
  for(const v of s.works){
    if(!v.done)quarter(s,v)
    else if(v.later===undefined){
      if(v.contract?.opening)monitorSite(s,v)
      if(t>=v.done+48)followUp(s,v)
    }
  }
  const player=s.w.player===null?null:s.w.people[s.w.player]
  const here=player?.assignment?.place??(player?.seat!=null?s.w.seats[player.seat].place:undefined)
  for(const [i,q] of s.locals.entries()){
    if(isCentral(i)||!regionActive(i,t))continue
    if(t%12===0){
      const pay=Math.min(q.debt,q.budget>15?2:1)
      q.debt-=pay
      q.budget=limit(q.budget+5+Math.trunc((q.economy-50)/14)-pay-Math.floor(q.debt/24))
      q.stability=limit(q.stability+(q.work+q.support>=100?1:-1)-Number(q.debt>60))
      for(const k of ['economy','budget','safety','support','work','service','stability'] as const)
        q[k]=limit(q[k]+Math.round((46-q[k])*.14))
    }
    // 外地保留跨任期重點工程；任職地、核心區與基層仍按年度提案。
    const interval=i<baseRegions.length||local(i)||here===i?24:96
    if(t%interval===6*(i%(interval/6))&&active(s,i).length<3)propose(s,i,preset)
  }
}
