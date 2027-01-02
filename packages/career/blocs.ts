import {z} from 'zod'
import type {Option,RecordLine} from './api.ts'
import type {Deal} from './deals.ts'
import {inform,known,officer,record,tenure,unit,type Actor} from './events.ts'
import {note,type Game} from './life.ts'
import {authorizedSigner,sponsor} from './officials/appointments.ts'
import {conflictsInNomination} from './council.ts'
import {detained,mayHold,mayServe} from './officials/model.ts'
import {holder,regionKey,sameOffice} from './officials/regions.ts'
import {businessExcluded,relatedOfficer} from './interests.ts'
import {me,type Society} from './society.ts'
import {date,roll} from './time.ts'

// 同一交易的實際參與人各自保留知情史。名義受益人不因此取得政治立場。
type Pact={id:string;officers:number[];kin?:Actor;last:number;stage:string;previous?:string}
type Circle={
  partner:Actor;first:string;pacts:Record<string,Pact>
  members:Record<number,string>;favored?:number;until:number;serial:number
  rift?:{by:number;against:number;until:number}
}
export type BlocWorld={
  groups:Partial<Record<Actor,Circle>>;byOfficer:Record<number,Actor[]>;through?:number
  // 被評者 → 親自收件人。僅記短期態度和來源，未加入任何互助集團者也能留下獨立意見。
  views?:Record<number,Record<number,{source:string;until:number;stance:1|-1}>>
}
export const newBlocs=():BlocWorld=>({groups:{},byOfficer:{}})
const modes=['探詢近況','爭取聲援','讓出聲援','停止互助','具名反映'] as const
export const blocSchema=z.strictObject({type:z.literal('bloc'),id:z.string().min(1).max(128),mode:z.enum(modes)})
export type BlocAction=z.infer<typeof blocSchema>
// 退出、反映只涉及本人的往來。離任或停職後不得再以原職商議聲援。
export const personalBloc=(mode:BlocAction['mode'])=>mode==='停止互助'||mode==='具名反映'
const join=(d:Deal)=>'bloc:join:'+d.id
const exit=(d:Deal)=>'bloc:exit:'+d.id
const reportId=(d:Deal,who:Actor)=>'bloc:report:'+d.id+':'+who
const quarter=(d:Deal,who:Actor,t:number)=>'bloc:talk:'+d.partner+':'+who+':'+Math.floor(t/6)
const supportFor=(until:number)=>'企業來信，願意優先聲援你至 '+date(until)+'。個別成員仍可保留意見。'
const lostSupport='企業來信，原先優先聲援你的安排已終止。'
const suspendedSupport='因職缺競逐出現分歧，對你的聲援安排暫停一年。'
const acceptedSupport='答應優先替你聲援一年。',sharedSupport='優先獲得一年聲援。'

// 只替已建立的往來做索引。重讀後從既有順序重建，不在每次表決重掃全部人員及交易。
const index=new WeakMap<Deal[],Map<string,Deal>>()
function deal(s:Society,id:string){
  const rows=s.deals.rows
  let map=index.get(rows)
  if(!map){map=new Map();index.set(rows,map)}
  for(let i=map.size;i<rows.length;i++)map.set(rows[i].id,rows[i])
  return map.get(id)
}
function duty(s:Society,id:number){
  const p=s.w.people[id]
  if(!p||p.seat===null||p.retire<=s.w.t||s.w.national&&p.supervision?.at===s.w.t)return
  const seat=s.w.seats[p.seat]
  if(s.w.national?authorizedSigner(s.w,p,s.w.t):holder(s.w,seat,false)===p)return seat
}
// 不能用旁人的知情或私交代替本人的表態。離任者保留經歷，不再以舊職出面。
export function personalView(s:Society,from:number,to:number){
  const row=s.blocs?.views?.[to]?.[from]
  if(!row||from===s.w.player||s.w.t>=row.until||(s.book.facts[row.source]?.at??Infinity)>s.w.t||
     row.stance>0&&(s.network?.help[from]?.[to]?.[3]??0)>s.w.t||!duty(s,from)||!duty(s,to)||relatedOfficer(s,from,to))return 0
  return row.stance
}
function reindex(s:Society,c:Circle){
  const {groups,byOfficer}=s.blocs,members:Circle['members']={}
  for(const row of Object.values(c.pacts))for(const id of row.officers)members[id]=row.id
  for(const key in c.members)if(!members[+key]){
    const list=byOfficer[+key].filter(k=>k!==c.partner)
    if(list.length)byOfficer[+key]=list
    else delete byOfficer[+key]
  }
  for(const key in members)if(!c.members[+key])(byOfficer[+key]??=[]).push(c.partner)
  c.members=members
  if(c.favored!==undefined&&!members[c.favored]){delete c.favored;c.until=0}
  if(c.rift&&(!members[c.rift.by]||!members[c.rift.against]))delete c.rift
  if(!Object.keys(members).length)delete groups[c.partner]
}
function proof(s:Society,d:Deal,who:Actor){
  return d.links.findLast(id=>!id.startsWith('bloc:')&&id!==d.reported&&s.book.facts[id]?.actors.includes(who)&&
    known(s,who,id).some(r=>r.how==='親歷'||r.how==='通知'))
}
// 往來簿和集團頁共用本人具名的反映。其他人有沒有先行反映不能從按鈕或回覆推知。
function reported(s:Society,d:Deal,who:Actor){
  return d.links.some(id=>s.book.facts[id]?.kind==='正式反映'&&known(s,who,id).some(r=>r.how==='親歷'))
}
function complaint(s:Society,d:Deal,who:Actor){
  const source=proof(s,d,who),id=reportId(d,who)
  if(!source||s.book.facts[id]||reported(s,d,who))return false
  const actors=[who,unit('受理機關')]
  const text='向受理機關具名反映「'+d.target.label+'」的往來，提交本人經手的材料，等候核查。'
  record(s,{id,kind:'正式反映',at:s.w.t,text,actors,links:[source],attachments:[source],place:regionKey(d.target.place),
    subject:d.actor,work:d.target.work,deal:d.id,issue:'利益交換'},actors)
  d.reported??=id
  d.links.push(id)
  if(who===officer(d.actor))d.revision++
  return true
}
// 委託只改變主動提醒。當事人實際收到的信件和發生日期一直保留在往來紀錄中。
function remind(s:Society,id:string,important:boolean){
  if(s.w.player===null||!('orders' in s)||!('log' in s))return
  const g=s as Game,mode=g.orders.人際
  if(mode==='委託日常'||mode==='重點親議'&&!important)return
  const entry=known(s,officer(s.w.player),id).find(r=>r.how==='通知'||r.how==='親歷')
  if(entry)note(g,'立場變動',entry.text)
}
function retire(s:Society,c:Circle,d:Deal,reason:string){
  const row=c.pacts[d.id]
  if(!row)return
  const actors=[c.partner,...row.officers.map(officer),...(row.kin?[row.kin]:[])]
  const text='「'+d.target.label+'」'+reason+'。先前的款項和約定仍分別留存。'
  record(s,{id:exit(d),kind:'停止互助',at:s.w.t,text,actors,links:[join(d)]},actors)
  delete c.pacts[d.id]
}

// 約定當事人、實際引介者及自行參與協議的家屬才列入。秘密代付、單純同僚或認識介紹人都不算。
export function recruit(s:Society,d:Deal){
  const who=officer(d.actor),{t}=s.w,groups=s.blocs.groups
  let c=groups[d.partner]
  const prior=c?.pacts[d.id]
  if(d.reported||d.recused||['拒絕','失約','迴避','撤回'].includes(d.stage)){
    if(!c||!prior)return
    if(d.stage==='失約'&&!d.reported){
      const peer=prior.officers.find(id=>id!==d.actor&&id!==s.w.player&&duty(s,id))
      const reporter=peer===undefined?d.partner:officer(peer)
      const risk=peer===undefined?(d.paid?62:28):s.w.people[peer].integrity
      if(roll(s.w.seed,d.actor,d.at,873,100)<risk)complaint(s,d,reporter)
    }
    retire(s,c,d,d.stage==='失約'?'未能履約，互助關係中斷':'不再相互聲援')
    reindex(s,c)
    return
  }
  if(!d.partner.startsWith('firm:')||!['已約定','結清'].includes(d.stage)||s.book.facts[exit(d)])return
  const source=d.agreed
  if(!source||!d.links.includes(source)||s.book.facts[source]?.kind!=='達成約定')return
  const signed=(id:Actor)=>known(s,id,source).some(k=>k.how==='親歷'||k.how==='通知')
  if(!signed(who)||!signed(d.partner))return
  const officers=prior?.officers??[d.actor]
  if(!prior&&d.broker!==undefined&&d.broker!==d.actor&&signed(officer(d.broker)))officers.push(d.broker)
  const spouse=s.families[d.actor]?.spouse?.officer
  const relative=d.benefit.startsWith('kin:')||spouse!==undefined&&d.benefit===officer(spouse)
  const kin=prior?prior.kin:relative&&signed(d.benefit)&&!officers.map(officer).includes(d.benefit)?d.benefit:undefined
  const stage=[d.stage,d.paid,d.intervention,d.outcome].join('|')
  if(prior?.stage===stage)return
  if(!prior){
    const actors=[d.partner,...officers.map(officer),...(kin?[kin]:[])]
    const text='就「'+d.target.label+'」約定互通消息。人事與施政仍由各自的任職機關決定。'
    record(s,{id:join(d),kind:'結盟',at:t,text,actors,links:[source],office:tenure(s.w,s.w.people[d.actor])},actors)
  }
  c??=groups[d.partner]={partner:d.partner,first:d.id,pacts:{},members:{},until:0,serial:0}
  const row:Pact={id:d.id,officers,kin,last:t,stage,previous:prior?.previous}
  // 前後各有獨立約定，履約後本人與付款方才建立長期聯繫。介紹人只能看見自己參與的部分。
  if(!row.previous&&d.stage==='結清'&&!d.refunded&&d.paid&&d.intervention){
    const previous=Object.values(c.pacts).findLast(r=>{
      if(r.id===d.id||!r.officers.includes(d.actor)||t-r.last>=144)return false
      const first=deal(s,r.id)
      return first&&first.stage==='結清'&&first.actor===d.actor&&first.at<d.at&&first.paid&&first.intervention&&
        !first.reported&&!first.refunded&&!first.recused
    })
    if(previous){
      row.previous=previous.id
      const actors=[who,c.partner],id='bloc:link:'+d.id
      const text='「'+d.target.label+'」再次履約，企業願意繼續牽線。若另有參與人爭取支持，優先次序仍會調整。'
      record(s,{id,kind:'長期互助',at:t,text,actors,links:['bloc:join:'+previous.id,join(d),d.paid]},actors)
      remind(s,id,false)
    }
  }
  c.pacts[d.id]=row
  c.favored??=d.actor
  reindex(s,c)
}

// 一家企業只協調一份政治聲援。換人後原先的受援者就失去這項優先，不因此改寫已付的金錢。
function preferred(s:Society,c:Circle,excluded?:number){
  let best:number|undefined,score=-Infinity
  for(const key in c.members){
    const id=+key
    if(id===excluded||!duty(s,id))continue
    const p=s.w.people[id],row=c.pacts[c.members[id]],d=deal(s,row.id)
    if(!d||d.reported||d.recused)continue
    const help=s.network?.help[c.favored??-1]?.[id]
    const previous=row.previous&&c.pacts[row.previous]?deal(s,row.previous):undefined
    const repeated=d.actor===id&&!d.refunded&&previous&&!previous.refunded&&!previous.reported
    const value=p.grade+Math.floor(p.ambition/20)+(d.actor===id?2:0)+(d.intervention?2:0)+(repeated?2:0)+
      (d.stage==='結清'?2:0)+(row.kin?1:0)+(help&&help[1]&&s.w.t-help[2]<=48?2:0)+
      (c.favored===id?2:0)-Math.floor((s.w.t-row.last)/24)
    if(value>score){score=value;best=id}
  }
  return best
}
function shift(s:Society,c:Circle,next:number,voluntary:boolean){
  const old=c.favored,{t}=s.w
  if(old!==next){
    const members=old===undefined?[next]:[old,next]
    const actors=[c.partner,...members.map(officer)]
    const links=[...new Set(members.map(id=>'bloc:join:'+c.members[id]))]
    const id='bloc:shift:'+c.first+':'+c.serial
    const text=(old===undefined?'企業決定':s.w.people[old].name+'原有的聲援改為')+'優先支持'+s.w.people[next].name+'一年。'
    record(s,{id,at:t,kind:'改換支持',actors,links,text},[c.partner])
    c.serial++
    // 分別通知各人自己的安排。另一方沒有同意介紹時，信上不寫姓名及其所涉交易。
    if(old!==undefined)inform(s,id,officer(old),'通知',lostSupport,c.partner)
    inform(s,id,officer(next),'通知',supportFor(t+24),c.partner)
    if(!voluntary)remind(s,id,old===s.w.player)
    if(voluntary||old===undefined)delete c.rift
    else c.rift={by:old,against:next,until:t+24}
  }
  c.favored=next
  c.until=t+24
}
// 只在既有參與人中尋找接續者。受教紀錄、交接及另一方的同意缺一不可。
function successor(s:Society,c:Circle,leader:number){
  const {t,people}=s.w,p=people[leader]
  if(!p.departure||p.departure.at>t||p.seat!==null||p.death||!['退休','提前退休','卸任','辭職'].includes(p.departure.reason))return
  const link=p.links.findLast(([at,k,id])=>{
    if(at>p.departure!.at||t-at>144||k!=='指導'&&k!=='推薦'||!c.members[id]||
      !duty(s,id)||relatedOfficer(s,id,p.id)||people[id].integrity>=85)return false
    if(!people[id].links.some(([when,kind,other])=>other===p.id&&at===when&&
      (k==='推薦'?kind==='獲薦':kind==='受教')))return false
    const row=deal(s,c.members[id])
    return row&&!row.refunded&&!row.reported&&!row.recused&&
      roll(s.w.seed,id,t,877,100)<Math.min(90,people[id].ambition+Math.floor(p.trust/3))
  })
  if(!link)return
  const next=link[2],actors=[officer(next),c.partner]
  const text=people[next].name+'接受企業邀請，接續舊日帶教者卸任後的聯絡。職位仍須按正常程序考察。'
  record(s,{id:'bloc:succession:'+c.first+':'+c.serial,at:t,kind:'接續互助',actors,text,
    links:[...new Set([c.members[leader],c.members[next]].map(id=>'bloc:join:'+id))]},actors)
  return next
}
function viewOf(s:Society,c:Circle,from:number,to:number){
  if(!c.members[from]||!c.members[to]||from===to||relatedOfficer(s,from,to))return 0
  if(c.rift?.by===from&&c.rift.against===to&&c.rift.until>s.w.t)return from===s.w.player?0:-1
  if(c.favored!==to)return 0
  const old=s.network?.help[from]?.[to]
  if(old?.[3]!==undefined&&old[3]>s.w.t)return -1
  // 沒有實際協辦的交情時，謹慎的成員仍可保留意見。
  if(s.w.people[from].integrity>=85&&(!old||!old[1]||s.w.t-old[2]>48))return 0
  return 1
}
export function blocSpeaker(s:Society,from:number,to:number){
  const keys=s.blocs?.byOfficer[from]
  const opinion=personalView(s,from,to)
  if(!opinion&&(!keys?.length||!s.blocs.byOfficer[to])||!duty(s,from)||!duty(s,to)||
    sponsor(s.w,s.w.people[to],s.w.t)===from)return 0
  if(opinion<0)return -1
  let value=0
  for(const key of keys??[])value+=viewOf(s,s.blocs.groups[key]!,from,to)
  return Math.sign(value)||opinion
}
export function blocSupport(s:Society,id:number,seat:number,excluded?:readonly number[]){
  const keys=s.blocs?.byOfficer[id],target=s.w.seats[seat],p=s.w.people[id]
  const observers=s.blocs?.views?.[id]
  if(!keys?.length&&!observers||!target||target.closedAt!==undefined&&target.closedAt<=s.w.t||!duty(s,id)||!mayHold(p,s.w.t))return 0
  const recommended=sponsor(s.w,p,s.w.t)
  const views=new Map<number,number>()
  function qualified(by:number){
    if(by===id||by===recommended||excluded?.includes(by))return false
    const role=duty(s,by)
    return role&&sameOffice(role,target)&&role.grade>=target.grade&&(role.chief||role.committee||role.field===target.field)&&
      !businessExcluded(s,by,target.place,target.field)&&(!s.w.national||!conflictsInNomination(s.w,target,by,excluded))
  }
  for(const key of keys??[]){
    const c=s.blocs.groups[key]!
    if(c.favored!==id&&c.rift?.against!==id)continue
    for(const person in c.members){
      const by=+person
      if(!qualified(by))continue
      views.set(by,(views.get(by)??0)+viewOf(s,c,by,id))
    }
  }
  for(const person in observers){
    const by=+person
    if(!qualified(by))continue
    const opinion=personalView(s,by,id)
    if(opinion<0||opinion&&!views.get(by))views.set(by,opinion)
  }
  let value=0
  for(const v of views.values())value+=Math.sign(v)
  return Math.sign(value)
}

// 僅巡查有協議的集團。換職時資格即時重驗，關係則保留到解約、六年未往來或當事人離世。
export function blocsTick(s:Society){
  const {t,people,player}=s.w,b=s.blocs
  if(t%6||(b.through??-Infinity)>=t)return
  if(b.views&&t%24===0)for(const id in b.views){
    const row=b.views[+id]
    for(const by in row)if(row[+by].until<=t)delete row[+by]
    if(!Object.keys(row).length)delete b.views[+id]
  }
  for(const c of Object.values(b.groups)){
    if(!c)continue
    let changed=false
    for(const row of Object.values(c.pacts)){
      const d=deal(s,row.id)
      if(!d)throw Error('互助紀錄缺少原約定。')
      const dead=people[d.actor]?.death
      if(d.reported||d.recused||d.stage==='失約'||t-row.last>=144||dead&&dead.at<=t){
        retire(s,c,d,t-row.last>=144?'多年未再聯絡，原來的結盟已散':'停止相互聲援')
        changed=true
      }
    }
    if(changed)reindex(s,c)
    if(c.rift&&c.rift.until<=t)delete c.rift
    const leader=c.favored
    if(leader===undefined||!duty(s,leader)||c.until<=t){
      const handover=leader===undefined?undefined:successor(s,c,leader)
      const next=handover??preferred(s,c)
      if(next!==undefined)shift(s,c,next,handover!==undefined)
    }
    const favored=c.favored
    if(favored===undefined||!duty(s,favored))continue
    const rival=people[favored].links.slice(-8).findLast(([at,kind,id])=>kind==='競逐'&&t-at<6&&c.members[id])?.[2]
    if(rival===undefined||!duty(s,rival))continue
    const d=deal(s,c.members[rival])!
    const actors=[officer(rival),officer(favored),c.partner]
    const id='bloc:rift:'+c.first+':'+t
    const text=people[rival].name+'與'+people[favored].name+'競逐職缺，雙方的聲援安排暫停一年。'
    record(s,{id,kind:'內部分歧',at:t,text,actors,links:[join(d)]},[c.partner])
    for(const who of [officer(rival),officer(favored)])
      inform(s,id,who,'通知',suspendedSupport,c.partner)
    remind(s,id,true)
    c.rift={by:rival,against:favored,until:t+24}
    if(rival!==player&&roll(s.w.seed,rival,t,874,100)<people[rival].integrity-30&&complaint(s,d,officer(rival))){
      retire(s,c,d,'不再相互聲援')
      reindex(s,c)
    }
  }
  b.through=t
}

const notes:Record<BlocAction['mode'],string>={
  探詢近況:'請企業轉達回覆。對方可以保留其他人的安排。',
  爭取聲援:'爭取一年內優先支持你的人事與施政提議。仍須具備資格並通過表決。',
  讓出聲援:'請對方將原先給你的支持轉給其他參與人，可能影響本人的下次考察。',
  停止互助:'退出這次結盟。已收付款項和公務責任仍須另行處理。',
  具名反映:'向受理機關提交你實際經手的材料，停止這次互助。由機關另行核查。'
}
function attended(g:Game,d:Deal){
  const id=me(g).id
  return (d.actor===id||d.broker===id)&&known(g,officer(id),join(d)).some(k=>k.how==='親歷')
}
function choices(g:Game,d:Deal):Option[]{
  const t=g.w.t,p=me(g),who=officer(p.id)
  if(g.ended||p.death||detained(p,t)||!attended(g,d))return []
  const serving=p.seat!==null&&mayServe(p,t)
  const active=!known(g,who,exit(d)).some(r=>r.how==='親歷')
  const recent=known(g,who,quarter(d,who,t)).some(r=>r.how==='親歷')
  return modes.filter(mode=>(serving||personalBloc(mode))&&(mode==='具名反映'?!reported(g,d,who):active)).map(mode=>({
    id:mode,title:mode,detail:notes[mode],
    disabled:recent&&!personalBloc(mode)?'本季已與這家企業商議過。':undefined
  }))
}
const unavailable=()=>Error('目前無法就此事接洽。')
export function blocAction(g:Game,a:BlocAction){
  const d=deal(g,a.id),p=me(g),who=officer(p.id),{t}=g.w
  if(!d||!choices(g,d).some(o=>o.id===a.mode&&!o.disabled))throw unavailable()
  const c=g.blocs.groups[d.partner]
  if(a.mode==='具名反映'){
    if(!complaint(g,d,who))throw unavailable()
    if(c?.pacts[d.id]){retire(g,c,d,'停止相互聲援');reindex(g,c)}
    note(g,'具名反映',g.book.facts[reportId(d,who)].text)
    return
  }
  if(!c?.pacts[d.id]||!c.pacts[d.id].officers.includes(p.id))throw unavailable()
  if(a.mode==='停止互助'){
    retire(g,c,d,'由'+p.name+'提出停止互助')
    reindex(g,c)
    note(g,'停止互助',g.book.facts[exit(d)].text)
    return
  }
  const peer=preferred(g,c,p.id),asked=a.mode==='爭取聲援',others=a.mode==='讓出聲援'
  const actors=[who,d.partner],id=quarter(d,who,t)
  const rift=c.rift&&c.rift.until>t&&(c.rift.by===peer&&c.rift.against===p.id||c.rift.by===p.id&&c.rift.against===peer)
  const willing=peer!==undefined&&!relatedOfficer(g,p.id,peer)&&!rift&&duty(g,p.id)&&
    g.w.people[peer].integrity<85&&roll(g.w.seed,p.id,Math.floor(t/6),875,100)<(d.stage==='結清'?82:58)
  let next:number|undefined,reply:string
  if(peer===undefined||!willing||others&&c.favored!==p.id)reply='對方沒有承諾出面，也未透露其他安排。'
  else{
    const other=g.w.people[peer]
    actors.push(officer(peer))
    if(asked||others){
      next=asked?p.id:peer
      reply=asked?other.name+acceptedSupport:'雙方同意改由'+other.name+sharedSupport
    }else reply=other.name+'同意聯絡，願意在職權範圍內聽取意見，未承諾投票。'
  }
  const text='「'+d.target.label+'」'+a.mode+'。'+reply
  record(g,{id,at:t,kind:'互助商議',text,actors,links:[join(d)]},[who,d.partner])
  if(next!==undefined){
    shift(g,c,next,true)
    c.pacts[d.id].last=t
  }
  note(g,'互助商議',text)
}
export function blocsView(g:Game){
  const who=officer(me(g).id)
  // 只讀本人親歷的商議及收件原文。不可直接按企業實際優先人選和續約期限更新畫面。
  const plans=new Map<Actor,{publicUntil:number;support:string}>()
  const letters=Object.keys(g.book.heard[who]??{}).filter(id=>id.startsWith('bloc:'))
    .flatMap(id=>known(g,who,id).map(k=>({k,source:g.book.facts[id]}))).sort((a,b)=>a.k.at-b.k.at)
  for(const {k,source} of letters){
    const publicUntil=source.at+24
    const firm=k.how==='通知'?k.by:k.how==='親歷'&&source.kind==='互助商議'?
      source.actors.find(a=>a.startsWith('firm:')):undefined
    if(!firm)continue
    if(k.text===lostSupport){
      // 主動讓出和收到終止來信會在同一期發生，仍須列出本人答應讓出的期間。
      const agreed=plans.get(firm)
      if(agreed?.publicUntil!==publicUntil||!agreed.support.startsWith('你已同意讓出'))plans.delete(firm)
      continue
    }
    const text=k.text===suspendedSupport?'職缺競逐中，聲援暫停':
      k.text===supportFor(publicUntil)||k.text.endsWith(acceptedSupport)?'對方曾答應優先聲援你':
      k.text.endsWith(sharedSupport)?'你已同意讓出優先聲援':''
    if(text)plans.set(firm,{publicUntil,support:text+'，'+date(publicUntil)+' 期滿。不保證表決結果。'})
  }
  const items=g.deals.rows.filter(d=>attended(g,d)).reverse().map(d=>{
    const counterparty=g.finance.traders.find(x=>x.id===d.partner)??g.enterprise.firms.find(x=>x.id===d.partner)
    const entry=known(g,who,join(d)).find(k=>k.how==='親歷')!
    const stop=known(g,who,exit(d)).find(k=>k.how==='親歷')
    const plan=plans.get(d.partner)
    const show=!stop&&plan&&plan.publicUntil>g.w.t
    if(show)plans.delete(d.partner)
    return {id:d.id,partner:counterparty?.name??'往來企業',title:d.target.label,date:date(entry.at),
      active:!stop,publicUntil:show?plan.publicUntil:undefined,support:show?plan.support:undefined,
      text:stop?date(stop.at)+' · '+stop.text:entry.text,options:choices(g,d)}
  })
  // 知情文字是唯一畫面來源。集團成員、其他人的票向、真實支持額與未送達的舉報均不列出。
  const history:RecordLine[]=letters.reverse().map(({k,source})=>({date:date(k.at),text:k.text,
    kind:k.how==='親歷'||k.how==='通知'&&source.actors.includes(who)?source.kind:k.how}))
  return {items,history}
}
export type BlocsView=ReturnType<typeof blocsView>
