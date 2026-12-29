// 遊戲畫面只接收當事人可知的資料。內部金額記到分，畫面傳元。
export const origins=[1979,1991] as const
export const backgrounds=['工農家庭','知識分子','基層幹部','高幹子弟','經商家庭'] as const
export const schools=['中專','大專','大學','研究生'] as const
export const majors=['農業','工業','財經','中文','法律'] as const
export const focuses=['實地調研','主持工作','進修培訓','經營人脈','照顧家庭'] as const
export const budgets=['節儉','適中','寬裕'] as const
export type Setup={
  year:1979|1991;seed:number;name:string;sex:'男'|'女';age:number;month:number
  background:typeof backgrounds[number];education:typeof schools[number];major:typeof majors[number]
  place:number;party:boolean;married:boolean
}
export const defaults:Setup={year:1979,seed:1979,name:'沈明遠',sex:'男',age:22,month:1,background:'工農家庭',
  education:'大學',major:'農業',place:0,party:false,married:false}
export const entryAge=(education:Setup['education'])=>[19,20,22,25][schools.indexOf(education)]
export type Action=
  |{type:'advance';ticks:number} // 1 / 2 / 24 / 240（至下一件事）
  |{type:'choose';id:string}
  |{type:'plan';focus:typeof focuses[number];schedule:typeof focuses[number][]} // 0 或 3 個時段
  |{type:'budget';budget:typeof budgets[number]}
  |{type:'visit';id:number;intent:'請益'|'合作'|'推薦'} // 消耗本半月一個時段
  |{type:'spend';id:string}
export type Fact={label:string;value:string}
export type Option={id:string;title:string;detail:string;disabled?:string}
export type Decision={kind:string;title:string;body:string;options:Option[];facts:Fact[]}
export type Officer={id:number;name:string;age:number;place:string;post:string;grade:string;relation:string}
export type Dossier=Officer & {bio:Fact[];terms:Fact[];links:Fact[];canVisit:boolean;canRecommend:boolean;hint:string}
export type RecordLine={date:string;kind:string;text:string;person?:number}
export type FamilyView={
  spouse:string;children:string;note:string;budget:typeof budgets[number];harmony:number
  cash:number;debt:number;assets:number;income:number;expenses:number
  breakdown:Fact[];ledger:RecordLine[];options:Option[]
}
export type View={
  start:Setup;t:number;year:number;date:string;elapsed:string;me:Dossier;retire:string;ended:boolean
  team:Officer[];boss?:Officer;stats:Fact[];bio:Fact[];governance:Fact[]
  merit:number;skill:number;trust:number;energy:number;goal:string
  focus:typeof focuses[number];schedule:typeof focuses[number][];visits:number
  decision:Decision|null;family:FamilyView;log:RecordLine[];news:RecordLine[]
  briefing:string;objective:string
}
export type Place={id:number;county:string;city:string;province:string}
export type Slot={key:string;mode:'自動'|'手動'|'決定前';time:number;name:string;date:string;post:string;year:number;bytes:number;version:string;label?:string;parent?:string}
export type Request=
 |{type:'list'}
 |{type:'create';setup:Setup}
 |{type:'sample';year:1979|1991}
 |{type:'load'|'forget';key:string}
 |{type:'rename';key:string;label:string}
 |{type:'manual'|'current'}
 |{type:'export';key?:string}
 |{type:'import';json:string}
 |{type:'act';action:Action}
 |{type:'person';id:number}
 |{type:'search';q:string}
export type Result={
  slots:Slot[];usage:{bytes:number;quota?:number;usage?:number};places:Place[];version:string
  view?:View;key?:string;json?:string;person?:Dossier;matches?:Officer[];error?:string;dirty?:boolean
}
