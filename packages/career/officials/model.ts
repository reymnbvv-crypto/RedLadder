// 1979 年一月上旬為第 0 期。任期一律左閉右開，對外展示截止當期。
export interface Term {
  seat:number
  from:number
  to?:number
  reason:string
  /** 接續同一席位前任的編號。只存事實，交接不代表提拔。 */
  predecessor?:number
  by?:number
  assessed?:number
  decided?:number
  procedure?:string
  development?:boolean
  extension?:{at:number;by:number;from:number;until:number}
  reviews?:{at:number;result:string;basis:string}[]
  exception?:Candidate['exception']
}
export interface Tour {
  place:number
  from:number
  until:number
  kind:'借調'|'掛職'
  /** 接收單位的帶教職位，並非暫借人員取得該職。 */
  seat:number
}
export type LinkKind='推薦'|'獲薦'|'共事'|'競逐'|'指導'|'受教'
export type Restriction={
  scope:'任用'|'履職'|'公職'|'入黨'|'黨權'|'錄用'|'晉薪'|'降低薪級'|'領導職'
  from:number;until?:number;source:string
  line?:'黨紀'|'組織'|'政務'|'行政';ceiling?:number
}
export type SanctionEffect={
  withheldPay?:Person['payStep']
  /** 待職中又降職，兩案均撤銷後仍按第一次降職前的本級起點核年資。 */
  originalInGrade?:number
  /** 原決定已完成交接。更正文書仍記撤職，但不再次撤掉合法取得的後任。 */
  priorRemoval?:string
  /** 新裁判要求再次交職，原案已執行的降級不重扣。 */
  priorGradeLoss?:string
  source:string;from:number;corrected?:number
  removal:boolean;dismissal:boolean;expelled:boolean;gradeLoss:number;adjustPension?:boolean
}
export type Placement={secondLine?:boolean;rotation?:boolean;source:string;from:number;former:number;grade:number;restored:boolean}
export type Departure={at:number;reason:'卸任'|'辭職'|'免職'|'撤職'|'開除'|'提前退休'|'退休'|'病退'|'退職'|'死亡'}
export type Custody={from:number;until?:number;kind:'在押'|'服刑'|'死緩';source:string}
export type Probation={source:string;from:number;until:number;months:number}
export const assessmentDimensions=['經濟','財政','民生','穩定','改革','危機處置','組織協調','培養幹部','廉政履職'] as const
export type AssessmentDimension=typeof assessmentDimensions[number]
// 只有核實過的工作才分類。綜合處室本身不證明做過改革、救災或帶教。
export function assessmentOf(field:string):AssessmentDimension|undefined{
  switch(field){
    case '工業':case '商業':case '農業':return '經濟'
    case '文教':case '民政':case '水利':case '交通':return '民生'
    case '綜合':case '組織':case '宣傳':return '組織協調'
    case '紀檢':case '監察':case '紀檢監察':return '廉政履職'
    default:return assessmentDimensions.find(d=>d===field)
  }
}
export type ResultSource={kind:'project'|'work';id:number}
export type ReviewFile={experience:string;gaps:string;receipts:(ResultSource&{at:number;lead:boolean})[]}
export interface Person {
  central?:import('./congress.ts').Membership[]
  id:number
  name:string
  birth:number
  sex:'男'|'女'
  home:number
  entered:number
  education:string
  party:boolean
  partyFrom?:number
  field:string
  training:number
  /** 近三年以驗收日入卷。延後回查另記經手日，分別核對任期與當級實績。 */
  results?:[at:number,field:string,success:boolean,lead:boolean,dimension?:AssessmentDimension|null,handledAt?:number,source?:ResultSource][]
  /** 本人上次參加核實的回執。沒有核實的來函不改寫。 */
  assessment?:ReviewFile&{at:number;seat:number;priority:string;proof:string}
  /** 每年只保留一筆代表性的主持成果，核實原件另由三年工作紀錄提供。 */
  achievements?:[number,string,AssessmentDimension?][]
  /** 同級同區年度考察，調升即失效。 */
  /** 當次實任職級已協調過退居二線，避免逐缺挪走原任。 */
  coordinatedSince?:number
  reserve?:{at:number;grade:number;place:number}
  feedback?:{at:number;grade:number;priority:string;field:string;agency?:string}
  /** 開放年份之前、沒有特定席位及職權的工作經歷。 */
  early:string
  seat:number|null
  /** 辭職交接完成後仍保留人物、任期和個人帳，不再撥退休收入。 */
  resigned?:number
  grade:number
  /** 待遇經單獨審核，既不改職務，也不增加表決權。 */
  payStep?:{grade:number;from:number;name:string}
  merit:number
  skill:number
  trust:number
  goal:string
  ambition:number
  integrity:number
  retire:number
  terms:Term[]
  tours:Tour[]
  assignment?:Tour
  /** 具名推薦隨簽署任期核對。過往提攜仍保留在雙方履歷。 */
  recommend?:{by:number;at:number}
  discipline?:number
  /** 任用、履職、交接、羈押和生死各自起算。舊壓力測例的 discipline 同時限制前兩者。 */
  restrictions?:Restriction[]
  sanctionEffects?:SanctionEffect[]
  awaitingPost?:Placement
  pendingRelease?:{at:number;source:string}
  departure?:Departure
  inspectionPay?:{at:number;permille:number}
  supervision?:{at:number;title:string}
  custody?:Custody
  additionalCustody?:Custody[]
  probation?:Probation
  additionalProbation?:Probation[]
  vital?:import('../vitality.ts').VitalRecord
  /** 退休待遇核定時的正式任地。搬遷不改變原核定。 */
  pension?:{from:number;permille:number;service:number;place?:number}
  /** 原一般公職已交接，仍有中央實職。末職卸任後才核對安置與退休。 */
  centralService?:{from:number;former:number}
  retirementHeld?:number
  handover?:number
  death?:{at:number;cause:string;source:string}
  /** 資歷按實際歷任累計，平調不重置同一級別的起算年月。 */
  inGrade:number
  holdUntil:number
  setbacks:number
  links:[number,LinkKind,number][]
}
const applies=(r:Restriction,t:number)=>r.from<=t&&t<(r.until??Infinity)
const serving=(c:Custody|Probation,t:number)=>c.from<=t&&t<(c.until??Infinity)
export const detained=(p:Pick<Person,'custody'|'additionalCustody'>,t:number)=>!!p.custody&&serving(p.custody,t)||!!p.additionalCustody?.some(c=>serving(c,t))
const free=(p:Person,t:number)=>(p.death?.at??Infinity)>t&&!detained(p,t)
function permitted(p:Person,t:number,scope:'履職'|'任用',grade=Infinity){
  if(p.probation&&serving(p.probation,t)||p.additionalProbation?.some(c=>serving(c,t))||(p.discipline??-Infinity)>t||!free(p,t))return false
  return !p.restrictions?.some(r=>(r.scope===scope&&(r.ceiling===undefined||grade>r.ceiling)||r.scope==='公職')&&applies(r,t))
}
export const mayHold=(p:Person,t:number,grade?:number)=>permitted(p,t,'任用',grade)
export const mayServe=(p:Person,t:number)=>permitted(p,t,'履職')
const restricted=(p:Person,t:number,scope:Restriction['scope'])=>p.restrictions?.some(r=>r.scope===scope&&applies(r,t))
export const mayJoin=(p:Person,t:number)=>!p.party&&free(p,t)&&!restricted(p,t,'入黨')
export const mayVote=(p:Person,t:number)=>p.party&&(p.partyFrom??-Infinity)<=t&&free(p,t)&&!restricted(p,t,'黨權')
export const mayRecruit=(p:Person,t:number)=>(p.death?.at??Infinity)>t&&!restricted(p,t,'錄用')&&!restricted(p,t,'公職')
export const mayLead=(p:Person,t:number)=>!restricted(p,t,'領導職')
type Earner=Pick<Person,'grade'|'restrictions'|'payStep'>
export const payGrade=(p:Earner,t:number)=>Math.max(0,Math.max(p.grade,p.payStep&&p.payStep.from<=t?p.payStep.grade:0)-(p.restrictions?.filter(r=>r.scope==='降低薪級'&&applies(r,t)).length??0))
export const paySeniority=(p:Earner,t:number)=>p.restrictions?.reduce((cut,r)=>r.scope==='晉薪'&&applies(r,t)?Math.min(cut,r.from):cut,t)??t
export interface Candidate {
  development?:boolean
  /** 越級批件只及本人本職與這一筆出缺。提早一級的批件不能轉用。 */
  exception?:{by:number;reason:string;at:number;leap?:{from:number;to:number;since:number}}
  id:number
  score:number
  reason:string
  sponsor:number|null
  /** 以提名當日的原卷為準，補查期間不重抽能力或初排。 */
  record?:{file:number;cross:number;support:number;failed:number;sponsorSeat:number|null;sponsorAt?:number;personal?:ReviewFile}
  verified?:number
  proof?:string
}
export type Answer='accept'|'defer'|'defer-lateral'|'refuse'|'local'|'province'
export type Review='review-file'|'review-cross'|'review-pass'
export type Preference='服從安排'|'留在本地'|'爭取交流'|'爭取黨務'|'主動爭取'
export interface Contest {
  /** 只在申請人本人獲任時生效。其餘候選人的交接日期不變。 */
  requestedStart?:number
  consult?:import('../council.ts').Consultation
  /** 本輪個案迴避。下一輪即使仍是同一個席位，也須另行認定。 */
  recusals?:number[]
  alternates?:Candidate[]
  since:number
  decision:number
  start:number
  candidates:Candidate[]
  procedure:string
  winner?:number
  answer?:Answer
  priority:string
  review?:Review
}
export interface Opening {
  /** 換屆決定後只留到下半月複核，不會擠掉既有考察。 */
  placement?:{person:number;until:number}
  since:number
  next:number
  /** 新設席位沒有前任，不從已撤銷的別席任選一人代填。 */
  previous?:number
  agent:number|null
  expires:number
  contest?:Contest
  viaExchange?:boolean
  priority?:string
}
export interface Seat {
  /** 辦公廳秘書的彙報關係跟隨職務，不攜走領導本人的權限。 */
  secretary?:boolean
  /** 同在中央的職位按機關分開核驗主管與議事權。 */
  agency?:string
  id:number
  key?:string
  place:number
  title:string
  grade:number
  person:number|null
  field:string
  /** 主官、分管領導或一般業務職務。 */
  chief:boolean
  party?:boolean
  committee?:boolean
  /** 合併後舊席保留編號與履歷，不再列入招募及接班預測。 */
  closedAt?:number
  opening?:Opening
}
export interface Offer {
  seat:number
  kind:'提拔'|'平調'|'借調'|'掛職'
  reason:string
  decision:number
  start:number
  until?:number
  candidates:number[]
}
export interface Hooks {
  reviewDuties?:()=>void
  underInquiry?:(id:number)=>boolean
  political?:(from:number,to:number,kind:'提名'|'支持'|'分歧'|'履約'|'失約'|'提攜',detail:string)=>void
  speaker?:(from:number,to:number)=>number
  needs?:(place:number)=>{budget:number;service:number;work:number;safety:number;support:number;economy?:number;stability?:number}
  family:(id:number)=>number
  evidence?:(id:number,seat:number)=>number
  support?:(id:number,seat:number,excluded?:readonly number[])=>number
  event:(msg:{text:string;people:number[];kind:string;seat?:number})=>void
  newcomer:(p:Person)=>void
}
export interface Supply {
  demand:number
  qualified:number
  matched:number
  gaps:{place:number;grade:number;count:number}[]
}
export interface OfficeWorld {
  leadership?:import('./centralService.ts').CentralService
  congress?:import('./congress.ts').Congress
  roster?:import('./congress.ts').Roster
  /** 兩個正常開局共用全國名冊。隔離試玩保留原分區與任職前史。 */
  national?:boolean
  protectedCities?:string[]
  guidance?:{at:number;seat:number;from:number;text:string}
  aim?:{key:string;kind:'地區'|'職位'|'部門';place:number;agency?:string;seat?:number;since?:number;from:number;until:number}
  renewals?:Record<number,{seat:number;at:number;next:number;result:string;rotation?:boolean}>
  council?:import('../council.ts').CouncilState
  /** 只在當次任期及分工內生效。原件和企業持份仍各歸本帳。 */
  businessPlans?:import('../enterprise.ts').Arrangement[]
  inLaws?:number[]
  seed:number
  t:number
  people:Person[]
  seats:Seat[]
  player:number|null
  offer:Offer|null
  nextOffer:number
  /** 半年內不詢本人平調，不延後提拔、借掛職或配偶的徵詢。 */
  lateralUntil?:number
  nextTour?:number
  pendingTour?:Offer
  preference?:Preference
  follow?:{id:number;seat:number;until:number}
  difficulty?:import('../api.ts').Difficulty
  spouse?:number
  /** 只記夫婦同意的平調目的地，實際提名、迴避與交接仍走任免程序。 */
  reunion?:{who:'本人'|'配偶'|'雙方';place:number;until:number}
  resignation?:{person:number;at:number;move:boolean}
  deferred?:{scope:'local'|'province';place:number;until:number}
  joinedCounts?:{hired:number;retired:number;crossed:number}
  /** 按到期時間索引，不遍歷卸任者。 */
  departures:Record<number,number[]>
  /** 只排尚未完成交接的席位。 */
  pending:number[]
  /** 有職級而待重新安排席次者，與已退休、開除及辭職分開。 */
  reassignments?:number[]
  totals:{
    hired:number
    retired:number
    resigned?:number
    promoted:number
    moved:number
    crossed:number
    exchanges:number
    vacancies:number[]
    maxActing:number
    gaps:number
  }
  supply:Supply
  shortage:Record<string,number>
  /** 壓力場景可在測試器裡指定暫停補充的期限。正常局不設定。 */
  suspendHiringUntil?:number
}
export type Entry={track?:import('../api.ts').EntryTrack;name:string;birth:number;sex:'男'|'女';home:number;education:string;party:boolean;skill:number;trust:number;field?:string}
