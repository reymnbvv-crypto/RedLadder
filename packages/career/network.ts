import {assisted,intents,type Intent,type Option,type Fact} from './api.ts'
import {agencyName,boss,canRecommend,conflicts,dutySeat,holder,index,isCentral,placeName,provincial,recommendReason,recordResult,sameAgency,sameOffice,title,type Hooks,type OfficeWorld,type Person,type Seat} from './officials.ts'
import {authorizedSigner,recommendation,sponsor} from './officials/appointments.ts'
import {businessExcluded,inLawConflict} from './interests.ts'
import {mayServe} from './officials/model.ts'
import {assignment,brief,canAssist,onDuty,pledgeDuty,recused,sharedTask,transferReason,workOrders,workPaused,type Pledge,type WorkOrder} from './assignments.ts'
export {workFor,workOrders,prioritize,type WorkOrder} from './assignments.ts'
import {appointmentBoard,conflictsInContest,conflictsInNomination,councilPromises,meetingPlace} from './council.ts'
import {access,directory,retiredGuide,underReview,type Directory} from './directory.ts'
export {retiredGuide}
import type {Game} from './life.ts'
import {atWork,me,meet,personPost,town,type Society} from './society.ts'
import {date,limit,roll,ym} from './time.ts'

type Kind='共事'|'競逐'|'提攜'|'合作'|'分歧'|'背書'|'請益'|'履約'|'失約'|'宴請'|'引薦'|'消息'|'轉述'|'跟隨'|'提名'|'支持'|'聯辦'|'帶教'|'約定'|'解除'|'改投'|'疏遠'
type Event={at:number;kind:Kind;detail:string;other?:number;vacancy?:number;assignment?:Pledge['task']}
type Tie={work:number;private:number;credit:number;public:number;events:Event[]}
type Bond=[count:number,cost:number,last:number,reservedUntil?:number,proposedAt?:number]
type Round={lead:number;host:number;aide:number;at:number;pass:boolean}
type PromiseTo={id:number;due:number;action:'推薦'|'公開支持';rival?:number;from?:number}
export type Network={
  ties:Record<number,Tie>
  // 只存發生過的合作。兩個方向分開，甲願意替乙擔責不等於乙支持甲。
  help:Record<number,Record<number,Bond>>
  pledges:Pledge[]
  rounds?:Record<number,Round>
  promiseTo?:PromiseTo
  backed?:PromiseTo
  lastVisit?:number
  requests?:{kind:'work'|'refer'|'back';person:number;seat:number;host:number;from:number;at:number}[]
}
export type KnownNetwork={
  directory:Directory
  orders:WorkOrder[]
  appointment?:{person:number;name:string;action:PromiseTo['action'];rival?:number;rivalName?:string;due:number;kept:boolean;paused:boolean;blocked?:string}
  people:{id:number;name:string;post:string;standing:string;last:string;events:Fact[];direct:boolean;rank:number}[]
  connections:{from:number;to:number;reason:string}[]
  promises:(Fact&{person:number})[];signals:Fact[];minutes:Fact[];perception:string
}
export const network=(s:Society):Network=>s.network??={ties:{},help:{},pledges:[]}
function tie(s:Society,id:number){
  return network(s).ties[id]??={work:0,private:0,credit:0,public:0,events:[]}
}
// 多名提攜者可同時存在。倒排索引只記「誰曾幫過誰」，強度、時效與迴避仍按現況核對。
// 使用原始記錄作鍵，換局、讀檔和每年清理後重新建立，不多存一份關係。
const incoming=new WeakMap<Network['help'],Map<number,Set<number>>>()
function sources(s:Society,id:number){
  const rows=s.network?.help
  if(!rows)return []
  let ix=incoming.get(rows)
  if(!ix){
    ix=new Map()
    for(const a in rows)for(const b in rows[a]){
      if(!ix.has(+b))ix.set(+b,new Set())
      ix.get(+b)!.add(+a)
    }
    incoming.set(rows,ix)
  }
  return ix.get(id)??[]
}
function bond(s:Society,from:number,to:number){
  const rows=network(s).help,row=rows[from]??={}
  if(row[to])return row[to]
  const ix=incoming.get(rows)
  if(ix){
    if(!ix.has(to))ix.set(to,new Set())
    ix.get(to)!.add(from)
  }
  return row[to]=[0,0,s.w.t-1] as Bond
}
function help(s:Society,from:number,to:number,cost:boolean){
  const b=bond(s,from,to)
  if(s.w.t-b[2]>144){b[0]=0;b[1]=0}
  if(b[2]===s.w.t){if(cost)b[1]=Math.max(b[1],1);return}
  b[0]=Math.min(12,b[0]+1)
  if(cost)b[1]++
  b[2]=s.w.t
}
function reserved(s:Society,from:number,to:number){
  return (s.network?.help[from]?.[to]?.[3]??-1)>s.w.t
}
function split(s:Society,from:number,to:number,months=12){
  const b=bond(s,from,to)
  b[3]=Math.max(b[3]??0,s.w.t+2*months)
  b[0]=0;b[1]=0
}
function ally(s:Society,from:number,to:number){
  const b=s.network?.help[from]?.[to]
  return !!b&&b[0]>=2&&b[1]>0&&b[2]<=s.w.t&&s.w.t-b[2]<=144&&!reserved(s,from,to)&&!conflicts(s.w,from,to)
}
const current=(w:OfficeWorld,p:Person)=>p.seat!==null&&holder(w,w.seats[p.seat],false)===p
function competing(s:Society,a:Person,b:number){
  if(reserved(s,a.id,b))return true
  for(let i=a.links.length-1;i>=0&&i>=a.links.length-8;i--){
    const row=a.links[i]
    if(row[1]==='競逐'&&row[2]===b&&s.w.t-row[0]<48)return true
  }
  return false
}
// 改跟另一位主辦人要有兩次合作、實際讓功、回應，還要和原本的支持衝突。
// 不公開第三人之間的往來。當事人只會收到原班底對自己的答覆。
function realign(s:Society,lead:Person,ward:Person){
  const {w}=s,rows=s.network!.help,a=lead.id,b=ward.id
  if(lead.grade<=ward.grade||!ally(s,a,b)||!current(w,lead)||!current(w,ward))return
  const reply=rows[b]?.[a]
  if(!reply||reply[0]<2||reply[2]!==w.t||competing(s,ward,a))return
  for(const old of sources(s,b)){
    const former=w.people[old]
    if(old===a||former.grade<=ward.grade||!current(w,former)||!ally(s,old,b))continue
    const past=rows[old][b]
    if(past[2]>=w.t)continue
    const rivals=lead.links.some(([at,k,id])=>k==='競逐'&&id===old&&w.t-at<48)
    const remote=w.t-past[2]>48&&atWork(w,former)!==atWork(w,ward)
    if(!rivals&&!remote)continue
    // 志在主政者更願意投入新團隊。仍有較深舊交時，兩邊都可以不選。
    if(!remote&&past[1]>rows[a][b][1]+Number(ward.goal==='爭取主政'||ward.ambition>=65))continue
    split(s,b,old)
    split(s,old,b)
    reply[1]=Math.max(1,reply[1])
    if(old!==w.player)continue
    const detail=ward.name+'來信，已改為替'+lead.name+'具名協辦，一年內不再為你的工作出面。'
    recordTie(s,b,rivals?'改投':'疏遠',detail,a)
    recordTie(s,a,'轉述',ward.name+'來信說明，現正替此人具名協辦。')
    meet(s,b,detail,-4)
  }
}

// 既有主持人優先找願意合作的同事，競爭同一職缺會削弱合作。遠方也結算。
export function partners(s:Society,id:number,place:number,fallback:number|null){
  const w=s.w
  if(roll(w.seed,id,w.t,202,3)===0)return fallback
  for(const key in s.network?.help[id]){
    const other=w.people[+key]
    if(other&&other.id!==w.player&&current(w,other)&&atWork(w,other)===place&&
       !competing(s,other,id)&&!competing(s,w.people[id],other.id))return other.id
  }
  return fallback
}
export function jointWork(s:Society,a:Person,b:Person,success:boolean){
  const w=s.w
  if(!success){
    const old=s.network?.help[a.id]?.[b.id]
    if(old)old[0]=Math.max(0,old[0]-1)
    return
  }
  // 有人分出功勞，另一方才有可能承擔下次協辦。
  const share=a.goal==='培養後進'||a.trust>54&&roll(w.seed,a.id,w.t,203,3)===0
  help(s,b.id,a.id,false)
  if(share){
    help(s,a.id,b.id,true)
    if(a.merit>0&&b.merit<100){a.merit--;b.merit++}
    realign(s,a,b)
  }
  if(w.t%24===0&&s.contacts.includes(a.id)&&s.contacts.includes(b.id)&&share){
    const observer=tie(s,a.id)
    tie(s,b.id).events.push({at:w.t,kind:'轉述',detail:'公開署名 · '+a.name+'讓'+b.name+'具名。'})
    observer.events.push({at:w.t,kind:'消息',other:b.id,detail:'公開署名 · '+a.name+'把部分工作記在'+b.name+'名下。'})
  }
}
// 實際跨業務線聯辦並共同署名，才可由兩人各附一份協調紀錄。協辦不作破格所需的主持成果。
function signedCooperation(w:OfficeWorld,a:Person,b:Person){
  if(!w.national||!current(w,a)||!current(w,b)||conflicts(w,a.id,b.id)||inLawConflict(w,a.id,b.id))return
  const first=w.seats[a.seat!],other=w.seats[b.seat!]
  if(first.field===other.field&&sameAgency(first,other))return
  recordResult(a,w.t,first.field,true,false,'組織協調')
  recordResult(b,w.t,other.field,true,false,'組織協調')
}
// 半年一次，按當地短板改派主持、協辦。依任內實績和本人取捨續用人手。
// 只把前一次派工當作選人參考。彼此是否願意背書要回頭看各自付過的代價。
export function localDelegation(s:Society,place:number){
  const {w}=s,t=w.t,q=s.locals[place]
  const rounds=network(s).rounds??={},prev=rounds[place]
  const fields=[['service','民生'],['work','生產'],['safety','安全']] as const
  const [metric,topic]=fields.reduce((a,b)=>q[a[0]]<=q[b[0]]?a:b)
  const staff:Person[]=[],chairs:Person[]=[]
  for(const v of index(w).byPlace[place]){
    const p=holder(w,v,false)
    if(!p||p.id===w.player)continue
    staff.push(p)
    if((v.chief||v.committee)&&(!w.national||!provincial(place)||isCentral(place)||v.grade>=7))chairs.push(p)
  }
  if(!chairs.length)return
  const chair=chairs.find(p=>p.id===prev?.lead&&prev.pass&&roll(w.seed,p.id,t,211,6)!==0)??
    chairs[roll(w.seed,place,t,212,chairs.length)]
  // 主持與協辦在同次派工選出，兩次都要通過的競爭迴避只查一次。
  const eligible=staff.filter(p=>p.grade<chair.grade&&sameAgency(w.seats[p.seat!],w.seats[chair.seat!])&&
    !competing(s,chair,p.id)&&!competing(s,p,chair.id))
  const choose=(channel:number,host?:Person)=>{
    let best:Person|undefined,score=-Infinity
    for(const p of eligible){
      if(host&&(p===host||competing(s,host,p.id)||competing(s,p,host.id)))continue
      // 熟手較容易受邀，也可能為了主持自己的案子而婉拒。
      const former=prev?.pass&&prev.lead===chair.id&&(p.id===prev.host||p.id===prev.aide)
      if(host&&p.goal==='爭取主政'&&p.ambition>host.ambition&&roll(w.seed,p.id,t,216,3)===0)continue
      const val=p.merit/5+p.skill/4+p.grade*3+(former?27:0)+(ally(s,chair.id,p.id)?8:0)+roll(w.seed,p.id,t,channel,26)
      if(val>score){score=val;best=p}
    }
    return best
  }
  const host=choose(213)
  if(!host)return
  const aide=choose(214,host)
  if(!aide)return
  const pass=(host.skill+aide.skill+chair.trust)/3+q.budget/12>=31+roll(w.seed,place,t,215,48)
  rounds[place]={lead:chair.id,host:host.id,aide:aide.id,at:t,pass}
  q[metric]=limit(q[metric]+(pass?1:-1))
  host.links.push([t,'共事',aide.id]);aide.links.push([t,'共事',host.id])
  const share=pass&&chair.merit>0&&host.merit>0&&aide.merit<100&&
    (chair.goal==='培養後進'||chair.trust+host.trust>=75+roll(w.seed,chair.id,t,217,45))
  if(share){
    // 主官讓功給主持，主持再分給協辦。三人都在案上署名，出錯會一起受評。
    chair.merit--;aide.merit++
    signedCooperation(w,host,aide)
    help(s,chair.id,host.id,true);help(s,chair.id,aide.id,true)
    help(s,host.id,aide.id,true);help(s,aide.id,host.id,false)
    help(s,host.id,chair.id,false);help(s,aide.id,chair.id,false)
    realign(s,chair,host);realign(s,chair,aide);realign(s,host,aide)
  }else if(!pass){
    for(const p of [chair,host,aide])p.trust=limit(p.trust-1)
    if(prev?.host===host.id||prev?.aide===aide.id)split(s,host.id,aide.id)
  }
  if(w.player===null||town(s)!==place||!s.contacts.some(id=>id===chair.id||id===host.id||id===aide.id))return
  // 公開署名單和驗收結果可查。換人只記派工變動，不推測其動機。
  const detail=placeName(place,t)+' · '+topic+'聯辦，'+chair.name+'交辦、'+host.name+'主持、'+aide.name+'協辦。'+
    (share?'驗收合格，主持與協辦共同記功。':pass?'按分工交卷。':'驗收未過，三人共同說明。')+
    (prev?.lead===chair.id&&prev.host!==host.id?'上期由'+w.people[prev.host].name+'主持。':'')
  for(const [p,other] of [[chair,host],[host,aide],[aide,chair]]){
    tie(s,p.id).events.push({at:t,kind:'聯辦',other:other.id,detail})
  }
}
export function recordTie(g:Society,id:number,kind:Kind,detail:string,other?:number,vacancy?:number,assignment?:Pledge['task']){
  const w=g.w
  if(id===w.player||!w.people[id])return
  const a=tie(g,id)
  a.events.push({at:w.t,kind,detail,...(other===undefined?{}:{other}),...(vacancy===undefined?{}:{vacancy}),...(assignment?{assignment}:{})})
  // 經手同一案或爭過職缺只留下見聞，不能由此推定雙方立場。
  if(kind==='共事'||kind==='競逐'||kind==='跟隨'||kind==='約定'||kind==='解除'||kind==='轉述')return
  const change=kind==='分歧'?-1:['失約','改投','疏遠'].includes(kind)?-2:kind==='消息'?0:1
  if(kind==='宴請'||kind==='請益'||kind==='引薦')a.private=Math.min(5,a.private+1)
  else if(kind==='履約'||kind==='失約')a.credit=Math.max(-4,Math.min(4,a.credit+change))
  else if(kind!=='消息')a.work=Math.max(-5,Math.min(5,a.work+change))
  if(kind==='背書'||kind==='提攜'){
    a.public++
    help(g,me(g).id,id,true)
    const referral=w.people[id].recommend
    if(kind==='背書'||referral?.by===w.player&&referral.at===w.t)return checkPromise(g,id,kind==='背書'?'公開支持':'推薦')
  }
  if(kind==='合作'||kind==='履約'||kind==='引薦'){
    help(g,id,me(g).id,kind!=='合作')
    help(g,me(g).id,id,kind==='履約')
  }
}
export function alignment(g:Society,id:number){
  const a=g.network?.ties[id]
  if(!a||id===g.w.spouse)return 0
  return Math.max(-3,Math.min(3,Math.trunc(a.work/2)+a.credit))
}
// 提名、支持同日只算一次。非當事人無從知道閉門發言，故只記入內部往來。
export function political(s:Society,from:number,to:number,kind:Parameters<NonNullable<Hooks['political']>>[2],detail:string){
  const w=s.w
  if(from===to||!w.people[from]||!w.people[to]||conflicts(w,from,to))return
  const lastProposal=s.network?.help[from]?.[to]?.[4]
  // 遇到擱置、重議時，三個月內同一人再提同一名幹部，仍以第一次出面為準。
  if(kind==='提名'&&lastProposal!==undefined&&w.t-lastProposal<=6)return
  const negative=kind==='分歧'||kind==='失約'
  if(negative)split(s,from,to,kind==='失約'?24:12)
  // 同一輪先提名再附議，接續發言不另計成第二次相助。
  else if(kind!=='支持'||w.t-(s.network?.help[from]?.[to]?.[2]??-Infinity)>6)help(s,from,to,kind!=='支持')
  if(kind==='提名'){
    const bond=network(s).help[from][to]
    bond[3]??=0
    bond[4]=w.t
  }
  if(w.player!==from&&w.player!==to)return
  const id=w.player===from?to:from,a=tie(s,id)
  const sameDay=a.events.some(e=>e.at===w.t&&(e.kind==='提名'||e.kind==='支持'||e.kind==='提攜'))
  a.events.push({at:w.t,kind,detail})
  if(kind==='履約'||kind==='失約')a.credit=Math.max(-4,Math.min(4,a.credit+(negative?-2:1)))
  else if(negative||!sameDay)a.work=Math.max(-5,Math.min(5,a.work+(negative?-1:1)))
  meet(s,id,detail,negative?-3:sameDay?0:2)
}
// 遠方的互助只需短期索引。可見往來、任期與具名推薦保留在原本的紀錄裡。
export function expireHelp(s:Society){
  const rows=s.network?.help,w=s.w
  if(rows)incoming.delete(rows)
  for(const from in rows){
    const row=rows[+from]
    if(w.people[+from].seat===null){delete rows[+from];continue}
    for(const to in row){
      const b=row[+to]
      if(w.people[+to].seat===null||w.t-b[2]>144&&(b[3]??0)<=w.t)delete row[+to]
    }
    if(!Object.keys(row).length)delete rows[+from]
  }
}
export function coalition(s:Society,id:number,backer:number){
  const w=s.w
  if(!ally(s,backer,id)||!current(w,w.people[backer])||!current(w,w.people[id]))return false
  // 三方環狀互援，或同一提攜者反覆把機會讓給兩位已有實際橫向互助的同僚。
  for(const key in s.network?.help[id]){
    const third=+key
    if(third!==backer&&ally(s,id,third)&&ally(s,third,backer)&&current(w,w.people[third]))return true
  }
  for(const key in s.network?.help[backer]){
    const third=+key
    if(third===id||!current(w,w.people[third]))continue
    if(ally(s,backer,third)&&(ally(s,id,third)||ally(s,third,id)))return true
  }
  for(const third of sources(s,backer)){
    if(third!==id&&third!==backer&&current(w,w.people[third])&&ally(s,third,backer)&&ally(s,third,id))return true
  }
  return false
}
export function speaker(s:Society,from:number,to:number){
  const w=s.w,a=w.people[from],b=w.people[to]
  if(!a||!b||from===to||conflicts(w,from,to))return 0
  const rival=competing(s,a,to)
  if(!rival&&from!==w.player&&to!==w.player&&!s.network?.help[from]?.[to])return 0
  if(!current(w,a)||!current(w,b))return 0
  if(w.national&&(inLawConflict(w,from,to)||!authorizedSigner(w,a,w.t)))return 0
  if(reserved(s,from,to))return -2
  if(b.recommend?.by===from&&sponsor(w,b,w.t)===from)return 0
  if(rival)return -1
  let value=coalition(s,to,from)?2:ally(s,from,to)?1:0
  if(w.player===to||w.player===from){
    const id=w.player===to?from:to,t=s.network?.ties[id]
    if(t?.events.some(e=>e.at<=w.t&&e.at>=w.t-96&&['合作','履約','失約','帶教','分歧'].includes(e.kind))){
      value+=Math.sign(alignment(s,id))
    }
  }
  return Math.max(-3,Math.min(3,value))
}
// 關係只提供可查的人選。現職、分工、具名紀錄及本案迴避逐人再核；
// 同一次出面不因又有私交、合作或多人互援而重複計入。
function individualBacking(s:Society,p:Person,v:Seat,excluded?:readonly number[]){
  const {w}=s,n=s.network!,id=p.id
  const related=sources(s,id)
  const witnesses=id===w.player?new Set([...related,...Object.keys(n.ties).map(Number)]):related
  const referred=sponsor(w,p,w.t,v)
  let value=0
  for(const by of witnesses){
    const signer=w.people[by]
    if(by===id||by===referred||signer?.seat==null||signer.grade<v.grade||excluded?.includes(by))continue
    const seat=w.seats[signer.seat]
    if(provincial(v.place)&&!isCentral(v.place)&&seat.grade<7&&(seat.field!==v.field||!!seat.party!==!!v.party))continue
    if(!sameOffice(seat,v)||!seat.chief&&!seat.committee&&seat.field!==v.field||
      !authorizedSigner(w,signer,w.t)||conflicts(w,id,by)||inLawConflict(w,id,by)||businessExcluded(s,by,v.place,v.field)||
      conflictsInNomination(w,v,by,excluded))continue
    if(reserved(s,by,id)){value--;continue}
    if(competing(s,signer,id))continue
    const from=signer.terms.at(-1)!.from
    const tie=id===w.player?n.ties[by]:by===w.player?n.ties[id]:undefined
    const action=tie?.events.findLast(e=>e.at>=from&&e.at<=w.t&&e.at>=w.t-96&&
      ['合作','履約','失約','帶教','分歧','背書','疏遠','改投'].includes(e.kind))
    if(action&&['失約','分歧','疏遠','改投'].includes(action.kind)){value--;continue}
    const bond=n.help[by]?.[id]
    if(bond&&bond[2]>=from&&ally(s,by,id))value++
    else if(action?.kind==='背書'&&by===w.player)value++
    else if(action&&action.kind!=='背書'&&id===w.player)value+=Math.sign(alignment(s,by))
  }
  return Math.max(-3,Math.min(3,value))
}
export function backing(s:Society,id:number,seat:number,excluded?:readonly number[]){
  if(!s.network)return 0
  const w=s.w,v=w.seats[seat],p=w.people[id]
  if(w.national)return p&&v&&current(w,p)?individualBacking(s,p,v,excluded):0
  const recommended=sponsor(w,p,w.t)
  let value=0
  // 僅採計掌握該單位情況的在任者。具名推薦已在考察採計，不重複背書。
  for(const row of index(w).byPlace[v.place]){
    if(!row.chief&&!row.committee&&row.field!==v.field)continue
    const b=row.person
    if(b===null||b===id||b===recommended||row.grade<v.grade)continue
    if(id!==w.player&&!s.network.help[b]?.[id])continue
    if(!holder(w,row,false)||conflicts(w,id,b))continue
    if(reserved(s,b,id))value--
    else if(coalition(s,id,b)&&!competing(s,w.people[b],id))value++
    else if(id===w.player){
      const a=s.network.ties[b]
      if(a){
        const score=alignment(s,b)
        if(score&&a.events.some(e=>e.at>=w.t-96&&['合作','履約','失約','帶教','分歧'].includes(e.kind)))value+=Math.sign(score)
        if(score<0&&a.public>1)value--
      }
    }
  }
  return Math.max(-3,Math.min(3,value))
}

// 例外只解除有效約定本人、同一動作的「兩個月再約」限制。時段、精力、迴避與任職條件另核。
export function fulfillsVisit(g:Game,id:number,intent?:Intent){
  const q=g.network?.promiseTo
  return !!q&&q.id===id&&q.action===intent&&g.w.t<q.due
}

// 親自接洽、按日程往來採同一套業務判定。具名推薦、個人能力與評價另由原操作結算。
export function discussionSucceeds(g:Game,other:Person,intent:'請益'|'合作'|'推薦'){
  const {w}=g,p=me(g)
  const guidance=other.goal==='培養後進'&&intent==='請益'?18:
    other.goal==='專業深耕'&&intent==='合作'&&other.field===dutySeat(w,p)?.field?12:0
  return p.field===other.field||roll(w.seed,other.id,Math.floor(w.t/6),74,100)<other.trust+guidance
}

// 一個已實辦的「經營人脈」時段只聯繫一人。時段、精力與本期負荷全由半月日程計算。
export function routineContact(g:Game){
  const {w}=g,p=me(g),desk=dutySeat(w,p),t=w.t
  if(!desk||p.seat===null||g.ended||!mayServe(p,t)||g.visits.length>=3)return
  const lead=boss(w,p.id),contacts=new Map(g.circle.map(c=>[c.id,c]))
  const recent={上級:-Infinity,同僚:-Infinity,下屬:-Infinity,同事:-Infinity}
  const candidates:{o:Person;role:keyof typeof recent;last:number;distance:number}[]=[]
  for(const id of g.contacts){
    const o=w.people[id],c=contacts.get(id)
    if(!o||o===p||!current(w,o)||recused(g,o)||reserved(g,id,p.id)||reserved(g,p.id,id))continue
    // 同機關原可接洽，異地限已建立工作交集的直屬上級。
    if(!sameOffice(desk,w.seats[o.seat!])&&(o!==lead||access(g,id)))continue
    const direct=o!==lead&&o.grade<=p.grade&&boss(w,id)===p
    const role=o===lead?'上級':direct?'下屬':o.grade===p.grade?'同僚':'同事'
    const last=c?.times?c.last:-Infinity
    recent[role]=Math.max(recent[role],last)
    if(g.visits.includes(id)||t-last<4)continue
    candidates.push({o,role,last,distance:Math.abs(o.grade-p.grade)})
  }
  // 先拜訪直屬上級。同僚與下屬按最近聯繫的時間輪替，再由同機關其他同事補位。
  const rank={上級:0,同僚:1,下屬:2,同事:3}
  if(recent.同僚>recent.下屬){rank.同僚=2;rank.下屬=1}
  const selected=candidates.sort((a,b)=>rank[a.role]-rank[b.role]||a.last-b.last||a.distance-b.distance)[0]
  if(!selected)return
  const {o,role}=selected,id=o.id
  // 換任後先請益，日後可再談合作。請益或意見不合都不算共同辦事。
  const since=Math.max(p.assignment?.from??p.terms.at(-1)!.from,o.terms.at(-1)!.from)
  const prior=g.network?.ties[id]?.events.findLast(e=>e.at>=since&&(e.kind==='請益'||e.kind==='合作'))
  const advise=o===lead&&prior?.kind!=='請益'
  const intent:'請益'|'合作'=advise?'請益':'合作'
  const success=discussionSucceeds(g,o,intent)
  const result=advise?(success?'取得業務指點':'須先補齊材料'):(success?'確認分工':'分工未談妥')
  const detail='日常接洽 · '+intent+'，'+result+'。'
  recordTie(g,id,success?intent:'分歧',detail)
  meet(g,id,intent,success?6:-2)
  if(success){
    p.links.push([t,advise?'受教':'共事',id])
    o.links.push([t,advise?'指導':'共事',p.id])
  }
  return {id,intent,text:role+o.name+' · '+intent+'，'+result}
}
export function workload(g:Game){
  const due=g.network?.pledges.filter(q=>q.done<6)??[]
  if(!due.length)return ''
  return '另有 '+due.length+' 件尚需 '+due.reduce((n,q)=>n+6-q.done,0)+' 個時段。每個時段只計入一件差事，可在工作安排中指定優先。'
}

export function recommendLock(s:Society,by:number){
  const w=s.w,p=me(s),other=w.people[by]
  if(!other||!current(w,p)||!current(w,other)||other.grade<=p.grade||conflicts(w,by,p.id))return '須由有職權、無須迴避的上級出面'
  if(w.national&&(!authorizedSigner(w,other,w.t)||inLawConflict(w,by,p.id)||businessExcluded(s,p.id,atWork(w,other),w.seats[other.seat!].field)))return '須由有職權、無須迴避的上級出面'
  if(reserved(s,by,p.id))return '對方暫不願替你出面'
  const active=sponsor(w,p,w.t)
  if(active!==null)return w.people[active].name+'的推薦仍有效，'+ym(p.recommend!.at+48)+' 後再議'
  // 即使中途更換推薦人，也不能回頭請同一人重簽，刷新有效期。
  const previous=p.links.findLast(([at,kind,id])=>kind==='獲薦'&&id===by&&w.t-at<48)
  return previous?'同一人兩年內不再推薦，'+ym(previous[0]+48)+' 後再議':''
}
const offered='願為你具名推薦，有效兩年。調離、退休或任職條件改變時將重新審核。'
export function offerRecommendation(g:Game,other:Person){
  const w=g.w,p=me(g)
  if(recommendLock(g,other.id))return false
  p.recommend=recommendation(w,other.id)
  p.links.push([w.t,'獲薦',other.id]);other.links.push([w.t,'推薦',p.id])
  recordTie(g,other.id,'引薦',offered)
  return true
}
function mentorBlock(g:Game,id:number){
  const w=g.w,p=me(g),o=w.people[id]
  if(!o||!onDuty(g,p)||!onDuty(g,o)||o.grade>=p.grade||town(g)!==atWork(w,o)||recused(g,o))return '須是本地在職、無須迴避的下級'
  if(w.national&&!sameAgency(w.seats[p.seat!],w.seats[o.seat!]))return '須是本機關可帶教的下級'
  if(w.national&&transferReason(g,assignment(g,o,'帶教')))return '現職分工不適用或須迴避'
  if(reserved(g,id,p.id))return '對方暫不願共同署名'
  if(g.network?.pledges.some(q=>q.task==='帶教'))return '須先完成目前的帶教'
  if(g.network?.pledges.some(q=>q.id===id))return '尚有未完成的承諾'
  if(p.links.some(([at,k,target])=>k==='指導'&&target===id&&w.t-at<48))return '同一人兩年內僅帶教一次'
  if(o.training>=36)return '對方已修滿培訓'
  return ''
}
function workBlock(g:Game,o:Person){
  const w=g.w,p=me(g)
  if(!o||!onDuty(g,o)||o.grade<=p.grade||recused(g,o))return '須由有職權、無須迴避的上級出面'
  if(w.national){
    if(!onDuty(g,p))return '須能以現職承接分工'
    if(town(g)===atWork(w,o)&&!sameAgency(w.seats[p.seat!],w.seats[o.seat!]))return '須由本機關的上級交辦'
    if(transferReason(g,assignment(g,o,'主持工作')))return '現職分工不適用或須迴避'
  }
  if(g.network?.pledges.some(q=>q.id===o.id))return '尚有未完成的承諾'
}
export function contactActions(g:Game,id:number):Option[]{
  const w=g.w,p=me(g),o=w.people[id],a=w.player===id?undefined:g.network?.ties[id]
  if(o?.seat===null)return retiredGuide(g,o)?[{
    id:'探詢消息',title:'請老領導引薦',detail:'請對方介紹仍在任的舊同事。退休後不能再以原職具名推薦或表決，對方也可能婉拒。'
  }]:[]
  const arrangement=g.network?.promiseTo??g.network?.backed
  const known=(a?.work??0)>0||(a?.private??0)>0||(a?.credit??0)>0||a?.events.some(e=>e.kind==='共事')||
    arrangement?.id===id||arrangement?.rival===id
  const authority=o&&current(w,o)&&o.grade>p.grade&&!recused(g,o)
  const blocked=workBlock(g,o)
  const work=sharedTask(g,id)
  const deny=authority?undefined:'須由有職權、無須迴避的上級出面'
  const issue=blocked?undefined:brief(g,assignment(g,o,'主持工作'))
  const guide=mentorBlock(g,id)
  const profile=(f:ReturnType<typeof brief>|undefined)=>f?'「'+f.title+'」'+f.detail+' ':''

  const why:Record<Intent,[string,string?]>={
    請益:['聽取業務指點，增進私交。'],
    合作:['商談共同辦事，分歧也會留在往來紀錄。'],
    推薦:['具名推薦後輩參加培訓，成敗會影響你的信用。',!canRecommend(w,id,w.t)?recommendReason(w,id,w.t)||'目前無推薦資格':undefined],
    探詢消息:['詢問職缺、考察人選或往來。消息有日期與來源，可能過時。',g.energy<30?'精力低於 30，先休養再探詢':undefined],
    爭取推薦:['請上級根據實際合作具名推薦。有效兩年，對方可能拒絕。',recommendLock(g,id)||(!known?'先有實際接觸':undefined)],
    公開支持:['替對方的工作公開背書，其他同事可能據此判斷你的立場。',!known?'先有請益或合作紀錄':w.spouse===id?'涉及配偶，須迴避':recused(g,o)?'已申報迴避，不能公開背書':undefined],
    承接要務:[profile(issue)+'答應三個月內投入六個「主持工作」時段。失約會影響信用。'+workload(g),blocked],
    培養後進:[profile(!guide?brief(g,assignment(g,o,'帶教')):undefined)+'帶教三個月，需投入六個「主持工作」時段。交卷後讓出一點實績，對方增加實務培訓，失約有損信用。'+workload(g),guide||undefined],
    邀請協辦:[work?'請對方具名協辦'+w.people[work.id].name+'交付的「'+brief(g,work).title+'」。主持時段照計，按時交卷要分功，失約會連累對方。':'承接要務後可邀一位同地的同級或下級幹部具名協辦。',
      !work?'沒有合適的委託，或對方不便參與':!known?'先有請益或合作紀錄':undefined],
    跟隨調任:['向異地或其他機關的舊上級表達交流意願。會改為爭取交流，仍須有職缺及任用程序。',
      deny||(!known||p.seat===null||sameOffice(w.seats[o.seat!],w.seats[p.seat])?'須為曾經往來、現已調往異地或其他機關的上級':undefined)]
  }
  const choices:Option[]=intents.map(intent=>({id:intent,title:intent,detail:why[intent][0],disabled:why[intent][1]}))
  if(arrangement&&w.t<arrangement.due){
    const option=choices.find(o=>o.id===arrangement.action)!
    if(arrangement.rival===id){
      const warning='在 '+date(arrangement.due)+' 前替'+o.name+'出面，會違背對'+w.people[arrangement.id].name+'的約定。'
      option.confirm='確定改為'+arrangement.action+o.name+'？'+w.people[arrangement.id].name+'會認為你失信，組織評價也會下降。'
      option.detail+=warning
    }else if(fulfillsVisit(g,id,arrangement.action))option.detail='依約辦理。'+option.detail
  }
  return choices
}
function introduction(g:Game,o:Person){
  const w=g.w,known=new Set(g.circle.map(c=>c.id)),past=g.network?.ties[o.id]
  if((past?.credit??0)<0||past?.events.some(e=>e.kind==='失約'&&w.t-e.at<=48))return {text:'先前的承諾沒有兌現，這次婉拒了引薦。'}
  const potential=new Map<number,string>()
  const consider=(id:number,source:string)=>{
    const other=w.people[id]
    if(id===w.player||id===w.spouse||id===o.id||known.has(id)||!other||!current(w,other)||potential.has(id))return
    potential.set(id,source)
  }
  for(const [when,k,id] of o.links.toReversed()){
    if(when<=w.t&&k!=='競逐')consider(id,ym(when)+' 與其有「'+k+'」紀錄')
  }
  const term=o.terms.at(-1)
  if(term){
    const seat=w.seats[term.seat]
    for(const v of index(w).byPlace[seat.place]){
      const colleague=holder(w,v,false)
      if(!colleague||!sameAgency(v,seat)||v.field!==seat.field||!!v.party!==!!seat.party)continue
      const from=colleague.terms.at(-1)!.from
      if(from<(term.to??o.retire))consider(colleague.id,ym(Math.max(term.from,from))+' 起曾在同一單位任職')
    }
  }
  if(!potential.size)return {text:'暫時想不到其他仍在任的舊同事可供引薦。'}
  const id=[...potential.keys()].find(i=>w.people[i].grade>me(g).grade)??potential.keys().next().value!
  const text='老領導'+o.name+'引薦'+w.people[id].name+'，'+potential.get(id)+'。現可直接接洽，尚未表明立場。'
  meet(g,id,'老領導'+o.name+'介紹的同事')
  recordTie(g,id,'轉述',text)
  return {text,other:id}
}
function inquiry(g:Game,o:Person):{text:string;other?:number;vacancy?:number}{
  if(o.seat===null)return introduction(g,o)
  const w=g.w,place=atWork(w,o),a=g.network?.ties[o.id]
  if(w.national&&!current(w,o))return {text:'對方暫無可核對的人事消息。'}
  const desk=w.seats[o.seat]
  const willing=assisted(w.difficulty)||(a?.private??0)+(a?.work??0)>=(w.difficulty==='寫實'?2:1)||o.goal==='培養後進'
  if(!willing)return {text:'對方只談公開業務，未透露人事消息。'}
  const review=underReview(w)
  if(review){
    // 本人可以談自己的徵詢。參與考察機關的轉述至多一位，不透露排序或內部評分。
    const other=review.opening!.contest!.candidates.map(x=>x.id).filter(id=>id!==w.player)
    const self=other.includes(o.id)
    const reports=appointmentBoard(w,review).includes(o)&&!conflicts(w,me(g).id,o.id)&&
      (!w.national||!conflictsInContest(w,review.opening!.contest!,o.id)&&!businessExcluded(g,o.id,review.place,review.field)&&
        !businessExcluded(g,o.id,meetingPlace(review),review.field))
    if(self||reports&&other.length){
      const id=self?o.id:other[roll(w.seed,o.id,review.opening!.since,221,other.length)]
      const text=(self?o.name+'本人表示':'據'+o.name+'轉述，'+w.people[id].name)+'也曾就「'+title(review,w.t)+'」接受徵詢。尚未正式任用。'
      if(!self)recordTie(g,id,'轉述',text)
      return {other:id,text,vacancy:review.id}
    }
  }
  const s=index(w).byPlace[place].find(v=>v.opening&&sameAgency(v,desk)&&v.grade>=me(g).grade&&v.grade<=me(g).grade+1&&
    (v.field===o.field||o.grade>=v.grade))
  if(s)return {text:'具名轉述 · '+placeName(place,w.t)+title(s,w.t)+'已出缺，尚無正式任用通知。'}
  const related=o.links.findLast(([at,k,id])=>at<=w.t&&w.t-at<=96&&id!==w.player&&w.people[id].seat!==null&&['共事','推薦','指導'].includes(k))
  if(related){
    const b=w.people[related[2]]
    meet(g,b.id,o.name+'曾介紹的同事')
    recordTie(g,b.id,'轉述',o.name+'曾在談話中介紹這位同事。')
    return {other:b.id,text:'本人轉述 · '+ym(related[0])+'曾與'+b.name+'有「'+related[1]+'」往來，現在可向他請益。'}
  }
  const senior=index(w).byPlace[place].find(v=>sameAgency(v,desk)&&v.grade>me(g).grade&&v.person!==null&&w.people[v.person].retire<=w.t+24)
  return {text:senior?'傳聞 · '+title(senior,w.t)+'可能在一年內交接，未獲證實。':'近期沒有可以核對的新消息。'}
}
export function outreach(g:Game,o:Person,intent:Intent){
  const w=g.w,id=o.id,p=me(g),name=o.name
  let text='',kind:Kind='合作',other:number|undefined,vacancy:number|undefined
  if(o.seat===null&&(intent!=='探詢消息'||!retiredGuide(g,o)))throw Error('目前無法公務往來')
  if(intent==='探詢消息'){
    const intel=inquiry(g,o)
    text=intel.text;kind='消息';other=intel.other;vacancy=intel.vacancy
  }else if(intent==='爭取推薦'){
    const a=g.network?.ties[id]
    const deny=recommendLock(g,id)
    if(deny)throw Error(deny)
    const handled=a?.events.some(e=>w.t-e.at<=96&&['合作','履約','帶教'].includes(e.kind))
    if(a&&handled&&a.work>0&&a.credit>=0&&(a.work+a.private+a.credit>=2||o.goal==='培養後進')&&offerRecommendation(g,o)){
      meet(g,id,intent,3)
      return name+' · '+offered
    }else{text='認為共同辦理的成果還不足，這次沒有出面。';kind='消息'}
  }else if(intent==='邀請協辦'){
    const q=sharedTask(g,id)
    if(!q)throw Error('沒有合適的委託，或對方不便參與')
    other=q.id
    if(!reserved(g,id,p.id)&&(o.field===p.field||alignment(g,id)>0||o.goal==='培養後進')){
      q.partner=id
      if(w.national){q.partnerAt=w.t;q.assistant=pledgeDuty(g,o)}
      kind='約定'
      text='願為你協辦'+w.people[q.id].name+'的「'+brief(g,q).title+'」，約定具名分功。'
    }else{
      kind='消息'
      text='有不同考量，暫時不願一同署名。'
    }
  }else if(intent==='培養後進'){
    const deny=mentorBlock(g,id)
    if(deny)throw Error(deny)
    if(o.field===p.field||alignment(g,id)>0||o.ambition>=55){
      const q=assignment(g,o,'帶教')
      network(g).pledges.push(q)
      kind='約定'
      text='願意接手「'+brief(g,q).title+'」。最遲 '+date(q.due-1)+' 排完六個「主持工作」時段，完成後分功。'
    }else{
      kind='消息'
      text='希望專心原職，先有過合作再考慮研習。'
    }
  }else if(intent==='承接要務'){
    // 來訪尚未答覆時也能自行接洽。兩個入口只認原約，不能另立同一件差事。
    const blocked=workBlock(g,o)
    if(blocked)return name+' · '+blocked+'，沒有另作承諾。'
    const q=assignment(g,o,'主持工作')
    network(g).pledges.push(q)
    kind='約定'
    text='委託你主持專項工作「'+brief(g,q).title+'」。最遲 '+date(q.due-1)+' 排完六個「主持工作」時段。'
  }else{
    const follow=intent==='跟隨調任'
    if(follow){
      w.preference='爭取交流'
      w.follow={id,seat:o.seat!,until:w.t+48}
    }
    kind=follow?'跟隨':'背書'
    const office=w.seats[o.seat!],destination=office.agency?agencyName(office.agency,w.t):placeName(atWork(w,o),w.t)
    text=follow?'已收到你希望前往'+destination+'合作的意願，兩年內優先爭取該處職缺，對方離任即止。':'獲得你的公開支持。其他班子成員也聽到了你的表態。'
    // 只有在場且正與對方競爭的人會對公開支持產生反應。
    if(!follow)for(const peer of g.contacts){
      const rival=w.people[peer]
      if(rival.seat===null||!sameOffice(w.seats[rival.seat],office)||!rival.links.some(([t,k,x])=>k==='競逐'&&x===id&&w.t-t<72))continue
      recordTie(g,peer,'分歧','聽聞你支持競爭對手'+name+'，對合作有所保留。',id)
    }
  }
  const result=recordTie(g,id,kind,text,other,vacancy)
  meet(g,id,intent,kind==='消息'?1:3)
  return name+' · '+text+(result??'')
}
function checkPromise(g:Society,id:number,action:PromiseTo['action']){
  const n=g.network,q=n?.promiseTo??n?.backed
  if(!q||!n||g.w.t>=q.due||action!==q.action||(id!==q.id&&id!==q.rival))return
  if(n.backed&&id===q.id)return
  delete n.promiseTo
  const p=me(g),w=g.w,other=w.people[q.id],kept=id===q.id
  const detail=kept?'你依約'+action+other.name+'。對方也具名為你的工作作證，往後考察仍須有相應職權。':
    '你改為'+action+w.people[id].name+'，對'+other.name+'的約定落空。'
  political(g,q.id,p.id,kept?'履約':'失約',detail)
  if(kept){
    // 出面後至截止日仍可反悔，不能先替甲作證，再替乙作證而兩面得利。
    if(q.rival!==undefined)n.backed=q
  }else{
    if(n.backed&&action==='推薦'&&other.recommend?.by===p.id)delete other.recommend
    delete n.backed
    p.trust=limit(p.trust-2)
  }
  return detail
}
export function closePledges(g:Game,log:(text:string,id:number)=>void){
  if(!g.network)return
  const w=g.w,p=me(g),promise=g.network.promiseTo
  const gone=g.ended||p.seat===null||!!p.death,paused=!mayServe(p,w.t)
  if(g.network.backed&&(g.network.backed.due<=w.t||gone))delete g.network.backed
  if(promise){
    const o=w.people[promise.id]
    // 停職暫留期限，復職後仍須核對推薦資格。當事人確定離任或必須迴避時就地結束。
    const changed=promise.from!==undefined&&(p.terms.at(-1)!.from>promise.from||o.terms.at(-1)!.from>promise.from)
    if(gone||changed||!current(w,o)||recused(g,o)||(paused?w.t>=promise.due:
      promise.action==='推薦'&&!!recommendReason(w,o.id,w.t))){
      const why=gone?'本人已交職':paused?'期限內未能復職':'任職、迴避或推薦條件已改變'
      const text=why+'，與'+o.name+'約定的「'+promise.action+'」解除。'
      recordTie(g,o.id,'解除',text)
      log(text,o.id);delete g.network.promiseTo
    }else if(w.t>=promise.due){
      const text='未依約「'+promise.action+'」'+o.name+'，對方撤回合作意向。'
      political(g,o.id,p.id,'失約',text)
      p.trust=limit(p.trust-2);log(text,o.id);delete g.network.promiseTo
    }
  }
  if(!g.network.pledges.length)return
  g.network.pledges=g.network.pledges.filter(q=>{
    const met=q.done>=6,o=w.people[q.id]
    // 協辦可以晚於主持人簽約。逐期核對協辦人加入時的原任期，交接只解除這份協辦。
    if(w.national&&q.partner!==undefined){
      const a=w.people[q.partner]
      if(!canAssist(g,a,q)){
        const text='「'+brief(g,q).title+'」協辦分工變更，解除'+a.name+'的協辦，不再分功或連帶追責。'
        recordTie(g,a.id,'解除',text,o.id)
        log(text,a.id)
        delete q.partner
        delete q.partnerAt
        delete q.assistant
      }
    }
    let reason=transferReason(g,q)
    if(!reason&&w.t<q.due){
      // 到期日只交卷，最後可排工的是前一期。若此時仍停職，到期當天才復職也無從補工。
      if(w.national&&!met&&w.t===q.due-1){
        if(workPaused(g,q))q.interrupted=w.t
        else delete q.interrupted
      }
      return true
    }
    if(!reason&&(workPaused(g,q)||!met&&q.interrupted===q.due-1))reason=paused?'期限內未能復職':'期限內未能恢復分工'
    // 已投入六格者保留成果，交接時提早交卷。異動後不補授舊職權、追認培訓或追加分功。
    if(reason){
      const text=reason+'，'+o.name+'「'+brief(g,q).title+'」'+(met?'已完成並交卷':'移交，解除原約定')+
        '。已投入 '+q.done+'／6 個時段。'
      recordTie(g,o.id,met?'履約':'解除',text,undefined,undefined,q.task)
      if(q.partner!==undefined)recordTie(g,q.partner,met?'合作':'解除',text,o.id)
      log(text,o.id)
      return false
    }
    if(q.task==='帶教'){
      let text='為'+o.name+'辦理「'+brief(g,q).title+'」，投入 '+q.done+'／6 個時段。'
      if(met){
        p.links.push([w.t,'指導',o.id]);o.links.push([w.t,'受教',p.id])
        o.training=Math.min(36,o.training+1)
        if(p.merit>0&&o.merit<100){p.merit--;o.merit++}
        help(g,p.id,o.id,true);help(g,o.id,p.id,false)
        text+='研習結業，共同署名，日後仍須依資格任用。'
      }else{
        p.trust=limit(p.trust-2)
        text+='未按約指導，研習未能結業。'
      }
      if(w.national)recordResult(p,w.t,o.field,met,true,'培養幹部',q.lastWork??q.start)
      recordTie(g,o.id,met?'帶教':'失約',text,undefined,undefined,q.task)
      meet(g,o.id,text,met?5:-5);log(text,o.id)
      return false
    }
    let text=(met?'履行':'未履行')+'對'+o.name+'的主持承諾「'+brief(g,q).title+'」，投入 '+q.done+'／6 個時段。'
    if(q.partner!==undefined){
      const a=g.w.people[q.partner],p=me(g)
      // 實際交卷才計入三方往來，三條協助分屬不同方向，單次具名不夠形成互援。
      if(met){
        if(p.merit>0&&a.merit<100){p.merit--;a.merit++}
        text+='協辦人'+a.name+'依約分功。'
        signedCooperation(w,p,a)
        help(g,p.id,a.id,true)
        help(g,a.id,o.id,true)
      }else{
        a.trust=limit(a.trust-1)
        text+='協辦人'+a.name+'也須說明延誤。'
      }
      recordTie(g,a.id,met?'合作':'分歧',text,o.id)
      meet(g,a.id,text,met?4:-5)
    }
    // 完成委託同時有工作經歷和履約紀錄，單是答應不能預支合作資歷。
    if(met){
      const a=tie(g,o.id)
      a.work=Math.min(5,a.work+1)
    }
    recordTie(g,o.id,met?'履約':'失約',text,undefined,undefined,q.task)
    meet(g,o.id,text,met?5:-8)
    me(g).trust=limit(me(g).trust+(met?2:-3))
    log(text,o.id)
    return false
  })
}
export function visibleNetwork(g:Game):KnownNetwork{
  const w=g.w,n=g.network
  const all=Object.entries(n?.ties??{}).map(([id,t])=>({id:+id,t})).filter(({t})=>t.events.length)
    .sort((a,b)=>b.t.events.at(-1)!.at-a.t.events.at(-1)!.at)
  const people=all.map(({id,t})=>{
    const person=w.people[id],s=person.seat===null?undefined:w.seats[person.seat]
    const direct=t.events.some(e=>e.kind!=='聯辦'&&e.kind!=='消息'&&e.kind!=='轉述')||g.circle.some(c=>c.id===id&&c.times>0)
    const parted=t.events.findLast(e=>['疏遠','改投'].includes(e.kind)&&w.t-e.at<24)
    const standing=!direct?'通報或轉述':parted?parted.kind:t.credit<0?'承諾失信':t.credit>0?'履約可靠':t.work<0?'合作有分歧':t.work>=2?'多次合作':t.private>1?'常有私交':
      t.events.at(-1)?.kind==='競逐'?'競逐同職':t.events.at(-1)?.kind==='共事'?'曾經共事':'曾有往來'
    return {id,direct,name:person.name,rank:person.grade,post:s?title(s,w.t):personPost(w,person),standing,last:ym(t.events.at(-1)!.at),
      events:t.events.toReversed().map(e=>({label:date(e.at)+' · '+e.kind,value:e.detail}))}
  })
  const connections=all.flatMap(({id,t})=>t.events.flatMap(e=>e.other===undefined||e.other===id?[]:
    [{from:id,to:e.other,e}])).sort((a,b)=>b.e.at-a.e.at).map(({from,to,e})=>({from,to,reason:date(e.at)+' · '+e.kind+' · '+e.detail}))
  const orders=workOrders(g)
  const promises=orders.filter(q=>q.done<6).map(q=>({person:q.person,label:q.name,value:'「'+q.title+'」'+
    (q.paused?'暫停履職 · ':'')+'主持工作 '+q.done+'／6 時段 · 最後安排 '+date(q.due-1)+
    (q.partner===undefined?'':' · '+w.people[q.partner].name+'協辦')}))
  const promised=n?.promiseTo??n?.backed
  const appointment=promised&&!g.ended?{person:promised.id,name:w.people[promised.id].name,
    action:promised.action,rival:promised.rival,rivalName:promised.rival===undefined?undefined:w.people[promised.rival].name,
    due:promised.due,kept:!!n?.backed,paused:!mayServe(me(g),w.t)}:undefined
  if(appointment&&!appointment.kept)promises.unshift({person:appointment.person,label:appointment.name,value:
    (appointment.paused?'暫停履職 · ':'')+'最遲 '+date(appointment.due-1)+' 接洽「'+appointment.action+'」'+
    (appointment.rivalName===undefined?'':'，改為'+appointment.action+appointment.rivalName+'算失約')})
  const exchanges=councilPromises(w)
  promises.push(...exchanges)
  for(const q of exchanges){
    const id=q.person,p=w.people[id],post=p.seat===null?'已卸任':title(w.seats[p.seat],w.t)
    const when=w.council?.promises.find(x=>x.by===w.player&&x.peer===id||x.peer===w.player&&x.by===id)?.from??w.t
    let person=people.find(x=>x.id===id)
    if(!person){
      person={id,name:p.name,rank:p.grade,post,direct:true,standing:'交換支持',last:ym(when),events:[]}
      people.push(person)
    }
    person.direct=true
    person.events.unshift({label:date(when)+' · 交換支持約定',value:q.value})
  }
  const signals=all.flatMap(({id,t})=>t.events.filter(e=>e.kind==='消息').map(e=>({at:e.at,label:w.people[id].name+' · '+ym(e.at)+(w.t-e.at>24?' · 舊聞':''),value:e.detail})))
    .sort((a,b)=>b.at-a.at).slice(0,6)
  const minutes=all.flatMap(({t})=>t.events.filter(e=>e.kind==='聯辦').map(e=>({at:e.at,label:ym(e.at)+' · 聯辦通報',value:e.detail})))
    .sort((a,b)=>b.at-a.at).filter((r,i,a)=>!i||a[i-1].at!==r.at).slice(0,4).map(({label,value})=>({label,value}))
  const endorsed=all.filter(({t})=>t.public>0&&t.events.some(e=>w.t-e.at<=96&&['背書','提攜'].includes(e.kind)))
  const perception=endorsed.length>1?'你曾替不同人出面，旁人對你的立場看法不一。':endorsed.length?
    '近年公開支持過'+w.people[endorsed[0].id].name+'，外人可能把你視為對方的人馬。':'尚無明確的公開站隊紀錄。'
  const mutual=(o:Person)=>current(w,o)&&current(w,me(g))&&ally(g,w.player!,o.id)&&ally(g,o.id,w.player!)
  return {people,connections,promises,orders,appointment,signals,minutes,perception,directory:directory(g,promises,contactActions,mutual)}
}
