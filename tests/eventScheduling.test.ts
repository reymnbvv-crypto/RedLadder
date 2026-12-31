import {createHash} from 'node:crypto'
import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {autonomousDeals} from '../packages/career/autonomy.ts'
import {beforeAdvance,drawEvent,known,officer,openWindow,record} from '../packages/career/events.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {enqueue,fileRoutine,orderAgenda,resolve,reviewProjects,scheduleEvents,type Game} from '../packages/career/life.ts'
import {holder,index,regionKey} from '../packages/career/officials.ts'
import {me,town} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'

test('機會按族分配，百倍題量與順序不改族別，空集合、零權重與未到期均不補抽',()=>{
  const row=(id:string,value:string)=>({id,weight:1,value})
  const engineering={id:'工程',weight:3,items:[row('work','工程')]}
  const personnel={id:'人事',weight:1,items:[row('candidate','人事')]}
  const expanded={...engineering,items:Array.from({length:100},(_,i)=>row('work'+i,'工程'))}
  const seen=new Set<string>()
  for(let t=0;t<240;t++){
    const w={seed:29,t}
    const draw=drawEvent(w,7,100,[engineering,personnel])
    expect(drawEvent(w,7,100,[personnel,expanded])).toBe(draw)
    seen.add(draw!)
  }
  expect(seen).toEqual(new Set(['人事','工程']))
  const w={seed:29,t:3}
  expect(drawEvent(w,7,100,[])).toBeUndefined()
  const pool=[{...engineering,weight:0},{...personnel,readyAt:4,items:[{...personnel.items[0],readyAt:5}]}]
  expect(drawEvent(w,7,100,pool)).toBeUndefined()
  expect(drawEvent({...w,t:4},7,100,pool)).toBeUndefined()
  expect(drawEvent({...w,t:5},7,100,pool)).toBe('人事')
})

let opening:string
beforeAll(()=>{opening=JSON.stringify(start({...defaults,party:true,seed:1980}))},30000)
const fresh=():Game=>JSON.parse(opening)
const digest=(g:Game)=>createHash('sha256').update(JSON.stringify(g)).digest('hex')
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
function signed(){
  const g=fresh()
  step(g,{type:'advance',ticks:1})
  choose(g,'work-0-0')
  return g
}
test('已送達才能排序，救援、本人期限、重大決策先於例行與回執，重讀不重開同一期機會',()=>{
  const g=fresh()
  for(const [kind,id] of [['施政復核','reviewed-work'],['施政','work-0-0'],['重大卷宗','major-0-0-0'],
    ['舊案','correct'],['舊案回訪','rescue-0'],['舊案','correct']]){
    enqueue(g,kind,id,'來文',[{id,title:'辦理',detail:'說明'}],[],g.agenda.length)
  }
  orderAgenda(g)
  orderAgenda(g)
  expect(g.agenda.map(a=>a.file)).toEqual([4,3,5,2,1,0])
  expect(openWindow(g,'本年接洽',1979)).toBe(true)
  const saved:Game=JSON.parse(JSON.stringify(g))
  expect(openWindow(saved,'本年接洽',1979)).toBe(false)
  expect(openWindow(saved,'本年接洽',1980)).toBe(true)
})

test('正常借調跨年收到原案，逐期、快轉、途中存讀及同版重播具有相同本人期限與後果',()=>{
  const play=(speed:number,reload=false)=>{
    let g=fresh()
    for(let i=0;i<64&&!g.ended;i++){
      const d=pending(g)
      if(d?.kind==='舊案')break
      if(!d)step(g,{type:'advance',ticks:speed})
      else{
        const id=d.options.find(o=>!o.disabled)!.id
        choose(g,id)
        if(reload&&id==='accept')g=JSON.parse(JSON.stringify(g))
      }
    }
    const v=g.projects[0],p=me(g)
    expect(p.assignment?.kind).toBe('借調')
    expect(g.w.t).toBe(v.due)
    expect(v.result).toBe('限期整改')
    expect(town(g)).not.toBe(v.place)
    const due=beforeAdvance(g,p.id)!
    expect(due).toMatchObject({personal:officer(v.owner),day:firstDay(v.due+1)-1,kind:'原經手人說明'})
    const review=g.book.facts[due.subject],original=g.book.facts[review.links![0]]
    expect(original.office).toMatchObject({seat:g.w.seats[v.seat].key,region:regionKey(v.place),holder:officer(p.id)})
    expect(known(g,officer(p.id),review.id,v.due-1)).toEqual([])
    expect(known(g,officer(p.id),review.id)).toHaveLength(1)
    expect(pending(g)?.facts.find(f=>f.key==='signed')?.value).toBe(original.text)
    expect(pending(g)?.options.map(o=>o.id)).toEqual(['correct','file-receipt'])
    expect(()=>step(g,{type:'advance',ticks:1})).toThrow('決定')
    expect(()=>choose(g,'field')).toThrow()
    const before=digest(g)
    scheduleEvents(g)
    reviewProjects(g)
    expect(digest(g)).toBe(before)
    const local={...g.locals[v.place]}
    choose(g,'correct')
    expect(beforeAdvance(g,p.id)).toBeUndefined()
    expect(g.book.facts[due.id]).toMatchObject({links:[review.id],kind:'舊案答覆',subject:v.owner})
    expect(g.book.facts[due.id].office).toBeUndefined()
    expect(g.locals[v.place]).toEqual(local)
    expect(v.amendment).toEqual({at:v.due,action:'correct'})
    expect(()=>choose(g,'correct')).toThrow()
    return digest(g)
  }
  expect(play(240,true)).toBe(play(1))
},30000)

test('跨地正式交接由接任者接卷，原任補件不改新任地，送達後停職也即時收回補救權',()=>{
  const g=signed(),p=me(g),v=g.projects[0],{w}=g
  const old=w.seats[v.seat]
  const next=index(w).byPlace[1].find(a=>a.grade===old.grade&&!a.party&&holder(w,a,false)&&w.people[a.person!].retire>v.due)!
  const successor=w.people[next.person!]
  for(const [person,seat] of [[p,next],[successor,old]] as const){
    person.terms.at(-1)!.to=v.due
    person.terms.push({seat:seat.id,from:v.due,reason:'平調'})
    seat.person=person.id
    person.seat=seat.id
  }
  w.t=v.due
  const local={...g.locals[next.place]}
  reviewProjects(g)
  expect(pending(g)?.body).toContain(successor.name+'接卷')
  expect(g.book.facts[beforeAdvance(g,p.id)!.subject].actors).toContain(officer(successor.id))
  expect(()=>resolve(g,'field')).toThrow('現任')
  choose(g,'correct')
  expect(g.locals[next.place]).toEqual(local)

  const same=signed(),actor=me(same)
  same.w.t=same.projects[0].due
  reviewProjects(same)
  expect(pending(same)?.options.some(o=>o.id==='field')).toBe(true)
  actor.restrictions=[{scope:'履職',from:same.w.t,source:'停職'}]
  expect(pending(same)?.options.map(o=>o.id)).toEqual(['correct','file-receipt'])
  expect(()=>resolve(same,'field')).toThrow('現任')
  choose(same,'file-receipt')
  expect(beforeAdvance(same,actor.id)).toBeUndefined()
})

test('申報迴避後不再派同業務，送達中的案件不可委辦、簽辦或在回查時補救',()=>{
  function recuse(g:Game){
    const p=me(g)
    record(g,{id:'調整分工',at:g.w.t,kind:'申報迴避',actors:[officer(p.id)],text:'申報農業分工迴避。'})
    g.w.businessPlans=[{source:'調整分工',mode:'申報迴避',seat:p.seat!,start:p.terms.at(-1)!.from,tour:false,
      duties:[{firm:'firm:other',places:[town(g)],fields:['農業']}]}]
  }
  const before=fresh()
  recuse(before)
  step(before,{type:'advance',ticks:1})
  expect(pending(before)?.topic).not.toBe('portfolio.0')
  const delivered=fresh()
  step(delivered,{type:'advance',ticks:1})
  recuse(delivered)
  delivered.orders.施政='委託日常'
  fileRoutine(delivered)
  const reply=pending(delivered)!
  expect(reply.options.map(o=>o.id)).toEqual(['notice-expired-work-0'])
  expect(()=>resolve(delivered,'work-0-0')).toThrow('迴避')
  choose(delivered,reply.options[0].id)
  expect(delivered.projects).toHaveLength(0)

  const g=signed(),owner=me(g)
  g.w.t=g.projects[0].due
  recuse(g)
  reviewProjects(g)
  expect(pending(g)?.options.map(o=>o.id)).toEqual(['correct','file-receipt'])
  expect(g.book.facts[beforeAdvance(g,owner.id)!.subject].actors).not.toContain(officer(owner.id))
  expect(()=>resolve(g,'field')).toThrow('現任')
  choose(g,'correct')
  expect(beforeAdvance(g,owner.id)).toBeUndefined()
})

test('全國自治每期只排一次，往來索引可從存檔重建，同一官員同年不重送同批設備',()=>{
  const g=fresh()
  const advance=(s:Game,to:number)=>{
    while(s.w.t<to){
      s.w.t++
      autonomousDeals(s)
      const size=s.deals.rows.length
      autonomousDeals(s)
      expect(s.deals.rows.length).toBe(size)
    }
  }
  advance(g,24)
  const copy:Game=JSON.parse(JSON.stringify(g))
  advance(g,72)
  advance(copy,72)
  expect(copy.deals.rows).toEqual(g.deals.rows)
  expect(g.deals.rows.length).toBeGreaterThan(0)
  const keys=g.deals.rows.filter(d=>d.target.kind==='資源分配').map(d=>
    [d.actor,Math.floor(d.at/24),d.target.place,d.target.field].join('/'))
  expect(new Set(keys).size).toBe(keys.length)
  expect(g.deals.rows.some(d=>[d.actor,d.broker,d.target.person].includes(me(g).id))).toBe(false)
})
