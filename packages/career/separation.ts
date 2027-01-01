import {z} from 'zod'
import type {Decision} from './api.ts'
import {officer,record,tenure,unit} from './events.ts'
import {money,salary} from './family.ts'
import {inspectionMission,inspectionPost} from './inspectionCareer.ts'
import {note,type Game} from './life.ts'
import {leave,placeName,provincial,regionId,retireTick,title,type Person} from './officials.ts'
import {centralDuties,formerCentralDuty,hasCentralPost} from './officials/centralService.ts'
import {detained,mayServe} from './officials/model.ts'
import {home,me,personPost,town,type Society} from './society.ts'
import {age,date,dayLabel,firstDay,span,year,ym} from './time.ts'
import {incapacitated} from './vitality.ts'

const petitions=['卸任','辭去公職','提前退休','彈性提前退休','病退鑑定'] as const
type Petition=typeof petitions[number]
const modes=[...petitions,'撤回申請','申請復核','提起申訴','再申訴'] as const
export const exitSchema=z.strictObject({type:z.literal('exit'),mode:z.enum(modes),at:z.int().nonnegative(),version:z.int().nonnegative()})
export type ExitAction=z.infer<typeof exitSchema>
type Stage='呈請'|'復核'|'申訴'|'再申訴'|'交接'|'駁回'
type Paper={mode:Petition;stage:Stage;from:number;seat:number;term:number;source:string;at:number
  deadline?:number;reviewed?:Stage;handover?:number;why?:string;retire?:number;medical?:'病退'|'退職';heldAt?:number}
type Entry={at:number;source:string;text:string}
export type ExitFile={
  entries:Entry[];request?:Paper;last?:string;service?:number;contribution?:number;credited?:number;registration?:number;raised?:boolean
  // 機關核定的例外或補入前史資料。未載明的涉密身分、審計及因公傷病均不臆測。
  confidentialUntil?:number;auditUntil?:number;essentialUntil?:number;minimum?:number;onDutyInjury?:string
}
export const newExit=():ExitFile=>({entries:[]})
type Choice={label:string;description:string;action:ExitAction}
const invalid=()=>Error('請重新查閱原任期、退離資格及本期文書。')
const retired=(p:Person)=>!!p.departure&&['提前退休','退休','病退'].includes(p.departure.reason)
const waiting=(p:Person)=>p.seat===null&&!!p.awaitingPost
const last=(p:Person)=>p.terms.at(-1)!
const effective=(t:number)=>dayLabel(firstDay(t))
const yearOfService=(g:Game)=>Math.max(0,Math.floor((g.exit.service??g.w.t-me(g).entered)/24))
const contribution=(g:Game)=>g.exit.contribution??Math.max(0,Math.floor(((me(g).departure?.at??g.w.t)-me(g).entered)/2))
export const minimumMonths=(y:number)=>180+Math.max(0,Math.min(10,y-2029))*6
export function retirementForecast(p:Person,t:number){
  const grant=p.terms.at(-1)?.extension
  if(grant&&p.seat!==null&&grant.at<=t&&grant.until===(p.retirementHeld??p.retire))return grant.until
  if(p.grade>=7)return retireTick(p.birth,p.sex,p.grade,true)
  const y=p.sex==='女'&&!(p.grade>=3&&effective(t)>='2015-03-01')?55:60
  const original=p.birth+24*y
  return effective(t)>='2024-09-13'?retireTick(p.birth,p.sex,p.grade):original
}
// 已進入調查的期間受限制。原案的救濟或單純收到線索，均不當成一次新的立案。
function filed(s:Society,p:Person,t:number,retirement=false){
  const at=effective(t)
  return s.cases.byPerson[p.id]?.some(k=>{
    const c=s.cases.files[k]
    if(c.filed===undefined||!s.cases.active.includes(k))return false
    if(['執行','司法'].includes(c.stage))
      return !retirement&&(c.current??[]).some(id=>{
        const h=s.cases.hearings[id]
        return h?.person===p.id&&h.court&&h.court.finalDay===undefined
      })
    if(!['立案','調查','核對','申辯','審理','批准'].includes(c.stage))return false
    if(!retirement)return true
    const kind=c.routes.at(-1)?.agency.kind
    return at>='2020-07-01'&&['國家監察','行政監察'].includes(kind??'')||
      at>='2007-06-01'&&at<'2025-01-20'&&!s.w.seats[last(p).seat].party&&kind==='行政監察'
  })??false
}
// 到齡只交接一次。未能辦理的半月保留原到齡日期，次期在原日曆繼續核對。
export function checkRetirements(g:Game,t:number){
  const w=g.w
  // 人事日程會先交職，家庭月結才會辦隨遷。不能到月結才檢查是否有權交職。
  if(w.resignation?.at===t&&w.player!==null){
    const q=w.people[w.resignation.person],f=home(g),s=f.spouse
    if(!q||!s||s.officer!==q.id||q.seat===null||hasCentralPost(w,q,t)||!mayServe(q,t)||q.pendingRelease||filed(g,q,t)){
      if(s?.stage==='交接'){
        delete s.stage
        delete s.application
        f.changes.push([t,'配偶已無原職或交接資格有變，終止辭職及隨遷安排。'])
      }
      delete w.resignation
    }
  }
  // 地方到齡日程可能早已結束。最後一項中央實職交接時，再查羈押或立案能否辦退。
  const due=new Set(w.departures[t])
  for(const {person} of w.leadership?.terms??[]){
    const p=w.people[person]
    if(p?.centralService&&p.retire<=t)due.add(person)
  }
  for(const id of due){
    const p=w.people[id]
    if(!p||p.death||p.resigned!==undefined||p.departure?.reason==='開除')continue
    if(p.centralService?p.retire>t:p.retire!==t)continue
    if(hasCentralPost(w,p,t))continue
    if(!detained(p,t)&&!filed(g,p,t,true))continue
    p.retirementHeld??=p.retire
    p.retire=t+1
    ;(w.departures[t+1]??=[]).push(id)
  }
}
function recordExit(g:Game,kind:string,text:string,prior?:string){
  const p=me(g),at=g.w.t,folder=g.exit.entries,actor=officer(p.id),issuer=unit('組織人事')
  const id='exit-'+p.id+'-'+folder.length
  record(g,{id,at,kind,text,subject:p.id,actors:[actor,issuer],links:prior?[prior]:[],office:tenure(g.w,p)},[actor,issuer])
  folder.push({at,text,source:id})
  note(g,kind,text)
  return id
}
function rules(g:Game){
  const w=g.w,p=me(g),seat=w.seats[p.seat??last(p).seat],t=w.t,iso=effective(t)
  const years=yearOfService(g),normal=retirementForecast(p,t),near=normal-t,administrative=!seat.party
  const modern=iso>='2006-01-01',temporary=!modern&&administrative&&iso>='1993-10-01'
  // 中央研究室等內設機構的主持席不等於機關領導。省直部門主管也不走省長的選任程序。
  const head=seat.agency?seat.grade>=7:seat.grade>=7||!!seat.chief||/副縣長|副市長|副區長|副書記/.test(seat.title)
  const elected=!seat.agency&&administrative&&year(t)>=1981&&
    (provincial(seat.place)?seat.grade>=7:head&&!title(seat,t).includes('行署'))
  const service=contribution(g)
  const scope=modern?(iso>='2019-06-01'?'公務員法修訂本':'公務員法舊版'):
    temporary?'國家公務員暫行條例':'幹部安置辦法與當時組織程序'
  const eligible=years>=30||years>=20&&(modern?near>0&&near<120:age(p.birth,t)>=(p.sex==='女'?50:55))
  const early=(modern||temporary)&&eligible&&near>0
  const original=p.birth+(p.sex==='女'?55:60)*24
  const requested=Math.max(t+6,normal-72,original)
  const flexible=iso>='2025-01-01'&&requested<normal&&service+Math.floor((requested-t)/2)>=minimumMonths(year(requested))&&
    !(p.sex==='女'&&p.grade>=3)
  const min=g.exit.minimum??(effective(p.entered)>='2008-07-16'?5:0)
  const office=inspectionPost(g,p.id),authority=(office?.kind==='國家監察'&&iso>='2022-01-01'?'監察官書面申請，依權限免職。':'')+
    (seat.party?'循黨組織及任免權限審議。':
      seat.agency&&seat.grade===8?'循中央任免程序，提請全國人大或其常委會決定。':
      seat.agency&&seat.grade===7?'依中央任免權限報國務院審批。':
      elected?'另交本級人大或閉會期間常委會決定。':'由任免機關審批。')
  return {iso,scope,seat,years,early,normal,requested,flexible,min,authority,head,elected,modern,temporary}
}
function block(g:Game,mode:Petition,approved=false){
  const p=me(g),t=g.w.t,rule=rules(g),q=g.exit
  const resign=mode==='辭去公職',office=mode==='卸任',medical=mode==='病退鑑定'
  if(detained(p,t))return '人身拘束期間暫不能辦理退離交接。'
  if(p.seat===null||p.death||p.retire<=t||p.pendingRelease)return '目前已無可交接的現職。'
  if(!office&&hasCentralPost(g.w,p))return '中央實職尚在任，須分別辦理交接。'
  if(filed(g,p,t,!resign&&!office))return '立案調查或相關程序未結，須先核對處理結果。'
  if(q.auditUntil&&t<q.auditUntil)return '本人仍在接受審計。'
  if(q.essentialUntil&&t<q.essentialUntil||inspectionMission(g,p.id)||
    g.works.some(v=>v.player?.direct&&v.done===undefined&&v.manager===p.id&&v.warned))
    return '尚有須本人處理的重大公務，先辦交接或處置異常。'
  if(p.assignment||g.w.pendingTour)return '仍在交流或已確認借調，須先辦回任。'
  if(resign||office){
    if(q.confidentialUntil&&q.confidentialUntil>t)return '涉密任職或脫密期限未滿。'
    if(office&&rule.elected&&rule.iso>='2004-04-08'&&t-last(p).from<24)return '選任領導職尚未滿一年。'
    if(resign&&rule.years<rule.min)return '最低服務年限尚差 '+span(rule.min*24-(q.service??t-p.entered))+'。'
  }else if(medical){
    if(!incapacitated(g,p.id))return '尚無因病失能的診療紀錄。'
    if(!p.vital?.disability||t-p.vital.disability.from<24)return '現為暫時失能，尚待持續觀察與複查。'
  }else if(mode==='提前退休'&&!rule.early)
    return !rule.modern&&!rule.temporary?'當期身分的提前退休依據待核。':'工作年限或距到齡時間未達條件。'
  else if(mode==='彈性提前退休'&&!approved&&!rule.flexible)return '請核對原齡下限、書面告知時間及最低繳費年限。'
  return ''
}
function rights(g:Game,q:Paper){
  if(q.stage!=='駁回'||!q.deadline||q.deadline<firstDay(g.w.t))return [] as ExitAction['mode'][]
  if(q.reviewed==='再申訴')return []
  if(q.reviewed==='申訴')return provincial(g.w.seats[q.seat].place)?[]:['再申訴'] as ExitAction['mode'][]
  return (q.reviewed==='復核'?['提起申訴']:['申請復核','提起申訴']) as ExitAction['mode'][]
}
function options(g:Game){
  const p=me(g),t=g.w.t,q=g.exit.request,rows:Choice[]=[]
  const add=(mode:ExitAction['mode'],label:string,description:string)=>rows.push({label,description,
    action:{type:'exit',mode,at:t,version:g.exit.entries.length}})
  if(p.seat===null||p.death||detained(p,t)||g.ended)return rows
  if(q){
    if(q.stage==='駁回')for(const a of rights(g,q))add(a,a,a==='申請復核'?'請原機關重新核實。':'請有權機關另行核對。原決定不因申訴暫停。')
    else if(q.stage!=='交接')add('撤回申請','撤回申請','保留現職，本次申請及原件仍在。')
    return rows
  }
  const rule=rules(g)
  const explain=(a:Petition,detail:string)=>{
    const why=block(g,a)
    if(!why)add(a,a==='卸任'?'申請卸下現職':a==='病退鑑定'?'申請醫療鑑定':'申請'+a,detail)
  }
  // 可在服務年限或公務條件有爭議時正式申請，機關仍須答覆是否准予。
  explain('卸任','交回當前職務，保留人事關係，另候合適職缺。')
  if(!filed(g,p,t)&&!p.assignment&&!g.w.pendingTour)
    add('辭去公職','呈請辭去公職','同時交回職務與公務身分，離職後停發公職薪資，不核給退休待遇。未核准及交接前仍須履職。'+(block(g,'辭去公職')||rule.authority))
  if(rule.early)explain('提前退休','以現有工作年限報請核准，核准後另辦交接並核定退休待遇。')
  if(rule.flexible)explain('彈性提前退休','按'+ym(rule.requested)+' 辦理，提前至少三個月書面告知，須核准。')
  explain('病退鑑定','複核持續失能情形，符合完全喪失工作能力條件才另行辦理病退或退職。')
  return rows
}

function discard(g:Game){
  delete me(g).handover
  delete g.exit.request
}
export function exitAction(g:Game,a:ExitAction){
  const p=me(g),file=g.exit,t=g.w.t,code=a.mode,q=file.request
  if(a.at!==t||a.version!==file.entries.length||!options(g).some(v=>v.action.mode===code))throw invalid()
  if(code==='撤回申請'){
    recordExit(g,code,'本人撤回'+q!.mode+'申請，原職仍須履行。',q!.source)
    discard(g)
    return
  }
  if(code==='申請復核'||code==='提起申訴'||code==='再申訴'){
    if(!q)throw invalid()
    q.stage=code==='申請復核'?'復核':code==='再申訴'?'再申訴':'申訴'
    q.source=recordExit(g,code,'就'+q.mode+'提出'+q.stage+'，依原決定及原任期核實。',q.source)
    q.at=t
    delete q.deadline
    p.handover=t+1
    return
  }
  const r=rules(g),day=firstDay(t),when=code==='彈性提前退休'?r.requested:undefined
  const deadline=code==='辭去公職'?(r.modern?day+(r.head?90:30):r.temporary?firstDay(t+6):undefined):undefined
  const statement=code+' · '+r.scope+'。'+r.authority+(deadline?'審批期限 '+dayLabel(deadline)+'。':'')
  const source=recordExit(g,'退離呈請',statement)
  file.request={mode:code,source,stage:'呈請',from:t,at:t,term:last(p).from,seat:p.seat!,deadline,retire:when}
  p.handover=t+1
}
function refusal(g:Game,q:Paper,why:string){
  const t=g.w.t,origin=q.stage
  const text=q.mode+'未准。'+why
  q.source=recordExit(g,'退離答覆',text,q.source)
  q.reviewed=origin
  q.stage='駁回';q.at=t;q.why=why
  q.deadline=firstDay(t)+(origin==='復核'?15:30)
  delete me(g).handover
}
function pension(g:Game,p:Person){
  const t=p.departure!.at,service=yearOfService(g),months=contribution(g)
  const permitted=year(t)<2025||months>=minimumMonths(year(t))
  const permille=service>=35?900:service>=30?850:service>=20?750:service>=15?700:600
  // 既有標準工資為劇本估值。待遇核定與職務交還分列，按月領取資格尚待查明時只保留年資。
  const place=formerCentralDuty(g.w,p)?regionId('central'):g.w.seats[last(p).seat].place
  p.pension={from:t-t%2+2,permille:permitted?permille:0,service,place}
  const amount=salary(p,p.pension.from,place)
  recordExit(g,'退休待遇',permitted?'按原任地'+placeName(place,t)+'、服務 '+service+' 年試算，從 '+ym(p.pension.from)+' 起每月約 '+money(amount)+'。':
    '已辦理交接。繳費紀錄不足按月請領條件，待遇待核，未續任原職。')
}
function handover(g:Game,q:Paper){
  const w=g.w,p=me(g),t=w.t,office=w.seats[q.seat],mode=q.mode,term=last(p)
  if(p.seat!==office.id||term.from!==q.term||t<=term.from)throw invalid()
  const place=placeName(office.place,t)+title(office,t)
  const source=recordExit(g,'離任交接',place+'完成'+mode+'程序，原職權、委派與現職推薦一併交回。',q.source)
  const old=leave(w,p)
  w.offer=null
  delete w.pendingTour
  if(mode==='卸任'&&hasCentralPost(w,p)){
    p.centralService={from:t,former:old.id}
  }else if(mode==='卸任'){
    p.departure={at:t,reason:'卸任'}
    p.awaitingPost={source,from:t,former:old.id,grade:p.grade,restored:false}
    const entries=w.reassignments??=[]
    if(!entries.includes(p.id))entries.push(p.id)
  }else{
    w.departures[p.retire]=(w.departures[p.retire]??[]).filter(id=>id!==p.id)
    if(mode==='辭去公職'||q.medical==='退職'){
      p.departure={at:t,reason:q.medical??'辭職'}
      if(mode==='辭去公職')p.resigned=t
      w.totals.resigned=(w.totals.resigned??0)+1
    }else{
      p.retire=t
      p.departure={at:t,reason:q.medical??'提前退休'}
      w.totals.retired++
    }
  }
  discard(g)
}
function examine(g:Game,q:Paper){
  const p=me(g),w=g.w,t=w.t,a=rules(g)
  if(p.seat!==q.seat||last(p).from!==q.term||p.death||p.pendingRelease){
    if(!p.death)recordExit(g,'退離中止','原任期、職務或資格已改變。原申請結束，另依實際身分辦理。',q.source)
    discard(g)
    return
  }
  if(q.at>=t||q.stage==='駁回')return
  if(detained(p,t)){
    if(q.heldAt===undefined){
      q.heldAt=t
      q.source=recordExit(g,'退離暫緩','人身拘束期間暫緩'+q.mode+'，解除後由機關重核原職及交接資格。',q.source)
    }
    return
  }
  delete q.heldAt
  // 已批准的彈性提前退休不重算三個月告知期，其餘交接限制仍須重新核對。
  const why=block(g,q.mode,q.stage==='交接')
  if(why){refusal(g,q,why);return}
  if(q.stage==='交接'){
    if(q.handover!<=t)handover(g,q)
    return
  }
  if(q.mode==='病退鑑定'){
    // 以持續失能及複查結果為準。復健次數只影響醫療恢復機會，不能當成已復能。
    const illness=a.modern||a.temporary||a.years>=10&&age(p.birth,t)>=(p.sex==='女'?45:50)||
      !!g.exit.onDutyInjury&&!!g.book.facts[g.exit.onDutyInjury]
    q.medical=illness?'病退':'退職'
  }
  const when=q.retire??t+1
  q.source=recordExit(g,'退離核准',a.authority+'核准'+(q.medical??q.mode)+'。'+date(when)+' 辦交接。'+
    (q.mode==='卸任'?'保留公職，等候另行安排。':''),q.source)
  q.stage='交接';q.at=t;q.handover=when;p.handover=when
  delete q.deadline
}
// 任免與同日處分先結算，家庭同步前再次檢查本人的原任職及授權。
export function exitTick(g:Game){
  const p=me(g),t=g.w.t,x=g.exit
  if(p.death)return
  if(x.request)examine(g,x.request)
  if(!x.raised&&p.retirementHeld!==undefined){
    x.raised=true
    recordExit(g,'退休暫緩','原定 '+ym(p.retirementHeld)+' 到齡，'+(detained(p,t)?'人身拘束尚未解除':'調查程序未結')+'，須待機關再核。')
  }
  if((p.seat!==null||hasCentralPost(g.w,p))&&!p.pendingRelease){
    if(x.last){
      recordExit(g,'重新任職','按現有資格及新職缺重新任職，原職及原卷權限不自動恢復。')
      delete x.last
    }
    if(detained(p,t))return
    // 同半月分次交接各項中央職務，服務年資和繳費月份仍只能累計一次。
    if(x.credited!==t&&(x.service!==undefined||x.contribution!==undefined)){
      if(x.service!==undefined)x.service++
      if(x.contribution!==undefined&&t%2===1)x.contribution++
      x.credited=t
    }
    if(p.vital?.disability&&t-p.vital.disability.from>=24&&!x.request&&!x.registration){
      x.registration=t
      recordExit(g,'履職複查','連續一年未能正常履職，已報組織核對調整職務及病退鑑定條件。')
    }
    return
  }
  if(!p.departure)return
  const code=p.departure.reason+'-'+p.departure.at
  if(x.last===code)return
  x.last=code
  x.service??=Math.max(0,p.departure.at-p.entered)
  x.contribution??=Math.floor(x.service/2)
  const previous=formerCentralDuty(g.w,p)??title(g.w.seats[last(p).seat],t)
  recordExit(g,'離任',p.name+' · '+p.departure.reason+'。原任 '+previous+'，計 '+span(x.service)+
    '，履歷、案件和家事分別續記。')
  if(retired(p))pension(g,p)
  else delete p.pension
}
function reply(g:Game){
  const q=g.exit.request
  if(!q||q.stage!=='駁回'||me(g).death)return
  const options=rights(g,q)
  const choice:Decision['options']=options.map(mode=>({id:mode==='申請復核'?'review':mode==='再申訴'?'last':'appeal',title:mode,
    detail:mode==='申請復核'?'請原機關核對決定及年資。':'交有權機關受理。',next:'等待核定期間，原決定繼續有效。'}))
  choice.push({id:'keep',title:'接受本次答覆',detail:'維持目前身分。',next:'簽收後結束本次程序，不再就這份文書提出異議。'})
  return {q,choice,options}
}
export function exitDecision(g:Game):Decision|null{
  const item=reply(g)
  if(!item)return null
  const {q,choice}=item
  return {kind:'退離',title:q.mode+'未獲准',body:q.why!,facts:[{key:'served',label:'送達',value:date(q.at)},
    ...(choice.length>1?[{key:'deadline',label:'提出期限',value:dayLabel(q.deadline!)}]:[])],
    options:choice.map(v=>({...v,id:'exit-'+q.at+'-'+v.id}))}
}
export function answerExit(g:Game,id:string){
  const item=reply(g),v=exitDecision(g)
  const i=v?.options.findIndex(o=>o.id===id)??-1
  if(i<0||!item)throw invalid()
  if(item.choice[i].id==='keep'){
    recordExit(g,'退離答覆','本人簽收，未就本次答覆繼續申訴。',item.q.source)
    discard(g)
  }else exitAction(g,{type:'exit',mode:item.options[i],at:g.w.t,version:g.exit.entries.length})
}
export function exitView(g:Game){
  const p=me(g),t=g.w.t,q=g.exit.request,rule=rules(g)
  const detail:string[]=[]
  const high=centralDuties(g.w,p)
  if(high){
    detail.push('中央實職 · '+high+'。任期逐職計算，卸下原職仍保留其餘有效分工。')
    if(p.seat===null)return {summary:'中央履職 · '+high,detail,records:g.exit.entries.slice(),options:[]}
  }
  if(p.seat!==null){
    detail.push(rule.scope+'。'+rule.authority,
      '服務年限 '+span(g.exit.service??t-p.entered)+'，試算繳費與視同繳費 '+contribution(g)+' 個月。')
    detail.push('提前退休 · '+(block(g,'提前退休')||'符合申請門檻，核准後交回原職。'))
    if(rule.iso>='2025-01-01')detail.push('彈性提前 · '+(block(g,'彈性提前退休')||'可申請 '+ym(rule.requested)+' 辦理。')+
      '機關公務員不採一般職工協商延遲退休。')
    if(rule.iso<'1993-10-01'||!rule.modern&&rule.seat.party)detail.push('此時期一般辭公職的程序待核，依呈請與批示推演。')
    const handover=!q&&block(g,'卸任')
    if(handover)detail.push('卸任 · '+handover)
    const grant=p.terms.at(-1)?.extension
    if(grant)detail.push('限期留任 · 原定 '+ym(grant.from)+' 到齡，由'+g.w.people[grant.by].name+'核准本職延至 '+ym(grant.until)+'。改任另核。')
    if(p.grade>=7)detail.push('省部級到齡按劇本職務試算，換屆卸任與退休分別辦理。')
    if(p.sex==='女'&&p.grade>=3&&p.grade<7&&rule.iso>='2015-03-01')detail.push('特殊女幹部暫按 60 歲估算，地方適用及後續調整待核。')
    if(block(g,'辭去公職'))detail.push('辭去公職 · '+block(g,'辭去公職'))
    if(incapacitated(g,p.id))detail.push('健康調整 · '+(block(g,'病退鑑定')||'可呈請複查，按鑑定結果辦理。'))
    if(q)detail.push(q.mode+' · '+q.stage+'中。'+(q.handover?'預定於 '+date(q.handover)+' 交接。':
      q.deadline?'審批或異議期限 '+dayLabel(q.deadline)+'。':'等待核對。'))
  }else if(p.death)detail.push('本人於 '+date(p.death.at)+' 因'+p.death.cause+'去世。名下財物及家庭後續另有清冊。')
  else{
    if(waiting(p)){
      detail.push(p.awaitingPost?.secondLine?'退居二線，已交回職權，預定 '+ym(p.retire)+' 正式退休。':'已交回現職，仍有人事關係。待具備資格和合適空缺才安排再任。')
      const q=p.awaitingPost!
      if(g.w.national&&!q.rotation&&!q.restored&&q.grade<g.w.seats[q.former].grade)
        detail.push('降職後先在原地等缺。原地未設現職級時，改查同省普通工作崗。全省都未設這類崗位，才查原籍省。')
    }
    if(retired(p))detail.push('退休後不得行使原職權。舊案仍可重查，原任期的責任可再核對。')
    if(p.pension)detail.push('退休待遇按劇本試算，從 '+ym(p.pension.from)+' 起每月約 '+money(salary(p,Math.max(t,p.pension.from),town(g)))+'。')
    if(p.resigned!==undefined)detail.push('公職關係已終止。從業限制另依當期規定及原工作範圍計算。')
  }
  const summary=p.seat!==null?(p.retirementHeld!==undefined?'退休暫緩 · 原定 '+ym(p.retirementHeld):'預計退休 '+ym(rule.normal)):
    personPost(g.w,p)+(p.departure?' · '+ym(p.departure.at):'')
  return {summary,detail,records:g.exit.entries.slice(),options:options(g)}
}
