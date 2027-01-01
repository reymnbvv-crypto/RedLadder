import {businessExcluded,inLawConflict} from './interests.ts'
import {centralRoles,fullTime,hasCentralPost,substantive} from './officials/centralService.ts'
import {date,ym,isoEnd} from './time.ts'
import {congressStep} from './officials/congress.ts'
import {ballot,councilStep,openMeeting} from './council.ts'
import {canTransfer} from '../domain/authority.ts'
import {adjudicate,recordResult,shortlist} from './officials/review.ts'
import {mayJoin,mayHold,mayServe,mayVote,paySeniority} from './officials/model.ts'
import type {Answer,Candidate,Contest,Hooks,OfficeWorld,Person,Seat,Term} from './officials/model.ts'
import {regionId,boss,conflicts,dutySeat,familyConflict,gradeName,holder,index,placeName,province,regionalReforms,newRegionalPosts,isCentral,local,provincial,sameAgency,sameOffice,title,yearAt} from './officials/regions.ts'
import {developmentRoute,developmentTransfer,needsRotation,offerWait,roomToServe,tenureDue,deferTerms,authorizedSigner,develop,fitsAim,recordSetback,requestedPlace,requestedOffice,allowedDestination,clamp,eligibility,gradeForecast,link,mentor,nominees,pick,retireTick,trainingNeed} from './officials/appointments.ts'
import {enroll,initialize,scheduleRetirement} from './officials/generation.ts'

export type * from './officials/model.ts'
export * from './officials/regions.ts'
export {addPlayer} from './officials/generation.ts'
export {recordResult,reviewOptions,submitReview} from './officials/review.ts'
export {canRecommend,eligibility,gradeForecast,matchPosts,recommendReason,retireTick,trainingNeed} from './officials/appointments.ts'

const noObserver:Hooks={newcomer:()=>{},event:()=>{},family:()=>0}
const label=(s:Seat,t:number)=>placeName(s.place,t)+' '+title(s,t)
const self=(w:OfficeWorld)=>w.player===null?undefined:w.people[w.player]

/** 用同一批人的任免推進前史。更早的概括經歷不授予任何席位職權。 */
export function createOffices(seed:number,protectedCities?:readonly string[],national=false){
  const w=initialize(seed,-5*24,protectedCities,national)
  while(w.t<0)staffStep(w,w.t+1,noObserver)
  return w
}
// 交還原職或當期停權時一併解除代理，保留該席的補缺時程和既有提名。
export function withdrawActing(w:OfficeWorld,p:Person){
  for(const id of w.pending){
    const opening=w.seats[id].opening
    if(opening?.agent===p.id)opening.agent=null
  }
}
export function leave(w:OfficeWorld,p:Person,reason?:'死亡'|'調任'|'中央專職'){
  const s=w.seats[p.seat!],term=p.terms.at(-1)!
  if(!canTransfer(s.person,p.id,null)||s.opening||term.seat!==s.id||term.to!==undefined||term.from>w.t||
    term.from===w.t&&reason!=='死亡'&&reason!=='中央專職')throw Error('交接前提無效 '+s.id)
  // 死亡及中央任免日期精確到日。報到當期即交職，保留該期任職痕跡，當日交還席位，次期才能另選。
  term.to=reason==='死亡'&&p.assignment?.from===w.t?w.t+1:Math.max(w.t,term.from+1)
  // 跟隨意願僅及當次任職。離任或改任後，即使回到原席仍須另行接洽。
  if(w.follow?.id===p.id)delete w.follow
  if(term.extension&&(!reason||reason==='中央專職')&&p.retire===term.extension.until&&p.retire>w.t)
    updateRetirement(w,p,Math.max(w.t+1,term.extension.from))
  s.person=p.seat=null
  // 任期已截止。跨職授權及津貼的歷史仍留在原專業分工與家計帳。
  if(w.national){delete p.supervision;delete p.inspectionPay}
  // 同期調任時補缺名冊正逐席重建。待新職生效後和同級交流一樣按現職統一複核。
  if(reason!=='調任')withdrawActing(w,p)
  s.opening={previous:p.id,since:w.t,next:w.t+1,agent:null,expires:w.t+6}
  w.pending.push(s.id)
  return s
}
function takeOffice(w:OfficeWorld,s:Seat,p:Person,c:Contest,h:Hooks){
  const t=w.t
  if(!canTransfer(s.person,null,p.id)||!s.opening||c.start!==t||eligibility(w,p.id,s.id,t,h))throw Error('核准的交接條件已失效 '+s.id)
  const nomination=c.candidates.find(x=>x.id===p.id)!
  if(!nomination||c.winner!==p.id||s.opening.contest!==c)throw Error('交接人選與決定不符')
  const promoted=s.grade>p.grade
  const fulfilled=fitsAim(w,s,t)
  const development=!promoted&&nomination.development
  const old=leave(w,p,'調任')
  if(!promoted)old.opening!.viaExchange=true
  const reason=nomination.exception?'破格提拔':promoted?'提拔':'平調'
  const term:Term={seat:s.id,from:t,predecessor:s.opening.previous,reason,assessed:c.since,decided:c.decision}
  if(nomination.sponsor!==null)term.by=nomination.sponsor
  if(w.national)term.procedure=c.procedure
  if(promoted&&nomination.exception)term.exception={...nomination.exception}
  w.totals.vacancies.push(t-s.opening.since)
  delete s.opening
  s.person=p.id
  p.seat=s.id
  p.terms.push(term)
  if(development)term.development=true
  p.holdUntil=development?Math.max(p.holdUntil,t+1):t+48
  if(p.id===w.player){
    w.nextOffer=Math.max(w.nextOffer,p.holdUntil)
    delete w.guidance
    const request=requestedOffice(w)
    if(request&&sameOffice(request,s))delete w.follow
    if(fulfilled)delete w.aim
  }
  if(promoted){
    p.inGrade=t
    if(p.payStep&&p.payStep.grade<=s.grade)delete p.payStep
    w.totals.promoted++
  }
  if(old.place!==s.place)w.totals.moved++
  if(province[old.place]!==province[s.place])w.totals.crossed++
  p.grade=s.grade
  if(!development)p.setbacks=0
  const due=retireTick(p.birth,p.sex,s.grade,w.national)
  updateRetirement(w,p,due)
  const manager=boss(w,p.id)
  if(manager)link(w,p.id,manager.id,'共事')
  h.event({kind:'任免',seat:s.id,people:[p.id],text:p.name+'經'+c.procedure+'，由'+label(old,t)+reason+'為'+label(s,t)+'，即日交接。'+(development?'本次培養交流沿用同級年資與提拔等待時間。':'')})
}
function updateRetirement(w:OfficeWorld,p:Person,due:number){
  if(due===p.retire)return
  const old=w.departures[p.retire]
  if(old)w.departures[p.retire]=old.filter(id=>id!==p.id)
  p.retire=due
  scheduleRetirement(w,p)
}
// 先按中央各實職的生效日交接，後處理普通職務到齡。黨代表大會當選本身不交職。
// 生效日落在本期，以期末持有的實職計下一期權限，履歷另保留確切日期。
export function settleCentralPosts(w:OfficeWorld,h:Hooks){
  if(!w.leadership)return
  const t=w.t,day=isoEnd(t),previous=isoEnd(t-1)
  // 月中人事日程、會議逐職決定及讀檔都可能回到本期。按每一筆生效或卸任記錄發出一次。
  const ledger=w.leadership
  if(ledger.notices?.at!==t)ledger.notices={at:t,sent:[]}
  const {sent}=ledger.notices
  const people=new Set<number>()
  for(const row of ledger.terms){
    if(!substantive(row.office)||row.from>day)continue
    if(!row.to||row.to>previous||w.people[row.person]?.centralService)people.add(row.person)
  }
  for(const id of people){
    const p=w.people[id]
    if(!p)throw Error('中央職務須對應本局人物。')
    const held=centralRoles(w,p,t).filter(r=>substantive(r.office))
    const full=held.some(r=>fullTime(r.office))
    if(p.death||p.resigned!==undefined||p.departure?.reason==='開除'){
      delete p.centralService
      continue
    }
    // 軍委主席可分任。總書記及專任國家職務在各自生效日交回原職。
    if(held.length&&p.seat!==null&&(full||p.retire<=t)){
      const old=leave(w,p,'中央專職')
      p.centralService={from:t,former:old.id}
      if(p.assignment)p.tours.push({...p.assignment,until:Math.max(t,p.assignment.from+1)})
      delete p.assignment
      delete p.handover
      if(p.id===w.player){w.offer=null;delete w.pendingTour;delete w.aim;delete w.follow;delete w.guidance}
      h.event({kind:'任免',seat:old.id,people:[id],text:p.name+'交回'+label(old,t)+'，繼續擔任'+held.map(r=>r.office).join('、')+'。原職交由組織另行補實。'})
    }
    if(held.length&&p.seat===null&&p.awaitingPost){
      p.centralService={from:t,former:p.awaitingPost.former}
      delete p.awaitingPost
      delete p.departure
    }
    for(const row of w.leadership.terms){
      if(row.person!==id||!substantive(row.office))continue
      const key=id+'-'+row.office+'-'+row.from
      const start=row.from>previous&&row.from<=day&&!sent.includes(key)
      const end=row.to&&row.to>previous&&row.to<=day&&!sent.includes(key+'-'+row.to)
      if(start)sent.push(key)
      if(end)sent.push(key+'-'+row.to)
      if(start||end)h.event({kind:'中央任免',people:[id],text:p.name+' · '+
        (start?row.from+' '+row.procedure+'，'+(row.renewed?'續任':'出任')+row.office+'。':'')+
        (end?row.to+' 卸任'+row.office+'。':'')})
    }
    if(held.length||!p.centralService)continue
    const {former}=p.centralService
    delete p.centralService
    if(p.seat!==null)continue
    if(p.retire<=t){
      p.retire=t
      p.departure={at:t,reason:'退休'}
      w.totals.retired++
      h.event({kind:'退休',people:[id],text:p.name+'已交回最後一項中央實職，到齡辦理退休。'})
    }else{
      p.departure={at:t,reason:'卸任'}
      p.awaitingPost={source:'central-'+id+'-'+t,from:t,former,grade:p.grade,restored:false,rotation:true}
      const rows=w.reassignments??=[]
      if(!rows.includes(id))rows.push(id)
    }
  }
}
function retire(w:OfficeWorld,t:number,h:Hooks){
  for(const id of w.departures[t]??[]){
    const p=w.people[id]
    // 轉換適用身分類別後，舊到齡排程不再生效。
    if(!p||p.retire!==t||p.seat===null)continue
    const old=leave(w,p)
    p.departure={at:t,reason:t<retireTick(p.birth,p.sex,p.grade,w.national)?'提前退休':'退休'}
    delete p.assignment
    w.totals.retired++
    h.event({kind:'退休',seat:old.id,people:[id],text:label(old,t)+' '+p.name+(t<retireTick(p.birth,p.sex,p.grade,w.national)?'提前':'到齡')+'退休，原職交接。'})
  }
  delete w.departures[t]
}
function propose(w:OfficeWorld,s:Seat,h:Hooks,reserved:Set<number>,cache?:Map<number,number[]>){
  const t=w.t, o=s.opening!
  const extras:Candidate[]=[]
  const candidates=nominees(w,s,t,h,reserved,extras,cache)
  if(!candidates.length){o.next=t+2;return}
  const me=self(w)
  if(me&&s.grade===me.grade+1&&developmentRoute(w,me,t)&&!candidates.some(x=>x.id===me.id)&&
    !reserved.has(me.id)&&!w.offer&&!w.pendingTour&&!offerWait(w,s.grade,t)&&allowedDestination(w,s.place,t)&&
    tenureDue(me,s.grade)<=t&&!eligibility(w,me.id,s.id,t+2,h)&&roomToServe(w,me,s.grade,t+2))
    reportDevelopment(w,me,'這輪提拔初選另有人選。可補強對口工作或爭取具名推薦，後續仍須另查實缺。')
  const c=shortlist(w,s,candidates,h)
  if(extras.length)c.alternates=extras
  o.contest=c
  openMeeting(w,s,c,h)
  o.next=c.decision
  for(const a of candidates)reserved.add(a.id)
  const player=candidates.find(x=>x.id===w.player)
  if(player){
    const p=w.people[player.id]
    const kind=p.grade<s.grade?'提拔':'平調'
    const previous=o.previous===undefined?undefined:w.people[o.previous]
    const cause=previous?'前任'+previous.name+(previous.resigned!==undefined?'辭職':previous.seat===null?'交接':'調離')+'後出缺。':'新設職務首次補實。'
    const reason=cause+'你'+player.reason+
      '，進入'+c.procedure+'程序。本次重視「'+c.priority+'」，接受徵詢仍須比較實績。'
    if(kind==='提拔')delete w.guidance
    w.offer={seat:s.id,kind,reason,decision:c.decision,start:c.start,candidates:candidates.map(x=>x.id)}
    h.event({kind:'考察',seat:s.id,people:[p.id],text:'組織徵詢你是否願意'+kind+'至'+label(s,t)+'。'})
  }
}
function decide(w:OfficeWorld,s:Seat,c:Contest,h:Hooks){
  const t=w.t,o=s.opening!
  const pool=adjudicate(w,s,c,h)
  if(c.answer==='accept'&&w.player!==null&&!pool.some(row=>row.id===w.player)){
    const why=eligibility(w,w.player,s.id,c.start,h)
    h.event({kind:'落選',seat:s.id,people:[w.player],text:label(s,t)+'資格複核未通過，'+why+'。原職保留。'})
  }
  if(!pool.length){delete o.contest;o.next=t+1;return}
  const chosen=ballot(w,s,c,pool,h)
  if(!chosen){delete o.contest;o.next=t+2;return}
  c.winner=chosen.id
  if(chosen.id===w.player&&c.requestedStart!==undefined)c.start=c.requestedStart
  o.next=c.start
  for(const loser of pool){
    if(loser===chosen)continue
    const p=w.people[loser.id]
    const next=recordSetback(w,p,s,c.priority)
    link(w,p.id,chosen.id,'競逐')
    if(p.id===w.player){
      h.event({kind:'落選',seat:s.id,people:[p.id,chosen.id],text:label(s,t)+'考察結束。'+w.people[chosen.id].name+
        chosen.reason+'，'+chosen.proof+'，比較「'+c.priority+'」後獲選。你'+loser.proof+'，留在原職。'+
        next})
    }
  }
  if(chosen.id===w.player){
    h.event({kind:'人事',seat:s.id,people:[chosen.id],text:'考察重視「'+c.priority+'」，'+chosen.proof+'。你獲選出任'+label(s,t)+'，'+
      (c.requestedStart?'依申請延後一個月，交接前仍按原職辦事。':'下個半月才正式交接。')})
  }
}
function fill(w:OfficeWorld,s:Seat,h:Hooks,reserved:Set<number>,agents:Set<number>,cache?:Map<number,number[]>){
  const t=w.t,o=s.opening!
  if(o.placement){
    if(t<=o.placement.until)return
    delete o.placement
  }
  if(s.grade===0&&!o.contest){
    // 季度增補前先審已登記的同級平調。只有當選人交接後，原職才會另行出缺。
    const lateral=w.national&&(w.preference==='爭取交流'||fitsAim(w,s,t))&&w.player!==null&&w.people[w.player].grade===0
    if((w.reunion?.place===s.place||lateral)&&o.next<=t){
      propose(w,s,h,reserved,cache)
      if(o.contest)return
    }
    // 普通員額每季集中報到。缺多少人補多少人，內部調動不能增員。
    if((!w.national||t>o.since)&&t%6===0&&t>=(w.suspendHiringUntil??-Infinity)){
      const p=enroll(w,t,s)
      h.newcomer(p)
    }
    return
  }
  if(o.agent===null&&o.expires>t){
    const acting=index(w).byPlace[s.place].find(x=>
      sameAgency(x,s)&&x.grade===s.grade-1&&!!x.party===!!s.party&&x.person!==null&&holder(w,x)&&w.people[x.person].retire>t+2&&
      !agents.has(x.person)&&!familyConflict(w,x.person,s,t))
    if(acting&&acting.person!==null){o.agent=acting.person;agents.add(o.agent)}
  }
  if(o.agent!==null){
    const d=dutySeat(w,w.people[o.agent])
    w.totals.maxActing=Math.max(w.totals.maxActing,t-o.since)
    if(t>=o.expires||!d||d.place!==s.place||d.grade!==s.grade-1||holder(w,d)?.id!==o.agent)o.agent=null
  }
  if(o.next>t)return
  const c=o.contest
  if(!c){propose(w,s,h,reserved,cache);return}
  if(t===c.decision){decide(w,s,c,h);return}
  if(c.winner!==undefined&&t===c.start&&!eligibility(w,c.winner,s.id,t,h))takeOffice(w,s,w.people[c.winner],c,h)
  else{
    if(c.winner===w.player&&w.player!==null)h.event({kind:'落選',seat:s.id,people:[w.player],text:label(s,t)+'交接條件改變，本次任用未生效。'})
    delete o.contest;o.next=t+1
  }
}
export function answerOffer(w:OfficeWorld,t:number,answer:Answer,h:Hooks,postpone=false){
  const offer=w.offer, me=self(w)
  if(!me||!offer||t!==w.t||t>=offer.decision)throw Error('徵詢已結束')
  const s=w.seats[offer.seat]
  if(answer==='defer-lateral'&&(offer.kind!=='平調'||s.grade!==me.grade))throw Error('只有平調徵詢可只暫緩平調。')
  if(offer.kind==='借調'||offer.kind==='掛職'){
    if(answer==='accept')w.pendingTour=postpone?{...offer,start:offer.start+2,until:offer.until!+2}:offer
  }else{
    const c=s.opening?.contest
    if(!c||!c.candidates.some(x=>x.id===me.id))throw Error('徵詢名冊已變動')
    c.answer=answer
    if(postpone)c.requestedStart=c.start+2
  }
  // 接受時僅預留本案的決定與交接日；正式到任後才有現職留任期限。
  // 暫緩期滿後本地任免可以恢復，避免同一批借調連續擠掉正式考察。
  const skipTour=answer==='defer'&&(offer.kind==='借調'||offer.kind==='掛職')
  if(skipTour)w.nextTour=Math.max(w.nextTour??0,t+48)
  if(answer==='defer-lateral')w.lateralUntil=Math.max(w.lateralUntil??0,t+12)
  else w.nextOffer=Math.max(w.nextOffer,answer==='accept'?offer.start+(postpone?3:1):t+(answer==='defer'?12:answer==='refuse'?30:1))
  if(answer==='local'||answer==='province'){
    w.deferred={scope:answer,place:w.seats[me.seat!].place,until:t+48}
  }
  if(answer==='refuse')me.trust=clamp(me.trust-3)
  w.offer=null
  const text={accept:'同意參與'+offer.kind+'程序，仍按原職辦事。',defer:'已申請暫緩徵詢。'+deferTerms(w,false,skipTour),
    'defer-lateral':'已退出本次平調。'+deferTerms(w,true,false),
    local:date(t+48)+' 前只考慮現任地職缺，仍可參加當地考察。',province:date(t+48)+' 前不跨省調動，仍可參加省內考察。',
    refuse:'婉拒本次徵詢，至 '+date(w.nextOffer)+' 前將另覓人選，組織評價受影響。'}[answer]
  h.event({kind:'人事',seat:s.id,people:[me.id],text:text+(postpone?'如能成行，已另約延後一個月報到。':'')})
}
function tourBlocked(w:OfficeWorld,p:Person,t:number,h:Hooks){
  return w.national&&(h.underInquiry?.(p.id)||!mayServe(p,t)||!mayHold(p,t,p.grade)||p.handover!==undefined||
    w.resignation?.person===p.id||p.seat===null||w.seats[p.seat].person!==p.id)
}
function tours(w:OfficeWorld,t:number,h:Hooks){
  const me=self(w)
  if(!me||me.seat===null){delete w.pendingTour;return}
  if(me.assignment&&me.assignment.until<=t){
    const a=me.assignment
    const seat=w.seats[me.seat]
    if(seat.person!==me.id)throw Error('原職未保留，無法回任')
    me.tours.push(a)
    delete me.assignment
    me.training=Math.min(36,me.training+(a.kind==='掛職'?3:1))
    me.skill=clamp(me.skill+(me.skill>=80?1:a.kind==='掛職'?5:3))
    h.event({kind:'回任',seat:seat.id,people:[me.id],text:me.name+a.kind+'期滿，返回'+label(seat,t)+'。交流經歷記入履歷。'})
  }
  const o=w.pendingTour
  if(o&&o.start===t&&(o.kind==='借調'||o.kind==='掛職')){
    delete w.pendingTour
    const seat=w.seats[o.seat]
    if(tourBlocked(w,me,t,h)||!holder(w,seat,false)||me.retire<=o.until!||seat.person===w.spouse||familyConflict(w,me.id,seat,t)){
      h.event({kind:'人事',seat:seat.id,people:[me.id],text:'交流條件變動，本次安排取消，留在原職。'})
      return
    }
    me.assignment={kind:o.kind,from:t,until:o.until!,seat:seat.id,place:seat.place}
    const guide=holder(w,seat)
    if(guide)link(w,me.id,guide.id,'受教','指導')
    w.nextOffer=me.assignment.until+12
    w.totals.exchanges++
    h.event({kind:'交流',seat:seat.id,people:[me.id],text:me.name+'赴'+placeName(seat.place,t)+o.kind+'，協助'+seat.field+'工作，保留原職。'})
  }
}
function suggestTour(w:OfficeWorld,t:number,h:Hooks){
  const me=self(w)
  if(!me||me.seat===null||tourBlocked(w,me,t,h)||me.handover!==undefined||w.offer||w.pendingTour||me.assignment||w.nextOffer>t||me.retire<=t+26)return
  if(w.reunion&&w.reunion.until>t&&w.reunion.who!=='配偶')return
  if(t<(w.nextTour??0)&&w.preference!=='爭取交流')return
  const first=!me.tours.length&&me.terms.length===1
  if(!first&&w.preference!=='爭取交流'&&t<w.nextOffer+24)return
  if(me.grade>=5||t-me.terms.at(-1)!.from<24)return
  const last=me.tours.at(-1)
  if(last&&t-last.until<(w.preference==='爭取交流'?3:me.tours.length>=2?7:4)*24)return
  const origin=w.seats[me.seat]
  const request=requestedOffice(w)
  const preferred=w.aim&&w.aim.until>t&&w.aim.kind!=='職位'?w.aim.place:requestedPlace(w)
  // 中央無副科帶教席，初任辦事員按地方實任副科職缺所在區域洽詢掛職。
  const localTraining=isCentral(origin.place)&&me.grade===0
  const type=!localTraining&&(preferred===undefined?me.tours.length%2===0:province[preferred]===province[origin.place])?'借調':'掛職'
  const incoming=index(w).byGrade[Math.min(me.grade+1,w.national?8:6)].filter(s=>(s.place!==origin.place||!sameAgency(s,origin))&&s.person!==null&&s.person!==w.spouse&&(!s.party||me.party)&&allowedDestination(w,s.place,t)&&!familyConflict(w,me.id,s,t+2)&&holder(w,s)&&
    (type==='借調'?province[s.place]===province[origin.place]:province[s.place]!==province[origin.place]))
  if(!incoming.length)return
  const same=incoming.filter(s=>s.field===me.field)
  const targets=incoming.filter(s=>w.aim&&w.aim.until>t?fitsAim(w,s,t):!!request&&sameOffice(request,s))
  const pool=targets.length?targets:same.length?same:incoming
  const host=pool[pick(w.seed,me.id,t,24,pool.length)]
  const reason='接收單位需要'+host.field+'方面人手，擬由'+w.people[host.person!].name+'指導。'+
    (type==='掛職'?'跨省工作一年，期滿累積異地資歷。':'支援半年，期滿返回原職。')+'不占帶教人的席位。'
  w.offer={kind:type,seat:host.id,decision:t+1,start:t+2,until:t+2+(type==='掛職'?24:12),candidates:[me.id],reason}
  h.event({kind:'考察',seat:host.id,people:[me.id],text:'接獲赴'+placeName(host.place,t)+type+'的徵詢。'})
}

function evaluateOfficials(w:OfficeWorld,t:number,h:Hooks,reserved:Set<number>){
  for(const s of w.seats){
    if(s.person===null||s.person===w.player)continue
    const p=w.people[s.person]
    // 年度新工作只歸當期實任人員。已簽舊案的回查仍按各案原始紀錄處理。
    if(w.national&&!authorizedSigner(w,p,t))continue
    const draw=(channel:number,max:number)=>pick(w.seed,p.id,t,channel+32,max)
    const yearsLeft=(p.retire-t)/24
    const pressure=h.family(p.id)
    if(pressure>=60)p.goal='返鄉安家'
    else if(yearsLeft<5&&s.grade>=2&&p.ambition>=60)p.goal='培養後進'
    else if(yearsLeft<=3||p.setbacks>=3&&p.ambition<60)p.goal='安穩任滿'
    else if(p.goal==='返鄉安家'&&s.place===p.home&&p.ambition>=60)p.goal='爭取主政'
    else if(p.ambition>=70&&p.grade>=3&&p.goal==='跨省歷練')p.goal='進入省直'
    if(p.goal==='培養後進'&&draw(5,3)===0){
      const junior=mentor(w,p,t)
      if(junior)h.event({kind:'推薦',people:[junior.id,p.id],text:p.name+'推薦'+junior.name+'參加後備培訓。'})
    }
    if(mayJoin(p,t)&&draw(2,100)<(p.ambition>=60?14:6)){p.party=true;p.partyFrom=t}
    // 年度工作由當地實職、能力與本人意願決定。整體實績隨新任務變化，不無限累積。
    const lead=s.chief||p.ambition>=60&&draw(4,100)<p.trust
    const success=draw(6,100)<(p.skill+p.trust)/2+(p.field===s.field?8:0)-(pressure>=60?15:0)
    recordResult(p,t,s.field,success,lead)
    p.merit=clamp(p.merit*.83+9+(success?lead?6:4:-4)+draw(0,9)-4)
    p.trust=clamp(p.trust*.87+8+(success?2:-3)+draw(1,7)-3)
    if(p.goal==='專業深耕'||draw(3,8)===0||p.grade>=2&&p.training<9){
      p.training=Math.min(36,p.training+2)
      if(p.skill<80||draw(7,4)===0)p.skill=clamp(p.skill+1)
    }else if(success&&p.skill<80&&draw(8,2)===0)p.skill++
    if(p.recommend&&p.recommend.at+48<t)delete p.recommend
  }
  develop(w,t,h)
  rotate(w,t,h,reserved)
}

// 同級交流必須在兩個方向都符合資格時成對交接，沒有合適人選就列入下一輪。
function rotate(w:OfficeWorld,t:number,h:Hooks,reserved:Set<number>){
  const candidates:Person[][]=index(w).byGrade.map(()=>[])
  // 一般同級輪調會重新進入兩年交接期。先為省內已知的廳級缺額保留合資格人選，
  // 必要的歷練與到期輪崗仍執行。提拔須另走考察、比較與交接。
  const needs=w.seats.filter(s=>s.grade>=5&&(s.person===null||w.people[s.person].retire<=t+48))
  for(const s of w.seats){
    if(s.person===null||s.grade===0||s.person===w.player||reserved.has(s.person)||w.resignation?.person===s.person)continue
    const p=w.people[s.person]
    const years=(t-p.terms.at(-1)!.from)/24
    if(years<2||p.retire<=t+24||p.assignment)continue
    // 提前培養接班人。只安排實際輪崗，任命前仍須逐項查驗年資及職位。
    const apprenticeship=yearAt(t)>=2015&&s.grade>=2&&s.grade<(w.national?8:6)&&!p.terms.some(term=>term.seat!==s.id&&w.seats[term.seat].grade===p.grade)
    const forced=apprenticeship||yearAt(t)>=2019&&years>=9&&s.grade>=3
    if(!forced&&p.id===w.spouse&&w.reunion&&t<w.reunion.until)continue
    if(!forced&&p.grade>=4&&needs.some(next=>next.grade===p.grade+1&&province[next.place]===province[s.place]&&
      !eligibility(w,p.id,next.id,t+12,h)))continue
    if(!forced&&pick(w.seed,p.id,t,111,100)>=(p.goal==='跨省歷練'?45:p.grade>=2?27:10))continue
    if(!forced&&(p.goal==='安穩任滿'||h.family(p.id)>=55))continue
    candidates[s.grade].push(p)
  }
  for(const row of candidates){
    for(let i=0;i<row.length;i++){
      const a=row[i]
      if(a.seat===null||a.holdUntil>t)continue
      const old=w.seats[a.seat]
      const start=pick(w.seed,a.id,t,112,row.length)
      for(let j=0;j<row.length;j++){
        const b=row[(start+j)%row.length]
        if(b.seat===null||b.holdUntil>t)continue
        const next=w.seats[b.seat]
        if(eligibility(w,b.id,old.id,t,h)||eligibility(w,a.id,next.id,t,h)||conflicts(w,a.id,b.id))continue
        if(!canTransfer(old.person,a.id,b.id)||!canTransfer(next.person,b.id,a.id))continue
        if(a.terms.at(-1)?.seat!==old.id||b.terms.at(-1)?.seat!==next.id||a.terms.at(-1)?.to!==undefined||b.terms.at(-1)?.to!==undefined)continue
        if(next.place===old.place&&(next.title===old.title||next.chief||old.chief))continue
        if(next.place!==old.place&&(h.family(a.id)>=60||h.family(b.id)>=60))continue
        if(province[next.place]!==province[old.place]&&a.goal!=='跨省歷練'&&b.goal!=='跨省歷練')continue
        for(const [p,s] of [[a,next],[b,old]] as const){
          const development=developmentTransfer(w,p,s,t)
          p.terms.at(-1)!.to=t
          p.terms.push({seat:s.id,from:t,reason:'同級交流',predecessor:p===a?b.id:a.id,...development&&{development}})
          p.seat=s.id
          p.holdUntil=t+(development?1:48)
          s.person=p.id
        }
        if(next.place!==old.place)w.totals.moved+=2
        if(province[next.place]!==province[old.place])w.totals.crossed+=2
        for(const [p,s] of [[a,next],[b,old]] as const){
          const manager=boss(w,p.id)
          if(manager)link(w,p.id,manager.id,'共事')
          h.event({kind:'任免',seat:s.id,people:[p.id],text:p.name+'同級交流，調任'+label(s,t)+'。'})
        }
        break
      }
    }
  }
}

// 當期最後一次交接完成後撤回已失效的代理。隔離壓測的集中調出也沿用這一步。
export function reconcileActing(w:OfficeWorld){
  for(const id of w.pending){
    const s=w.seats[id],o=s.opening!
    if(o.agent!==null&&!holder(w,s))o.agent=null
  }
}

// 屆期以半月計。地方各屆的具體月份是推演安排，與個人到任日、退休年月分開。
export function termCalendar(s:Seat,t:number){
  const national=isCentral(s.place),county=local(s.place),provinceLevel=provincial(s.place)
  const threshold=provinceLevel?7:county?3:5
  if(s.grade<threshold)return
  const party=!!s.party
  const offset=provinceLevel?0:s.place%3
  const early=county&&!party&&t<(1993-1979)*24
  const period=early?72:120
  const base=national?party?(1982-1979)*24+18:(1983-1979)*24+4:
    party?(1982-1979)*24+14+2*offset:early?(1981-1979)*24+2*offset:(1983-1979)*24+2*offset
  const next=base+Math.ceil((t-base)/period)*period
  const name=(national?'中央':provinceLevel?'省級':county?'縣級':'地市')+(party?'黨委換屆':national?'機關調整':'政府換屆')
  return {next,period,name}
}
function reviewPay(w:OfficeWorld,s:Seat,p:Person,h:Hooks){
  const t=w.t,y=yearAt(t)
  if(p.grade>=7||p.payStep||t-p.inGrade<24*(y>=2019?4:6)||p.merit<67||p.integrity<62||
    !mayHold(p,t)||!mayServe(p,t)||paySeniority(p,t)<t||p.sanctionEffects?.some(r=>r.corrected===undefined&&r.removal))return
  const name=y>=2019?'職級並行':y>=2015&&local(s.place)?'縣以下職級待遇':y>=1993?'非領導職務待遇':'工資級別調整'
  p.payStep={grade:p.grade+1,name,from:t}
  h.event({kind:'待遇',seat:s.id,people:[p.id],text:'年度考核通過'+name+'，按'+gradeName(p.grade+1,t)+'標準試算薪俸。原職、任期和簽批權不變。'})
}
// 1982 年決定區分退居二線與核准晚退。具體適用職務、年限及考察門檻為劇本估算。
// 只核准當前一任，不能憑同級平調再次延後。履職受限、待交接者均不受理。
export function reviewContinuation(w:OfficeWorld,s:Seat,p:Person,h:Hooks){
  const t=w.t,modern=yearAt(t)>=2006
  if(!w.national||t<75||t%12||s.person!==p.id||p.seat!==s.id||p.retire<=t||p.retire>t+24||
    !(s.grade>=7||!modern&&s.grade===6&&s.chief&&s.party))return
  const term=p.terms.at(-1)!
  if(t-term.from<24||p.retire!==retireTick(p.birth,p.sex,p.grade,true)||p.assignment||p.handover!==undefined||
    p.retirementHeld!==undefined||w.resignation?.person===p.id||p.pendingRelease||p.vital?.disability||
    p.merit<70||p.integrity<60||p.trust<60||!authorizedSigner(w,p,t)||!mayHold(p,t)||h.underInquiry?.(p.id)||
    p.terms.some(a=>a.extension&&w.seats[a.seat].grade===p.grade)||
    !p.results?.some(([at,,success,lead,,handled=at])=>success&&lead&&handled>=term.from&&at>=t-72&&at<=t))return
  const org=index(w).byPlaceGrade[regionId('central')][8].find(a=>a.party&&a.field==='組織')
  const by=org&&holder(w,org,false)
  if(!by||by===p||!authorizedSigner(w,by,t)||h.underInquiry?.(by.id)||by.handover!==undefined||
    conflicts(w,by.id,p.id)||inLawConflict(w,by.id,p.id)||businessExcluded({w},by.id,s.place,s.field))return
  const from=p.retire,until=from+(!modern&&s.grade>=7?48:24)
  term.extension={at:t,by:by.id,from,until}
  const basis='近期主持工作有成，經'+by.name+'核准本職由 '+ym(from)+' 延至 '+ym(until)+' 到齡'
  ;(term.reviews??=[]).push({at:t,result:'限期留任',basis})
  updateRetirement(w,p,until)
  h.event({kind:'換屆',seat:s.id,people:[p.id,by.id],text:label(s,t)+' '+p.name+'，'+basis+'。調任另核。'})
}
function reportDevelopment(w:OfficeWorld,p:Person,text:string){
  if(p.id===w.player&&p.seat!==null)
    w.guidance={at:w.t,seat:p.seat,from:p.terms.at(-1)!.from,text}
}
// 有實缺時先處理符合培養方向的提拔或必需的輪崗。每人同時仍只列入一案。
function priorityVacancy(w:OfficeWorld,current:number[],reserved:Set<number>,h:Hooks){
  const p=self(w),t=w.t
  if(!p||p.seat===null||reserved.has(p.id)||w.offer||w.pendingTour||!developmentRoute(w,p,t))return
  const rotation=needsRotation(w,p,t+2),grade=p.grade+Number(!rotation)
  if(offerWait(w,grade,t)||tenureDue(p,grade)>t||!roomToServe(w,p,grade,t+2))return
  let best=-1,fit=-1
  for(let i=0;i<current.length;i++){
    const s=w.seats[current[i]],o=s.opening!
    if(s.grade!==grade||o.contest||o.next>t||o.placement||rotation&&o.viaExchange||
      !allowedDestination(w,s.place,t)||eligibility(w,p.id,s.id,t+2,h))continue
    const match=Number(fitsAim(w,s,t))*8+Number(w.preference==='爭取黨務'&&s.party===true)*4+
      Number(p.field===s.field)*2+Number(province[w.seats[p.seat].place]===province[s.place])
    if(match>fit){fit=match;best=i}
  }
  if(best>0)current.unshift(...current.splice(best,1))
}
// 半年研判。只有已具備考察條件、確無可用實缺且原任可另辦二線時才進行一次協調。
// 先用副本核對替補名單，不改原席。同一職級任期最多協調一席，不預定接班人。
export function reviewDevelopment(w:OfficeWorld,h:Hooks,reserved:Set<number>){
  const t=w.t,p=self(w)
  if(t%12||!p||p.seat===null||reserved.has(p.id)||w.offer||w.pendingTour||offerWait(w,p.grade+1,t))return
  const route=developmentRoute(w,p,t)
  if(!route||h.underInquiry?.(p.id))return
  if(needsRotation(w,p,t+2)){
    reportDevelopment(w,p,'組織考慮安排交流，還缺同級歷練。'+(p.grade<5?'完成本級掛職也可採計。':'可留意不同分工的同級實缺。'))
    return
  }
  const grade=p.grade+1
  if(tenureDue(p,grade)>t||!roomToServe(w,p,grade,t+2))return
  const targets=index(w).byGrade[grade].filter(s=>allowedDestination(w,s.place,t)&&!eligibility(w,p.id,s.id,t+2,h))
  if(!targets.length)return
  if(targets.some(s=>s.opening&&!s.opening.contest&&!s.opening.placement))return
  const prior=w.guidance
  if(!prior||prior.at+12<=t)reportDevelopment(w,p,'組織正按'+route+'方向留意人選，目前尚無合適的提拔空缺，仍須等候正式徵詢。')
  const proposal=t+1,start=proposal+2
  if(t<75||grade<5||p.coordinatedSince===p.inGrade||t-p.inGrade<(w.difficulty==='暢玩'?72:96)||
    !roomToServe(w,p,grade,start)||!developmentRoute(w,p,proposal))return
  const post=index(w).byPlaceGrade[regionId('central')][8].find(a=>a.party&&a.field==='組織')
  const by=post&&holder(w,post,false)
  if(!by||by===p||!authorizedSigner(w,by,t)||by.handover!==undefined||reserved.has(by.id)||h.underInquiry?.(by.id)||
    conflicts(w,by.id,p.id)||inLawConflict(w,by.id,p.id))return
  for(const s of targets){
    if(s.person===null||s.person===w.spouse||s.person===by.id||reserved.has(s.person)||
      eligibility(w,p.id,s.id,start,h))continue
    const old=w.people[s.person],term=old.terms.at(-1)!
    if(hasCentralPost(w,old)||old.retire<=t+2||old.retire>t+12||old.retire!==retireTick(old.birth,old.sex,old.grade,true)||term.extension||
      t-term.from<48||old.assignment||old.handover!==undefined||old.pendingRelease||w.resignation?.person===old.id||
      old.retirementHeld!==undefined||!authorizedSigner(w,old,t)||!mayHold(old,t)||h.underInquiry?.(old.id)||
      conflicts(w,by.id,old.id)||inLawConflict(w,by.id,old.id)||businessExcluded({w},by.id,s.place,s.field))continue
    const trial:Seat={...s,person:null,opening:{previous:old.id,since:t,next:t+1,agent:null,expires:t+6}}
    const candidates=nominees(w,trial,proposal,h,reserved)
    if(!candidates.some(q=>q.id===p.id)||!candidates.some(q=>q.id!==p.id))continue
    const basis='半年內到齡，經'+by.name+'核准先行交接，原定 '+ym(old.retire)+' 辦理退休'
    ;(term.reviews??=[]).push({at:t,result:'退居二線',basis})
    leave(w,old)
    s.opening!.priority=trial.opening!.priority
    old.departure={at:t,reason:'卸任'}
    old.awaitingPost={source:'coord-'+s.id+'-'+t,from:t,former:s.id,grade,restored:false,rotation:true,secondLine:true}
    ;(w.reassignments??=[]).push(old.id)
    p.coordinatedSince=p.inGrade
    reportDevelopment(w,p,'組織將按'+route+'方向核對接補人選。仍須通過提名、考察和交接。')
    h.event({kind:'換屆',seat:s.id,people:[old.id,by.id],text:label(s,t)+' '+old.name+'退居二線。'+basis+'，原職次期公開考察。'})
    return
  }
}
// 屆前留下研判。屆中出缺由正常補缺程序處理。已完成交接者不再按舊職議決。
function renewOffices(w:OfficeWorld,h:Hooks,reserved:Set<number>){
  const t=w.t
  if(t<0||t%2!==0)return
  const plans=w.renewals??={}
  for(const s of w.seats){
    if(s.person===null)continue
    const p=w.people[s.person]
    if(t%24===0&&t>0)reviewPay(w,s,p,h)
    if(s.grade>=6&&t%12===0&&p.retire<=t+24&&!reserved.has(p.id))reviewContinuation(w,s,p,h)
    const cycle=termCalendar(s,t)
    if(!cycle||cycle.next!==t&&cycle.next!==t+12)continue
    const term=p.terms.at(-1)!
    if(term.from>=t||p.retire<=t||p.handover!==undefined)continue
    const reorganize=t-term.from>=2*cycle.period
    if(cycle.next>t){
      const result=p.retire<=cycle.next?'屆前到齡，按期交接':reorganize?'久任，列入交流考察':'核實任內工作及班子意見'
      plans[p.id]={seat:s.id,at:t,next:cycle.next,result,rotation:reorganize}
      h.event({kind:'換屆',seat:s.id,people:[p.id],text:cycle.name+'進入半年考察期。'+result+'。'})
      continue
    }
    const review=plans[p.id]
    const prepared=review?.seat===s.id&&review.next===t&&review.at>=term.from
    const current=mayServe(p,t)&&(!s.party||mayVote(p,t))
    const support=h.support?.(p.id,s.id)??0
    const confidence=p.merit+p.trust+p.integrity+support*3
    const reviewMove=prepared&&(reorganize||confidence<142)
    const retiring=p.retire<=t+12
    // 交職後不能臆造安置缺。一般調整先取得可用的同級工作崗，領導職另走實缺考察。
    const alternative=reviewMove&&!retiring&&p.retire>t+13&&index(w).byPlaceGrade[s.place][s.grade].find(x=>
      x.person===null&&x.opening&&x.opening.since<t&&!x.opening.contest&&!x.opening.placement&&!x.chief&&!x.committee&&sameAgency(x,s)&&
      !eligibility(w,p.id,x.id,t+1,h))
    const frozen=reserved.has(p.id)||!!p.assignment||!!h.underInquiry?.(p.id)
    const outgoing=!frozen&&t-term.from>=24&&(retiring||current&&!!alternative)
    const secondLine=outgoing&&retiring&&current&&t>=75&&s.grade>=5&&!hasCentralPost(w,p)
    const result=secondLine?'卸任，退居二線':outgoing?'卸任':!current?'暫停履職，待複核':reviewMove?'暫續任，候調':prepared?'留任':'屆中到任，續任'
    const basis=!current?'履職資格複核受限':retiring?'半年內到齡':reorganize?'連任及交流審議':
      confidence<142?'任內考察與班子評議未獲支持':'本屆考察與班子評議'
    ;(term.reviews??=[]).push({at:t,result,basis})
    plans[p.id]={seat:s.id,at:t,next:termCalendar(s,t+1)!.next,result,rotation:reviewMove&&!outgoing}
    // 屆期已有本日決定，年度輪調不得同日覆寫留任或候調結論。
    reserved.add(p.id)
    if(outgoing){
      if(alternative)alternative.opening!.placement={person:p.id,until:t+1}
      leave(w,p)
      if(hasCentralPost(w,p)){
        p.centralService={from:t,former:s.id}
        h.event({kind:'換屆',seat:s.id,people:[p.id],text:cycle.name+'，原職已交接，中央實職繼續履行。'})
        continue
      }
      p.departure={at:t,reason:'卸任'}
      p.awaitingPost={source:'term-'+p.id+'-'+t,from:t,former:s.id,grade:p.grade,restored:false,rotation:true,...secondLine&&{secondLine}}
      const pending=w.reassignments??=[]
      if(!pending.includes(p.id))pending.push(p.id)
      if(p.id===w.player){delete w.aim;delete w.pendingTour}
    }
    h.event({kind:'換屆',seat:s.id,people:[p.id],text:cycle.name+'，'+basis+'。'+result+
      (outgoing?alternative?'，原職交接。下半月複核'+label(alternative,t)+'的同級安置。':'，原職交接，按到齡日辦退休。':'，現職權限仍依本任分工。')})
  }
}

export function staffStep(w:OfficeWorld,t:number,h:Hooks){
  if(t!==w.t+1)throw Error('人事日程必須按半月依序結算')
  if(w.offer)throw Error('須先答覆徵詢')
  w.t=t
  settleCentralPosts(w,h)
  retire(w,t,h)
  const exit=w.resignation
  if(exit&&exit.at===t){
    const q=w.people[exit.person]
    if(q.seat!==null){
      const old=leave(w,q)
      q.resigned=t
      q.departure={at:t,reason:'辭職'}
      w.totals.resigned=(w.totals.resigned??0)+1
      w.departures[q.retire]=(w.departures[q.retire]??[]).filter(id=>id!==q.id)
      h.event({kind:'辭職',seat:old.id,people:[q.id],text:label(old,t)+' '+q.name+'辭職，完成交接，原職待補。'})
    }
    // 預定遷居與薪資交接由同一期月結前的家庭同步完成。
  }
  tours(w,t,h)
  if(w.national)h.reviewDuties?.()
  // 新設機關只有編制。逐席經提名、任用及交接補實，沒有追溯任期。
  if(w.national){
    const added=newRegionalPosts(w,t,w.protectedCities)
    for(const s of added){
      if(s.id!==w.seats.length||s.person!==null)throw Error('新增編制與在任名冊不符')
      s.opening={since:t,next:t+1,agent:null,expires:t+6}
      w.seats.push(s)
      w.pending.push(s.id)
    }
    if(added.length){
      const areas=[...new Set(added.map(s=>placeName(s.place,t)))]
      h.event({kind:'改組',people:[],text:areas.join('、')+'新設 '+added.length+' 席，待按職權任用。'})
    }
  }
  for(const reform of regionalReforms(t,w.national))h.event({kind:'改組',people:[],text:reform.old+'改設'+reform.city+'，所屬縣與舊任職紀錄保留。'})
  const occupied=new Set<number>(),agents=new Set<number>()
  const cache=w.national?new Map<number,number[]>():undefined
  const current=w.pending
  w.pending=[]
  // 先處理已核定的交接，後處理新提名。新出缺排下期，避免同一天連續升任。
  for(const id of current){
    const o=w.seats[id].opening!,c=o.contest
    if(o.agent!==null)agents.add(o.agent)
    if(c)for(const a of c.candidates)occupied.add(a.id)
  }
  if(w.national)priorityVacancy(w,current,occupied,h)
  for(const id of current){
    const s=w.seats[id]
    fill(w,s,h,occupied,agents,cache)
    if(s.opening)w.pending.push(id)
  }
  if(w.national){
    renewOffices(w,h,occupied)
    const a=w.aim
    if(a&&(a.until<=t||a.seat!==undefined&&w.seats[a.seat]?.opening?.since!==a.since)){
      delete w.aim
      h.event({kind:'任用意願',people:w.player===null?[]:[w.player],text:a.until<=t?'任用意願已屆期，另有去向可重新登記。':'原缺已結案，登記一併結束。'})
    }
  }
  councilStep(w,h,occupied)
  congressStep(w,h)
  if(t%24===0)evaluateOfficials(w,t,h,occupied)
  if(w.national&&w.player!==null)reviewDevelopment(w,h,occupied)
  reconcileActing(w)
  if(t%6===0){
    w.supply=gradeForecast(w,t,h.family)
    const shortages:Record<string,number>={}
    for(const g of w.supply.gaps){
      const key=g.place+'-'+g.grade
      shortages[key]=(w.shortage[key]??0)+1
      if(shortages[key]===4)w.totals.gaps++
    }
    w.shortage=shortages
  }
  suggestTour(w,t,h)
}

export function officeStats(w:OfficeWorld,t:number){
  const count=w.seats.length-w.pending.length-w.seats.filter(s=>s.closedAt!==undefined).length
  const open=w.pending.map(i=>w.seats[i]).filter(s=>s.grade>0)
  const stats=w.totals,p=self(w)
  const required=p&&p.grade<(w.national?8:6)?trainingNeed(p,t,p.grade+1):0
  return [
    ...(p&&required?[{label:'下一級培訓（試點）',value:p.training+' / '+required+' 個月'}]:[]),
    {label:'在職人數',value:count.toLocaleString('zh-TW')+' 人'},
    {label:'領導空缺',value:open.length+' 席，'+open.filter(s=>holder(w,s)).length+' 席限期代理'},
    {label:'一年接班估計',value:w.supply.matched+' / '+w.supply.demand+' 席可接續'},
    ...(stats.resigned?[{label:'已辦理辭職交接',value:stats.resigned+' 人'}]:[]),
    ...open.filter(s=>t-s.opening!.since>=24).map(s=>({
      label:'久懸未補',value:label(s,t)+'，已空缺 '+Math.floor((t-s.opening!.since)/2)+' 個月，'+
        (s.opening!.contest?'考察交接中':'尚無可到任人選，等待再議')
    })),
    {label:'跨省調動（報到後）',value:(stats.crossed-(w.joinedCounts?.crossed??0))+' 人次'},
    {label:'退休／新進（報到後）',value:(stats.retired-(w.joinedCounts?.retired??0))+' ／ '+(stats.hired-(w.joinedCounts?.hired??w.seats.length))+' 人'},
    {label:'退休／新進（含 1974 年起前史）',value:stats.retired+' ／ '+(stats.hired-w.seats.length+(w.player===null?0:1))+' 人'}
  ]
}
