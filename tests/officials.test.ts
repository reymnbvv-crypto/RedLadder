import {expect,test} from 'vitest'
import {
  addPlayer,answerOffer,boss,canRecommend,createOffices,districtName,dutySeat,eligibility,gradeForecast,
  committee,conflicts,conflictsInPost,familyConflict,holder,index,matchPosts,places,recommendReason,reconcileActing,recordResult,retireTick,reviewOptions,
  staffStep,submitReview,title,trainingNeed,type Hooks,type OfficeWorld,type Person
} from '../packages/career/officials.ts'
import {allowedDestination,nominees} from '../packages/career/officials/appointments.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {adjudicate,procedure,shortlist} from '../packages/career/officials/review.ts'

const silent:Hooks={newcomer:()=>{},event:()=>{},family:()=>0}
const entry={name:'何玉南',birth:-22*24,home:0,field:'農業',sex:'男' as const,education:'大學',party:true,skill:65,trust:65}
const advance=(w:OfficeWorld,t:number,h=silent)=>{
  while(w.t<t){
    if(w.offer)answerOffer(w,w.t,'accept',h)
    staffStep(w,w.t+1,h)
  }
}

function audit(w:OfficeWorld){
  const vacant=w.seats.filter(s=>s.person===null)
  if(w.totals.hired-w.totals.retired!==w.seats.length-vacant.length)throw Error('在職人數不守恆')
  const actors=new Set<number>()
  for(const s of vacant){
    const o=s.opening
    if(!o||!w.pending.includes(s.id))throw Error('出缺沒有登記')
    if(o.agent===null)continue
    if(o.expires<=w.t||!holder(w,s)||actors.has(o.agent))throw Error('代理逾期或兼任衝突')
    actors.add(o.agent)
  }
  for(const s of w.seats){
    if(s.person===null)continue
    const p=w.people[s.person]
    if(s.opening||p.seat!==s.id||p.grade!==s.grade||p.retire<=w.t)throw Error('席位與本人不同步')
  }
}

// 回查每次前後任的原始任期，包含負時間的虛構前史。
function timelines(w:OfficeWorld){
  const terms=w.seats.map(()=>[] as {person:number;from:number;to:number;predecessor?:number}[])
  for(const p of w.people){
    let from=p.entered
    if(p.retire!==retireTick(p.birth,p.sex,p.grade))throw Error('退休年月與到齡身分不合')
    if(p.entered-p.birth<18*24||p.terms.at(-1)?.to!==undefined&&p.seat!==null)throw Error('入職或卸任不合法')
    for(const a of p.terms){
      if(w.seats[a.seat].party&&(!p.party||p.partyFrom===undefined||p.partyFrom>a.from))
        throw Error('未具黨員身分取得黨務席')
      if(a.from<from||a.from>w.t||a.to!==undefined&&a.to<=a.from)throw Error('任期逆轉或一人兩職 '+p.id)
      if(a.decided!==undefined&&!(a.from>a.decided&&a.decided>a.assessed!))throw Error('提名提前生效')
      from=a.to??Infinity
      terms[a.seat].push({person:p.id,from:a.from,to:from,predecessor:a.predecessor})
    }
    if(p.seat===null&&from!==p.retire)throw Error('退休不得佔用原職')
    for(const [at,,other] of p.links)if(!w.people[other]||at>w.t)throw Error('錯誤的交集')
  }
  for(const rows of terms){
    rows.sort((a,b)=>a.from-b.from)
    for(let i=1;i<rows.length;i++){
      if(rows[i-1].to>rows[i].from||rows[i-1].person!==rows[i].predecessor)throw Error('後任無法接續')
    }
  }
}

test('鳳陽等十八縣沿用編號，沿革與職務稱謂按任職時間查詢',()=>{
  const w=createOffices(1)
  expect(new Set(places.map(p=>p.city))).toHaveLength(6)
  expect(places).toHaveLength(18)
  expect(places[0].county).toBe('鳳陽縣')
  const chief=index(w).byPlace[0].find(s=>s.chief)!
  expect(districtName(0,0)).toBe('滁縣地區')
  expect(districtName(0,300)).toBe('滁縣地區')
  expect(districtName(0,360)).toBe('滁州市')
  expect(title(chief,0)).toBe('縣革委會主任')
  expect(title(chief,300)).toBe('縣長')
  expect(w.seats.filter(s=>title(s,0)==='地委書記')).toHaveLength(5)
  expect(index(w).byPlace[21].some(s=>title(s,0)==='地委書記')).toBe(false)
  expect(w.seats.length-w.pending.length).toBeGreaterThan(1000)
  audit(w);timelines(w)
})

test('三缺兩人不可重複計數；加入一名外調者能沿增廣路徑補齊',()=>{
  expect(matchPosts([[1,2],[1,2],[1,2]]).matched.size).toBe(2)
  const result=matchPosts([[1,2],[2,3],[1]])
  expect(result.matched.size).toBe(3)
  expect(result.personToSeat.get(3)).toBe(1)
  expect(matchPosts([[],[3],[3]]).matched.size).toBe(1)
})

test('到齡依出生月份與當時適用制度推算',()=>{
  expect(retireTick((1969-1979)*24,'男',1)).toBe((2030-1979)*24+2)
  expect(retireTick((1964-1979)*24+22,'男',2)).toBe((2024-1979)*24+22)
  expect(retireTick((1950-1979)*24,'女',1)).toBe((2005-1979)*24)
  expect(retireTick((1965-1979)*24,'女',3)).toBe((2025-1979)*24)
  const y=(2025-1979)*24
  // 原女 55 歲、男 60 歲自 2025 年 1 月起，每四個出生月延後一個月。
  expect(retireTick(y-55*24-2,'女',2)).toBe(y-2)
  expect(retireTick(y-55*24+6,'女',2)).toBe(y+8)
  expect(retireTick(y-55*24+8,'女',2)).toBe(y+12)
  expect(retireTick(y-55*24+8,'女',3)).toBe(y+8+5*24)
  expect(retireTick(0,'女',2)).toBe(55*24+56)
  expect(retireTick(0,'男',2)).toBe(63*24)
})

test('同種子推到一九九一年可從存檔還原，查看人物、供給及重建索引不改人事順序',()=>{
  const a=createOffices(1991)
  advance(a,300)
  const b:OfficeWorld=JSON.parse(JSON.stringify(a))
  for(let n=0;n<36;n++){
    const p=b.people[n]
    boss(b,p.id);dutySeat(b,p)
    if(!(n%12))gradeForecast(b,b.t)
    advance(a,a.t+1);advance(b,b.t+1)
  }
  expect(JSON.stringify(a)===JSON.stringify(b)).toBe(true)
  const previous=b.seats.map(s=>s.person)
  const player=addPlayer(b,b.t,{...entry,birth:entry.birth+b.t})
  expect(b.seats.slice(0,-1).map(s=>s.person)).toEqual(previous)
  expect(player.id).toBe(a.people.length)
  expect(index(b).byPlace[0].at(-1)?.person).toBe(player.id)
  expect(()=>addPlayer(b,b.t,entry)).toThrow()
},15000)

test('徵詢可拒絕、暫緩，借調與掛職期滿回任。考察落選保留原職，提名至生效分別結算',()=>{
  const w=createOffices(1979)
  const p=addPlayer(w,0,entry)
  p.merit=65
  const events:{kind:string;t:number}[]=[]
  const h={...silent,event:((e)=>{if(e.people[0]===p.id)events.push({kind:e.kind,t:w.t})}) as Hooks['event']}
  const retained=p.seat
  advance(w,24,h)
  expect(w.offer?.kind).toBe('借調')
  expect(()=>answerOffer(w,24,'defer-lateral',silent)).toThrow('只有平調')
  expect(w.lateralUntil).toBeUndefined()
  expect(()=>staffStep(w,25,h)).toThrow('答覆')
  for(const a of ['defer','refuse'] as const){
    const copy=structuredClone(w)
    answerOffer(copy,24,a,silent)
    expect(copy.offer).toBeNull()
    expect(copy.people[p.id].trust).toBe(p.trust-(a==='refuse'?3:0))
    if(a==='defer'){
      expect(copy.nextOffer).toBe(36)
      expect(copy.nextTour).toBe(72)
    }
    advance(copy,30)
    expect(copy.people[p.id].assignment).toBeUndefined()
    expect(()=>answerOffer(copy,30,'accept',silent)).toThrow()
  }
  advance(w,26,h)
  expect(p.seat).toBe(retained)
  expect(dutySeat(w,p)?.place).not.toBe(0)
  expect(dutySeat(w,p)?.person).not.toBe(p.id)
  expect(boss(w,p.id)).toBeDefined()
  expect(w.offer).toBeNull()
  advance(w,38,h)
  expect(p.assignment).toBeUndefined()
  expect(dutySeat(w,p)?.id).toBe(retained)
  // 明確設定落選後的優秀工作成果，不假設停止工作的玩家也能被提拔。
  while(!events.some(e=>e.kind==='落選')&&w.t<310)advance(w,w.t+1,h)
  expect(p.seat).toBe(retained)
  p.merit=94;p.skill=90;p.trust=90
  // 在首次成為縣級機關主管後查推薦權。其後可能已調到省直，單位未必有較低職級。
  while(!p.grade&&w.t<310)advance(w,w.t+1,h)
  const junior=index(w).byPlace[w.seats[p.seat!].place].find(s=>s.grade===0&&s.person!==null&&
    (!w.people[s.person].recommend||w.t-w.people[s.person].recommend!.at>=24))!
  expect(canRecommend(w,junior.person!,w.t)).toBe(true)
  advance(w,310,h)
  const rejected=events.find(x=>x.kind==='落選')
  expect(rejected).toBeDefined()
  expect(p.terms[0].to).toBeGreaterThan(rejected!.t)
  expect(p.terms[1].assessed).toBeLessThan(p.terms[1].decided!)
  expect(p.terms[1].decided).toBeLessThan(p.terms[1].from)
  expect(p.tours.map(o=>o.kind)).toEqual(['借調','掛職'])
  for(const a of p.tours)expect(p.terms.some(x=>x.from>=a.from&&x.from<a.until)).toBe(false)
  audit(w);timelines(w)
},15000)

test('迴避、黨內資格、培訓、家庭困難與政治目標可改變任用及交流選擇',()=>{
  const w=createOffices(13)
  const h:Hooks={...silent,family:()=>99}
  advance(w,24,h)
  expect(w.people.filter(p=>p.seat!==null&&p.goal==='返鄉安家').length).toBeGreaterThan(1000)
  const p=w.people.find(p=>p.grade===4&&p.seat!==null)!
  const old=w.seats[p.seat!]
  const target=w.seats.find(s=>s.grade===5)!
  const now=(2019-1979)*24
  const configure=(changes:Partial<Person>)=>Object.assign(p,{holdUntil:0,retire:now+100,party:true,partyFrom:0,education:'大專'},changes)
  configure({training:0,party:false})
  expect(eligibility(w,p.id,target.id,now)).toContain('黨務')
  configure({training:0})
  expect(eligibility(w,p.id,target.id,now)).toContain('培訓')
  const chief=w.seats.find(s=>s.chief&&s.grade===4&&s.place!==old.place)!
  configure({home:chief.place})
  expect(eligibility(w,p.id,chief.id,now)).toContain('迴避')
})

// 逐期核對 1,344 個半月包含全員履歷審計。實際操作等待另由 browser-turns 量測。
test('年度流量守恆、限期代理與五十年接續，三年減招後能以新世代補入',()=>{
  const w=createOffices(7)
  const originals=w.people.length
  w.suspendHiringUntil=72
  advance(w,71)
  expect(w.people).toHaveLength(originals)
  expect(w.pending.length).toBeGreaterThan(30)
  let fresh=0
  const h:Hooks={...silent,newcomer:p=>{
    if(p.grade!==0||p.entered!==w.t||p.terms.length!==1)throw Error('新人不應取得高階前史')
    fresh++
  }}
  for(let t=72;t<=1344;t++){
    staffStep(w,t,h)
    audit(w)
  }
  expect(fresh).toBeGreaterThan(1000)
  expect(w.totals.maxActing).toBeLessThanOrEqual(6)
  expect(w.totals.crossed).toBeGreaterThan(100)
  expect(w.totals.promoted).toBeGreaterThan(1000)
  expect(w.pending.length).toBeLessThan(50)
  expect(w.people.some(p=>p.seat!==null&&p.entered>1320)).toBe(true)
  expect(w.people.some(p=>p.seat!==null&&p.grade>=4&&p.entered>0)).toBe(true)
  expect(w.people.some(p=>p.links.some(x=>x[1]==='推薦'))).toBe(true)
  timelines(w)
},60000)

test('黨務席依年代與職掌分開，班子以正式黨員為限，史料保護可擴充且不能略過寧德',()=>{
  const w=initialize(51,0),seats=index(w).byPlace
  const county=seats[0].find(s=>s.chief&&s.party)!
  const government=seats[0].find(s=>s.chief&&!s.party)!
  const prefecture=seats[18].find(s=>s.chief&&s.party)!
  expect(title(county,0)).toBe('縣委書記')
  expect(title(government,0)).toBe('縣革委會主任')
  expect(title(prefecture,0)).toBe('地委書記')
  expect(title(prefecture,360)).toBe('市委書記')
  expect(procedure(county,300)).toContain('黨內')
  expect(procedure(government,300)).toContain('補選')
  expect(procedure(seats[18].find(s=>s.chief&&!s.party)!,300)).not.toContain('補選')
  expect(seats[21].some(s=>s.chief&&s.party)).toBe(false)
  expect(()=>initialize(51,0,['滁州市'])).toThrow('識別碼')
  const extra=initialize(51,0,['ah-chuzhou'])
  expect(extra.seats.some(s=>s.party&&s.chief&&[18,21].includes(s.place))).toBe(false)
  expect(seats[24].some(s=>s.party&&s.title.includes('省委組織部'))).toBe(true)
  const junior=seats[0].find(s=>s.party&&s.grade===0)!
  expect(w.seats[boss(w,junior.person!)!.seat!].party).toBe(true)
  const board=committee(w,0)
  expect(board.some(p=>p.id===county.person)).toBe(true)
  expect(board.every(p=>p.party)).toBe(true)
  const secretary=w.people[county.person!]
  secretary.assignment={seat:government.id,from:0,until:12,kind:'借調',place:0}
  expect(committee(w,0).some(p=>p.id===secretary.id)).toBe(false)
  expect(holder(w,county)).toBeUndefined()
  delete secretary.assignment
  secretary.terms.at(-1)!.to=0
  expect(holder(w,county)).toBeUndefined()
})

test('官員配偶任職、推薦必須迴避，非黨員不得取得黨務職位，受訓要求按年代和職級判斷',()=>{
  const w=initialize(57,0)
  const p=addPlayer(w,0,{...entry,party:false})
  const seats=index(w).byPlace[0]
  const party=seats.find(s=>s.party&&s.grade===1&&s.field==='宣傳')!
  const executive=seats.find(s=>!s.party&&s.grade===1&&s.field===p.field)!
  const junior=seats.find(s=>!s.party&&s.grade===0&&s.field===p.field)!
  expect(eligibility(w,p.id,party.id,72)).toContain('黨員')
  p.party=true;p.partyFrom=36
  expect(eligibility(w,p.id,party.id,72)).toBe('')
  w.spouse=junior.person!
  expect(conflicts(w,p.id,w.spouse)).toBe(true)
  expect(conflictsInPost(w,executive,junior,72)).toBe(true)
  expect(eligibility(w,p.id,executive.id,72)).toContain('配偶')
  expect(eligibility(w,p.id,party.id,72)).toBe('')
  expect(recommendReason(w,w.spouse,72)).toContain('配偶')
  delete w.spouse
  expect(eligibility(w,p.id,executive.id,72)).toBe('')
  expect(trainingNeed(p,0,5)).toBe(0)
  expect(trainingNeed(p,24*(1995-1979),5)).toBe(4)
  expect(trainingNeed(p,24*(2019-1979),6)).toBe(9)
})

test('兩年內申請只留本地或本省，仍可接受範圍內徵詢，期滿後恢復',()=>{
  const w=initialize(103,0)
  addPlayer(w,0,entry)
  w.t=24
  w.offer={seat:index(w).byPlace[1][0].id,kind:'借調',reason:'交流',decision:25,start:26,candidates:[w.player!]}
  const branch=structuredClone(w)
  answerOffer(w,24,'local',silent)
  answerOffer(branch,24,'province',silent)
  expect(allowedDestination(w,0,25)).toBe(true)
  expect(allowedDestination(w,1,25)).toBe(false)
  expect(allowedDestination(branch,1,25)).toBe(true)
  expect(allowedDestination(branch,9,25)).toBe(false)
  expect(allowedDestination(w,1,72)).toBe(true)
  expect(allowedDestination(branch,9,72)).toBe(true)
  w.preference='留在本地'
  expect(allowedDestination(w,1,72)).toBe(false)
})

test('正式考察只取前三，補件只比對當時原卷，核實可改變接近結果但不能抵銷資格',()=>{
  const w=initialize(103,0)
  const p=addPlayer(w,0,entry)
  const s=index(w).byPlace[0].find(o=>o.grade===1&&o.field==='農業'&&!o.party)!
  w.t=72
  const nomineesAt=nominees(w,s,w.t,silent,new Set())
  expect(nomineesAt).toHaveLength(3)
  expect(new Set(nomineesAt.map(row=>row.id)).size).toBe(3)
  const rival=w.people[nomineesAt.find(row=>row.id!==p.id)!.id]
  rival.ambition=0
  recordResult(p,49,'農業',true,true)
  recordResult(p,61,'農業',true,true)
  s.opening={previous:s.person!,since:71,next:73,agent:null,expires:77,priority:'對口實績'}
  s.person=null
  w.pending=[s.id]
  // 隔離兩份接近的提名材料。差距 3.5 分，例行核實 2 分，兩宗主辦原卷可核實到 5 分。
  const c=s.opening.contest=shortlist(w,s,[
    {id:rival.id,score:7350,reason:'對口',sponsor:null},
    {id:p.id,score:7000,reason:'對口',sponsor:null}
  ],silent)
  c.answer='accept'
  expect(reviewOptions(w).map(o=>o.id)).toContain('review-file')
  function result(id:string,change?:(x:Person)=>void){
    const branch:OfficeWorld=JSON.parse(JSON.stringify(w))
    submitReview(branch,id)
    expect(()=>submitReview(branch,id)).toThrow('截止')
    change?.(branch.people[p.id])
    branch.t++
    const seat=branch.seats[s.id]
    return adjudicate(branch,seat,seat.opening!.contest!,silent)[0].id
  }
  expect(result('review-pass')).toBe(rival.id)
  expect(result('review-pass',v=>{v.skill=100;v.trust=100})).toBe(rival.id)
  expect(result('review-file')).toBe(p.id)
  expect(result('review-file',v=>{v.discipline=90})).toBe(rival.id)
  c.candidates[0].score=7900
  expect(result('review-file')).toBe(rival.id)
  expect(c.candidates.every(row=>row.verified===undefined)).toBe(true)
})

test.each(['代理席在前','平調席在前'])('同縣行政副職跨業務平調，仍合資格者保留原代理與到期日（%s）',order=>{
  const w=initialize(129,0),county=index(w).byPlace[0]
  const old=county.find(s=>!s.party&&s.grade===1&&w.people[s.person!].terms.at(-1)!.from<=-72&&w.people[s.person!].retire>30)!
  const p=w.people[old.person!]
  const acting=county.find(s=>!s.party&&s.grade===2&&s.field===old.field)!
  const target=county.find(s=>!s.party&&s.grade===1&&s.field!==old.field)!
  // 同期兩席出缺。只改處理順序，固定已核准的平調人選，代理席尚未到補缺日。
  const seats=order==='代理席在前'?[acting,target]:[target,acting]
  w.departures[1]=seats.map(s=>s.person!)
  for(const id of w.departures[1])w.people[id].retire=1
  staffStep(w,1,silent)
  acting.opening!.agent=p.id
  acting.opening!.next=5
  target.opening!.next=4
  staffStep(w,2,silent)
  const c=target.opening!.contest=shortlist(w,target,[{id:p.id,score:7500,reason:'同縣平調',sponsor:null}],silent)
  staffStep(w,c.decision,silent)
  c.winner=p.id
  expect(w.pending.slice(0,2)).toEqual(seats.map(s=>s.id))
  expect(eligibility(w,p.id,target.id,c.start)).toBe('')
  expect(holder(w,acting)).toBe(p)
  const prior={...acting.opening}
  staffStep(w,c.start,silent)
  expect(holder(w,target,false)).toBe(p)
  expect(p.terms.at(-1)).toMatchObject({seat:target.id,reason:'平調',from:c.start})
  expect(old.opening?.previous).toBe(p.id)
  expect(acting.opening).toEqual(prior)
  expect(holder(w,acting)).toBe(p)
  expect(holder(w,acting,false)).toBeUndefined()
  audit(w)
})

test('代理限本線，原職失效即撤權，掛職期間的配偶迴避兼查保留席與接收單位',()=>{
  const w=initialize(129,0),p=addPlayer(w,0,entry)
  const stations=index(w).byPlace
  const deputy=stations[0].find(s=>s.grade===1&&!s.party&&s.field===p.field)!
  const deputyParty=stations[0].find(s=>s.grade===1&&s.party)!
  const junior=stations[0].find(s=>s.grade===0&&!s.party&&s.field===p.field)!
  const second=stations[1].find(s=>s.grade===1&&!s.party&&s.field===p.field)!
  const govt=stations[0].find(s=>s.grade===2&&!s.party&&s.field===p.field)!
  w.pending.push(govt.id)
  govt.opening={previous:govt.person!,since:0,next:1,agent:deputyParty.person,expires:6}
  govt.person=null
  expect(holder(w,govt)).toBeUndefined()
  govt.opening.agent=deputy.person
  expect(holder(w,govt)?.id).toBe(deputy.person)
  expect(holder(w,govt,false)).toBeUndefined()
  w.people[deputy.person!].discipline=2
  reconcileActing(w)
  expect(govt.opening.agent).toBeNull()
  w.spouse=junior.person!
  p.assignment={kind:'掛職',from:0,until:24,seat:second.id,place:1}
  expect(familyConflict(w,w.spouse,deputy,0)).toBe(true)
  expect(familyConflict(w,w.spouse,second,0)).toBe(true)
  expect(familyConflict(w,w.spouse,second,24)).toBe(false)
  expect(familyConflict(w,w.spouse,deputy,24)).toBe(true)
  expect(familyConflict(w,w.spouse,deputy,p.retire)).toBe(false)
})
