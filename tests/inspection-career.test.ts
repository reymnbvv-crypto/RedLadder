import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {delegate,duty,openFile} from '../packages/career/events.ts'
import {salary} from '../packages/career/family.ts'
import {start} from '../packages/career/game.ts'
import {assignInspectionMission,assignInspectionSample,canJoin,eligibleInspectors,initInspectionCareer,
  inspectionCareerAction,inspectionCareerTick,inspectionCareerView,inspectionCredit,inspectionMission,inspectionPost,
  inspectionSampleCandidates,inspectors,releaseInspectionMission,type InspectionAction} from '../packages/career/inspectionCareer.ts'
import type {Game} from '../packages/career/life.ts'
import {answerOffer,eligibility,leave,province,regions,staffStep} from '../packages/career/officials.ts'
import {hooks,me,town} from '../packages/career/society.ts'

let original:string
beforeAll(()=>{
  // 還原到報到分工前，讓各個年代的名冊在指定年月首次建立。
  const g=start({...defaults,year:1991,seed:229,party:true})
  for(const p of g.w.people){delete p.supervision;delete p.inspectionPay}
  delete g.inspectionCareer
  original=JSON.stringify(g)
},90000)
const fresh=():Game=>JSON.parse(original)
const view=(g:Game)=>inspectionCareerView(g,me(g).id)
function act(g:Game,mode:InspectionAction['mode'],fields:Partial<InspectionAction>={}){
  inspectionCareerAction(g,me(g).id,{type:'inspectionCareer',mode,...fields})
}
function tick(g:Game,n=1){
  for(let i=0;i<n;i++){
    g.w.t++
    inspectionCareerTick(g)
  }
}
const competent=(g:Game)=>Object.assign(me(g),{skill:98,integrity:98,trust:95,merit:96})

test('開局不重排原有席位、家庭與歷任，官職、職責及卷宗授權分列，未有黨員身分不可直接選任紀檢',()=>{
  const g=fresh(),w=g.w,id=me(g).id
  const baseline=[JSON.stringify(w.seats),JSON.stringify(w.people.map(p=>[p.id,p.terms])),JSON.stringify(g.families)]
  initInspectionCareer(g,'紀檢')
  expect([JSON.stringify(w.seats),JSON.stringify(w.people.map(p=>[p.id,p.terms])),JSON.stringify(g.families)]).toEqual(baseline)
  expect(inspectionPost(g,id)).toMatchObject({role:'承辦',track:'紀檢',qualified:false})
  expect(eligibleInspectors(g,'專案',town(g)).some(p=>p.person===id)).toBe(false)
  tick(g,2)
  expect(inspectionPost(g,id)?.qualified).toBe(true)
  expect(duty(g,'未經授權',id)).toBeUndefined()
  const b=fresh()
  me(b).party=false
  expect(()=>initInspectionCareer(b,'紀檢')).toThrow()
  expect(b.inspectionCareer).toBeUndefined()
  initInspectionCareer(b,'監察')
  expect(inspectionPost(b,me(b).id)?.kind).toBe('行政監察')
})

test('1979 年地方恢復期僅收轉，機關適用前不能提早調查或派駐',()=>{
  const g=start({...defaults,party:true,seed:229})
  expect(()=>initInspectionCareer(g,'監察')).toThrow()
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  expect(inspectors(g).every(p=>p.kind==='籌備'&&!p.qualified)).toBe(true)
  expect(eligibleInspectors(g,'專案',town(g))).toEqual([])
  g.w.t=24*(1982-1979)+17
  inspectionCareerTick(g)
  expect(inspectionPost(g,me(g).id)).toMatchObject({kind:'黨紀',qualified:true})
  expect(eligibleInspectors(g,'派駐',town(g))).toEqual([])
})

test('按當期在任幹部擇任，對照兩省不同機關與巡視巡察層級，同一人不可重疊參加任務',()=>{
  const g=fresh()
  initInspectionCareer(g)
  for(const place of regions){
    expect(inspectors(g,place.id).filter(p=>p.track==='紀檢'&&p.qualified).map(p=>p.role).sort())
      .toEqual(['調查','審理','承辦','主管'].sort())
    if(place.level==='county')expect(eligibleInspectors(g,'派駐',place.id).length).toBeGreaterThanOrEqual(2)
  }
  expect(eligibleInspectors(g,'巡視',province[0])).toEqual([])
  expect(eligibleInspectors(g,'巡察',0)).toEqual([])
  const [id]=inspectionSampleCandidates(g,0,'紀檢','調查')
  const selected=assignInspectionSample(g,id,'紀檢','調查')
  expect(selected).toEqual(inspectionPost(g,id))
  expect(()=>assignInspectionSample(g,id,'監察','主管')).toThrow()
  const name='巡查-1'
  assignInspectionMission(g,id,'專案',0,name,g.w.t+2)
  expect(inspectionMission(g,id)?.source).toBe(name)
  expect(canJoin(g,id,'專案',0)).toBe(false)
  expect(()=>assignInspectionMission(g,id,'專案',0,'第二組',g.w.t+5)).toThrow()
  expect(releaseInspectionMission(g,id,'另一組')).toBe(false)
  tick(g,2)
  expect(inspectionMission(g,id)).toBeUndefined()
  expect(canJoin(g,id,'專案',0)).toBe(true)
  openFile(g,'日常派案');g.cases.active.push('日常派案')
  delegate(g,'日常派案',id,'調查',g.w.t+4)
  expect(canJoin(g,id,'專案',0)).toBe(false)
})

test('同級競聘不跳過培訓和交接，任用複核前可撤回，競聘不直接改行政級別',()=>{
  const g=fresh(),p=competent(g),grade=p.grade
  initInspectionCareer(g,'紀檢')
  const before=JSON.stringify(g.inspectionCareer)
  expect(()=>act(g,'競聘',{role:'主管'})).toThrow()
  expect(JSON.stringify(g.inspectionCareer)).toBe(before)
  tick(g,2)
  act(g,'培訓')
  tick(g,22)
  const prior=inspectionPost(g,p.id)!
  act(g,'競聘',{role:'調查'})
  expect(g.inspectionCareer!.choices[0].pool.length).toBeGreaterThanOrEqual(2)
  act(g,'撤回')
  expect(inspectionPost(g,p.id)).toEqual(prior)
  act(g,'競聘',{role:'調查'})
  tick(g)
  expect(inspectionPost(g,p.id)).toEqual(prior)
  expect(()=>act(g,'撤回')).toThrow()
  tick(g)
  expect(inspectionPost(g,p.id)).toMatchObject({role:'調查',term:p.terms.at(-1)!.from})
  expect(p.grade).toBe(grade)
  expect(p.terms).toHaveLength(1)
})

test('轉入、調出及回歸都要真實交接，停權、退役或任期改變則即時喪失原分工',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  act(g,'培訓')
  tick(g,24)
  act(g,'轉入',{track:'監察'})
  expect(inspectionPost(g,p.id)).toBeUndefined()
  tick(g,2)
  expect(inspectionPost(g,p.id)?.kind).toBe('行政監察')
  tick(g,6)
  act(g,'調出')
  tick(g,2)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  tick(g,6)
  act(g,'回歸',{track:'紀檢'})
  tick(g,2)
  expect(inspectionPost(g,p.id)?.kind).toBe('黨紀')
  p.restrictions=[{scope:'履職',source:'處分',from:g.w.t,until:g.w.t+1}]
  expect(inspectionPost(g,p.id)).toBeUndefined()
  inspectionCareerTick(g)
  tick(g)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  expect(p.inspectionPay).toBeUndefined()
  const [first,second]=inspectors(g,0).map(x=>g.w.people[x.person])
  first.retire=g.w.t
  expect(inspectionPost(g,first.id)).toBeUndefined()
  g.w.t++
  leave(g.w,second)
  expect(inspectionPost(g,second.id)).toBeUndefined()
  inspectionCareerTick(g)
  expect(g.inspectionCareer!.profiles[second.id].terms.at(-1)?.until).toBe(g.w.t)
})

test('查實的辦案成果只記一次，年度考評與專業薪檔採實際履職年資，行政晉升仍查原資格',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  expect(inspectionCredit(g,p.id,'案卷-17','立功')).toBe(true)
  expect(inspectionCredit(g,p.id,'案卷-17','稱職')).toBe(false)
  tick(g,24)
  const file=g.inspectionCareer!.profiles[p.id],t=g.w.t
  expect(file.ratings[0]).toMatchObject({grade:'優秀',count:1})
  expect(file.band).toBe(1)
  expect(salary(p,t,town(g))).toBeGreaterThan(salary({...p,inspectionPay:undefined},t,town(g)))
  expect(p.results?.at(-1)?.[1]).toBe('紀檢監察')
  const seat=g.w.seats.find(s=>s.place===town(g)&&s.grade===1&&!s.party)!
  expect(eligibility(g.w,p.id,seat.id,t)).toContain('年資')
})

test('正式借調與跨省掛職沿用人事答覆，兩地原卷授權均依任期截止，回任不復活舊權限',()=>{
  for(const cross of [false,true]){
    const g=fresh(),p=competent(g),{w}=g,h=hooks(g,()=>{})
    initInspectionCareer(g,'紀檢')
    w.nextTour=w.t+96
    function next(){
      staffStep(w,w.t+1,h)
      inspectionCareerTick(g)
    }
    for(let i=0;i<24;i++)next()
    const initial=inspectionPost(g,p.id)!,home=town(g)
    const offer=view(g).options.map(v=>v.action).find(q=>q.mode==='交流'&&(province[q.place!]!==province[home])===cross)!
    expect(offer).toBeDefined()
    openFile(g,'原地方');g.cases.active.push('原地方')
    delegate(g,'原地方',p.id,'調查',w.t+100)
    inspectionCareerAction(g,p.id,offer)
    expect(w.offer?.kind).toBe(cross?'掛職':'借調')
    answerOffer(w,w.t,'accept',h)
    next()
    expect(inspectionPost(g,p.id)).toEqual(initial)
    next()
    const guest=inspectionPost(g,p.id)!
    expect(guest).toMatchObject({place:offer.place,tour:w.t,role:'承辦'})
    expect(g.book.files['原地方'].grants[0].until).toBe(w.t)
    expect(duty(g,'原地方',p.id)).toBeUndefined()
    openFile(g,'接收地');g.cases.active.push('接收地')
    delegate(g,'接收地',p.id,'調查',w.t+100)
    while(w.t<guest.until!)next()
    expect(town(g)).toBe(home)
    expect(inspectionPost(g,p.id)).toMatchObject({seat:initial.seat,term:initial.term,place:home})
    expect(inspectionPost(g,p.id)?.id).not.toBe(initial.id)
    expect(g.book.files['接收地'].grants[0].until).toBe(w.t)
    expect(duty(g,'原地方',p.id)).toBeUndefined()
    expect(duty(g,'接收地',p.id)).toBeUndefined()
  }
},30000)

test('提前撤回派駐、停權離崗或任務到期當期即撤掉專卷授權，解除限制也不恢復舊權',()=>{
  const g=fresh()
  initInspectionCareer(g)
  const members=eligibleInspectors(g,'派駐',town(g)).filter(v=>g.w.people[v.person].retire>g.w.t+6)
  for(const [i,kind] of ['撤回','停權','期滿'].entries()){
    const id=members[i].person,source='派駐-'+i
    openFile(g,source)
    assignInspectionMission(g,id,'派駐',town(g),source,g.w.t+2)
    delegate(g,source,id,'巡視',g.w.t+24)
    expect(duty(g,source,id)).toBe('巡視')
    if(kind==='撤回')expect(releaseInspectionMission(g,id,source)).toBe(true)
    if(kind==='停權'){
      g.w.people[id].restrictions=[{scope:'履職',from:g.w.t,until:g.w.t+1,source:'問責'}]
      inspectionCareerTick(g)
    }
    if(kind==='期滿')tick(g,2)
    expect(g.book.files[source].grants[0].until).toBe(g.w.t)
    expect(inspectionMission(g,id)).toBeUndefined()
    expect(duty(g,source,id)).toBeUndefined()
  }
  for(let i=0;i<3;i++)expect(duty(g,'派駐-'+i,members[i].person)).toBeUndefined()
})

test('複核後交接前發生任用限制，保留原行政職務及分工，不得以過期申請強行調任',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2);act(g,'培訓');tick(g,22)
  const original=inspectionPost(g,p.id)
  act(g,'競聘',{role:'調查'})
  tick(g)
  expect(g.inspectionCareer!.choices[0].winner).toBe(p.id)
  p.restrictions=[{scope:'任用',from:g.w.t,until:g.w.t+30,source:'暫停考察'}]
  tick(g)
  expect(inspectionPost(g,p.id)).toEqual(original)
  expect(g.inspectionCareer!.choices).toHaveLength(0)
  const before=JSON.stringify(g.inspectionCareer)
  expect(()=>act(g,'競聘',{role:'調查'})).toThrow()
  expect(JSON.stringify(g.inspectionCareer)).toBe(before)
})

test('2022 年後監察官另核學歷和職前程序，巡視巡察不得跨級派人',()=>{
  const g=fresh(),w=g.w
  w.t=24*(2023-1979)
  for(const p of w.people)if(p.seat!==null){
    p.retire=w.t+72;p.training=6;p.education='大學'
  }
  initInspectionCareer(g)
  const state=inspectors(g,0).filter(x=>x.kind==='國家監察')
  expect(state).toHaveLength(5)
  expect(state.every(r=>!r.qualified)).toBe(true)
  expect(inspectionSampleCandidates(g,0,'監察','主管')).toEqual([])
  tick(g,2)
  expect(inspectors(g,0).filter(x=>x.kind==='國家監察'&&x.qualified).length).toBeGreaterThanOrEqual(4)
  expect(eligibleInspectors(g,'巡視',0)).toHaveLength(0)
  expect(eligibleInspectors(g,'巡察',province[0])).toHaveLength(0)
  expect(eligibleInspectors(g,'巡視',province[0]).length).toBeGreaterThanOrEqual(3)
  expect(eligibleInspectors(g,'巡察',0).length).toBeGreaterThanOrEqual(2)
  expect(eligibleInspectors(g,'派駐',0).some(r=>r.role==='派駐')).toBe(true)
  expect(eligibleInspectors(g,'專案',0,g.w.t-1)).toEqual([])
})

test('施行前已任監察人員可另經培訓考核，新進者不能直接沿用學歷例外',()=>{
  const g=fresh(),w=g.w
  w.t=24*(2022-1979)-1
  for(const p of w.people)if(p.seat!==null){
    p.retire=w.t+72;p.training=6;p.education='大專';p.skill=90
  }
  initInspectionCareer(g)
  const [current]=inspectors(g,0).filter(x=>x.kind==='國家監察')
  expect(current.qualified).toBe(true)
  tick(g)
  expect(inspectionPost(g,current.person)?.qualified).toBe(false)
  tick(g,2)
  expect(inspectionPost(g,current.person)?.qualified).toBe(true)
  expect(inspectionSampleCandidates(g,0,'監察',current.role)).toEqual([current.person])
})

test('原人事考察和投票決定正式新任期，獲選前不生效，交接後須重新選任專職分工',()=>{
  const g=fresh(),p=competent(g),{w}=g,h=hooks(g,()=>{})
  initInspectionCareer(g,'紀檢')
  w.nextTour=w.t+240
  w.preference='主動爭取'
  const prior=p.seat,t=w.t
  for(let i=0;i<144&&p.grade===0;i++){
    if(w.offer)answerOffer(w,w.t,w.offer.kind==='提拔'?'accept':'defer',h)
    staffStep(w,w.t+1,h)
    inspectionCareerTick(g)
    if(i===72){
      const vacant=w.seats.find(a=>a.grade===1&&a.place===town(g)&&a.person!==null&&!a.party&&
        w.people[a.person!].terms.at(-1)!.from<w.t&&!eligibility(w,p.id,a.id,w.t+2))!
      if(vacant)leave(w,w.people[vacant.person!])
    }
  }
  expect(p.grade).toBe(1)
  expect(p.seat).not.toBe(prior)
  expect(p.terms.at(-1)).toMatchObject({reason:'提拔',from:w.t})
  expect(w.t-t).toBeGreaterThanOrEqual(72)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  expect(g.inspectionCareer!.profiles[p.id].terms.at(-1)).toMatchObject({seat:prior,until:w.t})
},30000)

test('原任調離，保留同缺合格名單至交接。尚未答覆的一般掛職不會取消已核准分工',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  act(g,'培訓')
  tick(g,22)
  act(g,'競聘',{role:'調查'})
  const c=g.inspectionCareer!.choices[0]
  const former=inspectors(g,c.place,c.role).find(post=>post.id===c.incumbent)!
  expect(c.pool.length).toBeGreaterThanOrEqual(3)
  leave(g.w,g.w.people[former.person])
  tick(g)
  expect(c.winner).toBe(p.id)
  expect(inspectors(g,c.place,c.role).some(post=>post.track===c.track)).toBe(false)
  const w=g.w
  w.offer={seat:p.seat!,kind:'掛職',reason:'另徵詢',start:c.start+2,decision:c.start+1,until:c.start+26,candidates:[p.id]}
  tick(g)
  expect(inspectionPost(g,p.id)?.role).toBe('調查')
  expect(w.offer?.kind).toBe('掛職')
  answerOffer(w,w.t,'defer',hooks(g,()=>{}))
  expect(inspectionPost(g,p.id)?.role).toBe('調查')
  expect(w.offer).toBeNull()
})
test('申請人本人答應先去交流或不再具備資格，原分工不強制交接',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  act(g,'培訓')
  tick(g,22)
  act(g,'競聘',{role:'調查'})
  const c=g.inspectionCareer!.choices[0],w=g.w
  w.offer={seat:p.seat!,kind:'借調',reason:'另徵詢',start:c.start+2,decision:c.start+1,until:c.start+14,candidates:[p.id]}
  tick(g)
  expect(c.winner).toBe(p.id)
  answerOffer(w,w.t,'accept',hooks(g,()=>{}))
  tick(g)
  expect(w.pendingTour?.kind).toBe('借調')
  expect(inspectionPost(g,p.id)?.role).toBe('承辦')
  expect(g.inspectionCareer!.choices).toHaveLength(0)
})
