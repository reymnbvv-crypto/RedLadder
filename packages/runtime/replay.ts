import calendar from '../../data/scenarios/decisions.json' with {type:'json'}
import { type OfficeBook, resolveAuthority, seatOf, transfer, validateOffices } from '../domain/offices.ts'
import type { Action } from '../domain/schema.ts'
import { initialBook } from './scenario.ts'
import { type Event, type Point, compare, endOfDay, getDueEvents } from './calendar.ts'
import { type Procedure, type Route, type Vacancy, type Selection, choose, procedureAt, shortlist } from './appointment.ts'

export const agenda=calendar.events
export const version='0.7'
export const scenarioId='demo-07'
export type Settings={ vacancy:Vacancy; equivalent:boolean; seed:number; votes:number }
export const defaults:Settings={vacancy:'屆中調離',equivalent:false,seed:7,votes:62}

export interface Outcome extends Point {
  id:string
  title:string
  detail:string
  actor?:string
  causes:string[]
  rule:string
  changed:boolean
}
export interface Session {
  rules:string
  settings:Settings
  time:Point
  book:OfficeBook
  log:Outcome[]
  pending?:string
  route?:Route
  supported?:boolean
  appointed?:boolean
  selection?:Selection
  decision?:ReturnType<typeof choose>
  procedure?:Procedure
  installed?:string
  notified?:string
  file:{signer?:string;delegate?:string;owner?:string;reviewer?:string;recipient?:string}
  reaction:string
}

export function start(options:Partial<Settings>={}):Session{
  const book=initialBook()
  const settings={...defaults,...options}
  if(settings.equivalent)book.terms.push({id:'independent-credit',person:'a',seat:'chief',
    from:'1980-03-10',until:'1984-03-10',source:scenarioId,duty:'另有同等資歷'})
  validateOffices(book)
  return {rules:version,settings,time:endOfDay('1993-03-01'),book,log:[],file:{},
    reaction:settings.seed%2===0?'主動說明進度':'按程序轉交資料'}
}

export const nameOf=(book:OfficeBook,id?:string|null)=>book.people.find(p=>p.id===id)?.name??'尚未確定'

function apply(s:Session,event:Event,route?:Route){
  const {id,day,order,title}=event
  const {settings}=s
  const name=(who?:string)=>nameOf(s.book,who)
  const record=(detail:string,actor?:string,causes=event.needs,changed=false)=>{
    s.log.push({id,day,order,title,detail,actor,causes:[...causes],changed,rule:s.procedure?.id??scenarioId})
  }
  function requireAuthority(seat:string,action:Action){
    const result=resolveAuthority(s.book,seat,day,action)
    if(!result.actor)throw Error(title+' · '+result.reason)
    return result.actor
  }
  switch(id){
    case 'offer': {
      if(!route)throw Error('尚未選擇行動')
      s.route=route
      s.supported=['promote','rejected','noStart'].includes(route)
      if(s.supported&&requireAuthority('sponsor','推薦')!=='player')throw Error('玩家無權推薦')
      record(s.supported?'玩家推薦林致遠出任閩侯縣長。':'未提出推薦，交情不算任職資歷。',s.supported?'player':undefined)
      break
    }
    case 'approval':
      s.appointed=!!s.supported&&s.route!=='rejected'
      record(s.appointed?'提名通過，仍須到任。':s.supported?'推薦未獲通過。':'沿用原定人選。',s.appointed?'a':'county')
      break
    case 'serve': {
      const who=s.appointed&&s.route!=='noStart'?'a':'county'
      s.book=transfer(s.book,'chief',day,null,{id:'county-term',person:who,source:id,personalGrade:'正縣處級',duty:'主持縣政府工作'})
      record((s.route==='noStart'?'林致遠未到任，原定人選遞接。':'')+name(who)+'到任閩侯縣長。',who,event.needs,who==='a')
      break
    }
    case 'credit': {
      const served=s.book.terms.find(t=>t.id==='county-term'&&t.until===day)
      if(!served?.person)throw Error('任期未完成')
      record(name(served.person)+'完成三年主官任期，保留實際經歷。',served.person)
      break
    }
    case 'depart':
      record('玩家調離原職，既往的推薦與履歷保留。','player')
      break
    case 'issue':
      s.file.signer=requireAuthority('mayor','簽發')
      s.file.owner=s.file.signer
      record(name(s.file.signer)+'簽發防汛公文，責任記在原簽署人名下。',s.file.signer)
      break
    case 'leave':
      s.procedure=procedureAt('mayor',settings.vacancy,day)
      s.book=transfer(s.book,'mayor',day,'old',{id:'mayor-vacant',person:null,source:id})
      s.file.owner=undefined
      record('陳啟川'+settings.vacancy+'，市長一席正式出缺。','old')
      break
    case 'grant':
      s.book.grants.push({id:'grant-06',seat:'mayor',person:'acting',source:id,issuer:'測例臨時授權',
        from:day,until:'2003-06-08',powers:['收文','主持會議']})
      validateOffices(s.book)
      s.file.owner=requireAuthority('mayor','收文')
      record('許文清獲授權收文、主持會議。市長席位仍然出缺。','acting')
      break
    case 'receipt':
      s.file.delegate=requireAuthority('mayor','收文')
      record(name(s.file.delegate)+'代收附件，覆核留待交接。',s.file.delegate)
      break
    case 'run':
      record(s.route==='direct'?'玩家提出參選，交由現任提名人查驗資格。':'玩家未參選。','player')
      break
    case 'nominate': {
      s.selection=shortlist(s.book,s.procedure!,day,s.route!)
      const names=s.selection.list.filter(c=>c.admitted).map(c=>name(c.person))
      const causes=['leave']
      if(s.selection.list.some(c=>c.changed&&c.person==='a'))causes.push('credit')
      const direct=s.selection.list.some(c=>c.changed&&c.person==='player')
      if(direct)causes.push('run')
      record((direct?'玩家直接參選。':'')+'入圍人選為'+names.join('、')+'。',s.selection.nominator,causes)
      break
    }
    case 'decide': {
      const p=s.procedure!
      s.decision=choose(s.book,p,day,s.selection!,settings.votes)
      const {contender,winner,votes}=s.decision
      const ballot=contender?name(contender)+'獲 '+votes+' 票。':'沒有新增合格人選，沿用原定結果。'
      record(seatOf(s.book,p.decide).org+'辦理'+p.method+'。'+ballot+name(winner)+'當選，尚未接職。',winner)
      break
    }
    case 'assume': {
      const who=s.decision!.winner
      s.book=transfer(s.book,'mayor',day,null,{id:'mayor-new',person:who,source:id,personalGrade:'正廳局級',duty:'主持市政府工作'})
      s.file.owner=requireAuthority('mayor','覆核')
      if(s.file.owner!==who)throw Error('交接未完成')
      s.installed=who
      record(name(who)+'正式接任市長，接收未辦公文。',who,event.needs,who!==s.procedure!.original)
      break
    }
    case 'parallel':
      s.book=transfer(s.book,'independent',day,'prior',{id:'unrelated',person:'fixed',source:id,personalGrade:'正廳局級'})
      record('蘇景山接任石家莊市長，與福州人事無關。','fixed')
      break
    case 'notice':
      s.notified=s.installed
      record('對外公布'+name(s.notified)+'的任職消息。',s.notified)
      break
    case 'send':
      s.file.recipient=requireAuthority('mayor','收文')
      record('新公文交給'+name(s.file.recipient)+'。',s.file.recipient)
      break
    case 'review':
      s.file.reviewer=requireAuthority('mayor','覆核')
      record(name(s.file.reviewer)+'覆核原件。原簽署人仍為'+name(s.file.signer)+'。',s.file.reviewer)
      break
    case 'meeting': {
      const chair=requireAuthority('mayor','主持會議')
      record('會期不變，由現任市長'+name(chair)+'主持防汛會議。',chair)
      break
    }
    default:throw Error('無法處理事件 '+id)
  }
}

// 在副本上結算。任一事件的職權或前提不成立時，不把部份修改寫回呼叫者。
export function advance(input:Session,to:string|Point,route?:Route){
  const target=typeof to==='string'?endOfDay(to):to
  if(input.rules!==version)throw Error('規則版本不符')
  if(compare(input.time,target)>0)throw Error('回看請從起點重播')
  if(input.route&&route&&input.route!==route)throw Error('舊決定須另開對照局')
  const s=structuredClone(input)
  const events=getDueEvents(agenda,s.log.map(e=>e.id),target)
  for(const event of events){
    s.time={day:event.day,order:event.order}
    if(event.id==='offer'&&!route){s.pending=event.id;return s}
    delete s.pending
    apply(s,event,route)
  }
  s.time={day:target.day,order:target.order}
  return s
}

export function replay(to:string|Point,route:Route='control',options:Partial<Settings>={}){
  return advance(start(options),to,route)
}

// 原因只沿實際用到的前提回查，不把所有較早事件都列為因果。
export function explainOutcome(session:Session,id:string){
  const used=new Set<string>()
  function visit(key:string){
    if(used.has(key))return
    const event=session.log.find(e=>e.id===key)
    if(!event)return
    used.add(key)
    for(const reason of event.causes)visit(reason)
  }
  visit(id)
  return session.log.filter(e=>used.has(e.id))
}
