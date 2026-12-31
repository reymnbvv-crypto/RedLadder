import {expect,test} from 'vitest'
import {createHash} from 'node:crypto'
import {defaults,edition,type Trial} from '../packages/career/api.ts'
import {biography,chapters} from '../packages/career/biography.ts'
import {journal,casesView} from '../packages/career/cases.ts'
import {estateAction,estateTime,estateView,settleEstate} from '../packages/career/estate.ts'
import {inform,officer,record,unit} from '../packages/career/events.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {mirrorNext} from '../packages/career/mirror.ts'
import {death} from '../packages/career/mortality.ts'
import {home,me} from '../packages/career/society.ts'
import {date,dayLabel,firstDay} from '../packages/career/time.ts'
import {trialNext} from '../packages/career/trial.ts'

const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
function retained(before:ReturnType<typeof biography>,after:ReturnType<typeof biography>){
  expect(after.sources.slice(0,before.sources.length)).toEqual(before.sources)
  before.chapters.forEach(({lines},index)=>expect(after.chapters[index].lines.slice(0,lines.length)).toEqual(lines))
}
function sample(trial:Trial){
  const g=start({...defaults,year:1991,scenario:'takeover',seed:323,trial})
  for(let n=0;n<90;n++){
    const a=trialNext(g,pending(g))
    if(!a)return g
    step(g,parseAction(a))
  }
  throw Error('未到達指定裁判節點')
}
test('傳記八卷和三評可逐條回查本人原件。編纂不推進世界、不增知情，傳言和內部調查不列入',()=>{
  const g=sample('上訴改判'),p=me(g)
  const c=Object.values(g.cases.files).find(x=>x.trial)!
  journal(g,c,'機關內議','待查的第三方內部材料')
  const id='家族秘密',who=officer(p.id)
  record(g,{id,at:g.w.t,kind:'來信',text:'未公開的診斷',actors:[unit('衛生所')],subject:p.id})
  inform(g,id,who,'傳聞','未核實的傳聞')
  g.vitality.records.push({source:id,at:g.w.t,text:'未核實的傳聞'})
  const before=digest(g),b=biography(g)
  expect(digest(g)).toBe(before)
  expect(b.edition).toBe(edition)
  expect(b.chapters.map(x=>x.title)).toEqual(chapters)
  expect(b.views.map(x=>x.title)).toEqual(['組織鑑定','百姓記憶','家庭評語'])
  const all=[...b.chapters.flatMap(x=>x.lines),...b.views]
  expect(all.length).toBeGreaterThan(10)
  for(const item of all){
    expect(item.refs.length).toBeGreaterThan(0)
    for(const ref of item.refs){
      expect(b.sources[ref-1].ref).toBe(ref)
      expect(b.sources[ref-1].original).toBeTruthy()
    }
  }
  expect(b.places.map(x=>x.ref)).toEqual(b.chapters[2].lines.map(l=>l.refs[0]))
  expect(b.places.length).toBeGreaterThan(0)
  const body=JSON.stringify(b)
  expect(body).toContain('死刑')
  expect(body).not.toMatch(/待查的第三方內部材料|未公開的診斷|未核實的傳聞|分標原圖|officer:|kin:|firm:|house:|unit:/)
  inform(g,id,who,'通知','僅通知回診時間。')
  const received=biography(g)
  expect(received.chapters[0].lines).toContainEqual(expect.objectContaining({text:'僅通知回診時間。',when:date(g.w.t)}))
  expect(JSON.stringify(received)).not.toMatch(/未公開的診斷|未核實的傳聞/)
  expect(trajectory(g)).toEqual(trajectory(JSON.parse(JSON.stringify(g))))
},150000)
function trajectory(g:Game){
  return [digest(biography(g)),digest(g.book),digest(pending(g))]
}
test('司法執行只觸發一次死亡與繼承。家族三十年分段重播，財產和裁判原件保留，身後無個人行動',()=>{
  const g=sample('死刑覆核'),p=me(g)
  expect(p.death).toBeUndefined()
  for(let i=0;i<90&&!g.ended;i++){
    const d=pending(g)
    step(g,d?{type:'choose',id:d.options.find(o=>!o.disabled)!.id}:{type:'advance',ticks:24})
  }
  expect(p.death?.cause).toBe('司法執行')
  const t=g.w.t,stamp=digest([p,g.cases,home(g)])
  expect(g.estate.settlement?.at).toBe(t)
  const original=digest(g),first=biography(g)
  settleEstate(g)
  expect(digest(g)).toBe(original)
  expect(pending(g)).toBeNull()
  expect(()=>step(g,{type:'advance',ticks:24})).toThrow('已故')
  expect(()=>step(g,{type:'vitality',mode:'養成作息'})).toThrow('已故')
  expect(trajectory(g)).toEqual(trajectory(JSON.parse(JSON.stringify(g))))
  const split:Game=JSON.parse(JSON.stringify(g))
  const advance=(years:number)=>step(split,parseAction({type:'after',years}))
  advance(1)
  advance(5)
  advance(10)
  const prior=digest(split)
  expect(()=>advance(3)).toThrow()
  expect(()=>advance(31)).toThrow()
  expect(digest(split)).toBe(prior)
  advance(30)
  step(g,{type:'after',years:30})
  expect(g.w.t).toBe(t)
  expect(estateTime(g)).toBe(t+720)
  expect(digest(g)).toBe(digest(split))
  expect(digest([p,g.cases,home(g)])).toBe(stamp)
  const b=biography(g)
  retained(first,b)
  expect(b.sources.filter(s=>s.register==='遺產管理人報表')).toHaveLength(1)
  expect(b.asOf).toBe(date(t+720))
  expect(b.lead).toContain('司法執行')
  expect(b.chapters[0].lines.filter(x=>x.kind==='死亡登記')).toHaveLength(1)
  expect(b.chapters[7].lines.some(l=>l.kind==='身後家族追記')).toBe(true)
},150000)

test('死亡當日只列提存，調解另按收件日追加。原件的日期、文字和編號均不因續記而變動',()=>{
  const g=start({...defaults,year:1991,married:true,background:'經商家庭'}),t=g.w.t
  const p=me(g),f=home(g),mother=g.kin.people.find(k=>k.role==='母親')!
  f.cash=100002;f.arrangement!.own=2000
  g.kin.people.find(k=>k.role==='父親')!.trust=21
  const will=estateView(g).options.find(o=>o.action.mode==='立遺囑'&&o.action.id===mother.id)!
  estateAction(g,will.action)
  const day=firstDay(t)+4,id='診斷證明'
  record(g,{id,day,at:t,subject:p.id,actors:[unit('醫院')],kind:'臨終診斷',text:'經搶救無效。'})
  death(g,p.id,'病故',id,day)
  const settlement=settleEstate(g),initial=biography(g)
  expect(casesView(g)).toMatchObject({agency:'原任職務待核',channels:[],measures:[],files:[]})
  expect(settlement.dispute).toBeDefined()
  expect(initial.sources.find(s=>s.register==='遺產管理人報表')?.when).toBe(dayLabel(day))
  expect(JSON.stringify(initial)).toContain('提存')
  expect(JSON.stringify(initial)).not.toContain('領回提存款')
  step(g,{type:'after',years:1})
  const later=biography(g)
  retained(initial,later)
  const resolved=g.estate.facts[settlement.dispute!.resolved!]
  expect(later.sources.filter(s=>s.register==='遺產管理人續報'&&s.original===resolved.text))
    .toEqual([expect.objectContaining({when:date(t+24)})])
  step(g,{type:'after',years:5})
  retained(later,biography(g))
},150000)

test('當期經辦原件不倒填後來的回查結論',()=>{
  const g=start(defaults),p=me(g),serial=777,seat=p.seat!,place=g.w.seats[seat].place
  const from=g.w.t-4,due=g.w.t
  g.projects.push({serial,place,from,due,id:0,seat,owner:p.id,supervisor:null,method:0,capacity:60,lead:true,result:'限期整改'})
  const report=biography(g),register='日常卷宗第 '+serial+' 號'
  const initial=report.sources.find(s=>s.register===register)!
  expect(initial.when).toBe(date(from))
  expect(initial.original).not.toContain('限期整改')
  expect(report.sources.find(s=>s.register===register+'回查')).toMatchObject({when:date(due),original:expect.stringContaining('限期整改')})
})

test('1995 年未查明身後管轄，已送達事項暫存，不能沿用後來職權或直接扣繼承款',()=>{
  const g=sample('重案申辯'),p=me(g),c=Object.values(g.cases.files).find(c=>c.trial)!
  const id='病故診斷',at=g.w.t
  record(g,{id,at,subject:p.id,actors:[unit('醫院')],kind:'臨終診斷',text:'經搶救無效。'})
  death(g,p.id,'病故',id)
  settleEstate(g)
  step(g,{type:'after',years:30})
  const r=g.estate.reviews!.find(r=>r.file===c.id)!
  expect(r.stage).toBe('暫存')
  expect(r.result?.pending).toBe(true)
  expect(g.estate.recoveries).toBeUndefined()
  expect(biography(g).chapters[6].lines.some(l=>l.kind==='身後待核')).toBe(true)
  expect(c.stage).toBe('申辯')
},150000)

test('2011 年申辯時病故，當期有權的黨紀機關依原證據辦結，遺產續核不越過繼承款',()=>{
  const g=start({...defaults,year:1991,seed:323,mirror:'代付當事人'})
  for(let n=0;n<80;n++){
    const a=mirrorNext(g,pending(g))
    if(!a)break
    step(g,a)
  }
  const p=me(g),c=Object.values(g.cases.files).find(c=>c.origins.some(o=>o.fact==='mirror-bill'))!
  const d=g.deals.rows.find(d=>d.id===c.origins[0].deal)!
  step(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  step(g,{type:'deal',id:d.id,mode:'履行',version:d.revision})
  for(let n=0;n<50&&c.stage!=='申辯';n++){
    const o=pending(g)?.options.find(o=>!o.disabled)
    step(g,o?{type:'choose',id:o.id}:{type:'advance',ticks:1})
  }
  expect(c.stage).toBe('申辯')
  journal(g,c,'未揭露的內部調查','另外兩位當事人單獨接受核查')
  const id='病故診斷',at=g.w.t
  record(g,{id,at,subject:p.id,actors:[unit('醫院')],kind:'臨終診斷',text:'經搶救無效。'})
  death(g,p.id,'病故',id)
  settleEstate(g)
  const before=digest([p,g.cases,g.book,home(g)]),copy:Game=JSON.parse(JSON.stringify(g)),initial=biography(g)
  expect(g.estate.reviews).toBeUndefined()
  step(g,{type:'after',years:1})
  const response=g.estate.reviews!.find(r=>r.file===c.id)!
  expect(response.stage).toBe('結案')
  expect(response.result?.at).toBeGreaterThan(at)
  expect(response.result?.claims.map(v=>v.original)).toContain(d.paid)
  const a=g.estate.recoveries![0],s=g.estate.settlement!
  expect(a.due).toBe(720000)
  expect(a.taken).toBeLessThanOrEqual(s.awards.reduce((n,r)=>n+r.cash,0)-s.reserved)
  const book=biography(g)
  retained(initial,book)
  const receipt=g.estate.facts[a.source]
  expect(book.sources.filter(s=>s.register==='遺產管理人續報'&&s.original===receipt.text))
    .toEqual([expect.objectContaining({when:date(a.at)})])
  expect(book.chapters[6].lines.some(l=>l.kind==='身後核結')).toBe(true)
  expect(JSON.stringify(book)).not.toContain('另外兩位當事人單獨接受核查')
  step(g,{type:'after',years:5})
  step(copy,{type:'after',years:5})
  expect(digest(g)).toBe(digest(copy))
  expect(digest([p,g.cases,g.book,home(g)])).toBe(before)
  expect(g.estate.recoveries).toHaveLength(1)
  expect(p.death?.cause).toBe('病故')
  expect(pending(g)).toBeNull()
},150000)
