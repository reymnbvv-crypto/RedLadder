import {z} from 'zod'
import type {Fact,Option} from './api.ts'
import {delegated} from './orders.ts'
import {visitBusinessBarred} from './visit.ts'
import {family,firm,inform,knownOriginal,officer,record,tenure,unit,type Actor} from './events.ts'
import {cashOf,transfer,transferBatch,type Transfer} from './finance.ts'
import {money,moneyFlow,rates} from './family.ts'
import {canShare,partnerId,syncKin,type Kin} from './kin.ts'
import {enqueue,note,type Game} from './life.ts'
import {dutySeat,placeName,places,prefecture,province,regionKey} from './officials/regions.ts'
import type {Seat} from './officials/model.ts'
import {businessExcluded} from './interests.ts'
import {handover,topicOf} from './works.ts'
import {home,me} from './society.ts'
import {age,date,roll,ym} from './time.ts'

// 份數是家庭約定的收益權。經營人、實際出資帳與配偶代表分列，分戶不自動換人經營。
type Stake={owner:Actor;units:number;via?:Actor}
type Result={sales:number;cost:number;distributed:number;transition?:number}
type Statement={id:string;at:number;cash:number;rights:string;shares:Stake[];result?:Result}
type Offer={id:string;at:number;end:number;amount:number;partner?:Actor}
export type Company={
  id:Actor;name:string;cash:number;manager:Actor;place:number;field:string;since:number;last:number
  shares:Stake[];retained:number;statements:Statement[];offer?:Offer
  overlap?:{key:string;id:string;filed?:string};paused?:number;lastBid?:number
  relocation?:{from:number;source:string;through:number;market:number;returned?:string}
  adjustments?:string[]
  supply?:{field:string;source:string}
}
export type Arrangement={
  source:string;start:number;seat:number;tour:boolean
  duties:{firm:Actor;fields:string[];places:number[];through?:number}[]
  mode:'申報迴避'|'協商退出'|'調整分工'|'隱瞞';confirmed?:string
}
export type EnterpriseBook={firms:Company[];through?:number}
export const newEnterprise=():EnterpriseBook=>({firms:[]})

const modes=['商議創業','共同出資','邀請合資','商議分紅','協議退資','提出迴避'] as const
export const businessSchema=z.strictObject({
  type:z.literal('business'),mode:z.enum(modes),id:z.string().min(1).max(128),guest:z.string().min(1).max(80).optional()
}).refine(a=>(a.mode==='邀請合資')===(a.guest!==undefined))
export type BusinessAction=z.infer<typeof businessSchema>
type Choice={action:BusinessAction;label:string}&Pick<Option,'detail'|'income'|'disabled'|'forecast'|'next'|'risk'>

const person=(g:Game)=>officer(me(g).id)
const joint=(g:Game)=>family(me(g).id)
const relative=(g:Game,who:Actor)=>g.kin.people.find(k=>k.id===who)!
const invited=(g:Game)=>g.kin.people.filter(k=>k.dead===undefined&&k.role!=='前配偶'&&age(k.birth,g.w.t)>=18)
const eligible=(k:Kin)=>k.id.startsWith('kin:')&&k.dead===undefined&&!/幹部|機關|在學|學齡/.test(k.job)
const total=(c:Company)=>c.shares.reduce((n,s)=>n+s.units,0)
const stake=(g:Game,c:Company)=>c.shares.find(s=>s.owner===joint(g)||s.owner===person(g))
const portion=(c:Company,s:Stake,amount=c.cash)=>Math.floor(amount*s.units/total(c))
const last=(c:Company)=>c.statements.at(-1)!
const refused=()=>Error('本次商議已失效，請重新查閱家族企業。')
const market=unit('市場')
// 1987 年 9 月起按個體經營試算，先前只模擬家戶副業，均未登記為股份公司。
const registration=(1987-1979)*24+(9-1)*2
const conversation=(g:Game,k:Kin)=>'business:talk:'+k.id+':'+g.w.t
const full=(g:Game,id:string)=>knownOriginal(g,person(g),id)

export function reportedStatement(g:Game,c:Company){
  return c.statements.findLast(row=>full(g,row.id))
}
export function enterpriseValue(g:Game,sharedOnly=false){
  return g.enterprise.firms.reduce((value,c)=>{
    const statement=reportedStatement(g,c)
    if(!statement)return value
    const s=statement.shares.find(row=>row.owner===joint(g)||!sharedOnly&&row.owner===person(g))
    return value+(s?Math.floor(statement.cash*s.units/statement.shares.reduce((v,r)=>v+r.units,0)):0)
  },0)
}
function holders(g:Game,c:Company){
  const ids=c.shares.flatMap(s=>s.via?[s.owner,s.via,person(g)]:[s.owner])
  return [...new Set([c.id,c.manager,...ids])]
}
function ownership(g:Game,c:Company){
  return c.shares.map(s=>{
    const name=s.via?'共同帳（'+relative(g,s.via).name+'代表）':s.owner===person(g)?'本人':relative(g,s.owner).name
    return name+(c.shares.length===1?' 獨資經營（100%）':' '+s.units+'／'+total(c)+' 份')
  }).join('、')
}
// 登記地保留。協議期內只在外地接單，年報、投標與任職重疊按同一市場核對。
const away=(c:Company,t:number)=>c.relocation&&t>=c.relocation.from&&t<=c.relocation.through?c.relocation:undefined
export const orderMarket=(c:Company,t:number)=>away(c,t)?.market??c.place
// 保留原職的任期不隨交流重新起算。登記、核定與提示都以命中的那一職為準。
function posting(g:Game,retained=false){
  const p=me(g),a=retained?undefined:p.assignment
  return {seat:a?.seat??p.seat,start:a?.from??p.terms.at(-1)?.from,tour:!!a}
}
// 只對本人已知的企業提示。舊職和交流任地都核對，調職後重新判斷。
export function businessConflict(g:Game,c:Company){
  const p=me(g),place=orderMarket(c,g.w.t)
  if(!stake(g,c)&&(c.paused!==undefined||relative(g,c.manager).dead!==undefined||relative(g,c.manager).role==='前配偶'))return
  if(visitBusinessBarred(g,p.id,place,c.field))return {key:'派駐-'+place+'-'+c.field,retained:false,both:false,text:'本人擔任派駐組負責人，家屬企業涉及所監督業務，須另行報告和迴避。'}
  const here=dutySeat(g.w,p),origin=p.assignment&&p.seat!==null?g.w.seats[p.seat]:undefined
  const local=here&&overlaps(c,here,place),original=origin&&overlaps(c,origin,place)
  const seat=local?here:original?origin:undefined
  if(!seat)return
  const retained=!local,both=!!local&&!!original
  return {key:seat.key+'@'+posting(g,retained).start+'-'+place,retained,both,text:retained?
    '企業與保留的原職重疊，交流地分工不變。不得增資或替親屬接洽業務，須向原機關申報，回任時迴避。':
    '企業在本人現職或交流分管範圍。不得增資或替親屬接洽業務，相關公務須申報並請求迴避。'}
}
function overlaps(c:Company,s:Seat,place=c.place){
  return [place,prefecture[place],province[place]].includes(s.place)&&
    (s.chief||s.field===c.field||s.field===c.supply?.field||s.field==='綜合'&&s.grade>=3)
}
const scope=(c:Company)=>c.supply?[c.field,c.supply.field]:[c.field]
function duty(c:Company,seat:Seat,t:number,mode:Arrangement['mode']){
  const fields=scope(c)
  if(mode==='調整分工')fields.push('財政')
  return {firm:c.id,fields:[...new Set(fields)],places:[...new Set([seat.place,orderMarket(c,t)])],through:away(c,t)?.through}
}
function matches(a:Arrangement,post:ReturnType<typeof posting>,t:number,c?:Company){
  return a.seat===post.seat&&a.start===post.start&&a.tour===post.tour&&a.start<=t&&
    a.duties.some(d=>(!c||d.firm===c.id)&&(d.through===undefined||t<=d.through))
}
function currentPlan(g:Game,c:Company,retained=false){
  const post=posting(g,retained)
  return g.w.businessPlans?.findLast(a=>matches(a,post,g.w.t,c))
}
// 恢復一般分管權後，仍不能藉家人委任代自家企業出面競標。
export function representationBarred(g:Game,c:Company){
  return me(g).seat!==null&&(!!away(c,g.w.t)||!!c.overlap?.filed)
}

// 徵詢僅列本人收過的報表，不能透過退資報價偷看親屬今天的帳。到任與接受分開登記。
function exposure(g:Game){
  const o=g.w.offer
  if(!o)return
  const seat=g.w.seats[o.seat],key='business:offer:'+o.seat+':'+o.start
  const rows=g.enterprise.firms.flatMap(c=>{
    if(!overlaps(c,seat,orderMarket(c,g.w.t)))return []
    const statement=reportedStatement(g,c)
    if(!statement)return []
    const reported={...c,cash:statement.cash,shares:statement.shares},owner=stake(g,reported)
    const manager=relative(g,c.manager)
    if(!owner&&(c.paused!==undefined||manager.role==='前配偶'||manager.dead!==undefined))return []
    return [{c,statement,owner,amount:owner?portion(reported,owner):0}]
  })
  if(rows.length)return {o,seat,key,rows}
}
export function businessOffer(g:Game){
  const issue=exposure(g)
  if(!issue)return
  const {rows,key}=issue,amount=rows.reduce((n,r)=>n+r.amount,0),f=home(g)
  const facts:Fact[]=rows.map(({c,statement})=>({key:'businessOverlap',label:'擬任業務重疊',value:c.name+' · '+scope(c).join('、')+'，'+date(statement.at)+' 報表，'+statement.rights}))
  const refunds=['本人帳','共同帳'].flatMap((label,i)=>{
    const n=rows.reduce((sum,r)=>sum+(r.owner?.owner===(i?joint(g):person(g))?r.amount:0),0)
    return n?[label+' +'+money(n)]:[]
  })
  const moving=rows.some(({c})=>away(c,g.w.t))
  const refusal=g.book.facts[key+':declined']
  if(moving)facts.push({key:'negotiation',section:'position',label:'協商結果',value:'親屬已依約在擬任地接單，協議期內不能再次轉移。'})
  if(refusal&&full(g,refusal.id))facts.push({key:'negotiation',section:'position',label:'協商結果',value:refusal.text})
  if(f.debt||f.unpaid)facts.push({key:'familyBurden',label:'家計負擔',value:'借款 '+money(f.debt)+'，未付 '+money(f.unpaid??0)+'。退出會改變日後分紅。'})
  const options:Option[]=[
    {id:'interest-file',title:'接受並申報迴避',detail:'原有收益權保留。',next:'如到任，相關行業的工程、資源與推薦改由他人經手。'},
    {id:'interest-exit',title:'先與家人協商退出',detail:rows.some(r=>r.owner)?'請家人商議，若全體同意即結清持份、停止分紅。':'本人未出資，僅能請經營人調整接單。',
      forecast:amount?'依已收報表試算，談妥才退資 · '+refunds.join(' · '):undefined,
      next:'談妥後兩年內轉往外地接單，保留一般分管權，仍須迴避自家企業。',risk:'協議生效後，即使未獲任用也須履約。',
      disabled:moving?'外地接單協議尚未到期。':refusal?'經營人未同意，請另作選擇。':undefined,
      confirm:'全體同意即結清持份，停止分紅。企業負擔兩年外地接單成本，期滿重核迴避。即使未獲任用，協議仍然有效。'},
    {id:'interest-reassign',title:'申請調整職務分工',detail:'保留收益權。',next:'如到任，相關行業和財政分工一併交由他人負責，其他政務照常。'},
    {id:'interest-hide',title:'接受並隱瞞關聯',detail:'明知有家族權益仍不申報。',risk:'如到任，任職和先前知情的原件可供查核。',
      confirm:'選擇不揭露已知的家族業務。到任後如被查核，這次選擇會留下紀錄。'}
  ]
  return {facts,options}
}
export function businessAnswer(g:Game,id:string):'accept'|'refuse'|'pending'|undefined{
  if(!id.startsWith('interest-')&&id!=='refuse')return
  const issue=exposure(g)
  if(!issue&&id==='refuse')return
  if(!issue||id!=='refuse'&&!businessOffer(g)?.options.some(x=>x.id===id&&!x.disabled))throw refused()
  const {o,seat,key,rows}=issue,at=g.w.t,who=person(g),names=rows.map(r=>r.c.name).join('、')
  const links=rows.map(r=>r.statement.id)
  const actors=[who,unit('任職機關')]
  if(id==='refuse'){
    const text='因「'+names+'」與擬任業務重疊，本次婉拒調任。企業未退資。'
    record(g,{id:key,at,actors,kind:'婉拒任職',text,links},actors)
    note(g,'任用取捨',text)
    return 'refuse'
  }
  const mode:Arrangement['mode']=id==='interest-file'?'申報迴避':id==='interest-exit'?'協商退出':
    id==='interest-reassign'?'調整分工':'隱瞞'
  if(mode==='協商退出'){
    const failed=rows.find(({c,owner,statement})=>{
      const k=relative(g,c.manager)
      return c.paused!==undefined||k.dead!==undefined||k.trust<55||
        owner&&(statement.id!==last(c).id||c.cash!==statement.cash||owner.via&&home(g).arrangement!.trust<55)
    })
    if(failed){
      const text='「'+failed.c.name+'」未能議定退出，未動用任何帳戶。請另行答覆徵詢。'
      record(g,{id:key+':declined',at,actors:[who],kind:'協商未成',text,links},[who])
      note(g,'任用取捨',text)
      return 'pending'
    }
    for(const {c,owner} of rows){
      if(owner)settle(g,c,'協議退資')
      const manager=relative(g,c.manager),id=key+':move:'+c.id
      const markets=places.filter(p=>province[p.id]!==province[seat.place])
      const market=markets[roll(g.w.seed,manager.birth,at,854,markets.length)].id
      const text=manager.name+'同意「'+c.name+'」即日起至 '+date(at+48)+' 僅向'+placeName(market,at)+'接單，另負擔轉換成本。'
      const parties=[who,c.manager,c.id]
      record(g,{id,at,actors:parties,kind:'業務調整',text,links:[last(c).id]},parties)
      c.relocation={from:at,through:at+48,source:id,market}
      ;(c.adjustments??=[]).push(id)
      reviewLocalDuties(g,c,id)
      delete c.offer
      links.push(id)
    }
  }
  const text='就「'+names+'」選擇'+mode+'，擬任職務的分工須在正式交接後核定。'
  const witnesses=mode==='隱瞞'?[who]:actors
  record(g,{id:key,at,actors:witnesses,text,kind:'任前取捨',links},witnesses)
  const plan:Arrangement={source:key,start:o.start,seat:o.seat,tour:o.kind==='掛職'||o.kind==='借調',mode,
    duties:rows.map(r=>duty(r.c,seat,at,mode))}
  ;(g.w.businessPlans??=[]).push(plan)
  note(g,'任用取捨',text)
  return 'accept'
}
function activate(g:Game){
  const post=posting(g)
  for(const plan of g.w.businessPlans??[]){
    if(!plan.confirmed&&matches(plan,post,g.w.t))confirmPlan(g,plan)
  }
}
function confirmPlan(g:Game,plan:Arrangement){
  const p=me(g),t=g.w.t
  const fields=[...new Set(plan.duties.flatMap(d=>d.fields))].join('、')
  const hidden=plan.mode==='隱瞞',actors=hidden?[person(g)]:[person(g),unit('任職機關')]
  const id=plan.source+(plan.tour?':tour:entered':':entered'),text=hidden?'已交接，未向機關說明已知的家族業務重疊。':
    plan.mode==='調整分工'?'分工已調整，'+fields+'交由他人經手，其他政務照常。':
    plan.mode==='協商退出'?'已退出本地業務。外地接單期間可辦一般政務，涉及自家企業仍須迴避。':
    '已核定迴避'+fields+'的相關公務。'
  record(g,{id,at:t,actors,kind:hidden?'利益衝突':'分工核定',text,links:[plan.source],subject:p.id,office:tenure(g.w,p)},actors)
  plan.confirmed=id
  if(!hidden)for(const v of g.works){
    if(v.done!==undefined||!businessExcluded(g,p.id,v.place,topicOf(v).field))continue
    if(v.player&&v.player.direct){v.player.direct=false;v.player.marks.push([t,text])}
    if(v.manager===p.id||v.executor===p.id)handover(g,v)
  }
  note(g,'任用取捨',text)
}

// 每次披露沿用當時的報表，不能從一封舊信讀出後來的餘額或分戶安排。
function statement(g:Game,c:Company,summary:string,links:string[],result?:Result,extra:Actor[]=[]){
  const t=g.w.t,id='business:report:'+c.id+':'+c.statements.length,rights=ownership(g,c)
  const k=relative(g,c.manager),actors=[...new Set([...holders(g,c),...extra])]
  const text=k.name+'經營的「'+c.name+'」位於'+placeName(c.place,t)+'。'+summary+'帳餘 '+money(c.cash)+'。'+rights+'。'
  const witnesses=actors.filter(who=>!g.kin.people.some(x=>x.id===who&&x.dead!==undefined&&x.dead<=t))
  if(!record(g,{id,at:t,kind:'經營',actors,text,links,place:regionKey(c.place)},witnesses))throw refused()
  c.statements.push({id,at:t,cash:c.cash,rights,shares:c.shares.map(s=>({...s})),...(result?{result}:{})})
  if(!actors.includes(person(g))&&canShare(g,k))inform(g,id,person(g),'告知',text,k.id)
  return id
}

function establish(g:Game,k:Kin){
  const t=g.w.t,[base]=rates(t),id=firm('家業-'+k.id),place=k.role==='配偶'?home(g).home:me(g).home
  if(!eligible(k)||cashOf(g,k.id)<base*2||g.enterprise.firms.some(c=>c.id===id))return
  const shop=roll(g.w.seed,k.birth,0,850,2)===0
  const name=k.name+(t<registration?(shop?'家庭縫補':'家庭修配'):(shop?'布品商行':'修配作坊'))
  const c:Company={id,name,cash:0,manager:k.id,place,field:shop?'商業':'工業',since:t,last:t,
    shares:[{owner:k.id,units:100}],retained:0,statements:[]}
  const source='business:open:'+id,amount=Math.floor(1.5*base)
  const text=k.name+'以個人積蓄 '+money(amount)+' 開辦「'+name+'」，自行處理每日收付。'
  // 帳戶須先存在。遇重號或餘額驗證失敗時，不會留下空殼。
  g.enterprise.firms.push(c)
  try{
    if(!transfer(g,{id:source,from:k.id,to:id,cents:amount,kind:'創業',text}))throw refused()
  }catch(err){
    g.enterprise.firms.pop()
    throw err
  }
  statement(g,c,'以個人積蓄 '+money(amount)+' 起步。',[source])
  return c
}

// 僅限接任試玩。開業本金取自手足自己的舊積蓄，當期完工收款後贈與收益權。
// 原任家庭的存款、配偶積蓄、過往任期及考察名次不變。
export function stageOverlap(g:Game){
  const o=g.w.offer,t=g.w.t
  if(g.start.scenario!=='overlap'||!o||g.enterprise.firms.length)throw refused()
  syncKin(g)
  const k=g.kin.people.find(k=>k.role==='手足')!,c=establish(g,k)
  if(!c||!overlaps(c,g.w.seats[o.seat])||!businessConflict(g,c))throw refused()
  const id='overlap:'+c.id,who=person(g),[base]=rates(t)
  const cost=Math.round(base*.6),sales=base
  const rows:Transfer[]=[
    {id:id+':cost',from:c.id,to:market,cents:cost,kind:'營業收付',witnesses:[k.id],links:[last(c).id],
      text:'「'+c.name+'」支付本批進貨費 '+money(cost)+'。'},
    {id:id+':sale',from:market,to:c.id,cents:sales,kind:'營業收付',witnesses:[k.id],links:[id+':cost'],
      text:'「'+c.name+'」交貨，收到貨款 '+money(sales)+'。'}
  ]
  if(!transferBatch(g,rows))throw refused()
  c.retained=sales-cost
  c.supply={field:'水利',source:id+':sale'}
  const actors=[who,k.id,c.id],text='試玩前情 · '+k.name+'經營「'+c.name+'」，供應本地水利工地用布，本批交貨收入 '+money(sales)+
    '，進貨費 '+money(cost)+'。已贈與本人兩成收益權，仍由手足獨立經營。'
  record(g,{id,at:t,kind:'贈與持份',actors,text,links:[id+':sale']},actors)
  c.shares=[{owner:k.id,units:80},{owner:who,units:20}]
  const report=statement(g,c,text,[id])
  const review=id+':review',risk=businessConflict(g,c)!
  record(g,{id:review,at:t,kind:'業務重疊',text:risk.text,actors:[who],links:[report],office:tenure(g.w,me(g))},[who])
  c.overlap={key:risk.key,id:review}
  settle(g,c,'提出迴避')
  note(g,'情境試玩',text+'現職已申報迴避。擬任縣長分工變動，請另作選擇。')
}

function discuss(g:Game,k:Kin){
  const t=g.w.t,id=conversation(g,k)
  if(g.book.facts[id]||k.id.startsWith('officer:'))throw refused()
  const existing=g.enterprise.firms.find(c=>c.manager===k.id)
  const c=k.trust<55||!eligible(k)?undefined:existing??establish(g,k)
  const f=home(g),s=f.spouse
  const offer=c&&c.paused===undefined&&c.shares.length===1&&c.cash>0?{
    id,at:t,end:Math.min(t+5,c.last+23),amount:Math.ceil(c.cash/2),...(s?{partner:partnerId(f.id,s)}:{})
  }:undefined
  const text=c?k.name+'願意談談「'+c.name+'」。'+(offer?'可在 '+date(offer.end)+' 前合資 '+money(offer.amount)+'，取得三分之一收益權。':'現階段沒有增資計畫。'):
    k.name+'暫時不考慮合夥，也未提供出資或收支明細。'
  if(c&&!full(g,last(c).id))inform(g,last(c).id,person(g),'告知',g.book.facts[last(c).id].text,k.id)
  const actors=[person(g),k.id]
  if(!record(g,{id,at:t,text,kind:'創業商議',actors,...(c?{links:[last(c).id]}:{})},actors))throw refused()
  if(c&&offer)c.offer=offer
  else if(existing)delete existing.offer
  note(g,'企業',text)
}

function subscription(g:Game,c:Company):Choice[]{
  const o=c.offer,t=g.w.t
  if(!o||t<o.at||t>o.end||!full(g,o.id)||c.shares.length!==1||c.paused!==undefined)return []
  const s=home(g).spouse,who=s&&partnerId(me(g).id,s),risk=businessConflict(g,c)
  const barred=away(c,t)?'外地接單協議期間，不得重新出資或替親屬接洽。':risk?.text
  const why=barred??(!s?'共同出資須與配偶議定。':who!==o.partner?'須與目前的配偶重新商議。':
    s.officer!==undefined?'配偶有公職經歷，須另查從業限制。':
    home(g).arrangement!.trust<55?'配偶不同意動用共同帳。':
    cashOf(g,joint(g))<o.amount+rates(t)[0]?'出資後須留一個月的基準薪資。':undefined)
  const term='出資 '+money(o.amount)+'，取得三分之一收益權，盈虧按份分擔。'+date(o.end)+' 截止。'
  const options:Choice[]=[{action:{type:'business',mode:'共同出資',id:o.id},label:'商定共同出資',
    detail:term+'由配偶代表共同帳。共同款項、實際受益人和當時職務都留存紀錄。',
    forecast:'各方同意才撥款 · '+moneyFlow('共同帳',home(g).cash,-o.amount),disabled:why}]
  for(const k of invited(g)){
    if(k.id===c.manager||k.role==='配偶'||k.id.startsWith('officer:'))continue
    options.push({action:{type:'business',mode:'邀請合資',id:o.id,guest:k.id},
      label:'邀請'+k.role+' '+k.name,detail:term+'由對方決定是否用家屬帳出資，持分歸對方。',disabled:barred})
  }
  return options
}

function subscribe(g:Game,c:Company,guest?:Kin){
  const o=c.offer!,k=relative(g,c.manager),t=g.w.t,player=person(g),via=guest?.id??o.partner!
  const source=guest?.id??joint(g),investor=relative(g,via)
  if(!eligible(k)||k.trust<55||!eligible(investor)||investor.trust<55||cashOf(g,source)<o.amount+rates(t)[0]||Math.ceil(c.cash/2)!==o.amount){
    const text='「'+c.name+'」的出資安排未獲各方同意，沒有人動用資金。'
    const actors=[...new Set([k.id,player,via])]
    if(!record(g,{id:o.id+':declined',at:t,text,kind:'出資協商',actors,links:[o.id]},actors))throw refused()
    delete c.offer
    note(g,'企業',text)
    return
  }
  const id=o.id+':fund',text=(guest?guest.name+'以個人積蓄':investor.name+'代表共同帳')+
    '出資 '+money(o.amount)+' 給「'+c.name+'」，取得三分之一收益權。日常經營由'+k.name+'決定。'
  if(!transfer(g,{id,from:source,to:c.id,kind:'共同出資',cents:o.amount,text,benefit:source,
    links:[o.id,last(c).id],witnesses:[...new Set([via,k.id,player])]}))throw refused()
  c.shares.push({owner:source,units:50,...(guest?{}:{via})})
  delete c.offer
  statement(g,c,'新出資 '+money(o.amount)+'。',[id],undefined,[player])
  note(g,'企業',text)
}

// 分紅只用已實現且扣除往年損失的收益。分不到一分的尾差留給創業人。
function dividends(g:Game,c:Company,amount:number,source:string):Transfer[]{
  const shares=c.shares.slice(1).map(s=>({to:s.owner,cents:portion(c,s,amount)}))
  const remainder=amount-shares.reduce((sum,s)=>sum+s.cents,0)
  shares.unshift({to:c.shares[0].owner,cents:remainder})
  return shares.flatMap(({to,cents},i)=>cents?[{
    id:source+':dividend:'+i,from:c.id,to,cents,kind:'分紅',links:[source],witnesses:[c.manager],
    text:'「'+c.name+'」按約分紅 '+money(cents)+'，轉入'+(to===joint(g)?'共同帳':to===person(g)?'本人帳':relative(g,to).name+'的家屬帳')+'。'
  }]:[])
}

function annual(g:Game,c:Company){
  const t=g.w.t,k=relative(g,c.manager),[base]=rates(t)
  const id='business:year:'+c.id+':'+t,scale=Math.min(c.cash,12*base)
  const demand=Math.round((g.locals[orderMarket(c,t)].economy-50)/5)
  const margin=roll(g.w.seed,k.birth,t,851,71)-28+demand
  const sales=scale+Math.round(scale*(roll(g.w.seed,k.birth,t,852,100)+20)/100)
  const transition=away(c,t)?Math.ceil(scale*.08):0
  const profit=Math.round(scale*margin/100)-transition,cost=sales-profit
  const earned=c.retained+profit,distributed=Math.floor(Math.max(0,Math.min(earned,profit))/2)
  const details={witnesses:[c.manager],kind:'營業收付'}
  const txs:Transfer[]=[
    {...details,id:id+':sales',from:market,to:c.id,cents:sales,links:[last(c).id],text:'「'+c.name+'」年營收 '+money(sales)+'。'},
    {...details,id,from:c.id,to:market,cents:cost,links:[id+':sales'],text:'「'+c.name+'」營業成本及稅費 '+money(cost)+'。'},
    ...dividends(g,c,distributed,id)
  ]
  if(!transferBatch(g,txs))throw refused()
  c.retained=earned-distributed
  c.last=t
  delete c.offer
  const text='年營收 '+money(sales)+'，成本 '+money(cost)+'，'+(transition?'含轉向外地的運輸和接洽費 '+money(transition)+'，':'')+
    (profit<0?'虧損 ':'獲利 ')+money(Math.abs(profit))+'，已分紅 '+money(distributed)+'。'
  const report=statement(g,c,text,[...txs.map(tx=>tx.id),...(transition?[c.relocation!.source]:[])],{sales,cost,distributed,transition})
  const owner=stake(g,c)
  if(!owner)return
  // 到任與年度結算可能在同一半月。更新尚未答覆的退資報價，不另開第二張來文。
  const pending=g.agenda.some(q=>q.options[0]?.id==='business-保留-'+c.id)
  if(pending||g.orders['企業']==='逐案親議'||portion(c,owner,-profit)>=base)review(g,c,'年度結算',text)
  else if(g.orders.企業==='委託日常')delegated(g,'企業',report,c.manager,k.name+'交回「'+c.name+'」年報，依原約定結算。',[report])
}

// 本期基本週轉金隨物價調整。可分配的留存盈餘只取已實現且有現金支付的部分。
const distributable=(c:Company,t:number)=>Math.max(0,Math.min(c.retained,c.cash-rates(t)[0]))
// 申報只須知悉關聯，不要求持份或取得最新私帳。以當次衝突及企業共同辨識，換職後失效。
const filingId=(c:Company)=>c.overlap?.id+'#'+c.id
function voluntary(g:Game,c:Company):Choice[]{
  const s=stake(g,c)
  const choices:Choice[]=[]
  const risk=businessConflict(g,c)
  if(c.overlap&&!c.overlap.filed&&risk?.key===c.overlap.key&&
    full(g,c.overlap.id)&&reportedStatement(g,c)){
    choices.push({label:'提出迴避',action:{type:'business',mode:'提出迴避',id:filingId(c)},
      detail:risk.retained?'向原機關申報，回任時相關業務交由他人經手，交流地分工不變。':
        '向任職機關申報已知的親屬關係與權益，相關業務交由他人經手。既往紀錄保留。'})
  }
  if(!s||!full(g,last(c).id))return choices
  const account=s.via?'共同帳':'本人帳'
  const make=(mode:BusinessAction['mode'],detail:string,terms:Omit<Choice,'action'|'label'|'detail'>):Choice=>({
    action:{type:'business',mode,id:last(c).id},label:mode,detail,...terms
  })
  if(c.paused!==undefined)return choices
  const sum=distributable(c,g.w.t)
  if(sum>0&&portion(c,s,sum)>0)choices.push(make('商議分紅',
    '先留週轉金 '+money(rates(g.w.t)[0])+'，建議將留存盈餘中的 '+money(sum)+' 按份分配。',
    {forecast:'同意後'+account+' +'+money(portion(c,s,sum)),risk:'經營人可能不同意追加分紅。',
      disabled:risk?.text??(g.book.facts['business:request:'+c.id+':'+g.w.t]?'本期已經商議過。':undefined)}))
  const due=portion(c,s)
  if(due>0)choices.push(make('協議退資','按原約結算，交回所持 '+s.units+' 份。',
    {income:moneyFlow(account,cashOf(g,s.owner),due),next:'退出後不再參加分紅。'}))
  return choices
}

// 外地協議即日生效。只結束該企業在原任期內已不重疊的行業迴避，保留原件和其他分工。
function reviewLocalDuties(g:Game,c:Company,id:string){
  const p=me(g),t=g.w.t,market=orderMarket(c,t)
  if(stake(g,c)||visitBusinessBarred(g,p.id,market,c.field))return
  for(const retained of p.assignment?[false,true]:[false]){
    const post=posting(g,retained)
    if(post.seat===null||overlaps(c,g.w.seats[post.seat],market))continue
    const plans=g.w.businessPlans?.filter(a=>a.mode==='申報迴避'&&matches(a,post,t,c))
    if(!plans?.length)continue
    for(const plan of plans)for(const d of plan.duties)
      if(d.firm===c.id&&(d.through===undefined||d.through>=t))d.through=t-1
    register(g,c,id,retained,'協商退出')
  }
}
function register(g:Game,c:Company,id:string,retained:boolean,mode:'申報迴避'|'協商退出'='申報迴避'){
  const {seat,start,tour}=posting(g,retained)
  if(seat===null||start===undefined)return
  const plan:Arrangement={source:id,seat,start,tour,mode,duties:[duty(c,g.w.seats[seat],g.w.t,mode)]}
  ;(g.w.businessPlans??=[]).push(plan)
  if(!retained)confirmPlan(g,plan)
}
function settle(g:Game,c:Company,mode:BusinessAction['mode']){
  const t=g.w.t
  if(mode==='提出迴避'){
    const {retained}=businessConflict(g,c)!
    const id=filingId(c)+':filed',actors=[person(g),unit('任職機關')]
    const text=retained?'已向原機關申報「'+c.name+'」的家族權益，回任時迴避，交流地分工不變。':
      '已向任職機關申報「'+c.name+'」的家族權益，相關行業的工程、資源及推薦改交其他人。'
    if(!record(g,{id,at:t,kind:'迴避申請',text,actors,links:[c.overlap!.id],office:tenure(g.w,me(g))},actors))throw refused()
    c.overlap!.filed=id
    register(g,c,id,retained)
    note(g,'迴避',text)
    return
  }
  const s=stake(g,c)!,k=relative(g,c.manager),links=[last(c).id]
  const amount=mode==='商議分紅'?distributable(c,t):portion(c,s)
  if(mode==='商議分紅'){
    const id='business:request:'+c.id+':'+t
    const agreed=k.trust>=50&&c.cash-amount>=rates(t)[0]
    const text=agreed?'「'+c.name+'」出資各方同意追加分紅 '+money(amount)+'。':
      k.name+'希望為「'+c.name+'」保留週轉金，沒有同意追加分紅。'
    const actors=holders(g,c)
    if(!record(g,{id,at:t,kind:'分紅協議',actors,text,links},actors))throw refused()
    if(agreed){
      const txs=dividends(g,c,amount,id)
      if(!transferBatch(g,txs))throw refused()
      c.retained-=amount
      statement(g,c,text,txs.map(tx=>tx.id))
    }
    note(g,'企業',text+(agreed?'其中'+(s.via?'共同帳':'本人帳')+'實收 '+money(portion(c,s,amount))+'。':''))
    return
  }
  const id=last(c).id+':exit',text='按「'+c.name+'」原約退回 '+money(amount)+' 至'+(s.via?'共同帳':'本人帳')+'，不再參加後續分紅。'
  const actors=holders(g,c)
  if(!transfer(g,{id,from:c.id,to:s.owner,kind:'退資',cents:amount,text,links,witnesses:actors}))throw refused()
  c.retained-=Math.trunc(c.retained*s.units/total(c))
  c.shares=c.shares.filter(x=>x!==s)
  statement(g,c,text,[id],undefined,actors)
  note(g,'企業',text)
}

function reviewChoices(g:Game,c:Company):Option[]{
  const suffix='-'+c.id
  return [{id:'business-保留'+suffix,title:'暫時保留權益',detail:'維持原出資安排，日後可再協商。'},
    ...voluntary(g,c).map(({action,label,...terms})=>({id:'business-'+action.mode+suffix,title:label,...terms}))]
}
// 在收件和答覆之間，停業、退資和最新出資報告都可能使原提議失效。
export function businessReply(g:Game,id:string){
  const c=g.enterprise.firms.find(x=>id==='business-保留-'+x.id)
  return c&&stake(g,c)?reviewChoices(g,c):undefined
}
function review(g:Game,c:Company,title:string,body:string){
  const options=reviewChoices(g,c)
  const old=g.agenda.find(q=>q.options[0]?.id===options[0].id)
  const facts:Fact[]=[{key:'shareTerms',section:'position',label:'出資約定',value:last(c).rights},{key:'firmCash',label:'企業現金',value:money(c.cash)}]
  if(old){
    old.body+=body
    old.options=options
    old.facts=facts
  }else enqueue(g,'企業',c.name+' · '+title,body,options,facts)
}
export function businessResolve(g:Game,id:string){
  const first=g.agenda[0]?.options[0]?.id
  if(!first||!businessReply(g,first)?.some(o=>o.id===id&&!o.disabled))throw refused()
  const [,mode,...rest]=id.split('-'),c=g.enterprise.firms.find(x=>x.id===rest.join('-'))
  if(!c||!stake(g,c))throw refused()
  if(mode==='保留'){
    const text='「'+c.name+'」暫時維持約定的收益權。'
    const actors=holders(g,c)
    if(!record(g,{id:'business:keep:'+last(c).id+':'+g.w.t,at:g.w.t,kind:'出資協議',actors,text,links:[last(c).id]},actors))throw refused()
    note(g,'企業',text)
    return
  }
  const choice=voluntary(g,c).find(v=>v.action.mode===mode)
  if(!choice)throw refused()
  businessAction(g,choice.action)
}
export function businessAction(g:Game,a:BusinessAction){
  const result=businessSchema.safeParse(a)
  if(!result.success||g.ended)throw refused()
  const {mode,id,guest}=result.data
  if(mode==='商議創業'){
    const k=invited(g).find(k=>k.id===id)
    if(!k)throw refused()
    return discuss(g,k)
  }
  const funding=mode==='共同出資'||mode==='邀請合資'
  const c=g.enterprise.firms.find(c=>funding?c.offer?.id===id:mode==='提出迴避'?c.overlap&&filingId(c)===id:last(c).id===id)
  if(!c)throw refused()
  const choice=(funding?subscription(g,c):voluntary(g,c)).find(v=>v.action.mode===mode&&v.action.guest===guest)
  if(!choice||choice.disabled)throw refused()
  if(funding)return subscribe(g,c,guest?relative(g,guest as Actor):undefined)
  settle(g,c,mode)
}

export function syncEnterprise(g:Game){
  const f=home(g),t=g.w.t
  activate(g)
  for(const c of g.enterprise.firms){
    const owner=stake(g,c)
    const ex=owner?.via&&f.arrangement!.previous.find(e=>partnerId(f.id,e.partner)===owner.via)
    if(owner&&ex){
      const other=Math.floor(owner.units*(ex.children.length?(ex.guardian==='本人'?40:60):50)/100)
      const mine=owner.units-other
      c.shares=c.shares.filter(s=>s!==owner)
      c.shares.push({owner:person(g),units:mine},{owner:owner.via!,units:other})
      const text='依本局離婚協議，本人保留 '+mine+' 份、'+ex.partner.name+'分得 '+other+' 份。日後分紅分別入本人帳與前配偶的帳戶，經營人照舊。'
      statement(g,c,text,[last(c).id])
      review(g,c,'分戶後的收益權',text)
    }
    const risk=businessConflict(g,c),move=c.relocation
    if(move&&t>move.through&&!move.returned){
      const id=move.source+':return',actors=[person(g),c.id]
      const stopped=c.paused!==undefined||relative(g,c.manager).dead!==undefined
      if(!stopped)actors.push(c.manager)
      if(risk&&dutySeat(g.w,me(g)))actors.push(unit('任職機關'))
      const outcome=risk?.retained?'僅原職重疊，已向原機關申報，回任時迴避，交流地分工不變。':
        risk?.both?'交流地與原職都重疊，相關公務轉交他人，回任時仍須迴避。':
        risk?'目前分工重疊，相關公務轉交他人。':'目前分工未重疊。'
      const text='「'+c.name+'」外地接單協議期滿。'+(stopped?'企業暫停營業。':'恢復本地接單。')+outcome
      record(g,{id,at:t,kind:'業務重核',actors,text,links:[move.source],office:tenure(g.w,me(g))},actors)
      move.returned=id
      ;(c.adjustments??=[]).push(id)
      if(risk)register(g,c,id,risk.retained)
      if(risk?.both)register(g,c,id,true)
      note(g,'迴避',text)
    }
    if(!risk){delete c.overlap;continue}
    const report=reportedStatement(g,c)
    if(!report)continue
    const plan=currentPlan(g,c,risk.retained)
    // 交流期間可先向原機關申報，但只有回到同一任期才核定並交辦原職公務。
    const source=plan?.confirmed??(risk.retained&&plan?.mode==='申報迴避'?plan.source:undefined)
    if(source&&plan&&plan.mode!=='協商退出'){
      if(c.overlap?.key!==risk.key)c.overlap={key:risk.key,id:source,...(plan.mode==='隱瞞'?{}:{filed:source})}
      continue
    }
    if(c.overlap?.key===risk.key)continue
    const id='business:risk:'+c.id+':'+t,actors=[person(g)]
    const text=c.name+' · '+risk.text
    record(g,{id,at:t,kind:'業務重疊',text,actors,office:tenure(g.w,me(g)),links:[report.id]},actors)
    c.overlap={id,key:risk.key}
    if(owner)review(g,c,'分管範圍變動',text)
  }
}
export function enterpriseTick(g:Game){
  const t=g.w.t,e=g.enterprise
  if(e.through!==undefined&&e.through>=t)return
  syncEnterprise(g)
  if(t%24===11){
    for(const k of invited(g)){
      if(roll(g.w.seed,k.birth,t,853,100)<(k.job==='店務'?55:16))establish(g,k)
    }
  }
  for(const c of e.firms){
    if(c.paused!==undefined)continue
    if(relative(g,c.manager).dead!==undefined){
      c.paused=t
      const text='經營人去世，暫停營業，原有權益留待清理。'
      statement(g,c,text,[last(c).id])
      if(stake(g,c))review(g,c,'經營人異動',text)
    }else if(t>=c.last+24)annual(g,c)
  }
  // 本期才收到獨資開業或年報時，同期就能申報，不要求額外推進。
  if(e.firms.some(c=>!c.overlap&&last(c).at===t&&full(g,last(c).id)))syncEnterprise(g)
  e.through=t
}
export function enterpriseView(g:Game){
  const t=g.w.t
  const contacts=invited(g).map(k=>({id:k.id,label:k.role+' '+k.name,
    disabled:g.book.facts[conversation(g,k)]?'這半月已商議過。':k.id.startsWith('officer:')?'有公職經歷，須另查從業限制。':undefined}))
  const firms=g.enterprise.firms.flatMap(c=>{
    const lines=c.statements.flatMap(s=>{
      const k=full(g,s.id)
      return k?[{s,k}]:[]
    })
    const newest=lines.at(-1)
    if(!newest)return []
    const {s,k}=newest,reported={...c,cash:s.cash,shares:s.shares},owner=stake(g,reported),r=lines.findLast(l=>l.s.result)?.s
    const arrangements=(g.w.businessPlans??[]).filter(a=>a.confirmed&&a.duties.some(d=>d.firm===c.id)&&full(g,a.confirmed))
    const records=[...(c.adjustments??[]),...arrangements.map(a=>a.confirmed!)].flatMap(id=>{
      const entry=full(g,id),fact=g.book.facts[id]
      return entry?[{at:fact.at,date:date(fact.at),kind:fact.kind,text:entry.text}]:[]
    })
    const history=[...records,...lines.toReversed().map(({s,k})=>({
      at:s.at,date:date(s.at),kind:k.at===s.at?'經營':date(k.at)+' 得知',text:k.text
    }))].sort((a,b)=>b.at-a.at)
    const risk=businessConflict(g,c),plan=currentPlan(g,c,risk?.retained)
    const arrangement=arrangements.at(-1)
    const action=risk?.retained&&plan?full(g,plan.confirmed??plan.source):
      arrangement&&full(g,arrangement.confirmed!)
    const assigned=action?date(action.at)+' · '+(risk?.retained&&plan?.confirmed?'原職紀錄，交流地分工不變。':'')+action.text:undefined
    const move=away(c,t),exited=!owner&&lines.some(l=>l.s.shares.some(a=>a.owner===person(g)||a.owner===joint(g)))
    const reportedNow=!!c.overlap?.filed||!!move&&plan?.mode==='協商退出'
    return [{id:c.id,name:c.name,manager:c.manager,rights:s.rights,cash:s.cash/100,asOf:date(s.at),heard:date(k.at),
      managerName:relative(g,c.manager).name,assigned,
      place:placeName(c.place,s.at),field:scope(c).join('、'),conflict:risk?.text,
      relocation:move&&full(g,move.source)?date(move.from)+' 至 '+date(move.through)+' 僅在'+placeName(move.market,t)+'接單，期滿重核。':undefined,
      amount:owner?portion(reported,owner)/100:undefined,reported:reportedNow,exited,
      annual:r?.result?{date:ym(r.at),sales:r.result.sales/100,cost:r.result.cost/100,
        profit:(r.result.sales-r.result.cost)/100,distributed:r.result.distributed/100,transition:(r.result.transition??0)/100}:undefined,
      history,choices:[...subscription(g,reported),...voluntary(g,reported)]}]
  })
  return {contacts,firms,joint:cashOf(g,joint(g))/100,year:t<registration?'家庭副業':'家族企業',order:g.orders['企業']}
}
export type EnterpriseView=ReturnType<typeof enterpriseView>
