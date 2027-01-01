import {type Action} from '../../../packages/career/api.ts'
import {biography} from '../../../packages/career/biography.ts'
import {eventType} from '../../../packages/career/eventTypes.ts'
import {pending,step,summary} from '../../../packages/career/game.ts'
import type {Game} from '../../../packages/career/life.ts'
import {gradeName,placeName,title} from '../../../packages/career/officials.ts'
import {centralDuties} from '../../../packages/career/officials/centralService.ts'
import {home,me} from '../../../packages/career/society.ts'
import {age,date,dayLabel} from '../../../packages/career/time.ts'
import {hash,observe,type Period} from './policy.ts'

export const digest=(data:unknown)=>hash(JSON.stringify(data))
type Offer={
  at:number;grade:number;next:number;seat:number;kind:string;accepted:boolean;since?:number
  decision:number;start:number;initial:number;gap?:number;repeated?:boolean
  verified?:number[];winner?:number;procedure?:string
}
function contests(g:Game,offers:Offer[]){
  const p=me(g),rounds=offers.map(o=>{
    const {seat,since,start,decision,verified,winner,procedure}=o
    const arrived=p.terms.some(q=>q.seat===seat&&q.assessed===since&&q.decided===decision&&q.from===start)
    const rival=verified?.includes(p.id)?verified.length-1:undefined
    const s=g.w.seats[seat],label=placeName(s.place,decision)+' '+title(s,decision)
    const notice=g.log.find(r=>r.kind==='落選'&&r.date===date(decision)&&r.text.startsWith(label))
    const loss=notice?.text.slice(label.length)
    const outcome=!o.accepted?'未參評':arrived?'到任':
      loss?.startsWith('資格複核未通過')?'資格複核未過':loss?.startsWith('暫未表決')?'暫未表決':
      loss?.startsWith('未形成任用決定')?'未形成決定':loss?.startsWith('考察結束')||
      rival!==undefined&&winner!==undefined&&winner!==p.id?'比較落選':
      winner===p.id?'交接未成':'待核'
    return {...o,label,rival,outcome,upper:winner!==undefined&&!!procedure?.startsWith('上級協調後')}
  })
  const counts=(kind:string)=>{
    const rows=rounds.filter(o=>o.kind===kind)
    return {offers:rows.length,accepted:rows.filter(o=>o.accepted).length,
      single:rows.filter(o=>o.initial===1).length,alone:rows.filter(o=>o.rival===0).length,
      competition:rows.filter(o=>o.rival).length,upper:rows.filter(o=>o.upper).length,
      repeated:rows.filter(o=>o.repeated).length,arrived:rows.filter(o=>o.outcome==='到任').length,
      lost:rows.filter(o=>o.outcome==='比較落選').length}
  }
  return {promotion:counts('提拔'),lateral:counts('平調'),rounds}
}

function timeline(g:Game){
  const w=g.w,p=me(g)
  const terms=p.terms.map(q=>{
    const s=w.seats[q.seat]
    return {...q,grade:s.grade,post:placeName(s.place,q.from)+' '+title(s,q.from),age:age(p.birth,q.from)}
  })
  const stays:{grade:number;from:number;until:number;age:number;duration:number;label:string}[]=[]
  for(const q of terms){
    const prev=stays.at(-1),until=q.to??w.t
    if(prev&&prev.grade===q.grade&&q.from===prev.until){prev.until=until;prev.duration=until-prev.from}
    else stays.push({grade:q.grade,from:q.from,until,age:q.age,duration:until-q.from,label:gradeName(q.grade,q.from)})
  }
  const all=w.leadership?.terms??[]
  const leadership=all.filter(q=>q.person===p.id).map(q=>{
    const next=all.find(a=>a.office===q.office&&a.from===q.to&&a.seat===q.seat)
    return {...q,previous:q.predecessor===undefined?undefined:w.people[q.predecessor]?.name,
      next:next&&{id:next.person,name:w.people[next.person].name}}
  })
  return {terms,stays,longest:stays.slice().sort((a,b)=>b.duration-a.duration)[0],tours:p.tours,
    central:p.central?.map(q=>({...q,date:dayLabel(q.fromDay)})),leadership,
    secretary:leadership.filter(x=>x.office==='總書記'),history:g.centre?.history.filter(q=>q.outcome)}
}

// 下列記錄只在策略選妥命令後採集。案件、家計與職務以人物編號交叉核對。
function snapshot(g:Game){
  const p=me(g),f=home(g)
  return {at:g.w.t,age:age(p.birth,g.w.t),id:p.id,seat:p.seat,role:centralDuties(g.w,p),
    health:g.health,energy:g.energy,merit:p.merit,skill:p.skill,trust:p.trust,
    family:{id:f.id,spouse:f.spouse?.name,children:f.children.slice(),cash:f.cash,debt:f.debt,harmony:f.harmony},
    files:(g.cases.byPerson[p.id]??[]).map(id=>{
      const c=g.cases.files[id]
      return {id,at:c.at,stage:c.stage,closed:c.closed}
    })}
}
export function recorder(g:Game){
  const w=g.w,p=me(g),periods:Period[]=[],offers:Offer[]=[]
  const events:Record<string,Record<string,number>>={}
  const keyChoices:{at:number;index:number;title:string;choice:string;id:string;detail?:string}[]=[]
  const marks=[{index:0,...snapshot(g)}]
  const start={...w.totals,vacancies:w.totals.vacancies.length}
  let nextYear=w.t+24
  function execute(a:Action,index:number){
    const t=w.t,d=a.type==='choose'?pending(g):null
    if(d&&a.type==='choose'){
      const type=eventType(d)||d.kind
      const group=centralDuties(w,p)||String(p.seat===null?'離職或待職':p.grade)
      const row=events[group]??={}
      row[type]=(row[type]??0)+1
      if(a.id.startsWith('high-')||type==='career.congress'||type==='career.review'||type.startsWith('case.'))
        keyChoices.push({index,at:t,title:d.title,id:a.id,choice:d.options.find(o=>o.id===a.id)!.title,
          detail:a.id.startsWith('high-')?d.body:undefined})
    }
    const offer=d?.kind==='組織徵詢'?w.offer:null
    const contest=offer&&w.seats[offer.seat].opening?.contest
    const seat=a.type==='advance'?w.pending.find(i=>{
      const c=w.seats[i].opening?.contest
      return c?.answer==='accept'&&c.decision>t&&c.candidates.some(v=>v.id===p.id)
    }):undefined
    const hearing=seat===undefined?undefined:w.seats[seat].opening?.contest
    const roles=w.leadership?.terms.length,before=p.terms.length,central=p.central?.length,exit=p.departure
    step(g,a,a.type==='advance'?()=>observe(g,periods):undefined)
    if(a.type==='advance'&&w.t<=t)throw Error('推進後日期未變')
    if(offer&&!w.offer&&contest&&(offer.kind==='平調'||offer.kind==='提拔')){
      const {kind,seat,decision}=offer
      const prior=offers.findLast(o=>o.kind===kind&&o.grade===p.grade)
      const gap=prior?t-prior.at:undefined
      offers.push({at:t,grade:p.grade,next:w.seats[seat].grade,seat,kind,decision,
        initial:offer.candidates.length,since:contest.since,start:contest.requestedStart??offer.start,
        accepted:contest.answer==='accept',gap,repeated:gap!==undefined&&gap===prior?.gap})
    }
    if(hearing&&hearing.decision<=w.t){
      const o=offers.findLast(r=>r.seat===seat&&r.since===hearing.since&&r.decision===hearing.decision)
      if(o){
        o.verified=hearing.candidates.filter(c=>c.verified!==undefined).map(c=>c.id)
        o.winner=hearing.winner
        if(o.winner!==undefined)o.procedure=hearing.procedure
      }
    }
    if(nextYear<=w.t||before!==p.terms.length||central!==p.central?.length||exit!==p.departure||g.ended||
      roles!==w.leadership?.terms.length&&p.central?.length){
      if(nextYear<=w.t)nextYear=w.t+24
      marks.push({index:index+1,...snapshot(g)})
    }
  }
  function finish(){
    if(!g.ended||!p.death)throw Error('未取得死亡登記，不能按完整餘生封存。')
    const l=timeline(g),final=w.totals
    return {stateDigest:digest(g),summary:summary(g),biography:digest(biography(g)),player:p.id,birth:p.birth,
      death:p.death,departure:p.departure,pension:p.pension,from:g.joined,until:w.t,age:age(p.birth,w.t),
      ...l,...contests(g,offers),periods:periods.filter(Boolean),events,keyChoices,marks,
      world:{promoted:final.promoted-start.promoted,moved:final.moved-start.moved,
        filled:final.vacancies.length-start.vacancies,retired:final.retired-start.retired,
        pending:w.pending.length,unresolved:w.pending.filter(i=>w.seats[i].opening?.agent===null).length},
      receipts:g.log.filter(r=>['退休','交班','接班','失權','結局','中央施政','高層施政','繼承','身故'].includes(r.kind))}
  }
  return {execute,finish}
}
export type Evidence=ReturnType<ReturnType<typeof recorder>['finish']>
