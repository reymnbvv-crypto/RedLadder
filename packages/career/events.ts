import type {OfficeWorld,Person} from './officials/model.ts'
import {mayServe} from './officials/model.ts'
import {regionKey} from './officials/regions.ts'
import {visitGrantCurrent} from './visit.ts'
import {firstDay,periodOf,roll} from './time.ts'

// 本局人物使用獨立命名空間。史料的人名、名冊編號及現職者不能替換舊案的當事人。
export type Actor=`officer:${number}`|`kin:${number}:${string}`|`firm:${string}`|`house:${number}`|`unit:${string}`
export const officer=(id:number):Actor=>'officer:'+id as Actor
export const family=(id:number):Actor=>'house:'+id as Actor
export const relative=(id:number,key:string):Actor=>`kin:${id}:${key}`
export const firm=(key:string):Actor=>`firm:${key}`
export const unit=(key:string):Actor=>`unit:${key}`
export function accountOwner(id?:Actor){
  const found=id?.match(/^(?:officer|house|kin):(\d+)(?:$|:)/)
  return found?Number(found[1]):undefined
}
export type Tenure={holder:Actor;seat:string;from:number;region:string;tour?:number}
export function tenure(w:OfficeWorld,p:Person,t=w.t):Tenure|undefined{
  const term=p.terms.findLast(r=>r.from<=t&&(r.to===undefined||t<r.to))
  if(!term||t>w.t)return
  const seat=w.seats[term.seat]
  const tour=p.assignment&&p.assignment.from<=t&&p.assignment.until>t?p.assignment:p.tours.findLast(x=>x.from<=t&&x.until>t)
  if(!seat.key)throw Error('職位缺少識別碼')
  return {holder:officer(p.id),seat:seat.key,from:term.from,region:regionKey(tour?.place??seat.place),...(tour?{tour:tour.from}:{})}
}

export type Posting={from:Actor;to:Actor;cents:number;benefit?:Actor}
export type Fact={
  id:string;at:number;day?:number;kind:string;text:string;actors:Actor[]
  place?:string;office?:Tenure;links?:string[];payment?:Posting
  /** 隨函實交的原件。一般前後關聯、案號及巡視筆錄都不代表持有正本。 */
  attachments?:string[]
  subject?:number;deal?:string;work?:number
  issue?:import('./cases.ts').Issue;conduct?:import('./evidence.ts').Conduct
}
type Knowledge={at:number;how:'親歷'|'告知'|'傳聞'|'通知'|'公告';text:string;by?:Actor}
export type Functionary='巡視'|'調查'|'審理'|'批准'
export type Exhibit={
  id:string;fact:string;kind:'轉述'|'證言'|'原件'|'反證'|'核實'
  text:string;source:string;at:number;audience:Functionary[];via?:string
  evidence?:import('./evidence.ts').EvidenceRecord
}
type Grant={file:string;role:Functionary;office:Tenure;from:number;until:number}
type Folder={pieces:Record<string,Exhibit>;grants:Grant[];disclosed:Partial<Record<Actor,Record<string,number>>>}
export type Appointment={id:string;day:number;kind:string;subject:string;personal?:Actor}
export type Book={
  facts:Record<string,Fact>
  heard:Partial<Record<Actor,Record<string,Knowledge[]>>>
  files:Record<string,Folder>
  signals:string[]
  calendar:Appointment[]
  /** 只記各類例行機會已處理到哪一期。實際簽辦、知情與結果仍各有原件。 */
  windows?:Record<string,number>
}
export type Realm={w:OfficeWorld;book:Book}
export const newBook=():Book=>({facts:{},heard:{},files:{},calendar:[],signals:[]})
function validActor(key:string){
  return /^(?:(?:officer|house):\d+|kin:\d+:.+|(?:firm|unit):.+)$/.test(key)
}
function validKey(id:string){
  return id.length>0&&!Object.hasOwn(Object.prototype,id)
}
const denied=()=>Error('目前無權調閱或處理這份材料。')
const invalid=()=>Error('事件編號、來源或日期不符。')

// 一份原件只登一次。重送相同指令不動餘額，編號碰撞及缺件在帳務變更前退回。
// 入帳函數由呼叫端準備已驗值的餘額更新，讀取和取得證據都不會執行它。
export function record(s:Realm,fact:Fact,witnesses:readonly Actor[]=[],commit?:()=>void){
  const {book,w}=s
  const {id,at,payment,actors}=fact
  if(!validKey(id)||!Number.isSafeInteger(at)||at>w.t||fact.day!==undefined&&(!Number.isSafeInteger(fact.day)||periodOf(fact.day)!==at)
    ||!actors.length||!actors.every(validActor)||witnesses.some(a=>!actors.includes(a)))throw invalid()
  const old=book.facts[id]
  if(old){
    if(JSON.stringify(old)!==JSON.stringify(fact))throw invalid()
    return false
  }
  if(payment&&(!Number.isSafeInteger(payment.cents)||payment.cents<=0||payment.from===payment.to||
    !actors.includes(payment.from)||!actors.includes(payment.to)||payment.benefit&&!actors.includes(payment.benefit)))throw invalid()
  if(fact.attachments?.some(ref=>!fact.links?.includes(ref)))throw invalid()
  if(fact.links?.some(ref=>{
    const prev=book.facts[ref]
    return !prev||(prev.day??firstDay(prev.at))>(fact.day??firstDay(at))
  }))throw invalid()
  const original=structuredClone(fact)
  commit?.()
  book.facts[id]=original
  book.signals.push(id)
  for(const a of witnesses)inform(s,id,a,'親歷',fact.text,undefined,at)
  return true
}

export function inform(s:Realm,id:string,who:Actor,how:Knowledge['how'],text:string,by?:Actor,at=s.w.t){
  const fact=s.book.facts[id]
  if(!fact||!validActor(who)||by&&!validActor(by)||!Number.isInteger(at)||at<fact.at||at>s.w.t||how==='親歷'&&!fact.actors.includes(who))throw invalid()
  const heard=s.book.heard[who]??={}
  const records=heard[id]??=[]
  if(records.some(r=>r.at===at&&r.text===text&&r.how===how&&r.by===by))return
  records.push({at,how,text,...(by?{by}:{})})
}
// 只傳回當時聽見的說法，不附原件、他人是否知情或隱藏的關聯編號。
export function known(s:Realm,who:Actor,id:string,through=s.w.t){
  return (s.book.heard[who]?.[id]??[]).filter(k=>k.at<=Math.min(through,s.w.t)).map(k=>({...k}))
}
// 局部通知只能按來文閱覽。要憑原件辦理時，須拿到原文，或當事人具名轉告的完整原文。
// 同日先有傳聞、後有收據時，保留第一份完整憑證的取得時間。
export function knownOriginal(s:Realm,who:Actor,id:string){
  const fact=s.book.facts[id]
  if(!fact?.text||fact.at>s.w.t)return
  return known(s,who,id).find(k=>{
    if(k.how==='傳聞')return false
    if(k.how!=='告知')return k.text===fact.text
    return k.by&&fact.actors.includes(k.by)&&k.text.endsWith(fact.text)&&
      known(s,k.by,id,k.at).some(r=>r.how==='親歷'&&r.text===fact.text)
  })
}

export function openFile(s:Realm,id:string){
  if(!validKey(id)||s.book.files[id])throw invalid()
  s.book.files[id]={pieces:{},grants:[],disclosed:{}}
}
function current(w:OfficeWorld,id:number){
  const p=w.people[id]
  if(!p||p.seat===null||p.retire<=w.t||!mayServe(p,w.t)||w.seats[p.seat]?.person!==id)return
  return tenure(w,p)
}
export function delegate(s:Realm,file:string,person:number,role:Functionary,until:number){
  const doc=s.book.files[file],office=current(s.w,person)
  if(!doc||!office||!Number.isInteger(until)||until<=s.w.t)throw denied()
  if(doc.grants.some(g=>g.office.holder===office.holder&&(
    g.until>s.w.t||g.role!==role&&[g.role,role].includes('調查')&&[g.role,role].includes('審理'))))throw denied()
  doc.grants.push({file,role,office,from:s.w.t,until})
}
export function withdraw(s:Realm,file:string,person:number){
  const doc=s.book.files[file]
  if(!doc)throw denied()
  for(const g of doc.grants)if(g.office.holder===officer(person)&&g.until>s.w.t)g.until=s.w.t
}
export function duty(s:Realm,file:string,person:number){
  const seat=current(s.w,person)
  if(!seat)return
  const role=s.book.files[file]?.grants.findLast(g=>g.office.holder===seat.holder&&g.from<=s.w.t&&g.until>s.w.t&&
    g.office.from===seat.from&&g.office.seat===seat.seat&&g.office.tour===seat.tour&&g.office.region===seat.region)?.role
  if(role==='巡視'&&!visitGrantCurrent(s,file,person))return
  return role
}
// 機關收件與個人取得職務授權分開。轉述的出處永遠沿用上游原件。
export function receive(s:Realm,file:string,entry:Exhibit){
  const doc=s.book.files[file],fact=s.book.facts[entry.fact]
  const via=entry.via&&doc?.pieces[entry.via]
  if(!doc||!fact||!validKey(entry.id)||doc.pieces[entry.id]||!entry.source||!Number.isInteger(entry.at)||entry.at<fact.at||entry.at>s.w.t||
     entry.kind==='轉述'&&!via||entry.via&&(!via||via.fact!==entry.fact||via.at>entry.at||via.source!==entry.source))throw invalid()
  doc.pieces[entry.id]=structuredClone(entry)
}
export function collect(s:Realm,file:string,person:number,entry:Exhibit){
  if(duty(s,file,person)!=='調查'||entry.at!==s.w.t)throw denied()
  receive(s,file,entry)
}
export function disclose(s:Realm,file:string,piece:string,who:Actor){
  const doc=s.book.files[file]
  if(!doc?.pieces[piece]||!validActor(who))throw denied()
  const allowed=doc.disclosed[who]??={}
  allowed[piece]??=s.w.t
}
export function readFile(s:Realm,file:string,person:number){
  const doc=s.book.files[file],role=duty(s,file,person),allow=doc?.disclosed[officer(person)]
  if(!doc||!role&&!allow)throw denied()
  return Object.values(doc.pieces).flatMap(({id,text,kind,at,audience})=>{
    const served=allow?.[id]
    if(at>s.w.t)return []
    if(role&&audience.includes(role))return [{id,text,kind,at}]
    return served!==undefined&&served<=s.w.t?[{id,text,kind,at:served}]:[]
  })
}

// 只保留未完成的工作，日期相同時以穩定識別碼打破平手。排程不保存閉包。
export function schedule(s:Realm,task:Appointment){
  const list=s.book.calendar
  if(!validKey(task.id)||!Number.isSafeInteger(task.day)||task.day<firstDay(s.w.t)||list.some(x=>x.id===task.id))throw invalid()
  const i=list.findIndex(x=>x.day>task.day||x.day===task.day&&x.id>task.id)
  list.splice(i<0?list.length:i,0,{...task})
}
export function unschedule(s:Realm,id:string){
  const tasks=s.book.calendar,i=tasks.findIndex(x=>x.id===id)
  if(i>=0)tasks.splice(i,1)
}
export function beforeAdvance(s:Realm,person:number){
  const end=firstDay(s.w.t+1)
  return s.book.calendar.find(a=>a.day<end&&a.personal===officer(person))
}
export function dueWork(s:Realm){
  const tasks=s.book.calendar,until=firstDay(s.w.t+1),result:Appointment[]=[]
  for(const task of tasks){
    if(task.day>=until)break
    if(!task.personal)result.push({...task})
  }
  return result
}

// 一個固定範圍只存最新窗口。即使本次沒有候選，也不能因另一個來源再喚起而補抽。
export function openWindow(s:Realm,key:string,period=s.w.t){
  if(!validKey(key)||!Number.isSafeInteger(period))throw invalid()
  const windows=s.book.windows??={}
  if(windows[key]!==undefined&&windows[key]>=period)return false
  windows[key]=period
  return true
}

type Weighted={id:string;weight:number;readyAt?:number}
export type EventFamily<T>=Weighted&{items:readonly (Weighted&{value:T})[]}

// 只用在已出現的一次可選機會。先排除不合資格及冷卻未到的項目，再分兩層抽選。
// 兩個獨立亂數通道依次給事件族、族內實例。文稿數量、陣列次序不改變抽選。
export function drawEvent<T>(w:Pick<OfficeWorld,'seed'|'t'>,actor:number,channel:number,families:readonly EventFamily<T>[]):T|undefined{
  const ready=(x:Weighted)=>x.weight>0&&(x.readyAt===undefined||x.readyAt<=w.t)
  function pick<R extends Weighted>(rows:R[],stream:number){
    rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
    let total=0
    for(const [i,row] of rows.entries()){
      if(!row.id||rows[i-1]?.id===row.id||!Number.isSafeInteger(row.weight))throw invalid()
      total+=row.weight
    }
    if(!total)return
    if(total>2**32)throw invalid()
    let n=roll(w.seed,actor,w.t,stream,total)
    for(const row of rows){
      n-=row.weight
      if(n<0)return row
    }
  }
  const choices=families.filter(ready).map(group=>({...group,items:group.items.filter(ready)})).filter(g=>g.items.length)
  const family=pick(choices,channel)
  return family&&pick(family.items,channel+1)?.value
}
