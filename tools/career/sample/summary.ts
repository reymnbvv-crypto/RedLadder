import {edition} from '../../../packages/career/api.ts'
import {empty,compare,contestCounts,phases,type Frequency,type Cell} from './metrics.ts'
import {key} from './policy.ts'
import type {Run} from './record.ts'
import {plans} from './plan.ts'

const sum=(a:number[])=>a.reduce((n,x)=>n+x,0)
const ratio=(n:number,k:number)=>k?Math.round(n/k*10000)/10000:null
const avg=(values:number[])=>ratio(sum(values),values.length)
const maximum=(a:number[])=>a.reduce((x,y)=>Math.max(x,y),0)
function quantile(a:number[],p:number){
  if(!a.length)return null
  const sorted=a.slice().sort((a,b)=>a-b)
  return sorted[Math.ceil(sorted.length*p)-1]
}
function groups<T>(a:T[],label:(item:T)=>string){
  const m=new Map<string,T[]>()
  for(const r of a){
    const k=label(r),v=m.get(k)??[]
    v.push(r);m.set(k,v)
  }
  return [...m].sort(([a],[b])=>compare(a,b))
}
function accumulate(values:Frequency[]){
  const out=empty()
  for(const item of values)for(const k of phases)out[k]+=item[k]
  return out
}
type Density=Record<keyof Frequency,number|null>
function density(periods:number,events:Frequency){
  // 個別崗位可能只見首期交接前的處分。保留原數，沒有當期人年時不填密度。
  const out:Density=empty()
  for(const k of phases)out[k]=periods>0?events[k]*24000/periods:null
  return out
}
function pool(values:Cell[]){
  const periods=sum(values.map(v=>v.periods))
  const events=accumulate(values.map(v=>v.events))
  return {periods,personYears:ratio(periods,24),events,perThousand:density(periods,events)}
}
function careers(rows:Run[]){
  const results=rows.flatMap(r=>r.result.player?[r.result.player]:[])
  const dates=results.flatMap(p=>p.crew.years).filter(v=>v.periods===24&&v.inOffice===24)
  const calm=dates.filter(v=>!v.investigator&&!v.risk&&!v.renewal&&!v.crisis&&!v.caseStops)
  const role=results.map(p=>p.journey)
  const sumOf=(f:(q:typeof role[number])=>number)=>sum(role.map(f))
  const offers=role.flatMap(r=>r.recruitment.offers),claims=role.flatMap(r=>r.recruitment.claims)
  const recruitment={notices:offers.length,available:offers.filter(o=>o.ready&&(o.local||o.assist)).length,
    local:sum(offers.map(o=>o.local)),assist:sum(offers.map(o=>o.assist)),
    appliedLocal:claims.filter(c=>c.mode==='申請承辦').length,appliedAssist:claims.filter(c=>c.mode==='申請協查').length,
    commissioned:claims.filter(c=>c.commission).length}
  const stages=role.flatMap(r=>r.judgments)
  const grade=Array.from({length:9},(_,i)=>{
    const counts=role.map(q=>q.chances[i])
    const periods=sum(counts.map(c=>c.t)),reached=counts.flatMap(c=>c.first===undefined?[]:[c.first/24])
    const blocks:Record<string,number>={}
    for(const row of counts)for(const [key,n] of Object.entries(row.blocks))blocks[key]=(blocks[key]??0)+n
    return {grade:i,periods,exposed:counts.filter(c=>c.t>0).length,firstYears:avg(reached),firstMedian:quantile(reached,.5),
      top:results.filter(p=>p.topGrade===i).length,retired:role.filter(q=>q.retireGrade===i).length,
      noVacancy:sum(counts.map(c=>c.noVacancy)),unready:sum(counts.map(c=>c.unready)),available:sum(counts.map(c=>c.available)),
      invited:counts.filter(c=>c.offers>0).length,openings:sum(counts.map(c=>c.openings)),
      ...contestCounts(counts.flatMap(c=>c.rounds)),early:sum(counts.map(c=>c.early)),
      promotions:sum(counts.map(c=>c.promoted)),blocks,
      energy:ratio(sum(counts.map(c=>c.energy)),periods),low:sum(counts.map(c=>c.low)),heavy:sum(counts.map(c=>c.highLoad)),
      lowAtHighLoad:sum(counts.map(c=>c.lowAtHighLoad)),highEnergySum:sum(counts.map(c=>c.highEnergySum)),
      energySum:sum(counts.map(c=>c.energy)),empty:sum(counts.map(c=>c.empty)),full:sum(counts.map(c=>c.full))}
  })
  return {grade,recruitment,periods:sum(grade.map(g=>g.periods)),
    minimum:quantile(role.map(r=>Math.min(...r.chances.map(q=>q.minimum))),.5),
    opposition:sumOf(r=>r.competition),qualification:sumOf(r=>r.failure),rotations:sumOf(r=>r.lateral),tours:sumOf(r=>r.tours),
    central:role.filter(r=>r.committee.some(q=>q.role==='中央委員')).length,
    alternate:role.filter(r=>r.committee.some(q=>q.role==='中央候補委員')).length,
    substitute:role.filter(r=>r.committee.some(q=>q.route==='遞補')).length,
    bands:groups(calm,v=>v.band).map(([band,years])=>({
      band,years:years.length,stops:avg(years.map(v=>v.stops)),operations:avg(years.map(v=>v.choices)),
      matters:avg(years.map(v=>v.matters)),major:avg(years.map(v=>v.major)),p95:quantile(years.map(v=>v.major),.95),
      meetings:avg(years.map(v=>v.council)),delegated:sum(years.map(v=>v.delegated)),manual:sum(years.map(v=>v.manual))
    })),
    workYears:dates.length,calm:calm.length,calmStops:avg(calm.map(v=>v.stops)),calmMatters:avg(calm.map(v=>v.matters)),
    calmMajor:avg(calm.map(v=>v.major)),calmOperations:avg(calm.map(v=>v.choices)),
    delegated:sum(dates.map(v=>v.delegated)),manual:sum(dates.map(v=>v.manual)),council:sum(dates.map(v=>v.council)),
    riskYears:dates.filter(v=>v.risk).length,crisisYears:dates.filter(v=>v.crisis).length,selectionYears:dates.filter(v=>v.renewal).length,
    gap:{noIncome:sumOf(r=>r.gap.noIncome),away:sumOf(r=>r.gap.away),tuition:sumOf(r=>r.gap.tuition),
      retired:sumOf(r=>r.gap.retired),core:sumOf(r=>r.gap.core),rented:sumOf(r=>r.gap.rented)},
    months:sumOf(r=>r.regularMonths),basicMonths:sumOf(r=>r.basicMonths),upgradeMonths:sumOf(r=>r.upgradeMonths),
    arrearsMonths:sumOf(r=>r.arrearsMonths),political:sumOf(r=>r.political),collaboration:sumOf(r=>r.collaboration),
    assignee:sum(dates.map(v=>v.assignee)),voluntary:sum(dates.map(v=>v.voluntary)),
    judgments:groups(stages,q=>q.kind).map(([kind,set])=>({kind,n:set.length})),
    execution:role.filter(v=>v.judgments.some(i=>i.executed)).length}
}
function summarize(rows:Run[]){
  const player=rows.flatMap(r=>r.result.player?[r.result.player]:[])
  const years=player.flatMap(p=>p.crew.years).filter(y=>y.periods===24)
  const quiet=years.filter(y=>y.inOffice===24&&!y.investigator&&!y.risk)
  const clicks=player.flatMap(p=>Object.values(p.crew.byFile).map(n=>n.subject+n.assignee+n.voluntary))
  const total=rows.map(r=>r.result),stats=total.map(r=>r.stats)
  const courts=stats.flatMap(a=>a.judicial)
  const count=(labels:string[])=>groups(labels,k=>k).map(([label,items])=>({label,n:items.length}))
  const byStage=groups(player,p=>p.stage).map(([stage,group])=>({stage,n:group.length}))
  const points=sum(player.map(p=>p.office.points)),annual=sum(player.map(p=>p.household.years))
  const values=total.map(r=>r.scale.serving)
  const max=maximum(player.flatMap(p=>p.crew.years.map(y=>y.peak)))
  return {
    congress:{principals:sum(total.map(t=>t.congress.principals)),alternates:sum(total.map(t=>t.congress.alternates)),
      replacements:sum(total.map(t=>t.congress.replacements)),withReplacement:total.filter(t=>t.congress.replacements>0).length},
    games:rows.length,byStage,gamePeriods:sum(total.map(r=>r.periods)),raw:accumulate(stats.map(a=>a.raw)),
    offDuty:accumulate(stats.map(a=>a.offDuty)),...pool(stats.flatMap(a=>a.cells)),
    named:sum(stats.map(a=>a.named)),filed:sum(stats.map(a=>a.filed)),sanctioned:sum(stats.map(a=>a.sanctioned)),
    preliminarySteps:sum(stats.map(a=>a.preliminarySteps)),agencyTransfers:sum(stats.map(a=>a.agencyTransfers)),
    additions:sum(stats.map(a=>a.added)),reopened:sum(stats.map(a=>a.reopened)),merged:sum(stats.map(a=>a.merged)),
    split:sum(stats.map(a=>a.split)),initialFiles:sum(stats.map(a=>a.raw.線索-a.split)),
    organizational:sum(stats.map(a=>a.control)),organizationCorrections:sum(stats.map(a=>a.controlCorrections)),
    organizationCurrent:sum(stats.map(a=>a.controlCurrent)),corrections:sum(stats.map(a=>a.corrected)),retrials:sum(stats.map(a=>a.newTrial)),
    justice:{n:courts.length,stages:count(courts.map(c=>c.stage)),last:count(courts.map(c=>c.last)),
      final:courts.filter(c=>c.final).length,appeals:count(courts.flatMap(c=>c.appeal??[])),
      complaints:count(courts.flatMap(c=>c.complaint??[]))},
    officePromotions:sum(total.map(v=>v.allPromotions)),
    scale:{min:Math.min(...values),max:maximum(values),median:quantile(values,.5),
      averageGroups:avg(total.map(v=>v.scale.pactGroups)),averageMembers:avg(total.map(v=>v.scale.inBlocs)),
      largestPopulation:maximum(total.map(v=>v.scale.people)),mostDocuments:maximum(total.map(v=>v.scale.facts))},
    changes:{hearings:sum(total.map(v=>v.changes.hearings)),moves:sum(total.map(v=>v.changes.moved)),
      cross:sum(total.map(v=>v.changes.crossed)),exchanges:sum(total.map(v=>v.changes.exchanges)),
      hired:sum(total.map(v=>v.changes.hired)),retired:sum(total.map(v=>v.changes.retired)),resigned:sum(total.map(v=>v.changes.resigned)),
      deals:sum(total.map(v=>v.changes.deals))},
    player:!player.length?null:{
      careers:careers(rows),
      points,averageEnergy:ratio(sum(player.map(p=>p.office.energy)),points),lowEnergy:ratio(sum(player.map(p=>p.office.lowEnergy)),points),
      noInsight:ratio(sum(player.map(p=>p.office.withoutInsight)),points),fullInsight:ratio(sum(player.map(p=>p.office.fullInsight)),points),
      averageDetail:ratio(sum(player.map(p=>p.office.detail)),points),averageContacts:ratio(sum(player.map(p=>p.office.contacts)),points),
      annual,deficit:sum(player.map(p=>p.household.deficit)),withDebt:player.filter(p=>p.household.debt>0).length,
      inBloc:player.filter(p=>p.blocMemberships>0).length,
      n:player.length,promoted:player.filter(p=>p.promotions>0).length,promotions:sum(player.map(p=>p.promotions)),
      promotionShare:ratio(player.filter(p=>p.promotions>0).length,player.length),
      avgTopGrade:avg(player.map(p=>p.topGrade)),lost:sum(player.map(p=>p.lost)),
      firstPromotionYears:avg(rows.flatMap(r=>r.result.player?.firstPromotion===undefined?[]:
        [(r.result.player.firstPromotion-r.result.from)/24])),
      died:player.filter(p=>p.died).length,retired:player.filter(p=>p.retired).length,
      proposals:sum(player.map(p=>p.proposals)),agreed:sum(player.map(p=>p.agreed)),acted:sum(player.map(p=>p.acted)),
      paid:sum(player.map(p=>p.paid)),inspections:sum(player.map(p=>p.inspections)),
      cases:clicks.length,withoutClick:clicks.filter(n=>!n).length,clicks:sum(clicks),avgClicks:avg(clicks),p95Clicks:quantile(clicks,.95),
      years:years.length,stopsPerYear:avg(years.map(y=>y.stops)),decisionsPerYear:avg(years.map(y=>y.choices)),
      caseStopsPerYear:avg(years.map(y=>y.caseStops)),p95CaseStops:quantile(years.map(y=>y.caseStops),.95),
      quietYears:quiet.length,quietOverTwo:quiet.filter(y=>y.caseStops>2).length,
      peakAssignments:max,aboveThree:player.filter(p=>p.crew.years.some(y=>y.peak>3)).length
    }
  }
}

// 僅比較相同起點、種子、難度、路線及預定長度，兩局都跑完的整年。沿途分歧不作因果估計。
function paired(rows:Run[]){
  const pairs=[]
  for(const [id,candidates] of groups(rows,r=>key({...r.plan,orders:'自治'}))){
    const a=candidates.find(r=>r.plan.orders==='逐案親議')?.result.player
    const b=candidates.find(r=>r.plan.orders==='委託日常')?.result.player
    if(!a||!b)continue
    const delta=a.crew.years.flatMap((y,i)=>{
      const z=b.crew.years[i]
      if(y.periods!==24||z?.periods!==24||y.since!==z.since)return []
      return [{choices:z.choices-y.choices,stops:z.stops-y.stops,caseStops:z.caseStops-y.caseStops}]
    })
    pairs.push({id,years:delta.length,choices:sum(delta.map(v=>v.choices)),stops:sum(delta.map(v=>v.stops)),
      caseStops:sum(delta.map(v=>v.caseStops)),sameDuration:a.crew.years.length===b.crew.years.length&&
        a.crew.years.at(-1)?.periods===b.crew.years.at(-1)?.periods})
  }
  const years=sum(pairs.map(p=>p.years))
  return {pairs,years,choiceDelta:ratio(sum(pairs.map(p=>p.choices)),years),stopDelta:ratio(sum(pairs.map(p=>p.stops)),years),
    caseStopDelta:ratio(sum(pairs.map(p=>p.caseStops)),years)}
}
export function aggregate(input:Run[],suite:'career'|'baseline'='baseline'){
  const rows=input.slice().sort((a,b)=>compare(a.id,b.id))
  if(!rows.length)throw Error('沒有完成場次。')
  if(new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.engine)).size!==1)
    throw Error('場次重複或規則不一致。')
  const completed=new Set(rows.map(r=>r.id)),expected=plans({suite}).map(key)
  const missing=expected.filter(k=>!completed.has(k)),extra=[...completed].filter(k=>!expected.includes(k))
  const by=(group:(row:Run)=>string)=>groups(rows,group).map(([label,set])=>({label,...summarize(set)}))
  const cells=rows.flatMap(r=>r.result.stats.cells.map(c=>({...c,difficulty:r.plan.difficulty})))
  const strata=groups(cells,c=>[c.decade,c.post,c.difficulty].join('/')).map(([,poolRows])=>{
    const {decade,post,difficulty}=poolRows[0]
    return {decade,post,difficulty,...pool(poolRows)}
  })
  return {
    edition,engine:rows[0].engine,suite,coverage:{expected:expected.length,matched:expected.length-missing.length,missing,extra},
    total:summarize(rows),byYear:by(r=>String(r.plan.year)),byDifficulty:by(r=>r.plan.difficulty),
    byRoute:by(r=>r.plan.route),byOrder:by(r=>r.plan.orders),
    distribution:by(r=>[r.plan.year,r.plan.route,r.plan.difficulty].join('/')),
    strata,delegation:paired(rows),
    ledger:rows.map(r=>({id:r.id,checksum:r.checksum,actionDigest:r.result.actionDigest,from:r.result.from,until:r.result.until}))
  }
}
export type Summary=ReturnType<typeof aggregate>

const n=(x:number|null|undefined)=>x==null?'—':String(Math.round(x*100)/100)
const vector=(f:Density)=>phases.map(k=>{
  const x=f[k]
  return x!==null&&x>0&&x<0.005?'＜0.005':n(x)
}).join(' | ')
const headers=phases.join(' | ')
const source=(v:Summary['byRoute'][number])=>v.label+' | '+v.games+' | '+n(v.personYears)+' | '+vector(v.perThousand)
function table(head:string,lines:string[]){
  return ['| '+head+' |','| '+head.split(' | ').map(()=>'---').join(' | ')+' |',
    ...lines.map(l=>'| '+l+' |'),''].join('\n')
}
export function report(s:Summary){
  const t=s.total,p=t.player,paired=s.delegation
  const lines=[
    '# '+edition+' 生涯抽樣',
    '共 '+t.games+' 局、'+n(t.personYears)+' 官員人年。標準 200 局清單命中 '+s.coverage.matched+' 局，缺 '+s.coverage.missing.length+' 局，另有清單外 '+s.coverage.extra.length+' 局。規則摘要 '+s.engine.slice(0,12)+'。',
    '## 每千在職官員人年',
    table('難度 | 局數 | 官員人年 | '+headers,s.byDifficulty.map(source)),
    '每局從報到後第一期計算人年，每年 24 期。按原職任期加總，一人多職按紀檢、監察分工優先，其他依原席，主官、黨務優先，其餘按劇本職級編號 0～1 和 2 以上分組。線索、初核及立案按發生期及首位被指對象歸組，處分及司法依每位當事人。同批免職、移送採執行前席位，離職後的司法進展另列於無當期任職。先合併事件與人年，再計密度。「—」表示缺少分母。',
    table('年代 | 崗位 | 難度 | 官員人年 | '+headers,s.strata.map(v=>
      [v.decade+' 年代',v.post,v.difficulty,n(v.personYears),vector(v.perThousand)].join(' | '))),
    '## 原始筆數',
    table('口徑 | '+headers,['全部 | '+vector(t.raw),'在職 | '+vector(t.events),'無當期任職 | '+vector(t.offDuty)]),
    table('難度（含無當期任職） | '+headers,s.byDifficulty.map(v=>v.label+' | '+vector(v.raw))),
    '線索按受理建卷數計，含首次收件建卷 '+t.initialFiles+' 件及分案子卷 '+t.split+' 件。母卷與子卷的兩則分案紀錄合計一次，分案沿用原有線索。補入線索 '+t.additions+' 筆，重查 '+t.reopened+' 次，併卷 '+t.merged+' 次。初核欄計開始次數，含補核的實際工作批次 '+t.preliminarySteps+' 次。',
    '收件涉及 '+t.named+' 人，立案涉及 '+t.filed+' 人，處分涉及 '+t.sanctioned+' 人。每局按人去重後加總。沿用前史案件可在本期只見後續階段，因此各欄不作同批轉換率。',
    '處分欄計原處理決定中有黨紀或行政、政務處分的原件，同一份原件只計一次。更正決定共 '+t.corrections+' 件，另列。',
    '觀察期內作出的決定中，含組織處理的原決定 '+t.organizational+' 件，含組織處理的更正決定 '+t.organizationCorrections+' 件。兩類中期末仍有效的共 '+t.organizationCurrent+' 件。期末數與前兩項重疊。',
    '全國名冊自報到後計入中央委員選舉當選及連任 '+t.congress.principals+' 席次、候補當選及連任 '+t.congress.alternates+
      ' 席次。另有 '+t.congress.withReplacement+' 局發生遞補，共 '+t.congress.replacements+' 席次。含自治人員，與玩家個人結果分列。',
    '司法移送按每位當事人每輪審理的實際移送日各計一次。同款送司法核對不重計。管轄移交 '+t.agencyTransfers+' 次另列。改判按二審改判的原件日期計，另有重新裁判 '+t.retrials+' 件。'
  ]
  if(t.justice.n){
    const list=(a:typeof t.justice.stages)=>a.map(d=>d.label+' '+d.n).join('、')||'無'
    lines.push('逐人核對報到後 '+t.justice.n+' 次司法移送，截至各局觀察終點的階段為'+list(t.justice.stages)+'。其中 '+t.justice.final+' 筆有確定日。',
      '末份裁判或檢察決定分布為'+list(t.justice.last)+'。一審判決答覆為'+list(t.justice.appeals)+'。特定不起訴申訴答覆為'+list(t.justice.complaints)+'。程序待核尚無確定日，執行待核已有生效裁判並須續核。按觀察終點列一次，末份裁判未必確定。')
  }
  if(p){
    const sets=s.byRoute.filter(v=>v.player)
    const recruitment=sets.find(v=>v.label==='紀檢監察')?.player?.careers.recruitment
    lines.push(
      '## 路線與操作',
      table('路線 | 局數 | 實際結果 | 曾提拔人數 | 提拔次數 | 最高級別平均 | 退休人數 | 死亡人數',
        sets.map(v=>[v.label,v.games,v.byStage.map(r=>r.stage+' '+r.n).join('、'),v.player!.promoted,v.player!.promotions,
          n(v.player!.avgTopGrade),v.player!.retired,v.player!.died].join(' | '))),
      table('委託 | 完整年 | 每年必停 | 每年選擇 | 涉案必停／年 | 每案操作 | 同時承辦峰值',
        s.byOrder.filter(v=>v.player).map(v=>{
          const a=v.player!
          return [v.label,a.years,n(a.stopsPerYear),n(a.decisionsPerYear),n(a.caseStopsPerYear),n(a.avgClicks),a.peakAssignments].join(' | ')
        })),
      '同一半月的多次待答只算一次必停，選擇逐次計。涉案含當事人與承辦。本人獲通知或正式授權 '+p.cases+' 案，'+
        p.withoutClick+' 案無本人操作。每案操作包含正式答覆與本人主動調閱。一般在職整年 '+p.quietYears+' 年，其中涉案必停超過兩次 '+p.quietOverTwo+' 年。峰值超過三案 '+p.aboveThree+' 局。',
      '報到後每 24 期為完整年，未滿一年不列入年平均。一般在職整年採全年在職、無紀檢監察分工、未主動提議或接受往來的近似。以本人主動索求和達成約定的原件日期分別歸年，報到當期行為併入首年。承辦峰值按個案團隊授權期間計，涵蓋自治處理的案件。',
      '完整生涯與固定首項依前台規則，多期推進遇新撞期提醒時停下，單步照常推進。五條舊基準路線保留原推進方式。單純提醒不計為本人必答。',
      ...(recruitment?['紀檢監察路線於必答處理完、仍可操作的半月查補員通知，共 '+recruitment.notices+
        ' 期，列出承辦 '+recruitment.local+' 件次、協查 '+recruitment.assist+' 件次。其中有選項且精力及時段許可 '+
        recruitment.available+' 期。申請承辦 '+recruitment.appliedLocal+' 次、申請協查 '+recruitment.appliedAssist+' 次。核有委派原件 '+
        recruitment.commissioned+' 次。每期最多申請一件，匿名申請不算閱卷，機關逕行指派另計。']:[]),
      paired.years?'配對 '+paired.pairs.length+' 組、共同完整年 '+paired.years+' 年。委託日常減逐案親議，年均選擇差 '+n(paired.choiceDelta)+
        '，必停差 '+n(paired.stopDelta)+'，涉案必停差 '+n(paired.caseStopDelta)+'。':'尚無逐案親議與委託日常的同條件完整年配對，不能據分組平均判定委託效果。',
      '## 在職與晉升',
      table('現級 | 在職人數 | 在職半月 | 無下一級實缺（半月） | 基本資格未齊（半月） | 至少一缺符合基本資格（半月） | 曾入圍人數 | 入圍原缺數 | 入圍輪數 | 願參評輪數 | 實際提拔 | 其中破格 | 報到至從本級首次提拔平均年數 | 最高級別人數 | 退休人數',
        p.careers.grade.map(g=>[g.grade,g.exposed,g.periods,g.noVacancy,g.unready,g.available,g.invited,g.openings,g.offers,g.accepted,g.promotions,g.early,n(g.firstYears),g.top,g.retired].join(' | '))),
      '從報到到各級首次到任按實際半月折年。全國下一級待補中至少一席符合基本資格即列入，可能已有他人入圍、本人未獲徵詢或尚未開放報名。尚未計意願、職務迴避複核及抽查範圍。已定人選者不計待補。資格分因只列當期第一份在案缺額的首項未滿條件。',
      table('現級 | 提拔徵詢 | 未參評 | 願參評 | 複核未過 | 暫未表決 | 未形成決定 | 比較落選 | 交接未成 | 待議決 | 待交接 | 結果待核 | 本輪到任',
        p.careers.grade.filter(g=>g.offers).map(g=>[g.grade,g.offers,g.declined,g.accepted,g.qualification,g.noVote,g.noDecision,
          g.competition,g.handover,g.pendingVote,g.pendingStart,g.unresolved,g.appointed].join(' | '))),
      '入圍以本人收到提拔徵詢並完成答覆為準。每局同一席、同一出缺期算一個原缺，退回再提另計一輪。願參評各輪按決定日、來文和交接登記分列互斥結果。期末仍在辦者分列待議決與待交接，缺少結論及在辦原件時列結果待核。實際提拔按全期任職紀錄核算，另查本輪到任能否逐筆對應。越級入圍與提拔均記在原任級，半月實缺只查下一級。',
      table('現級 | 提名時點 | 徵詢輪數 | 初選人次 | 初選僅本人 | 本人通過複核輪數 | 同輪合格對手人次 | 每輪平均對手 | 複核後僅本人 | 本輪到任',
        p.careers.grade.flatMap(g=>([g.initial,g.expanded]).flatMap((r,i)=>r.offers?
          [[g.grade,i?'擴查期':'擴查前',r.offers,r.shortlisted,r.single,r.reviewed,r.rivals,n(ratio(r.rivals,r.reviewed)),r.alone,r.appointed].join(' | ')]:[]))),
      '按出缺與提名相差滿四個半月期（兩個月）區分擴查期，不能據此認定本人靠擴查入圍。初選人次計徵詢所附名單，含本人。合格對手只計本人也通過複核的輪次，依同輪已核實的其他候選人計算，無此分母時以「—」表示。各局原始結果按席位保留出缺、提名、決定、預定交接期及兩階段名單。',
      table('現級 | 初選提拔對手 | 初選同級對手 | 初選來源待核 | 複核提拔對手 | 複核同級對手 | 複核來源待核 | 可比較輪數 | 本人領先 | 同分 | 落後 | 平均初評分差',
        p.careers.grade.filter(g=>g.offers).map(g=>{
          const {shortlist:a,verified:b,comparable,ahead,tied,behind,gapSum}=g.comparison
          return [g.grade,a.promoting,a.lateral,a.unknown,b.promoting,b.lateral,b.unknown,comparable,ahead,tied,behind,n(ratio(gapSum,comparable))].join(' | ')
        })),
      '對手按入圍當時的實任級別分為提拔與同級調入，計人次。複核欄只計本人與對手均通過的輪次。初評分差以本人減去同輪初榜最高分對手，正值表示領先。僅本人入圍或初評資料不全時不計分差。初榜次序可能另受提名意見調整。',
      table('現級 | 本人通過複核輪數 | 表決通過 | 表決未成 | 暫未表決 | 上級接補 | 程序待核 | 表決後本人到任 | 上級接補後本人到任',
        p.careers.grade.filter(g=>g.offers).map(g=>{
          const r=g.proceedings
          return [g.grade,r.reviewed,r.voted,r.failedVote,r.notVoted,r.upper,r.unknown,r.votedAppointments,r.upperAppointments].join(' | ')
        })),
      '議決方式僅列本人通過複核的輪次。表決通過或久懸由上級協調接補須有當輪勝出人與任用程序，獲選者可以是對手。表決未成與暫未表決依本人當期收到的退回通知區分。無法核對時列程序待核。',
      table('現級 | 一般負荷半月 | 平均精力 | 精力低於 30 次 | 高負荷半月 | 平均精力 | 精力低於 30 次 | 調研空額半月 | 調研滿額半月',
        p.careers.grade.map(g=>[g.grade,g.periods-g.heavy,n(ratio(g.energySum-g.highEnergySum,g.periods-g.heavy)),g.low-g.lowAtHighLoad,
          g.heavy,n(ratio(g.highEnergySum,g.heavy)),g.lowAtHighLoad,g.empty,g.full].join(' | '))),
      '按實任且能履職的半月期末取樣。累積負荷達 5 列高負荷。調研空額指持有零條，滿額指六條。個人最低期末精力中位數 '+n(p.careers.minimum)+'。',
      '完整在職年 '+p.careers.workYears+'，平穩年 '+p.careers.calm+'。平穩年平均主要事項 '+n(p.careers.calmMatters)+'、需取捨的決定 '+n(p.careers.calmMajor)+'、必停 '+n(p.careers.calmStops)+'、全部答覆 '+n(p.careers.calmOperations)+'。同一人事案的會前、協調及表決共算一件。同卷重答按首次需要取捨的日期歸年。此處平穩年另排除有換屆、危機或涉案必停的在職年。手動採組織意見 '+p.careers.manual+' 次，系統委託 '+p.careers.delegated+' 次。',
      table('平穩年實任層級 | 在職年 | 年均主要事項 | 年均人事案 | 年均需取捨決定 | 決定 P95 | 年均必停 | 年均全部答覆 | 手動採組織意見次數 | 系統委託次數',
        p.careers.bands.map(b=>[b.band,b.years,n(b.matters),n(b.meetings),n(b.major),n(b.p95),n(b.stops),n(b.operations),b.manual,b.delegated].join(' | '))),
      '依全年逐期實任職位分組，年中跨組另列，掛職和借調保留原實任。人事案的再議仍計實際答覆，每個出缺案只計一次。系統委託含各領域。',
      '## 後續平衡觀察',
      '終局在職人數最少 '+t.scale.min+'、中位 '+t.scale.median+'、最多 '+t.scale.max+'。平均每局有 '+n(t.scale.averageGroups)+' 個至少兩人的往來集團。報到後全體人事案送議 '+t.changes.hearings+' 次，含暫未表決與上級接補。調動地點 '+t.changes.moves+' 人次，其中跨省 '+t.changes.cross+' 人次，另有交流 '+t.changes.exchanges+' 人次。',
      '以本人在職且可履職的推進前狀態為準，記錄 '+p.points+' 次。詳細記帳平均 '+n(p.averageDetail)+' 人，工作圈 '+n(p.averageContacts)+' 人。精力平均 '+n(p.averageEnergy)+'，低於 30 比例 '+n(p.lowEnergy)+'。調研情報為零比例 '+n(p.noInsight)+'，達上限比例 '+n(p.fullInsight)+'。按操作取樣，事件較多的年份權重較高。',
      '基本用度缺口中，無經常收入 '+p.careers.gap.noIncome+' 個月、兩地居住 '+p.careers.gap.away+' 個月、子女學費 '+p.careers.gap.tuition+
        ' 個月、領退休待遇後 '+p.careers.gap.retired+' 個月。以上可重疊。只算日常生活費已超過經常收入 '+p.careers.gap.core+
        ' 個月。扣除異地租金及探親費後可補平 '+p.careers.gap.rented+' 個月。',
      '本人家庭全年收支 '+p.annual+' 戶年，支出高於收入 '+p.deficit+' 戶年。結束時有負債 '+p.withDebt+' 局，有往來集團成員身分 '+p.inBloc+' 局。起點前的月份和未結算的末年不計入年度收支。',
      '## 解讀限制',
      s.suite==='career'?'完整清單預設十種玩法，觀察 46 年或至身故。自訂樣本以實際起訖為準。無玩家只計自治。高風險謀利採法律專業和高幹子弟，其餘玩家採工農家庭。平穩年排除未滿年、未全程在職、專職紀檢監察、本人涉險、涉案必停、個人換屆及危機決定年份。':
        '退休路線以 29 歲女性報到，預設觀察 32 年，其他比較路線預設 15 年。年齡、性別、觀察長度及自然案由有差異，不能直接解讀為難度效果。稀有分支另以定向測例核對。'
    )
  }
  return lines.join('\n\n')+'\n'
}
