import {describe,expect,it} from 'vitest'
import {amendmentPasses,calendar,held,mayPropose,newSummit,ranking,summitEligibility,summitStep,summitView,
  type Summit,type SummitOffice} from '../packages/career/summit.ts'
import committee from '../data/scenarios/centralCommittee.json' with {type:'json'}
import {civilDay} from '../packages/career/time.ts'

const step=(s:Summit,id=summitView(s).options[0].id)=>summitStep(s,id)
function until(initial:Summit,phase:Summit['phase'],year=initial.year){
  let s=initial
  for(let i=0;i<200;i++){
    if(s.phase===phase&&s.year===year)return s
    if(s.phase==='結束')break
    s=step(s)
  }
  throw Error('未到達 '+year+' '+phase+'，最後為 '+s.date+' '+s.phase)
}
const terms=(s:Summit,office:SummitOffice)=>s.terms.filter(r=>r.office===office&&r.year===s.year)
const current=(s:Summit,office:SummitOffice)=>terms(s,office)[0]
const mine=(s:Summit,office:SummitOffice)=>held(s,s.player,office)
const leader=()=>newSummit({year:2012})
const division=()=>until(leader(),'修憲建議',2017)

describe('普通生涯與隔離推演共用逐職條件',()=>{
  it('早期名額按原屆縮放，閉幕後才開全會，普通日曆能越過隔離推演末屆',()=>{
    for(const e of committee.elections.filter(a=>a.term<17)){
      const c=calendar(Number(e.day.slice(0,4)))
      expect(c.term).toBe(e.term)
      expect(c.congress).toBe(e.day)
      expect(civilDay(c.plenum)).toBe(civilDay(e.day)+1)
      expect(c.bureau+c.standing).toBe(e.full)
      expect(c.bureau).toBeGreaterThan(c.standing)
      expect(c.national>c.plenum&&c.premier>c.national).toBe(true)
    }
    expect(calendar(2042)).toMatchObject({term:24,nationalTerm:18,congress:'2042-10-22',premier:'2043-03-11'})
    expect(()=>calendar(2043)).toThrow()
    expect(until(newSummit({year:2022}),'結束',2037).history.at(-1)?.text).toContain('末屆')
  })
  it('同一批非連號人物每人只比較一次，屆中補選按當期日核對年齡',()=>{
    const s=leader(),a={...s.people[0],id:2004,birth:'1968-03-15'},b={...s.people[1],id:611}
    s.player=a.id
    s.terms=[]
    s.people=[]
    s.people[a.id]=a
    s.people[b.id]=b
    s.date='2013-03-14'
    expect(ranking(s,'國家主席')).toEqual([b.id])
    s.date='2013-03-15'
    const ranked=ranking(s,'國家主席')
    expect(ranked.toSorted((x,y)=>x-y)).toEqual([b.id,a.id])
    expect(ranking(JSON.parse(JSON.stringify(s)),'國家主席')).toEqual(ranked)
    s.people=[a,b,{...a}]
    expect(ranking(s,'國家主席')).toEqual(ranked)
    expect(ranking(s,'國家主席',true)).toEqual([b.id])
    expect(ranking(s,'總書記')).toEqual([])
  })
})

describe('分職選任與交接',()=>{
  it('初次婉辭黨和國家軍委主席各記不參選，原任退出才記交班',()=>{
    const first=until(leader(),'黨軍委主席')
    expect(mine(first,'黨軍委主席')).toBe(false)
    const out=step(first,'withdraw-黨軍委主席')
    const military=until(out,'國家軍委主席')
    const waived=step(military,'withdraw-國家軍委主席')
    for(const s of [out,waived]){
      expect(s.history.at(-1)?.text).toContain('本人不參選此職')
      expect(s.history.at(-1)?.text).not.toMatch(/交班|卸任|落選/)
    }
    expect(mine(waived,'總書記')).toBe(true)
    expect(mine(waived,'國家主席')).toBe(true)
    expect(mine(waived,'黨軍委主席')).toBe(false)
    expect(mine(waived,'國家軍委主席')).toBe(false)
    const handoff=step(until(waived,'總書記',2017),'withdraw-總書記')
    expect(handoff.history.at(-1)?.text).toContain('你卸任，本人主動交班')
    expect(handoff.terms.find(r=>r.year===2012&&r.office==='總書記')?.reason).toBe('本人主動交班')
  })
  it('參選落敗與欠缺前置資格分開，未入局不得爭取常委',()=>{
    const s=until(leader(),'中央委員')
    Object.assign(s.people[s.player],{support:24,health:25,energy:12,skill:1,merit:1})
    expect(ranking(s,'中央委員')).toContain(s.player)
    const lost=step(s)
    expect(lost.history.at(-1)?.text).toContain('同屆比較落選')
    expect(summitView(lost).options.map(a=>a.title)).toEqual(['查閱本屆結果'])
    expect(()=>step(lost,'withdraw-政治局委員')).toThrow()
    const ineligible=step(lost)
    expect(ineligible.history.at(-1)?.text).toContain('資格未合')
    expect(ineligible.history.at(-1)?.text).not.toContain('落選')
    expect(ranking(ineligible,'政治局常委')).not.toContain(s.player)
  })
  it.each(['retire','defer'])('全面交班或暫緩後，醞釀與徵詢不再競逐，未交職前仍保留任期（%s）',mode=>{
    const prior=until(leader(),'動向',2017)
    let s=step(prior,mode)
    for(const phase of ['醞釀','考察','徵詢']){
      expect(s.phase).toBe(phase)
      expect(mine(s,'總書記')).toBe(true)
      const options=summitView(s).options
      expect(options.map(q=>q.id)).toEqual(['read-'+phase])
      expect(JSON.stringify(options)).not.toMatch(/爭取|提交履職報告|參加比較/)
      for(const id of ['consult','independent','pledge','record','coordinate','review'])expect(()=>step(s,id)).toThrow()
      s=step(s)
    }
    expect(s.session.effort).toBe(0)
    expect(s.session.voice).not.toContain('參加比較')
    expect(ranking(s,'中央委員')).not.toContain(s.player)
    const joined=until(s,'交接')
    expect(joined.terms.filter(r=>r.person===s.player&&r.year===2017)).toHaveLength(0)
    expect(joined.terms.find(r=>r.office==='總書記'&&r.year===2012)?.to).toBe('2017-10-25')
    expect(joined.terms.find(r=>r.office==='國家主席'&&r.year===2012)?.to).toBe('2018-03-17')
  })
  it('部分交班保留委員、入局與入常的競爭，不能再承諾或參選主要職務',()=>{
    const s=until(step(until(leader(),'動向',2017),'handoff'),'徵詢')
    expect(summitView(s).options.map(a=>a.id)).toEqual(['consult','independent'])
    expect(()=>step(s,'pledge')).toThrow()
    const party=until(step(s,'consult'),'總書記')
    expect(terms(party,'政治局常委').some(q=>q.person===s.player)).toBe(true)
    expect(summitView(party).options.map(a=>a.title)).toEqual(['查閱本屆結果'])
    expect(ranking(party,'總書記')).not.toContain(s.player)
    const handoff=until(party,'交接')
    expect(summitView(handoff).positions).toEqual(['中央委員','政治局委員','政治局常委'])
    expect(handoff.terms.find(r=>r.year===2012&&r.office==='總書記')?.reason).toBe('本人主動交班')
  })
  it('黨代會、全會與次春人大的程序按公報日期到達，委員身分不預先騰空原公職',()=>{
    for(const [year,committee,plenum,national,premier,politics,standing,partyTerm,npcTerm] of [
      [2007,'2007-10-21','2007-10-22','2008-03-15','2008-03-16',25,9,17,11],
      [2012,'2012-11-14','2012-11-15','2013-03-14','2013-03-15',25,7,18,12],
      [2017,'2017-10-24','2017-10-25','2018-03-17','2018-03-18',25,7,19,13],
      [2022,'2022-10-22','2022-10-23','2023-03-10','2023-03-11',24,7,20,14]
    ] as const){
      const first=newSummit({year}),party=until(first,'黨職交接')
      expect(summitView(party).detail[0]).toContain('中共第 '+partyTerm+' 屆')
      expect(current(party,'中央委員').from).toBe(committee)
      expect(terms(party,'政治局委員')).toHaveLength(politics)
      expect(terms(party,'政治局常委')).toHaveLength(standing)
      expect(terms(party,'政治局常委').every(r=>held(party,r.person,'政治局委員'))).toBe(true)
      expect(terms(party,'政治局委員').every(r=>held(party,r.person,'中央委員'))).toBe(true)
      expect(held(party,current(party,'總書記').person,'政治局常委')).toBe(true)
      expect(current(party,'總書記').from).toBe(plenum)
      expect(current(party,'黨軍委主席').from).toBe(plenum)
      expect(mine(party,'公職')).toBe(true)
      expect(mine(party,'國家主席')).toBe(false)
      const congress=until(party,'總理提名')
      expect(summitView(congress).detail[0]).toContain('第 '+npcTerm+' 屆全國人大')
      for(const office of ['國家主席','國家副主席','國家軍委主席'] as const)
        expect(current(congress,office).from).toBe(national)
      expect(current(congress,'國家主席').person).not.toBe(current(congress,'國家副主席').person)
      const proposal=step(congress)
      expect(proposal.session.premier?.by).toBe(current(congress,'國家主席').person)
      expect(terms(proposal,'國務院總理')).toHaveLength(0)
      expect(()=>step(proposal,'premier-sign')).toThrow()
      const decision=step(proposal)
      expect(decision.session.premier?.approval).toBe(premier)
      expect(terms(decision,'國務院總理')).toHaveLength(0)
      const appointed=step(decision)
      expect(current(appointed,'國務院總理')).toMatchObject({person:proposal.session.premier!.person,from:premier})
      expect(current(appointed,'國務院總理').person).not.toBe(current(appointed,'國家主席').person)
      expect(new Set(appointed.terms.map(o=>o.office+'/'+o.seat+'/'+o.year)).size).toBe(appointed.terms.length)
    }
  })

  it('由副主席或總理轉任主席，在主席就任當天移交前職，繼任者仍走完各自的程序',()=>{
    const start=step(until(leader(),'國家主席'),'withdraw-國家主席')
    const vice=until(start,'國家副主席')
    for(const office of ['國家副主席','國務院總理'] as const){
      const incumbent=until(step(vice,(office==='國家副主席'?'elect-':'withdraw-')+'國家副主席'),'交接')
      expect(mine(incumbent,office)).toBe(true)
      const before=until(incumbent,'國家主席',2017)
      expect(mine(before,office)).toBe(true)
      expect(summitView(before).detail.join('')).toContain('就任日卸下'+office)
      const after=step(before,'elect-國家主席')
      expect(mine(after,'國家主席')).toBe(true)
      expect(mine(after,'總書記')).toBe(true)
      expect(mine(after,office)).toBe(false)
      expect(after.terms.find(r=>r.year===2012&&r.office===office)).toMatchObject({to:'2018-03-17',reason:'就任國家主席，移交原職'})
      expect(terms(after,office)).toHaveLength(0)
      const next=until(after,'交接')
      expect(current(next,office)).toMatchObject({predecessor:0,from:office==='國家副主席'?'2018-03-17':'2018-03-18'})
      expect(current(next,office).person).not.toBe(0)
      if(office==='國務院總理'){
        const stayed=step(before,'withdraw-國家主席')
        expect(mine(stayed,office)).toBe(true)
        const moved=step(until(stayed,'國家副主席'))
        expect(mine(moved,'國家副主席')).toBe(true)
        expect(mine(moved,office)).toBe(false)
      }
    }
  })

  it('2007 年未入局者不能入常或任總書記，仍可依法參選副主席，下一屆可以同次入常及登頂',()=>{
    const first=until(newSummit(),'政治局委員')
    const snapshot=structuredClone(first)
    const both=step(first),out=step(first,'withdraw-政治局委員')
    expect(first).toEqual(snapshot)
    expect(mine(both,'政治局委員')).toBe(true)
    expect(mine(out,'中央委員')).toBe(true)
    expect(summitEligibility(out,0,'政治局常委')).toMatch(/未入當屆政治局/)
    expect(()=>step(out,'elect-政治局委員')).toThrow()
    const election=until(out,'總書記')
    expect(summitEligibility(election,0,'總書記')).toMatch(/未入當屆政治局常委/)
    expect(mine(step(election),'總書記')).toBe(false)
    const president=until(election,'國家副主席')
    expect(summitEligibility(president,0,'國家副主席')).toBe('')
    expect(mine(president,'公職')).toBe(true)
    const next=until(president,'黨職交接',2012)
    expect(mine(next,'政治局常委')).toBe(true)
    expect(mine(next,'總書記')).toBe(true)
    expect(next.terms.some(r=>r.year===2007&&r.person===0&&r.office==='政治局常委')).toBe(false)
  })

  it('黨齡和國家正副主席年齡按實際選任日，黨齡或政治權利不足時不能出任',()=>{
    const s=leader(),p=s.people[s.player]
    p.partyFrom='2007-11-15'
    expect(summitEligibility(s,0,'中央委員')).toContain('五年')
    p.partyFrom='2007-11-14'
    expect(summitEligibility(s,0,'中央委員')).toBe('')
    p.birth='1968-03-15'
    for(const office of ['國家主席','國家副主席'] as const)expect(summitEligibility(s,0,office)).toMatch(/四十五/)
    p.birth='1968-03-14'
    expect(summitEligibility(s,0,'國家主席')).toBe('')
    p.rights=false
    expect(summitEligibility(s,0,'國家主席')).toMatch(/政治權利/)
  })

  it('交班表態不提前移交，總書記與黨、國兩項軍委分開；支持或健康不足也會落選',()=>{
    const stage=until(leader(),'徵詢',2017)
    const offered=step(stage,'pledge')
    expect(mine(offered,'總書記')).toBe(true)
    const discussion=until(offered,'總書記')
    const broken=step(discussion),handoff=step(discussion,'withdraw-總書記')
    expect(discussion.successor).toBeDefined()
    expect(handoff.successor).toBeUndefined()
    expect(handoff.policy!.cycles[0].successor).toBe(discussion.successor)
    expect(broken.promises.at(-1)?.result).toBe('失信')
    expect(handoff.promises.at(-1)?.result).toBe('履約')
    expect(broken.people[0].support).toBeLessThan(handoff.people[0].support)
    expect(mine(handoff,'總書記')).toBe(false)
    expect(mine(handoff,'黨軍委主席')).toBe(true)
    const partial=step(handoff,'withdraw-黨軍委主席')
    expect(mine(partial,'黨軍委主席')).toBe(false)
    expect(mine(partial,'國家軍委主席')).toBe(true)
    expect(mine(partial,'國家主席')).toBe(true)
    expect(partial.terms.find(r=>r.year===2012&&r.office==='總書記')?.to).toBe('2017-10-25')
    for(const key of ['support','health','energy'] as const){
      const weak=structuredClone(discussion)
      weak.people[0][key]=8
      expect(summitView(weak).options).toHaveLength(1)
      const passed=step(weak)
      expect(mine(passed,'總書記')).toBe(false)
      expect(passed.promises.at(-1)?.result).toBe('履約')
      expect(passed.people[0].support).toBe(weak.people[0].support)
    }
    const full=step(until(leader(),'動向',2017),'retire')
    expect(mine(full,'總書記')).toBe(true)
    const end=until(full,'結束')
    expect(summitView(end).positions).toHaveLength(0)
    expect(end.terms.find(r=>r.year===2012&&r.office==='國家主席')?.to).toBe('2018-03-17')
  })

  it('僅餘本人符合總理提名條件時仍能婉辭，原任免文件保持原狀',()=>{
    const vice=until(newSummit(),'國家副主席')
    const s=step(vice,'withdraw-國家副主席')
    for(const p of s.people)if(p.id!==s.player)p.support=0
    const stopped=step(s,'withdraw')
    expect(stopped.phase).toBe('結束')
    expect(stopped.session.premier).toBeUndefined()
    expect(stopped.terms).toEqual(s.terms)
    expect(stopped.history.at(-1)?.text).toContain('婉辭')
  })

  it('未任總書記者跨屆時，仍保留已生效的制度日期',()=>{
    const s=step(newSummit({year:2012,seed:2007}),'defer')
    const next=until(s,'動向',2017)
    expect(mine(next,'總書記')).toBe(false)
    expect(next.history.filter(r=>r.date==='2015-08-03'&&r.text.includes('巡視'))).toHaveLength(1)
    const served=until(leader(),'動向',2017)
    expect(served.history.filter(r=>r.date==='2015-08-03'&&r.text.includes('巡視'))).toHaveLength(1)
  })
})

describe('修憲的正式程序與下屆資格',()=>{
  it('2017 年預設種子僅用玩家選項分別經聯署或常委會提議，均能走到表決未過，亦可廣泛徵詢後通過',()=>{
    const initial=newSummit({year:2017})
    const meeting=until(initial,'修憲建議')
    expect(summitView(meeting).options.map(o=>o.id)).toContain('law-focus')
    const focused=step(meeting,'law-focus')
    expect(summitView(focused).detail[0]).toContain('第 12 屆全國人大常委會')
    for(const option of ['law-representatives','law-committee']){
      const proposed=step(focused,option)
      expect(proposed.amendment).toMatchObject({result:'已提議',proposed:option==='law-committee'?'2018-01-30':'2018-03-05'})
      expect(summitView(proposed).detail[0]).toContain('第 13 屆全國人大')
      expect(proposed.amendment.voted).toBeUndefined()
      if(option==='law-representatives')expect(proposed.amendment.sponsors).toBeGreaterThanOrEqual(600)
      const failed=step(proposed,'law-vote')
      expect(failed.amendment).toMatchObject({voted:'2018-03-11',result:'未通過',total:3000,yes:1923})
      expect(failed.amendment.published).toBeUndefined()
      expect(failed.amendment.effective).toBeUndefined()
      expect(failed.phase).toBe('國家主席')
      expect(summitView(failed).detail.join('')).toMatch(/未通過.*兩屆/)
      expect(()=>step(failed,'law-publish')).toThrow()
    }
    const broad=step(step(meeting,'law-push'),'law-representatives')
    expect(broad.amendment.sponsors).toBeGreaterThanOrEqual(600)
    expect(broad.amendment.sponsors!).toBeLessThan(step(focused,'law-representatives').amendment.sponsors!)
    const approval=step(broad,'law-vote')
    expect(approval.amendment.result).toBe('待公布')
    expect(approval.amendment.effective).toBeUndefined()
    expect(step(approval,'law-publish').amendment.result).toBe('已生效')
  })

  it('副主席連任兩屆後，原文只限制該職第三屆，修正條款公布後才能續選',()=>{
    const first=step(until(leader(),'國家主席'),'withdraw-國家主席')
    const meeting=until(first,'修憲建議',2017)
    expect(mine(meeting,'國家副主席')).toBe(true)
    for(const branch of ['law-keep','law-push']){
      const second=step(until(step(meeting,branch),'國家主席'),'withdraw-國家主席')
      const third=until(second,'國家主席',2022)
      expect(mine(third,'國家副主席')).toBe(true)
      expect(summitEligibility(third,0,'國家主席')).toBe('')
      const vote=until(step(third,'withdraw-國家主席'),'國家副主席')
      if(branch==='law-keep')expect(summitEligibility(vote,0,'國家副主席')).toContain('兩屆')
      else expect(summitEligibility(vote,0,'國家副主席')).toBe('')
      expect(mine(step(vote),'國家副主席')).toBe(branch==='law-push')
    }
  })

  it('驗證全體代表分母、法定提議主體與精確門檻',()=>{
    expect(mayPropose('總書記',3000,3000)).toBe(false)
    expect(mayPropose('全國人大常委會',3000)).toBe(true)
    expect(mayPropose('全國人大代表',3000,599)).toBe(false)
    expect(mayPropose('全國人大代表',3000,600)).toBe(true)
    expect(amendmentPasses(3000,1999)).toBe(false)
    expect(amendmentPasses(3000,2000)).toBe(true)
    expect(amendmentPasses(2999,1999)).toBe(false)
    expect(amendmentPasses(0,0)).toBe(false)
    expect(amendmentPasses(3000,3001)).toBe(false)
  })

  it('保留、暫緩、未過表決皆沿用舊文，公布後才可競逐第三屆，總理兩屆限制不變',()=>{
    const meeting=division()
    expect(meeting.date).toBe('2018-01-19')
    const keep=step(meeting,'law-keep'),defer=step(meeting,'law-defer')
    expect(keep.amendment.result).toBe('保留原文')
    expect(defer.amendment.result).toBe('暫緩')
    const draft=step(meeting,'law-push')
    expect(draft.amendment.recommended).toBe('2018-01-19')
    expect(draft.amendment.proposed).toBeUndefined()
    expect(()=>step(draft,'law-vote')).toThrow()
    const withdrawn=structuredClone(draft)
    withdrawn.people[0].support=1
    expect(step(withdrawn,'law-representatives').amendment.result).toBe('提議未成')
    const vote=step(draft,'law-committee')
    expect(vote.amendment.proposed).toBe('2018-01-30')
    const low=structuredClone(vote)
    low.people[0].support=42;low.people[0].merit=55
    const failed=step(low)
    expect(failed.amendment.result).toBe('未通過')
    expect(failed.amendment.effective).toBeUndefined()
    const approved=step(vote)
    expect(approved.amendment.result).toBe('待公布')
    expect(approved.amendment.effective).toBeUndefined()
    const published=step(approved)
    expect(published.amendment).toMatchObject({voted:'2018-03-11',published:'2018-03-11',effective:'2018-03-11'})
    expect(terms(published,'國家主席')).toHaveLength(0)
    for(const unchanged of [keep,defer]){
      const third=until(unchanged,'國家主席',2022)
      expect(mine(third,'總書記')).toBe(true)
      expect(summitEligibility(third,0,'國家主席')).toMatch(/兩屆/)
      expect(mine(step(third),'國家主席')).toBe(false)
    }
    const third=until(published,'國家主席',2022)
    expect(summitEligibility(third,0,'國家主席')).toBe('')
    expect(mine(step(third),'國家主席')).toBe(true)
    const rejected=structuredClone(third)
    rejected.people[0].support=1
    expect(mine(step(rejected),'國家主席')).toBe(false)
    const firstPremier=third.terms.find(q=>q.office==='國務院總理'&&q.year===2012)!
    const secondPremier=third.terms.find(q=>q.office==='國務院總理'&&q.year===2017)!
    expect(firstPremier.person).toBe(secondPremier.person)
    expect(summitEligibility(third,firstPremier.person,'國務院總理')).toMatch(/第八十七條/)
  })

  it('未受影響的條款沿用公開程序，後推日期標明假設，逐步重播不改原物件',()=>{
    const start=newSummit({year:2017,historical:true}),initial=structuredClone(start)
    const decision=until(start,'修憲建議')
    expect(summitView(decision).options.map(o=>o.id)).toEqual(['law-historical'])
    expect(()=>step(decision,'law-keep')).toThrow()
    const spring=until(decision,'國家主席')
    expect(spring.amendment).toMatchObject({result:'已生效',total:2980,yes:2958,no:2,abstain:3})
    expect(newSummit({year:2022}).amendment.effective).toBe('2018-03-11')
    expect(summitView(until(spring,'動向',2027)).detail.join('')).toContain('假設會期')
    expect(start).toEqual(initial)
    expect(spring).toEqual(until(initial,'國家主席'))
  })
})
