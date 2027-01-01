import {holder,type OfficeWorld,type Seat} from '../../packages/career/officials.ts'
import {mayServe} from '../../packages/career/officials/model.ts'

export type Handover={at:number;seat:number;person:number;term:number}

// 正式交接和撤職可能落在同一半月。原職的任期保留到下一期，當期已無權履職。
// 只有可對回原處分的異動能解釋此時職級或黨籍不同，普通交接仍逐席核對。
export function checkPost(w:OfficeWorld,s:Seat):Handover|undefined{
  const p=s.person===null?undefined:w.people[s.person],term=p?.terms.at(-1)
  if(!p||p.id!==s.person||p.seat!==s.id||p.death||s.opening||p.retire<=w.t||
    !term||term.seat!==s.id||term.from>w.t||term.to!==undefined)
    throw Error('任職、席次或退離不符 '+s.id)
  if(term.from===w.t&&term.predecessor!==undefined&&!w.people[term.predecessor]?.terms.some(
    other=>other.seat===s.id&&other.to!==undefined&&other.to<=term.from))
    throw Error('前任沒有同席交接紀錄 '+s.id)
  // 維持已執行的撤職時，必須找到到任前的原處分和更正日期，不能只憑後來的標記略過核對。
  const removals=p.sanctionEffects?.filter(e=>e.removal&&e.corrected===undefined&&e.from>=term.from).filter(e=>{
    if(!e.priorRemoval)return true
    const prior=p.sanctionEffects?.find(q=>q.source===e.priorRemoval&&q.removal&&!q.dismissal&&q.from<term.from&&
      q.corrected!==undefined&&q.corrected<=e.from&&q.gradeLoss===e.gradeLoss)
    if(!prior||e.dismissal)throw Error('撤職更正缺少交接前的原處分 '+s.id)
    return false
  })??[]
  const release=p.pendingRelease
  if(!release){
    if(p.departure||p.awaitingPost||s.party&&!p.party||p.grade!==s.grade||
      removals.length)
      throw Error('任職資格或職級不符 '+s.id)
    return
  }
  const stamps=removals.filter(e=>e.from===w.t)
  const blocked=p.restrictions?.some(r=>r.scope==='履職'&&r.source===release.source&&r.from===w.t&&(r.until??Infinity)>w.t)
  const loss=stamps.reduce((n,e)=>{
    if(!e.priorGradeLoss)return n+e.gradeLoss
    const earlier=p.sanctionEffects?.find(q=>q.source===e.priorGradeLoss&&q.from<term.from&&q.removal&&
      q.gradeLoss>0&&q.gradeLoss===e.gradeLoss&&q.corrected!==undefined&&q.corrected<=e.from)
    if(!earlier)throw Error('交接當期停權與處分不符 '+s.id)
    return n
  },0)
  if(release.at!==w.t||term.from!==w.t||p.departure?.at!==w.t||!stamps.some(e=>e.source===release.source)||
    !blocked||mayServe(p,w.t)||holder(w,s)||w.reassignments?.filter(id=>id===p.id).length!==1||
    s.party&&!p.party&&!stamps.some(e=>e.expelled)||p.grade!==Math.max(0,s.grade-loss))
    throw Error('交接當期停權與處分不符 '+s.id)
  return {at:w.t,seat:s.id,person:p.id,term:p.terms.length-1}
}

export function checkRelease(w:OfficeWorld,previous:Handover){
  const p=w.people[previous.person],old=p?.terms[previous.term]
  if(w.t!==previous.at+1||!old||old.from!==previous.at||old.seat!==previous.seat||old.to!==w.t||
    p.pendingRelease?.at===previous.at||p.seat===previous.seat&&p.terms.at(-1)===old)
    throw Error('停權後未如期結束原任期 '+previous.seat)
}
