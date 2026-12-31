import {z} from 'zod'
import {delegated} from './orders.ts'
import data from '../../data/scenarios/ventures.json' with {type:'json'}
import type {Decision,Option} from './api.ts'
import {propose} from './deals.ts'
import {orderMarket,representationBarred} from './enterprise.ts'
import {beforeDeath,estateBusinessRecord,estateCredit,estateKin,estateLiving,estateSuccessors} from './estate.ts'
import {family,firm,knownOriginal,officer,record,tenure,unit,type Actor} from './events.ts'
import {money,moneyFlow,rates} from './family.ts'
import {cashOf,contractor,transfer,transferBatch,type Trader,type Transfer} from './finance.ts'
import {targets,type RequestTarget} from './influence.ts'
import type {Kin} from './kin.ts'
import type {Game} from './life.ts'
import {holder,placeName,places,prefecture,province,regionKey,type Seat} from './officials.ts'
import {detained} from './officials/model.ts'
import {home,me} from './society.ts'
import {age,dayLabel,firstDay,limit,roll,year,ym} from './time.ts'
import {topicOf} from './works.ts'

type Owner={owner:Actor;units:number}
type Direction='守成'|'技改'|'擴張'
type Industry={place:number;field:string}
type Company=Industry&{
  id:Actor;name:string;from:number;manager:Actor;owners:Owner[];kind:'獨資'|'合夥'|'有限責任'
  debt:number;retained:number;direction:Direction;order:number;last:number;closed?:number
  continuation?:{cash:number;source:string};claim?:number
  source:string;request?:string;requestEntry?:string;lastBid?:number;lastContact?:number
}
type Employment=Industry&{id:Actor;name:string;from:number;source:string;pay:number;family:boolean;until?:number;lastBid?:number}
type Entry={at:number;text:string;source?:string}
type Review={id:string;firm:Actor;reason:string}
export type Ventures={
  serial:number;firms:Company[];jobs:Employment[];records:Entry[];pending:Review[];through?:number
  division?:{partner:Actor;at:number;accepted:boolean;source:string}
  reports:number[];approval?:{seat:number;due:number;source:string;granted?:boolean};succession?:number;after?:number
  deferredReports?:number[];reminded?:number
}
export const newVentures=():Ventures=>({serial:0,firms:[],jobs:[],records:[],pending:[],reports:[]})
const modes=['分帳','創業','合夥','投資','受聘','家業','變相經營','辭任','申報','請准','守成','技改','擴張','競標','借款','還本',
  '公開接洽','私下請託','增資','交棒','退出'] as const
export const venturesSchema=z.strictObject({
  type:z.literal('ventures'),mode:z.enum(modes),id:z.string().min(1).max(160),at:z.int().nonnegative(),version:z.int().nonnegative()
})
export type VenturesAction=z.infer<typeof venturesSchema>
type Mode=VenturesAction['mode']
type Choice={label:string;description:string;action:VenturesAction}
type Risk='一般'|'待核'|'衝突'|'須核准'
type ReviewResult={risk:Risk;reason:string;until?:number;report?:boolean}
type PastWork={employer:Actor;source:string}
type Offer=Industry&{label:string;mode:Mode;affiliate?:number;caseWork?:boolean;manager?:Actor;company?:Actor;former?:PastWork}
type Contact={id:number;target:RequestTarget}
type Reply=Pick<Option,'detail'|'cost'|'income'|'next'|'risk'>
type Plan=Choice&{offer?:Offer;company?:Company;contact?:Contact;next?:Kin;reply?:Reply}
export type VenturesView={summary:string;detail:string[];records:Entry[];options:Choice[]}
const invalid=()=>Error('請重新核對手上資金、任職狀態及本次企業提案。')
const mine=(g:Game)=>officer(me(g).id)
const household=(g:Game)=>family(me(g).id)
const book=(g:Game)=>g.ventures
const market=unit('市場')
const bank=unit('商業貸款')
const total=(shares:Owner[])=>shares.reduce((sum,item)=>sum+item.units,0)
const units=(c:Company,owner:Actor)=>c.owners.find(o=>o.owner===owner)?.units??0
const amount=(n:number)=>Number.isSafeInteger(n)&&n>0
const portion=(n:number,u:number,all:number)=>Number(BigInt(n)*BigInt(u)/BigInt(all))
const wallet=(g:Game,c:Company)=>g.finance.traders.find(t=>t.id===c.id)!
const value=(g:Game,c:Company)=>wallet(g,c).cash-c.debt
const active=(g:Game)=>book(g)?.firms.filter(c=>c.closed===undefined)??[]
const job=(g:Game)=>book(g)?.jobs.findLast(a=>a.until===undefined)
const worker=(g:Game,id:Actor)=>g.kin.people.find(k=>k.id===id)
const adults=(g:Game)=>g.kin.people.filter(k=>k.dead===undefined&&k.role!=='前配偶'&&age(k.birth,g.w.t)>=18&&
  k.id.startsWith('kin:')&&!/幹部|機關|公務|在學|學齡/.test(k.job))
const spendFrom=(g:Game,n:number)=>!home(g).spouse&&cashOf(g,mine(g))<n?household(g):mine(g)
function spendPreview(g:Game,n:number){
  const from=spendFrom(g,n)
  return moneyFlow(from===mine(g)?'本人帳':'共同帳',cashOf(g,from),-n)
}
const currentDay=(t:number)=>dayLabel(firstDay(t))
const applied=(rule:keyof typeof data.rules,t:number)=>currentDay(t)>=data.rules[rule].from
function exit(g:Game){
  const p=me(g)
  if(p.seat!==null||p.awaitingPost)return
  if(p.departure&&p.departure.at<=g.w.t&&['辭職','提前退休','退休','病退','開除'].includes(p.departure.reason))return p.departure
  if(p.resigned!==undefined&&p.resigned<=g.w.t)return {at:p.resigned,reason:'辭職' as const}
}
function posts(g:Game){
  const p=me(g),end=exit(g)?.at??g.w.t+1
  const start=applied('resignation',end)&&exit(g)?.reason==='辭職'?end-72:end-1
  const duties=[...p.terms,...p.tours.map(t=>({seat:t.seat,from:t.from,to:t.until,tour:true}))]
  return duties.filter(d=>d.from<end&&(d.to??Infinity)>start).map(d=>{
    const seat=g.w.seats[d.seat],tour='tour' in d
    return {seat,tour,from:Math.max(d.from,start),to:Math.min(end,d.to??end)}
  })
}
function leading(a:Seat,at:number){
  return a.chief||!!a.committee||/副縣長|副市長|副書記/.test(a.title)||applied('current',at)&&a.grade>=3
}
function supervisionExit(g:Game){
  const profiles=(g as Game&{inspectionCareer?:{profiles:Record<number,{terms:{until?:number;kind:string;qualified:boolean}[]}>}})
    .inspectionCareer?.profiles
  return profiles?.[me(g).id]?.terms.findLast(p=>p.kind==='國家監察'&&p.qualified&&p.until!==undefined&&
    p.until<=g.w.t&&applied('supervisor',p.until))?.until
}
const inside=(target:number,origin:number)=>target===origin||prefecture[target]===origin||province[target]===origin
// 核實原任期及實際承辦的地方。帶教席只證明交流範圍，不把職位級別授予借調者。
export function ventureRestriction(g:Game,offer:Industry&{mode:Mode;affiliate?:number;caseWork?:boolean;former?:PastWork}):ReviewResult{
  const p=me(g),t=g.w.t,left=exit(g),prior=posts(g)
  const ordinary:ReviewResult={risk:'一般',reason:'按已核任期與業務範圍未見本項從業限制。'}
  if(!left){
    if(p.seat===null)return {risk:'待核',reason:'離開原職尚未辦妥離開公職的交接。'}
    if(applied('old',t)||applied('temporary',t)&&!g.w.seats[p.seat].party)
      return {risk:'衝突',reason:'仍在公職，親自營業、領取經營報酬或假他人名義經營將留下違規線索。'}
    return {risk:'待核',reason:'尚在職，適用的兼業規定待核，經營行為會留下利益衝突線索。'}
  }
  const former=supervisionExit(g)
  if(offer.caseWork&&former!==undefined&&t<former+72)
    return {risk:'衝突',reason:'離任監察官未滿三年，這項案件業務與原監察工作有利益衝突。',until:former+72}
  if(left.reason==='開除'||!prior.length||!applied('temporary',left.at))
    return {risk:'待核',reason:'原身分或該年代適用的從業規定待核，保留經營紀錄。'}
  if(!applied('old',left.at)){
    if(left.reason==='辭職'&&t<left.at+48&&offer.mode==='受聘'&&offer.affiliate!==undefined&&
      prior.some(a=>!a.tour&&!a.seat.party&&a.seat.id===offer.affiliate)){
      const auth=book(g)?.approval
      if(auth?.seat!==offer.affiliate||!auth.granted)
        return {risk:'須核准',reason:'辭職後兩年內到原機關所屬企業任職，須先取得原任免機關批准。',until:left.at+48}
    }
    return ordinary
  }
  const leader=prior.some(a=>!a.tour&&leading(a.seat,left.at))
  const until=left.at+(leader?72:48)
  if(t>=until)return ordinary
  const report=left.reason==='辭職'&&applied('resignation',left.at)
  const signing=offer.former&&g.book.facts[offer.former.source]
  const related=prior.find(({seat,from,to,tour})=>{
    if(signing?.kind==='簽辦'&&signing.office?.holder===mine(g)&&signing.office.seat===seat.key&&signing.at<to&&
      (signing.at>=from||!tour&&signing.office.from===p.terms.findLast(term=>term.seat===seat.id)?.from))return true
    if(!inside(offer.place,seat.place))return false
    if(!tour&&seat.chief||seat.field===offer.field)return true
    return g.works.some(v=>v.place===offer.place&&v.from<to&&(v.done??Infinity)>=from&&topicOf(v).field===offer.field&&
      ([v.executor,v.manager,v.author,v.original].includes(p.id)||v.transfers?.some(([at,manager,executor])=>
        at>=from&&at<to&&(manager===p.id||executor===p.id))))
  })
  if(related)return {risk:'衝突',until,report,reason:'原任'+placeName(related.seat.place,related.from)+' · '+
    related.seat.title+(related.tour?'交流期間':'')+'經手相關業務，從業限制至 '+ym(until)+'。'}
  return {...ordinary,until,report}
}

const key=(g:Game)=>'venture-'+me(g).id+'-'+g.w.t+'-'+book(g).serial
function entry(g:Game,kind:string,text:string,place:number,others:Actor[]=[],links:string[]=[],risk?:Risk){
  const p=me(g),id=key(g),actors=[...new Set([mine(g),...others])]
  const conflict=risk==='衝突'||risk==='須核准'
  const issue=conflict?'違規經商':risk==='待核'?'利益衝突':undefined
  const refs=[...new Set(links)]
  const fact={id,at:g.w.t,kind:issue??kind,place:regionKey(place),actors,links:refs,text,subject:p.id,office:tenure(g.w,p),
    ...(issue?{issue:issue as '違規經商'|'利益衝突'}:{}),...(conflict?{conduct:{role:'經營' as const}}:{})}
  const day=Math.max(firstDay(g.w.t),...refs.map(ref=>g.book.facts[ref]?.day??0))
  if(!record(g,day>firstDay(g.w.t)?{...fact,day}:fact,actors))throw invalid()
  book(g).records.push({at:g.w.t,text,source:id})
  book(g).serial++
  return id
}
function knownFamilies(g:Game){
  return g.enterprise.firms.filter(c=>c.paused===undefined&&worker(g,c.manager)?.dead===undefined&&
    c.statements.some(st=>knownOriginal(g,mine(g),st.id)))
}
function offers(g:Game){
  const p=me(g),t=g.w.t,day=currentDay(t),rows:Offer[]=[],prior=posts(g).findLast(a=>!a.tour)?.seat
  const place=prior?.place??p.home,field=prior?.field??data.business.atHome
  const away=places.find(a=>province[a.id]!==province[place])!.id
  const other=field===data.business.remote?data.business.atHome:data.business.remote
  const occupied=!!job(g)||active(g).some(c=>c.manager===mine(g))
  const partners=adults(g).sort((a,b)=>b.trust-a.trust||a.birth-b.birth)
  if(!exit(g)){
    if(p.seat!==null&&!occupied){
      for(const c of knownFamilies(g))if(!representationBarred(g,c))rows.push({mode:'變相經營',label:'以親屬名義掌管「'+c.name+'」',
        place:c.place,field:c.field,company:c.id,manager:c.manager})
      if(partners[0]&&day>=data.opening.sole)rows.push({mode:'變相經營',label:'借'+partners[0].role+
        '名義實際開店',place,field,manager:partners[0].id})
    }
    return rows
  }
  if(!occupied){
    if(day>=data.opening.sole){
      rows.push({mode:'創業',label:'自資開業',place,field},{mode:'創業',label:'異地創業',place:away,field:other})
      if(day>=data.opening.partner)for(const k of partners.slice(0,2))
        rows.push({mode:'合夥',label:'與'+k.name+'合夥開業',place:p.home,field:other,manager:k.id})
    }
    rows.push({mode:'受聘',label:'受聘本地企業',place,field},{mode:'受聘',label:'受聘外地商行',place:away,field:other})
    const retired=exit(g)!
    // 只向當時親簽且知道對方身分的人顯示原企業，不把別人的關說或傳聞列入履歷。
    const represented=new Set<Actor>()
    for(let i=g.deals.rows.length-1;i>=0&&represented.size<3;i--){
      const d=g.deals.rows[i],r=d.target
      if(d.actor!==p.id||d.signedBy!==p.id||!d.disposition||!d.proposed||r.kind==='人事推薦'||
        represented.has(d.partner)||!knownOriginal(g,mine(g),d.disposition)||!knownOriginal(g,mine(g),d.proposed)||
        g.book.facts[d.disposition].at>=retired.at)continue
      const employer=g.finance.traders.find(c=>c.id===d.partner&&c.account&&c.trust>=45)
      if(!employer)continue
      const field=r.work===undefined?r.field:topicOf(g.works[r.work]).field
      if(!field)continue
      represented.add(employer.id)
      rows.push({mode:'受聘',label:'受聘原業務企業「'+employer.name+'」',place:employer.place,field,
        former:{employer:employer.id,source:d.disposition}})
    }
    if(prior&&!prior.party&&retired.reason==='辭職'&&applied('temporary',retired.at)&&!applied('old',retired.at))
      rows.push({mode:'受聘',label:'受聘原機關所屬服務企業',place,field,affiliate:prior.id})
    if(supervisionExit(g)!==undefined)
      rows.push({mode:'受聘',label:'受聘原監察業務相對方的案件顧問',place,field:'案件諮詢',caseWork:true})
    for(const c of knownFamilies(g))rows.push({mode:'家業',label:'承接「'+c.name+'」的經營決策',
      place:c.place,field:c.field,company:c.id,manager:c.manager})
  }
  if(day>=data.opening.limited&&!active(g).some(c=>c.kind==='有限責任'))
    rows.push({mode:'投資',label:'參股異地企業',place:away,field:other})
  return rows
}
function counterpart(g:Game,c:Company):Contact|undefined{
  const p=me(g),t=g.w.t,recent=(at:number)=>t-48<=at&&at<=t
  const ids=new Set([...g.circle.filter(x=>x.times>0&&x.respect>=35&&recent(x.last)).map(x=>x.id),
    ...p.links.filter(([at,k])=>k!=='競逐'&&recent(at)).map(l=>l[2])])
  for(const id of ids){
    const actor=g.w.people[id]
    if(!actor||actor.seat===null||actor.id===p.id||id===g.w.spouse||holder(g.w,g.w.seats[actor.seat],false)!==actor)continue
    const target=targets(g,id).find(r=>r.place===c.place&&(r.kind==='資源分配'||r.kind==='工程驗收'))
    if(target)return {id,target}
  }
}
function capital(g:Game,o:Offer){
  const unit=rates(g.w.t)[0]
  return o.mode==='創業'||o.mode==='合夥'||o.mode==='投資'||o.mode==='變相經營'&&!o.company?unit*(o.mode==='創業'?2:1):0
}
function able(g:Game){
  const p=me(g)
  return !p.death&&!detained(p,g.w.t)&&book(g)?.succession===undefined
}
function reportDue(g:Game){
  const left=exit(g)
  if(!left||left.reason!=='辭職'||!applied('resignation',left.at))return false
  const leader=posts(g).some(a=>!a.tour&&leading(a.seat,left.at))
  return g.w.t<left.at+(leader?72:48)&&!book(g).reports.includes(year(g.w.t))
}
// 12 月上半月提醒。若到期才完成交接，或拘束使最後申報時段不可用，按年度留待能收件時補報。
function reportNotice(g:Game){
  const b=book(g),t=g.w.t
  if(!b||!able(g))return
  if(b.deferredReports?.length)return b.deferredReports[0]
  if(t%24===22&&b.reminded!==year(t)&&reportDue(g))return year(t)
}
function report(g:Game,y:number,submitted:boolean){
  const b=book(g)
  const refs=[...b.jobs,...b.firms].filter(x=>year(x.from)<=y).map(x=>x.source)
  if(submitted){
    entry(g,'從業報告',y+' 年度從業情況已送原機關，另待核實。',me(g).home,[unit('原機關')],refs)
    b.reports.push(y)
  }else entry(g,'逾期報告',y+' 年度從業報告在可申報期限內未送交，交由原機關核查。',
    me(g).home,[unit('原機關')],refs,'待核')
  if(b.deferredReports?.[0]===y)b.deferredReports.shift()
}
// 離職者不得把配偶的共同積蓄直接記成個人出資。雙方議定各自支配等額款項才改帳。
function division(g:Game){
  const f=home(g),p=me(g),d=book(g).division,base=rates(g.w.t)[0]
  const partner=g.kin.people.find(k=>k.role==='配偶'&&k.dead===undefined)
  if(!exit(g)||!f.spouse||!partner||job(g)||active(g).some(c=>units(c,mine(g)))||
    d?.partner===partner.id&&(d.accepted||d.at+12>g.w.t)||cashOf(g,mine(g))>=2*base)return
  return {partner,cents:2*base,agreed:f.arrangement!.trust>=55&&partner.trust>=55&&
    f.cash-f.debt-(f.unpaid??0)>=5*base,place:p.home}
}
function divideSavings(g:Game){
  const q=division(g)
  if(!q)throw invalid()
  const {partner,cents,agreed,place}=q,t=g.w.t,id=key(g)
  const txs:Transfer[]=[mine(g),partner.id].map((to,i)=>({from:household(g),to,id:id+'/share-'+i,
    kind:'協議分帳',cents,text:'經夫妻雙方同意，從共同積蓄撥 '+money(cents)+' 給'+(i?partner.name:me(g).name)+'個人支配。'}))
  if(agreed&&!transferBatch(g,txs))throw invalid()
  const text=agreed?'夫妻議定各自分得 '+money(cents)+'。經營盈虧按往後實際出資歸屬，配偶另保留個人積蓄。':
    partner.name+'希望保留共同積蓄，沒有同意分帳。半年後可再談。'
  const source=entry(g,'開業商議',text,place,[partner.id],agreed?txs.map(x=>x.id):[])
  book(g).division={partner:partner.id,accepted:agreed,at:t,source}
}
function plans(g:Game){
  const options:Plan[]=[],t=g.w.t,b=book(g),[base]=rates(t)
  if(!b||!able(g))return options
  const add=(mode:Mode,id:string,label:string,description:string,extra:Partial<Plan>={})=>{
    options.push({label,description,action:{type:'ventures',mode,id,at:t,version:b.serial},...extra})
  }
  const q=division(g)
  if(q)add('分帳',q.partner.id,'商量創業資金','和'+q.partner.name+'商議，各從共同帳分得 '+money(q.cents)+' 自行支配，扣除債務後至少留一個月基準薪資。雙方同意才撥付，開業另辦。')
  if(reportDue(g))add('申報','annual','報告本年度從業情況','向原機關提交任職、出資與經營紀錄，已報告仍另核是否合規。')
  for(const offer of offers(g)){
    const {mode,place,field}=offer,id=[mode,place,field,offer.affiliate??offer.company??offer.manager??offer.former?.employer??''].join('/')
    const n=capital(g,offer),check=ventureRestriction(g,offer)
    if(n&&cashOf(g,spendFrom(g,n))<n)continue
    if(check.risk==='須核准'&&!b.approval)add('請准',id,'請原任免機關核准受聘',check.reason,{offer})
    const cost=n?(mode==='創業'?'開辦出資':'談妥後出資')+' · '+spendPreview(g,n)+(mode==='合夥'?'，對方同額出資，按約分擔無限責任':
      mode==='投資'?'，取得四分之一股權，限出資額承擔風險':'，自負經營盈虧與債務'):
      offer.company?'親屬仍處理收支，原有股權不變':'受聘後每月報酬 '+money(base)+'，存入本人帳'
    const warning=check.risk==='衝突'||check.risk==='須核准'?'冒險 · ':''
    const previous=offer.former?'原經手事項 · '+g.book.facts[offer.former.source].text:''
    add(mode,id,warning+offer.label,placeName(place,t)+' · '+field+'。'+cost+'。'+previous+check.reason,{offer})
  }
  const position=job(g)
  if(position){
    add('辭任',position.id,'辭去「'+position.name+'」職務','結束受聘或家族委任，保留既有收付和從業原件。')
    const c=position.family&&g.enterprise.firms.find(f=>f.id===position.id)
    if(c&&!representationBarred(g,c)&&c.paused===undefined&&worker(g,c.manager)?.dead===undefined&&bidReady(t,c.lastBid??position.lastBid,c.cash)){
      const place=orderMarket(c,t),risk=ventureRestriction(g,{mode:'競標',place,field:c.field})
      add('競標',c.id,'代「'+c.name+'」爭取訂單',placeName(place,t)+' · 經營人同意才投標。'+bidTerms(base)+'委任訂單本期依約交貨，盈虧歸原出資人。'+risk.reason)
    }
  }
  for(const c of active(g)){
    const self=mine(g),cash=wallet(g,c).cash
    if(!units(c,self))continue
    const one=(mode:Mode,detail:string,terms:Omit<Reply,'detail'>={})=>{
      const text=detail+(terms.cost?'支出 · '+terms.cost+'。':'')+(terms.income?'入帳 · '+terms.income+'。':'')+(terms.next??'')+(terms.risk??'')
      add(mode,c.id,c.name+' · '+mode,text,{company:c,reply:{detail,...terms}})
    }
    if(c.manager===self){
      for(const next of adults(g).slice(0,3))add('交棒',c.id+'/'+next.id,'請'+next.name+'接掌「'+c.name+'」',
        '須由接班人同意，只移交經營權，本人的出資與債務仍按約保留。',{company:c,next})
      for(const next of ['守成','技改','擴張'] as const)if(c.direction!==next&&cash>=(next==='守成'?0:base)){
        if(next==='守成')one(next,'減少風險，保留週轉。')
        else one(next,'改變營運方向。',{cost:moneyFlow('企業現金',cash,-base),risk:'年度成本和競爭結果可能變動。'})
      }
      if(bidReady(t,c.lastBid,cash,c.order))one('競標',bidTerms(base)+'交貨收入和成本列入下期年報。'+
        ventureRestriction(g,{mode:'競標',place:c.place,field:c.field}).reason)
      if(!c.debt)one('借款','向銀行借款供營業週轉。',{income:moneyFlow('企業現金',cash,base*2),next:'企業負債 +'+money(base*2)+'，年息按 6% 試算，獨資退出時先清償。'})
      if(c.lastContact!==t&&cash>=base){
        one('公開接洽','付費參加當地產銷對接會，不附帶交換公務決定的條件。',{cost:moneyFlow('企業現金',cash,-Math.ceil(base/5))})
        const request=!c.request&&counterpart(g,c)
        if(request){
          const r=request.target,id=[c.id,request.id,r.kind,r.field??r.work].join('/')
          add('私下請託',id,c.name+' · 私下請託','向'+g.w.people[request.id].name+'提出「'+r.label+
            '」，承諾由企業先給付 '+money(base)+'。對方可拒絕，承諾、付款和關說另行查核。',{company:c,contact:request})
        }
      }
    }
    // 交棒只移交經營職權。獨資人仍可補虧、清償；合夥及有限責任股東不能擅用其他出資人的錢。
    if(c.kind==='獨資'&&cashOf(g,spendFrom(g,base))>=base)
      one('增資','補足週轉金。',{cost:spendPreview(g,base),income:moneyFlow('企業現金',cash,base),next:'企業負債仍按原帳清償。'})
    if(c.debt&&cash&&(c.manager===self||c.kind==='獨資'))
      one('還本','優先清償借款，不動用家屬的帳戶。',{cost:moneyFlow('企業現金',cash,-Math.min(cash,c.debt)),next:'企業剩餘負債 '+money(Math.max(0,c.debt-cash))+'。'})
    if(!c.request&&value(g,c)>=0&&(!c.order||c.owners.length>1)){
      const due=redemption(g,c)
      one('退出','按淨資產結算本人持份。',{income:due?moneyFlow('本人帳',cashOf(g,self),due):undefined,
        next:(due?'':'本次無餘款可退。')+(c.owners.length===1?'清償企業負債後停業。':'由其餘股東接續。')})
    }
  }
  return options
}

// 新事業使用企業本身的帳戶。個人只持份，企業現金不再計入個人存款。
function establish(g:Game,o:Offer){
  const t=g.w.t,b=book(g),amount=capital(g,o),self=mine(g),from=spendFrom(g,amount)
  const partner=o.mode==='合夥'?worker(g,o.manager!):undefined
  if(o.mode==='變相經營'&&o.manager&&worker(g,o.manager)!.trust<55){
    entry(g,'開業商議','親屬拒絕借名，未開業也未出資。',o.place,[o.manager])
    return
  }
  if(partner&&(partner.trust<55||cashOf(g,partner.id)<amount)){
    entry(g,'合夥商議',partner.name+'暫不參與合夥，出資尚未成立。',o.place,[partner.id])
    return
  }
  const investor=o.mode==='投資'?contractor(g,o.place,true).id:partner?.id
  if(o.mode==='投資'&&cashOf(g,investor!)<amount*3){
    entry(g,'投資商議','對方未能備妥出資，本次參股未成。',o.place,[investor!])
    return
  }
  const id=firm(key(g)),other=investor===undefined?0:partner?500_000:750_000
  const name=data.names[roll(g.w.seed,me(g).id,t,1851+b.firms.length,data.names.length)]+
    data.business.operations[b.firms.length%data.business.operations.length]
  const account:Trader={id,name,cash:0,place:o.place,trust:55,leverage:0}
  const owners:Owner[]=[{owner:self,units:1_000_000-other}]
  if(investor)owners.push({owner:investor,units:other})
  const risk=ventureRestriction(g,o),source=key(g),text=o.label+' · '+name+'，'+(from===self?'本人帳':'共同帳')+'出資 '+money(amount)+'。'+risk.reason
  const actors=[...new Set([self,id,...(o.manager?[o.manager]:[])])]
  const txs:Transfer[]=[{id:source+'/capital',kind:'企業出資',from,to:id,cents:amount,text,witnesses:actors}]
  if(investor)txs.push({id:source+'/partner',kind:'企業出資',from:investor,to:id,cents:amount*(partner?1:3),
    text:'共同出資人按約投入「'+name+'」。',witnesses:[self]})
  if(g.finance.traders.some(c=>c.id===id)||g.book.facts[source])throw invalid()
  g.finance.traders.push(account)
  try{if(!transferBatch(g,txs))throw invalid()}catch(error){g.finance.traders.pop();throw error}
  entry(g,'事業開辦',text,o.place,actors,txs.map(tx=>tx.id),risk.risk)
  b.firms.push({id,name,from:t,manager:o.mode==='投資'?investor!:self,owners,kind:partner?'合夥':investor?'有限責任':'獨資',
    place:o.place,field:o.field,debt:0,retained:0,direction:'守成',order:0,last:t,source})
}
function hired(g:Game,o:Offer){
  const t=g.w.t,risk=ventureRestriction(g,o)
  const relative=o.company?g.enterprise.firms.find(c=>c.id===o.company):undefined
  if(relative&&(worker(g,relative.manager)?.trust??0)<50){
    entry(g,'委任商議','「'+relative.name+'」仍由家人經營，本次未委任。',o.place,[relative.manager])
    return
  }
  const affiliate=o.affiliate===undefined?undefined:firm('venture-employer-'+o.affiliate)
  if(affiliate&&!g.finance.traders.some(c=>c.id===affiliate))
    g.finance.traders.push({id:affiliate,name:'原機關所屬服務企業',place:o.place,cash:0,trust:55,leverage:0})
  const employedBy=affiliate??o.former?.employer
  const employer=relative??(employedBy?g.finance.traders.find(c=>c.id===employedBy)!:contractor(g,o.place,true))
  const name=employer.name
  const text=o.label+'。'+(relative?'本人決定經營方向，親屬仍負責日常收付。':'薪酬按月支付。')+risk.reason
  const refs=relative?[relative.statements.at(-1)!.id]:[]
  if(o.former)refs.push(o.former.source)
  if(o.affiliate!==undefined&&book(g).approval?.seat===o.affiliate)refs.push(book(g).approval!.source)
  const source=entry(g,'企業任職',text,o.place,[employer.id,...(relative?[relative.manager]:[])],refs,risk.risk)
  book(g).jobs.push({id:employer.id,name,from:t,place:o.place,field:o.field,family:!!relative,source,pay:relative?0:rates(t)[0]})
}
const redemption=(g:Game,c:Company)=>portion(value(g,c),units(c,mine(g)),total(c.owners))
function quit(g:Game,c:Company){
  const self=mine(g),due=redemption(g,c),source=key(g)
  const only=c.owners.length===1,rows:Transfer[]=[]
  if(only&&c.debt)rows.push({id:source+'/debt',from:c.id,to:bank,cents:c.debt,kind:'企業還本',text:'停業清償借款。'})
  if(due)rows.push({id:source+'/cash',from:c.id,to:self,cents:due,kind:'退資',text:'結算「'+c.name+'」持份。'})
  if(rows.length&&!transferBatch(g,rows))throw invalid()
  c.owners=c.owners.filter(o=>o.owner!==self)
  if(only){c.debt=0;c.closed=g.w.t}else if(c.manager===self)c.manager=c.owners[0].owner
  entry(g,'企業退資','退出「'+c.name+'」，本人帳收回 '+money(due)+'。',c.place,[c.id],[c.source,...rows.map(x=>x.id)])
  book(g).pending=book(g).pending.filter(a=>a.firm!==c.id)
}
function solicitation(g:Game,c:Company,{id,target}:Contact){
  const d=propose(g,{place:c.place,partner:c.id,actor:id,target,started:'對方接洽',form:'現金',benefit:officer(id),
    cents:rates(g.w.t)[0],demand:'先付款'})
  c.lastContact=g.w.t
  if(!d){
    entry(g,'商務接洽','對方未承接「'+c.name+'」的請求。',c.place,[c.id],[c.source])
    return
  }
  c.request=d.id
  const text='經由舊識向'+g.w.people[id].name+'提出「'+target.label+'」的利益交換，結果未定。'
  c.requestEntry=entry(g,'政商往來',text,c.place,[c.id,officer(id)],[c.source,...d.links],
    me(g).party&&applied('party',g.w.t)?'衝突':'待核')
}

// 劇本以一季為一輪備標與生產週期，履約成本按成交額六成估列。投標費在報名時另付一次。
const fulfilment=(order:number)=>Math.round(order*.6)
function bidReady(t:number,last:number|undefined,cash:number,orders=0){
  const [base]=rates(t)
  return (last===undefined||t-last>=6)&&cash>=base&&cash>=Math.ceil(base/4)+fulfilment(orders+base)
}
const bidTerms=(base:number)=>'每季最多投一次，投標費 '+money(Math.ceil(base/4))+'，落選不退。中標貨款 '+
  money(base)+'，履約成本 '+money(fulfilment(base))+'，須有足夠週轉。'
function bid(g:Game,place:number,trust:number,since:number){
  const rival=contractor(g,place),t=g.w.t
  const won=roll(g.w.seed,me(g).id,t,1861+since,100)<Math.min(90,limit(45+trust-rival.trust))
  return {won,text:'與'+rival.name+'同場報價，'+(won?'中標。':'未獲訂單，標費照付。')}
}
function familyOrder(g:Game,j:Employment){
  const t=g.w.t,c=g.enterprise.firms.find(c=>c.id===j.id)!,k=worker(g,c.manager)!
  const [base]=rates(t),source=key(g),st=c.statements.at(-1)!,fee=Math.ceil(base/4)
  if(k.trust<50){
    j.lastBid=t
    entry(g,'委任商議',k.name+'不同意動用企業資金參加競標。',c.place,[k.id,c.id],[j.source])
    return
  }
  const place=orderMarket(c,t)
  const {won,text}=bid(g,place,k.trust,c.since),price=won?base:0,cost=fulfilment(price),profit=price-cost
  const witnesses=[mine(g),k.id],rows:Transfer[]=[
    {id:source+'/fee',from:c.id,to:market,cents:fee,kind:'投標費',text:'「'+c.name+'」投標。',links:[st.id],witnesses}]
  if(won)rows.push({id:source+'/cost',from:c.id,to:market,cents:cost,kind:'履約成本',
    text:'支付備料與交貨成本。',links:[rows[0].id],witnesses},
    {id:source+'/sale',from:market,to:c.id,cents:price,kind:'營業收付',
      text:'按約交貨，收取貨款。',links:[source+'/cost'],witnesses})
  if(!transferBatch(g,rows))throw invalid()
  c.lastBid=j.lastBid=t
  c.retained+=profit-fee
  const report='「'+c.name+'」'+text+'標費 '+money(fee)+'，交貨收入 '+money(price)+'，履約成本 '+money(cost)+'，帳餘 '+money(c.cash)+'。'
  const people=c.shares.flatMap(s=>s.via?[s.owner,s.via]:[s.owner]).filter(a=>worker(g,a)?.dead===undefined)
  const id=entry(g,'受託經營',report,place,[c.id,k.id,...people],[j.source,...rows.map(r=>r.id)])
  c.statements.push({id,at:t,cash:c.cash,rights:st.rights,shares:c.shares.map(a=>({...a}))})
  checkBid(g,{id:c.id,name:c.name,field:c.field,place},id)
}
function checkBid(g:Game,c:Industry&{id:Actor;name:string},source:string){
  const result=ventureRestriction(g,{mode:'競標',place:c.place,field:c.field})
  if(result.risk!=='一般')entry(g,'從業核對','「'+c.name+'」投標。'+result.reason,c.place,[c.id],[source],result.risk)
}
function operate(g:Game,c:Company,q:Plan){
  const mode=q.action.mode,[base]=rates(g.w.t),account=wallet(g,c),t=g.w.t
  if(mode==='退出')return quit(g,c)
  if(mode==='增資'){
    const id=key(g)+'/capital',text=(spendFrom(g,base)===mine(g)?'本人帳':'共同帳')+'追加出資 '+money(base)+' 給「'+c.name+'」。'
    if(!transfer(g,{id,kind:'增資',text,from:spendFrom(g,base),to:c.id,cents:base,
      witnesses:[mine(g)],links:[c.source]}))throw invalid()
    entry(g,'經營決議',text,c.place,[c.id],[id])
    return
  }
  if(mode==='交棒'){
    const k=q.next!,ok=k.trust>=55
    const text=k.name+(ok?'接掌「'+c.name+'」的日常經營，原持份不變。':'婉拒接班，仍由本人經營。')
    entry(g,'接班協議',text,c.place,[c.id,k.id],[c.source])
    if(ok){
      c.manager=k.id
      book(g).pending=book(g).pending.filter(a=>a.firm!==c.id)
    }
    return
  }
  if(mode==='私下請託')return solicitation(g,c,q.contact!)
  const id=key(g)+'/cash',loan=mode==='借款',repay=mode==='還本',funding=loan||repay
  let cents=0,text='「'+c.name+'」',order=0
  if(loan){cents=base*2;text+='借款週轉，年息按 6% 試算。'}
  else if(repay){cents=Math.min(c.debt,account.cash);text+='清償經營債務。'}
  else if(mode==='公開接洽'){cents=Math.ceil(base/5);text+='參加產銷對接會，提高商譽，不交換公務利益。'}
  else if(mode==='競標'){
    const result=bid(g,c.place,account.trust+(c.direction==='技改'?15:0),c.from)
    cents=Math.ceil(base/4)
    order=result.won?base:0
    text+=result.text+(order?'交貨收入 '+money(order)+' 及履約成本 '+money(fulfilment(order))+' 列入下期年報。':'')
  }else if(mode==='技改'||mode==='擴張'||mode==='守成'){
    cents=mode==='守成'?0:base
    text+='改採'+mode+'，下期按新規模和成本結算。'
  }else throw invalid()
  if(cents){
    text+=(loan?'企業借入 ':'企業支付 ')+money(cents)+'。'
    if(!transfer(g,{id,from:loan?bank:c.id,to:loan?c.id:repay?bank:market,cents,kind:'企業'+mode,text,
      links:[c.source],witnesses:[mine(g)]}))throw invalid()
  }
  if(funding)c.debt+=loan?cents:-cents
  else c.retained-=cents
  if(mode==='公開接洽'){
    c.lastContact=t
    account.trust=limit(account.trust+4)
  }else if(mode==='競標'){c.lastBid=t;c.order+=order}
  else if(mode==='技改'||mode==='擴張'||mode==='守成')c.direction=mode
  const source=entry(g,'經營決議',text,c.place,[c.id],cents?[c.source,id]:[c.source])
  if(mode==='競標')checkBid(g,c,source)
}
export function venturesAction(g:Game,input:VenturesAction){
  const a=venturesSchema.parse(input),b=book(g),t=g.w.t
  if(!b||a.at!==t||a.version!==b.serial||g.book.facts[key(g)])throw invalid()
  const q=plans(g).find(q=>q.action.id===a.id&&q.action.mode===a.mode)
  if(!q)throw invalid()
  const j=job(g)
  if(a.mode==='分帳')divideSavings(g)
  else if(a.mode==='申報')report(g,year(t),true)
  else if(a.mode==='請准'){
    const seat=q.offer!.affiliate!
    const source=entry(g,'受聘請准','請原任免機關核准到所屬企業任職。',q.offer!.place,[unit('原任免機關')])
    b.approval={seat,source,due:t+2}
  }else if(q.offer){
    if(q.offer.company||a.mode==='受聘')hired(g,q.offer)
    else establish(g,q.offer)
  }else if(q.company)operate(g,q.company,q)
  else if(j&&a.mode==='辭任'){
    entry(g,'企業離任','辭去「'+j.name+'」的職務。',j.place,[j.id],[j.source])
    j.until=t
  }else if(j?.family&&a.mode==='競標')familyOrder(g,j)
  else throw invalid()
}

// 按整數分或持份比例分攤。餘額依未滿一分的部分及原順序分配。
function divide(n:number,owners:Owner[]){
  if(!n)return []
  const sum=total(owners)
  if(!amount(n)||!amount(sum)||owners.some(o=>!amount(o.units)))throw invalid()
  const shares=owners.map(o=>({...o,units:portion(n,o.units,sum),tail:Number(BigInt(n)*BigInt(o.units)%BigInt(sum))}))
  for(const s of shares.slice().sort((a,b)=>b.tail-a.tail).slice(0,n-total(shares)))s.units++
  return shares.filter(s=>s.units>0).map(({owner,units})=>({owner,units}))
}
function combine(owners:Owner[]){
  const all=new Map<Actor,number>()
  for(const s of owners)if(s.units)all.set(s.owner,(all.get(s.owner)??0)+s.units)
  return Array.from(all,([owner,units])=>({owner,units}))
}
// 到期未付的利息仍是企業債務。可分派額不得高於當年收益、累積未分配利益與實際淨值。
function results(g:Game,c:Company,cash:number,t:number){
  const [base]=rates(t),scale=Math.min(cash,base*12),expand=c.direction==='擴張'
  const demand=Math.round((g.locals[c.place].economy-50)/4),trust=Math.round((wallet(g,c).trust-50)/5)
  const draw=roll(g.w.seed,c.from,t,1865+c.place,expand?131:75)
  const margin=draw-(expand?54:c.direction==='技改'?21:30)+demand+trust
  const revenue=Math.round(scale*(expand?1.8:1.3))+c.order
  const cost=Math.round(scale*(expand?1.8:1.3))-Math.round(scale*margin/100)+fulfilment(c.order)
  const interest=Math.ceil(c.debt*0.06)
  const paid=Math.min(interest,cash+revenue-cost)
  const profit=revenue-cost-interest,earned=c.retained+profit
  const dividend=Math.floor(Math.max(0,Math.min(profit,earned,cash-c.debt+profit))/2)
  const text='「'+c.name+'」年營收 '+money(revenue)+'，成本 '+money(cost)+'，利息 '+money(interest)+'。'+
    (c.order?'其中訂單收入 '+money(c.order)+'、履約成本 '+money(fulfilment(c.order))+'，已付標費不重扣。':'')+
    (profit<0?'虧損 ':'獲利 ')+money(Math.abs(profit))+'，分紅 '+money(dividend)+'。'
  return {revenue,cost,paid,interest,profit,dividend,text}
}
function review(g:Game,c:Company,id:string,text:string,loss:number){
  const b=book(g),urgent=value(g,c)<=0,policy=g.orders.企業
  if(c.manager!==mine(g))return
  if(!urgent&&policy!=='逐案親議'&&loss<rates(g.w.t)[0]*(policy==='重點親議'?1:2)){
    if(policy==='委託日常')delegated(g,'企業',id,c.id,'「'+c.name+'」依既定經營方針完成年結，帳目已送回。',[id])
    return
  }
  b.pending=b.pending.filter(p=>p.firm!==c.id)
  b.pending.push({id,firm:c.id,reason:text+(urgent?'淨值已不足，請核對借款和經營方向。':'')})
}
function annual(g:Game,c:Company){
  const t=g.w.t,result=results(g,c,wallet(g,c).cash,t),self=mine(g),owned=!!units(c,self)
  const {revenue,cost,paid,interest,profit,dividend,text}=result
  const rows:Transfer[]=[],source='venture-annual-'+c.id+'-'+t
  const familyCredits:(()=>void)[]=[]
  function add(suffix:string,from:Actor,to:Actor,cents:number,kind:string,benefit?:Actor){
    if(cents)rows.push({id:source+'/'+suffix,from,to,cents,kind,links:[c.source],witnesses:[c.manager],
      text:'「'+c.name+'」'+kind+' '+money(cents)+'。',benefit})
  }
  add('sales',market,c.id,revenue,'年營收')
  add('cost',c.id,market,cost,'年度經營成本')
  add('interest',c.id,bank,paid,'經營利息')
  for(const {owner,units} of divide(dividend,c.owners)){
    const direct=worker(g,owner),branch=g.estate.people[owner]
    if(!direct&&branch?.cash!==undefined&&estateLiving(g,owner,t)){
      // 旁系親屬只在家譜中有獨立帳。先核完整批次，收付成功才入分支原帳。
      const next=branch.cash+units
      if(!amount(next))throw invalid()
      familyCredits.push(()=>{branch.cash=next})
      add('profit-'+owner,c.id,unit('家譜收付'),units,'企業分紅',owner)
    }else{
      const directAccount=owner===self||external(owner)||direct&&direct.dead===undefined
      add('profit-'+owner,c.id,directAccount?owner:unit('故股東分紅提存'),units,'企業分紅')
    }
  }
  if(rows.length&&!transferBatch(g,rows))throw invalid()
  for(const credit of familyCredits)credit()
  c.retained+=profit-dividend
  c.debt+=interest-paid
  c.last=t
  c.order=0
  if(!owned)return
  const id=entry(g,'經營年報',text,c.place,[c.id,c.manager],[c.source,...rows.map(r=>r.id)])
  review(g,c,id,text,-profit)
}
function progressRequest(g:Game,c:Company){
  const d=c.request&&g.deals.rows.find(d=>d.id===c.request&&d.partner===c.id)
  if(!d||d.finished===undefined)return
  const paid=d.paid&&!d.refunded?d.cents:0
  c.retained-=paid
  const effective=!!(d.intervention&&d.outcome&&d.success&&g.book.facts[d.outcome]?.actors.includes(c.id))
  if(effective)c.order+=rates(g.w.t)[0]*2
  const text='「'+c.name+'」私下請託結束，'+(paid?'實付 '+money(paid)+'。':'未有淨給付。')+
    (effective?'確實獲得便利，營業收益列入年報。':'未證實有實際便利。')
  const refs=[d.proposed,d.paid,d.refunded,d.outcome].filter((id):id is string=>!!id)
  entry(g,'往來結算',text,c.place,[c.id],[c.source,...refs])
  delete c.request;delete c.requestEntry
}

function recourse(g:Game,c:Company){
  if(c.kind==='有限責任'||!units(c,mine(g)))return 0
  return c.claim??portion(Math.max(0,-value(g,c)),units(c,mine(g)),total(c.owners))
}
export function ventureAssets(g:Game){
  let equity=0,unlimitedDebt=0,limitedDebt=0
  for(const current of active(g)){
    const c=book(g).succession===undefined?{...current,owners:beforeDeath(g,current.owners)}:current
    const self=units(c,mine(g))
    if(!self)continue
    equity+=portion(Math.max(0,value(g,c)),self,total(c.owners))
    if(c.kind==='有限責任')limitedDebt+=portion(c.debt,self,total(c.owners))
    unlimitedDebt+=recourse(g,c)
  }
  return {equity,unlimitedDebt,limitedDebt}
}
const handover=unit('遺產管理')
function inherited(g:Game,c:Company){
  const old=c.owners
  if(!old.some(s=>s.owner!==mine(g)&&g.estate.successions[s.owner]))return
  c.owners=beforeDeath(g,old)
  if(units(c,mine(g))&&!me(g).death)
    entry(g,'企業承接','「'+c.name+'」先亡出資人持份已依繼承分配。本人現有 '+units(c,mine(g))+' 份。',c.place,[c.id],[c.source])
}
function successionRecord(g:Game,c:Company,text:string){
  const death=me(g).death!,id=key(g),actors=[c.id,handover]
  if(!record(g,{id,kind:'企業承接',at:g.w.t,day:g.book.facts[death.source].day,text,actors,
    links:[c.source,death.source]},actors))throw invalid()
  book(g).serial++
  book(g).records.push({at:g.w.t,text,source:id})
  return id
}
function atDeath(g:Game,at:number){
  const p=me(g)
  if(!p.death||at!==g.w.t||p.death.at!==at||g.book.facts[p.death.source]?.kind!=='死亡'||
    g.book.facts[p.death.source].subject!==p.id)throw invalid()
}
// 只向遺產清冊傳回變現值。買方承受對應持份，企業本身的現金與死者個人帳均不再入款。
export function liquidateVenture(g:Game,needed:number,at:number){
  atDeath(g,at)
  if(!needed||book(g).succession!==undefined)return 0
  if(!amount(needed))throw invalid()
  let collected=0
  for(const c of active(g)){
    if(collected>=needed)break
    inherited(g,c)
    const s=c.owners.find(o=>o.owner===mine(g)),net=value(g,c),all=total(c.owners)
    if(!s||net<=0)continue
    const worth=portion(net,s.units,all),n=Math.min(worth,needed-collected)
    if(!n)continue
    const sell=n===worth?s.units:Math.min(s.units,Number((BigInt(n)*BigInt(all)+BigInt(net)-1n)/BigInt(net)))
    s.units-=sell
    c.owners=combine([...c.owners,{owner:unit('股權受讓人'),units:sell}])
    const cash=worth-portion(net,s.units,all)
    collected+=cash
    successionRecord(g,c,'「'+c.name+'」轉讓 '+sell+' 份，變現 '+money(cash)+' 供遺產清償。')
  }
  return collected
}
export function settleVentureDebt(g:Game,cents:number,at:number){
  atDeath(g,at)
  if(!cents)return
  if(!amount(cents)||cents>ventureAssets(g).unlimitedDebt||book(g).succession!==undefined)throw invalid()
  for(const c of active(g)){
    if(!cents)break
    inherited(g,c)
    const due=recourse(g,c),paid=Math.min(due,cents)
    if(!paid)continue
    c.debt-=paid
    c.claim=due-paid
    cents-=paid
    successionRecord(g,c,'以遺產清償「'+c.name+'」應由本人負擔的債務 '+money(paid)+'。')
  }
}
const external=(id:Actor)=>id.startsWith('unit:')||id.startsWith('firm:')
function nextManager(g:Game,c:Company,t:number){
  if(external(c.manager)&&c.manager!==handover)return c.manager
  const eligible=estateKin(g,t).filter(k=>age(k.birth,t)>=18&&!/幹部|機關|公務|在學|學齡/.test(k.job))
  if(eligible.some(k=>k.id===c.manager))return c.manager
  return eligible.sort((a,b)=>units(c,b.id)-units(c,a.id)||a.birth-b.birth)[0]?.id??handover
}
function heirs(g:Game,c:Company,t:number){
  c.owners=combine(c.owners.flatMap(s=>external(s.owner)||estateLiving(g,s.owner,t)?[s]:
    divide(s.units,estateSuccessors(g,s.owner))))
  c.manager=nextManager(g,c,t)
}
export function businessSuccessor(g:Game,owners:Owner[],at:number){
  atDeath(g,at)
  const b=book(g)
  if(!b||b.succession!==undefined)return
  if(!owners.length||owners.some(s=>!amount(s.units)||s.owner===mine(g)))throw invalid()
  const j=job(g)
  if(j)j.until=at
  b.pending=[]
  for(const c of active(g)){
    inherited(g,c)
    if(!c.owners.some(s=>!external(s.owner))){
      if(c.manager===mine(g))c.manager=c.owners[0].owner
      continue
    }
    c.owners=combine(c.owners.flatMap(s=>s.owner===mine(g)?divide(s.units,owners):[s]))
    heirs(g,c,at)
    const next=estateKin(g,at).find(k=>k.id===c.manager)
    const source=successionRecord(g,c,'「'+c.name+'」持份已交接，'+(next?next.name+'接續經營。':
      c.manager===handover?'暫由遺產管理人照管。':'原經營企業繼續營業。'))
    c.continuation={cash:wallet(g,c).cash,source}
    delete c.request;delete c.requestEntry
  }
  b.succession=b.after=at
}
// 身後沿用企業持份和營運方向，年報和分派只進入家族後續，凍結當世的銀行、家庭與親屬帳。
export function businessAfter(g:Game,at:number){
  const b=book(g)
  if(!b||b.after===undefined||at===b.after)return
  if(at!==b.after+24||at!==g.estate.at||!g.estate.settlement||at>g.w.t+720)throw invalid()
  for(const c of active(g)){
    const continuation=c.continuation
    if(!continuation)continue
    heirs(g,c,at)
    const {revenue,cost,interest,paid,profit,dividend,text}=results(g,c,continuation.cash,at)
    const people=[...new Set([c.id,c.manager,...c.owners.map(o=>o.owner)])]
    const message=text+(c.manager===handover?'委託管理人維持營運。':'')
    const source=estateBusinessRecord(g,at,people,message,[continuation.source])
    for(const s of divide(dividend,c.owners)){
      if(external(s.owner))continue
      estateCredit(g,s.owner,s.units,at,source,'「'+c.name+'」按持份分紅 '+money(s.units)+'。')
    }
    continuation.cash+=revenue-cost-paid-dividend
    continuation.source=source
    c.retained+=profit-dividend
    c.debt+=interest-paid
    c.order=0
    c.last=at
    b.records.push({at,text:message,source})
  }
  b.after=at
}

function payroll(g:Game,j:Employment){
  const p=me(g),t=g.w.t
  const c=g.enterprise.firms.find(c=>c.id===j.id)
  if(detained(p,t)||
    j.family&&(!c||c.paused!==undefined||worker(g,c.manager)?.dead!==undefined)){
    j.until=t
    entry(g,'企業離任','「'+j.name+'」的任職已中止。',j.place,[j.id],[j.source])
    return
  }
  if(j.family||t<=j.from||t%2!==1)return
  const text='「'+j.name+'」支付當月報酬 '+money(j.pay)+' 至本人帳。',source=key(g)
  // 工作由企業承攬，先收服務費再付本人的報酬。公職工資、養老待遇各沿原帳。
  const rows:Transfer[]=[
    {id:source+'/sales',from:market,to:j.id,cents:j.pay,kind:'受託服務',text:'本月服務交付，企業收款。',links:[j.source]},
    {id:source+'/pay',from:j.id,to:mine(g),cents:j.pay,kind:'受聘報酬',text,links:[source+'/sales',j.source]}]
  if(!transferBatch(g,rows))throw invalid()
  entry(g,'企業受薪',text,j.place,[j.id],[source+'/pay',j.source])
  const a=g.finance.traders.find(c=>c.id===j.id)?.account,r=a?.years.at(-1)
  if(a&&r?.at===t&&j.from<=t-23){
    const profit=r.sales-r.cost-r.interest
    entry(g,'受聘年報','「'+j.name+'」年度營收 '+money(r.sales)+'，'+(profit<0?'虧損 ':'獲利 ')+money(Math.abs(profit))+
      '，設備 '+money(a.equipment)+'，借款餘額 '+money(a.debt)+'。薪酬已另按月支付。',j.place,[j.id,a.manager],[j.source])
  }
}
export function venturesTick(g:Game){
  const b=book(g),p=me(g),t=g.w.t
  if(!b||p.death||b.succession!==undefined||b.through!==undefined&&b.through>=t)return
  const request=b.approval
  if(request&&request.granted===undefined&&t>=request.due){
    request.granted=p.trust>=55&&p.integrity>=65
    request.source=entry(g,'受聘批覆',request.granted?'原任免機關同意受聘，自本期起生效。':'原任免機關未批准這次受聘。',
      g.w.seats[request.seat].place,[unit('原任免機關')],[request.source])
  }
  const j=job(g)
  if(j)payroll(g,j)
  for(const c of active(g)){
    inherited(g,c)
    if(c.manager!==mine(g)&&!external(c.manager)&&worker(g,c.manager)?.dead!==undefined){
      c.manager=unit('臨時經理人')
      if(units(c,mine(g)))entry(g,'企業交接','「'+c.name+'」經營人去世，暫由經理人維持營運。',c.place,[c.id],[c.source])
    }
    if(c.request)progressRequest(g,c)
    if(t>=c.last+24)annual(g,c)
  }
  if(t%24===23&&reportDue(g)){
    if(exit(g)!.at===t||detained(p,t)||detained(p,t-1)){
      ;(b.deferredReports??=[]).push(year(t))
      entry(g,'申報暫緩',year(t)+' 年度申報時段不足，待能收件時補報。',p.home,[unit('原機關')])
    }else report(g,year(t),false)
  }
  b.through=t
}
function currentReview(g:Game){
  if(!book(g)||!able(g))return
  const q=book(g).pending[0],c=q&&active(g).find(c=>c.id===q.firm&&c.manager===mine(g)&&units(c,mine(g)))
  if(!q||!c)return
  const options=plans(g).filter(p=>p.company===c&&['守成','技改','擴張','借款','增資','還本','退出'].includes(p.action.mode))
  return {q,c,options}
}
export function ventureDecision(g:Game):Decision|null{
  const y=reportNotice(g)
  if(y!==undefined){
    const deferred=book(g).deferredReports?.[0]===y
    return {kind:'企業',title:y+' 年度從業申報',body:deferred?'交接或拘束期間暫緩，現可補報該年度的從業情況。':
      '原機關請你在本年度結束前申報任職、出資與經營情況。',facts:[{key:'reason',section:'reason',label:'親答原因',value:'從業資料由本人確認，經營人不能代為申報。'}],
      options:[{id:'venture-report-'+y,title:'據實申報',detail:'將 '+y+' 年度紀錄送原機關。',next:'是否合規另行核實。'},
        {id:'venture-skip-'+y,title:'先不申報',detail:deferred?'補報期限屆滿。':'本期仍可從「履歷」的「下海經商」自行申報。',
          risk:deferred?'交由原機關核查。':'到期未報將留待核查。'}]}
  }
  const item=currentReview(g)
  if(!item)return null
  const {q,c,options}=item
  return {kind:'企業',title:c.name+' · 年度經營檢討',body:q.reason,
    facts:[{key:'firmCash',label:'企業現金',value:money(wallet(g,c).cash)},{key:'firmDebt',label:'企業負債',value:money(c.debt)},{key:'direction',section:'position',label:'方向',value:c.direction}],
    options:[{id:q.id+'/keep',title:'維持現況',detail:'依原方向經營，暫不動用額外資金。'},
      ...options.map(p=>({id:q.id+'/'+p.action.mode,title:p.label,...(p.reply??{detail:p.description})}))]}
}
export function answerVenture(g:Game,id:string){
  const y=reportNotice(g)
  if(y!==undefined){
    if(id==='venture-report-'+y)report(g,y,true)
    else if(id==='venture-skip-'+y){
      if(book(g).deferredReports?.[0]===y)report(g,y,false)
      else book(g).reminded=y
    }else throw invalid()
    return
  }
  const item=currentReview(g)
  if(!item)throw invalid()
  const {q,c,options}=item
  if(id===q.id+'/keep')entry(g,'經營決議','「'+c.name+'」維持原經營方向。',c.place,[c.id],[q.id])
  else{
    const selected=options.find(p=>q.id+'/'+p.action.mode===id)
    if(!selected)throw invalid()
    venturesAction(g,selected.action)
  }
  book(g).pending=book(g).pending.filter(p=>p.id!==q.id)
}
export function venturesView(g:Game):VenturesView{
  const b=book(g),j=job(g),left=exit(g),detail:string[]=[],summary:string[]=[]
  if(!b)return {summary:'尚無從業紀錄',detail,records:[],options:[]}
  if(b.succession!==undefined)summary.push('已辦理企業交接')
  else if(left){
    summary.push(ym(left.at)+' '+left.reason)
    if(reportDue(g))detail.push('限制期內，應在本年年底前向原機關報告從業情況。')
    if(b.deferredReports?.length)detail.push('暫緩申報年度 '+b.deferredReports.join('、')+'，待可收件時逐年核對。')
    if(b.approval&&b.approval.granted===undefined)detail.push('已請原機關批准任職，預計 '+ym(b.approval.due)+' 答覆。')
    const n=rates(g.w.t)[0]*2
    if(!j&&!active(g).some(c=>units(c,mine(g)))){
      const balance=cashOf(g,spendFrom(g,n))
      detail.push('獨資開業需 '+money(n)+'，'+(spendFrom(g,n)===mine(g)?'本人帳':'共同帳')+'目前可動用 '+money(balance)+'。'+(balance<n?
        division(g)?'可以和配偶商量分帳，也可先受聘。':'可以先受聘累積資金。':''))
    }
  }else detail.push('在職期間親自營業或借名經營，須查核利益衝突與兼業規定。')
  if(j)summary.push((j.family?'受託經營':'受聘於')+'「'+j.name+'」')
  if(j?.pay)detail.push(placeName(j.place,j.from)+' · '+j.field+'，每月報酬 '+money(j.pay)+'。')
  for(const c of active(g)){
    const n=units(c,mine(g))
    if(!n)continue
    const manager=c.manager===mine(g)?'本人':worker(g,c.manager)?.name??g.finance.traders.find(t=>t.id===c.manager)?.name??'經理人'
    summary.push(c.name+' · '+c.kind)
    detail.push(c.name+' · '+placeName(c.place,g.w.t)+c.field+'，由'+manager+'經營，方向為'+c.direction+
      '。本人持有 '+n+'／'+total(c.owners)+' 份，企業現金 '+money(wallet(g,c).cash)+'，負債 '+money(c.debt)+'。'+
      (c.order?'待交訂單 '+money(c.order)+'，下期年報核算履約成本 '+money(fulfilment(c.order))+'。獨資結清訂單後可辦理退出。':'')+
      (c.request?'先前請託尚未辦結。':''))
  }
  const {equity,unlimitedDebt}=ventureAssets(g)
  if(equity||unlimitedDebt)detail.push('本人持份淨值 '+money(equity)+'，須另負擔的經營債務 '+money(unlimitedDebt)+'。')
  return {summary:summary.join(' · ')||'目前未參與企業經營',detail,records:b.records.map(r=>({...r})),
    options:plans(g).map(({label,description,action})=>({label,description,action}))}
}
