import {exclusive} from './officials/centralService.ts'
import data from '../../data/scenarios/summit.json' with {type:'json'}
import committee from '../../data/scenarios/centralCommittee.json' with {type:'json'}
import {civilDay,dayLabel,roll} from './time.ts'
import {policyComplete,policyStep,policyView,recordPolicyBackground,type SummitPolicy} from './summitPolicy.ts'

export type SummitOffice='公職'|'中央委員'|'政治局委員'|'政治局常委'|'總書記'|'黨軍委主席'|'國家主席'|'國家副主席'|'國家軍委主席'|'國務院總理'
export type SummitPerson={
  id:number;name:string;birth:string;partyFrom:string;citizen:boolean;rights:boolean
  post:string;stance:string;skill:number;health:number;energy:number;merit:number;support:number;crisis:number
}
type Term={person:number;office:SummitOffice;seat:number;year:number;from:string;to?:string;procedure:string
  renewed:boolean;predecessor?:number;reason?:string}
type Entry={date:string;text:string}
type Endorsement={person:number;office:SummitOffice;year:number;result?:'履約'|'失信'}
type Phase='動向'|'醞釀'|'考察'|'徵詢'|'中央委員'|'政治局委員'|'政治局常委'|'總書記'|'黨軍委主席'|'黨職交接'|
  '修憲建議'|'修憲提議'|'修憲表決'|'修憲公布'|'國家主席'|'國家軍委主席'|'國家副主席'|'總理提名'|'總理決定'|'總理任命'|'交接'|'施政'|'結束'
type Amendment={
  historical:boolean;result:'待議'|'保留原文'|'暫緩'|'醞釀中'|'提議未成'|'已提議'|'未通過'|'待公布'|'已生效'
  approach?:'廣泛徵詢'|'集中提議'
  recommended?:string;proposed?:string;source?:'全國人大常委會'|'全國人大代表';sponsors?:number
  voted?:string;total:number;yes?:number;no?:number;abstain?:number;published?:string;effective?:string
}
type Session={
  effort:number;mode:'參選'|'暫緩'|'交班'|'退休';assessment?:string;voice?:string
  premier?:{person:number;by:number;proposed:string;approval?:string;withdrawn?:boolean}
}
export type Summit={
  seed:number;year:number;date:string;phase:Phase;player:number;people:SummitPerson[];terms:Term[]
  successor?:number;promises:Endorsement[];history:Entry[];amendment:Amendment;session:Session
  policy?:SummitPolicy
}
export type SummitView={
  date:string;title:string;detail:string[];options:{id:string;title:string;detail:string}[]
  positions:string[];history:Entry[];ended:boolean
}
export type SummitSetup={seed?:number;year?:2007|2012|2017|2022;historical?:boolean}
type Schedule=typeof data.calendar[number]
export type Election=Exclude<SummitOffice,'公職'>
const elected:Election[]=['中央委員','政治局委員','政治局常委','總書記','黨軍委主席','國家主席','國家軍委主席','國家副主席','國務院總理']
export const selection:Record<Election,string>={
  中央委員:'全國黨代會選舉',政治局委員:'中央委員會全體會議選舉',政治局常委:'中央委員會全體會議選舉',
  總書記:'中央委員會全體會議從本屆常委中選舉',黨軍委主席:'中央委員會決定黨中央軍委組成人員',
  國家主席:'全國人民代表大會選舉',國家副主席:'全國人民代表大會選舉',國家軍委主席:'全國人民代表大會選舉',
  國務院總理:'國家主席提名、全國人大決定、國家主席任命'
}
const ageOn=(birth:string,date:string)=>Number(date.slice(0,4))-Number(birth.slice(0,4))-Number(date.slice(5)<birth.slice(5))
const invalid=()=>Error('本次換屆階段或職權已改變，請重查當期議程。')
// 早期未核定的會期及席次只用於普通生涯推演。隔離情境的起點與截止仍由 newSummit、nextTerm 控制。
const early=committee.elections.filter(q=>q.term<data.calendar[0].term).map(q=>{
  const {earlyStanding:standing,national,premier}=data.projection
  const year=Number(q.day.slice(0,4))
  return {term:q.term,nationalTerm:q.term-6,year,bureau:q.full-standing,standing,
    congress:q.day,plenum:dayLabel(civilDay(q.day)+1),national:(year+1)+'-'+national,premier:(year+1)+'-'+premier}
})
export function calendar(year:number):Schedule{
  const actual=data.calendar.find(c=>c.year===year)??early.find(c=>c.year===year)
  if(actual)return actual
  const {congress,plenum,national,premier,bureau,standing}=data.projection
  if(!Number.isSafeInteger(year)||year<2027||year>9998||(year-2022)%5)throw invalid()
  const offset=(year-2022)/5
  return {term:20+offset,nationalTerm:14+offset,year,bureau,standing,congress:year+'-'+congress,plenum:year+'-'+plenum,
    national:(year+1)+'-'+national,premier:(year+1)+'-'+premier}
}
const record=(s:Summit,text:string)=>s.history.push({date:s.date,text})
function set(s:Summit,phase:Phase,date=s.date){
  if(date<s.date)throw invalid()
  s.phase=phase
  s.date=date
}
function profile(seed:number,id:number):SummitPerson{
  const {sample}=data
  const draw=(c:number,n:number)=>roll(seed,id,0,c,n)
  const info=sample.profiles[id]??{
    birth:(1949+draw(1,22))+'-03-12',post:sample.posts[draw(2,sample.posts.length)],
    stance:sample.stances[draw(3,sample.stances.length)],skill:60+draw(4,33),health:70+draw(5,27),
    energy:68+draw(6,25),merit:61+draw(7,28),support:58+draw(8,31),crisis:draw(9,23)
  }
  return {...info,id,name:sample.names[id],citizen:true,rights:true,partyFrom:(Number(info.birth.slice(0,4))+22)+'-05-01'}
}
export function newSummit({seed=2007,year=2007,historical=false}:SummitSetup={}):Summit{
  if(!Number.isSafeInteger(seed)||seed<0||seed>999999||!data.calendar.some(q=>q.year===year)||typeof historical!=='boolean')throw invalid()
  const people=data.sample.names.map((_,id)=>profile(seed,id))
  const date=year+'-07-01',law=data.reform
  const amendment:Amendment=year>2017?{historical:true,result:'已生效',recommended:law.recommend,
    proposed:law.propose,source:'全國人大常委會',voted:law.vote,total:law.total,yes:law.yes,no:law.no,abstain:law.abstain,
    published:law.promulgate,effective:law.promulgate}:{historical,result:'待議',total:historical?law.total:law.simulatedTotal}
  return {seed,year,date,phase:'動向',player:0,people,promises:[],amendment,session:{mode:'參選',effort:0},
    terms:people.map(p=>({person:p.id,office:'公職',seat:p.id,year:year-5,from:(year-3)+'-06-01',renewed:false,procedure:p.post})),
    history:[{date,text:'隔離推演開始。人物、持有公職及選任結果均為虛構。'+
      (year>2017?'任期條款沿用 2018 年已公布的修正。':'本次開局沿用原連任限制。')}]}
}
const active=(s:Summit,r:Term)=>r.from<=s.date&&(!r.to||s.date<r.to)
export function held(s:Summit,id:number,office:SummitOffice){
  return s.terms.some(r=>r.person===id&&r.office===office&&active(s,r))
}
const thisTerm=(s:Summit,id:number,office:SummitOffice)=>s.terms.some(r=>r.person===id&&r.office===office&&r.year===s.year&&active(s,r))
const owner=(s:Summit,office:SummitOffice)=>s.terms.find(r=>r.office===office&&active(s,r))?.person
const playerOffices=(s:Summit)=>s.terms.filter(r=>r.person===s.player&&active(s,r)).map(r=>r.office==='公職'?r.procedure:r.office)
// 提議門檻和表決門檻的分母均為全體代表。兩項驗證不互相替代。
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0
export function mayPropose(source:string,total:number,sponsors=0){
  if(!count(total)||!total||!count(sponsors)||sponsors>total)return false
  return source==='全國人大常委會'||source==='全國人大代表'&&sponsors*5>=total
}
export function amendmentPasses(total:number,yes:number){
  return count(total)&&total>0&&count(yes)&&yes<=total&&yes*3>=total*2
}
export function inForce(s:Summit){
  const a=s.amendment
  return a.result==='已生效'&&!!a.proposed&&!!a.voted&&!!a.published&&!!a.effective&&
    a.proposed<=a.voted&&a.voted<=a.published&&a.published<=a.effective&&a.effective<=s.date&&
    mayPropose(a.source??'',a.total,a.sponsors)&&amendmentPasses(a.total,a.yes??-1)
}
function electionDay(s:Summit,office:Election){
  const c=calendar(s.year)
  const planned=office==='中央委員'?c.congress:office==='國務院總理'?c.premier:office.startsWith('國家')?c.national:c.plenum
  // 屆中補選按補選日查年齡和黨齡。尚在醞釀時，預查原定交接日。
  return s.date>planned?s.date:planned
}
function twice(s:Summit,id:number,office:Election){
  return [s.year-5,s.year-10].every(year=>s.terms.some(r=>r.person===id&&r.office===office&&r.year===year))
}
// 資格只判斷制度及名冊順序。施政優劣、年齡慣例、接班意向留給本局考察。
const candidate=(s:Summit,id:number)=>s.people[id]?.id===id?s.people[id]:s.people.find(p=>p?.id===id)
export function summitEligibility(s:Summit,id:number,office:Election){
  const p=candidate(s,id),day=electionDay(s,office)
  if(!p||p.id!==id||!elected.includes(office))return '人選資料待核'
  if(!p.rights||!p.citizen)return '公民身分或政治權利不符'
  if(['中央委員','政治局委員','政治局常委','總書記'].includes(office)&&(!p.partyFrom||ageOn(p.partyFrom,day)<5))
    return '轉正後黨齡未滿五年'
  if(office==='政治局委員'&&!thisTerm(s,id,'中央委員'))return '本局僅從當屆中央委員人選中考察'
  if(office==='政治局常委'&&!thisTerm(s,id,'政治局委員'))return '未入當屆政治局'
  if(office==='總書記'&&(!thisTerm(s,id,'政治局常委')||!thisTerm(s,id,'政治局委員')||!thisTerm(s,id,'中央委員')))return '未入當屆政治局常委會'
  if(office==='黨軍委主席'&&(!p.partyFrom||p.partyFrom>day))return '須有當期黨員身分'
  if(office==='國家主席'||office==='國家副主席'){
    if(ageOn(p.birth,day)<45)return '當選日未滿四十五周歲'
    if(!inForce(s)&&twice(s,id,office))return '本局仍適用該職連續任職兩屆限制'
    if(office==='國家副主席'&&thisTerm(s,id,'國家主席'))return '已當選本屆國家主席'
  }
  if(office==='國務院總理'){
    if(twice(s,id,office))return '憲法第八十七條規定總理連續任職不得超過兩屆'
    if(thisTerm(s,id,'國家主席')||thisTerm(s,id,'國家副主席'))return '本局國家主席、副主席不兼任總理'
  }
  return ''
}
const head=(office:Election)=>office!=='中央委員'&&office!=='政治局委員'&&office!=='政治局常委'
function promise(s:Summit,id:number,office:Election){
  return s.promises.find(q=>q.person===id&&q.office===office&&q.year===s.year&&!q.result)
}
function absent(s:Summit,id:number,office:Election){
  if(id!==s.player)return false
  const mode=s.session.mode
  if(mode==='退休'||mode==='暫緩')return true
  return mode==='交班'&&head(office)
}
const optingOut=(s:Summit,office:Election)=>held(s,s.player,office)?'本人主動交班':'本人不參選此職'
export function judgment(s:Summit,p:SummitPerson,office:Election){
  if(absent(s,p.id,office))return optingOut(s,office)
  const missing=summitEligibility(s,p.id,office)
  if(missing)return '資格未合，'+missing
  if(p.health<25||p.energy<12)return '健康或精力不足，未通過本輪履職評估'
  if(p.support<(head(office)?42:24))return '本次政治支持不足'
  return ''
}
// 只要尚可爭取其中一職，就保留醞釀及徵詢。最後仍按每一職的實際資格與意向處理。
const seeking=(s:Summit)=>elected.some(office=>!judgment(s,s.people[s.player],office))
function intention(s:Summit){
  switch(s.session.mode){
    case '退休':return '本屆全面交班，各職依交接日卸任，最後交回尚在任的公職。'
    case '暫緩':return '本屆暫不參選，依序交出高層職務，保留尚在任的公職。'
    case '交班':return '本屆只考慮中央委員、政治局委員及常委，主要職務依序交接。'
    case '參選':return '本屆逐職核對參選資格與本人意願。'
  }
}
export function standing(s:Summit,p:SummitPerson,office:Election){
  const age=ageOn(p.birth,electionDay(s,office))
  const incumbent=held(s,p.id,office)
  const senior=['政治局委員','政治局常委','總書記'].includes(office)
  const convention=senior&&age>=68?Math.min(21,(incumbent?6:8)+(age-68)*1.4):0
  const past=s.terms.some(r=>r.person===p.id&&r.office==='政治局常委'&&r.year===s.year-5)
  const trust=p.support*.33+p.merit*.28+p.skill*.13+p.health*.12+p.energy*.14-p.crisis*.18
  // 黨政與兩軍委各有競爭。相應的領導經驗可支持人選，沒有兼任保證。
  const role=office==='黨軍委主席'?Number(thisTerm(s,p.id,'總書記'))*4:
    office==='國家軍委主席'?Number(thisTerm(s,p.id,'黨軍委主席'))*5:
    office==='國家主席'?Number(thisTerm(s,p.id,'總書記'))*5:
    office==='國務院總理'?(p.merit-70)*.12:0
  const handoff=s.successor===p.id&&office==='總書記'?6:0
  const effort=p.id===s.player?s.session.effort:0
  const preference=roll(s.seed,p.id,s.year,811+elected.indexOf(office),5)-2
  return trust+role+effort+handoff+(incumbent?3:0)+(past?1:0)+preference-convention-
    (promise(s,p.id,office)?9:0)
}
export function ranking(s:Summit,office:Election,withdraw=false){
  // 普通生涯保留原世界編號，名單可以不連號。空席不參選，同一人物只比較一次。
  const seen=new Set<number>()
  return s.people.filter(p=>{
    if(!p||seen.has(p.id)||withdraw&&p.id===s.player||candidate(s,p.id)!==p)return false
    seen.add(p.id)
    return !judgment(s,p,office)
  })
    .map(p=>({id:p.id,score:standing(s,p,office)})).sort((a,b)=>b.score-a.score||a.id-b.id).map(a=>a.id)
}
function capacity(s:Summit,office:Election){
  const c=calendar(s.year)
  return office==='中央委員'?data.sample.committee:office==='政治局委員'?c.bureau:office==='政治局常委'?c.standing:1
}
// 本局的正副主席與總理互不兼任。前職到新職生效才交出，不預先騰缺或代下一次選任。
function transfer(s:Summit,person:number,office:Election){
  if(!exclusive(office))return
  for(const r of s.terms){
    if(r.person!==person||r.office===office||!active(s,r)||r.office!=='公職'&&!exclusive(r.office))continue
    r.to=s.date
    r.reason='就任'+office+'，移交原職'
    if(person===s.player||r.office!=='公職')
      record(s,s.people[person].name+'就任'+office+'，同日卸下'+(r.office==='公職'?r.procedure:r.office)+'。')
  }
}
function install(s:Summit,office:Election,ids:number[],withdraw=false){
  if(ids.length>capacity(s,office)||ids.length!==new Set(ids).size||ids.some(id=>summitEligibility(s,id,office))||
     s.terms.some(r=>r.office===office&&r.year===s.year))throw invalid()
  const previous=s.terms.filter(r=>r.office===office&&active(s,r))
  const p=s.people[s.player],mine=ids.includes(p.id)
  const reason=withdraw?optingOut(s,office):judgment(s,p,office)||(office==='國務院總理'?'本屆未獲提名':'同屆比較落選')
  for(const r of previous){
    r.to=s.date
    r.reason=ids.includes(r.person)?'經本屆程序續任':r.person===s.player?reason:'本屆另選'
  }
  const q=promise(s,p.id,office)
  if(q){
    const broken=!withdraw&&!judgment(s,p,office)
    q.result=broken?'失信':'履約'
    if(broken)p.support=Math.max(0,p.support-7)
    record(s,office+'交班承諾'+(broken?'未守，繼續競逐使部分同僚撤回支持。':'依約辦理。'))
  }
  // 原任可能已於本屆較早的另一項任命生效時交職，仍須保存前後任關係。
  const predecessor=head(office)?s.terms.find(r=>r.office===office&&r.year===s.year-5)?.person:undefined
  ids.forEach((person,seat)=>{
    transfer(s,person,office)
    s.terms.push({person,office,seat,year:s.year,from:s.date,procedure:selection[office],
      renewed:previous.some(r=>r.person===person),...(predecessor!==undefined&&{predecessor})})
  })
  const title=head(office)?(ids.length?s.people[ids[0]].name+'出任'+office:office+'人選尚待重議'):
    office+'本局追蹤名單共 '+ids.length+' 人'
  const outcome=mine?(previous.some(r=>r.person===p.id)?'你續任。':'你本屆入選。'):
    (previous.some(r=>r.person===p.id)?'你卸任，':'')+reason+'。'
  record(s,selection[office]+'。'+title+'。'+outcome)
}
function elect(s:Summit,office:Election,withdraw:boolean){
  const ids=ranking(s,office,withdraw).slice(0,capacity(s,office))
  if(!ids.length&&(office==='國家主席'||office==='國家副主席')){
    record(s,office+'尚無合格人選，'+(owner(s,office)!==undefined?'原任依憲法第八十三條履職至新任就職，':'')+'本次推演到此停止。')
    return false
  }
  install(s,office,ids,withdraw)
  return true
}
function handover(s:Summit){
  for(const r of s.terms){
    if(r.office!=='公職'||!active(s,r))continue
    const duty=s.phase==='黨職交接'&&thisTerm(s,r.person,'總書記')
    const retirement=s.phase==='交接'&&r.person===s.player&&s.session.mode==='退休'
    if(!duty&&!retirement)continue
    r.to=s.date
    r.reason=retirement?'按本人意願交職':'履行總書記分工，移交原公職'
    if(r.person===s.player)record(s,r.reason+'，原任'+r.procedure+'交接完成。')
  }
}

function historicalLaw(s:Summit){
  const a=s.amendment
  if(a.historical||!thisTerm(s,s.player,'總書記')){
    a.historical=true
    a.total=data.reform.total
  }
}
function nationalElection(s:Summit){
  set(s,'國家主席',calendar(s.year).national)
}
export function initiative(s:Summit,id:string){
  const a=s.amendment
  if(a.result!=='待議'||!a.historical&&!thisTerm(s,s.player,'總書記'))throw invalid()
  if(id==='law-keep'||id==='law-defer'){
    a.result=id==='law-keep'?'保留原文':'暫緩'
    record(s,'任期條款'+a.result+'。其他修正事項另循程序，不因本項分歧一併取消。')
    nationalElection(s)
    return
  }
  if(!a.historical){
    a.approach=id==='law-focus'?'集中提議':'廣泛徵詢'
    record(s,a.approach==='集中提議'?'本局優先爭取提議方支持，部分代表團關於交接的疑慮尚待說明。':
      '本局先向各地代表說明換屆與交接安排，再爭取正式提議。')
  }
  a.recommended=s.date;a.result='醞釀中'
  record(s,(a.historical?'史實 · ':'本局推演 · ')+'中央全會通過修憲建議。正式提議仍由有權機關或代表提出。')
  set(s,'修憲提議',data.reform.propose)
}
// 支持以萬分比計算，只在換算整票時捨去餘數。提議與全體代表表決分開衡量。
function proposalBacking(s:Summit){
  const p=candidate(s,s.player)!
  const broken=s.promises.some(q=>q.person===s.player&&q.office==='總書記'&&q.year===s.year&&q.result==='失信')
  const extra=s.amendment.approach==='集中提議'?data.reform.simulation.sponsorGain:0
  return Math.max(0,Math.min(10000,p.support*55+p.merit*25+p.health*10+p.energy*10-p.crisis*25-(broken?1000:0)+extra*100))
}
function ballotBacking(s:Summit){
  const p=candidate(s,s.player)!
  const reservations=s.amendment.approach==='集中提議'?data.reform.simulation.debateLoss:0
  return Math.max(0,Math.min(10000,p.support*40+p.merit*40+p.health*10+p.energy*10-p.crisis*25-reservations*100))
}
export function proposal(s:Summit,id:string){
  const a=s.amendment
  if(a.result!=='醞釀中'||!a.recommended)throw invalid()
  const delegates=id==='law-representatives',score=proposalBacking(s)
  a.source=delegates?'全國人大代表':'全國人大常委會'
  const term=calendar(s.year).nationalTerm
  if(delegates){
    set(s,'修憲提議',data.reform.simulation.delegateProposal)
    a.sponsors=Math.floor(a.total*score/34000)
  }
  if(!mayPropose(a.source,a.total,a.sponsors)||!delegates&&!a.historical&&score<4800){
    a.result='提議未成'
    record(s,delegates?'聯署 '+a.sponsors+' 人，未達全體代表五分之一，提議未成。':'全國人大常委會未形成提請審議的議案。任期條款仍沿用原文。')
    nationalElection(s)
    return
  }
  a.proposed=s.date;a.result='已提議'
  record(s,'第 '+(delegates?term:term-1)+' 屆'+a.source+(delegates?'聯署 '+a.sponsors+' 人，':'')+'正式提請全國人大審議修正案草案。')
  set(s,'修憲表決',data.reform.vote)
}
export function vote(s:Summit){
  const a=s.amendment
  if(a.result!=='已提議'||!a.proposed||!mayPropose(a.source??'',a.total,a.sponsors))throw invalid()
  const {yes,no,abstain}=data.reform
  a.voted=s.date
  if(a.historical)Object.assign(a,{yes,no,abstain})
  else a.yes=Math.floor(a.total*ballotBacking(s)/10000)
  const approved=amendmentPasses(a.total,a.yes!)
  a.result=approved?'待公布':'未通過'
  record(s,(a.historical?'史實 · ':'推演票數 · ')+'第 '+calendar(s.year).nationalTerm+' 屆全國人大全體代表 '+a.total+' 人，整份草案贊成 '+a.yes+' 票，'+
    (approved?'達到三分之二，通過後待公布施行。':'未達三分之二，原條款繼續有效。'))
  if(approved)set(s,'修憲公布',data.reform.promulgate)
  else nationalElection(s)
}
export function publish(s:Summit){
  const a=s.amendment
  if(!a.voted||a.result!=='待公布')throw invalid()
  a.published=s.date;a.effective=s.date;a.result='已生效'
  if(!inForce(s))throw invalid()
  record(s,'全國人大主席團公布施行。刪除國家主席、副主席連續兩屆限制。每屆仍為五年，選舉另行辦理。')
  nationalElection(s)
}

const electionOrder:Partial<Record<Election,Phase>>={
  中央委員:'政治局委員',政治局委員:'政治局常委',政治局常委:'總書記',總書記:'黨軍委主席',黨軍委主席:'黨職交接',
  國家主席:'國家軍委主席',國家軍委主席:'國家副主席',國家副主席:'總理提名'
}
const fromPhase=(x:Phase):x is Exclude<Election,'國務院總理'>=>Object.hasOwn(electionOrder,x)
function selectPremier(s:Summit,id:string){
  const by=owner(s,'國家主席')
  if(by===undefined||!thisTerm(s,by,'國家主席'))throw invalid()
  const person=by===s.player?Number(id.slice('premier-'.length)):ranking(s,'國務院總理',id==='withdraw')[0]
  if(person===undefined||judgment(s,s.people[person],'國務院總理'))throw invalid()
  s.session.premier={person,by,proposed:s.date,...(id==='withdraw'&&{withdrawn:true})}
  record(s,'國家主席'+s.people[by].name+'提名'+s.people[person].name+'為國務院總理人選，提請全國人大決定。')
  set(s,'總理決定',calendar(s.year).premier)
}
function confirmPremier(s:Summit){
  const q=s.session.premier
  if(!q||q.proposed>s.date||!thisTerm(s,q.by,'國家主席')||summitEligibility(s,q.person,'國務院總理'))throw invalid()
  if(s.phase==='總理決定'){
    if(judgment(s,s.people[q.person],'國務院總理'))throw invalid()
    q.approval=s.date
    record(s,'全國人大表決決定'+s.people[q.person].name+'為國務院總理人選，待主席令任命。')
    set(s,'總理任命')
  }else{
    if(!q.approval||q.approval>s.date)throw invalid()
    install(s,'國務院總理',[q.person],q.withdrawn)
    set(s,'交接')
  }
}
function nextTerm(s:Summit){
  if(!policyComplete(s))throw invalid()
  if(s.year>=data.projection.through||!playerOffices(s).length){
    record(s,s.year>=data.projection.through?'本次隔離推演已至末屆。尚存職務按實際任期保留。':'最後一項職務已交接，本次高層推演結束。')
    set(s,'結束')
    return
  }
  recordPolicyBackground(s,(s.year+5)+'-07-01')
  s.year+=5
  set(s,'動向',s.year+'-07-01')
  s.session={mode:'參選',effort:0}
  for(const p of s.people){
    const age=ageOn(p.birth,s.date)
    p.health=Math.max(0,p.health-(age>=70?5:2))
    p.energy=Math.min(100,p.energy+(p.health<45?5:12))
  }
  record(s,'新一屆人選開始醞釀。原有各職仍按先前任命履職。'+(s.year>=2027?'以下會期及制度沿用均屬推演。':''))
}

function options(s:Summit){
  const options:SummitView['options']=[]
  const add=(id:string,title:string,detail:string)=>options.push({id,title,detail})
  const p=s.people[s.player],phase=s.phase
  if((phase==='醞釀'||phase==='考察'||phase==='徵詢')&&!seeking(s)){
    const title=phase==='醞釀'?'查閱換屆安排':phase==='考察'?'核對在任職務':'查閱徵詢紀錄'
    add('read-'+phase,title,'本輪未列入人選。各職到交接日再依程序辦理。')
    return options
  }
  if(fromPhase(phase)){
    const reason=judgment(s,p,phase)
    const serving=held(s,p.id,phase)
    const name=phase==='黨軍委主席'?'中央委員會決定':selection[phase]
    add('elect-'+phase,reason?'查閱本屆結果':serving?'接受續任考察':'接受本職考察',name+'。'+(reason||'依本屆名單與考察結果辦理。'))
    if(!reason)add('withdraw-'+phase,serving?'本職交班':'不參選此職','只退出這一項選任。另有前置資格的職務仍須重新核對。')
  }else switch(phase){
    case '動向':
      add('prepare','參與本屆考察','保留逐職爭取、交接及卸任的選擇。')
      add('handoff','準備交出主要職務','仍可參與中央委員、政治局及常委的選任，不爭取本屆其他高層職務。')
      add('defer','本屆暫不參選','交接原有高層職責，保留尚在任的原公職。')
      add('retire','本屆全面交班','各職到交接日再卸任，最後移交尚在任的原公職。')
      break
    case '醞釀':
      add('record','呈報任內實績','以有據可查的治理和危機處置成果爭取支持。')
      add('coordinate','提出跨部門分工方案','以協調能力與當前精力接受評估。')
      break
    case '考察':
      add('review','提交履職報告','核對黨齡、歷練、健康、精力與既有交班安排。')
      break
    case '徵詢':
      add('consult','爭取同僚支持','當期支持充足時有利初選，危機尚未處理會削弱說服力。')
      add('independent','只請核實經歷','由本人履歷與實績接受比較。')
      if(!absent(s,p.id,'總書記')&&held(s,p.id,'總書記')&&!promise(s,p.id,'總書記'))
        add('pledge','承諾本屆交出總書記','承諾擇期交接，仍須完成正式選任。臨時改口會讓同僚失望。')
      break
    case '黨職交接':
      add('party-transfer','核對分工與交接','移交與新分工衝突的原公職，國家職務按原屆次繼續履行。')
      break
    case '修憲建議':
      if(s.amendment.historical)add('law-historical','查閱當年公開紀錄','任期條款走未受影響的史實程序。')
      else{
        add('law-push','推動刪除連續任職限制','廣泛徵詢各地意見，說明換屆及交接安排。留給爭取正式提議的時間較少。')
        add('law-focus','集中爭取提議','同樣建議刪除限制。先爭取提議方支持，較易成案，但部分代表團的疑慮可能使整份草案表決失利。')
        add('law-keep','保留原條文','本項不納入修正，其他事項依各自條件處理。')
        add('law-defer','暫緩這項修正','本次不推進，已有的連續任職限制不變。')
      }
      break
    case '修憲提議':
      add('law-committee',s.amendment.historical?'查閱提請審議議案':'爭取全國人大常委會提議','由全國人大常委會表決是否提請審議。')
      if(!s.amendment.historical)add('law-representatives','徵求代表聯署','改由新一屆全國人大代表在會期內提議，須全體代表五分之一以上聯署。')
      break
    case '修憲表決':
      add('law-vote','查閱全國人大表決','整份草案須經全體代表三分之二以上贊成，不以出席人數計算。')
      break
    case '修憲公布':
      add('law-publish','核對公布及施行','由全國人大主席團公布施行，生效後再核對任職條件。')
      break
    case '總理提名':{
      const president=owner(s,'國家主席')
      const choices=ranking(s,'國務院總理')
      if(president===undefined||!thisTerm(s,president,'國家主席')||!choices.length){
        add('report-gap','記錄程序尚缺的條件','無足額條件決定人選，保留任免原件，停止本次推演。')
      }else if(president===p.id){
        for(const id of choices.slice(0,3)){
          const candidate=s.people[id]
          add('premier-'+id,'提名'+candidate.name,candidate.post+'經歷，施政主張偏向'+candidate.stance+'。仍須全國人大決定。')
        }
      }else{
        add('premier-report','查閱國家主席提名','由現任國家主席提請決定，無權自行提名。')
        if(choices.includes(s.player))add('withdraw',held(s,p.id,'國務院總理')?'總理交班':'不參與總理選任','本屆不接受總理提名。')
      }
      break
    }
    case '總理決定':add('premier-vote','查閱全國人大決定','對國家主席正式提名的人選表決。');break
    case '總理任命':add('premier-sign',thisTerm(s,p.id,'國家主席')?'簽署主席令':'查閱主席令','依全國人大決定，由國家主席正式任命。');break
    case '交接':add('transfer','辦理分工與交接','查閱已生效的任命及逐職交接，核對下階段可執行的職權。');break
  }
  return options
}

// 同一個選任或主席令指令，可能只是旁觀，也可能使本人交職、履約或簽署。
// 只開放已核對的查閱項目，表決、交接、施政與跨屆回執一律留給本人。
export function summitReadId(s:Summit){
  const {phase,player}=s
  if(phase==='施政'||phase==='結束')return
  const choices=options(s)
  if(choices.length!==1)return
  const id=choices[0].id
  if(fromPhase(phase)){
    if(id==='elect-'+phase&&judgment(s,s.people[player],phase)&&!held(s,player,phase)&&!promise(s,player,phase))return id
    return
  }
  switch(id){
    case 'read-醞釀':case 'read-考察':case 'read-徵詢':case 'law-publish':case 'premier-report':
      return id
    case 'law-historical':case 'law-committee':
      if(s.amendment.historical)return id
      return
    case 'premier-sign':{
      const q=s.session.premier
      if(q&&q.by!==player&&q.person!==player&&!held(s,player,'國務院總理')&&!promise(s,player,'國務院總理'))return id
    }
  }
}

export function readSummitThrough(source:Summit){
  let current=source
  const actions:string[]=[]
  for(let id=summitReadId(current);id;id=summitReadId(current)){
    current=summitStep(current,id)
    actions.push(id)
  }
  return {current,actions}
}

const labels:Record<Phase,string>={
  動向:'換屆動向',醞釀:'醞釀人選',考察:'履職考察',徵詢:'徵詢重要意見',中央委員:'黨代會選舉中央委員',
  政治局委員:'一中全會選舉政治局委員',政治局常委:'選舉政治局常委',總書記:'選舉中共中央總書記',
  黨軍委主席:'決定黨中央軍委組成人員',黨職交接:'黨內分工與交接',修憲建議:'中央全會討論修憲建議',
  修憲提議:'提請審議修正案草案',修憲表決:'全體代表表決',修憲公布:'公布施行修正案',
  國家主席:'全國人大選舉國家主席',國家軍委主席:'全國人大選舉國家中央軍委主席',國家副主席:'全國人大選舉國家副主席',
  總理提名:'國務院總理提名',總理決定:'全國人大決定總理人選',總理任命:'主席令任命總理',
  交接:'國家職務交接',施政:'施政',結束:'推演結束'
}
function meeting(s:Summit,c:Schedule){
  if(s.phase==='修憲提議')return '第 '+(c.nationalTerm-1)+' 屆全國人大常委會'
  if(s.phase==='修憲表決'||s.phase==='修憲公布'||s.date>=c.national)
    return '第 '+c.nationalTerm+' 屆全國人大'
  return '中共第 '+c.term+' 屆中央委員會'+(s.date<c.congress?'換屆籌備':'')
}
export function summitView(s:Summit):SummitView{
  if(s.phase==='施政')return policyView(s)
  const c=calendar(s.year),p=s.people[s.player]
  const detail=[meeting(s,c)+' · '+(s.year>2022?'假設會期與制度延續':'採用當年會期，人物及人事結果為推演'),
    p.name+' · '+ageOn(p.birth,s.date)+' 歲 · 健康 '+p.health+' · 精力 '+p.energy]
  if(s.phase==='動向'){
    detail.push('原公職與每一項新身分分開記錄。這屆的結果不會直接決定下一屆。')
    if(s.successor!==undefined)detail.push('曾表達接班意向 · '+s.people[s.successor].name+'。須重新考察並正式選任。')
  }
  if(s.phase==='醞釀'||s.phase==='考察'||s.phase==='徵詢'){
    detail.push(intention(s))
    if(seeking(s))detail.push('本次考察包含'+(p.crisis>=35?'尚未解決的危機、':'')+'施政成果、個別支持與既有交班承諾。')
  }
  if(fromPhase(s.phase)){
    const office=s.phase
    if(office==='中央委員')detail.push('本局只追蹤 '+data.sample.committee+' 個中央委員名額，其餘名額不在本次推演內。')
    if(office==='政治局委員'||office==='政治局常委')detail.push('本屆 '+capacity(s,office)+' 席，僅比較具備前一階段資格的人選。')
    if(office==='總書記')detail.push('只從本屆政治局常委中選出，無須先當滿上一屆常委。')
    if(office==='國家主席'&&s.year===2017){
      const a=s.amendment
      detail.push('任期條款 · '+a.result+(a.voted?'。整份草案獲 '+a.yes+' 票贊成，全體代表 '+a.total+' 人。':'。'))
    }
    if(office==='國家主席'||office==='國家副主席')detail.push('須年滿四十五周歲並具選舉權及被選舉權。'+
      (inForce(s)?'兩屆限制已刪除，仍須本次當選。':'本局連續任職不得超過兩屆。'))
    if(exclusive(office)&&!judgment(s,p,office)){
      const other=s.terms.find(r=>r.person===p.id&&r.office!==office&&exclusive(r.office)&&active(s,r))
      if(other)detail.push('若當選，將於就任日卸下'+other.office+'。其他職務仍分別交接。')
    }
    if(promise(s,p.id,office))detail.push('你已承諾本屆交出這項職務。')
    if(office==='黨軍委主席'||office==='國家軍委主席')detail.push('黨和國家的軍委主席分別依當期程序產生。')
  }
  if(s.phase.startsWith('修憲')){
    detail.push((s.amendment.historical?'沿用史實程序':'本局分歧推演')+' · 只處理國家主席、副主席連續任職限制，不改變總書記、軍委主席及總理的規則。')
    if(s.amendment.approach)detail.push(s.amendment.approach==='集中提議'?'本局先爭取提議支持，部分代表團仍對交接安排存疑。':
      '本局已向各地說明交接安排，提議與表決仍須各自達標。')
    if(s.phase==='修憲表決'&&s.amendment.sponsors!==undefined)
      detail.push('代表聯署 '+s.amendment.sponsors+' 人，已達提議門檻。聯署不計為贊成票。')
    if(s.phase==='修憲表決')detail.push('全體代表 '+s.amendment.total+' 人，至少 '+Math.ceil(s.amendment.total*2/3)+' 票贊成方可通過。')
    if(s.phase==='修憲公布')detail.push('修正案已表決通過。公布施行前仍按原文核對資格。')
  }
  if(s.phase.startsWith('總理')){
    detail.push('國務院總理連續任職不得超過兩屆。國家主席提名、全國人大決定，最後依主席令任命。')
    if(s.session.premier)detail.push('本屆提名人選 · '+s.people[s.session.premier.person].name)
  }
  if(s.phase==='結束')detail.push('逐職任期和最後一項已生效決定保留在履歷中。')
  return {date:s.date,title:labels[s.phase],detail,options:options(s),positions:playerOffices(s),
    history:s.history.map(r=>({...r})),ended:s.phase==='結束'}
}
export function summitStep(source:Summit,id:string):Summit{
  if(source.phase==='施政'&&id!=='next')return policyStep(source,id)
  if(source.phase!=='施政'&&!options(source).some(o=>o.id===id))throw invalid()
  const s=structuredClone(source),c=calendar(s.year),p=s.people[s.player],a=s.session
  const phase=s.phase
  if(fromPhase(phase)){
    if(!elect(s,phase,id==='withdraw-'+phase)){set(s,'結束');return s}
    if(phase==='總書記')delete s.successor
    const after=electionOrder[phase]!
    set(s,after,phase==='中央委員'?c.plenum:s.date)
    return s
  }
  switch(phase){
    case '動向':{
      a.mode=id==='retire'?'退休':id==='handoff'?'交班':id==='defer'?'暫緩':'參選'
      record(s,'換屆意向 · '+intention(s))
      set(s,'醞釀',s.year+'-08-15')
      break
    }
    case '醞釀':{
      if(id==='read-醞釀'){
        record(s,'已查閱換屆安排，本人未列入本輪人選。')
        set(s,'考察',s.year+'-09-15')
        break
      }
      a.assessment=id==='record'?'核實施政經歷':'跨部門協調'
      a.effort=id==='record'?(p.merit-p.crisis>=75?3:p.merit-p.crisis>=55?1:-2):
        p.skill>=80&&p.energy>=50?2:0
      record(s,'醞釀人選 · '+a.assessment+'。')
      set(s,'考察',s.year+'-09-15')
      break
    }
    case '考察':{
      const issue=judgment(s,p,'中央委員')
      record(s,id==='read-考察'?'現職及接續安排已核對，在任職務不提前移交。':
        issue?'中央委員考察意見 · '+issue+'。':'任職經歷與當期資格已查核，交付後續徵詢。')
      set(s,'徵詢',s.year+'-10-01')
      break
    }
    case '徵詢':{
      if(id==='read-徵詢'){
        a.voice='本人本輪未列入人選，已查閱徵詢紀錄'
      }else if(id==='pledge'){
        s.promises.push({person:p.id,office:'總書記',year:s.year})
        a.voice='承諾本次交出總書記'
      }else if(id==='consult'){
        a.effort+=p.support>=72&&p.crisis<30?4:p.support>=55?1:-1
        a.voice=p.support>=72&&p.crisis<30?'政策獲得部分同僚肯定':'仍有同僚對既有分工表示保留'
      }else{
        a.effort+=p.merit>=85&&p.skill>=80?3:1
        a.voice='依已有履歷參加比較'
      }
      record(s,'徵詢意見 · '+a.voice+'。')
      set(s,'中央委員',c.congress)
      break
    }
    case '黨職交接':
      handover(s)
      record(s,'黨內分工交接完成，國家職務另按原任期辦理。')
      if(s.year===2017){
        historicalLaw(s)
        set(s,'修憲建議',data.reform.recommend)
      }else nationalElection(s)
      break
    case '修憲建議':initiative(s,id);break
    case '修憲提議':proposal(s,id);break
    case '修憲表決':vote(s);break
    case '修憲公布':publish(s);break
    case '總理提名':
      if(id==='report-gap'||id==='withdraw'&&!ranking(s,'國務院總理',true).length){
        record(s,id==='withdraw'?'本人婉辭後本屆暫無其他合格人選，未作任命。':'本屆缺乏有權提名者或合格人選，未作任命。')
        set(s,'結束')
      }else selectPremier(s,id)
      break
    case '總理決定':case '總理任命':confirmPremier(s);break
    case '交接':
      handover(s)
      record(s,'本屆交接 · '+(playerOffices(s).join('、')||'已卸下最後一項職務')+'。')
      set(s,'施政')
      if(!playerOffices(s).length&&policyComplete(s))set(s,'結束')
      break
    case '施政':nextTerm(s);break
    default:throw invalid()
  }
  return s
}
