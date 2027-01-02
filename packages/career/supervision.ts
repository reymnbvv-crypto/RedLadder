import data from '../../data/scenarios/supervision.json' with {type:'json'}
import type {Fact,Posting} from './events.ts'
import {rates} from './family.ts'
import {centralTermsAt,substantive} from './officials/centralService.ts'
import type {Society} from './society.ts'
import {isoEnd,year} from './time.ts'

export const discoveryRates=data
const benefits=new Set(['利益款項','第三方代付','收受財物','挪取公款'])
export function isBenefit(f:Fact):f is Fact&{payment:Posting}{
  return benefits.has(f.kind)&&!!f.payment&&Number.isSafeInteger(f.payment.cents)&&f.payment.cents>0
}

// 依行為時實任職務，不計後來的升降或薪級。中央委員等身分本身不等於中央實職。
function gradePoints(s:Society,subject:number,at:number){
  const w=s.w
  if(w.leadership&&centralTermsAt(w,subject,isoEnd(at)).some(a=>substantive(a.office)))return 8
  const term=w.people[subject].terms.findLast(a=>a.from<=at&&at<(a.to??Infinity))
  const grade=term?w.seats[term.seat].grade:0
  return grade>8?8:Math.max(0,grade-2)
}

// 呼叫端先按本人、時窗及知情範圍選件。以原件去重，同約分期先換算各年基準月薪再合併。
// 跨約只採最大一筆與次數，不把多筆的合計另作一筆大額收受。
export function receiptScale(receipts:readonly Fact[]){
  const seen=new Set<string>(),amounts=new Map<string,number>()
  let largest=0
  for(const f of receipts){
    if(!isBenefit(f)||seen.has(f.id))continue
    seen.add(f.id)
    const key=f.deal?'約/'+f.deal:'款/'+f.id
    const months=(amounts.get(key)??0)+f.payment.cents/rates(f.at)[0]
    amounts.set(key,months)
    largest=Math.max(largest,months)
  }
  return {largest,count:amounts.size}
}
const band=(rows:number[][],value:number)=>rows.findLast(([min])=>value>=min)??rows[0]
export function oversightRates(s:Society,subject:number,at:number,receipts:readonly Fact[],conductAt=at){
  const [,find,follow]=band(data.era,year(at)),grade=gradePoints(s,subject,conductAt)
  const {largest,count}=receiptScale(receipts)
  // 未知收受金額不當作小額。分期加總只容許浮點尾差，不將差一分的收據進位。
  const [,sizeF,sizeP]=count?band(data.months,largest*(1+Number.EPSILON*receipts.length)):[0,0,0]
  const [,repeatF,repeatP]=band(data.count,count)
  const [detection,pursuit]=data.difficulty[s.w.difficulty??'標準']
  return {find:(find+grade+sizeF+repeatF)*detection/100,
    follow:Math.min(data.followLimit,(follow+grade+sizeP+repeatP)*pursuit/100)}
}
