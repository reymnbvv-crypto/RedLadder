import type {SummitOffice,Summit} from '../summit.ts'
import {dayLabel,isoEnd} from '../time.ts'
import {mayLead,mayServe,mayVote,type OfficeWorld,type Person} from './model.ts'

// 只讀取已議定的逐職任期。普通生涯的中央委員會名冊仍以 congress.ts 為準。
// 沿用高層推演的日曆、原人員編號及交接界線，不以分數、考察名單或提名授權。
export type CentralService=Pick<Summit,'terms'>
export const exclusive=(office:SummitOffice)=>office==='國家主席'||office==='國家副主席'||office==='國務院總理'
export const partyRole=(office:SummitOffice)=>office==='總書記'||office==='黨軍委主席'||office==='政治局常委'||office==='政治局委員'
export const substantive=(office:SummitOffice)=>exclusive(office)||office==='黨軍委主席'||office==='國家軍委主席'||office==='總書記'
// 舊案按行為日查任期，不能因事後失去黨籍而抹去當時的職務。
export function centralTermsAt(w:OfficeWorld,id:number,day:string){
  return w.leadership?.terms.filter(a=>a.person===id&&a.office!=='公職'&&a.office!=='中央委員'&&
    a.from<=day&&(!a.to||a.to>day))??[]
}
export function closeCentralRoles(w:OfficeWorld,p:Person,day:number,reason:string,scope:'party'|'state'|'all'='all'){
  if(!w.leadership)return
  const at=dayLabel(day)
  for(const a of centralTermsAt(w,p.id,at)){
    if(scope!=='all'&&partyRole(a.office)!==(scope==='party'))continue
    a.to=at
    a.reason=reason
  }
}
export function centralRoles(w:OfficeWorld,p:Person,t=w.t,day=isoEnd(t)){
  if(!w.leadership||p.death&&p.death.at<=t||p.resigned!==undefined&&p.resigned<=t||p.departure?.reason==='開除')return []
  return centralTermsAt(w,p.id,day).filter(a=>!partyRole(a.office)||p.party)
}
export function hasCentralPost(w:OfficeWorld,p:Person,t=w.t){
  return !!w.leadership&&centralRoles(w,p,t).some(r=>substantive(r.office))
}
export function servingOffice(w:OfficeWorld,p:Person,t=w.t){
  if(!mayServe(p,t))return false
  return p.seat!==null||!!w.leadership&&mayLead(p,t)&&centralRoles(w,p,t).some(a=>
    substantive(a.office)&&(!partyRole(a.office)||mayVote(p,t)))
}
export function centralDuties(w:OfficeWorld,p:Person,t=w.t){
  return centralRoles(w,p,t).filter(a=>substantive(a.office)).map(a=>a.office).join('、')
}
