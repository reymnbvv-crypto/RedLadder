import {activeAt,canTransfer,mandate} from './authority.ts'
import type { Action, Archive, Grant, Seat } from './schema.ts'

// 同一職務可以有多個具名席次。舊史料不知名額時只記群組，不能據此推得獨佔權。
export interface Term {
  id:string
  seat:string
  person:string|null
  from:string
  until:string
  fromOrder?:number
  untilOrder?:number
  source:string
  duty?:string
  personalGrade?:string
  generatable?:boolean
}
export interface OfficeBook {
  people:{id:string;name:string}[]
  seats:Seat[]
  terms:Term[]
  grants:Grant[]
}

export function archiveBook(data:Archive):OfficeBook {
  const terms:Term[]=[]
  for(const c of data.careers){
    if((c.effective&&!c.effective.startsWith(c.start))||(c.relieved&&!c.relieved.startsWith(c.end)))
      throw Error('交接日超出履歷區間 '+c.id)
    if(c.seat)terms.push({id:c.id,seat:c.seat,person:c.person,
      from:c.effective??c.start,until:c.relieved??c.end,source:c.source,
      personalGrade:c.personalGrade,duty:c.duty})
  }
  return {people:data.people,seats:data.seats,grants:data.grants,
    terms:[...terms,...data.vacancies.map(v=>({...v,person:null}))]}
}

const max=(a:string,b:string)=>a>b?a:b
const min=(a:string,b:string)=>a<b?a:b
const day=(v:string)=>v.length===4?v+'-01-01':v.length===7?v+'-01':v
// 只知年份時，整個交接年都視為待考。年月沿用資料庫約定的含起月、不含迄月。
export const confirmedDay=(v:string)=>v.length===4?(Number(v)+1)+'-01-01':day(v)
type Span=Pick<Term,'from'|'until'|'fromOrder'|'untilOrder'>
const before=(start:string,end:string,first=0,last=0)=>start<end||start===end&&first<last
const overlaps=(a:Term,b:Term)=>before(day(a.from),confirmedDay(b.until),a.fromOrder,b.untilOrder)&&
  before(day(b.from),confirmedDay(a.until),b.fromOrder,a.untilOrder)
const single=(s:Seat)=>s.exclusive||!!s.slot
const during=(t:Span,at:string,order=Infinity)=>activeAt(at,day(t.from),confirmedDay(t.until),order,t.fromOrder,t.untilOrder)
const precise=(t:Term,at:string,order=Infinity)=>activeAt(at,confirmedDay(t.from),day(t.until),order,t.fromOrder,t.untilOrder)
const established=(s:Seat,at:string)=>(!s.established||at>=s.established)&&(!s.abolished||at<s.abolished)
export const unit=(s:Seat)=>s.unit??s.place+' / '+s.org

export function seatOf(book:OfficeBook,id:string){
  const seat=book.seats.find(s=>s.id===id)
  if(!seat)throw Error('未知席位 '+id)
  return seat
}

// 驗證整批，再整批生效。所有期間皆含起點、不含終點。
export function validateOffices(book:OfficeBook){
  const people=new Set(book.people.map(p=>p.id))
  const seats=new Map(book.seats.map(s=>[s.id,s]))
  if(people.size!==book.people.length||seats.size!==book.seats.length)throw Error('機關席位或人物編號重複')
  function lookup(id:string){
    const seat=seats.get(id)
    if(!seat)throw Error('未知席位 '+id)
    return seat
  }
  const groups=new Map<string,Seat[]>()
  for(const seat of book.seats){
    const k=unit(seat)+'/'+seat.post
    groups.set(k,[...(groups.get(k)??[]),seat])
    if(seat.established&&seat.abolished&&seat.established>=seat.abolished)throw Error('席位設撤日期錯誤 '+seat.id)
    if(seat.powers?.length&&!seat.ruleSource)throw Error('權限缺乏依據 '+seat.id)
    for(const id of seat.incompatible??[])lookup(id)
    const path=new Set([seat.id])
    let parent=seat.reportsTo
    while(parent){
      if(path.has(parent))throw Error('上下級關係形成循環 '+parent)
      path.add(parent)
      parent=lookup(parent).reportsTo
    }
  }
  for(const list of groups.values()){
    const first=list[0]
    if(!first.capacity&&!first.slot&&list.length===1)continue
    if(!first.capacity||list.length!==first.capacity||new Set(list.map(s=>s.slot)).size!==list.length||
       list.some(s=>!s.slot||!s.capacity||s.capacity!==first.capacity||s.slot>s.capacity||s.exclusive&&s.capacity!==1))
      throw Error('名額與席次不符 '+first.post)
  }
  const ids=new Set<string>()
  const seen=new Map<string,Term[]>()
  for(const t of book.terms){
    if(ids.has(t.id))throw Error('任職編號重複 '+t.id)
    ids.add(t.id)
    const seat=lookup(t.seat)
    if(t.person!==null&&!people.has(t.person))throw Error('任職人物不存在 '+t.person)
    if([t.fromOrder,t.untilOrder].some(n=>n!==undefined&&(!Number.isSafeInteger(n)||n<0))||
       !before(day(t.from),confirmedDay(t.until),t.fromOrder,t.untilOrder))throw Error('任期起訖錯誤 '+t.id)
    if(!established(seat,day(t.from))||seat.abolished&&confirmedDay(t.until)>seat.abolished)
      throw Error('任期超出席位有效期間 '+t.id)
    if(t.person===null&&!single(seat))throw Error('名額未知，不可宣告整組出缺')
    for(const key of ['seat/'+t.seat,...(t.person?['person/'+t.person]:[])]){
      const others=seen.get(key)??[]
      for(const old of others){
        if(!overlaps(old,t))continue
        const prior=lookup(old.seat)
        const sameSlot=old.seat===t.seat&&(single(seat)||old.person===t.person)
        const incompatible=old.person===t.person&&(
          seat.incompatible?.includes(old.seat)||prior.incompatible?.includes(t.seat)||
          (unit(prior)===unit(seat)&&prior.post===seat.post))
        // 兩段相鄰履歷共用同一個未核定的交接年，查詢時不指定月份。
        const jointYear=t.from===old.until&&t.from.length===4||old.from===t.until&&old.from.length===4
        if((sameSlot||incompatible)&&!jointYear)throw Error('任期重疊或不相容 '+old.id+' / '+t.id)
      }
      seen.set(key,[...others,t])
    }
  }
  for(const [i,g] of book.grants.entries()){
    const seat=lookup(g.seat)
    if(!single(seat)||!people.has(g.person)||!established(seat,g.from)||g.from>=g.until||
        (seat.abolished&&g.until>seat.abolished)||!g.issuer||!g.powers.length||
        g.powers.some(p=>!seat.powers?.includes(p)))throw Error('代理授權無效 '+g.id)
    for(const old of book.grants.slice(0,i)){
      if(g.id===old.id || (old.seat===g.seat&&old.from<g.until&&g.from<old.until&&
          old.powers.some(p=>g.powers.includes(p))))throw Error('代理授權重疊 '+g.id)
    }
  }
}

export function officeAt(book:OfficeBook,id:string,at:string,order=Infinity){
  const seat=seatOf(book,id)
  const valid=established(seat,at)
  const terms=book.terms.filter(t=>t.seat===id&&during(t,at,order))
  const current=terms.filter(t=>t.person&&precise(t,at,order))
  const possible=terms.filter(t=>!precise(t,at,order))
  const vacant=terms.find(t=>t.person===null&&precise(t,at,order))
  const status=!valid?'尚未設立或已撤銷':current.length?'正式在任':possible.length?'交接待考':
    vacant?'確定空缺':'姓名待查'
  const agents=book.grants.filter(g=>g.seat===id&&during(g,at))
  return {seat,status,current,possible,agents,vacant,
    canGenerate:status==='確定空缺'&&!!vacant?.generatable,
    capacity:seat.capacity??(seat.exclusive?1:null)}
}

export function resolveAuthority(book:OfficeBook,id:string,at:string,action:Action,order=Infinity){
  const {seat,status,agents,current}=officeAt(book,id,at,order)
  const deny=(reason:string)=>({actor:null,reason,source:seat.ruleSource})
  if(!established(seat,at))return deny(status)
  if(!seat.powers)return deny('權限待核')
  if(!seat.powers.includes(action))return deny('不在職掌內')
  const grant=agents.find(g=>g.powers.includes(action))
  const actor=mandate(current.length===1?current[0].person:null,grant?.person??null,true,single(seat))
  if(grant)return {actor,reason:'代理授權',source:grant.source}
  if(!single(seat))return deny('席次待核')
  if(actor!==null)return {actor,reason:'正式職權',source:current[0].source}
  return deny(agents.length?'代理未獲此權限':status)
}

export function holding(book:OfficeBook,person:string,at:string,order=Infinity){
  return book.terms.filter(t=>t.person===person&&precise(t,at,order)).map(t=>({
    seat:seatOf(book,t.seat),from:t.from,personalGrade:t.personalGrade,duty:t.duty,source:t.source
  }))
}

// 結束當時的正式紀錄並建新任期，未來已排定的任命不許覆蓋。
export function transfer(book:OfficeBook,id:string,at:string,expected:string|null,
  replacement:Omit<Term,'seat'|'from'|'until'|'untilOrder'>&{until?:string}){
  const {current,vacant}=officeAt(book,id,at,replacement.fromOrder)
  const prior=expected===null?vacant:current.find(r=>r.person===expected)
  if(!prior||!canTransfer(prior.person,expected,replacement.person,single(seatOf(book,id))))
    throw Error('不符合交接前提 '+id)
  // 同日到任後再次移交，保留兩筆及其先後。舊測例未指定任期時沿用原交接上限。
  const order=replacement.fromOrder??(day(prior.from)===at?(prior.fromOrder??0)+1:0)
  const next:OfficeBook={...book,terms:[
    ...book.terms.map(t=>t.id===prior.id?{...t,until:at,untilOrder:order}:t),
    {...replacement,seat:id,from:at,fromOrder:order,until:replacement.until??prior.until,
      untilOrder:replacement.until?undefined:prior.untilOrder}
  ]}
  validateOffices(next)
  return next
}

// 只比較指定兩人。前後任、可能同期及直接隸屬各自列出，不推定私人關係。
export function intersections(book:OfficeBook,left:string,right:string,asOf:string){
  if(left===right)return []
  const jobs=(person:string)=>book.terms.filter(t=>t.person===person&&day(t.from)<=asOf)
  const visible=(t:Term)=>{
    const {until,untilOrder,...rest}=t
    return {...rest,until:confirmedDay(until)<=asOf?until:null}
  }
  type Visible=ReturnType<typeof visible>
  const rows:{kind:string;left:Visible;right:Visible;start:string;end:string|null}[]=[]
  for(const a of jobs(left))for(const b of jobs(right)){
    const x=seatOf(book,a.seat),y=seatOf(book,b.seat)
    if(unit(x)!==unit(y))continue
    const start=max(day(a.from),day(b.from))
    const end=min(confirmedDay(a.until),confirmedDay(b.until))
    const pair={left:visible(a),right:visible(b)}
    if(a.seat===b.seat&&single(x)){
      for(const [prev,next] of [[a,b],[b,a]]){
        if(day(prev.until)!==day(next.from)||(prev.untilOrder??0)!==(next.fromOrder??0))continue
        const uncertain=prev.until.length===4||next.from.length===4
        const when=uncertain?start.slice(0,4):start
        rows.push({kind:uncertain?'交接年份待考':'同席前後任',...pair,start:when,end:when})
        break
      }
      continue
    }
    if(start>=end)continue
    const certainFrom=max(confirmedDay(a.from),confirmedDay(b.from))
    const certainTo=min(day(a.until),day(b.until))
    const sure=certainFrom<certainTo&&certainFrom<=asOf
    const kind=!sure?'可能同期':x.reportsTo===y.id?'前者隸屬後者':
      y.reportsTo===x.id?'後者隸屬前者':'同機關任職'
    const until=sure?certainTo:end
    rows.push({kind,...pair,start:sure?certainFrom:start,end:until<=asOf?until:null})
  }
  return rows
}
