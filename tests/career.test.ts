import {expect,test} from 'vitest'
import {createHash} from 'node:crypto'
import {approved,rebuild} from '../tools/history/library.ts'
import {release} from '../tools/history/release.ts'
import {defaults,origins} from '../packages/career/api.ts'
import {boss,canRecommend,placeName} from '../packages/career/officials.ts'
import {home,me,newSociety,societyStep,town} from '../packages/career/society.ts'
import {pending,step,start,parseAction,parseSetup} from '../packages/career/game.ts'
import {display,dossier,findPeople} from '../packages/career/view.ts'
import centralCommittee from '../data/scenarios/centralCommittee.json' with {type:'json'}
import {rules} from '../packages/career/service.ts'
import type {Game} from '../packages/career/life.ts'
import {initInspectionCareer} from '../packages/career/inspectionCareer.ts'
import waterLinks from '../data/scenarios/waterLinks.json' with {type:'json'}
import {isoEnd} from '../packages/career/time.ts'

const book=release(rebuild(approved()))
const digest=(g:unknown)=>createHash('sha256').update(JSON.stringify(g)).digest('hex')
const copy=<T,>(g:T):T=>JSON.parse(JSON.stringify(g))
test('到任備忘可按任期略過，已接洽或已排人脈的上級不再重複提醒',()=>{
  const g=start(defaults),p=me(g),head=boss(g.w,p.id)!
  const advice=()=>display(g,book).advice
  expect(advice()?.visit?.id).toBe(head.id)
  expect(advice()?.proposal).toBeTruthy()
  const copy=structuredClone(g)
  step(copy,{type:'visit',id:head.id,intent:'請益'})
  expect(display(copy,book).advice?.visit).toBeUndefined()
  step(g,{type:'plan',focus:'主持工作',schedule:['實地調研','實地調研','經營人脈']})
  expect(advice()?.visit).toBeUndefined()
  expect(advice()?.proposal).toBeTruthy()
  const before=[g.w.t,g.energy,g.visits.length,p.merit,p.trust]
  step(g,parseAction({type:'dismissAdvice'}))
  expect(advice()).toBeUndefined()
  expect([g.w.t,g.energy,g.visits.length,p.merit,p.trust]).toEqual(before)
  p.terms.at(-1)!.from--
  expect(advice()?.proposal).toBeTruthy()
  advance(g)
  expect(pending(g)).toBeTruthy()
  expect(advice()).toBeUndefined()
})

test('委託限三種不重複的日常事務，拒絕越權或不完整日程',()=>{
  const plan={type:'plan',focus:'實地調研',schedule:['主持工作','經營人脈','實地調研']}
  expect(parseAction({...plan,pursuits:['爭取交流','爭取培訓','爭取升遷']})).toMatchObject(plan)
  for(const pursuits of [['推薦'],['承接要務'],['爭取交流','爭取交流']])
    expect(()=>parseAction({...plan,pursuits})).toThrow()
  expect(()=>parseAction({...plan,schedule:['主持工作']})).toThrow()
})

test('生涯的重播資料含水系連通表，配置變動時不能以舊資料接續',()=>{
  const {world}=rules(book)
  expect(world.waterLinks).toEqual(waterLinks)
  expect(digest(world)).not.toBe(digest({...world,waterLinks:undefined}))
})

const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const advance=(g:Game,ticks=240)=>step(g,{type:'advance',ticks})
const first=(g:Game)=>choose(g,pending(g)!.options.find(o=>!o.disabled)!.id)
function walk(g:Game,t:number,speed=240){
  while(!g.ended&&g.w.t<t){
    if(pending(g))first(g)
    else advance(g,Math.min(speed,t-g.w.t))
  }
}

test('正常生涯的重播資料包含中央委員席額及選任日程',()=>{
  const {world}=rules(book)
  expect(world.centralCommittee).toEqual(centralCommittee)
  expect(digest(world)).not.toBe(digest({...world,centralCommittee:undefined}))
})

test('開局核對入仕資格、未知指令與越界種子，兩個年代共用一份前史',()=>{
  expect(()=>parseSetup({...defaults,education:'研究生',age:20})).toThrow()
  expect(()=>parseSetup({...defaults,seed:-1})).toThrow()
  expect(()=>parseAction({type:'advance',ticks:0})).toThrow()
  expect(()=>parseAction({type:'choose',id:'accept',grade:5})).toThrow()
  const s=newSociety(58,undefined,true)
  for(let t=1;t<=300;t++)societyStep(s,t)
  initInspectionCareer(s)
  const g=rules(book).start({...defaults,seed:58,year:1991,place:-1,sex:'女',month:12})
  expect(g.w.t).toBe(300)
  expect(g.w.player).toBe(s.w.people.length)
  expect(digest(g.inspectionCareer)).toBe(digest(s.inspectionCareer))
  expect(digest(g.w.people.slice(0,-1))).toBe(digest(s.w.people))
  expect(digest(g.families.slice(0,-1))).toBe(digest(s.families))
  expect(display(g,book).me.age).toBe(22)
  expect(g.start.place).toBe(town(g))
  expect(g.start.place).toBeGreaterThanOrEqual(0)
},240000)

// 此組固定 1C 原局的具名人事和歷次落選。全國版另在 national-career、eventScheduling 與長局驗證。
for(const year of origins)test(year+' 皖閩原局十五年，快轉、查人、交接前讀檔和逐半月完全一致',()=>{
  const setup={...defaults,year,seed:year,party:true,married:true}
  let g=start(setup,undefined,'皖閩對照')
  const slow=start(setup,undefined,'皖閩對照')
  const stop=g.joined+360
  expect(display(g,book).news.every(r=>r.date<=isoEnd(g.joined))).toBe(true)
  advance(g)
  expect(g.w.t).toBe(g.joined+1)
  expect(pending(g)?.title).toBe(year===1979?'包產試點的名額':'災後第一筆周轉金')
  expect(()=>advance(g)).toThrow('決定')
  expect(()=>choose(g,'accept')).toThrow()
  first(g)
  const signed=copy(g.projects[0])
  advance(g)
  expect(g.w.offer?.kind).toBe('借調')
  const old=me(g).seat
  const branch=copy(g)
  choose(branch,'defer')
  walk(branch,g.w.t+4)
  expect(me(branch).assignment).toBeUndefined()
  expect(me(branch).seat).toBe(old)
  expect(dossier(g,me(g).id).terms).toHaveLength(1)
  choose(g,'accept')
  g=copy(g)
  advance(g)
  expect(g.w.t).toBe(g.joined+26)
  expect(me(g).seat).toBe(old)
  expect(me(g).assignment?.kind).toBe('借調')
  expect(pending(g)?.kind).toBe('交流')
  expect(display(g,book).me.terms[0].value).toContain('借調')
  const onward=g.w.people.find(p=>p.home>=9&&!g.contacts.includes(p.id)&&p.seat!==null)!
  const before=digest(g)
  dossier(g,onward.id)
  expect(findPeople(g,'凤阳').length).toBeGreaterThan(1)
  expect(digest(g)).toBe(before)
  // 以第一份生效的正式副職為準。借調、掛職期間不能代原單位推薦。
  while(!me(g).grade&&g.w.t<stop){
    if(pending(g))first(g)
    else advance(g,stop-g.w.t)
  }
  if(me(g).grade===0){
    // 滿十五年仍是科員，沒有更低的本地後輩能由本人推薦。
    expect(g.w.t).toBe(stop)
    expect(g.w.people.some(p=>canRecommend(g.w,p.id,g.w.t))).toBe(false)
  }else{
    expect(me(g).grade).toBe(1)
    const afterPromotion=copy(g)
    const junior=afterPromotion.w.people.find(p=>canRecommend(afterPromotion.w,p.id,afterPromotion.w.t))!
    expect(junior).toBeDefined()
    const posting=copy(junior.terms)
    step(afterPromotion,{type:'visit',id:junior.id,intent:'推薦'})
    expect(junior.recommend).toEqual({by:me(afterPromotion).id,at:afterPromotion.w.t})
    expect(junior.terms).toEqual(posting)
  }
  walk(g,stop)
  walk(slow,stop,1)
  expect(digest(g)).toBe(digest(slow))
  expect(g.projects[0]).toMatchObject(signed)
  expect(g.projects[0].result).toBeTruthy()
  expect(g.projects.length).toBeGreaterThanOrEqual(8)
  expect(g.log.filter(r=>r.kind==='年評')).toHaveLength(15)
  expect(me(g).tours.map(t=>t.kind)).toContain('掛職')
  if(me(g).grade)expect(me(g).terms[1].reason).toBe('提拔')
  expect(me(g).grade).toBe(me(g).terms.filter(x=>x.reason==='提拔').length)
  // 家計及紀檢會影響自治官員的交流與缺額，固定兩局的生效期、職級、異動與落選次數。
  expect(g.deals.rows.filter(d=>d.actor===me(g).id).every(d=>!d.agreed&&!d.intervention)).toBe(true)
  expect(g.deals.rows.some(d=>d.actor!==me(g).id&&d.intervention&&d.outcome)).toBe(true)
  expect({grade:me(g).grade,terms:me(g).terms.map(x=>[x.from,x.reason]),losses:g.log.filter(r=>r.kind==='落選').length})
    .toEqual(year===1979?
      {grade:3,terms:[[0,'報到'],[133,'提拔'],[249,'提拔'],[346,'提拔']],losses:4}:
      {grade:0,terms:[[300,'報到']],losses:12})
  const major=g.works.filter(v=>v.player?.consulted)
  expect(major).toHaveLength(Math.floor(g.projects.length/2))
  expect(new Set(major.map(v=>v.topic)).size).toBe(major.length)
  expect(g.log.some(r=>r.kind==='班子')).toBe(true)
  expect(home(g).annual.length).toBeGreaterThanOrEqual(15)
  expect(g.detail.length).toBeLessThanOrEqual(90)
  expect(g.contacts.length).toBeLessThanOrEqual(22)
  expect(display(g,book).news.at(0)?.kind).toBe('本局後續')
},720000)

test('異地上司到任時沿用過去的家庭帳與履歷，實際往來才會得知家事',()=>{
  const g=start({...defaults,year:1991,seed:1991,party:true,married:true})
  walk(g,324)
  const next=g.w.seats[g.w.offer!.seat].person!
  expect(g.contacts).not.toContain(next)
  const account=g.families[next]
  expect(account.annual.length).toBeGreaterThan(0)
  const history=copy(account.annual)
  const terms=dossier(g,next).terms
  expect(dossier(g,next).bio.some(f=>f.label==='家庭近況')).toBe(false)
  choose(g,'accept')
  advance(g)
  expect(boss(g.w,me(g).id)?.id).toBe(next)
  expect(g.families[next]).toBe(account)
  expect(g.families[next].annual.slice(0,history.length)).toEqual(history)
  expect(dossier(g,next).terms).toEqual(terms)
  expect(dossier(g,next).bio.some(f=>f.label==='目前意向')).toBe(true)
  first(g)
  step(g,{type:'visit',id:next,intent:'請益'})
  expect(()=>step(g,{type:'visit',id:next,intent:'合作'})).toThrow()
  walk(g,g.w.t+4)
  step(g,{type:'visit',id:next,intent:'合作'})
  expect(dossier(g,next).bio.find(f=>f.label==='家庭近況')).toBeDefined()
  expect(dossier(g,next)).not.toHaveProperty('cash')
  expect(g.w.people[next].links.at(-1)?.[2]).toBe(me(g).id)
},240000)

test('方針、入黨、婚姻、宴客及照護承諾有後果，最後一任到齡交接後繼續生活',()=>{
  const g=start(defaults)
  step(g,{type:'budget',budget:'節儉'})
  step(g,{type:'plan',focus:'進修培訓',schedule:[]})
  walk(g,48)
  expect(me(g).training).toBeGreaterThanOrEqual(24)
  expect(me(g).party).toBe(true)
  const guest=g.contacts.find(id=>id!==g.w.spouse&&g.w.people[id].seat!==null)!
  const trust=me(g).trust
  step(g,{type:'spend',id:'gather',guest})
  expect(g.reputation).toBe(1)
  expect(home(g).major.at(-1)?.beneficiary).toBe(g.w.people[guest].name)
  expect(g.network?.ties[guest].events.at(-1)?.kind).toBe('宴請')
  expect(me(g).trust).toBe(trust)
  expect(()=>step(g,{type:'spend',id:'gather'})).toThrow()
  walk(g,home(g).nextCare)
  while(pending(g)?.options[0].id!=='care'&&pending(g))first(g)
  choose(g,'care')
  step(g,{type:'plan',focus:'照顧家庭',schedule:[]})
  walk(g,g.promise)
  expect(g.log.some(r=>r.text.includes('依約完成長輩照護'))).toBe(true)
  // 任內升至省部級會重核到齡日。只在最新生效的日期辦退休，不可按舊排程提前退休。
  for(let changed=0;changed<3&&me(g).seat!==null;changed++){
    const due=me(g).retire
    walk(g,due)
    if(me(g).seat!==null){
      expect(me(g).retire).toBeGreaterThan(due)
      expect(me(g).grade).toBeGreaterThanOrEqual(7)
      expect(g.w.departures[me(g).retire]).toContain(me(g).id)
    }
  }
  expect(home(g).spouse).toBeTruthy()
  expect(g.ended).toBe(false)
  expect(me(g).seat).toBeNull()
  expect(g.w.t).toBe(me(g).retire)
  expect(g.log.some(x=>x.kind==='退休'&&x.text.includes(me(g).name))).toBe(true)
  expect(me(g).departure?.reason).toBe('退休')
  expect(me(g).pension?.permille).toBeGreaterThan(0)
  expect(()=>step(g,{type:'preference',value:'服從安排'})).toThrow('履職')
  walk(g,me(g).retire+4)
  expect(g.w.t).toBe(me(g).retire+4)
  const p=me(g),last=g.w.seats[p.terms.at(-1)!.seat]
  const pension=g.exit.entries.filter(e=>g.book.facts[e.source]?.kind==='退休待遇')
  expect(pension).toHaveLength(1)
  expect(p.pension?.place).toBe(last.place)
  expect(pension[0].text).toContain(placeName(last.place,p.retire)+'、服務 '+p.pension!.service+' 年')
  expect(g.book.facts[pension[0].source]).toMatchObject({subject:p.id,at:p.retire})
},720000)
