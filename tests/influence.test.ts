import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {answerMeeting,appointmentBoard,ballot,conflictsInContest,hasMeeting,meetingDecision,meetingPlace,openMeeting} from '../packages/career/council.ts'
import type {Deal} from '../packages/career/deals.ts'
import {known,officer,record,tenure} from '../packages/career/events.ts'
import {contractor,transfer} from '../packages/career/finance.ts'
import {start,step} from '../packages/career/game.ts'
import {authority,influenceSupport,intervene,isRecused,recuseNomination,recuseWork,resolveRequests,targets,type RequestTarget} from '../packages/career/influence.ts'
import {answerWork,regionView,workAction,workDecision,workStep} from '../packages/career/leadership.ts'
import type {Game} from '../packages/career/life.ts'
import {holder,index,leave,regionId,staffStep} from '../packages/career/officials.ts'
import {nominees} from '../packages/career/officials/appointments.ts'
import {adjudicate,shortlist} from '../packages/career/officials/review.ts'
import {hooks,me,meet,newSociety,town,type Society} from '../packages/career/society.ts'
import {advanceWorks,canDirect,handover,localTeam,operatives} from '../packages/career/works.ts'

const play=(scenario:'takeover'|'finance')=>start({...defaults,scenario,year:1991,seed:323})
const copy=(g:Game):Game=>JSON.parse(JSON.stringify(g))
const job=(g:Game)=>g.works.find(v=>v.player?.follow)!
const workTarget=(g:Game)=>targets(g,me(g).id).find(t=>t.work===job(g).id)!
// 準備同一筆已付約定，直接檢查實際公務程序，不依賴議價時的隨機回覆。
function agreement(g:Society,target:RequestTarget){
  const p=me(g),t=g.w.t,benefit=officer(p.id),partner=contractor(g,target.place).id
  const id='influence-'+g.deals.rows.length,agreed=id+'/agreed',paid=id+'/paid'
  record(g,{id:agreed,actors:[benefit,partner],at:t,kind:'約定',text:target.label},[benefit,partner])
  transfer(g,{id:paid,from:partner,to:benefit,benefit,cents:100,kind:'利益款項',text:'款項已付。',links:[agreed]})
  const d:Deal={id,actor:p.id,at:t,until:t+48,office:tenure(g.w,p),partner,benefit,target,
    started:'對方接洽',form:'現金',cents:100,demand:'先付款',stage:'已約定',agreed,paid,
    links:[agreed,paid],revision:1,talks:1,next:t+1}
  g.deals.active.push(g.deals.rows.length)
  g.deals.rows.push(d)
  return d
}
function settleWork(g:Game,quality:number){
  const v=job(g)
  // 只控制最後一期施工狀況，交接、現場檢查、地方代價與完工紀錄沿用正式結算。
  g.w.t+=6
  v.end=g.w.t;v.progress=100;v.fault=false;v.quality=quality;v.response='協調'
  advanceWorks(g)
  resolveRequests(g)
}

test('同一工程分開付款、經手、簽辦與驗收。放寬不消除實測造成的地方損失，也不能讓重大缺口過關',()=>{
  const base=play('takeover'),original=agreement(base,workTarget(base))
  expect(authority(base,original).direct).toBe(true)
  expect(job(base).concession).toBeUndefined()
  const records=JSON.stringify([base.book,base.deals])
  targets(base,me(base).id);authority(base,original);resolveRequests(base)
  expect(JSON.stringify([base.book,base.deals])).toBe(records)
  const control=copy(base)
  settleWork(control,0)
  const quality=100-job(control).quality-job(control).progress
  const normal=copy(base)
  settleWork(normal,quality)
  expect(job(normal).pass).toBe(false)
  expect(normal.deals.rows.at(-1)!.intervention).toBeUndefined()
  for(const level of [quality,-100]){
    const g=copy(base),d=g.deals.rows.at(-1)!,v=job(g)
    intervene(g,d,true)
    expect(g.book.facts[d.intervention!].links).toContain(d.paid)
    expect(g.book.facts[d.disposition!].links).toContain(d.intervention)
    expect(g.book.facts[d.disposition!].office).toEqual(d.office)
    expect(d.outcome).toBeUndefined()
    expect(()=>intervene(g,d,true)).toThrow()
    settleWork(g,level)
    expect(v.pass).toBe(level===quality)
    expect(d.success).toBe(v.pass)
    expect(v.concession).toMatchObject({effective:true,met:false})
    expect(g.locals[v.place]).toEqual(normal.locals[v.place])
    expect(g.book.facts[d.outcome!].links).toEqual(expect.arrayContaining([d.intervention,d.paid,d.disposition]))
    const saved=JSON.stringify([g.book,g.deals])
    resolveRequests(g)
    expect(JSON.stringify([g.book,g.deals])).toBe(saved)
  }
},90000)

test('原案迴避立即移交，不能用舊來文、查核、指派、親辦或第二筆請託越權',()=>{
  const g=play('takeover'),p=me(g),v=job(g)
  step(g,{type:'choose',id:'ack'})
  workAction(g,{type:'works',id:v.id,mode:'direct'},false)
  g.w.t++
  workStep(g,town(g))
  const entry=g.agenda[0]
  expect(entry.kind).toBe('中期查驗')
  const target=workTarget(g),d=agreement(g,target)
  const owner=officer(p.id)
  record(g,{id:'recuse',at:g.w.t,kind:'迴避',actors:[owner],text:'申報迴避。'},[owner])
  recuseWork(g,p.id,v.id,'recuse')
  expect(isRecused(g,p.id,v.id)).toBe(true)
  expect(v.manager).not.toBe(p.id)
  expect(v.player?.direct).toBe(false)
  handover(g,v)
  expect(v.manager).not.toBe(p.id)
  expect(canDirect(g,v,p)).toBe(false)
  const card=regionView(g).cards.find(c=>c.id===v.id)!
  expect(card.commands).toEqual([])
  expect(card.facts.at(-1)?.value).toContain('迴避')
  expect(workDecision(g,entry).options.filter(o=>!o.disabled).map(o=>o.id)).toEqual(['return-file'])
  expect(targets(g,p.id).some(t=>t.work===v.id)).toBe(false)
  const before=JSON.stringify([v,g.book,g.visits,g.energy,g.locals])
  for(const mode of ['direct','assign','inspect','refer','appeal'] as const)
    expect(()=>workAction(g,{type:'works',id:v.id,mode},false)).toThrow()
  expect(()=>answerWork(g,'rectify-'+v.id)).toThrow()
  expect(()=>intervene(g,d,true)).toThrow()
  expect(()=>intervene(g,d,false)).toThrow()
  expect(JSON.stringify([v,g.book,g.visits,g.energy,g.locals])).toBe(before)
  expect(answerWork(g,'return-file')).toBe(true)
  const delegate=g.w.people[v.executor]
  record(g,{id:'other',at:g.w.t,kind:'迴避',actors:[officer(delegate.id)],text:'承辦人迴避。'})
  recuseWork(g,delegate.id,v.id,'other')
  expect(v.executor).not.toBe(delegate.id)
  expect(operatives(g,v,g.w.people[v.manager])).not.toContain(delegate)
})

test('同一職位另起任期不能沿用舊簽辦。介入直接連回約定和付款，不夾帶他人單方反映',()=>{
  const g=play('takeover'),p=me(g),v=job(g),d=agreement(g,workTarget(g))
  record(g,{id:'private',kind:'正式反映',text:'對方另向機關反映。',at:g.w.t,actors:[d.partner]},[d.partner])
  d.links.push('private')
  intervene(g,d,true)
  expect(g.book.facts[d.intervention!].links).toEqual([d.agreed,d.paid])
  expect(known(g,officer(p.id),'private')).toEqual([])
  const old=p.terms.at(-1)!
  g.w.t++;old.to=g.w.t
  p.terms.push({seat:old.seat,from:g.w.t,reason:'新任期'})
  expect(canDirect(g,v,p)).toBe(true)
  settleWork(g,100)
  expect(v.pass).toBe(true)
  expect(v.concession?.effective).toBe(false)
  expect(d.success).toBe(false)
  expect(g.book.facts[d.disposition!].office?.from).toBe(old.from)
})

test('調任失去原地職權，關說須有實際往來，受託者可以婉拒，不能重抽或向他人洩露付款',()=>{
  const g=play('takeover'),p=me(g),v=job(g),d=agreement(g,workTarget(g))
  const dest=(v.place+1)%18
  p.assignment={place:dest,seat:index(g.w).byPlace[dest][0].id,from:g.w.t,until:g.w.t+24,kind:'掛職'}
  const other=localTeam(g,v.place).find(b=>canDirect(g,v,b)&&b.id!==g.w.spouse)!
  p.links=[];g.circle=[];delete g.network
  expect(authority(g,d)).toMatchObject({direct:false,lobby:false})
  expect(()=>intervene(g,d,true)).toThrow()
  meet(g,other.id,'曾經協辦',6)
  expect(authority(g,d)).toMatchObject({direct:false,lobby:true})
  g.circle[0].last=g.w.t-49
  expect(()=>intervene(g,d,false)).toThrow()
  g.circle[0].last=g.w.t
  for(const accepts of [true,false]){
    const branch=copy(g),b=branch.w.people[other.id],deal=branch.deals.rows.at(-1)!
    b.integrity=accepts?0:100;b.ambition=accepts?100:0
    intervene(branch,deal,false)
    expect(branch.book.facts[deal.intervention!].kind).toBe('關說')
    expect(branch.book.facts[deal.disposition!].office).toEqual(tenure(branch.w,b))
    expect(deal.signedBy).toBe(accepts?b.id:undefined)
    expect(known(branch,officer(b.id),deal.paid!)).toEqual([])
    expect(()=>intervene(branch,deal,false)).toThrow()
    settleWork(branch,100)
    expect(job(branch).pass).toBe(true)
    expect(deal.success).toBe(accepts)
  }
})

test('公用設備由現任部門簽辦，下一期核對地方財力與原任期，重播不重複占用財力',()=>{
  const base=play('takeover'),place=town(base),p=me(base)
  const target=targets(base,p.id).find(r=>r.kind==='資源分配'&&r.place===place&&r.field===base.w.seats[p.seat!].field)!
  const d=agreement(base,target)
  expect(authority(base,d).direct).toBe(true)
  const expired=copy(base)
  expired.deals.rows.at(-1)!.until=expired.w.t
  expect(()=>intervene(expired,expired.deals.rows.at(-1)!,true)).toThrow()
  intervene(base,d,true)
  resolveRequests(base)
  expect(d.outcome).toBeUndefined()
  for(const path of ['核准','財力不足','離任']){
    const g=copy(base),q=g.locals[place],deal=g.deals.rows.at(-1)!
    q.work=q.service=40;q.budget=path==='財力不足'?3:7
    const before={...q}
    if(path==='離任')leave(g.w,me(g))
    g.w.t++
    resolveRequests(g);resolveRequests(g)
    expect(deal.success).toBe(path==='核准')
    expect(q).toEqual(path==='核准'?{...before,budget:3,work:42,service:38}:before)
    if(deal.success)expect(g.book.facts[deal.outcome!].text).toContain('地方財力 7 → 3 點、就業 40 → 42 點、公共服務 40 → 38 點')
  }
})

let national:Society|undefined
const openNational=()=>structuredClone(national??=newSociety(25,undefined,true))
test('中央無地方設備可調。保留舊款及簽辦原件，跨地過問另查實際簽辦人與地方財力',()=>{
  const g=openNational(),{w}=g,central=regionId('central'),areas=index(w).byPlace
  const seat=areas[central].find(a=>a.agency==='planning'&&!a.party&&a.grade>=4&&holder(w,a,false))!
  w.player=seat.person
  const p=me(g),who=officer(p.id),before={...g.locals[central]}
  expect(targets(g,p.id).some(r=>r.kind==='資源分配'&&r.place===central)).toBe(false)
  const old=agreement(g,{kind:'資源分配',place:central,field:seat.field,label:'中央設備舊件'})
  expect(authority(g,old)).toMatchObject({direct:false,lobby:false})
  expect(()=>intervene(g,old,true)).toThrow()
  // 受控舊件已付且簽過，以當期真實任職核對，不能回頭刪除收款或責任。
  old.signedBy=p.id
  old.intervention=old.id+'/intervention'
  old.disposition=old.id+'/disposition'
  for(const [id,kind] of [[old.intervention,'職權干預'],[old.disposition,'簽辦']]){
    record(g,{id,kind,text:old.target.label,actors:[who],subject:p.id,office:tenure(w,p),
      at:w.t,deal:old.id,links:[old.links.at(-1)!]},[who])
    old.links.push(id)
  }
  const local=areas[0].find(a=>!a.party&&a.grade>=2&&a.field!=='財政'&&holder(w,a,false))!
  const peer=w.people[local.person!]
  peer.integrity=0;peer.ambition=100
  meet(g,peer.id,'曾在地方共事',6)
  const target=targets(g,p.id).find(r=>r.kind==='資源分配'&&r.place===local.place&&r.field===local.field)!
  const d=agreement(g,target),budget=g.locals[local.place].budget
  expect(authority(g,d)).toMatchObject({direct:false,lobbyId:peer.id})
  intervene(g,d,false)
  expect(d.signedBy).toBe(peer.id)
  w.t++
  resolveRequests(g);resolveRequests(g)
  expect(old.success).toBe(false)
  expect(g.locals[central]).toEqual(before)
  expect(g.book.facts[old.outcome!].links).toEqual(expect.arrayContaining([old.paid,old.intervention,old.disposition]))
  expect(known(g,who,old.paid!)).not.toHaveLength(0)
  expect(d.success).toBe(true)
  expect(g.locals[local.place].budget).toBe(budget-4)
  w.player=peer.id
  w.businessPlans=[{source:'移交財政',seat:local.id,start:peer.terms.at(-1)!.from,tour:false,mode:'調整分工',
    duties:[{firm:'firm:test',places:[local.place],fields:['財政']}]}]
  expect(targets(g,peer.id)).not.toContainEqual(target)
},90000)

test('縣職交地市會商，上級已移交相關業務或改派監督分工不得沿用舊背書',()=>{
  const g=openNational(),{w}=g,h=hooks(g,()=>{})
  const seat=index(w).byPlace[0].find(a=>a.grade===3&&holder(w,a,false))!
  w.t++
  leave(w,w.people[seat.person!])
  const c=seat.opening!.contest=shortlist(w,seat,nominees(w,seat,w.t,h,new Set()),h)
  const p=appointmentBoard(w,seat).find(o=>!conflictsInContest(w,c,o.id))!
  w.player=p.id
  const target=targets(g,p.id).find(r=>r.seat===seat.id)!
  expect(meetingPlace(seat)).not.toBe(seat.place)
  const d=agreement(g,target)
  intervene(g,d,true)
  const support=()=>influenceSupport(g,target.person!,seat.id)
  expect(support()).toBe(1)
  p.supervision={at:w.t,title:'紀檢分工'}
  expect(support()).toBe(0)
  delete p.supervision
  expect(support()).toBe(1)
  w.businessPlans=[{source:'申報迴避',seat:p.seat!,start:p.terms.at(-1)!.from,tour:false,mode:'申報迴避',
    duties:[{firm:'firm:test',places:[meetingPlace(seat)],fields:[seat.field]}]}]
  expect(support()).toBe(0)
  expect(targets(g,p.id).some(r=>r.seat===seat.id)).toBe(false)
  expect(authority(g,d)).toMatchObject({direct:false,lobby:false})
  expect(g.book.facts[d.disposition!].office).toEqual(tenure(w,p))
},90000)

test('實際財政接班名冊只採本次有效背書，不改原始評分，表決獲選後仍可能交接失敗',()=>{
  const g=play('finance'),{w}=g,p=me(g)
  const seat=w.pending.map(id=>w.seats[id]).find(a=>a.opening?.contest?.consult)!
  const c=seat.opening!.contest!,nominee=c.candidates[0].id
  const rows=targets(g,p.id).filter(t=>t.seat===seat.id)
  expect(rows.map(t=>t.person)).toEqual(c.candidates.map(x=>x.id))
  const r=rows.find(t=>t.person===nominee)!,d=agreement(g,r)
  const original=JSON.stringify(c.candidates)
  const changed=copy(g)
  changed.w.seats[seat.id].opening!.contest!.since++
  expect(()=>intervene(changed,changed.deals.rows.at(-1)!,true)).toThrow()
  const h=hooks(g,()=>{}),support=h.support!(nominee,seat.id)
  intervene(g,d,true)
  expect(influenceSupport(g,nominee,seat.id)).toBe(1)
  expect(h.support!(nominee,seat.id)).toBe(support+1)
  expect(JSON.stringify(c.candidates)).toBe(original)
  const departed=copy(g)
  leave(departed.w,me(departed))
  expect(influenceSupport(departed,nominee,seat.id)).toBe(0)
  const conflict=copy(g)
  conflict.w.spouse=c.candidates[1].id
  expect(influenceSupport(conflict,nominee,seat.id)).toBe(0)
  for(const cmd of ['name-'+nominee,'verify','vote-'+nominee])answerMeeting(w,'meeting-'+cmd,h,g.visits)
  staffStep(w,c.decision,h)
  resolveRequests(g)
  expect(c.winner).toBe(nominee)
  expect(seat.person).toBeNull()
  expect(d.outcome).toBeUndefined()
  for(const permitted of [true,false]){
    const branch=copy(g),person=branch.w.people[nominee]
    if(!permitted)person.discipline=c.start+1
    staffStep(branch.w,c.start,hooks(branch,()=>{}))
    resolveRequests(branch)
    expect(holder(branch.w,branch.w.seats[seat.id],false)?.id).toBe(permitted?nominee:undefined)
    expect(branch.deals.rows.at(-1)!.success).toBe(permitted)
    if(permitted)expect(person.terms.at(-1)).toMatchObject({seat:seat.id,assessed:c.since,decided:c.decision})
  }
})

test('同一輪人事申報迴避後不能主持、提名、推薦、關說或投票，錯輪申報不會阻擋再議',()=>{
  const g=play('finance'),{w}=g,p=me(g),h=hooks(g,()=>{})
  const seat=w.pending.map(id=>w.seats[id]).find(a=>a.opening?.contest?.consult)!
  const c=seat.opening!.contest!,first=c.candidates[0]
  const target=targets(g,p.id).find(r=>r.seat===seat.id&&r.person===first.id)!
  const d=agreement(g,target)
  expect(first.sponsor).toBe(p.id)
  expect(hasMeeting(w)).toBe(true)
  recuseNomination(w,p.id,seat.id,c.since-1)
  expect(hasMeeting(w)).toBe(true)
  answerMeeting(w,'meeting-name-'+first.id,h,g.visits)
  recuseNomination(w,p.id,seat.id,c.since)
  recuseNomination(w,p.id,seat.id,c.since)
  expect(c.recusals).toEqual([p.id])
  expect(related()).toBe(false)
  expect(hasMeeting(w)).toBe(false)
  expect(meetingDecision(w,0,h)).toBeNull()
  expect(()=>answerMeeting(w,'meeting-press',h,g.visits)).toThrow()
  expect(authority(g,d)).toMatchObject({direct:false,lobby:false})
  expect(()=>intervene(g,d,true)).toThrow()
  expect(()=>intervene(g,d,false)).toThrow()
  const nominations:number[]=[],voters:number[]=[]
  h.political=(by,_to,kind)=>{if(kind==='提名')nominations.push(by)}
  h.speaker=by=>{voters.push(by);return 0}
  w.t=c.decision
  const pool=adjudicate(w,seat,c,h)
  expect(first.sponsor).toBeNull()
  expect(w.people[first.id].recommend?.by).toBe(p.id)
  ballot(w,seat,c,pool,h)
  expect(voters.length).toBeGreaterThan(0)
  expect(voters).not.toContain(p.id)
  expect(nominations).not.toContain(p.id)
  const next=seat.opening!.contest=shortlist(w,seat,pool,h)
  recuseNomination(w,p.id,seat.id,c.since)
  openMeeting(w,seat,next,h,true)
  expect(hasMeeting(w)).toBe(true)
  expect(related()).toBe(true)
  function related(){return targets(g,p.id).some(t=>t.seat===seat.id)}
})
