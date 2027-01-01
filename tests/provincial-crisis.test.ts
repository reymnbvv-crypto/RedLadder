import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {crisisStep,crisisView} from '../packages/career/crisis.ts'
import {findings,investigate} from '../packages/career/evidence.ts'
import {known,officer,openWindow,record,schedule} from '../packages/career/events.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {fileRoutine,type Game} from '../packages/career/life.ts'
import {holder,index,prefecture,province,regionalProfile,type Seat} from '../packages/career/officials.ts'
import {me} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'
import {launch} from '../packages/career/works.ts'

let opening:string
beforeAll(()=>{opening=JSON.stringify(start({...defaults,year:1979,party:true,seed:1980}))},90000)
const fresh=():Game=>JSON.parse(opening)
const local=0,city=prefecture[local],area=province[local]
const event=(g:Game)=>g.crises![0]
const choose=(g:Game,mode:string)=>step(g,{type:'choose',id:'crisis-0-'+mode})
function desk(g:Game,place:number,grade:number,party=false){
  return index(g.w).byPlace[place].find(s=>!!s.party===party&&s.grade===grade&&s.field==='綜合'&&holder(g.w,s,false))!
}
// 只安排報到地及當值人。保留真實席位、當地財力、值班人手和任期供查驗。
function post(g:Game,seat:Seat){
  const {w}=g,p=me(g),old=w.seats[p.seat!],other=w.people[seat.person!]
  for(const [actor,next] of [[p,seat],[other,old]] as const){
    actor.terms.at(-1)!.to=w.t
    actor.terms.push({seat:next.id,from:w.t,reason:'平調'})
    actor.seat=next.id
    actor.grade=next.grade
    next.person=actor.id
  }
}
function warning(place=local,grade=3,party=false){
  const g=fresh()
  g.w.t=1
  post(g,desk(g,place,grade,party))
  // 單案對照固定同一場預警，不預填災損、後果、移送或考察結果。
  openWindow(g,'crisis/season',24)
  schedule(g,{id:'test-weather',day:firstDay(3),kind:'地方氣象預警',subject:String(local)})
  g.locals[local].safety=5
  return g
}
function until(g:Game,t:number){
  while(g.w.t<t){
    if(g.agenda.length)throw Error('待辦尚未處理')
    g.w.t++
    crisisStep(g)
  }
}

test('全國局按地方條件自然分季，年度不重抽，非經手人看不到地方內報，續讀後結果相同',()=>{
  const g=fresh()
  crisisStep(g)
  const alarms=g.book.calendar.filter(a=>a.kind==='地方氣象預警')
  expect(alarms.length).toBeGreaterThan(1)
  crisisStep(g)
  expect(g.book.calendar.filter(a=>a.kind==='地方氣象預警')).toEqual(alarms)
  until(g,12)
  const loaded:Game=JSON.parse(JSON.stringify(g))
  until(g,48)
  until(loaded,48)
  expect(g.crises).toEqual(loaded.crises)
  const first=g.crises!.filter(c=>c.from<24)
  expect(first).toHaveLength(alarms.length)
  expect(first.every(c=>c.phase==='closed'&&c.hazard===regionalProfile(c.place,c.from).hazard)).toBe(true)
  const provinces=g.crises!.filter(c=>c.from<48).map(c=>province[c.place])
  expect(new Set(provinces).size).toBe(provinces.length)
  expect(crisisView(g)).toEqual([])
  expect(me(g).results?.some(r=>r[4]==='危機處置')??false).toBe(false)
  const narrow=fresh()
  narrow.w.national=false
  until(narrow,24)
  expect(narrow.crises).toBeUndefined()
  expect(narrow.book.calendar.some(a=>a.kind==='地方氣象預警')).toBe(false)
},30000)

test('同地同季對照，預防、已驗收的相關工程與有實績的地市防護能減災，未完工及只撥款不能',()=>{
  function run(mode:string,work:'未驗收'|'通過'|'未過'='未驗收',execution=0){
    const g=warning(),p=me(g)
    const v=launch(g,local,3,p,1,undefined,true)
    if(work!=='未驗收'){v.done=2;v.pass=work==='通過'}
    if(execution){
      const s=desk(g,city,6),lead=desk(g,area,8)
      g.province={annual:[],projects:[{topic:'levee',owner:lead.person!,seat:lead.id,place:area,term:-49,
        from:-48,source:'舊防護計畫',id:0,cost:6,due:0,progress:100,state:'達標',lead:lead.id,
        operators:[],reviews:[],evidence:[],votes:[],requests:[{place:city,seat:s.id,applicant:s.person!,
          asked:6,grant:6,work:[{by:s.person!,at:0,method:'按期推進',change:execution}]}]}]}
    }
    until(g,4)
    const budget=g.locals[local].budget,energy=g.energy
    expect(pending(g)?.kind).toBe('重大危機')
    g.orders.施政='委託日常'
    fileRoutine(g)
    expect(()=>step(g,{type:'advance',ticks:48})).toThrow('決定')
    choose(g,mode)
    expect(g.locals[local].budget).toBe(budget-(mode==='fortify'?3:0))
    expect(g.energy).toBe(energy-(mode==='fortify'?5:0))
    expect(()=>choose(g,mode)).toThrow()
    until(g,5)
    return event(g).impact!
  }
  const base=run('warn'),prepared=run('fortify'),late=run('delay'),good=run('warn','通過')
  expect(prepared.households).toBeLessThan(base.households)
  expect(late.excess).toBeGreaterThan(0)
  expect(late.households-late.excess).toBe(base.households)
  expect(good.households).toBeLessThan(base.households)
  expect(good.works).toHaveLength(1)
  expect(run('warn','未過').households).toBe(base.households)
  expect(run('warn','未驗收',24).households).toBe(base.households)
  const protectedCity=run('warn','未驗收',98)
  expect(protectedCity.projects).toEqual([0])
  expect(protectedCity.households).toBeLessThan(base.households)
},30000)

test('省委聯防與省府撥款分辦，缺口不大不再追加，核撥只能動支本級可用財力',()=>{
  const planner=warning(area,8,true)
  until(planner,3)
  expect(pending(planner)?.options.map(o=>o.id)).toEqual(['crisis-0-joint','crisis-0-reserve','crisis-0-patrol'])
  choose(planner,'reserve')
  until(planner,10)
  expect(event(planner).acts.filter(x=>x.by===me(planner).id).map(x=>x.phase)).toEqual(['plan'])
  const small=warning(area,8)
  until(small,5)
  expect(event(small).remaining).toBeLessThan(400)
  until(small,10)
  expect(event(small).acts.some(x=>x.phase==='aid')).toBe(false)

  const g=warning(area,8)
  g.locals[local].budget=0
  g.locals[area].budget=6
  until(g,6)
  const c=event(g),before=c.remaining
  expect(before).toBeGreaterThanOrEqual(400)
  expect(pending(g)?.options[0].id).toBe('crisis-0-grant')
  g.locals[area].budget=0
  g.energy=0
  expect(pending(g)?.options.filter(o=>!o.disabled).map(o=>o.id)).toEqual(['crisis-0-coordinate'])
  expect(()=>choose(g,'grant')).toThrow()
  g.locals[area].budget=6
  g.energy=10
  const cityBudget=g.locals[city].budget
  choose(g,'grant')
  expect(c.acts.at(-1)).toMatchObject({phase:'aid',place:area,by:me(g).id,fund:6})
  expect(g.book.facts['crisis-0-aid'].office?.seat).toBe(g.w.seats[me(g).seat!].key)
  expect(c.remaining).toBeLessThan(before)
  expect(g.locals[area].budget).toBe(0)
  expect(g.locals[city].budget).toBe(cityBudget)
  expect(g.locals[local].budget).toBe(0)
  until(g,27)
  expect(c.impact!.households).toBe(c.relief+c.remaining)
  expect(c.file).toBeUndefined()
},30000)

test('同一場救援受帶隊人影響，送達後停職不得代換名義，無財力仍有合法預案',()=>{
  function response(skill:number,barred=false){
    const g=warning(local,4)
    until(g,5)
    const choice=pending(g)!.options.find(o=>o.id.startsWith('crisis-0-evacuate-'))!
    const id=Number(choice.id.split('-').at(-1)),leader=g.w.people[id]
    expect(choice.title).toContain(leader.name)
    leader.skill=skill
    if(barred){
      leader.restrictions=[{scope:'履職',from:5,source:'停職'}]
      expect(pending(g)?.options.find(o=>o.id===choice.id)?.disabled).toContain('迴避')
      expect(()=>step(g,{type:'choose',id:choice.id})).toThrow()
      g.energy=0;g.locals[local].budget=0
      choose(g,'standard')
      expect(event(g).acts.at(-1)?.crew).toBeUndefined()
    }else{
      step(g,{type:'choose',id:choice.id})
      expect(event(g).acts.at(-1)).toMatchObject({phase:'rescue',crew:id,by:me(g).id})
      expect(g.book.facts['crisis-0-rescue'].actors).toContain(officer(id))
    }
    return event(g).remaining
  }
  expect(response(90)).toBeLessThan(response(25))
  expect(response(90,true)).toBeGreaterThan(response(90))
},30000)

test('通報後新增申報迴避，原任不得續簽，實際接件人重新簽收後才可追查',()=>{
  const g=warning(),p=me(g)
  until(g,4)
  const c=event(g),prior=c.receipt!
  record(g,{id:'調整分工',at:g.w.t,kind:'申報迴避',actors:[officer(p.id)],text:'水源業務須迴避。'})
  g.w.businessPlans=[{source:'調整分工',mode:'申報迴避',seat:p.seat!,start:p.terms.at(-1)!.from,tour:false,
    duties:[{firm:'firm:other',places:[local],fields:['農業']}]}]
  expect(pending(g)?.options.map(o=>o.id)).toEqual(['crisis-0-handover'])
  expect(()=>choose(g,'delay')).toThrow()
  const energy=g.energy
  choose(g,'handover')
  const actor=c.acts.at(-1)!.by
  expect(actor).toBeDefined()
  expect(actor).not.toBe(p.id)
  expect(g.energy).toBe(energy)
  expect(g.book.facts[prior].subject).toBe(p.id)
  expect(g.book.facts[c.receipt!].subject).toBe(actor)
  expect(g.book.facts['crisis-0-guard'].links).toContain(c.receipt)
  until(g,27)
  expect(c.acts.some(a=>a.by===p.id)).toBe(false)
  expect(p.results?.some(r=>r[4]==='危機處置')??false).toBe(false)
  expect(known(g,officer(p.id),c.impact!.source)).toEqual([])
})

test('地市重建只由現任支付，全程重播、回查及考察不重複，用補強與分批處理比較長效',()=>{
  function result(strengthen:boolean){
    const g=warning(city,6)
    until(g,8)
    const budget=g.locals[city].budget,energy=g.energy
    expect(pending(g)?.title).toContain('善後重建')
    choose(g,strengthen?'strengthen':'patch')
    expect(g.energy).toBe(energy-(strengthen?5:0))
    expect(g.locals[city].budget).toBe(budget-(strengthen?5:0))
    const c=event(g),atRebuild=c.remaining
    until(g,27)
    expect(c.phase).toBe('closed')
    expect(crisisView(g).some(x=>x.label.includes('災後復驗'))).toBe(true)
    expect(c.remaining).toBeLessThanOrEqual(atRebuild)
    const stable=JSON.stringify(c)
    crisisStep(g)
    expect(JSON.stringify(c)).toBe(stable)
    expect(me(g).results?.filter(r=>r[4]==='危機處置')).toHaveLength(1)
    return {remaining:c.remaining,safety:g.locals[local].safety}
  }
  const durable=result(true),patch=result(false)
  expect(durable.safety).toBeGreaterThan(patch.safety)
  expect(durable.remaining).toBeLessThanOrEqual(patch.remaining)
})

test('壓報後跨地調任，原簽只能覆函，簽收、壓報、現場清冊和延誤戶數缺一不得認定失職',()=>{
  const g=warning(),p=me(g),old=g.w.seats[p.seat!].key
  until(g,4)
  choose(g,'delay')
  g.w.t=5
  post(g,desk(g,1,3))
  crisisStep(g)
  const c=event(g)
  expect(c.acts.find(a=>a.phase==='rescue')?.by).not.toBe(p.id)
  expect(known(g,officer(p.id),c.impact!.source)).toEqual([])
  until(g,10)
  const localBudget=g.locals[local].budget,newBudget=g.locals[1].budget
  expect(pending(g)?.options.map(o=>o.id)).toEqual(['crisis-0-attach','crisis-0-archive'])
  expect(pending(g)?.facts.some(x=>x.value.includes(p.name)&&x.value.includes('壓下警報'))).toBe(true)
  expect(()=>choose(g,'strengthen')).toThrow()
  choose(g,'attach')
  expect(g.locals[local].budget).toBe(localBudget)
  expect(g.locals[1].budget).toBe(newBudget)
  expect(g.book.facts['crisis-0-guard'].office?.seat).toBe(old)
  expect(g.book.facts['crisis-0-reply'].office).toBeUndefined()
  const file=g.cases.files[c.file!]
  expect(file.subjects).toEqual([p.id])
  expect(file.stage).toBe('受理')
  expect(findings(g,file)[0].liability).toBe('未證實')
  file.stage='調查'
  investigate(g,file,'現場')
  expect(findings(g,file)[0].liability).toBe('未證實')
  investigate(g,file,'職權')
  investigate(g,file,'反證')
  const verdict=()=>findings(g,file)[0]
  expect(verdict()).toMatchObject({liability:'失職',subject:p.id,conductAt:4,knownAt:4,grave:false,loss:0})
  const pieces=g.book.files[file.id].pieces
  for(const id of [c.receipt,'crisis-0-guard',c.impact!.source,'crisis-0-audit']){
    const item=Object.values(pieces).find(r=>r.fact===id&&r.kind==='原件')!
    delete pieces[item.id]
    expect(verdict().liability).not.toBe('失職')
    pieces[item.id]=item
  }
  const report=g.book.facts['crisis-0-audit']
  report.conduct!.affected=0
  expect(verdict().liability).not.toBe('失職')
  report.conduct!.affected=c.impact!.excess
  expect(verdict().liability).toBe('失職')
  until(g,27)
  // 後來的覆函沒有現場職權。第 27 期復驗，第 4 期原簽才是經手日。
  expect(p.results?.at(-1)).toEqual([27,'農業',false,true,'危機處置',4])
})
