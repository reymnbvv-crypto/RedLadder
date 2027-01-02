// 遊戲畫面只接收當事人可知的資料。內部金額記到分，畫面傳元。
export const edition='1F.6'
// 同一指標的名稱、單位及收支方向由決策、帳簿與回執共用。金額傳元，內部以分記帳者先換算。
export const civicLabels={service:'公共服務',safety:'生態安全',support:'民意支持',work:'就業',economy:'經濟',stability:'社會穩定',budget:'地方財力',debt:'地方債務'} as const
const currency=new Intl.NumberFormat('zh-TW',{minimumFractionDigits:2,maximumFractionDigits:2})
export const yuan=(value:number)=>currency.format(value)+' 元'
export function balance(label:string,before:number,after:number,unit:'元'|'點'|'個時段'|'條'='點'){
  const print=unit==='元'?currency.format:String
  return label+' '+print(before)+' → '+print(after)+' '+unit
}
export function effort(energy:number,slots=0){
  return [slots?'時段 −'+slots:'',energy?'精力 −'+energy:''].filter(Boolean).join(' · ')
}
export const meetingModes=['重點親議','逐案親議','委託日常'] as const
export const domains=['人事','施政','家事','財產','企業','辦案','人際'] as const
export type Domain=typeof domains[number]
export type Orders=Record<Domain,typeof meetingModes[number]>
export const scenarios=['study','race','arrival','finance','slate','retirement','takeover','review','policy','hazard','overlap'] as const
export type Scenario=typeof scenarios[number]
export const mirrors=['代付當事人','代付調查','代付審理','代付批准','舊案前任','舊案現查','代付分工'] as const
export type Mirror=typeof mirrors[number]
export const mortalities=['緩和','標準','寫實'] as const
export const lifeRoutes=['提前退休','辭職下海'] as const
export type LifeRoute=typeof lifeRoutes[number]
export const trials=['重案申辯','上訴改判','服刑','死緩','死刑覆核','停止執行','不予核准'] as const
export type Trial=typeof trials[number]
export const origins=[1979,1991] as const
export const backgrounds=['工農家庭','知識分子','基層幹部','高幹子弟','經商家庭'] as const
export const schools=['中專','大專','大學','研究生'] as const
export const majors=['農業','工業','財經','中文','法律'] as const
export const focuses=['實地調研','主持工作','進修培訓','經營人脈','照顧家庭','休養調整'] as const
export const pursuits=['爭取升遷','爭取培訓','爭取交流'] as const
export type Pursuit=typeof pursuits[number]
export const originalDifficulties=['寬鬆','標準','寫實'] as const
export const difficulties=['暢玩',...originalDifficulties] as const
export type Difficulty=typeof difficulties[number]
export const assisted=(d?:Difficulty)=>d==='暢玩'||d==='寬鬆'
export const reviewCost=(d:typeof difficulties[number]='標準')=>({暢玩:1,寬鬆:1,標準:2,寫實:3})[d]
export const preferences=['服從安排','留在本地','爭取交流','爭取黨務','主動爭取'] as const
export const spouseTypes=['一般','幹部','隨機'] as const
export const intents=['請益','合作','推薦','探詢消息','爭取推薦','公開支持','承接要務','邀請協辦','跟隨調任','培養後進'] as const
export type Intent=typeof intents[number]
export const budgets=['節儉','適中','寬裕','優渥','奢華'] as const
export const entryTracks=['省直機關','中央機關','領導秘書'] as const
export type EntryTrack=typeof entryTracks[number]
export const requiredSchool=(entry:EntryTrack)=>entry==='中央機關'?'大學':'大專'
export type Setup={
  entry?:EntryTrack
  audition?:'雙職家庭'
  trial?:Trial
  mirror?:Mirror
  mortality?:typeof mortalities[number]
  route?:LifeRoute
  inspection?:import('./inspectionCareer.ts').InspectionTrack
  scenario?:Scenario
  year:1979|1991;seed:number;name:string;sex:'男'|'女';age:number;month:number
  background:typeof backgrounds[number];education:typeof schools[number];major:typeof majors[number]
  place:number;party:boolean;married:boolean;difficulty?:typeof difficulties[number];spouseType?:typeof spouseTypes[number]
}
export const defaults:Setup={year:1979,seed:1979,name:'沈明遠',sex:'男',age:22,month:1,background:'工農家庭',
  education:'大學',major:'農業',place:0,party:false,married:false,difficulty:'標準',spouseType:'一般'}
export const entryAge=(education:Setup['education'])=>[19,20,22,25][schools.indexOf(education)]
export type Action=
  |import('./vitality.ts').VitalityAction
  |import('./ventures.ts').VenturesAction
  |import('./estate.ts').EstateAction
  |import('./legacy.ts').LegacyAction
  |import('./separation.ts').ExitAction
  |{type:'after';years:number}
  |import('./kin.ts').KinAction
  |import('./holdings.ts').AssetAction
  |import('./enterprise.ts').BusinessAction
  |import('./finance.ts').FinanceAction
  |import('./deals.ts').DealAction
  |import('./blocs.ts').BlocAction
  |import('./cases.ts').CaseAction
  |import('./justice.ts').RightAction
  |import('./inspectionCareer.ts').InspectionAction
  |import('./visit.ts').VisitAction
  |import('./oversight.ts').DeskAction
  |{type:'order';area:Domain;mode:typeof meetingModes[number]}
  |{type:'advance';ticks:number;watch?:true} // 1 / 2 / 24 / 240（至下一件事）
  |{type:'choose';id:string}
  |{type:'priority';key:string}
  |{type:'dismissAdvice'}
  |{type:'plan';focus:typeof focuses[number];schedule:typeof focuses[number][];pursuits?:Pursuit[]} // 空陣列為腳本指定三格同一事務的簡寫
  |{type:'budget';budget:typeof budgets[number]}
  |{type:'visit';id:number;intent:Intent} // 消耗本半月一個時段
  |{type:'spend';id:string;guest?:number}
  |{type:'aim';key:string}
  |{type:'preference';value:typeof preferences[number]}
  |{type:'meeting';mode:typeof meetingModes[number]}
  |{type:'works';id:number;mode:'inspect'|'direct'|'assign'|'release'|'appeal'|'refer';person?:number}
  |{type:'dispute';key:string}
  |{type:'directive';key:string}
  |{type:'province';key:string}
  |{type:'policy';topic:string;lead:number;fund:number}
export type Fact={label:string;value:string;key?:string;section?:'basis'|'position'|'attachment'|'reason'}
export type Option={id:string;title:string;detail:string;disabled?:string;confirm?:string
  action?:string;condition?:string;cost?:string;income?:string;forecast?:string;next?:string;risk?:string}
export type Decision={dealIds?:string[];people?:{id:number;name:string}[];kind:string;title:string;body:string;options:Option[];facts:Fact[]
  beforeTransfer?:{pay:number;income:number;spouse:number;shared:number;rent:number;due:number;fees:number;nursing:number}
  topic?:string;notified?:boolean;values?:Partial<Record<'企業名稱'|'請託標的',string>>
  event?:{type:string;role:string;stage:string;variant?:string;question?:string;background?:string}
  voice?:{id:string;source:string;channel:string;line:string}}
export type Officer={id:number;name:string;age:number;place:string;post:string;grade:string;relation:string}
export type Dossier=Officer & {bio:Fact[];terms:Fact[];links:Fact[];canVisit:boolean;canRecommend:boolean;hint:string;actions:Option[]}
export type RecordLine={date:string;kind:string;text:string;person?:number;source?:string}
export type FamilyView={
  outlook:{available:number;warning:boolean;text:string;details:Fact[];future:string[]}
  pupils?:ReturnType<typeof import('./childSupport.ts').studentView>
  budgetOptions:{budget:typeof budgets[number];costs:string;balance:string;effect:string}[]
  spouse:string;spouseId?:number;children:string;note:string;budget:typeof budgets[number];harmony:number
  cash:number;debt:number;assets:number;income:number;expenses:number
  agreements:Fact[];breakdown:Fact[];ledger:RecordLine[];options:Option[]
}
export type View={
  intent:{current:string;limits?:Fact[];options:{key:string;title:string;source:string;detail:string;blocked?:string}[]}
  orders:Orders
  kin:ReturnType<typeof import('./kin.ts').kinView>
  holdings:ReturnType<typeof import('./holdings.ts').holdingsView>
  enterprise:ReturnType<typeof import('./enterprise.ts').enterpriseView>
  finance:ReturnType<typeof import('./finance.ts').financeView>
  deals:ReturnType<typeof import('./deals.ts').dealsView>
  blocs:ReturnType<typeof import('./blocs.ts').blocsView>
  vitality:ReturnType<typeof import('./vitality.ts').vitalityView>
  ventures:ReturnType<typeof import('./ventures.ts').venturesView>
  estate:ReturnType<typeof import('./estate.ts').estateView>
  legacy:ReturnType<typeof import('./legacy.ts').legacySummary>
  exit:ReturnType<typeof import('./separation.ts').exitView>
  committee?:{term:number;at:string;full:number;alternate:number;vacancies:number;principals:{id:number;name:string}[];reserves:{id:number;name:string}[]}
  centralReport?:ReturnType<typeof import('./centralElection.ts').centralReport>
  centralOnly?:boolean
  active:boolean;confined:boolean;stopForNotice:boolean;after:number
  duty:ReturnType<typeof import('./oversight.ts').deskView>
  justice:ReturnType<typeof import('./justice.ts').justiceView>
  cases:ReturnType<typeof import('./cases.ts').casesView>
  start:Setup;t:number;year:number;date:string;elapsed:string;me:Dossier;retire:string;ended:boolean
  team:Officer[];boss?:Officer;stats:Fact[];bio:Fact[];governance:Fact[]
  merit:number;skill:number;trust:number;energy:number;goal:string
  focus:typeof focuses[number];schedule:typeof focuses[number][];visits:number
  pursuits:Pursuit[];planning:import('./timetable.ts').Planning
  advice?:{visit?:{id:number;name:string};proposal?:string;host?:string}
  decision:Decision|null;family:FamilyView & {guests:number[]};log:RecordLine[];news:RecordLine[]
  briefing:string;lastSchedule?:string;objective:string;preference:typeof preferences[number]
  careWarning:string
  commitments:import('./commitments.ts').Commitment[]
  deadlines:import('./commitmentTime.ts').Deadline[]
  exchanges:ReturnType<typeof import('./council.ts').exchangesView>
  homePromises:ReturnType<typeof import('./household.ts').homePromises>
  council:import('./council.ts').CouncilView|null
  reviewReceipt?:{heading:string;summary:string;files:{text:string;work?:number}[]}
  region:import('./leadership.ts').RegionView
  stamina:string
  disputes:import('./disputes.ts').Disputes
  coordination:import('./directives.ts').Coordination
  province:import('./governance.ts').GovernanceView
  policy:import('./policy.ts').PolicyView
  relations:import('./network.ts').KnownNetwork
}
export type Place={id:number;county:string;city:string;province:string;city1991?:string}
export type Slot={key:string;stamp:string;mode:'自動'|'手動'|'決定前';time:number;name:string;date:string;post:string;year:number;bytes:number;version:string;label?:string;parent?:string}
export type Request=
 |{type:'list'}
 |{type:'create';setup:Setup}
 |{type:'sample';year:1979|1991;scene?:'review'|'policy'|'family'|Scenario|Trial|Mirror|LifeRoute}
 |{type:'load';key:string}
 |{type:'forget';key:string;stamp:string}
 |{type:'rename';key:string;label:string;stamp:string}
 |{type:'manual'|'current'|'biography'}
 |{type:'export';key?:string}
 |{type:'import';json:string}
 |{type:'act';action:Action}
 |{type:'inquiry';file:string;version:number}
 |{type:'person';id:number}
 |{type:'search';q:string}
export type Result={
  inquiry?:ReturnType<typeof import('./oversight.ts').inquiryView>
  biography?:import('./biography.ts').Biography
  slots:Slot[];usage:{bytes:number;quota?:number;usage?:number};places:Place[];version:string
  viewUnavailable?:boolean
  view?:View;key?:string;json?:string;person?:Dossier;matches?:Officer[];error?:string;dirty?:boolean
}
