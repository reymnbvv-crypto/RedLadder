import {describe,expect,it} from 'vitest'
import {newCases} from '../packages/career/cases.ts'
import {delegate,duty,newBook,openFile,record,unit} from '../packages/career/events.ts'
import {death} from '../packages/career/mortality.ts'
import {salary} from '../packages/career/family.ts'
import {assignInspectionMission,canJoin,eligibleInspectors,initInspectionCareer,inspectionCareerAction,inspectionCareerTick,
  inspectionCareerView,inspectionMission,inspectionPost,inspectors,endInspectionCareer,type InspectionAction} from '../packages/career/inspectionCareer.ts'
import {answerOffer,eligibility,holder,leave,regionId,staffStep,type Hooks} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {inspectionArea,jurisdictionCode} from '../packages/career/regimes.ts'
import type {Society} from '../packages/career/society.ts'

const centre=regionId('central')
const h:Hooks={family:()=>0,newcomer:()=>{},event:()=>{}}
// 僅指定起始年月、種子及觀察者。職務、學歷、培訓、黨籍與任期均由當期實際名冊產生。
function world(t:number,seed=229){
  const s={w:initialize(seed,t,undefined,true),book:newBook(),cases:newCases()} as Society
  initInspectionCareer(s)
  return s
}
function next(s:Society,n=1,personnel=false){
  for(let i=0;i<n;i++){
    if(personnel)staffStep(s.w,s.w.t+1,h)
    else s.w.t++
    inspectionCareerTick(s)
  }
}
const view=(s:Society)=>inspectionCareerView(s,s.w.player!)
function act(s:Society,mode:InspectionAction['mode'],details:Partial<InspectionAction>={}){
  inspectionCareerAction(s,s.w.player!,{type:'inspectionCareer',mode,...details})
}
const state=(s:Society)=>inspectors(s,centre).filter(r=>r.track==='監察')

describe('中央專業分工、制度交接及案件授權',()=>{
  it('1979 年中央可辦黨紀，地方恢復期不得借權。1987 年監察部成立後至條例適用前僅收轉',()=>{
    const initial=world(0)
    expect(centre).toBeGreaterThan(0)
    expect(jurisdictionCode(centre)).toBe(-1)
    expect(inspectionArea(-1)).toBe(centre)
    expect(state(initial)).toHaveLength(0)
    expect(inspectors(initial,centre,'調查')).toContainEqual(expect.objectContaining({
      kind:'黨紀',track:'紀檢',qualified:true,title:expect.stringContaining('中央紀委')
    }))
    expect(eligibleInspectors(initial,'專案',0)).toEqual([])
    const s=world((1987-1979)*24+12)
    expect(state(s)).toHaveLength(1)
    const old=state(s)[0]
    expect(old).toMatchObject({role:'承辦',kind:'籌備',qualified:false,title:'監察部 · 籌備與信訪收轉'})
    expect(canJoin(s,old.person,'專案',centre)).toBe(false)
    expect(s.w.people[old.person].inspectionPay).toBeUndefined()
    s.w.t=(1990-1979)*24+22
    inspectionCareerTick(s)
    expect(state(s).every(q=>!q.qualified)).toBe(true)
    next(s)
    expect(state(s).some(q=>q.kind==='行政監察'&&q.qualified&&q.role==='調查')).toBe(true)
    expect(state(s).some(q=>q.id===old.id)).toBe(false)
  })

  it('中央職務逐一核對編制、現任、主管層級和業務機關，不把同地部委算作紀檢人員',()=>{
    const s=world(300)
    next(s,12)
    for(const track of ['紀檢','監察']){
      const roster=inspectors(s,centre).filter(q=>q.track===track)
      expect(roster.map(q=>q.role).sort()).toEqual(['主管','調查','審理','承辦','派駐'].sort())
      for(const item of roster){
        const seat=s.w.seats[item.seat]
        expect(item.qualified).toBe(true)
        expect(holder(s.w,seat,false)?.id).toBe(item.person)
        expect(seat.agency).toBe(track==='紀檢'?'discipline':'supervision')
        expect(item.role==='主管'?[5,6]:[3,4]).toContain(seat.grade)
        expect(item.title).not.toMatch(/紀委書記|監委主任/)
      }
    }
    const office=s.w.seats.find(q=>q.agency==='finance'&&q.grade===3)!
    s.w.player=office.person
    expect(view(s).detail.join('')).toContain('對應機關正式任職')
    expect(view(s).options.some(o=>o.action.mode==='轉入')).toBe(false)
    expect(()=>act(s,'轉入',{track:'監察'})).toThrow()
    const legitimate=state(s).find(r=>r.role==='調查')!
    s.inspectionCareer!.active[office.person!]=s.inspectionCareer!.active[legitimate.person]
    expect(inspectionPost(s,office.person!)).toBeUndefined()
    expect(state(s).filter(q=>q.person===legitimate.person)).toHaveLength(1)
    expect(()=>assignInspectionMission(s,office.person!,'專案',centre,'擅自調卷',s.w.t+4)).toThrow()
    inspectionCareerTick(s)
    expect(inspectionPost(s,legitimate.person)).toEqual(legitimate)
    expect(s.inspectionCareer!.active[office.person!]).toBeUndefined()
  })

  it('2018 年接手重新核任，2022 年須再核職前資格，停權時個案及待遇同步交回',()=>{
    const transition=world((2018-1979)*24+4)
    const prior=state(transition)[0]
    expect(prior.title).toMatch(/監察部/)
    next(transition)
    expect(state(transition).some(q=>q.kind==='國家監察')).toBe(false)
    next(transition)
    const agency=state(transition)
    expect(agency.some(q=>q.kind==='國家監察'&&q.title.startsWith('國家監察委員會')&&q.qualified)).toBe(true)
    expect(agency.some(q=>q.id===prior.id)).toBe(false)

    const s=world((2021-1979)*24+22),w=s.w
    const staff=state(s).find(q=>q.role==='調查'&&q.qualified)!
    const p=w.people[staff.person]
    w.player=p.id
    openFile(s,'換制前卷');s.cases.active.push('換制前卷')
    delegate(s,'換制前卷',p.id,'調查',w.t+10)
    expect(duty(s,'換制前卷',p.id)).toBe('調查')
    next(s,2)
    expect(inspectionPost(s,p.id)?.qualified).toBe(false)
    expect(p.inspectionPay).toBeUndefined()
    expect(duty(s,'換制前卷',p.id)).toBeUndefined()
    expect(canJoin(s,p.id,'專案',centre)).toBe(false)
    act(s,'培訓')
    next(s,2)
    expect(view(s).post).toMatchObject({role:'調查',qualified:true})
    expect(view(s).detail.join('')).toContain('監察官等級')
    expect(duty(s,'換制前卷',p.id)).toBeUndefined()
    assignInspectionMission(s,p.id,'專案',centre,'正式指派',w.t+4)
    p.restrictions=[{scope:'履職',from:w.t,source:'停職'}]
    expect(inspectionPost(s,p.id)).toBeUndefined()
    expect(inspectionMission(s,p.id)).toBeUndefined()
    inspectionCareerTick(s)
    expect(p.inspectionPay).toBeUndefined()
    expect(p.supervision).toBeUndefined()
    expect(s.inspectionCareer!.missions[p.id]).toBeUndefined()
  })
})

describe('中央專業仕途與一般人事程序',()=>{
  it('身故當期立即截止本人專業分工、專案及待遇，不等待全體例行核任',()=>{
    const s=world(300),{w}=s
    const item=state(s).find(r=>r.role==='調查')!,p=w.people[item.person]
    expect(endInspectionCareer(s,p.id)).toBe(false)
    assignInspectionMission(s,p.id,'專案',centre,'跨區協查',w.t+4)
    record(s,{id:'醫院證明',at:w.t,kind:'診療',text:'突發重症。',actors:[unit('醫療機構')]})
    death(s,p.id,'突發重症','醫院證明')
    expect(s.inspectionCareer!.active[p.id]).toBeUndefined()
    expect(s.inspectionCareer!.missions[p.id]).toBeUndefined()
    expect(s.inspectionCareer!.profiles[p.id].terms.at(-1)).toMatchObject({id:item.id,until:w.t})
    expect(p.inspectionPay).toBeUndefined()
    expect(endInspectionCareer(s,p.id)).toBe(false)
  })

  it('以教育部門現員實際競逐監察部副處長。交接後仍須職前訓練、同級選拔及複核',()=>{
    const s=world(300,41),{w}=s
    const office=w.seats.find(q=>q.agency==='education'&&q.grade===3)!
    const target=w.seats.find(q=>q.agency==='supervision'&&q.grade===3)!
    const p=holder(w,office,false)!,former=holder(w,target,false)!
    w.player=p.id;w.difficulty='寬鬆';w.nextTour=w.t+96
    expect(()=>act(s,'轉入',{track:'監察'})).toThrow()
    expect(eligibility(w,p.id,target.id,w.t+3,h)).toBe('')
    leave(w,former)
    w.aim={key:target.key!,kind:'職位',place:centre,seat:target.id,since:w.t,from:w.t,until:w.t+24}
    // 初報無人能證明「舊案接續」成果。空缺先補徵，滿三個月才按現有人選評議。
    for(const until of [303,305,307]){
      next(s,until-2-w.t,true)
      expect(target.opening).toMatchObject({since:300,next:until,priority:'舊案接續'})
      expect(target.person).toBeNull()
      expect(w.offer).toBeNull()
      expect(holder(w,office,false)).toBe(p)
    }
    next(s,2,true)
    expect(w.offer).toMatchObject({kind:'平調',seat:target.id})
    answerOffer(w,w.t,'accept',h)
    next(s,1,true)
    expect(holder(w,office,false)).toBe(p)
    expect(inspectionPost(s,p.id)).toBeUndefined()
    next(s,1,true)
    expect(holder(w,target,false)).toBe(p)
    expect(p.terms.at(-1)).toMatchObject({seat:target.id,from:309,assessed:307,decided:308,predecessor:former.id})
    expect(office.person).toBeNull()
    expect(view(s).post).toBeUndefined()
    for(let i=0;i<8;i++){act(s,'培訓');next(s,2)}
    expect(()=>act(s,'轉入',{track:'監察'})).toThrow()
    next(s,p.holdUntil-w.t)
    expect(()=>act(s,'轉入',{track:'紀檢'})).toThrow()
    act(s,'轉入',{track:'監察'})
    const list=s.inspectionCareer!.choices[0].pool
    expect(list.length).toBeGreaterThanOrEqual(2)
    expect(list.every(r=>w.seats[r.seat].agency==='supervision'&&w.seats[r.seat].grade===p.grade)).toBe(true)
    next(s)
    expect(inspectionPost(s,p.id)).toBeUndefined()
    next(s)
    expect(inspectionPost(s,p.id)).toMatchObject({role:'承辦',kind:'行政監察',seat:target.id,person:p.id,qualified:true})
    expect(inspectionPost(s,former.id)).toBeUndefined()
    expect(p.grade).toBe(3)
  })

  it('主管從業務室正副主任選任。按實際任職考評敘薪，調出後仍要重新比較才能回歸',()=>{
    const s=world(300),{w}=s
    const old=state(s).find(q=>q.role==='主管')!,p=w.people[old.person],grade=p.grade
    w.player=p.id
    expect(view(s).lead).toContain('本人')
    next(s,48)
    expect(s.inspectionCareer!.profiles[p.id].service).toBe(48)
    expect(salary(p,w.t,centre)).toBeGreaterThan(salary({...p,inspectionPay:undefined},w.t,centre))
    expect(p.grade).toBe(grade)
    act(s,'調出')
    next(s)
    expect(inspectionPost(s,p.id)?.id).toBe(old.id)
    next(s)
    expect(inspectionPost(s,p.id)).toBeUndefined()
    expect(p.inspectionPay).toBeUndefined()
    next(s,6)
    act(s,'回歸',{track:'監察',role:'主管'})
    const peers=s.inspectionCareer!.choices[0].pool
    expect(peers.map(r=>w.seats[r.seat].grade).sort()).toEqual([5,6])
    next(s,2)
    expect(inspectionPost(s,p.id)).toBeUndefined()
    expect(view(s).history[0].text).toContain('未獲選')
    expect(p.grade).toBe(grade)
  })

  it('地方赴中央跟班可延後交接，只研習不借權。任滿重新核定分工，原案不復權',()=>{
    const s=world(300),{w}=s
    const before=inspectors(s,0,'調查').find(post=>post.track==='監察')!
    const p=w.people[before.person],seat=p.seat
    w.player=p.id;w.nextTour=w.t+96
    openFile(s,'原職舊卷');s.cases.active.push('原職舊卷')
    delegate(s,'原職舊卷',p.id,'調查',w.t+60)
    act(s,'交流',{place:centre})
    expect(w.offer?.reason).toContain('不授辦案權')
    const host=w.seats[w.offer!.seat]
    expect(host.agency).toBe('supervision')
    answerOffer(w,w.t,'accept',h,true)
    next(s,3,true)
    expect(inspectionPost(s,p.id)?.id).toBe(before.id)
    expect(duty(s,'原職舊卷',p.id)).toBe('調查')
    next(s,1,true)
    expect(p.assignment).toMatchObject({seat:host.id,place:centre,from:w.t})
    expect(p.seat).toBe(seat)
    expect(host.person).not.toBe(p.id)
    expect(duty(s,'原職舊卷',p.id)).toBeUndefined()
    expect(inspectionPost(s,p.id)).toBeUndefined()
    expect(canJoin(s,p.id,'專案',centre)).toBe(false)
    expect(view(s).detail.join('')).toContain('不授辦案權')
    next(s,24,true)
    expect(p.assignment).toBeUndefined()
    expect(inspectionPost(s,p.id)).toMatchObject({place:0,role:'調查',seat,qualified:true})
    expect(inspectionPost(s,p.id)?.id).not.toBe(before.id)
    expect(duty(s,'原職舊卷',p.id)).toBeUndefined()
  },30000)
})
