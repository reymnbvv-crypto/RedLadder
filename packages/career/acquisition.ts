import data from '../../data/scenarios/acquisition.json' with {type:'json'}
import type {FileCase,Origin} from './cases.ts'
import type {Deal} from './deals.ts'
import {known,type Actor,type Exhibit,type Fact} from './events.ts'
import type {Game} from './life.ts'
import type {Society} from './society.ts'
import {roll,year} from './time.ts'
import {isBenefit} from './supervision.ts'

export type AcquisitionKind=keyof typeof data.rates
export function acquisitionRate(at:number,kind:AcquisitionKind){
  const i=data.years.findLastIndex(y=>year(at)>=y)
  return data.rates[kind][Math.max(0,i)]
}

const household=new Set(['親屬冒名','核對代付','默許保留'])
const dialogue=new Set(['達成約定','知情','主動索求','請託','政治引薦','婉拒','拒絕','撤回'])
const official=new Set(['職權干預','關說','簽辦','婉拒關說','工程驗收結果','人事推薦結果','資源分配結果','申報迴避'])
const businesses=new Set(['違規經商','經營','營業收付','分紅','共同出資','退資'])
function category(f:Fact,witness?:Actor):AcquisitionKind|undefined{
  if(witness)return witness.startsWith('kin:')?'家屬參與':'第三人有效證言'
  if(household.has(f.kind))return '家屬參與'
  if(dialogue.has(f.kind))return '私約'
  if(businesses.has(f.kind))return '企業'
  if(f.payment||f.kind==='退還實物')return '收付'
  if(official.has(f.kind))return '公務文件'
}

// 本人能就親歷作證，或說明收到的完整轉告。後者不能倒推本人曾在現場。
export function testimonySource(s:Society,f:Fact,witness:Actor){
  if(witness.startsWith('house:')||witness.startsWith('unit:')&&!witness.startsWith('unit:firm:'))return
  if(witness.startsWith('officer:')){
    const person=s.w.people[Number(witness.slice(8))]
    if(!person||(person.death?.at??Infinity)<=s.w.t)return
  }
  if(witness.startsWith('kin:')&&((s as Partial<Game>).kin?.people.find(k=>k.id===witness)?.dead??Infinity)<=s.w.t)return
  const seen=known(s,witness,f.id)
  const direct=(who:Actor)=>f.actors.includes(who)&&known(s,who,f.id,f.at).some(k=>k.how==='親歷'&&k.text===f.text)
  return seen.find(k=>k.how==='親歷'&&k.text===f.text&&k.at===f.at&&f.actors.includes(witness))??
    seen.find(k=>k.how==='告知'&&k.by&&k.by!==witness&&direct(k.by)&&k.text.endsWith(f.text))
}

const verified=(p:Exhibit)=>!!p.evidence&&p.evidence.channel!=='受理'&&p.evidence.channel!=='送件'&&
  (p.kind==='核實'||p.kind==='原件')&&p.evidence.validOffice!==false

// 收件、附件和原件分開。巡視筆錄或來信提及的案號只能指路，不能循 links 推定已取得整宗交易。
export function supplied(s:Society,origins:readonly Origin[],pieces:readonly Exhibit[],f:Fact){
  if(pieces.some(p=>p.fact===f.id&&p.at<=s.w.t&&(verified(p)||
    p.kind==='反證'&&p.evidence?.channel==='送件'&&p.evidence.witness&&
    known(s,p.evidence.witness,f.id,p.at).some(k=>k.how==='親歷'&&k.text===f.text))))return true
  return origins.some(o=>{
    const source=s.book.facts[o.fact]
    if(!source||!o.mandatory||o.at>s.w.t||f.at>o.at)return false
    if(o.fact===f.id||o.extra?.includes(f.id))return true
    return source.links?.includes(f.id)&&(source.kind==='審計移送'||source.kind==='指定移送'||source.attachments?.includes(f.id))
  })
}

function context(s:Society,origins:readonly Origin[],f:Fact,deal?:Deal,witness?:Actor){
  const points=data.adjust
  // 只看當事人在這筆往來的實際立場。盟友、失約、具名配合三者擇一，不按人數累加。
  const involved=(a:Actor)=>witness?witness===a:f.actors.includes(a)
  if(origins.some(o=>{
    const r=s.book.facts[o.fact]
    return r&&r.at<=s.w.t&&['正式反映','自報'].includes(r.kind)&&r.actors.some(involved)&&
      (r.links?.includes(f.id)||f.deal&&r.deal===f.deal)
  }))return points.cooperate
  if(!deal||deal.id!==f.deal)return 0
  if(deal.stage==='失約'&&(deal.finished??Infinity)<=s.w.t&&involved(deal.partner))return points.broken
  const pact=s.blocs?.groups[deal.partner]?.pacts[deal.id]
  return pact&&(involved(deal.partner)||pact.kin&&involved(pact.kin)||pact.officers.some(id=>involved(`officer:${id}`)))?
    points.allied:0
}

// 由已核對授權及材料範圍的調查路徑呼叫。案號、經辦者、難度與調卷日均不進抽樣。
// 新權限和同一爭點的獨立原件只各調高門檻一次，補核、分案或退休後重查都沿用原值。
export function acquire(s:Society,c:FileCase,origins:readonly Origin[],pieces:readonly Exhibit[],f:Fact,deal?:Deal,witness?:Actor){
  if(!origins.length||!s.book.facts[f.id]||f.at>s.w.t)return false
  if(witness&&!testimonySource(s,f,witness))return false
  const kind=category(f,witness)
  // 未具名交易的獨立收付有時從「來源核對」進卷，仍須按給付本身核實。
  if(!kind||!isBenefit(f)&&!origins.some(o=>o.deal||o.issue==='利益交換'||o.issue==='違規收受'||o.issue==='違規經商'))return true
  if(!witness&&supplied(s,origins,pieces,f))return true
  const oral=!!witness||kind==='私約'||kind==='家屬參與'
  if(oral&&!witness&&!f.actors.some(a=>testimonySource(s,f,a)?.how==='親歷'))return false
  const independent=pieces.some(p=>{
    if(!verified(p)||p.at>s.w.t||p.fact===f.id||p.source===f.id)return false
    const other=s.book.facts[p.fact]
    return other&&(other.links?.includes(f.id)||f.links?.includes(other.id)||f.deal&&other.deal===f.deal)
  })
  const points=data.adjust
  const chance=acquisitionRate(f.at,kind)+((c.filed??Infinity)<=s.w.t?points.filed:0)+
    (independent?points.corroborated:0)+(oral?context(s,origins,f,deal,witness):0)
  const key=JSON.stringify([f.id,witness])
  let salt=935
  for(let i=0;i<key.length;i++)salt=Math.imul(salt,31)+key.charCodeAt(i)
  return roll(s.w.seed,0,f.at,salt,100)<Math.min(points.limit,chance)
}
