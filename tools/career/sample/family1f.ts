import {family,officer} from '../../../packages/career/events.ts'
import {rates} from '../../../packages/career/family.ts'
import {upkeep} from '../../../packages/career/eldercare.ts'
import {enterpriseValue} from '../../../packages/career/enterprise.ts'
import type {Game} from '../../../packages/career/life.ts'
import {home,me} from '../../../packages/career/society.ts'
import {age,year} from '../../../packages/career/time.ts'
import {ventureAssets} from '../../../packages/career/ventures.ts'

// 金額全用當期名目分。共同帳和本人帳分列，不把配偶私帳或孩子的負債當作現金。
function snapshot(g:Game){
  const p=me(g),f=home(g),t=g.w.t,mine=officer(p.id),own=f.arrangement!.own
  const deposits=g.finance.deposits.reduce((n,d)=>n+(d.owner===mine&&d.closed===undefined?d.principal:0),0)
  const property=g.holdings.items.reduce((n,item)=>{
    const share=item.titles.at(-1)?.shares.find(s=>s.owner===mine)
    return !share||item.closed!==undefined?n:n+item.value-Math.floor(item.value*(100-share.percent)/100)
  },0)
  const business=enterpriseValue(g),venture=ventureAssets(g)
  const unpaid=f.unpaid??0,mortgage=f.dwelling?.principal??0
  return {at:t,age:age(p.birth,t),cash:f.cash,own,deposits,housing:f.assets,property,business,
    venture:venture.equity,ventureDebt:venture.unlimitedDebt,debt:f.debt,mortgage,unpaid,
    net:f.cash+own+deposits+f.assets+property+business+venture.equity-venture.unlimitedDebt-f.debt-unpaid,
    harmony:f.harmony,trust:f.spouse?f.arrangement!.trust:null,married:!!f.spouse}
}
const sum=(xs:number[])=>xs.reduce((n,x)=>n+x,0)
const totals=()=>({months:0,income:0,expenses:0,savings:0,negative:0,basic:0,upgrade:0,education:0,support:0,nursing:0,mortgage:0})

// 在每次行動後及每期結算後呼叫，重複讀同一期不重算。只讀已發生的帳目。
export function familyRecorder(g:Game){
  const opening=snapshot(g),p=me(g),f=home(g),wallet=family(p.id)
  let lastAlive=opening,retirement:typeof opening|undefined
  const annual:Record<number,ReturnType<typeof totals>>={},regular=totals()
  const deficits={basicMonths:0,upgradeMonths:0,noIncome:0,education:0,support:0,nursing:0,mortgage:0,apart:0,
    borrowed:0,newUnpaid:0,peakUnpaid:0,peakDebt:0,longest:0,worst:0,worstAt:0}
  const relation={minHarmony:f.harmony,apartMonths:0,marriedMonths:0}
  const purchases:{at:number;age:number;kind:string;price:number;principal:number;payment:number}[]=[]
  const issues:{at:number;reason:string;difference:number}[]=[]
  let count=f.living?.length??0,streak=0,principal=0,interest=0,missed=0,maxOverdue=0
  let beforeIncome=0,beforeOut=0,major=f.major.length,loan=0,dueInterest=0,support=0
  const keep=()=>{
    beforeIncome=f.monthBefore?.[1]??0
    beforeOut=f.monthBefore?.[2]??0
    major=f.major.length
    loan=f.dwelling?.principal??0
    dueInterest=Math.round(loan*(f.dwelling?.annual??0)/1200)
    // 結算後才登記親屬身故。用結算前仍在供養名單的長輩計算下一次補給。
    const next=g.w.t+1
    support=sum((f.arrangement!.elders??[]).map(e=>upkeep(e,next,rates(next)[1])))
  }
  keep()
  function observe(){
    const t=g.w.t
    // 分配遺產後的共同帳已非本人退休資產，死亡結算另取遺產清冊。
    if(g.estate.settlement)return
    const m=f.living?.at(-1)
    if(m&&f.living!.length>count){
      const row=f.monthly.at(-1)
      if(!row||row[0]!==t||m.at!==t||f.living!.length!==count+1)throw Error('家計觀測漏期 '+t)
      count++
      // 本期月結含上半月已記帳款。先扣上半月，再扣本期另有原件的非經常收付。
      // 家計收據由 major 統一列示，不再從收付款原件扣第二次。月結新增未付仍屬應付。
      let income=row[1]-beforeIncome,expenses=row[2]-beforeOut+m.unpaid
      for(const item of f.major.slice(major))expenses-=item.paid??item.amount
      // 配偶身故的共同帳析產另有遺產清冊索引，現金帳照列，經常支出排除一次。
      const receipts=new Set([...Object.keys(g.book.heard[wallet]??{}),...g.estate.index[wallet]??[]])
      for(const id of receipts){
        const r=g.book.facts[id],x=r.payment
        if(r.at!==t||!x||r.kind==='家計')continue
        if(x.to===wallet&&r.kind!=='銀行借款')income-=x.cents
        if(x.from===wallet)expenses-=x.cents
      }
      const gap=m.basicGap+m.upgradeGap,savings=income-expenses
      if(gap!==Math.max(0,-savings))issues.push({at:t,reason:'月結缺口',difference:gap-Math.max(0,-savings)})
      if(m.gap&&m.gap.income!==income)issues.push({at:t,reason:'經常收入',difference:income-m.gap.income})
      const paid=loan-(f.dwelling?.principal??0),mortgage=paid+dueInterest
      principal+=paid;interest+=dueInterest
      const overdue=f.dwelling?.overdue??0
      if(overdue)missed++
      maxOverdue=Math.max(maxOverdue,overdue)
      for(const a of [regular,annual[year(t)]??=totals()]){
        a.months++;a.income+=income;a.expenses+=expenses;a.savings+=savings
        a.negative+=Number(gap>0);a.basic+=m.basicGap;a.upgrade+=m.upgradeGap
        a.education+=m.childFee??0;a.support+=support;a.nursing+=m.nursing??0;a.mortgage+=mortgage
      }
      // 赤字的同月負擔可以重疊，不能把這些月數相加視作赤字總月數。
      if(gap){
        deficits.basicMonths+=Number(m.basicGap>0);deficits.upgradeMonths+=Number(m.upgradeGap>0)
        deficits.noIncome+=Number(!income);deficits.education+=Number(!!m.childFee)
        deficits.support+=Number(!!support);deficits.nursing+=Number(!!m.nursing)
        deficits.mortgage+=Number(!!mortgage);deficits.apart+=Number(f.apart>0)
        deficits.longest=Math.max(deficits.longest,++streak)
        if(gap>deficits.worst){deficits.worst=gap;deficits.worstAt=t}
      }else streak=0
      deficits.borrowed+=m.borrowed;deficits.newUnpaid+=m.unpaid
      relation.apartMonths+=Number(f.apart>0);relation.marriedMonths+=Number(!!f.spouse)
    }
    const d=f.dwelling
    if(d?.at===t&&purchases.at(-1)?.at!==t)purchases.push({at:t,age:age(p.birth,t),kind:d.kind,price:d.price,principal:d.principal,payment:d.payment})
    deficits.peakDebt=Math.max(deficits.peakDebt,f.debt)
    deficits.peakUnpaid=Math.max(deficits.peakUnpaid,f.unpaid??0)
    relation.minHarmony=Math.min(relation.minHarmony,f.harmony)
    if(!p.death){
      lastAlive=snapshot(g)
      if(!retirement&&p.departure&&['提前退休','退休','病退'].includes(p.departure.reason)&&p.departure.at<=t)retirement=lastAlive
    }
    keep()
  }
  function finish(){
    const end=lastAlive.at
    const years=Object.entries(annual).filter(([,r])=>r.months===12)
    const ledger=f.annual.filter(r=>r[0]<=end&&annual[year(r[0])]?.months===12)
    const parents=f.major.filter(r=>r.at>=opening.at&&['父親','母親','父母'].includes(r.beneficiary))
    const bills=parents.filter(r=>r.reason!=='給父母添家用')
    const childAid=f.arrangement!.pupils??[]
    const persons=Object.keys(g.book.heard[wallet]??{}).map(id=>g.book.facts[id]).filter(r=>r.kind==='醫療支出'&&
      r.at>=opening.at&&r.payment?.from===wallet&&r.payment.benefit===officer(f.id))
    return {unit:'分',opening,retirement,lastAlive,regular,annual,deficits,issues,
      fullYears:{count:years.length,deficit:years.filter(([,r])=>r.savings<0).length,
        cashYears:ledger.length,allIncome:sum(ledger.map(r=>r[1])),allOut:sum(ledger.map(r=>r[2])),
        allDeficit:ledger.filter(r=>r[2]>r[1]).length,financing:sum(ledger.map(r=>r[5]??0)),purchase:sum(ledger.map(r=>r[7]??0))},
      purchases,mortgage:{principal,interest,missed,maxOverdue},
      relation:{...relation,separations:f.arrangement!.previous.length,kept:g.log.filter(l=>l.kind==='家庭履約').length,
        missed:g.log.filter(l=>l.kind==='家庭失約').length},
      health:{parentCount:bills.length,parentDue:sum(bills.map(r=>r.amount)),parentPaid:sum(bills.map(r=>r.paid??r.amount)),
        parentExtra:sum(parents.filter(r=>r.reason==='給父母添家用').map(r=>r.amount)),
        self:sum(persons.map(r=>r.payment!.cents)),familyBills:sum(g.finance.bills.filter(r=>r.at>=opening.at&&r.payer===wallet).map(r=>r.cents))},
      children:childAid.map(c=>({birth:c.birth,entry:c.entry,qualification:c.qualification,
        gifts:sum((c.help??[]).filter(h=>h.remaining===undefined).map(h=>h.paid)),
        lent:sum((c.help??[]).filter(h=>h.remaining!==undefined).map(h=>h.paid))})),
      schoolAid:sum(f.major.filter(r=>r.at>=opening.at&&r.reason==='就學協助').map(r=>r.amount))}
  }
  return {observe,finish}
}
