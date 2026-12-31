import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {appointmentBoard,meetingPlace} from '../packages/career/council.ts'
import {checkAim,intentView} from '../packages/career/directory.ts'
import {salary} from '../packages/career/family.ts'
import {initInspectionCareer} from '../packages/career/inspectionCareer.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {answerOffer,committee,eligibility,index,isCentral,leave,regionId,retireTick,staffStep,termCalendar,
  type Hooks,type OfficeWorld,type Person,type Seat} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {payGrade} from '../packages/career/officials/model.ts'
import {recordResult} from '../packages/career/officials/review.ts'
import {me,type Society} from '../packages/career/society.ts'
import {resumeOffice,sanctionTick} from '../packages/career/sanctions.ts'
const h:Hooks={family:()=>0,event:()=>{},newcomer:()=>{}}
const t=(year:number)=>(year-1979)*24
const incumbent=(w:OfficeWorld,s:Seat)=>w.people[s.person!]
function exemplary(w:OfficeWorld,p:Person,months=48){
  const from=w.t-months*2
  Object.assign(p,{birth:w.t-48*24,retire:w.t+16*24,skill:95,merit:98,training:18,trust:98,
    integrity:99,inGrade:from,party:true,partyFrom:t(1982),holdUntil:w.t,ambition:96,assignment:undefined})
  p.terms.at(-1)!.from=from
  for(let i=1;i<=3;i++)recordResult(p,w.t-i*12,p.field,true,true)
}

test('意願只展示當期消息。地區可登記，過期實缺與偽造鍵會退回，來文中不能撤回',()=>{
  const g=start({...defaults,seed:33}),w=g.w,p=me(g)
  const old=p.seat
  expect(intentView(g).options.some(o=>o.key==='area/hi')).toBe(false)
  expect(intentView(g).options.some(o=>o.key==='area/gd')).toBe(true)
  expect(()=>step(g,{type:'aim',key:'post/unknown/1'})).toThrow('消息')
  step(g,{type:'aim',key:'area/gd'})
  expect(w.aim).toMatchObject({place:regionId('gd'),kind:'地區',until:48})
  expect(p.seat).toBe(old)
  expect(intentView(g).current).toContain('廣東')
  step(g,{type:'aim',key:''})
  expect(w.aim).toBeUndefined()
  const known=index(w).byPlace[0].find(s=>s.person!==null&&s.person!==w.player&&!s.grade&&!s.party&&w.people[s.person].terms.at(-1)!.from<0)!
  leave(w,incumbent(w,known))
  const key='post/'+known.key+'/0'
  expect(intentView(g).options.map(o=>o.key)).toContain(key)
  known.opening!.since=-1
  expect(()=>checkAim(g,key)).toThrow('消息')
  step(g,{type:'aim',key:'area/ah'})
  step(g,{type:'advance',ticks:1})
  expect(pending(g)).toBeTruthy()
  expect(()=>step(g,{type:'aim',key:''})).toThrow('決定')
},90000)

test('職級待遇提升會改薪資，不改現職、提拔級距、議事與簽批資格',()=>{
  const w=initialize(24,t(2020)-1,undefined,true)
  const seat=index(w).byPlace[0].find(s=>!s.grade)!
  const p=incumbent(w,seat)
  exemplary(w,p,80)
  w.player=p.id
  w.nextOffer=w.t+12
  const before=salary(p,w.t+1,0)
  staffStep(w,w.t+1,h)
  expect(p.payStep).toMatchObject({grade:1,from:t(2020),name:'職級並行'})
  expect(payGrade(p,w.t-1)).toBe(0)
  expect(salary(p,w.t,0)).toBeGreaterThan(before)
  expect(p.grade).toBe(0)
  expect(p.seat).toBe(seat.id)
  expect(committee(w,0)).not.toContain(p)
  expect(eligibility(w,p.id,index(w).byPlaceGrade[0][2][0].id,w.t)).toMatch(/職務層次/)
})

test('借調徵詢及報到兩次確認，候選或答應後遇未結立案都不取得新職分工',()=>{
  const w=initialize(24,t(2019)+1,undefined,true)
  const seat=index(w).byPlace[0].find(s=>!s.grade)!
  const p=incumbent(w,seat)
  exemplary(w,p,60)
  w.player=p.id
  w.nextOffer=w.nextTour=w.t
  w.preference='爭取交流'
  const paused={...h,underInquiry:(id:number)=>p.id===id}
  staffStep(w,w.t+1,paused)
  expect(w.offer).toBeNull()
  staffStep(w,w.t+1,h)
  expect(w.offer?.kind).toBe('借調')
  answerOffer(w,w.t,'accept',h)
  const at=w.pendingTour!.start
  while(w.t<at)staffStep(w,w.t+1,paused)
  expect(p.assignment).toBeUndefined()
  expect(p.seat).toBe(seat.id)
  expect(w.pendingTour).toBeUndefined()
  expect(w.offer).toBeNull()
})

test('正廳職務取得副省部待遇後，紀檢專業薪檔仍在試算上限內，薪俸可正常入帳',()=>{
  const w=initialize(24,t(2019),undefined,true)
  for(const p of w.people)if(p.grade===6)p.payStep={grade:7,from:w.t,name:'職級並行'}
  initInspectionCareer({w,cases:{active:[]}} as unknown as Society)
  const inspectors=w.people.filter(p=>p.grade===6&&p.inspectionPay)
  expect(inspectors.length).toBeGreaterThan(0)
  for(const p of inspectors){
    expect(p.inspectionPay!.permille).toBeLessThanOrEqual(40)
    expect(Number.isSafeInteger(salary(p,w.t,w.seats[p.seat!].place))).toBe(true)
  }
})

test('屆前研判和屆中到任分開。同一屆期能留任、卸任，離席後即無議事權',()=>{
  const base=t(2008),w=initialize(34,base-13,undefined,true)
  const [head,deputy]=index(w).byPlace[0].filter(s=>!s.party&&s.grade>=3)
  const next=termCalendar(head,w.t)!
  expect(next.next).toBe(base)
  expect(termCalendar(index(w).byPlace[0].find(s=>s.party&&s.grade===4)!,base)!.next).not.toBe(base)
  const p=incumbent(w,head),q=incumbent(w,deputy)
  exemplary(w,p,130);exemplary(w,q,25)
  for(const officer of [p,q])officer.holdUntil=base+24
  p.retire=base+6
  w.departures[p.retire]=[...w.departures[p.retire]??[],p.id]
  staffStep(w,w.t+1,h)
  expect(w.renewals![p.id].result).toContain('交流')
  while(w.t<base)staffStep(w,w.t+1,h)
  expect(p.terms.at(-1)).toMatchObject({to:base,reviews:[{result:'卸任'}]})
  expect(p.awaitingPost?.rotation).toBe(true)
  expect(p.departure?.reason).toBe('卸任')
  expect(p.seat).toBeNull()
  expect(head.opening?.previous).toBe(p.id)
  expect(committee(w,0)).not.toContain(p)
  expect(q.terms.at(-1)!.reviews!.at(-1)?.result).toBe('留任')
  expect(q.seat).toBe(deputy.id)
  expect(q.retire).toBeGreaterThan(w.t)
})

test('兩人換屆待調僅一實缺，給一人預留一個半月回合，次期不能搶在交接前另開考察',()=>{
  const base=t(2008),w=initialize(14,base-1,undefined,true)
  const [first,second,slot]=index(w).byPlaceGrade[0][3].filter(s=>!s.party&&!s.committee)
  const a=incumbent(w,first),b=incumbent(w,second),out=incumbent(w,slot)
  w.renewals={}
  for(const p of [a,b,out]){
    exemplary(w,p,130)
    w.renewals[p.id]={seat:p.seat!,at:base-12,next:base,result:'久任，列入交流考察'}
  }
  leave(w,out)
  slot.opening!.next=base+1
  staffStep(w,base,h)
  expect(a.seat).toBeNull()
  expect(b.seat).toBe(second.id)
  expect(w.renewals[b.id].result).toContain('候調')
  expect(slot.opening?.placement).toEqual({person:a.id,until:base+1})
  const society={w,cases:{}} as Society
  expect(resumeOffice(society,a.id)).toBe(false)
  staffStep(w,base+1,h)
  expect(slot.opening?.contest).toBeUndefined()
  sanctionTick(society)
  expect(slot.person).toBe(a.id)
  expect(a.terms.at(-1)).toMatchObject({from:base+1,seat:slot.id,reason:'換屆後同級實缺安置'})
  expect(a.awaitingPost).toBeUndefined()
  expect(w.pending).not.toContain(slot.id)
})

test.each([7,8])('真實名冊由下一級提至第 %i 級，上級會商、任命和到任分期，原職接補',grade=>{
  const w=initialize(67,t(2006)+10,undefined,true),place=regionId('gd')
  const dest=index(w).byPlaceGrade[place][grade].find(s=>!s.party)!
  const old=index(w).byPlaceGrade[place][grade-1].find(s=>!s.party&&s.field==='綜合')!
  const p=incumbent(w,old)
  exemplary(w,p)
  w.player=p.id
  w.nextOffer=w.t
  w.preference='主動爭取'
  w.aim={key:'area/gd',kind:'地區',place,from:w.t,until:w.t+48}
  const outgoing=incumbent(w,dest)
  outgoing.terms.at(-1)!.from=Math.min(w.t-1,outgoing.terms.at(-1)!.from)
  leave(w,outgoing)
  expect(isCentral(meetingPlace(dest))).toBe(true)
  const panel=appointmentBoard(w,dest)
  expect(panel.length).toBeGreaterThanOrEqual(3)
  expect(panel.every(q=>isCentral(w.seats[q.seat!].place)&&q.grade>=7)).toBe(true)
  expect(eligibility(w,p.id,dest.id,w.t+3)).toBe('')
  staffStep(w,w.t+1,h)
  expect(w.offer?.seat).toBe(dest.id)
  const first=w.offer!.start
  answerOffer(w,w.t,'accept',h)
  staffStep(w,w.t+1,h)
  expect(old.person).toBe(p.id)
  expect(dest.person).toBeNull()
  expect(dest.opening?.contest?.winner).toBe(p.id)
  staffStep(w,first,h)
  expect(p.grade).toBe(grade)
  expect(p.seat).toBe(dest.id)
  expect(w.aim).toBeUndefined()
  expect(p.terms.at(-1)).toMatchObject({seat:dest.id,assessed:first-2,decided:first-1,from:first,predecessor:outgoing.id})
  expect(old.opening?.since).toBe(first)
  expect(p.retire).toBe(retireTick(p.birth,p.sex,grade,true))
  expect(p.retire-p.birth).toBe((grade===7?63:65)*24)
})
