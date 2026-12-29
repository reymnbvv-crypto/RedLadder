// 重跑各局，按當事人及審理輪次查核移送、待核告知及結算時的拘束，保留逐局摘要。
// node tools/career/justice-audit.ts career1.jsonl > stays1.jsonl
import assert from 'node:assert/strict'
import {world,play,type Move} from './sample/policy.ts'
import {measure,baseline} from './sample/metrics.ts'
import {pack,readRuns} from './sample/record.ts'
import {known,officer,type Fact} from '../../packages/career/events.ts'
import {firstDay,periodOf,dayLabel} from '../../packages/career/time.ts'

const runs=readRuns(process.argv.slice(2))
if(!runs.size)throw Error('請提供生涯抽樣分片。')
for(const [id,{plan,result,checksum}] of runs){
  const count=result.stats.judicial.filter(v=>v.stage==='待核').length
  const g=world(plan),from=g.w.t,prior=baseline(g),trail:Move[]=[]
  play(g,plan,trail)
  assert.equal(pack(plan,measure(plan,g,from,prior,trail)).checksum,checksum,id+' 逐局重跑不一致')
  const cases=[]
  let transfers=0,priorJurisdiction=0
  for(const h of Object.values(g.cases.hearings)){
    const q=h.court
    if(!q)continue
    assert(periodOf(q.transfer)<=g.w.t,id+' 移送晚於結算日')
    const prelude=periodOf(q.transfer)<=from
    if(prelude&&q.referral!=='待核')continue
    const c=g.cases.files[h.file],p=g.w.people[h.person],prefix=h.id+'/judicial/'
    const sent=q.referralSource&&g.book.facts[q.referralSource]
    assert(q.referral&&sent&&sent.id.startsWith(prefix)&&sent.kind==='移送'&&sent.subject===p.id&&sent.day===q.transfer,
      id+' 缺少本輪移送原件')
    function delivered(doc:Fact){
      const at=c.entries.findIndex(e=>e.source===doc.id)
      const source=c.entries[at+1]?.source
      const notice=source?.startsWith(c.id+'/notice/')&&g.book.facts[source]
      assert(at>=0&&notice&&notice.subject===p.id&&notice.kind===doc.kind&&notice.text===doc.text&&notice.day===doc.day&&
        g.cases.notified[p.id]?.includes(c.id)&&known(g,officer(p.id),notice.id,doc.at)
          .some(k=>k.how==='通知'&&k.at===doc.at&&k.text===doc.text),id+' 未找到本人同日通知 '+doc.id)
    }
    delivered(sent)
    if(!prelude)transfers++
    if(q.referral==='待核')assert(q.stage==='待核'&&q.investigation===undefined&&q.charged===undefined&&
      q.custody===undefined&&!q.judgments.length&&q.finalDay===undefined,id+' 未核管轄進入後續程序')
    if(q.stage!=='待核')continue
    const docs=c.entries.filter(e=>e.kind==='程序待核'&&e.source?.startsWith(prefix)).map(e=>g.book.facts[e.source!])
    const doc=docs.at(-1)
    assert(docs.length===1&&doc&&doc.subject===p.id&&q.progress&&doc.text.startsWith(q.progress),id+' 缺少待核依據')
    const at=doc.day??firstDay(doc.at)
    assert(at>=q.transfer,id+' 待核早於移送')
    delivered(doc)
    assert(q.executed===undefined,id+' 待核案件已有死刑執行日期')
    const holds=[p.custody,...p.additionalCustody??[]].filter(x=>x&&x.from<=g.w.t&&(x.until??Infinity)>g.w.t)
    assert(!holds.some(x=>x?.source===h.id),id+' 期末本輪仍有拘束')
    // 1991 報到前的自治推演也可能有移送管轄待核。另計這類筆數，不重複算作本局觀察期內移送。
    if(prelude){priorJurisdiction++;continue}
    cases.push({transfer:dayLabel(q.transfer),at:dayLabel(at),referral:q.referral,reason:q.progress,
      player:g.w.player===h.person,judgments:q.judgments.length,final:q.finalDay!==undefined,
      closed:h.closed!==undefined,deceased:!!p.death,otherHold:!!holds.length})
  }
  assert.equal(transfers,result.stats.judicial.length,id+' 移送筆數不符')
  assert.equal(cases.length,count,id+' 待核筆數不符')
  console.log(JSON.stringify({id,checksum,transfers,priorJurisdiction,cases}))
}
