import {z} from 'zod'
import {type Actor,type Exhibit,disclose,duty,inform,known,officer,openFile,readFile,receive,record,tenure,unit,withdraw} from './events.ts'
import {type WatchWorld,newWatch,discover,follow} from './detection.ts'
import {admitOrigin,evidenceOptions,findings,investigate,originConductAt,submitProof,type Channel,type Finding} from './evidence.ts'
import {jurisdiction,regimeSource,measureDecision,filingDecision,type Authority,type Designation} from './regimes.ts'
import {type Game,enqueue,note} from './life.ts'
import {me,type Society} from './society.ts'
import {mayServe} from './officials/model.ts'
import {parentOf,placeName,regionKey} from './officials/regions.ts'
import {date,dayLabel,firstDay,roll,ym} from './time.ts'

import {openHearing,justiceStep,type Hearing} from './justice.ts'
import {closeTeam,carryExclusions,teamTick,type CaseTeam} from './taskforce.ts'
import {processDesk,supervisionTick,type FileWork} from './oversight.ts'
import {releaseDue} from './judiciary.ts'
import {trialReport,type TrialFile} from './trial.ts'
import {treasury,reviewImpact,type Report} from './adjudication.ts'

export type Cause='舉報'|'審計'|'事故'|'巡視'|'關聯案件'|'例行監督'|'主動監督'|'自報'|'指定移送'
export type Issue='利益交換'|'違規收受'|'失職'|'干預案件'|'來源核對'|'利益衝突'|'違規經商'
export type Origin={
  subject:number;cause:Cause;issue:Issue;place:number;at:number;fact:string
  deal?:string;work?:number;extra?:string[];mandatory:boolean;via?:string
}
export type Stage='受理'|'初核'|'暫存'|'立案'|'調查'|'核對'|'申辯'|'審理'|'批准'|'結案'|'合併'|'司法'|'執行'
type Entry={at:number;day:number;kind:string;text:string;actor?:number;source?:string}
type Route={at:number;agency:Authority;notes:string[];reason:string;cross?:boolean}
export type FileCase={
  id:string;at:number;stage:Stage;subjects:number[];origins:Origin[];primary:string
  reopening?:boolean;routes:Route[];entries:Entry[];related:string[]
  next:number;revision:number;channel:number;result?:Finding[];closed?:number;filed?:number
  hold?:number;pressure?:string;escalated?:boolean;served?:number;more?:number
  designation?:Designation
  team?:CaseTeam;handling?:FileWork;recheck?:number
  current?:string[];reports?:Report[];trial?:TrialFile
  archived?:{at:number;findings:Finding[]}[];into?:string
}
export type CaseWorld={
  hearings:Record<string,Hearing>;treasury:ReturnType<typeof treasury>;releases:Record<number,{person:number;source:string}[]>
  files:Record<string,FileCase>;active:string[];watch:WatchWorld
  byPerson:Record<number,string[]>;byDeal:Record<string,string[]>;byWork:Record<number,string[]>;byFact:Record<string,string[]>
  received:Record<string,string>;notified:Record<number,string[]>;serial:number
  stats:{received:number;preliminary:number;opened:number;transferred:number;reopened:number}
}
export const newCases=():CaseWorld=>({files:{},active:[],watch:newWatch(),byPerson:{},byDeal:{},byWork:{},byFact:{},received:{},
  hearings:{},treasury:treasury(),releases:{},
  notified:{},serial:0,stats:{received:0,preliminary:0,opened:0,transferred:0,reopened:0}})
export const denied=()=>Error('未獲告知或不在本次授權範圍，請核對現有卷宗。')
const playing=(s:Society):s is Game=>s.w.player!==null&&'agenda' in s
const add=(ids:string[],id:string)=>{if(!ids.includes(id))ids.push(id)}
export const agency=(c:FileCase)=>c.routes.at(-1)!.agency
export const terminal=(c:FileCase)=>c.stage==='結案'||c.stage==='合併'
const key=(o:Origin)=>JSON.stringify([o.subject,o.fact,o.issue,o.deal,o.work])
function same(s:Society,a:Origin,b:Origin){
  if(a.fact===b.fact)return true
  if(a.issue==='干預案件'||b.issue==='干預案件')return false
  const links=s.book.facts[a.fact].links??[],other=s.book.facts[b.fact].links??[]
  return a.deal!==undefined&&a.deal===b.deal||a.work!==undefined&&a.work===b.work||
    !!a.extra?.includes(b.fact)||!!b.extra?.includes(a.fact)||links.includes(b.fact)||other.includes(a.fact)||
    links.some(id=>other.includes(id)&&!!s.book.facts[id].payment)
}
const ref=(c:FileCase)=>c.origins[0].fact
export function journal(s:Society,c:FileCase,kind:string,text:string,actor?:number,source?:string,day=firstDay(s.w.t)){
  if(day<firstDay(s.w.t)||day>=firstDay(s.w.t+1)||source&&!s.book.facts[source])throw denied()
  c.entries.push({at:s.w.t,day,kind,text,actor,source})
  c.revision++
}
function connect(a:FileCase,b:FileCase){
  if(a===b)return
  add(a.related,b.id)
  add(b.related,a.id)
}
function indexOrigin(s:Society,c:FileCase,o:Origin){
  const w=s.cases
  if(!c.subjects.includes(o.subject))c.subjects.push(o.subject)
  add(w.byPerson[o.subject]??=[],c.id)
  add(w.byFact[o.fact]??=[],c.id)
  if(o.deal)add(w.byDeal[o.deal]??=[],c.id)
  if(o.work!==undefined)add(w.byWork[o.work]??=[],c.id)
  w.received[key(o)]=c.id
}
export function scope(s:Society,c:FileCase,d=c.designation){
  const first=c.origins[0]
  const ctx={conductAt:originConductAt(s,first),origin:first.place,major:c.escalated||c.subjects.length>1,
    afterServiceLink:!!first.deal,designation:d}
  return jurisdiction(s,first.subject,s.w.t,firstDay(s.w.t),ctx)
}
function referral(s:Society,c:FileCase,reason:string){
  const t=s.w.t
  let j=scope(s,c)
  if(c.designation&&!j.channels.some(a=>a.designation===c.designation?.source)){
    delete c.designation
    j=scope(s,c)
  }
  const first=j.primary
  // 受理與接手各留一筆。請示上級不會自行擴權，須能通過當年指定與提辦條件。
  if(!c.designation&&(first.power==='受理轉送'||c.escalated)){
    const kind=first.kind,base=first.place
    if(base>=0&&parentOf(base)!==base&&(kind==='行政監察'||kind==='黨紀'||kind==='國家監察')){
      const by=parentOf(base),source=c.id+'/designation/'+c.entries.length
      const d:Designation={kind,by,to:by,source,fromDay:firstDay(t)}
      const attempt=scope(s,c,d)
      if(attempt.primary.designation===source&&attempt.primary.power==='調查'){
        const actors=[unit(first.name),unit(attempt.primary.name)]
        record(s,{id:source,at:t,kind:'提辦決定',text:attempt.primary.name+'核准提辦。',actors,links:[ref(c)]},actors)
        c.designation=d
        j=attempt
        reason='上級依當期職權決定提辦。'+reason
      }
    }
  }
  let next=j.primary.power==='受理轉送'?j.channels.find(a=>a.power==='調查')??j.primary:j.primary
  if(next.power==='受理轉送'&&c.origins.some(o=>o.deal&&o.issue==='利益交換')){
    next=j.channels.find(a=>a.power==='偵查')??next
  }
  if(!c.routes.length&&first.name!==next.name){
    c.routes.push({at:t,agency:first,notes:j.notes,reason:'收件後確認權限。'})
    journal(s,c,'受理',first.name+'收件，依職權轉請承辦。')
  }
  const prior=c.routes.at(-1)?.agency
  if(prior&&prior.name===next.name&&prior.power===next.power&&prior.kind===next.kind&&prior.region===next.region){
    const route=c.routes.at(-1)!
    if(j.cross&&!route.cross){
      c.routes.push({at:t,agency:next,notes:j.notes,cross:true,reason:'人員跨省調任，原承辦機關保持管轄，另函請新任地協查。'})
      journal(s,c,'協查','調任後核對管轄，原卷保留，函請新任地協查。')
    }
    return
  }
  c.primary=next.name
  c.routes.push({at:t,agency:next,notes:j.notes,cross:j.cross,reason})
  journal(s,c,prior?'移交':'受理',(prior?prior.name+'移交':'')+next.name+' · '+next.power+'。'+reason)
  if(prior){
    closeTeam(s,c)
    s.cases.stats.transferred++
    // 授權依受理機關與原職務生效，移送後須重新指定承辦。
    for(const grant of s.book.files[c.id].grants)if(grant.until>t)grant.until=t
    for(const subject of c.subjects)if(s.cases.notified[subject]?.includes(c.id))
      notice(s,c,subject,'移交通知','承辦機關已變更。原已提交的材料隨案移送。')
  }
}
const validate=(s:Society,o:Origin)=>{
  if(!s.w.people[o.subject]||!s.locals[o.place]||!Number.isInteger(o.at)||o.at>s.w.t||
    [o.fact,...(o.extra??[])].some(id=>!Object.hasOwn(s.book.facts,id)||s.book.facts[id].at>o.at))throw denied()
  if(o.deal&&!s.deals.rows.some(d=>d.id===o.deal)||o.work!==undefined&&!s.works[o.work])throw denied()
}
function create(s:Society,o:Origin){
  const w=s.cases,id='file-'+o.subject+'-'+w.serial+'-'+s.w.t
  const c:FileCase={id,at:s.w.t,primary:'',subjects:[o.subject],origins:[structuredClone(o)],routes:[],entries:[],
    stage:'受理',next:s.w.t+1,revision:0,channel:0,related:[]}
  openFile(s,id)
  w.serial++
  w.stats.received++
  w.files[id]=c
  w.active.push(id)
  indexOrigin(s,c,o)
  referral(s,c,'依收件日、原職掌與現管轄分流。')
  admitOrigin(s,c,o)
  journal(s,c,'線索',o.cause+' · '+o.issue,undefined,o.fact)
  if(o.cause==='自報')notice(s,c,o.subject,'自報收據','主動說明已收件，核實結果將另行通知。')
  return c
}
// 立案與取得線索分開。同一原件重送不新增收件，併案與重查都保留歷次所用證據。
export function lodge(s:Society,o:Origin,forceSeparate=false){
  validate(s,o)
  const w=s.cases,old=w.files[w.received[key(o)]]
  if(old)return old
  const ids=new Set([...(w.byPerson[o.subject]??[]),...(w.byFact[o.fact]??[]),...(o.deal?w.byDeal[o.deal]??[]:[]),
    ...(o.work!==undefined?w.byWork[o.work]??[]:[])])
  const related=[...ids].map(id=>w.files[id]).filter(c=>c.stage!=='合併'&&c.origins.some(q=>same(s,q,o)))
  const c=forceSeparate?undefined:related.findLast(c=>c.subjects.includes(o.subject)&&c.stage!=='司法'&&
    !['申辯','審理','批准','執行'].includes(c.stage))
  if(!c){
    const fresh=create(s,o)
    for(const r of related)connect(fresh,r)
    if(o.via&&w.files[o.via])connect(fresh,w.files[o.via])
    return fresh
  }
  const newMatter=c.stage==='結案'||c.stage==='暫存'
  c.origins.push(structuredClone(o))
  indexOrigin(s,c,o)
  admitOrigin(s,c,o)
  journal(s,c,'補入線索',o.cause+' · '+o.issue,undefined,o.fact)
  if(o.cause==='自報')notice(s,c,o.subject,'自報收據','主動說明已併入原卷核實。')
  if(newMatter)reopen(s,c,o.fact)
  else c.next=Math.min(c.next,s.w.t+1)
  return c
}
export function reopen(s:Society,c:FileCase,source:string){
  if(!['結案','暫存'].includes(c.stage)||!s.book.facts[source]||!c.origins.some(o=>o.fact===source||o.extra?.includes(source)))throw denied()
  if(c.result)(c.archived??=[]).push({at:c.closed??s.w.t,findings:c.result})
  delete c.result;delete c.closed;delete c.served;delete c.filed;delete c.more
  c.stage='受理';c.reopening=true;c.channel=0;c.next=s.w.t+1
  s.cases.stats.reopened++
  add(s.cases.active,c.id)
  referral(s,c,'新材料送達，重核現管轄。')
  journal(s,c,'重查','保留舊卷與既有認定，另核新材料。',undefined,source)
}
const preDecision=(c:FileCase)=>['受理','初核','立案','調查','暫存'].includes(c.stage)
function copyEvidence(s:Society,from:FileCase,to:FileCase,filter:(piece:Exhibit)=>boolean){
  carryExclusions(s,from,to)
  const original=s.book.files[from.id],target=s.book.files[to.id]
  // 新承辦人不繼承職務授權，但曾調查同案的紀錄須隨卷，以免透過分案重新取得審理權。
  for(const g of original.grants){
    if(target.grants.some(p=>p.office.holder===g.office.holder&&p.role===g.role))continue
    target.grants.push({...g,file:to.id,until:Math.min(g.until,s.w.t)})
  }
  for(const e of Object.values(original.pieces)){
    if(!filter(e)||target.pieces[e.id])continue
    if(e.via&&!target.pieces[e.via])continue
    receive(s,to.id,e)
  }
}
export function mergeFiles(s:Society,a:FileCase,b:FileCase){
  if(a.id===b.id||!preDecision(a)||!preDecision(b)||a.primary!==b.primary||
    !a.origins.some(o=>b.origins.some(q=>same(s,o,q))))throw denied()
  closeTeam(s,a);closeTeam(s,b)
  copyEvidence(s,b,a,()=>true)
  for(const o of b.origins){
    if(!a.origins.some(q=>key(q)===key(o)))a.origins.push(structuredClone(o))
    indexOrigin(s,a,o)
  }
  // 合併改變可閱範圍。舊委派失效，不繼承原承辦人或被調查人的閱卷權限。
  for(const doc of [s.book.files[b.id],s.book.files[a.id]])for(const g of doc.grants)g.until=Math.min(g.until,s.w.t)
  connect(a,b)
  b.stage='合併';b.into=a.id;b.closed=s.w.t
  a.stage='初核';a.next=s.w.t+1;a.channel=0
  add(s.cases.active,a.id)
  journal(s,b,'移併','原卷封存，後續由關聯卷核實。')
  journal(s,a,'併案','併入關聯原卷，逐人核定身分與責任。')
  referral(s,a,'多人涉及同一事項，重新核對管轄。')
}
export function separateFile(s:Society,c:FileCase,id:number){
  const selected=c.origins.filter(o=>o.subject===id)
  if(!preDecision(c)||c.subjects.length<2||!selected.length)throw denied()
  closeTeam(s,c)
  const child=create(s,selected[0])
  for(const o of selected.slice(1)){
    child.origins.push(structuredClone(o))
    indexOrigin(s,child,o)
    admitOrigin(s,child,o)
  }
  const refs=new Set(selected.flatMap(o=>[o.fact,...(o.extra??[])]))
  const concerns=(entry:Exhibit)=>entry.evidence?.subject===id||entry.evidence?.subject===undefined&&refs.has(entry.fact)
  copyEvidence(s,c,child,concerns)
  c.subjects=c.subjects.filter(n=>n!==id)
  c.origins=c.origins.filter(o=>o.subject!==id)
  s.cases.byPerson[id]=s.cases.byPerson[id].filter(k=>k!==c.id)
  const doc=s.book.files[c.id]
  for(const grant of doc.grants)grant.until=Math.min(grant.until,s.w.t)
  // 個人專屬的材料移交新卷。已在原卷取得的共用來源保留，不能連帶揭露另一人的申述。
  for(const e of Object.values(doc.pieces)){
    if(e.evidence?.subject!==id||!s.book.files[child.id].pieces[e.id])continue
    delete doc.pieces[e.id]
    for(const visible of Object.values(doc.disclosed))if(visible)delete visible[e.id]
  }
  for(const o of selected){
    if(!c.origins.some(v=>v.fact===o.fact))s.cases.byFact[o.fact]=s.cases.byFact[o.fact].filter(k=>k!==c.id)
    if(o.deal&&!c.origins.some(v=>v.deal===o.deal))s.cases.byDeal[o.deal]=s.cases.byDeal[o.deal].filter(k=>k!==c.id)
    if(o.work!==undefined&&!c.origins.some(v=>v.work===o.work))s.cases.byWork[o.work]=s.cases.byWork[o.work].filter(k=>k!==c.id)
  }
  c.channel=0
  connect(c,child)
  journal(s,child,'分案','按本人及原案分卷核實。')
  journal(s,c,'分案','另案查核其他當事人的情況。')
  referral(s,c,'分案後重核管轄。')
  return child
}

// 送達的是可向該人揭露的摘要。案件進度與名冊本身不傳給前端。
export function notice(s:Society,c:FileCase,person:number,kind:string,text:string,day=firstDay(s.w.t),alert=true){
  const actor=officer(person),issuer=unit(c.primary),at=s.w.t,id=c.id+'/notice/'+c.entries.length
  if(!c.subjects.includes(person)||!s.w.people[person]||s.w.people[person].death)return
  record(s,{id,at,day,kind,text,actors:[issuer,actor],links:[ref(c)]},[issuer])
  inform(s,id,actor,'通知',text,issuer)
  add(s.cases.notified[person]??=[],c.id)
  journal(s,c,kind,text,undefined,id,day)
  if(playing(s)&&s.w.player===person&&alert)note(s,kind,c.primary+' · '+text)
}
export function discloseTo(s:Society,c:FileCase,id:number){
  if(!c.subjects.includes(id))throw denied()
  const sources=new Set(c.origins.filter(o=>o.subject===id).flatMap(o=>[o.fact,...(o.extra??[])]))
  for(const e of Object.values(s.book.files[c.id].pieces)){
    if(e.kind==='轉述'||e.kind==='證言'||e.evidence?.channel==='受理')continue
    if(e.evidence?.subject!==undefined&&e.evidence.subject!==id)continue
    if(e.evidence?.subject===id||sources.has(e.fact)||known(s,officer(id),e.fact).some(k=>k.how!=='傳聞'))
      disclose(s,c.id,e.id,officer(id))
  }
}
// 受託、干預及主管施壓另立原件。意見可以拖延或促成上級接手，不能更改既存證據和已核實的責任。
export function interfere(s:Society,c:FileCase,by:number,kind:'拖延'|'打擊對手'|'包庇'|'選擇性處理',filed=false){
  const p=s.w.people[by],t=s.w.t
  if(!p||p.seat===null||!mayServe(p,t)||terminal(c)||['司法','執行'].includes(c.stage))throw denied()
  const source=c.id+'/pressure/'+c.entries.length,actors=[officer(by),unit(c.primary)],place=s.w.seats[p.seat].place
  const reported=filed||kind==='包庇'||kind==='選擇性處理'
  const text=p.name+'對正在核辦的事項提出不當要求，意圖'+kind+'。'
  record(s,{id:source,kind:reported?'干預案件':'私下施壓',at:t,text,actors,links:[ref(c)],subject:by,place:regionKey(place),
    office:tenure(s.w,p),issue:'干預案件',conduct:{role:'施壓'}},actors)
  c.pressure=source
  journal(s,c,'施壓',text,by,source)
  if(reported||c.origins.some(o=>o.mandatory)||kind==='打擊對手'){
    c.escalated=true
    referral(s,c,'經辦人記錄不當干預，提請上級核辦。')
    c.next=Math.min(c.next,t+1)
  }else{
    c.next=Math.max(c.next,t+2)
    journal(s,c,'緩辦','有關人員藉故拖延，案卷保留待上級覆查。')
  }
  return source
}
function politics(s:Society,c:FileCase){
  if(c.pressure||c.reopening||c.origins.some(o=>o.issue==='干預案件'))return
  const t=s.w.t,subject=c.subjects[0]
  for(const key of s.blocs.byOfficer[subject]??[]){
    const group=s.blocs.groups[key]
    if(!group)continue
    for(const id of Object.keys(group.members).map(Number)){
      const p=s.w.people[id]
      if(id===s.w.player||id===subject||p.seat===null||!mayServe(p,t)||p.grade<s.w.people[subject].grade)continue
      if(roll(s.w.seed,id,c.at,981,100)<Math.max(2,55-p.integrity/2)){
        interfere(s,c,id,group.favored===subject?'拖延':'打擊對手')
        return
      }
    }
  }
}
export function closeInquiry(s:Society,c:FileCase,reason:string){
  closeTeam(s,c)
  c.closed=s.w.t
  c.stage='結案'
  c.reopening=false
  journal(s,c,'結案',reason)
  for(const g of s.book.files[c.id].grants)g.until=Math.min(g.until,s.w.t)
  for(const id of c.subjects)if(s.cases.notified[id]?.includes(c.id))notice(s,c,id,'核查結果',reason)
}
function currentAgency(s:Society,c:FileCase){
  referral(s,c,'重核現職、原任期和本期機關權限。')
  if(agency(c).power!=='受理轉送')return true
  if(!c.escalated){
    c.escalated=true
    referral(s,c,'受理機關無權自行調查，移請上級指定。')
  }
  if(agency(c).power!=='受理轉送')return true
  if(c.entries.at(-1)?.kind!=='待核權限')journal(s,c,'待核權限','管轄或交接日期尚待確認。原件列入待覆，不逕用後來制度。')
  if(c.subjects.every(id=>s.w.people[id]?.death)){
    c.stage='暫存'
    closeTeam(s,c)
    journal(s,c,'暫存','身後續查欠缺當期權限依據，保留原案至另有移交或新材料。')
    return false
  }
  c.next=s.w.t+2
  return false
}
const channels:Channel[]=['查帳','談話','職權','現場','反證']
function traceSignatures(s:Society,c:FileCase){
  const documents=Object.values(s.book.files[c.id].pieces).filter(x=>x.kind==='原件'&&x.evidence?.validOffice)
  for(const signed of documents){
    const f=s.book.facts[signed.fact]
    if(f.kind!=='簽辦'||!f.deal||f.subject===undefined||!f.links)continue
    const upstream=documents.find(p=>f.links!.includes(p.fact)&&s.book.facts[p.fact].kind==='關說')
    if(!upstream)continue
    const from=s.book.facts[upstream.fact]
    if(from.subject===undefined||from.subject===f.subject||from.deal!==f.deal)continue
    const origin=c.origins.find(o=>o.deal===f.deal)
    if(!origin)continue
    for(const subject of [f.subject,from.subject]){
      if(c.subjects.includes(subject))continue
      const id=f.id+'/linked/'+subject
      if(s.book.facts[id])continue
      const issuer=unit(c.primary),issue=subject===f.subject?'失職':'利益交換'
      const actors=[issuer],links=[f.id,from.id]
      record(s,{id,at:s.w.t,kind:'關聯案件',text:'已取得關說和簽辦兩份原件，分別核對本人行為。',actors,subject,
        issue,links,deal:f.deal,work:f.work,place:f.place},actors)
      journal(s,c,'移送線索','關說及簽辦原件另送有權機關，逐人核實。',undefined,id)
      const other=lodge(s,{at:s.w.t,subject,cause:'關聯案件',place:origin.place,issue,fact:id,extra:links,deal:f.deal,
        work:f.work,mandatory:true,via:c.id})
      connect(c,other)
    }
  }
}
export function seek(s:Society,c:FileCase,channel:Channel,investigator?:number){
  if(terminal(c)||agency(c).power==='受理轉送'||investigator!==undefined&&duty(s,c.id,investigator)!=='調查')throw denied()
  const a=agency(c),j=scope(s,c)
  // 自動流程只核閱已有憑據、回覆和現場紀錄。限制人身、凍結財產等均不由選擇查帳推定。
  const check=measureDecision(j,a.kind,'核閱',{phase:c.filed===undefined?'初核':'立案',role:'承辦',authorized:true})
  if(!check.allowed){
    if(investigator!==undefined)throw denied()
    journal(s,c,'退核',check.reasons.join(' '))
    return 0
  }
  const n=investigate(s,c,channel,investigator)
  if(n&&channel==='職權')traceSignatures(s,c)
  journal(s,c,'核實',channel+' · '+a.name+'核閱'+(n?'取得 '+n+' 件材料。':'沒有新增可核實的材料。'),investigator)
  return n
}
function preliminary(s:Society,c:FileCase){
  s.cases.stats.preliminary++
  c.stage='初核'
  const o=c.origins[0]
  const channel:Channel=o.issue==='失職'?'現場':o.issue==='干預案件'?'職權':'查帳'
  seek(s,c,channel)
  seek(s,c,'反證')
  if(o.deal){seek(s,c,'談話');seek(s,c,'職權')}
  const clear=findings(s,c),j=scope(s,c)
  const facts=clear.some(r=>r.facts.length>0)
  const grounds=clear.some(r=>!['未證實','澄清'].includes(r.liability)||
    r.liability==='未證實'&&r.facts.some(f=>['主動索求','職權干預','關說','達成約定'].includes(s.book.facts[f].kind)))
  const q={checkable:!!c.origins.length,facts,liability:grounds,major:c.escalated,approved:false,
    criminal:clear.some(r=>r.liability==='利益交換'&&r.proceeds>0)}
  let decision=filingDecision(j,agency(c).kind,q)
  if(decision.next==='報批'){
    journal(s,c,'立案報批',decision.approval.join(' ')||'提交主管機關集體核定。')
    decision=filingDecision(j,agency(c).kind,{...q,approved:true,approvalsComplete:true})
  }
  if(!decision.allowed){
    if(decision.next==='受理轉送'){
      c.stage='暫存'
      journal(s,c,'退回補件',decision.reasons.join(' ')+' 原件和送案經過已保留。')
      return
    }
    if(decision.next==='補核'&&c.channel===0){
      c.channel=1
      seek(s,c,'現場')
      return
    }
    c.result=clear
    return closeInquiry(s,c,clear.length&&clear.every(r=>r.liability==='澄清')?'來源已核明，不予立案。':
      '核查未取得支持個人責任的材料，暫予了結。')
  }
  c.channel=0
  c.stage='立案';c.filed=s.w.t
  s.cases.stats.opened++
  journal(s,c,'立案','初核材料顯示仍有事項需要調查。立案本身不作違紀認定。')
  for(const id of c.subjects){
    notice(s,c,id,'立案通知','收到立案通知，將核實'+c.origins.filter(o=>o.subject===id).map(o=>o.issue).join('、')+'。請保留本人相關材料。')
  }
  politics(s,c)
}
function verification(s:Society,c:FileCase){
  if(c.recheck!==undefined){
    const before=c.recheck
    delete c.recheck
    if(Object.keys(s.book.files[c.id].pieces).length===before){
      c.stage='審理'
      journal(s,c,'補查回覆','調查線復核原件，沒有取得新的核實材料。')
      return
    }
  }
  c.stage='核對';c.served=s.w.t
  if(c.trial&&!c.reopening)trialReport(s,c,c.trial)
  else if(c.origins.some(o=>o.issue==='失職'))reviewImpact(s,c,findings(s,c))
  for(const id of c.subjects){
    discloseTo(s,c,id)
    notice(s,c,id,'核對通知','調查材料已送達。可核對本人原件，也可申請補查。')
    if(!playing(s)||s.w.player!==id||me(s).death)continue
    const body=c.primary+'送來核對材料。到「紀律」查閱本人卷宗，可另送已知材料。'
    enqueue(s,'紀律','核對調查材料',body,[
      {id:'inquiry-ok-'+c.id,title:'簽收並查閱',detail:'簽收僅確認收到，仍可提交材料。'},
      {id:'inquiry-more-'+c.id,title:'申請補充調查',detail:'請調查人員核對其他來源和可能有利的反證。'}
    ],[{label:'收件時間',value:dayLabel(firstDay(s.w.t))},{label:'承辦機關',value:c.primary}])
  }
}
function proceed(s:Society,c:FileCase){
  if(terminal(c)||c.next>s.w.t)return
  if(c.hold!==undefined&&c.hold>s.w.t)return
  const t=s.w.t
  c.next=t+1
  if(c.stage==='暫存')return
  if(c.stage==='司法'||c.stage==='執行')return justiceStep(s,c)
  if(c.stage==='受理'){
    if(!c.reopening&&!c.origins.some(o=>o.mandatory)&&!c.origins.some(o=>follow(s,o))){
      c.stage='暫存'
      journal(s,c,'暫存','現有線索零散，等待新材料。')
      return
    }
    if(!currentAgency(s,c))return
    c.stage='初核'
    journal(s,c,'初核','開始核對原始來源與管轄。')
    return
  }
  if(!currentAgency(s,c))return
  if(c.team&&processDesk(s,c))return
  if(c.stage==='初核')return preliminary(s,c)
  if(c.stage==='立案'||c.stage==='調查'){
    c.stage='調查'
    for(let i=0;i<2&&c.channel<channels.length;i++)seek(s,c,channels[c.channel++])
    if(c.channel===channels.length)verification(s,c)
    return
  }
  if(c.stage==='核對'){
    if(c.more===t){
      seek(s,c,'反證')
      for(const id of c.subjects)discloseTo(s,c,id)
      return
    }
    seek(s,c,'反證')
    openHearing(s,c)
    return
  }
  justiceStep(s,c)
}
export function casesTick(s:Society){
  releaseDue(s)
  const w=s.cases
  const leads=discover(s)
  s.book.signals=[]
  for(const origin of leads)lodge(s,origin)
  const active=w.active.slice()
  for(const id of active)proceed(s,w.files[id])
  if(s.inspectionCareer&&w.active.length){teamTick(s);supervisionTick(s)}
  w.active=w.active.filter(id=>!terminal(w.files[id])&&w.files[id].stage!=='暫存')
}

export const caseSchema=z.strictObject({
  type:z.literal('case'),mode:z.enum(['自行說明','送件','補查']),id:z.string().min(1).max(120),source:z.string().min(1).max(200).optional()
})
export type CaseAction=z.infer<typeof caseSchema>
function submitted(c:FileCase,person:number){
  return c.entries.some(e=>e.kind==='補查申請'&&e.actor===person&&e.at>=(c.served??c.at))
}
function ownReceipts(g:Game){
  const subject=me(g).id,who=officer(subject)
  const eligible=['第三方代付','利益款項','收受財物','銀行借款','親屬贈與','醫療支出','政治引薦']
  return Object.entries(g.book.heard[who]??{}).flatMap(([id,list])=>{
    const f=g.book.facts[id],k=list.find(r=>r.at<=g.w.t&&r.how!=='傳聞')
    if(!k||!eligible.includes(f.kind)||f.subject!==undefined&&f.subject!==subject||g.book.facts['explain-'+subject+'-'+id])return []
    return [{id,label:k.text,when:date(k.at)}]
  }).reverse()
}
const receiving=(g:Game,c:FileCase,id:number)=>c.stage==='核對'||c.stage==='申辯'&&!!
  c.current?.some(k=>g.cases.hearings[k].person===id&&g.cases.hearings[k].answered===undefined)
export function caseAction(g:Game,a:CaseAction){
  const p=me(g),c=g.cases.files[a.id]
  if(a.mode==='自行說明'){
    const f=g.book.facts[a.id],who=officer(p.id)
    if(!f||p.death||!ownReceipts(g).some(r=>r.id===a.id))throw denied()
    const actors=[who,unit('受理機關')],text='主動說明本人已知的'+f.kind+'，提交憑據核對。'
    record(g,{id:'explain-'+p.id+'-'+a.id,at:g.w.t,kind:'自報',subject:p.id,deal:f.deal,work:f.work,
      place:f.place,actors,links:[a.id],text,issue:f.deal?'利益交換':'來源核對'},actors)
    note(g,'自報',text)
    return
  }
  if(!c||p.death||!g.cases.notified[p.id]?.includes(c.id)||!c.subjects.includes(p.id)||
    !receiving(g,c,p.id))throw denied()
  if(a.mode==='送件'){
    if(!a.source||!evidenceOptions(g,c,p.id).some(o=>o.id===a.source))throw denied()
    submitProof(g,c,p.id,a.source)
    if(c.stage==='申辯')investigate(g,c,'反證')
    journal(g,c,'本人送件','已提交本人掌握的材料。',p.id,a.source)
    note(g,'卷宗','已收件。調查人員另行查證，送件不代表意見已獲採納。')
  }else{
    if(c.stage!=='核對'||submitted(c,p.id))throw denied()
    c.more=g.w.t+1
    c.next=g.w.t+1
    journal(g,c,'補查申請','請另查有利證據。',p.id)
    note(g,'卷宗','已申請補充核實。')
  }
}
export function caseResolve(g:Game,id:string){
  const more=id.startsWith('inquiry-more-')
  const file=id.slice(more?13:11)
  const c=g.cases.files[file]
  if(!c||!g.cases.notified[me(g).id]?.includes(file))throw denied()
  if(more)caseAction(g,{type:'case',mode:'補查',id:file})
  else note(g,'卷宗','已簽收。到「紀律」可查閱獲准提供的部分並提交材料。')
}
function personalFile(g:Game,c:FileCase,id:number){
  const who=officer(id),file=g.book.files[c.id]
  const log=c.entries.flatMap(e=>{
    if(e.actor===id&&['補查申請','本人送件'].includes(e.kind))
      return [{date:dayLabel(e.day),kind:e.kind,text:e.text}]
    if(!e.source)return []
    return known(g,who,e.source).filter(k=>k.how==='通知').map(k=>({date:dayLabel(e.day),kind:e.kind,text:k.text}))
  })
  const current=log.at(-1)
  const eligible=!g.ended&&!me(g).death&&c.subjects.includes(id)&&receiving(g,c,id)
  const documents=file.disclosed[who]?readFile(g,c.id,id).filter(piece=>file.disclosed[who]?.[piece.id]!==undefined).map((piece,i)=>({
    id:'閱件-'+(i+1),date:date(file.disclosed[who]![piece.id]),kind:piece.kind,text:piece.text
  })):[]
  const served=c.entries.findLast(e=>e.source&&known(g,who,e.source).some(k=>k.how==='通知'))
  const agency=served?.source?known(g,who,served.source).find(k=>k.how==='通知')?.by?.slice(5):undefined
  return {
    id:c.id,when:log[0]?.date??'',name:agency??'原受理機關',status:current?.kind??'已收件',
    log:log.toReversed(),documents,options:eligible?evidenceOptions(g,c,id):[],more:eligible&&c.stage==='核對'&&!submitted(c,id)
  }
}
export function casesView(g:Game){
  const subject=me(g).id,t=g.w.t,who=officer(subject),route=jurisdiction(g,subject)
  const received=g.cases.notified[subject]??[]
  const files=received.toReversed().map(id=>personalFile(g,g.cases.files[id],subject))
  const routine=g.start.difficulty==='寬鬆',detailed=g.start.difficulty!=='寫實'
  const warnings=g.deals.rows.flatMap(d=>{
    if(!detailed||d.actor!==subject||d.recused||d.finished!==undefined||!d.proposed||
      !known(g,who,d.proposed).some(k=>k.how!=='傳聞'))return []
    const paid=d.paid&&known(g,who,d.paid).some(k=>k.how!=='傳聞')
    const text=paid?'有已知受益，請核對職務衝突。':'已接到請託，先核對自身分工。'
    return [{date:ym(d.at),kind:d.target.kind,text:d.target.label+'。'+text+
      (routine?'可在往來簿選擇申報、迴避或另行退還。拒絕接洽不會自動退款。':'')}]
  })
  return {files,warnings,when:date(t),place:placeName(route.place,t),agency:route.primary.name,
    channels:route.channels.map(c=>({label:c.name,value:c.power})),notes:route.notes,
    receipts:ownReceipts(g),system:route.regime,measures:route.regime.measures[route.primary.kind]??[],
    rules:route.primary.basis.map(k=>regimeSource(k).title),help:routine?'材料按本人可知範圍整理。注意取得日期與原件差異。':
      detailed?'可對照已送達材料與本人原件。':'請逐件核對送達的材料與時間。'}
}
