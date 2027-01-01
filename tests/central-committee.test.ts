import {expect,test} from 'vitest'
import summit from '../data/scenarios/summit.json' with {type:'json'}
import {findPeople} from '../packages/career/view.ts'
import {defaults} from '../packages/career/api.ts'
import {start} from '../packages/career/game.ts'
import {vitalityTick} from '../packages/career/vitality.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {answerCongress,currentPrincipals,publicRoster,centralOffice,centralPeers,centralTitle,congressDecision,congressStep,membershipExit} from '../packages/career/officials/congress.ts'
import type {Hooks,OfficeWorld} from '../packages/career/officials/model.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {jurisdiction} from '../packages/career/regimes.ts'
import type {Society} from '../packages/career/society.ts'
import {eventType} from '../packages/career/eventTypes.ts'
const at=periodOf(civilDay('2022-10-22')),review=periodOf(civilDay('2023-02-28'))
const h:Hooks={newcomer:()=>{},family:()=>0,event:()=>{}}
function fresh(){return initialize(25,at-8,undefined,true)}
function to(w:OfficeWorld,t:number,k=h){
  while(w.t<t){w.t++;congressStep(w,k)}
}
function ballot(){
  const w=fresh()
  congressStep(w,h)
  to(w,at)
  return w
}
test('本局實任者經組織徵詢、比較與差額選舉才當選。公職、年資及待遇與中央身分分列',()=>{
  const w=fresh(),visits:number[]=[]
  w.player=1567
  const p=w.people[w.player],before=JSON.stringify(p),seat=p.seat!
  congressStep(w,h)
  const d=congressDecision(w,3)!
  expect(eventType(d)).toBe('career.congress')
  expect(JSON.stringify(d)).not.toContain('basis')
  expect(()=>answerCongress(w,'congress-report',visits)).toThrow()
  expect(()=>answerCongress(w,'congress-fake',visits)).toThrow()
  expect(JSON.stringify(p)).toBe(before)
  answerCongress(w,'congress-consent',visits)
  congressStep(w,h) // 同一期重入不重發徵詢，答覆保留。
  expect(congressDecision(w,3)).toBeUndefined()
  expect(()=>answerCongress(w,'congress-pass',visits)).toThrow()
  to(w,at-1)
  expect(w.congress?.field.find(x=>x.id===p.id)?.checked).toBeTypeOf('number')
  expect(p.central).toBeUndefined()
  const restored=JSON.parse(JSON.stringify(w)) as OfficeWorld
  to(w,at)
  to(restored,at)
  expect(restored.roster).toEqual(w.roster)
  expect(w.seats[seat].person).toBe(p.id)
  expect(p.central).toEqual([{term:20,role:'中央委員',from:at,fromDay:civilDay('2022-10-22'),route:'當選'}])
  const {central,...unchanged}=p
  expect(JSON.stringify(unchanged)).toBe(before)
  expect(centralPeers(w,p)).toHaveLength(4)
  expect(w.roster?.principals).toHaveLength(31)
  expect(w.roster?.reserves).toHaveLength(17)
})
test('不足五年黨齡、婉辭、考察期間停權及落選均不授職，無實績不能補報',()=>{
  const w=fresh()
  const who=[1567,2344,2255,2285]
  w.player=who[1]
  w.people[who[0]].partyFrom=at-119
  w.people[who[3]].partyFrom=at-120
  congressStep(w,h)
  expect(w.congress?.field.some(x=>x.id===who[0])).toBe(false)
  expect(w.congress?.field.some(x=>x.id===who[3])).toBe(true)
  answerCongress(w,'congress-pass',[])
  to(w,at-1)
  const pool=w.congress!.field.map(x=>x.id)
  w.people[who[2]].restrictions=[{scope:'黨權',from:at,source:'本局生效處分'}]
  to(w,at)
  for(const id of who.slice(0,3))expect(w.people[id].central).toBeUndefined()
  expect(pool.filter(id=>!w.people[id].central).length).toBeGreaterThan(1)
})
test('候補按本屆得票次序遞補。同一缺額只用一次，原順序、職務、當選與交接日期留存',()=>{
  const w=ballot(),r=w.roster!,p=w.people[r.reserves[0]],lost=w.people[r.principals[0]]
  w.player=p.id
  const seat=p.seat
  expect(centralOffice(p,w.t)?.order).toBe(1)
  expect(currentPrincipals(w)).not.toContain(p.id)
  expect(centralPeers(w,p)).toHaveLength(2)
  to(w,at+1)
  lost.party=false
  membershipExit(lost,w.t)
  expect(centralOffice(lost,w.t)).toBeUndefined()
  to(w,review-1)
  expect(r.vacancies).toBe(1)
  expect(centralOffice(p,w.t)?.role).toBe('中央候補委員')
  to(w,review)
  congressStep(w,h)
  expect(r.vacancies).toBe(0)
  expect(r.principals).toHaveLength(31)
  expect(currentPrincipals(w,h,civilDay('2023-02-27'))).not.toContain(p.id)
  expect(currentPrincipals(w,h,civilDay('2023-02-28'))).toContain(p.id)
  expect(new Set(r.principals.concat(r.reserves)).size).toBe(47)
  expect(p.central).toEqual([{term:20,role:'中央候補委員',from:at,fromDay:civilDay('2022-10-22'),route:'當選',order:1,to:review,toDay:civilDay('2023-02-28'),vacated:'遞補'},
    {term:20,role:'中央委員',from:review,fromDay:civilDay('2023-02-28'),route:'遞補'}])
  expect(p.seat).toBe(seat)
  expect(w.seats[seat!].person).toBe(p.id)
  expect(w.people[r.reserves[0]].central?.[0].order).toBe(2)
})
test('首位暫停黨權時保留履歷並複核下一位，調職和退離不自動消滅當屆身分',()=>{
  const w=ballot(),r=w.roster!,a=w.people[r.reserves[0]],b=w.people[r.reserves[1]]
  const lost=w.people[r.principals[0]],retired=w.people[r.principals[1]]
  lost.death={at:at+1,cause:'病故',source:'死亡登記'}
  a.restrictions=[{scope:'黨權',from:at+1,until:review+1,source:'當期待核'}]
  w.seats[retired.seat!].person=null
  retired.seat=null
  retired.departure={at:at+1,reason:'退休'}
  to(w,review)
  expect(centralOffice(retired,review)).toBeTruthy()
  expect(centralOffice(a,review)).toBeUndefined()
  expect(centralTitle(a,review)).not.toContain('暫停')
  expect(centralTitle(a,review,true)).toContain('暫停')
  expect(centralPeers(w,a)).toHaveLength(0)
  expect(centralOffice(b,review)?.route).toBe('遞補')
  expect(centralOffice(a,review+1)?.role).toBe('中央候補委員')
  expect(lost.central?.[0]).toMatchObject({to:at+1,vacated:'身故'})
  expect(jurisdiction({w} as Society,b.id).primary.place).toBe(-1)
})
test('持續在職可再受考察。未當選即屆滿，下一屆不沿用舊候補名次',()=>{
  const w=ballot(),p=w.people[w.roster!.principals[0]],q=w.people[w.roster!.reserves[0]]
  w.player=p.id
  p.retire=at+240
  p.merit=p.skill=p.trust=p.integrity=99
  p.results=[[at+108,p.field,true,true]]
  q.retire=at+100
  to(w,at+112)
  expect(()=>answerCongress(w,'congress-report',[1,2,3])).toThrow()
  const spent:number[]=[]
  answerCongress(w,'congress-report',spent)
  expect(spent).toEqual([-1])
  to(w,at+120)
  expect(centralOffice(p,w.t)).toMatchObject({term:21,role:'中央委員',route:'連任'})
  expect(p.central?.[0]).toMatchObject({term:20,vacated:'屆滿',to:at+120})
  expect(centralOffice(q,w.t)).toBeUndefined()
  expect(w.roster?.day).toBeUndefined()
  expect(centralOffice(p,w.t)?.fromDay).toBe(civilDay('2027-'+summit.projection.congress))
  expect(w.roster?.full).toBe(summit.projection.bureau+summit.projection.standing)
  expect(w.roster?.reserves.includes(q.id)).toBe(false)
})

test('同一半月中央身分由閉幕日生效，未足五年不得提前當選，也不以委員身分獲得調查權',()=>{
  const w=fresh(),p=w.people[1356]
  p.partyFrom=at-120
  p.merit=p.trust=p.skill=p.integrity=100
  p.retire=at+192
  p.achievements=[[at-9,p.field]]
  p.results=[[at-10,p.field,true,true],[at-13,p.field,true,true],[at-28,p.field,true,true]]
  w.player=p.id
  congressStep(w,h)
  answerCongress(w,'congress-report',[])
  to(w,at)
  expect(centralOffice(p,w.t)).toMatchObject({role:'中央委員',fromDay:civilDay('2022-10-22')})
  const area=(day:string)=>jurisdiction({w} as Society,p.id,at,civilDay(day)).primary.place
  expect(area('2022-10-16')).not.toBe(-1)
  expect(area('2022-10-22')).toBe(-1)
})
test('暫停履職期間保留任期，不能以中央身分接觸同屆人選或遞補',()=>{
  const w=ballot(),r=w.roster!,p=w.people[r.reserves[0]],q=w.people[r.reserves[1]]
  p.restrictions=[{scope:'履職',from:at+1,until:review+4,source:'停職'}]
  w.people[r.principals[0]].death={at:at+1,cause:'病故',source:'死亡紀錄'}
  to(w,review)
  expect(centralPeers(w,p)).toHaveLength(0)
  expect(centralOffice(p,w.t)?.role).toBe('中央候補委員')
  expect(centralOffice(q,w.t)?.route).toBe('遞補')
})

test('同屆幹部走一般健康排程。委員自然病故後到次一複核期才遞補，不要求玩家認識死者',()=>{
  // 分段核對委員名冊與醫療排程，其他官場職務固定。這裡不直接指定空缺、死因或遞補對象。
  const g=start({...defaults,seed:25}),{w}=g
  const contacts=[...g.contacts]
  function advance(from:number,to:number){
    for(let t=from;t<=to;t++){
      w.t=t
      congressStep(w,h)
      vitalityTick(g)
    }
  }
  advance(80,93)
  const {principals,reserves}=w.roster!
  expect([...principals,...reserves].every(id=>w.people[id].vital)).toBe(true)
  const first=w.people[reserves[0]],seat=first.seat
  advance(94,183)
  const deceased=principals.map(i=>w.people[i]).find(p=>p.death)!
  expect(deceased.death).toMatchObject({at:180,cause:'因病早逝'})
  expect(deceased.central!.at(-1)!.vacated).toBe('身故')
  expect(g.book.facts[deceased.death!.source].subject).toBe(deceased.id)
  expect(g.contacts).toEqual(contacts)
  expect(w.roster!.vacancies).toBe(1)
  expect(first.central!.at(-1)!.role).toBe('中央候補委員')
  advance(184,184)
  expect(first.central!.at(-1)).toMatchObject({role:'中央委員',from:184,route:'遞補'})
  expect(first.seat).toBe(seat)
  expect(w.roster!.vacancies).toBe(0)
},90000)


test('以公開職稱搜尋本屆委員與候補委員，不以本人停權提示當作搜尋依據',()=>{
  const g=start({...defaults,seed:25}),w=g.w=ballot()
  w.player=1567
  const picks=w.roster!.principals,others=w.roster!.reserves
  const p=w.people[picks[0]]
  p.restrictions=[{scope:'黨權',from:at,source:'停權通知'}]
  const ids=(q:string)=>findPeople(g,q).map(a=>a.id).sort((a,b)=>a-b)
  expect(ids('第20屆中央委員')).toEqual([...picks].sort((a,b)=>a-b))
  expect(ids('中央候補委員')).toEqual([...others].sort((a,b)=>a-b))
  expect(ids('黨權暫停')).toEqual([])
})

test('正式票在投票前因資格複核少選一席，留缺到下次全會，不當場挪用候補票',()=>{
  const w=fresh()
  congressStep(w,h)
  to(w,at-1)
  const list=w.congress!.field.filter(q=>q.ballot==='正式')
  const suspended=new Set(list.slice(w.congress!.full-1).map(q=>q.id))
  expect(suspended.size).toBeGreaterThan(0)
  to(w,at,{...h,underInquiry:id=>suspended.has(id)})
  const r=w.roster!,next=w.people[r.reserves[0]]
  expect(r.principals).toHaveLength(30)
  expect(r.vacancies).toBe(1)
  expect(r.reserves).toHaveLength(17)
  to(w,review-1)
  expect(centralOffice(next,w.t)?.role).toBe('中央候補委員')
  to(w,review)
  expect(centralOffice(next,w.t)).toMatchObject({role:'中央委員',from:review,route:'遞補'})
  expect(r.principals).toHaveLength(31)
  expect(r.vacancies).toBe(0)
  expect(r.reserves).toHaveLength(16)
})


test.each(summit.calendar)('第 $term 屆由同一批實任人選擴大差額選舉，查名冊和日期不重選',cycle=>{
  const day=civilDay(cycle.congress),t=periodOf(day),w=initialize(25,t-8,undefined,true)
  const total=w.people.length
  congressStep(w,h)
  expect(publicRoster(w)).toBeUndefined()
  const candidates=w.congress!.field.map(q=>q.id)
  expect(new Set(candidates).size).toBe(candidates.length)
  expect(candidates.length).toBeGreaterThan(w.congress!.full+w.congress!.alternate)
  to(w,t-4)
  const ranked=JSON.stringify(w.congress)
  congressStep(w,{...h,support:()=>{throw Error('本屆已評議')}})
  expect(JSON.stringify(w.congress)).toBe(ranked)
  const finalists=w.congress!.field.map(q=>q.id)
  expect(new Set(finalists).size).toBe(finalists.length)
  to(w,t)
  const r=publicRoster(w)!
  expect(r.term).toBe(cycle.term)
  expect(r.full).toBe(cycle.bureau+cycle.standing)
  expect(r.principals.length).toBe(r.full)
  expect(r.reserves.length).toBe(r.alternate)
  const elected=r.principals.concat(r.reserves)
  expect(new Set(elected).size).toBe(elected.length)
  expect(elected.every(id=>finalists.includes(id)&&w.seats[w.people[id].seat!].person===id)).toBe(true)
  expect(finalists.some(id=>!elected.includes(id))).toBe(true)
  expect(w.people.length).toBe(total)
  expect(currentPrincipals(w,h,day-1)).toEqual([])
  expect(currentPrincipals(w,h,day)).toEqual(r.principals)
  expect(publicRoster(w)).toEqual(r)
  expect(currentPrincipals(w)).toHaveLength(r.full)
})

test('公開名冊按有效身分查詢，內部另查停權、調查或職務限制，喪失黨籍及身故即退榜',()=>{
  const w=ballot(),r=w.roster!
  const [party,caseId,suspended,lost,deceased,lead]=r.principals
  w.people[party].restrictions=[{scope:'黨權',from:at,source:'原案'}]
  w.people[suspended].restrictions=[{scope:'履職',from:at,source:'原案'}]
  w.people[lead].restrictions=[{scope:'領導職',from:at,source:'原案'}]
  w.people[lost].party=false
  w.people[deceased].death={at,cause:'病故',source:'死亡登記'}
  const names=publicRoster(w)!
  expect(names.principals).toEqual(r.principals.filter(id=>id!==lost&&id!==deceased))
  expect(names.vacancies).toBe(2)
  const eligible=currentPrincipals(w,{...h,underInquiry:id=>id===caseId})
  expect(eligible).toEqual(names.principals.filter(id=>![party,caseId,suspended,lead].includes(id)))
  expect(w.roster!.principals.length).toBe(r.full)
  names.principals.length=0
  expect(publicRoster(w)?.principals.length).toBe(r.full-2)
  w.t=at+120
  expect(publicRoster(w)).toBeUndefined()
  expect(currentPrincipals(w)).toEqual([])
})

test('不足額不另指定當選者，同一人重複送入審查或票單仍只計一席',()=>{
  const w=fresh(),ids=new Set([1567,2344,2255])
  const k={...h,underInquiry:(id:number)=>!ids.has(id)}
  congressStep(w,k)
  const r=w.congress!
  expect(r.field.map(q=>q.id).sort()).toEqual([...ids].sort())
  r.field.push({...r.field[0]})
  to(w,at-4,k)
  expect(r.field.length).toBe(ids.size)
  r.field.push({...r.field[0],ballot:'候補'})
  to(w,at,k)
  const roster=publicRoster(w)!
  expect(roster.principals.slice().sort()).toEqual([...ids].sort())
  expect(roster.reserves).toEqual([])
  expect(roster.vacancies).toBe(roster.full-ids.size)
  for(const id of ids)expect(w.people[id].central).toHaveLength(1)
})


test('同半月遞補完成後再喪失黨籍，讀回當期不得再開一次全會',()=>{
  const w=ballot()
  to(w,review)
  const restored=JSON.parse(JSON.stringify(w)) as OfficeWorld
  const r=restored.roster!,first=r.reserves[0]
  restored.people[r.principals[0]].party=false
  congressStep(restored,h)
  expect(publicRoster(restored)?.vacancies).toBe(1)
  expect(currentPrincipals(restored)).not.toContain(first)
  to(restored,periodOf(civilDay('2024-07-18')))
  expect(currentPrincipals(restored)).toContain(first)
  expect(publicRoster(restored)?.vacancies).toBe(0)
})
