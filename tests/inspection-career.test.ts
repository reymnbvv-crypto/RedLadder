import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {agency,lodge} from '../packages/career/cases.ts'
import {delegate,duty,openFile,readFile,record,unit} from '../packages/career/events.ts'
import {salary} from '../packages/career/family.ts'
import {pending,start,step,stopForNotice} from '../packages/career/game.ts'
import {assignInspectionMission,assignInspectionSample,canJoin,eligibleInspectors,initInspectionCareer,
  inspectionCareerAction,inspectionCareerTick,inspectionCareerView,inspectionCredit,inspectionMission,inspectionPost,
  inspectionSampleCandidates,inspectors,releaseInspectionMission,supervisorLabel,type InspectionAction} from '../packages/career/inspectionCareer.ts'
import type {Game} from '../packages/career/life.ts'
import {answerOffer,boss,eligibility,leave,parentOf,province,baseRegions,isCentral,staffStep} from '../packages/career/officials.ts'
import {deskView,supervisionTick} from '../packages/career/oversight.ts'
import {policyView,proposePolicy} from '../packages/career/policy.ts'
import {assignCase,opening,teamDuty,teamTick} from '../packages/career/taskforce.ts'
import {hooks,me,newSociety,town} from '../packages/career/society.ts'

let original:string
beforeAll(()=>{
  // 還原到報到分工前，讓各個年代的名冊在指定年月首次建立。
  const g=start({...defaults,year:1991,seed:229,party:true})
  for(const p of g.w.people){delete p.supervision;delete p.inspectionPay}
  delete g.inspectionCareer
  original=JSON.stringify(g)
},240000)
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
  const initial=policyView(g)
  expect(initial.inspection).toBe(true)
  expect(initial.role).toBe(view(g).title)
  expect(initial.advice).toContain('職前訓練至')
  expect(initial.history).toEqual([])
  expect(initial.topics).toEqual([])
  expect(eligibleInspectors(g,'專案',town(g)).some(p=>p.person===id)).toBe(false)
  tick(g,2)
  expect(inspectionPost(g,id)?.qualified).toBe(true)
  expect(policyView(g).advice).toContain('逐案授權')
  expect(policyView(g).topics).toEqual([])
  expect(duty(g,'未經授權',id)).toBeUndefined()
  const b=fresh()
  me(b).party=false
  expect(()=>initInspectionCareer(b,'紀檢')).toThrow()
  expect(b.inspectionCareer).toBeUndefined()
  initInspectionCareer(b,'監察')
  expect(inspectionPost(b,me(b).id)?.kind).toBe('行政監察')
  expect(policyView(b).advice).toContain('職前訓練至')
})

test('轉任紀檢監察與卸任後皆可回查地方舊卷，原案不能恢復提案權',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g)
  const local=policyView(g),topic=local.topics[0]
  expect(local.inspection).toBe(false)
  const action={type:'policy' as const,topic:topic.id,lead:p.id,fund:0}
  proposePolicy(g,action)
  step(g,{type:'choose',id:'mandate-vote-0'})
  for(let i=0;i<5;i++){act(g,'培訓');tick(g,2)}
  tick(g,14)
  act(g,'轉入',{track:'監察'})
  tick(g,2)
  const transferred=policyView(g)
  expect(transferred.inspection).toBe(true)
  expect(transferred.role).toBe(inspectionPost(g,p.id)?.title)
  expect(transferred.history[0]).toMatchObject({name:topic.name,current:false})
  expect(()=>proposePolicy(g,action)).toThrow('紀檢監察')
  leave(g.w,p)
  inspectionCareerTick(g)
  const former=policyView(g)
  expect(former.inspection).toBe(false)
  expect(former.role).toBe('離任回顧')
  expect(former.history).toEqual(transferred.history)
  expect(()=>proposePolicy(g,action)).toThrow('目前沒有在任職務')
})

test('本縣受訓承辦可自薦市級協查。當期僅一次匿名提示，核准後限卷核閱，跳過、改派或撤證失效',()=>{
  const g=fresh(),p=me(g),place=town(g)
  // 滁縣地區尚未改市時，行政監察交由省級承接。改市後直屬上級才可徵調本縣承辦。
  initInspectionCareer(g,'監察')
  tick(g,48)
  const at=g.w.t
  const subject=g.w.seats.find(o=>(o.chief||o.title.startsWith('副縣長'))&&!o.party&&o.place===place&&
    o.person!==null&&g.w.people[o.person].retire>at)!.person!
  const fact='本縣反映'
  record(g,{id:fact,kind:'正式反映',at,subject,actors:[unit('收件處')],text:'具體內容不得在申請前顯示。'})
  const c=lodge(g,{fact,cause:'舉報',issue:'利益交換',place,subject,at,mandatory:false})
  expect(agency(c)).toMatchObject({kind:'行政監察',place:parentOf(place)})
  expect(()=>assignCase(g,c,p.id,'調查')).toThrow()
  teamTick(g)
  supervisionTick(g);supervisionTick(g)
  const offers=deskView(g).offers
  expect(offers).toHaveLength(1)
  expect(g.log.filter(a=>a.kind==='辦案補缺')).toHaveLength(1)
  expect(stopForNotice(g)).toBe(true)
  g.orders.辦案='委託日常'
  expect(stopForNotice(g)).toBe(false)
  expect(offers[0].action.mode).toBe('申請協查')
  expect(JSON.stringify(offers)).not.toMatch(/file-|具體內容|利益交換/)
  expect(JSON.stringify(offers)).not.toContain(g.w.people[subject].name)
  expect(()=>readFile(g,c.id,p.id)).toThrow()
  const elsewhere=inspectors(g,province[place],'調查').find(x=>x.track==='監察')!
  expect(opening(g,c,elsewhere)).toBeUndefined()
  const stale=JSON.parse(JSON.stringify(g)) as Game
  tick(stale)
  expect(deskView(stale).offers).toHaveLength(0)
  expect(()=>step(stale,offers[0].action)).toThrow()
  step(g,offers[0].action)
  expect(teamDuty(g,c,p.id)).toBe('調查')
  expect(inspectionMission(g,p.id)?.kind).toBe('專案')
  expect(agency(c).place).toBe(parentOf(place))
  c.stage='初核'
  const actions=deskView(g).files[0].options.map(a=>a.action.mode)
  expect(actions).toContain('調閱')
  expect(actions).not.toContain('調取')
  expect(actions).not.toContain('談話')
  expect(actions).not.toContain('循款協查')
  const seat=c.team!.members.find(m=>m.person===p.id)!
  g.book.facts[seat.source].links=[]
  expect(teamDuty(g,c,p.id)).toBeUndefined()
  expect(deskView(g).files).toHaveLength(0)
  teamTick(g)
  expect(inspectionMission(g,p.id)).toBeUndefined()
  expect(()=>readFile(g,c.id,p.id)).toThrow()
},15000)

test('1979 年地方恢復期僅收轉，機關適用前不能提早調查或派駐',()=>{
  const g=start({...defaults,party:true,seed:229})
  expect(()=>initInspectionCareer(g,'監察')).toThrow()
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  const localPosts=inspectors(g).filter(p=>!isCentral(p.place))
  expect(localPosts.length).toBeGreaterThan(0)
  expect(localPosts.every(p=>p.kind==='籌備'&&!p.qualified)).toBe(true)
  expect(eligibleInspectors(g,'專案',town(g))).toEqual([])
  g.w.t=24*(1982-1979)+17
  inspectionCareerTick(g)
  expect(inspectionPost(g,me(g).id)).toMatchObject({kind:'黨紀',qualified:true})
  expect(eligibleInspectors(g,'派駐',town(g))).toEqual([])
})

test('按當期在任幹部擇任，對照兩省不同機關與巡視巡察層級，同一人不可重疊參加任務',()=>{
  const g=fresh()
  initInspectionCareer(g)
  for(const place of baseRegions){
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

test('同級競聘比較同案人選，滿足履歷條件仍可落選並保留原分工',()=>{
  // 原始報到履歷只完成必要培訓。後續勝出的交接分支另用績優人員。
  const g=fresh(),p=me(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2);act(g,'培訓');tick(g,22)
  const prior=inspectionPost(g,p.id)
  act(g,'競聘',{role:'調查'})
  const c=g.inspectionCareer!.choices[0]
  const mine=c.pool.find(r=>r.person===p.id)!
  const best=c.pool.toSorted((a,b)=>b.score-a.score||a.person-b.person)[0]
  expect(best.person).not.toBe(p.id)
  expect(best.score).toBeGreaterThanOrEqual(mine.score)
  tick(g)
  expect(c.winner).toBe(best.person)
  tick(g)
  expect(inspectionPost(g,p.id)).toEqual(prior)
  expect(g.inspectionCareer!.choices).toHaveLength(0)
})

// 下列交接分支使用同一名冊與培訓，另在第 334 期競逐。勝負仍由當次全體人選比較。
test('同級競聘不跳過培訓和交接，任用複核前可撤回，競聘不直接改行政級別',()=>{
  const g=fresh(),p=competent(g),grade=p.grade
  initInspectionCareer(g,'紀檢')
  const before=JSON.stringify(g.inspectionCareer)
  expect(()=>act(g,'競聘',{role:'主管'})).toThrow()
  expect(JSON.stringify(g.inspectionCareer)).toBe(before)
  tick(g,2)
  act(g,'培訓')
  tick(g,32)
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
  // 在首年留任期內完成五個月專業訓練。轉入與回歸均須經同級比較，不預先指派勝者。
  for(let i=0;i<5;i++){act(g,'培訓');tick(g,2)}
  tick(g,14)
  act(g,'轉入',{track:'監察'})
  const incoming=g.inspectionCareer!.choices[0]
  expect(incoming.pool.length).toBeGreaterThanOrEqual(2)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  tick(g)
  expect(incoming.winner).toBe(p.id)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  tick(g)
  expect(inspectionPost(g,p.id)?.kind).toBe('行政監察')
  tick(g,6)
  act(g,'調出')
  tick(g)
  expect(inspectionPost(g,p.id)?.kind).toBe('行政監察')
  tick(g)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  tick(g,6)
  act(g,'回歸',{track:'紀檢'})
  const returning=g.inspectionCareer!.choices[0]
  expect(returning.pool.length).toBeGreaterThanOrEqual(2)
  tick(g)
  expect(returning.winner).toBe(p.id)
  expect(inspectionPost(g,p.id)).toBeUndefined()
  tick(g)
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

test('同級選拔和專案派任按近一年辦案品質辦理，一卷重複核閱不加分，失誤期限屆滿再核',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  act(g,'培訓')
  tick(g,22)
  const score=()=>{
    act(g,'競聘',{role:'調查'})
    const result=g.inspectionCareer!.choices[0].pool[0].score
    act(g,'撤回')
    return result
  }
  const normal=score()
  expect(inspectionCredit(g,p.id,'查證甲','立功','補正錯誤','甲')).toBe(true)
  expect(inspectionCredit(g,p.id,'查證乙','立功','補正錯誤','甲')).toBe(false)
  expect(score()).toBeGreaterThan(normal)
  expect(canJoin(g,p.id,'專案',town(g))).toBe(true)
  expect(inspectionCredit(g,p.id,'包庇','失誤','不當介入','乙')).toBe(true)
  expect(score()).toBeLessThan(normal)
  expect(canJoin(g,p.id,'專案',town(g))).toBe(false)
  tick(g,24)
  expect(canJoin(g,p.id,'專案',town(g))).toBe(true)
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

test('人事徵詢先告知影響，交流到任才交卷。一般借調回任可申請延續原分工，不恢復舊案權限',()=>{
  const g=fresh(),p=competent(g),w=g.w,h=hooks(g,()=>{})
  initInspectionCareer(g,'紀檢')
  w.nextTour=w.t+96
  tick(g,2)
  act(g,'培訓')
  tick(g,32)
  act(g,'競聘',{role:'調查'})
  tick(g,8)
  const prior=inspectionPost(g,p.id)!,local=town(g)
  expect(prior.role).toBe('調查')
  const leader=inspectors(g,local,'主管').find(x=>x.track==='紀檢')!
  expect(leader.person).not.toBe(boss(w,p.id)?.id)
  expect(view(g).lead).toContain(w.people[leader.person].name)
  const target=view(g).options.find(v=>v.action.mode==='交流')!.action.place
  const seat=inspectors(g,target).find(q=>q.track==='紀檢'&&q.qualified&&w.people[q.person].grade>p.grade)!.seat
  const offer={reason:'人事徵詢',seat,decision:w.t+1,start:w.t+2,candidates:[p.id]}
  w.offer={...offer,kind:'提拔'}
  expect(pending(g)?.facts.find(f=>f.label==='紀檢監察分工')?.value).toContain('獲選到任')
  w.offer={...offer,kind:'借調',until:w.t+14}
  expect(pending(g)?.facts.find(f=>f.label==='紀檢監察分工')?.value).toContain('期滿')
  openFile(g,'原卷');g.cases.active.push('原卷')
  delegate(g,'原卷',p.id,'調查',w.t+100)
  answerOffer(w,w.t,'accept',h)
  function next(){staffStep(w,w.t+1,h);inspectionCareerTick(g)}
  next()
  expect(inspectionPost(g,p.id)).toEqual(prior)
  next()
  expect(view(g).post).toBeUndefined()
  expect(view(g).returnHint).toContain('一般交流')
  expect(view(g).options.some(o=>o.action.mode==='回歸')).toBe(false)
  expect(g.book.files['原卷'].grants[0].until).toBe(w.t)
  for(let i=0;i<12;i++)next()
  expect(p.assignment).toBeUndefined()
  expect(view(g).returnHint).toContain('重新選拔')
  act(g,'回歸',{track:'紀檢',role:'調查'})
  expect(view(g).post).toBeUndefined()
  tick(g,2)
  expect(view(g).post?.role).toBe('調查')
  expect(view(g).post?.id).not.toBe(prior.id)
  expect(duty(g,'原卷',p.id)).toBeUndefined()
},15000)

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
    expect(supervisorLabel(g,p.id,boss(w,p.id)!.id)).toBe('編制主管')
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
    expect(supervisorLabel(g,p.id,boss(w,p.id)!.id)).toBe('交流帶教')
    expect(view(g).lead).toContain('接收地業務主管')
    expect(view(g).detail.join('')).toContain('保留原編制')
    expect(g.book.files['原地方'].grants[0].until).toBe(w.t)
    expect(duty(g,'原地方',p.id)).toBeUndefined()
    openFile(g,'接收地');g.cases.active.push('接收地')
    delegate(g,'接收地',p.id,'調查',w.t+100)
    while(w.t<guest.until!)next()
    expect(town(g)).toBe(home)
    expect(supervisorLabel(g,p.id,boss(w,p.id)!.id)).toBe('編制主管')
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
  tick(g,2);act(g,'培訓');tick(g,32)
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
},120000)

test('原任調離，保留同缺合格名單至交接。尚未答覆的一般掛職不會取消已核准分工',()=>{
  const g=fresh(),p=competent(g)
  initInspectionCareer(g,'紀檢')
  tick(g,2)
  act(g,'培訓')
  tick(g,32)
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
  tick(g,32)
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

test('半月換期後在議決前核對專任限制，離開原職立刻交回當期身分',()=>{
  const g=newSociety(25,undefined,true),w=g.w
  w.t=288
  initInspectionCareer(g)
  const ps=inspectors(g).filter(q=>q.role==='主管').map(q=>w.people[q.person])
  expect(ps.length).toBeGreaterThan(0)
  const h=hooks(g,()=>{})
  let verified=0
  const check=h.reviewDuties!
  h.reviewDuties=()=>{
    check()
    for(const p of ps)if(inspectionPost(g,p.id)){
      expect(p.supervision?.at).toBe(w.t)
      verified++
    }
  }
  staffStep(w,289,h)
  expect(verified).toBeGreaterThan(0)
  const retained=ps.find(p=>inspectionPost(g,p.id)&&p.terms.at(-1)!.from<w.t)!
  leave(w,retained,'調任')
  expect(retained.supervision).toBeUndefined()
  expect(retained.inspectionPay).toBeUndefined()
  expect(inspectionPost(g,retained.id)).toBeUndefined()
  inspectionCareerTick(g)
  expect(g.inspectionCareer!.active[retained.id]).toBeUndefined()
})
