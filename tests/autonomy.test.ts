import {expect,test} from 'vitest'
import {autonomousDeals} from '../packages/career/autonomy.ts'
import {contractor} from '../packages/career/finance.ts'
import {family,known,officer,openFile,record,relative,unit} from '../packages/career/events.ts'
import {holder,province} from '../packages/career/officials.ts'
import {newSociety,societyStep,type Society} from '../packages/career/society.ts'

const opening=JSON.stringify(newSociety(1979))
const fresh=():Society=>JSON.parse(opening)
const snapshot=(s:Society)=>JSON.stringify([s.deals,s.finance.traders,s.book])
// 固定外部人事和家計，單測接洽日期與抽樣。履約和違約不由本函數推進。
function isolate(s:Society,from=1,until=72){
  for(let t=from;t<=until;t++){
    s.w.t=t
    autonomousDeals(s)
  }
  return s.deals.rows
}

test('同一地區另有自家企業時，自治接洽和實際付款都看同一間工程行',()=>{
  const a=fresh(),b=fresh()
  for(let place=0;place<a.locals.length;place++){
    const trader=contractor(a,place)
    b.finance.traders.unshift({...trader,id:`firm:venture-${place}`,trust:0,leverage:0,cash:0})
    contractor(b,place)
  }
  const regular=isolate(a),separate=isolate(b)
  expect(regular.length).toBeGreaterThan(0)
  expect(separate.map(d=>[d.id,d.partner])).toEqual(regular.map(d=>[d.id,d.partner]))
})

test('無玩家也有兩省往來。抽到空缺或條件不合不補足配額，同半月和重讀只排一次',()=>{
  const s=fresh()
  expect(s.w.player).toBeNull()
  isolate(s,1,1)
  expect(s.deals.rows.length).toBeGreaterThan(0)
  const before=snapshot(s)
  autonomousDeals(s)
  expect(snapshot(s)).toBe(before)
  const copy=JSON.parse(JSON.stringify(s)) as Society
  const rows=isolate(s,2)
  isolate(copy,2)
  expect(snapshot(copy)).toBe(snapshot(s))
  const counts=[0,1,2].map(y=>rows.filter(d=>Math.floor((d.at-1)/24)===y).length)
  expect(new Set(counts).size).toBeGreaterThan(1)
  expect(rows.length/3).toBeGreaterThanOrEqual(4)
  expect(rows.length/3).toBeLessThanOrEqual(15)
  expect(new Set(rows.map(d=>province[d.target.place])).size).toBe(2)
  expect(new Set(rows.map(d=>d.id)).size).toBe(rows.length)
  for(const d of rows){
    expect(s.book.facts[d.links[0]].at).toBe(d.at)
    expect(s.finance.traders.some(a=>a.id===d.partner)).toBe(true)
    expect(d.broker).not.toBe(d.actor)
    expect(Number.isSafeInteger(d.cents)).toBe(true)
    expect(d.cents===0).toBe(d.form==='承諾')
    if(d.form==='代付')expect(d.benefit).toBe(relative(d.actor,'父親'))
    else expect([officer(d.actor),family(d.actor)]).toContain(d.benefit)
  }
})

test('外省同僚須確有往來且仍在任，牽線不會把議案的職權移往出資地',()=>{
  const base=isolate(fresh(),1,7).find(d=>d.started==='同僚引介')!
  const s=fresh(),{w}=s
  const other=w.seats.find(a=>a.party&&province[a.place]!==province[base.target.place]&&holder(w,a,false))!
  const peer=other.person!
  w.people[base.actor].links.push([base.at-1,'共事',peer])
  const blocked=JSON.parse(JSON.stringify(s)) as Society
  blocked.w.people[peer].discipline=base.at+1
  const linked=isolate(s,1,base.at).find(d=>d.actor===base.actor)!
  expect(linked.broker).toBe(peer)
  expect(linked.target).toEqual(base.target)
  expect(s.finance.traders.find(c=>c.id===linked.partner)?.place).toBe(other.place)
  expect(isolate(blocked,1,base.at).some(d=>d.broker===peer||d.actor===peer)).toBe(false)
})

test('不得代玩家接洽，停職、羈押或已離任者不能以原職發起。旁人的卷宗不進入請託條件',()=>{
  const base=fresh()
  const first=isolate(base,1,1)[0]
  const hidden=fresh(),investigator=officer(first.actor)
  openFile(hidden,'舊案')
  record(hidden,{id:'sealed',at:0,kind:'調查',text:'內部筆錄',actors:[unit('受理機關')]})
  hidden.w.difficulty='寫實'
  hidden.detail.push(first.actor)
  hidden.contacts.push(first.actor)
  expect(isolate(hidden,1,1)).toEqual(base.deals.rows)
  expect(known(hidden,investigator,'sealed')).toEqual([])
  const blocked=fresh()
  for(const p of blocked.w.people)p.custody={kind:'在押',from:0,source:'司法'}
  expect(isolate(blocked)).toEqual([])
  const observer=fresh()
  observer.w.player=first.actor
  const rows=isolate(observer,1,1)
  expect(rows.length).toBeGreaterThan(0)
  for(const d of rows){
    expect([d.actor,d.broker,d.target.person]).not.toContain(first.actor)
    expect(known(observer,investigator,d.links[0])).toEqual([])
    const p=observer.w.people[d.actor]
    expect(holder(observer.w,observer.w.seats[p.seat!],false)).toBe(p)
  }
})

test('同一批席次下，家庭壓力、個人取捨與資源條件改變接洽機會，難度不重抽',()=>{
  const lean=fresh(),ample=fresh()
  for(const p of lean.w.people){
    const h=lean.families[p.id]
    if(!h)continue
    h.pressure=9;h.cash=0
    p.integrity=68;p.ambition=89
    ample.families[p.id].pressure=0
    ample.families[p.id].cash=1_000_000
    ample.w.people[p.id].integrity=98
    ample.w.people[p.id].ambition=16
  }
  const needs=isolate(lean),reserved=isolate(ample)
  expect(needs.length).toBeGreaterThan(reserved.length)
  expect(needs.some(d=>d.started==='家屬牽線')).toBe(true)
  expect(needs.some(d=>d.started==='本人提出')).toBe(true)
  expect(reserved.some(d=>d.started==='對方接洽')).toBe(true)
})

test('無玩家連續推進，除設備接洽外也把實際工程與尚在表決期的人事送進共用流程',()=>{
  const s=fresh()
  for(let t=1;t<=48;t++)societyStep(s,t)
  const rows=s.deals.rows
  expect(new Set(rows.map(d=>d.target.kind))).toEqual(new Set(['工程驗收','人事推薦','資源分配']))
  for(const d of rows){
    if(d.target.kind==='工程驗收'){
      const work=s.works[d.target.work!]
      expect(work.place).toBe(d.target.place)
      expect(work.from).toBeLessThanOrEqual(d.at)
    }
    if(d.target.kind==='人事推薦'){
      expect(d.target.person).not.toBe(d.actor)
      expect(d.target.seat).toBeDefined()
      expect(d.target.since).toBeLessThanOrEqual(d.at)
    }
  }
})
