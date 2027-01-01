import {balance,civicLabels} from './api.ts'
import type {Deal} from './deals.ts'
import type {Society} from './society.ts'
import {officer,record,tenure} from './events.ts'
import {boss,eligibility,holder,isCentral,local,placeName,regionKey,title,type Person} from './officials.ts'
import {mayServe} from './officials/model.ts'
import {appointmentBoard,conflictsInContest,meetingPlace} from './council.ts'
import {speaker} from './network.ts'
import {businessExcluded,relatedOfficer} from './interests.ts'
import {acknowledgeWarning} from './workRisk.ts'
import {canDirect,currentSignature,isRecused,story,workFunds} from './works.ts'
import {limit,roll} from './time.ts'
export {isRecused,recuseWork} from './works.ts'
export {recuseNomination} from './council.ts'

// 地點是受益工程、出缺席位或資源所在地。上級討論下級人事時另取實際議事地。
export type RequestTarget={
  kind:'工程驗收'|'人事推薦'|'資源分配'
  place:number;label:string;work?:number;person?:number;field?:string;seat?:number;since?:number
}

// 只取曾實際往來的人。出現在名冊、同地任職或僅聽過姓名，都不能代為送件。
function contacts(s:Society,id:number){
  const {w}=s,p=w.people[id],t=w.t,from=t-48
  if(!p||p.seat===null||p.retire<=t||!mayServe(p,t)||w.seats[p.seat].person!==id)return []
  const ids=new Set<number>()
  if(id===w.player)for(const row of s.circle){
    if(row.times>0&&row.last>=from&&row.last<=t&&row.respect>=35)ids.add(row.id)
  }
  for(const [at,kind,other] of p.links)if(at>=from&&at<=t&&kind!=='競逐')ids.add(other)
  for(const [key,row] of Object.entries(s.network?.help[id]??{}))if(row[0]>0&&row[2]>=from&&row[2]<=t)ids.add(+key)
  const peers=Array.from(ids).flatMap(other=>{
    const b=w.people[other]
    if(!b||other===id||other===w.player||b.seat===null||relatedOfficer(s,id,other)
      ||holder(w,w.seats[b.seat],false)!==b||speaker(s,other,id)<0||speaker(s,id,other)<0)return []
    return [b]
  })
  if(holder(w,w.seats[p.seat],false)===p)peers.unshift(p)
  return peers
}
function excluded(s:Society,id:number,r:RequestTarget){
  if(r.kind==='人事推薦'){
    const a=s.w.seats[r.seat!]
    return !a||businessExcluded(s,id,a.place,a.field)||businessExcluded(s,id,meetingPlace(a),a.field)
  }
  return businessExcluded(s,id,r.place,r.field??'')||r.kind==='資源分配'&&!workFunds(s,id,r.place)
}
function canRecommend(s:Society,p:Person,r:RequestTarget){
  const {w}=s,a=w.seats[r.seat!],c=a.opening!.contest!
  return p.supervision?.at!==w.t&&!excluded(s,p.id,r)&&!conflictsInContest(w,c,p.id)&&appointmentBoard(w,a).includes(p)
}
function equipment(s:Society,p:Person){
  const a=s.w.seats[p.seat!]
  // 這項調用以地方財力結算。部委人員仍可聯絡在任地方熟人，不能用本部門署名。
  return !isCentral(a.place)&&!a.party&&a.grade>=(local(a.place)?2:4)&&
    workFunds(s,p.id,a.place)&&!businessExcluded(s,p.id,a.place,a.field)?a:undefined
}
function available(s:Society,r:RequestTarget){
  const {w}=s
  if(!s.locals[r.place])return false
  if(r.kind==='工程驗收'){
    const v=s.works[r.work!]
    return !!v&&v.place===r.place&&v.done===undefined&&!v.concession
  }
  if(r.kind==='人事推薦'){
    const a=w.seats[r.seat!],c=a?.opening?.contest
    return a?.place===r.place&&!!c&&c.since===r.since&&c.since<=w.t&&c.decision>w.t&&c.winner===undefined&&
      c.candidates.some(row=>row.id===r.person)&&!eligibility(w,r.person!,a.id,c.start)
  }
  return r.kind==='資源分配'&&!isCentral(r.place)&&!!r.field
}
function authorized(s:Society,p:Person,r:RequestTarget){
  if(p.supervision?.at===s.w.t)return false
  if(r.kind==='工程驗收')return canDirect(s,s.works[r.work!],p)
  if(r.kind==='人事推薦')return canRecommend(s,p,r)
  const a=equipment(s,p)
  return a?.place===r.place&&a.field===r.field
}
export function targets(s:Society,actor:number){
  const {w}=s,group=contacts(s,actor).filter(p=>!w.national||p.supervision?.at!==s.w.t),rows:RequestTarget[]=[]
  if(!group.length)return rows
  const places=new Set(group.map(p=>w.seats[p.seat!].place))
  for(const v of s.works){
    if(v.done!==undefined||v.concession||!places.has(v.place)||isRecused(s,actor,v.id)||!group.some(p=>canDirect(s,v,p)))continue
    rows.push({kind:'工程驗收',place:v.place,work:v.id,label:placeName(v.place,w.t)+'「'+story(v).name+'」附條件驗收'})
  }
  for(const id of w.pending){
    const a=w.seats[id],c=a.opening?.contest
    if(!c||c.decision<=w.t||c.winner!==undefined||c.recusals?.includes(actor)||!places.has(meetingPlace(a)))continue
    for(const row of c.candidates){
      const r:RequestTarget={kind:'人事推薦',place:a.place,seat:id,since:c.since,person:row.id,
        label:'推薦'+w.people[row.id].name+'接任'+placeName(a.place,w.t)+title(a,w.t)}
      if(group.some(p=>canRecommend(s,p,r))&&available(s,r))rows.push(r)
    }
  }
  for(const p of group){
    const a=equipment(s,p)
    if(!a||rows.some(r=>r.kind==='資源分配'&&r.place===a.place&&r.field===a.field))continue
    rows.push({kind:'資源分配',place:a.place,field:a.field,label:placeName(a.place,w.t)+' · 優先調用'+a.field+'部門公用設備'})
  }
  return rows.filter(r=>!excluded(s,actor,r))
}
function routes(s:Society,d:Deal){
  const r=d.target
  const contest=r.kind==='人事推薦'?s.w.seats[r.seat!]?.opening?.contest:undefined
  if(d.recused||r.kind==='工程驗收'&&isRecused(s,d.actor,r.work!)||
    excluded(s,d.actor,r)||
    contest&&contest.since===r.since&&contest.recusals?.includes(d.actor))return {reason:'已申報迴避，不再經手本案。'}
  if(!available(s,r))return {reason:'原案已處理、名冊更動或不再受理。'}
  const eligible=contacts(s,d.actor).filter(p=>authorized(s,p,r))
  const direct=eligible.find(p=>p.id===d.actor),lobby=eligible.find(p=>p.id!==d.actor)
  return {direct,lobby,reason:direct?'現職可署名，仍須依實際程序核定。':lobby?'本人無直接權限，僅可請現任者過問。':'本人無現職權限，也沒有能轉達的在任熟人。'}
}
export function authority(s:Society,d:Deal){
  const {direct,lobby,reason}=routes(s,d)
  const post=(p:Person)=>p.name+'（'+title(s.w.seats[p.seat!],s.w.t)+'）'
  const label=[direct?'本人署名':null,lobby?'請'+post(lobby)+'過問':null].filter(Boolean).join('或')
  return {direct:!!direct,lobby:!!lobby,lobbyId:lobby?.id,reason,label:label||reason}
}
function accepts(s:Society,d:Deal,p:Person){
  const ties=speaker(s,p.id,d.actor)
  const chance=55-p.integrity+Math.floor(p.ambition/2)+ties*10
  return roll(s.w.seed,p.id,d.at,851+d.actor,100)<chance
}
function mediation(s:Society,actor:number,peer:number){
  const w=s.w,a=w.people[actor],b=w.people[peer]
  if(a.seat===null||b.seat===null||!tenure(w,a)||!tenure(w,b))return
  if(boss(w,peer)?.id===actor)return '隸屬制約' as const
  if(a.links.some(([at,k,id])=>id===peer&&k==='共事'&&at<=w.t&&at>=w.t-48)||
    w.seats[a.seat].place===w.seats[b.seat].place&&w.seats[a.seat].field===w.seats[b.seat].field)
    return '職務工作聯繫' as const
  if(actor===w.player&&s.circle.some(c=>c.id===peer&&c.times>0&&c.last<=w.t))return '私人往來' as const
}
export function intervene(s:Society,d:Deal,direct:boolean){
  const {w}=s,r=d.target,t=w.t
  if(!s.deals.active.some(i=>s.deals.rows[i]===d)||d.stage!=='已約定'||!d.agreed||t<d.at||t>=d.until||d.intervention||d.outcome)
    throw Error('沒有可執行的約定，或本案已經手。')
  const route=routes(s,d),p=direct?route.direct:route.lobby
  if(!p)throw Error(route.reason)
  const id=d.id+'/intervention',source=d.id+'/disposition'
  if(s.book.facts[id]||s.book.facts[source])throw Error('本案已有經手原件。')
  const accepted=direct||accepts(s,d,p)
  const text=!accepted?p.name+'婉拒過問，原案照常辦理。':p.name+(
    r.kind==='工程驗收'?'簽具附條件驗收意見，待完工核對。':
    r.kind==='人事推薦'?'遞交推薦意見，仍須通過複核、表決及交接。':
    '簽請優先調用公用設備，下期核對職權與地方財力。')
  const actors=direct?[officer(d.actor)]:[officer(d.actor),officer(p.id)],place=regionKey(r.place)
  // 直接引用約定與既有給付。單方反映等其他原件不成為此次送辦的附件。
  const links=d.paid?[d.agreed,d.paid]:[d.agreed]
  const connection=direct?undefined:mediation(s,d.actor,p.id)
  const warning=accepted&&r.kind==='工程驗收'?acknowledgeWarning(s,s.works[r.work!],p.id):undefined
  record(s,{id,at:t,kind:direct?'職權干預':'關說',place,actors,links,office:tenure(w,w.people[d.actor]),
    ...(connection?{conduct:{mediation:connection}}:{}),
    subject:d.actor,work:r.work,deal:d.id,
    text:w.people[d.actor].name+(direct?'親自經手':'請'+p.name+'過問')+' · '+r.label+'。'},actors)
  record(s,{id:source,at:t,kind:accepted?'簽辦':'婉拒關說',place,actors,text,office:tenure(w,p),links:warning?[id,warning]:[id],
    subject:p.id,work:r.work,deal:d.id},actors)
  d.intervention=id;d.disposition=source;d.links.push(id,source)
  if(accepted){
    d.signedBy=p.id
    if(r.kind==='工程驗收')s.works[r.work!].concession={by:p.id,source}
  }
  return text
}

// 正式考察在表決日回讀背書。原席已交接、入圍名單更換或依法迴避時不得沿用。
export function influenceSupport(s:Society,id:number,seat:number){
  const c=s.w.seats[seat].opening?.contest
  if(!c||!c.candidates.some(r=>r.id===id))return 0
  const signers=new Set<number>()
  for(const i of s.deals.active){
    const d=s.deals.rows[i]
    const r=d.target,by=d.signedBy
    if(r.kind!=='人事推薦'||r.seat!==seat||r.since!==c.since||r.person!==id||d.recused||d.outcome||c.recusals?.includes(d.actor)||
      by===undefined||!d.disposition||!currentSignature(s,by,d.disposition))continue
    if(canRecommend(s,s.w.people[by],r))signers.add(by)
  }
  return Math.min(2,signers.size)
}

type Result={success:boolean;text:string;apply?:()=>void}
function result(s:Society,d:Deal):Result|undefined{
  const {w}=s,r=d.target,by=d.signedBy,source=d.disposition!
  if(r.kind==='工程驗收'){
    const v=s.works[r.work!]
    if(v.done===undefined)return
    const signed=v.concession?.source===source&&v.concession.effective
    const detail=by===undefined?'未獲簽辦。':!signed?'原署名已失效。':
      v.pass&&!v.concession!.met?'附條件通過，實測未達標。':'依完工查驗結案。'
    return {success:!!signed&&!!v.pass,text:(v.pass?'工程通過驗收。':'工程未通過驗收。')+detail}
  }
  const valid=by!==undefined&&!d.recused&&currentSignature(s,by,source)
  if(r.kind==='人事推薦'){
    const seat=w.seats[r.seat!],contest=seat.opening?.contest,p=w.people[r.person!]
    if(contest?.since===r.since)return
    const assumed=p.terms.some(term=>term.seat===r.seat&&term.assessed===r.since)
    return {success:valid&&assumed,text:p.name+(assumed?'已正式到任。':'本輪未到任。')+
      (by===undefined?'未獲推薦。':!valid?'原推薦已失效。':'')}
  }
  if(w.t<=s.book.facts[source].at)return
  if(!valid||!authorized(s,w.people[by],r))return {success:false,text:by===undefined?'未獲簽辦，沒有調度設備。':'原簽辦人已無權調度設備。'}
  const q=s.locals[r.place]
  if(q.budget<4)return {success:false,text:'地方財力不足，設備未能調度。'}
  const after={budget:q.budget-4,work:limit(q.work+2),service:limit(q.service-2)}
  const changes=(['budget','work','service'] as const).map(k=>balance(civicLabels[k],q[k],after[k]))
  return {success:true,text:'請託企業優先使用'+r.field+'設備。'+changes.join('、')+'。',
    apply:()=>{Object.assign(q,after)}}
}

// 約定期滿不抹除已發生的干預。工程結案和正式交接未必趕得上約定日期。
export function resolveRequests(s:Society){
  for(const i of s.deals.active){
    const d=s.deals.rows[i]
    if(!d.intervention||!d.disposition||d.outcome)continue
    const outcome=result(s,d)
    if(!outcome)continue
    const id=d.id+'/outcome',actors=[officer(d.actor),d.partner]
    const links=[d.intervention,d.disposition,...(d.paid?[d.paid]:[])]
    record(s,{id,kind:d.target.kind+'結果',at:s.w.t,actors,text:d.target.label+' · '+outcome.text,
      subject:d.actor,work:d.target.work,deal:d.id,
      place:regionKey(d.target.place),links},actors,outcome.apply)
    d.outcome=id;d.success=outcome.success;d.links.push(id)
  }
}
