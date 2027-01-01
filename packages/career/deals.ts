import {z} from 'zod'
import {recruit} from './blocs.ts'
import {openMeeting} from './council.ts'
import {connections} from './interests.ts'
import {delegated,officeAssistant} from './orders.ts'
import {family,inform,known,knownOriginal,officer,record,relative,tenure,unit,type Actor,type Tenure} from './events.ts'
import {money,moneyFlow,pressure,rates} from './family.ts'
import {contractor,medicalCost,paymentCapacity,reimburse,settleBill,transfer,type Trader} from './finance.ts'
import {refundBlock,trackRefund} from './proceeds.ts'
import {authority,intervene,recuseNomination,recuseWork,resolveRequests,targets,type RequestTarget} from './influence.ts'
import {dealProgress,requestWindow,witnessed} from './dealStatus.ts'
import {story} from './works.ts'
import {type Game,enqueue,note} from './life.ts'
import {holder,index,regionKey} from './officials/regions.ts'
import {detained,mayServe} from './officials/model.ts'
import {home,hooks,me,meet,town,type Society} from './society.ts'
import {age,date,limit,roll,year,ym} from './time.ts'

const forms=['現金','代付','實物','承諾'] as const
const timings=['先付款','事成酬謝','離任後給付'] as const
const answers=['婉拒','報告迴避','反映線索','接受','還價','履行','關說','退還','撤回','查明','默許'] as const
export type Deal={
  id:string;actor:number;partner:Actor;benefit:Actor;broker?:number
  at:number;until:number;office?:Tenure;target:RequestTarget
  started:'本人提出'|'對方接洽'|'家屬牽線'|'同僚引介'
  form:typeof forms[number];cents:number;demand:typeof timings[number]
  stage:'接洽'|'議價'|'已約定'|'拒絕'|'失約'|'結清'|'迴避'|'撤回'
  links:string[];paid?:string;disclosed?:string;recused?:string;refunded?:string
  intervention?:string;outcome?:string;reported?:string;denied?:string
  disposition?:string;success?:boolean;signedBy?:number
  agreed?:string;proposed?:string;revision:number;talks:number;finished?:number;next:number
  impersonated?:string;checked?:string;tolerated?:string
  presented?:string
  basis?:{at:number;scope:number;contract?:Actor;direct:boolean;prior:number;capacity:number;ceiling:number}
}
export type Proposal=Pick<Deal,'actor'|'target'|'form'|'benefit'|'cents'|'demand'|'started'|'broker'>&{
  place:number;partner?:Actor;impersonate?:boolean
}
export type DealWorld={
  rows:Deal[];serial:number;active:number[];autonomyAt?:number;nextCall?:number
  exclusions?:Record<number,{target:RequestTarget;until:number}[]>
}
export const newDeals=():DealWorld=>({rows:[],serial:0,active:[]})
const id=z.string().min(1).max(128)
export const dealSchema=z.strictObject({
  type:z.literal('deal'),mode:z.enum(['提議',...answers]),id,version:z.int().nonnegative(),
  partner:id.optional(),benefit:id.optional(),broker:z.int().nonnegative().optional(),
  form:z.enum(forms).optional(),cents:z.int().min(0).max(5_000_000_000).optional(),demand:z.enum(timings).optional()
})
export type DealAction=z.infer<typeof dealSchema>
const denied=()=>Error('這項往來的條件已變動或未取得授權，請重新核對。')
const actor=(d:Deal)=>officer(d.actor)
const inGame=(s:Society):s is Game=>s.w.player!==null&&'kin' in s
const player=(s:Society,d:Deal):s is Game=>inGame(s)&&s.w.player===d.actor
const negotiating=(g:Game)=>!g.ended&&me(g).seat!==null&&mayServe(me(g),g.w.t)
const employer=(s:Society,d:Deal)=>s.finance.traders.find(c=>c.id===d.partner)!
const offer=(d:Deal)=>d.form==='承諾'?'日後引薦':d.form+' '+money(d.cents)+' · '+(d.demand==='先付款'?'先給付':d.demand)
const parties=(d:Deal)=>[...new Set([actor(d),d.partner,...(d.broker===undefined?[]:[officer(d.broker)])])]
export function dealFact(s:Society,d:Deal,kind:string,text:string,people=parties(d),links=d.links.slice(-1)){
  const id=d.id+'/e'+d.links.length,original={id,kind,text,at:s.w.t,actors:people,links,
    subject:d.actor,work:d.target.work,deal:d.id,...(kind==='正式反映'?{issue:'利益交換' as const}:{}),
    ...(kind==='達成約定'&&d.demand==='離任後給付'?{conduct:{deferred:true}}:{}),
    place:regionKey(d.target.place),...(people.includes(actor(d))?{office:tenure(s.w,s.w.people[d.actor])}:{})}
  if(!record(s,original,people))throw denied()
  d.links.push(id)
  return id
}
function announce(s:Society,d:Deal,text:string){
  if(!player(s,d)||!witnessed(s,d))return
  note(s,'往來',employer(s,d).name+' · '+text,d.broker)
}
function finish(s:Society,d:Deal,stage:Deal['stage']){
  d.stage=stage
  d.finished=s.w.t
  d.revision++
  recruit(s,d)
}
function report(s:Society,d:Deal,text:string,source:Actor){
  if(d.reported)return
  d.reported=dealFact(s,d,'正式反映',text,[source,unit('受理機關')])
}
// 歷年結清的交易才可能使對方加碼。別人的承諾、已退的原款和單純認識不計。
// 工程取實際承攬額，其他事項用本局當年設備批次或人事資源估值。估值本身不入帳。
function scopeOf(s:Society,actor:number,r:RequestTarget){
  const v=r.work===undefined?undefined:s.works[r.work],contract=v?.contract
  if(contract)return {scope:contract.cents,contract:contract.firm}
  const p=s.w.people[actor],[base]=rates(s.w.t)
  const batches=r.kind==='資源分配'?10+p.grade*6:r.kind==='人事推薦'?6+(s.w.seats[r.seat!]?.grade??0)*3:Math.max(12,(v?.cost??1)*3)
  return {scope:base*batches}
}
function quote(s:Society,d:Pick<Deal,'actor'|'target'>,trader:Trader,direct:boolean){
  const p=s.w.people[d.actor],t=s.w.t,y=year(t),[base]=rates(t)
  const {scope,contract}=scopeOf(s,d.actor,d.target)
  const prior=s.deals.rows.filter(x=>x.actor===d.actor&&x.partner===trader.id&&x.stage==='結清'&&
    !x.refunded&&x.at>=t-144&&x.at<=t).length
  const scale=y<1988?.19:y<1993?.32:y<2000?.55:y<2008?.78:1
  const seat=p.seat===null?undefined:s.w.seats[p.seat]
  const mandate=direct?1+(seat?.chief ? .18 : 0):.2
  const established=1+Math.min(3,prior)*.13
  const share=contract===trader.id ? .072+p.grade*.009 : contract ? .003 : d.target.kind==='人事推薦' ? .35 : .6
  const budget=scope*scale*mandate*share*established
  const capacity=paymentCapacity(s,trader)
  const ceiling=Math.floor(Math.min(capacity,trader.cash*.4,Math.max(base*(3+p.grade*5+Math.floor(trader.trust/10)),budget)))
  return {at:t,scope,contract,direct,prior,capacity,ceiling}
}
// 自治和向本人來訪共用。一般小額沿用原來的商議幅度，重大交易也受實際付款能力所限。
export function requestedAmount(s:Society,actor:number,target:RequestTarget,c:Trader,initial:number){
  const t=s.w.t,p=s.w.people[actor],a=authority(s,{actor,target} as Deal)
  const q=quote(s,{actor,target},c,a.direct)
  const draw=roll(s.w.seed,actor,t,894,100)
  const opportunity=(q.contract===c.id?28:3)+p.grade+Math.min(18,q.prior*6)
  const amount=year(t)>=1993&&draw<opportunity?
    Math.max(initial,Math.round(q.ceiling*(20+roll(s.w.seed,p.id,t,895,71))/100)):initial
  return Math.min(amount,q.ceiling)
}
function willing(s:Society,d:Deal){
  const p=s.w.people[d.actor],trader=employer(s,d),t=s.w.t
  const broker=d.broker===undefined?null:s.w.people[d.broker]
  const ability=authority(s,d)
  d.basis=quote(s,d,trader,ability.direct)
  if(!ability.direct&&!ability.lobby||d.basis.capacity<d.cents||broker&&(broker.seat===null||!mayServe(broker,t)))return '拒絕'
  if(inGame(s)){
    const relative=s.kin.people.find(k=>k.id===d.benefit)
    if(relative&&(relative.dead!==undefined||relative.trust<48))return '拒絕'
  }
  const max=d.basis.ceiling
  const score=trader.trust+(ability.direct?24:1)+(broker?7:0)+(d.demand==='事成酬謝'?12:0)-Math.floor(d.cents/Math.max(1,max)*16)
  const reaction=roll(s.w.seed,p.id,d.at,876+d.talks,100)
  if(broker&&broker.integrity>=80&&reaction<62||d.cents>max*8||score+32<reaction)return '拒絕'
  if(max>0&&d.talks<2&&(score<reaction||d.cents>max)&&d.form!=='承諾'&&d.form!=='代付')return '還價'
  return d.cents<=max?'接受':'拒絕'
}
function pay(s:Society,d:Deal,secret=false){
  if(d.paid)return true
  // 經手結果可晚於死亡日，保留既有給付，不再補發財物或兌現引薦。
  if((s.w.people[d.actor].death?.at??Infinity)<=s.w.t)return false
  const trader=employer(s,d)
  if(paymentCapacity(s,trader)<d.cents)return false
  const id=d.id+'/paid',text=trader.name+'交付'+offer(d)+'。'
  const source={subject:d.actor,work:d.target.work,deal:d.id}
  const payment={...source,id,from:d.partner,cents:d.cents,text,benefit:d.benefit,links:d.links.slice(-1),
    witnesses:[d.benefit,...(secret?[]:[actor(d)]),...(trader.account?[trader.account.manager]:[])]}
  if(d.form==='承諾'){
    const peers=index(s.w).byPlace[trader.place].filter(seat=>seat.grade>=s.w.people[d.actor].grade)
      .flatMap(seat=>{
        const person=holder(s.w,seat,false)
        return person&&person.id!==d.actor&&person.id!==s.w.player?[person]:[]
      })
    if(!peers.length)return false
    const peer=peers[roll(s.w.seed,d.actor,d.at,884,peers.length)]
    const text=trader.name+'兌現引薦承諾，介紹認識'+peer.name+'。後續任用仍須另經考察。'
    d.paid=dealFact(s,d,'政治引薦',text,[...parties(d),officer(peer.id)])
    if(player(s,d))meet(s,peer.id,'企業引薦',3)
    return true
  }else if(d.form==='代付'&&player(s,d)){
    if(!settleBill(s,id,d.benefit,d.cents,trader,secret,payment.links,source))return false
  }else if(!transfer(s,{...payment,
      to:d.form==='代付'?unit('醫院'):d.form==='實物'?unit('供貨行'):d.benefit,
      kind:d.form==='代付'?'第三方代付':d.form==='實物'?'收受財物':'利益款項'}))return false
  d.paid=id
  d.links.push(id)
  if(player(s,d)&&d.form==='實物'){
    const h=s.holdings,t=s.w.t,number=++h.serial
    h.items.push({id:'lot-'+number,number,product:'郵票收藏',at:t,price:d.cents,value:d.cents,
      region:regionKey(trader.place),account:d.benefit,valued:t,events:[id],
      titles:[{id,at:t,shares:[{owner:d.benefit,percent:100}]}]})
  }
  return true
}
function agree(s:Society,d:Deal){
  const alreadyPaid=!!d.paid
  const p=s.w.people[d.actor],t=s.w.t
  // 指定收款人只是提議，不能替親屬簽約。已私下收下的款項另按其本人的原件處理。
  if(player(s,d)&&!d.paid){
    const kin=s.kin.people.find(k=>k.id===d.benefit)
    if(kin&&(kin.dead!==undefined||kin.trust<48||kin.agreement&&kin.agreement.until>t&&kin.trust<65)){
      d.denied=dealFact(s,d,'拒絕',kin.name+'不同意收受這筆利益，未訂立約定。',[kin.id,actor(d)])
      finish(s,d,'拒絕')
      return announce(s,d,'受益人拒絕，原條件終止。')
    }
  }
  d.agreed=dealFact(s,d,'達成約定',offer(d)+'，答應就「'+d.target.label+'」提供協助。',[...new Set([...parties(d),d.benefit])])
  d.stage='已約定'
  d.revision++
  d.next=d.target.kind==='人事推薦'?t:t+1
  if(d.demand==='先付款'&&!pay(s,d)){
    dealFact(s,d,'違約','約定的利益未能交付。')
    finish(s,d,'失約')
    announce(s,d,'對方無法履約，未收到款項。')
    return
  }
  if(d.broker!==undefined&&player(s,d))meet(s,d.broker,'共同參與請託',2)
  p.integrity=limit(p.integrity-1)
  recruit(s,d)
  // 名單可能先於請託形成。只提醒本人仍有權表態的這一輪，不能重開已收到或已辦的議案。
  if(d.target.kind==='人事推薦'&&s.w.national&&player(s,d)&&s.orders.人事==='重點親議'&&
      (s.w.council?.mode??'重點親議')==='重點親議'&&witnessed(s,d)&&knownOriginal(s,actor(d),d.agreed)&&
      !requestWindow(s,d.target,d.until).closed&&authority(s,d).direct){
    const seat=s.w.seats[d.target.seat!],contest=seat.opening!.contest!
    if(!contest.consult&&seat.person===null&&(seat.closedAt??Infinity)>t&&s.w.pending.includes(seat.id))
      openMeeting(s.w,seat,contest,hooks(s,()=>{}),true)
  }
  announce(s,d,(d.paid&&player(s,d)?(alreadyPaid&&d.form==='代付'?'家人已受益，原代付 '+money(d.cents)+'，本次不再收款。':received(s,d)):'尚未交付。')+'「'+d.target.label+'」尚未經手，可從辦公桌或「往來簿」辦理。')
}
function negotiate(s:Society,d:Deal){
  const response=willing(s,d)
  const t=s.w.t,c=employer(s,d)
  if(response==='接受')return agree(s,d)
  if(response==='還價'){
    d.stage='議價'
    d.cents=Math.max(1,Math.min(Math.floor(d.cents*.78),d.basis!.ceiling))
    d.demand='事成酬謝'
    d.revision++
    dealFact(s,d,'還價',c.name+'回覆，改為'+offer(d)+'。')
    announce(s,d,'對方提出新條件，'+offer(d)+'。')
  }else{
    d.denied=dealFact(s,d,'拒絕','對方沒有接受條件。')
    c.trust=limit(c.trust-7)
    const broker=d.broker!==undefined?s.w.people[d.broker]:null
    if(broker&&broker.integrity>=80||roll(s.w.seed,d.actor,t,882,100)>88)
      report(s,d,'對方向主管機關反映曾有人索取利益。',broker?officer(broker.id):c.id)
    finish(s,d,'拒絕')
    announce(s,d,'對方拒絕並疏遠。往來原件仍然保留。')
  }
}

// 個人的參與自知情後另行記錄。親屬先前受益不使官員成為付款原件的在場人。
function approach(s:Society,d:Deal){
  const source=d.started==='本人提出'?'主動索求':'請託'
  d.proposed=dealFact(s,d,source,d.started+' · '+d.target.label+'，'+offer(d)+'。')
  if(d.paid){
    if(!knownOriginal(s,actor(d),d.paid))inform(s,d.paid,actor(d),'告知',s.book.facts[d.paid].text,d.partner)
    d.disclosed=dealFact(s,d,'知情','當面核對先前的醫療代付款。',[actor(d),d.partner],[d.paid,d.proposed])
  }
  d.next=s.w.t
  // 家人已先收下代付款。若告知時已離任或停職，照實通知並婉拒，不能趁機答應舊職請託。
  if(player(s,d)&&!negotiating(s))return decline(s,d,'婉拒')
  if(d.started==='本人提出')negotiate(s,d)
  else if(player(s,d))invitation(s,d)
}
export function propose(s:Society,a:Proposal):Deal|undefined{
  const {w,deals}=s,t=w.t,p=w.people[a.actor]
  if(!p||!s.locals[a.place]||!s.locals[a.target.place]||!mayServe(p,t)||a.target.person===p.id||
    !Number.isSafeInteger(a.cents)||a.cents<0||(a.form==='承諾')!==(a.cents===0)||
    (a.broker!==undefined&&(!w.people[a.broker]||a.broker===p.id||a.broker===w.player||a.broker===a.target.person)))return
  const company=a.partner?s.finance.traders.find(x=>x.id===a.partner&&x.place===a.place):contractor(s,a.place)
  if(!company||excluded(s,p.id,a.target)||deals.active.some(i=>{
    const d=deals.rows[i]
    return d.actor===p.id&&d.finished===undefined&&d.proposed&&sameTarget(d.target,a.target)
  }))return
  const {place:_place,impersonate,...input}=a
  const number=deals.rows.filter(d=>d.actor===p.id&&d.at===t).length
  const d:Deal={...input,partner:company.id,target:{...a.target},id:'deal-'+p.id+'-'+t+'-'+number,at:t,until:t+36,
    office:tenure(w,p),stage:'接洽',links:[],revision:1,talks:0,next:t}
  const right=authority(s,d)
  if(!right.direct&&!right.lobby)return
  if(player(s,d)&&!eligibleBenefits(s,d.form).some(o=>o.id===d.benefit))return
  if(impersonate&&(a.started!=='家屬牽線'||a.form!=='代付'||a.demand!=='先付款'||!d.benefit.startsWith('kin:')))return
  d.basis=quote(s,d,company,right.direct)
  deals.serial++
  deals.active.push(deals.rows.push(d)-1)
  if(impersonate)d.impersonated=dealFact(s,d,'親屬冒名','家人未獲授權，向企業聲稱本人已答應協助。',[d.benefit,company.id],[])
  if(a.started==='家屬牽線'&&a.form==='代付'&&a.demand==='先付款'&&pay(s,d,true)){
    d.next=t+2
  }else approach(s,d)
  return d
}
function sameTarget(a:RequestTarget,b:RequestTarget){
  return a.kind===b.kind&&a.place===b.place&&a.seat===b.seat&&a.since===b.since&&a.field===b.field&&a.work===b.work
}
function excluded(s:Society,id:number,target:RequestTarget){
  return s.deals.exclusions?.[id]?.some(a=>s.w.t<a.until&&sameTarget(a.target,target))
}
// 只取公示案由，不從隱情、密件、其他官員的投票或實測結果推斷前景。
function requestBrief(g:Game,r:RequestTarget,lobbyId?:number){
  const work=r.work===undefined?undefined:g.works[r.work]
  const name=r.person===undefined?'':g.w.people[r.person].name
  const subject=work?story(work).issue+' 對方希望工程可以附條件通過驗收，仍須完工查驗。':
    r.kind==='人事推薦'?'對方希望你在本輪選任中替'+name+'遞交任職推薦。提名、投票及推薦參加培訓都不能代替這份意見，到任後才算辦成。':
    '對方希望優先使用'+r.field+'部門的公用設備。辦成將支出 4 點地方財力，增加用工，也會排擠公共服務。'
  const direct=work?'簽具附條件驗收意見':r.kind==='人事推薦'?'提交'+name+'的任職推薦':'簽請優先調用'+r.field+'設備'
  const lobby='請'+(lobbyId===undefined?'熟人':g.w.people[lobbyId].name)+'過問'+(work?'工程驗收':r.kind==='人事推薦'?name+'的任職推薦':'設備調度')
  return {subject,direct,lobby}
}
function invitation(g:Game,d:Deal){
  const company=employer(g,d),a=authority(g,d)
  const notice=d.paid&&knownOriginal(g,actor(d),d.paid)
  const explain=notice?date(notice.at)+' 得知，'+notice.text+(refunded(g,d)?
    '已由共同帳退還原付款人，不能再接受這次請託。':'本人尚未答應。婉拒或報告迴避都不會自動退款，須另由共同帳退還原付款人。'):'此刻未收受利益。'
  const urgent=d.paid||d.form==='承諾'||d.target.kind!=='資源分配'||d.cents>=rates(g.w.t)[0]*2||
    d.benefit!==actor(d)||d.started==='家屬牽線'||d.broker!==undefined||connections(g,d.actor).related(d.partner)
  if(!urgent&&g.orders.人際==='委託日常'){
    const agent=officeAssistant(g,id=>id===d.target.person||connections(g,id).related(d.partner))
    if(agent){
      decline(g,d,'婉拒',agent.id)
      delegated(g,'人際',d.id,officer(agent.id),agent.name+'代為婉拒「'+d.target.label+'」的請託，未作承諾。',[d.denied!])
      return
    }
  }
  if(!urgent&&g.orders.人際==='重點親議'){
    announce(g,d,'提出'+offer(d)+'，希望'+d.target.label+'。可在「往來」回覆，逾期不接受。')
    return
  }
  const key='contact-'+d.id+'-'
  const why=d.paid?'家人已受益，拒絕、迴避及返還都須本人決定。':
    d.form==='承諾'?'涉及引薦承諾，不能由同事代答。':d.target.kind!=='資源分配'?d.target.kind+'請託須本人處理。':
    d.cents>=rates(g.w.t)[0]*2?'金額已達兩個月基準薪資，超過日常婉拒範圍。':
    urgent?'涉及引介或關聯利益，不能由同事代答。':
    g.orders.人際==='委託日常'?'本期沒有可代為婉拒的合資格同事。':'你選擇了人際往來逐案親議。'
  const after=notice?[
    {id:key+'check',title:'找家人核對經過',detail:'查明是誰開口、是否有人借用你的名義。暫不接受，日後可從往來簿答覆。'},
    {id:key+'return',title:'婉拒並退還代付款',detail:'退還原付款人，保留收據、退款日和來往紀錄。',risk:'退款不會刪除原收據。',
      confirm:'立即從共同帳退還 '+money(d.cents)+' 並拒絕這次請託。'},
    {id:key+'tacit',title:'默許家人保留利益',detail:'向家人表明可以留下這筆代付。你沒有承諾替對方辦事，表態仍有紀錄。',
      confirm:'本人將留下知情後同意保留代付款的紀錄，日後可另行查核。'}
  ]:[]
  const {subject,direct,lobby}=requestBrief(g,d.target,a.lobbyId)
  const timing=requestWindow(g,d.target,d.until)
  const route=[a.direct&&direct,a.lobby&&lobby].filter(Boolean).join('或')
  enqueue(g,'利益往來',company.name+'託人來談',d.target.label+'。'+subject+' '+explain+' '+a.reason,[
    {id:key+'no',title:'婉拒請託',detail:'不答應、不介入，留下對方接洽的紀錄。'},
    {id:key+'report',title:'報告並迴避',detail:'向主管說明本次接洽，退出這項公務。'},
    ...after,
    {id:key+'wait',title:'保留談話，稍後再議',detail:notice?'可從往來簿查明經過、反映線索或依權限退款。':'打開「往來」可還價、反映線索或拒絕。'},
    {id:key+'yes',title:'答應條件',confirm:'答應後即記下雙方約定。事後拒絕或退款，仍保留已作的承諾。',
      detail:'留下雙方約定，尚未經手公務。'+(notice?'已受益的部分另行處理。':d.demand==='先付款'?'當場核對能否交付，按實收記帳。':d.demand==='離任後給付'?'原職交接後才核對給付。':'事成後才核對給付。'),
      next:route?'到辦公桌或往來簿「'+route+'」，辦理時需 1 個時段及 2 點精力。':'暫無可行途徑。'}
  ],[{key:'offer',label:'利益條件',value:offer(d)},{key:'beneficiary',section:'position',label:'受益人',value:beneficiary(g,d)},
    {key:'authority',label:'辦理權限',value:a.label},{key:'deadline',label:'辦理期限',value:timing.due===undefined?timing.closed!:
      '最晚於 '+date(timing.due)+' 經手 · '+timing.limit},{key:'reason',section:'reason',label:'親答原因',value:why}])
  const letter=g.agenda.at(-1)!
  letter.topic=d.target.kind
  if(notice)letter.notified=true
  letter.values={企業名稱:company.name,請託標的:d.target.label}
}
// 收款與來文可能分屬不同半月。再次核對目前知情、時效、已退款與受益人資格。
function contact(g:Game,id:string){
  const d=g.deals.rows.find(row=>id.startsWith('contact-'+row.id+'-')&&witnessed(g,row))
  if(!d||d.finished!==undefined)return
  const prefix='contact-'+d.id+'-'
  if(d.presented&&d.stage==='已約定'&&g.w.t>(me(g).departure?.at??Infinity)&&me(g).seat===null&&
    !detained(me(g),g.w.t)&&!me(g).death&&!d.paid&&d.success&&d.demand==='離任後給付')
    return {d,can:(key:string)=>key===prefix+'decline'||key===prefix+'receive'&&
      paymentCapacity(g,employer(g,d))>=d.cents&&eligibleBenefits(g,d.form).some(b=>b.id===d.benefit)}
  if(d.stage!=='接洽')return
  const modes=allowed(g,d)
  if(!modes.includes('婉拒'))return
  return {d,can:(key:string)=>key===prefix+'no'||key===prefix+'wait'||
    key===prefix+'check'&&modes.includes('查明')||key===prefix+'tacit'&&modes.includes('默許')||
    key===prefix+'return'&&modes.includes('退還')&&d.form==='代付'&&home(g).cash>=d.cents||
    key===prefix+'report'&&modes.includes('報告迴避')||key===prefix+'yes'&&modes.includes('接受')}
}
export function contactReply(g:Game,choices:Game['agenda'][number]['options']){
  const q=contact(g,choices[0].id)
  if(!q)return
  const {d}=q
  return choices.filter(o=>q.can(o.id)).map(o=>{
    if(o.id.endsWith('-return'))return {...o,cost:moneyFlow('共同帳',home(g).cash,-d.cents)}
    if(o.id.endsWith('-receive'))return {...o,income:benefitText(g,d,true)}
    // 對方可能付不出或家屬拒收。答應條件本身不保證收到任何利益。
    if(o.id.endsWith('-yes')&&!d.paid)return {...o,forecast:benefitText(g,d,false)}
    return o
  })
}
export function dealResolve(g:Game,id:string){
  const q=contact(g,id)
  if(!q?.can(id))throw denied()
  const {d}=q
  if(id.endsWith('-wait'))announce(g,d,'已保留談話。從「往來」查看原案及可回覆條件。')
  else if(id.endsWith('-check'))checkPayment(g,d)
  else if(id.endsWith('-tacit'))tolerate(g,d)
  else if(id.endsWith('-return')){sendBack(g,d);decline(g,d,'婉拒')}
  else if(id.endsWith('-receive'))settle(g,d,true,'交回原職後，當面確認按在職時的約定收款。')
  else if(id.endsWith('-decline'))decline(g,d,'撤回')
  else if(id.endsWith('-yes'))agree(g,d)
  else decline(g,d,id.endsWith('-report')?'報告迴避':'婉拒')
}
function checkPayment(g:Game,d:Deal){
  const who=actor(d),k=g.kin.people.find(k=>k.id===d.benefit)!
  const text=k.name+'說明先前由'+employer(g,d).name+'代付。'+(d.impersonated?
    '當時沒有取得你的同意，卻借用你的名義答應幫忙。':'當時由家人自行決定，沒有替你承諾。')
  const links=[d.paid!]
  if(d.impersonated){
    links.push(d.impersonated)
    inform(g,d.impersonated,who,'告知',g.book.facts[d.impersonated].text,k.id)
    k.trust=limit(k.trust-4)
  }
  d.checked=dealFact(g,d,'核對代付',text,[k.id,who],links)
  d.revision++
  announce(g,d,text+'本次未作承諾，原款仍可另行退還。')
}
function tolerate(g:Game,d:Deal){
  d.tolerated=dealFact(g,d,'默許保留','本人得知代付款後，向家人表示同意保留利益，沒有答應介入公務。',
    [actor(d),d.benefit],[d.paid!,d.disclosed!])
  finish(g,d,'拒絕')
  announce(g,d,'沒有答應公務請託，另已向家人表示同意保留代付款。')
}
function decline(s:Society,d:Deal,answer:'婉拒'|'報告迴避'|'撤回',agent?:number){
  const c=employer(s,d)
  if(answer==='報告迴避'){
    d.recused=dealFact(s,d,'申報迴避','主動申報與'+c.name+'的往來，迴避「'+d.target.label+'」。',
      [actor(d),unit('主管機關')],d.links.slice())
    if(d.target.kind==='工程驗收')recuseWork(s,d.actor,d.target.work!,d.recused)
    else{
      const avoid=s.deals.exclusions??={}
      avoid[d.actor]=[...(avoid[d.actor]??[]).filter(a=>a.until>s.w.t),{target:{...d.target},until:d.until}]
      if(d.target.kind==='人事推薦')recuseNomination(s.w,d.actor,d.target.seat!,d.target.since!)
    }
    finish(s,d,'迴避')
  }else{
    const by=agent===undefined?'':s.w.people[agent].name+'受託'
    d.denied=dealFact(s,d,answer,by+'對「'+d.target.label+'」'+(answer==='婉拒'?'婉拒請託。':'撤回原先承諾。'),
      agent===undefined?parties(d):[...parties(d),officer(agent)])
    finish(s,d,answer==='婉拒'?'拒絕':'撤回')
  }
  c.trust=limit(c.trust-(d.agreed?9:2))
  announce(s,d,answer+'。'+(d.paid&&!d.refunded?(d.form==='代付'?'家人已受益。尚未退款，可從共同帳退還原付款人。':
    '已發生的利益仍有紀錄，需另行處理。'):''))
}
function settle(s:Society,d:Deal,success:boolean,reason:string){
  const c=employer(s,d)
  const available=!player(s,d)||eligibleBenefits(s,d.form).some(b=>b.id===d.benefit)
  const prior=d.paid
  const met=success&&!!d.agreed&&!d.refunded&&(!!d.paid||available&&pay(s,d))
  if(met&&c.account&&!c.account.markets.includes(d.target.place)){
    c.account.markets.push(d.target.place)
    dealFact(s,d,'跨區往來',c.name+'透過這次履約建立外地業務聯繫，未取得其他地區的公務權限。')
  }
  c.trust=limit(c.trust+(met?6:-9))
  const text=reason+(met?'約定結清。':success?'對方未按約給付。':'原約未能兌現。')
  dealFact(s,d,met?'履約':'違約',text)
  if(!met&&d.agreed&&d.paid&&!d.refunded&&c.trust<46&&roll(s.w.seed,d.actor,d.at,883,100)<45)
    report(s,d,'請託方反映收取利益後未按約辦事。',c.id)
  finish(s,d,met?'結清':'失約')
  announce(s,d,text+(met&&!prior&&player(s,d)?received(s,d):''))
}
function received(g:Game,d:Deal){
  if(d.form==='承諾')return '已獲引薦。'
  if(d.form==='代付')return '已代付 '+money(d.cents)+'。'
  if(d.form==='實物')return '收到郵票收藏，估值 '+money(d.cents)+'。'
  return (d.benefit===actor(d)?'本人帳':d.benefit===family(d.actor)?'共同帳':beneficiary(g,d)+'的家屬帳')+'實收 '+money(d.cents)+'。'
}
function presentAfterExit(s:Society,d:Deal){
  const p=s.w.people[d.actor],t=s.w.t
  if(p.death)return settle(s,d,false,'交付前當事人已故。')
  if(!p.departure||p.seat!==null||p.departure.at>=t||detained(p,t))return
  if(!player(s,d))return settle(s,d,true,'在職期間經手，交接後按原約核對。')
  if(s.agenda.some(e=>e.options[0]?.id==='contact-'+d.id+'-decline'))return
  const c=employer(s,d),key='contact-'+d.id+'-'
  const text=c.name+'帶來'+date(d.at)+'談及的'+offer(d)+'。原職已交接，這次只核對交付。'
  d.presented??=dealFact(s,d,'退離後接洽',text,parties(d),[d.agreed!,d.outcome!])
  enqueue(s,'利益往來',c.name+'來兌現在任時的約定',text,[
    {id:key+'decline',title:'拒絕收款',detail:'撤回約定，企業不付款。原先在職時的經手紀錄保留。'},
    {id:key+'receive',title:'按原約收下',detail:'留下退離後實際收付的憑證。原職權並未恢復。',
      confirm:'按在職時的約定收下 '+money(d.cents)+'，付款憑證可與原約及簽辦紀錄相互核對。'}
  ],[{key:'original',label:'原案',value:d.target.label},{key:'offer',label:'利益條件',value:offer(d)},
    {key:'beneficiary',section:'position',label:'受益人',value:beneficiary(s,d)},{key:'handover',label:'交接日期',value:date(p.departure.at)}])
  s.agenda.at(-1)!.values={企業名稱:c.name}
}
function decide(s:Society,d:Deal){
  const {w}=s,p=w.people[d.actor],f=s.families[d.actor]
  const risk=p.integrity*0.68+roll(w.seed,p.id,d.at,885,60)
  const gain=p.ambition*.48+Math.min(20,Math.round(d.cents/rates(w.t)[0]*6))+pressure(f)/4+employer(s,d).trust*.42
  if(!d.agreed){
    if(risk>gain+12){
      if(risk>gain+55)report(s,d,'如實反映曾受請託。',actor(d))
      return decline(s,d,risk>gain+38?'報告迴避':'婉拒')
    }
    if(d.stage==='議價'||d.started!=='本人提出')agree(s,d)
  }
  if(d.stage!=='已約定')return
  if(risk>gain+23)return decline(s,d,'撤回')
  const a=authority(s,d)
  if(a.direct||a.lobby)intervene(s,d,a.direct)
  d.next=s.w.t+2
  recruit(s,d)
}
export function progressDeals(s:Society){
  resolveRequests(s)
  const {deals,w}=s,t=w.t,keep:number[]=[]
  for(const i of deals.active){
    const d=deals.rows[i]
    if(d.finished!==undefined)continue
    if(!d.intervention&&excluded(s,d.actor,d.target)){
      decline(s,d,'報告迴避')
      continue
    }
    if(d.outcome){
      if(d.success&&d.demand==='離任後給付'&&!d.paid){
        presentAfterExit(s,d)
        if(d.finished===undefined)keep.push(i)
        continue
      }
      settle(s,d,!!d.success,s.book.facts[d.outcome].text)
      continue
    }
    if(d.intervention){keep.push(i);continue}
    if(t>=d.until||w.people[d.actor].death!==undefined){
      if(d.agreed)settle(s,d,false,'原約未及履行。')
      else decline(s,d,'婉拒')
      continue
    }
    if(t>=d.next){
      if(!d.proposed)approach(s,d)
      if(!player(s,d)&&d.finished===undefined)decide(s,d)
    }
    if(d.finished===undefined)keep.push(i)
  }
  deals.active=keep
}
export function incoming(g:Game){
  const {w,deals}=g,t=w.t,p=me(g)
  if(t<g.joined+30||t%24!==7||deals.nextCall===t||g.ended||g.agenda.length||
    !mayServe(p,t)||p.seat===null||p.retire<=t||deals.active.some(i=>deals.rows[i].actor===p.id&&!deals.rows[i].outcome))return
  deals.nextCall=t
  if(roll(w.seed,p.id,t,889,100)>=25+3*p.grade)return
  const r=targets(g,p.id)
  if(!r.length)return
  const target=r[roll(w.seed,p.id,t,890,r.length)]
  const patient=g.kin.people.find(k=>k.dead===undefined&&k.role==='父親')
  // 私下墊款由當事家屬接受，不由官員的清廉值決定。家計吃緊時較可能接受，
  // 願意事先商議、已有退還或婉拒經驗則較保守。此處不產生本人已知或同意的紀錄。
  const f=home(g),need=f.cash<medicalCost(g)||!!f.unpaid
  const discussed=patient?.agreement&&patient.agreement.from<=t&&t<patient.agreement.until&&patient.trust>=45
  const refused=patient&&deals.rows.some(d=>d.actor===p.id&&d.benefit===patient.id&&d.form==='代付'&&
    d.at>=t-144&&d.at<t&&(d.refunded||d.denied||d.recused))
  const chance=35+(need?8:0)-(discussed?24:patient&&patient.trust>=78?8:0)-(refused?16:0)
  const help=patient&&target.kind!=='人事推薦'&&roll(w.seed,p.id,t,891,100)<chance
  const form=help?'代付':target.kind==='人事推薦'?'承諾':'現金'
  const benefit=help?patient.id:officer(p.id)
  const c=contractor(g,target.kind==='工程驗收'?target.place:town(g))
  const cents=help?medicalCost(g):form==='承諾'?0:requestedAmount(g,p.id,target,c,rates(w.t)[0]*(1+roll(w.seed,p.id,t,892,4)))
  // 同一筆未變更的條件，在原任期內已經明確婉拒或退還就不再來訪。
  if(deals.rows.some(d=>d.actor===p.id&&d.partner===c.id&&d.benefit===benefit&&d.form===form&&d.cents===cents&&
    d.office?.from===p.terms.at(-1)?.from&&sameTarget(d.target,target)&&(d.denied||d.recused||d.refunded||d.tolerated)))return
  propose(g,{actor:p.id,place:c.place,target,form,benefit,cents,demand:help?'先付款':'事成酬謝',
    started:help?'家屬牽線':'對方接洽',impersonate:!!help&&!discussed&&roll(w.seed,p.id,t,893,100)<(need?50:25)})
}

function eligibleBenefits(g:Game,form:Deal['form']){
  const self={id:officer(me(g).id),label:'本人'},common={id:family(me(g).id),label:'共同帳'}
  if(form==='承諾'||form==='實物')return [self]
  const kin=g.kin.people.filter(k=>k.dead===undefined&&age(k.birth,g.w.t)>=18&&k.role!=='前配偶')
    .map(k=>({id:k.id,label:k.role+' '+k.name}))
  return form==='代付'?kin:[self,common,...kin]
}
function beneficiary(g:Game,d:Deal){
  if(d.benefit===actor(d))return '本人'
  if(d.benefit===family(d.actor))return '共同帳'
  const k=g.kin.people.find(k=>k.id===d.benefit)
  return k?k.role+' '+k.name:'家屬'
}
// 只在本人可見的答覆中試算。家屬的私人餘額不隨給付揭露。
function benefitText(g:Game,d:Deal,confirmed:boolean){
  const f=home(g)
  const who=d.benefit===actor(d)?'本人帳':d.benefit===family(d.actor)?'共同帳':beneficiary(g,d)+'的家屬帳'
  if(d.form==='承諾')return '事成後對方可能引薦，任用另議。'
  if(d.form==='代付')return '若獲支付，由對方代付 '+money(d.cents)+'，不增加存款。'
  if(d.form==='實物')return '若交付，郵票收藏估值 '+money(d.cents)+'。'
  if(confirmed&&d.benefit===actor(d))return moneyFlow(who,f.arrangement!.own,d.cents)
  if(confirmed&&d.benefit===family(d.actor))return moneyFlow(who,f.cash,d.cents)
  return (confirmed?'':'若交付，')+who+' +'+money(d.cents)
}
function brokers(g:Game){
  return g.circle.flatMap(row=>{
    const p=g.w.people[row.id]
    if(row.times<1||row.last<g.w.t-48||row.respect<35||p.seat===null||p.death)return []
    return [{id:row.id,name:p.name}]
  })
}
function companies(g:Game){
  const places=new Set([town(g),...me(g).terms.map(r=>g.w.seats[r.seat].place)])
  return g.finance.traders.filter(c=>!c.id.startsWith('firm:venture-')&&places.has(c.place)).map(c=>({id:c.id,name:c.name}))
}
function available(g:Game){
  const {deals,w}=g,p=me(g),t=w.t
  if(!negotiating(g))return []
  const active=deals.active.map(i=>deals.rows[i]).filter(d=>d.finished===undefined&&witnessed(g,d))
  return targets(g,p.id).flatMap(target=>{
    if(target.person===p.id)return []
    if(excluded(g,p.id,target)||active.some(d=>sameTarget(d.target,target)))return []
    const {kind,work,seat,person,place,field,since}=target
    const id=[kind,place,work,seat,person,field,since,t].join('-')
    const a=authority(g,{target,actor:p.id} as Deal)
    return [{id,target,route:a.label}]
  })
}
function terms(g:Game,a:DealAction){
  const {form,demand,cents}=a
  if(!form||!demand||cents===undefined||demand==='離任後給付'&&form!=='現金'||form==='代付'&&cents!==medicalCost(g)||
    form==='承諾'&&(cents!==0||demand!=='事成酬謝')||form!=='承諾'&&cents<=0)throw denied()
  const benefit=eligibleBenefits(g,form).find(o=>o.id===a.benefit)?.id
  if(!benefit)throw denied()
  return {form,demand,cents,benefit}
}
function proposeHere(g:Game,a:DealAction){
  const target=available(g).find(o=>o.id===a.id)?.target
  const partner=companies(g).find(c=>c.id===a.partner)?.id
  const broker=a.broker
  if(!target||!partner||a.version!==g.w.t||broker!==undefined&&(!brokers(g).some(row=>row.id===broker)||!mayServe(g.w.people[broker],g.w.t)||target.person===broker))throw denied()
  const c=g.finance.traders.find(x=>x.id===partner)!
  if(!propose(g,{...terms(g,a),actor:me(g).id,started:'本人提出',target,partner,place:c.place,broker}))throw denied()
}
function refunded(g:Game,d:Deal){
  return d.refunded??(d.paid&&g.finance.bills.find(b=>b.id===d.paid)?.refund)
}
function allowed(g:Game,d:Deal,route?:ReturnType<typeof authority>){
  const rows:typeof answers[number][]=[]
  if(g.ended||me(g).death||detained(me(g),g.w.t))return rows
  if(negotiating(g)&&d.finished===undefined&&g.w.t<d.until&&!d.intervention){
    if(d.stage==='接洽'||d.stage==='議價'){
      rows.push('婉拒','報告迴避')
      if(d.form==='代付'&&d.disclosed&&g.kin.people.some(k=>k.id===d.benefit&&k.dead===undefined)){
        if(!d.checked)rows.push('查明')
        if(!refunded(g,d)&&!refundBlock(g,d.paid!,d.actor))rows.push('默許')
      }
      if(!requestWindow(g,d.target,d.until).closed){
        if(!refunded(g,d)&&eligibleBenefits(g,d.form).some(b=>b.id===d.benefit))rows.push('接受')
        if(!d.paid&&d.talks<2)rows.push('還價')
      }
    }else if(d.stage==='已約定'){
      const a=route??(!requestWindow(g,d.target,d.until).closed?authority(g,d):undefined)
      if(a?.direct)rows.push('履行')
      if(a?.lobby)rows.push('關說')
      rows.push('報告迴避','撤回')
    }
  }
  if(d.paid&&!refunded(g,d)&&d.form!=='承諾'&&knownOriginal(g,actor(d),d.paid)&&!refundBlock(g,d.paid,d.actor)){
    if(d.form!=='實物'||g.holdings.items.some(item=>item.events[0]===d.paid&&item.closed===undefined))rows.push('退還')
  }
  // 對方是否已經舉報並非本人可知，只根據本人提交的紀錄決定能否補充。
  if(!d.links.some(id=>g.book.facts[id].kind==='正式反映'&&g.book.facts[id].actors.includes(actor(d))))rows.push('反映線索')
  return rows
}
function sendBack(g:Game,d:Deal){
  const id=d.paid!,text='向'+employer(g,d).name+'退還'+offer(d)+'。原件、原約和後續處理各自保留。'
  const ref=id+'-return'
  if(d.form==='代付')reimburse(g,id)
  else if(d.form==='實物'){
    const item=g.holdings.items.find(item=>item.events[0]===id&&item.closed===undefined)
    if(!item)throw denied()
    const links=[...new Set([id,item.events.at(-1)!])]
    record(g,{id:ref,at:g.w.t,text,actors:[actor(d),d.partner],kind:'退還實物',links},[actor(d),d.partner])
    trackRefund(g,id,ref)
    item.events.push(ref)
    item.closed=g.w.t
    item.titles.push({id:ref,at:g.w.t,shares:[{owner:d.partner,percent:100}]})
  }else{
    const from=d.benefit===actor(d)?actor(d):family(d.actor)
    if(!transfer(g,{id:ref,from,to:d.partner,benefit:d.benefit,cents:d.cents,kind:'退還款項',text,links:[id]}))throw denied()
  }
  if(!d.refunded){
    d.refunded=ref
    d.links.push(ref)
    d.revision++
  }
  announce(g,d,text)
}
export function currentDeal(g:Game,a:DealAction){
  const d=g.deals.rows.find(d=>d.id===a.id&&witnessed(g,d))
  if(!d||d.revision!==a.version||a.mode==='提議'||!allowed(g,d).includes(a.mode))throw denied()
  return d
}
export function dealAction(g:Game,a:DealAction){
  if(a.mode==='提議')return proposeHere(g,a)
  const d=currentDeal(g,a)
  switch(a.mode){
    case '婉拒':case '報告迴避':case '撤回':return decline(g,d,a.mode)
    case '查明':return checkPayment(g,d)
    case '默許':return tolerate(g,d)
    case '反映線索':{
      const id=dealFact(g,d,'正式反映','主動提供關於「'+d.target.label+'」的往來情況。',[actor(d),unit('受理機關')],
        d.links.filter(id=>knownOriginal(g,actor(d),id)))
      d.reported??=id
      d.revision++
      recruit(g,d)
      announce(g,d,'已具名反映線索，待主管機關依程序核對。')
      return
    }
    case '退還':return sendBack(g,d)
    case '還價':{
      Object.assign(d,terms(g,a))
      d.talks++
      dealFact(g,d,'變更條件','重新提議'+offer(d)+'，受益人為'+beneficiary(g,d)+'。')
      negotiate(g,d)
      return
    }
    case '接受':return agree(g,d)
    case '履行':case '關說':{
      const text=intervene(g,d,a.mode==='履行')
      d.revision++
      recruit(g,d)
      announce(g,d,text)
      return
    }
  }
}
// 快轉僅掃描未結案且本人已答應的往來。暫停後仍須由本人決定，不能暗中簽辦。
export function dealAlerts(g:Game){
  const rows:{id:string;target:string;due:number}[]=[]
  if(!negotiating(g)||detained(me(g),g.w.t))return rows
  for(const i of g.deals.active){
    const d=g.deals.rows[i]
    if(d.stage!=='已約定'||d.finished!==undefined||d.intervention||!d.agreed||!witnessed(g,d))continue
    const {due}=requestWindow(g,d.target,d.until)
    if(due!==g.w.t)continue
    const route=authority(g,d)
    if(route.direct||route.lobby)rows.push({id:d.id,target:d.target.label,due})
  }
  return rows
}
export function dealsView(g:Game){
  const p=me(g),f=home(g),[base]=rates(g.w.t),active=negotiating(g)
  // 退還權限與原約是否結束分開核對。只合計本人有原件、可辦理的款項，不把實物估值當成現金。
  let payments=0,cents=0,blocked=0,goods=0
  const rows=g.deals.rows.filter(d=>witnessed(g,d)).map(d=>{
    const receipt=d.paid&&knownOriginal(g,actor(d),d.paid)
    const ref=receipt&&refunded(g,d)
    const adjusted=d.paid&&receipt?refundBlock(g,d.paid,d.actor):undefined
    const ids=ref&&!d.links.includes(ref)?[...d.links,ref]:d.links
    const history=ids.flatMap(id=>known(g,actor(d),id).map(k=>({
      date:date(k.at),kind:k.how==='親歷'?g.book.facts[id].kind:k.how,text:k.text
    })))
    const notice=d.form==='代付'&&receipt
    const stance=d.agreed?'本人曾答應條件。':d.tolerated?'本人默許保留代付，未答應請託。':d.recused?'本人已報告迴避，未答應條件。':
      d.denied?'請託已遭拒絕，未答應條件。':'本人尚未答應條件。'
    const advance=notice?date(notice.at)+' 得知，'+notice.text+' '+stance+
      (ref?'代付款已由共同帳退還原付款人。':adjusted??'尚未退款，須另由共同帳退還原付款人。'):undefined
    const r=d.target,work=r.work===undefined?undefined:g.works[r.work]
    const open=d.finished===undefined
    const timing=open&&!d.intervention?requestWindow(g,r,d.until):undefined
    const permission=timing&&!timing.closed&&active?authority(g,d):undefined
    const brief=requestBrief(g,r,permission?.lobbyId)
    const actions=allowed(g,d,permission)
    const actionable=actions.includes('履行')||actions.includes('關說')
    const route=timing?.closed??(d.outcome&&d.success&&d.demand==='離任後給付'&&!d.paid&&open?
      '已經手，按約待離職交接後再核對是否收款。':d.intervention?'已經手，依實際辦理結果核對。':!open?'':permission?.label??'目前無權介入原公務。')
    const progress=dealProgress(g,d,actionable,route,timing?.closed)
    const people=new Set([r.person,d.broker,permission?.lobbyId].filter((id):id is number=>id!==undefined))
    for(const fact of [d.intervention,d.form==='承諾'?d.paid:undefined]){
      if(!fact||!knownOriginal(g,actor(d),fact))continue
      for(const id of g.book.facts[fact].actors)if(id!==actor(d)&&id.startsWith('officer:'))people.add(Number(id.slice(8)))
    }
    const personal=d.benefit===actor(d),account=personal?'本人帳':'共同帳'
    const available=personal?f.arrangement!.own:f.cash
    const monetary=actions.includes('退還')&&d.form!=='實物'
    const refundBlocked=monetary&&d.cents>available?account+'餘額不足。':undefined
    if(refundBlocked)blocked++
    else if(monetary){payments++;cents+=d.cents}
    else if(actions.includes('退還'))goods++
    const refund=monetary?'尚未退還，須從'+account+'退還 '+money(d.cents)+'。':
      actions.includes('退還')?'仍持有原物，可另行退還。':undefined
    const warning=work?.contract&&work.warned!==undefined&&work.warned<=g.w.t&&d.agreed&&!d.intervention&&
      permission?.direct?
      '工程已有異常報告。親自簽辦將同時簽收警報，未複驗先行投用可能造成事故，經手人須另負責任。':undefined
    return {
      ...progress,...brief,warning,refund,
      refundBlocked,refundCost:monetary?moneyFlow(account,available,-d.cents):undefined,
      expected:actions.includes('接受')&&!receipt?benefitText(g,d,false):undefined,person:r.person,workId:r.work,seat:r.seat,since:r.since,kind:r.kind,
      people:[...people],agreed:!!d.agreed,due:timing?.due,limit:timing?.limit,actionable,route,actions,history,
      id:d.id,version:d.revision,company:employer(g,d).name,at:ym(d.at),until:date(d.until-1),advance,
      stage:d.stage,open,target:r.label,offer:offer(d),started:d.started,
      broker:d.broker===undefined?undefined:g.w.people[d.broker].name,recipient:beneficiary(g,d),
      received:receipt?date(g.book.facts[d.paid!].at)+' · '+(d.form==='承諾'?receipt.text:
        (d.benefit===actor(d)?'本人取得':beneficiary(g,d)+'受益')+'，'+date(receipt.at)+' 本人得知'):undefined,
      paid:ref?'已退還':d.form==='承諾'?(receipt?'已獲引薦':'尚未獲引薦'):adjusted??(receipt?'已受益':'尚無給付憑證'),
      form:d.form,benefit:d.benefit,demand:d.demand,cents:d.cents
    }
  }).reverse()
  return {rows,refunds:{payments,total:cents/100,blocked,goods},negotiating:active,brokers:active?brokers(g):[],companies:active?companies(g):[],
    requests:available(g).map(({target,id,route})=>{
      const contract=target.work===undefined?undefined:g.works[target.work].contract
      const firm=contract&&authority(g,{actor:p.id,target} as Deal).direct&&g.finance.traders.find(c=>c.id===contract.firm)
      const {due,limit}=requestWindow(g,target,g.w.t+36)
      return {id,label:target.label,route,kind:target.kind,person:target.person,
        subject:requestBrief(g,target).subject,due,limit,
        contract:firm?{id:firm.id,text:firm.name+'承攬 '+money(contract!.cents)}:undefined}
    }),
    forms:forms.map(form=>({form,people:eligibleBenefits(g,form)})),base,medical:medicalCost(g),
    pressure:f.unpaid?'本月有未付的家用。':f.debt?'尚有借款 '+money(f.debt)+'。':'家庭目前沒有未清借款。',
    left:Math.max(0,3-g.visits.length)}
}
