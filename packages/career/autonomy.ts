import {personalView} from './blocs.ts'
import {appointmentBoard,conflictsInContest} from './council.ts'
import {propose,requestedAmount,type Deal,type Proposal} from './deals.ts'
import {drawEvent,family,knownOriginal,officer,relative,tenure,type Fact} from './events.ts'
import {pressure,rates} from './family.ts'
import {contractor,contractorId} from './finance.ts'
import {targets,type RequestTarget} from './influence.ts'
import {relatedOfficer} from './interests.ts'
import type {Game} from './life.ts'
import {activeRegions,conflicts,holder,index,local,regionKey,sameOffice,type Person} from './officials.ts'
import type {Society} from './society.ts'
import {roll,year} from './time.ts'

// 只排新接洽。履約、支付、調職失權與違約由共用流程依當期事實處理。
function current(s:Society,id:number){
  const {w}=s,p=w.people[id]
  return p&&p.id!==w.player&&p.seat!==null&&(!w.national||p.supervision?.at!==w.t)&&
    holder(w,w.seats[p.seat],false)===p?p:undefined
}
// 讀已核定的本地成果及具名的原分工。核撥、退回、單純接班驗收都不推定成績。
function outcome(s:Society,f:Fact){
  if(f.kind==='反映追責')return -1
  if(f.kind==='反映澄清')return 0
  if(f.subject===undefined||!f.office)return
  const g=s as Game,at=tenure(s.w,s.w.people[f.subject],f.at)
  if(!at||at.holder!==f.office.holder||at.from!==f.office.from||at.seat!==f.office.seat||at.tour!==undefined)return
  const [,file,part]=f.id.split('-')
  if(f.kind==='成效查驗'){
    const d=g.directives?.[Number(file)]
    if(d?.evidence[Number(part)]!==f.id||d.local!==f.subject)return
    const row=d.changes.findLast(a=>a.at===f.at&&regionKey(a.place)===f.place)
    if(row)return Math.sign(row.after-row.before)
  }else if(f.kind==='省級驗收'){
    const o=g.province?.projects[Number(file)]
    if(o?.evidence[Number(part)]!==f.id||o.due>f.at||f.at-at.from<12||regionKey(o.place)!==f.place)return
    if(o.state==='達標'||o.state==='未達標')return o.state==='達標'?1:-1
  }
}
function responds(s:Society,p:Person,q:Person,f:Fact,change:number){
  const help=s.network?.help[p.id]?.[q.id]
  const close=!!help&&help[1]>0&&help[2]<=f.at&&help[2]>=f.at-48&&(help[3]??0)<=f.at
  const wary=p.goal==='安穩任滿'||p.integrity>=75
  if(f.kind==='反映追責')return wary||!close&&p.integrity>=50
  const rival=p.links.slice(-12).some(([at,k,id])=>k==='競逐'&&id===q.id&&at<=f.at&&f.at-at<48)
  const expert=p.goal==='專業深耕'&&p.field===q.field
  if(change<0)return wary||rival||expert
  return !rival&&(close||expert||p.goal==='培養後進'&&p.grade>=q.grade||p.goal==='爭取主政'&&p.ambition>=65)
}
// 案件收件、傳聞與未證實的指控一律不改立場。只消費本期待分流的原件，保留給原有查案流程。
// 對同一人的同一件事只留一份短期意見，期滿自動失效。未收件的同事和家人不連帶變動。
function respond(s:Society){
  const {w,book,blocs}=s
  for(const source of book.signals){
    const f=book.facts[source]
    if(!f||f.subject===undefined||f.at>w.t||f.at<w.t-1||
      !['成效查驗','省級驗收','反映追責','反映澄清'].includes(f.kind))continue
    const q=w.people[f.subject]
    if(!q||q.death)continue
    const change=outcome(s,f)
    if(change===undefined)continue
    for(const who of f.actors){
      if(!who.startsWith('officer:')||who===officer(q.id))continue
      const p=current(s,Number(who.slice(8)))
      if(!p||relatedOfficer(s,p.id,q.id)||!knownOriginal(s,who,source))continue
      const prior=blocs.views?.[q.id]?.[p.id]
      if(prior?.source===source)continue
      const held=prior&&book.facts[prior.source]?.kind==='反映追責'&&prior.until>w.t
      if(f.kind==='反映澄清'){
        if(held&&f.links?.includes(prior.source))delete blocs.views![q.id][p.id]
        continue
      }
      if(!change||held&&f.kind!=='反映追責'||!responds(s,p,q,f,change))continue
      const views=blocs.views??={}
      const peers=views[q.id]??={}
      peers[p.id]={source,until:f.at+(f.kind==='反映追責'?48:24),stance:change>0?1:-1}
    }
  }
}
function occupied(d:Deal,t:number){
  // 已經手的工程可能比約定更晚驗收，不能因原約到期而把尚待結案的承諾當成空檔。
  return d.at>t-12||d.finished===undefined&&(!!d.intervention||t<d.until)
}
function colleague(s:Society,p:Person,avoid?:number){
  const {w}=s,t=w.t,seat=w.seats[p.seat!]
  const available=(id:number)=>{
    if(id===p.id||id===avoid||conflicts(w,p.id,id))return
    if(w.national&&(relatedOfficer(s,p.id,id)||personalView(s,id,p.id)<0||
      (s.network?.help[id]?.[p.id]?.[3]??0)>t))return
    return current(s,id)
  }
  // 除同地同事外，須有實際提攜、共事或政治承諾，不能借用玩家名冊。
  const pledges=w.council?.promises??[]
  const pledge=pledges.findLast(v=>v.from<=t&&v.until>=t&&(v.by===p.id||v.peer===p.id))
  if(pledge){
    const colleague=available(pledge.by===p.id?pledge.peer:pledge.by)
    if(colleague)return colleague
  }
  for(let n=p.links.length-1;n>=0&&n>=p.links.length-12;n--){
    const [at,kind,id]=p.links[n]
    if(at>t||at<t-144||kind==='競逐')continue
    const colleague=available(id)
    if(colleague)return colleague
  }
  const seats=index(w).byPlace[seat.place]
  if(!seats.length)return
  const candidate=seats[roll(w.seed,p.id,t,930,seats.length)]
  if(w.national&&!sameOffice(seat,candidate))return
  const id=candidate.person
  return id===null?undefined:available(id)
}

function previousPartner(s:Society,p:Person,prior:Deal|undefined){
  const t=s.w.t
  if(prior&&prior.at>=t-144&&prior.stage==='結清'){
    return s.finance.traders.find(x=>x.id===prior.partner)?.place
  }
  // 調任者仍可能在舊任地接到請託，不因此取得當地職權。
  const term=p.terms.findLast(q=>q.to!==undefined&&q.to<=t&&q.to>=t-144)
  return term&&s.w.seats[term.seat].place
}

function contact(s:Society,p:Person,target:RequestTarget,prior?:Deal){
  const {w}=s,t=w.t,f=s.families[p.id],y=year(t)
  const draw=(channel:number,max=100)=>roll(w.seed,p.id,t,channel,max)
  const [base,living]=rates(t)
  const need=pressure(f)+(f.cash<2*base?15:0)+(f.children.length?5:0)
  const promise=w.council?.promises.some(v=>v.by===p.id&&v.from<=t&&t<=v.until)
  const motive=(83-p.integrity)/3+(p.ambition-55)/10+need/10+(promise?5:0)
  const source=previousPartner(s,p,prior)
  const peer=colleague(s,p,target.person)
  // 牽線人須自行同意。本人曾受提攜不代表對方願意替他承擔風險。
  const familiar=w.national&&peer&&(s.network?.help[peer.id]?.[p.id]||
    p.links.slice(-12).some(([at,kind,id])=>kind!=='競逐'&&id===peer.id&&at<=t&&at>=t-144)||
    w.council?.promises.some(v=>v.from<=t&&v.until>=t&&
      (v.by===p.id&&v.peer===peer.id||v.by===peer.id&&v.peer===p.id)))
  const willingness=familiar&&peer?(peer.ambition-peer.integrity)/3+
    (peer.goal==='安穩任滿'?-12:peer.goal==='培養後進'&&peer.grade>p.grade?7:0):0
  const broker=peer&&draw(931)<(promise?55:24)+willingness?peer.id:undefined
  const place=source!==undefined&&draw(932)<35?source:
    broker!==undefined&&draw(933)<45?w.seats[w.people[broker].seat!].place:target.place
  // 與 propose 的預設付款方使用同一商戶鍵。尚未接洽時不預建帳戶。
  const party=contractorId(place),trader=s.finance.traders.find(a=>a.id===party)
  const market=trader?(trader.leverage-50)/12+(trader.trust-50)/10-(trader.cash<2*base?18:0):0
  // 年代差別與接洽機率是劇本估算。查案尺度和未告知的外部材料不會改變此處的抽樣。
  const chance=(y<1988?27:y<1993?32:37)+motive+market+(prior?.stage==='結清'?7:0)
  if(draw(934)>=chance)return

  const started:Deal['started']=broker!==undefined?'同僚引介':
    f.spouse&&draw(935)<12+need/3?'家屬牽線':draw(936)<26+2*motive?'本人提出':'對方接洽'
  const form:Deal['form']=started==='家屬牽線'&&draw(937)<68?'代付':
    target.kind==='人事推薦'&&draw(938)<55?'承諾':draw(939)<(y<1988?46:25)?'實物':'現金'
  const benefit=form==='代付'?relative(p.id,'父親'):form==='實物'||started==='家屬牽線'?family(p.id):officer(p.id)
  const demand:Deal['demand']=form==='現金'&&p.retire>t&&p.retire-t<48&&draw(950)<30?'離任後給付':
    form==='承諾'||draw(940)<(started==='本人提出'?32:59)?'事成酬謝':'先付款'
  const scale=1+p.grade+draw(941,8)+(target.kind==='工程驗收'?3:0)
  const cents=form==='代付'?living*3:form==='承諾'?0:requestedAmount(s,p.id,target,trader??contractor(s,place),Math.round(base*scale/4))
  const proposal:Proposal={actor:p.id,place,target,started,benefit,demand,form,cents,...(broker===undefined?{}:{broker})}
  propose(s,proposal)
}

// 接洽只追加。依原件建立當事人索引，重讀時從原有往來重建，不另存一套人物記憶。
const histories=new WeakMap<Deal[],{size:number;byActor:Map<number,Deal[]>}>()
function history(rows:Deal[],id:number){
  let ix=histories.get(rows)
  if(!ix){
    ix={size:0,byActor:new Map()}
    histories.set(rows,ix)
  }
  for(;ix.size<rows.length;ix.size++){
    const d=rows[ix.size],list=ix.byActor.get(d.actor)
    if(list)list.push(d)
    else ix.byActor.set(d.actor,[d])
  }
  return ix.byActor.get(id)??[]
}
// 工程與同輪人事各按原案去重。設備可另年再借，已拒絕或撤回的當年請求不換人選重送。
function instance(q:RequestTarget,t:number){
  if(q.kind==='工程驗收')return 'work/'+q.work
  if(q.kind==='人事推薦')return 'seat/'+q.seat+'/'+q.since
  return 'equipment/'+regionKey(q.place)+'/'+q.field+'/'+year(t)
}
function preference(s:Society,p:Person,choices:RequestTarget[],past:Deal[]){
  const {w}=s
  const tried=new Set(past.filter(d=>d.at<=w.t).map(d=>instance(d.target,d.at)))
  const kinds=['工程驗收','人事推薦','資源分配'] as const
  return drawEvent(w,p.id,4113,kinds.map(kind=>{
    const weight=kind==='工程驗收'||kind==='人事推薦'&&p.goal==='培養後進'?2:1
    const items=choices.filter(q=>q.kind===kind).flatMap(q=>{
      const key=instance(q,w.t)
      if(tried.has(key))return []
      const field=q.seat===undefined?q.field:w.seats[q.seat].field
      return [{id:key+'/'+(q.person??''),weight:p.goal==='專業深耕'&&field===p.field?2:1,value:q}]
    })
    return {id:kind,weight,items}
  }))
}
function consider(s:Society,p:Person,vacancy?:number){
  const {w}=s,t=w.t
  if(!current(s,p.id))return
  const past=history(s.deals.rows,p.id),prior=past.findLast(d=>d.at<=t)
  if(prior&&occupied(prior,t))return
  // 同一人可同時出現在兩份名冊，按實際出缺席位選案，不能透過熟人替自己推薦。
  const choices=targets(s,p.id).filter(q=>q.person!==w.player&&q.person!==p.id&&
    (vacancy===undefined||q.seat===vacancy))
  if(!choices.length)return
  if(w.national){
    const target=preference(s,p,choices,past)
    if(target)contact(s,p,target,prior)
    return
  }
  const work=choices.filter(q=>q.kind==='工程驗收')
  const pool=work.length&&roll(w.seed,p.id,t,942,100)<50?work:choices
  const target=pool[roll(w.seed,p.id,t,943,pool.length)]
  contact(s,p,target,prior)
}

// 每地每年輪到一季，從機關內分散抽數席。抽到空缺、無權、未受理均不補足件數。
function localOpportunity(s:Society,place:number){
  const {w}=s,t=w.t,seats=index(w).byPlace[place]
  if(!seats.length)return
  const offset=roll(w.seed,place,t,944,seats.length)
  const count=Math.min(8,seats.length)
  let lead:Person|undefined,best=-Infinity
  for(let i=0;i<count;i++){
    const seat=seats[(offset+Math.floor(i*seats.length/count))%seats.length]
    const p=holder(w,seat,false)
    if(!p||p.id===w.player)continue
    const rank=p.grade>=(local(place)?2:4)
    const score=roll(w.seed,p.id,t,945,29)+(rank?17:0)+(seat.party?0:12)+(seat.chief?8:0)
    if(score>best){lead=p;best=score}
  }
  if(lead)consider(s,lead)
}

function appointmentOpportunity(s:Society){
  const {w}=s,t=w.t
  if(!w.pending.length||roll(w.seed,0,t,946,100)>=20)return
  const vacancies=w.pending.filter(id=>{
    const c=w.seats[id].opening?.contest
    return c&&c.since<=t&&t<c.decision&&c.winner===undefined
  })
  if(!vacancies.length)return
  const seat=w.seats[vacancies[roll(w.seed,0,t,947,vacancies.length)]]
  const contest=seat.opening!.contest!,candidates=contest.candidates.map(c=>c.id)
  const voters=appointmentBoard(w,seat).filter(p=>p.id!==w.player&&
    (w.national?!conflictsInContest(w,contest,p.id):!candidates.some(id=>id===p.id||conflicts(w,p.id,id))))
  if(voters.length)consider(s,voters[roll(w.seed,seat.id,t,948,voters.length)],seat.id)
}
export function autonomousDeals(s:Society){
  const {w,deals}=s,t=w.t
  if(deals.autonomyAt!==undefined&&deals.autonomyAt>=t)return
  if(w.national)respond(s)
  if(t%6===1)for(const district of activeRegions(w)){
    if(roll(w.seed,district.id,year(t),949,4)===Math.floor(t%24/6))localOpportunity(s,district.id)
  }
  appointmentOpportunity(s)
  deals.autonomyAt=t
}
