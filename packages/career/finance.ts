import {z} from 'zod'
import {orderLinks} from './orders.ts'
import {family,firm,knownOriginal,newBook,officer,record,relative,tenure,unit,type Actor,type Fact} from './events.ts'
import {refundBlock,refundSource,trackRefund,type Adjustment} from './proceeds.ts'
import {credit,estimate,money,post,rates,repayable} from './family.ts'
import {kinCash,changeKin,partnerId} from './kin.ts'
import {enqueue,type Game,note} from './life.ts'
import {regionKey,placeName} from './officials/regions.ts'
import {atWork,home,me,town,type Society} from './society.ts'
import {date,firstDay,limit,roll,ym} from './time.ts'

type Deposit={id:string;at:number;end:number;principal:number;rate:number;owner:Actor;closed?:number}
export type Trader={id:Actor;name:string;cash:number;place:number;trust:number;leverage:number}
export type Bill={id:string;patient:Actor;payer:Actor;at:number;cents:number;refund?:string}
export type Finance={
  adjustments?:Record<string,Adjustment>
  deposits:Deposit[];traders:Trader[];bills:Bill[];serial:number
  support:Record<string,number>;lastStudy?:number;lastCare?:number;lastRepair?:number
}
export function newFinance():Finance{return {deposits:[],traders:[],bills:[],serial:0,support:{}}}
export type Transfer={
  deal?:string;subject?:number;work?:number;day?:number
  id:string;from:Actor;to:Actor;cents:number;kind:string;text:string;benefit?:Actor;links?:string[];witnesses?:Actor[]
}
type Balance={cash:number;key:string;apply:(amount:number,kind:string)=>void}
const personal=(s:Society):s is Game=>s.w.player!==null&&'kin' in s
function account(g:Society,who:Actor):Balance{
  const t=g.w.t
  if(who.startsWith('unit:'))return {cash:Infinity,key:who,apply:()=>{}}
  if(personal(g)&&who===officer(me(g).id)){
    const a=home(g).arrangement!
    return {cash:a.own,key:who,apply:amount=>{a.own+=amount}}
  }
  if(personal(g)){
    const k=g.kin.people.find(k=>k.id===who)
    if(k)return {cash:kinCash(g,k),key:who.startsWith('officer:')?'house:'+who.slice(8):who,apply:d=>changeKin(g,k,d)}
  }
  if(who.startsWith('house:')||who.startsWith('officer:')){
    const id=Number(who.split(':')[1]),o=g.families[id]
    if(o&&(who===family(id)||who===officer(id))){
      return {cash:o.cash,key:family(id),apply:(d,kind)=>{
        if(d>0&&kind==='銀行借款')post(o,t,0,0,d)
        else if(d<0&&kind==='償還本金')post(o,t,0,-d,0,-d)
        else post(o,t,Math.max(0,d),Math.max(0,-d))
      }}
    }
  }
  const company=(personal(g)?g.enterprise.firms.find(c=>c.id===who):undefined)??g.finance.traders.find(c=>c.id===who)
  if(company)return {cash:company.cash,key:who,apply:d=>{company.cash+=d}}
  throw Error('查無可結算的帳戶。')
}
export const cashOf=(g:Society,who:Actor)=>account(g,who).cash
function describe(g:Society,tx:Transfer,facts:Record<string,Fact>){
  const {from,to,benefit,cents,id,text,kind,links}=tx,t=g.w.t
  const common=[from,to].flatMap(a=>{
    if(!a.startsWith('house:'))return []
    const id=Number(a.slice(6)),f=g.families[id]
    if(!f)throw Error('查無可結算的帳戶。')
    return [officer(id),...(f.spouse?[partnerId(id,f.spouse)]:[])]
  })
  const witnesses=[...new Set([from,to,...(tx.witnesses??[]),...common])]
  const actors=benefit&&!witnesses.includes(benefit)?[...witnesses,benefit]:witnesses
  const company=(personal(g)?g.enterprise.firms.find(c=>from===c.id||to===c.id):undefined)??g.finance.traders.find(c=>from===c.id||to===c.id)
  const signer=actors.find(a=>a.startsWith('officer:'))
  const p=signer?g.w.people[Number(signer.slice(8))]:undefined
  const place=company?.place??(p?atWork(g.w,p):town(g))
  // 同批收付款也要按原件日期排序。明載日期的憑證仍由 record 拒絕倒置，不改寫申報日。
  const day=tx.day??Math.max(firstDay(t),...(links??[]).map(ref=>facts[ref]?.day??-Infinity))
  const fact:Fact={id,kind,text,at:t,place:regionKey(place),actors,
    ...(tx.day!==undefined||day>firstDay(t)?{day}:{}),
    ...(tx.deal?{deal:tx.deal,subject:tx.subject,work:tx.work}:{}),
    payment:{from,to,cents,...(benefit?{benefit}:{})},...(links?.length?{links}:{}),
    ...(p?{office:tenure(g.w,p)}:{})}
  return {fact,witnesses}
}
// 預演多方收付，包含同一筆借款先撥後付、多人議定的分帳。原件及來源齊備才更新任一帳戶。
export function transferBatch(g:Society,txs:Transfer[]){
  if(!txs.length||new Set(txs.map(t=>t.id)).size!==txs.length)throw Error('請核對收付單號。')
  const staged={w:g.w,book:{...newBook(),facts:Object.create(g.book.facts) as Record<string,Fact>}}
  const balances=new Map<string,number>(),updates:(()=>void)[]=[]
  const batch=new Map<string,number>()
  for(const tx of txs){
    const {fact,witnesses}=describe(g,tx,staged.book.facts)
    if(!record(staged,fact,witnesses))continue
    const original=refundSource(g,fact,staged.book.facts,batch)
    if(original)updates.push(()=>trackRefund(g,original,tx.id))
    const debit=account(g,tx.from),creditor=account(g,tx.to)
    if(debit.key===creditor.key)throw Error('不能轉給同一帳戶。')
    for(const [a,delta] of [[debit,-tx.cents],[creditor,tx.cents]] as const){
      if(a.cash===Infinity)continue
      const next=(balances.get(a.key)??a.cash)+delta
      if(delta<0&&next<0||!Number.isSafeInteger(next))throw Error('可動用餘額不足或金額無效。')
      balances.set(a.key,next)
      updates.push(()=>a.apply(delta,tx.kind))
    }
  }
  const n=Object.keys(staged.book.facts).length
  if(n===0)return false
  if(n!==txs.length)throw Error('部分帳目已處理，請重新查閱。')
  for(const update of updates)update()
  Object.assign(g.book.facts,staged.book.facts)
  g.book.signals.push(...staged.book.signals)
  for(const [who,list] of Object.entries(staged.book.heard)){
    const personal=g.book.heard[who as Actor]??={}
    Object.assign(personal,list)
  }
  return true
}
export const transfer=(g:Society,tx:Transfer)=>transferBatch(g,[tx])

// 本局虛構的外部企業與自家企業分帳，不借用任何史料人物。
export const contractorId=(place:number,merchant=false)=>firm((merchant?'商貿-':'工程-')+regionKey(place))
export function contractor(g:Society,place=town(g),merchant=false){
  const id=contractorId(place,merchant)
  let trader=g.finance.traders.find(c=>c.id===id)
  if(!trader){
    const channel=merchant?895:731
    const name=['信源','金橋','中嶺','南華','福興','同成'][roll(g.w.seed,place,0,channel,6)]
    trader={id,name:placeName(place,g.w.t)+name+(merchant?'商行':'工程行'),place,cash:rates(g.w.t)[0]*(merchant?80:180),
      trust:35+roll(g.w.seed,place,0,channel+1,36),leverage:roll(g.w.seed,place,0,channel+2,100)}
    g.finance.traders.push(trader)
  }
  return trader
}
export function syncFinance(g:Game){
  contractor(g)
  contractor(g,town(g),true)
}
function financing(g:Game,id:string,cents:number):Transfer{
  if(cents<=0||cents>credit(home(g),g.w.t))throw Error('可借額度不足。')
  return {id,from:unit('信用社'),to:family(me(g).id),cents,kind:'銀行借款',text:'信用社撥款 '+money(cents)+'，併入家計逐月還本。'}
}
export function medicalCost(g:Game){return 3*rates(g.w.t)[1]}
export function settleBill(g:Game,id:string,patient:Actor,cents:number,method:'自費'|'借款'|Trader,silent=false,links:string[]=[],
  source?:Pick<Transfer,'deal'|'subject'|'work'>){
  const p=me(g),kin=g.kin.people.find(k=>k.id===patient)
  if(!kin||kin.dead!==undefined||!Number.isSafeInteger(cents)||cents<=0)throw Error('請核對病人及金額。')
  const outside=typeof method!=='string',payer=outside?method.id:family(p.id)
  const old=g.finance.bills.find(x=>x.id===id)
  if(old){
    if(old.payer===payer&&old.cents===cents&&old.patient===patient)return false
    throw Error('該筆費用已經結清。')
  }
  const advance=method==='借款'?[financing(g,id+'-loan',cents)]:[]
  const kind=outside?'第三方代付':'醫療支出'
  const text=(outside?method.name+'代付':method==='自費'?'共同帳自付':'信用社借款支付')+' · '+kin.role+'住院費 '+money(cents)+
    (silent&&outside?'。'+kin.role+kin.name+'為先結清住院費，自行同意由對方直接向醫院付款。共同帳沒有扣款，本人尚未參與。':'')
  if(!transferBatch(g,[...advance,{...source,id,from:payer,to:unit('醫院'),benefit:patient,cents,kind,text,
    links:[...links,...advance.map(x=>x.id)],witnesses:[patient,...(silent?[]:[officer(p.id)])]}]))return false
  g.finance.bills.push({id,patient,payer,at:g.w.t,cents})
  if(!silent||!outside)note(g,'醫療',text)
  return true
}
export function reimburse(g:Game,id:string){
  const p=me(g),bill=g.finance.bills.find(b=>b.id===id)
  if(!bill||!g.kin.people.some(k=>k.id===bill.patient)||bill.refund||!bill.payer.startsWith('firm:')||!knownOriginal(g,officer(p.id),id))throw Error('沒有可核對的代付憑據。')
  const blocked=refundBlock(g,id,p.id)
  if(blocked)throw Error(blocked)
  const text='已從共同帳將住院代付款 '+money(bill.cents)+' 退還原付款人。原件與退還日分列。'
  const refund=id+'-return'
  if(!transfer(g,{id:refund,from:family(p.id),to:bill.payer,benefit:bill.patient,cents:bill.cents,
    kind:'退還代付',links:[id],text,witnesses:[bill.patient]}))throw Error('已退還。')
  bill.refund=refund
  const deal=g.deals.rows.find(d=>d.paid===id)
  if(deal&&!deal.refunded){
    deal.refunded=refund
    deal.links.push(refund)
    deal.revision++
  }
  note(g,'家計',text)
}

const verbs=['借款','還款','定存','解約','贈與','請求資助','進修','修繕','自費醫療','借款醫療','退還代付','轉入家計'] as const
export const financeSchema=z.strictObject({
  type:z.literal('finance'),mode:z.enum(verbs),cents:z.int().min(1).max(1_000_000_000).optional(),
  id:z.string().min(1).max(128).optional(),personal:z.boolean().optional()
})
export type FinanceAction=z.infer<typeof financeSchema>
const yearly=(last:number|undefined,t:number)=>last===undefined||last+24<=t
function redeem(g:Game,d:Deposit,early:boolean){
  const interest=early?0:Math.floor(d.principal*d.rate/10000)
  const text=(early?'提前解約，放棄本期利息':'定存到期，含利息 '+money(interest))+'，轉回本人積蓄 '+money(d.principal+interest)+'。'
  if(!transfer(g,{id:d.id+'-closed',from:unit('信用社'),to:d.owner,cents:d.principal+interest,kind:'定存收回',text,links:[d.id]}))return
  d.closed=g.w.t
  note(g,'財產',text)
}
export function financeTick(g:Game){
  for(const d of g.finance.deposits)if(d.closed===undefined&&d.end<=g.w.t)redeem(g,d,false)
  const t=g.w.t,f=home(g),p=me(g)
  if(t%24===23&&g.orders.家事!=='重點親議'){
    const forecast=estimate(p,f,t,town(g))
    if(g.orders.家事==='逐案親議'){
      enqueue(g,'家計','年末核對家用','討論下一年的日常用度。個人積蓄和已約定的扶養另計。',
        [f.budget,...(['節儉','適中','寬裕'] as const).filter(x=>x!==f.budget)].map(b=>{
          const delta=estimate(p,{...f,budget:b},t,town(g)).delta
          return {id:'ledger-'+b,title:(b===f.budget?'照舊，':'改為')+b,detail:'估計每月'+(delta<0?'短缺 ':'結餘 ')+money(Math.abs(delta))}
        }),[{label:'現有共同存款',value:money(f.cash)}])
    }else if(forecast.delta<0&&f.budget!=='節儉'){
      const actor=officer(p.id),agent=f.spouse?partnerId(p.id,f.spouse):family(p.id)
      const text=(f.spouse?.name??'家庭帳')+'依年末家事委託，將入不敷出的日常預算改為節儉。可隨時在家庭帳重訂。'
      record(g,{id:'home-budget-'+t,kind:'委託家事',at:t,actors:[actor,agent],text,links:orderLinks(g,'家事')},[actor,agent])
      f.budget='節儉'
      note(g,'家計',text)
      g.log.at(-1)!.source='home-budget-'+t
    }
  }
}
export function tradeTick(g:Society){
  // 營業資金來自外部業務，定期按劇本物價調整。不以家庭支付沖抵公共資源。
  if(g.w.t%24===23)for(const trader of g.finance.traders){
    if(trader.id.startsWith('firm:venture-'))continue
    const margin=roll(g.w.seed,trader.place,g.w.t,734,31)-8
    trader.cash=Math.max(0,Math.min(rates(g.w.t)[0]*350,trader.cash+margin*rates(g.w.t)[0]))
  }
}
function myPatient(g:Game){
  const k=g.kin.people.find(k=>k.id===relative(me(g).id,'父親')&&k.dead===undefined)
  return k??g.kin.people.find(k=>k.role==='母親'&&k.dead===undefined)
}
export function financeAction(g:Game,a:FinanceAction){
  const p=me(g),t=g.w.t,f=home(g),s=g.finance,wallet=family(p.id),mine=officer(p.id)
  const id='cash-'+p.id+'-'+t+'-'+s.serial
  const [base,living]=rates(t)
  const bill=medicalCost(g)
  const amount=()=>{
    if(a.cents===undefined||!Number.isSafeInteger(a.cents)||a.cents<1||a.cents>1_000_000_000)throw Error('請按分輸入正確金額。')
    return a.cents
  }
  const pay=(tx:Transfer)=>{
    if(!transfer(g,tx))throw Error('本次收付已完成。')
    note(g,'家計',tx.text)
  }
  const bank=unit('信用社')
  switch(a.mode){
    case '借款':pay(financing(g,id,amount()));break
    case '還款':{
      const cents=amount()
      if(cents>f.debt)throw Error('還款金額超過未清本金。')
      if(cents>repayable(f,t,town(g)))throw Error('須保留本月日常生活費，最多可還 '+money(repayable(f,t,town(g)))+'。')
      pay({id,from:wallet,to:bank,cents,kind:'償還本金',text:'從共同帳償還本金 '+money(cents)+'。'})
      break
    }
    case '定存':{
      const cents=amount()
      const rate=200+roll(g.w.seed,0,Math.floor(t/24),736,201)
      pay({id,from:mine,to:bank,cents,kind:'定存',text:'將個人積蓄 '+money(cents)+' 存一年，年利率 '+(rate/100).toFixed(2)+'%。'})
      s.deposits.push({id,at:t,end:t+24,principal:cents,owner:mine,rate})
      break
    }
    case '解約':{
      const d=s.deposits.find(x=>x.id===a.id&&x.closed===undefined&&x.owner===mine)
      if(!d)throw Error('這筆定存無法解約。')
      redeem(g,d,true)
      break
    }
    case '贈與':case '請求資助':{
      const k=g.kin.people.find(k=>k.id===a.id&&k.dead===undefined)
      if(!k||!yearly(s.support[k.id],t))throw Error('本年已洽談過，或對方目前無法往來。')
      const cents=amount()
      if(a.mode==='贈與'){
        pay({id,from:a.personal?mine:wallet,to:k.id,cents,kind:'贈與',text:'贈與'+k.role+' '+k.name+' '+money(cents)+'，由對方自行安排。'})
        k.trust=limit(k.trust+Math.min(5,Math.round(cents/living)))
      }else{
        if(t-k.birth<18*24)throw Error('未成年親屬不能提供周轉。')
        const agrees=k.trust>=55&&kinCash(g,k)>=cents+3*base&&cents<=2*base
        if(!agrees){
          note(g,'家計',k.name+'沒有答應這筆無償資助。對方仍需安排自己的生活。')
        }else{
          pay({id,from:k.id,to:wallet,cents,kind:'親屬贈與',text:k.name+'同意無償資助共同帳 '+money(cents)+'，無須償還。'})
          k.trust=limit(k.trust-3)
        }
      }
      s.support[k.id]=t
      break
    }
    case '轉入家計':{
      const cents=amount()
      pay({id,from:mine,to:wallet,cents,kind:'轉入家計',text:'個人積蓄轉入共同帳 '+money(cents)+'。'})
      break
    }
    case '進修':{
      if(!yearly(s.lastStudy,t)||p.training>=36)throw Error('本期無法再報名進修。')
      pay({id,from:wallet,to:unit('夜校'),cents:2*base,kind:'自費進修',text:'支付夜校費 '+money(2*base)+'，參加集中實務課程，核計一個培訓時段。'})
      const study=(g.study??0)+1
      g.study=study%6
      if(study>=6)p.training++
      p.skill=limit(p.skill+1)
      s.lastStudy=t
      break
    }
    case '修繕':
      if(!yearly(s.lastRepair,t))throw Error('居所仍在保固期。')
      pay({id,from:wallet,to:unit('修繕隊'),cents:3*living,kind:'修繕',text:'出資 '+money(3*living)+' 整修住處，改善家中起居。'})
      f.harmony=limit(f.harmony+5);s.lastRepair=t
      break
    case '自費醫療':case '借款醫療':{
      const patient=myPatient(g)
      if(!patient||!yearly(s.lastCare,t))throw Error('目前沒有新的長輩療養安排。')
      settleBill(g,id,patient.id,bill,a.mode==='自費醫療'?'自費':'借款')
      s.lastCare=t
      patient.trust=limit(patient.trust+5)
      f.harmony=limit(f.harmony+3)
      break
    }
    case '退還代付':reimburse(g,a.id??'');break
  }
  s.serial++
}
export function financeView(g:Game){
  const p=me(g),mine=officer(p.id),f=home(g),t=g.w.t,s=g.finance
  const [base,living]=rates(t),patient=myPatient(g)
  const history=Object.keys(g.book.heard[mine]??{}).flatMap(id=>{
    const tx=g.book.facts[id],k=tx?.payment&&knownOriginal(g,mine,id)
    return !k?[]:[{date:ym(tx.at),kind:tx.kind,text:k.text+(k.at>tx.at?' · '+ym(k.at)+' 得知':'')}]
  })
  return {
    joint:f.cash/100,personal:f.arrangement!.own/100,debt:f.debt/100,credit:credit(f,t)/100,repayable:repayable(f,t,town(g))/100,
    course:yearly(s.lastStudy,t)&&p.training<36?2*base/100:null,repair:yearly(s.lastRepair,t)?3*living/100:null,
    care:yearly(s.lastCare,t)&&patient?{name:patient.role,price:medicalCost(g)/100}:null,
    interest:((200+roll(g.w.seed,0,Math.floor(t/24),736,201))/100).toFixed(2),
    people:g.kin.people.filter(k=>k.dead===undefined&&yearly(s.support[k.id],t)).map(k=>({id:k.id,label:k.role+' '+k.name,adult:t-k.birth>=18*24})),
    deposits:s.deposits.filter(d=>d.closed===undefined&&d.owner===mine).map(d=>({id:d.id,end:ym(d.end),principal:d.principal/100,rate:(d.rate/100).toFixed(2)})),
    bills:s.bills.flatMap(b=>{
      const k=knownOriginal(g,mine,b.id)
      return k&&g.kin.people.some(kin=>kin.id===b.patient)&&b.payer.startsWith('firm:')?[{id:b.id,text:k.text,date:date(b.at),heard:date(k.at),price:b.cents/100,returned:!!b.refund,blocked:b.refund?undefined:refundBlock(g,b.id,p.id)}]:[]
    }),
    history:history.toReversed()
  }
}
