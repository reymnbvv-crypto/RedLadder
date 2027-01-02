import {housingAction,housingFacts,housingMonth,housingOptions,serviceMortgage,shelterBudget,type Dwelling,type Residence} from './housing.ts'
import {detained,payGrade,paySeniority,type Person} from './officials/model.ts'
import data from '../../data/scenarios/livelihood.json' with {type:'json'}
import {childCosts,educationMonth,monthlyFee,stageOf,type Pupil} from './education.ts'
import {autonomousEpisode,episode,medicalBill,nursingCost,plans,upkeep,type Elder} from './eldercare.ts'
import {age,limit,roll,year,ym} from './time.ts'
import {backgrounds,balance,budgets,effort,type Setup,type FamilyView,type Option} from './api.ts'
import {local,placeName,province,regionKey} from './officials/regions.ts'

export const carePolicy=data.care
export type Member=Partial<Pick<Person,'home'|'seat'|'restrictions'|'death'|'departure'|'custody'|'additionalCustody'|'probation'|'additionalProbation'|'inspectionPay'|'pension'|'sanctionEffects'|'payStep'>>&{id:number;birth:number;grade:number;entered:number;sex?:Setup['sex']}
export type Expense={at:number;id:string;amount:number;paid?:number;reason:string;source:string;beneficiary:string;place:number;effect?:string}
type Budget=FamilyView['budget']
// 每月只列玩家共同帳的日常負擔。額外匯入、贈與、非法所得仍按各自的收款原件追溯。
type LivingMonth={
  at:number;budget:Budget;costs:number;upgrade:number;basicGap:number;upgradeGap:number
  nursing?:number
  borrowed:number;unpaid:number;comfort:number
  childFee?:number;childExtra?:number
  // 只在基本用度入不敷出時記下本期項目，避免事後拿新居地與新薪俸還原舊帳。
  gap?:{income:number;housing:number;travel:number;tuition:number;care:number;maintenance:number}
}
export type Partner={
  id:string;name:string;job:string;from:number;rate:number;reserve:number;resume:number;mobile:boolean
  officer?:number;salary?:number;willing?:boolean;ownPlace?:number
  /** 已離任者仍沿用原本的人物編號和個人帳。 */
  stage?:'交接'|'退休'|'待業'|'求職'|'再就業'|'顧家'
  pension?:'公職'|'再就業'|'無'
  target?:string;application?:string;jobReview?:number;courseAt?:number
}
export type PreviousHome={
  partner:Partner;until:number;deceased?:number;children:number[];guardian:'本人'|'對方'
  // 離婚當時分得的財產。官員前配偶的往後餘額仍按人物編號查原帳。
  cash:number;assets:number;debt:number;unpaid:number;balance:number;paid:number;received:number
  settled?:number;repaid?:number;unreceived?:number
  expenses?:{at:number;pay:number;living:number;tuition:number;paid:number;borrowed:number;arrears:number;principal:number}
}
export type Arrangement={
  contract:'比例'|'定額'|'分項';fixed:number;trust:number;misses:number;own:number
  visits:boolean;review:number;warning:number;relief:number;matchAfter:number;repair:number;careAt:number
  companyHelp?:number;lastCare:number;previous:PreviousHome[];widowed?:number;parentsLostAt?:number
  pupils?:Pupil[];schoolTarget?:number;schoolCompanion?:number
  school?:number[];careerTerm?:number;awayReview?:number;task?:string;careNeed?:number
  elders?:Elder[]
  retiredHome?:{from:number;place:number}
}
export const companyNeed=(a:Arrangement)=>carePolicy.companionship-(a.companyHelp??0)
export type Household={
  id:number;home:number;spouse:null|Partner
  transferred?:Pupil[]
  children:number[];budget:FamilyView['budget'];harmony:number;cash:number;debt:number;assets:number
  major:Expense[];monthly:number[][];annual:number[][];since:number;last:number;income:number;out:number;pressure:number
  changes:[number,string][];nextMarriage:number;childDue:number;nextCare:number;apart:number;lastSpend:number
  residence?:Residence;dwelling?:Dwelling;reformed?:boolean;origin?:number
  arrangement?:Arrangement
  // 同一筆薪資只從任職者家庭入帳一次，轉給共同帳的部分由玩家家計申報。
  contributions?:{shared:number;pay:number}
  financing?:number;principal?:number;purchase?:number;unpaid?:number
  linked?:boolean;debtTransfer?:number
  monthBefore?:number[]
  living?:LivingMonth[]
  deficitMonths?:number
  extraDue?:Record<string,number>
  autoCare?:Elder
}
// 逐年插值後以整數分結算。家庭財產、配偶保留部分與地方公款不共用餘額。
const tables=new Map<number,number[]>()
export function rates(t:number){
  const y=year(t), cached=tables.get(y)
  if(cached)return cached
  const a=data.rates, i=Math.max(0,a.findLastIndex(row=>row[0]<=y))
  const start=a[i], end=a[i+1]??start
  const v=[1,2,3].map(k=>Math.round(100*(start[k]+(end[k]-start[k])*Math.max(0,y-start[0])/(end[0]-start[0]||1))))
  tables.set(y,v)
  return v
}
const currency=new Intl.NumberFormat('zh-TW',{minimumFractionDigits:2,maximumFractionDigits:2})
export const money=(n:number)=>(n<0?'−':'')+currency.format(Math.abs(n)/100)+' 元'
// 帳冊以分計價。只在已知本人能動用的帳上試算，不能把不足的部分顯示為負餘額。
export function moneyFlow(label:string,before:number,delta:number){
  const after=before+delta
  if(after<0)return label+'需 '+money(-delta)+'（現有 '+money(before)+'）'
  return label+' '+(delta>0?'+':'')+money(delta)+'（'+balance('',before/100,after/100,'元').trim()+'）'
}
// 只有 payFor 類支出會自動周轉，先扣現金、再借款，超過額度的部分尚未支付。
function payment(f:Household,t:number,cents:number){
  const paid=Math.min(f.cash,cents)
  const borrow=f.arrangement?Math.min(cents-paid,credit(f,t)):cents-paid
  return {paid,borrow,unpaid:cents-paid-borrow}
}
export function jointCharge(f:Household,t:number,cents:number){
  const {paid,borrow,unpaid}=payment(f,t,cents)
  if(paid===cents)return moneyFlow('共同帳',f.cash,-paid)
  return ['應付 '+money(cents),paid?moneyFlow('共同帳',f.cash,-paid):'',
    borrow?'借款 +'+money(borrow):'',unpaid?'未付 +'+money(unpaid):''].filter(Boolean).join(' · ')
}
export const marriageType=(setup:Setup)=>setup.spouseType==='隨機'?
  (roll(setup.seed,setup.year,0,91,2)?'幹部':'一般'):setup.spouseType??'一般'
export const marriageAge=(p:Member,t:number)=>age(p.birth,t)>=(year(t)<1981?20:22)-(p.sex==='女'?2:0)
export function introduction(f:Household,seed:number,t:number):Partner{
  const pick=(c:number,m:number)=>roll(seed,f.id,t,c,m)
  return {id:'伴-'+f.id+'-'+t,name:data.surname[pick(5,data.surname.length)]+data.given[pick(6,data.given.length)],
    job:data.job[pick(7,data.job.length)],from:t,rate:80+pick(8,41),reserve:rates(t)[0]*2,resume:t,mobile:pick(9,3)!==0}
}
export function marry(f:Household,seed:number,t:number){
  if(f.spouse)return
  const pick=(c:number,m:number)=>roll(seed,f.id,t,c,m)
  f.spouse=introduction(f,seed,t)
  f.changes.push([t,'成家，配偶任職為'+f.spouse.job])
  f.childDue=pick(10,10)===0?-1:t+24+pick(11,47)*2
  f.nextMarriage=-1
}
export function household(p:Member,place:number,t:number,seed:number,setup?:Setup):Household{
  const pick=(c:number,max:number)=>roll(seed,p.id,p.birth,c,max)
  const factor=setup?[1,3,4,7,5][backgrounds.indexOf(setup.background)]:1+pick(2,8)+Math.floor((t-p.entered)/60)
  const fund=Math.max(1,factor)*rates(t)[0]
  const f:Household={id:p.id,home:place,origin:p.home??place,spouse:null,children:[],budget:'適中',harmony:68+pick(3,16),
    cash:fund,debt:0,assets:0,major:[],monthly:[],annual:[],since:t,last:t-1,income:0,out:0,pressure:0,
    changes:[],nextMarriage:p.birth+(23+pick(1,9))*24+pick(4,12)*2,
    childDue:-1,nextCare:Math.max(t,p.birth+28*24)+pick(13,60)*2+12,apart:0,lastSpend:t-2}
  if(setup)f.arrangement={contract:'比例',fixed:0,trust:72,misses:0,own:0,visits:false,review:-1,warning:t,
    relief:t,matchAfter:t,repair:-1,careAt:0,lastCare:0,previous:[]}
  if((setup?.married&&marriageType(setup)==='一般')||(!setup&&f.nextMarriage<=t)){
    marry(f,seed,setup?t:f.nextMarriage)
    if(f.childDue!==-1&&f.childDue<=t){f.children.push(f.childDue); f.changes.push([f.childDue,'子女出生']); f.childDue=-1}
  }else if(setup)f.nextMarriage=Math.max(t+24,f.nextMarriage)
  return f
}
export function pressure(f:Household){
  return limit(f.pressure*12+Math.min(32,f.apart*2)+Math.max(0,55-f.harmony)+(f.debt?10:0)+(f.unpaid?22:0))
}
const area=province.map((id,place)=>{
  const r=data.areas.find(row=>row.keys.includes(regionKey(id))),urban=local(place)?1:1.12
  return {pay:urban*(r?.pay??1),living:urban*(r?.living??1),rent:r?.rent??1}
})
// 先以整戶金額四捨五入到分。細項僅供說明，同一筆成本只經月結扣一次。
export function routineBudget(f:Household,t:number,place:number,budget=f.budget){
  const era=data.routine.findLast(row=>row.from<=year(t))??data.routine[0]
  const people=f.spouse?1.66:1
  const family=(f.spouse?era.couple:0)+(f.children.some(b=>b<=t&&age(b,t)<22)?era.dependents:0)
  const unit=rates(t)[1]*area[place].living*data.standards[budget].factor/1000
  const total=Math.round(unit*((era.food+era.transit+era.upkeep+era.gifts)*people+family))
  const transit=Math.round(unit*era.transit*people)
  const upkeep=Math.round(unit*(era.upkeep*people+family))
  const gifts=Math.round(unit*era.gifts*people)
  return {total,transit,upkeep,gifts,food:total-transit-upkeep-gifts,era:era.label}
}
const livingCost=(f:Household,t:number,place:number,budget=f.budget)=>routineBudget(f,t,place,budget).total
export const repayable=(f:Household,t:number,place:number)=>Math.min(f.debt,Math.max(0,f.cash-livingCost(f,t,place)))
export function salary(p:Member,t:number,place:number,grade=p.grade){
  if(p.death&&p.death.at<=t||detained(p,t)||
    p.departure&&p.departure.at<=t&&['開除','辭職','退職','死亡'].includes(p.departure.reason))return 0
  if(p.pension&&p.departure&&['提前退休','退休','病退'].includes(p.departure.reason)){
    const a=p.pension
    // 以當月開始前的有效決定為準。更正保留生效期間，歷史收據不重算。
    const beginning=t-t%2
    const adjusted=p.sanctionEffects?.some(s=>s.adjustPension&&s.from<beginning&&(s.corrected??Infinity)>=beginning)
    const normal=Math.round(rates(t)[0]*(1+payGrade(p,t)*.125+Math.min(35,a.service)*.009)*area[a.place??place].pay*a.permille/1000)
    return t<a.from?0:adjusted?Math.round(normal*.9):normal
  }
  // 考驗期間沒有原職全薪。已核定的退休待遇在上方另算，亦不動家庭其他人的收入。
  if(p.probation&&p.probation.from<=t&&t<p.probation.until||
    p.additionalProbation?.some(c=>c.from<=t&&t<c.until))return 0
  // 擬任職務與既有待遇取實際可領的一級，不能把同級待遇再加一次。
  const adjusted=payGrade(grade===p.grade?p:{...p,grade},t)
  const factor=1+(p.inspectionPay?.at===t?p.inspectionPay.permille:0)/1000
  return Math.round(rates(t)[0]*(1+adjusted*.125+Math.min(35,age(p.entered,paySeniority(p,t)))*.009)*area[place].pay*factor)
}
export const maintenance=(ex:PreviousHome,t:number)=>(ex.deceased??Infinity)<=t?0:ex.children.filter(b=>age(b,t)<18).length*Math.round(rates(t)[1]*.28)
// 分戶後沿用同一孩子的學習經歷與本人志願，對方自行負擔普通方案。
export function formerPupils(f:Household,ex:PreviousHome){
  if(ex.guardian!=='對方'||ex.deceased!==undefined)return
  return f.arrangement?.pupils?.filter(p=>!p.here&&ex.children.includes(p.birth)).map(p=>({...p,here:true}))
}
export const schooling=(children:number[],t:number,living=rates(t)[1],pupils?:Pupil[])=>
  childCosts(children,t,rates(t)[0],living,pupils).total
// 普通前配偶沿用原分戶帳。扶養費如同其他非玩家家庭優先撥付，缺口記為實借，
// 生活及教育費只列實支，未付由後續餘款先補繳再還本金。舊存檔的負額只轉一次。
export function settleFormer(ex:PreviousHome,t:number,incoming:number,outgoing:number,tuition:number){
  const [base,living]=rates(t)
  const pay=ex.partner.resume>t?0:Math.round(base*ex.partner.rate/100)
  ex.unpaid+=Math.max(0,-ex.balance)
  const available=Math.max(0,ex.balance)+pay+incoming-outgoing
  const borrowed=Math.max(0,-available),due=living+tuition
  const paid=Math.min(due,available+borrowed)
  const excess=available+borrowed-paid
  const arrears=Math.min(ex.unpaid,excess)
  const principal=Math.min(ex.debt,Math.round(base*.21),excess-arrears)
  ex.balance=excess-arrears-principal
  ex.debt+=borrowed-principal
  ex.unpaid+=due-paid-arrears
  ex.repaid=(ex.repaid??0)+arrears+principal
  ex.expenses={at:t,pay,living,tuition,paid,borrowed,arrears,principal}
  ex.settled=t
  return {pay,out:paid+arrears+principal}
}
// 周轉額度只扣未清的周轉本金。按揭另依原契約繳息、還本。
const bridgeDebt=(f:Household)=>Math.max(0,f.debt-(f.dwelling?.principal??0))
export const credit=(f:Household,t:number)=>Math.max(0,rates(t)[0]*6-bridgeDebt(f))
export const monthlyTravel=(t:number)=>Math.round(rates(t)[2]*.25)
export const retiredMove=(s:Partner)=>s.pension==='無'?'配偶已退休，無退休收入。':
  s.pension==='再就業'?'配偶再就業退休收入照領。':'配偶退休收入照領。'
export function willing(f:Household,t:number){
  const s=f.spouse,a=f.arrangement
  if(!s||s.resume>t)return false
  if(s.officer!==undefined){
    if(!s.stage||s.stage==='交接')return false
    return (a?.trust??72)>=45
  }
  if(!a)return s.mobile
  if(a.trust<45)return false
  const finalTerm=f.children.some(b=>[11,14,17].includes(age(b,t)))
  const score=((s.willing??s.mobile)?15:-15)+a.trust+(f.harmony-60)/3-(finalTerm?20:0)-(f.pressure?15:0)
  return score>=66
}
export function estimate(p:Member,f:Household,t:number,place:number,mode:'current'|'move'|'apart'='current',grade=p.grade){
  const [base,living,rent]=rates(t)
  const away=f.spouse!==null&&(mode==='apart'||(mode==='current'&&place!==f.home))
  const pay=salary(p,t,place,grade),a=f.arrangement
  const spouse=f.spouse&&f.spouse.resume<=t&&(mode!=='move'||f.spouse.stage==='退休')?
    (f.spouse.salary??Math.round(base*f.spouse.rate/100)):0
  const shared=a?.contract==='定額'?Math.min(spouse,a.fixed):a?.contract==='分項'?
    Math.min(spouse,Math.round(living*.85)):Math.round(spouse*.72)
  const privatePay=a&&f.spouse?Math.round(pay*.1):0
  const routine=routineBudget(f,t,place),costs=routine.total
  const education=childCosts(f.children,t,base,living,a?.pupils??f.transferred)
  const tuition=education.total
  const lost=(a?.parentsLostAt??Infinity)<=t
  const nursing=lost?0:a?.elders?.reduce((sum,e)=>sum+nursingCost(e,t,base,place),0)??
    (!a&&f.autoCare&&(f.autoCare.treatment?.start??Infinity)<=t?nursingCost(f.autoCare,t,base,place):0)
  const support=lost?0:a?.elders?.reduce((sum,e)=>sum+upkeep(e,t,living),0)??Math.round(living*(age(p.birth,t)>=33?.23:.1))
  const care=support+nursing
  const shelter=shelterBudget(f,t,place,away,Math.round(rent*area[place].rent))
  const housing=shelter.housing
  const travel=away&&a?.visits&&!detained(p,t)?monthlyTravel(t):0
  let incoming=0,outgoing=0
  if(a)for(const ex of a.previous){
    const amount=maintenance(ex,t)
    if(ex.guardian==='本人')incoming+=amount
    else outgoing+=amount
  }
  const income=pay-privatePay+shared+incoming+shelter.rentIn
  // 扶養費優先。未能支付的本金仍在按揭餘額裡，不再列為另一筆生活欠款。
  const mortgage=Math.min(shelter.principal,Math.max(0,f.cash+income-outgoing))
  const necessary=costs+tuition+care+housing+travel+outgoing+shelter.rate+shelter.maintenance+shelter.interest+mortgage
  const available=Math.max(0,income-necessary)
  const arrears=Math.min(f.unpaid??0,available)
  const bridge=Math.min(bridgeDebt(f),Math.round(base*.21),available-arrears)
  const loan=bridge+mortgage
  const expenses=necessary+arrears+bridge
  // 高於適中的日常用度單列。先保留贍養、育兒、扶養和兩地開支，還本及補繳只用餘款。
  const upgrade=costs>0&&data.standards[f.budget].factor>1?costs-livingCost(f,t,place,'適中'):0
  const basicGap=Math.max(0,necessary-upgrade-education.premium-income),upgradeGap=Math.max(0,necessary-income)-basicGap
  return {routine,shelter,mortgage,away,pay,privatePay,spouse,shared,costs,tuition,education,care,nursing,housing,travel,incoming,outgoing,arrears,loan,expenses,income,
    delta:income-expenses,upgrade,basicGap,upgradeGap}
}
export function budgetOptions(p:Member,f:Household,t:number,place:number):FamilyView['budgetOptions']{
  return budgets.map(budget=>{
    const m=estimate(p,{...f,budget},t,place),level=data.standards[budget]
    const gain=level.bonus?'家計穩定、同住且互信時，季末和睦最多再升 '+level.bonus+' 點，至 '+level.ceiling+' 點。':''
    return {budget,costs:'共同帳每月生活費 '+money(m.costs),
      balance:'每月'+(m.delta<0?'短缺 ':'結餘 ')+money(Math.abs(m.delta)),effect:level.detail+gain}
  })
}
// 玩家與有分帳往來的幹部另列融資、還本、購屋、期末未付與債務移轉。
// 結存＝上期＋收入＋融資－實支。債務＝上期＋融資－還本＋移轉，分帳不產生新借款。
function adjust(row:number[],f:Household,i:number,o:number,loan:number,paid:number,purchase:number,transfer:number){
  row[1]+=i;row[2]+=o;row[3]=f.cash;row[4]=f.debt
  if(f.arrangement||f.linked||loan||paid){
    row[5]=(row[5]??0)+loan;row[6]=(row[6]??0)+paid;row[7]=(row[7]??0)+purchase;row[8]=f.unpaid??0
    row[9]=(row[9]??0)+transfer
  }
}
export function post(f:Household,t:number,i:number,o:number,borrow=0,paid=0,purchase=0,transfer=0){
  // 額外還款先清周轉本金，再減按揭。月供的本金已由 serviceMortgage 入帳。
  if(f.dwelling&&paid>0){
    const d=f.dwelling,before=d.principal
    d.principal=Math.min(before,Math.max(0,f.debt-paid))
    d.overdue=Math.max(0,d.overdue-(before-d.principal))
    if(!d.principal)d.left=0
  }
  f.cash+=i+borrow-o
  f.debt+=borrow-paid+transfer
  if(f.cash<0){
    const short=-f.cash
    const loan=f.arrangement?Math.min(short,credit(f,t)):short
    if(short>loan){
      const deferred=short-loan
      f.unpaid=(f.unpaid??0)+deferred
      o-=deferred
    }
    f.debt+=loan;borrow+=loan;f.cash=0
    f.pressure=Math.min(6,f.pressure+1)
  }
  if(!f.debt&&!f.unpaid)f.pressure=0
  const closedYear=t%24===23&&f.annual.at(-1)?.[0]===t
  if(closedYear)adjust(f.annual.at(-1)!,f,i,o,borrow,paid,purchase,transfer)
  else{
    f.income+=i;f.out+=o
    if(f.arrangement||f.linked||borrow||paid){
      f.financing=(f.financing??0)+borrow;f.principal=(f.principal??0)+paid;f.purchase=(f.purchase??0)+purchase
      f.debtTransfer=(f.debtTransfer??0)+transfer
    }
  }
  const row=f.monthly.at(-1)
  if(row&&row[0]===t)adjust(row,f,i,o,borrow,paid,purchase,transfer)
  else if(f.arrangement||f.linked){
    const end=t%2?t:t+1
    if(f.monthBefore?.[0]!==end)f.monthBefore=[end,0,0,0,0]
    adjust(f.monthBefore,f,i,o,borrow,paid,purchase,transfer)
  }
}
export const expenseText=(row:Expense)=>row.source+(row.paid===undefined?'支出 ':'應付 ')+money(row.amount)+(row.effect?'，'+row.effect:'')
export function payFor(f:Household,t:number,amount:number,reason:string,place:number,beneficiary:string){
  if(amount<0||!Number.isSafeInteger(amount))throw Error('無效的家庭支出')
  const {paid,borrow,unpaid}=payment(f,t,amount)
  // 憑據只交代這筆支出的來源，不夾帶付款前後的餘額。
  const source='共同帳'+(borrow?'（含借款 '+money(borrow)+'）':'')+
    (unpaid?'實付 '+money(paid+borrow)+'，未付 '+money(unpaid)+'，':'')
  const id=[f.id,t,f.major.length].join('-')
  f.major.push({id,amount,...(unpaid?{paid:paid+borrow}:{}),reason,at:t,place,source,beneficiary})
  post(f,t,0,amount)
}
export function relocate(f:Household,place:number,t:number){
  if(place===f.home)return
  const s=f.spouse
  if(s?.officer!==undefined&&(!s.stage||s.stage==='交接'))throw Error('配偶有自己的任期，須由其任職單位辦理正式調動。')
  f.home=place; f.apart=0
  if(f.arrangement){f.arrangement.visits=false;f.arrangement.review=-1;delete f.arrangement.awayReview}
  if(s){
    payFor(f,t,rates(t)[2]*2,'舉家搬遷',place,'家庭')
    if(s.officer===undefined){
      s.resume=t+(s.mobile?6:16)
      f.changes.push([t,'遷居，配偶預計 '+ym(s.resume)+' 復工'])
    }else if(s.stage==='再就業'||s.stage==='求職'){
      s.stage='待業';s.job='離職待業';s.salary=0;s.jobReview=t+2;delete s.application
    }
  }
}
// 不因玩家開關人物檔案而變化。明細只影響存放方式，早年無憑據的消費不能變成新證據。
function close(f:Household,t:number,detail:boolean,income:number,out:number){
  if(detail||f.linked)f.monthly.push(f.monthBefore??[t,income,out,f.cash,f.debt])
  if(f.monthBefore)delete f.monthBefore
  if(t%24===23){
    const row=[t,f.income,f.out,f.cash,f.debt]
    if(f.arrangement||f.linked||f.financing||f.principal){
      row.push(f.financing??0,f.principal??0,f.purchase??0,f.unpaid??0,f.debtTransfer??0)
      f.financing=f.principal=f.purchase=f.debtTransfer=0
    }
    f.annual.push(row)
    f.income=f.out=0
  }
  f.last=t
}
export function settle(p:Member,f:Household,t:number,place:number,seed:number,detail:boolean,player=false,sceneOpening=false){
  if((p.death?.at??Infinity)<=t||t<=f.last||t%2===0)return
  if(f.contributions){
    housingMonth(p,f,t,true)
    const {pay,shared}=f.contributions
    const shelter=shelterBudget(f,t,place,false,0)
    const mortgage=Math.min(shelter.principal,Math.max(0,f.cash+pay+shelter.rentIn-shared))
    const loan=mortgage+Math.min(bridgeDebt(f),Math.max(0,pay+shelter.rentIn-shared-mortgage-shelter.interest-shelter.maintenance),Math.round(rates(t)[0]*.21))
    serviceMortgage(f,t,shelter.principal,mortgage)
    const out=shared+loan+shelter.interest+shelter.maintenance
    post(f,t,pay+shelter.rentIn,out,0,loan)
    close(f,t,detail,pay+shelter.rentIn,out)
    return
  }
  if(!player&&f.nextMarriage!==-1&&t>=f.nextMarriage)marry(f,seed,t)
  if(f.childDue!==-1&&t>=f.childDue){
    f.children.push(t);f.changes.push([t,'孩子出生']);f.childDue=-1
  }
  if(!f.spouse)f.home=place
  if(!player&&f.home!==place&&f.spouse?.mobile&&f.apart>=8)relocate(f,place,t)
  if(f.autoCare&&(player||t>=(f.autoCare.treatment?.until??0)))delete f.autoCare
  // 固定接任題以原醫療帳重建接手前名冊。一般報到與接手後一律按本局保障及療程結算。
  if(sceneOpening&&t>=f.nextCare&&!player&&!f.arrangement){
    payFor(f,t,rates(t)[1]*(2+roll(seed,f.id,t,14,4)),'家人住院',place,'父母')
    f.nextCare=t+96+2*roll(seed,f.id,t,15,50)
  }else if(t>=f.nextCare&&!player&&!f.arrangement){
    const e=f.autoCare=autonomousEpisode(f.id,p.birth,f.home,t,seed)
    const [base,living]=rates(t),b=medicalBill(e,t,base,living)
    payFor(f,t,b.joint,episode(e.treatment!.kind).name,e.origin,e.role)
    f.nextCare=t+96+2*roll(seed,f.id,t,15,50)
  }
  housingMonth(p,f,t,player)
  const m=estimate(p,f,t,place),a=f.arrangement
  if(a)a.own+=m.privatePay
  if(m.arrears)f.unpaid!-=m.arrears
  // 只觀察經常收支，不把借款撥入當作改善，也不把一次大額採買誤算成每月短缺。
  if(m.delta<0)f.deficitMonths=(f.deficitMonths??0)+1
  else if(f.deficitMonths)delete f.deficitMonths
  const debt=f.debt,owed=f.unpaid??0
  // 只保留近期周轉壓力。關係上的失約、信任和和睦沿用自己的復原規則。
  if(f.cash+m.delta>=0&&!f.unpaid)f.pressure=Math.max(0,f.pressure-(m.delta>=0?2:1))
  serviceMortgage(f,t,m.shelter.principal,m.mortgage)
  post(f,t,m.income,m.expenses,0,m.loan)
  if(a?.pupils&&!f.unpaid)educationMonth(a.pupils,t)
  if(f.spouse)f.spouse.reserve+=m.spouse-m.shared
  f.apart=m.away?f.apart+1:0
  if(a){
    let bonus=0
    // 季末探親可緩和分居壓力。多年分隔仍要靠額外陪伴維繫。
    if(t%6===5){
      const stress=(f.pressure>=2||f.unpaid?3:0)+(f.apart>4&&!a.visits?2:f.apart>=24&&t%24===23?1:0)
      const homeCare=!f.apart&&f.spouse?.stage==='顧家'
      const crowded=f.spouse&&f.children.length&&['單位宿舍','同住父母家'].includes(m.shelter.kind)
      const roomy=m.shelter.kind==='寬敞公房'||m.shelter.kind==='自住'&&['改善住宅','高級住宅'].includes(f.dwelling!.kind)
      const comfort=f.spouse&&a.trust<45?52:f.apart?66:crowded?68:(homeCare?84:78)+(roomy?6:0)
      const frugal=f.spouse&&!f.apart&&f.budget==='節儉'&&(f.living?.length??0)>=5&&
        f.living!.slice(-5).every(row=>row.budget==='節儉')
      const recover=homeCare?3:2
      f.harmony=limit(f.harmony-stress+(!stress&&f.harmony<comfort?recover-(frugal?1:0):0))
      if(m.upgrade&&!stress&&!f.apart&&!bridgeDebt(f)&&!f.dwelling?.overdue&&!f.unpaid&&(!f.spouse||a.trust>=45)){
        const level=data.standards[f.budget]
        bonus=Math.max(0,Math.min(level.bonus,level.ceiling-f.harmony))
        f.harmony+=bonus
      }
      if(!stress&&a.trust<75)a.trust++
    }
    // post 已完成本月唯一一次扣款。只記本次周轉與未付，不把授信或積蓄當成薪俸。
    const months=f.living??=[]
    months.push({at:t,budget:f.budget,costs:m.costs,upgrade:m.upgrade,basicGap:m.basicGap,upgradeGap:m.upgradeGap,
      ...(m.nursing?{nursing:m.nursing}:{}),
      borrowed:f.debt-debt+m.loan,unpaid:(f.unpaid??0)-owed,comfort:bonus,
      ...(m.education.fees?{childFee:m.education.fees,childExtra:m.education.premium}:{}),
      gap:m.basicGap?{income:m.income,housing:m.housing,travel:m.travel,tuition:m.tuition,care:m.care,maintenance:m.outgoing}:undefined})
  }else{
    const stress=(f.pressure>1?3:0)+(f.apart>3&&f.apart%2===0?1:0)
    f.harmony=limit(f.harmony-stress+(!stress&&t%12===11&&f.harmony<78?1:0))
  }
  close(f,t,detail,m.income,m.expenses)
}
export const affordable=(f:Household,amount:number)=>f.cash<amount?'共同帳存款不足':undefined
// 額外安排由共同帳一次付清。子女只計仍由本戶負擔就學的人，照護服務不代替本人承諾。
// 家務委託僅分擔實際工作。團聚、長輩照護及修補關係仍由本人完成。
export function paidRest(f:Household,t:number){
  const last=f.living?.at(-1)
  const budget=last&&t-last.at<=2&&last.at<=t&&!last.unpaid&&!last.borrowed&&!f.unpaid?last.budget:undefined
  const level=budget==='優渥'?1:budget==='奢華'?2:0
  return level+((f.extraDue?.appliance??0)>t?1:0)
}
function extras(f:Household,t:number,place:number){
  if(!f.arrangement)return []
  const cost=Math.round(rates(t)[1]*area[place].living)
  const students=f.children.filter(b=>age(b,t)>=6&&age(b,t)<22).length
  const appliance=data.durables.findLast(row=>year(t)>=row.from)??data.durables[0]
  const a=f.arrangement,help=a.repair>t&&['陪伴孩子就學','分擔進修期間的家務'].includes(a.task??'')&&!a.companyHelp
    ?Math.min(2,carePolicy.companionship-a.careAt):0
  const plans=[
    {id:'appliance',title:'添置'+appliance.name,detail:'節省採買與家務精力。下期起每半月多恢復 1 點，使用期 '+appliance.months+' 個月。',
      beneficiary:'家庭',amount:appliance.price*rates(t)[0],gain:2,wait:2*appliance.months+1},
    {id:'housework',title:'委託家政協助',detail:'分擔這次約定的家務與接送，少排 '+help+' 個時段。親自陪伴的部分仍須完成。',
      beneficiary:'家庭',amount:year(t)>=1992?help*cost:0,gain:0,wait:2},
    {id:'furnish',title:'添置家具',detail:'添置床櫃與桌椅，改善起居。',beneficiary:'家庭',amount:4*cost,gain:4,wait:24},
    {id:'books',title:'置辦子女書籍',detail:'另備課外讀物，平日學費照繳。',beneficiary:'子女',amount:students*cost,gain:3,wait:12},
    {id:'elder-help',title:'安排長輩照護',detail:'請人上門協助起居，仍須履行親自陪伴的約定。',beneficiary:'父母',
      amount:(f.arrangement.parentsLostAt??Infinity)>t?2*cost:0,gain:3,wait:6},
    {id:'outing',title:'全家出遊',detail:'趁假日一起到近郊走走。',beneficiary:'家庭',
      amount:f.home===place&&(f.spouse||f.children.length)?(3+f.children.length)*cost:0,gain:6,wait:12}
  ]
  return plans.filter(o=>o.amount>0&&(f.extraDue?.[o.id]??-Infinity)<=t)
}
export function expenses(f:Household,t:number,place?:number,p?:Member):Option[]{
  const [base,living]=rates(t)
  if(Math.floor(t/2)===Math.floor(f.lastSpend/2))return []
  const charge=(amount:number)=>moneyFlow('共同帳',f.cash,-amount)
  const list:Option[]=[
    {id:'parents',title:'給父母添家用',detail:'本月多寄一筆生活費。',cost:charge(living),disabled:affordable(f,living)},
    {id:'gather',title:'邀同事聚餐',detail:'記下實際受邀者，排場也會引起議論。',cost:charge(base*2)+' · '+effort(0,1),disabled:affordable(f,base*2)}]
  list.push(...housingOptions(f,t,place??f.home,p))
  if(f.debt>0){
    const amount=Math.min(repayable(f,t,place??f.home),base*3)
    list.push({id:'repay',title:'提前還款',detail:'保留本月日常生活費後，先還周轉款，餘款再還房貸本金。',
      cost:amount?charge(amount):undefined,disabled:amount?undefined:'保留日常生活費後沒有餘款'})
  }
  if(f.spouse&&f.spouse.officer===undefined&&f.home!==place&&f.apart>0&&willing(f,t)){
    const cost=rates(t)[2]*2
    list.push({id:'move',title:'安排隨遷',detail:'全家搬到任職地，配偶需重新求職。',cost:charge(cost),
      next:'預計 '+ym(t+(f.spouse.mobile?6:16))+' 復工。',disabled:affordable(f,cost)})
  }
  const a=f.arrangement
  if(a?.own){
    const transfer=Math.min(base*3,a.own)
    list.push({id:'own',title:'拿出個人積蓄',detail:'本月從本人帳轉入共同帳。',cost:moneyFlow('本人帳',a.own,-transfer),income:moneyFlow('共同帳',f.cash,transfer)})
  }
  if(a&&credit(f,t)>0&&f.cash<base*2){
    const borrow=Math.min(base,credit(f,t))
    list.push({id:'bridge',title:'借一筆周轉金',detail:'向信用社借款，有結餘後按月償還。',income:moneyFlow('共同帳',f.cash,borrow),
      next:'共同負債 +'+money(borrow)+'。'})
  }
  for(const item of extras(f,t,place??f.home)){
    const {id,title,detail,amount,gain,wait}=item
    list.push({id,title,detail,disabled:affordable(f,amount),cost:'一次付清 · '+charge(amount),
      forecast:gain?balance('家庭和睦',f.harmony,limit(f.harmony+gain)):undefined,
      next:id==='housework'?'代辦部分不計為親自出席。':ym(t+wait)+' 起可再安排。'})
  }
  return list
}
export function spend(f:Household,t:number,id:string,place:number,guest='同事',p?:Member){
  const option=expenses(f,t,place,p).find(o=>o.id===id)
  if(!option||option.disabled)throw Error('家計已經變動，請重新查閱')
  if(id==='home'||id.startsWith('home-'))return housingAction(f,t,place,option)
  const [base,living]=rates(t)
  const item=extras(f,t,place).find(o=>o.id===id)
  if(item){
    const after=limit(f.harmony+item.gain)
    if(id==='housework')f.arrangement!.companyHelp=Math.min(2,carePolicy.companionship-f.arrangement!.careAt)
    const effect=id==='housework'?'本次家務約定改為 '+companyNeed(f.arrangement!)+' 個時段':after===f.harmony?'家庭和睦持平':'家庭和睦 +'+(after-f.harmony)+' 點'
    payFor(f,t,item.amount,item.title,place,item.beneficiary)
    f.major.at(-1)!.effect=effect
    const next=f.extraDue??={}
    next[id]=t+item.wait
    f.harmony=after
    f.lastSpend=t
    return item.title+'，'+effect
  }
  if(id==='move')relocate(f,place,t)
  else if(id==='own'||id==='bridge'){
    const amount=id==='own'?Math.min(base*3,f.arrangement!.own):Math.min(base,credit(f,t))
    if(id==='own')f.arrangement!.own-=amount
    post(f,t,id==='own'?amount:0,0,id==='bridge'?amount:0)
    f.changes.push([t,(id==='own'?'本人帳轉入共同帳 ':'周轉借款撥入共同帳 ')+money(amount)])
  }else{
    const amount=id==='repay'?Math.min(repayable(f,t,place),base*3):id==='parents'?living:base*2
    f.major.push({id:[f.id,t,f.major.length].join('-'),at:t,reason:option.title,amount,place,
      beneficiary:id==='gather'?guest:id==='parents'?'父母':'家庭',source:'共同帳'})
    post(f,t,0,amount,0,id==='repay'?amount:0)
  }
  f.harmony=limit(f.harmony+(id==='gather'?-4:id==='bridge'||id==='own'?0:3)); f.lastSpend=t
  return option.title
}

export function familyActions(p:Member,f:Household,t:number,place:number):Option[]{
  const a=f.arrangement
  if(!a)return []
  if(!f.spouse)return marriageAge(p,t)?[{id:'match',title:a.previous.length||a.widowed!==undefined?'商量再婚':'請人介紹對象',
    detail:'先了解雙方工作、居住地與意願，仍可婉拒。',disabled:t<a.matchAfter?'先安頓生活，'+ym(a.matchAfter)+' 後可再談':undefined}]:[]
  const options:Option[]=[
    {id:'split',title:'協商家用分攤',detail:'目前採'+a.contract+'分攤，可比較定額、比例或分項負擔。'},
    {id:'together',title:'安排陪伴',detail:'約好半年內陪伴家人 '+carePolicy.companionship+' 個時段，履約可修復信任。',disabled:a.repair!==-1?'已有約定，'+ym(a.repair)+' 回顧':undefined}
  ]
  const s=f.spouse
  if(p.seat===null&&p.pension&&f.home!==place&&!p.death&&!detained(p,t)&&Math.floor(t/2)!==Math.floor(f.lastSpend/2)){
    const cost=2*rates(t)[2]
    options.unshift({id:'retire-home',title:'退休後搬回家人住處',detail:'本人遷往'+placeName(f.home,t)+'，配偶不必離職。退休待遇仍按原任地計算。',
      cost:'一次搬遷費 · '+moneyFlow('共同帳',f.cash,-cost),next:'下次月結按同住計費，停收兩地居住和探親交通費。',
      disabled:s.stage==='交接'?'已約定交接日期，先等交接完成。':affordable(f,cost)})
  }
  if(f.home!==place||s.officer!==undefined&&s.stage!=='退休')options.unshift({id:'arrange',
    title:f.home!==place?'重談兩地安排':'商量配偶的工作',
    detail:s.officer===undefined?'比較定期往返、分居到學期末與隨遷。':!s.stage?'比較雙薪、申請調動與辭職後的生活。':
      s.stage==='退休'?retiredMove(s):'比較求職、顧家與安頓住處。',disabled:s.stage==='交接'?'已約定交接日期，先等交接完成。':
      s.stage==='求職'&&f.home===place?'正在求職，'+ym(s.jobReview!)+' 回覆。':undefined})
  options.push({id:'separate',title:'商談離婚',detail:'先看財產、債務及子女扶養安排，確認後才生效。',
    disabled:s.stage==='交接'?'先完成辭職交接與搬遷再分帳。':undefined})
  return options
}
function accountLine(row:number[]){
  const [,i,o,c,d,fin,paid,price,unpaid,transfer]=row
  return '共同帳流入 '+money(i)+(fin?'，融資 '+money(fin):'')+'，實支 '+money(o)+
    (price?'（含購屋 '+money(price)+'）':'')+(paid?'（含還本 '+money(paid)+'）':'')+
    (transfer?'，分帳'+(transfer>0?'轉入':'轉出')+'債務 '+money(Math.abs(transfer)):'')+
    '，共同帳結存 '+money(c)+(d?'，負債 '+money(d):'')+(unpaid?'，未付 '+money(unpaid):'')
}
function gaps(basicGap:number,upgradeGap:number){
  return '經常收入缺口 · 基本生活 '+money(basicGap)+'，自選升級 '+money(upgradeGap)
}
function monthDetails(m?:LivingMonth){
  if(!m)return ''
  return '。'+m.budget+'生活費應付 '+money(m.costs)+(m.upgrade?'（含自選升級 '+money(m.upgrade)+'）':'')+
    (m.childFee?'。托育及教育 '+money(m.childFee)+(m.childExtra?'（含自選 '+money(m.childExtra)+'）':''):'')+
    (m.basicGap||m.upgradeGap?'。'+gaps(m.basicGap,m.upgradeGap):'')+
    (m.borrowed?'，本次周轉 '+money(m.borrowed):'')+(m.unpaid?'，新增未付 '+money(m.unpaid):'')+
    (m.nursing?'。長輩醫療及照護應付 '+money(m.nursing):'')+
    (m.comfort?'。改善生活使和睦另升 '+m.comfort+' 點':'')
}
export function cashOutlook(f:Household,m:ReturnType<typeof estimate>){
  const months=m.delta<0?Math.floor(f.cash/-m.delta):undefined
  const urgent=months!==undefined&&months<3&&(f.deficitMonths??0)>=2
  const text=months===undefined?
    (f.unpaid?'有未付帳款，結餘先作補繳。':m.income?'每月可留存約 '+Math.round(m.delta/m.income*100)+'% 共同收入。':'暫無經常收入。'):
    (f.deficitMonths?'已連續 '+f.deficitMonths+' 個月短缺。':'')+
    (months?'按現有用度，積蓄可再支應 '+months+' 個月。':'現有積蓄不足以填補一個月缺口。')+
    (m.upgradeGap&&m.upgrade?'調回適中每月可少支 '+money(m.upgrade)+'。':'')
  return {months,urgent,text}
}
// 已知的支出與期限。不讀尚未發生的考試結果、疾病、調令或親屬私帳。
function householdOutlook(f:Household,t:number,m:ReturnType<typeof estimate>):FamilyView['outlook']{
  const last=f.annual.at(-1),closed=last?.[0]===t?last:undefined
  const income=closed?.[1]??f.income,out=closed?.[2]??f.out,loans=closed?.[5]??f.financing??0
  const arrears=Math.max(0,(f.unpaid??0)-m.arrears)
  const missing=m.shelter.principal-m.mortgage
  // 月結試算已含本期補繳。只再預留其餘未付與尚未納入實扣的本金。
  const available=Math.max(0,f.cash+Math.min(0,m.delta-arrears-missing))
  const reserve=m.expenses-m.upgrade-m.education.premium-m.arrears-(m.loan-m.mortgage)+missing
  const months=reserve>0?Math.floor(available/reserve):undefined
  const future:{at:number;what:string}[]=[]
  const a=f.arrangement,base=rates(t)[0]
  for(const b of f.children){
    const next=[3,6,12,15,18,22].find(n=>b+24*n>t)
    if(!next||b+24*next>t+48)continue
    const fees=next===22?'子女滿 22 歲，停止例行衣食及教育費。':
      next===18?'子女滿 18 歲，依升學或職訓去向重新估算。':
      '子女進入'+stageOf(next).title+'，普通方案按現價每月約 '+money(monthlyFee(stageOf(next),t,base,0))+'，另計衣食。'
    future.push({at:b+24*next,what:fees})
  }
  for(const e of a?.elders??[]){
    const r=e.treatment
    if(!r?.plan||r.until<=t)continue
    const next=r.start+carePolicy.periods
    if(next>t&&next<r.until&&r.plan!=='care-home'&&r.plan!=='care-local')
      future.push({at:next,what:e.role+'轉由當地接手，按現價每月藥費及照護約 '+money(nursingCost(e,next,base,m.shelter.where))+'。'})
    future.push({at:r.until,what:e.role+'本次療程結束，停止這筆月費。'})
  }
  const dwelling=f.dwelling
  if(dwelling?.principal&&dwelling.left>0&&dwelling.left<=24&&!dwelling.overdue){
    const bill=t+1+t%2+2*(dwelling.left-1)
    future.push({at:bill,what:'按約繳款可結清本戶房貸。'})
  }
  const lent=a?.pupils?.reduce((n,p)=>n+(p.help??[]).reduce((s,h)=>s+(h.remaining??0),0),0)??0
  const details=[
    {label:year(t)+' 年收入／實支',value:money(income)+' ／ '+money(out)},
    {label:'年內現金增減',value:money(income+loans-out)+(loans?'，含借入 '+money(loans):'')},
    {label:'負債明細',value:'房貸 '+money(dwelling?.principal??0)+'、周轉 '+money(bridgeDebt(f))+'、另有未付 '+money(f.unpaid??0)},
    ...(lent?[{label:'子女尚未還款',value:money(lent)+'，未計入現金。'}]:[]),
    ...(months!==undefined?[{label:'生活備用金',value:'若收入中斷，可用餘額約能支應 '+months+' 個月基本用度及月供。'}]:[]),
    ...((f.extraDue?.appliance??0)>t+1?[{label:'家用便利',value:'至 '+ym(f.extraDue!.appliance-1)+'，每半月多恢復 1 點精力。'}]:[])
  ]
  const priority=missing?'本期仍差房貸本金 '+money(missing)+'，下期併繳。':f.unpaid?'未付帳款 '+money(f.unpaid)+'。':''
  const optional=m.upgradeGap&&m.education.premium?'教育選配每月 '+money(m.education.premium)+'，可在子女成長調整。':''
  return {available:available/100,warning:!!(missing||f.unpaid||m.delta<0),
    text:priority+cashOutlook(f,m).text+optional,details,
    future:future.sort((a,b)=>a.at-b.at).map(row=>ym(row.at)+'　'+row.what)}
}
export function familyView(p:Member,f:Household,t:number,place:number,sharedSavings?:string):FamilyView{
  const m=estimate(p,f,t,place)
  const s=f.spouse,a=f.arrangement
  const months=new Map(f.living?.slice(-12).map(item=>[item.at,item]))
  const years=new Map<number,{basicGap:number;upgradeGap:number;upgrade:number;comfort:number;childFee:number}>()
  for(const item of f.living??[]){
    const y=year(item.at),r=years.get(y)??{basicGap:0,upgradeGap:0,upgrade:0,comfort:0,childFee:0}
    r.basicGap+=item.basicGap;r.upgradeGap+=item.upgradeGap;r.upgrade+=item.upgrade+(item.childExtra??0);r.comfort+=item.comfort
    r.childFee+=item.childFee??0
    years.set(y,r)
  }
  const recent=f.monthly.slice(-12).map(row=>({at:row[0],kind:'月結',text:accountLine(row)+monthDetails(months.get(row[0]))}))
  const annual=f.annual.map(row=>{
    const sum=years.get(year(row[0]))
    return {at:row[0],kind:'年結',text:accountLine(row)+(sum?'。全年自選升級應付 '+money(sum.upgrade)+'。'+
      (sum.childFee?'全年托育及教育應付 '+money(sum.childFee)+'。':'')+gaps(sum.basicGap,sum.upgradeGap)+(sum.comfort?'。改善生活使和睦累計另升 '+sum.comfort+' 點':''):'')}
  })
  const ledger=[
    ...recent,...annual,
    ...f.major.map(row=>({at:row.at,kind:row.reason,text:expenseText(row)+'，用於'+row.beneficiary+'。'})),
    ...f.changes.map(([at,text])=>({at,kind:'家書',text}))
  ].sort((a,b)=>b.at-a.at).map(({at,kind,text})=>({date:ym(at),kind,text}))
  const studying=(b:number)=>age(b,t)>=18&&age(b,t)<22
  const children=f.children.map(b=>ym(b)+' 生，'+age(b,t)+' 歲'+(studying(b)?'，本戶負擔教育費至滿 22 歲':''))
  const former=(a?.previous??[]).map(ex=>{
    if(ex.guardian==='對方'&&ex.deceased===undefined)for(const b of ex.children)children.push(ym(b)+' 生，'+age(b,t)+' 歲，隨'+ex.partner.name+'生活'+
      (studying(b)?'，對方負擔教育費至滿 22 歲':''))
    return {label:'前配偶 '+ex.partner.name,value:ym(ex.partner.from)+' 至 '+ym(ex.until)+(ex.deceased===undefined?'':'，已於 '+ym(ex.deceased)+' 去世，扶養費停止')+
      (ex.children.length?'，'+(ex.deceased===undefined?'':'原由')+ex.guardian+'照顧，扶養費累計'+(ex.guardian==='本人'?'收取 '+money(ex.paid):'支付 '+money(ex.received)):'')+
      (ex.unreceived&&ex.deceased===undefined?'，尚欠 '+money(ex.unreceived)+'（含在本戶未付內）':'')}
  })
  return {
    outlook:householdOutlook(f,t,m),spouseId:s?.officer,
    spouse:s?s.name+' · '+(s.resume>t?'待業至 '+ym(s.resume):s.job)+' · '+
      (s.officer!==undefined?(s.stage?s.stage==='退休'?(s.pension==='無'?'無退休收入':s.pension==='再就業'?'再就業退休收入':'保留退休收入'):s.stage==='交接'?'辭職交接中':'已辭去公職':'獨立任職與調動'):(willing(f,t)?'願意隨遷':'希望留任')):a?.widowed!==undefined?'喪偶':former.length?'離婚後單身':'未婚',
    children:children.join('、')||'尚無子女',
    note:[f.pressure?'家計吃緊，可用周轉額度 '+money(credit(f,t))+'，短缺超額部分列為未付。':'',
      '家用從共同帳逐月扣款，生活水準可隨時調整，下次月結生效。經常收入不含存款、額外匯款和借款。',
      '本月家用預算按當年幣值估算，月結含大額往來。'].join(''),
    budgetOptions:budgetOptions(p,f,t,place),
    budget:f.budget,harmony:f.harmony,cash:f.cash/100,debt:f.debt/100,assets:f.assets/100,income:m.income/100,expenses:m.expenses/100,
    agreements:[
      ...housingFacts(f,t,m.shelter),
      ...(a?.elders??[]).map(e=>{
        const r=e.treatment,close=t%2?t:t+1
        const label=e.role+' · '+age(e.birth,t)+' 歲'
        const supply='每月補給 '+money(upkeep(e,t,rates(t)[1]))+'。'
        if(!r?.plan||r.until<=close)return {label,value:supply}
        const next=r.start+carePolicy.periods
        const turnsLocal=r.until>next&&r.plan!=='care-home'&&r.plan!=='care-local'
        const how=turnsLocal&&close>=next?plans['care-local']:plans[r.plan]
        return {label,value:supply+episode(r.kind).name+'，'+how+'至 '+ym(r.until-2)+'。'+
          (turnsLocal&&close<next?ym(next)+' 起轉當地接手，按月收服務費。':'')}
      }),
      ...(p.pension?.place!==undefined?[{label:'退休核定地',value:placeName(p.pension.place,t)+' · 搬遷後仍按此地試算'}]:[]),
      ...(s?[{label:'家庭居地',value:placeName(f.home,t)+(m.away?' · 兩地生活 '+f.apart+' 個月':' · 同住')}]:[]),
      ...(m.away?[{label:'兩地開支',value:'每月 '+money(m.housing+m.travel)+(m.travel?'，季末探親占一個時段':a?.visits?'，人身受限期間暫停探親':'，未約定探親')}]:[]),
      ...(s?.target?[{label:'配偶志向',value:s.target}]:[]),
      ...(s?.courseAt?[{label:'配偶進修',value:ym(s.courseAt)+' 預計結業'}]:[]),
      ...(s?.application?[{label:'辦理進度',value:s.application}]:[]),
      ...(a&&a.review>=t?[{label:'再議日期',value:ym(a.review)}]:[]),
      ...(a&&a.repair>=t?[{label:a.task??'陪伴約定',value:ym(a.repair)+' 前已完成 '+a.careAt+'／'+companyNeed(a)+' 個時段'+(a.companyHelp?'，家政分擔 '+a.companyHelp+' 個時段':'')}]:[]),
      ...(s&&a?[{label:'相處',value:(a.trust<45?'心有疑慮':a.trust<65?'仍在觀望':'彼此信任')+(a.misses?' · 尚有 '+a.misses+' 次失約待彌補':'')}]:[]),
    ],
    breakdown:[
      {label:p.pension?'退休待遇':'月薪與津貼',value:money(m.pay)},
      ...(a&&(s||a.own)?[{label:'本人帳月留／結存',value:money(m.privatePay)+' ／ '+money(a.own)}]:[]),
      ...(s?[{label:'配偶月收入',value:money(m.spouse)},{label:'其中繳家用',value:money(m.shared)+' · '+(a?.contract??'比例')},{label:'配偶的家屬帳',value:sharedSavings??'可在親屬頁詢問'}]:[]),
      {label:'日常生活',value:money(m.costs)+(m.upgrade?'（含自選升級 '+money(m.upgrade)+'）':'')},
      {label:'其中 · '+m.routine.era,value:'衣食 '+money(m.routine.food)+'、交通 '+money(m.routine.transit)+
        '、家用維護 '+money(m.routine.upkeep)+'、人情 '+money(m.routine.gifts)},
      ...(m.upgrade||m.education.premium||m.basicGap?[{label:'每月缺口',value:gaps(m.basicGap,m.upgradeGap)}]:[]),
      {label:'贍養',value:money(m.care-m.nursing)},
      ...(m.nursing?[{label:'長輩醫療及照護',value:money(m.nursing)}]:[]),
      ...(m.tuition?[{label:'子女衣食',value:money(m.education.subsistence)},
        {label:'托育及教育',value:money(m.education.fees)+(m.education.premium?'（含自選 '+money(m.education.premium)+'）':'')}]:[]),
      ...(m.shelter.rate?[{label:'家人住處租金',value:money(m.shelter.rate)}]:[]),
      ...(m.shelter.rentIn?[{label:'收取租金',value:money(m.shelter.rentIn)}]:[]),
      ...(m.shelter.maintenance?[{label:'房屋維護',value:money(m.shelter.maintenance)}]:[]),
      ...(m.shelter.principal?[{label:'房貸本息',value:'本金 '+money(m.mortgage)+' ／ 利息 '+money(m.shelter.interest)+
        (m.mortgage<m.shelter.principal?'，尚差本金 '+money(m.shelter.principal-m.mortgage):'')}]:[]),
      {label:'異地居住',value:money(m.housing)},...(m.travel?[{label:'按月預付團聚交通',value:money(m.travel)}]:[]),
      ...(m.incoming||m.outgoing?[{label:'扶養費收／付',value:money(m.incoming)+' ／ '+money(m.outgoing)}]:[]),
      {label:'周轉還本',value:money(m.loan-m.mortgage)},...(f.unpaid?[{label:'未付／本月補繳',value:money(f.unpaid)+' ／ '+money(m.arrears)}]:[]),...former],
    ledger,options:[...expenses(f,t,place,p),...familyActions(p,f,t,place)]
  }
}
