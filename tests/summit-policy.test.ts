import {describe,expect,it} from 'vitest'
import {held,newSummit,summitStep,summitView,type Summit} from '../packages/career/summit.ts'
import {policyComplete} from '../packages/career/summitPolicy.ts'
import {planCost} from '../packages/career/works.ts'
import directions from '../data/scenarios/directions.json' with {type:'json'}

// 全部先走高層隔離測例的正式選任。只在個別反例改變當期健康、支持、財力或資格。
function advance(s:Summit){
  for(let i=0;i<45&&s.phase!=='施政'&&s.phase!=='結束';i++)s=summitStep(s,summitView(s).options[0].id)
  expect(s.phase).toBe('施政')
  return s
}
const govern=(year:2007|2012|2017|2022=2012)=>advance(newSummit({year,seed:2007}))
const act=(s:Summit,choice:string)=>summitStep(s,'policy-'+s.year+'-'+choice)
const play=(s:Summit,...path:string[])=>path.reduce(act,s)
const cycle=(s:Summit)=>s.policy!.cycles.at(-1)!
const options=(s:Summit)=>summitView(s).options.map(o=>o.id)
const effects=['plan-risk','team-1','flood-2','check-inspect']
const done=(s:Summit,last='recommend-1')=>play(s,...effects,last)
const following=(s:Summit,path:string)=>advance(summitStep(summitStep(s,'next'),path))

describe('高層隔離推演 · 決策、落地及跨屆回查',()=>{
  it('受控末屆仍依正式選任主政，保留經歷，不再開出推演範圍外的交班承諾',()=>{
    const last=newSummit({year:2022})
    // 在假設的末屆安排較年輕的候選人，避免只測到無主政權的回執畫面。
    last.year=2037
    last.date='2037-07-01'
    last.people[0].birth='1977-01-01'
    last.people[0].partyFrom='1999-05-01'
    const official=advance(last)
    expect(held(official,0,'總書記')).toBe(true)
    const final=play(official,'plan-risk','team-office','flood-local','check-office')
    expect(options(final)).toEqual(['policy-2037-collective'])
    expect(summitView(final).detail.join('')).toContain('止於本屆施政')
    expect(()=>act(final,'promise-1')).toThrow()
    expect(()=>act(final,'recommend-1')).toThrow()
    const closed=act(final,'collective')
    expect(summitView(closed).options[0].title).toContain('結束')
    const end=summitStep(closed,'next')
    expect(end.phase).toBe('結束')
    expect(end.promises).toHaveLength(0)
    expect(held(end,0,'總書記')).toBe(true)
    expect(cycle(end).follow).toBeUndefined()
  })

  it('副主席沒有主政權。未參與專項仍跨過同一制度日，不提前揭示',()=>{
    const vice=govern(2007)
    expect(held(vice,0,'國家副主席')).toBe(true)
    expect(held(vice,0,'總書記')).toBe(false)
    expect(options(vice)).toEqual(['next'])
    expect(()=>act(vice,'plan-risk')).toThrow()
    const bypass=advance(summitStep(newSummit({year:2012,seed:2007}),'handoff'))
    expect(bypass.history.some(e=>e.date==='2015-08-03')).toBe(false)
    const after=summitStep(bypass,'next')
    expect(after.policy).toBeUndefined()
    expect(after.history.filter(e=>e.date==='2015-08-03')).toEqual([cycle(done(govern())).background])
  })

  it('提議須會簽，核撥依橋況或財力改變；基礎造價、預備額、制度日及洪水日期相同',()=>{
    const s=govern(),submitted=act(s,'plan-risk')
    expect(s.policy).toBeUndefined()
    expect(cycle(submitted).sites.every(r=>!r.grant)).toBe(true)
    expect(cycle(submitted).started).toBeUndefined()
    expect(()=>act(submitted,'plan-risk')).toThrow()
    expect(()=>summitStep(submitted,'next')).toThrow()
    const risk=done(s),match=play(s,'plan-match',...effects.slice(1),'recommend-1')
    const a=cycle(risk),b=cycle(match)
    expect(a.sites.map(r=>r.grant)).toEqual([6,2])
    expect(b.sites.map(r=>r.grant)).toEqual([2,6])
    expect(a.sites.map(r=>r.loss)).not.toEqual(b.sites.map(r=>r.loss))
    for(const o of [a,b]){
      expect(o.disaster?.date).toBe('2014-08-01')
      expect(o.background?.date).toBe('2015-08-03')
      for(const r of o.sites)expect(r.grant+r.local+r.loan).toBe(planCost(1))
      expect(o.sites.reduce((v,r)=>v+r.grant+r.relief+(r.repair??0),o.balance)).toBe(directions.annual)
    }
    expect(done(JSON.parse(JSON.stringify(s)))).toEqual(risk)
  })

  it('地方缺口按工程實借。支持不足不能先支出或取得驗收功績',()=>{
    const s=act(govern(),'plan-risk'),r=cycle(s).sites[1],local=s.policy!.areas[r.place]
    local.budget=0
    const signed=act(s,'team-office')
    expect(cycle(signed).sites[1]).toMatchObject({local:0,grant:2,loan:planCost(1)-2})
    expect(signed.policy!.areas[r.place].debt).toBe(local.debt+planCost(1)-2)
    s.people[0].support=0
    const refused=play(s,'team-1','flood-local','check-office')
    expect(cycle(refused).decision).toBe('未通過')
    expect(cycle(refused).sites.every(x=>!x.grant&&!x.progress)).toBe(true)
    expect(cycle(refused).findings?.by).toBeUndefined()
    expect(cycle(refused).reform).toBeUndefined()
    expect(refused.people[1].merit).toBe(s.people[1].merit)
  })

  it('搶險調度有健康、精力與當地通行代價；養護改革只追認已通過的地方',()=>{
    const flood=play(govern(),'plan-risk','team-1')
    const self=play(flood,'flood-self','check-inspect'),local=play(flood,'flood-local','check-inspect')
    const a=cycle(self),b=cycle(local)
    expect(a.disaster!.loss).toBeLessThan(b.disaster!.loss)
    expect(self.people[0].energy).toBeLessThan(local.people[0].energy)
    expect(self.people[0].health).toBeLessThan(local.people[0].health)
    expect(self.people[0].crisis).toBeLessThan(local.people[0].crisis)
    expect(a.reform).toMatchObject({authority:a.started,checked:a.findings?.date,effective:'2016-04-01'})
    expect(a.reform!.scope).toHaveLength(2)
    expect(b.reform!.scope).toEqual([b.sites[0].place])
    expect(self.policy!.areas[a.sites[1].place].service).toBeGreaterThan(local.policy!.areas[b.sites[1].place].service)
    flood.people[0].energy=19
    expect(()=>act(flood,'flood-self')).toThrow()
    expect(options(flood)).toContain('policy-2012-flood-local')
  })

  it('勘查後補批只能推遲實施，不回改汛情。撤案或不立項不生驗收履歷及改革',()=>{
    const study=play(govern(),'plan-survey','team-1','flood-2')
    const late=cycle(act(study,'check-inspect'))
    expect(late.disaster).toEqual(cycle(study).disaster)
    expect(late.started!>late.disaster!.date).toBe(true)
    expect(late.reform).toMatchObject({scheduled:'2016-04-01',checked:'2016-10-01',effective:'2017-02-01'})
    expect(late.reform?.scope).toEqual([late.sites[0].place])
    const s=play(govern(),'plan-survey','team-1','flood-local','check-cancel')
    const stopped=play(govern(),'plan-stop','team-office','flood-local','check-office')
    expect(cycle(s).disaster).toEqual(cycle(stopped).disaster)
    expect(cycle(s).lead).toBe(1)
    expect(summitView(s).detail.join('')).toContain('前期會商')
    for(const x of [s,stopped]){
      expect(cycle(x).started).toBeUndefined()
      expect(cycle(x).findings?.by).toBeUndefined()
      expect(cycle(x).reform).toBeUndefined()
      expect(summitView(x).detail.join('')).not.toContain('驗收覆核')
    }
  })

  it('培養工作獨立記錄，覆核選項按人核權。本人可以拒絕任務和接班',()=>{
    const s=govern(),res=done(s,'promise-1')
    expect(cycle(res)).toMatchObject({lead:1,disaster:{by:2},findings:{by:0},successor:1})
    expect(res.people[1].merit).not.toBe(s.people[1].merit)
    expect(res.people[2].crisis).not.toBe(s.people[2].crisis)
    expect(res.terms).toEqual(s.terms)
    const current=play(s,'plan-risk','team-office','flood-local')
    expect(options(current)).toContain('policy-2012-check-counter-1')
    current.people[1].rights=false
    expect(()=>act(current,'check-counter-1')).toThrow()
    expect(options(current)).toContain('policy-2012-check-counter-2')
    s.people[1].energy=5
    const decline=play(s,'plan-risk','team-1','flood-1','check-office','promise-1')
    expect(cycle(decline).lead).toBeUndefined()
    expect(cycle(decline).disaster?.by).toBeUndefined()
    expect(decline.people[1]).toEqual(s.people[1])
    expect(decline.successor).toBeUndefined()
    expect(decline.promises).toContainEqual({person:0,office:'總書記',year:2017})
  })

  it('承諾與人選分離。原任交班後由新任主持回查，只追加一次回執',()=>{
    const owner=done(govern(),'promise-1'),old=cycle(owner)
    const incoming=following(owner,'handoff')
    expect(incoming.promises[0].result).toBe('履約')
    expect(held(incoming,0,'總書記')).toBe(false)
    expect(held(incoming,old.successor!,'總書記')).toBe(false)
    expect(options(incoming)).toEqual(['policy-2017-receipt'])
    expect(()=>summitStep(incoming,'next')).toThrow()
    expect(()=>act(incoming,'plan-stop')).toThrow()
    const after=act(incoming,'receipt'),{follow,...prior}=cycle(after)
    expect(prior).toEqual(old)
    expect(held(after,follow!.chair,'總書記')).toBe(true)
    expect(follow!.date).toBe('2018-03-18')
    expect(after.policy!.areas).not.toEqual(owner.policy!.areas)
    expect(()=>act(after,'receipt')).toThrow()
    expect(policyComplete(after)).toBe(true)
    expect(following(owner,'prepare').promises[0].result).toBe('失信')
  })

  it('連任沿用兩地財政及工事，2022 年後未補造制度日',()=>{
    const start=done(govern(2017)),carry=following(start,'prepare')
    expect(cycle(start).background?.date).toBe('2019-06-01')
    expect(held(carry,0,'總書記')).toBe(true)
    const received=act(carry,'receipt'),next=act(received,'plan-match')
    expect(next.policy!.cycles).toHaveLength(2)
    expect(next.policy!.areas).toEqual(received.policy!.areas)
    expect(cycle(next).sites.map(r=>r.before)).toEqual(cycle(next).sites.map(r=>received.policy!.areas[r.place].work))
    const last=done(govern(2022))
    expect(cycle(last).background?.date).toBe('2024-02-08')
    expect(cycle(last).findings?.date).toBe('2025-10-01')
    const later=act(following(last,'prepare'),'receipt')
    expect(cycle(later).follow!.date).toBe('2028-03-11')
    const dates=later.history.map(x=>x.date)
    expect([...dates].sort()).toEqual(dates)
  })
})
