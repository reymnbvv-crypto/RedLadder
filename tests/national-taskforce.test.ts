import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {agency,lodge,newCases,scope} from '../packages/career/cases.ts'
import {officer,unit,readFile,record} from '../packages/career/events.ts'
import {pending,start,step,stopForNotice} from '../packages/career/game.ts'
import {estimate,marry,money,rates} from '../packages/career/family.ts'
import {initInspectionCareer,inspectionCareerTick,inspectionPost,inspectors,inspectionMission,type InspectionRole} from '../packages/career/inspectionCareer.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {index,regionId,holder,provincial,placeName,title} from '../packages/career/officials.ts'
import {assignedFile,deskAction,deskView,supervisionTick,reviewPermission,inquiryView} from '../packages/career/oversight.ts'
import {home,me,newSociety,town,type Society} from '../packages/career/society.ts'
import {assignCase,acceptOpening,caseCandidates,syncTeam,teamDuty,teamTick,opening} from '../packages/career/taskforce.ts'
import {date,firstDay} from '../packages/career/time.ts'
import type {Game} from '../packages/career/life.ts'

let openingState:string
beforeAll(()=>{
  openingState=JSON.stringify(start({...defaults,year:1991,seed:229,party:true,inspection:'監察'}))
},300000)
const fresh=():Game=>JSON.parse(openingState)
const center=regionId('central'),ah=regionId('ah'),fj=regionId('fj')
const member=(g:Game,place:number,role:InspectionRole='調查')=>inspectors(g,place,role).find(p=>p.kind==='行政監察'&&p.qualified)!
test.each(['指名','按地'])('%s主動監督按公開職務及黨籍列人，不按私下拘束篩選，跨區調任仍能核舊任期',mode=>{
  const g=fresh(),{w}=g
  const agent=member(g,center)
  const people=(place:number)=>deskView(g).places.find(row=>row.place===place)?.people??[]
  const desk=index(w).byPlace[ah].find(s=>!s.party&&s.grade===4&&holder(w,s,false)&&!inspectionPost(g,s.person!))!
  const worker=w.people[desk.person!]
  worker.terms=worker.terms.slice(-1)
  const minister=index(w).byPlace[center].find(s=>s.agency==='finance'&&holder(w,s,false)&&s.grade>=7)!
  const official=w.people[minister.person!]
  w.player=agent.person
  expect(people(ah).some(r=>r.id===worker.id)).toBe(false)
  const energy=g.energy
  expect(()=>deskAction(g,{type:'oversight',mode:'提請監督',at:w.t,place:ah,person:worker.id})).toThrow()
  expect(g.visits).toHaveLength(0)
  expect(g.energy).toBe(energy)
  const before=people(center)
  expect(before.some(r=>r.id===official.id)).toBe(true)
  official.custody={from:w.t,kind:'在押',source:'未公開拘束'}
  expect(people(center)).toEqual(before)
  delete official.custody
  const post=index(w).byPlace[center].find(s=>s.agency==='finance'&&s.grade===4&&holder(w,s,false))!
  const former=w.people[post.person!]
  const signal=(id:string,subject=former.id)=>record(g,{id,kind:'職權干預',at:w.t,subject,
    actors:[officer(subject)],text:'不公開的任期材料。'})
  signal('原任期材料')
  signal('原任地他人材料',official.id)
  w.t++
  for(const [p,to] of [[former,desk],[worker,post]] as const){
    p.terms.at(-1)!.to=w.t
    p.terms.push({seat:to.id,from:w.t,reason:'同級交流'})
    p.seat=to.id;to.person=p.id
  }
  expect(people(ah).find(r=>r.id===former.id)?.name).toContain('僅核原任期')
  signal('新任期材料')
  deskAction(g,{type:'oversight',mode:'提請監督',at:w.t,place:ah,person:mode==='指名'?former.id:undefined})
  // 檢查本次是否有權核查，抽樣未查獲仍算一次機會。
  const lead=(fact:string)=>Object.values(g.cases.watch.pool).find(l=>l.origin.fact===fact)!
  expect(lead('原任期材料').origin.place).toBe(center)
  expect(lead('原任期材料').inspected).toBe(w.t)
  expect(lead('原任地他人材料').inspected).toBeUndefined()
  expect(lead('新任期材料').origin.place).toBe(ah)
  expect(lead('新任期材料').inspected).toBeUndefined()
  expect(()=>deskAction(g,{type:'oversight',mode:'提請監督',at:w.t,place:center,person:former.id})).toThrow()
  w.player=inspectors(g,center,'調查').find(q=>q.kind==='黨紀'&&q.qualified)!.person
  official.party=false
  expect(people(center).some(r=>r.id===official.id)).toBe(false)
  expect(()=>deskAction(g,{type:'oversight',mode:'提請監督',at:w.t,place:center,person:official.id})).toThrow()
  official.party=true;official.partyFrom=w.t-24
  expect(people(center).some(r=>r.id===official.id)).toBe(true)
})

test('皖閩平調後兩省行政監察各核其任期，兩地紀檢按現職管理，精力按預覽扣一次',()=>{
  const g=fresh(),{w}=g
  const seat=(place:number)=>index(w).byPlace[place].find(s=>!s.party&&s.grade===4&&
    holder(w,s,false)&&!inspectionPost(g,s.person!))!
  const from=seat(ah),to=seat(fj),p=w.people[from.person!],other=w.people[to.person!]
  p.party=true;p.partyFrom=w.t-24
  const note=(id:string)=>record(g,{id,kind:'職權干預',at:w.t,subject:p.id,actors:[officer(p.id)],text:'任期材料。'})
  note('安徽原件')
  w.t++
  for(const [who,next] of [[p,to],[other,from]] as const){
    who.terms.at(-1)!.to=w.t
    who.terms.push({seat:next.id,from:w.t,reason:'同級交流'})
    who.seat=next.id;next.person=who.id
  }
  const listed=(place:number)=>deskView(g).places.find(item=>item.place===place)?.people.find(q=>q.id===p.id)
  const inspect=(place:number)=>deskAction(g,{type:'oversight',mode:'提請監督',at:w.t,place,person:p.id})
  const checked=(name:string)=>Object.values(g.cases.watch.pool).find(q=>q.origin.fact===name)!.inspected
  const party=(place:number)=>inspectors(g,place,'調查').find(a=>a.kind==='黨紀'&&a.qualified)!.person
  w.player=party(ah)
  expect(listed(ah)).toBeUndefined()
  expect(()=>inspect(ah)).toThrow()
  w.player=party(fj)
  expect(listed(fj)).toBeDefined()
  w.player=member(g,ah).person
  const energy=g.energy,cost=deskView(g).cost
  expect(listed(ah)?.name).toContain('僅核原任期')
  note('福建原件')
  expect(()=>inspect(fj)).toThrow()
  expect(g.energy).toBe(energy)
  inspect(ah)
  expect(checked('安徽原件')).toBe(w.t)
  expect(checked('福建原件')).toBeUndefined()
  expect(()=>inspect(ah)).toThrow()
  expect(g.energy).toBe(energy-cost)
  expect(g.visits).toHaveLength(1)
  w.player=member(g,fj).person
  expect(listed(fj)?.name).not.toContain('僅核原任期')
  expect(()=>inspect(ah)).toThrow()
  inspect(fj)
  expect(checked('福建原件')).toBe(w.t)
  expect(g.energy).toBe(energy-2*cost)
  expect(g.visits).toHaveLength(2)
})

test('中央主動監督跨 2003 年四月按現名列任職，沿用原席不改舊檔',()=>{
  const g=fresh()
  g.w=initialize(25,(2003-1979)*24+5,undefined,true)
  // 換用 2003 年名冊時，另一局的 1991 年未結案編號並不對應本批人員。
  g.cases=newCases()
  delete g.inspectionCareer
  initInspectionCareer(g)
  const {w}=g,seat=index(w).byPlace[center].find(s=>s.agency==='planning'&&holder(w,s,false))!
  w.player=member(g,center).person
  const label=()=>deskView(g).places.find(r=>r.place===center)!.people.find(r=>r.id===seat.person)!.name
  const old=seat.title
  expect(label()).toContain('國家發展計劃委員會')
  w.t++
  expect(label()).toContain('國家發展和改革委員會')
  expect(seat.title).toBe(old)
})

test('徵詢明示接收機關和期限。現職月餘照計，赴任、兩地與搬遷只保留已核待遇',()=>{
  const g=fresh(),p=me(g),f=home(g),{w}=g
  g.inspectionCareer!.profiles[p.id].band=2
  for(let i=0;i<2;i++){w.t++;inspectionCareerTick(g)}
  const t=w.t
  expect(p.inspectionPay?.permille).toBeGreaterThan(0)
  p.payStep={from:t,grade:1,name:'已核待遇'}
  marry(f,w.seed,t)
  const partner=w.people.find(q=>q.seat!==null&&q.id!==p.id)!
  w.spouse=partner.id
  f.spouse!.officer=partner.id;f.spouse!.stage='再就業'
  f.budget='奢華'
  const host=index(w).byPlace[center].find(s=>s.agency==='finance'&&holder(w,s,false))!
  const next={...p,inspectionPay:undefined}
  const present=estimate(p,f,t,town(g)),cash=f.cash
  for(const kind of ['掛職','提拔'] as const){
    const grade=kind==='掛職'?p.grade:host.grade
    w.offer={kind,reason:'徵詢',seat:host.id,decision:t+1,start:t+2,candidates:[p.id],until:kind==='掛職'?t+26:undefined}
    const facts=pending(g)!.facts
    const text=(key:string)=>facts.find(o=>o.key===key)?.value
    const go=estimate(next,f,t,center,'current',grade)
    const apart=estimate(next,{...f,arrangement:{...f.arrangement!,visits:true}},t,center,'apart',grade)
    const move=estimate(next,f,t,center,'move',grade),fee=2*rates(t)[2]
    if(kind==='掛職'){
      expect(text('host')).toContain('財政部')
      expect(text('host')).toContain(date(t+26))
    }
    expect(text('hereBalance')).toBe(money(present.delta))
    expect(text('offerPay')).toContain(money(go.pay))
    expect(text('offerPay')).toContain('不含原分工')
    expect(text('thereBalance')).toBe(money(go.delta))
    expect(text('rentAway')).toBe(money(go.housing))
    expect(text('visitBalance')).toBe(money(apart.delta))
    expect(text('moveCost')).toBe(money(fee))
    expect(text('moveBalance')).toBe(money(move.delta))
    expect(text('moveFirstBalance')).toBe(money(move.delta-fee))
    if(move.delta<0)expect(text('moveMonths')).toBe(Math.floor(Math.max(0,cash-fee)/-move.delta)+' 個月')
    if(go.delta<0)expect(text('cashMonths')).toBe(Math.floor(cash/-go.delta)+' 個月')
    expect(go.pay).toBeLessThan(estimate(p,f,t,center,'current',grade).pay)
  }
  expect(p.inspectionPay?.permille).toBeGreaterThan(0)
  expect(f.cash).toBe(cash)
})

test('地方交流列明接收地、帶教職務及回任日，延後報到同步順延回任',()=>{
  const g=fresh(),{w}=g,p=me(g),t=w.t
  marry(home(g),w.seed,t)
  const host=index(w).byPlace[regionId('fj-xiapu')].find(s=>!s.party&&s.grade===p.grade+1&&holder(w,s,false))!
  w.offer={kind:'掛職',seat:host.id,reason:'徵詢',decision:t+1,start:t+2,until:t+26,candidates:[p.id]}
  const offer=pending(g)!,label=offer.facts.find(f=>f.key==='host')?.value
  expect(label).toContain(placeName(host.place,t))
  expect(label).toContain(title(host,t))
  expect(label).toContain(date(t+26))
  expect(offer.options.find(a=>a.id==='postpone')?.detail).toContain(date(t+28))
  step(g,{type:'choose',id:'postpone'})
  expect(w.pendingTour).toMatchObject({seat:host.id,start:t+4,until:t+28})
  expect(p.assignment).toBeUndefined()
})

function incoming(g:Society,place:number,low=false,by?:number){
  const {w}=g,at=w.t
  const seat=index(w).byPlace[place].filter(s=>!s.party&&s.person!==null&&holder(w,s,false)&&
    !inspectionPost(g,s.person)&&w.people[s.person].retire>at+8).sort((a,b)=>low?a.grade-b.grade:b.grade-a.grade)[0]
  const fact='reported-'+g.cases.serial,subject=seat.person!,actors=[unit('收件處'),...(by===undefined?[]:[officer(by)])]
  record(g,{id:fact,kind:'正式反映',at,subject,actors,text:'本案具名反映原件。'},actors)
  return lodge(g,{fact,cause:'舉報',issue:'利益交換',place,subject,at,mandatory:false})
}
test('正常報到、完成訓練後待命。本人收到普通卷匿名補員通知，過期申請不能挪到新案',()=>{
  const g=fresh(),{w}=g,p=me(g),place=town(g)
  expect(inspectionPost(g,p.id)).toMatchObject({qualified:false,role:'承辦',place})
  expect(deskView(g).offers).toEqual([])
  for(let i=0;i<2;i++){w.t++;inspectionCareerTick(g)}
  expect(inspectionPost(g,p.id)?.qualified).toBe(true)
  expect(deskView(g).career.detail.join('')).toContain('待命')
  const c=incoming(g,place,true)
  expect(agency(c)).toMatchObject({kind:'行政監察',place,power:'調查'})
  teamTick(g);supervisionTick(g);supervisionTick(g)
  const offer=deskView(g).offers.find(o=>o.action.mode==='申請承辦')!
  expect(offer).toBeDefined()
  expect(g.log.filter(f=>f.kind==='辦案補缺')).toHaveLength(1)
  expect(stopForNotice(g)).toBe(true)
  expect(JSON.stringify(offer)).not.toMatch(/本案具名反映原件|利益交換|file-/)
  expect(()=>readFile(g,c.id,p.id)).toThrow()
  const stale=structuredClone(g)
  stale.w.t++
  expect(()=>deskAction(stale,offer.action)).toThrow()
  deskAction(g,offer.action)
  expect(teamDuty(g,c,p.id)).toBe('調查')
  expect(readFile(g,c.id,p.id)).toHaveLength(1)
  expect(()=>deskAction(g,offer.action)).toThrow()
},90000)

test('中央卷逐案委派。省級受邀協查、縣級無權，原承辦、審理與批准分時分人',()=>{
  const g=fresh(),{w}=g
  // 只切換實際在任者的查閱視角。各次委派、補員、審理與收回均走同一卷。
  const lead=member(g,center),peer=member(g,ah),county=member(g,0)
  const reviewer=member(g,center,'審理'),chief=member(g,center,'主管')
  w.player=lead.person
  const sites=deskView(g).places.map(o=>o.place)
  expect(sites).toEqual(expect.arrayContaining([center,ah,fj]))
  expect(sites.every(place=>place===center||provincial(place))).toBe(true)
  const previous=new Set(g.cases.active)
  const c=incoming(g,center)
  expect(agency(c)).toMatchObject({kind:'行政監察',place:-1,power:'調查',level:'中央'})
  for(const id of [lead.person,peer.person,county.person,chief.person])expect(()=>readFile(g,c.id,id)).toThrow()
  expect(caseCandidates(g,c,'調查')).toContain(lead.person)
  expect(caseCandidates(g,c,'調查')).not.toContain(peer.person)
  expect(opening(g,c,county)).toBeUndefined()
  expect(()=>assignCase(g,c,peer.person,'調查')).toThrow()
  w.player=peer.person
  teamTick(g);supervisionTick(g)
  const offer=deskView(g).offers.find(o=>o.action.mode==='申請協查')!
  expect(offer).toBeDefined()
  expect(()=>deskAction(g,{...offer.action,mode:'申請承辦'})).toThrow()
  deskAction(g,offer.action)
  expect(agency(c).place).toBe(-1)
  expect(inspectionMission(g,peer.person)).toMatchObject({place:ah,kind:'專案'})
  expect(c.team!.members).toHaveLength(3)
  c.stage='初核'
  expect(reviewPermission(g,c,peer.person).allowed).toBe(true)
  const currentFile=()=>deskView(g).files.find(o=>assignedFile(g,o.id).c===c)
  const file=currentFile()!
  expect(file.role).toBe('調查')
  const modes=file.options.map(o=>o.action.mode)
  expect(modes).toContain('調閱')
  for(const key of ['談話','調取','循款協查'] as const)expect(modes).not.toContain(key)
  expect(inquiryView(g,file.id,file.version).actor).toBe(peer.person)
  w.player=county.person
  expect(()=>inquiryView(g,file.id,file.version)).toThrow()
  w.player=lead.person
  expect(currentFile()!.options.map(o=>o.action.mode)).toContain('調取')
  w.player=chief.person
  // 前史可能另有核准中的舊卷。主管能調度這一卷，尚無權查閱這一卷的材料。
  expect(()=>readFile(g,c.id,chief.person)).toThrow()
  expect(currentFile()).toBeUndefined()
  const desk=deskView(g)
  for(const item of desk.files){
    const prior=assignedFile(g,item.id).c
    expect(previous.has(prior.id)).toBe(true)
    expect(teamDuty(g,prior,chief.person)).toBe(item.role)
  }
  expect(desk.dispatch.some(row=>row.actions.some(a=>a.person===peer.person))).toBe(true)
  c.stage='審理'
  expect(syncTeam(g,c).map(x=>x.person)).toEqual([reviewer.person])
  for(const id of [lead.person,peer.person])expect(()=>readFile(g,c.id,id)).toThrow()
  expect(inspectionMission(g,peer.person)).toBeUndefined()
  expect(teamDuty(g,c,reviewer.person)).toBe('審理')
  c.stage='批准'
  expect(syncTeam(g,c).map(x=>x.person)).toEqual([chief.person])
  expect(teamDuty(g,c,reviewer.person)).toBeUndefined()
  c.stage='執行'
  expect(syncTeam(g,c)).toEqual([])
  expect(()=>readFile(g,c.id,chief.person)).toThrow()
},90000)

test('中央普通卷原承辦到期，合格者只在補員時接通知。急案直接派發，具名舉報人必須迴避',()=>{
  const g=fresh(),{w}=g
  const p=member(g,center),first=member(g,center,'承辦')
  w.player=p.person
  const c=incoming(g,center),t=w.t
  assignCase(g,c,first.person,'調查',t+1)
  w.t++;c.stage='初核'
  const urgent=structuredClone(g)
  urgent.cases.files[c.id].origins[0].mandatory=true
  teamTick(urgent);supervisionTick(urgent)
  expect(teamDuty(urgent,urgent.cases.files[c.id],p.person)).toBe('調查')
  expect(urgent.inspectionCareer?.invited).not.toBe(w.t)
  teamTick(g);supervisionTick(g)
  expect(g.inspectionCareer?.invited).toBe(w.t)
  expect(teamDuty(g,c,p.person)).toBeUndefined()
  expect(opening(g,c,p)).toBe('申請承辦')
  deskAction(g,deskView(g).offers.find(o=>o.action.mode==='申請承辦')!.action)
  expect(teamDuty(g,c,p.person)).toBe('調查')
  const other=fresh(),informant=member(other,center)
  const file=incoming(other,center,false,informant.person)
  expect(caseCandidates(other,file,'調查')).not.toContain(informant.person)
  expect(()=>assignCase(other,file,informant.person,'調查')).toThrow()
},90000)

test('中央限期提辦原省級案件，核對指定原件、原委派與實際任期，跨省無關者不得參加',()=>{
  const g=fresh(),{w}=g,p=member(g,ah),other=member(g,fj)
  w.player=p.person
  const c=incoming(g,ah,true),source=c.id+'/提辦'
  expect(agency(c)).toMatchObject({place:ah,kind:'行政監察'})
  // 受控兩期提辦期限。個案管轄仍由當期適用規則核對，缺批示時不派案。
  c.designation={kind:'行政監察',by:-1,to:-1,source,fromDay:firstDay(w.t),untilDay:firstDay(w.t+2)}
  const j=scope(g,c)
  expect(j.primary).toMatchObject({place:-1,designation:source,power:'調查'})
  c.routes.push({at:w.t,agency:j.primary,reason:'限期提辦',notes:j.notes})
  c.primary=j.primary.name
  expect(caseCandidates(g,c,'調查')).toEqual([])
  record(g,{id:source,kind:'提辦決定',text:'報准中央限期提辦。',actors:[unit(c.primary)],at:w.t,links:[c.origins[0].fact]})
  expect(caseCandidates(g,c,'調查')).toContain(member(g,center).person)
  expect(opening(g,c,other)).toBeUndefined()
  expect(()=>assignCase(g,c,other.person,'調查')).toThrow()
  const seat=acceptOpening(g,c,p.person,'申請協查')
  expect(seat).toMatchObject({project:true,until:w.t+2,place:ah})
  const signed=g.book.facts[seat.source]
  expect(signed.links).toContain(source)
  expect(signed.office).toMatchObject({holder:officer(p.person),from:p.term})
  const file=deskView(g).files[0]
  expect(inquiryView(g,file.id,file.version).actor).toBe(p.person)
  const unsealed=structuredClone(g),changed=structuredClone(g)
  unsealed.book.facts[seat.source].links=[c.origins[0].fact]
  changed.book.facts[seat.source].office!.from++
  for(const path of [unsealed,changed]){
    expect(teamDuty(path,path.cases.files[c.id],p.person)).toBeUndefined()
    expect(()=>inquiryView(path,file.id,file.version)).toThrow()
    teamTick(path)
    expect(()=>readFile(path,c.id,p.person)).toThrow()
  }
  const moved=structuredClone(g),world=moved.w
  world.t++
  const current=world.seats[p.seat],next=index(world).byPlace[fj].find(s=>s.grade===current.grade&&
    !!s.party===!!current.party&&holder(world,s,false)&&!inspectionPost(moved,s.person!))!
  const a=world.people[p.person],b=holder(world,next,false)!
  for(const [who,to,prior] of [[a,next,b],[b,current,a]] as const){
    who.terms.at(-1)!.to=world.t
    who.terms.push({seat:to.id,from:world.t,reason:'受控交流',predecessor:prior.id})
    who.seat=to.id;to.person=who.id
  }
  for(const who of [a,b])expect(()=>readFile(moved,c.id,who.id)).toThrow()
  expect(()=>inquiryView(moved,file.id,file.version)).toThrow()
  expect(moved.book.facts[seat.source]).toEqual(signed)
  w.t+=2
  expect(teamDuty(g,c,p.person)).toBeUndefined()
  expect(()=>inquiryView(g,file.id,file.version)).toThrow()
  expect(inspectionMission(g,p.person)).toBeUndefined()
  expect(()=>readFile(g,c.id,p.person)).toThrow()
},90000)

test('交別省承辦須有中央指定原件和接收機關，受指定方不能為自己提辦或單獨核章',()=>{
  const s=newSociety(25,undefined,true)
  // 2019 年在任名冊，單獨檢驗案件權限。沒有替新任者沿用其他年代的分工。
  s.w=initialize(25,960,undefined,true)
  initInspectionCareer(s)
  const c=incoming(s,ah,true),at=s.w.t,source='指定交辦'
  c.designation={kind:'國家監察',by:-1,to:fj,source,fromDay:firstDay(at),untilDay:firstDay(at+1)}
  const j=scope(s,c)
  expect(j.primary).toMatchObject({place:fj,designation:source,power:'調查'})
  c.routes.push({at,agency:j.primary,reason:'指定管轄',notes:j.notes})
  c.primary=j.primary.name
  const accept=unit(c.primary),issuer=unit('國家監察委員會')
  const actors=[issuer,accept]
  record(s,{id:source,kind:'指定管轄',at,text:'指定福建承辦。',actors,links:[c.origins[0].fact]},actors)
  const candidates=caseCandidates(s,c,'調查')
  expect(candidates.length).toBeGreaterThan(0)
  const original=s.book.facts[source]
  for(const patch of [{actors:[accept]},{actors:[issuer]},{kind:'提辦決定'}]){
    s.book.facts[source]={...original,...patch}
    expect(caseCandidates(s,c,'調查')).toEqual([])
    expect(()=>assignCase(s,c,candidates[0],'調查')).toThrow()
  }
  s.book.facts[source]=original
  const grant=assignCase(s,c,candidates[0],'調查')
  expect(teamDuty(s,c,grant.person)).toBe('調查')
  expect(grant.until).toBe(at+1)
  original.actors=[accept]
  expect(teamDuty(s,c,grant.person)).toBeUndefined()
},90000)
