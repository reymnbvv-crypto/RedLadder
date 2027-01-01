import type {Origin} from './cases.ts'
import {accountOwner,officer,type Actor} from './events.ts'
import type {Game} from './life.ts'
import type {OfficeWorld} from './officials/model.ts'
import {conflicts} from './officials/regions.ts'
import type {Society} from './society.ts'

// 同一份收件原件會在每次派案、改派及調查時重查。只記住上次查到的行號，
// 不保留交易本身、行為日期、迴避結論或權限。換局、讀檔及索引失效都核對原編號。
const dealPosition=new WeakMap<Origin,number>()
export function originDeal(s:Society,o:Origin){
  if(o.deal===undefined)return
  const rows=s.deals.rows,position=dealPosition.get(o)
  if(position!==undefined&&rows[position]?.id===o.deal)return rows[position]
  const found=rows.findIndex(row=>row.id===o.deal)
  if(found<0)return
  dealPosition.set(o,found)
  return rows[found]
}

export function relatedOfficer(s:Society,id:number,other:number){
  return id===other||conflicts(s.w,id,other)||s.families[id]?.spouse?.officer===other||
    s.families[other]?.spouse?.officer===id||inLaws(s,id,other)
}

function inLaws(s:Society,id:number,other:number){
  if(s.w.player!==id&&s.w.player!==other)return false
  const peer=s.w.player===id?other:id,g=s as Partial<Game>
  return !!g.kin?.people.some(k=>k.marriage?.parent===peer&&k.marriage.at<=s.w.t&&
    (k.dead??Infinity)>s.w.t&&(g.estate?.people[k.marriage.spouse]?.deceased??Infinity)>s.w.t)
}

// 徵詢不授權。核對交接後的實際任期，避免落選、借調回任或重返同一席時沿用舊分工。
export function businessExcluded(s:Pick<Society,'w'>,who:number,place:number,field:string){
  const w=s.w
  if(w.player!==who||!w.businessPlans)return false
  const p=w.people[who],seat=p.assignment?.seat??p.seat,from=p.assignment?.from??p.terms.at(-1)?.from
  return w.businessPlans.some(a=>a.start===from&&a.start<=w.t&&
    a.seat===seat&&a.tour===!!p.assignment&&a.mode!=='隱瞞'&&a.mode!=='協商退出'&&
    a.duties.some(d=>(d.through===undefined||w.t<=d.through)&&d.places.includes(place)&&d.fields.includes(field)))
}
export function inLawConflict(w:OfficeWorld,id:number,other:number){
  return !!w.inLaws&&(id===w.player&&w.inLaws.includes(other)||other===w.player&&w.inLaws.includes(id))
}

// 只回傳迴避判斷，不對外提供持股名冊或隱名身分。本人、家人和企業帳分別核對。
// 委派及續查都採當時的持份。已退出者曾涉入的往來仍由當年原件、收付與簽辦另查。
export function connections(s:Society,id:number){
  const own=(a?:Actor)=>accountOwner(a)===id
  const kin=(other:number)=>other!==id&&relatedOfficer(s,id,other)
  const household=(a?:Actor)=>{
    const owner=accountOwner(a)
    return owner!==undefined&&relatedOfficer(s,id,owner)
  }
  const related=(a?:Actor)=>{
    if(!a?.startsWith('firm:'))return household(a)
    const g=s as Partial<Game>,t=s.w.t
    const firm=g.enterprise?.firms.find(f=>f.id===a)
    if(firm&&(household(firm.manager)||firm.shares.some(x=>x.units>0&&(household(x.owner)||household(x.via)))))return true
    const company=g.ventures?.firms.find(f=>f.id===a&&f.from<=t&&(f.closed===undefined||t<f.closed))
    if(company&&(household(company.manager)||company.owners.some(x=>x.units>0&&household(x.owner))))return true
    return s.w.player!==null&&household(officer(s.w.player))&&
      !!g.ventures?.jobs.some(j=>j.id===a&&j.from<=t&&(j.until===undefined||t<j.until))
  }
  return {own,kin,related}
}

// 主動監督與巡視都在取得材料前核對迴避，既有分工也要隨職權變化重驗。
export function originConflict(s:Society,id:number,o:Origin){
  if(relatedOfficer(s,id,o.subject))return true
  const {related}=connections(s,id)
  for(const key of [o.fact,...(o.extra??[])]){
    const f=s.book.facts[key]
    if(!f||f.at>s.w.t||f.actors.some(related)||related(f.office?.holder)||related(f.payment?.benefit))return true
  }
  const d=o.deal&&originDeal(s,o)
  return !!d&&(related(d.benefit)||related(d.partner)||[d.actor,d.broker,d.signedBy].some(x=>x!==undefined&&relatedOfficer(s,id,x)))
}
