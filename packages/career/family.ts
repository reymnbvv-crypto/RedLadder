import data from '../../data/scenarios/livelihood.json' with {type:'json'}
import {age,limit,roll,year,ym} from './time.ts'
import {backgrounds,type Setup,type FamilyView,type Option} from './api.ts'

export type Member={id:number;birth:number;grade:number;entered:number}
export type Expense={at:number;id:string;amount:number;reason:string;source:string;beneficiary:string;place:number}
export type Household={
  id:number;home:number;spouse:null|{id:string;name:string;job:string;from:number;rate:number;reserve:number;resume:number;mobile:boolean}
  children:number[];budget:FamilyView['budget'];harmony:number;cash:number;debt:number;assets:number
  major:Expense[];monthly:number[][];annual:number[][];since:number;last:number;income:number;out:number;pressure:number
  changes:[number,string][];nextMarriage:number;childDue:number;nextCare:number;apart:number;lastSpend:number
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
export const money=(n:number)=>(n<0?'−':'')+(Math.abs(n)/100).toLocaleString('zh-TW',{maximumFractionDigits:2})+' 元'
export function marry(f:Household,seed:number,t:number){
  if(f.spouse)return
  const pick=(c:number,m:number)=>roll(seed,f.id,t,c,m)
  f.spouse={id:'伴-'+f.id,name:data.surname[pick(5,data.surname.length)]+data.given[pick(6,data.given.length)],
    job:data.job[pick(7,data.job.length)],from:t,rate:80+pick(8,41),reserve:rates(t)[0]*2,resume:t,mobile:pick(9,3)!==0}
  f.changes.push([t,'成家，配偶任職為'+f.spouse.job])
  f.childDue=pick(10,10)===0?-1:t+24+pick(11,47)*2
  f.nextMarriage=-1
}
export function household(p:Member,place:number,t:number,seed:number,setup?:Setup):Household{
  const pick=(c:number,max:number)=>roll(seed,p.id,p.birth,c,max)
  const factor=setup?[1,3,4,7,5][backgrounds.indexOf(setup.background)]:1+pick(2,8)+Math.floor((t-p.entered)/60)
  const fund=Math.max(1,factor)*rates(t)[0]
  const f:Household={id:p.id,home:place,spouse:null,children:[],budget:'適中',harmony:68+pick(3,16),
    cash:fund,debt:0,assets:0,major:[],monthly:[],annual:[],since:t,last:t-1,income:0,out:0,pressure:0,
    changes:[],nextMarriage:p.birth+(23+pick(1,9))*24+pick(4,12)*2,
    childDue:-1,nextCare:Math.max(t,p.birth+28*24)+pick(13,60)*2+12,apart:0,lastSpend:t-2}
  if(setup?.married||(!setup&&f.nextMarriage<=t)){
    marry(f,seed,setup?t:f.nextMarriage)
    if(f.childDue!==-1&&f.childDue<=t){f.children.push(f.childDue); f.changes.push([f.childDue,'子女出生']); f.childDue=-1}
  }else if(setup)f.nextMarriage=Math.max(t+24,f.nextMarriage)
  return f
}
export function pressure(f:Household){
  return limit(f.pressure*12+Math.min(32,f.apart*2)+Math.max(0,55-f.harmony)+(f.debt?10:0))
}
export function estimate(p:Member,f:Household,t:number,place:number,mode:'current'|'move'|'apart'='current',grade=p.grade){
  const [base,living,rent]=rates(t)
  const away=f.spouse!==null&&(mode==='apart'||(mode==='current'&&place!==f.home))
  const unit=place>=18?1.12:1
  const pay=Math.round(base*(1+grade*.125+Math.min(35,age(p.entered,t))*.009)*unit)
  const spouse=f.spouse&&f.spouse.resume<=t&&mode!=='move'?Math.round(base*f.spouse.rate/100):0
  const shared=Math.round(spouse*.72)
  const costs=Math.round(living*(f.budget==='節儉'?.83:f.budget==='適中'?1:1.58)*(f.spouse?1.66:1)*unit)
  const tuition=f.children.reduce((v,b)=>v+Math.round(living*(age(b,t)<15?.33:age(b,t)<22?.69:0)),0)
  const care=Math.round(living*(age(p.birth,t)>=33?.23:.1))
  const housing=away?rent:0
  const loan=Math.min(f.debt,Math.round(base*.21))
  const expenses=costs+tuition+care+housing+loan
  return {pay,spouse,shared,costs,tuition,care,housing,loan,expenses,income:pay+shared,delta:pay+shared-expenses}
}
function balance(f:Household){
  if(f.cash<0){f.debt-=f.cash;f.cash=0;f.pressure++}
  else f.pressure=Math.max(0,f.pressure-1)
}
export function payFor(f:Household,t:number,amount:number,reason:string,place:number,beneficiary:string){
  if(amount<0||!Number.isSafeInteger(amount))throw Error('無效的家庭支出')
  const source=amount>f.cash?'家庭存款及借款':'家庭存款'
  const id=[f.id,t,f.major.length].join('-')
  f.major.push({id,amount,reason,at:t,place,source,beneficiary})
  f.cash-=amount;f.out+=amount
  balance(f)
}
export function relocate(f:Household,place:number,t:number){
  if(place===f.home)return
  f.home=place; f.apart=0
  if(f.spouse){
    f.spouse.resume=t+(f.spouse.mobile?6:16)
    payFor(f,t,rates(t)[2]*2,'舉家搬遷',place,'家庭')
    f.changes.push([t,'遷居，配偶預計 '+ym(f.spouse.resume)+' 復工'])
  }
}
// 不因玩家開關人物檔案而變化。明細只影響存放方式，早年無憑據的消費不能變成新證據。
export function settle(p:Member,f:Household,t:number,place:number,seed:number,detail:boolean,player=false){
  if(t<=f.last||t%2===0)return
  if(!player&&f.nextMarriage!==-1&&t>=f.nextMarriage)marry(f,seed,t)
  if(f.childDue!==-1&&t>=f.childDue){
    f.children.push(t);f.changes.push([t,'孩子出生']);f.childDue=-1
  }
  if(!f.spouse)f.home=place
  if(!player&&f.home!==place&&f.spouse?.mobile&&f.apart>=8)relocate(f,place,t)
  if(t>=f.nextCare&&!player){
    const fee=rates(t)[1]*(2+roll(seed,f.id,t,14,4))
    payFor(f,t,fee,'家人住院',place,'父母')
    f.nextCare=t+96+2*roll(seed,f.id,t,15,50)
  }
  if(!player&&!f.assets&&year(t)>=1998&&f.cash>=rates(t)[0]*30&&age(p.birth,t)>=30){
    const price=rates(t)[0]*38
    payFor(f,t,price,'購置住房',place,'家庭')
    f.assets=price
  }
  const m=estimate(p,f,t,place)
  f.income+=m.income; f.out+=m.expenses; f.cash+=m.delta; f.debt-=m.loan
  if(f.spouse)f.spouse.reserve+=m.spouse-m.shared
  f.apart=m.housing?f.apart+1:0
  balance(f)
  const stress=(f.pressure>1?3:0)+(f.apart>3&&f.apart%2===0?1:0)
  f.harmony=limit(f.harmony-stress+(!stress&&t%12===11&&f.harmony<78?1:0))
  if(detail)f.monthly.push([t,m.income,m.expenses,f.cash,f.debt])
  if(t%24===23){
    f.annual.push([t,f.income,f.out,f.cash,f.debt])
    f.income=f.out=0
  }
  f.last=t
}
export const affordable=(f:Household,amount:number)=>f.cash<amount?'可動用存款不足':undefined
export function expenses(f:Household,t:number,place?:number):Option[]{
  const [base,living]=rates(t)
  if(Math.floor(t/2)===Math.floor(f.lastSpend/2))return []
  const list=[{id:'parents',title:'給父母添家用',detail:money(living)+' · 本月多寄一筆生活費。',disabled:affordable(f,living)},
    {id:'gather',title:'邀同事聚餐',detail:money(base*2)+' · 自費宴客，有助往來，排場也會引起議論。',disabled:affordable(f,base*2)}]
  if(!f.assets&&year(t)>=1998)list.push({id:'home',title:'購置自住房',detail:'總價 '+money(38*base)+'，先付 '+money(18*base)+'，餘款按月還。',disabled:affordable(f,18*base)})
  if(f.debt>0)list.push({id:'repay',title:'提前還款',detail:'償還 '+money(Math.min(f.cash,f.debt,base*3)),disabled:affordable(f,1)})
  if(f.spouse&&f.home!==place&&f.apart>0&&f.spouse.mobile)list.push({id:'move',title:'安排隨遷',detail:'搬家 '+money(rates(t)[2]*2)+'，配偶需重新求職。',disabled:affordable(f,rates(t)[2]*2)})
  return list
}
export function spend(f:Household,t:number,id:string,place:number){
  const option=expenses(f,t,place).find(o=>o.id===id)
  if(!option||option.disabled)throw Error('家計已經變動，請重新查閱')
  const [base,living]=rates(t)
  if(id==='move')relocate(f,place,t)
  else{
    const amount=id==='home'?38*base:id==='repay'?Math.min(f.cash,f.debt,base*3):id==='parents'?living:base*2
    if(id==='home'){
      f.cash+=20*base; f.debt+=20*base; f.assets+=amount
    }
    if(id==='repay')f.debt-=amount
    payFor(f,t,amount,option.title,place,id==='gather'?'同事':id==='parents'?'父母':'家庭')
    if(id==='home')f.major.at(-1)!.source='家庭存款及房貸'
  }
  f.harmony=limit(f.harmony+(id==='gather'?-4:3)); f.lastSpend=t
  return option.title
}

export function familyView(p:Member,f:Household,t:number,place:number):FamilyView{
  const m=estimate(p,f,t,place)
  const s=f.spouse
  const recent=f.monthly.slice(-12).map(([at,i,o,c,d])=>({at,kind:'月結',text:'收入 '+money(i)+'，支出 '+money(o)+'，結存 '+money(c)+(d?'，負債 '+money(d):'')}))
  const ledger=[
    ...recent,...f.annual.map(([at,i,o,c,d])=>({at,kind:'年結',text:'含大額收支，家庭流入 '+money(i)+'，支出 '+money(o)+'，存款 '+money(c)+'，負債 '+money(d)})),
    ...f.major.map(row=>({at:row.at,kind:row.reason,text:row.source+'支出 '+money(row.amount)+'，用於'+row.beneficiary+'。'})),
    ...f.changes.map(([at,text])=>({at,kind:'家書',text}))
  ].sort((a,b)=>b.at-a.at).map(({at,kind,text})=>({date:ym(at),kind,text}))
  return {
    spouse:s?s.name+' · '+(s.resume>t?'待業至 '+ym(s.resume):s.job)+' · '+(s.mobile?'願意隨遷':'希望留任'):'未婚',
    children:f.children.map(b=>ym(b)+' 生，'+age(b,t)+' 歲').join('、')||'尚無子女',
    note:[m.housing?'兩地生活，每月多支出 '+money(m.housing)+'。':'',f.pressure?'連續 '+f.pressure+' 個月收支吃緊，短缺已轉為借款。':'',
      '本月預算按當年幣值估算，月結另列大額往來。'+(year(t)<1998?'單位住房與實物供應已反映在基本開銷中。':'')].join(''),
    budget:f.budget,harmony:f.harmony,cash:f.cash/100,debt:f.debt/100,assets:f.assets/100,income:m.income/100,expenses:m.expenses/100,
    breakdown:[
      {label:'月薪與津貼',value:money(m.pay)},
      ...(s?[{label:'配偶月薪',value:money(m.spouse)},{label:'其中繳家用',value:money(m.shared)},{label:'配偶個人積蓄',value:money(s.reserve)}]:[]),
      {label:'日常生活',value:money(m.costs)},{label:'贍養與教育',value:money(m.tuition+m.care)},
      {label:'異地居住',value:money(m.housing)},{label:'每月還款',value:money(m.loan)}],
    ledger,options:expenses(f,t,place)
  }
}
