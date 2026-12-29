import type {Candidate,Contest,Hooks,OfficeWorld,Person,Seat} from './officials/model.ts'
import {committee,conflicts,holder,index,local,parentOf,placeName,provincial,province,title,yearAt} from './officials/regions.ts'
import {shortlist} from './officials/review.ts'
import {clamp,eligibility,pick,sponsor} from './officials/appointments.ts'
import {date,ym} from './time.ts'
import type {Decision,Fact,Option} from './api.ts'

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
}
type PromiseRecord={by:number;peer:number;place:number;from:number;until:number;seat?:number;name?:number}
type Rivalry={secretary:number;mayor:number;level:number;last:number;warning?:number;change?:number}
export type CouncilState={
  mode:Mode
  conflict:Record<number,Rivalry>
  promises:PromiseRecord[]
  follow:{by:number;id:number;seat:number;due:number;from:number}[]
  minutes:Fact[]
  counts:{heard:number;changed:number;delayed:number;swaps:number;kept:number;broken:number;deals:number}
}
function ledger(w:OfficeWorld):CouncilState{
  return w.council??={mode:'重點親議',conflict:{},promises:[],follow:[],minutes:[],
    counts:{heard:0,changed:0,delayed:0,swaps:0,kept:0,broken:0,deals:0}}
}
export function meetingPlace(s:Seat){
  return s.grade>=(local(s.place)?3:5)?parentOf(s.place):s.place
}
const seatOf=(w:OfficeWorld,p:Person)=>w.seats[p.seat!]
const label=(w:OfficeWorld,s:Seat)=>placeName(s.place,w.t)+' '+title(s,w.t)
function roles(w:OfficeWorld,s:Seat,candidates:Candidate[]){
  const place=meetingPlace(s)
  const excluded=(p:Person)=>candidates.some(a=>a.id===p.id||conflicts(w,p.id,a.id))
  const all=committee(w,place),board=all.filter(p=>!excluded(p))
  const secretary=board.find(p=>seatOf(w,p).chief&&seatOf(w,p).party)
  const mayor=board.find(p=>seatOf(w,p).chief&&!seatOf(w,p).party)
  const head=provincial(place)?board.find(p=>seatOf(w,p).chief&&seatOf(w,p).field===s.field):undefined
  const chair=head??secretary??board.find(p=>seatOf(w,p).field==='組織')??board[0]
  const peer=mayor&&mayor!==chair?mayor:board.find(p=>p!==chair)
  return {place,board,secretary,mayor,chair,peer,recused:all.length-board.length}
}
function minute(w:OfficeWorld,h:Hooks,s:Seat,kind:string,text:string,ids:number[]){
  if(w.player===null||!ids.includes(w.player))return
  const m=ledger(w).minutes
  m.push({label:date(w.t)+' · '+kind,value:text})
  if(m.length>12)m.shift()
  h.event({kind,seat:s.id,people:ids,text})
}
function inclination(w:OfficeWorld,s:Seat,v:Person,row:Candidate,h:Hooks){
  const p=w.people[row.id],old=seatOf(w,p),role=seatOf(w,v)
  const same=old.field===s.field||p.field===s.field
  const fit=role.party?(v.goal==='培養後進'?p.grade<s.grade:old.party||p.party):same
  const continuity=old.place===s.place&&(!role.party||v.goal==='安穩任滿')
  const mentoring=p.recommend?.by===v.id&&p.recommend.at>=w.t-48
  return (row.verified??row.score)+(fit?215:0)+(continuity?150:0)+(mentoring?390:0)+
    (h.speaker?.(v.id,p.id)??0)*145+pick(w.seed,v.id,s.opening!.since,p.id+s.id,301)
}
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
  return roles(w,s,c.candidates).board.includes(p)
}
export function openMeeting(w:OfficeWorld,s:Seat,c:Contest,h:Hooks,force=false){
  if(!isMember(w,s,c)||c.decision<=w.t||c.consult)return
  const {chair,peer,place}=roles(w,s,c.candidates)
  const opposite=chair?.id===w.player?peer:chair
  const other=opposite&&prefer(w,s,opposite,c.candidates,h).id
  const dispute=other!==undefined&&other!==c.candidates[0].id
  const promised=ledger(w).promises.some(x=>x.by===w.player&&x.place===place)
  const key=s.grade>=(local(place)?2:4)||dispute
  const mode=ledger(w).mode
  if(!force&&!promised&&mode!=='逐案親議'&&!(mode==='重點親議'&&key)&&!(mode==='委託日常'&&key&&dispute))return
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
function nextItem(w:OfficeWorld){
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
  if(!member||member.seat===null||!committee(w,seatOf(w,member).place).includes(member))throw Error('目前沒有議事權。')
  ledger(w).mode=mode
  for(const {s,c} of docket(w))openMeeting(w,s,c,h)
}
// 補提使用同一份當期名冊，不能把本人、配偶或另案已占用的幹部插入表決。
function additional(w:OfficeWorld,s:Seat,c:Contest){
  if(!c.alternates||c.consult?.stage!=='會前'||w.player===null)return []
  if(roles(w,s,c.candidates).chair?.id!==w.player)return []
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
  p.place===place&&p.by===by&&p.until>=w.t&&(p.seat===undefined||p.seat===seat))
function counter(w:OfficeWorld,s:Seat,c:Contest,h:Hooks){
  const q=c.consult!,peer=w.people[q.peer??-1]
  if(!peer)return
  const other=docket(w).find(a=>a.s!==s&&a.c.consult?.stage!=='已議'&&roles(w,a.s,a.c.candidates).board.includes(peer))
  if(other)return {seat:other.s.id,name:prefer(w,other.s,peer,other.c.candidates,h).id}
}
const counterText=(w:OfficeWorld,target?:{seat:number;name:number})=>target?
  '在本批「'+title(w.seats[target.seat],w.t)+'」案支持'+w.people[target.name].name:'兩年內在下一件能共同參與的人事案支持對方提議'
export function meetingDecision(w:OfficeWorld,used:number,h:Hooks):Decision|null{
  const a=nextItem(w)
  if(!a)return null
  const {s,c}=a,q=c.consult!,v=w.people[q.member]
  const {chair,place,board,recused}=roles(w,s,c.candidates)
  const preside=chair===v,peer=w.people[q.peer??-1],favored=supportName(w,q.other)
  const promise=promiseFor(w,place,v.id,s.id)
  const expected=promise&&board.includes(w.people[promise.peer])?
    promise.name??prefer(w,s,w.people[promise.peer],c.candidates,h).id:undefined
  const batch=docket(w)
  const facts:Fact[]=[
    {label:'本次身分',value:title(seatOf(w,v),w.t)+(preside?' · 主持議程':' · 可另提人選')},
    {label:'考察重點',value:c.priority+' · '+date(c.decision)+' 決定'},
    {label:'參與範圍',value:board.length+' 人具資格，'+recused+' 人迴避。三分之二出席，贊成須過應到半數。'}]
  if(batch.length>1)facts.push({label:'本批逐案議決',value:batch.map(a=>title(a.s,w.t)+(a.c.consult?.stage==='已議'?'（已表態）':'')).join('、')})
  if(expected!==undefined)facts.push({label:'先前承諾',value:'曾答應'+w.people[promise!.peer].name+'支持'+supportName(w,expected)+'。本案將按你的表態結算。'})
  const options:Option[]=[]
  const add=(id:string,title:string,detail:string,disabled?:string)=>options.push({id:'meeting-'+id,title,detail,disabled})
  let body=''
  if(q.stage==='會前'){
    body=(c.candidates.length>1?'組織部門提出差額名單。':'補徵後仍僅一人入圍，須審議是否適任。')+(preside?'由你安排討論順序，也可請班子先談。':'你可以提出不同意見，主持人將綜合各方看法。')+'每一席各自表決。'
    for(const row of c.candidates)add('name-'+row.id,(preside?'提議 ':'建議 ')+w.people[row.id].name,caseText(w,row))
    for(const row of additional(w,s,c))add('extra-'+row.id,'補提 '+w.people[row.id].name,
      '你曾推薦的幹部，資格及調任意願已核。補入差額名單須承擔用人責任。'+caseText(w,row))
    add('auto','依組織意見辦理','授權按考察與班子意見表態。本案不另作承諾。')
  }else{
    const main=c.candidates.find(r=>r.id===q.nominee)!
    const opposed=!!peer&&q.other!==q.nominee
    const proposed=supportName(w,q.nominee)
    const principal=w.people[main.id],old=seatOf(w,principal)
    facts.unshift({label:'提議人選',value:proposed+' · '+(principal.grade===s.grade?'同級調整':'提拔')+'，到任後須接補'+title(old,w.t)+'。'})
    if(peer)facts.push({label:title(seatOf(w,peer),w.t)+' '+peer.name,value:opposed?'對人選有異議，主張改議'+favored+'，'+c.candidates.find(row=>row.id===q.other)!.reason+'。':'認同'+favored+'的經歷，願意在會上說明。'})
    const other=board.find(p=>p!==peer&&p!==v)
    if(other){
      const alt=prefer(w,s,other,c.candidates,h)
      facts.push({label:title(seatOf(w,other),w.t)+' '+other.name,value:(alt.id===main.id?'願聽取說明，':'建議一併討論'+w.people[alt.id].name+'，')+alt.reason+'。'})
    }
    if(q.stage==='協調'){
      body=opposed?'兩邊的意見還沒有談攏。直接送會可能遭到擱置，反覆僵持會引來上級過問。':'會前先交換意見。發言不等同最後一票。'
      add('press','按原提議送會','以現有材料公開主張，須為提議人選任內表現負責。')
      add('verify','補核分工再送會','用一個時段查核近三年的工作。只有原卷能佐證的成果有效。',used>=3?'本半月時段已用完':!main.record?.file?'沒有可核對的近期成果':undefined)
      if(opposed){
        add('yield','改議 '+favored,'採納對方提議，緩和分歧。原人選仍在名單內。')
        add('deal','與'+peer.name+'交換支持','你承諾'+counterText(w,counter(w,s,c,h))+'。對方願意協調，仍可能因複核未通過而撤回。',w.council?.promises.some(p=>p.by===v.id)?'前一次承諾尚未結算':undefined)
      }
      if(preside)add('delay','暫緩上會','退回補查，原職繼續出缺。長期擱置會由上級協調。')
    }else{
      body=(q.method==='協商'?'已向對方承諾'+counterText(w,counter(w,s,c,h))+'。':q.method==='核實'?'已調閱原卷。':'')+
        '聽取意見後逐人表態。最後只公布合計票數，再依職務辦理任命或提名。'
      for(const row of [main,...c.candidates.filter(r=>r!==main)])add('vote-'+row.id,'支持 '+w.people[row.id].name,row.id===main.id?'維持剛才的提議。':caseText(w,row)+' 改變立場將留下紀錄。')
      add('abstain','保留意見','出席但不支持任何人選。')
    }
  }
  const people=[...c.candidates,...additional(w,s,c)].map(row=>({id:row.id,name:w.people[row.id].name}))
  if(peer)people.push({id:peer.id,name:title(seatOf(w,peer),w.t)+' '+peer.name})
  return {kind:'人事議事 · '+q.stage,title:label(w,s),body,facts,people,options}
}
export function answerMeeting(w:OfficeWorld,id:string,h:Hooks,visits:number[]){
  const a=nextItem(w)
  if(!a)throw Error('本案已結束。')
  const {s,c}=a,q=c.consult!,cmd=id.slice('meeting-'.length)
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
  }else if(q.stage==='協調'){
    if(cmd==='verify'){visits.push(-2);q.evidence=true}
    if(cmd==='yield')q.nominee=q.other
    if(cmd==='deal'){
      const target=counter(w,s,c,h)
      ledger(w).promises.push({by:q.member,peer:q.peer!,place:meetingPlace(s),from:w.t,until:w.t+48,...target})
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
function settlePromise(w:OfficeWorld,h:Hooks,s:Seat,item:PromiseRecord,outcome:'履約'|'失約'|'解除'){
  const state=ledger(w),by=w.people[item.by],peer=w.people[item.peer]
  state.promises=state.promises.filter(v=>v!==item)
  const report=by.name+'與'+peer.name+'的支持約定'+(outcome==='解除'?'因任職或資格變化解除':outcome==='失約'?'未兌現，信用受損':'已兌現')+'。'
  if(outcome!=='解除'){
    const kept=outcome==='履約'
    if(kept)state.counts.kept++
    else state.counts.broken++
    by.trust=clamp(by.trust+(kept?1:-4))
    h.political?.(by.id,peer.id,outcome,report)
  }
  minute(w,h,s,outcome,report,[by.id,peer.id])
}

function conflictLevel(w:OfficeWorld,h:Hooks,s:Seat,leaders:ReturnType<typeof roles>,delta:number){
  const {place,mayor,secretary}=leaders
  if(!mayor||!secretary||provincial(place))return
  const book=ledger(w).conflict
  const r=book[place]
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
  else if(row.level>=7&&row.warning!==undefined&&w.t>row.warning&&row.change===undefined){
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
  const group=roles(w,s,c.candidates)
  const {chair,board,peer,place,recused}=group
  const q=c.consult?.stage==='已議'&&board.some(v=>v.id===c.consult!.member)?c.consult:undefined
  const publicTo=board.map(p=>p.id)
  const names=new Map(pool.map(a=>[a.id,a]))
  const ordered=pool[0]
  // 班子缺員時轉上級複核，不讓空缺本身永久阻塞接補。
  const review=age>=10
  state.counts.heard++
  if(!chair||board.length<3){
    if(!review){state.counts.delayed++;return}
    minute(w,h,s,'上級協調',label(w,s)+'班子缺員，經上級另行會商，按資格複核後接補。',publicTo)
    return ordered
  }
  const attendance=board.filter(v=>v.id===w.player||review||pick(w.seed,v.id,t,390+s.id,100)>=4)
  const scored=new Map(board.map(v=>[v.id, pool.map(a=>inclination(w,s,v,a,h))]))
  const initial=(v:Person)=>{
    const points=scored.get(v.id)!
    return pool[points.indexOf(Math.max(...points))]
  }
  const sponsor=q?.nominee!==undefined&&names.has(q.nominee)?w.people[q.member]:chair
  const proposed=sponsor.id===q?.member&&q.nominee!==undefined&&names.has(q.nominee)?names.get(q.nominee)!:initial(chair)
  const dissenter=sponsor===chair?peer:chair
  const objection=dissenter&&initial(dissenter)
  const disagreement=!!objection&&objection!==proposed
  const controlled=q&&q.method!=='授權'
  const demanded=!!controlled&&q.method==='擱置'&&!review
  const negotiated=q?.method==='協商'&&q.peer===dissenter?.id&&q.nominee===proposed.id
  let pact=negotiated
  const votes=new Map<number,number>(),voices=new Map<number,number>()
  const old=state.promises.filter(p=>p.place===place&&(p.seat===s.id||p.seat===undefined&&p.from<c.since))
  // 他地班子也會主動協商。沒有本人的同意，不代玩家許諾。
  if(!controlled&&disagreement&&dissenter&&sponsor.id!==w.player&&dissenter.id!==w.player&&
    !state.promises.some(p=>p.by===sponsor.id)&&!review&&
    pick(w.seed,s.id,c.since,sponsor.id,100)<Math.max(5,24+(h.speaker?.(sponsor.id,dissenter.id)??0)*6)){
    state.promises.push({by:sponsor.id,peer:dissenter.id,place,from:t,until:t+48})
    state.counts.deals++
    pact=true
  }
  for(const voter of attendance){
    let vote=initial(voter).id
    const points=scored.get(voter.id)!
    const distance=Math.max(...points)-points[pool.indexOf(proposed)]
    const weight=(chair===sponsor?130:65)+(q?.evidence?Math.min(300,(proposed.record?.file??0)*80):0)+
      (pact?140:0)+(h.speaker?.(voter.id,sponsor.id)??0)*65
    if(review)vote=ordered.id
    else if(voter===sponsor||distance<=weight||pact&&voter===dissenter&&distance<950)vote=proposed.id
    else if(disagreement&&objection&&dissenter&&voter!==dissenter&&
      (h.speaker?.(voter.id,dissenter.id)??0)>0&&Math.max(...points)-points[pool.indexOf(objection)]<220)vote=objection.id
    if(controlled&&q.vote!==undefined&&voter.id===q.member)vote=names.has(q.vote)?q.vote:-1
    const promise=old.find(x=>x.by===voter.id)
    if(promise){
      const partner=board.find(p=>p.id===promise.peer)
      const target=partner?(promise.name??initial(partner).id):undefined
      if(target===undefined||!names.has(target))settlePromise(w,h,s,promise,'解除')
      else{
        // 已有不同立場時，履約要放棄原本的人選。交情、守信傾向與兩份材料的差距共同影響決定。
        if(voter.id!==w.player&&vote!==target){
          const gap=Math.max(...points)-points[pool.findIndex(a=>a.id===target)]
          const loyalty=h.speaker?.(voter.id,promise.peer)??0
          const reliability=clamp(voter.integrity+loyalty*5-Math.min(20,gap/50))
          if(pick(w.seed,voter.id,t,69,100)<reliability)vote=target
        }
        settlePromise(w,h,s,promise,vote===target&&!demanded?'履約':'失約')
      }
    }
    voices.set(voter.id,vote)
    if(vote>=0)votes.set(vote,(votes.get(vote)??0)+1)
  }
  const quorum=attendance.length*3>=board.length*2
  let passed=quorum&&!demanded?pool.find(r=>(votes.get(r.id)??0)*2>board.length):undefined
  // 縣政府部門主管仍經行政首長提名、人大常委會決定任命。公開反對時可能退回一次。
  const sentBack=passed&&civil(s,w)&&group.mayor&&voices.get(group.mayor.id)!==passed.id&&
    !review&&age<5&&disagreement&&!pact&&(votes.get(passed.id)??0)*3<board.length*2
  if(sentBack)passed=undefined
  const deliberate=!!q&&q.method!=='授權'
  const clash=group.secretary&&group.mayor&&voices.has(group.secretary.id)&&voices.has(group.mayor.id)&&
    voices.get(group.secretary.id)!==voices.get(group.mayor.id)
  if(s.grade>=(local(place)?2:3)||demanded){
    conflictLevel(w,h,s,group,demanded||clash&&!passed?2:clash?1:pact?-2:-1)
  }
  const message=label(w,s)
  if(s.grade>=2&&(!publicTo.includes(w.player??-1)||deliberate||sponsor.id!==w.player)){
    h.political?.(sponsor.id,proposed.id,'提名','在'+message+'考察中提出人選。')
    if(dissenter&&disagreement)h.political?.(sponsor.id,dissenter.id,pact?'支持':'分歧',message+(pact?'經協調同意互相支持。':'出現人選分歧。'))
    if(deliberate&&q.vote!==undefined&&q.vote!==proposed.id)h.political?.(q.member,proposed.id,'分歧','在'+message+'議事中撤回原提議。')
  }
  if(!passed)state.counts.delayed++
  else if(passed!==ordered)state.counts.changed++
  if(passed&&civil(s,w))c.procedure='黨委建議、政府首長提名及人大常委會決定任命（試點簡化）'
  if(passed&&s.grade>=2&&passed===proposed&&(!q||q.method!=='授權'||sponsor.id!==w.player)){
    state.follow.push({id:passed.id,by:sponsor.id,seat:s.id,from:c.start,due:c.start+24})
  }
  if(w.player!==null&&publicTo.includes(w.player)&&(deliberate||s.grade>=(local(place)?2:4)||!passed)){
    const reason=demanded?'主持人暫緩上會':!quorum?'出席不足':sentBack?'政府首長要求復議，提名暫緩':'未過應到人數半數'
    const tally=demanded?'':('出席 '+attendance.length+'／'+board.length+'，迴避 '+recused+'。'+pool.map(r=>w.people[r.id].name+' '+(votes.get(r.id)??0)+' 票').join('、')+'。')
    minute(w,h,s,'議決',message+' · '+(review?'上級協調後再議。':'')+tally+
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
    if(reserved.has(a.id)||a.assignment||a.holdUntil>t||a.retire<=t+24||a.id===w.player&&(w.offer||w.pendingTour))continue
    for(const next of index(w).byGrade[a.grade]){
      if(next.chief||next.place===place||province[place]!==province[next.place]||next.person===null||next.person===w.player||reserved.has(next.person))continue
      const b=holder(w,next,false)
      if(!b||b.retire<=t+24||conflicts(w,a.id,b.id)||eligibility(w,a.id,next.id,t)||eligibility(w,b.id,old.id,t))continue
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
    if(t-r.last>=12){r.level--;r.last=t}
    if(r.level<=0){delete state.conflict[place];continue}
    if(r.level<3){delete r.warning;delete r.change}
    if(r.change!==undefined&&t>=r.change)adjust(w,place,r,h,reserved)
  }
  for(const item of state.promises){
    const origin=w.people[item.by],seat=w.seats[origin.seat??origin.terms.at(-1)!.seat]
    if(![item.by,item.peer].every(id=>committee(w,item.place).some(p=>p.id===id))||
      item.seat!==undefined&&(!w.seats[item.seat].opening?.contest||w.seats[item.seat].opening!.contest!.decision<=t)){
      settlePromise(w,h,seat,item,'解除')
    }else if(t>=item.until)settlePromise(w,h,seat,item,'失約')
  }
  state.follow=state.follow.filter(item=>{
    if(t<item.due)return true
    const by=w.people[item.by],p=w.people[item.id],s=w.seats[item.seat]
    if(by.seat===null||p.seat!==s.id||p.terms.at(-1)?.from!==item.from)return false
    const files=p.results?.filter(v=>v[0]>=item.from)??[]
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
export function councilView(w:OfficeWorld):CouncilView|null{
  const p=w.people[w.player??-1]
  if(!p||p.seat===null)return null
  const seat=seatOf(w,p),place=seat.place,state=w.council
  const group=committee(w,place)
  if(!group.includes(p))return null
  const r=state?.conflict[place]
  const warning=r?.warning!==undefined?r.change!==undefined?'上級物色交流人選中，任職安排可能改變。':'上級已約談兩名主官，須盡快協調。':r&&r.level>=2?'黨政主官屢有分歧。':''
  const position=provincial(place)?'省直部務會商 · 不代行省委職權':
    (local(place)?'縣管科級':'地市管理處級及所轄縣班子')+' · '+(seat.chief&&seat.party?'主持議程':'參與提議與表決')
  return {mode:state?.mode??'重點親議',position,warning,
    members:group.filter(a=>a!==p).map(a=>({id:a.id,name:title(seatOf(w,a),w.t)+' '+a.name})),
    agenda:docket(w).map(({s,c})=>({label:title(s,w.t),value:placeName(s.place,w.t)+' · '+(c.consult?.stage??'例行辦理')})),
    minutes:state?.minutes.toReversed()??[],promises:(state?.promises??[]).filter(x=>x.by===p.id).map(x=>({
      label:w.people[x.peer].name,value:(x.seat!==undefined?'本批支持'+supportName(w,x.name)+'接任'+title(w.seats[x.seat],w.t):ym(x.until)+' 前支持下次提議')}))}
}
