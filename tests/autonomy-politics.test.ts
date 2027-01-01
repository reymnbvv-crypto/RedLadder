import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {autonomousDeals} from '../packages/career/autonomy.ts'
import {personalView,blocSpeaker,blocSupport,blocsTick} from '../packages/career/blocs.ts'
import {councilStep} from '../packages/career/council.ts'
import {coordination,directiveAction,directiveStep,directiveDecision,resolveDirective} from '../packages/career/directives.ts'
import {officer,record,inform,knownOriginal} from '../packages/career/events.ts'
import {start} from '../packages/career/game.ts'
import {workStep,workAction} from '../packages/career/leadership.ts'
import {holder,index,regionId,committee} from '../packages/career/officials.ts'
import {me,hooks,town} from '../packages/career/society.ts'
import {launch,operatives,canDirect} from '../packages/career/works.ts'
import type {Game} from '../packages/career/life.ts'

let opening:string
beforeAll(()=>{
  opening=JSON.stringify(start({...defaults,year:1979,seed:1980,party:true}))
},90000)
const fresh=():Game=>JSON.parse(opening)
const center=regionId('central')
function outcome(g:Game,id:string,subject:number,kind:string,witnesses:number[],others:number[]=[],links?:string[]){
  const readers=[subject,...witnesses].map(officer)
  record(g,{id,at:g.w.t,kind,text:'核實的分工與結果。',actors:[...readers,...others.map(officer)],subject,links},readers)
}
test('實際會簽與承接後按本人所見和目標獨立回應，職缺核對部門、迴避與失權',()=>{
  const g=fresh(),{w}=g
  w.t=1
  // 受控對照只切換當事人視角。讓牽頭、會簽、地方三名現任在同一案具名辦理。
  function member(place:number,agency?:string){
    const seat=index(w).byPlace[place].filter(s=>s.agency===agency&&(agency||!s.party)&&
      s.grade>=7&&holder(w,s,false)).sort((a,b)=>b.grade-a.grade)[0]
    return holder(w,seat,false)!
  }
  const host=member(center,'planning'),counter=member(center,'finance')
  w.player=host.id
  directiveAction(g,coordination(g).options.find(o=>!o.disabled)!.id)
  const d=g.directives![0],local=member(d.place)
  function answer(mode:string){
    const a=directiveDecision(g,g.agenda[0]).options.find(o=>o.id.endsWith('-'+mode))!
    resolveDirective(g,a.id)
    g.agenda.shift()
  }
  function receive(id:number){
    w.player=id;w.t=d.next
    directiveStep(g)
  }
  answer('survey')
  receive(host.id);answer('pilot')
  receive(counter.id);answer('sign')
  receive(local.id);answer('active')
  host.goal='培養後進';counter.goal='安穩任滿'
  autonomousDeals(g)
  expect(g.blocs.views).toBeUndefined()
  receive(local.id)
  const id=d.evidence.at(-1)!
  expect(g.book.facts[id]).toMatchObject({kind:'成效查驗',subject:local.id})
  expect(d.changes[0].after).toBeGreaterThan(d.changes[0].before)
  for(const p of [host,counter])expect(knownOriginal(g,officer(p.id),id)).toBeDefined()
  const rival=structuredClone(g)
  rival.w.people[host.id].links.push([w.t-1,'競逐',local.id])
  autonomousDeals(rival)
  expect(personalView(rival,host.id,local.id)).toBe(0)
  autonomousDeals(g)
  expect(personalView(g,host.id,local.id)).toBe(1)
  expect(personalView(g,counter.id,local.id)).toBe(0)
  const job=(agency:string)=>index(w).byPlace[center].find(s=>s.agency===agency&&s.grade===7)!.id
  expect(blocSupport(g,local.id,job('planning'))).toBe(1)
  expect(blocSupport(g,local.id,job('finance'))).toBe(0)
  expect(blocSupport(g,local.id,job('planning'),[host.id])).toBe(0)
  host.restrictions=[{scope:'履職',from:w.t,source:'停職'}]
  expect(blocSupport(g,local.id,job('planning'))).toBe(0)
  expect(blocSpeaker(g,host.id,local.id)).toBe(0)
  expect(g.blocs.views![local.id][host.id].source).toBe(id)
})
test('只有收到具名追責的親歷者改變意見，傳聞、澄清、例行收件不牽動同僚或另案',()=>{
  const g=fresh(),{w}=g,p=me(g)
  w.t=2
  const [first,second,rumor,absent]=committee(w,1)
  for(const a of [first,rumor,absent])a.goal='安穩任滿'
  second.goal='爭取主政';second.integrity=43
  const readers=[first.id,second.id,rumor.id,absent.id]
  outcome(g,'letter',p.id,'具名失實反映',readers)
  outcome(g,'notice',p.id,'反映澄清',readers,[],['letter'])
  autonomousDeals(g)
  expect(g.blocs.views).toBeUndefined()
  const trust=p.trust,groups=structuredClone(g.blocs.groups)
  w.t++
  outcome(g,'finding',p.id,'反映追責',[first.id,second.id],[rumor.id,absent.id],['letter'])
  inform(g,'finding',officer(rumor.id),'傳聞',g.book.facts.finding.text)
  const replay:Game=JSON.parse(JSON.stringify(g))
  for(const path of [g,replay]){
    const signals=path.book.signals.slice()
    autonomousDeals(path);autonomousDeals(path)
    expect(path.book.signals).toEqual(signals)
    expect(path.blocs.groups).toEqual(groups)
    expect(me(path).trust).toBe(trust)
    expect(readers.map(id=>personalView(path,id,p.id))).toEqual([-1,0,0,0])
    expect(blocSpeaker(path,first.id,p.id)).toBe(-1)
  }
  expect(replay.blocs.views).toEqual(g.blocs.views)
  w.t++
  outcome(g,'other',p.id,'反映澄清',readers,[],['notice'])
  autonomousDeals(g)
  expect(personalView(g,first.id,p.id)).toBe(-1)
  w.t=g.book.facts.finding.at+48
  expect(personalView(g,first.id,p.id)).toBe(0)
  w.t=72;blocsTick(g)
  expect(g.blocs.views![p.id]).toBeUndefined()
})
test('自治班子持續失和按同級雙向資格調離，接補者不繼承舊人的表態，其他席位不變',()=>{
  const g=fresh(),{w}=g,p=me(g),place=1,t=w.t=26
  const chiefs=committee(w,place).filter(a=>w.seats[a.seat!].chief)
  const mayor=chiefs.find(a=>!w.seats[a.seat!].party)!,secretary=chiefs.find(a=>w.seats[a.seat!].party)!
  const old=mayor.seat!,seats=w.seats.map(a=>a.person)
  mayor.trust=10;secretary.trust=80;mayor.holdUntil=t;secretary.holdUntil=t+30
  mayor.goal='安穩任滿'
  w.council!.conflict={[place]:{secretary:secretary.id,mayor:mayor.id,level:8,last:t-2,warning:t-6,change:t}}
  outcome(g,'confirmed',p.id,'反映追責',[mayor.id])
  autonomousDeals(g)
  expect(blocSupport(g,p.id,old)).toBe(-1)
  councilStep(w,hooks(g,()=>{}),new Set())
  const successor=holder(w,w.seats[old],false)!
  expect(successor.id).not.toBe(mayor.id)
  expect(successor.terms.at(-1)).toMatchObject({from:t,reason:'班子調整',predecessor:mayor.id})
  expect(mayor.terms.at(-1)).toMatchObject({from:t,reason:'班子調整',predecessor:successor.id})
  expect(w.seats.filter(s=>s.person!==seats[s.id])).toHaveLength(2)
  expect(personalView(g,mayor.id,p.id)).toBe(-1)
  expect(personalView(g,successor.id,p.id)).toBe(0)
  expect(blocSupport(g,p.id,old)).toBe(0)
})
test('舊部轉達須有實際委派，能自行婉拒，停職的現任不能接辦，答覆不能重抽',()=>{
  const g=fresh(),{w}=g,p=me(g),dest=town(g),place=1
  // 固定兩次受控任免，實際派出承辦人，再由交接程序收回原任者的督辦權。
  function post(site:number){
    const current=w.seats[p.seat!],seat=index(w).byPlace[site].find(s=>s.chief&&s.party&&holder(w,s,false))!
    const q=holder(w,seat,false)!
    for(const [actor,target,previous] of [[p,seat,q],[q,current,p]] as const){
      actor.terms.at(-1)!.to=w.t
      actor.terms.push({seat:target.id,from:w.t,reason:'受控調任',predecessor:previous.id})
      actor.seat=target.id;actor.grade=target.grade;target.person=actor.id
    }
  }
  w.t=1;post(place)
  const v=launch(g,place,3,p,1,undefined,true)
  const b=operatives(g,v,p).find(b=>b.id!==v.executor)!
  workAction(g,{type:'works',mode:'assign',id:v.id,person:b.id},false)
  w.t=2;post(dest);workStep(g,place)
  b.trust=100;b.integrity=90;b.goal='專業深耕'
  expect(canDirect(g,v,p)).toBe(false)
  const refused=structuredClone(g),blocked=structuredClone(g),quality=v.quality
  outcome(refused,'finding',p.id,'反映追責',[b.id])
  autonomousDeals(refused)
  blocked.w.people[v.manager].restrictions=[{scope:'履職',from:w.t,source:'停職'}]
  const appeal=(path:Game)=>workAction(path,{type:'works',mode:'appeal',id:v.id},false)
  const id='relay-'+v.id+'-'+p.id
  for(const path of [g,refused,blocked]){
    appeal(path)
    expect(()=>appeal(path)).toThrow('無權')
    expect(path.works[v.id].executor).toBe(b.id)
    expect(knownOriginal(path,officer(p.id),id)).toBeDefined()
    if(path!==g){
      expect(path.works[v.id].quality).toBe(quality)
      expect(path.book.facts[id].office).toBeUndefined()
      expect(knownOriginal(path,officer(v.manager),id)).toBeUndefined()
    }
  }
  expect(v.quality).toBeGreaterThan(quality)
  expect(g.book.facts[id].office?.holder).toBe(officer(v.manager))
  expect(refused.works[v.id].player?.advice).toContain('婉拒')
  expect(blocked.works[v.id].player?.advice).toContain('未經手')
})

test('同榜親屬及停權主管不得藉派系意見左右考察，復權後須再查當次名單',()=>{
  const g=fresh(),w=g.w,p=me(g)
  w.t=26
  const team=committee(w,1),secretary=team.find(a=>w.seats[a.seat!].chief&&w.seats[a.seat!].party)!
  const seat=index(w).byPlace[1].find(s=>s.grade===3&&!s.party&&s.field==='工業')!
  const other=index(w).byPlace[1].find(s=>s.grade===2&&s.person!==null)!.person!
  outcome(g,'objection',p.id,'反映追責',[secretary.id])
  autonomousDeals(g)
  const slate=[p.id,other]
  expect(blocSupport(g,p.id,seat.id,slate)).toBe(-1)
  secretary.restrictions=[{scope:'黨權',from:w.t,until:w.t+1,source:'停權通知'}]
  expect(blocSpeaker(g,secretary.id,p.id)).toBe(0)
  expect(blocSupport(g,p.id,seat.id,slate)).toBe(0)
  w.t++
  expect(blocSupport(g,p.id,seat.id,slate)).toBe(-1)
  w.player=other
  w.spouse=secretary.id
  expect(blocSupport(g,p.id,seat.id,[p.id])).toBe(-1)
  expect(blocSupport(g,p.id,seat.id,slate)).toBe(0)
})
