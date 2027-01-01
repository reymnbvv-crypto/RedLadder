import {expect,test} from 'vitest'
import {eligibility,index,leave,recordResult,type Hooks,type Preference} from '../packages/career/officials.ts'
import {province} from '../packages/career/officials/regions.ts'
import {nominees} from '../packages/career/officials/appointments.ts'
import {initialize} from '../packages/career/officials/generation.ts'

const hooks:Hooks={family:()=>0,newcomer:()=>{},event:()=>{}}
// 1991 年同一張實任名冊，只開一席，當期沒有另案提名。比較是否收到徵詢，不預定議決結果。
function vacancy(id:number,seat:number){
  const w=initialize(1979,302,undefined,true),s=w.seats[seat],p=w.people[id]
  w.difficulty='標準'
  w.player=id
  leave(w,w.people[s.person!])
  w.t++
  expect(eligibility(w,id,s.id,w.t+2,hooks)).toBe('')
  const list=(preference:Preference='服從安排',reserved=new Set<number>())=>{
    w.preference=preference
    return nominees(w,s,w.t,hooks,reserved,[],new Map()).map(r=>r.id)
  }
  return {w,s,p,list}
}

test('跨省提副處，交流意願須有徵詢依據。具體接洽、在任實績與擴查仍能入圍',()=>{
  const {w,s,p,list}=vacancy(728,1440)
  const rival=w.people[1422]
  for(const ago of [30,26,3])recordResult(rival,w.t-ago,s.field,true,true)
  expect(p.goal).toBe('跨省歷練')
  expect(list()[0]).toBe(rival.id)
  for(const mode of ['服從安排','爭取交流','主動爭取','爭取黨務'] as const)expect(list(mode)).not.toContain(p.id)
  w.player=null
  expect(list()).not.toContain(p.id)
  w.player=p.id
  const contact=w.seats[1437]
  w.follow={id:contact.person!,seat:contact.id,until:w.t+4}
  expect(list('爭取交流')).toContain(p.id)
  w.follow.until=w.t
  expect(list('爭取交流')).not.toContain(p.id)
  delete w.follow

  // 首輪須有職務淵源，或由組織支持有對口經驗的主持人。玩家和自治官員同一口徑。
  recordResult(p,w.t-26,s.field,true,true)
  recordResult(p,w.t-2,s.field,true,true)
  expect(list()).not.toContain(p.id)
  p.reserve={at:w.t-1,grade:p.grade,place:w.seats[p.seat!].place}
  expect(list()).toContain(p.id)
  w.player=null
  expect(list()).toContain(p.id)
})

test('外省擴查仍需要工作依據，單次達標或兩次相隔未滿一年都不足',()=>{
  const {w,s,p,list}=vacancy(728,1440)
  const rival=w.people[1422]
  for(const ago of [30,26,3])recordResult(rival,w.t-ago,s.field,true,true)
  const reserved=new Set(w.people.filter(q=>q!==p&&q!==rival).map(q=>q.id))
  expect(list('主動爭取',reserved)).toEqual([rival.id])
  w.t+=4
  expect(list('服從安排',reserved)).not.toContain(p.id)
  recordResult(p,w.t-26,s.field,true,true)
  expect(list('服從安排',reserved)).not.toContain(p.id)
  recordResult(p,w.t-3,s.field,true,true)
  expect(list('服從安排',reserved)).not.toContain(p.id)
  recordResult(p,w.t-2,s.field,true,true)
  expect(list('服從安排',reserved)).toContain(p.id)
})

// 以實際任期補同口徑的年度達標紀錄。每個職位的三種方針都沿用同一份履歷與競爭名冊。
function comparison(id:number,seat:number){
  const context=vacancy(id,seat),{w,s}=context
  for(const grade of [s.grade-1,s.grade])for(const post of index(w).byGrade[grade]){
    if(post.person===null)continue
    const other=w.people[post.person]
    for(const at of [264,288])if(other.inGrade<=at)recordResult(other,at,post.field,true,post.chief)
  }
  return context
}

// 修正前在當期逐席假定外省出缺，三人的「服從安排／主動爭取／爭取交流」入圍數
// 分別為 0／7／85（219 席）、22／38／54（93 席）、27／37／48（59 席）。
// 省部級首輪就要查跨省名冊。原籍省由組織徵詢，仍查資格與本人履歷。
test.each([[2190,1566],[2479,1565]])('外省現任 %i 競逐原籍省的席位 %i，普通方針不增減機會',(id,seat)=>{
  const {w,s,p,list}=comparison(id,seat)
  expect(province[w.seats[p.seat!].place]).not.toBe(province[s.place])
  expect(province[p.home]).toBe(province[s.place])
  const initial=list()
  expect(initial).toContain(id)
  for(const mode of ['主動爭取','爭取交流','爭取黨務'] as const)expect(list(mode)).toEqual(initial)
})

// 另取組織初榜未列名的席位，核對登記具體職缺與原職缺失效。
test.each([[1712,1368],[2479,2387]])('跨省提拔 %i 爭取席位 %i，泛意願不額外加抽，指名該缺仍受理',(id,seat)=>{
  const {w,s,list}=comparison(id,seat)
  const initial=list()
  expect(initial).not.toContain(id)
  expect(list('主動爭取')).toEqual(initial)
  expect(list('爭取交流')).toEqual(initial)
  expect(list('爭取黨務')).toEqual(initial)
  w.aim={key:'post/'+s.key+'/302',kind:'職位',seat:s.id,place:s.place,since:302,from:w.t,until:w.t+24}
  expect(list()).toContain(id)
  w.aim.since=301
  expect(list()).toEqual(initial)
  delete w.aim
  // 只對正式生涯套用新口徑，未定難度的開局前史不變。
  delete w.difficulty
  expect(list('爭取交流')).toContain(id)
})

test('同級交流保留接洽管道，仍須服從本人的異地暫緩和留任期限',()=>{
  const {w,s,p,list}=comparison(1712,133)
  expect(s.grade).toBe(p.grade)
  expect(list()).not.toContain(p.id)
  expect(list('爭取交流')).toContain(p.id)
  w.deferred={scope:'province',place:w.seats[p.seat!].place,until:w.t+12}
  expect(list('爭取交流')).not.toContain(p.id)
  delete w.deferred
  p.holdUntil=w.t+4
  expect(list('爭取交流')).not.toContain(p.id)
})
