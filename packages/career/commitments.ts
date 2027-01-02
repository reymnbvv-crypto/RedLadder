import type {View} from './api.ts'
import type {Game} from './life.ts'
import {date} from './time.ts'

export const stages=['待答覆','待我辦理','進行中','等待時機','持續有效','已結束'] as const
export const sources=['利益','人情','公務','議事','互助','家庭','故舊','經商','紀檢'] as const
export type Commitment={
  id:string;group:typeof sources[number];status:typeof stages[number]
  title:string;detail:string;next:string;people?:number[]
  due?:number;at?:number;link?:string;cta?:string
  deal?:string;order?:string;plan?:'主持工作'|'照顧家庭'
}

// 清單只是閱讀索引。原案決定資格與結算，沒有另一份可被單獨勾銷的任務。
// due 一律是最後可採取行動的半月。開票、交卷、回信等日期只在正文註明。
export function commitments(g:Game,v:Omit<View,'commitments'>,
  references:{endorser:number|null;following?:string}):Commitment[]{
  const rows:Commitment[]=[],desk='#career/desk',family='#career/family'
  const legacy='#career/life/legacy',business='#career/life/ventures'
  const add=(r:Commitment)=>{if(!v.ended||r.status==='已結束')rows.push(r)}
  const risk=new Set(v.deadlines.map(d=>d.id))
  const d=v.decision
  if(d&&(d.kind==='來訪'||d.kind==='故舊'||d.kind==='辦案'&&d.options.some(o=>o.id.endsWith('-登記干預')))){
    add({id:'reply',group:d.kind==='來訪'?'人情':d.kind==='故舊'?'故舊':'紀檢',status:'待答覆',
      title:d.title,detail:d.kind==='辦案'?d.facts.find(f=>f.key==='pressure')?.value??d.body:d.body,people:d.people?.map(p=>p.id)??(d.kind==='來訪'&&g.agenda[0]?.kind==='來訪'&&g.agenda[0].file!==undefined?[g.agenda[0].file]:[]),
      next:d.kind==='辦案'?'本次答覆記入案件，後續以承辦卷宗為準。':'須本人決定。答覆前尚未承諾。',
      link:desk,cta:'回辦公桌答覆'})
  }
  for(const r of v.deals.rows){
    const reply=d?.options.some(o=>o.id.startsWith('contact-'+r.id+'-'))
    add({id:r.id,group:'利益',status:r.status,title:r.company+' · '+r.kind,people:r.people,deal:r.id,
      detail:r.target+'。'+r.subject,next:r.next,due:r.due,link:reply?desk:undefined,cta:reply?'回辦公桌答覆':undefined})
  }
  const ap=v.relations.appointment
  if(ap){
    const task=ap.action==='推薦'?'推薦參加後備培訓':'公開支持'
    const conflict=ap.rivalName?'截至 '+date(ap.due-1)+'（含當期），改替'+ap.rivalName+'出面會失約。':''
    add({id:'visit',group:'人情',title:ap.name+' · '+task,people:[ap.person],
      status:ap.kept?'持續有效':ap.paused?'等待時機':'待我辦理',due:ap.kept?undefined:ap.due-1,
      detail:ap.action==='推薦'?'答應寫後備培訓推薦書。正式任用另經考察及議決。':'答應為對方的工作具名背書。',
      next:(ap.kept?'已履約，無須重複出面。':ap.paused?'暫停履職，期限內未復職則解除原約。':(ap.blocked?ap.blocked.replace(/。?$/,'。'):'')+'接洽占 1 個時段及 5 點精力。逾期有損信用。')+conflict})
  }
  // 已取得的推薦和本人提出的交流意願沿用人事名冊的有效性判斷，沒有待交的推薦書。
  const {endorser,following}=references,w=g.w,self=w.people[v.me.id]
  if(v.active&&endorser!==null&&self.recommend){
    add({id:'endorser',group:'人情',title:w.people[endorser].name+' · 已為你具名推薦',people:[endorser],
      status:'持續有效',detail:date(self.recommend.at)+' 取得推薦，'+date(self.recommend.at+48)+' 期滿。',
      next:'無須重複爭取。職權異動後重新核對，考察仍須具備任職資格。'})
  }
  if(v.active&&w.follow&&following){
    add({id:'follow',group:'人情',title:'跟隨調任 · '+w.people[w.follow.id].name,people:[w.follow.id],
      status:'等待時機',detail:'已表達前往'+following+'合作的意願，'+date(w.follow.until)+' 期滿。',
      next:'等候職缺及正式徵詢。對方離任或改變交流意願後重新核對。'})
  }
  if(v.active&&w.deferred&&w.deferred.until>v.t){
    add({id:'defer',group:'家庭',status:'持續有效',title:'暫緩調動',
      detail:'至 '+date(w.deferred.until)+' 前'+(w.deferred.scope==='local'?'只考慮本地職缺。':'暫不跨省調動。'),
      next:'期滿前仍按約限制去向，改動工作方針不會提前解除。',link:family,cta:'查看家計'})
  }
  if(v.active&&g.course){
    const left=Math.max(0,(g.course.target-self.training)*6-(g.study??0))
    if(left)add({id:'course',group:'公務',status:'進行中',title:'年度在職進修',
      detail:'距目標還差 '+left+' 個時段，'+date(g.course.due)+' 截止。',
      next:'每半月優先安排至多 2 個空閒時段，會減少主持工作的時間。到期按實際出席認列。'})
  }
  for(const o of v.relations.orders){
    const complete=o.done>=6,partner=o.partner===undefined?'':' · '+g.w.people[o.partner].name+'協辦'
    const late=6-o.done>3*(o.due-v.t)-v.visits
    const forecast=late?'即使排滿也趕不上交卷，屆期按實際進度結算。':o.eta===undefined?'按目前日程預計只完成 '+o.forecast+'／6 個時段，請調整。':'預計 '+date(o.eta)+' 完成。'
    add({id:o.key,order:o.key,group:'公務',title:o.name+' · '+o.title,
      people:o.partner===undefined?[o.person]:[o.person,o.partner],status:complete||late?'進行中':o.paused?'等待時機':o.eta===undefined?'待我辦理':'進行中',
      detail:o.place+' · '+o.task+partner+'。'+o.detail,
      next:complete?'已排足 6 個時段，待 '+date(o.due)+' 交卷。':o.paused?'暫停履職，待復職或交接時核對。':
        '主持工作 '+o.done+'／6 個時段'+(risk.has(o.key)?'。':'，本期預計投入 '+o.next+' 個時段。')+forecast+
        (o.task==='帶教'?'結業時分功，逾期無法結業。':o.partner!==undefined?'交卷須分功，失約會連累協辦人。':'逾期會損及信用。'),
      due:complete?undefined:o.due-1,plan:complete||o.paused||late?undefined:'主持工作'})
  }
  for(const e of v.exchanges){
    const current=e.actionable&&!e.closed
    add({id:e.id,group:'議事',title:e.label+' · '+e.stage,at:e.at,
      status:e.closed?'已結束':current?'待我辦理':e.stage==='等待開票'?'進行中':'等待時機',
      people:e.target===undefined?[e.person]:[e.person,e.target],detail:e.value,due:current?e.due:undefined,
      next:current?'請在議案中表態。可以改投，按實際表態核對承諾。':'',
      link:current?desk:v.council?desk+'/council':undefined,cta:current?'前往表態':'查看議事簿'})
  }
  for(const b of v.blocs.items){
    add({id:'bloc-'+b.id,group:'互助',status:b.active?'持續有效':'已結束',
      title:b.partner+' · 政治互助',detail:b.text,
      next:b.support?'聲援約定 · '+b.support:
        b.active?'目前沒有待履行的具體聲援。可商議支持或退出。':'',
      link:'#career/ties/bloc/'+b.id,cta:'查看互助約定'})
  }
  for(const h of v.homePromises){
    const met=h.done>=h.need
    add({id:h.key,group:'家庭',title:h.title,status:met?'進行中':h.key==='trip'?'持續有效':h.automatic||v.confined?'進行中':'待我辦理',
      detail:met?'已排足 '+h.need+' 個時段，'+date(h.due+1)+' 回顧。':'已完成 '+h.done+'／'+h.need+' 個時段。'+(h.automatic?'日程會預留空檔。':'需親自安排。'),
      next:h.advice,due:met?undefined:h.due,link:family,cta:'查看家計',plan:!met&&h.key!=='trip'&&v.active?'照顧家庭':undefined})
  }
  for(const k of v.kin.people)if(k.agreement){
    add({id:'kin-'+k.id,group:'家庭',title:k.name+' · 家計說明',status:'持續有效',detail:k.role+' · '+k.agreement,
      next:'依約等候對方來信，只能查閱已收到的內容。',link:family+'/kin/'+encodeURIComponent(k.id),cta:'查閱親屬來信'})
  }
  for(const m of v.policy.history){
    const ongoing=m.status==='執行中',proposal=m.status==='送議',guarantee=m.guarantee==='政策'
    if(!ongoing&&!proposal&&!guarantee)continue
    add({id:'policy-'+m.from,group:'公務',title:m.name+' · '+(guarantee?'具名承諾':m.status),people:[m.leadId],
      status:proposal?'待答覆':ongoing?'進行中':'已結束',at:m.from,
      detail:m.place+' · '+m.lead+'承辦 · '+m.goal+' · '+m.status+' '+m.progress+'%。',
      next:(proposal?'等待辦公桌議決。':ongoing?'預定 '+date(m.due)+' 核驗。'+
        (m.current?'本輪已投入 '+m.slots+' 個時段'+(m.paper&&!m.collective?'主持工作或實地調研。':'主持工作。'):
          '已交接或暫無職權，仍保留原經手責任。'):'')+
        (guarantee?'書記具名，未達標另扣組織評價 6 點。':m.guarantee==='經費'?'已預留三點應急經費。':''),
      plan:ongoing&&m.current&&v.active?'主持工作':undefined,link:proposal?desk:v.active?desk+'/policy':undefined,cta:proposal?'查看議案':'查閱任期卷宗'})
  }
  for(const card of v.region.cards){
    const w=g.works[card.id]
    if(!w?.player||w.done!==undefined||!w.player.direct&&w.player.assigned===undefined)continue
    const direct=w.manager===v.me.id&&w.player.direct&&card.status==='親辦'
    add({id:'project-'+card.id,group:'公務',title:card.title+' · '+card.status,detail:card.place+' · 進度 '+card.progress+'%。'+card.issue,
      status:'進行中',next:(direct?'親辦每季占 1 個時段及 4 點精力。':'查閱交接及分工，按現職權限跟進。')+
        '預定 '+date(Math.ceil(w.end/6)*6)+' 驗收。',link:desk+'/work/'+card.id,cta:'查閱工程原案'})
  }
  // 離職後只列自己作出的表示、本人企業的請託底稿和已收到的回音。
  for(const [key,m] of Object.entries(g.legacy.memory)){
    if(!m.pause||m.pause<=v.t||!key.startsWith(v.me.id+'/'))continue
    const id=Number(key.split('/')[1])
    add({id:'pause-'+id,group:'故舊',status:'持續有效',title:'暫停引薦'+g.w.people[id].name,people:[id],
      detail:'已答應暫不舉薦，至 '+date(m.pause-1)+'。',next:'期限內不列為引薦人選。',link:legacy,cta:'查看故舊往來'})
  }
  for(const c of g.ventures.firms)if(c.request&&c.requestEntry){
    const draft=v.ventures.records.find(e=>e.source===c.requestEntry)
    if(draft)add({id:'request-'+draft.source,group:'經商',status:'進行中',title:c.name+' · 私下請託',detail:draft.text,
      next:'等候對方處理。實付金額與實際便利在結算時分列。',link:business,cta:'查看經商紀錄'})
  }
  const approval=g.ventures.approval
  if(approval&&approval.granted===undefined)add({id:'approval',group:'經商',status:'等待時機',title:'受聘核准',
    detail:'已向原任免機關申請，預計 '+date(approval.due)+' 答覆。',next:'批覆前不能視為已獲准。',link:business,cta:'查看經商紀錄'})
  for(const entry of v.ventures.records)if(entry.source&&g.book.facts[entry.source]?.kind==='往來結算')add({
    id:'return-'+entry.source,group:'經商',status:'已結束',at:entry.at,title:'私下請託結算',detail:entry.text,next:'',link:business,cta:'查看經商紀錄'})
  for(const [i,entry] of v.legacy.records.filter(r=>!r.pending).slice(-8).entries())add({id:'letter-'+i,group:'故舊',status:'已結束',
    title:'故舊來往紀錄',detail:entry.text,at:entry.at,next:'',link:legacy,cta:'查閱來信'})
  const settled=new Set(v.exchanges.filter(e=>e.closed).map(e=>[e.person,e.at,e.value].join('/')))
  for(const [id,tie] of Object.entries(g.network?.ties??{})){
    for(const [i,e] of tie.events.entries()){
      if(!['履約','失約','解除','帶教'].includes(e.kind)||e.other!==undefined||e.vacancy!==undefined)continue
      if(settled.has([id,e.at,e.detail].join('/')))continue
      add({id:'tie-'+id+'-'+i,group:e.assignment?'公務':'人情',status:'已結束',title:g.w.people[+id].name+' · '+e.kind,
        detail:e.detail,next:'',people:[+id],at:e.at})
    }
  }
  for(const [i,e] of v.log.entries())if(e.kind==='家庭履約'||e.kind==='家庭失約'){
    add({id:'care-'+i,group:'家庭',status:'已結束',title:e.kind+' · '+e.date,detail:e.text,next:'',link:family,cta:'查看家計'})
  }
  return rows.sort((a,b)=>Number(risk.has(b.id))-Number(risk.has(a.id))||
    stages.indexOf(a.status)-stages.indexOf(b.status)||(a.due??Infinity)-(b.due??Infinity)||(b.at??0)-(a.at??0))
}
