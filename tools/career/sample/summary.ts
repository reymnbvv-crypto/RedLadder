import {edition} from '../../../packages/career/api.ts'
import {empty,compare,phases,type Frequency,type Cell} from './metrics.ts'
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
    changes:{ballots:sum(total.map(v=>v.changes.hearings)),moves:sum(total.map(v=>v.changes.moved)),
      cross:sum(total.map(v=>v.changes.crossed)),exchanges:sum(total.map(v=>v.changes.exchanges)),
      hired:sum(total.map(v=>v.changes.hired)),retired:sum(total.map(v=>v.changes.retired)),resigned:sum(total.map(v=>v.changes.resigned)),
      deals:sum(total.map(v=>v.changes.deals))},
    player:!player.length?null:{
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
export function aggregate(input:Run[]){
  const rows=input.slice().sort((a,b)=>compare(a.id,b.id))
  if(!rows.length)throw Error('沒有完成場次。')
  if(new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.engine)).size!==1)
    throw Error('場次重複或規則不一致。')
  const completed=new Set(rows.map(r=>r.id)),expected=plans().map(key)
  const missing=expected.filter(k=>!completed.has(k)),extra=[...completed].filter(k=>!expected.includes(k))
  const by=(group:(row:Run)=>string)=>groups(rows,group).map(([label,set])=>({label,...summarize(set)}))
  const cells=rows.flatMap(r=>r.result.stats.cells.map(c=>({...c,difficulty:r.plan.difficulty})))
  const strata=groups(cells,c=>[c.decade,c.post,c.difficulty].join('/')).map(([,poolRows])=>{
    const {decade,post,difficulty}=poolRows[0]
    return {decade,post,difficulty,...pool(poolRows)}
  })
  return {
    edition,engine:rows[0].engine,coverage:{expected:expected.length,matched:expected.length-missing.length,missing,extra},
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
    '司法移送按每位當事人每輪審理的實際移送日各計一次。同款送司法核對不重計。管轄移交 '+t.agencyTransfers+' 次另列。改判按二審改判的原件日期計，另有重新裁判 '+t.retrials+' 件。'
  ]
  if(t.justice.n){
    const list=(a:typeof t.justice.stages)=>a.map(d=>d.label+' '+d.n).join('、')||'無'
    lines.push('逐人核對報到後 '+t.justice.n+' 次司法移送，截至各局觀察終點的階段為'+list(t.justice.stages)+'。其中 '+t.justice.final+' 筆有確定日。',
      '末份裁判或檢察決定分布為'+list(t.justice.last)+'。一審判決答覆為'+list(t.justice.appeals)+'。特定不起訴申訴答覆為'+list(t.justice.complaints)+'。程序待核尚無確定日，執行待核已有生效裁判並須續核。按觀察終點列一次，末份裁判未必確定。')
  }
  if(p){
    const sets=s.byRoute.filter(v=>v.player)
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
        p.withoutClick+' 案無本人操作。每案操作包含正式答覆與本人主動調閱。平穩整年 '+p.quietYears+' 年，其中涉案必停超過兩次 '+p.quietOverTwo+' 年。峰值超過三案 '+p.aboveThree+' 局。',
      '報到後每 24 期為完整年，未滿一年不列入年平均。平穩年採全年在職、無紀檢監察分工、未主動提議或接受往來的近似。以本人主動索求和達成約定的原件日期分別歸年，報到當期行為併入首年。承辦峰值按個案團隊授權期間計，涵蓋自治處理的案件。',
      paired.years?'配對 '+paired.pairs.length+' 組、共同完整年 '+paired.years+' 年。委託日常減逐案親議，年均選擇差 '+n(paired.choiceDelta)+
        '，必停差 '+n(paired.stopDelta)+'，涉案必停差 '+n(paired.caseStopDelta)+'。':'尚無逐案親議與委託日常的同條件完整年配對，不能據分組平均判定委託效果。',
      '## 後續平衡觀察',
      '終局在職人數最少 '+t.scale.min+'、中位 '+t.scale.median+'、最多 '+t.scale.max+'。平均每局有 '+n(t.scale.averageGroups)+' 個至少兩人的往來集團。報到後全體共進入人事表決 '+t.changes.ballots+' 次，調動地點 '+t.changes.moves+' 人次，其中跨省 '+t.changes.cross+' 人次，另有交流 '+t.changes.exchanges+' 人次。',
      '以本人在職且可履職的推進前狀態為準，記錄 '+p.points+' 次。詳細記帳平均 '+n(p.averageDetail)+' 人，工作圈 '+n(p.averageContacts)+' 人。精力平均 '+n(p.averageEnergy)+'，低於 30 比例 '+n(p.lowEnergy)+'。調研情報為零比例 '+n(p.noInsight)+'，達上限比例 '+n(p.fullInsight)+'。按操作取樣，事件較多的年份權重較高。',
      '本人家庭全年收支 '+p.annual+' 戶年，支出高於收入 '+p.deficit+' 戶年。結束時有負債 '+p.withDebt+' 局，有往來集團成員身分 '+p.inBloc+' 局。起點前的月份和未結算的末年不計入年度收支。',
      '## 解讀限制',
      '一般與紀檢路線以正常 22 歲報到。退休路線以 29 歲女性報到，預設觀察 32 年，其他路線預設 15 年。路線的年齡、性別、觀察長度及自然案由有差異，升遷和發現率不能直接解讀為難度效果。抽樣策略可提出異議、委託辯護和上訴，未主動補送供述或繳回款項。稀有分支另以定向測例核對。無死亡、升遷、立案或改判配額。'
    )
  }
  return lines.join('\n\n')+'\n'
}
