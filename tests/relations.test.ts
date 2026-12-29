import {beforeAll,expect,test} from 'vitest'
import {defaults,type Scenario} from '../packages/career/api.ts'
import {councilPromises,councilView,meetingPlace} from '../packages/career/council.ts'
import {type Group,underReview} from '../packages/career/directory.ts'
import {start,step,pending,visiting} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {coalition,contactActions,jointWork,network,political,recordTie,retiredGuide,speaker,visibleNetwork} from '../packages/career/network.ts'
import {boss,committee,holder,index} from '../packages/career/officials.ts'
import {sponsor} from '../packages/career/officials/appointments.ts'
import {me,meet,town,updateCircle} from '../packages/career/society.ts'

let initial:Game
beforeAll(()=>{initial=start(defaults)},60000)
const copy=()=>structuredClone(initial)
const scene=(scenario:Scenario)=>start({...defaults,year:1991,scenario})
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const rows=(g:Game,label:Group)=>visibleNetwork(g).directory.groups.find(group=>group.label===label)!.rows

test('名單以現任職務為準，直屬、後輩和參與議事分列，查閱不寫回世界',()=>{
  const g=copy(),{w}=g,p=me(g),lead=boss(w,p.id)!
  const before=JSON.stringify(g)
  expect(rows(g,'升遷關係人')[0]).toMatchObject({id:lead.id,role:expect.stringContaining('直屬上司'),next:expect.stringContaining('承接要務')})
  expect(rows(g,'下屬')).toEqual([])
  expect(rows(g,'競爭者').some(r=>r.standing==='僅推測')).toBe(true)
  for(const member of committee(w,town(g))){
    expect(rows(g,'領導班子').some(row=>row.id===member.id)).toBe(true)
  }
  expect(JSON.stringify(visibleNetwork(g))).not.toMatch(/"(?:help|score|verified|ambition|respect|trust|merit)"/)
  expect(JSON.stringify(g)).toBe(before)
  w.player=lead.id
  updateCircle(g)
  const staff=rows(g,'下屬')
  expect(staff.find(row=>row.id===p.id)).toMatchObject({role:'直屬下屬',next:expect.stringContaining('培養後進')})
  for(const row of staff.filter(row=>row.role==='直屬下屬'))expect(boss(w,row.id)?.id).toBe(lead.id)
  w.spouse=p.id
  expect(rows(g,'下屬').find(row=>row.id===p.id)?.next).toContain('迴避')
})

test('承接只記約定，交卷前不預支合作資歷或具名推薦',()=>{
  const g=copy(),p=me(g),o=boss(g.w,p.id)!
  step(g,{type:'visit',id:o.id,intent:'承接要務'})
  expect(rows(g,'升遷關係人')[0].next).toContain('再投入 6 個')
  expect(network(g).ties[o.id].work).toBe(0)
  expect(network(g).help[o.id]?.[p.id]).toBeUndefined()
  expect(visibleNetwork(g).people.find(x=>x.id===o.id)?.events[0].label).toContain('約定')
  expect(contactActions(g,o.id).find(x=>x.id==='爭取推薦')?.disabled).toContain('實際接觸')
})

test('共同提攜者須從援助來源反查，無須反向佔位，缺橫向、過期、有保留或卸任均不成立',()=>{
  const g=copy(),{w}=g,[a,b,c]=g.contacts
  const support=(from:number,to:number)=>political(g,from,to,'提攜','具名分功')
  for(let i=0;i<2;i++){
    support(c,a);support(c,b);w.t++
  }
  expect(coalition(g,b,a)).toBe(false)
  support(a,b)
  expect(coalition(g,b,a)).toBe(false)
  w.t++
  support(a,b)
  const n=network(g)
  expect(n.help[a][c]).toBeUndefined()
  expect(coalition(g,b,a)).toBe(true)
  expect(coalition(g,a,b)).toBe(false)
  expect(coalition(structuredClone(g),b,a)).toBe(true)
  n.help[c][a][2]=w.t-145
  expect(coalition(g,b,a)).toBe(false)
  n.help[c][a][2]=w.t
  n.help[c][a][3]=w.t+1
  expect(coalition(g,b,a)).toBe(false)
  w.t++
  expect(coalition(g,b,a)).toBe(true)
  w.people[c].retire=w.t
  expect(coalition(g,b,a)).toBe(false)
  expect(visibleNetwork(g).people).toEqual([])
})

test('同地任職和一次請益不算班底，舊部改投後會拒絕合作與背書，未涉入者不見內情',()=>{
  const g=copy(),{w}=g,ward=me(g),old=boss(w,ward.id)!
  const rival=index(w).byPlace[town(g)].map(seat=>holder(w,seat,false)).find(p=>p&&p.grade>ward.grade&&p!==old)!
  w.player=old.id
  updateCircle(g)
  recordTie(g,ward.id,'共事','同一單位')
  recordTie(g,ward.id,'請益','請教業務')
  expect(rows(g,'政治班底').find(r=>r.id===ward.id)).toBeUndefined()
  recordTie(g,ward.id,'提攜','分功具名')
  w.t++
  recordTie(g,ward.id,'合作','共同交卷')
  expect(speaker(g,ward.id,old.id)).toBeGreaterThan(0)
  rival.goal='培養後進'
  rival.links.push([w.t,'競逐',old.id])
  const away=structuredClone(g)
  away.w.player=null;away.contacts=[];away.network!.ties={}
  for(const branch of [g,away]){
    for(let i=0;i<2;i++){
      branch.w.t++
      jointWork(branch,branch.w.people[rival.id],branch.w.people[ward.id],true)
      if(i===0)expect(speaker(branch,ward.id,old.id)).toBeGreaterThanOrEqual(0)
    }
    expect(speaker(branch,ward.id,old.id)).toBeLessThan(0)
    expect(speaker(branch,ward.id,rival.id)).toBeGreaterThan(0)
  }
  expect(away.network?.ties).toEqual({})
  expect(contactActions(g,ward.id).find(o=>o.id==='培養後進')?.disabled).toContain('不願')
  expect(rows(g,'政治班底').find(r=>r.id===ward.id)).toMatchObject({role:'改投他人',next:expect.stringContaining(rival.name)})
  w.t+=24
  expect(rows(g,'政治班底').find(r=>r.id===ward.id)?.next).toContain('保留期已過')
})

test('徵詢不洩漏名單，待取得具名消息才列同案，當事人證實後升級，離開考察即撤下',()=>{
  const g=scene('review'),{w}=g,seat=underReview(w)!
  w.difficulty='寬鬆'
  const reported=()=>rows(g,'競爭者').filter(r=>['本人證實徵詢','傳聞同案'].includes(r.role))
  expect(reported()).toHaveLength(0)
  const member=committee(w,meetingPlace(seat))[0]
  meet(g,member.id,'當地工作聯繫')
  g.energy=29
  expect(()=>step(g,{type:'visit',id:member.id,intent:'探詢消息'})).toThrow('精力低於 30')
  expect(g.visits).toEqual([])
  g.energy=55
  step(g,{type:'visit',id:member.id,intent:'探詢消息'})
  expect(reported()).toHaveLength(1)
  const [row]=reported()
  expect(row).toMatchObject({role:'傳聞同案',standing:'待核實',source:expect.stringContaining(member.name)})
  expect(w.offer!.candidates).toContain(row.id)
  expect(visibleNetwork(g).signals.filter(r=>r.value.includes('接受徵詢'))).toHaveLength(1)
  meet(g,row.id,'同事介紹')
  step(g,{type:'visit',id:row.id,intent:'探詢消息'})
  expect(reported()[0]).toMatchObject({role:'本人證實徵詢',standing:'本人確認'})
  choose(g,'defer')
  expect(reported()).toHaveLength(0)
  expect(visibleNetwork(g).signals.some(v=>v.value.includes('徵詢'))).toBe(true)
},60000)

test('跨案承諾與議事簿共用同一筆當事人、標的與期限，實投前後同步，排除他人承諾',()=>{
  const g=scene('slate'),{w}=g
  const c=w.pending.map(i=>w.seats[i]).filter(s=>s.opening?.contest?.consult).sort((a,b)=>a.id-b.id)[0].opening!.contest!
  choose(g,'meeting-name-'+c.candidates.find(v=>v.id!==c.consult!.other)!.id)
  choose(g,'meeting-deal')
  choose(g,pending(g)!.options.find(o=>!o.disabled)!.id)
  const visible=visibleNetwork(g),pact=w.council!.promises.find(q=>q.by===w.player)!
  expect(visible.promises).toEqual(councilView(w)!.promises)
  const item=visible.promises.find(q=>q.person===pact.peer)!
  expect(item.value).toContain('待首案')
  expect(item.value).toContain(w.people[pact.name!].name)
  expect(item.value).toContain('至 ')
  expect(visible.people.find(o=>o.id===pact.peer)?.events.some(e=>e.label.includes('約定')&&e.value===item.value)).toBe(true)
  expect(rows(g,'人情與承諾').find(o=>o.id===pact.peer)?.next).toBe(item.value)
  choose(g,'meeting-name-'+pact.name)
  choose(g,'meeting-delay')
  choose(g,'meeting-auto')
  step(g,{type:'advance',ticks:1})
  const changed=visibleNetwork(g)
  expect(changed.promises).toEqual(councilPromises(w))
  expect(changed.promises.find(q=>q.person===pact.peer)?.value).toContain('待兌現')
  w.council!.promises=[{...pact,by:pact.name!}]
  expect(visibleNetwork(g).promises).toEqual([])
},60000)

test('退休老領導引薦仍在職的舊識，只開通接洽，不恢復原職權與推薦',()=>{
  const g=scene('retirement'),{w}=g,p=me(g),lead=boss(w,p.id)!
  expect(sponsor(w,p,w.t)).toBe(lead.id)
  choose(g,'ack')
  step(g,{type:'advance',ticks:1})
  expect(retiredGuide(g,lead)).toBe(true)
  expect(rows(g,'升遷關係人').some(row=>row.id===lead.id)).toBe(false)
  expect(rows(g,'老領導與舊識').find(row=>row.id===lead.id)?.next).toContain('引薦')
  expect(contactActions(g,lead.id).map(r=>r.title)).toEqual(['請老領導引薦'])
  expect(()=>step(g,{type:'visit',id:lead.id,intent:'爭取推薦'})).toThrow()
  const before=g.circle.map(c=>c.id)
  step(g,{type:'visit',id:lead.id,intent:'探詢消息'})
  const contact=g.circle.find(c=>!before.includes(c.id))!
  expect(contact.reason).toContain(lead.name)
  expect(visiting(g,contact.id)).toBe('')
  expect(visibleNetwork(g).connections.some(e=>e.from===lead.id&&e.to===contact.id)).toBe(true)
  expect(sponsor(w,p,w.t)).toBeNull()
  expect(speaker(g,lead.id,p.id)).toBe(0)
  lead.resigned=w.t
  expect(retiredGuide(g,lead)).toBe(false)
  expect(contactActions(g,lead.id)).toEqual([])
},60000)
