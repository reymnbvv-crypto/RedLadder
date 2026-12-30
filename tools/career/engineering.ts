// 標準自治，不指定裁判，不加入玩家。node tools/career/engineering.ts 1991 761
// 加 --sample 沿用主樣本在報到日啟動紀檢生涯的規則，原版工程對照則保留原始自治。
import {fileURLToPath} from 'node:url'
import {world,play,type Plan} from './sample/policy.ts'
import {decisionLedger} from './sample/metrics.ts'
import {receiptLedger} from '../../packages/career/receiptLedger.ts'
import {newSociety,societyStep,type Society} from '../../packages/career/society.ts'
import {dayLabel,firstDay,periodOf} from '../../packages/career/time.ts'

function count<T>(items:T[],key:(item:T)=>string){
  const totals:Record<string,number>={}
  for(const item of items){const k=key(item);totals[k]=(totals[k]??0)+1}
  return totals
}
function era(day:number){
  return ['2026-05-01','2018-03-20','2016-04-18','2015-11-01','2013-01-09',
    '1997-10-01','1988-01-21','1982-04-01','1980-01-01'].find(d=>dayLabel(day)>=d)??'1979-01-01'
}
export function engineeringAudit(s:Society,from:number){
  const until=s.w.t
  const works=s.works.filter(v=>v.done!==undefined&&v.done>from&&v.done<=until)
  const deals=s.deals.rows.filter(d=>d.at>from&&d.at<=until)
  const paid=receiptLedger(s).filter(a=>a.at>from&&a.at<=until)
  const hearings=Object.values(s.cases.hearings)
  const ledger=decisionLedger(s,from)
  const totals=(rows:typeof ledger)=>{
    const items=rows.map(r=>r.outcome.decision)
    return {total:items.length,organization:count(items,a=>a.organization),party:count(items,a=>a.party),
      government:count(items,a=>a.administration)}
  }
  const effective=totals(ledger.filter(r=>r.current))
  // 依更正文書所引原件跨輪追溯。同人同案的另行處理仍保留各自的效力。
  const bySource=new Map(ledger.map(row=>[row.outcome.decision.source,row]))
  const origin=(row:typeof ledger[number])=>{
    const seen=new Set<string>()
    while(row.previous&&bySource.has(row.previous)){
      if(seen.has(row.previous))throw Error('更正文書循環引用 · '+row.previous)
      seen.add(row.previous)
      row=bySource.get(row.previous)!
    }
    return row.outcome.decision.source
  }
  const affected=new Set(ledger.filter(r=>r.outcome.decision.organization!=='無').map(origin))
  const organization=ledger.filter(r=>affected.has(origin(r))).map(({hearing,person,kind,at,current,outcome,previous})=>{
    const d=outcome.decision
    return {hearing,person,kind,at,current,source:d.source,previous,organization:d.organization,party:d.party,government:d.administration}
  })
  const referrals=hearings.flatMap(h=>{
    const q=h.court
    if(!q||q.transfer<firstDay(from+1))return []
    const p=s.w.people[h.person],at=periodOf(q.transfer),before=h.history[0]?.before??h.effect?.before
    const term=p.terms.findLast(r=>r.from<=at&&at<(r.to??Infinity))
    const status=before?.seat!=null||term?'在職':before?.departure?.reason??'離任待核'
    const outcome=q.judgments.at(-1)
    const result=q.stage==='待核'?'待核':q.stage==='補充偵查'?'待補':
      q.finalDay===undefined?(q.stage==='終結'?'終結無確定日':'仍在辦'):outcome?.kind??'終結無裁判'
    const reason=q.stage==='待核'?q.progress??'待查文書':
      result==='仍在辦'||result==='待補'?q.stage:outcome?.reason??'另核'
    return [{person:h.person,file:h.file,round:h.round,at,era:era(q.transfer),status,result,reason,
      offense:q.indictment?.offense,supplements:q.supplements}]
  })
  const grouped=(key:'era'|'status')=>Array.from(new Set(referrals.map(r=>r[key]))).sort().map(value=>{
    const group=referrals.filter(r=>r[key]===value)
    return {value,total:group.length,results:count(group,r=>r.result),reasons:count(group,r=>r.reason)}
  })
  const amounts=(['paid','discovered','proved','recognized','included'] as const).map(key=>({
    stage:key,count:paid.filter(a=>a[key]>0).length,cents:paid.reduce((sum,a)=>sum+a[key],0)}))
  const projects=works.filter(v=>v.contract)
  const incidents=s.works.filter(v=>v.contract?.damage&&v.contract.damage.at>from)
  return {seed:s.w.seed,from:from+1,until,difficulty:s.w.difficulty,
    works:{completed:works.length,minimumProgress:Math.min(...works.map(v=>v.progress)),contracts:projects.length,
      responses:count(projects.filter(v=>v.response),v=>v.response!),opened:projects.filter(v=>v.contract?.opening).length,
      damaged:count(incidents,v=>v.contract!.damage!.severity),lossCents:incidents.reduce((a,v)=>a+v.contract!.damage!.loss,0)},
    contacts:deals.length,maximumCents:Math.max(0,...paid.map(v=>v.paid)),amounts,
    // decisions 維持期末有效口徑。原決定和更正分列，期末為其中的子集。
    decisions:effective,decisionHistory:{original:totals(ledger.filter(r=>r.kind==='處理決定')),
      corrections:totals(ledger.filter(r=>r.kind==='更正決定')),effective},
    referrals:{total:referrals.length,supplemented:referrals.filter(q=>q.supplements).length,
      results:count(referrals,r=>r.result),era:grouped('era'),status:grouped('status')},
    rows:{paid,referrals,organization}}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const year=Number(process.argv[2]??1991),seed=Number(process.argv[3]??761)
  if(![1979,1991].includes(year)||!Number.isSafeInteger(seed))throw Error('請指定起點 1979 或 1991 及整數種子。')
  const from=year===1991?300:0
  const sample=process.argv[4]==='--sample'
  if(process.argv.length>(sample?5:4))throw Error('年份、種子以外僅接受 --sample。')
  const plan:Plan={seed,year:year===1991?1991:1979,difficulty:'標準',route:'無玩家',orders:'自治',years:50}
  const s=sample?world(plan):newSociety(seed)
  if(sample)play(s,plan,[])
  else{
    s.w.difficulty='標準'
    for(let t=1;t<=from+1200;t++)societyStep(s,t)
  }
  console.log(JSON.stringify({...(sample?{inspectionCareer:true}:{}),...engineeringAudit(s,from)},null,2))
}
