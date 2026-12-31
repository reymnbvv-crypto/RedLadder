import type {Deal} from './deals.ts'
import type {Game} from './life.ts'
import type {RequestTarget} from './influence.ts'
import {knownOriginal,officer} from './events.ts'
import {date} from './time.ts'

// 只憑本人收到的請託原文顯示連結、衝突或提醒。家庭的私下收付不構成本人知情。
export const witnessed=(g:Game,d:Deal)=>d.actor===g.w.player&&!!d.proposed&&!!knownOriginal(g,officer(d.actor),d.proposed)

// 到期的半月會先完成人事開票、工程季度驗收及交職，最後一次可動手的是上一個半月。
// 短暫失去權限或人脈不代表原案已結束。原約期限仍由利益往來另行核對。
export function requestWindow(g:Game,r:RequestTarget,until:number):{due?:number;limit:string;closed?:string}{
  const {w}=g,p=w.people[w.player!]
  const closed=(reason:string)=>({closed:reason,limit:''})
  if(w.t>=until)return closed('原約期限已過。')
  if(g.ended||p.death)return closed('本人已故。')
  if(p.seat===null&&p.departure&&!p.awaitingPost)return closed('已交回原職，不能再介入公務。')
  let end=until,limit='原約到期'
  if(r.kind==='工程驗收'){
    const v=g.works[r.work!]
    if(!v||v.place!==r.place||v.done!==undefined)return closed('工程已驗收結案。')
    if(v.concession)return closed('原案已不再受理附條件驗收。')
    const review=Math.ceil(v.end/6)*6
    if(review<=end){end=review;limit='預定驗收'}
  }else if(r.kind==='人事推薦'){
    const a=w.seats[r.seat!],c=a?.opening?.contest
    if(!c||a.place!==r.place||c.since!==r.since)return closed('原輪人事案已結束或更換名冊。')
    if(c.decision<=w.t||c.winner!==undefined)return closed('本輪表決已截止。')
    if(!c.candidates.some(row=>row.id===r.person))return closed('原人選已不在本輪名冊。')
    if(c.decision<=end){end=c.decision;limit='本輪表決'}
  }
  const q=g.exit.request
  if(q?.stage==='交接'&&q.handover!==undefined&&q.handover<=end){end=q.handover;limit='預定交職'}
  if(p.retire>w.t&&p.retire<=end){end=p.retire;limit='預計退休'}
  return {due:end-1,limit:date(end)+' '+limit}
}

export type DealProgress={status:'待答覆'|'待我辦理'|'進行中'|'等待時機'|'已結束';next:string}
export function dealProgress(g:Game,d:Deal,canAct:boolean,route:string,closed?:string):DealProgress{
  const who=officer(d.actor)
  if(d.finished!==undefined){
    const end=d.links.findLast(id=>['履約','違約','拒絕','撤回','婉拒','申報迴避','默許保留'].includes(g.book.facts[id].kind)&&knownOriginal(g,who,id))
    return {status:'已結束',next:end?g.book.facts[end].text:d.stage}
  }
  if(g.ended)return {status:'已結束',next:'本人已故，僅供查閱生前往來。'}
  if(d.intervention){
    if(d.outcome&&d.success&&d.demand==='離任後給付'&&!d.paid)return d.presented?
      {status:'待答覆',next:'在職時已辦成。請到辦公桌答覆是否收款，無須再簽辦。'}:
      {status:'等待時機',next:'在職時已辦成，待交回公職後由本人決定是否收款。'}
    const result=d.disposition&&knownOriginal(g,who,d.disposition)
    if(result&&d.signedBy===undefined)return {status:'進行中',next:result.text+'本次不能再請，等待原案結算。'}
    return {status:'進行中',next:(result?result.text:'已經手。')+'無須重複辦理。'}
  }
  if(closed)return {status:'已結束',next:'已失去辦理機會。'+closed+'原約、收付及可能的失約責任仍分開結算。'}
  if(!d.agreed)return {status:'待答覆',next:'尚未承諾。可答覆這次接洽，答應後須另行決定是否介入公務。'}
  if(canAct)return {status:'待我辦理',next:route+'。每次占 1 個時段及 2 點精力。'}
  return {status:'等待時機',next:route+'原案受理期間，職權或可轉達的人選改變後再核對。'}
}
