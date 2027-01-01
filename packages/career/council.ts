import {balance} from './api.ts'
import {mayVote} from './officials/model.ts'
import type {Candidate,Contest,Hooks,OfficeWorld,Person,Seat} from './officials/model.ts'
import {committee,isCentral,sameAgency,conflicts,holder,regionId,index,local,parentOf,placeName,provincial,province,title,yearAt} from './officials/regions.ts'
import {shortlist} from './officials/review.ts'
import {allowedDestination,clamp,eligibility,offerWait,pick,sponsor} from './officials/appointments.ts'
import {date,ym} from './time.ts'
import {businessExcluded,inLawConflict} from './interests.ts'
import type {Decision,Fact,Option} from './api.ts'
import type {Game} from './life.ts'
import {witnessed} from './dealStatus.ts'

import type {meetingModes} from './api.ts'
type Mode=typeof meetingModes[number]
export type Consultation={
  member:number
  stage:'會前'|'協調'|'表態'|'已議'
  nominee?:number
  vote?:number
  method?:'照案'|'核實'|'協商'|'擱置'|'授權'
  peer?:number
  other?:number
  evidence?:boolean
  adopted?:boolean
}
// 交換的是兩次本人表態。首案未核對雙方實際投票時，回報義務仍附有條件。
type PromiseRecord={
  by:number;peer:number;place:number;from:number;until:number;seat?:number;name?:number;pendingFrom?:number
  first?:{seat:number;name:number}
}
type Settlement='履約'|'失約'|'解除'
type Exchange=Fact&{
  id:string;person:number;target?:number;mine:boolean;at:number;due:number;actionable:boolean;closed:boolean
  stage:'首案待表決'|'等待議案'|'回報待表決'|'等待開票'|Settlement
}
type Receipt=Pick<Exchange,'id'|'person'|'target'|'mine'|'at'>&{stage:Settlement}
type Rivalry={secretary:number;mayor:number;level:number;last:number;warning?:number;change?:number}
export type CouncilState={
  mode:Mode
  conflict:Record<number,Rivalry>
  promises:PromiseRecord[]
  follow:{by:number;id:number;seat:number;due:number;from:number}[]
  minutes:(Fact&{receipt?:Receipt})[]
  counts:{heard:number;changed:number;delayed:number;swaps:number;kept:number;broken:number;deals:number}
}
function ledger(w:OfficeWorld):CouncilState{
  return w.council??={mode:'重點親議',conflict:{},promises:[],follow:[],minutes:[],
    counts:{heard:0,changed:0,delayed:0,swaps:0,kept:0,broken:0,deals:0}}
}
export function meetingPlace(s:Seat){
  if(s.grade>=7)return regionId('central')
  return s.grade>=(local(s.place)?3:5)?parentOf(s.place):s.place
}
// 省部領導由上級組織會商，本機關不能自行補任主官。司局人事另請組織代表到會。
export function appointmentBoard(w:OfficeWorld,s:Seat){
  const place=meetingPlace(s)
  if(!w.national||!isCentral(place))return committee(w,place,s)
  const members=s.grade<7?committee(w,place,s):[]
  for(const slot of index(w).byPlace[place]){
    if(slot.grade<7||!slot.agency||!['organization','secretariat'].includes(slot.agency))continue
    const officer=holder(w,slot,false)
    if(!officer||!mayVote(officer,w.t)||members.includes(officer)||officer.supervision?.at===w.t)continue
    members.push(officer)
    if(s.grade<7&&members.length>=3)break
  }
  return members
}
// 只撤銷本輪參與權。原先表態和具名推薦仍有紀錄，議決時改按實際到會資格處理。
export function recuseNomination(w:OfficeWorld,id:number,seat:number,since:number){
  const c=w.seats[seat]?.opening?.contest
  if(!c||c.since!==since||c.since>w.t||c.decision<=w.t||c.winner!==undefined||c.recusals?.includes(id))return
  ;(c.recusals??=[]).push(id)
}
export function conflictsInContest(w:OfficeWorld,c:Contest,id:number){
  return !!c.recusals?.includes(id)||c.candidates.some(a=>a.id===id||conflicts(w,id,a.id)||inLawConflict(w,id,a.id))
}
// 初篩時只有同榜名單。成案後，排除名單另含已表態的主管，迴避關係只跟正式候選人比對。
export function conflictsInNomination(w:OfficeWorld,s:Seat,by:number,excluded?:readonly number[]){
  const contest=s.opening?.contest
  if(contest)return conflictsInContest(w,contest,by)
  return excluded?.some(id=>id===by||conflicts(w,by,id)||inLawConflict(w,by,id))??false
}
const seatOf=(w:OfficeWorld,p:Person)=>w.seats[p.seat!]
const label=(w:OfficeWorld,s:Seat)=>placeName(s.place,w.t)+' '+title(s,w.t)
function roles(w:OfficeWorld,s:Seat,c:Contest){
  const place=meetingPlace(s)
  const all=appointmentBoard(w,s),board=all.filter(p=>!conflictsInContest(w,c,p.id)&&
    !businessExcluded({w},p.id,s.place,s.field)&&!businessExcluded({w},p.id,place,s.field))
  const secretary=board.find(p=>seatOf(w,p).chief&&seatOf(w,p).party)
  const mayor=board.find(p=>seatOf(w,p).chief&&!seatOf(w,p).party)
  const head=provincial(place)?board.find(p=>seatOf(w,p).chief&&seatOf(w,p).field===s.field):undefined
  const chair=head??secretary??board.find(p=>seatOf(w,p).field==='組織')??board[0]
  const peer=mayor&&mayor!==chair?mayor:board.find(p=>p!==chair)
  return {place,board,secretary,mayor,chair,peer,recused:all.length-board.length}
}
function minute(w:OfficeWorld,h:Hooks,s:Seat,kind:string,text:string,ids:number[],receipt?:Receipt){
  if(w.player===null||!ids.includes(w.player))return
  const m=ledger(w).minutes
  m.push({label:date(w.t)+' · '+kind,value:text,...(receipt?{receipt}:{})})
  if(m.length>12)m.shift()
  h.event({kind,seat:s.id,people:ids,text})
}
function inclination(w:OfficeWorld,s:Seat,v:Person,row:Candidate,h:Hooks){
  const p=w.people[row.id],old=seatOf(w,p),role=seatOf(w,v)
  const same=old.field===s.field||p.field===s.field
  const fit=role.party?(v.goal==='培養後進'?p.grade<s.grade:old.party||p.party):same
  const continuity=old.place===s.place&&sameAgency(old,s)&&(!role.party||v.goal==='安穩任滿')
  const mentoring=sponsor(w,p,w.t)===v.id
  return (row.verified??row.score)+(fit?215:0)+(continuity?150:0)+(mentoring?390:0)+
    (h.speaker?.(v.id,p.id)??0)*145+pick(w.seed,v.id,s.opening!.since,p.id+s.id,301)
}
// 名冊成形到會前可能有人被免職。保留原名冊供決定日複核，當期只討論仍在職者。
const inOffice=(w:OfficeWorld,c:Contest)=>c.candidates.filter(row=>w.people[row.id].seat!==null)
function prefer(w:OfficeWorld,s:Seat,v:Person,rows:Candidate[],h:Hooks){
  let best=rows[0],max=-Infinity
  for(const row of rows){
    const score=inclination(w,s,v,row,h)
    if(score>max){max=score;best=row}
  }
  return best
}

function isMember(w:OfficeWorld,s:Seat,c:Contest){
  const p=w.people[w.player??-1]
  if(!p||p.seat===null||p.grade<3||p.assignment||seatOf(w,p).place!==meetingPlace(s))return false
  return roles(w,s,c).board.includes(p)
}
// 只決定哪些議案送到本人桌前，不改到會資格、人選、票權或決議程序。
function important(w:OfficeWorld,s:Seat,c:Contest,available:Candidate[],h:Hooks){
  const place=meetingPlace(s)
  if(!w.national)return s.grade>=(local(place)?2:4)
  const member=w.people[w.player!],role=seatOf(w,member)
  if(isCentral(place)){
    // 組織與辦公機關可以跨部門列席，不表示每個部門每一級新設職位都須逐一親議。
    if(s.grade===8||sameAgency(role,s)&&s.grade>=Math.max(4,role.grade-2)||
       s.grade===7&&role.field!=='綜合'&&role.field===s.field)return true
  }else{
    const level=local(place)?2:provincial(place)?6:4
    if(s.grade>=level&&(s.chief||s.committee||provincial(place)))return true
    if(role.field===s.field&&s.grade>=(provincial(place)?5:level)&&
       (role.field!=='綜合'||!!role.party===!!s.party))return true
  }
  const opening=s.opening!
  if(opening.previous===member.id||opening.agent===member.id&&holder(w,s)===member)return true
  if(available.some(a=>a.exception?.by===member.id&&a.exception.at<=w.t||
    sponsor(w,w.people[a.id],w.t,s)===member.id||h.speaker?.(member.id,a.id)||
    member.links.some(([at,,id])=>id===a.id&&at<=w.t&&w.t-at<48)))return true
  // 具名補提機會只向確有主持權、本人推薦仍有效且人選能參評者送達。
  return !!c.alternates?.some(a=>w.people[a.id].recommend?.by===member.id)&&additional(w,s,c).length>0
}
export function openMeeting(w:OfficeWorld,s:Seat,c:Contest,h:Hooks,force=false){
  if(!isMember(w,s,c)||c.decision<=w.t||c.consult||c.decision-s.opening!.since>=10)return
  const available=inOffice(w,c)
  if(!available.length)return
  const {chair,peer,place,board}=roles(w,s,c)
  const opposite=chair?.id===w.player?peer:chair
  const other=opposite&&prefer(w,s,opposite,available,h).id
  const dispute=other!==undefined&&other!==available[0].id
  // 一般承諾落實到第一個能共同參與的後續案件。把當時說好的人選寫入，
  // 免得核實後的重新排序悄悄改變兌現對象。
  const promised=ledger(w).promises.find(x=>x.by===w.player&&x.place===place&&
    (x.seat===s.id||x.seat===undefined&&x.from<c.since&&board.includes(w.people[x.peer])))
  if(promised&&promised.seat===undefined){
    promised.seat=s.id
    promised.name=prefer(w,s,w.people[promised.peer],available,h).id
  }
  const mode=ledger(w).mode
  if(!force&&!promised&&!dispute&&mode!=='逐案親議'){
    if(mode==='委託日常')return
    const split=w.national&&chair&&peer&&chair.id!==w.player&&peer.id!==w.player&&
      prefer(w,s,peer,available,h).id!==other
    if(!split&&!important(w,s,c,available,h))return
  }
  c.consult={member:w.player!,stage:'會前',peer:opposite?.id,other}
}
function docket(w:OfficeWorld){
  const p=w.people[w.player??-1]
  if(!p||p.grade<3||p.seat===null||p.assignment)return []
  return w.pending.flatMap(id=>{
    const s=w.seats[id],c=s.opening?.contest
    return c&&w.t<c.decision&&isMember(w,s,c)?[{s,c}]:[]
  }).sort((a,b)=>b.s.grade-a.s.grade||a.s.id-b.s.id)
}
export function nextItem(w:OfficeWorld){
  return docket(w).find(a=>a.c.consult&&a.c.consult.stage!=='已議')
}
export function hasMeeting(w:OfficeWorld){
  return w.player!==null&&w.people[w.player].grade>=3&&w.pending.some(id=>{
    const q=w.seats[id].opening?.contest?.consult
    return q&&q.stage!=='已議'
  })&&!!nextItem(w)
}
export function setMode(w:OfficeWorld,mode:Mode,h:Hooks){
  const member=w.people[w.player??-1]
  if(!member||member.seat===null||!committee(w,seatOf(w,member).place,seatOf(w,member)).includes(member))throw Error('目前沒有議事權。')
  ledger(w).mode=mode
  for(const {s,c} of docket(w))openMeeting(w,s,c,h)
}
// 可預先交代上任後希望親議的範圍。此處不取得議事權，不替本人作任何表決。
export function planMeetings(w:OfficeWorld,mode:Mode,h:Hooks){
  const p=w.people[w.player??-1]
  if(p?.seat!=null&&committee(w,seatOf(w,p).place,seatOf(w,p)).includes(p))setMode(w,mode,h)
  else ledger(w).mode=mode
}
// 補提使用同一份當期名冊，不能把本人、配偶或另案已占用的幹部插入表決。
function additional(w:OfficeWorld,s:Seat,c:Contest){
  if(!c.alternates||c.consult&&c.consult.stage!=='會前'||w.player===null)return []
  if(roles(w,s,c).chair?.id!==w.player)return []
  const others=new Set(w.pending.flatMap(i=>w.seats[i].opening?.contest?.candidates.map(a=>a.id)??[]))
  return c.alternates.filter(a=>!others.has(a.id)&&a.id!==w.player&&!conflicts(w,w.player!,a.id)&&
    sponsor(w,w.people[a.id],w.t)===w.player&&!eligibility(w,a.id,s.id,c.start))
}
const supportName=(w:OfficeWorld,id?:number)=>id===undefined?'暫未表態':w.people[id].name
function caseText(w:OfficeWorld,row:Candidate){
  const p=w.people[row.id]
  return label(w,seatOf(w,p))+'，'+row.reason+'。'+(row.record?.failed?'近期有未達標紀錄。':'')+
    (p.recommend?.by===w.player&&p.recommend.at>=w.t-48?'曾由你推薦。':'')
}
const promiseFor=(w:OfficeWorld,place:number,by:number,seat:number)=>w.council?.promises.find(p=>
  p.place===place&&p.by===by&&p.until>=w.t&&p.seat===seat)
function counter(w:OfficeWorld,s:Seat,c:Contest,h:Hooks){
  const q=c.consult!,peer=w.people[q.peer??-1]
  if(!peer)return
  // 首案必須先於回報案開票。同批實際結算順序按 pending，不能假定職級就是開票次序。
  const other=docket(w).find(a=>a.s!==s&&a.c.consult?.stage!=='已議'&&inOffice(w,a.c).length>0&&
    (a.c.decision>c.decision||a.c.decision===c.decision&&w.pending.indexOf(a.s.id)>w.pending.indexOf(s.id))&&
    a.c.decision-a.s.opening!.since<10&&roles(w,a.s,a.c).board.includes(peer))
  if(other)return {seat:other.s.id,name:prefer(w,other.s,peer,inOffice(w,other.c),h).id}
}
const counterText=(w:OfficeWorld,target?:{seat:number;name:number})=>target?
  '在本批「'+title(w.seats[target.seat],w.t)+'」案支持'+w.people[target.name].name:'兩年內在下一件能共同參與的人事案支持對方提議'
function returnTarget(p:PromiseRecord){
  if(p.seat!==undefined&&p.name!==undefined)return {seat:p.seat,name:p.name}
}
function primary(w:OfficeWorld,s:Seat){
  return w.council?.promises.find(p=>p.by===w.player&&p.pendingFrom===s.id)
}
// 只有最後一票決定守約。改議、提名和補核仍可在表決時改投，不能提前宣告失信。
function markCommitment(w:OfficeWorld,options:Option[],q:Consultation,target:number,first:boolean,conditional:boolean){
  for(const o of options){
    const choice=o.id.match(/^meeting-(vote|name|extra)-(\d+)$/)
    const vote=choice?.[1]==='vote'||o.id==='meeting-abstain'
    if(vote){
      if(choice&&Number(choice[2])===target)o.title+=first?'〔符合首案約定〕':'〔符合先前約定〕'
      else{
        o.title+='〔可能失約〕'
        o.confirm=(conditional?'首案雙方如依約表態，':'正常開票時，')+'你未支持'+supportName(w,target)+'將損及信用。仍要維持這項選擇嗎？'
      }
    }else if(choice||o.id==='meeting-yield'){
      const proposed=choice?Number(choice[2]):q.other
      o.title+=proposed===target?'〔約定人選〕':'〔另提人選〕'
      o.next='履約看最後一票。'
    }else if(o.id==='meeting-auto'){
      o.detail='表決時優先支持'+supportName(w,target)+'履約，不記為你個人提名。'
    }
  }
}
export function meetingDecision(w:OfficeWorld,used:number,h:Hooks):Decision|null{
  const a=nextItem(w)
  if(!a)return null
  const {s,c}=a,q=c.consult!,v=w.people[q.member]
  const available=inOffice(w,c)
  if(!available.length||q.nominee!==undefined&&!available.some(row=>row.id===q.nominee)){
    return {kind:'人事議事 · '+q.stage,title:label(w,s),body:'原提議人選已離職，須重核現有名單。',facts:[],
      options:[{id:'meeting-auto',title:'交組織複核',detail:'不沿用本人提議。若無合適人選，重新考察。'}]}
  }
  const {chair,place,board,recused}=roles(w,s,c)
  const preside=chair===v,peer=available.some(row=>row.id===q.other)?board.find(p=>p.id===q.peer):undefined,favored=supportName(w,q.other)
  const promise=promiseFor(w,place,v.id,s.id)
  const first=primary(w,s)
  const expected=promise&&board.includes(w.people[promise.peer])?
    promise.name??prefer(w,s,w.people[promise.peer],available,h).id:undefined
  const batch=docket(w)
  const facts:Fact[]=[
    {key:'authority',label:'本次身分',value:title(seatOf(w,v),w.t)+(preside?' · 主持議程':' · 可另提人選')},
    {key:'deadline',label:'考察重點',value:c.priority+' · '+date(c.decision)+' 決定'},
    {key:'quorum',label:'參與範圍',value:board.length+' 人具資格，'+recused+' 人迴避。三分之二出席，贊成須過應到半數。'}]
  if(batch.length>1)facts.push({key:'batch',section:'attachment',label:'本批逐案議決',value:batch.map(a=>title(a.s,w.t)+(a.c.consult?.stage==='已議'?'（已表態）':'')).join('、')})
  if(first)facts.push({key:'exchange',section:'position',label:'首案約定',value:'你與'+w.people[first.peer].name+'約好共同支持'+supportName(w,q.nominee)+
    '。雙方均投給此人，才須回報。即使人選落選，也算支持。'})
  if(expected!==undefined)facts.push({key:'promise',section:'position',label:'先前承諾',value:'曾答應'+w.people[promise!.peer].name+'支持'+supportName(w,expected)+'。'+
    (promise!.pendingFrom!==undefined?'首案雙方均支持原提議才生效。':'')+
    (available.some(r=>r.id===expected)?'以最後一票核對，改投或保留意見可能失約。':'原人選未列入本輪，若無法參評將解除。')})
  else if(promise)facts.push({key:'promise',section:'position',label:'先前承諾',value:'約定對象無法參與本次表決，待正式核對資格。'})
  const options:Option[]=[]
  const add=(id:string,title:string,detail:string,extra:Pick<Option,'cost'|'next'|'risk'|'disabled'>={})=>
    options.push({id:'meeting-'+id,title,detail,...extra})
  let body=''
  if(q.stage==='會前'){
    body=(available.length>1?'組織部門提出差額名單。':'補徵後仍僅一人入圍，須審議是否適任。')+(preside?'由你安排討論順序，也可請班子先談。':'你可以提出不同意見，主持人將綜合各方看法。')+'每一席各自表決。'
    add('auto','依組織意見辦理','按考察與班子意見表態。本案不記為你個人提名。')
    for(const row of available)add('name-'+row.id,(preside?'提議 ':'建議 ')+w.people[row.id].name,caseText(w,row))
    for(const row of additional(w,s,c))add('extra-'+row.id,'補提 '+w.people[row.id].name,
      '你曾推薦的幹部，資格及調任意願已核。'+caseText(w,row),{risk:'補入差額名單須承擔用人責任。'})
  }else{
    const main=available.find(r=>r.id===q.nominee)!
    const opposed=!!peer&&q.other!==q.nominee
    const proposed=supportName(w,q.nominee)
    const principal=w.people[main.id],old=seatOf(w,principal)
    facts.unshift({key:'nominee',label:'提議人選',value:proposed+' · '+(principal.grade===s.grade?'同級調整':'提拔')+'，到任後須接補'+title(old,w.t)+'。'})
    if(peer)facts.push({key:'stance',section:'position',label:title(seatOf(w,peer),w.t)+' '+peer.name,value:opposed?'對人選有異議，主張改議'+favored+'，'+available.find(row=>row.id===q.other)!.reason+'。':'認同'+favored+'的經歷，願意在會上說明。'})
    const other=board.find(p=>p!==peer&&p!==v)
    if(other){
      const alt=prefer(w,s,other,available,h)
      facts.push({key:'stance',section:'position',label:title(seatOf(w,other),w.t)+' '+other.name,value:(alt.id===main.id?'願聽取說明，':'建議一併討論'+w.people[alt.id].name+'，')+alt.reason+'。'})
    }
    // 用同一批會前材料彙整傾向，不揭露個人票、內部評分或複核結果。
    const rest=board.filter(p=>p!==peer&&p!==v)
    const aligned=rest.filter(p=>prefer(w,s,p,available,h).id===main.id).length
    const signal=rest.length<2?'可供參考的意見還少。':
      (aligned+2)*2<=board.length?'其餘成員多另有人選。即使兩人都支持，照目前傾向仍難過半。':
      aligned*2>rest.length?'其餘成員多傾向這項提議，仍須核實材料。':'其餘成員意見分散，補核分工可能影響結果。'
    facts.push({key:'consensus',section:'position',label:'會前徵詢彙整',value:signal+'會前意見不等於表決結果。'})
    if(q.stage==='協調'){
      body=opposed?'兩邊的意見還沒有談攏。直接送會可能遭到擱置，反覆僵持會引來上級過問。':'會前先交換意見。發言不等同最後一票。'
      add('press','按原提議送會','以現有材料公開主張。',{risk:'須為提議人選任內表現負責。'})
      add('verify','補核分工再送會','查核近三年的工作。只有原卷能佐證的成果有效。',
        {cost:used>=3?'需 1 個時段':balance('剩餘時段',3-used,2-used,'個時段'),disabled:used>=3?'本半月時段已用完':!main.record?.file?'沒有可核對的近期成果':undefined})
      if(opposed){
        add('yield','改議 '+favored,'採納對方提議，由對方承擔提名責任。原人選仍在名單內。')
        add('deal','與'+peer.name+'交換支持','約好本案共同支持'+proposed+'。',{
          next:'雙方都投給此人才須回報，落選仍算支持。你承諾'+counterText(w,counter(w,s,c,h))+'。',
          risk:'複核差距過大，對方可能反悔。',disabled:w.council?.promises.some(p=>p.by===v.id)?'前一次承諾尚未結算':undefined})
      }
      if(preside)add('delay','暫緩上會','退回補查，原職繼續出缺。未表決不判失約，原約待再議。',{risk:'久懸由上級協調。'})
    }else{
      body=(first?'你承諾'+counterText(w,returnTarget(first))+'。':q.method==='核實'?'已調閱原卷。':'')+
        '聽取意見後逐人表態。最後只公布合計票數，再依職務辦理任命或提名。'
      for(const row of [main,...available.filter(r=>r!==main)])add('vote-'+row.id,'支持 '+w.people[row.id].name,row.id===main.id?'維持剛才的提議。':caseText(w,row)+' 改變立場將留下紀錄。')
      add('abstain','保留意見','出席但不支持任何人選。')
    }
  }
  const target=first?q.nominee:expected
  if(target!==undefined&&available.some(r=>r.id===target)&&(!first||board.includes(w.people[first.peer])))
    markCommitment(w,options,q,target,!!first,promise?.pendingFrom!==undefined)
  const people=[...available,...additional(w,s,c)].map(row=>({id:row.id,name:w.people[row.id].name}))
  if(peer)people.push({id:peer.id,name:title(seatOf(w,peer),w.t)+' '+peer.name})
  return {kind:'人事議事 · '+q.stage,title:label(w,s),body,facts,people,options}
}
// 先依本人知情縮小範圍，再核對席位及本輪考察。再議同一職缺不能帶回舊推薦請託。
export function meetingBrief(g:Game,decision:Decision,h?:Hooks):Decision{
  const {w,deals}=g
  const known=deals.active.map(i=>deals.rows[i]).filter(d=>d.target.kind==='人事推薦'&&d.finished===undefined&&
    d.agreed&&d.stage==='已約定'&&witnessed(g,d))
  if(!known.length)return decision
  const item=nextItem(w)
  if(!item)return decision
  const {s,c}=item,q=c.consult!,first=primary(w,s)
  const promise=promiseFor(w,meetingPlace(s),q.member,s.id)
  const planned=h&&decision.options.find(o=>o.id==='meeting-deal'&&!o.disabled)?counter(w,s,c,h):undefined
  const repayment=first?returnTarget(first):planned
  const facts=decision.facts.slice(),options=decision.options.map(o=>({...o})),dealIds:string[]=[]
  for(const d of known){
    const r=d.target,seat=w.seats[r.seat!],contest=seat?.opening?.contest
    if(!contest||r.since!==contest.since||seat.place!==r.place||
      !inOffice(w,contest).some(row=>row.id===r.person))continue
    const here=s.id===r.seat
    if(!here&&repayment?.seat!==r.seat)continue
    const enterprise=g.finance.traders.find(f=>f.id===d.partner)?.name??'企業'
    const pledge=here?(first?q.nominee:promise?.name):repayment?.name
    const conflict=pledge!==undefined&&pledge!==r.person
    const why=conflict?(planned&&!here?'若交換支持，回報時須':'你已答應')+'支持'+supportName(w,pledge)+'。':''
    const next=d.intervention?'已經手，等待任用結果。':'先答覆來文，推進前到往來簿依職權簽辦或請人過問。'
    facts.push({key:conflict?'conflict':'related_deal',section:'position',label:conflict?'約定衝突':'同案請託',value:why+enterprise+'請你'+r.label+'。'+next+'提名或投票無法代替遞交推薦意見。'})
    dealIds.push(d.id)
    for(const o of options){
      if(!here){
        if(o.id==='meeting-deal'&&conflict)o.detail='〔回報案另有請託〕'+o.detail
        continue
      }
      if(o.id==='meeting-name-'+r.person||o.id==='meeting-vote-'+r.person||o.id==='meeting-yield'&&q.other===r.person)
        o.detail='〔企業請託人選〕'+o.detail
    }
  }
  return dealIds.length?{...decision,facts,options,dealIds}:decision
}
export function answerMeeting(w:OfficeWorld,id:string,h:Hooks,visits:number[]){
  const a=nextItem(w)
  if(!a)throw Error('本案已結束。')
  const {s,c}=a,q=c.consult!,cmd=id.slice('meeting-'.length)
  if((cmd==='yield'||cmd==='deal')&&!roles(w,s,c).board.some(p=>p.id===q.peer))
    throw Error('對方已無權參與本案。')
  if(cmd.startsWith('extra-')){
    const row=additional(w,s,c).find(r=>r.id===Number(cmd.slice(6)))
    if(!row)throw Error('補提資格已改變。')
    const verified=shortlist(w,s,[row],h)
    c.candidates.push(...verified.candidates)
    delete c.alternates
    q.nominee=row.id
    q.stage='協調'
    return
  }
  if(cmd.startsWith('name-')){q.nominee=Number(cmd.slice(5));q.stage='協調';return}
  if(cmd==='auto'||cmd==='delay'){
    q.method=cmd==='delay'?'擱置':'授權'
    if(cmd==='auto')h.event({kind:'人事委託',seat:s.id,people:[q.member],text:label(w,s)+' · 本案親自選擇依組織意見辦理，由會務組彙整考察材料。'})
  }else if(q.stage==='協調'){
    if(cmd==='verify'){visits.push(-2);q.evidence=true}
    if(cmd==='yield'){q.nominee=q.other;q.adopted=true}
    if(cmd==='deal'){
      const target=counter(w,s,c,h)
      ledger(w).promises.push({by:q.member,peer:q.peer!,place:meetingPlace(s),from:w.t,until:w.t+48,
        first:{seat:s.id,name:q.nominee!},pendingFrom:s.id,...target})
      ledger(w).counts.deals++
      if(target){
        const other=w.seats[target.seat]
        openMeeting(w,other,other.opening!.contest!,h,true)
      }
    }
    q.method=cmd==='deal'?'協商':cmd==='verify'?'核實':'照案'
    q.stage='表態'
    return
  }else q.vote=cmd==='abstain'?-1:Number(cmd.slice(5))
  q.stage='已議'
  h.event({kind:'議事',people:[q.member],text:label(w,s)+'，'+(q.vote===-1?'保留意見':q.vote!==undefined?'表態支持'+supportName(w,q.vote):q.method)+'。待'+date(c.decision)+' 結算。'})
}

// 政治承諾只約定立場。席位沒有通過表決、當事人離任或喪失資格時都不能直接兌付職位。
function exchangeParties(w:OfficeWorld,x:PromiseRecord){
  const mine=x.by===w.player
  return {id:'exchange-'+x.by+'-'+x.peer+'-'+x.from,person:mine?x.peer:x.by,mine}
}
function settlePromise(w:OfficeWorld,h:Hooks,s:Seat,item:PromiseRecord,outcome:Settlement,
                       reason='任職或資格變化',byId=item.by){
  const state=ledger(w),by=w.people[byId],peer=w.people[byId===item.by?item.peer:item.by]
  state.promises=state.promises.filter(v=>v!==item)
  const target=item.pendingFrom!==undefined?item.first:returnTarget(item)
  const subject=target?'在「'+title(w.seats[target.seat],w.t)+'」案支持'+supportName(w,target.name):'在下次共同參與的人事案支持對方提議'
  const report=by.name+'曾答應'+peer.name+subject+'。約定'+
    (outcome==='解除'?'因'+reason+'解除':outcome==='失約'?'未兌現，'+by.name+'信用受損':'已兌現')+'。'
  if(outcome!=='解除'){
    const kept=outcome==='履約'
    if(kept)state.counts.kept++
    else state.counts.broken++
    by.trust=clamp(by.trust+(kept?1:-4))
    h.political?.(by.id,peer.id,outcome,report)
  }
  minute(w,h,s,outcome,report,[by.id,peer.id],{...exchangeParties(w,item),target:target?.name,stage:outcome,at:w.t})
}

// 公開結果不揭露其他常委的票。當事人按共同支持原提議的約定核對，與是否獲任分開。
function confirmDeal(w:OfficeWorld,h:Hooks,s:Seat,item:PromiseRecord,nominee:number,voices:Map<number,number>){
  if(!voices.has(item.by)||!voices.has(item.peer)){
    settlePromise(w,h,s,item,'解除','雙方未能共同表決')
    return false
  }
  for(const id of [item.by,item.peer]){
    if(voices.get(id)===nominee)continue
    settlePromise(w,h,s,item,'失約','',id)
    return false
  }
  delete item.pendingFrom
  const text=w.people[item.by].name+'與'+w.people[item.peer].name+'依約共同支持'+supportName(w,nominee)+'，'+
    w.people[item.by].name+'尚須'+counterText(w,returnTarget(item))+'。'
  h.political?.(item.peer,item.by,'支持',text)
  minute(w,h,s,'交換支持',text,[item.by,item.peer])
  return true
}

function conflictLevel(w:OfficeWorld,h:Hooks,s:Seat,leaders:ReturnType<typeof roles>,delta:number){
  const {place,mayor,secretary}=leaders
  if(!mayor||!secretary||provincial(place))return
  const book=ledger(w).conflict
  const r=book[place]
  if(delta===0)return
  const row=r&&r.secretary===secretary.id&&r.mayor===mayor.id?r:
    (book[place]={secretary:secretary.id,mayor:mayor.id,level:0,last:w.t} as Rivalry)
  if(delta>0||row.level>0){
    row.last=w.t
    row.level=Math.max(0,row.level+delta)
  }
  if(row.level>=4&&row.warning===undefined){
    row.warning=w.t
    minute(w,h,s,'上級約談','多次用人爭議，上級約談'+secretary.name+'與'+mayor.name+'。再僵持將考慮調整分工，達成共識可緩和。',[secretary.id,mayor.id])
  }else if(row.level<3){delete row.warning;delete row.change}
  else if(delta>0&&row.level>=7&&row.warning!==undefined&&w.t>row.warning&&row.change===undefined){
    row.change=w.t+2
    minute(w,h,s,'上級協調','約談後分歧仍在，上級正物色同級交流人選，可能調離一名主官。',[secretary.id,mayor.id])
  }
}
function civil(s:Seat,w:OfficeWorld){
  return !s.party&&!provincial(s.place)&&yearAt(w.t)>=1981&&
    (local(s.place)?s.grade===2:!title(s,w.t).includes('行署')&&s.grade===4&&s.title.endsWith('部門正職'))
}

// 所有人共用此表決。先按到會身分和迴避規則重新取名冊，再獨立形成意見。
// 表態取決於考察、業務偏好、往來、說明和承諾，只對在場者公開總票數。
export function ballot(w:OfficeWorld,s:Seat,c:Contest,pool:Candidate[],h:Hooks):Candidate|undefined{
  const state=ledger(w),t=w.t,age=t-s.opening!.since
  const group=roles(w,s,c)
  const {chair,board,peer,place,recused}=group
  const q=c.consult?.stage==='已議'&&board.some(v=>v.id===c.consult!.member)?c.consult:undefined
  const publicTo=board.map(p=>p.id)
  const names=new Map(pool.map(a=>[a.id,a]))
  const ordered=pool[0]
  const review=age>=10
  state.counts.heard++
  const controlled=q&&q.method!=='授權'
  const demanded=controlled&&q.method==='擱置'&&!review
  const attendance=board.filter(v=>v.id===w.player||pick(w.seed,v.id,t,390+s.id,100)>=4)
  const message=label(w,s)
  let deal=state.promises.find(p=>p.pendingFrom===s.id)
  const old=state.promises.filter(p=>p.place===place&&p.pendingFrom===undefined&&
    (p.seat===s.id||p.seat===undefined&&p.from<c.since&&board.some(v=>v.id===p.by)&&board.some(v=>v.id===p.peer)))
  // 先確認有沒有開票。補查期間席位仍然出缺，既有回報約定留待該席重新提名。
  if(review||demanded||!chair||board.length<3||attendance.length*3<board.length*2){
    if(deal)settlePromise(w,h,s,deal,'解除','首案未表決')
    if(review){
      for(const p of old)if(p.seat===s.id)settlePromise(w,h,s,p,'解除','改由上級協調')
      c.procedure='上級協調後'+(civil(s,w)?'政府首長提名及人大常委會決定任命（試點簡化）':c.procedure)
      minute(w,h,s,'上級協調',message+'久懸，由上級另行會商，按資格複核後接補'+supportName(w,ordered.id)+'。',publicTo)
      return ordered
    }
    state.counts.delayed++
    minute(w,h,s,'議決',message+' · '+(demanded?'主持人暫緩上會':'出席不足')+'，未表決，退回補查。'+
      (old.some(p=>p.seat===s.id)?'支持約定保留至再議。':''),publicTo)
    if(pool.some(r=>r.id===w.player))h.event({kind:'落選',seat:s.id,people:[w.player!],text:message+'暫未表決，重新考察。原職保留。'})
    return
  }
  if(!q&&attendance.some(v=>v.id===w.player))
    h.event({kind:'人事委託',seat:s.id,people:[w.player!],text:message+' · 會務組彙整考察材料，出席成員各自表態。'})
  const scored=new Map(board.map(v=>[v.id, pool.map(a=>inclination(w,s,v,a,h))]))
  const initial=(v:Person)=>{
    const points=scored.get(v.id)!
    return pool[points.indexOf(Math.max(...points))]
  }
  const personal=controlled&&q.nominee!==undefined&&names.has(q.nominee)
  const sponsor=personal?w.people[q.member]:chair
  const proposed=personal?names.get(q.nominee!)!:initial(chair)
  const dissenter=sponsor===chair?peer:chair
  const objection=dissenter&&initial(dissenter)
  const disagreement=!!objection&&objection!==proposed
  if(deal&&(!personal||q.method!=='協商'||deal.peer!==dissenter?.id||deal.by!==sponsor.id)){
    settlePromise(w,h,s,deal,'解除')
    deal=undefined
  }
  const votes=new Map<number,number>(),voices=new Map<number,number>()
  // 他地班子也會主動協商。沒有本人的同意，不代玩家許諾。
  if((!c.consult||q?.method==='授權')&&disagreement&&dissenter&&sponsor.id!==w.player&&dissenter.id!==w.player&&
    attendance.includes(sponsor)&&attendance.includes(dissenter)&&!state.promises.some(p=>p.by===sponsor.id)&&
    pick(w.seed,s.id,c.since,sponsor.id,100)<Math.max(5,24+(h.speaker?.(sponsor.id,dissenter.id)??0)*6)){
    deal={by:sponsor.id,peer:dissenter.id,place,from:t,until:t+48,pendingFrom:s.id}
    state.promises.push(deal)
    state.counts.deals++
  }
  // 改投、棄權或另一方未到會均不能借用協商加成。
  const committed=deal&&attendance.includes(sponsor)&&attendance.includes(w.people[deal.peer])&&
    (sponsor.id!==w.player||q?.vote===proposed.id)
  // 先核對交換雙方在舊約與本案之間的選擇。另一人也可能另有承諾，
  // 其餘成員只會受兩人實際共同支持的影響。
  const order=committed&&dissenter?[sponsor,dissenter,...attendance.filter(v=>v!==sponsor&&v!==dissenter)]:attendance
  for(const voter of order){
    let vote=initial(voter).id
    const points=scored.get(voter.id)!
    const distance=Math.max(...points)-points[pool.indexOf(proposed)]
    const offered=committed&&voices.get(sponsor.id)===proposed.id
    const joint=offered&&dissenter&&voices.get(dissenter.id)===proposed.id
    const weight=(chair===sponsor?130:65)+(personal&&q.evidence?Math.min(300,(proposed.record?.file??0)*80):0)+
      (joint?140:0)+(h.speaker?.(voter.id,sponsor.id)??0)*65
    if(voter===sponsor||distance<=weight||offered&&voter===dissenter&&distance<950)vote=proposed.id
    else if(disagreement&&objection&&dissenter&&voter!==dissenter&&
      (h.speaker?.(voter.id,dissenter.id)??0)>0&&Math.max(...points)-points[pool.indexOf(objection)]<220)vote=objection.id
    if(controlled&&q.vote!==undefined&&voter.id===q.member)vote=names.has(q.vote)?q.vote:-1
    const promise=old.find(x=>x.by===voter.id)
    if(promise){
      const partner=board.find(p=>p.id===promise.peer)
      const target=partner?(promise.name??initial(partner).id):undefined
      if(target===undefined||!names.has(target)||voter.id===q?.member&&q.vote!==undefined&&q.vote!==-1&&!names.has(q.vote)){
        settlePromise(w,h,s,promise,'解除')
      }else{
        // 已有不同立場時，履約要放棄原本的人選。交情、守信傾向與兩份材料的差距共同影響決定。
        if(voter.id!==w.player&&vote!==target){
          const gap=Math.max(...points)-points[pool.findIndex(a=>a.id===target)]
          const loyalty=h.speaker?.(voter.id,promise.peer)??0
          const reliability=clamp(voter.integrity+loyalty*5-Math.min(20,gap/50))
          if(pick(w.seed,voter.id,t,69,100)<reliability)vote=target
        }else if(voter.id===w.player&&!controlled)vote=target
        settlePromise(w,h,s,promise,vote===target?'履約':'失約')
      }
    }
    voices.set(voter.id,vote)
    if(vote>=0)votes.set(vote,(votes.get(vote)??0)+1)
  }
  for(const p of old)if(p.seat===s.id&&!voices.has(p.by))settlePromise(w,h,s,p,'解除','未能參與表決')
  const pact=deal&&confirmDeal(w,h,s,deal,proposed.id,voices)
  let passed=pool.find(r=>(votes.get(r.id)??0)*2>board.length)
  // 縣政府部門主管仍經行政首長提名、人大常委會決定任命。公開反對時可能退回一次。
  const mayorVote=group.mayor&&voices.get(group.mayor.id)
  const sentBack=passed&&civil(s,w)&&mayorVote!==undefined&&mayorVote>=0&&mayorVote!==passed.id&&
    age<5&&disagreement&&!pact&&(votes.get(passed.id)??0)*3<board.length*2
  if(sentBack)passed=undefined
  // 表決不受私人交接安排影響。議決紀要及到任後一年的回查要用實際交接日。
  if(passed&&passed.id===w.player&&c.requestedStart!==undefined)c.start=c.requestedStart
  const {secretary,mayor}=group
  if(secretary&&mayor&&s.grade>=(local(place)?2:3)){
    const a=voices.get(secretary.id),b=voices.get(mayor.id)
    // 只看實際表態的兩名主官。無爭議的例行案不沖銷舊怨，協調成功才緩和。
    if(a!==undefined&&b!==undefined&&a>=0&&b>=0){
      const compromise=initial(secretary)!==initial(mayor)||pact||q?.adopted
      conflictLevel(w,h,s,group,a!==b?(!passed?2:1):compromise?-1:0)
    }
  }
  // 未親議、原人選資格失效、改議或撤票，都不能把預設主席當成本人的提名紀錄。
  const proposer=personal&&q.adopted?(dissenter?.id===q.peer?dissenter:undefined):sponsor
  const named=proposer&&voices.get(proposer.id)===proposed.id&&
    (proposer.id!==w.player||personal&&q.vote===proposed.id)
  if(s.grade>=2){
    if(named){
      h.political?.(proposer.id,proposed.id,'提名','在'+message+'考察中提出人選。')
      if(passed===proposed)state.follow.push({id:passed.id,by:proposer.id,seat:s.id,from:c.start,due:c.start+24})
    }
    if(disagreement&&dissenter&&!deal&&voices.has(dissenter.id)&&voices.get(dissenter.id)!==proposed.id&&
      (sponsor.id!==w.player||personal)){
      h.political?.(sponsor.id,dissenter.id,'分歧',message+'出現人選分歧。')
    }
    if(personal&&q.vote!==undefined&&q.vote!==proposed.id)h.political?.(q.member,proposed.id,'分歧','在'+message+'議事中撤回原提議。')
  }
  if(!passed)state.counts.delayed++
  else if(passed!==ordered)state.counts.changed++
  if(passed&&civil(s,w))c.procedure='黨委建議、政府首長提名及人大常委會決定任命（試點簡化）'
  if(w.player!==null&&publicTo.includes(w.player)&&(controlled||s.grade>=(local(place)?2:4)||!passed)){
    const reason=sentBack?'政府首長要求復議，提名暫緩':'未過應到人數半數'
    const tally='出席 '+attendance.length+'／'+board.length+'，迴避 '+recused+'。'+pool.map(r=>w.people[r.id].name+' '+(votes.get(r.id)??0)+' 票').join('、')+'。'
    minute(w,h,s,'議決',message+' · '+tally+
      (passed?'通過'+w.people[passed.id].name+'，'+(civil(s,w)?'經政府首長提名及人大常委會決定任命，':'')+'預計 '+ym(c.start)+' 交接。':reason+'，退回補查。'),publicTo)
  }
  if(!passed&&pool.some(r=>r.id===w.player))h.event({kind:'落選',seat:s.id,people:[w.player!],text:message+'未形成任用決定，重新考察。原職保留。'})
  return passed
}

// 持續失和後才讓上級啟動交流。若沒有雙向合格的同級非主官席，本輪只做協調。
function adjust(w:OfficeWorld,place:number,r:Rivalry,h:Hooks,reserved:Set<number>){
  const t=w.t,party=w.people[r.secretary],gov=w.people[r.mayor]
  for(const a of party.trust<=gov.trust?[party,gov]:[gov,party]){
    const old=seatOf(w,a)
    if(reserved.has(a.id)||a.assignment||a.holdUntil>t||a.retire<=t+24||a.id===w.player&&(w.offer||w.pendingTour||offerWait(w,a.grade,t)))continue
    for(const next of index(w).byGrade[a.grade]){
      if(next.chief||next.place===place||province[place]!==province[next.place]||next.person===null||next.person===w.player||reserved.has(next.person))continue
      if(a.id===w.player&&!allowedDestination(w,next.place,t))continue
      const b=holder(w,next,false)
      if(!b||b.retire<=t+24||conflicts(w,a.id,b.id)||eligibility(w,a.id,next.id,t,h)||eligibility(w,b.id,old.id,t,h))continue
      if(a.terms.at(-1)!.from>=t||b.terms.at(-1)!.from>=t)continue
      const state=ledger(w)
      for(const [who,to,prev] of [[a,next,b],[b,old,a]] as const){
        who.terms.at(-1)!.to=t
        who.terms.push({seat:to.id,from:t,reason:'班子調整',predecessor:prev.id})
        who.seat=to.id;to.person=who.id;who.holdUntil=t+48
        if(who.id===w.player)w.nextOffer=t+48
        reserved.add(who.id)
      }
      w.totals.moved+=2
      state.counts.swaps++
      delete state.conflict[place]
      for(const p of [a,b])h.event({kind:'任免',seat:p.seat!,people:[p.id],text:'上級調整班子，'+p.name+'同級轉任'+label(w,seatOf(w,p))+'。按新職務行使權限，兩年後可再交流。'})
      minute(w,h,old,'班子調整',a.name+'調離，'+b.name+'接任'+title(old,t)+'。',[party.id,gov.id])
      return
    }
  }
  r.change=t+12
  minute(w,h,seatOf(w,party),'上級協調','暫無雙向合資格的交流人選，半年後再議。',[party.id,gov.id])
}
export function councilStep(w:OfficeWorld,h:Hooks,reserved:Set<number>){
  const state=w.council,t=w.t
  if(!state)return
  for(const [key,r] of Object.entries(state.conflict)){
    const place=Number(key)
    if([r.secretary,r.mayor].some(id=>{
      const p=w.people[id],seat=p.seat===null?null:w.seats[p.seat]
      return !seat?.chief||seat.place!==place||!holder(w,seat,false)
    })){delete state.conflict[place];continue}
    if(t-r.last>=24){r.level--;r.last=t}
    if(r.level<=0){delete state.conflict[place];continue}
    if(r.level<3){delete r.warning;delete r.change}
    if(r.change!==undefined&&t>=r.change)adjust(w,place,r,h,reserved)
  }
  for(const item of state.promises){
    const origin=w.people[item.by],seat=w.seats[origin.seat??origin.terms.at(-1)!.seat]
    const target=item.seat??item.pendingFrom
    const group=target===undefined?committee(w,item.place,seat):appointmentBoard(w,w.seats[target])
    const source=item.pendingFrom===undefined?undefined:w.seats[item.pendingFrom].opening?.contest
    const post=item.seat===undefined?undefined:w.seats[item.seat].opening
    if(![item.by,item.peer].every(id=>group.some(p=>p.id===id))||
      item.pendingFrom!==undefined&&(!source||source.decision<=t)||
      item.seat!==undefined&&(!post||post.contest?.winner!==undefined||item.name!==undefined&&w.people[item.name].seat===null)){
      settlePromise(w,h,seat,item,'解除')
    }else if(t>=item.until)settlePromise(w,h,seat,item,'解除','期限內沒有合適表決機會')
  }
  state.follow=state.follow.filter(item=>{
    if(t<item.due)return true
    const by=w.people[item.by],p=w.people[item.id],s=w.seats[item.seat]
    if(by.seat===null||p.seat!==s.id||p.terms.at(-1)?.from!==item.from)return false
    // 回訪只查提名後這一任已經手並且已驗收的工作。前職回查仍留在本人履歷。
    const files=p.results?.filter(v=>v[0]<=t&&(v[5]??v[0])>=item.from)??[]
    if(!files.length)return false
    const won=files.filter(v=>v[2]).length*2>=files.length
    by.trust=clamp(by.trust+(won?1:-2))
    const text=by.name+'提議的'+p.name+'任滿一年，'+(won?'工作獲肯定，提名信用提升。':'工作未達標，提名人受牽連。')
    h.political?.(by.id,p.id,won?'提攜':'分歧',text)
    minute(w,h,s,'任用回訪',text,[by.id,p.id])
    return false
  })
}
export type CouncilView={mode:Mode;position:string;agenda:Fact[];minutes:Fact[];promises:Fact[];members:{name:string;id:number}[];warning:string}
// 同批議案可以先後表態，再於同一天依次開票。首案尚未開票時也要提示已送達的回報案。
function activeExchanges(w:OfficeWorld):Exchange[]{
  return (w.council?.promises??[]).filter(x=>x.by===w.player||x.peer===w.player).map(x=>{
    const parties=exchangeParties(w,x)
    const source=x.pendingFrom===undefined?undefined:w.seats[x.pendingFrom]
    const second=x.seat===undefined?undefined:w.seats[x.seat]
    const a=source?.opening?.contest,b=second?.opening?.contest
    const available=(s?:Seat,c?:Contest,target?:number)=>!!(s&&c&&c.consult?.member===w.player&&c.consult.stage!=='已議'&&
      c.decision>w.t&&isMember(w,s,c)&&roles(w,s,c).board.includes(w.people[parties.person])&&
      inOffice(w,c).some(r=>r.id===target))
    const first=available(source,a,a?.consult?.nominee)
    const reply=!first&&parties.mine&&available(second,b,x.name)
    const current=first?a:reply?b:undefined
    const waiting=a?.consult?.stage==='已議'?a:b?.consult?.stage==='已議'?b:undefined
    const stage=first?'首案待表決':reply?'回報待表決':waiting?'等待開票':'等待議案'
    const proposed=returnTarget(x)
    const agreement=proposed?'支持'+supportName(w,proposed.name)+'接任'+title(w.seats[proposed.seat],w.t):
      '在下一件共同參與的人事案支持對方提議'
    const subject=(parties.mine?'你答應':'對方答應')+agreement
    const target=first?a?.consult?.nominee:x.name
    const due=current?Math.min(x.until,current.decision)-1:waiting?.decision??x.until
    const hint=first?'請在首案支持'+supportName(w,target)+'。':
      reply?'請在本輪表決支持'+supportName(w,target)+'。':
      waiting?'已送出意見，等候 '+date(waiting.decision)+' 開票。':
      a||b?'本輪無法依約表態，待核對資格或分工。':
      second?'等待重新送議，目前無須操作。':'尚無共同議案，目前無須操作。'
    const condition=source?'待首案雙方依約表態才須回報':'待兌現'
    return {...parties,target,stage,at:x.from,due,actionable:!!current,closed:false,label:w.people[parties.person].name,
      value:stage+' · '+condition+'。'+subject+'，約定至 '+date(x.until)+'。'+hint+
        (current?'本案 '+date(current.decision)+' 開票。':'')}
  })
}
export function councilPromises(w:OfficeWorld):(Fact&{person:number})[]{
  return activeExchanges(w).map(({person,label,value})=>({person,label,value}))
}
export function exchangesView(g:Game):Exchange[]{
  const {w}=g
  const closed:Exchange[]=(w.council?.minutes??[]).toReversed().flatMap(({receipt:r,value})=>
    r?[{...r,label:w.people[r.person].name,value,due:r.at,actionable:false,closed:true}]:[])
  return g.ended?closed:[...activeExchanges(w),...closed]
}
export function councilView(w:OfficeWorld):CouncilView|null{
  const p=w.people[w.player??-1]
  if(!p||p.seat===null)return null
  const seat=seatOf(w,p),place=seat.place,state=w.council
  const group=committee(w,place,seat)
  if(!group.includes(p))return null
  const r=state?.conflict[place]
  const warning=r?.warning!==undefined?r.change!==undefined?'上級物色交流人選中，任職安排可能改變。':'上級已約談兩名主官，須盡快協調。':r&&r.level>=2?'黨政主官屢有分歧。':''
  const position=isCentral(place)?'中央機關 · 依本部門分工會商':provincial(place)&&w.national?'省級班子 · 依幹部管理權參與議事':provincial(place)?'省直部務會商 · 不代行省委職權':
    (local(place)?'縣管科級':'地市管理處級及所轄縣班子')+' · '+(seat.chief&&seat.party?'主持議程':'參與提議與表決')
  return {mode:state?.mode??'重點親議',position,warning,
    members:group.filter(a=>a!==p).map(a=>({id:a.id,name:title(seatOf(w,a),w.t)+' '+a.name})),
    agenda:docket(w).map(({s,c})=>({label:title(s,w.t),value:placeName(s.place,w.t)+' · '+(c.consult?.stage??'例行辦理')})),
    minutes:state?.minutes.toReversed().map(({label,value})=>({label,value}))??[],promises:councilPromises(w)}
}
