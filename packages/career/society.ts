import {centralDuties,formerCentralDuty,hasCentralPost} from './officials/centralService.ts'
import {centralPeers} from './officials/congress.ts'
import {civicLabels} from './api.ts'
import {advanceWorks,type Work} from './works.ts'
import {newBook,schedule,dueWork,unschedule,type Book} from './events.ts'
import {newFinance,tradeTick,type Finance} from './finance.ts'
import {newBlocs,blocsTick,blocSpeaker,blocSupport,type BlocWorld} from './blocs.ts'
import {newDeals,progressDeals,type DealWorld} from './deals.ts'
import {influenceSupport} from './influence.ts'
import {autonomousDeals} from './autonomy.ts'
import {inspectionCareerTick,reviewDuties,type InspectionCareer} from './inspectionCareer.ts'
import {newVisits,visitTick,type VisitWorld} from './visit.ts'
import {sanctionTick} from './sanctions.ts'
import {newCases,casesTick,type CaseWorld} from './cases.ts'
import {backing,partners,jointWork,speaker,political,localDelegation,expireHelp,type Network} from './network.ts'
import {
  createOffices,staffStep,index,regionId,baseRegions,parentOf,isCentral,dutySeat,boss,regions,placeName,title,
  type OfficeWorld,type Hooks,type Person
} from './officials.ts'
import {authorizedSigner} from './officials/appointments.ts'
import {household,settle,pressure,type Household} from './family.ts'
import {firstDay,limit,roll,ym} from './time.ts'

export type Civic={economy:number;debt:number;stability:number;budget:number;work:number;service:number;safety:number;support:number}
// 預期只取本次行動可見的指標變動，依實際增減方向顯示。上限、下限和債務均由結算端決定。
export function civicTrend(metric:keyof Civic,before:number,after:number){
  const delta=after-before
  return civicLabels[metric]+' '+(delta===0?'持平':(delta>0?'↑':'↓').repeat(Math.abs(delta)>=3?2:1))
}
export type Contact={id:number;met:number;last:number;times:number;respect:number;reason:string
  shared?:{at:number;family:string;finances:string;goal:string}
}
export type Society={
  book:Book
  finance:Finance;deals:DealWorld;blocs:BlocWorld
  cases:CaseWorld;inspectionCareer?:InspectionCareer;patrol:VisitWorld
  w:OfficeWorld;families:Household[];locals:Civic[];works:Work[];circle:Contact[]
  detail:number[];contacts:number[];network?:Network
}
export const atWork=(w:OfficeWorld,p:Person)=>dutySeat(w,p)?.place??(hasCentralPost(w,p)?regionId('central'):p.home)
export const me=(s:Society)=>s.w.people[s.w.player!]
// 交職只結束任期，並不等於搬回原籍。短期待崗、離任先留原地，退休後另依本人搬遷紀錄。
// 此處是本人所在地，實際職務與授權仍由 dutySeat、holder 等查實任。
export function town(s:Society){
  const w=s.w,p=me(s)
  if(p.seat!==null||hasCentralPost(w,p))return atWork(w,p)
  if(p.pension){
    const moved=s.families[p.id]?.arrangement?.retiredHome
    if(moved?.from===p.pension.from)return moved.place
  }
  if(formerCentralDuty(w,p))return regionId('central')
  const last=p.terms.at(-1)
  return last?w.seats[last.seat].place:p.home
}
export const home=(s:Society)=>s.families[s.w.player!]
export const personPost=(w:OfficeWorld,p:Person,t=w.t)=>{
  if(p.death&&p.death.at<=t)return '已故'
  // 職務名冊只列任職狀態。個案拘束另依到達本人的文書或獲授權卷宗顯示。
  if(p.id===w.player){
    const held=[p.custody,...(p.additionalCustody??[])].find(c=>c&&c.from<=t&&t<(c.until??Infinity))
    if(held)return held.kind
  }
  if(p.seat===null&&hasCentralPost(w,p,t))return centralDuties(w,p,t)
  if(p.seat===null&&p.departure?.reason==='退職')return '因病退職'
  if(p.seat===null&&p.departure?.reason==='病退')return '因病退休'
  if(p.seat===null&&p.departure?.reason==='提前退休')return '提前退休'
  if(p.seat===null&&p.awaitingPost)return p.awaitingPost.secondLine?'退居二線':'卸任待職'
  if(p.seat===null&&p.departure?.reason==='開除')return '已開除公職'
  if(p.seat===null)return p.resigned!==undefined?'已辭職':p.departure?.reason==='退休'?'已退休':'已離任'
  if(p.supervision?.at===t)return p.supervision.title
  const seat=w.seats[p.seat]
  return title(seat,t)+(p.assignment?' · '+p.assignment.kind+'（'+w.seats[p.assignment.seat].field+'）':'')
}
export function meet(s:Society,id:number,reason:string,change=0){
  if(id===s.w.player||!s.w.people[id])return
  let contact=s.circle.find(c=>c.id===id)
  if(!contact){
    contact={id,met:s.w.t,last:s.w.t,times:0,respect:40+roll(s.w.seed,id,0,31,20),reason}
    s.circle.push(contact)
  }
  contact.last=s.w.t
  contact.respect=limit(contact.respect+change)
  if(change)contact.times++
  // 只有當面往來更新本人聽聞的近況。旁人的負債不會即時同步到舊識檔案。
  const f=s.families[id]
  if(f&&change&&contact.times>=2&&['請益','合作','推薦','自費聚餐'].includes(reason)){
    contact.shared={at:s.w.t,goal:s.w.people[id].goal,
      family:(f.spouse?'配偶從事'+f.spouse.job+'工作':'未婚')+(f.children.length?'，有子女':'')+(f.apart?'，兩地生活':''),
      finances:f.pressure>1?'最近家計吃緊':f.apart?'兩地開銷拖累家計':
        f.spouse&&f.spouse.resume>s.w.t?'配偶正在找新工作':f.debt?'還有借款要還':'未聽說有財務困難'}
  }
  contact.reason=reason
}
// 詳細記帳及健康跟進的範圍不授予知情權。辦公桌只列工作接觸，不能據此猜出未公開的關係或辦案人。
function involved(s:Society){
  const w=s.w,p=w.player!,result:number[]=[]
  if(w.spouse!==undefined)result.push(w.spouse)
  for(const r of home(s).arrangement?.previous??[])if(r.partner.officer!==undefined)result.push(r.partner.officer)
  for(const k of s.blocs.byOfficer[p]??[]){
    const c=s.blocs.groups[k]
    if(c)result.push(...Object.keys(c.members).map(Number))
  }
  for(const k of s.cases.active){
    const c=s.cases.files[k]
    const team=c.team?.members.filter(m=>m.from<=w.t&&w.t<m.until).map(m=>m.person)??[]
    if(c.subjects.includes(p)||team.includes(p))result.push(...c.subjects,...team)
  }
  return result
}
export function updateCircle(s:Society){
  const w=s.w
  if(w.player===null)return
  const player=me(s),place=town(s),lead=boss(w,player.id)
  if(player.seat===null){
    // 離任後仍保留實際往來舊識，不能從戶籍地無端取得一批新同事。
    s.contacts=s.contacts.filter(id=>w.people[id].seat!==null)
    s.detail=[...new Set([...s.contacts,...involved(s),...s.circle.slice(-22).map(c=>c.id),...s.detail])]
      .filter(id=>w.people[id].seat!==null).slice(0,90)
    return
  }
  const agency=dutySeat(w,player)?.agency
  const here=index(w).byPlace[place].flatMap(x=>(!isCentral(place)||x.agency===agency)&&x.person!==null&&x.person!==player.id?[w.people[x.person]]:[])
  const order=(p:Person)=>(p.field===player.field?15:0)+p.grade
  here.sort((a,b)=>order(b)-order(a)||a.id-b.id)
  const recent=s.circle.filter(c=>c.times>0&&w.people[c.id].seat!==null).sort((a,b)=>b.last-a.last||b.times-a.times)
  const nearby=[...new Set([...(lead?[lead.id]:[]),...recent.slice(0,6).map(c=>c.id),...centralPeers(w,player),...here.map(p=>p.id)])]
  s.contacts=nearby.slice(0,22)
  if(lead&&!s.circle.some(c=>c.id===lead.id))meet(s,lead.id,'直屬上司')
  const extended=nearby.flatMap(id=>w.people[id].links.slice(-3).map(l=>l[2]))
  // 優先保留同事、實際有往來的人和上級機關，不把無關的遠方官員當成熟人。
  const level=parentOf(place)
  const regional=isCentral(place)?[]:index(w).byPlace.flatMap((seats,i)=>i===level||parentOf(i)===level?
    seats.flatMap(x=>x.person===null?[]:[x.person]):[])
  s.detail=[...new Set([player.id,...s.contacts,...involved(s),...nearby,...recent.map(c=>c.id),...extended,...regional])]
    .filter(id=>w.people[id].seat!==null).slice(0,90)
}
export function newSociety(seed:number,protectedCities?:readonly string[],national=false):Society{
  const w=createOffices(seed,protectedCities,national)
  const locals=(national?regions:baseRegions).map(({id})=>{
    const value=(c:number)=>42+roll(seed,id,0,c,22)
    return {budget:value(101),work:value(102),service:value(103),safety:value(104),support:value(105),economy:value(106),debt:roll(seed,id,0,107,22),stability:value(108)}
  })
  const families=w.people.map(p=>household(p,atWork(w,p),0,seed))
  const society:Society={w,families,locals,book:newBook(),works:[],circle:[],detail:[],contacts:[],
    finance:newFinance(),deals:newDeals(),blocs:newBlocs(),cases:newCases(),patrol:newVisits()}
  schedule(society,{id:'quarter',day:firstDay(6),kind:'季度協作',subject:'各地機關'})
  return society
}
export function hooks(s:Society,event:Hooks['event']):Hooks{
  return {
    reviewDuties:()=>reviewDuties(s),
    underInquiry:(id)=>!!s.cases.byPerson[id]?.some(key=>{
      const file=s.cases.files[key]
      return file.filed!==undefined&&s.cases.active.includes(key)&&
        ['立案','調查','核對','申辯','審理','批准','司法','執行'].includes(file.stage)
    }),
    support:(id,seat,excluded)=>Math.min(3,Math.max(-3,backing(s,id,seat,excluded)+blocSupport(s,id,seat,excluded)+influenceSupport(s,id,seat))),
    speaker:(from,to)=>Math.min(3,Math.max(-3,speaker(s,from,to)+blocSpeaker(s,from,to))),
    political:(from,to,kind,detail)=>political(s,from,to,kind,detail),
    needs:place=>s.locals[place],
    family:id=>s.families[id]?pressure(s.families[id]):0,
    newcomer:p=>{s.families[p.id]=household(p,atWork(s.w,p),s.w.t,s.w.seed)},
    event
  }
}
// 每地每季一項實際合作，雙方引用同一次經歷，單靠在同一機關任職不結盟。
function localWork(s:Society,t:number){
  const {w}=s
  for(const [i,seats] of index(w).byPlace.entries()){
    if(!seats.length)continue
    const central=isCentral(i)
    if(!central&&t%12===0)localDelegation(s,i)
    const rng=(channel:number)=>roll(w.seed,i,t,channel,seats.length)
    const first=seats[rng(26)].person
    if(first===null||first===w.player)continue
    const second=partners(s,first,i,seats[rng(27)].person)
    if(second===null||first===second||second===w.player)continue
    const a=w.people[first],b=w.people[second]
    if(a.assignment||b.assignment||w.national&&(!authorizedSigner(w,a,t)||!authorizedSigner(w,b,t)))continue
    a.links.push([t,'共事',second]);b.links.push([t,'共事',first])
    const worked=a.skill+b.skill>105+roll(w.seed,i,t,22,42)
    jointWork(s,a,b,worked)
    // 中央仍會形成共事與讓功紀錄。具體地方成效由政策的承接地結算。
    if(central)continue
    const q=s.locals[i]
    const metric=(['work','service','safety','support'] as const)[rng(23)%4]
    q[metric]=limit(q[metric]+(worked?1:-1))
    q.budget=limit(q.budget+(q.work>60?1:q.work<40?-1:0))
  }
}
export function societyStep(s:Society,t:number,event:Hooks['event']=()=>{},player?:{evidence:Hooks['evidence'];sync:()=>void;departure?:()=>void},
  preset?:'1AB 試玩前史'){
  const w=s.w
  if(t!==w.t+1||w.offer)throw Error('本期仍有未完成的人事程序')
  const h=hooks(s,event)
  if(player)h.evidence=player.evidence
  staffStep(w,t,h)
  sanctionTick(s)
  player?.departure?.()
  if(s.inspectionCareer)inspectionCareerTick(s)
  player?.sync()
  for(const task of dueWork(s)){
    if(task.kind!=='季度協作')continue
    localWork(s,t)
    advanceWorks(s,preset==='1AB 試玩前史')
    unschedule(s,task.id)
    schedule(s,{...task,day:firstDay(t+6)})
  }
  if(t%24===0)expireHelp(s)
  if(t%2===1){
    if(w.player!==null&&me(s).seat===null&&!me(s).death)settle(me(s),home(s),t,town(s),w.seed,true,true)
    const full=new Set(s.detail)
    // 月底復職時工作圈尚未重建，本人月結仍須保留明細。
    if(w.player!==null)full.add(w.player)
    for(const seat of w.seats){
      if(seat.person===null)continue
      const p=w.people[seat.person]
      settle(p,s.families[p.id],t,p.assignment?.place??seat.place,w.seed,full.has(p.id),p.id===w.player,preset==='1AB 試玩前史')
    }
    // 已交回普通席的中央幹部仍有一份薪資。夫妻分帳、玩家月結或兼任均不能重複入帳。
    for(const {person:id} of w.leadership?.terms??[]){
      const p=w.people[id],f=s.families[id]
      if(p.seat!==null||id===w.player||!p.centralService||f.last>=t||!hasCentralPost(w,p))continue
      settle(p,f,t,regionId('central'),w.seed,full.has(id))
    }
  }
  if(preset==='1AB 試玩前史'){
    s.book.signals=[]
    return
  }
  tradeTick(s)
  autonomousDeals(s)
  progressDeals(s)
  blocsTick(s)
  if(s.inspectionCareer)visitTick(s)
  casesTick(s)
}
export function postHistory(w:OfficeWorld,p:Person){
  const rows=p.terms.map(term=>{
    const seat=w.seats[term.seat]
    const prev=term.predecessor===undefined?undefined:w.people[term.predecessor]
    return {at:term.from,label:ym(term.from)+' – '+(term.to===undefined||term.to>w.t?'至今':ym(term.to)),
      value:placeName(seat.place,term.from)+' · '+title(seat,term.from)+'（'+term.reason+'）'+(prev?'，前任 '+prev.name:'')+
        (term.procedure?'。'+term.procedure:'')+(term.exception?'。破格核准於 '+ym(term.exception.at)+'，'+term.exception.reason:'')}
  })
  if(p.id===w.player)for(const term of p.terms)for(const review of term.reviews??[])
    rows.push({at:review.at,label:ym(review.at)+' 換屆',value:review.result+'，'+review.basis+'。'})
  for(const tour of p.assignment?[...p.tours,p.assignment]:p.tours){
    if(tour.from<=w.t)rows.push({at:tour.from,label:ym(tour.from)+' – '+(tour.until>w.t?'在任':ym(tour.until)),
      value:placeName(tour.place,tour.from)+' · '+tour.kind+'，保留人事關係'})
  }
  if(p.early)rows.push({at:p.entered,label:ym(p.entered),value:p.early+'（虛構前史）'})
  return rows.sort((a,b)=>b.at-a.at).map(({label,value})=>({label,value}))
}
