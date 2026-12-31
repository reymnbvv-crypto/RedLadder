import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {approachStep} from '../packages/career/approach.ts'
import {parseAction,start,step,visiting} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {closePledges,contactActions,network,recordTie,visibleNetwork,workFor,workOrders} from '../packages/career/network.ts'
import {boss,holder,index} from '../packages/career/officials.ts'
import {exitView} from '../packages/career/separation.ts'
import {me,meet,town} from '../packages/career/society.ts'
import {date} from '../packages/career/time.ts'
import {dossier} from '../packages/career/view.ts'

let base:Game
beforeAll(()=>{base=start(defaults)},60000)
const fresh=()=>structuredClone(base)
const manager=(g:Game)=>boss(g.w,me(g).id)!
const receive=(g:Game)=>step(g,{type:'visit',id:manager(g).id,intent:'承接要務'})
function two(g:Game){
  receive(g)
  const other=index(g.w).byPlace[town(g)].find(s=>s.grade>me(g).grade&&s.person!==manager(g).id&&holder(g.w,s,false))!.person!
  step(g,{type:'visit',id:other,intent:'承接要務'})
  step(g,{type:'plan',focus:'主持工作',schedule:[]})
}

test('來訪後僅依約支持原對象可免再約，不能重複、透支或替另一人順便出面',()=>{
  const g=fresh()
  // 保留本局人選，指定抽到兩名同級者來訪的一輪。
  g.contacts=index(g.w).byPlace[town(g)].flatMap(s=>s.person!==g.w.player&&s.grade===0&&holder(g.w,s,false)?[s.person!]:[])
  network(g).lastVisit=-72
  for(let seed=0;seed<12;seed++){
    g.w.seed=seed
    approachStep(g)
    if(g.agenda[0]?.options[1].id.startsWith('approach-back-'))break
    g.agenda=[];network(g).lastVisit=-72
  }
  const choice=g.agenda[0].options[1].id
  const [, ,person,opponent]=choice.split('-'),id=+person,rival=+opponent
  meet(g,id,'請益',1)
  step(g,{type:'choose',id:choice})
  const pact=visibleNetwork(g).appointment!
  expect(pact).toMatchObject({person:id,rival,action:'公開支持',kept:false,paused:false})
  expect(visibleNetwork(g).promises[0].value).toContain(date(pact.due-1))
  expect(dossier(g,id)).toMatchObject({canVisit:false,fulfillment:'公開支持'})
  expect(()=>step(g,{type:'visit',id,intent:'合作'})).toThrow('兩個月')
  const limited=fresh()
  // 以同局已知同事測推薦，讓本人職級高一級；不換戶籍或家庭主體。
  me(limited).grade++
  network(limited).promiseTo={id,action:'推薦',due:g.w.t+12}
  meet(limited,id,'共事',2)
  expect(visiting(limited,id,'公開支持')).toContain('兩個月')
  expect(visiting(limited,id,'推薦')).toBe('')
  step(limited,{type:'visit',id,intent:'推薦'})
  expect(limited.briefing).toContain('依約推薦')
  const energy=g.energy
  g.energy=4
  expect(()=>step(g,{type:'visit',id,intent:'公開支持'})).toThrow('休養')
  g.energy=energy
  step(g,{type:'visit',id,intent:'公開支持'})
  expect(g.energy).toBe(energy-5)
  expect(g.briefing).toContain('依約公開支持')
  expect(visibleNetwork(g).appointment?.kept).toBe(true)
  expect(visiting(g,id,'公開支持')).toContain('已接洽')
  expect(contactActions(g,rival).find(o=>o.id==='公開支持')?.confirm).toContain(pact.name)
  step(g,{type:'visit',id:rival,intent:'公開支持'})
  expect(g.briefing).toContain('約定落空')
  expect(visibleNetwork(g).appointment).toBeUndefined()
  expect(network(g).ties[id].events.at(-1)?.kind).toBe('失約')
})

test('交辦預估扣除接洽、照護、進修與低精力，指定優先只改分配順序，不變更原約或預支合作',()=>{
  const g=fresh()
  two(g)
  const original=JSON.stringify(g),[a,b]=workOrders(g)
  expect([a.next,b.next,a.eta,b.eta]).toEqual([1,0,g.w.t+3,g.w.t+5])
  expect(JSON.stringify(g)).toBe(original)
  expect(a.detail).toBeTruthy()
  expect(g.network?.ties[a.person].events.at(-1)?.detail).toContain(a.title)
  expect(()=>step(g,{type:'priority',key:'old'})).toThrow()
  const focus=parseAction({type:'priority',key:b.key})
  step(g,focus)
  expect(workOrders(g)[0]).toMatchObject({key:b.key,next:1,priority:true})
  expect(g.visits.length).toBe(2)
  const copy=structuredClone(g)
  step(copy,{type:'priority',key:''})
  expect(workOrders(copy)[0].key).toBe(a.key)
  copy.energy=8
  expect(workOrders(copy)[0].next).toBe(0)
  copy.energy=70
  copy.course={target:me(copy).training+1,due:copy.w.t+6}
  expect(workOrders(copy)[0].next).toBe(0)
  delete copy.course
  copy.promise=copy.w.t+6;copy.w.difficulty='寬鬆'
  expect(workOrders(copy)[0].next).toBe(0)
  step(g,{type:'advance',ticks:1})
  expect(network(g).pledges.map(o=>o.done)).toEqual([0,1])
  for(let i=0;i<6;i++)workFor(g)
  const shown=visibleNetwork(g),done=shown.orders.find(o=>o.key===b.key)!
  expect(done).toMatchObject({done:6,next:0,priority:false})
  expect(shown.promises.map(q=>q.person)).toEqual([a.person])
  expect(shown.directory.groups.find(v=>v.label==='人情與承諾')?.rows.find(r=>r.id===b.person)?.standing).toBe('等待交卷')
  expect(shown.orders[0].done).toBe(1)
  expect(()=>step(g,focus)).toThrow()
})

test('期限優先，重新指定後協辦人跟著該件工作，不挪用已具名的協辦安排',()=>{
  const g=fresh()
  two(g)
  network(g).pledges[1].due--
  const peer=index(g.w).byPlace[town(g)].find(s=>s.grade===0&&s.field===me(g).field&&s.person!==g.w.player&&holder(g.w,s,false))!.person!
  recordTie(g,peer,'請益','商量工作')
  const [earlier,later]=workOrders(g)
  expect(earlier.due).toBeLessThan(later.due)
  expect(earlier.assistants.map(o=>o.id)).toContain(peer)
  expect(workOrders(g,false)[0].assistants).toEqual([])
  step(g,{type:'priority',key:later.key})
  expect(workOrders(g)[0].assistants.map(o=>o.id)).toContain(peer)
  step(g,{type:'visit',id:peer,intent:'邀請協辦'})
  step(g,{type:'priority',key:''})
  workFor(g)
  expect(workOrders(g).map(o=>[o.key,o.done,o.partner])).toEqual([[earlier.key,1,undefined],[later.key,0,peer]])
})

test('停職保留原期限，復職後可繼續，期限屆至仍停職不誤罰；調任後交還未完成工作',()=>{
  const g=fresh()
  receive(g)
  const p=me(g),until=g.w.t+3,lines:string[]=[]
  p.restrictions=[{scope:'履職',from:g.w.t,until,source:'憑證'}]
  closePledges(g,text=>lines.push(text))
  expect(workOrders(g)[0]).toMatchObject({paused:true,next:0,forecast:0})
  expect(()=>step(g,{type:'priority',key:workOrders(g)[0].key})).toThrow('履職')
  const copy=structuredClone(g)
  me(copy).restrictions![0].until=until+6
  copy.w.t+=6
  closePledges(copy,text=>lines.push(text))
  expect(workOrders(copy)).toEqual([])
  expect(lines.pop()).toContain('未能復職')
  expect(me(copy).trust).toBe(p.trust)
  g.w.t=until
  closePledges(g,text=>lines.push(text))
  expect(workOrders(g)[0].paused).toBe(false)
  const seat=index(g.w).byPlace[1][0]
  p.assignment={from:until,until:until+10,place:1,kind:'掛職',seat:seat.id}
  closePledges(g,text=>lines.push(text))
  expect(workOrders(g)).toEqual([])
  expect(lines.pop()).toContain('移交')
})

test('提前退休交接當期，舊差事解除，已投入六格的工作保留交卷記錄',()=>{
  const g=start({...defaults,year:1991,route:'提前退休',seed:323})
  receive(g)
  const request=exitView(g).options.find(o=>o.action.mode==='提前退休')!.action
  step(g,request)
  for(const done of [true,false]){
    const branch=structuredClone(g)
    if(done)for(let i=0;i<6;i++)workFor(branch)
    step(branch,{type:'advance',ticks:1})
    step(branch,{type:'advance',ticks:1})
    expect(me(branch).seat).toBeNull()
    expect(visibleNetwork(branch).orders).toEqual([])
    expect(branch.log.some(m=>m.text.includes(done?'已完成並交卷':'解除原約定'))).toBe(true)
  }
},60000)
