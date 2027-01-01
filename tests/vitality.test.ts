import {beforeAll,expect,test} from 'vitest'
import scenes from '../data/scenarios/careerScenes.json' with {type:'json'}
import {defaults} from '../packages/career/api.ts'
import {known,officer,record,tenure,unit} from '../packages/career/events.ts'
import {start} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {death} from '../packages/career/mortality.ts'
import {mayHold,mayServe} from '../packages/career/officials/model.ts'
import {leave} from '../packages/career/officials.ts'
import {home,me} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'
import {
  answerVitality,diagnose,incapacitated,initVitality,newVitality,vitalityAction,
  vitalityDecision,vitalitySchema,vitalityTick,vitalityView,type VitalityAction
} from '../packages/career/vitality.ts'

let initial:string
beforeAll(()=>{
  const g=start({...defaults,married:true,party:true})
  initVitality(g)
  g.detail=[]
  g.circle=[]
  initial=JSON.stringify(g)
},45000)
const fresh=():Game=>JSON.parse(initial)
function tick(g:Game,rest=false){
  g.w.t++
  vitalityTick(g,rest)
}
const act=(g:Game,mode:VitalityAction['mode'])=>vitalityAction(g,{type:'vitality',mode})
function choice(g:Game,care:string){
  return vitalityDecision(g)!.options.find(o=>o.id.endsWith('-'+care))!
}
function critical(g:Game,kind?:'服刑'|'死緩'|'在押',injury=false){
  const p=me(g)
  if(kind)p.custody={kind,from:g.w.t,source:'原裁判',until:g.w.t+48}
  // 相同重症、體質與治療計畫。判決和醫療轉歸分開建立。
  Object.assign(p.vital!,{constitution:42,habits:42,fatigue:25})
  diagnose(g,p.id,{condition:injury?'意外受傷':'腦血管疾病',severity:100})
  answerVitality(g,choice(g,'basic').id)
  for(let i=0;i<30&&!p.death;i++)tick(g)
  return p.death!
}

test('首次建立只建本人檔，重複初始化、檢視及同半月重算不重抽病情',()=>{
  const g=fresh(),who=me(g),original=JSON.stringify(who.vital)
  expect(g.w.people.filter(p=>p.vital).map(p=>p.id)).toEqual([who.id])
  expect(newVitality()).toEqual({due:{},records:[]})
  const plan=JSON.stringify(g.vitality)
  initVitality(g)
  vitalityView(g);vitalityDecision(g)
  expect(JSON.stringify(g.vitality)).toBe(plan)
  expect(JSON.stringify(who.vital)).toBe(original)
  tick(g)
  const after=JSON.stringify(g)
  vitalityTick(g)
  expect(JSON.stringify(g)).toBe(after)
  const other=g.w.people.find(p=>p.id!==who.id)!
  expect(()=>diagnose(g,who.id,{condition:'慢性病',severity:0})).toThrow()
  expect(()=>diagnose(g,who.id,{condition:'慢性病',severity:101})).toThrow()
  const source='他人材料'
  record(g,{id:source,actors:[officer(other.id)],subject:other.id,at:g.w.t,kind:'測試',text:'他人資料'})
  expect(()=>diagnose(g,who.id,{condition:'慢性病',severity:50,source})).toThrow()
})

test('自費轉診只扣一次，保留診斷和付款原件。久候與委託不代答重大醫療選擇',()=>{
  const g=fresh(),p=me(g),f=home(g)
  f.cash=200_000
  g.orders.家事='委託日常'
  diagnose(g,p.id,{condition:'呼吸道感染',severity:65})
  const origin=p.vital!.episode!.source,prompt=vitalityDecision(g)!,costly=choice(g,'hospital')
  expect(prompt.options.every(o=>o.id.startsWith('health-'))).toBe(true)
  expect(()=>act(g,'安排體檢')).toThrow()
  expect(()=>answerVitality(g,'health-unknown')).toThrow()
  const before=f.cash
  tick(g)
  expect(vitalityDecision(g)).toEqual(prompt)
  expect(f.cash).toBe(before)
  answerVitality(g,costly.id)
  expect(vitalityDecision(g)).toBeNull()
  const bill=Object.values(g.book.facts).filter(row=>row.kind==='醫療支出'&&row.links?.includes(origin))
  expect(bill).toHaveLength(1)
  expect(f.cash).toBe(before-bill[0].payment!.cents)
  expect(()=>answerVitality(g,costly.id)).toThrow()
  expect(f.cash).toBe(before-bill[0].payment!.cents)
  expect(()=>diagnose(g,p.id,{condition:'慢性病',severity:20})).toThrow()
})

test('餘額不足不借款、不代扣親屬私帳。體檢、作息、回診與冷卻期依當次資格',()=>{
  const g=fresh(),f=home(g),p=me(g)
  expect(vitalitySchema.safeParse({type:'vitality',mode:'安排體檢',cost:0}).success).toBe(false)
  f.cash=20_000
  const start=f.cash
  act(g,'安排體檢')
  expect(f.cash).toBeLessThan(start)
  expect(()=>act(g,'養成作息')).toThrow()
  tick(g)
  expect(()=>act(g,'安排體檢')).toThrow()
  const score=p.vital!.habits
  act(g,'養成作息')
  expect(p.vital!.habits).toBeGreaterThan(score)
  tick(g)
  expect(()=>act(g,'養成作息')).toThrow()
  f.cash=0
  const before={borrowed:f.debt,private:f.arrangement!.own}
  diagnose(g,p.id,{condition:'心血管疾病',severity:65})
  const hospital=choice(g,'hospital')
  expect(hospital.disabled).toBeTruthy()
  expect(()=>answerVitality(g,hospital.id)).toThrow()
  answerVitality(g,choice(g,'rest').id)
  expect(g.energy).toBeLessThanOrEqual(35)
  expect({borrowed:f.debt,private:f.arrangement!.own}).toEqual(before)
  expect(f.cash).toBe(0)
  tick(g)
  act(g,'按期回診')
  expect(()=>act(g,'按期回診')).toThrow()
})

test('傷後失能與復健只解除醫療限制，不免職、不替代病退、不撤銷另案任用限制',()=>{
  const g=fresh(),p=me(g),seat=p.seat
  home(g).cash=1_000_000
  p.restrictions=[{scope:'任用',from:g.w.t,source:'另案任用限制'}]
  Object.assign(p.vital!,{constitution:88,habits:80})
  diagnose(g,p.id,{condition:'意外受傷',severity:86})
  expect(incapacitated(g,p.id)).toBe(true)
  expect(mayServe(p,g.w.t)).toBe(false)
  answerVitality(g,choice(g,'hospital').id)
  for(let i=0;i<36&&incapacitated(g,p.id);i++){
    tick(g)
    if(incapacitated(g,p.id))act(g,'調養復健')
  }
  expect(p.death).toBeUndefined()
  expect(p.seat).toBe(seat)
  expect(incapacitated(g,p.id)).toBe(false)
  expect(mayServe(p,g.w.t)).toBe(true)
  expect(mayHold(p,g.w.t)).toBe(false)
  expect(g.vitality.records.some(r=>r.text.includes('恢復工作能力'))).toBe(true)
})

test('病故、意外與在押、服刑、死緩的病故都由同一登記結算，死亡後不再行動',()=>{
  const kinds=[undefined,'在押','服刑','死緩'] as const
  for(const [i,kind] of kinds.entries()){
    const g=fresh(),p=me(g),event=critical(g,kind)
    expect(event.cause).toBe(['因病早逝','在押病故','服刑病故','死緩期間病故'][i])
    const original=g.book.facts[event.source],last=original.links![0]
    expect(g.book.facts[last].kind).toBe('臨終診斷')
    expect(original.day).toBe(firstDay(g.w.t+1)-1)
    expect(p.seat).toBeNull()
    if(kind)expect(p.custody?.until).toBe(event.at)
    expect(g.ended).toBe(true)
    expect(vitalityDecision(g)).toBeNull()
    expect(vitalityView(g).options).toEqual([])
    expect(()=>act(g,'養成作息')).toThrow()
    expect(()=>diagnose(g,p.id,{condition:'慢性病',severity:55})).toThrow()
    expect(death(g,p.id,'不得重登',last)).toBe(false)
    tick(g)
    expect(p.death).toEqual(event)
    expect(Object.values(g.book.facts).filter(f=>f.kind==='死亡'&&f.subject===p.id)).toHaveLength(1)
  }
  expect(critical(fresh(),undefined,true).cause).toBe('意外死亡')
})

test('司法執行原件不由健康設定或未答醫療事項取代',()=>{
  const g=fresh(),p=me(g),source='執行結果'
  g.start.mortality='緩和'
  tick(g)
  diagnose(g,p.id,{condition:'腦血管疾病',severity:95})
  record(g,{id:source,kind:'司法執行',text:'執行結果',at:g.w.t,actors:[unit('法院')],subject:p.id})
  expect(death(g,p.id,'司法執行',source)).toBe(true)
  tick(g)
  expect(p.death?.cause).toBe('司法執行')
  expect(g.book.facts[p.death!.source].links).toEqual([source])
  expect(vitalityDecision(g)).toBeNull()
  expect(()=>answerVitality(g,'health-unknown')).toThrow()
  expect(g.vitality.records.some(r=>r.text.includes('未能救回'))).toBe(false)
})

test('早逝選項獨立於難度，年長者的同一病程不受早逝參數改變',()=>{
  function run(early:'緩和'|'標準'|'寫實',older=false,strict=false){
    const g=fresh()
    g.start.mortality=early
    g.start.difficulty=strict?'寫實':'寬鬆'
    g.w.difficulty=g.start.difficulty
    if(older)me(g).birth=g.w.t-24*78
    return critical(g).at
  }
  expect(run('標準')).toBe(run('標準',false,true))
  expect(run('緩和')).toBeGreaterThanOrEqual(run('標準'))
  expect(run('標準')).toBeGreaterThanOrEqual(run('寫實'))
  expect(run('緩和',true)).toBe(run('寫實',true))
})

test('自治人物按詳度與時點入列，離開詳細圈仍治療。個人畫面查不到他人的病歷',()=>{
  const g=fresh(),player=me(g)
  const [a,b]=g.w.people.filter(p=>p.id!==player.id&&p.id!==g.w.spouse&&p.retire>g.w.t+50)
  g.detail=[a.id]
  for(let i=0;i<6;i++)tick(g)
  expect(a.vital?.next).toBeDefined()
  expect(b.vital).toBeUndefined()
  g.detail=[]
  diagnose(g,a.id,{condition:'呼吸道感染',severity:18})
  const document=a.vital!.episode!.source
  expect(known(g,officer(player.id),document)).toEqual([])
  expect(known(g,officer(a.id),document)).toHaveLength(1)
  for(let i=0;i<36&&a.vital!.episode;i++)tick(g)
  expect(a.vital!.episode).toBeUndefined()
  expect(vitalityView(g).records.some(r=>r.text.includes('呼吸道感染'))).toBe(false)
})

test('退休後仍能就醫，按相同資料讀檔與重播產生同一病程和死亡登記',()=>{
  // 原雙省角色的自然死亡對照固定同一名冊，避免全國官員增減改變病程種子。
  const g=start({...defaults,married:true,party:true},undefined,'皖閩對照'),p=me(g)
  g.detail=[]
  g.circle=[]
  tick(g)
  leave(g.w,p)
  p.departure={reason:'退休',at:g.w.t}
  p.birth=g.w.t-110*24
  diagnose(g,p.id,{condition:'呼吸道感染',severity:10})
  act(g,'養成作息')
  const other=JSON.parse(JSON.stringify(g)) as Game
  for(const branch of [g,other]){
    for(let i=0;i<480&&!me(branch).death;i++){
      const q=vitalityDecision(branch)
      if(q)answerVitality(branch,q.options[0].id)
      tick(branch)
    }
  }
  expect(p.death?.cause).toBe('自然死亡')
  expect(me(other).death).toEqual(p.death)
  expect(other.vitality).toEqual(g.vitality)
  expect(me(other).vital).toEqual(p.vital)
  expect(g.book.facts[p.death!.source].kind).toBe('死亡')
})

test('持續過勞和休養調整改變負荷，首次健康檔不覆蓋既有精力上限',()=>{
  const active=fresh(),rested=fresh()
  for(const g of [active,rested]){g.energy=24;g.exhaustion=5;g.health=93}
  rested.focus='休養調整'
  initVitality(active)
  expect([active.energy,active.health]).toEqual([24,93])
  for(let i=0;i<6;i++){tick(active);tick(rested,true)}
  expect(me(active).vital!.fatigue).toBeGreaterThan(me(rested).vital!.fatigue)
  expect(me(rested).vital!.habits).toBeGreaterThan(me(active).vital!.habits)
})

test('在押者的醫療選擇不帶出自費住院或擅自外出、解除羈押的權限',()=>{
  const g=fresh(),p=me(g)
  const custody={kind:'在押' as const,from:g.w.t,until:g.w.t+18,source:'原件'}
  p.custody={...custody}
  diagnose(g,p.id,{condition:'腦血管疾病',severity:90})
  expect(choice(g,'hospital')).toBeUndefined()
  expect(choice(g,'rest')).toBeUndefined()
  const cash=home(g).cash
  answerVitality(g,choice(g,'consult').id)
  expect(p.custody).toEqual(custody)
  expect(p.vital!.episode?.treatment).toBe('院內會診')
  expect(home(g).cash).toBe(cash)
})

test('原案解除、另案仍在押，既有治療決定即時改為院內選項，體檢不扣家庭帳',()=>{
  const g=fresh(),p=me(g),t=g.w.t
  const held={kind:'在押' as const,from:t,until:t+3,source:'另案'}
  p.custody={...held,from:t-3,until:t,source:'已解除'}
  const cash=home(g).cash
  diagnose(g,p.id,{condition:'腦血管疾病',severity:90})
  const external=choice(g,'rest').id
  p.additionalCustody=[held]
  expect(choice(g,'hospital')).toBeUndefined()
  expect(()=>answerVitality(g,external)).toThrow()
  answerVitality(g,choice(g,'consult').id)
  expect(p.vital!.episode?.treatment).toBe('院內會診')
  expect(home(g).cash).toBe(cash)
  const h=fresh(),before=home(h).cash
  me(h).additionalCustody=[held]
  vitalityAction(h,{type:'vitality',mode:'安排體檢'})
  expect(home(h).cash).toBe(before)
})

test('無玩家時及雙職家庭試玩前史不為其他人物產生病歷，到期才開始健康推演',()=>{
  const g=fresh(),p=me(g)
  g.w.player=null
  delete p.vital
  g.vitality=newVitality()
  initVitality(g)
  tick(g)
  expect(g.vitality).toEqual(newVitality())
  expect(p.vital).toBeUndefined()
  g.w.player=p.id
  g.start.audition='雙職家庭'
  g.detail=[p.id+1,p.id-1]
  initVitality(g)
  while(g.w.t<scenes.reunion.t)tick(g)
  expect(g.w.people.filter(a=>a.vital).map(a=>a.id)).toEqual([p.id])
  expect(g.vitality.due).toEqual({[scenes.reunion.t+1]:[p.id]})
  expect(g.vitality.records).toHaveLength(0)
  tick(g)
  expect(me(g).vital?.last).toBe(scenes.reunion.t+1)
})

test('失能治療中的低精力不再算作持續過勞，已排定療程可逐步恢復',()=>{
  const g=fresh(),p=me(g),v=p.vital!
  g.energy=20
  g.exhaustion=8
  v.fatigue=35
  diagnose(g,p.id,{condition:'意外受傷',severity:85})
  answerVitality(g,choice(g,'rest').id)
  const before=v.fatigue
  tick(g)
  expect(v.fatigue).toBeLessThan(before)
  expect(g.energy).toBe(20)
  expect(v.disability).toBeDefined()
})

test('上任當期病故仍有一期履歷，立即停職出缺，同一死亡不可再登',()=>{
  const g=fresh(),p=me(g),seat=g.w.seats[p.seat!],t=g.w.t,term=p.terms.at(-1)!
  expect(term.from).toBe(t)
  expect(()=>leave(g.w,p)).toThrow()
  const day=firstDay(t+1)-1,source='臨終診斷'
  record(g,{id:source,subject:p.id,kind:'臨終診斷',text:'當期病故。',actors:[unit('醫療機構')],at:t,day})
  expect(()=>death(g,p.id,'因病早逝',source,day-1)).toThrow()
  expect(seat.person).toBe(p.id)
  expect(term.to).toBeUndefined()
  expect(death(g,p.id,'因病早逝',source,day)).toBe(true)
  expect(p.death?.at).toBe(t)
  expect(g.book.facts[p.death!.source]).toMatchObject({day,at:t,subject:p.id,links:[source]})
  expect(term.to).toBe(t+1)
  expect(p.seat).toBeNull()
  expect(seat.person).toBeNull()
  expect(seat.opening?.previous).toBe(p.id)
  expect(mayServe(p,t)).toBe(false)
  expect(death(g,p.id,'重登',source,day)).toBe(false)
  expect(g.w.pending.filter(id=>id===seat.id)).toHaveLength(1)
})

test('交接資格異常時禁止僅留下死亡原件，修復後可用同一診斷登記',()=>{
  const g=fresh(),p=me(g),seat=g.w.seats[p.seat!],t=g.w.t,source='未完成交接的診斷'
  record(g,{id:source,subject:p.id,kind:'臨終診斷',text:'當期病故。',actors:[unit('醫療機構')],at:t})
  seat.person=null
  expect(()=>death(g,p.id,'因病早逝',source)).toThrow()
  expect(p.death).toBeUndefined()
  expect(Object.values(g.book.facts).some(f=>f.subject===p.id&&f.kind==='死亡')).toBe(false)
  seat.person=p.id
  expect(death(g,p.id,'因病早逝',source)).toBe(true)
})

test('掛職當期病故立即交回職權，保留起訖可核對的交流紀錄',()=>{
  const g=fresh(),p=me(g)
  tick(g)
  const t=g.w.t,destination=g.w.seats.find(s=>s.id!==p.seat&&s.person!==null)!
  const current=destination.person
  p.assignment={kind:'掛職',seat:destination.id,place:destination.place,from:t,until:t+24}
  const source='掛職當期診斷'
  record(g,{id:source,subject:p.id,kind:'臨終診斷',text:'掛職期間病故。',actors:[unit('醫療機構')],at:t})
  expect(death(g,p.id,'因病早逝',source)).toBe(true)
  expect(p.assignment).toBeUndefined()
  expect(destination.person).toBe(current)
  expect(p.tours.at(-1)).toMatchObject({from:t,until:t+1,seat:destination.id})
  // 兼職與本職都覆蓋掛職首期，死亡當日即收權，不能再任職或辦案。
  expect(p.terms.at(-1)?.to).toBe(t+1)
  expect(tenure(g.w,p,t)?.tour).toBe(t)
  expect(p.seat).toBeNull()
  expect(mayServe(p,t)).toBe(false)
})
