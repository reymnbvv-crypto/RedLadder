import rules from '../../data/scenarios/decisions.json' with {type:'json'}
import {resolveAuthority,officeAt,type OfficeBook} from '../domain/offices.ts'

export type Procedure=typeof rules.procedures[number]
export type Vacancy='屆中調離'|'任期屆滿'
export type Route='control'|'promote'|'direct'|'rejected'|'noStart'

export function procedureAt(id:string,reason:Vacancy,day:string,procedures=rules.procedures){
  const matches=procedures.filter(p=>p.seat===id&&p.vacancy===reason&&p.from<=day&&day<p.until)
  if(matches.length!==1)throw Error('任免程序缺漏或互斥 '+id)
  return matches[0]
}

function credentials(book:OfficeBook,who:string,rule:Procedure,day:string){
  return book.terms.filter(t=>{
    if(t.seat!==rule.requiredPost||t.person!==who||t.until>day||t.from.length!==10||t.until.length!==10)return false
    const anniversary=(Number(t.from.slice(0,4))+rule.years)+t.from.slice(4)
    return anniversary<=t.until
  })
}

// 比較實際使用的條件。原有等效履歷、未到任或不適用的推薦不得開啟重選。
export function shortlist(book:OfficeBook,rule:Procedure,day:string,route:Route){
  const seat=officeAt(book,rule.seat,day)
  if(!seat.vacant)throw Error('沒有已確認的正式缺額')
  const nominator=resolveAuthority(book,rule.nominate,day,'推薦').actor
  if(!nominator)throw Error('提名權待核')
  const list=[rule.original,'a','player'].map(person=>{
    const records=credentials(book,person,rule,day)
    const qualified=records.length>0
    const prior=records.some(t=>t.source!=='serve')
    const newCredit=person==='a'&&route==='promote'&&qualified&&!prior
    const running=person==='player'&&route==='direct'
    const nominated=person===rule.original||person==='a'&&qualified||running
    const recused=person===nominator
    const admitted=qualified&&nominated&&!recused
    const reason=recused?'提名人迴避':!qualified?'缺完整主官任期':!nominated?'未提出參選':
      newCredit?'本次提拔補足資歷':running?'本人參選獲提名':person===rule.original?'原定人選':'已有同等資歷'
    return {person,qualified,nominated,admitted,reason,records:records.map(t=>t.id),
      changed:admitted&&(newCredit||running)}
  })
  if(!list[0].admitted)throw Error('原定任職前提不成立，請查核')
  return {nominator,list}
}
export type Selection=ReturnType<typeof shortlist>

export function choose(book:OfficeBook,rule:Procedure,day:string,selection:Selection,votes:number){
  const decisionMaker=resolveAuthority(book,rule.decide,day,'任命').actor
  if(!decisionMaker)throw Error('決定權待核')
  if(!Number.isInteger(votes)||votes<0||votes>100)throw Error('測例票數超出範圍')
  const contender=selection.list.find(c=>c.changed)
  if(contender?.person===decisionMaker)throw Error('決定者必須迴避')
  // 只有入圍條件改變時使用驗收票數。它不代表史實選舉或正式玩法的考察權重。
  const winner=contender&&votes>50?contender.person:rule.original
  return {decisionMaker,winner,contender:contender?.person,votes:contender?votes:undefined}
}
