import {expect,test} from 'vitest'
import {staffStep} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {activeRegions,agencyName,baseRegions,boss,buildPosts,committee,conflictsInPost,entryPlaces,
  gradeName,holder,index,isCentral,local,newRegionalPosts,parentOf,placeName,places,postFrom,prefecture,province,
  provincial,regionActive,regionalReforms,regionId,regionKey,regions,title} from '../packages/career/officials/regions.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'

const tick=(ym:string)=>periodOf(civilDay(ym+'-01'))

test('新縣鍵與舊地市編號不會混用，額外報到縣按當期地名查直屬上級',()=>{
  expect(regions.slice(0,baseRegions.length)).toEqual(baseRegions)
  expect(entryPlaces.slice(0,places.length)).toEqual(places)
  expect(entryPlaces.some(r=>r.id===regionId('ah-chuzhou'))).toBe(false)
  expect(entryPlaces.slice(places.length).map(x=>x.key).sort())
    .toEqual(['gd-guangning','ln-zhangwu','sc-nanbu','sn-yanchang'])
  for(const place of entryPlaces){
    expect(regionId(place.key)).toBe(place.id)
    expect(local(place.id)).toBe(true)
    expect(parentOf(place.id)).toBe(prefecture[place.id])
    expect(parentOf(parentOf(place.id))).toBe(province[place.id])
    expect(provincial(province[place.id])).toBe(true)
  }
  const county=regionId('gd-guangning')
  expect(placeName(county,0)).toBe('廣東省肇慶地區廣寧縣')
  expect(placeName(county,300)).toBe('廣東省肇慶市廣寧縣')
  expect(regionalReforms(tick('1988-01'),true)).toContainEqual(expect.objectContaining({place:parentOf(county)}))
  expect(regionalReforms(tick('1988-01'))).toEqual([])
  const posts=buildPosts(undefined,true)
  const chief=posts.find(s=>s.place===parentOf(county)&&s.chief&&!s.party)!
  expect(title(chief,0)).toBe('行署專員')
  expect(title(chief,300)).toBe('市長')
  const clerk=posts.find(s=>s.place===regionId('sn-yanan')&&s.grade===0)!
  expect(title(clerk,0)).toBe('行署辦公室辦事員')
  expect(title(clerk,tick('1994-01'))).toBe('行署辦公室科員')
  expect(title(posts.find(s=>s.place===regionId('bj-haidian')&&s.chief&&!s.party)!,300)).toBe('區長')
})

test.each([[0,29],[300,30],[tick('2009-01'),31]])('第 %i 期的報到、調入、保留及未開放席分開判斷', (t,count)=>{
  const roster=activeRegions({t,national:true}),posts=buildPosts(undefined,true,t)
  const provinces=roster.filter(r=>provincial(r.id)&&!isCentral(r.id))
  expect(provinces).toHaveLength(count)
  expect(new Set(posts.map(s=>s.key)).size).toEqual(posts.length)
  expect(posts.every((s,id)=>s.id===id&&regionActive(s.place,t))).toBe(true)
  expect(posts.some(s=>s.place===regionId('nd')&&s.party&&s.chief)).toBe(false)
  expect(['zd','fz','xm','fd'].some(key=>roster.some(r=>r.key===key))).toBe(false)
  for(const c of entryPlaces)expect(posts.some(s=>s.place===c.id&&s.grade===0&&!s.party)).toBe(true)
  for(const {id,key,province:name} of provinces){
    const own=posts.filter(s=>s.place===id)
    const secretary=key==='gz'?tick('1989-01'):key==='xz'?tick('1993-01'):key==='cq'?tick('2012-04'):-Infinity
    expect(own.some(s=>s.grade===8&&s.party&&s.chief)).toBe(t>=secretary)
    expect(own.some(s=>s.grade===7&&!s.party)).toBe(true)
    expect(own.some(s=>s.grade===6&&!s.party)).toBe(true)
    const governor=key==='fj'?tick('2003-01'):key==='ln'?tick('2004-03'):-Infinity
    expect(own.some(s=>s.grade===8&&!s.party&&s.chief)).toBe(!name.endsWith('自治區')&&t>=governor)
    const district=roster.find(r=>province[r.id]===id&&r.level==='prefecture')!
    expect(posts.some(s=>s.place===district.id&&s.grade===6&&!s.party)).toBe(true)
  }
  const protectedPosts=buildPosts(['ln-fuxin'],true,t)
  expect(protectedPosts.some(s=>s.place===regionId('ln-fuxin')&&s.party&&s.chief)).toBe(false)
  expect(gradeName(7,t)).toBe('副省部級')
  expect(gradeName(8,t)).toBe('正省部級')
  expect(Math.max(...posts.map(s=>s.grade))).toBe(8)
})

test('核定履歷的同名唯一席留至記載末年或末月結束，書記與行政首長分開判斷',()=>{
  const reviewed=[
    ['gz','省委書記','1989-01'],['xz','自治區黨委書記','1993-01'],['cq','市委書記','2012-04'],
    ['jl','省委副書記','1996-01'],['fj','省委副書記','2003-01'],['fj','省長','2003-01'],
    ['ln','省委副書記','2004-03'],['ln','省長','2004-03'],['central','商務部部長','2007-12']
  ]
  for(const [key,role,opening] of reviewed){
    const t=tick(opening)
    const match=(at:number)=>buildPosts(undefined,true,at).filter(s=>s.place===regionId(key)&&title(s,at)===role)
    expect(match(t-1)).toHaveLength(0)
    const active=match(t)
    expect(active).toHaveLength(1)
    expect(postFrom(active[0])).toBe(t)
  }
  expect(buildPosts(undefined,true,tick('2005-07')).some(s=>s.agency==='commerce'&&s.grade===7)).toBe(true)
})

test('逐期建立新編制可重建完整名冊，沒有回填原任、重排舊編號或重複新增',()=>{
  const w=initialize(17,-120,undefined,true)
  const first=w.seats.map(s=>s.key)
  const hi=regionId('hi'),cq=regionId('cq')
  expect(index(w).byPlace[hi]).toEqual([])
  expect(index(w).byPlace[cq]).toEqual([])
  for(let t=w.t+1;t<=tick('2019-01');t++){
    w.t=t
    const newPosts=newRegionalPosts(w,t)
    if(!newPosts.length)continue
    expect(newPosts.every((s,i)=>s.id===w.seats.length+i&&s.person===null&&!s.opening)).toBe(true)
    if(newPosts.some(s=>province[s.place]===hi))expect(t).toBe(tick('1988-04'))
    for(const s of newPosts.filter(s=>province[s.place]===cq))
      expect(t).toBe(tick(s.place===cq&&s.chief&&s.party?'2012-04':'1997-06'))
    w.seats.push(...newPosts)
    expect(newRegionalPosts(w,t)).toEqual([])
  }
  expect(index(w).byPlace[hi].length).toBeGreaterThan(0)
  expect(index(w).byPlace[cq].length).toBeGreaterThan(0)
  expect(w.seats.slice(0,first.length).map(s=>s.key)).toEqual(first)
  expect(w.seats.map(s=>s.key).sort()).toEqual(buildPosts(undefined,true,w.t).map(s=>s.key).sort())
  expect(buildPosts().every(s=>baseRegions.some(r=>r.id===s.place))).toBe(true)
})

test.each([
  ['1987-12','1988-04','hi-haikou'],
  ['1996-12','1997-06','cq-yuzhong']
])('從 %s 跨年到 %s，新設 %s 書記席仍保留，市長、區長按期開缺',(from,opening,key)=>{
  const reserved=['hi-haikou','cq-yuzhong']
  const w=initialize(17,tick(from),reserved,true)
  const hooks={newcomer:()=>{},event:()=>{},family:()=>0}
  const t=tick(opening),place=regionId(key)
  while(w.t<t-1)staffStep(w,w.t+1,hooks)
  expect(index(w).byPlace[place]).toEqual([])
  const planned=newRegionalPosts(w,t)
  expect(planned.some(s=>s.place===place&&s.chief&&s.party)).toBe(false)
  expect(planned.some(s=>s.place===place&&s.chief&&!s.party)).toBe(true)
  staffStep(w,t,hooks)
  const roster=index(w).byPlace[place]
  expect(roster.some(s=>s.chief&&s.party)).toBe(false)
  expect(roster.find(s=>s.chief&&!s.party)?.opening?.since).toBe(t)
},30000)

test('同在中央仍按機關核對上級、代理、配偶迴避與議事名單',()=>{
  const w=initialize(351,0,undefined,true),central=regionId('central')
  const posts=index(w).byPlace[central]
  const head=posts.find(s=>s.agency==='finance'&&s.grade===8)!
  const deputy=posts.find(s=>s.agency==='finance'&&s.grade===7)!
  const outsider=posts.find(s=>s.agency==='education'&&s.grade===7)!
  expect(boss(w,deputy.person!)?.id).toBe(head.person)
  expect(conflictsInPost(w,head,deputy,w.t)).toBe(true)
  expect(conflictsInPost(w,head,outsider,w.t)).toBe(false)
  expect(committee(w,central)).toEqual([])
  expect(committee(w,central,head).map(p=>p.id)).toEqual([deputy.person,head.person])
  head.person=null
  head.opening={since:0,next:1,expires:6,agent:outsider.person}
  expect(holder(w,head)).toBeUndefined()
  expect(boss(w,deputy.person!)).toBeUndefined()
  head.opening.agent=deputy.person
  expect(holder(w,head)?.id).toBe(deputy.person)
  expect(committee(w,central,head).map(p=>p.id)).toEqual([deputy.person])
  const members=committee(w,regionId('gd'))
  expect(members.length).toBeGreaterThan(1)
  expect(members.every(p=>p.grade>=7&&regionKey(w.seats[p.seat!].place)==='gd')).toBe(true)
})

test('部委成立與改稱依業務線判讀，後來名稱不回填過去任期',()=>{
  const posts=buildPosts(undefined,true)
  const edu=posts.find(s=>s.agency==='education'&&s.grade===8)!
  expect(title(edu,0)).toBe('教育部部長')
  expect(title(edu,300)).toBe('國家教育委員會主任')
  expect(title(edu,tick('2009-01'))).toBe('教育部部長')
  expect(agencyName('supervision',0)).toBeUndefined()
  expect(agencyName('supervision',300)).toBe('監察部')
  expect(agencyName('supervision',tick('2018-04'))).toBe('國家監察委員會')
  expect(posts.some(s=>s.agency==='industry'||s.agency==='commerce')).toBe(false)
  expect(agencyName('planning',tick('2004-05'))).toBe('國家發展和改革委員會')
})
