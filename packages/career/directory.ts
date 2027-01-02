import {centralPeers} from './officials/congress.ts'
import {mayHold,mayServe} from './officials/model.ts'
import type {Option,View} from './api.ts'
import {appointmentBoard,meetingPlace} from './council.ts'
import {supervisorLabel} from './inspectionCareer.ts'
import type {Game} from './life.ts'
import type {KnownNetwork,Network} from './network.ts'
import {activePost,agencyName,activeRegions,isCentral,boss,committee,conflicts,dutySeat,gradeName,holder,index,local,parentOf,placeName,province,provincial,sameAgency,sameOffice,title,
  type OfficeWorld,type Person,type Seat} from './officials.ts'
import {destinationWait,offerTerms,fitsAim,postOpportunity,requestedOffice,sponsor} from './officials/appointments.ts'
import {atWork,me,personPost,town} from './society.ts'
import {date,ym} from './time.ts'

type Intention=NonNullable<OfficeWorld['aim']>
type Item=View['intent']['options'][number]
function agenda(g:Game,postsOnly=false){
  const {w}=g,p=me(g),t=w.t,items:{view:Item;aim:Intention}[]=[]
  if(!w.national||g.ended||!mayServe(p,t)||p.seat===null||p.handover!==undefined)return items
  const current=w.seats[p.seat],here=current.place
  const known=new Map<number,string>(),notices=new Map<string,string>()
  if(current.agency){
    if(holder(w,current,false)===p)notices.set(current.agency,'任職機關通報')
  }else{
    known.set(parentOf(here),'直屬上級通報')
    known.set(here,'任職機關通報')
  }
  for(const c of g.circle){
    const contact=w.people[c.id]
    if(!c.times||t-c.last>48||c.last>t||!contact||contact.seat===null||contact.assignment)continue
    const term=contact.terms.at(-1)!
    if(term.from>c.last)continue
    const {place,agency}=w.seats[contact.seat],source=contact.name+' · '+ym(c.last)+' 往來'
    if(agency){
      if(!notices.has(agency))notices.set(agency,source)
    }else if(!known.has(place))known.set(place,source)
  }
  const add=(aim:Intention,text:string,source:string,detail:string,blocked?:string)=>{
    const limits=destinationWait(w,aim.place,t)||undefined
    items.push({aim,view:{key:aim.key,title:text,source,detail,blocked:blocked||limits}})
  }
  // 實缺只在已知範圍揭示，未開缺的機關可表達方向，無從得知其內部名單。
  for(const id of w.pending){
    const s=w.seats[id],o=s.opening,source=s.agency?notices.get(s.agency):known.get(s.place)
    if(!o||!source||!activePost(s,t)||o.contest||o.viaExchange&&s.grade===p.grade||s.grade<p.grade||s.grade>p.grade+2)continue
    const until=t+12
    const {early,blocked}=postOpportunity(w,p,s,until)
    const leap=s.grade===p.grade+2
    if(leap&&!early)continue
    add({kind:'職位',key:'post/'+s.key+'/'+o.since,place:s.place,seat:s.id,since:o.since,from:t,until},
      placeName(s.place,t)+' · '+title(s,t),source+' · '+ym(o.since)+' 出缺',
      gradeName(s.grade,t)+(leap?'。久缺可申報越級，須上級核准。':early?'。可申報破格，須上級核准。':'。')+'本輪提名前可提出，至多保留半年。仍須考察、議決與正式交接。',blocked)
  }
  if(postsOnly)return items
  for(const r of activeRegions(w)){
    const place=r.id
    if(isCentral(place)){
      const agencies=new Set<string>()
      for(const s of index(w).byPlace[place]){
        if(!s.agency||agencies.has(s.agency)||s.grade>p.grade+1||s.grade<p.grade||!activePost(s,t)||
          s.field!==p.field&&s.field!==current.field&&s.agency!==current.agency&&p.grade<5)continue
        const name=agencyName(s.agency,t)
        if(!name)continue
        agencies.add(s.agency)
        add({kind:'部門',key:'agency/'+s.agency,place,agency:s.agency,from:t,until:t+48},
          name+' · 機關交流','對口部門交流通知 · '+ym(t),'兩年內就對口實缺爭取調入，須按職務另查資格。',s.party&&!p.party?'須有黨員資格':undefined)
      }
    }else if(r.level==='province'||known.has(place)){
      const source=known.get(place)??'跨省交流登記'
      add({kind:'地區',key:'area/'+r.key,place,from:t,until:t+48},
        placeName(place,t)+(r.level==='province'?' · 含所轄地區':''),source+' · '+ym(t),
        '兩年內就當地實缺表達意願，接受平調或逐級提拔。交流受留任期、家庭安排與職務迴避約束。')
    }
  }
  return items
}
function targetLabel(w:OfficeWorld,a:Intention){
  if(a.seat!==undefined)return placeName(a.place,w.t)+' '+title(w.seats[a.seat],w.t)
  return a.agency?agencyName(a.agency,w.t)??'原機關':placeName(a.place,w.t)
}
export function intentView(g:Game):View['intent']{
  const {w}=g,a=w.aim,items=agenda(g)
  const alive=a&&a.from<=w.t&&w.t<a.until&&(a.seat===undefined||fitsAim(w,w.seats[a.seat],w.t))
  return {limits:items.length?offerTerms(w):[],current:alive&&items.length?targetLabel(w,a)+' · 至 '+ym(a.until)+' 前':'',options:items.map(x=>x.view)}
}
export function checkAim(g:Game,key:string){
  const items=agenda(g)
  if(!items.length)throw Error('目前無法提出任用意願。')
  if(!key){
    if(!g.w.aim||g.w.aim.until<=g.w.t)throw Error('沒有待撤回的任用意願。')
    return
  }
  const row=items.find(i=>i.aim.key===key)
  if(!row||row.view.blocked)throw Error(row?.view.blocked||'消息已失效，請重看本輪職缺。')
  return row.aim
}
export function registerAim(g:Game,key:string){
  const {w}=g,a=checkAim(g,key)
  if(!a){
    const prior=w.aim!
    if(prior.kind==='職位'){
      g.withdrawnPosts=(g.withdrawnPosts??[]).filter(row=>row.key!==prior.key&&row.until>w.t)
      g.withdrawnPosts.push({key:prior.key,until:prior.until})
    }
    delete w.aim
    return '撤回任用意願，已在辦的考察與原有任命不變。'
  }
  return fileAim(w,a)
}
function fileAim(w:OfficeWorld,a:Intention){
  w.aim=a
  return '登記爭取'+targetLabel(w,a)+'。意願有效至 '+ym(a.until)+' 前，組織仍須審查實缺與資格。'
}

// 僅在實辦人脈時段看一次名冊。與手動申報共用消息來源、職缺資格、意願效期及原有任用程序。
export function pursueOpening(g:Game){
  const {w,pursuits}=g,t=w.t,p=me(g)
  const promotion=pursuits?.includes('爭取升遷'),exchange=pursuits?.includes('爭取交流')
  if(!w.national||!promotion&&!exchange||p.seat===null||p.assignment||!mayHold(p,t)||p.holdUntil>t||
    w.offer||w.pendingTour||w.aim&&w.aim.until>t||requestedOffice(w)||underReview(w))return
  const current=w.seats[p.seat]
  let selected:{aim:Intention;kind:string;priority:number}|undefined
  for(const {aim,view} of agenda(g,true)){
    if(view.blocked||aim.seat===undefined||g.withdrawnPosts?.some(row=>row.key===aim.key&&row.until>t))continue
    const s=w.seats[aim.seat],higher=s.grade>p.grade,away=!sameOffice(current,s)
    if(w.preference==='爭取黨務'&&!s.party||w.preference==='爭取交流'&&!away)continue
    if(higher?!promotion:!exchange||!away)continue
    // 同時委託時先看提拔，再看同級交流。同類先看專業對口，保留原名冊順序。
    const priority=Number(higher)*2+Number(s.field===p.field)
    if(!selected||priority>selected.priority)selected={aim,kind:higher?'爭取升遷':'爭取交流',priority}
  }
  if(!selected)return
  const {kind,aim}=selected
  return {summary:kind+'（'+targetLabel(w,aim)+'）',text:kind+' · '+fileAim(w,aim)}
}

export function access(g:Game,id:number){
  const p=g.w.people[id]
  if(!p||p.seat===null||g.circle.some(c=>c.id===id))return ''
  if(centralPeers(g.w,me(g)).includes(id))return ''
  const here=town(g),current=dutySeat(g.w,me(g))
  if(atWork(g.w,p)===here&&(!isCentral(here)||current&&sameAgency(current,dutySeat(g.w,p)!)))return ''
  const introduced=me(g).links.some(link=>link[2]===id)||g.contacts.some(i=>g.w.people[i].links.some(link=>link[2]===id))
  return introduced?'':'須先有工作交集或經人引薦'
}
function elder(g:Game,o:Person){
  const p=me(g),c=g.circle.find(x=>x.id===o.id)
  const seniorAt=(at:number)=>{
    const grade=(who:Person)=>{
      const v=who.terms.findLast(r=>r.from<=at&&(r.to===undefined||r.to>at))
      return v?g.w.seats[v.seat].grade:undefined
    }
    const a=grade(o),b=grade(p)
    return a!==undefined&&b!==undefined&&a>b
  }
  return c?.reason==='直屬上司'||c?.reason==='老領導'||p.links.some(([at,k,id])=>id===o.id&&(k==='獲薦'||k==='受教'&&seniorAt(at)))||
    p.terms.some(r=>r.by===o.id)||!!c&&!!g.network?.ties[o.id]?.events.some(e=>['引薦','履約','請益','合作'].includes(e.kind)&&seniorAt(e.at))
}
export function retiredGuide(g:Game,o:Person){
  if(g.w.national&&(o.death||!mayServe(o,g.w.t)||o.awaitingPost||
    (o.departure?!['退休','提前退休','病退'].includes(o.departure.reason):o.retire>g.w.t)))return false
  return o.seat===null&&o.resigned===undefined&&o.id!==g.w.player&&o.id!==g.w.spouse&&elder(g,o)
}
export function underReview(w:OfficeWorld){
  return w.pending.map(id=>w.seats[id]).find(s=>{
    const c=s.opening?.contest
    return c&&c.winner===undefined&&(w.offer?.seat===s.id||c.answer==='accept')&&c.candidates.some(x=>x.id===w.player)
  })
}
type Encounter=Network['ties'][number]['events'][number]
type Card={id:number;name:string;post:string;grade:string;rank:number;place:string;role:string;standing:string;source:string;next:string}
export type Group='升遷關係人'|'領導班子'|'下屬'|'競爭者'|'政治班底'|'老領導與舊識'|'人情與承諾'
export type Directory={
  rank:number;target:string
  groups:{label:Group;hint:string;empty:string;rows:Card[]}[]
}

function forecast(g:Game){
  const w=g.w,p=me(g),s=dutySeat(w,p)
  if(!s)return
  const aim=w.national&&w.aim&&w.aim.from<=w.t&&w.t<w.aim.until?w.aim:undefined
  if(aim?.seat!==undefined){
    const post=w.seats[aim.seat]
    if(post&&fitsAim(w,post,w.t))return post
  }
  const request=requestedOffice(w)
  const area=aim?.kind==='部門'||aim?.kind==='地區'?aim.place:request?.place??s.place
  if(isCentral(area)){
    const agency=aim?.agency??request?.agency??s.agency
    if(!agency)return
    const options=index(w).byPlace[area].filter(v=>v.agency===agency&&activePost(v,w.t)&&(!v.party||p.party))
    return options.find(v=>v.grade===p.grade+1)??options.find(v=>v.grade===p.grade&&v.id!==p.seat)
  }
  if(p.grade>=(w.national?8:6))return
  const party=w.preference==='爭取黨務'||s.party
  for(let place=area;;place=parentOf(place)){
    const seats=index(w).byPlaceGrade[place][p.grade+1]
    const same=seats.filter(v=>!!v.party===!!party)
    if(seats.length)return same.find(v=>v.field===s.field)??same[0]??seats[0]
    if(provincial(place)||w.preference==='留在本地')break
  }
}
const isLead=(s:Seat)=>s.chief||s.committee||s.grade>=(local(s.place)?3:5)
function meetingVenue(w:OfficeWorld,goal:Seat){
  const place=meetingPlace(goal)
  if(!isCentral(place))return placeName(place,w.t)+(provincial(place)&&!w.national?'部務會商':'班子議事')
  if(goal.grade>=7)return '中央組織會商'
  return (goal.agency&&agencyName(goal.agency,w.t)||'本機關')+'人事會商'
}
const publicWork=(e:Encounter)=>!['消息','轉述','聯辦','共事','約定','請益','宴請','跟隨','競逐'].includes(e.kind)
function impression(events:Encounter[],t:number){
  const last=withdrawal(events,t)??events.findLast(publicWork)
  if(!last)return events.some(e=>e.kind==='請益'||e.kind==='宴請')?'有私交，立場未明':'立場未明'
  if(t-last.at>96)return '久未合作'
  if(last.kind==='改投'||last.kind==='疏遠')return t-last.at<24?'暫不出面':'合作待重建'
  if(last.kind==='分歧'||last.kind==='失約')return '合作有保留'
  if(last.kind==='背書'||last.kind==='提攜'||last.kind==='提名')return '有過公開表態'
  if(last.kind==='履約')return '有履約紀錄'
  if(last.kind==='帶教')return '研習已結業'
  return '曾有合作'
}
function withdrawal(events:Encounter[],t:number){
  return events.findLast(e=>['改投','疏遠'].includes(e.kind)&&t-e.at<24)
}
function source(t:number,event:Encounter){
  const basis=event.kind==='聯辦'?'公開通報':event.kind==='消息'?'消息':'親歷'
  return basis+' · '+ym(event.at)+' '+event.kind+(t-event.at>(event.kind==='消息'?24:96)?'（舊紀錄）':'')
}

// 每一行都來自職務名冊或主角知悉的紀錄。私下表決、NPC 互援強度和考察分數不進這個投影。
export function directory(g:Game,promises:KnownNetwork['promises'],actions:(g:Game,id:number)=>Option[],mutual:(o:Person)=>boolean):Directory{
  const w=g.w,t=w.t,p=me(g),here=town(g),n=g.network,lead=boss(w,p.id),sponsorId=sponsor(w,p,t)
  const review=underReview(w),goal=review??forecast(g),places=index(w).byPlace
  const group=committee(w,here,dutySeat(w,p)),board=goal?appointmentBoard(w,goal):[]
  const target=goal?(review?'考察中':'參考職務')+' · '+placeName(goal.place,t)+' '+title(goal,t)+'（'+gradeName(goal.grade,t)+'）':
    p.seat===null?'已交接，回顧任內往來':p.grade>=(w.national?8:6)?'已達開放上限，仍可參與同級交流':'本地沒有下一級對應職務'
  const evidence=(id:number)=>n?.ties[id]?.events??[]
  const appointment='現職名冊 · '+ym(t)
  const groups:Directory['groups']=[]
  function add(label:Group,hint:string,empty:string){
    const rows:Card[]=[]
    groups.push({label,hint,empty,rows})
    return rows
  }
  const byPerson=new Map<number,Option[]>()
  function action(o:Person,id:string){
    if(!byPerson.has(o.id))byPerson.set(o.id,actions(g,o.id))
    return byPerson.get(o.id)!.find(v=>v.id===id)
  }
  function card(o:Person,role:string,next:string,basis=appointment,stance=impression(evidence(o.id),t)):Card{
    const region=o.seat===null?w.seats[o.terms.at(-1)!.seat].place:atWork(w,o)
    return {id:o.id,name:o.name,post:personPost(w,o),grade:gradeName(o.grade,t),rank:o.grade,place:placeName(region,t),
      role,standing:conflicts(w,p.id,o.id)?'配偶須迴避':stance,source:basis,
      next:g.ended?'查閱任職與往來紀錄':conflicts(w,p.id,o.id)?'涉及配偶的考察、推薦、表決均須迴避。':next}
  }
  const known=new Set<number>([
    ...g.circle.map(v=>v.id),...p.links.map(([, ,id])=>id),...Object.keys(n?.ties??{}).map(Number),
    ...p.terms.flatMap(x=>x.by===undefined?[]:[x.by])
  ])
  known.delete(p.id)
  const people=[...known].map(id=>w.people[id]).filter(Boolean)
  const current=dutySeat(w,p)
  const homeStaff=(current?places[here]:[]).filter(s=>!isCentral(here)||current&&sameAgency(current,s))
    .map(s=>holder(w,s,false)).filter((o):o is Person=>!!o&&o!==p)
  const leaders=homeStaff.filter(o=>isLead(w.seats[o.seat!]))

  const authorities=add('升遷關係人',goal?
    (review?'依本次職缺列出相關人員。':'依任職地、交流意願和下一級職務舉例，尚未徵詢。')+
    meetingVenue(w,goal)+'，人選及配偶須迴避。':
    '上級可就經手的工作提供指導。有具體職缺時再核對議事機關。','目前沒有對應的在任關係人。')
  const contacts=new Set<Person>()
  if(lead)contacts.add(lead)
  if(sponsorId!==null)contacts.add(w.people[sponsorId])
  for(const o of people)if(o.seat!==null&&o.grade>p.grade&&elder(g,o))contacts.add(o)
  for(const o of board)contacts.add(o)
  if(goal)for(const v of places[goal.place]){
    if(!sameAgency(v,goal)||v.grade<goal.grade||(!v.chief&&!v.committee&&v.field!==goal.field))continue
    const o=holder(w,v,false)
    if(o)contacts.add(o)
  }
  for(const o of contacts){
    if(o===p||o.seat===null)continue
    const roles:string[]=[]
    const v=w.seats[o.seat],canSpeak=goal&&sameOffice(v,goal)&&v.grade>=goal.grade&&(v.chief||v.committee||v.field===goal.field)
    if(o===lead)roles.push(supervisorLabel(g,p.id,o.id))
    if(o.id===sponsorId)roles.push('現任推薦人')
    else if(w.national&&p.recommend?.by===o.id&&t>=p.recommend.at&&t-p.recommend.at<48)roles.push('原推薦目前不適用')
    if(board.includes(o))roles.push(v.field==='組織'?'組織線議事':'可參與議事')
    if(canSpeak&&!board.includes(o))roles.push('對口考察')
    if(!roles.length)roles.push('舊上級')
    const output=action(o,'爭取推薦'),last=evidence(o.id).findLast(e=>!['聯辦','消息','轉述'].includes(e.kind))
    const work=evidence(o.id).some(e=>t-e.at<=96&&['合作','履約','帶教'].includes(e.kind))
    const assigned=n?.pledges.find(q=>q.task==='主持工作'&&q.id===o.id)
    const next=assigned?'已承接要務，'+date(assigned.due)+' 前'+(assigned.done<6?'再投入 '+(6-assigned.done)+' 個主持工作時段。':'等候交卷。'):
      o.id===sponsorId?'已具名推薦，至 '+ym(p.recommend!.at+48)+' 前有效。調動、退休後重核。':
      access(g,o.id)||(review&&board.includes(o)?'可探詢本案風聲。具名轉述仍需向當事人查證。':
      o.grade<=p.grade?'可談合作，個案中的意見取決於職權與履約紀錄。':
      output?.disabled&&output.disabled!=='先有實際接觸'?output.disabled:
      work?'有共同工作可查，可爭取推薦，仍可能遭拒。':'先談合作或承接要務，交卷後再爭取推薦。')
    authorities.push(card(o,roles.join(' · '),next,last?source(t,last):appointment,
      o.id===sponsorId?'已具名推薦':impression(evidence(o.id),t)))
  }
  const workplace=current?.agency?agencyName(current.agency,t)??'本機關':placeName(here,t)
  const bench=add('領導班子',workplace+(provincial(here)&&!w.national?' · 部務會商，限省直權限。':' · 議事資格依本期在任職務認定。')+
    '借調、掛職和臨時代理均不授予表決權。','本地目前沒有其他在任班子成員。')
  for(const o of leaders.sort((a,b)=>b.grade-a.grade)){
    const s=w.seats[o.seat!],member=group.includes(o)
    const role=member?s.chief&&s.party?'主持議程':s.field==='組織'?'組織線 · 議事':'參與議事':'業務分管'
    bench.push(card(o,role,member?'可探詢工作與職缺消息。表決須逐案確認參與及迴避。':'可邀請合作，現職沒有班子表決權。'))
  }
  const junior=isCentral(here)?'本機關後輩':'本地後輩'
  const staff=add('下屬','直屬依現行彙報關係認定，另列'+junior+'。委派人選須依個案分工、職權與迴避條件核對。','目前沒有直屬或可帶教的下級。同級間仍可合作、邀請協辦。')
  // 直屬可能來自下轄地區，也可能是到本席掛職的幹部。
  const direct=new Set<Person>()
  if(p.seat!==null)for(const s of w.seats){
    if(s.person===null||s.person===p.id)continue
    const o=w.people[s.person]
    const nearby=s.place===here||parentOf(s.place)===here||province[s.place]===here
    if(o.assignment?.seat!==p.seat&&(!nearby||s.grade>p.grade||!!s.party!==!!w.seats[p.seat].party))continue
    if(boss(w,o.id)===p)direct.add(o)
  }
  for(const o of new Set([...direct,...homeStaff.filter(o=>o.grade<p.grade)])){
    const guide=action(o,'培養後進'),invite=action(o,'邀請協辦'),nominate=action(o,'推薦')
    const choices=[guide,invite,nominate].flatMap(a=>a&&!a.disabled?[a.title]:[])
    const next=choices.length?'可談'+choices.join('、')+'。'+(direct.has(o)?'委派請查卷宗。':''):
      (guide?.disabled??'目前不便帶教')+'。'
    const recent=evidence(o.id).findLast(publicWork)
    staff.push(card(o,direct.has(o)?'直屬下屬':junior,next,recent?source(t,recent):appointment))
  }

  const rivals=add('競爭者','先列本次徵詢的具名消息和過往實際交手，再列本地同級同線人員。可向當事人或議事成員探詢，名冊相近只供推測。','目前沒有已知競爭或同線人選。')
  const reports=new Map<number,{event:Encounter;from:Person}>()
  if(review)for(const from of people)for(const event of evidence(from.id)){
    if(event.vacancy===review.id&&event.at>=review.opening!.contest!.since&&event.at<=t&&event.other!==undefined){
      const old=reports.get(event.other)
      if(!old||from.id===event.other||old.from.id!==event.other&&old.event.at<event.at)reports.set(event.other,{event,from})
    }
  }
  const races=new Map<number,Set<number>>()
  function contested(at:number,id:number){
    if(!races.has(id))races.set(id,new Set())
    races.get(id)!.add(at)
  }
  for(const [at,k,id] of p.links)if(k==='競逐'&&at<=t)contested(at,id)
  for(const o of people)for(const e of evidence(o.id))if(e.kind==='競逐')contested(e.at,o.id)
  const same=homeStaff.filter(o=>o.grade===p.grade&&(o.field===p.field||dutySeat(w,o)?.field===dutySeat(w,p)?.field))
  for(const id of new Set([...reports.keys(),...races.keys(),...same.map(o=>o.id)])){
    const o=w.people[id],report=reports.get(id),times=races.get(id)
    if(!o||o.seat===null||o===p)continue
    if(report){
      const self=report.from===o
      rivals.push(card(o,self?'本人證實徵詢':'傳聞同案','查閱共同職缺的考察重點，補齊可核實的實績。',date(report.event.at)+' · '+report.from.name+(self?'本人告知':'具名轉述'),self?'本人確認':'待核實'))
    }else if(times){
      const at=Math.max(...times)
      rivals.push(card(o,times.size>1?'多次競逐':'曾爭同一職缺','查閱歷次考察回饋。近期交手可能妨礙相互背書。','親歷 · '+ym(at)+' 等 '+times.size+' 次',t-at<48?'近期競逐':'歷史交手'))
    }else rivals.push(card(o,'潛在競爭者','可探詢消息或比較任職經歷。未確認同案入圍。',appointment+' · 同級同線','僅推測'))
  }
  const core=add('政治班底','按實際提攜、分功、具名支持及交卷紀錄判讀。共事或同受提攜不足以確認互助，舊部也會改投他人。','還沒有具體提攜或反覆協作紀錄。試著帶教後輩、履行委託，或邀人協辦並分功。')
  const former=add('老領導與舊識','調動保留過往合作與人情。工作地不同時可向舊上級表達交流意願，退休老領導仍可介紹同事。','沒有可追溯的舊識。')
  const dues=add('人情與承諾','先處理待履行事項，再回看已兌現的人情和失約紀錄。人事交換由議事實際表態結算。','目前沒有人情或待履行事項。')
  for(const q of promises)dues.push(card(w.people[q.person],'待履行',q.value,'雙方約定','有待辦'))
  for(const q of n?.pledges??[])if(q.done>=6)dues.push(card(w.people[q.id],'已完成',
    q.task+' 6／6 時段 · '+date(q.due)+' 交卷，無須再排時段。','雙方約定','等待交卷'))
  const backed=n?.backed
  if(backed&&backed.rival!==undefined)dues.push(card(w.people[backed.id],'已履行','至 '+date(backed.due)+' 前若轉而'+backed.action+w.people[backed.rival].name+'，仍算失約。','雙方約定','仍須守約'))
  for(const o of people.sort((a,b)=>(evidence(b.id).at(-1)?.at??-Infinity)-(evidence(a.id).at(-1)?.at??-Infinity))){
    const events=evidence(o.id),works=events.filter(publicWork),last=withdrawal(events,t)??works.at(-1),old=elder(g,o)
    const links=p.links.filter(([, ,id])=>id===o.id)
    const lesson=links.findLast(([,k])=>k==='推薦'||k==='指導'||k==='獲薦')
    const c=g.circle.find(v=>v.id===o.id)
    const introduced=c?.reason.includes('介紹')
    if(old||links.length||c?.times||last||introduced){
      const basis=last?source(t,last):links.length?'本人履歷 · '+ym(links.at(-1)![0])+' '+links.at(-1)![1]:c?'親歷 · '+ym(c.met)+' 初識':'本人任職紀錄'
      if(o!==lead||old&&o.id===sponsorId)former.push(card(o,old?'老領導':introduced?'經人引薦':'舊識',o.seat===null?
        retiredGuide(g,o)?'可請老領導引薦在任同事，原職推薦與表決權已失效。':'已離職，僅可查閱履歷和往來。':
        introduced?'可直接接洽，先請益或談合作。':old&&o.grade>p.grade&&atWork(w,o)!==here&&!action(o,'跟隨調任')?.disabled?
        '可表達跟隨調任意願，仍須有缺並通過任用。':'查閱過往分工，重啟合作。',introduced?c!.reason:basis))
    }
    const contribution=works.findLast(e=>['履約','帶教','提攜','背書','引薦','提名','支持'].includes(e.kind))
    const count=new Set(works.filter(e=>t-e.at<=96&&['合作','履約','帶教','支持','提名'].includes(e.kind)).map(e=>e.at)).size
    if((contribution||lesson||count>=2)&&!conflicts(w,p.id,o.id)){
      const at=last?.at??lesson![0]
      const role=o.seat===null?'已卸任':last?.kind==='改投'?'改投他人':last?.kind==='疏遠'||t-at>96?'漸趨疏遠':
        [...(races.get(o.id)??[])].some(a=>t-a<48)?'亦有競爭':last?.kind==='失約'||last?.kind==='分歧'?'合作受挫':
        contribution&&count>=2&&mutual(o)?'多次互助':count>=2?'反覆協作':lesson?.[1]==='指導'||lesson?.[1]==='推薦'||last?.kind==='帶教'?'曾經培養':'具名往來'
      const next=last?.kind==='改投'||last?.kind==='疏遠'?t-last.at<24?last.detail:'先前的保留期已過，可重新商談分工。':
        o.seat===null?'舊有職權已失效。':count>=2?'可延續合作。考察仍取決於本人意願、在任職權與互援紀錄。':
        '先辦一件共同承擔的工作，確認對方是否願意繼續合作。'
      core.push(card(o,role,next,last?source(t,last):'本人履歷 · '+ym(lesson![0])+' '+lesson![1]))
    }
    const receipt=events.findLast(e=>e.kind==='履約'||e.kind==='失約'||e.kind==='解除'||e.kind==='引薦'||e.kind==='提攜'||e.kind==='背書')
    if(receipt&&!dues.some(row=>row.id===o.id))dues.push(card(o,receipt.kind==='失約'?'曾有失約':'人情紀錄',receipt.detail,source(t,receipt)))
  }
  return {rank:p.grade,target,groups}
}
