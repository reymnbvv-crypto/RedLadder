import {splitDwelling} from './housing.ts'
import {z} from 'zod'
import type {Collection} from './adjudication.ts'
import {followFiles,type AfterReview} from './aftercare.ts'
import market from '../../data/scenarios/holdings.json' with {type:'json'}
import names from '../../data/scenarios/officials.json' with {type:'json'}
import {servedOriginal} from './cases.ts'
import {family,inform,officer,record,relative,unit,type Actor,type Fact} from './events.ts'
import {money,post,rates} from './family.ts'
import {rounds} from './finality.ts'
import {canShare,changeKin,kinCash,partnerId,syncElders,syncKin,type Kin} from './kin.ts'
import type {Game} from './life.ts'
import {home,me,town} from './society.ts'
import {conflicts} from './officials/regions.ts'
import {age,civilDay,dayLabel,firstDay,roll,year} from './time.ts'
import {reportedStatement} from './enterprise.ts'
import {businessAfter,businessSuccessor,liquidateVenture,settleVentureDebt,ventureAssets} from './ventures.ts'

type Part={owner:Actor;units:number}
type Entry={at:number;text:string;source:string}
type Branch={
  id:Actor;name:string;birth:number;role:string;job:string;gen:number;parents:Actor[];spouse?:Actor
  bornHere?:boolean;deceased?:number;rank?:number;retired?:number;careerAt?:number;houseAt?:number
  affinity?:{parent:number;childBirth:number;source:string};guidance?:string
  // 生前已有親屬帳者沿用原帳。身後由死亡日結存另立接續帳，不再改動舊帳。
  cash?:number;debt:number;home:number;investment:number;capital:number
  accounts:{at:number;earn:number;cost:number;repaid:number;borrowed:number;balance:number}[]
}
type Award={owner:Actor;cash:number;protected?:number;home:number;property:number;company:number;venture:number;held:number}
type Will={source:string;at:number;owner?:Actor}
type Debt={kind:string;due:number;paid:number;source?:string}
type LegacyFirm={id:Actor;name:string;cash:number;manager:Actor;shares:Part[];last:string;ended?:number}
type Settlement={
  at:number;source:string;death:string;basis:string;will?:string;method:string
  personal:number;deposit:number;common:number;housing:number;property:number;company:number;venture:number
  spouse:{cash:number;housing:number;debt:number;unpaid:number};priorRecovery:number;limitedDebt:number
  gross:number;charges:Debt[];fees:number;paid:number;shortfall:number;net:number
  awards:Award[];reserved:number;dispute?:{source:string;reason:string;due:number;resolved?:string}
}
export type Estate={
  reviews?:AfterReview[];recoveries?:{at:number;due:number;taken:number;source:string}[]
  people:Partial<Record<Actor,Branch>>;will:Will[];records:Entry[];facts:Record<string,Fact>
  index:Partial<Record<Actor,string[]>>;successions:Partial<Record<Actor,Part[]>>;companies:LegacyFirm[]
  credits:Record<string,{amount:number;source:string}>;trust:Partial<Record<Actor,number>>
  serial:number;members:number;version:number;through?:number;consulted?:number;agreed?:string;settlement?:Settlement;at?:number
}
export const newEstate=():Estate=>({people:{},will:[],records:[],facts:{},index:{},successions:{},companies:[],
  credits:{},trust:{},serial:0,members:0,version:0})
export const estateSchema=z.strictObject({
  type:z.literal('estate'),mode:z.enum(['立遺囑','撤回遺囑','通知家人','協商分割']),
  id:z.string().min(1).max(128),version:z.int().nonnegative()
})
export type EstateAction=z.infer<typeof estateSchema>
type Choice={label:string;description:string;action:EstateAction}
const denied=()=>Error('請核對當事人、繼承時點與有效文件。')
const root=(g:Game)=>officer(me(g).id)
const registry=unit('遺產管理')
const unclaimed=unit('無人繼承遺產待核')
const kin=(g:Game,id:Actor)=>g.kin.people.find(k=>k.id===id)
const relation=(g:Game,id:Actor)=>g.estate.people[id]
const all=(g:Game)=>Object.values(g.estate.people).filter((x):x is Branch=>!!x)
const legal1985=civilDay('1985-10-01'),legal2021=civilDay('2021-01-01')
const sum=(a:number[])=>a.reduce((n,x)=>n+x,0)
const amount=(n:number)=>{
  if(!Number.isSafeInteger(n)||n<0)throw denied()
  return n
}
function draw(g:Game,id:Actor,at:number,channel:number,count=100){
  let key=0
  for(let i=0;i<id.length;i++)key=Math.imul(key,31)+id.charCodeAt(i)|0
  return roll(g.w.seed,key,at,channel,count)
}
const living=(x:Branch,at:number)=>x.birth<=at&&(x.deceased===undefined||x.deceased>at)
export function estateTime(g:Game){return g.estate.at??g.w.t}
export function estateLiving(g:Game,id:Actor,at:number){
  if(id===root(g))return me(g).birth<=at&&(me(g).death?.at??Infinity)>at
  const b=relation(g,id)
  if(b)return living(b,at)&&(kin(g,id)?.dead??Infinity)>at
  const k=kin(g,id)
  return !!k&&k.birth<=at&&(k.dead===undefined||k.dead>at)
}
export function estateKin(g:Game,at:number){
  return all(g).filter(b=>living(b,at)).map(({id,name,birth,job})=>({id,name,birth,job}))
}
const label=(g:Game,id:Actor)=>id===root(g)?me(g).name:id===unclaimed?'無人繼承遺產待核':relation(g,id)?.name??kin(g,id)?.name??'代管帳'
const current=(g:Game)=>home(g).spouse?partnerId(me(g).id,home(g).spouse!):undefined
function basis(day:number){
  return day>=legal2021?'民法典第 1121～1122、1127～1128、1130、1153、1159～1161 條':
    day>=legal1985?'繼承法第 2～3、10～11、13、26、33 條':'1985 年 10 月前的家庭協議試算，具體法源待核'
}
function indexed(g:Game,id:string,actors:Actor[]){
  for(const who of actors)(g.estate.index[who]??=[]).push(id)
}
// 在世期間引用共用原件。身後另立有日期與來源的家族史索引，禁止倒填當世的原件和知情紀錄。
function write(g:Game,kind:string,text:string,people:Actor[],options:{
  links?:string[];show?:boolean;payment?:Fact['payment'];day?:number
}={}){
  const e=g.estate,at=estateTime(g),after=at>g.w.t
  const id=(after?'estate-after-':'estate-')+me(g).id+'-'+(e.serial+1)
  const actors=[...new Set(people)],links=[...new Set(options.links??[])]
  const fact:Fact={id,at,actors,kind,text,links}
  if(options.payment)fact.payment=options.payment
  for(const key of links){
    const prior=Object.hasOwn(e.facts,key)?e.facts[key]:Object.hasOwn(g.book.facts,key)?g.book.facts[key]:undefined
    if(!prior||prior.at>at)throw denied()
    if(prior.at===at&&prior.day!==undefined)fact.day=Math.max(fact.day??firstDay(at),prior.day)
  }
  if(options.day!==undefined)fact.day=Math.max(fact.day??firstDay(at),options.day)
  if(after)e.facts[id]=fact
  else{
    if(!record(g,fact,actors.filter(a=>a===root(g)?!me(g).death:estateLiving(g,a,at)||a===registry)))throw denied()
    if(options.show&&!me(g).death&&!actors.includes(root(g)))inform(g,id,root(g),'告知',text,actors.find(who=>estateLiving(g,who,at))??registry)
  }
  e.serial++
  indexed(g,id,actors)
  if(options.show)e.records.push({at,text,source:id})
  return id
}
function payment(g:Game,from:Actor,to:Actor,cents:number,kind:string,links:string[]){
  if(!cents)return
  if(from===to)throw denied()
  return write(g,kind,kind+' '+money(amount(cents))+'。',[from,to],{links,payment:{from,to,cents}})
}
function cash(g:Game,b:Branch){
  if(b.cash!==undefined)return b.cash
  return kinCash(g,kin(g,b.id)!)
}
function change(g:Game,id:Actor,delta:number){
  const b=relation(g,id)
  if(!b){
    if(id===root(g)&&!me(g).death){
      const a=home(g).arrangement!
      a.own=amount(a.own+delta)
    }else if(id===unclaimed)g.estate.trust[id]=amount((g.estate.trust[id]??0)+delta)
    else throw denied()
  }else if(b.cash!==undefined)b.cash=amount(b.cash+delta)
  else changeKin(g,kin(g,b.id)!,delta)
}
export function estateBusinessRecord(g:Game,at:number,people:Actor[],text:string,links:string[]):string{
  if(!g.estate.settlement||at!==g.estate.at||at<=g.w.t||!text||!people.length)throw denied()
  return write(g,'企業續記',text,people,{links,show:true})
}
export function estateCredit(g:Game,owner:Actor,cents:number,at:number,source:string,text:string){
  const e=g.estate,key=JSON.stringify([source,owner])
  if(!e.settlement||at!==e.at||at<=g.w.t||!source||!text||!amount(cents)||!estateLiving(g,owner,at))throw denied()
  const old=e.credits[key]
  if(old){
    if(old.amount!==cents)throw denied()
    return
  }
  const report=e.facts[source]??g.book.facts[source]
  if(!report||report.at!==at)throw denied()
  const from=report.actors.find(a=>a.startsWith('firm:'))??unit('接班企業')
  change(g,owner,cents)
  const id=write(g,'企業分紅',text,[owner,from],{show:true,links:[source],payment:{from,to:owner,cents}})
  e.credits[key]={amount:cents,source:id}
}

function remember(g:Game,k:Kin){
  const e=g.estate,at=g.w.t
  const b:Branch=e.people[k.id]??={id:k.id,name:k.name,role:k.role,birth:k.birth,job:k.job,
    gen:k.role==='子女'?1:k.role==='父親'||k.role==='母親'?-1:0,parents:[],
    debt:0,home:0,investment:0,capital:0,accounts:[]}
  b.role=k.role
  b.job=k.job
  if(k.dead!==undefined&&k.dead<=at)b.deceased=k.dead
  if(k.role==='配偶')b.spouse=root(g)
  if(k.role==='前配偶'&&b.spouse===root(g))delete b.spouse
  if(k.role==='子女'&&!b.parents.length){
    const f=home(g),ex=f.arrangement!.previous.find(x=>x.children.includes(k.birth))
    const partner=ex?.partner??(f.spouse&&f.spouse.from<=k.birth?f.spouse:null)
    b.parents=[root(g),...(partner?[partnerId(f.id,partner)]:[])]
  }
  return b
}
function sync(g:Game){
  const links=g.kin.people.map(k=>remember(g,k))
  const parents=links.filter(b=>b.gen===-1)
  for(const b of parents)b.spouse=parents.find(x=>x!==b)?.id
  for(const b of links)if(b.role==='手足')b.parents=parents.map(p=>p.id)
}
function combine(rows:Part[]){
  const shares=new Map<Actor,number>()
  for(const {owner,units} of rows)if(units>0)shares.set(owner,(shares.get(owner)??0)+amount(units))
  return [...shares].map(([owner,units])=>({owner,units}))
}
// 以分、持份或實物比例的最小單位整數配給，尾差按餘數和既有順序分配。帳本不儲存浮點比率。
function split(value:number,shares:Part[]):Part[]{
  const rows=combine(shares),total=BigInt(sum(rows.map(x=>x.units)))
  if(!value)return []
  if(!total)throw denied()
  const n=BigInt(amount(value)),parts=rows.map(({owner,units})=>({
    owner,units:Number(n*BigInt(units)/total),tail:Number(n*BigInt(units)%total)
  }))
  const left=value-sum(parts.map(x=>x.units))
  for(const p of parts.slice().sort((a,b)=>b.tail-a.tail).slice(0,left))p.units++
  return parts.filter(x=>x.units>0).map(({owner,units})=>({owner,units}))
}
const one=(owner:Actor):Part=>({owner,units:1})
function equal(groups:Part[][]){
  return combine(groups.filter(rows=>rows.length).flatMap(rows=>split(1_000_000,rows)))
}
function heirs(g:Game,id:Actor,at:number){
  const list=all(g),who=relation(g,id)
  const parents=(person:Actor)=>person===root(g)?list.filter(x=>x.gen===-1).map(x=>x.id):relation(g,person)?.parents??[]
  const children=(person:Actor)=>[...list.filter(x=>x.parents.includes(person)).map(x=>x.id),
    ...(parents(root(g)).includes(person)?[root(g)]:[])]
  const exists=(p:Actor)=>estateLiving(g,p,at)
  const branch=(child:Actor):Part[]=>exists(child)?[one(child)]:equal(children(child).map(branch))
  const spouse=id===root(g)?current(g):who?.spouse
  const first=equal([...(spouse&&exists(spouse)?[[one(spouse)]]:[]),...children(id).map(branch),
    ...parents(id).filter(exists).map(x=>[one(x)])])
  if(first.length)return first
  const siblings=[...new Set(parents(id).flatMap(children))].filter(x=>x!==id)
  const senior=[...new Set(parents(id).flatMap(parents))].filter(exists)
  const second=equal([...siblings.map(s=>exists(s)?[one(s)]:firstDay(at)>=legal2021?
    children(s).filter(exists).map(one):[]),...senior.map(x=>[one(x)])])
  return second.length?second:[one(unclaimed)]
}
export function estateSuccessors(g:Game,id:Actor){
  const resolve=(owner:Actor,visited:Set<Actor>):Part[]=>{
    if(owner===unclaimed||estateLiving(g,owner,estateTime(g)))return [one(owner)]
    if(visited.has(owner))return [one(unclaimed)]
    const next=g.estate.successions[owner]??[one(unclaimed)]
    return combine(next.flatMap(p=>split(p.units,resolve(p.owner,new Set([...visited,owner])))))
  }
  return resolve(id,new Set())
}
const beneficiary=(k:Kin,t:number)=>['配偶','子女','父親','母親'].includes(k.role)&&k.birth<=t&&(k.dead??Infinity)>t
function options(g:Game){
  const e=g.estate,t=g.w.t,will=e.will.at(-1),list:Choice[]=[]
  if(g.ended||me(g).death||e.settlement)return list
  function add(mode:EstateAction['mode'],id:string,label:string,description:string){
    list.push({label,description,action:{type:'estate',id,mode,version:e.version}})
  }
  if(firstDay(t)>=legal1985){
    for(const k of g.kin.people)if(beneficiary(k,t)&&k.id!==will?.owner)
      add('立遺囑',k.id,(will?.owner?'改立':'自書')+'遺囑給'+k.role+' '+k.name,
        '親筆簽名並記明日期。限身故時仍具現有親屬身分者繼承，先核對本人債務及必要份額。')
    if(will?.owner){
      add('撤回遺囑',will.source,'撤回現行遺囑','保留原件及撤回日期，後續依繼承開始時的有效安排處理。')
      if(!e.agreed&&e.consulted!==t)add('通知家人',will.source,'向家人說明遺囑','說明財產範圍，處理家人對扶養和分配的疑慮。')
    }
  }
  if(!will?.owner&&!e.agreed&&e.consulted!==t)add('協商分割','family','商議分割與清償','依現有權屬核對共有持分與借款，協議分割方式。身前不移轉財產。')
  return list
}
export function estateAction(g:Game,a:EstateAction){
  if(!estateSchema.safeParse(a).success||!options(g).some(x=>x.action.mode===a.mode&&x.action.id===a.id&&x.action.version===a.version))
    throw denied()
  sync(g)
  const e=g.estate,old=e.will.at(-1),mine=root(g),at=g.w.t
  if(a.mode==='立遺囑'||a.mode==='撤回遺囑'){
    const owner=a.mode==='立遺囑'?a.id as Actor:undefined
    const text=owner?dayLabel(firstDay(at))+' 親筆自書並簽名。本人合法遺產指定由'+label(g,owner)+'繼承，以本人身故時該親屬關係仍存續為條件，依法保留必要份額。':'已簽名撤回先前的遺囑。'
    const source=write(g,a.mode,text,[mine],{show:true,links:old?[old.source]:[]})
    e.will.push({source,at,owner})
    delete e.agreed
  }else{
    const family=g.kin.people.filter(k=>beneficiary(k,at))
    const opposed=family.find(k=>k.id!==old?.owner&&age(k.birth,at)>=18&&k.trust<45)
    const text=(old?.owner?'已向家人說明指定'+label(g,old.owner)+'繼承的範圍。':'已核對共同財產、債務及各自持分。')+
      (opposed?opposed.name+'對分配方式持保留意見，待日後協商。':'到場家人同意按實際持分核對，未作現時贈與。')
    const id=write(g,'繼承協商',text,[mine,...family.map(k=>k.id)],{show:true,links:old?[old.source]:[]})
    if(!opposed)e.agreed=id
    e.consulted=at
  }
  e.version++
}

type Lot={kind:'property'|'company';n:number;name:string;units:number;value:number;fee:number;sold?:boolean}
// 長輩身故後暫停分派的家業，沿原持份逐層追到本人。死亡日的析產及接班各使用一次，
// 不能讓已應承接的本人收益權越過本人債務，直接轉給下一代。
export function beforeDeath(g:Game,rows:Part[]){
  const resolve=(r:Part,seen:Set<Actor>):Part[]=>{
    const claims=g.estate.successions[r.owner]
    if(!claims||r.owner===root(g))return [r]
    if(seen.has(r.owner))return [{owner:unclaimed,units:r.units}]
    const visited=new Set([...seen,r.owner])
    return split(r.units,claims).flatMap(part=>resolve(part,visited))
  }
  return combine(rows.flatMap(r=>resolve(r,new Set())))
}
// 生前只估算本人已收到的追繳決定。原收款、立案通知、另一人的決定都不授予查閱權。
// 正本與送達件各有編號。同款多卷只取已知最高額。
function notifiedRecovery(g:Game,a:Collection){
  let cap=0
  for(const [file,amount] of Object.entries(a.orders??{})){
    if(amount<=cap||!g.cases.notified[a.person]?.includes(file))continue
    const c=g.cases.files[file]
    const current=c?.current?.map(id=>g.cases.hearings[id]).find(h=>h.person===a.person)
    if(!current)continue
    const order=rounds(g,current).find(h=>h.effect&&h.keys.includes(a.id))?.effect?.decision
    if(!order?.recovery)continue
    if(servedOriginal(g,c,a.person,order.source))
      cap=Math.max(cap,Math.min(amount,order.recovery))
  }
  return cap
}
function inventory(g:Game,estimate=false){
  const f=home(g),mine=root(g),spouse=current(g)
  const together=spouse!==undefined&&estateLiving(g,spouse,g.w.t)
  const half=(n:number)=>together?Math.floor(n/2):0
  const title=g.book.facts[g.holdings.housing.at(-1)??'']
  const separate=f.spouse&&(f.dwelling?.at??title?.at??Infinity)<f.spouse.from
  const other={cash:half(f.cash),housing:separate?0:half(f.assets),debt:half(f.debt-(separate?f.dwelling?.principal??0:0)),unpaid:half(f.unpaid??0)}
  const cash=f.cash-other.cash,housing=f.assets-other.housing,personal=f.arrangement!.own
  const deposits=g.finance.deposits.filter(d=>d.owner===mine&&d.closed===undefined)
  const deposit=sum(deposits.map(d=>d.principal+(d.end<=g.w.t?Math.floor(d.principal*d.rate/10000):0)))
  const lots:Lot[]=[]
  for(const [n,item] of g.holdings.items.entries()){
    if(item.closed!==undefined)continue
    const units=item.titles.at(-1)?.shares.find(x=>x.owner===mine)?.percent
    if(!units)continue
    const value=item.value-Math.floor(item.value*(100-units)/100)
    lots.push({kind:'property',n,units,value,name:item.product,fee:Math.round(value*market.items[item.product].fee/100)})
  }
  for(const [n,c] of g.enterprise.firms.entries()){
    const report=estimate?reportedStatement(g,c):c
    if(!report)continue
    const units=sum(beforeDeath(g,report.shares).map(p=>p.owner===mine?p.units:p.owner===family(f.id)?p.units-half(p.units):0))
    if(!units)continue
    const value=Math.floor(report.cash*units/sum(report.shares.map(p=>p.units)))
    lots.push({kind:'company',n,units,value,name:c.name,fee:0})
  }
  const ventures=ventureAssets(g),property=sum(lots.filter(x=>x.kind==='property').map(x=>x.value))
  const company=sum(lots.filter(x=>x.kind==='company').map(x=>x.value))
  const gross=amount(cash+personal+deposit+housing+property+company+ventures.equity)
  const charges:Debt[]=[]
  let priorRecovery=0
  for(const a of Object.values(g.cases.treasury.charges)){
    if(a.person!==f.id||!a.active||a.kind!=='追繳')continue
    const origin=g.book.facts[a.original]
    if(!origin?.payment||origin.at>g.w.t)continue
    priorRecovery+=a.taken
    const balance=Math.min(a.charged,origin.payment.cents,estimate?notifiedRecovery(g,a):Infinity)-a.taken
    if(balance>0)charges.push({kind:'追繳',source:a.id,due:balance,paid:0})
  }
  for(const [kind,due] of [['未付帳款',(f.unpaid??0)-other.unpaid],['家庭借款',f.debt-other.debt],
    ['個人經營債務',ventures.unlimitedDebt]] as const)if(due)charges.push({kind,due:amount(due),paid:0})
  return {cash,other,housing,personal,deposits,deposit,property,company,lots,ventures,gross,charges,priorRecovery}
}
type Portfolio=ReturnType<typeof inventory>
function realize(g:Game,sheet:Portfolio,start:string,target:number){
  const f=home(g),mine=root(g),t=g.w.t
  const links=[start]
  let available=sheet.cash+sheet.personal+sheet.deposit,housing=sheet.housing,venture=sheet.ventures.equity,fees=0
  payment(g,family(f.id),registry,sheet.cash,'共有存款析出',links)
  payment(g,mine,registry,sheet.personal,'個人積蓄移交',links)
  post(f,t,0,sheet.cash,0,0,0,sheet.other.debt-f.debt)
  f.unpaid=sheet.other.unpaid
  f.arrangement!.own=0
  if(sheet.housing){
    delete f.dwelling
    f.assets=sheet.other.housing
    g.holdings.dwelling=f.assets
    const prior=g.holdings.housing.at(-1)
    const id=write(g,'住房析產','析出本人自住房權益 '+money(housing)+'，其餘持分不動。',[mine,registry,family(f.id)],
      {show:true,links:prior?[start,prior]:links})
    g.holdings.housing.push(id)
  }
  for(const d of sheet.deposits){
    const cents=d.principal+(d.end<=t?Math.floor(d.principal*d.rate/10000):0)
    payment(g,unit('信用社'),registry,cents,'遺產定存結清',g.book.facts[d.id]?[start,d.id]:links)
    d.closed=t
  }
  // 清償所需不足時只處分本人持分。退資直接減企業原帳，沒有再複製一份企業現金。
  for(const lot of sheet.lots){
    if(available>=target||!lot.value)continue
    const c=lot.kind==='company'?g.enterprise.firms[lot.n]:undefined
    if(c){
      const total=sum(c.shares.map(p=>p.units))
      c.retained-=Math.trunc(c.retained*lot.units/total)
      c.cash-=lot.value
    }
    const amount=lot.value-lot.fee
    if(!amount)continue
    lot.sold=true
    fees+=lot.fee
    available+=amount
    payment(g,c?.id??unit('市場'),registry,amount,'清償變現',links)
    write(g,'遺產變現',lot.name+'的本人持分變現 '+money(amount)+'，費用 '+money(lot.fee)+'。',[mine,registry],{show:true,links})
  }
  if(available<target&&venture){
    const got=amount(liquidateVenture(g,target-available,t))
    if(got>venture)throw denied()
    available+=got
    venture-=got
    payment(g,unit('企業權益結算'),registry,got,'經營權益變現',links)
  }
  if(available<target&&housing){
    const sale=Math.min(housing,target-available)
    housing-=sale
    available+=sale
    payment(g,unit('市場'),registry,sale,'本人住房持分變現',links)
  }
  return {available,housing,venture,fees}
}
function clear(g:Game,charges:Debt[],balance:number,start:string){
  let paid=0
  for(const q of charges){
    q.paid=Math.min(q.due,Math.max(0,balance-paid))
    if(!q.paid)continue
    const a=q.source&&g.cases.treasury.charges[q.source]
    const id=payment(g,registry,unit(a?'財政專戶':'債權人'),q.paid,'遺產清償'+q.kind,a?[start,a.original]:[start])
    if(a&&id){
      a.taken+=q.paid
      a.items.push(id)
      a.last=g.w.t
    }
    if(q.kind==='個人經營債務')settleVentureDebt(g,q.paid,g.w.t)
    paid+=q.paid
  }
  return paid
}
function award(s:Settlement,owner:Actor){
  let row=s.awards.find(x=>x.owner===owner)
  if(!row){
    row={owner,cash:0,home:0,property:0,company:0,venture:0,held:0}
    s.awards.push(row)
  }
  return row
}
function creditAsset(g:Game,s:Settlement,kind:'home'|'property'|'company'|'venture',n:number,parts:Part[]){
  for(const {owner,units} of split(n,parts)){
    award(s,owner)[kind]+=units
    const person=relation(g,owner)
    if(kind==='home'&&person)person.home+=units
    if(kind==='property'&&person)person.investment+=units
  }
}
function apportion(g:Game,s:Settlement,lot:Lot,parts:Part[]){
  const t=g.w.t,mine=root(g),f=home(g)
  const allocated=lot.sold?[]:split(lot.units,parts)
  if(!lot.sold)creditAsset(g,s,lot.kind,lot.value,allocated)
  if(lot.kind==='property'){
    const x=g.holdings.items[lot.n],previous=x.titles.at(-1)!
    const owners=previous.shares.filter(r=>r.owner!==mine).map(r=>({owner:r.owner,units:r.percent}))
    const shares=combine([...owners,...allocated,...(lot.sold&&owners.length?[{owner:unit('市場'),units:lot.units}]:[])])
      .map(q=>({owner:q.owner,percent:q.units}))
    const id=write(g,'產權接續',x.product+'本人持分 '+lot.units+'% 已'+(lot.sold?'出售':'分配')+'，保留他人持分。',
      [registry,...shares.map(x=>x.owner)],{links:[s.source,...x.events.slice(-1)],show:true})
    x.titles.push({id,at:t,shares})
    x.events.push(id)
    delete x.upkeep
    if(!shares.length)x.closed=t
    else x.account=shares[0].owner
  }else{
    const c=g.enterprise.firms[lot.n],spouse=current(g)
    const others=beforeDeath(g,c.shares).flatMap(r=>r.owner===mine?[]:r.owner===family(f.id)?
      spouse&&estateLiving(g,spouse,t)?[{owner:spouse,units:Math.floor(r.units/2)}]:[]:[r])
    c.shares=combine([...others,...allocated])
    if(!c.shares.length)c.paused=t
    const rights=c.shares.map(r=>label(g,r.owner)+' '+r.units+' 份').join('、')
    const id=write(g,'企業持分接續',c.name+'本人收益權 '+lot.units+' 份已'+(lot.sold?'退資':'分配')+'。經營人另核。',
      [registry,c.id,...c.shares.map(r=>r.owner)],{links:[s.source,...c.statements.slice(-1).map(r=>r.id)],show:true})
    c.statements.push({id,at:t,cash:c.cash,rights,shares:structuredClone(c.shares)})
  }
}

function freezeAccounts(g:Game,s:Settlement){
  const f=home(g),spouse=current(g)
  for(const b of all(g)){
    const k=kin(g,b.id)
    if(!k||g.estate.successions[b.id])continue
    const cash=kinCash(g,k)
    b.cash=Math.max(0,cash)
    b.debt+=Math.max(0,-cash)
    const profile=b.id.startsWith('officer:')?g.families[+b.id.slice(8)]:
      f.arrangement!.previous.find(q=>partnerId(f.id,q.partner)===b.id)
    if(profile){
      b.home+=profile.assets
      b.debt+=profile.debt+(profile.unpaid??0)
    }
    if(b.id===spouse){
      b.cash+=s.spouse.cash
      b.home+=s.spouse.housing
      b.debt+=s.spouse.debt+s.spouse.unpaid
    }
  }
}
function continueFirms(g:Game){
  for(const c of g.enterprise.firms){
    if(!c.shares.length)continue
    const shares=combine(c.shares.flatMap(p=>split(p.units,estateSuccessors(g,p.owner))))
    const last=c.statements.at(-1)?.id??g.estate.settlement!.source
    const next:LegacyFirm={id:c.id,name:c.name,manager:c.manager,shares,cash:c.cash,last}
    g.estate.companies.push(next)
    manager(g,next)
  }
}
function manager(g:Game,c:LegacyFirm){
  const at=estateTime(g)
  if(estateLiving(g,c.manager,at))return
  const person=c.shares.slice().sort((a,b)=>b.units-a.units)
    .map(r=>relation(g,r.owner)).find(b=>b&&living(b,at)&&age(b.birth,at)>=18&&!/幹部|機關|公務/.test(b.job))
  const old=c.manager
  c.manager=person?.id??unit('家業代管')
  if(old===c.manager)return
  const text=person?'由'+person.name+'接掌，原出資持分另計。':'尚無合適的成年接班人，保留帳餘暫停營業。'
  c.last=write(g,'家業接班',c.name+text,[c.id,c.manager],{links:[c.last],show:true})
}
const worth=(a:Award)=>a.cash+a.home+a.property+a.company+a.venture
function distribute(g:Game,s:Settlement,to:Part[],cash:number,protectedHeirs:Actor[]){
  const e=g.estate
  if(s.reserved)for(const r of split(s.reserved,protectedHeirs.map(one))){
    const a=award(s,r.owner)
    a.cash+=r.units
    a.protected=r.units
  }
  for(const r of split(cash-s.reserved,to)){
    const row=award(s,r.owner)
    row.cash+=r.units
    if(s.dispute&&r.owner!==unclaimed)row.held=Math.floor(r.units/2)
  }
  for(const row of s.awards){
    const received=row.cash-row.held
    if(received){
      change(g,row.owner,received)
      payment(g,registry,row.owner,received,'遺產現金分配',[s.source])
    }
    if(row.held)e.trust[row.owner]=(e.trust[row.owner]??0)+row.held
    write(g,'繼承份額',label(g,row.owner)+'取得 '+money(worth(row))+'，其中現金 '+money(row.cash)+
      (row.held?'，待協商款 '+money(row.held):'')+'。',[registry,row.owner],{show:true,links:[s.source]})
  }
  // 清冊、立即實付和提存三者各自平衡。非現金權益只在清冊出現。
  const held=sum(s.awards.map(r=>r.held)),sent=sum(s.awards.map(r=>r.cash-r.held))
  if(sent+held!==cash||sum(s.awards.map(worth))!==s.net||s.net+s.fees+s.paid!==s.gross)throw denied()
  e.successions[root(g)]=s.awards.length?s.awards.map(r=>({owner:r.owner,units:worth(r)})):to
}

// 只由主角的有效死亡登記開啟一次。已追繳、退回或售出的款項及物件依當日帳面處理。
export function settleEstate(g:Game){
  const e=g.estate,p=me(g),death=p.death
  if(e.settlement)return e.settlement
  if(!death||death.at!==g.w.t||g.book.facts[death.source]?.kind!=='死亡'||g.book.facts[death.source].subject!==p.id)
    throw denied()
  sync(g)
  const t=death.at,day=g.book.facts[death.source].day??firstDay(t)
  e.at=t
  const sheet=inventory(g),will=e.will.at(-1),named=will?.owner&&kin(g,will.owner)
  const valid=!!named&&beneficiary(named,t)&&day>=legal1985
  const fallback=heirs(g,root(g),t),to=valid?[one(named.id)]:fallback
  const method=valid?'依有效自書遺囑':day<legal1985?'依家庭協議試算':will?.owner?'指定人已不符條件，回歸法定繼承':'法定繼承'
  const source=write(g,'遺產清冊',dayLabel(day)+' 開始繼承。'+basis(day)+'。'+method+'。本人持分及可清理財產共 '+money(sheet.gross)+'。',
    [root(g),registry],{show:true,day,links:[death.source,...(will?[will.source]:[]),...(e.agreed?[e.agreed]:[])]})
  const due=sum(sheet.charges.map(q=>q.due))
  // 必要份額按本局可證的年齡與生活來源估算，並無法定固定比例。違法所得優先排除。
  const protectedHeirs=fallback.map(r=>relation(g,r.owner)).filter((x):x is Branch=>
    !!x&&age(x.birth,t)<18&&cash(g,x)<rates(t)[1]*6).map(b=>b.id)
  const necessary=protectedHeirs.length*rates(t)[1]*6
  const realized=realize(g,sheet,source,due+(valid||day>=legal2021?necessary:0))
  const recover=sum(sheet.charges.filter(q=>q.kind==='追繳').map(q=>q.due))
  const protect=day>=legal2021?Math.max(0,Math.min(necessary,realized.available-recover)):0
  const paid=clear(g,sheet.charges,realized.available-protect,source)
  const reserved=valid||day>=legal2021?Math.min(necessary,realized.available-paid):0
  const s:Settlement={at:t,source,death:death.source,basis:basis(day),method,will:valid?will!.source:undefined,
    personal:sheet.personal,common:sheet.cash,deposit:sheet.deposit,spouse:sheet.other,housing:sheet.housing,
    property:sheet.property,company:sheet.company,venture:sheet.ventures.equity,limitedDebt:sheet.ventures.limitedDebt,
    gross:sheet.gross,charges:sheet.charges,fees:realized.fees,paid,shortfall:due-paid,
    priorRecovery:sheet.priorRecovery,net:amount(sheet.gross-paid-realized.fees),awards:[],reserved}
  e.settlement=s
  const disagree=valid&&!e.agreed&&fallback.some(r=>r.owner!==named.id&&
    (kin(g,r.owner)?.trust??60)<55)
  const property=sheet.lots.some(x=>x.kind==='property'&&g.holdings.items[x.n].dispute)
  if(disagree||property){
    const reason=property?'原婚姻仍有未分割的實物。共同權利人原持分不動。':'部分繼承人對遺囑分配提出異議。'
    const id=write(g,'分割爭議',reason+'先保留必要生活費，爭議款由管理人提存。',[registry],{links:[source],show:true})
    s.dispute={source:id,reason,due:t+24}
  }
  // 先轉錄原有第三人持分，之後的繼承增額只在 apportion 計一次。
  for(const x of g.holdings.items){
    if(x.closed!==undefined)continue
    const shares=x.titles.at(-1)?.shares??[]
    for(const r of shares){
      const p=relation(g,r.owner)
      if(p&&p.id!==root(g))p.investment+=Math.floor(x.value*r.percent/100)
    }
  }
  for(const lot of sheet.lots)apportion(g,s,lot,to)
  creditAsset(g,s,'home',realized.housing,to)
  creditAsset(g,s,'venture',realized.venture,to)
  distribute(g,s,to,realized.available-paid,protectedHeirs)
  businessSuccessor(g,to,t)
  freezeAccounts(g,s)
  continueFirms(g)
  write(g,'遺產結算','本次清償 '+money(paid)+'，變現費用 '+money(s.fees)+'，可繼承 '+money(s.net)+'。'+
    (s.shortfall?'未清 '+money(s.shortfall)+'，以所得遺產為限，不轉扣家屬帳。':'未留本人未清債務。'),
    [registry],{show:true,links:[source]})
  return s
}

// 家譜保留分戶前的親子關係。後續婚配、出生和個人工作由家族史另記，不授予本局官職或公務權限。
function relatedName(g:Game,id:Actor,birth:number,familyName:string){
  const used=new Set([me(g).name,...names.reserve,...all(g).map(x=>x.name)])
  for(let n=0;n<100;n++){
    const a=names.younger[draw(g,id,birth,1810+n*2,names.younger.length)]
    const b=names.first[draw(g,id,birth,1811+n*2,names.first.length)]
    const name=familyName+a+b
    if(!used.has(name))return name
  }
  throw denied()
}
function addPerson(g:Game,birth:number,role:string,gen:number,parents:Actor[],surname:string):Branch{
  const id=relative(me(g).id,'家譜-'+(++g.estate.members))
  return g.estate.people[id]={id,birth,role,gen,parents,name:relatedName(g,id,birth,surname),
    bornHere:true,job:parents.length?'學齡前':'受僱工作',cash:0,debt:0,home:0,investment:0,capital:0,accounts:[]}
}
// 只從確曾交往的虛構幹部家中媒合，按對方已有子女的出生半月核對成年與重婚。
// 兩家同意與本人後來是否走親分列。結親不給官職，也不把親家納為利益集團成員。
function matchFamily(g:Game,b:Branch,at:number){
  if(g.estate.settlement||!kin(g,b.id)||draw(g,b.id,at,1761)>=55)return
  const options=g.circle.flatMap(r=>{
    const q=g.w.people[r.id]
    if(!q||!r.times||r.last>at||at-r.last>144||r.respect<44||q.death||
      q.id===g.w.spouse||conflicts(g.w,q.id,me(g).id))return []
    const birth=g.families[q.id]?.children.find(y=>Math.abs(y-b.birth)<=6*24&&age(y,at)>=22&&
      !all(g).some(a=>a.affinity?.parent===q.id&&a.affinity.childBirth===y))
    if(birth===undefined||roll(g.w.seed,q.id,at,1762,100)>=55+r.respect/3)return []
    return [{q,birth}]
  })
  return options.length?options[draw(g,b.id,at,1763,options.length)]:undefined
}
function familyStep(g:Game,b:Branch,at:number){
  const years=age(b.birth,at)
  if(!['子女','手足','孫輩','曾孫輩','甥姪','晚輩'].includes(b.role)||years<23||years>50)return
  if(!b.spouse||!estateLiving(g,b.spouse,at)){
    if(draw(g,b.id,at,1731)>=(years<26?17:years<35?27:8))return
    const match=matchFamily(g,b,at)
    const birth=match?.birth??at-Math.max(22,years+draw(g,b.id,at,1732,7)-3)*24
    const spouse=addPerson(g,birth,'姻親',b.gen,[],match?.q.name[0]??['張','林','陳','周','王','劉','江','何'][draw(g,b.id,at,1733,8)])
    b.spouse=spouse.id
    spouse.spouse=b.id
    b.houseAt=spouse.houseAt=at
    const text=b.name+'與'+spouse.name+'成家，婚前財產及原有債務分開。'+
      (match?'雙方自願結親，'+match.q.name+'成為姻親。相關公務另核迴避。':'')
    const source=write(g,'婚姻',text,[b.id,spouse.id],{show:true})
    if(!g.estate.settlement){
      const k=kin(g,b.id)
      k?.letters.push(source)
      if(k&&match){
        k.marriage={source,at,parent:match.q.id,spouse:spouse.id}
        spouse.affinity={source,parent:match.q.id,childBirth:birth}
        inform(g,source,officer(match.q.id),'告知',text,spouse.id)
      }
    }
    return
  }
  const spouse=relation(g,b.spouse)
  if(!spouse||years>44||age(spouse.birth,at)>44||b.houseAt===at)return
  const children=all(g).filter(x=>x.parents.includes(b.id))
  if(children.length>=2||children.some(x=>at-x.birth<48)||draw(g,b.id,at,1734)>=(children.length?11:33))return
  const role=b.role==='子女'?'孫輩':b.role==='孫輩'?'曾孫輩':b.role==='手足'?'甥姪':'晚輩'
  const child=addPerson(g,at,role,b.gen+1,[b.id,spouse.id],b.name[0])
  if(spouse.affinity)child.guidance=spouse.affinity.source
  write(g,'出生',b.name+'與'+spouse.name+'的孩子'+child.name+'出生。',[b.id,spouse.id,child.id],{show:true})
}
function career(g:Game,b:Branch,at:number){
  const years=age(b.birth,at)
  if(!b.bornHere&&!['子女','手足'].includes(b.role))return
  const k=kin(g,b.id)
  const selfRun=!k||!g.enterprise.firms.some(c=>c.manager===k.id)
  let job=b.job
  if(years>=60){
    if(b.retired!==undefined)return
    b.retired=at
    if(b.capital){change(g,b.id,b.capital);b.capital=0}
    job='退休'
  }else if(years<6)return
  else if(years<22)job='在學'
  else if(b.careerAt===undefined){
    b.careerAt=at
    const n=draw(g,b.id,at,1735)
    const trained=k?.study==='準備招考'||!!b.guidance&&draw(g,b.id,at,1764)<50
    if(b.guidance&&trained)write(g,'家學',b.name+'參考兩家長輩留下的工作經驗，自行報考。未取得長輩的職權。',
      [b.id],{show:true,links:[b.guidance]})
    if(n<(trained?45:k?.study==='學徒訓練'?12:30)&&selfRun){b.rank=0;job='基層機關辦事員'}
    else if(k?.study==='學徒訓練')job='工廠技術員'
    else if(b.job==='在學'||b.job==='學齡前')job='受僱工作'
  }else if(b.rank!==undefined){
    const years=(at-b.careerAt)/24
    if(years>=4&&b.rank<4&&draw(g,b.id,at,1736)<18-b.rank*3){
      b.rank++
      b.careerAt=at
      job=['基層機關辦事員','機關業務骨幹','機關中層副職','機關中層主管','地方部門副職'][b.rank]
    }
  }else if(!b.capital&&selfRun&&years<52&&cash(g,b)>=4*rates(at)[0]&&draw(g,b.id,at,1737)<10){
    const capital=2*rates(at)[0]
    change(g,b.id,-capital)
    b.capital=capital
    job=year(at)<1987?'家庭副業':'自營商戶'
    payment(g,b.id,unit('家業周轉'),capital,'個人經營本金',[])
  }
  if(job===b.job)return
  b.job=job
  const show=!!g.estate.settlement||!k||canShare(g,k)
  const text=b.name+(job==='退休'?'離開工作崗位。':'轉任'+job+'。')
  const source=write(g,'親屬工作',text,[b.id],{show})
  if(k&&!g.estate.settlement){
    k.job=job
    if(show){k.knownJob=job;k.jobAt=at;k.letters.push(source)}
  }
}
function annual(g:Game,b:Branch,at:number){
  const years=age(b.birth,at)
  if(years<22)return
  const [base,livingCost]=rates(at)
  // 生前原親屬的月薪和生活費已由 kinTick 處理。這裡只結算尚無月帳的接續人員及自營損益。
  const original=b.cash===undefined
  const wages=original?0:Math.round(12*base*(years>=60?55:75+(b.rank??0)*16+draw(g,b.id,at,1738,43))/100)
  const costs=original?0:Math.round(12*livingCost*(88+draw(g,b.id,at,1739,30))/100)
  const profit=b.capital?Math.round(b.capital*(draw(g,b.id,at,1740,96)-38)/100):0
  const incident=!original&&draw(g,b.id,at,1741)<(years>=60?14:5)?base*6:0
  const income=wages+Math.max(0,profit),out=costs+incident+Math.max(0,-profit)
  const before=Math.max(0,cash(g,b)),available=before+income-out
  const borrowed=Math.max(0,-available),repaid=Math.min(b.debt,Math.max(0,available-2*base),3*base)
  b.debt+=borrowed-repaid
  const delta=income-out+borrowed-repaid
  if(delta)change(g,b.id,delta)
  if(income||out||repaid)b.accounts.push({at,earn:income,cost:out,borrowed,repaid,balance:cash(g,b)})
  if(borrowed||repaid||profit){
    const visible=!!g.estate.settlement&&b.gen>0
    const text=b.name+(profit>0?'自營獲利。':profit<0?'自營虧損。':'')+
      (borrowed?'為自己的支出借款，責任留在該名家屬帳上。':repaid?'從家屬帳結餘償還借款。':'')
    write(g,'親屬收支',text,[b.id],{show:visible})
  }
}
function closeRelativeProperty(g:Game,b:Branch){
  if(g.estate.settlement)return
  for(const item of g.holdings.items){
    const prior=item.titles.at(-1)
    if(item.closed!==undefined||prior?.shares.length!==1||prior.shares[0].owner!==b.id)continue
    const cents=item.value-Math.round(item.value*market.items[item.product].fee/100)
    const id=payment(g,unit('市場'),b.id,cents,'親屬遺產變現',item.events.slice(-1))
    if(!id)continue
    change(g,b.id,cents)
    item.closed=g.w.t
    item.titles.push({id,at:g.w.t,shares:[]})
    item.events.push(id)
  }
  for(const c of g.enterprise.firms)if(c.manager===b.id||c.shares.some(r=>r.owner===b.id)){
    c.paused=g.w.t
    delete c.offer
    write(g,'企業待分割',c.name+'有經營人或出資人身故，暫停分派，保留持分待接班。',[b.id,c.id],
      {links:c.statements.slice(-1).map(r=>r.id),show:c.shares.some(r=>r.owner===root(g)||r.owner===family(me(g).id))})
  }
}
function relativeDeath(g:Game,b:Branch,at:number){
  const e=g.estate
  if(e.successions[b.id])return
  b.deceased=at
  const k=kin(g,b.id)
  if(k&&!e.settlement){
    k.dead=at
    if(k.role==='父親'||k.role==='母親')syncElders(g)
  }
  const death=write(g,'親屬死亡',b.name+'去世，按本人權屬清理遺產。',[b.id,registry],{show:true})
  closeRelativeProperty(g,b)
  const moneyLeft=Math.max(0,cash(g,b))
  let balance=moneyLeft+b.capital
  if(moneyLeft)change(g,b.id,-moneyLeft)
  b.capital=0
  if(balance<b.debt){
    const sell=Math.min(b.home+b.investment,b.debt-balance)
    const financial=Math.min(sell,b.investment)
    b.investment-=financial
    b.home-=sell-financial
    balance+=sell
  }
  const paid=Math.min(balance,b.debt)
  balance-=paid
  b.debt-=paid
  const owners=e.successions[b.id]=heirs(g,b.id,at)
  if(!e.settlement&&owners.some(r=>r.owner===root(g))){
    for(const c of g.enterprise.firms)if(c.shares.some(r=>r.owner===b.id)){
      write(g,'待分收益權',b.name+'留下的「'+c.name+'」收益權已登記本人應分部分，現時尚未變現。',[root(g),registry,c.id],
        {links:[death,...c.statements.slice(-1).map(r=>r.id)],show:true})
    }
  }
  for(const row of split(balance,owners)){
    change(g,row.owner,row.units)
    const visible=row.owner===root(g)
    const id=payment(g,b.id,row.owner,row.units,'親屬遺產承接',[death])
    if(visible&&id)e.records.push({at,text:'繼承'+b.name+'的合法財產 '+money(row.units)+'。',source:id})
  }
  for(const kind of ['home','investment'] as const){
    for(const part of split(b[kind],owners)){
      const next=relation(g,part.owner)
      if(next)next[kind]+=part.units
      else if(part.owner===root(g)&&!me(g).death)change(g,part.owner,part.units)
      else e.trust[part.owner]=(e.trust[part.owner]??0)+part.units
    }
    b[kind]=0
  }
  if(b.debt)write(g,'親屬清償',b.name+'的遺產不足清償，未轉扣其他家人的帳戶。',[b.id,registry],{links:[death],show:true})
  for(const c of e.companies){
    if(c.shares.some(q=>q.owner===b.id))c.shares=combine(c.shares.flatMap(x=>x.owner===b.id?split(x.units,owners):[x]))
    manager(g,c)
  }
}
// 民事登記完成當期就在本人家計關閉舊分工。空缺、退休、在押或調任均不構成死亡。
// 幹部須有本人的死亡原件。一般配偶沿用親屬年度人口演進，另立親屬登記，不假借幹部身分。
export function settlePartnerDeath(g:Game,id:number){
  const {w}=g,t=w.t,death=w.people[id]?.death
  if(w.player===null||id===w.player||g.estate.settlement||death?.at!==t)return false
  // 同一期可能先登記本人死亡，再收到配偶的死亡證明。清冊未結前仍須析產，兩人都不能再領取繼承款。
  const own=me(g).death
  if(own&&own.at!==t)return false
  const original=g.book.facts[death.source]
  if(original?.kind!=='死亡'||original.subject!==id||original.at!==t)return false
  return closePartner(g,officer(id),original,id)
}
function closePartner(g:Game,who:Actor,original:Fact,id?:number){
  const {w,estate:e}=g,t=w.t
  const f=home(g),a=f.arrangement!,now=current(g)===who
  const ex=now?undefined:a.previous.find(x=>partnerId(f.id,x.partner)===who)
  if(!now&&!ex||e.successions[who])return false
  const other=id===undefined?undefined:g.families[id]
  const profile=other??ex
  // 先記下子女與婚姻關係，析產後才解除兩邊的配偶指向。
  syncKin(g)
  sync(g)
  const k=kin(g,who)!,b=relation(g,who)!
  b.deceased=k.dead=t
  const text=(now?'配偶':'前配偶')+k.name+'去世。'+(now?'結束配偶分工與共同收支。':
    '停止扶養費往來。'+(ex!.guardian==='對方'&&ex!.children.length?'原隨對方生活的子女轉回本戶。':''))
  const notice=write(g,'親屬死亡',text,[root(g),who,registry],{links:[original.id],show:true})
  k.letters.push(notice)
  f.changes.push([t,text])
  delete k.agreement
  delete k.houseTrust
  k.ties.at(-1)!.until=t
  k.knownJob=k.job='已故'
  k.jobAt=t

  // 原始共同帳沿用本人身故時的分帳精度。已離婚者不再分現有家庭財產。
  const half=(n:number)=>now?Math.floor(n/2):0
  const title=g.book.facts[g.holdings.housing.at(-1)??'']
  const separate=now&&(f.dwelling?.at??title?.at??Infinity)<f.spouse!.from
  const common=half(f.cash),debt=half(f.debt-(separate?f.dwelling?.principal??0:0)),arrears=half(f.unpaid??0)
  const dwelling=separate?0:half(f.assets)
  if(!other&&ex&&ex.balance<0){ex.unpaid-=ex.balance;ex.balance=0}
  const cash=kinCash(g,k),housing=(profile?.assets??0)+dwelling
  const charges:Debt[]=[]
  for(const c of Object.values(g.cases.treasury.charges)){
    if(!c.active||c.kind!=='追繳'||c.person!==id)continue
    const payment=g.book.facts[c.original]?.payment
    if(!payment)continue
    const due=Math.min(c.charged,payment.cents)-c.taken
    if(due>0)charges.push({kind:'追繳',source:c.id,due,paid:0})
  }
  const unpaid=(profile?.unpaid??0)+arrears,loans=(profile?.debt??0)+debt
  if(unpaid)charges.push({kind:'未付帳款',due:unpaid,paid:0})
  if(loans)charges.push({kind:'家庭借款',due:loans,paid:0})
  const due=sum(charges.map(c=>c.due))
  // 若離婚後另組家庭，新的配偶或子女未列入本戶家譜，不能代為分割原戶。
  const pending=!!ex&&!!other&&(!!other.spouse||other.children.some(child=>!ex.children.includes(child)))
  const owners=e.successions[who]=pending?[one(unclaimed)]:heirs(g,who,t)
  const source=write(g,'親屬遺產清冊',pending?k.name+'於分戶後另組家庭，原戶財產保留待核。':
    k.name+'的遺產依'+basis(original.day??firstDay(t))+'核對。現金 '+money(cash)+'，共同存款應分 '+money(common)+
    '，住房權益 '+money(housing)+'，應清償 '+money(due)+'。另登的持分依原件處理。',
    [who,registry],{links:[notice,original.id],show:now})
  if(!pending){
    if(now){
      if(arrears)f.unpaid!-=arrears
      post(f,t,0,common,0,0,0,-debt)
      if(dwelling)splitDwelling(f,50)
      f.assets-=dwelling
      payment(g,family(f.id),registry,common,'共同帳析產',[source])
    }
    // 清算僅動死者的個人帳和已析出份額，遺產不足時停止，不新借款。
    closeRelativeProperty(g,b)
    const personal=kinCash(g,k)
    if(other){
      delete other.dwelling
      other.assets=0
      other.unpaid=0
      post(other,t,0,personal,0,0,0,-other.debt)
    }else if(ex)ex.balance=ex.unpaid=ex.debt=ex.assets=0
    else f.spouse!.reserve=0
    k.cash=0
    payment(g,who,registry,personal,'親屬遺產入帳',[source])
    const available=personal+common,sold=Math.min(housing,Math.max(0,due-available))
    payment(g,unit('市場'),registry,sold,'親屬住房權益變現',[source])
    const paid=clear(g,charges,available+sold,source)
    b.debt=due-paid
    for(const part of split(available+sold-paid,owners)){
      change(g,part.owner,part.units)
      payment(g,registry,part.owner,part.units,'親屬遺產承接',[source])
    }
    for(const part of split(housing-sold,owners)){
      const next=relation(g,part.owner)
      if(part.owner===root(g))f.assets+=part.units
      else if(next)next.home+=part.units
      else e.trust[part.owner]=(e.trust[part.owner]??0)+part.units
    }
    write(g,'親屬遺產結算',k.name+'的遺產清償 '+money(paid)+'，餘下現金及住房權益 '+money(available+housing-paid)+
      '，依本局可核實的繼承人分配。'+(b.debt?'不足 '+money(b.debt)+'，不轉扣家屬帳。':''),
      [who,registry],{links:[source],show:now})
  }
  // 共有實物只接續死者的持分，不能由存活一方代賣全件，亦不能再向死者付折價款。
  for(const item of g.holdings.items){
    const shares=item.titles.at(-1)?.shares
    if(item.closed!==undefined||!shares?.some(x=>x.owner===who))continue
    const next=combine(shares.flatMap(x=>x.owner===who?split(x.percent,owners):[{owner:x.owner,units:x.percent}]))
      .map(x=>({owner:x.owner,percent:x.units}))
    const ref=write(g,'親屬產權接續',item.product+'只接續身故者持分，保留其他權利人的比例。',
      [registry,...next.map(x=>x.owner)],{links:[source,...item.events.slice(-1)],show:next.some(x=>x.owner===root(g))})
    item.events.push(ref)
    item.titles.push({id:ref,at:t,shares:next})
    item.account=next[0].owner
    item.inherited=next.length>1
    delete item.dispute
    delete item.upkeep
    g.agenda=g.agenda.filter(d=>d.kind!=='財產'||!d.options.some(o=>o.id==='asset-保留-'+item.id))
  }
  if(ex){
    ex.deceased=t
    if(ex.guardian==='對方')f.children.push(...ex.children)
  }else{
    a.widowed=t
    f.spouse=null
    f.apart=0
    f.home=town(g)
    f.nextMarriage=f.childDue=-1
    if(other){other.spouse=null;delete other.contributions}
    delete w.spouse
    delete w.reunion
    if(id!==undefined&&w.resignation?.person===id)delete w.resignation
    a.visits=false
    a.review=-1
    if(a.task!=='陪伴孩子就學'&&a.schoolCompanion===undefined){a.repair=-1;a.careAt=0;delete a.task;delete a.companyHelp}
    delete a.careerTerm
    delete a.awayReview
    k.role=b.role='已故配偶'
    delete b.spouse
    // 保留任命通知及其他家事，不讓同一期較早產生的配偶選項繼續生效。
    g.agenda=g.agenda.filter(d=>{
      if(!['家事','任免','回任','交流'].includes(d.kind))return true
      d.options=d.options.filter(o=>o.id!=='care-pair')
      const couple=d.options.some(o=>/^(course-|distance-|job-|share-|divorce-|resign-|reunion-|house-repair$|apart$|move$|semester$)/.test(o.id))
      if(!couple)return d.options.length>0
      if(d.kind==='家事')return false
      d.options=[{id:'ack',title:'知悉',detail:'任職通知仍然有效，原夫妻安排已結束。'}]
      return true
    })
  }
  delete e.agreed
  e.version++
  syncKin(g)
  return true
}

function familyYear(g:Game,at:number){
  for(const b of all(g)){
    if(!living(b,at))continue
    const partner=!g.estate.settlement&&['配偶','前配偶'].includes(b.role)
    if(partner&&b.id.startsWith('officer:'))continue
    const years=age(b.birth,at)
    if(years>=65&&draw(g,b.id,at,1742)<Math.min(100,1+Math.floor((years-65)**2/18))){
      if(partner){
        const source=write(g,'親屬死亡登記',b.name+'病故，按登記時點核對婚姻、扶養與本人帳戶。',[b.id,registry])
        closePartner(g,b.id,g.book.facts[source])
      }else relativeDeath(g,b,at)
      continue
    }
    if(partner)continue
    career(g,b,at)
    familyStep(g,b,at)
    annual(g,b,at)
  }
}
export function estateTick(g:Game){
  const e=g.estate,t=g.w.t
  if(e.settlement||me(g).death||t<=(e.through??-Infinity))return
  sync(g)
  if(t%24===23)familyYear(g,t)
  const parents=g.kin.people.flatMap(k=>k.marriage&&(k.dead??Infinity)>t&&estateLiving(g,k.marriage.spouse,t)?[k.marriage.parent]:[])
  if(parents.length)g.w.inLaws=[...new Set(parents)]
  else delete g.w.inLaws
  e.through=t
}

function resolve(g:Game,s:Settlement,at:number){
  const e=g.estate,d=s.dispute
  if(!d||d.resolved||d.due>at)return
  const id=write(g,'分割調解','家屬核對遺囑、原產權及清償清單，調解後依原持分領回提存款。',[registry],
    {links:[d.source],show:true})
  for(const row of s.awards)if(row.held){
    e.trust[row.owner]=amount((e.trust[row.owner]??0)-row.held)
    for(const part of split(row.held,estateSuccessors(g,row.owner))){
      change(g,part.owner,part.units)
      payment(g,registry,part.owner,part.units,'領回提存款',[id])
    }
  }
  d.resolved=id
}
function familyBusiness(g:Game,at:number){
  for(const c of g.estate.companies){
    manager(g,c)
    if(!estateLiving(g,c.manager,at)||!c.cash||!c.shares.length)continue
    const working=Math.min(c.cash,12*rates(at)[0])
    const gain=Math.round(working*(draw(g,c.id,at,1743,84)-34)/100)
    const dividend=Math.floor(Math.max(0,gain)/2)
    c.cash=amount(c.cash+gain-dividend)
    const message=c.name+(gain>=0?'年度有盈餘。':'年度虧損。')+(dividend?'按實際持份分紅。':'本期沒有分紅。')
    c.last=write(g,'家業年報',message,[c.id,c.manager],{links:[c.last],show:true})
    for(const part of split(dividend,c.shares)){
      change(g,part.owner,part.units)
      payment(g,c.id,part.owner,part.units,'家業分紅',[c.last])
    }
  }
}
// 第一個周年，家屬帳尚未開始收支。只按實際繼承現金比例收取新核定的追繳款。
// 延後核定、已變現或已分散的物權另留核對單，不逕扣配偶份額或親屬自己的錢。
function receiveReview(g:Game,s:Settlement,at:number,r:NonNullable<AfterReview['result']>){
  const e=g.estate
  const source=write(g,r.pending?'身後待核':'身後核結',r.text,[registry],{links:r.refs,show:true})
  const due=sum(r.claims.map(x=>x.amount))
  if(!due)return
  const prior=sum((e.recoveries??[]).map(x=>x.taken))
  const inherited=sum(s.awards.map(x=>x.cash))
  const taken=at===s.at+24?Math.min(due,Math.max(0,inherited-prior-s.reserved)):0
  const recovered=e.recoveries??=[]
  if(taken){
    const weights=s.awards.map(a=>({owner:a.owner,units:a.cash-(a.protected??0)})).filter(x=>x.units>0)
    // 累計重分會有整分進退，依每筆已付後的實餘再分，絕不超收。
    for(const x of recovered){
      if(!x.taken)continue
      for(const row of split(x.taken,weights))weights.find(s=>s.owner===row.owner)!.units-=row.units
    }
    for(const part of split(taken,weights.filter(x=>x.units))){
      change(g,part.owner,-part.units)
      payment(g,part.owner,unit('財政專戶'),part.units,'繼承款追繳',[source])
    }
  }
  const receipt=write(g,'遺產續核','新增核定追繳 '+money(due)+'。由已分配的遺產現金繳回 '+money(taken)+'。'+
    (due>taken?'餘額另核，不逕扣家屬帳。':'原家屬財產不動。'),[registry],{links:[source],show:true})
  recovered.push({at,due,taken,source:receipt})
}
export function estateAfter(g:Game,years:number){
  const e=g.estate,s=e.settlement
  if(!s||!me(g).death||s.at!==g.w.t||e.at===undefined||!Number.isSafeInteger(years)||years<0||years>30)throw denied()
  const end=s.at+years*24
  if(end<e.at)throw denied()
  if(end===e.at)return
  const reviews=e.reviews?.every(r=>['結案','合併','暫存'].includes(r.stage))?e.reviews:followFiles(g,end)
  if(reviews.length)e.reviews=reviews
  while(e.at<end){
    e.at+=24
    resolve(g,s,e.at)
    for(const r of reviews)if(r.result&&e.at-24<r.result.at&&r.result.at<=e.at)receiveReview(g,s,e.at,r.result)
    familyYear(g,e.at)
    familyBusiness(g,e.at)
    businessAfter(g,e.at)
  }
}
export function estateView(g:Game){
  const e=g.estate,s=e.settlement,will=e.will.at(-1),t=estateTime(g)
  const records=e.records.map(x=>({...x}))
  const detail:string[]=[]
  if(!s){
    const inventoryNow=inventory(g,true)
    detail.push('本人帳 '+money(inventoryNow.personal)+'，有效定存 '+money(inventoryNow.deposit)+'。',
      '按已知持分與最近收到的報告估算，分出他人權益後，本人財產 '+money(inventoryNow.gross)+'，未清款 '+money(sum(inventoryNow.charges.map(x=>x.due)))+'。',
      '共同帳與家庭日常負債依劇本分帳約定各半，另登產權按原持分。親屬私帳及已售物件不列入。')
    if(will?.owner)detail.push('最近一次自書日期 '+dayLabel(firstDay(will.at))+'。'+(e.agreed?'已與家人協商。':'保留本人原件。'))
    detail.push(basis(firstDay(t))+'。')
    const expired=will?.owner&&!g.kin.people.some(k=>k.id===will.owner&&beneficiary(k,t))
    const summary=expired?'原指定人目前不符遺囑所訂親屬條件，可另立或撤回遺囑。':
      will?.owner?'現行遺囑指定'+label(g,will.owner)+'，先清理權屬及必要份額。':
      firstDay(t)<legal1985?'可和家人商議分割。此時期的個案規則仍待核對。':'目前未立遺囑，繼承人依身故時的親屬關係核對。'
    return {summary,detail,records,options:options(g)}
  }
  detail.push(s.basis+'。'+s.method+'。',
    '已分出配偶的共同存款 '+money(s.spouse.cash)+'、自住房權益 '+money(s.spouse.housing)+'、共同負債及未付款 '+money(s.spouse.debt+s.spouse.unpaid)+'。',
    '本人帳與定存 '+money(s.personal+s.deposit)+'，本人應分的共同存款 '+money(s.common)+'、住房權益 '+money(s.housing)+'、其他產權 '+money(s.property)+'。企業持份淨值 '+money(s.company+s.venture)+'。',
    '已執行追繳 '+money(s.priorRecovery)+'，不再扣取。變現費用 '+money(s.fees)+'。')
  for(const q of s.charges)detail.push(q.kind+'應付 '+money(q.due)+'，實付 '+money(q.paid)+'。')
  if(s.limitedDebt)detail.push('企業有限責任債務 '+money(s.limitedDebt)+' 已於公司淨值反映，不另外向家庭收取。')
  if(s.reserved)detail.push('必要生活份額 '+money(s.reserved)+'，以缺少生活來源的未成年繼承人六個月生活費試算。')
  if(e.recoveries?.length)detail.push('原清冊以繼承當日為準。身後已從繼承款另繳回 '+money(sum(e.recoveries.map(a=>a.taken)))+
    '，待核 '+money(sum(e.recoveries.map(a=>a.due-a.taken)))+'。')
  if(s.shortfall)detail.push('遺產不足 '+money(s.shortfall)+'，未向其他家人收取。')
  if(s.dispute)detail.push(s.dispute.reason+(s.dispute.resolved?'已核對分割並領回提存款。':'管理人提存爭議款，等待調解。'))
  for(const row of s.awards)detail.push(label(g,row.owner)+'的原始份額 '+money(worth(row))+
    '，含現金 '+money(row.cash)+'、房產及實物 '+money(row.home+row.property)+'、企業權益 '+money(row.company+row.venture)+'。')
  detail.push('家族續記到 '+dayLabel(firstDay(t))+'。後代工作、經營與人口變化依劇本推演，不產生在世時的職務授權。')
  return {summary:'遺產清冊 '+money(s.gross)+'，清償和變現後可分配 '+money(s.net)+'。',detail,records,options:[] as Choice[]}
}
