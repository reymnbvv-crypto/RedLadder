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
export function commitments(g:Game,v:Omit<View,'commitments'>):Commitment[]{
  const rows:Commitment[]=[],desk='#career/desk',family='#career/family'
  const legacy='#career/life/legacy',business='#career/life/ventures'
  const add=(r:Commitment)=>{if(!v.ended||r.status==='已結束')rows.push(r)}
  const d=v.decision
  if(d&&(d.kind==='來訪'||d.kind==='故舊'||d.kind==='辦案'&&d.title==='有人來說情')){
    add({id:'reply',group:d.kind==='來訪'?'人情':d.kind==='故舊'?'故舊':'紀檢',status:'待答覆',
      title:d.title,detail:d.body,people:d.people?.map(p=>p.id)??(d.kind==='來訪'&&g.agenda[0]?.kind==='來訪'&&g.agenda[0].file!==undefined?[g.agenda[0].file]:[]),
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
    const conflict=ap.rivalName?'在 '+date(ap.due-1)+' 前改替'+ap.rivalName+'出面會失約。':''
    add({id:'visit',group:'人情',title:ap.name+' · '+task,people:[ap.person],
      status:ap.kept?'持續有效':ap.paused?'等待時機':'待我辦理',due:ap.kept?undefined:ap.due-1,
      detail:ap.action==='推薦'?'答應寫後備培訓推薦書。正式任用另經考察及議決。':'答應為對方的工作具名背書。',
      next:(ap.kept?'已履約，無須重複出面。':(ap.blocked?ap.blocked+'。':'')+'接洽占 1 時段及 5 精力。逾期有損信用。')+conflict})
  }
  for(const o of v.relations.orders){
    const complete=o.done>=6,partner=o.partner===undefined?'':' · '+g.w.people[o.partner].name+'協辦'
    const forecast=o.eta===undefined?'按目前日程預計只完成 '+o.forecast+'／6 格，請調整。':'預計 '+date(o.eta)+' 完成。'
    add({id:o.key,order:o.key,group:'公務',title:o.name+' · '+o.title,
      people:o.partner===undefined?[o.person]:[o.person,o.partner],status:complete?'進行中':o.paused?'等待時機':o.eta===undefined?'待我辦理':'進行中',
      detail:o.place+' · '+o.task+partner+'。'+o.detail,
      next:complete?'已排足 6 格，待 '+date(o.due)+' 交卷。':o.paused?'暫停履職，待復職或交接時核對。':
        '主持工作 '+o.done+'／6 格，本期預計投入 '+o.next+' 格。'+forecast+
        (o.task==='帶教'?'結業時分功，逾期無法結業。':o.partner!==undefined?'交卷須分功，失約會連累協辦人。':'逾期會損及信用。'),
      due:complete?undefined:o.due-1,plan:complete||o.paused?undefined:'主持工作'})
  }
  for(const e of v.exchanges){
    const current=e.actionable&&!e.closed
    add({id:'exchange-'+e.id,group:'議事',title:e.label+' · '+e.stage,at:e.at,
      status:e.closed?'已結束':current?'待我辦理':e.stage==='等待開票'?'進行中':'等待時機',
      people:e.target===undefined?[e.person]:[e.person,e.target],detail:e.value,due:current?e.due:undefined,
      next:current?'請在議案中表態。可以改投，按實際表態核對承諾。':'',
      link:current?desk:v.council?desk+'/council':undefined,cta:current?'前往表態':'查看議事簿'})
  }
  for(const b of v.blocs.items){
    add({id:'bloc-'+b.id,group:'互助',status:b.active?'持續有效':'已結束',
      title:b.partner+' · 政治互助',detail:b.title+'。'+b.text,
      next:b.support?'聲援約定 · '+b.support:
        b.active?'目前沒有待履行的具體聲援。可商議支持或退出。':'',
      link:'#career/ties/bloc/'+b.id,cta:'查看互助約定'})
  }
  for(const h of v.homePromises){
    const met=h.done>=h.need
    add({id:h.key,group:'家庭',title:h.title,status:met?'進行中':h.key==='trip'?'持續有效':h.automatic||v.confined?'進行中':'待我辦理',
      detail:met?'已排足 '+h.need+' 格，'+date(h.due+1)+' 回顧。':'已完成 '+h.done+'／'+h.need+' 格。'+(h.automatic?'日程會預留空檔。':'需親自安排。'),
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
        (m.current?(m.collective?'本輪已投入 '+m.slots+' 格主持工作。':'按工作方針推進。'):'已交接或暫無職權，仍保留原經手責任。'):'')+
        (guarantee?'書記具名，未達標另扣組織評價 6 點。':m.guarantee==='經費'?'已預留三點應急經費。':''),
      plan:ongoing&&m.current&&v.active?'主持工作':undefined,link:proposal?desk:v.active?desk+'/policy':undefined,cta:proposal?'查看議案':'查閱任期卷宗'})
  }
  for(const card of v.region.cards){
    const w=g.works[card.id]
    if(!w?.player||w.done!==undefined||!w.player.direct&&w.player.assigned===undefined)continue
    const direct=w.manager===v.me.id&&w.player.direct&&card.status==='親辦'
    add({id:'project-'+card.id,group:'公務',title:card.title+' · '+card.status,detail:card.place+' · 進度 '+card.progress+'%。'+card.issue,
      status:'進行中',next:(direct?'親辦每季占 1 格及 4 精力。':'查閱交接及分工，按現職權限跟進。')+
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
  for(const [i,entry] of v.legacy.records.slice(-8).entries())add({id:'letter-'+i,group:'故舊',status:'已結束',
    title:'故舊來往紀錄',detail:entry.text,at:entry.at,next:'',link:legacy,cta:'查閱來信'})
  for(const [id,tie] of Object.entries(g.network?.ties??{})){
    for(const [i,e] of tie.events.entries()){
      if(!['履約','失約','解除','帶教'].includes(e.kind)||e.other!==undefined||e.vacancy!==undefined)continue
      add({id:'tie-'+id+'-'+i,group:e.kind==='帶教'?'公務':'人情',status:'已結束',title:g.w.people[+id].name+' · '+e.kind,
        detail:e.detail,next:'',people:[+id],at:e.at})
    }
  }
  for(const [i,e] of v.log.entries())if(e.kind==='家庭履約'||e.kind==='家庭失約'){
    add({id:'care-'+i,group:'家庭',status:'已結束',title:e.kind+' · '+e.date,detail:e.text,next:'',link:family,cta:'查看家計'})
  }
  const risk=new Set(v.deadlines.map(d=>d.id))
  return rows.sort((a,b)=>Number(risk.has(b.id))-Number(risk.has(a.id))||
    stages.indexOf(a.status)-stages.indexOf(b.status)||(a.due??Infinity)-(b.due??Infinity)||(b.at??0)-(a.at??0))
}
