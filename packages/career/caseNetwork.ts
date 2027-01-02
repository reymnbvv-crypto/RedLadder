import {acquire,supplied} from './acquisition.ts'
import {agency,denied,journal,lodge,type FileCase,type Origin} from './cases.ts'
import {findings,type Finding} from './evidence.ts'
import {officer,readFile,record,tenure,unit,type Actor,type Exhibit,type Fact} from './events.ts'
import {originConflict} from './interests.ts'
import type {Game} from './life.ts'
import {placeName,regions} from './officials/regions.ts'
import {reviewPermission} from './oversight.ts'
import {me,type Society} from './society.ts'
import {teamDuty} from './taskforce.ts'
import {date,firstDay} from './time.ts'
import {story} from './works.ts'

type Stage='未知'|'涉及線索'|'待核'|'核實'
type Point={label:string;role:string;when?:string}
type Material={status:Stage;label:string;when:string;text:string;points:Point[];channels:string[];copies:number;excluded:boolean}
type Access={file:string;c:FileCase}
type Sheet={file:string;title:string;agency:string;common:string[];matters:{
  title:string;subjects:string[];status:Stage;result:string[];items:Material[];checks:{label:string;status:Stage}[]
}[]}

export function visibleFindings(s:Society,c:FileCase,visible:Set<string>){
  // 有一件未授權的採證或更正，就不以該組的最終判斷暗示隱藏材料。
  const hidden=new Set(Object.values(s.book.files[c.id].pieces).flatMap(p=>
    p.at<=s.w.t&&p.evidence&&!visible.has(p.id)?[p.evidence.group]:[]))
  return findings(s,c).filter(r=>!hidden.has(r.group)&&[...r.pieces,...r.excluded,...r.disputed].every(key=>visible.has(key)))
}

// 只有實際入卷的原件才能展開簽名、地點和收付款人。證言與轉述只帶本身的文字。
// 同名、同機關、同批移交封面或人情交往均不構成跨卷索引。
function roots(s:Society,c:FileCase,id:number){
  if(!teamDuty(s,c,id))throw denied()
  const visible=new Set(readFile(s,c.id,id).map(p=>p.id))
  const pieces=Object.values(s.book.files[c.id].pieces).filter(p=>p.evidence&&visible.has(p.id))
  const rows=visibleFindings(s,c,visible)
  const confirmed=new Set(rows.flatMap(r=>r.pieces)),excluded=new Set(rows.flatMap(r=>r.excluded))
  const original=(p:Exhibit)=>{
    const f=s.book.facts[p.fact]
    return confirmed.has(p.id)&&!excluded.has(p.id)&&(p.kind==='原件'||p.kind==='核實')&&p.text===f.kind+' · '+f.text
  }
  return {pieces,rows,original,excluded}
}
function actorName(g:Game,key:Actor){
  if(key.startsWith('firm:'))return g.finance.traders.find(f=>f.id===key)?.name??
    g.enterprise.firms.find(f=>f.id===key)?.name??'往來企業'
  if(key.startsWith('unit:firm:'))return key.endsWith('-經理')?'企業經理':'企業經手人'
  if(key.startsWith('unit:'))return /^unit:[\p{Script=Han}]+$/u.test(key)?key.slice(5):'經手單位'
  if(key.startsWith('kin:'))return '親屬（'+key.split(':').slice(2).join(':')+'）'
  if(key.startsWith('house:'))return '家庭帳'
  return g.w.people[Number(key.slice(8))]?.name??'經手人'
}
function points(g:Game,f:Fact){
  const list:Point[]=[],seen=new Set<Actor>()
  const add=(key:Actor|undefined,role:string,when?:string)=>{
    if(!key||!f.actors.includes(key))return
    seen.add(key)
    list.push({label:actorName(g,key),role,...(when?{when}:{})})
  }
  const office=f.office,pay=f.payment
  const place=regions.find(r=>r.key===(f.place??office?.region))
  if(place)list.push({label:placeName(place.id,f.at),role:'發生地'})
  const work=f.work!==undefined?g.works[f.work]:undefined
  if(work&&work.from<=f.at)list.push({label:story(work).name,role:'工程',when:date(work.from)+'起'})
  // 同一人可能既有任職資料又是收款人。任職記錄本身不能證明親簽。
  if(office)add(office.holder,f.kind==='簽辦'?'簽辦':'當時任職',date(office.from)+'起任')
  if(pay){
    add(pay.from,'支付')
    add(pay.to,pay.to===pay.benefit?'收取及受益':'收取')
    if(pay.benefit!==pay.to)add(pay.benefit,'受益')
  }
  for(const actor of f.actors)if(!seen.has(actor))add(actor,actor.startsWith('firm:')?'企業':'列名')
  return list
}
function material(g:Game,list:Exhibit[],proof:ReturnType<typeof roots>):Material{
  const doc=list.find(proof.original)
  const first=doc??list.find(p=>p.kind!=='轉述')??list[0],f=g.book.facts[first.fact]
  const excluded=list.some(p=>proof.excluded.has(p.id))
  const channels=[...new Set(list.map(p=>p.evidence!.channel))]
  return {label:doc?f.kind:first.kind,when:doc?date(f.at):date(first.at),text:first.text,excluded,
    status:doc?'核實':channels.some(ch=>ch!=='受理')?'待核':'涉及線索',copies:list.length,channels,
    points:doc?points(g,f):[]}
}
const axes=['款項','知情','職權','後果','反證'] as const
function checks(g:Game,list:Exhibit[],rows:Finding[],original:(p:Exhibit)=>boolean){
  return axes.map(label=>{
    const relevant=list.filter(p=>{
      switch(label){
        case '款項':return p.evidence!.channel==='查帳'||original(p)&&!!g.book.facts[p.fact].payment
        case '知情':return !!p.evidence!.claim||original(p)&&['知情','核對代付','默許保留'].includes(g.book.facts[p.fact].kind)
        case '職權':return p.evidence!.channel==='職權'
        case '後果':return p.evidence!.channel==='現場'
        case '反證':return p.evidence!.channel==='反證'||p.kind==='反證'
      }
    })
    const verified=label==='知情'?rows.some(r=>r.knownAt!==undefined):relevant.some(original)
    const status:Stage=verified?'核實':relevant.length?'待核':'未知'
    return {label,status}
  })
}
function sheet(g:Game,{c,file}:Access){
  const proof=roots(g,c,me(g).id),keys=new Map<string,string>()
  const sheet:Sheet={file,title:c.subjects.map(id=>g.w.people[id].name).join('、')+' · '+c.origins[0].issue,
    agency:c.primary,common:[],matters:[]}
  const groups=new Map<string,Exhibit[]>()
  for(const p of proof.pieces){
    const key=p.evidence!.group
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(p)
    if(!proof.original(p))continue
    const f=g.book.facts[p.fact]
    keys.set('f/'+f.id,'同一原件')
    if(f.work!==undefined)keys.set('w/'+f.work,'同一工程')
    if(f.deal)keys.set('d/'+f.deal,'同一筆往來')
    if(f.payment?.from.startsWith('firm:'))keys.set('p/'+f.payment.from,'同一付款企業')
  }
  for(const [key,group] of groups){
    const entries=group.filter(p=>p.evidence?.channel==='受理'&&p.evidence.subject!==undefined&&
      c.subjects.includes(p.evidence.subject)&&c.origins.some(o=>o.subject===p.evidence!.subject&&o.fact===p.fact))
    if(!entries.length)continue
    const subjects=[...new Set(entries.map(e=>e.evidence!.subject!))]
    const rows=proof.rows.filter(r=>r.group===key&&subjects.includes(r.subject))
    const bySource=new Map<string,Exhibit[]>()
    for(const p of group){
      if(!bySource.has(p.source))bySource.set(p.source,[])
      bySource.get(p.source)!.push(p)
    }
    const items=Array.from(bySource.values(),group=>material(g,group,proof))
    const verified=items.filter(i=>i.status==='核實').length
    sheet.matters.push({title:entries[0].text,subjects:subjects.map(id=>g.w.people[id].name),
      status:verified>=2?'核實':items.every(i=>i.status==='涉及線索')?'涉及線索':'待核',items,
      checks:checks(g,group,rows,proof.original),result:rows.map(r=>g.w.people[r.subject].name+' · '+r.liability+'。'+r.reasons.join(' '))})
  }
  return {sheet,keys}
}

// 在請求當下重查每一卷，回傳本卷及本人同時有權調閱、具體原件相交的卷宗。
// 不快取人物、交易、物證編號，也不沿著 related 偷看未獲委派的卷。
export function evidenceNetwork(g:Game,current:Access,others:Access[]){
  const base=sheet(g,current),sheets=[base.sheet]
  for(const q of others){
    if(q.c.id===current.c.id)continue
    const other=sheet(g,q)
    other.sheet.common=[...new Set(Array.from(other.keys).flatMap(([key,label])=>base.keys.has(key)?[label]:[]))]
    if(other.sheet.common.length)sheets.push(other.sheet)
  }
  return sheets
}

// 同一筆款項雖有數份證言，仍只算一個來源。函查還須有同一往來的約定或職權原件。
// 能否發函只看申請者已獲授權的材料，不暗示別處是否已有卷宗。
function auditEvidence(s:Society,c:FileCase,id:number){
  if(teamDuty(s,c,id)!=='調查'||!['初核','立案','調查'].includes(c.stage))throw denied()
  // 直屬上級的限卷協查只授核閱。縱已有兩份原件，對外函調仍由原承辦人員處理。
  if(c.team?.members.some(m=>m.person===id&&m.assistance&&m.from<=s.w.t&&m.until>s.w.t))return
  if(!Object.values(s.book.files[c.id].pieces).some(p=>p.kind==='原件'&&p.evidence?.channel==='查帳'))return
  const proof=roots(s,c,id),docs=proof.pieces.filter(proof.original)
  const pivots=docs.flatMap(p=>{
    const f=s.book.facts[p.fact],firm=f.payment?.from
    if(!firm?.startsWith('firm:')||!f.deal||!['第三方代付','利益款項','收受財物'].includes(f.kind))return []
    const support=docs.find(x=>{
      const fact=s.book.facts[x.fact]
      return x.source!==p.source&&x.evidence!.group===p.evidence!.group&&fact.deal===f.deal&&
        fact.actors.includes(firm)&&['達成約定','職權干預','關說'].includes(fact.kind)&&
        fact.subject!==undefined&&c.subjects.includes(fact.subject)
    })
    return support?[{firm,source:f,corroboration:support.fact}]:[]
  })
  return {docs,pivots}
}
export function auditPivots(s:Society,c:FileCase,id:number){
  return auditEvidence(s,c,id)?.pivots??[]
}

// 依已核實的付款企業調取其他具名給付。每筆必須另有對應的約定，不按企業名冊或集團名單立案。
// 收件機關只取這筆款項及同筆往來，回函不開放異地卷。原有案件須有尚未收取的新原件才可重啟。
export function auditTransfers(s:Society,c:FileCase,id:number){
  const evidence=auditEvidence(s,c,id)
  const seat=c.team?.members.findLast(m=>m.person===id&&m.from<=s.w.t&&m.until>s.w.t),office=tenure(s.w,s.w.people[id])
  if(!evidence?.pivots.length||!seat||seat.assistance||!office||!reviewPermission(s,c,id).allowed)throw denied()
  const byFirm=new Map(evidence.pivots.map(p=>[p.firm,p]))
  let count=0,cross=0
  for(const d of s.deals.rows){
    const pivot=byFirm.get(d.partner)
    if(!pivot||!d.paid||!d.agreed||d.at>s.w.t||c.origins.some(o=>o.deal===d.id))continue
    const pay=s.book.facts[d.paid],agreement=s.book.facts[d.agreed]
    if(!pay||!agreement||pay.at<d.at||agreement.at<d.at||pay.at>s.w.t||agreement.at>s.w.t||
      pay.payment?.from!==d.partner||(pay.payment.benefit??pay.payment.to)!==d.benefit||
      !['第三方代付','利益款項','收受財物'].includes(pay.kind)||pay.payment.cents<=0||
      pay.deal!==d.id||pay.subject!==d.actor||!d.links.includes(pay.id)||!d.links.includes(agreement.id)||
      agreement.deal!==d.id||agreement.kind!=='達成約定'||agreement.subject!==d.actor||
      !agreement.actors.includes(d.partner)||!agreement.actors.includes(officer(d.actor)))continue
    const refs=[pay.id,agreement.id]
    const existing=(s.cases.byDeal[d.id]??[]).map(key=>s.cases.files[key]).filter(o=>o.stage!=='合併'&&
      o.origins.some(v=>v.subject===d.actor&&v.deal===d.id))
    if(existing.some(old=>!['結案','暫存','受理','初核','調查','立案'].includes(old.stage)))continue
    const fresh=refs.find(key=>!existing.some(old=>supplied(s,old.origins,
      Object.values(s.book.files[old.id].pieces),s.book.facts[key])))
    if(!fresh)continue
    const source='check/'+pay.id+'/'+fresh
    if(s.book.facts[source])continue
    const transfer:Origin={at:s.w.t,place:d.target.place,fact:fresh,extra:refs.filter(k=>k!==fresh),subject:d.actor,
      cause:'關聯案件',deal:d.id,work:d.target.work,issue:'利益交換',mandatory:true,via:c.id}
    if(originConflict(s,id,transfer))continue
    // 此時只握有本卷可見的往來。實際取得兩份異地原件以前，不把預備移送的附件當作已知材料。
    const origins=c.origins.filter(o=>o.deal===pivot.source.deal)
    const docs=evidence.docs.filter(p=>s.book.facts[p.fact].deal===pivot.source.deal)
    if(!acquire(s,c,origins,docs,pay,d)||!acquire(s,c,origins,docs,agreement,d))continue
    const at=s.w.t,actors=[unit(c.primary),unit('收付核對機關')]
    const links=[pivot.source.id,pivot.corroboration,...refs,seat.source],day=Math.max(firstDay(at),...links.map(k=>s.book.facts[k].day??0))
    record(s,{id:source,kind:'協查回函',text:'核對付款人及另一筆具名約定，另送有權機關。',actors,at,day,links,office},actors)
    // 若先前僅有同筆普通線索，按本次回函及其實際到件日登記正本。
    if(existing.some(old=>old.origins.some(o=>o.fact===fresh))){
      transfer.fact=source
      transfer.extra=refs
    }
    const other=lodge(s,transfer)
    if(other===c){
      journal(s,c,'協查回函','核對同一工程的另一筆約定及給付，按同一當事人補入本卷。',id,source,day)
      count++
      continue
    }
    if(!c.related.includes(other.id))c.related.push(other.id)
    if(!other.related.includes(c.id))other.related.push(c.id)
    const away=agency(other).place!==agency(c).place
    journal(s,c,'協查回函','付款及約定另送有權機關，回函不附別卷內容。',id,source,day)
    journal(s,other,away?'跨區移送':'協查移送','另卷核對同一付款企業的往來。依本地原件、管轄及當事人另行處理。',undefined,source,day)
    count++
    if(away)cross++
  }
  return {count,cross}
}
