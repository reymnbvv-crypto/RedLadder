import data from '../../data/scenarios/regimes.json' with {type:'json'}
import {districtName,local,parentOf,placeName,province,provincial,regionId,regionKey,regions,regionActive,isCentral} from './officials/regions.ts'
import {mayServe,type Person,type Seat} from './officials/model.ts'
import {centralTermsAt,substantive} from './officials/centralService.ts'
import type {Society} from './society.ts'
import {civilDay,dayLabel,firstDay,periodOf} from './time.ts'

// 機關、程序按本次操作日，行為時的職掌另取任期。這裡不判斷舊法與新法何者較輕。
const rules=data.chapters
type Chapter=keyof typeof rules
export type Source=Chapter|keyof typeof data.events
const ids=Object.keys(rules) as Chapter[]
export function regimeSource(id:Source){
  return id in rules?rules[id as Chapter]:data.events[id as keyof typeof data.events]
}
const since=(iso:string,id:Chapter)=>iso>=rules[id].from
function inUse(iso:string,id:Chapter){
  const law=rules[id]
  return iso>=law.from&&(!('before' in law)||iso<law.before)
}
function verify(t:number,day:number){
  if(!Number.isSafeInteger(t)||t<0||!Number.isSafeInteger(day)||periodOf(day)!==t)
    throw Error('程序日須屬於指定半月，且不得早於劇本起點。')
}
type Administration='主管機關'|'行政監察'|'監察委員會'
type Prosecution='司法機關待核'|'檢察院'|'監察委員會'
type Transition='未推開'|'交接待核'|'尚未交接'|'試點已接手'|'監察法施行'
export type Kind='黨紀'|'主管'|'行政監察'|'國家監察'|'司法'
export type Measure='核閱'|'談話'|'函詢'|'限時地說明'|'詢問'|'查詢存款'|'通知暫停支付'|'調取'|'封存'|
  '聲請法院保全'|'勘驗檢查'|'鑑定'|'調查實驗'|'訊問'|'凍結'|'搜查'|'查封'|'扣押'|'留置'|'強制到案'|'責令候查'|'管護'
type Measures=Partial<Record<Kind,Measure[]>>
function instruments(iso:string,admin:Administration,transition:Transition){
  const list:Measures={'黨紀':['核閱','談話'],'主管':['核閱','談話']}
  // 只模擬檢察機關在偵查權範圍內核閱已取得的原件。機關交接待核時保留收件。
  if(since(iso,'proc80')&&admin!=='監察委員會'&&transition!=='交接待核')list.司法=['核閱']
  if(inUse(iso,'party94'))list.黨紀!.push('調取','限時地說明','鑑定','封存','查詢存款','通知暫停支付')
  if(since(iso,'super16'))list.黨紀!.push('函詢')
  if(since(iso,'party19'))list.黨紀!.push('調取','勘驗檢查','鑑定','封存')
  if(admin==='行政監察'&&transition!=='交接待核'){
    list.行政監察=['核閱','限時地說明','調取','封存','查詢存款',
      inUse(iso,'a90')?'通知暫停支付':'聲請法院保全']
  }
  if(admin==='監察委員會'){
    list.國家監察=['核閱','談話','詢問','查詢存款','調取','勘驗檢查','鑑定','訊問','凍結','搜查','查封','扣押','留置']
    if(since(iso,'party19'))list.國家監察.push('函詢')
    if(since(iso,'state25'))list.國家監察.push('調查實驗','強制到案','責令候查','管護')
  }
  return list
}

function period(t:number,day:number,handover?:boolean,early=false){
  verify(t,day)
  const iso=dayLabel(day),reform=since(iso,'state18'),revised=since(iso,'state25')
  // 京晉浙先行試點。全國推開與試點決定都不能代替當地實際接手日。
  const transition:Transition=reform?'監察法施行':!since(iso,'pilot17')&&!(early&&since(iso,'pilot16'))?'未推開':
    handover===undefined?'交接待核':handover?'試點已接手':'尚未交接'
  const state=reform||transition==='試點已接手'
  const administration:Administration=state?'監察委員會':since(iso,'a90')?'行政監察':'主管機關'
  const criminal:Prosecution=state?'監察委員會':since(iso,'proc80')?'檢察院':'司法機關待核'
  const sources:Source[]=ids.filter(id=>inUse(iso,id))
  if(iso>=data.events.ministry86.date)sources.push('ministry86')
  if(iso>=data.events.news18.date)sources.push('news18')
  if(iso>=data.events.repeal07.date)sources.push('repeal07')
  if(since(iso,'a10')&&!reform)sources.push('news10')
  if(!since(iso,'p82'))sources.push('restore78','restore79')
  if(!reform&&iso.slice(0,4)>=data.events.merge93.date)sources.push('merge93')
  const party=since(iso,'party19')?'監督執紀規則':since(iso,'party17')?'試行細則待核':
    since(iso,'party94')?'案件檢查條例':since(iso,'review91')?'違紀案件審理程序':
    since(iso,'review87')?'案件審理條例':since(iso,'p82')?'雙重領導':'紀檢恢復期'
  const inspection=since(iso,'visit24')?'巡視條例修訂':since(iso,'visit17')?'巡視條例修改':
    since(iso,'visit15')?'巡視條例':since(iso,'visit09')?'巡視試行':since(iso,'super03')?'中央及省級巡視':'早期試辦待核'
  const patrol=since(iso,'visit24')?'市縣巡察全覆蓋':since(iso,'visit17')?'市縣巡察':
    since(iso,'super16')?'由省推動設置':'地方試辦待核'
  const stationed=since(iso,'station22')?'派駐機構規則':state?'監察派駐須另核授權':
    since(iso,'super16')?'黨紀派駐與行政派出':since(iso,'a90')?'行政監察派出':
    since(iso,'p82')?'中央紀委派駐':'派出待核'
  const detention=revised?'修正監察法留置':reform?'監察法留置':
    transition==='試點已接手'?'試點留置程序待核':'無監察留置權'
  return {t,day,iso,party,administration,criminal,transition,inspection,patrol,stationed,detention,
    measures:instruments(iso,administration,transition),sources}
}
export function regime(t:number,day=firstDay(t)){return period(t,day)}
export type Regime=ReturnType<typeof regime>

// 以同一個穩定地區鍵保存建制、交接與查詢狀態。機關有編制不代表已接手職權。
type State='已核設立'|'已核空缺'|'待核'|'未載入'|'無權閱覽'|'制度推定'|'未適用'
export type OfficeEntry={
  kind:Kind;region:string;fromDay:number;untilDay?:number;source:string
  state:Exclude<State,'制度推定'|'未適用'>;handoverDay?:number;name?:string
}
export type Office={state:State;source?:string;handoverDay?:number;name?:string}
// 職位名冊使用連續索引，辦案機關以 -1 代表中央。只有機關、管轄介面轉碼。
const central=-1
export const jurisdictionCode=(place:number)=>isCentral(place)?central:place
export const inspectionArea=(place:number)=>place===central?regionId('central'):place
const pilots=new Set(['bj','sx','zj'])
function pilotArea(place:number){
  return place!==central&&!!regions[place]&&pilots.has(regionKey(province[place]))
}
const keyOf=(place:number)=>place===central?'cn':regionKey(place)
const higher=(place:number)=>place===central||provincial(place)?central:parentOf(place)
const oldDistrict=(place:number,t:number)=>place!==central&&!local(place)&&!provincial(place)&&districtName(place,t).endsWith('地區')
const labelOf=(place:number,t:number)=>place===central?'中央':placeName(place,t)
const known=(o:Office)=>o.state==='已核設立'||o.state==='制度推定'
export function officeAt(r:Regime,kind:Kind,place:number,entries:readonly OfficeEntry[]=[]):Office{
  place=jurisdictionCode(place)
  const key=keyOf(place),iso=r.iso
  const early=pilotArea(place),pilot=early?'pilot16':'pilot17'
  const active=(entry:OfficeEntry)=>entry.region===key&&kind===entry.kind&&entry.fromDay<=r.day&&r.day<(entry.untilDay??Infinity)
  const rows:OfficeEntry[]=[...data.offices,...entries].filter(active)
  if(kind==='國家監察'&&(!since(iso,pilot)||place===central&&!since(iso,'state18'))||
    kind==='行政監察'&&(iso<data.events.ministry86.date||since(iso,'state18')))return {state:'未適用'}
  if(rows.length>1)return {state:'待核'}
  if(rows.length){
    const row=rows[0]
    if(row.state==='未載入'||row.state==='無權閱覽')return {state:row.state}
    if(!row.source.trim()||!Number.isSafeInteger(row.fromDay)||row.untilDay!==undefined&&!Number.isSafeInteger(row.untilDay)||
      row.handoverDay!==undefined&&(!Number.isSafeInteger(row.handoverDay)||kind!=='國家監察'||
        row.handoverDay<row.fromDay||row.handoverDay<civilDay(rules[pilot].from)))return {state:'待核'}
    return {state:row.state,source:row.source,handoverDay:row.handoverDay,name:row.name}
  }
  if(place!==central&&!regionActive(place,r.t))return {state:'未載入'}
  if(early&&kind==='行政監察'&&since(iso,'pilot16')&&!since(iso,'state18'))return {state:'待核'}
  if(place!==central&&!data.regions.includes(regionKey(province[place])))return {state:'未載入'}
  if(kind==='黨紀'&&!since(iso,'p82')&&place!==central||
    kind==='行政監察'&&(!since(iso,'a90')||oldDistrict(place,r.t))||
    kind==='國家監察'&&!since(iso,'state18')||
    kind==='司法'&&!since(iso,'proc80'))return {state:'待核'}
  return {state:'制度推定'}
}

export type Authority={
  kind:Kind;name:string;place:number;region:string;level:'縣'|'地市'|'省'|'中央'
  power:'受理轉送'|'調查'|'偵查'|'審查起訴';office:Office;basis:Source[];approval:string[]
  designation?:string
}
type Committee='一般'|'黨委委員'|'黨委常委'|'紀委委員'|'紀委常委'|'監委委員'
export type Designation={
  kind:'黨紀'|'行政監察'|'國家監察';by:number;to:number;source:string;fromDay:number;untilDay?:number
  provincialApproval?:boolean;nationalFiled?:boolean
}
export type CaseContext={
  conductAt?:number;conductDay?:number;origin?:number;major?:boolean;dispute?:boolean;criminal?:boolean
  committee?:Committee;management?:number;department?:number;adminAppointed?:boolean
  offices?:readonly OfficeEntry[];designation?:Designation;afterServiceLink?:boolean
}
function above(parent:number,child:number){
  return parent!==child&&(parent===central||child!==central&&
    (parentOf(child)===parent||province[child]===parent))
}
function common(a:number,b:number){
  if(a===b)return higher(a)
  if(above(a,b))return a
  if(above(b,a))return b
  if(parentOf(a)===parentOf(b))return parentOf(a)
  return province[a]===province[b]?province[a]:central
}
function authorizedTransfer(r:Regime,raw:Designation,kind:Kind,base:number,ctx:CaseContext){
  const d={...raw,by:jurisdictionCode(raw.by),to:jurisdictionCode(raw.to)}
  if(d.by!==central&&!regions[d.by]||d.to!==central&&!regions[d.to]||kind!==d.kind||!d.source.trim()||!Number.isSafeInteger(d.fromDay)||d.fromDay>r.day||
    d.untilDay!==undefined&&(!Number.isSafeInteger(d.untilDay)||d.untilDay<=r.day)||
    !above(d.by,base)&&d.by!==base||!above(d.by,d.to)&&d.by!==d.to||
    !known(officeAt(r,kind,d.by,ctx.offices)))return false
  if(d.to===d.by){
    return above(d.by,base)&&(kind==='行政監察'&&since(r.iso,'a90')||
      kind==='黨紀'&&(since(r.iso,'party19')||inUse(r.iso,'party94')&&ctx.major)||
      kind==='國家監察'&&since(r.iso,'state18'))
  }
  if(kind==='黨紀')return since(r.iso,'party19')
  if(kind==='行政監察')return !!ctx.dispute&&d.to===base
  if(kind!=='國家監察'||!since(r.iso,'state18'))return false
  if(d.by===base&&since(r.iso,'impl21')&&d.by!==central){
    return provincial(d.by)?!!d.nationalFiled:!local(d.by)&&!!d.provincialApproval
  }
  return true
}
function officeName(kind:Kind,place:number,r:Regime,o:Office){
  const prefix=labelOf(place,r.t)
  if(!known(o)){
    if(kind==='黨紀')return prefix+'黨組織收件'
    if(kind==='司法')return prefix+'司法機關收件'
    return prefix+'主管機關收件'
  }
  if(o.name)return o.name
  if(kind==='主管')return prefix+'主管或任免機關'
  if(kind==='司法')return place===central?'最高人民檢察院':prefix+(oldDistrict(place,r.t)?'檢察機關':'人民檢察院')
  if(kind==='行政監察')return place===central?'監察部':prefix+(provincial(place)?'監察廳':'監察局')
  if(kind==='黨紀')return prefix+'紀委'
  return place===central?'國家監察委員會':prefix+'監察委員會'
}
export function designationIssuer(r:Regime,d:Designation):string{
  const by=jurisdictionCode(d.by)
  return officeName(d.kind,by,r,officeAt(r,d.kind,by))
}
function lead(seat:Seat){
  return !seat.party&&!provincial(seat.place)&&(seat.chief||seat.title.startsWith(local(seat.place)?'副縣長':'副市長'))
}
function managedAt(a:Seat){return a.grade>=(local(a.place)?3:5)?parentOf(a.place):a.place}
function previous(p:Person,t:number){
  return p.terms.findLast(x=>x.from<=t)
}
function served(p:Person,t:number){
  if((p.death?.at??Infinity)<=t||(p.resigned??Infinity)<=t||p.retire<=t)return
  const term=previous(p,t)
  if(!term||t>=(term.to??Infinity))return
  if(p.departure&&term.from<p.departure.at&&p.departure.at<=t)return
  return term
}
function employment(p:Person,at:number,was:number){
  if((p.death?.at??Infinity)<=at)return '死亡'
  const current=served(p,at),end=p.departure&&p.departure.at<=at?p.departure:undefined
  if(!current){
    if(end?.reason==='死亡')return '死亡'
    if((p.resigned??Infinity)<=at||end?.reason==='辭職'||end?.reason==='開除')return '離職'
    if(p.retire<=at||end&&['病退','提前退休','退休'].includes(end.reason))return '退休'
    return '卸任'
  }
  if(!mayServe(p,at))return '暫停履職'
  const tour=p.tours.findLast(q=>q.from<=at&&at<q.until)
  if(tour)return tour.kind
  return current.seat===was?'在職':'調任'
}
function inferMember(a:Seat):Committee{
  // 試點地市及縣委班子僅供分流。省直部門班子不視為省委委員。
  if(!a.party||!a.committee||provincial(a.place))return '一般'
  return a.chief?'黨委常委':'黨委委員'
}
export function jurisdiction(s:Society,subjectId:number,at=s.w.t,day=firstDay(at),ctx:CaseContext={}){
  verify(at,day)
  const p=s.w.people[subjectId]
  if(!p||p.id!==subjectId||at>s.w.t)throw Error('查無此時點的任職資料。')
  const last=previous(p,at)
  if(!last)throw Error('原任職務待核，暫存來件。')
  const end=Math.min(last.to??Infinity,p.retire,p.resigned??Infinity,p.death?.at??Infinity,
    p.departure&&p.departure.at>last.from?p.departure.at:Infinity)
  const high=!!s.w.leadership&&centralTermsAt(s.w,p.id,dayLabel(day)).some(q=>substantive(q.office))
  const conductAt=ctx.conductAt??(ctx.conductDay===undefined?(high?at:Math.min(at,end-1)):periodOf(ctx.conductDay))
  const conductDay=ctx.conductDay??firstDay(conductAt)
  verify(conductAt,conductDay)
  if(conductDay>day)throw Error('行為日不得晚於本次處理日。')
  const conduct=served(p,conductAt),former=conduct??previous(p,conductAt)
  if(!former)throw Error('行為時職務待核，暫存來件。')
  const current=served(p,at),seat=s.w.seats[(current??last).seat],prior=s.w.seats[former.seat]
  const thenHigh=!!s.w.leadership&&centralTermsAt(s.w,p.id,dayLabel(conductDay)).some(q=>substantive(q.office))
  const status=high&&!current?(!mayServe(p,at)?'暫停履職':thenHigh?'在職':'調任'):employment(p,at,former.seat)
  const active=!!current||high,party=p.party&&(p.partyFrom??-Infinity)<=conductAt
  const place=high&&!current?inspectionArea(central):seat.place,origin=inspectionArea(ctx.origin??(thenHigh&&!conduct?central:prior.place))
  const national=s.w.national===true
  const servingCentral=national?p.central?.findLast(q=>q.fromDay<=day&&day<(q.toDay??Infinity)):undefined
  const centralPost=(a:Seat)=>national&&(high||!!servingCentral||isCentral(a.place)||provincial(a.place)&&a.grade>=7)
  const managed=ctx.management===undefined?(centralPost(seat)?inspectionArea(central):managedAt(seat)):inspectionArea(ctx.management)
  const area=ctx.department===undefined?managed:inspectionArea(ctx.department)
  for(const id of [place,origin,managed,area])if(!regions[id])throw Error('管轄地區資料未載入。')
  const raw=regime(at,day),state=officeAt(raw,'國家監察',area,ctx.offices)
  const handover=state.state==='已核設立'&&state.handoverDay!==undefined?state.handoverDay<=day:undefined
  const early=pilotArea(area)&&since(raw.iso,'pilot16')&&!since(raw.iso,'pilot17')
  const r=raw.transition==='交接待核'||early?period(at,day,handover,early):raw,iso=r.iso
  const member=ctx.committee??(high&&!current?'一般':inferMember(seat))
  const standing=member==='黨委常委',commission=member==='紀委常委'||member==='紀委委員'
  const over=ctx.dispute?common(origin,area):higher(area)
  const cross=province[origin]!==province[area]
  const reportTo:string[]=[],notes:string[]=[],channels:Authority[]=[]
  const superior=labelOf(over,at)
  const waiting=r.transition==='交接待核'
  const retired=status==='退休',dead=status==='死亡',departed=dead||status==='離職'
  const nexus=!!conduct||thenHigh||retired&&!!ctx.afterServiceLink
  const selected=(...keys:Source[])=>keys.filter(k=>r.sources.includes(k))
  const partyLaw=selected('p77','p82','p87','p92','p97','p02','p07','p12','p17','p22','review87','review91',
    'party94','party17','party19','party21','super16')
  const stateLaw=selected('pilot16','pilot17','state18','state25','sanction20','impl21','impl25','party19','change25')
  const adminLaw=selected('a90','a97','a04','a10','news10')
  const personnel=selected('a57','a88','civil93','civil06','civil07','civil19','sanction20')
  const review=selected('c78','proc80','proc97','proc13','proc18')
  if(iso<rules.proc97.from)review.push(...selected('pen80','pen88'))
  const add=(kind:Kind,base:number,power:Authority['power'],basis:Source[],approval:string[]=[])=>{
    const d=ctx.designation
    const transfer=d?.kind===kind&&authorizedTransfer(r,d,kind,jurisdictionCode(base),ctx)
    // 人事名冊的中央辦公地與案件原有的中央管轄碼分開。不得由省級規則補出中央調查權。
    const destination=transfer?d!.to:base
    const target=jurisdictionCode(destination)
    const office=officeAt(r,kind,target,ctx.offices)
    const level:Authority['level']=target===central?'中央':provincial(target)?'省':local(target)?'縣':'地市'
    const name=officeName(kind,target,r,office)
    if(d?.kind===kind&&!transfer)notes.push(kind+'指定書的權限、期間或批准資料待核。')
    if(ctx.dispute&&!transfer||target===central&&!national||!known(office)||d?.kind===kind&&!transfer)power='受理轉送'
    if(target===central&&power==='調查')approval.push('依本案管理權限履行中央報批及逐案委派。任職、合署及交流本身均不授閱卷權。')
    if(power==='受理轉送'){
      if(!known(office))notes.push(kind+'機關'+office.state+'，保留來件，查明承接機關。')
      reportTo.push(ctx.dispute?superior+'共同上級':labelOf(higher(target),at)+'有權機關')
    }
    const authority:Authority={kind,name,place:target,region:keyOf(target),level,power,office,basis,approval,
      ...(transfer?{designation:d!.source}:{})}
    channels.push(authority)
    return authority
  }

  if(ctx.management===undefined)notes.push('幹部管理權限按試點席位推定。任免、處分批准及執行機關另核。')
  if(!ctx.committee&&member!=='一般')notes.push('黨委身分依試點班子推定，正式辦案另核委員名冊。')
  if(!party&&p.party)notes.push('原行為早於入黨，另查入黨後是否隱瞞等行為。')
  if(cross||origin!==place){
    notes.push('舊任地及行為地保留原件，通知有管理權的機關協查。調任不會自動轉移舊案。')
    reportTo.push(labelOf(origin,at)+'原案機關')
  }
  if(ctx.dispute)notes.push('管轄有爭議，報請共同上級確定或指定。')
  if(ctx.major)notes.push('重大複雜案可請示上級提辦，未有決定前維持原管轄。')
  if(waiting)notes.push('全國試點已推開，須核對當地機關接手日及個案交接。')
  if(!conduct&&!thenHigh)notes.push('行為日查無在任席位，須查明與原職務的關聯。')

  let discipline:Authority|undefined,administrative:Authority|undefined,manager:Authority|undefined
  if(party){
    const orders:string[]=[]
    let location=managed
    if(ctx.department!==undefined){
      location=since(iso,'party19')?area:place
      orders.push(since(iso,'party19')?'主管部門主辦，與地方協商移交或聯合辦理。':
        inUse(iso,'party94')?'黨組織關係在地，原則地方辦理，與主管部門協商。':'雙重管理分工另核。')
    }
    if(servingCentral){
      location=central
      orders.push('本屆'+servingCentral.role+'，按中央程序辦理，處分與委員身分須另經有權機關決定。')
    }else if(member!=='一般'&&member!=='監委委員'){
      location=place
      if(since(iso,'p17')&&standing){
        location=higher(place)
        orders.push('同級報上級紀委初核。需審查，由上級紀委報其同級黨委批准。')
      }else if(since(iso,'p17')&&member==='黨委委員'){
        orders.push('可先初核。立案同時報同級黨委及上級紀委。')
      }else if(!since(iso,'p17')&&since(iso,'p92')&&standing){
        location=higher(place)
        orders.push('同級可初核，報同級黨委後由上級紀委批准立案。')
      }else if(since(iso,'p92')&&!since(iso,'p17')&&member==='黨委委員'){
        orders.push('同級紀委可初核，報同級黨委批准立案。')
      }else if(commission&&inUse(iso,'party94')){
        if(member==='紀委常委')location=higher(place)
        orders.push(member==='紀委常委'?'上級紀委徵求同級黨委意見後決定立案。':'同級紀委報同級黨委批准立案。')
      }else orders.push('同級委員的處理權限及審批另核。')
    }
    if(inUse(iso,'party94')&&member==='一般')orders.push('按幹部管理權限決定立案前，徵求同級黨組織意見。')
    if(ctx.major&&since(iso,'p82')||since(iso,'super16'))reportTo.push('同級黨委','上級紀委')
    if(since(iso,'party19')&&(seat.chief||member!=='一般'))reportTo.push('上級紀檢監察機關')
    if(since(iso,'party19')&&standing&&seat.chief)orders.push('初核下級黨委主要負責人，報同級黨委主要負責人批准。')
    if(dead){
      partyLaw.push(...selected('rule03','rule16','rule18','rule24'))
      orders.push(since(iso,'rule03')?'依行為時及適用條款核對身後開除黨籍或書面結論。':'身後黨紀處理依據待核。')
    }
    discipline=add('黨紀',location,dead&&!since(iso,'rule03')?'受理轉送':'調查',partyLaw,orders)
  }

  const appointed=ctx.adminAppointed??((!!conduct||!thenHigh)&&!prior.party&&!prior.title.includes('事業單位'))
  if(r.administration==='監察委員會'){
    const orders=['按實際管理權限報批。涉及其他無隸屬關係機關管理的人員，另請有權機關立案。']
    if(ctx.department!==undefined)orders.push('駐主管部門的有權機構管轄，地方受理後通報並協商。')
    if(ctx.major)reportTo.push(superior+'監察機關')
    if(since(iso,'party19')&&(seat.chief||member!=='一般'))reportTo.push('上級紀檢監察機關')
    if(retired||departed){
      if(since(iso,'sanction20'))orders.push('可調查但不再給予政務處分，待遇及涉案財物另核。')
      if(since(iso,'impl21'))orders.push('依原任職務確定管轄，有權機關可另行指定或移交。')
      else orders.push('核對離任案件管轄，原任機關為劇本收件地。')
      if(dead&&ctx.criminal)orders.push(since(iso,'state25')?'有必要時續查並作結論，另循沒收程序。':
        '職務犯罪案死亡後仍有必要續查，報省級以上監察機關批准。')
    }
    const eligible=nexus&&(!(retired||departed)||since(iso,'sanction20')||dead&&ctx.criminal&&since(iso,'state18'))
    administrative=add('國家監察',area,eligible?'調查':'受理轉送',stateLaw,orders)
  }else if(appointed&&r.administration==='行政監察'){
    // 行署與設區市分開看。縣政府領導不歸縣局辦理，地區派出授權未核時轉請省級。
    const location=centralPost(prior)?central:lead(prior)?higher(prior.place):prior.place
    const orders=['先初審，有違紀事實且須追責才立案。']
    if(ctx.major){
      orders.push('重要案件立案、撤案須備案，重要決定或建議另報同意。')
      reportTo.push('本級政府','上級行政監察機關')
    }
    if(oldDistrict(location,at)&&!known(officeAt(r,'行政監察',location,ctx.offices))){
      notes.push('地區行署與省級派出授權待核，轉請省級機關確定承辦。')
    }
    if(retired&&since(iso,'civil07'))orders.push('退休後不再給予行政機關公務員處分，待遇另核。')
    administrative=add('行政監察',location,waiting||!conduct||retired||departed?'受理轉送':'調查',adminLaw,orders)
  }else if(waiting){
    administrative=add('國家監察',area,'受理轉送',stateLaw,['核對本地試點接手日期。'])
  }
  if(appointed||!discipline&&!administrative){
    const orders=['按任免方式確認主管及批准機關。選舉職務另核。']
    if(!since(iso,'a90'))orders.push('制度恢復期，具體任命與地方機關承接另核。')
    if(since(iso,'sanction20'))orders.push('與監察機關分工，禁止對同一違法行為重複處分。')
    manager=add('主管',managed,appointed&&active&&conduct&&!waiting?'調查':'受理轉送',personnel,orders)
  }
  const prosecution=r.criminal==='監察委員會'
  const judicial=add('司法',prosecution?area:origin,waiting||r.criminal==='司法機關待核'||dead||!nexus?
    '受理轉送':prosecution?'審查起訴':'偵查',prosecution?[...review,...stateLaw]:review,
    [prosecution?'監察調查後另移送檢察機關審查起訴。':'職務犯罪偵查的地域和級別管轄另核。'])
  const general=administrative??manager??discipline??judicial
  const primary=ctx.criminal&&!prosecution?judicial:general
  return {regime:r,subject:subjectId,party,status,active,place,managed,origin,conductAt,conductDay,cross,
    primary,channels,reportTo:[...new Set(reportTo)],notes:[...new Set(notes)]}
}
export type Jurisdiction=ReturnType<typeof jurisdiction>

type Phase='線索'|'初核'|'立案'
export type MeasureRequest={
  phase:Phase;role:'承辦'|'借調'|'派駐'|'審理'|'巡視'|'巡察';authorized:boolean
  conflict?:boolean;approved?:boolean;chief?:boolean;issuer?:boolean;collective?:boolean
  superior?:boolean;nationalFiled?:boolean;team?:number;written?:boolean;monitoring?:boolean
  task?:{subject:number;region:string;kind:Kind;fromDay:number;untilDay:number;measures:Measure[]}
  serious?:boolean;crime?:boolean;corruption?:boolean;related?:boolean;necessary?:boolean
  evidence?:boolean;unresolved?:boolean;risk?:'重大複雜'|'逃跑或自殺'|'串供滅證'|'其他妨礙'
  guard?:'自動投案'|'談話函詢詢問交代'|'訊問主動交代重大職務犯罪'
  danger?:boolean;detained?:boolean;waitGround?:'不具留置情形'|'法定照護等事由'|'留置屆期或無需續留'|'特殊辦案需要'
  warrant?:boolean;witness?:boolean;important?:boolean
}
export type FilingRequest={
  checkable:boolean;facts:boolean;liability:boolean;approved:boolean
  conflict?:boolean;authorized?:boolean;role?:MeasureRequest['role'];major?:boolean;criminal?:boolean
  approvalsComplete?:boolean
}
type FilingStep='受理轉送'|'補核'|'不立案'|'報批'|'立案'
// 「已掌握事實」按各渠道分別判斷。立案只表示進入正式調查，不能據此推定責任成立。
export function filingDecision(j:Jurisdiction,kind:Kind,q:FilingRequest){
  const a=j.channels.find(c=>c.kind===kind),r=j.regime,iso=r.iso
  const basis=a?.basis.slice()??[],approval=a?.approval.slice()??[],notes:string[]=[]
  const result=(next:FilingStep,...reasons:string[])=>({allowed:next==='立案',next,reasons,basis,approval,notes})
  if(!a||a.power==='受理轉送'||a.power==='審查起訴')return result('受理轉送','本機關沒有這條線的立案調查權。')
  if(q.conflict||q.authorized===false||q.role==='審理'||q.role==='巡視'||q.role==='巡察'||
    (q.role==='借調'||q.role==='派駐')&&!q.authorized)return result('受理轉送','另交本案有權且無迴避事由的人員。')
  if(q.role==='派駐'&&!supervisionPlan(r,a.place,'派駐',kind).available)
    return result('受理轉送','派駐機構權限或授權待核。')
  if(kind==='主管'){
    notes.push('主管機關依任免方式核對。早期以本局調查登記銜接，無從推定現代立案制度。')
    if(inUse(iso,'civil07'))approval.push('任免機關負責人批准立案。')
  }else if(kind==='行政監察'){
    if(inUse(iso,'a04'))approval.push('機關主管批准初審，初審報告經主管批准立案。')
    if(q.major)approval.push('重要案件另報本級政府、上級監察機關備案。')
    notes.push(inUse(iso,'a90')?'經初審認有違法違紀行為，且須給予行政處分。':'初審認有違反行政紀律的事實，且須追究行政紀律責任。')
  }else if(kind==='司法'){
    if(q.criminal!==true)return result('受理轉送','須另核涉嫌犯罪的具體案由及偵查管轄。')
    notes.push('有犯罪事實，且需追究刑事責任。決定不立案須向控告人說明，保留複議途徑。')
  }else{
    if(kind==='黨紀'&&!since(iso,'party94'))notes.push('早期案件檢查細則待核，採劇本核對與集體報批。')
    if(kind==='黨紀'&&inUse(iso,'party94'))notes.push('經初核確有違紀事實，且須追究黨紀責任。')
    if(kind==='黨紀'&&inUse(iso,'party17'))notes.push('試行執紀規則原文待核，先核實具體事實、責任與權限。')
    if(kind==='國家監察')notes.push('初核後涉嫌職務違法犯罪，且需追究法律責任。')
    if(q.role==='派駐'&&since(iso,'station22')){
      basis.push('station22')
      approval.push('原則先徵求駐在單位黨組織主要負責人意見。一般報派駐主管，指定對象或有異議時報派出機關。')
    }else if(since(iso,'party19')){
      approval.push('呈批報告經紀檢監察機關主要負責人審批，報同級黨委主要負責人批准。')
      notes.push('立案決定向本人宣布並通報相關組織。')
    }else if(kind==='國家監察'&&since(iso,'state18'))approval.push('監察機關主要負責人批准立案，主持專題會議研究方案。')
  }
  if(!q.checkable||!q.facts)return result('補核','材料不足，保留原件及有利、不利材料，另核具體事實。')
  if(!q.liability)return result('不立案','尚無須追究本項責任。其他渠道分別評估。')
  if(!q.approved||q.approvalsComplete===false)return result('報批','依相應管理權限完成報批。')
  return result('立案')
}

// 僅核對該機關可否採取該項措施。授權、報批和實際送達由本案紀錄供給，不能從玩家命令直接信任。
export function measureDecision(j:Jurisdiction,kind:Kind,measure:Measure,q:MeasureRequest){
  const r=j.regime,iso=r.iso,a=j.channels.find(c=>c.kind===kind)
  const reasons:string[]=[],notes:string[]=[],basis:Source[]=a?.basis.slice()??[]
  const require=(condition:unknown,reason:string)=>{if(!condition)reasons.push(reason)}
  const after=q.phase==='立案'
  if(kind==='司法'){
    require(a?.power==='偵查'&&r.criminal==='檢察院'&&q.role==='承辦'&&q.phase!=='線索'&&measure==='核閱',
      '只限有本案偵查權的檢察機關承辦人核閱已有材料。')
  }else require(a?.power==='調查','須先確定該機關有調查權。')
  require(r.measures[kind]?.includes(measure),'當時制度或該身分不提供這項措施。')
  require(q.authorized&&!q.conflict,'缺少本案授權或有應迴避情形。')
  require(q.role==='承辦'||q.role==='派駐'||q.role==='借調','巡視、巡察及審理職責不授予調查權。')
  if(q.role==='派駐'||q.role==='借調'){
    const d=q.task
    require(d&&d.kind===kind&&d.region===a?.region&&d.subject===j.subject&&d.fromDay<=r.day&&r.day<d.untilDay&&
      d.measures.includes(measure),'借調或派駐須在個案、對象、轄區、授權及期間內。')
    if(q.role==='派駐'){
      if(kind==='行政監察'){
        if(inUse(iso,'a04')&&!['核閱','調取'].includes(measure))require(q.issuer,'地方派出行使特定措施須報派出機關批准。')
      }else if(kind==='國家監察'||kind==='黨紀'){
        require(kind==='國家監察'?since(iso,'state18'):since(iso,'super16')||a?.level==='中央'&&since(iso,'p82'),'該時期的派駐權限待核。')
        if(since(iso,'station22')){
          basis.push('station22')
          require(q.issuer,'派出機關授權或參與批准待核。')
        }
      }else require(false,'未核實此機關的派駐權限。')
    }
  }
  if(q.phase==='線索')require(['核閱','談話','函詢'].includes(measure),'線索階段不能採取調查強制措施。')
  if(measure!=='核閱')require(q.approved,'須先完成相應批准。')
  if(j.status==='死亡'){
    require(!['談話','函詢','限時地說明','訊問','留置','強制到案','責令候查','管護'].includes(measure),'不得要求已故當事人到場或限制人身。')
    if(kind==='國家監察'&&inUse(iso,'state18')&&q.crime)require(q.superior,'職務犯罪案死亡後續查須省級以上批准。')
  }
  if(kind==='黨紀'){
    if(['封存','查詢存款','通知暫停支付'].includes(measure)){
      require(after,'須先立案。')
      if(inUse(iso,'party94'))require(q.chief,'須縣級以上紀檢機關負責人批准。')
    }
    if(measure==='限時地說明')notes.push('指定時間、地點作說明，不能據此拘禁。')
  }
  if(kind==='行政監察'){
    const old=inUse(iso,'a90'),bank=measure==='查詢存款'||measure==='通知暫停支付'||measure==='聲請法院保全'
    if(!['核閱','調取'].includes(measure))require(after,'個案調查措施須先辦理立案手續。')
    if(bank){
      require(q.related&&q.necessary,'須核實與案件相關及調查必要。')
      if(!old)require(q.corruption,'限貪污、賄賂、挪用公款等違紀案。')
    }
    if(bank||old&&measure==='封存'||inUse(iso,'a04')&&measure==='限時地說明')
      require(q.chief,'須縣級以上監察機關主管批准。')
    if(measure==='聲請法院保全')notes.push('僅可提請人民法院採取保全措施，交法院依法裁定。')
    if(measure==='限時地說明')notes.push('不得拘禁或變相拘禁。')
  }
  if(kind==='國家監察'){
    if(r.transition==='試點已接手'&&measure!=='核閱')require(false,'試點決定列舉措施，操作程序及個案批准仍待核。')
    const serious=q.serious||q.crime
    const severe=!!(serious&&q.evidence&&q.unresolved&&q.risk)
    const beforeGuard=measure==='管護'&&since(iso,'state25')&&(q.guard==='自動投案'||q.guard==='談話函詢詢問交代')
    if(!after&&['訊問','凍結','搜查','查封','扣押','留置','強制到案','責令候查','管護'].includes(measure))
      require(beforeGuard&&q.phase==='初核','本措施須立案，僅法定管護例外。')
    if(!after&&(!since(iso,'impl21')&&['詢問','查詢存款'].includes(measure)||
      !since(iso,'party19')&&['調取','勘驗檢查','鑑定'].includes(measure)))
      require(false,'此時期初核採取本措施的具體授權待核。')
    if(measure==='訊問'||measure==='搜查')require(q.crime,'限職務犯罪調查。')
    if(measure==='查詢存款'||measure==='凍結')require(serious&&q.necessary&&q.related,'須嚴重職務違法或職務犯罪、具有必要且財產涉案。')
    if(measure==='搜查')require(q.warrant&&q.witness,'須出示搜查證並有見證人在場。')
    if(['訊問','詢問','留置','搜查','調取','查封','扣押','勘驗檢查','強制到案','責令候查','管護'].includes(measure))
      require((q.team??0)>=2&&q.written,'須二人以上，出示證件與書面通知並製作紀錄。')
    if(['訊問','搜查','查封','扣押'].includes(measure)||q.important&&['談話','詢問'].includes(measure))require(q.monitoring,'須全程同步錄音錄影。')
    if(measure==='留置'){
      require(severe,'須嚴重職務違法或職務犯罪、部分事實證據、重要待查事項及法定情形。')
      require(q.collective,'須由監察機關領導人員集體研究決定。')
      if(a?.level==='省')require(q.nationalFiled,'省級須報國家監委備案。')
      else if(a?.level!=='中央')require(q.superior,'設區市級及以下須報上級監察機關批准。')
      notes.push('一般最長三個月，延長或重算須另核。')
    }
    if(measure==='留置'||measure==='管護')notes.push('原則二十四小時內通知單位與家屬，妨礙調查情形消失後立即通知。')
    if(['強制到案','責令候查','管護'].includes(measure))require(serious&&q.chief,'須嚴重職務違法或職務犯罪，報主要負責人批准。')
    if(measure==='強制到案')notes.push('最長十二小時，需管護或留置時至多二十四小時，不得連續使用。')
    if(measure==='責令候查'){
      require(q.waitGround==='不具留置情形'?!severe:q.waitGround==='留置屆期或無需續留'?q.detained:
        (q.waitGround==='法定照護等事由'||q.waitGround==='特殊辦案需要')&&severe,'須查明責令候查的法定情形。')
      notes.push('最長十二個月。')
    }
    if(measure==='管護'){
      require(q.danger&&!q.detained&&!!q.guard,'限未留置且有重大安全風險的法定對象。')
      if(q.guard==='訊問主動交代重大職務犯罪')require(after&&q.crime,'訊問中主動交代重大職務犯罪者須已立案。')
      notes.push('七日內決定留置或解除，特殊情況延長一至三日另核。')
    }
  }
  return {allowed:!reasons.length,reasons,notes,basis}
}

export function supervisionPlan(r:Regime,place:number,mode:'巡視'|'巡察'|'派駐',kind:Kind='黨紀'){
  place=jurisdictionCode(place)
  const iso=r.iso,state=kind==='國家監察',provinceLevel=place===central||provincial(place)
  const reasons:string[]=[],tasks:string[]=[],basis:Source[]=[]
  const periods:{trigger:string;action:string;count:number;unit:'工作日'|'月'}[]=[]
  if(mode==='派駐'){
    const authority=officeAt(r,kind,place)
    if(!known(authority))reasons.push('派出機關權限待核。')
    const applicable=state?since(iso,'state18'):kind==='行政監察'?inUse(iso,'a90')||inUse(iso,'a97')||inUse(iso,'a10'):
      kind==='黨紀'&&(since(iso,'super16')||provinceLevel&&place===central&&since(iso,'p82'))
    if(!applicable||r.transition==='交接待核'&&kind==='行政監察')reasons.push('當時派出制度或地方授權待核。')
    basis.push(...r.sources.filter(k=>['p82','a90','a97','a04','a10','super16','p17','state18','party19','station22','p22','state25'].includes(k)))
    tasks.push('依派出機關授權監督、受理及報告，另核調查權。')
    if(since(iso,'station22'))tasks.push('駐在單位領導班子或上級黨委管理對象，經批准參與派出機關辦理。','一般立案報派駐主管。規定的正職、副職重案報派出機關審批。')
  }else{
    const revision=since(iso,'visit24')
    if(mode==='巡視'&&(!provinceLevel||!since(iso,'super03')))reasons.push('此處僅處理中央與省級黨委的正式巡視。')
    if(mode==='巡察'&&(provinceLevel||!since(iso,'visit17')))reasons.push('市縣巡察制度或地方試辦依據待核。')
    if(kind!=='黨紀')reasons.push('巡視及巡察的任務授權須來自相應黨組織。')
    basis.push(...r.sources.filter(k=>['super03','visit09','visit15','super16','visit17','visit24'].includes(k)))
    tasks.push('依任務授權了解、收取反映、報告及移交，不能直接執紀審查。')
    if(!reasons.length){
      if(mode==='巡察'&&!revision)tasks.push('地方巡察整改期限依另行核實的規定辦理。')
      else if(inUse(iso,'visit09'))periods.push(
        {trigger:'收回饋',action:'報整改方案',count:60,unit:'工作日'},
        {trigger:'報方案',action:'報整改情況',count:12,unit:'月'})
      else if(since(iso,'visit15'))periods.push(
        {trigger:'收回饋',action:revision?'集中整改':'報整改情況',count:revision?6:2,unit:'月'},
        {trigger:'收到移交線索',action:revision?'回報處置進展':'回報辦理情況',count:revision?6:3,unit:'月'})
      if(mode==='巡察'&&revision)tasks.push('巡察參照巡視規定，期限仍須按當地實際核定。')
    }
  }
  return {mode,place,region:keyOf(place),available:!reasons.length,reasons,tasks,basis,periods}
}
// 只判斷已知關係。申請待決與確認迴避各自記錄，不因轉職抹去先前分工。
export type RecusalFacts={
  role:'調查'|'審理'|'複查';subject?:boolean;subjectKin?:boolean;reporter?:boolean;reporterKin?:boolean
  witness?:boolean;keyWitness?:boolean;interest?:boolean;other?:boolean;investigated?:boolean;reviewed?:boolean
  head?:boolean;requested?:boolean
}
export function recusalDecision(j:Jurisdiction,kind:Kind,f:RecusalFacts){
  const a=j.channels.find(c=>c.kind===kind),iso=j.regime.iso,basis:Source[]=a?.basis.slice()??[]
  const reasons:string[]=[],notes:string[]=[]
  let decidedBy='報請有權機關另核',pendingContinues=false
  if(!a)reasons.push('本案無此職權。')
  if(f.subject||f.interest||f.other)reasons.push('本人涉案、具有利害關係或其他影響公正情形。')
  if(f.subjectKin||f.reporter||f.keyWitness)reasons.push('親屬、檢舉人或主要證人與本案有直接關係。')
  if(f.role==='審理'&&f.investigated||f.role==='複查'&&(f.investigated||f.reviewed))
    reasons.push('須另由未曾辦理同案調查或相應審理的人員承接。')
  if(kind==='黨紀'){
    if(f.role==='審理'&&since(iso,'review91')&&!since(iso,'party17')){
      pendingContinues=true
      notes.push('審理人員迴避須經批准，批准前不停止審理。')
    }
    if(inUse(iso,'party94')&&f.role==='調查'){
      decidedBy='紀檢機關有關負責人'
      pendingContinues=true
      notes.push('決定迴避前不停止調查。')
    }
    if(!since(iso,'party19'))notes.push('舊條文未逐項列明者，依本局同案分工與公正要求改派。')
  }else if(kind==='行政監察'&&inUse(iso,'a04')){
    decidedBy=f.head?'本級政府或上級監察機關領導人員':'本級監察機關領導人員'
  }else if(kind==='國家監察'&&since(iso,'impl21')){
    decidedBy=f.head?'上級監察機關主要負責人':'本級監察機關主要負責人'
    notes.push('口頭提出的迴避要求應形成紀錄。')
    if(since(iso,'staff22'))basis.push('staff22')
  }
  if((kind==='國家監察'&&since(iso,'state18')||kind==='黨紀'&&since(iso,'party19'))&&(f.reporterKin||f.witness))
    reasons.push('為檢舉人近親或曾任本案證人。')
  if(f.witness&&kind==='司法')reasons.push('曾任本案證人。')
  if(f.requested)notes.push('登記申請及理由。當事人不得自行裁定。')
  return {conflict:reasons.length>0,decidedBy,pendingContinues:!!f.requested&&pendingContinues,reasons,notes,basis}
}
