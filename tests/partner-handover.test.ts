import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {start,step} from '../packages/career/game.ts'
import {approachStep} from '../packages/career/approach.ts'
import {initInspectionCareer,inspectionPost} from '../packages/career/inspectionCareer.ts'
import type {Game} from '../packages/career/life.ts'
import {closePledges,contactActions,network,outreach,prioritize,recordTie,visibleNetwork,workFor,workOrders} from '../packages/career/network.ts'
import {holder,index,leave,staffStep} from '../packages/career/officials.ts'

let opening:string
beforeAll(()=>{opening=JSON.stringify(start(defaults))},90000)

function order(task:'主持工作'|'帶教'='主持工作'){
  const g:Game=JSON.parse(opening),{w}=g
  const seats=index(w).byPlace[0].filter(s=>!s.party&&holder(w,s,false)&&w.people[s.person!].retire>w.t+12)
  const chief=w.people[seats.find(s=>s.chief)!.person!]
  const host=seats.find(s=>s.grade===2&&s.field==='工業')!
  const p=w.people[host.person!],a=w.people[seats.find(s=>s.grade===0&&s.field!==host.field)!.person!]
  w.player=p.id
  g.contacts=[a.id,chief.id]
  a.goal='培養後進'
  recordTie(g,a.id,'請益','曾討論工作分工。')
  if(task==='帶教'){
    a.ambition=80
    outreach(g,a,'培養後進')
  }else outreach(g,chief,'承接要務')
  const q=network(g).pledges[0]
  const invite=()=>{
    expect(contactActions(g,a.id).find(o=>o.id==='邀請協辦')?.disabled).toBeFalsy()
    outreach(g,a,'邀請協辦')
    expect(q.partner).toBe(a.id)
  }
  const notices:string[]=[]
  const settle=()=>closePledges(g,text=>notices.push(text))
  return {g,w,p,a,chief,q,invite,settle,notices}
}

// 已議決、尚未交接的同縣副科實缺。推進到正式交接日，協辦人升一級後仍低於主持人。
function promote({w,p,a}:ReturnType<typeof order>){
  const seat=index(w).byPlace[0].find(s=>s.grade===1&&!s.party&&s.field!==w.seats[p.seat!].field&&
    s.person!==null&&w.people[s.person].terms.at(-1)!.from<w.t)!
  Object.assign(a,{training:12,education:'大學',inGrade:w.t-96,holdUntil:w.t})
  const vacancy=leave(w,w.people[seat.person!]).opening!
  vacancy.contest={since:w.t-1,decision:w.t,start:w.t+1,procedure:'審議',priority:'任職經歷',
    candidates:[{id:a.id,score:80,reason:'合資格',sponsor:null}],winner:a.id}
  w.pending=[seat.id]
  staffStep(w,w.t+1,{family:()=>0,event:()=>{},newcomer:()=>{}})
  expect(a.terms.at(-1)).toMatchObject({seat:seat.id,from:w.t,reason:'提拔'})
  expect(a.grade).toBeLessThan(p.grade)
}

test.each(['原任','交接後新接洽'])('%s的協辦人完成跨部門工作，依簽署時分工僅分功一次',mode=>{
  const f=order(),{g,w,p,a,q,invite,settle}=f
  if(mode==='交接後新接洽')promote(f)
  invite()
  const mine=p.merit,other=a.merit
  for(let i=0;i<6;i++)workFor(g)
  w.t=q.due
  settle()
  settle()
  expect(network(g).pledges).toHaveLength(0)
  expect([p.merit,a.merit]).toEqual([mine-1,other+1])
  for(const officer of [p,a])expect(officer.results?.filter(r=>r[0]===w.t&&r[4]==='組織協調')).toHaveLength(1)
  expect(network(g).ties[a.id].events.filter(e=>e.kind==='合作')).toHaveLength(1)
})

test.each(['升遷','停職','離任','死亡','迴避'])('協辦人%s後解除協辦，保留本人進度，交卷不再記協辦功過或新增互援',mode=>{
  const f=order(),{g,w,p,a,chief,q,invite,settle,notices}=f
  invite()
  workFor(g)
  if(mode==='升遷')promote(f)
  else{
    w.t++
    if(mode==='迴避')w.inLaws=[a.id]
    else if(mode==='停職')a.restrictions=[{scope:'履職',from:w.t,source:'未公開個案'}]
    else{
      leave(w,a,mode==='死亡'?'死亡':undefined)
      if(mode==='死亡'){
        a.death={at:w.t,cause:'未公開病因',source:'死亡原件'}
        a.departure={at:w.t,reason:'死亡'}
      }
    }
  }
  const mine=p.merit,other=a.merit,trust=a.trust
  settle()
  expect(q.partner).toBeUndefined()
  expect(q.partnerAt).toBeUndefined()
  expect(network(g).pledges).toMatchObject([{id:chief.id,done:1}])
  expect(notices).toHaveLength(1)
  expect(notices[0]).toContain('解除'+a.name+'的協辦')
  expect(notices[0]).not.toMatch(/未公開|姻親|停職/)
  if(mode==='死亡'||mode==='離任'){
    const profile=visibleNetwork(g).people.find(o=>o.id===a.id)!
    expect(profile.post).toBe(mode==='死亡'?'已故':'已離任')
    expect(JSON.stringify(profile)).not.toContain('未公開')
  }
  // 即使解除後復職，舊分工也不復活。遲交不扣原協辦人的信用。
  if(mode==='停職')delete a.restrictions
  else for(let i=1;i<6;i++)workFor(g)
  w.t=q.due
  settle()
  settle()
  expect(network(g).pledges).toHaveLength(0)
  expect(network(g).ties[a.id].events.filter(e=>e.kind==='解除')).toHaveLength(1)
  expect(network(g).help[p.id]?.[a.id]).toBeUndefined()
  expect(network(g).help[a.id]?.[chief.id]).toBeUndefined()
  expect([p.merit,a.merit,a.trust]).toEqual([mine,other,trust])
  expect(notices.at(-1)).toContain(mode==='停職'?'未履行':'履行')
})

test.each(['復職','逾期','僅到期日復職','交卷前停職','升遷'])('受教者%s時逐期核對原分工，保留實際投入，結業及分功只辦一次',mode=>{
  const f=order('帶教'),{g,w,p,a,q,settle,notices}=f
  const due=q.due
  for(let i=0;i<(mode==='交卷前停職'?6:5);i++)workFor(g)
  if(mode==='升遷')promote(f)
  else{
    w.t++
    a.restrictions=[{scope:'履職',from:w.t,until:mode==='復職'?w.t+1:mode==='僅到期日復職'?due:due+1,source:'未公開個案'}]
  }
  const mine=p.merit,credit=p.trust,other=a.merit,training=a.training
  const done=q.done,row=workOrders(g)[0]
  expect(row).toMatchObject({paused:true,forecast:done,next:0})
  expect(()=>prioritize(g,row.key)).toThrow()
  workFor(g)
  settle()
  expect(q.done).toBe(done)
  if(mode!=='升遷')expect(network(g).pledges).toMatchObject([{id:a.id,due,done}])
  else expect(network(g).pledges).toHaveLength(0)
  if(mode==='復職'){
    w.t++
    expect(workOrders(g)[0]).toMatchObject({paused:false,done:5,due})
    workFor(g)
  }
  const lastWork=w.t
  w.t=due-1
  settle()
  w.t=due
  settle()
  settle()
  const earned=Number(mode==='復職')
  expect(notices).toHaveLength(1)
  expect(notices[0]).toContain(q.done+'／6')
  expect(notices[0]).not.toContain('未公開')
  expect(network(g).pledges).toHaveLength(0)
  expect([p.merit,p.trust,a.merit,a.training]).toEqual([mine-earned,credit,other+earned,training+earned])
  expect(a.links.filter(([at,k,id])=>at===w.t&&k==='受教'&&id===p.id)).toHaveLength(earned)
  const credited=p.results?.filter(r=>r[0]===w.t&&r[4]==='培養幹部')??[]
  expect(credited).toHaveLength(earned)
  if(earned)expect(credited[0][5]).toBe(lastWork)
})

test('交辦人停職時保留原期限，僅停該案，不能再邀協辦，復職可按原順序續辦',()=>{
  const {g,w,q,a,chief,settle}=order()
  workFor(g)
  prioritize(g,workOrders(g)[0].key)
  chief.restrictions=[{scope:'履職',from:w.t,until:w.t+2,source:'未公開'}]
  settle()
  expect(contactActions(g,a.id).find(o=>o.id==='邀請協辦')?.disabled).toBeTruthy()
  a.ambition=80
  outreach(g,a,'培養後進')
  const training=network(g).pledges[1]
  g.focus='主持工作';g.schedule=[]
  expect(workOrders(g)).toMatchObject([{paused:true,next:0,forecast:1},{paused:false,next:3}])
  workFor(g)
  expect([q.done,training.done]).toEqual([1,1])
  w.t+=2
  settle()
  workFor(g)
  expect([q.done,training.done]).toEqual([2,1])
})

test('來訪答覆前已自行承接同案，僅保留第一份原約和已投入時段',()=>{
  const g:Game=JSON.parse(opening)
  g.contacts=[]
  network(g).lastVisit=g.w.t-72
  approachStep(g)
  const visit=g.agenda[0]
  expect(visit.options[1].id).toBe('approach-work')
  step(g,{type:'visit',id:visit.file!,intent:'承接要務'})
  workFor(g)
  const [q]=network(g).pledges
  step(g,{type:'choose',id:'approach-work'})
  expect(network(g).pledges).toEqual([q])
  expect(q.done).toBe(1)
  expect(network(g).ties[q.id].events.filter(e=>e.kind==='約定')).toHaveLength(1)
})

test.each(['借調','掛職'] as const)('中央同地不同機關不互借職權，%s時原任期未換仍交還舊分工',kind=>{
  const g:Game=JSON.parse(opening),{w}=g
  const find=(agency:string,grade:number)=>w.seats.find(s=>s.agency===agency&&s.grade===grade&&holder(w,s,false))!
  const home=find('planning',5),chief=w.people[find('planning',6).person!],host=find('finance',6)
  const p=w.people[home.person!],other=w.people[host.person!],junior=w.people[find('finance',4).person!]
  w.player=p.id
  recordTie(g,junior.id,'請益','曾討論工作分工。')
  recordTie(g,other.id,'請益','曾討論交流。')
  expect(home.place).toBe(host.place)
  expect(contactActions(g,other.id).find(o=>o.id==='承接要務')?.disabled).toBeTruthy()
  expect(contactActions(g,other.id).find(o=>o.id==='跟隨調任')?.disabled).toBeFalsy()
  outreach(g,chief,'承接要務')
  for(const id of ['培養後進','邀請協辦'])expect(contactActions(g,junior.id).find(o=>o.id===id)?.disabled).toBeTruthy()
  const [q]=network(g).pledges,term=p.terms.at(-1)!
  workFor(g)
  w.t++
  p.assignment={from:w.t,until:w.t+12,kind,seat:host.id,place:host.place}
  workFor(g)
  expect(q.done).toBe(1)
  expect(p.terms.at(-1)).toBe(term)
  expect(contactActions(g,chief.id).find(o=>o.id==='承接要務')?.disabled).toBeTruthy()
  const logs:string[]=[]
  closePledges(g,t=>logs.push(t))
  expect(network(g).pledges).toHaveLength(0)
  expect(logs[0]).toContain('已投入 1／6')
})

test('受教人同席同任期改任紀檢後，原帶教不得再占時段，交回原工作',()=>{
  const g=start({...defaults,party:true}),{w}=g,p=w.people[w.player!]
  const chief=w.people[index(w).byPlace[0].find(s=>!s.party&&s.chief&&holder(w,s,false))!.person!]
  w.player=chief.id
  p.ambition=80
  outreach(g,p,'培養後進')
  const [q]=network(g).pledges
  workFor(g)
  // 由符合開局資格的新進黨員正式報到，不改本職席或任期。
  w.player=p.id
  initInspectionCareer(g,'紀檢')
  const post=inspectionPost(g,p.id)!
  expect(post.seat).toBe(q.other?.seat)
  expect(post.term).toBe(q.other?.from)
  w.player=chief.id
  workFor(g)
  closePledges(g,()=>{})
  expect(q.done).toBe(1)
  expect(network(g).pledges).toHaveLength(0)
},60000)
