import {dayLabel} from './time.ts'

export type Line='組織'|'黨紀'|'行政'|'政務'
export type Issuer='主管'|'行政監察'|'國家監察'
type Window=`${number}日`|`${number}個月`
export type Remedy={
  kind:'申訴'|'複審'|'複核'|'復核'|'再申訴'|'複議'
  agency:string;line:Line;period:string;deadline?:number;after?:number
  limit?:Window;response?:Window;extended?:Window
}
// 送達當天不計，月末取次月相應日或末日。未載調休表時只算公曆，不推定每一個週末都要順延。
function due(start:number,limit?:Window,closed:readonly number[]=[]){
  if(!limit)return
  const n=parseInt(limit,10)
  let last=start+n
  if(limit.endsWith('月')){
    const d=new Date(start*86400000),y=d.getUTCFullYear(),m=d.getUTCMonth()+n
    const end=new Date(Date.UTC(y,m+1,0)).getUTCDate()
    last=Date.UTC(y,m,Math.min(d.getUTCDate(),end))/86400000
  }
  while(closed.includes(last))last++
  return last
}
export const remedyDeadline=(item:Remedy,servedDay:number,closed:readonly number[]=[])=>due(servedDay,item.limit,closed)
export const remedyResponse=(item:Remedy,acceptedDay:number,extended=false,closed:readonly number[]=[])=>
  due(acceptedDay,extended&&item.extended?item.extended:item.response,closed)

type Route={organization:boolean;party:boolean;administration:boolean;issuer:Issuer;special:boolean}
export function rights(decided:number,served:number,lines:Route,basis:string[]){
  const iso=dayLabel(decided),rows:Remedy[]=[]
  function add(line:Line,kind:Remedy['kind'],agency:string,limit?:Window,response?:Window,after?:number,extended?:Window){
    const period=(after!==undefined?'收到前次處理結果後':'收到決定後')+
      (limit?limit+'內提出':'可提出，提出期限另核')+
      (response?'，受理後'+response+'內辦理':'')+(extended?'，複雜案件最長'+extended:'')
    const row:Remedy={line,kind,agency,period,limit,response,after,extended}
    if(after===undefined&&limit)row.deadline=remedyDeadline(row,served)
    return rows.push(row)-1
  }
  if(lines.organization){
    const first=add('組織','申訴','原決定黨委（黨組）',undefined,'1個月')
    add('組織','再申訴','上級組織人事部門',undefined,'2個月',first,'3個月')
    basis.push('組織處理規定試行第 12、13 條。書面申訴不停執行。')
  }
  if(lines.party){
    const response=iso>='2019-01-01'?'3個月':undefined
    const first=add('黨紀','申訴',iso>='1993-09-01'?'原批准黨委或紀委':'原決定黨組織',undefined,response)
    add('黨紀','再申訴','上級黨組織',undefined,response,first)
    basis.push(response?'監督執紀工作規則第 59 條。三個月為複議複查辦理期間。':
      iso>='1991-07-13'?'黨紀審理程序第 23～27 條。複查改判報原批准組織。':'當時黨章保障申訴，提出期限待核。')
  }
  if(!lines.administration)return rows
  if(lines.issuer==='國家監察'){
    const first=add('政務','複審','原決定監察機關','1個月','1個月')
    add('政務','複核','上一級監察機關','1個月','2個月',first)
    basis.push((iso>='2025-06-01'?'修正監察法第 56 條':'監察法第 49 條')+'。上級複核為最終決定。')
    return rows
  }
  const supervisor=lines.issuer==='主管'
  const appeal='同級行政監察機關',review='原決定行政監察機關',next='上級行政監察機關'
  if(lines.special&&iso<'1997-05-09'){
    const first=add('行政','申訴',supervisor?appeal:review,undefined,'3個月')
    add('行政','複核',next,undefined,'3個月',first)
    basis.push('1988 年貪污賄賂行政處分暫行規定第 20～22 條。三個月內未辦結須告知原因，與一般程序競合另核。')
  }else if(iso>='1997-05-09'&&iso<'2018-03-20'){
    const first=add('行政',supervisor?'申訴':'複審',supervisor?appeal:review,'30日','30日')
    add('行政','複核',next,'30日','60日',first)
    basis.push(iso>='2010-10-01'?'行政監察法修正第 38、40 條。':'行政監察法第 37、39 條。')
  }else if(iso>='1990-12-09'&&iso<'1997-05-09'){
    const first=add('行政',supervisor?'申訴':'複審',supervisor?appeal:review,
      supervisor?undefined:'15日',supervisor?undefined:'1個月')
    add('行政','複核',next,undefined,supervisor?undefined:'2個月',first)
    basis.push('行政監察條例第 40～44 條。十五日僅適用於監察決定的第一段複審。')
  }
  if(!supervisor)return rows
  if(iso>='2006-01-01'){
    const to='同級公務員主管部門或原處理機關的上級機關'
    const first=add('行政','複核','原處理機關','30日','30日')
    for(const route of [undefined,first]){
      const appeal=add('行政','申訴',to,route===undefined?'30日':'15日','60日',route,'90日')
      add('行政','再申訴','上級機關（原申訴處理機關須為省級以下）',undefined,undefined,appeal)
    }
    basis.push(iso>='2019-06-01'?'公務員法第 95、96 條。':'公務員法第 90、91 條。')
  }else if(iso>='1993-10-01'){
    add('行政','複核','原處理機關','30日')
    add('行政','申訴','同級人民政府人事部門','30日')
    basis.push('國家公務員暫行條例第 81 條。')
  }else if(!lines.special){
    add('行政','複議','原處理機關','1個月')
    add('行政','申訴','上級機關')
    basis.push('1957 年獎懲暫行規定第 12 項。')
  }
  return rows
}
