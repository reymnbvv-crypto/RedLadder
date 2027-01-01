import {expect,test} from 'vitest'
import {defaults,type View} from '../packages/career/api.ts'
import {pending,start} from '../packages/career/game.ts'
import {estimate,money} from '../packages/career/family.ts'
import {home,me,town} from '../packages/career/society.ts'
import {addPlayer,index,leave,recordResult,title,type Hooks,type Review} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {adjudicate,shortlist} from '../packages/career/officials/review.ts'
import {reviewReceipt} from '../packages/career/view.ts'
import type {Game} from '../packages/career/life.ts'

test('平調正文比較同級職掌、異地歷練和家庭月餘，試算不改帳',()=>{
  const g=start({...defaults,year:1979})
  const w=g.w,p=me(g),f=home(g),current=w.seats[p.seat!]
  const s=w.seats.find(v=>v.grade===p.grade&&v.place!==current.place&&v.field!==current.field&&!v.party)!
  w.offer={kind:'平調',reason:'異地交流',seat:s.id,decision:w.t+1,start:w.t+2,candidates:[p.id]}
  const before=JSON.stringify(f)
  const letter=pending(g)!
  const text=(key:string)=>letter.facts.find(row=>row.key===key)!.value
  const diff=estimate(p,f,w.t,s.place).delta-estimate(p,f,w.t,town(g)).delta
  expect(text('lateralBalance')).toContain((diff>0?'+':'')+money(diff))
  expect(text('lateralScope')).toContain(title(current,w.t))
  expect(text('lateralScope')).toContain(title(s,w.t))
  expect(text('lateralExperience')).toMatch(/異地|跨省/)
  expect(text('lateralExperience')).toContain('同級年資保留')
  expect(JSON.stringify(f)).toEqual(before)
},45_000)

function reviewed(review:Review,external=0){
  const w=initialize(103,0)
  const p=addPlayer(w,0,{name:'何玉南',birth:-22*24,home:0,field:'農業',sex:'男',education:'大學',party:true,skill:65,trust:65})
  const s=index(w).byPlace[0].find(o=>o.grade===1&&o.field==='農業'&&!o.party)!
  const h:Hooks={newcomer:()=>{},event:()=>{},family:()=>0,evidence:()=>external}
  w.t=72
  leave(w,w.people[s.person!])
  s.opening!.priority='對口實績'
  recordResult(p,49,'農業',true,true,undefined,36,{kind:'project',id:1})
  recordResult(p,61,'農業',true,true,undefined,48,{kind:'work',id:0})
  const c=s.opening!.contest=shortlist(w,s,[{id:p.id,score:7000,reason:'對口',sponsor:null}],h)
  c.answer='accept'
  c.review=review
  // 送審後才送達的同月同類原卷不能改寫提名快照。
  recordResult(p,61,'農業',true,true,undefined,48,{kind:'work',id:1})
  w.t++
  expect(adjudicate(w,s,c,h)).toHaveLength(1)
  const projects=[{serial:1,owner:p.id,due:49,result:'達標',id:0,from:36,method:0}]
  const works=[0,1].map(id=>({id,player:{consulted:true},done:61,pass:true}))
  const g={w,projects,works} as unknown as Game
  const region={cards:works.map(({id})=>({id,title:'原卷'+id,place:'任地'}))} as View['region']
  return {g,p,region}
}
test('核實回執以當時認列原件為準，查閱時逐一重核本人、案號、驗收時點與可見範圍',()=>{
  const {g,p,region}=reviewed('review-file')
  const read=()=>reviewReceipt(g,region)!
  expect(read().summary).toContain('近三年達標 2 件')
  expect(read().files).toHaveLength(2)
  expect(read().files[0].text).toContain('兩隊先行')
  expect(read().files[1].work).toBe(0)
  expect(JSON.stringify(read())).not.toMatch(/score|verified|candidates|7000/)
  g.works[0].done=62
  expect(read().files).toHaveLength(1)
  g.works[0].done=61
  region.cards.shift()
  g.projects[0].owner=p.id+1
  expect(read().files).toEqual([])
})
test('僅例行核實部分材料、改採履歷或其他較強證據時，不據題名臆測哪份原件獲採',()=>{
  for(const method of ['review-pass','review-cross','review-file'] as const){
    const {g,region}=reviewed(method,method==='review-file'?8:0)
    const receipt=reviewReceipt(g,region)!
    expect(receipt.summary).toContain('本級主持')
    expect(receipt.files).toEqual([])
  }
})
