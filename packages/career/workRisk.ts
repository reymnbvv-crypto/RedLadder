// 地方財力是劇本指標。標價另取簽約年的工料成本，損害只認實際毀損的已施工構件。
import risks from '../../data/scenarios/workRisk.json' with {type:'json'}
import waterLinks from '../../data/scenarios/waterLinks.json' with {type:'json'}
import {type Actor,knownOriginal,officer,record,tenure,unit} from './events.ts'
import {money,rates} from './family.ts'
import {contractor,contractCapacity} from './finance.ts'
import {activeRegions,holder,isCentral,placeName,regionId,regionKey,regions} from './officials/regions.ts'
import {detained,type Person} from './officials/model.ts'
import type {Society} from './society.ts'
import {limit,roll} from './time.ts'
import {type Work,canDirect,isRecused,story,topicOf,spendOnWork,fundingText} from './works.ts'

export type Contract={
  firm:Actor;cents:number;units:number;unitCost:number;source:string
  warnings?:string[];decision?:string;tested?:number;defect?:string
  opening?:string;recall?:number;sent?:string
  service?:{by:number;at:number;mode:'停用檢修'|'限制使用'|'維持運轉';source:string}
  damage?:{at:number;source:string;units:number;loss:number;families:number;days:number;other?:number
    severity:'一般'|'重大'|'特別重大';reaction:string;rescue?:string}
}
const inspection=unit('工程查驗')
const specification=(v:Work)=>risks[topicOf(v).id as keyof typeof risks]
const tag=(v:Work)=>'site-'+v.id+'/'
const address=(v:Work)=>({work:v.id,place:regionKey(v.place)})
const title=(v:Work)=>'「'+story(v).name+'」'
export function award(s:Society,v:Work){
  const grade=specification(v)
  if(!grade)return
  const t=s.w.t,c=contractor(s,v.place)
  // 同期未完工標段占用承攬額度。資力不足時分標，餘下部分不歸在這家企業名下。
  const held=s.works.reduce((n,a)=>n+(a.done===undefined&&a.contract?.firm===c.id?a.contract.cents:0),0)
  const unitCost=Math.round(rates(t)[0]*grade.months*(v.plan===2?.9:1))
  const units=Math.min(grade.units,Math.floor((contractCapacity(s,c)-held)/unitCost))
  if(units<1)return
  const source=tag(v)+'contract',cents=units*unitCost,actors=[c.id,unit('地方業主')]
  record(s,{...address(v),id:source,at:t,kind:'標段合約',actors,text:title(v)+c.name+'承攬'+
    grade.part+' '+units+' 件，每件 '+money(unitCost)+'，合約 '+money(cents)+'。按本局工料價估算。'},actors)
  v.contract={firm:c.id,cents,units,unitCost,source}
}
// 公開異常與送到本人手中的警報是兩件事。更換席位或另起任期須再核簽收人。
export function acknowledgeWarning(s:Society,v:Work,subject:number){
  const c=v.contract,p=s.w.people[subject],t=s.w.t
  if(!c||v.warned===undefined||v.warned>t||!p||!canDirect(s,v,p))return
  const office=tenure(s.w,p)
  if(!office)return
  const previous=c.warnings?.find(id=>{
    const f=s.book.facts[id]
    return f.subject===subject&&f.office?.seat===office.seat&&f.office.from===office.from
  })
  if(previous)return previous
  const id=tag(v)+'warning/'+(c.warnings?.length??0),actors=[officer(subject),inspection]
  record(s,{...address(v),id,at:t,kind:'警報簽收',actors,subject,office,links:[c.source],
    text:title(v)+p.name+'簽收警報。'+story(v).turn+' 須查驗後方可開放。'},actors)
  ;(c.warnings??=[]).push(id)
  return id
}
export function siteDecision(s:Society,v:Work,subject:number){
  const c=v.contract,warning=acknowledgeWarning(s,v,subject)
  if(!c||!warning||c.decision)return
  const t=s.w.t,id=tag(v)+'response',actors=[officer(subject),inspection],p=s.w.people[subject]
  const answer=v.response==='照舊'?'維持原期程，未複驗先開放使用':v.response==='修正'?'停工補救，複驗後才開放':'安排協調與查驗'
  record(s,{...address(v),id,at:t,kind:v.response==='照舊'?'帶險放行':'工程追蹤',actors,subject,office:tenure(s.w,p),
    links:[warning],text:title(v)+p.name+'決定'+answer+'。'},actors)
  c.decision=id
}
// 施工進度既不證明品質，也不決定事故分級。實測缺口、投用與兩年後的成效分別記錄。
export function siteTest(s:Society,v:Work){
  const c=v.contract
  if(!c)return
  const t=s.w.t,d=specification(v),weak=story(v).weak===v.plan
  c.tested=limit(85+v.quality-(v.fault?weak?35:17:0)+(v.response==='修正'?16:0))
  if(!v.fault||v.response==='修正'||c.tested>=70||v.warned===undefined)return
  const id=tag(v)+'test',actors=[inspection,unit('現場監理')]
  record(s,{...address(v),id,at:t,kind:'品質複測',links:[c.source],actors,
    text:title(v)+d.defect+'。品質實測 '+c.tested+' 分，應停用檢修。'},actors)
  c.defect=id
  // 報告達標、附條件驗收與現場先行開放各自留據。失效簽辦和未投用的工程不能引起運轉事故。
  const signed=v.concession?.effective&&s.book.facts[v.concession.source]
  const release=signed&&signed.links?.some(k=>c.warnings?.includes(k))?signed.id:
    c.decision&&s.book.facts[c.decision].kind==='帶險放行'?c.decision:undefined
  if(!release)return
  const opened=tag(v)+'operation'
  record(s,{...address(v),id:opened,at:t,kind:'投用紀錄',links:[release,id],actors,
    text:title(v)+'營運單位依'+(release===c.decision?'維持原期決定':'附條件簽辦')+'先行啟用，缺口尚未排除。'},actors)
  c.opening=opened
}
export function siteManager(s:Society,v:Work){
  const p=holder(s.w,s.w.seats[v.desk],false)
  if(p&&canDirect(s,v,p))return p
  // 不因工程原主責人迴避、停職或離任而略過當地機關的維護及救災責任。
  for(const seat of s.w.seats)if(seat.place===v.place&&seat.chief&&!seat.party){
    const lead=holder(s.w,seat,false)
    if(lead&&canDirect(s,v,lead))return lead
  }
}
export const responseFees={maintain:5,restrict:2,rescue:6} as const
// 工期、債務、民生需要和主官取向共同影響是否停工。只讀已可觀察的施工狀況，
// 完工後才有實測值。交接人拿到舊回執會提高複驗意願。
function caution(s:Society,v:Work,p:Person){
  const q=s.locals[v.place],c=v.contract!
  const urgency=Math.max(0,50-q.work)/3+Math.max(0,40-q.service)/3
  const cost=(q.budget<8?12:0)+q.debt/6
  const safety=(p.field===topicOf(v).field?10:0)+(p.goal==='安穩任滿'||v.plan===1?9:0)
  const evidence=c.tested!==undefined?(70-c.tested)/2+(c.sent?24:0):
    (v.quality<0?5:0)+(v.progress<30?4:0)
  return p.integrity-p.ambition+safety+evidence-cost-urgency
}
export function routineResponse(s:Society,v:Work,p:Person){
  const value=caution(s,v,p)
  return value>=0?'修正':value>=-15?'協調':'照舊'
}
export function retainService(s:Society,v:Work,mode:NonNullable<Contract['service']>['mode']){
  const c=v.contract,manager=siteManager(s,v),subject=manager?.id,t=s.w.t
  if(!c?.defect||!c.opening||c.service||c.recall===undefined)throw Error('請核對維護交接與待辦原件。')
  const source=tag(v)+'maintenance',actors=manager?[officer(manager.id),inspection]:[inspection]
  const fee=mode==='停用檢修'?responseFees.maintain:mode==='限制使用'?responseFees.restrict:0
  const links=[c.defect,c.opening,...(c.sent?[c.sent]:[])]
  record(s,{...address(v),id:source,kind:mode==='維持運轉'?'帶險放行':'工程追蹤',at:t,actors,
    office:manager&&tenure(s.w,manager),subject,links,
    text:title(v)+(manager?.name??'地方業主')+'收到複測報告，決定'+mode+'。'+(fee?fundingText(s.locals[v.place],fee)+'。':'未追加支出。')},actors)
  c.service={at:t,by:subject??-1,mode,source}
  if(fee)spendOnWork(s,v,fee)
  if(mode==='停用檢修'){
    s.locals[v.place].work=limit(s.locals[v.place].work-2)
    s.locals[v.place].safety=limit(s.locals[v.place].safety+3)
  }
}
function routineService(s:Society,v:Work){
  const p=siteManager(s,v)
  const willing=p?caution(s,v,p):0
  retainService(s,v,willing>=0?'停用檢修':willing>=-12?'限制使用':'維持運轉')
}
export function earlierWarning(s:Society,v:Work,p:Person){
  if(detained(p,s.w.t)||p.death||isRecused(s,p.id,v.id)||!v.contract?.opening)return
  return v.contract.warnings?.find(id=>s.book.facts[id].subject===p.id&&knownOriginal(s,officer(p.id),id))
}
export function respondToRecall(s:Society,v:Work,send:boolean){
  const c=v.contract,p=s.w.people[s.w.player!],source=earlierWarning(s,v,p)
  if(!c||!source||c.sent||c.service||c.recall!==s.w.t)throw Error('未取得本人當時的警報原件。')
  const id=tag(v)+'copy',actors=[officer(p.id),inspection]
  record(s,{...address(v),id,kind:'舊案回覆',at:s.w.t,actors,subject:p.id,links:send?[source]:[],
    text:title(v)+p.name+(send?'送交當年警報回執，請現任單位複驗。':'答覆由現任單位調取存檔，未另附文件。')},actors)
  if(send)c.sent=id
  routineService(s,v)
}
export function rescue(s:Society,v:Work,extra:boolean){
  const damage=v.contract?.damage,by=siteManager(s,v)
  if(!damage||damage.rescue)throw Error('現場救援已結報。')
  const actors=by?[officer(by.id),inspection]:[inspection],q=s.locals[v.place],id=tag(v)+'rescue'
  const text=extra?'動用預備費支援安置、調度備援，縮短中斷期。'+fundingText(q,responseFees.rescue)+'。':'由現場救援隊按預案搶修與安置。'
  record(s,{...address(v),id,at:s.w.t,kind:'救援處置',actors,subject:by?.id,office:by&&tenure(s.w,by),
    links:[damage.source,damage.reaction],text:title(v)+text},actors)
  if(extra){
    spendOnWork(s,v,responseFees.rescue);q.support=limit(q.support+4);q.stability=limit(q.stability+3)
    damage.days=Math.max(1,Math.ceil(damage.days/2))
  }
  damage.rescue=id
}
// 模擬供水與灌溉備援的連通範圍，兩端共用一筆配對。省級事故只查其他省級地區，
// 不把所轄地市、縣或上級單位算成第二處。多處可連通時，按原工程選一處代表地區。
type WaterLink={place:number;basin:string}
const linksByPlace=new Map<number,WaterLink[]>()
for(const {a,b,basin} of waterLinks.links){
  const first=regionId(a),second=regionId(b)
  if(first===second||isCentral(first)||isCentral(second)||regions[first].level!==regions[second].level)
    throw Error('水系連通須為不同的同級地方。')
  for(const [from,place] of [[first,second],[second,first]]){
    const links=linksByPlace.get(from)??[]
    links.push({place,basin})
    linksByPlace.set(from,links)
  }
}
function supplyAreas(s:Society,v:Work){
  const links=linksByPlace.get(v.place)
  if(!links)return []
  const active=new Set(activeRegions(s.w).map(r=>r.id))
  return active.has(v.place)?links.filter(r=>active.has(r.place)&&s.locals[r.place]):[]
}
// 工程主管能查調度範圍，不能用推演結果提前知道哪一處會受損。
export function backupService(s:Society,v:Work){
  if(!v.contract||v.done!==undefined||!specification(v)?.linked)return
  const links=supplyAreas(s,v)
  if(links.length)return links.map(r=>r.basin+'（'+placeName(r.place,s.w.t)+'）').join('、')
}
function affectedArea(s:Society,v:Work){
  const available=supplyAreas(s,v)
  if(available.length)return available[roll(s.w.seed,v.id,v.from,872,available.length)]
}
// 維護部門與原簽辦人各自留下處置記錄。一次毀損只製作一份清冊，供各人的調查引用。
function lossReport(s:Society,v:Work){
  const c=v.contract!,service=c.service!,{w}=s,t=w.t,d=specification(v),q=s.locals[v.place]
  if(service.mode==='停用檢修'||c.damage||!c.opening||!c.defect)return
  const defect=Math.max(0,70-c.tested!),restricted=service.mode==='限制使用'
  const load=roll(w.seed,v.id,t,871,40)+defect-(restricted?25:0)
  if(load<28)return
  const assembled=Math.floor(c.units*v.progress/100),units=Math.min(assembled,Math.max(1,Math.ceil(c.units*Math.min(80,load-18)/100)))
  if(!units)return
  const families=d.households*units,loss=units*c.unitCost,days=3+Math.round(load/3)
  const link=d.linked&&families>=1800?affectedArea(s,v):undefined
  const other=link?.place
  const severity=families>=3000&&loss>=150_000_000?'特別重大' as const:
    families>=600||loss>=30_000_000?'重大' as const:'一般' as const
  const source=tag(v)+'damage',reaction=tag(v)+'residents',actors=[inspection,unit('地方業主')]
  const text=title(v)+d.failure+'。'+d.part+'毀損 '+units+' 件，按合約單價 '+money(c.unitCost)+' 核計直接損失 '+money(loss)+'。'
  record(s,{...address(v),id:source,at:t,kind:'現場損失清冊',actors,links:[c.source,c.defect,c.opening,service.source],
    conduct:{loss},text},actors)
  const range=link?'按'+link.basin+'供水模擬連通，波及'+placeName(link.place,t):'當地'
  const voice=title(v)+range+'，共 '+families+' 戶服務中斷。'+(families>=1800?'居民聯名要求公開調查及救援進度。':'居民要求盡速恢復服務。')
  record(s,{...address(v),id:reaction,at:t,kind:'受災戶聯名反映',actors:[unit('居民代表'),inspection],links:[source],
    conduct:{affected:families,impact:other===undefined?'當地':'跨地區'},text:voice},[inspection])
  c.damage={at:t,source,units,loss,families,days,other,severity,reaction}
  const adverse=severity==='特別重大'?14:severity==='重大'?9:4
  for(const place of [v.place,other])if(place!==undefined){
    const town=s.locals[place]
    town.support=limit(town.support-adverse);town.stability=limit(town.stability-adverse);town.service=limit(town.service-adverse)
  }
  q.safety=limit(q.safety-adverse)
  const opened=s.book.facts[c.opening],released=s.book.facts[opened.links![0]]
  const notified=released.links?.find(id=>c.warnings?.includes(id))
  // 只移交具體的放行決定。未簽收警報、依法迴避或只收到前任報告不算放行。
  const inspect=(by:number,decision:string,warning:string,role:'主責'|'簽辦'|'主管')=>{
    const original=s.book.facts[decision],notice=s.book.facts[warning],id=tag(v)+'incident/'+by
    if(by<0||!original?.office||original.subject!==by||original.office.holder!==officer(by)||!notice||
      !original.links?.includes(warning)||notice.at>original.at||s.book.facts[id])return
    const chain={decision,warning,opening:c.opening!,contract:c.source,damage:source,reaction}
    const links=[...new Set([...Object.values(chain),service.source])]
    const impact=other===undefined?'當地':'跨地區'
    record(s,{...address(v),id,at:t,kind:'工程事故',issue:'失職',actors:[officer(by),inspection],links,subject:by,office:original.office,
      conduct:{role,noticeAt:notice.at,omitted:true,chain,grave:severity!=='一般',loss,impact,
        ...(severity==='一般'?{}:{harm:severity})},
      text:title(v)+severity+'事故。'+w.people[by].name+'的'+(role==='主管'?'維護':'投用')+'決定移送查證。'+text+voice},[inspection])
    v.inspection??=id
  }
  if(notified&&released.subject!==undefined)inspect(released.subject,released.id,notified,released.kind==='簽辦'?'簽辦':'主責')
  if(service.mode==='維持運轉'&&service.by!==released.subject)inspect(service.by,service.source,c.defect,'主管')
  const current=siteManager(s,v)
  if(!current||current.id!==w.player)rescue(s,v,(current?.integrity??0)>=54&&q.budget>=6)
}
export function monitorSite(s:Society,v:Work){
  const c=v.contract,t=s.w.t
  if(!c?.opening||v.done===undefined||t<v.done+6)return
  if(c.damage){
    if(!c.damage.rescue&&t>c.damage.at)rescue(s,v,false)
    return
  }
  if(c.recall===undefined){
    c.recall=t
    const p=s.w.player===null?undefined:s.w.people[s.w.player]
    if(p&&(siteManager(s,v)?.id===p.id||earlierWarning(s,v,p)))return
  }
  if(!c.service)routineService(s,v)
  if(t>=v.done+12&&t<v.done+18)lossReport(s,v)
}
