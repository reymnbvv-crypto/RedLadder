import policy from '../../data/scenarios/housing.json' with {type:'json'}
import living from '../../data/scenarios/livelihood.json' with {type:'json'}
import {placeName,province,regionKey,local,provincial} from './officials/regions.ts'
import {age,roll,year,ym} from './time.ts'
import {money,moneyFlow,post,rates,type Member,type Household} from './family.ts'
import type {Option} from './api.ts'

// 自住房及其按揭是共同資產、共同負債的明細。另購的投資房仍走資產清冊。
export type Residence={place:number;kind:'同住父母家'|'單位宿舍'|'普通公房'|'寬敞公房'|'租屋'}
export type Dwelling={
  place:number;kind:string;at:number;price:number;value:number;index:number;valued:number;let:boolean
  principal:number;annual:number;payment:number;left:number;overdue:number
}
const regions=province.map((id,place)=>{
  const key=regionKey(id),pay=living.areas.find(r=>r.keys.includes(key))?.pay??1
  const tier=policy.cities.includes(key)?3:local(place)?0:provincial(place)||policy.developed.includes(key)?2:1
  return {tier,pay:pay*(local(place)?1:1.12)}
})
const prices=new Map<number,{price:number;rent:number}>()
function market(place:number,t:number){
  const {tier,pay}=regions[place],y=year(t),key=y*regions.length+place,cached=prices.get(key)
  if(cached)return cached
  const base=Math.round(rates(t)[0]*pay)
  const i=Math.max(0,policy.markets.findLastIndex(m=>m.from<=y))
  const a=policy.markets[i],b=policy.markets[i+1]??a
  const elapsed=a===b?0:Math.max(0,y-a.from)/(b.from-a.from)
  const lerp=(name:'price'|'rent')=>a[name][tier]+(b[name][tier]-a[name][tier])*elapsed
  // 同地同年同一行情。跨年度平滑調整，房改首年為基準年，其後允許小幅漲跌。
  const cycle=y<=1998?100:95+roll(172,place,y,603,11)
  const row={price:Math.round(base*lerp('price')*cycle/100),rent:Math.round(base*lerp('rent'))}
  prices.set(key,row)
  return row
}
export function quotation(place:number,t:number,id='home'){
  const plan=policy.terms.find(p=>p.id===id)!
  const {price:base}=market(place,t)
  const price=Math.round(base*plan.scale),down=Math.round(price*plan.deposit/100),principal=price-down
  const left=plan.years*12,annual=policy.interest,rate=annual/1200
  const payment=Math.ceil(principal*rate/(1-(1+rate)**-left))
  const house:Dwelling={kind:plan.kind,place,at:t,price,value:price,index:base,valued:t,let:false,
    principal,annual,payment,left,overdue:0}
  return {house,down}
}
const unit=(r?:Residence)=>r?.kind==='普通公房'||r?.kind==='寬敞公房'
function lodging(f:Household,place:number,t:number){
  if(f.dwelling?.place===place&&!f.dwelling.let)return '自住'
  if(f.spouse?.ownPlace===place)return '配偶住房'
  const r=f.residence
  if(r?.place===place&&!(r.kind==='同住父母家'&&(f.arrangement?.parentsLostAt??Infinity)<=t)&&
    !(r.kind==='單位宿舍'&&year(t)>=1998))return r.kind
  return year(t)<1998?'單位宿舍':'租屋'
}
function rent(kind:string,place:number,t:number){
  if(kind==='租屋')return market(place,t).rent
  if(kind==='普通公房'||kind==='寬敞公房')return Math.round(rates(t)[0]*(kind==='普通公房'?.025:.045))
  return 0
}
// 家人所在地只結算一次。若空置的自有住宅就在另一任地，該地無須再租一間。
function mark(d:Dwelling,t:number){
  return year(d.valued)<year(t)?Math.round(d.value*market(d.place,t).price/d.index):d.value
}
function rentProceeds(d:Dwelling,t:number){
  const {price,rent}=market(d.place,t)
  return Math.round(rent*policy.rentYield*mark(d,t)/price)
}
export function shelterBudget(f:Household,t:number,place:number,away:boolean,extra:number){
  const d=f.dwelling,where=away?f.home:place,kind=lodging(f,where,t)
  const housing=away&&f.spouse?.ownPlace!==place&&!(d?.place===place&&!d.let)?extra:0
  const rate=rent(kind,where,t)
  const maintenance=d?Math.round(mark(d,t)*policy.upkeep/1200):0
  const rentIn=d?.let?rentProceeds(d,t):0
  const interest=d?Math.round(d.principal*d.annual/1200):0
  const principal=d?Math.min(d.principal,d.left<=1?d.principal:Math.max(0,d.payment-interest)+d.overdue):0
  return {kind,where,housing,rate,rentIn,maintenance,interest,principal}
}
export function serviceMortgage(f:Household,t:number,due:number,paid:number){
  const d=f.dwelling
  if(!d||!d.principal)return
  d.principal-=paid
  d.overdue=due-paid
  if(d.left)d.left--
  if(!d.principal&&f.arrangement)f.changes.push([t,'自住房貸款已結清。'])
}
// 分戶及死亡時只保留本戶的份額。分出部分在對方原有的資產及債務帳結算。
export function splitDwelling(f:Household,percent:number){
  const d=f.dwelling
  if(!d||!percent)return
  const keep=(n:number)=>n-Math.floor(n*percent/100)
  d.value=keep(d.value)
  d.principal=keep(d.principal)
  d.overdue=keep(d.overdue)
  d.payment=keep(d.payment)
  if(!d.value)delete f.dwelling
}
function buy(f:Household,house:Dwelling,down:number){
  const {price,at,place,principal}=house
  f.dwelling=house
  delete f.residence
  f.assets+=price
  f.major.push({id:[f.id,at,f.major.length].join('-'),at,reason:f.arrangement?'購置自住房':'購置住房',amount:price,
    place,beneficiary:'家庭',source:house.kind+'，共同帳頭期款 '+money(down)+' 與房貸 '+money(principal)})
  post(f,at,0,price,principal,0,price)
}
export function housingMonth(p:Member,f:Household,t:number,player:boolean){
  const d=f.dwelling
  if(f.residence&&f.residence.place!==f.home)delete f.residence
  if(d&&year(d.valued)<year(t)){
    const {price:index}=market(d.place,t),next=mark(d,t)
    f.assets+=next-d.value
    d.value=next;d.index=index;d.valued=t
  }
  if(player||f.arrangement||d||f.assets||year(t)<1998||age(p.birth,t)<30||f.cash<rates(t)[0]*12)return
  const {house,down}=quotation(f.home,t)
  if(f.cash>=down+3*rates(t)[0]&&house.payment<rates(t)[0]*(.35+p.grade*.055))buy(f,house,down)
}
function supply(f:Household,p:Member|undefined,t:number,place:number){
  const service=age(p?.entered??f.since,t)
  const points=service+(p?.grade??0)*2+(f.spouse?2:0)+Math.min(3,f.children.length*2)
  const need=4+roll(473,place,year(t),668,6)
  return {points,need}
}
const restricted=(d:Dwelling,t:number)=>d.kind==='房改住房'&&age(d.at,t)<policy.restrictedYears
const netSale=(d:Dwelling)=>d.value-Math.round(d.value*policy.fee/100)
export function housingOptions(f:Household,t:number,place:number,p?:Member):Option[]{
  const where=f.spouse?f.home:place,y=year(t),current=lodging(f,where,t),d=f.dwelling
  const rows:Option[]=[]
  if(d){
    const block=restricted(d,t)?'房改住房滿五年後開放交易。':undefined
    const gain=netSale(d)-d.principal
    const income=rentProceeds(d,t)
    rows.push({id:d.let?'home-back':'home-let',title:d.let?'收回住房':'出租住房',disabled:block,
      detail:d.let?'停止收租。在房屋所在地居住時改為自住。':'另覓住處，仍需繳納房貸及維護費。',
      next:'本戶月租收入'+(d.let?'歸零。':'約 '+money(income)+'，隨市況調整。')},
      {id:'home-sell',title:'出售住房持分',disabled:block??(f.cash+gain<0?'存款不足以補清房貸。':undefined),
        detail:'按估值 '+money(d.value)+' 扣 '+policy.fee+'% 費用，清償本金 '+money(d.principal)+'。',
        [gain<0?'cost':'income']:moneyFlow('共同帳',f.cash,gain),confirm:'確認出售本戶持分並清償相應貸款？'})
  }
  if(current!=='自住'&&current!=='配偶住房'){
    const add=(id:string,kind:Residence['kind'],detail:string,disabled?:string)=>{
      if(current!==kind)rows.push({id,title:kind==='同住父母家'?'與父母同住':'改住'+kind,detail,cost:'每月 '+money(rent(kind,where,t)),disabled})
    }
    if((f.arrangement?.parentsLostAt??Infinity)>t&&(p?.home??f.origin)===where)
      add('home-parents','同住父母家','節省房租。成家後空間有限，影響和睦恢復。')
    if(y<1998&&p?.seat!==null&&place===where){
      add('home-dorm','單位宿舍','免另付租金。攜眷同住較擁擠。')
      const {points,need}=supply(f,p,t,place)
      for(const more of [false,true]){
        const target=need+(more?8:0)
        add(more?'home-large':'home-unit',more?'寬敞公房':'普通公房',
          '按工齡、職級、配偶和子女計 '+points+' 分，今年本地分房需 '+target+' 分。',points<target?'暫未排到。':undefined)
      }
    }
    add('home-rent','租屋','租金按所在地行情調整，可以改善擁擠。')
  }
  if(!d)for(const plan of policy.terms){
    if(plan.id==='home-reform'?
      y<1992||y>2002||!unit(f.residence)||f.residence?.place!==where||f.reformed:y<1998)continue
    const {house,down}=quotation(where,t,plan.id)
    rows.push({id:plan.id,title:plan.id==='home'?'購置自住房':plan.id==='home-reform'?'房改購買公房':'購置'+plan.kind,
      detail:placeName(where,t)+' · '+plan.kind+'總價 '+money(house.price)+'，首付 '+plan.deposit+'%，年息 '+house.annual+'%。',
      cost:moneyFlow('共同帳',f.cash,-down),next:'房貸 '+money(house.principal)+'，'+plan.years+' 年，每月本息 '+money(house.payment)+'。'+
        (plan.id==='home-reform'?'五年內不得出售或出租。':plan.scale>1?'同住時有助家庭和睦。':'自住期間免租。'),
      confirm:'確定購置'+plan.kind+'並負擔每月本息？',disabled:f.cash<down?'共同帳頭期款不足。':undefined})
  }
  return rows
}
const kinds:Record<string,Residence['kind']>={'home-dorm':'單位宿舍','home-parents':'同住父母家',
  'home-unit':'普通公房','home-large':'寬敞公房','home-rent':'租屋'}
// 呼叫前已依當期地點、職務、存款及授信重新查過可用選項。
export function housingAction(f:Household,t:number,place:number,o:Option){
  const id=o.id,d=f.dwelling,where=f.spouse?f.home:place
  if(kinds[id])f.residence={kind:kinds[id],place:where}
  else if(id==='home-sell'&&d){
    const net=netSale(d),principal=d.principal
    post(f,t,net,principal,0,principal)
    f.assets-=d.value
    delete f.dwelling
    f.changes.push([t,'售屋扣費後 '+money(net)+'，清償房貸 '+money(principal)+'。'])
  }else if(d)d.let=id==='home-let'
  else{
    const {house,down}=quotation(where,t,id)
    buy(f,house,down)
    if(id==='home-reform')f.reformed=true
  }
  if(id==='home'||id==='home-reform'||id==='home-better'||id==='home-grand')
    f.harmony=Math.min(100,f.harmony+(id==='home-grand'?6:id==='home-better'?5:3))
  f.lastSpend=t
  f.changes.push([t,o.title+'。'+(o.next??o.cost??'')])
  return o.title
}
export function housingFacts(f:Household,t:number,s:ReturnType<typeof shelterBudget>){
  const d=f.dwelling
  const rows=[{label:'住房安排',value:placeName(s.where,t)+' · '+s.kind+(s.rate?'，月租 '+money(s.rate):'，免另付租金')}]
  if(d){
    rows.push({label:'自住房權益',value:placeName(d.place,t)+' · '+d.kind+'（'+ym(d.at)+' 購）'+
      (d.let?'已出租':s.kind==='自住'?'自住':'異地持有')+'，本戶估值 '+money(d.value)})
    if(d.principal)rows.push({label:'剩餘房貸',value:money(d.principal)+'（含在共同負債），'+
      '餘 '+d.left+' 期，年息 '+d.annual+'%'+(d.overdue?'，上期本金未足額繳付':'')})
  }
  return rows
}
