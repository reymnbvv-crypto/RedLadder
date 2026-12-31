import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {blocAction,blocSchema,blocSpeaker,blocSupport,blocsTick,blocsView,recruit} from '../packages/career/blocs.ts'
import {dealsView,type Deal} from '../packages/career/deals.ts'
import {known,officer,record,relative,tenure,type Actor} from '../packages/career/events.ts'
import {contractor,medicalCost,settleBill} from '../packages/career/finance.ts'
import {parseAction,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {holder,province} from '../packages/career/officials.ts'
import {policyView} from '../packages/career/policy.ts'
import {hooks,me,meet} from '../packages/career/society.ts'
import {roll} from '../packages/career/time.ts'

const opening=JSON.stringify(start(defaults))
function scenario(){
  const g:Game=JSON.parse(opening),{w}=g,p=me(g),seat=w.seats[p.seat!]
  const chief=w.seats.find(x=>x.place===seat.place&&x.chief&&!x.party&&holder(w,x,false))!
  const remote=w.seats.find(x=>province[x.place]!==province[seat.place]&&x.grade===chief.grade&&
    x.chief&&!x.party&&holder(w,x,false))!
  const first=w.people[chief.person!],second=w.people[remote.person!]
  first.integrity=second.integrity=p.integrity=65
  return {g,w,p,seat,chief,remote,first,second}
}
function agreement(g:Game,actor:number,broker?:number,benefit:Actor=officer(actor),sign=true){
  const {w}=g,t=w.t,p=w.people[actor],place=w.seats[p.seat!].place
  const partner=contractor(g).id,id='agreement-'+g.deals.serial++
  const d:Deal={id,at:t,until:t+30,actor,partner,benefit,broker,office:tenure(w,p),revision:1,talks:1,next:t+1,
    target:{kind:'資源分配',place,label:'器材分配'+id},started:broker===undefined?'本人提出':'同僚引介',
    form:'承諾',cents:0,demand:'事成酬謝',stage:sign?'已約定':'接洽',links:[]}
  g.deals.rows.push(d)
  if(sign){
    const actors=[...new Set([officer(actor),partner,benefit,...(broker===undefined?[]:[officer(broker)])])]
    d.agreed=id+'/agree'
    record(g,{id:d.agreed,at:t,kind:'達成約定',text:'同意商議器材去向。',actors},actors)
    d.links.push(d.agreed)
  }
  recruit(g,d)
  return d
}
const snapshot=(g:Game)=>JSON.stringify([g.blocs,g.deals,g.book,g.log,g.energy,g.visits])

test('實際介紹與約定連到人事考察及表決。往來簿和集團頁共用本人反映，重送不扣時段',()=>{
  const {g,p,first,seat}=scenario()
  meet(g,first.id,'同僚介紹',5)
  const trader=contractor(g),h=hooks(g,()=>{})
  trader.trust=100
  const target=dealsView(g).requests.find(x=>x.kind==='資源分配')!
  const backing=()=>[h.support!(p.id,seat.id),h.speaker!(first.id,p.id)]
  expect(backing()).toEqual([0,0])
  step(g,parseAction({type:'deal',mode:'提議',id:target.id,version:g.w.t,partner:trader.id,
    broker:first.id,benefit:officer(p.id),form:'承諾',demand:'事成酬謝',cents:0}))
  const d=dealsView(g).rows[0]
  expect(d.stage).toBe('已約定')
  expect(d.subject).toContain('地方財力')
  expect(d.lobby).toContain(first.name)
  expect(blocsView(g).items[0].id).toBe(d.id)
  expect(backing()).toEqual([1,1])
  const fromBloc=parseAction({type:'bloc',mode:'具名反映',id:d.id})
  const fromDeal=parseAction({type:'deal',mode:'反映線索',id:d.id,version:d.version})
  for(const [first,duplicate] of [[fromBloc,fromDeal],[fromDeal,fromBloc]]){
    const branch:Game=JSON.parse(JSON.stringify(g))
    const {energy,visits}=branch,n=visits.length
    step(branch,first)
    expect([branch.energy,branch.visits.length]).toEqual([energy-2,n+1])
    expect(blocsView(branch).items[0].options).toHaveLength(0)
    expect(dealsView(branch).rows[0].actions).not.toContain('反映線索')
    expect(hooks(branch,()=>{}).support!(p.id,seat.id)).toBe(0)
    const prior=snapshot(branch)
    expect(()=>step(branch,duplicate)).toThrow()
    expect(snapshot(branch)).toBe(prior)
  }
})

test('相同防汛提案只改變願意聲援的與會者表態，會前看不見投票，待議時不可另行接洽',()=>{
  const {g,w,p,seat,first,chief}=scenario()
  // 分支接任實際行政首長席位，保留本人的家計與既有關係。
  w.t=1
  for(const [q,next] of [[p,chief],[first,seat]] as const){
    q.terms.at(-1)!.to=w.t
    q.seat=next.id
    q.grade=next.grade
    q.party=true
    next.person=q.id
    q.terms.push({seat:next.id,from:w.t,reason:'接任'})
  }
  // 表態只取當期有權的委員。先定位同一班子中實際可翻轉的一票，再分支比較。
  const closeVote=()=>{
    const v=policyView(g)
    return v.members.find(x=>x.id!==p.id&&roll(w.seed,x.id,w.t,702,19)===5)
  }
  while(w.t<24&&!closeVote())w.t++
  const peer=closeVote()!
  expect(peer).toBeDefined()
  const lead=policyView(g).leads.find(x=>x.field==='水利')!
  const voter=w.people[peer.id]
  voter.goal='安穩任滿'
  voter.integrity=65
  w.people[lead.id].field='水利'
  g.locals[seat.place].budget=g.locals[seat.place].safety=60
  const neutral:Game=JSON.parse(JSON.stringify(g))
  const d=agreement(g,p.id,voter.id)
  for(const branch of [neutral,g]){
    step(branch,{type:'policy',topic:'levee',lead:lead.id,fund:1})
    expect(pending(branch)?.kind).toBe('班子議事')
    expect(branch.mandates![0].votes).toEqual([])
    const before=snapshot(branch)
    expect(()=>step(branch,{type:'bloc',id:d.id,mode:'停止互助'})).toThrow()
    expect(snapshot(branch)).toBe(before)
    step(branch,{type:'choose',id:'mandate-vote-0'})
  }
  const votes=(s:Game)=>s.mandates![0].votes
  expect(votes(neutral).find(row=>row.id===voter.id)?.support).toBe(false)
  expect(votes(g).find(row=>row.id===voter.id)?.support).toBe(true)
  expect(votes(g).filter(row=>row.id!==voter.id)).toEqual(votes(neutral).filter(row=>row.id!==voter.id))
})

test('家人獲代付、官員達成約定與親自牽線分開。偽造其他交易編號不能查閱或檢舉',()=>{
  const {g,p,first,second}=scenario(),who=officer(p.id),father=relative(p.id,'父親')
  const d=agreement(g,p.id,undefined,father,false)
  const cost=medicalCost(g),bank=contractor(g)
  d.paid=d.id+'/paid'
  d.links.push(d.paid)
  settleBill(g,d.paid,father,cost,bank,true)
  recruit(g,d)
  expect(blocsView(g)).toEqual({items:[],history:[]})
  expect(known(g,who,d.paid)).toEqual([])
  expect(g.blocs.byOfficer[p.id]).toBeUndefined()
  const other=agreement(g,first.id,second.id)
  const before=snapshot(g)
  expect(blocsView(g)).toEqual({items:[],history:[]})
  for(const id of [d.id,other.id,'編造'])expect(()=>blocAction(g,{type:'bloc',mode:'具名反映',id})).toThrow()
  expect(blocSchema.safeParse({type:'bloc',mode:'爭取聲援',id:d.id,approved:true}).success).toBe(false)
  expect(snapshot(g)).toBe(before)
  const own=agreement(g,p.id,first.id,father)
  expect(g.blocs.groups[own.partner]!.pacts[own.id].kin).toBe(father)
  expect(blocsView(g).items.map(x=>x.id)).toEqual([own.id])
  expect(JSON.stringify(blocsView(g))).not.toContain(second.name)
  const after=snapshot(g)
  recruit(g,own)
  blocsView(g)
  expect(snapshot(g)).toBe(after)
})

test('調任後按本任地區和現職重查背書。親屬迴避、停職、原任推薦都不能重複加分',()=>{
  const {g,w,p,seat,first,second,chief,remote}=scenario()
  const d=agreement(g,p.id,first.id),original=structuredClone(g.book.facts['bloc:join:'+d.id])
  expect(blocSupport(g,p.id,seat.id)).toBe(1)
  expect(blocSupport(g,p.id,remote.id)).toBe(0)
  expect(blocSpeaker(g,first.id,p.id)).toBe(1)
  w.spouse=first.id
  expect(blocSupport(g,p.id,seat.id)).toBe(0)
  delete w.spouse
  p.recommend={by:first.id,at:w.t}
  expect(blocSupport(g,p.id,seat.id)).toBe(0)
  delete p.recommend
  first.restrictions=[{scope:'履職',from:0,until:1,source:d.agreed!}]
  expect(blocSpeaker(g,first.id,p.id)).toBe(0)
  expect(blocSupport(g,p.id,seat.id)).toBe(0)
  w.t++
  for(const [q,next] of [[first,remote],[second,chief]] as const){
    q.terms.at(-1)!.to=w.t
    q.seat=next.id
    next.person=q.id
    q.terms.push({seat:next.id,from:w.t,reason:'平調'})
  }
  expect(blocSupport(g,p.id,seat.id)).toBe(0)
  expect(blocSupport(g,p.id,remote.id)).toBe(1)
  expect(blocSpeaker(g,second.id,p.id)).toBe(0)
  expect(g.book.facts['bloc:join:'+d.id]).toEqual(original)
})

test('同一企業跨區往來可改換聲援。只保留一份優先，不重算存款，退出不改寫本人舊信',()=>{
  const {g,w,p,first,second}=scenario()
  const a=agreement(g,p.id,first.id)
  agreement(g,second.id)
  expect(blocSpeaker(g,second.id,p.id)).toBe(1)
  const cash=contractor(g).cash
  while(roll(w.seed,p.id,Math.floor(w.t/6),875,100)>=58)w.t+=6
  const action={type:'bloc',mode:'讓出聲援',id:a.id} as const
  expect(blocsView(g).items[0].publicUntil).toBeUndefined()
  blocAction(g,action)
  expect(blocsView(g).items[0]).toMatchObject({support:expect.stringContaining('讓出'),publicUntil:w.t+24})
  const past:Game=JSON.parse(JSON.stringify(g))
  past.w.t+=24
  expect(blocsView(past).items[0].publicUntil).toBeUndefined()
  const target=g.blocs.groups[a.partner]!.favored!
  expect([first.id,second.id]).toContain(target)
  expect(blocSpeaker(g,p.id,target)).toBe(1)
  expect(blocSpeaker(g,target,p.id)).toBe(0)
  expect(contractor(g).cash).toBe(cash)
  const agreed=snapshot(g)
  expect(()=>blocAction(g,action)).toThrow()
  expect(snapshot(g)).toBe(agreed)
  blocAction(g,{...action,mode:'停止互助'})
  expect(blocSpeaker(g,p.id,target)).toBe(0)
  const history=blocsView(g).history
  expect(history.map(x=>x.kind)).toEqual(expect.arrayContaining(['結盟','改換支持','停止互助']))
  expect(()=>blocAction(g,{...action,mode:'探詢近況'})).toThrow()
  recruit(g,a)
  expect(blocsView(g).history).toEqual(history)
  blocAction(g,{...action,mode:'具名反映'})
  expect(g.book.facts[a.reported!].links).toEqual([a.agreed])
  expect(()=>blocAction(g,{...action,mode:'具名反映'})).toThrow()
})

test('同僚因失約反映，受理機關能追到原件，本人只知停止互助。再反映時不覆蓋第一份',()=>{
  const {g,p,first}=scenario(),d=agreement(g,p.id,first.id)
  first.integrity=100
  d.stage='失約'
  recruit(g,d)
  const id=d.reported!
  expect(g.book.facts[id]).toMatchObject({kind:'正式反映',links:[d.agreed]})
  expect(known(g,officer(first.id),id)).toHaveLength(1)
  expect(known(g,officer(p.id),id)).toHaveLength(0)
  expect(blocsView(g).history.some(m=>m.kind==='正式反映')).toBe(false)
  expect(blocSpeaker(g,first.id,p.id)).toBe(0)
  blocAction(g,{type:'bloc',id:d.id,mode:'具名反映'})
  expect(d.reported).toBe(id)
  expect(d.links.filter(k=>g.book.facts[k].kind==='正式反映')).toHaveLength(2)
})

test('人際委託只改變提醒。企業改換立場分別通知，不把他人身分和私下協議告知原受援者',()=>{
  const {g,p,first}=scenario()
  const own=agreement(g,p.id)
  const other=agreement(g,first.id)
  first.ambition=100
  p.ambition=0
  const results=['逐案親議','重點親議','委託日常'] as const
  const views=results.map(mode=>{
    const branch:Game=JSON.parse(JSON.stringify(g))
    step(branch,{type:'order',area:'人際',mode})
    branch.w.t=6
    blocsTick(branch)
    const group=branch.blocs.groups[own.partner]!
    expect(group.favored).toBe(first.id)
    expect(branch.log.filter(l=>l.kind==='立場變動')).toHaveLength(mode==='委託日常'?0:1)
    const view=blocsView(branch)
    expect(view.history[0]).toMatchObject({kind:'改換支持',text:expect.stringContaining('已終止')})
    expect(view.items.map(r=>r.id)).toEqual([own.id])
    expect(JSON.stringify(view)).not.toContain(other.target.label)
    expect(JSON.stringify(view)).not.toContain(first.name)
    expect(known(branch,officer(first.id),'bloc:shift:'+own.id+':0')[0].text).toContain('願意優先聲援你')
    return view
  })
  expect(views[0]).toEqual(views[1])
  expect(views[0]).toEqual(views[2])
})

test('競逐職缺造成分歧，互助到期解散，重複結算及中途讀檔保留相同紀錄',()=>{
  const {g,p,first}=scenario(),d=agreement(g,p.id,first.id)
  first.integrity=25
  p.links.push([5,'競逐',first.id])
  const branch:Game=JSON.parse(JSON.stringify(g))
  for(const s of [g,branch]){
    s.w.t=6
    blocsTick(s)
    if(s===branch){blocsView(s);blocsTick(s)}
    expect(blocSpeaker(s,first.id,p.id)).toBe(-1)
    s.w.t=144
    blocsTick(s)
    expect(s.blocs.groups[d.partner]).toBeUndefined()
    expect(blocSpeaker(s,first.id,p.id)).toBe(0)
    expect(blocsView(s).history.map(l=>l.kind)).toContain('內部分歧')
  }
  expect(snapshot(g)).toBe(snapshot(branch))
})
