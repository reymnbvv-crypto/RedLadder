import {z} from 'zod'
import type {FileCase} from './cases.ts'
import {duty,family,known,officer,tenure,withdraw,type Actor,type Exhibit,type Fact} from './events.ts'
import {findings,investigate,paymentKnownAt,personalProofs,statement,submitProof,type Channel} from './evidence.ts'
import {conflicts} from './officials/regions.ts'
import {jurisdiction,recusalDecision} from './regimes.ts'
import type {Society} from './society.ts'
import {date,firstDay,roll} from './time.ts'

const grounds=['不知情','承認','非本人職權','無因果','指出矛盾','申請迴避','補充核實','無異議'] as const
export type Ground=typeof grounds[number]
export const replySchema=z.strictObject({
  ground:z.enum(grounds),group:z.string().min(1).max(256),source:z.string().min(1).max(256).optional(),
  person:z.int().nonnegative().optional()
})
export type Reply=z.infer<typeof replySchema>
export type Submission=Reply&{at:number;day:number;subject:number;answer:string;accepted:boolean;investigate:boolean;exclude?:number}
export type Dispute={group:string;title:string;detail:string[];options:{label:string;description:string;reply:Reply}[]}
const denied=()=>Error('請依本人收到的通知與本次提供的材料陳述。')
const officeActs=new Set(['關說','簽辦','婉拒關說','職權干預','干預案件','私下施壓'])
const incidents=new Set(['工程事故','工程未達標','任後回查','隱患未報'])
const benefits=new Set(['第三方代付','利益款項','收受財物'])
const favorable=new Set(['申報迴避','拒絕','婉拒','撤回','澄清','合法來源','銀行借款','親屬贈與','工程追蹤','反證','更正',
  '退還代付','退還款項','退還實物','婉拒關說'])
const mine=(id:number,a?:Actor)=>a===officer(id)||a===family(id)||!!a?.startsWith('kin:'+id+':')
function notices(s:Society,c:FileCase,id:number){
  return c.entries.flatMap(e=>!e.source||e.at>s.w.t?[]:known(s,officer(id),e.source)
    .filter(k=>k.how==='通知').map(k=>({day:e.day,text:k.text,kind:e.kind})))
}
function handlers(s:Society,c:FileCase){
  const ids=new Set<number>()
  for(const grant of s.book.files[c.id].grants){
    if(grant.from>s.w.t||grant.until<=s.w.t)continue
    const id=Number(grant.office.holder.split(':')[1])
    if(duty(s,c.id,id))ids.add(id)
  }
  return Array.from(ids)
}
function option(d:Dispute,ground:Ground,label:string,description:string,source?:string,person?:number){
  const reply:Reply={ground,group:d.group}
  if(source!==undefined)reply.source=source
  if(person!==undefined)reply.person=person
  d.options.push({label,description,reply})
}
function questions(s:Society,id:number,d:Dispute,e:Exhibit,f:Fact,index:number){
  const label='第 '+index+' 件 · '+f.kind+' · '+date(f.at)
  const office=officeActs.has(f.kind),incident=incidents.has(f.kind),paid=benefits.has(f.kind)
  if(paid)option(d,'不知情','收付當時不知情',label+'。分開核實當時經手和事後獲悉的時間。',e.id)
  if(office||incident)option(d,'非本人職權','請核實當時職權',label+'。核對當時職務、實際簽辦人和分工。',e.id)
  if(incident||['關說','簽辦','職權干預'].includes(f.kind)||f.kind.endsWith('結果'))
    option(d,'無因果','對結果歸屬有異議',label+'。分查經手行為、處置及後果。',e.id)
  if(office||incident||paid||d.detail.length>1)
    option(d,'指出矛盾',office?'核對任期與署名矛盾':'核對材料間的矛盾',label+'。請逐件比對、更正或排除不符之處。',e.id)
  const firsthand=known(s,officer(id),f.id,f.at).some(k=>k.how==='親歷')
  if(firsthand&&!favorable.has(f.kind)&&(paid&&f.payment?.to===officer(id)||office&&f.office?.holder===officer(id)||
    ['達成約定','違規經商'].includes(f.kind)&&f.subject===id))
    option(d,'承認','如實承認本人經手',label+'。只確認本件事實，另核其他責任。',e.id)
}
// 只取以當事人身分收到的材料。即使另有職務閱卷權，也不能用來決定本人能看見哪些爭點。
export function disputes(s:Society,c:FileCase,subject:number):Dispute[]{
  const person=s.w.people[subject],folder=s.book.files[c.id],who=officer(subject)
  if(!person||person.death||!folder||s.cases.files[c.id]!==c||!c.subjects.includes(subject)||
    !['核對','申辯','審理','司法'].includes(c.stage))return []
  const messages=notices(s,c,subject),released=folder.disclosed[who],all=Object.values(folder.pieces)
  const allowed=new Set(all.flatMap(e=>e.at<=s.w.t&&e.evidence?.channel==='受理'&&e.evidence.subject===subject&&
    c.origins.some(o=>o.subject===subject&&o.fact===e.fact)?[e.evidence.group]:[]))
  const groups=new Map<string,Exhibit[]>()
  for(const e of all){
    const v=e.evidence
    if(!v||!allowed.has(v.group)||e.at>s.w.t||(released?.[e.id]??Infinity)>s.w.t||v.channel==='受理'||
      v.subject!==undefined&&v.subject!==subject)continue
    const list=groups.get(v.group)??[]
    list.push(e)
    groups.set(v.group,list)
  }
  if(!groups.size&&!messages.length)return []
  const controls:Dispute={group:'全案',title:'就已告知事項答覆',detail:[],options:[]}
  option(controls,'無異議','對已告知事項無異議','保留已交材料，由承辦機關繼續逐項核實。')
  option(controls,'申請迴避','請機關核對承辦分工','請有權機關核實親屬、利害關係和先前分工。')
  const current=handlers(s,c)
  for(const id of current){
    const name=s.w.people[id].name
    if(name&&!current.some(other=>other!==id&&s.w.people[other].name===name)&&messages.some(m=>
      m.text.includes(name)&&(/承辦|分工|指派/.test(m.kind)||m.text.includes(name+'承辦'))))
      option(controls,'申請迴避','請核對'+name+'是否應迴避','依具名通知申請核實此人的分工與利害關係。',undefined,id)
  }
  const result=[controls],proofs=personalProofs(s,c,subject)
  const sent=new Set(all.filter(e=>e.kind==='反證'&&e.evidence?.subject===subject&&e.at<=s.w.t).map(e=>e.fact))
  for(const [group,pieces] of groups){
    const primary=pieces[0],subjectMatter=primary.kind==='原件'||primary.kind==='核實'?s.book.facts[primary.fact].kind:primary.kind
    const title='爭點 '+result.length+' · '+subjectMatter
    const detail=pieces.map((e,i)=>{
      let line='第 '+(i+1)+' 件 · '+date(released![e.id])+' 收到 · '+e.text
      const f=s.book.facts[e.fact]
      if((e.kind==='原件'||e.kind==='核實')&&officeActs.has(f.kind)&&f.office?.holder===who){
        const term=tenure(s.w,person,f.at)
        line+=' · 署名任期始於'+date(f.office.from)+'，本人同期'+(term?'任期始於'+date(term.from):'無在職紀錄')+'。'
      }
      return line
    })
    const d:Dispute={group,title,detail,options:[]}
    pieces.forEach((e,i)=>{
      if(e.kind==='原件'||e.kind==='核實')questions(s,subject,d,e,s.book.facts[e.fact],i+1)
    })
    for(const [source,proof] of proofs)if(proof.group===group&&!sent.has(source)&&!pieces.some(e=>e.fact===source))
      option(d,'補充核實','提交本人取得的材料',proof.label,source)
    option(d,'補充核實','請補查本項事實','調取原始記錄，併核已交材料及有利、不利的證明。')
    result.push(d)
  }
  return result
}

// 申請人可以只要求核對分工。具體授權、證人身分及親屬關係由有權機關查核。
function recuse(s:Society,c:FileCase,q:Submission){
  const first=c.origins[0],folder=s.book.files[c.id],judicial=c.stage==='司法'
  const deals=c.origins.flatMap(o=>o.deal?s.deals.rows.filter(d=>d.id===o.deal):[])
  const conductAt=deals.find(d=>d.id===first.deal)?.at??s.book.facts[first.fact].at
  const j=jurisdiction(s,first.subject,s.w.t,q.day,{conductAt,origin:first.place,major:c.escalated||c.subjects.length>1,
    afterServiceLink:!!first.deal,criminal:judicial})
  const kind=judicial?'司法':c.routes.at(-1)?.agency.kind??j.primary.kind
  const facts=c.origins.flatMap(o=>[o.fact,...(o.extra??[])]).map(ref=>s.book.facts[ref])
  const pieces=Object.values(folder.pieces).filter(e=>e.at<=s.w.t)
  for(const id of handlers(s,c)){
    if(q.person!==undefined&&q.person!==id)continue
    const who=officer(id),position=duty(s,c.id,id)
    const reporter=facts.some(f=>f.kind==='正式反映'&&f.actors.includes(who))
    const interest=deals.some(d=>d.actor===id||d.broker===id||d.signedBy===id||mine(id,d.benefit))||
      facts.some(f=>f.actors.some(a=>mine(id,a)))||pieces.some(e=>{
        const f=s.book.facts[e.fact]
        return f.office?.holder===who||mine(id,f.payment?.benefit??f.payment?.to)||mine(id,f.payment?.from)
      })
    const pressure=c.entries.some(e=>e.kind==='施壓'&&e.actor===id)||!!c.pressure&&s.book.facts[c.pressure]?.subject===id
    const result=recusalDecision(j,kind,{
      role:position==='審理'?'審理':'調查',requested:true,subject:c.subjects.includes(id),reporter,interest,
      subjectKin:c.subjects.some(subject=>conflicts(s.w,id,subject)),other:pressure,
      witness:pieces.some(e=>e.evidence?.witness===who),
      investigated:folder.grants.some(g=>g.from<=s.w.t&&g.role==='調查'&&g.office.holder===who)
    })
    if(!result.conflict)continue
    withdraw(s,c.id,id)
    q.exclude=id
    q.accepted=true
    q.answer='經有權機關核准迴避，已撤回原授權，另行指定人員。既有材料仍須逐項核對。'
    return q
  }
  q.answer='已核對現行分工，尚未查得應改派的具體事由。'
  return q
}
const checks:Record<Exclude<Ground,'申請迴避'|'無異議'>,Channel[]>={
  不知情:['查帳','談話','反證'],承認:['查帳','談話','職權','反證'],非本人職權:['職權','現場','反證'],
  無因果:['職權','現場','反證'],指出矛盾:['查帳','談話','職權','現場','反證'],補充核實:['查帳','談話','職權','現場','反證']
}
// 案卷及陳述均由主程序留痕。補核只取得實際存在的原件，採認與否不覆寫原陳述。
export function defend(s:Society,c:FileCase,subject:number,q:Reply):Submission{
  const input=replySchema.safeParse(q)
  if(!input.success)throw denied()
  const {ground,group,source,person}=input.data
  if(!disputes(s,c,subject).some(d=>d.group===group&&d.options.some(({reply})=>
    reply.ground===ground&&reply.source===source&&reply.person===person)))throw denied()
  const day=Math.max(firstDay(s.w.t),...notices(s,c,subject).map(n=>n.day))
  const r:Submission={...input.data,subject,at:s.w.t,day,accepted:false,investigate:false,answer:''}
  if(ground==='申請迴避')return recuse(s,c,r)
  if(ground==='無異議'){
    r.accepted=true
    r.answer='已記錄對告知事項無異議。各項責任仍須依證據認定。'
    return r
  }
  const e=source&&ground!=='補充核實'?s.book.files[c.id].pieces[source]:undefined
  const f=e&&s.book.facts[e.fact]
  if(ground==='補充核實'&&source)submitProof(s,c,subject,source)
  if(f&&(ground==='不知情'||ground==='承認')&&personalProofs(s,c,subject).get(f.id)?.group===group)
    statement(s,c,subject,f.id,ground==='承認'?'知情':'不知情')
  for(const channel of checks[ground])investigate(s,c,channel,undefined,group)
  r.investigate=true
  const row=findings(s,c).find(a=>a.subject===subject&&a.group===group)!
  const clear=row.liability==='未證實'||row.liability==='澄清'
  if(ground==='補充核實'){
    r.accepted=!source||row.facts.includes(source)
    r.answer=r.accepted?'已補核並採入可驗證的材料，原有認定一併重核。':'材料已收件，缺乏獨立佐證，暫不據以變更認定。'
  }else if(ground==='不知情'){
    r.accepted=(paymentKnownAt(s,c,subject,group,f!.id)??Infinity)>f!.at
    r.answer=r.accepted?'尚無充分證明本人收付當時已知情，受託、受益及經手行為另核。':'原收付與當時知情已相互印證，未採此項說法。'
  }else if(ground==='承認'){
    r.accepted=row.facts.includes(f!.id)
    r.answer=r.accepted?'本人陳述與原件相符，已記錄如實說明的範圍。':'已記錄本人說法，尚待獨立材料印證。'
  }else if(ground==='非本人職權'){
    r.accepted=row.excluded.includes(e!.id)||(f!.office?f!.office.holder!==officer(subject):clear)
    r.answer=r.accepted?'未確認本人對本件有相應職權，其他行為另核。':'依行為時的職務與分工，未採本項理由。'
  }else if(ground==='無因果'){
    r.accepted=clear||row.outcome===false||row.liability==='收受'
    r.answer=r.accepted?'尚未證實所指後果可歸於本人，已查明的經手行為另核。':'核對處置與後果，現有材料仍支持本項認定。'
  }else{
    r.accepted=row.disputed.includes(e!.id)||row.excluded.includes(e!.id)
    r.answer=r.accepted?'查有不符，已標明矛盾並排除不能採用的部分。':'已比對來源與日期，尚未發現足以排除此件的矛盾。'
  }
  return r
}

// 自主陳述只依本人收到的材料與親歷。不得預讀機關會不會採信。
export function autonomousReply(s:Society,c:FileCase,subject:number):Reply[]{
  const topics=disputes(s,c,subject)
  if(!topics.length)return []
  const person=s.w.people[subject],answers:Reply[]=[]
  for(const d of topics.slice(1)){
    const options=d.options.map(o=>o.reply)
    const mismatch=options.find(o=>{
      if(o.ground!=='指出矛盾'||!o.source)return false
      const f=s.book.facts[s.book.files[c.id].pieces[o.source].fact]
      return officeActs.has(f.kind)&&f.office?.holder===officer(subject)&&tenure(s.w,person,f.at)?.from!==f.office.from
    })
    const proof=options.find(o=>o.ground==='補充核實'&&o.source&&
      known(s,officer(subject),o.source).some(k=>k.how==='親歷')&&favorable.has(s.book.facts[o.source].kind))
    const admission=options.find(o=>o.ground==='承認')
    const candor=person.integrity-person.ambition/3+16
    const honest=roll(s.w.seed,subject,c.at,1631+answers.length,100)<candor
    const dispute=options.find(o=>o.ground==='非本人職權'||o.ground==='不知情'||o.ground==='無因果')
    const selected=mismatch??proof??(admission&&honest?admission:dispute)
    if(selected)answers.push(selected)
  }
  return answers.length?answers:[topics[0].options[0].reply]
}
