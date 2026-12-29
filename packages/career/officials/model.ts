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
  scope:'任用'|'履職'|'公職'
  from:number;until?:number;source:string
}
export type Departure={at:number;reason:'卸任'|'辭職'|'免職'|'開除'|'提前退休'|'退休'|'病退'|'死亡'}
export type Custody={from:number;until?:number;kind:'在押'|'服刑'|'死緩';source:string}
export interface Person {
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
  /** 最近三年核實過的工作。以點數整合卷宗，僅供當時的考察查對。 */
  results?:[number,string,boolean,boolean][]
  /** 每年只保留一筆代表性的主持成果，核實原件另由三年工作紀錄提供。 */
  achievements?:[number,string][]
  /** 同級同區年度考察，調升即失效。 */
  reserve?:{at:number;grade:number;place:number}
  feedback?:{at:number;grade:number;priority:string;field:string}
  /** 開放年份之前、沒有特定席位及職權的工作經歷。 */
  early:string
  seat:number|null
  /** 辭職交接完成後仍保留人物、任期和個人帳，不再撥退休收入。 */
  resigned?:number
  grade:number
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
  recommend?:{by:number;at:number}
  discipline?:number
  /** 任用、履職、交接、羈押和生死各自起算。舊壓力測例的 discipline 同時限制前兩者。 */
  restrictions?:Restriction[]
  departure?:Departure
  custody?:Custody
  death?:{at:number;cause:string;source:string}
  /** 資歷按實際歷任累計，平調不重置同一級別的起算年月。 */
  inGrade:number
  holdUntil:number
  setbacks:number
  links:[number,LinkKind,number][]
}
function permitted(p:Person,t:number,scope:'履職'|'任用'){
  if((p.discipline??-Infinity)>t||p.death&&p.death.at<=t||p.custody&&p.custody.from<=t&&t<(p.custody.until??Infinity))return false
  return !p.restrictions?.some(r=>(r.scope===scope||r.scope==='公職')&&r.from<=t&&t<(r.until??Infinity))
}
export const mayHold=(p:Person,t:number)=>permitted(p,t,'任用')
export const mayServe=(p:Person,t:number)=>permitted(p,t,'履職')
export interface Candidate {
  id:number
  score:number
  reason:string
  sponsor:number|null
  /** 以提名當日的原卷為準，補查期間不重抽能力或初排。 */
  record?:{file:number;cross:number;support:number;failed:number;sponsorSeat:number|null}
  verified?:number
  proof?:string
}
export type Answer='accept'|'defer'|'refuse'|'local'|'province'
export type Review='review-file'|'review-cross'|'review-pass'
export type Preference='服從安排'|'留在本地'|'爭取交流'|'爭取黨務'|'主動爭取'
export interface Contest {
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
  since:number
  next:number
  previous:number
  agent:number|null
  expires:number
  contest?:Contest
  viaExchange?:boolean
  priority?:string
}
export interface Seat {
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
  political?:(from:number,to:number,kind:'提名'|'支持'|'分歧'|'履約'|'失約'|'提攜',detail:string)=>void
  speaker?:(from:number,to:number)=>number
  needs?:(place:number)=>{budget:number;service:number;work:number;safety:number;support:number}
  family:(id:number)=>number
  evidence?:(id:number,seat:number)=>number
  support?:(id:number,seat:number)=>number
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
  council?:import('../council.ts').CouncilState
  seed:number
  t:number
  people:Person[]
  seats:Seat[]
  player:number|null
  offer:Offer|null
  nextOffer:number
  nextTour?:number
  pendingTour?:Offer
  preference?:Preference
  follow?:{id:number;seat:number;until:number}
  difficulty?:'寬鬆'|'標準'|'寫實'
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
export type Entry={name:string;birth:number;sex:'男'|'女';home:number;education:string;party:boolean;skill:number;trust:number;field?:string}
