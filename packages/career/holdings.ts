import {z} from 'zod'
import type {Option} from './api.ts'
import {orderLinks} from './orders.ts'
import market from '../../data/scenarios/holdings.json' with {type:'json'}
import {family,inform,known,officer,record,unit,type Actor} from './events.ts'
import {money,moneyFlow,rates} from './family.ts'
import {cashOf,transfer,transferBatch} from './finance.ts'
import {canShare,partnerId,type Kin} from './kin.ts'
import {enqueue,note,type Game} from './life.ts'
import {placeName,regionId,regionKey} from './officials/regions.ts'
import {home,me} from './society.ts'
import {age,date,roll,year,ym} from './time.ts'

type Product=keyof typeof market.items
type Share={owner:Actor;percent:number}
type Title={id:string;at:number;shares:Share[]}
type Asset={
  id:string;number?:number;product:Product;at:number;region:string;account:Actor
  price:number;value:number;valued:number;titles:Title[];events:string[]
  upkeep?:{id:string;agent:Actor;cap:number};dispute?:{former:Actor;name:string;percent:number}
  inherited?:boolean;closed?:number
}
export type Holdings={items:Asset[];serial:number;dwelling:number;housing:string[];reviewed?:number}
export const newHoldings=():Holdings=>({items:[],serial:0,dwelling:0,housing:[]})
export const assetSchema=z.strictObject({
  type:z.literal('asset'),mode:z.enum(['買入','出售','折價承接','變賣分帳','授權保養','撤回保養']),
  id:z.string().min(1).max(64),account:z.enum(['本人','共同']).optional()
}).refine(a=>(a.mode==='買入')===(a.account!==undefined))
export type AssetAction=z.infer<typeof assetSchema>
type Choice={action:AssetAction;label:string}&Pick<Option,'detail'|'cost'|'income'|'disabled'>
const self=(g:Game)=>officer(me(g).id)
const joint=(g:Game)=>family(me(g).id)
const owners=(item:Asset)=>item.titles.at(-1)!.shares
const owned=(g:Game,item:Asset)=>owners(item).some(s=>s.owner===self(g))
const current=(g:Game,item:Asset)=>item.closed===undefined&&owned(g,item)
const trace=(item:Asset)=>[item.events.at(-1)!]
const percent=(value:number,rate:number)=>Math.round(value*rate/100)
// 與原家庭協議一致，分給對方的零頭取整至分，餘額由本人收取。
const shareOf=(value:number,rate:number)=>Math.floor(value*rate/100)
const buyer=unit('市場')
const unavailable=()=>Error('查無本人可處置的資產或報價，請重新查閱。')
const products=Object.keys(market.items) as Product[]
const quote=(g:Game,name:Product)=>[market.items[name].channel,g.w.t,g.holdings.serial,home(g).spouse?.from??'s',
  home(g).arrangement!.previous.length].join('-')
const price=(t:number,name:Product)=>Math.round(rates(t)[0]*market.items[name].months)
const net=(item:Asset)=>item.value-percent(item.value,market.items[item.product].fee)
const ticket=(n?:number)=>n?'（清冊第 '+n+' 號）':''
const description=(item:Asset)=>ym(item.at)+' 購置的'+item.product+ticket(item.number)

export function familyCar(g:Game){
  return g.holdings.items.some(item=>item.product==='家用汽車'&&current(g,item)&&!item.dispute)
}
// 只列本段婚姻新增的共有市價，原住房、婚前獨有及前段婚姻尚未結清的持分另計。
export function sharesOverview(g:Game):number{
  const f=home(g)
  if(!f.spouse)return 0
  const partner=partnerId(f.id,f.spouse)
  return g.holdings.items.reduce((sum,item)=>sum+(current(g,item)&&!item.dispute&&
    owners(item).some(s=>s.owner===partner)?item.value:0),0)
}

function title(item:Asset,id:string,at:number,shares:Share[]){
  item.titles.push({id,at,shares})
  delete item.upkeep
  delete item.dispute
}
function append(g:Game,item:Asset,kind:string,text:string,actors:Actor[],links=trace(item)){
  const id='asset-'+item.id+'-'+item.events.length
  if(!record(g,{id,kind,text,actors,at:g.w.t,links,place:item.region},actors))throw unavailable()
  item.events.push(id)
  return id
}

// 原自住房仍以家計的 f.assets 為準。承接前史、購房和離婚後只登權屬變動，不重複收付。
export function syncHoldings(g:Game){
  const h=g.holdings,f=home(g),t=g.w.t,person=self(g)
  const previous=f.arrangement!.previous
  if(f.assets!==h.dwelling){
    const id='dwelling-'+me(g).id+'-'+h.housing.length
    const purchase=f.major.findLast(x=>x.reason==='購置自住房'||x.reason==='購置住房')
    const source=purchase&&g.book.facts['expense-'+purchase.id]
    const latest=h.housing.at(-1)
    const ex=previous.findLast(x=>x.until===t)
    const actors=[person,joint(g)]
    if(f.spouse)actors.push(partnerId(f.id,f.spouse))
    if(ex)actors.push(partnerId(f.id,ex.partner))
    const label=ex?'離婚分帳後':purchase&&purchase.at===t?'購置自住房後':
      f.dwelling?.valued===t?'依所在地行情調整估值':f.assets<h.dwelling?'住房持分變動':'承接原帳'
    const links=[...(latest?[latest]:[]),...(source&&purchase?.at===t?[source.id]:[])]
    if(record(g,{id,at:t,kind:'住房權益',text:label+'，本戶自住房權益 '+money(f.assets)+'。',links,actors,
      place:regionKey(purchase?.place??f.home)},actors)){
      h.dwelling=f.assets
      h.housing.push(id)
    }
  }
  if(!previous.length)return
  for(const item of h.items){
    if(!current(g,item)||item.dispute||item.inherited||owners(item).length<2)continue
    const other=owners(item).find(s=>s.owner!==person)!.owner
    const ex=previous.findLast(x=>x.until>=item.at&&partnerId(f.id,x.partner)===other)
    if(!ex)continue
    const ratio=ex.children.length?(ex.guardian==='本人'?40:60):50
    const text='離婚協議將'+description(item)+'分給本人 '+(100-ratio)+'%、'+ex.partner.name+' '+ratio+'%。雙方尚未議定由誰保留實物。'
    const id=append(g,item,'分割協議',text,[person,other])
    title(item,id,t,[{owner:person,percent:100-ratio},{owner:other,percent:ratio}])
    item.dispute={former:other,name:ex.partner.name,percent:ratio}
    review(g,item,text)
  }
}

function quoteChoice(g:Game,name:Product,account:'本人'|'共同'):Choice{
  const cost=price(g.w.t,name),f=home(g),shared=account==='共同'
  const cash=cashOf(g,shared?joint(g):self(g))
  const partner=shared&&f.spouse
  const disabled=cash<cost?'可用存款不足。':partner&&f.arrangement!.trust<45?'配偶希望先履行家庭約定。':
    partner&&cost>rates(g.w.t)[0]&&cash-cost<rates(g.w.t)[0]?'配偶希望留下至少一個月的基準薪資。':undefined
  return {action:{type:'asset',mode:'買入',id:quote(g,name),account},label:account+'帳買入',
    detail:partner?'以共同帳購置，雙方各持一半。':'購置後產權歸本人。',cost:moneyFlow(account+'帳',cash,-cost),disabled}
}

function acquire(g:Game,product:Product,account:Actor,kin?:Kin){
  const h=g.holdings,t=g.w.t,f=home(g),amount=price(t,product)
  // 本人可見序號不隨親屬私下交易跳號。
  const number=kin?undefined:h.serial+1
  const id=kin?'kin-'+kin.id+'-'+t:'lot-'+number
  const source='asset-'+id+'-buy'
  const partner=account===joint(g)&&f.spouse?partnerId(f.id,f.spouse):undefined
  const owner=kin?.id??self(g)
  const shares:Share[]=[{owner,percent:partner?50:100}]
  if(partner)shares.push({owner:partner,percent:50})
  const region=regionKey(f.home)
  const location=product==='商品住宅'?placeName(f.home,t):''
  const text=(kin?kin.name:account===joint(g)?'共同帳':'本人帳')+'出資 '+money(amount)+' 購置'+location+product+ticket(number)+'，'+
    (partner?'雙方各持一半。':kin?'由其獨有。':'由本人獨有。')
  if(!transfer(g,{id:source,from:account,to:buyer,cents:amount,kind:kin?'親屬置產':'購入資產',text,
    benefit:partner?account:owner,witnesses:shares.map(s=>s.owner)}))throw unavailable()
  const item:Asset={id,...(number?{number}:{}),product,at:t,account,region,price:amount,value:amount,valued:t,
    titles:[{id:source,at:t,shares}],events:[source]}
  h.items.push(item)
  if(kin)share(g,kin,source)
  else{h.serial++;note(g,'財產',text)}
}

function choices(g:Game,item:Asset):Choice[]{
  if(!current(g,item)||item.inherited)return []
  const d=item.dispute,proceeds=net(item),spec=market.items[item.product]
  const make=(mode:AssetAction['mode'],detail:string,terms:Pick<Option,'cost'|'income'|'disabled'>={}):Choice=>({
    action:{type:'asset',mode,id:item.id},label:mode,detail,...terms
  })
  if(d){
    const due=shareOf(item.value,d.percent)
    const share=shareOf(proceeds,d.percent)
    const own=cashOf(g,self(g))
    return [make('折價承接','付清'+d.name+'的份額，取得全部產權。',
      {cost:moneyFlow('本人帳',own,-due),disabled:own<due?'本人帳存款不足。':undefined}),
      make('變賣分帳','扣除轉售費 '+money(item.value-proceeds)+' 後，'+d.name+'取得 '+money(share)+'，其餘歸本人。',
        {income:moneyFlow('本人帳',own,proceeds-share)})]
  }
  const account=item.account===self(g)?'本人帳':'共同帳'
  const list=[make('出售','按現值轉售，扣除轉售費 '+money(item.value-proceeds)+' 後收回餘款。',
    {income:moneyFlow(account,cashOf(g,item.account),proceeds)})]
  if(spec.maintenance){
    const cap=percent(item.price,spec.maintenance)
    list.push(item.upkeep?make('撤回保養','停止下次週年委託。'):make('授權保養','只在「委託日常」下每年保養一次，由'+account+'支付，上限 '+money(cap)+
      '。付款後須保留兩個月基準薪資，不能借款。'))
  }
  return list
}

function sell(g:Game,item:Asset,kin?:Kin){
  const t=g.w.t,amount=net(item),id='asset-'+item.id+'-sell'
  const text=(kin?kin.name:'本人')+'出售'+description(item)+'，扣除轉售費 '+money(item.value-amount)+' 後，'+(kin?'家屬帳':item.account===self(g)?'本人帳':'共同帳')+'收回 '+money(amount)+'。'
  if(!transfer(g,{id,from:buyer,to:item.account,cents:amount,kind:kin?'親屬置產':'轉售資產',text,
    links:trace(item),witnesses:owners(item).map(s=>s.owner)}))throw unavailable()
  item.events.push(id)
  title(item,id,t,[])
  item.closed=t
  if(kin)share(g,kin,id)
  else note(g,'財產',text)
}

function divide(g:Game,item:Asset,keep:boolean){
  const d=item.dispute!,id='asset-'+item.id+'-divide',person=self(g),t=g.w.t
  const amount=keep?item.value:net(item),other=shareOf(amount,d.percent)
  const text=description(item)+(keep?'由本人承接，本人帳支付 '+money(other)+' 給'+d.name+'。':
    '售出後分帳，本人帳收到 '+money(amount-other)+'，'+d.name+'取得 '+money(other)+'。')
  const details={kind:'分割結清',text,witnesses:[person,d.former],links:trace(item)}
  const paid=keep?transfer(g,{...details,id,from:person,to:d.former,cents:other}):
    transferBatch(g,[{...details,id,from:buyer,to:person,cents:amount-other},
      {...details,id:id+'-other',from:buyer,to:d.former,cents:other,links:[id]}])
  if(!paid)throw unavailable()
  item.events.push(id)
  if(keep){
    title(item,id,t,[{owner:person,percent:100}])
    item.account=person
  }else{
    title(item,id,t,[])
    item.closed=t
  }
  note(g,'財產',text)
}

export function checkAsset(g:Game,a:AssetAction){
  if(g.ended)throw unavailable()
  if(a.mode==='買入'){
    const name=products.find(p=>market.items[p].open<=year(g.w.t)&&quote(g,p)===a.id)
    if(!name)throw unavailable()
    const option=quoteChoice(g,name,a.account!)
    if(option.disabled)throw Error(option.disabled)
    return {name}
  }
  const item=g.holdings.items.find(x=>x.id===a.id)
  if(!item||!current(g,item))throw unavailable()
  const option=choices(g,item).find(c=>c.action.mode===a.mode)
  if(!option)throw unavailable()
  if(option.disabled)throw Error(option.disabled)
  return {item,option}
}
export function assetAction(g:Game,action:AssetAction){
  const parsed=assetSchema.safeParse(action)
  if(!parsed.success)throw unavailable()
  const a=parsed.data,checked=checkAsset(g,a)
  if(checked.name!==undefined)return acquire(g,checked.name,a.account==='本人'?self(g):joint(g))
  const {item,option}=checked
  if(a.mode==='出售')return sell(g,item)
  if(a.mode==='折價承接'||a.mode==='變賣分帳')return divide(g,item,a.mode==='折價承接')
  const agent=unit('保養行'),text=description(item)+' · '+a.mode+'。'+option.detail
  const id=append(g,item,'保養委託',text,[...owners(item).map(s=>s.owner),agent])
  if(a.mode==='授權保養')item.upkeep={id,agent,cap:percent(item.price,market.items[item.product].maintenance)}
  else delete item.upkeep
  note(g,'財產',text)
}

function reviewChoices(g:Game,item:Asset){
  const options:Option[]=choices(g,item).filter(c=>c.action.mode!=='授權保養'&&c.action.mode!=='撤回保養').map(c=>{
    const {action,label,...terms}=c
    return {id:'asset-'+action.mode+'-'+item.id,title:label,...terms}
  })
  options.push({id:'asset-保留-'+item.id,title:item.dispute?'暫時維持共有':'繼續持有',
    detail:'日後可由家庭帳重新處理。',disabled:undefined})
  return options
}
export function assetReply(g:Game,id:string){
  const key=id.split('-').slice(2).join('-')
  const item=g.holdings.items.find(x=>x.id===key)
  return item&&current(g,item)?reviewChoices(g,item):undefined
}
function review(g:Game,item:Asset,text:string){
  const options=reviewChoices(g,item)
  enqueue(g,'財產',item.dispute?'前配偶來信商議財產分割':'年度估值有變',text,options,
    [{key:'purchasePrice',section:'attachment',label:'原價',value:money(item.price)},{key:'marketValue',label:'現值',value:money(item.value)}])
}

export function assetResolve(g:Game,id:string){
  if(!id.startsWith('asset-')||g.agenda[0]?.kind!=='財產'||!assetReply(g,g.agenda[0].options[0].id)?.some(o=>o.id===id&&!o.disabled))throw unavailable()
  const [,mode,...rest]=id.split('-'),key=rest.join('-')
  const item=g.holdings.items.find(x=>x.id===key)
  if(!item||!current(g,item))throw unavailable()
  if(mode==='保留'){
    const text=description(item)+(item.dispute?'暫時保持原分割比例。':'繼續持有。')
    append(g,item,'財產協議',text,owners(item).map(s=>s.owner))
    note(g,'財產',text)
  }else{
    const choice=choices(g,item).find(c=>c.action.mode===mode)
    if(!choice)throw unavailable()
    assetAction(g,choice.action)
  }
}

function share(g:Game,k:Kin,id:string){
  if(canShare(g,k))inform(g,id,self(g),'告知',g.book.facts[id].text,k.id)
}

function revalue(g:Game,item:Asset){
  const spec=market.items[item.product],t=g.w.t,prior=item.value
  const actors=owners(item).map(s=>s.owner)
  const mine=owned(g,item),privateOwner=mine?undefined:g.kin.people.find(k=>k.id===item.account)
  const auth=item.upkeep
  let gain=spec.low+roll(g.w.seed,spec.channel,t,820,spec.high-spec.low+1)
  if(auth&&g.orders['財產']==='委託日常'&&cashOf(g,item.account)>=auth.cap+rates(t)[0]*2){
    const id='asset-'+item.id+'-care-'+t
    const text='保養行依年度委託辦理'+description(item)+'保養，'+(item.account===self(g)?'本人帳':'共同帳')+'支出 '+money(auth.cap)+'。'
    const links=[...new Set([auth.id,...orderLinks(g,'財產'),...trace(item)])]
    if(!transfer(g,{id,from:item.account,to:auth.agent,cents:auth.cap,kind:'委託保養',text,witnesses:actors,links}))throw unavailable()
    item.events.push(id)
    gain+=spec.benefit
  }
  const value=Math.max(10,percent(prior,100+gain))
  const text=(privateOwner?privateOwner.name+'的':'')+description(item)+'重估，從 '+money(prior)+' 變為 '+money(value)+'。'
  const id=append(g,item,privateOwner?'親屬置產':'年度估值',text,actors)
  item.value=value
  item.valued=t
  if(privateOwner)share(g,privateOwner,id)
  else if(mine&&!item.dispute&&g.orders['財產']==='逐案親議'&&Math.abs(gain)>=8)review(g,item,text)
}

export function holdingsTick(g:Game){
  const h=g.holdings,t=g.w.t
  for(const item of h.items)if(item.closed===undefined&&t-item.valued>=24)revalue(g,item)
  if(t%24!==23||h.reviewed===t)return
  h.reviewed=t
  // 親屬用自己的帳戶及資金緩衝作決定，閱覽和詢問不會重抽。私有項目不進本戶合計。
  for(const k of g.kin.people){
    if(k.dead!==undefined&&k.dead<=t||age(k.birth,t)<18)continue
    const held=h.items.find(a=>a.account===k.id&&a.closed===undefined)
    const funds=cashOf(g,k.id),base=rates(t)[0],choice=roll(g.w.seed,k.birth,t,825,100)
    if(held){
      if(funds<2*base||t-held.at>=72&&choice<35)sell(g,held,k)
    }else if(funds>=7*base&&choice<35){
      acquire(g,year(t)>=market.items.國債.open&&choice%2?'國債':'郵票收藏',k.id,k)
    }
  }
}

export function holdingsView(g:Game){
  const h=g.holdings,person=self(g),t=g.w.t
  const lines=(ids:string[])=>ids.flatMap(id=>known(g,person,id).slice(-1).map(k=>({
    at:k.at,date:date(k.at),kind:k.how==='親歷'?g.book.facts[id].kind:k.how,text:k.text
  })))
  const history=[...lines(h.housing),...h.items.flatMap(item=>lines(item.events))]
    .sort((a,b)=>b.at-a.at)
  const items=h.items.filter(item=>current(g,item)).map(item=>{
    const d=item.dispute,portion=owners(item).find(x=>x.owner===person)!.percent
    return {id:item.id,number:item.number!,name:item.product,at:ym(item.at),place:placeName(regionId(item.region),item.at),
      value:item.value/100,price:item.price/100,portion,owner:d?'與'+d.name+'待分割':portion===100?'本人獨有':item.inherited?'其他繼承人共有，待協議':'夫妻共有',
      share:(item.value-shareOf(item.value,100-portion))/100,
      review:ym(item.valued+24),cap:item.upkeep?item.upkeep.cap/100:undefined,disputed:!!d,
      actions:choices(g,item),history:lines(item.events).reverse()}
  }).sort((a,b)=>Number(b.disputed)-Number(a.disputed)||b.number-a.number)
  const quotes=products.filter(name=>market.items[name].open<=year(t)).map(name=>{
    const spec=market.items[name]
    return {name,price:price(t,name)/100,note:spec.note,low:spec.low,high:spec.high,fee:spec.fee,
      choices:[quoteChoice(g,name,'共同'),quoteChoice(g,name,'本人')]}
  })
  return {items,quotes,history,source:market.source,joint:cashOf(g,joint(g))/100,own:cashOf(g,person)/100,
    dwelling:h.dwelling/100,delegated:g.orders['財產']==='委託日常'}
}
