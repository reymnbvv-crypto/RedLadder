import {expect,test} from 'vitest'
import {defaults,entryTracks,origins} from '../packages/career/api.ts'
import {parseSetup,start,step} from '../packages/career/game.ts'
import {home,me,personPost,postHistory,town} from '../packages/career/society.ts'
import {addPlayer,answerOffer,boss,canRecommend,committee,eligibility,entryPlaces,index,isCentral,leave,local,province,recordResult,regionId,staffStep,type Hooks} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {policyView} from '../packages/career/policy.ts'
import {coordination} from '../packages/career/directives.ts'

const quiet:Hooks={newcomer:()=>{},family:()=>0,event:()=>{}}

test('入仕學歷、秘書黨籍及情境隔離由引擎複查',()=>{
  expect(()=>parseSetup({...defaults,entry:'領導秘書'})).toThrow('黨員')
  expect(()=>parseSetup({...defaults,entry:'省直機關',education:'中專'})).toThrow('大專')
  expect(()=>parseSetup({...defaults,entry:'中央機關',education:'大專'})).toThrow('大學')
  expect(()=>parseSetup({...defaults,entry:'中央機關',inspection:'紀檢',party:true})).toThrow('一般生涯')
  expect(()=>parseSetup({...defaults,entry:'省直機關',scenario:'policy'})).toThrow('一般生涯')
  expect(()=>parseSetup({...defaults,entry:'省長'})).toThrow()
  expect(()=>parseSetup({...defaults,entry:'中央機關',place:regionId('central')})).toThrow()
})
test.each(origins)('%i 機關與秘書報到保留縣籍和實任者，分工不附帶簽批權',year=>{
  const place=entryPlaces.at(-1)!.id
  const setup={...defaults,year,place,party:true,major:'中文' as const}
  const county=start(setup)
  expect(town(county)).toBe(place)
  const shape=(g:typeof county)=>g.w.seats.slice(0,-1).map(s=>s.person)
  for(const entry of entryTracks){
    const g=start({...setup,entry})
    const w=g.w,p=me(g),s=w.seats[p.seat!]
    expect(w.t).toBe(year===1979?0:300)
    expect(p.home).toBe(place)
    expect(home(g).home).toBe(town(g))
    expect(town(g)).toBe(entry==='中央機關'?regionId('central'):province[place])
    expect(shape(g)).toEqual(shape(county))
    expect(p.entered).toBe(g.joined)
    expect(p.terms).toEqual([{seat:s.id,reason:entry+'報到',from:g.joined}])
    expect(s.person).toBe(p.id)
    expect(p.grade).toBe(0)
    expect(s.chief||s.committee).toBeFalsy()
    expect(committee(w,town(g)).some(a=>a.id===p.id)).toBe(false)
    expect(postHistory(w,p)[0].value).toContain(entry+'報到')
    const lead=boss(w,p.id)!
    expect(canRecommend(w,lead.id,w.t)).toBe(false)
    if(entry==='中央機關'){
      expect(personPost(w,p)).toBe((year===1979?'教育部':'國家教育委員會')+'高等教育司辦事員')
      expect(coordination(g).advice).toContain('主管')
    }else{
      expect(policyView(g)).toMatchObject({role:'經辦調研',collective:false,members:[]})
      expect(policyView(g).advice).toContain('無分配公帑或指派下屬的權限')
    }
    if(entry==='領導秘書'){
      expect(lead.grade).toBeGreaterThanOrEqual(7)
      expect(g.contacts).toContain(lead.id)
      expect(g.circle.find(c=>c.id===lead.id)?.times).toBe(1)
      expect(g.log.find(l=>l.kind==='分工')?.text).toContain(lead.name)
    }
    step(g,{type:'advance',ticks:1})
    expect(w.t).toBe(g.joined+1)
  }
},180000)

test('秘書聯絡人隨實任變更，卸任不帶走秘書或授予原任的職權',()=>{
  const g=start({...defaults,party:true,entry:'領導秘書'})
  const {w}=g,p=me(g),seat=p.seat!,lead=boss(w,p.id)!
  w.t++
  leave(w,lead)
  expect(boss(w,p.id)?.id).not.toBe(lead.id)
  expect(w.seats[seat].person).toBe(p.id)
  expect(p.assignment).toBeUndefined()
  expect(policyView(g).collective).toBe(false)
})
test.each([false,true])('中央辦事員赴地方掛職及競爭副科實缺，核對是否有實績的差異（%s）',achieved=>{
  const w=initialize(103,0,undefined,true)
  const p=addPlayer(w,0,{...defaults,track:'中央機關',home:0,birth:-528,field:'農業',skill:78,trust:80})
  w.difficulty='標準'
  const origin=p.seat!
  w.t=23
  staffStep(w,24,quiet)
  expect(w.offer?.kind).toBe('掛職')
  expect(isCentral(w.seats[w.offer!.seat].place)).toBe(false)
  answerOffer(w,24,'defer',quiet)
  const s=index(w).byPlace[0].find(a=>local(a.place)&&a.grade===1&&!a.party&&a.field==='農業')!
  w.t=72
  if(achieved){
    p.merit=92
    for(const t of [12,34,55,67])recordResult(p,t,'農業',true,false)
  }
  leave(w,w.people[s.person!])
  w.aim={kind:'職位',key:'地方農業',place:0,seat:s.id,since:w.t,from:w.t,until:w.t+12}
  expect(eligibility(w,p.id,s.id,75)).toBe('')
  staffStep(w,73,quiet)
  expect(w.offer).toMatchObject({seat:s.id,kind:'提拔'})
  expect(w.seats[origin].person).toBe(p.id)
  answerOffer(w,73,'accept',quiet)
  staffStep(w,74,quiet)
  staffStep(w,75,quiet)
  if(!achieved){
    expect(s.person).not.toBeNull()
    expect(s.person).not.toBe(p.id)
    expect(p.seat).toBe(origin)
    return
  }
  expect(s.person).toBe(p.id)
  expect(p.terms.at(-1)).toMatchObject({seat:s.id,reason:'提拔',from:75})
  expect(w.seats[origin].opening?.previous).toBe(p.id)
})
