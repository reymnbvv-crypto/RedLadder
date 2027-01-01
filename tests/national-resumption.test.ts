import {expect,test} from 'vitest'
import {newCases} from '../packages/career/cases.ts'
import {newBook} from '../packages/career/events.ts'
import type {Finding} from '../packages/career/evidence.ts'
import {holder,leave,regionId,type OfficeWorld,type Seat} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {mayHold,mayLead,mayServe,mayVote} from '../packages/career/officials/model.ts'
import {familyConflict,province} from '../packages/career/officials/regions.ts'
import {correct,impose,resumeOffice,sanctions,sanctionTick} from '../packages/career/sanctions.ts'
import type {Society} from '../packages/career/society.ts'
import {checkPost,checkRelease} from '../tools/career/tenure-audit.ts'

function office(w:OfficeWorld,place:string,grade:number,field='綜合',party=false){
  return w.seats.find(a=>a.place===regionId(place)&&a.grade===grade&&a.field===field&&!!a.party===party)!
}

// 使用同一批實任名冊，僅按各案安排原件和交還職缺。撤職、降級、限制和列隊均走正式程序。
function setup(place:string,field:string,grade=2,national=true,t=1078){
  const w=initialize(17,t,undefined,national)
  const s={w,book:newBook(),cases:newCases()} as Society
  const old=office(w,place,grade,field),p=holder(w,old,false)!
  w.player=p.id
  const totals=structuredClone(w.totals)
  function finding(source:string,conductAt:number):Finding{
    return {subject:p.id,group:source,conductAt,liability:'失職',issue:'失職',grave:true,
      reasons:['已核實本人責任。'],facts:[source],pieces:[source+'證據'],sources:[source+'原件'],
      proceeds:0,loss:0,returned:0,references:[],disputed:[],excluded:[],benefits:[]}
  }
  function remove(source:string,conductAt:number,organization=false){
    const set=sanctions(s,p.id,[finding(source,conductAt)],source,{lines:organization?['政務','組織']:['政務']})
    expect(set).toMatchObject({administration:'撤職',gradeLoss:1,removal:true,dismissal:false})
    return impose(s,set)
  }
  function open(seat:Seat){
    const actor=holder(w,seat,false)!
    leave(w,actor)
    actor.departure={at:w.t,reason:'卸任'}
    return seat
  }
  function assigned(slot:Seat,moved:number,crossed:number){
    const {previous,since}=slot.opening!
    const prior=structuredClone(p.terms)
    sanctionTick(s)
    expect(holder(w,slot,false)).toBe(p)
    expect(checkPost(w,slot)).toBeUndefined()
    expect(p.terms).toEqual([...prior,{seat:slot.id,from:w.t,reason:'卸任後另行安排',predecessor:previous}])
    expect(p).toMatchObject({grade:slot.grade,seat:slot.id,inGrade:t,holdUntil:w.t+24})
    expect([p.awaitingPost,p.departure,slot.opening]).toEqual([undefined,undefined,undefined])
    expect(w.pending).not.toContain(slot.id)
    expect(w.pending).toContain(old.id)
    expect(old.person).toBeNull()
    expect(w.reassignments).toEqual([])
    expect(w.departures[p.retire].filter(id=>id===p.id)).toHaveLength(1)
    expect(w.totals).toEqual({...totals,moved:totals.moved+moved,crossed:totals.crossed+crossed,
      vacancies:[...totals.vacancies,w.t-since]})
  }
  return {t,w,s,p,old,finding,remove,open,assigned}
}

test('省直正科先後兩案撤職降至科員，原省有編制就等省內實缺，不改投原籍省',()=>{
  const {t,w,s,p,old,remove,open,assigned}=setup('ah','工業')
  remove('甲案',t-2)
  expect(p.grade).toBe(1)
  remove('乙案',t-1)
  expect(p.terms.at(-1)).toMatchObject({seat:old.id,to:t})
  expect(p.awaitingPost).toMatchObject({grade:0,former:old.id,source:'乙案'})
  expect(w.reassignments).toEqual([p.id])
  expect(province[p.home]).toBe(regionId('gd'))
  w.t++
  const home=open(office(w,'gd-guangning',0)),higher=open(office(w,'ah-funan',1))
  const local=office(w,'ah-funan',0),incumbent=holder(w,local,false)!
  expect(resumeOffice(s,p.id,home.id)).toBe(false)
  sanctionTick(s)
  expect(p.seat).toBeNull()
  expect(holder(w,local,false)).toBe(incumbent)
  w.t++
  assigned(open(local),1,0)
  expect([home.person,higher.person]).toEqual([null,null])
  expect(mayHold(p,w.t,1)).toBe(false)
})

test('寧德市正科撤職降副科，領導職限制屆滿才可接省內普通工作，仍不得升回正科',()=>{
  const {t,w,s,p,remove,open,assigned}=setup('nd','水利')
  remove('撤職並免職',t-1,true)
  w.t++
  const slot=open(office(w,'fj-gutian',1))
  w.t=t+23
  expect(mayLead(p,w.t)).toBe(false)
  sanctionTick(s)
  expect([p.seat,slot.person]).toEqual([null,null])
  expect(w.reassignments).toEqual([p.id])
  w.t++
  expect(mayLead(p,w.t)).toBe(true)
  expect(mayHold(p,w.t,2)).toBe(false)
  assigned(slot,1,0)
})

test('擴查仍核對家庭迴避、黨員資格、預留和考察中的實缺',()=>{
  const {t,w,s,p,remove,open,assigned}=setup('nd','水利')
  remove('撤職',t-1)
  w.t++
  w.spouse=office(w,'fj-gutian',2,'財政').person!
  const conflict=open(office(w,'fj-gutian',1,'財政')),party=open(office(w,'fj-xiapu',1,'組織',true))
  const reserved=open(office(w,'fj-xiapu',1)),review=open(office(w,'fj-xiapu',1,'財政'))
  reserved.opening!.placement={person:w.spouse,until:w.t+2}
  review.opening!.contest={since:w.t,decision:w.t+1,start:w.t+2,candidates:[],procedure:'組織考察',priority:'對口實績'}
  expect(familyConflict(w,p.id,conflict,w.t)).toBe(true)
  expect(p.party).toBe(false)
  const unavailable=[conflict,party,reserved,review],before=structuredClone(unavailable)
  for(const a of unavailable)expect(resumeOffice(s,p.id,a.id)).toBe(false)
  sanctionTick(s)
  expect(p.seat).toBeNull()
  assigned(open(office(w,'fj-gutian',1,'水利')),1,0)
  expect(unavailable).toEqual(before)
})

test('原地仍設副科但滿員，鄰縣有缺也不能跨地接任',()=>{
  const {t,w,s,p,remove,open,assigned}=setup('ah-funan','水利')
  remove('撤職',t-1)
  w.t++
  const other=open(office(w,'ah-fengyang',1))
  expect(resumeOffice(s,p.id,other.id)).toBe(false)
  sanctionTick(s)
  expect(p.seat).toBeNull()
  assigned(open(office(w,'ah-funan',1)),0,0)
  expect(other.person).toBeNull()
})

test('中央沒有正科席，只能回原籍所在省的普通工作實缺',()=>{
  const {t,w,s,p,remove,open,assigned}=setup('central','財政',3)
  remove('撤職',t-1)
  expect(province[p.home]).toBe(regionId('fj'))
  w.t++
  const other=open(office(w,'ah-funan',2))
  expect(resumeOffice(s,p.id,other.id)).toBe(false)
  sanctionTick(s)
  expect(p.seat).toBeNull()
  assigned(open(office(w,'fj-xiapu',2)),1,1)
  expect(other.person).toBeNull()
})

test('原地撤銷該級編制後，省內班子和主官席仍不作為普通安置崗',()=>{
  for(const grade of [3,4]){
    const {t,w,s,p,old,remove,open,assigned}=setup('nd',grade===3?'水利':'綜合',grade+1)
    remove('撤職',t-1)
    w.t++
    for(const a of w.seats.filter(a=>a.place===old.place&&a.grade===grade)){
      open(a)
      a.closedAt=w.t
      delete a.opening
      w.pending=w.pending.filter(id=>id!==a.id)
    }
    const special=open(w.seats.find(a=>a.place===regionId('fj-gutian')&&a.grade===grade&&
      (grade===3?a.committee:a.chief))!)
    expect(p.party).toBe(true)
    expect(resumeOffice(s,p.id,special.id)).toBe(false)
    assigned(open(office(w,'fj',grade)),1,0)
    expect(special.person).toBeNull()
  }
})

test('試點不跨地安置，全國的換屆或復級待職也不借撤職擴查',()=>{
  for(const national of [false,true]){
    const {t,w,s,p,remove,open}=setup('ah','工業',2,national)
    remove('撤職',t-1)
    w.t+=2
    const slot=open(office(w,'ah-funan',1))
    if(national){
      const base=p.awaitingPost!
      p.awaitingPost={...base,rotation:true}
      expect(resumeOffice(s,p.id,slot.id)).toBe(false)
      p.awaitingPost={...base,restored:true}
    }
    expect(resumeOffice(s,p.id,slot.id)).toBe(false)
    expect(slot.person).toBeNull()
  }
})

// 甲案由正科降副科，乙案再降科員。先在同地補科員，排除跨地選缺對復級的影響。
function appeals(){
  const f=setup('ah-funan','水利')
  const {w,s,t,p,old,remove,open,assigned}=f
  const seniority=p.inGrade
  expect(seniority).toBeLessThan(t)
  const orders=[remove('甲案',t-2),remove('乙案',t-1)]
  w.t++
  const junior=open(office(w,'ah-funan',0))
  assigned(junior,0,0)
  function revoke(i:number){
    const review=orders[i]
    correct(s,review,sanctions(s,p.id,[],'撤銷'+review.decision.source,{review}))
  }
  function remaining(i:number){
    const active=p.sanctionEffects!.filter(a=>a.removal&&a.corrected===undefined)
    expect(active.map(a=>a.source)).toEqual([orders[i].decision.source])
    expect(p.restrictions!.filter(r=>r.source===active[0].source)).toEqual(orders[i].decision.effects)
    expect(mayHold(p,w.t,2)).toBe(false)
    expect(mayHold(p,w.t,1)).toBe(i===0)
    expect(w.reassignments).toEqual([p.id])
  }
  function restored(){
    expect(holder(w,old,false)).toBe(p)
    expect(p.grade).toBe(2)
    expect(p.inGrade).toBe(seniority)
    expect(checkPost(w,old)).toBeUndefined()
    expect([p.awaitingPost,p.departure,s.cases.restorations?.[p.id]]).toEqual([undefined,undefined,undefined])
    expect(w.reassignments).toEqual([])
    expect(w.departures[p.retire].filter(id=>id===p.id)).toHaveLength(1)
    expect(w.pending).not.toContain(old.id)
    expect(new Set(w.pending).size).toBe(w.pending.length)
    expect(p.terms.slice(0,-1).every(q=>q.to!==undefined&&q.to>q.from)).toBe(true)
    expect(w.people.filter(r=>r.seat===null&&!r.departure&&!r.awaitingPost)).toEqual([])
  }
  return {...f,junior,orders,revoke,remaining,restored}
}

test.each([
  {first:'甲案',same:false},{first:'乙案',same:false},
  {first:'甲案',same:true},{first:'乙案',same:true}
])('先撤 $first，到任當期改判 $same。保留另案限制，重新等缺、接任後再撤另案',row=>{
  const first=row.first==='甲案'?0:1
  const {s,w,p,t,junior,remaining,revoke,restored,open}=appeals()
  if(!row.same)w.t++
  revoke(first)
  if(row.same){
    sanctionTick(s)
    expect(holder(w,junior,false)).toBe(p)
    expect(w.reassignments).toEqual([p.id])
    w.t++
    sanctionTick(s)
  }
  remaining(1-first)
  expect([p.seat,p.grade,junior.person]).toEqual([null,1,null])
  expect(p.awaitingPost).toMatchObject({grade:1,source:first===0?'乙案':'甲案',restored:false})
  expect(p.terms.at(-1)).toMatchObject({seat:junior.id,from:t+1,to:t+2})
  expect(w.pending.filter(id=>id===junior.id)).toHaveLength(1)
  const middle=open(office(w,'ah-funan',1))
  const predecessor=middle.opening!.previous
  sanctionTick(s)
  if(first===0){
    // 乙案的任用上限仍是科員，復級本身不撤銷乙案，也不重起乙案的限制期。
    expect([middle.person,p.seat]).toEqual([null,null])
    w.t=t+47
    sanctionTick(s)
    expect(w.reassignments).toEqual([p.id])
    w.t++
    sanctionTick(s)
  }
  expect(holder(w,middle,false)).toBe(p)
  expect(p.terms.at(-1)).toMatchObject({seat:middle.id,from:w.t,predecessor})
  expect(w.reassignments).toEqual([])
  w.t++
  revoke(1-first)
  sanctionTick(s)
  expect(p.terms.at(-2)).toMatchObject({seat:middle.id,to:w.t})
  expect(w.pending.filter(id=>id===middle.id)).toHaveLength(1)
  restored()
})

test.each(['甲案','乙案'])('科員到任當期先撤%s，兩案均撤銷只排一次交接，次期按正科復職',name=>{
  const first=name==='甲案'?0:1
  const {w,s,p,t,junior,revoke,remaining,restored}=appeals()
  revoke(first)
  remaining(1-first)
  revoke(1-first)
  sanctionTick(s)
  expect(holder(w,junior,false)).toBe(p)
  expect(p.grade).toBe(0)
  expect(p.terms.at(-1)?.to).toBeUndefined()
  expect(w.reassignments).toEqual([p.id])
  w.t++
  sanctionTick(s)
  expect(p.terms.at(-2)).toMatchObject({seat:junior.id,from:t+1,to:t+2})
  expect(w.pending.filter(id=>id===junior.id)).toHaveLength(1)
  restored()
})

test.each([1,2])('兩案撤職後轉任科員，第 %i 期依司法判決改為開除，交回實職且留存去向',delay=>{
  const {s,w,p,t,junior,orders,finding}=appeals()
  w.t=t+delay
  const review=orders[0]
  const set=sanctions(s,p.id,[finding('甲案',t-2)],'司法更正',{review,verdict:'故意犯罪判刑',lines:['政務']})
  expect(set.dismissal).toBe(true)
  correct(s,review,set)
  if(delay===1){
    expect(checkPost(w,junior)?.person).toBe(p.id)
    w.t++
  }
  sanctionTick(s)
  expect(p.departure).toEqual({at:t+delay,reason:'開除'})
  expect(p.terms.at(-1)).toMatchObject({seat:junior.id,from:t+1,to:t+2})
  expect([p.seat,junior.person,p.awaitingPost]).toEqual([null,null,undefined])
  expect(w.reassignments).toEqual([])
  expect(w.departures[p.retire]).not.toContain(p.id)
  expect(w.pending.filter(id=>id===junior.id)).toHaveLength(1)
})

// 2018 年 3 月下旬至 4 月上旬跨監察制度交接，同一行為可能收到不同機關的處理文書。
// 另以制度未變的年份對照。只用當期省直名冊與同一筆原件，不依賴長局席位編號。
function reassigned(t:number){
  const f=setup('gd','綜合',7,true,t)
  const {w,s,p,open,assigned,finding}=f
  w.player=null
  const row:Finding={...finding('原件',t-33),liability:'利益交換',issue:'利益交換',grave:false,
    proceeds:805200,outcome:true}
  const review=impose(s,sanctions(s,p.id,[row],'原決定'))
  expect(review.decision).toMatchObject({issuer:t===941?'行政監察':'國家監察',administration:'撤職',
    party:'留黨察看（一年）',gradeLoss:1})
  w.t++
  const post=open(office(w,'gd',6))
  assigned(post,0,0)
  return {...f,post,review,row}
}
function reaffirm(t:number,delay:number){
  const f=reassigned(t)
  const {w,s,p,old,review,row,post}=f
  const history=structuredClone(p.terms),vacancy=structuredClone(old.opening),retire=p.retire
  w.t=t+delay
  const decision=sanctions(s,p.id,[row],'更正文書',{review})
  expect(decision).toMatchObject({issuer:'國家監察',administration:'撤職',gradeLoss:1,removal:true})
  const kept=correct(s,review,decision)
  expect(kept.executedAt).toBe(t)
  expect(kept.priorRemoval).toBe(review.decision.source)
  expect(p.sanctionEffects?.at(-1)).toMatchObject({source:decision.source,priorRemoval:review.decision.source})
  expect(kept.before).toMatchObject({seat:old.id,grade:7})
  expect(p.terms).toEqual(history)
  expect(old.opening).toEqual(vacancy)
  expect(w.pending).toEqual([old.id])
  expect(p).toMatchObject({seat:post.id,grade:6,inGrade:t,retire,holdUntil:t+25})
  expect([p.pendingRelease,p.departure,p.awaitingPost]).toEqual([undefined,undefined,undefined])
  expect(w.reassignments).toEqual([])
  expect(holder(w,post,false)).toBe(p)
  expect(checkPost(w,post)).toBeUndefined()
  return {...f,kept}
}

test.each([[941,1],[941,9],[1078,1],[1078,9]])('第 %i 期撤職後第 %i 期維持原處分，已安置的正廳職務及原限制期限不變',(t,delay)=>{
  const {s,w,p,old,post}=reaffirm(t,delay)
  expect(mayServe(p,w.t)).toBe(true)
  expect(mayHold(p,w.t,6)).toBe(true)
  expect([mayVote(p,t+23),mayVote(p,t+24)]).toEqual([false,true])
  expect([mayHold(p,t+71,7),mayHold(p,t+72,7)]).toEqual([false,true])
  w.t++
  sanctionTick(s)
  expect(holder(w,post,false)).toBe(p)
  expect(checkPost(w,post)).toBeUndefined()
  expect(old.opening?.since).toBe(t)
})

test('連續維持兩次須指回到任前的原撤職，缺件、偽造或只引上次更正文書均不通過核對',()=>{
  const {w,s,p,t,row,kept,post}=reaffirm(941,1)
  w.t=t+12
  const latest=correct(s,kept,sanctions(s,p.id,[row],'再複核',{review:kept}))
  expect(latest).toMatchObject({executedAt:t,priorRemoval:'原決定'})
  const stamp=p.sanctionEffects!.at(-1)!
  expect(stamp).toMatchObject({source:'再複核',priorRemoval:'原決定',removal:true,gradeLoss:1})
  expect(checkPost(w,post)).toBeUndefined()
  expect([mayVote(p,t+23),mayVote(p,t+24)]).toEqual([false,true])
  expect([mayHold(p,t+71,7),mayHold(p,t+72,7)]).toEqual([false,true])
  for(const invalid of [undefined,'未簽發的處分',kept.decision.source]){
    stamp.priorRemoval=invalid
    expect(()=>checkPost(w,post)).toThrow()
  }
  stamp.priorRemoval='原決定'
  expect(checkPost(w,post)).toBeUndefined()
})

test.each(['另案撤職','司法改判開除'])('維持原決定後同日另有%s，仍按新決定停權並交接',kind=>{
  const {s,w,p,t,post,kept,row,remove}=reaffirm(941,1)
  if(kind==='另案撤職'){
    remove('另案',t-2)
    expect(p.grade).toBe(5)
  }else{
    correct(s,kept,sanctions(s,p.id,[row],'司法更正',{review:kept,verdict:'故意犯罪判刑'}))
    expect(p.departure?.reason).toBe('開除')
  }
  const pending=checkPost(w,post)!
  expect(pending).toMatchObject({at:w.t,person:p.id})
  expect(holder(w,post,false)).toBeUndefined()
  expect(w.reassignments).toEqual([p.id])
  w.t++
  sanctionTick(s)
  checkRelease(w,pending)
  expect(post.person).toBeNull()
})

test('到任當期的原職尚未交還，維持撤職仍須保留一次停權和次期交接',()=>{
  const {s,w,p,t,old,remove,finding}=setup('ah-funan','水利')
  p.terms.at(-1)!.from=t
  const review=remove('原案',t)
  correct(s,review,sanctions(s,p.id,[finding('原案',t)],'維持撤職',{review,lines:['政務']}))
  const pending=checkPost(w,old)!
  const stamp=p.sanctionEffects!.at(-1)!
  expect(stamp.priorGradeLoss).toBeUndefined()
  // 原決定也是本期，不能偽作過去已扣的職級差額。
  stamp.priorGradeLoss=review.decision.source
  expect(()=>checkPost(w,old)).toThrow()
  delete stamp.priorGradeLoss
  expect(pending).toMatchObject({at:t,person:p.id})
  expect(mayServe(p,t)).toBe(false)
  expect(p.grade).toBe(1)
  expect(w.reassignments).toEqual([p.id])
  w.t++
  sanctionTick(s)
  checkRelease(w,pending)
  expect(w.pending.filter(id=>id===old.id)).toHaveLength(1)
})

test.each([false,true])('免刑後仍須交還正廳職務，原撤職降級不重扣。先維持原處分 %s',kept=>{
  const {w,s,p,row,post,review:initial}=reassigned(941)
  const review=kept?correct(s,initial,sanctions(s,p.id,[row],'維持原處分',{review:initial})):initial
  const ruling=sanctions(s,p.id,[row],'免刑改判',{review,verdict:'免刑'})
  expect(ruling).toMatchObject({administration:'撤職',gradeLoss:1,removal:true,dismissal:false})
  correct(s,review,ruling)
  expect(p.pendingRelease).toEqual({at:w.t,source:ruling.source})
  expect(p.grade).toBe(6)
  expect(holder(w,post,false)).toBeUndefined()
  const pending=checkPost(w,post)!
  expect(pending).toMatchObject({at:w.t,person:p.id})
  const stamp=p.sanctionEffects!.at(-1)!
  expect(stamp.priorRemoval).toBeUndefined()
  expect(stamp.priorGradeLoss).toBe(initial.decision.source)
  for(const invalid of [undefined,'未簽發的處分','維持原處分']){
    stamp.priorGradeLoss=invalid
    expect(()=>checkPost(w,post)).toThrow()
  }
  stamp.priorGradeLoss=initial.decision.source
  p.grade--
  expect(()=>checkPost(w,post)).toThrow()
  p.grade++
  expect(checkPost(w,post)).toEqual(pending)
  w.t++
  sanctionTick(s)
  checkRelease(w,pending)
  expect(w.pending.filter(id=>id===post.id)).toHaveLength(1)
})
