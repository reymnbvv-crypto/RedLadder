import {describe,expect,it} from 'vitest'
import {appointmentBoard} from '../packages/career/council.ts'
import {approachStep,resolveApproach} from '../packages/career/approach.ts'
import {assignment} from '../packages/career/assignments.ts'
import type {Game} from '../packages/career/life.ts'
import {backing,closePledges,coalition,network,offerRecommendation,outreach,political,recordTie,retiredGuide,speaker} from '../packages/career/network.ts'
import {boss,holder,index,leave,staffStep,type Hooks,type Person} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {eligibility,nominees,sponsor} from '../packages/career/officials/appointments.ts'
import {adjudicate,recordResult,shortlist} from '../packages/career/officials/review.ts'

// 保留同一縣的實缺、原職和四名合資格人選，控制專業、年資、成果，只讓考績相差一點。
function contest(){
  const t=288,w=initialize(41,t,undefined,true),posts=index(w).byPlace[0]
  const chief=holder(w,posts.find(s=>s.chief&&!s.party)!,false)!
  const other=holder(w,posts.find(s=>s.chief&&s.party)!,false)!
  const s=posts.find(s=>s.grade===3&&!s.party&&s.field==='工業')!
  leave(w,holder(w,s,false)!)
  s.opening!.priority='對口實績'
  const people=posts.filter(s=>!s.party&&s.grade===2).map(s=>holder(w,s,false)!)
  const cohort=people.slice(0,4),p=cohort[3],best=cohort[0],partner=people[4]
  cohort.forEach((candidate,i)=>{
    Object.assign(candidate,{skill:78,trust:75,merit:70-i,integrity:90,training:24,education:'大學',field:'工業',
      goal:'專業深耕',ambition:100,inGrade:t-96,holdUntil:t-72,retire:t+500,entered:t-240,party:true,partyFrom:t-198})
    candidate.terms.at(-1)!.from=t-96
    recordResult(candidate,t-50,'工業',true,true)
    recordResult(candidate,t-3,'工業',true,true)
  })
  w.player=p.id
  w.difficulty='標準'
  const g={w,circle:[],contacts:[],families:[],agenda:[],log:[],joined:t-96} as unknown as Game
  const h:Hooks={family:()=>0,event:()=>{},newcomer:()=>{},
    support:(id,seat,excluded)=>backing(g,id,seat,excluded),speaker:(from,to)=>speaker(g,from,to)}
  const reserved=new Set(w.people.filter(q=>!cohort.includes(q)).map(q=>q.id))
  const rows=()=>nominees(w,s,w.t,h,reserved)
  const open=()=>{
    const c=shortlist(w,s,rows(),h)
    c.answer='accept'
    c.review='review-file'
    s.opening!.contest=c
    return c
  }
  return {g,w,s,h,chief,other,cohort,p,best,partner,rows,open}
}
function exchange({w}:ReturnType<typeof contest>,a:Person,b:Person){
  const first=leave(w,a,'調任'),second=leave(w,b,'調任')
  for(const [p,seat] of [[a,second],[b,first]] as const){
    p.seat=seat.id
    seat.person=p.id
    p.terms.push({seat:seat.id,from:w.t,predecessor:seat.opening!.previous,reason:'同級交流'})
    delete seat.opening
    w.pending.splice(w.pending.indexOf(seat.id),1)
  }
}

describe('個別支持、工作實績與實缺競爭',()=>{
  it('相同職缺中第四名可因現職領導個別支持入圍，議決時只採計一次。迴避後按原卷比較',()=>{
    for(const recuse of [false,true]){
      const {w,s,g,h,chief,p,best,cohort,rows,open}=contest()
      expect(cohort.map(q=>eligibility(w,q.id,s.id,w.t+2))).toEqual(['','','',''])
      expect(rows().map(a=>a.id)).toEqual(cohort.slice(0,3).map(q=>q.id))
      recordTie(g,chief.id,'履約','已依約主持並交卷')
      expect(coalition(g,p.id,chief.id)).toBe(false)
      expect(backing(g,p.id,s.id)).toBe(1)
      const c=open()
      const mine=c.candidates.find(a=>a.id===p.id)!
      expect(mine.score).toBeLessThan(c.candidates.find(a=>a.id===best.id)!.score)
      if(recuse)c.recusals=[chief.id]
      w.t=c.decision
      const ranking=adjudicate(w,s,c,h)
      expect(mine.verified!-mine.score).toBe((mine.record!.file+Number(!recuse))*100)
      expect(ranking[0].id).toBe(recuse?best.id:p.id)
    }
  })

  it('支持無法繞過留任或抹去明顯落差，縣內兩名領導各自表態、停職後即失效',()=>{
    const {g,w,s,p,chief,other,rows}=contest()
    recordTie(g,chief.id,'履約','共同辦結')
    recordTie(g,other.id,'履約','分工完成')
    expect(backing(g,p.id,s.id)).toBe(2)
    p.holdUntil=w.t+24
    expect(rows().some(r=>r.id===p.id)).toBe(false)
    p.holdUntil=w.t
    p.merit=20
    expect(rows().some(r=>r.id===p.id)).toBe(false)
    chief.restrictions=[{scope:'履職',from:w.t,source:'停職'}]
    expect(backing(g,p.id,s.id)).toBe(1)
    recordTie(g,other.id,'失約','未如期完成')
    expect(backing(g,p.id,s.id)).toBe(-1)
  })

  it('自治幹部也可因具名擔責得到個別支持，單次提名與同案附議仍只屬一次',()=>{
    const {g,w,s,p,chief,rows}=contest()
    w.player=null
    political(g,chief.id,p.id,'提名','甲案具名提議')
    political(g,chief.id,p.id,'支持','甲案支持')
    expect(backing(g,p.id,s.id)).toBe(0)
    w.t+=7
    political(g,chief.id,p.id,'提名','乙案具名提議')
    expect(coalition(g,p.id,chief.id)).toBe(false)
    expect(backing(g,p.id,s.id)).toBe(1)
    expect(rows().some(r=>r.id===p.id)).toBe(true)
    expect(g.circle).toEqual([])
    leave(w,chief)
    expect(backing(g,p.id,s.id)).toBe(0)
  })

  it('沒有提攜者的專業幹部憑實際跨部門合作勝出，未完成或缺少協辦人則無協調成績',()=>{
    for(const outcome of ['共同交卷','逾期','獨辦']){
      const {g,w,s,h,chief,partner,p,rows,open}=contest()
      s.opening!.priority='班子協調'
      p.merit=65 // 普通交卷的信用變化不足以補回差距
      expect(rows().some(r=>r.id===p.id)).toBe(false)
      const q=assignment(g,chief,'主持工作')
      network(g).pledges.push({...q,done:outcome==='逾期'?5:6,partner:outcome==='獨辦'?undefined:partner.id})
      w.t=q.due
      closePledges(g,()=>{})
      leave(w,chief)
      const earned=outcome==='共同交卷'
      expect(backing(g,p.id,s.id)).toBe(0)
      expect(p.recommend).toBeUndefined()
      for(const who of [p,partner]){
        expect(who.results?.filter(r=>r[4]==='組織協調').length??0).toBe(Number(earned))
        expect(who.achievements?.some(r=>r[2]==='組織協調')).not.toBe(true)
      }
      if(!earned){expect(rows().some(r=>r.id===p.id)).toBe(false);continue}
      const c=open()
      w.t=c.decision
      expect(adjudicate(w,s,c,h)[0].id).toBe(p.id)
    }
  })
})

describe('任職邊界與本人可知的人事消息',()=>{
  it('推薦不再兼算一般支持。簽署人中途調走、調回仍須重查，新推薦不能補寫舊考察',()=>{
    const fixture=contest(),{w,s,g,h,chief,other,p,open}=fixture
    recordTie(g,chief.id,'履約','完成任務')
    expect(offerRecommendation(g,chief)).toBe(true)
    expect(sponsor(w,p,w.t,s)).toBe(chief.id)
    expect(backing(g,p.id,s.id)).toBe(0)
    const c=open(),mine=c.candidates.find(r=>r.id===p.id)!
    expect(mine.sponsor).toBe(chief.id)
    const moved=holder(w,index(w).byPlace[1].find(r=>r.chief&&!r.party)!,false)!
    w.t=c.decision
    exchange(fixture,chief,moved)
    expect(sponsor(w,p,w.t,s)).toBeNull()
    expect(backing(g,p.id,s.id)).toBe(0)
    expect(offerRecommendation(g,other)).toBe(true)
    adjudicate(w,s,c,h)
    expect(mine.sponsor).toBeNull()
    expect(mine.reason).toMatch(/原推薦已失效/)
    w.t++
    exchange(fixture,chief,moved)
    other.restrictions=[{scope:'履職',source:'停職',from:w.t}]
    expect(sponsor(w,p,w.t,s)).toBeNull()
    expect(offerRecommendation(g,chief)).toBe(false)
  })

  it('退休老領導僅可介紹舊識，遭開除者不再是可請益的退休前輩',()=>{
    const {w,s,g,p,chief}=contest()
    expect(offerRecommendation(g,chief)).toBe(true)
    w.t++
    leave(w,chief)
    chief.departure={at:w.t,reason:'退休'}
    expect(retiredGuide(g,chief)).toBe(true)
    expect(sponsor(w,p,w.t,s)).toBeNull()
    expect(offerRecommendation(g,chief)).toBe(false)
    expect(outreach(g,chief,'探詢消息')).not.toMatch(/接受徵詢|已出缺|考察排序/)
    chief.departure.reason='開除'
    expect(retiredGuide(g,chief)).toBe(false)
  })

  it('參與考察且未迴避者僅轉述一名對手，迴避後不得再傳內情',()=>{
    const {g,w,s,chief,p,open}=contest()
    w.difficulty='寬鬆'
    recordTie(g,chief.id,'履約','主持交卷')
    const c=open(),source=appointmentBoard(w,s)[0]
    const rivals=c.candidates.filter(r=>r.id!==p.id)
    expect(rivals.length).toBe(2)
    const text=outreach(g,source,'探詢消息')
    expect(text).toMatch(/接受徵詢/)
    expect(text).not.toMatch(/排名|評分|得分/)
    expect(rivals.filter(r=>text.includes(w.people[r.id].name))).toHaveLength(1)
    c.recusals=[source.id]
    expect(outreach(g,source,'探詢消息')).not.toMatch(/接受徵詢/)
  })

  it('來訪後主管離任就解除舊差事，不得以原職派工或倒扣信用',()=>{
    const {g,w,p}=contest(),manager=boss(w,p.id)!
    approachStep(g)
    expect(g.agenda[0].file).toBe(manager.id)
    w.t++
    leave(w,manager)
    const trust=p.trust
    resolveApproach(g,'approach-work')
    expect(network(g).pledges).toEqual([])
    expect(g.log.at(-1)?.text).toContain('沒有另作承諾')
    expect(p.trust).toBe(trust)
  })
})

it.each(['在押','履職','黨權'] as const)('年度另核自治官員的實任權，%s期間不新增年度主持、考績或培訓',kind=>{
  const t=288,w=initialize(41,t-1,undefined,true)
  w.difficulty='標準'
  const seat=index(w).byPlace[0].find(s=>s.person!==null&&(kind==='黨權'?s.chief&&s.party:s.grade===2&&!s.party))!
  const p=w.people[seat.person!]
  if(kind==='在押')p.custody={source:'羈押通知',kind,from:t-21,until:t+19}
  else p.restrictions=[{source:'停權通知',scope:kind,from:t-21,until:t+19}]
  const yearly=()=>structuredClone([p.results,p.achievements,p.merit,p.skill,p.training,p.trust])
  const before=yearly()
  staffStep(w,t,{newcomer:()=>{},event:()=>{},family:()=>0,underInquiry:id=>id===p.id})
  expect(p.seat).toBe(seat.id)
  expect(yearly()).toEqual(before)
})
