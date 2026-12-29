import {expect,test} from 'vitest'
import {
  addPlayer,answerOffer,boss,canRecommend,createOffices,districtName,dutySeat,eligibility,gradeForecast,
  holder,index,matchPosts,places,retireTick,staffStep,title,type Hooks,type OfficeWorld,type Person
} from '../packages/career/officials.ts'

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
    if(p.entered-p.birth<18*24||p.terms.at(-1)?.to!==undefined&&p.seat!==null)throw Error('入職或卸任不合法')
    for(const a of p.terms){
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
  expect(w.seats.some(s=>s.title.includes('地委書記'))).toBe(false)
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
  expect(()=>staffStep(w,25,h)).toThrow('答覆')
  for(const a of ['defer','refuse'] as const){
    const copy=structuredClone(w)
    answerOffer(copy,24,a,silent)
    expect(copy.offer).toBeNull()
    expect(copy.people[p.id].trust).toBe(p.trust-(a==='refuse'?3:0))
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
  advance(w,310,h)
  const rejected=events.find(x=>x.kind==='落選')
  expect(rejected).toBeDefined()
  expect(p.terms[0].to).toBeGreaterThan(rejected!.t)
  expect(p.terms[1].assessed).toBeLessThan(p.terms[1].decided!)
  expect(p.terms[1].decided).toBeLessThan(p.terms[1].from)
  expect(p.tours.map(o=>o.kind)).toEqual(['借調','掛職'])
  for(const a of p.tours)expect(p.terms.some(x=>x.from>=a.from&&x.from<a.until)).toBe(false)
  const junior=index(w).byPlace[w.seats[p.seat!].place].find(s=>s.grade===0&&s.person!==null)!
  expect(canRecommend(w,junior.person!,w.t)).toBe(true)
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
},20000)
