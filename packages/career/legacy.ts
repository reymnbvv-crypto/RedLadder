import {z} from 'zod'
import type {Decision,Option} from './api.ts'
import {receiptOf} from './cases.ts'
import {known,officer,record,tenure,unit,type Fact} from './events.ts'
import {note,type Game} from './life.ts'
import {recordTie} from './network.ts'
import {link,recommendReason,recommendation} from './officials/appointments.ts'
import {detained,type Person} from './officials/model.ts'
import {holder,regionKey,title} from './officials/regions.ts'
import {relatedOfficer} from './interests.ts'
import {me,meet} from './society.ts'
import {date,firstDay,roll,span} from './time.ts'

// 這裡只記交情，不替離職人保留席位。具名推薦沿用任免名單，案件則只送新原件。
type Contact={person:Person;last:number;junior:boolean;rival:boolean;standing:number}
type Memory={attempt?:number;met?:number;pause?:number;asked?:number;taught?:number;pressure?:number;cut?:number;change?:number;warned?:number;consulted?:number}
type Request={source:string;from:number;to:number;kind:'說情'|'排擠'|'引薦'|'舊部請益';junior?:number}
export type Legacy={
  serial:number;through?:number;due:Record<number,number[]>;scheduled:Record<number,number>;registered:Record<number,number>
  memory:Record<string,Memory>;letters:Record<number,string[]>;queue:Request[];submitted:Record<string,true>
}
export const newLegacy=():Legacy=>({serial:0,due:{},scheduled:{},registered:{},memory:{},letters:{},queue:[],submitted:{}})
const person=z.number().int().nonnegative()
const base={type:z.literal('legacy'),person}
export const legacySchema=z.discriminatedUnion('mode',[
  z.strictObject({...base,mode:z.literal('探望')}),
  z.strictObject({...base,mode:z.literal('指點')}),
  z.strictObject({...base,mode:z.literal('引薦'),junior:person}),
  z.strictObject({...base,mode:z.literal('說情'),notice:z.string().min(1).max(180)})
])
export type LegacyAction=z.infer<typeof legacySchema>
type Choice={label:string;description:string;action:LegacyAction}
const denied=()=>Error('往來、職務或已送達的事項有變，請核對目前可作的回應。')
const free=(g:Game,p:Person)=>p&&(p.death?.at??Infinity)>g.w.t&&!detained(p,g.w.t)
const departed=(g:Game,p:Person)=>free(g,p)&&p.seat===null&&!p.assignment&&p.departure!==undefined&&
  p.departure.at<=g.w.t&&p.departure.reason!=='死亡'
const serving=(g:Game,p:Person)=>p.seat!==null&&holder(g.w,g.w.seats[p.seat],false)===p&&p.supervision?.at!==g.w.t
const family=relatedOfficer
const pair=(a:number,b:number)=>a+'/'+b
const memory=(g:Game,a:number,b:number)=>g.legacy.memory[pair(a,b)]??={}
const available=(t:number,last:number|undefined,delay:number)=>last===undefined||t-last>=delay

// 記住本人真的共過事、帶教、提攜或競爭過的人。名錄、地緣和同一派系的隱藏成員不算認識。
function circle(g:Game,p:Person){
  const {w}=g,t=w.t,peers=new Map<number,Contact>()
  function add(id:number,at:number,junior=false,rival=false){
    const person=w.people[id]
    if(at>t||id===p.id||!free(g,person))return
    const row=peers.get(id)??{person,last:at,junior:false,rival:false,standing:0}
    row.last=Math.max(at,row.last)
    row.junior||=junior
    row.rival||=rival
    peers.set(id,row)
  }
  for(const [at,k,id] of p.links)add(id,at,k==='指導'||k==='推薦',k==='競逐')
  for(const [id,b] of Object.entries(g.network?.help[p.id]??{}))if(b[0]>0)add(+id,b[2])
  for(const c of g.circle){
    if(c.times<1)continue
    const id=p.id===w.player?c.id:c.id===p.id?w.player:null
    if(id===null)continue
    const m=g.legacy.memory[pair(p.id,id)]
    add(id,m?.attempt===c.last?m.met??c.met:c.last)
  }
  for(const r of peers.values()){
    const id=r.person.id,m=g.legacy.memory[pair(p.id,id)]
    r.last=Math.max(r.last,m?.met??-Infinity)
    // 劇本假設：聲望隨離職年數退去。私人交情另按最後往來計算，探訪不恢復公職。
    const credit=Math.max(0,Math.floor((p.trust+p.merit)/60)-Math.floor((t-p.departure!.at)/48))
    const setback=['開除','撤職','免職'].includes(p.departure!.reason)?2:0
    const score=2+credit+Number(r.junior)*2-Number(r.rival)*2-setback-Math.floor((t-r.last)/48)+(m?.change??0)
    r.standing=(m?.cut??-Infinity)>t?0:Math.min(8,Math.max(0,score))
  }
  return Array.from(peers.values()).sort((a,b)=>b.standing-a.standing||b.last-a.last||a.person.id-b.person.id)
}

// 所有參與人共用原件編號，讀取時另按「當時聽見的說法」過濾。來往不自動披露給配偶或門生。
function write(g:Game,kind:string,text:string,people:number[],extra:Partial<Fact>={},file=false){
  const id='legacy-'+g.legacy.serial++,at=g.w.t,actors=people.map(officer)
  if(file)actors.push(unit('受理機關'))
  const day=Math.max(firstDay(at),...(extra.links??[]).map(key=>g.book.facts[key].day??firstDay(g.book.facts[key].at)))
  record(g,{id,kind,at,day,text,actors,...extra},actors)
  for(const who of people)(g.legacy.letters[who]??=[]).push(id)
  if(people.includes(g.w.player!))note(g,'故舊',text,people.find(x=>x!==g.w.player))
  return id
}
function response(g:Game,old:number,peer:number,text:string,delta:number){
  const m=memory(g,old,peer)
  m.change=Math.min(2,Math.max(-4,(m.change??0)+delta))
  const id=old===g.w.player?peer:peer===g.w.player?old:undefined
  if(id===undefined)return
  meet(g,id,text,delta)
  recordTie(g,id,delta>0?'請益':delta<0?'疏遠':'消息',text)
}
function space(g:Game,p:Person){
  const term=p.terms.at(-1)
  return regionKey(term?g.w.seats[term.seat].place:p.home)
}
function delivered(g:Game,p:Person){
  const who=officer(p.id)
  for(const key of (g.cases.notified[p.id]??[]).slice().reverse()){
    const c=g.cases.files[key]
    if(!c?.subjects.includes(p.id)||['結案','合併','司法','執行'].includes(c.stage))continue
    const received=c.entries.filter(e=>e.source&&g.book.facts[e.source]?.subject===p.id&&known(g,who,e.source).some(r=>r.how==='通知'))
    const source=received.at(-1)?.source
    if(source)return {source,receipt:receiptOf(g,p.id,key)+'-'+received.length}
  }
}
function canRefer(g:Game,elder:Person,by:Person,junior:Person){
  if(by===junior||!serving(g,by)||!serving(g,junior)||family(g,elder.id,by.id)||family(g,elder.id,junior.id)||
    family(g,by.id,junior.id)||recommendReason(g.w,junior.id,g.w.t,by.id))return false
  const old=g.network?.help[by.id]?.[junior.id]
  return (old?.[3]??-Infinity)<=g.w.t&&!junior.links.some(([at,k,id])=>k==='獲薦'&&id===by.id&&g.w.t-at<48)
}
function choices(g:Game,p:Person,rows:Contact[]){
  const t=g.w.t,notice=delivered(g,p)?.receipt,result:Choice[]=[]
  const juniors=rows.filter(r=>r.junior&&r.standing>0&&serving(g,r.person)&&
    (g.legacy.memory[pair(p.id,r.person.id)]?.pause??-Infinity)<=t)
  for(const r of rows){
    const q=r.person,person=q.id,m=g.legacy.memory[pair(p.id,person)],base={type:'legacy' as const,person}
    if((m?.cut??-Infinity)>t)continue
    if(available(t,m?.attempt,6))result.push({label:'探望'+q.name,description:'敘舊、關心近況。對方可以婉拒。',action:{...base,mode:'探望'}})
    if(!serving(g,q))continue
    if(r.junior&&available(t,m?.taught,24))result.push({label:'指點'+q.name,description:'拿過去共事的經驗討論業務，是否採用由對方決定。',action:{...base,mode:'指點'}})
    if(r.standing<2||family(g,p.id,person))continue
    const post=title(g.w.seats[q.seat!],t)
    if(available(t,m?.asked,24))for(const {person:b} of juniors){
      if(!canRefer(g,p,q,b))continue
      result.push({label:'向'+q.name+'引薦'+b.name,description:'由現任'+post+'自行考慮是否具名。任用仍須經過考察與議決。',
        action:{...base,mode:'引薦',junior:b.id}})
    }
    if(notice&&available(t,m?.pressure,24))result.push({label:'請'+q.name+'替自己說情',
      description:'要求對方設法拖延已通知自己的案件。即使被拒，也會留下新的施壓紀錄。',
      action:{...base,mode:'說情',notice}})
  }
  return result
}

function referral(g:Game,r:Request,agree:boolean){
  const {w}=g,elder=w.people[r.from],by=w.people[r.to],junior=w.people[r.junior!]
  if(agree&&!canRefer(g,elder,by,junior))throw denied()
  const people=[elder.id,by.id]
  if(agree)people.push(junior.id)
  const text=by.name+(agree?'核對履歷後，具名推薦'+junior.name+'。兩年內仍須檢查推薦資格及正式任用條件。':
    '婉拒替'+junior.name+'具名，未送出推薦。')
  write(g,agree?'具名推薦':'婉拒推薦',text,people,{links:[r.source],...(agree?{office:tenure(w,by)}:{})})
  if(agree){
    junior.recommend=recommendation(w,by.id)
    link(w,by.id,junior.id,'推薦','獲薦')
    if(by.id===w.player)recordTie(g,junior.id,'提攜',text)
    if(junior.id===w.player)recordTie(g,by.id,'引薦',text)
  }
  response(g,elder.id,by.id,text,agree?1:0)
}
function replyPressure(g:Game,r:Request,answer:'拒絕'|'送交'|'附和'){
  const {w}=g,elder=w.people[r.from],peer=w.people[r.to]
  const text=peer.name+(answer==='附和'?'表示願意轉達。':'當面拒絕介入案件。')
  write(g,'答覆說情',text,[r.from,r.to],{links:[r.source]})
  response(g,elder.id,peer.id,text,answer==='附和'?0:-1)
  // 是否另行送件只讓送件人與受理單位知道。附和者真的向機關施壓，另按本人的行為歸責。
  if(answer==='送交')write(g,'正式反映',peer.name+'提交親歷的說情紀錄，請受理機關核對。',[r.to],
    {links:[r.source],place:space(g,elder),subject:r.from,issue:'干預案件'},true)
  if(answer==='附和'){
    const office=tenure(w,peer)!
    write(g,'干預案件',peer.name+'向受理機關要求拖延辦理，轉述先前請託。',[r.to],
      {links:[r.source],place:office.region,office,subject:r.to,issue:'干預案件',conduct:{role:'施壓'}},true)
  }
}
function act(g:Game,p:Person,r:Contact,a:LegacyAction){
  const {w}=g,t=w.t,q=r.person,m=memory(g,p.id,q.id),people=[p.id,q.id]
  const chance=(key:number)=>roll(w.seed,q.id,t,3671+p.id*5+key,100)
  if(a.mode==='探望'||a.mode==='指點'){
    const coach=a.mode==='指點'
    if(coach)m.taught=t
    else m.attempt=t
    const willing=chance(coach?1:0)<15+r.standing*9+Math.floor(q.trust/4)+(coach&&q.field===p.field?16:0)
    if(willing)m.met=t
    else m.met??=r.last
    const learned=coach&&willing&&p.skill>q.skill&&(q.skill<80||chance(2)<20)
    if(learned)q.skill++
    const text=p.name+(coach?'向'+q.name+'分享帶教經驗。':'探望'+q.name+'。')+
      (learned?'對方採用這項做法，業務能力有所提升。':willing?coach?'願意參考，仍按現職分工辦理。':'雙方敘舊，願意繼續往來。':'對方婉拒，交情轉淡。')
    write(g,coach?'故舊指點':'故舊探望',text,people)
    response(g,p.id,q.id,text,willing?1:-1)
    return
  }
  if(a.mode==='引薦'){
    m.asked=t
    const b=w.people[a.junior]
    const source=write(g,'故舊引薦',p.name+'向'+q.name+'介紹曾經帶教或推薦的'+b.name+'，請其自行核對履歷。',people)
    const request:Request={source,kind:'引薦',from:p.id,to:q.id,junior:b.id}
    if(q.id===w.player){g.legacy.queue.push(request);return}
    const credit=Math.floor((b.merit+b.skill)/3)+r.standing*5+(q.goal==='培養後進'?15:0)
    const rival=q.links.some(([at,k,id])=>k==='競逐'&&id===b.id&&at<=t&&t-at<48)
    referral(g,request,!rival&&b.merit>=35&&chance(3)<credit)
    return
  }
  const original=delivered(g,p)
  if(!original||original.receipt!==a.notice)throw denied()
  m.pressure=t
  const source=write(g,'私下施壓',p.name+'請'+q.name+'設法拖延已通知自己的案件。',people,
    {subject:p.id,place:space(g,p),links:[original.source],issue:'干預案件',conduct:{role:'施壓'}})
  const request:Request={source,kind:'說情',from:p.id,to:q.id}
  if(q.id===w.player){g.legacy.queue.push(request);return}
  replyPressure(g,request,q.integrity>=75?'送交':q.integrity<35&&chance(4)<r.standing*9?'附和':'拒絕')
}

export function legacyAction(g:Game,input:LegacyAction){
  const a=legacySchema.parse(input),p=me(g)
  if(g.ended||!departed(g,p)||legacyDecision(g))throw denied()
  const rows=circle(g,p),r=rows.find(q=>q.person.id===a.person)
  if(!r||!choices(g,p,rows).some(x=>JSON.stringify(x.action)===JSON.stringify(a)))throw denied()
  act(g,p,r,a)
}
function options(g:Game,r:Request){
  const old=g.w.people[r.from],to=g.w.people[r.to],prefix=r.source+'-'
  const choice=(key:string,title:string,detail:string,extra:Pick<Option,'risk'|'next'>={}):Option=>
    ({id:prefix+key,title,detail,...extra})
  if(r.kind==='舊部請益'){
    const result=[choice('婉拒','婉拒','留下來信，請對方依現職分工向主管請示。')]
    if(departed(g,to)&&serving(g,old)&&!family(g,old.id,to.id)&&
      old.terms.at(-1)?.from===g.book.facts[r.source].office?.from)
      result.push(choice('分享經驗','分享經驗','只談當年做法，不能代批公文或調動人員。',{next:'由舊部自行決定是否採用。'}))
    return result
  }
  if(r.kind==='排擠')return [
    choice('保留來信','保留來信','拒絕對方要求，留下原件。',{risk:'對方可能繼續阻礙往來。'}),
    choice('暫停引薦','暫停引薦','為免門生受牽連，先停止引薦。已完成的任免不受影響。',{next:'一年內不再替這名門生引薦，至 '+date(g.w.t+24)+' 期滿。'})]
  if(r.kind==='引薦'){
    const result=[choice('婉拒','婉拒','不替對方具名，原職務及人事照常辦理。')]
    if(departed(g,old)&&canRefer(g,old,to,g.w.people[r.junior!]))result.push(choice('具名推薦','具名推薦','以現職具名，任免另按程序辦理。',{risk:'須負推薦責任。'}))
    return result
  }
  const result=[choice('拒絕','拒絕','拒絕居間說情，保存先前往來。'),choice('送交','送交','拒絕並向受理機關提交本人親歷的紀錄。')]
  if(serving(g,to))result.push(choice('附和','附和','向受理機關要求延後辦理，無權決定案件結果。',{risk:'你的干預將另行留下原件。'}))
  return result
}
function pending(g:Game){
  const p=me(g)
  if(g.ended||!free(g,p))return
  return g.legacy.queue.find(r=>r.to===p.id&&known(g,officer(p.id),r.source).length)
}
export function legacyDecision(g:Game):Decision|null{
  const r=pending(g)
  if(!r)return null
  const by=g.w.people[r.from],letter=known(g,officer(r.to),r.source)[0]
  return {kind:'故舊',title:by.name+'來信 · '+r.kind,body:letter.text,people:[{id:r.from,name:by.name}],
    facts:[{key:'received',section:'attachment',label:'收到日期',value:date(letter.at)}],options:options(g,r)}
}
function answerRival(g:Game,r:Request,pause:boolean){
  const p=g.w.people[r.to],junior=g.w.people[r.junior!]
  const text=p.name+(pause?'決定一年內暫停替'+junior.name+'引薦。':'拒絕受人左右，留存對方的來信。')
  if(pause)memory(g,r.to,junior.id).pause=g.w.t+24
  write(g,'回應排擠',text,[r.to],{links:[r.source]})
}
export function answerLegacy(g:Game,id:string){
  const r=pending(g)
  if(!r||!options(g,r).some(o=>o.id===id))throw denied()
  const which=id.slice(r.source.length+1)
  if(r.kind==='舊部請益'){
    const p=me(g),q=g.w.people[r.from],m=memory(g,p.id,q.id),shared=which==='分享經驗'
    const learned=shared&&q.skill<p.skill&&q.skill<80&&q.trust>=45
    if(shared)m.taught=m.met=g.w.t
    if(learned)q.skill++
    const text=shared?p.name+'與'+q.name+'談及昔日帶教經驗。'+(learned?'對方採納了建議。':'對方表示仍須向現任主管核對。'):
      p.name+'未就來信提供指點，保留原函。'
    write(g,'答覆請益',text,shared?[p.id,q.id]:[p.id],{links:[r.source]})
    if(shared)response(g,p.id,q.id,text,1)
    else m.change=Math.max(-4,(m.change??0)-1)
  }
  else if(r.kind==='排擠')answerRival(g,r,which==='暫停引薦')
  else if(r.kind==='引薦')referral(g,r,which==='具名推薦')
  else replyPressure(g,r,which==='送交'?'送交':which==='附和'?'附和':'拒絕')
  g.legacy.queue.splice(g.legacy.queue.indexOf(r),1)
}

// 向機關反映者只交自己親歷的舊原件。卷宗僅用來排除已核材料，目擊者不取得卷內資訊。
const adverse=new Set(['達成約定','主動索求','政治引薦','關說','職權干預','簽辦','隱患未報','收受財物','利益款項','第三方代付'])
const favorable=new Set(['工程追蹤','申報迴避','婉拒','拒絕','撤回','更正','合法來源'])
function supplement(g:Game,p:Person,rows:Contact[]){
  const files=(g.cases.byPerson[p.id]??[]).map(id=>g.cases.files[id]).filter(c=>c.stage==='結案'||c.stage==='暫存')
  if(!files.length)return
  for(const r of rows){
    const witness=r.person,who=officer(witness.id)
    if(witness.id===g.w.player||!r.rival&&r.standing<3&&witness.integrity<75)continue
    for(const key of Object.keys(g.book.heard[who]??{})){
      const f=g.book.facts[key]
      if(g.legacy.submitted[key]||f.subject!==p.id||f.at>p.departure!.at||!known(g,who,key).some(k=>k.how==='親歷'))continue
      if(favorable.has(f.kind)?r.standing<3:!adverse.has(f.kind)||!r.rival&&witness.integrity<75)continue
      for(const c of files){
        const origin=c.origins.find(o=>o.subject===p.id&&
          (f.deal!==undefined&&f.deal===o.deal||f.deal===undefined&&o.deal===undefined&&f.work!==undefined&&f.work===o.work))
        if(!origin||c.origins.some(o=>o.fact===key||o.extra?.includes(key)||g.book.facts[o.fact].links?.includes(key))||
          Object.values(g.book.files[c.id].pieces).some(e=>e.fact===key))continue
        const id=write(g,'正式反映',witness.name+'送交親歷的「'+f.kind+'」原件，供核對先前經手的事項。',[witness.id],
          {links:[key],place:f.place??f.office?.region??regionKey(origin.place),subject:p.id,issue:origin.issue,deal:f.deal,work:f.work},true)
        g.legacy.submitted[key]=true
        if(f.deal){
          const d=g.deals.rows.find(d=>d.id===f.deal)
          if(d){d.reported??=id;d.links.push(id)}
        }
        return
      }
    }
  }
}
function fallout(g:Game,p:Person,rows:Contact[]){
  const {w}=g,t=w.t
  for(const r of rows){
    const q=r.person
    if(!r.rival||q.id===w.player||!serving(g,q)||q.ambition<60||q.integrity>=60)continue
    const m=g.legacy.memory[pair(p.id,q.id)]
    if(m?.warned!==undefined)continue
    const junior=rows.find(x=>x.junior&&x.standing>0&&x.person!==q&&serving(g,x.person)&&
      w.seats[x.person.seat!].place===w.seats[q.seat!].place&&q.grade>x.person.grade)
    if(!junior)continue
    const text=q.name+'因先前競逐職缺心生怨氣，拒絕再替'+p.name+'出面，還要求對方停止引薦'+junior.person.name+'。'
    const source=write(g,'排擠故舊',text,[q.id,p.id])
    memory(g,p.id,q.id).warned=t
    memory(g,p.id,q.id).cut=t+48
    response(g,p.id,q.id,text,-2)
    const request:Request={source,kind:'排擠',from:q.id,to:p.id,junior:junior.person.id}
    if(p.id===w.player)g.legacy.queue.push(request)
    else answerRival(g,request,p.trust<q.ambition)
    return
  }
}

// 退休交接事件送進日曆。只巡查當期應往來者，無須逐期掃遍歷任官員。
function schedule(g:Game,p:Person,at:number){
  g.legacy.scheduled[p.id]=at
  const due=g.legacy.due[at]??=[]
  due.push(p.id)
}
function consult(g:Game,p:Person,rows:Contact[]){
  if(g.legacy.queue.some(r=>r.to===p.id))return
  const t=g.w.t
  for(const r of rows){
    const q=r.person,term=q.terms.at(-1)
    if(!r.junior||r.standing<4||r.rival||!term||!serving(g,q)||family(g,p.id,q.id))continue
    const m=memory(g,p.id,q.id)
    if(m.consulted===term.from||!available(t,m.taught,24)||(m.pause??-Infinity)>t)continue
    const seat=g.w.seats[q.seat!]
    const text=q.name+'來信。如今任'+title(seat,t)+'，接到一項'+seat.field+'分工，想請你談談當年怎麼核對承辦人送來的材料。'
    const source=write(g,'舊部請益',text,[q.id,p.id],{office:tenure(g.w,q)})
    g.legacy.queue.push({source,kind:'舊部請益',from:q.id,to:p.id})
    m.consulted=term.from
    return
  }
}
export function rememberDeparture(g:Game,id:number){
  const p=g.w.people[id]
  if(!p||p.seat!==null||!p.departure||p.departure.at>g.w.t||p.departure.reason==='死亡'||g.legacy.registered[id]===p.departure.at)return
  g.legacy.registered[id]=p.departure.at
  schedule(g,p,g.w.t+6+roll(g.w.seed,id,p.departure.at,3710,18))
}
function autonomous(g:Game,p:Person,rows:Contact[]){
  const {w}=g,t=w.t
  const all=choices(g,p,rows),pick=(n:number)=>roll(w.seed,p.id,t,3711,n)
  if(!all.length)return
  const demand=all.filter(o=>o.action.mode==='說情')
  const recommend=all.filter(o=>o.action.mode==='引薦')
  const social=all.filter(o=>o.action.mode==='探望'||o.action.mode==='指點')
  const favored=demand.length&&p.integrity<45&&p.ambition>55?demand:
    recommend.length&&(p.goal==='培養後進'||pick(4)===0)?recommend:social
  if(!favored.length||favored===social&&roll(w.seed,p.id,t,3712,4)!==0)return
  const action=favored[pick(favored.length)].action
  act(g,p,rows.find(r=>r.person.id===action.person)!,action)
}
export function legacyTick(g:Game){
  const {w,legacy:l}=g,t=w.t
  if(g.ended||(l.through??-Infinity)>=t)return
  l.through=t
  rememberDeparture(g,me(g).id)
  for(const id of l.due[t]??[]){
    if(l.scheduled[id]!==t)continue
    delete l.scheduled[id]
    const p=w.people[id]
    if(p.seat!==null||!p.departure||p.departure.at!==l.registered[id]||p.death&&p.death.at<=t)continue
    if(id===w.player||t-p.departure.at<288)schedule(g,p,t+(id===w.player?24:48))
    if(!departed(g,p))continue
    const rows=circle(g,p)
    supplement(g,p,rows)
    fallout(g,p,rows)
    if(id!==w.player)autonomous(g,p,rows)
    else consult(g,p,rows)
  }
  delete l.due[t]
}
export function legacySummary(g:Game){
  const v=legacyView(g)
  const queued=new Set(g.legacy.queue.filter(r=>r.to===g.w.player).map(r=>r.source))
  return {...v,records:v.records.map(({at,text,source})=>({at,text,...(queued.has(source)?{pending:true}:{})}))}
}
export function legacyView(g:Game){
  const p=me(g),who=officer(p.id)
  // 沿用原集團已交付的通知，不能因離職而看見新受援者姓名或未曾告知的盟約。
  const sources=new Set(g.legacy.letters[p.id]??[])
  if(p.departure)for(const key of Object.keys(g.book.heard[who]??{})){
    if(!key.startsWith('bloc:shift:')&&!key.startsWith('bloc:exit:')&&!key.startsWith('bloc:rift:'))continue
    if(known(g,who,key).some(k=>k.at>=p.departure!.at))sources.add(key)
  }
  const records=[...sources].flatMap(source=>{
    const [heard]=known(g,who,source)
    return heard?[{at:heard.at,text:heard.text,source}]:[]
  }).sort((a,b)=>a.at-b.at)
  const stopped={summary:'目前沒有離職後可作的安排。',detail:[] as string[],records,options:[] as Choice[]}
  if(g.ended||!departed(g,p))return stopped
  const rows=circle(g,p),friends=rows.filter(r=>r.standing>=2),juniors=rows.filter(r=>r.junior&&serving(g,r.person))
  const summary=p.departure!.reason+'後'+span(g.w.t-p.departure!.at)+'。仍有往來的故舊 '+friends.length+' 人，在職門生 '+juniors.length+' 人。'
  const detail=['原職權已隨交接終止。故舊各有職責，會因歲月、疏遠或人事變動而改變立場。']
  for(const r of rows.slice(0,8)){
    detail.push(r.person.name+' · '+(r.junior?'門生':r.rival?'曾競逐職缺':'故舊')+' · '+date(r.last)+' 曾往來 · '+
      (r.standing>=5?'仍有交情':r.standing>=2?'偶有聯絡':'日漸疏遠'))
  }
  return {summary,detail,records,options:legacyDecision(g)?[]:choices(g,p,rows)}
}
