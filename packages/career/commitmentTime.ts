import type {Game} from './life.ts'
import {me,town} from './society.ts'
import {detained,mayServe} from './officials/model.ts'
import {workOrders} from './assignments.ts'
import {homePromises,careSlots} from './household.ts'
import {dealAlerts} from './deals.ts'
import {canDirect} from './works.ts'

export type Deadline={id:string;title:string;reason:string}
// 依期限逐一放入，超出容量時取走耗時最多的一件，算出最多還能履行幾件。
// 只在略過超載提醒時比較「現在重排」和「照原日程推進」。
function keepable(tasks:{left:number;next:number;due:number}[],t:number,free:number,planned:boolean){
  const kept:number[]=[]
  let total=0
  for(const q of tasks){
    const count=q.left-(planned?q.next:0)
    total+=count
    kept.push(count)
    if(total>3*(q.due-t)+(planned?0:free)){
      const largest=Math.max(...kept)
      total-=largest
      kept.splice(kept.indexOf(largest),1)
    }
  }
  return kept.length
}
// 快轉只核對本人知情的未結清事項。預告不修改合約、不預演未知人事，略過後仍按實際結果結算。
export function atRisk(g:Game,skipped?:ReadonlySet<string>):Deadline[]{
  const p=me(g),t=g.w.t
  if(g.ended||p.death||detained(p,t))return []
  const rows:Deadline[]=[],active=p.seat!==null&&mayServe(p,t)
  const appointment=g.network?.promiseTo
  if(active&&appointment&&appointment.due===t+1){
    const action=appointment.action==='推薦'?'推薦參加後備培訓':'公開支持'
    rows.push({id:'visit',title:g.w.people[appointment.id].name+' · '+action,reason:'本期是最後接洽機會。未按約出面會損及信用。'})
  }
  if(active)for(const d of dealAlerts(g))
    rows.push({id:d.id,title:d.target,reason:'本期是預計最後辦理機會。未經手，原約與已收利益仍會留存。'})

  // 各期限前尚可使用的格數為上限。這一期按現有日程試算，後面各期最多三格。
  // 只攔在仍能補救的臨界點，之後若已無法趕上則不反覆打斷。
  const care=homePromises(g).filter(r=>r.done<r.need)
  if(!care.length&&(!active||!g.network?.pledges.length))return rows
  let used=g.visits.length,energy=g.energy
  if(active&&!p.supervision&&(t+1)%6===0)for(const v of g.works){
    if(used>=3||energy<12)break
    if(v.manager===p.id&&v.player?.direct&&v.place===town(g)&&!v.done&&canDirect(g,v,p)){used++;energy-=4}
  }
  const automatic=Math.min(3-used,careSlots(g,t+1))
  let family=automatic
  if(active){
    const hours=g.schedule.length?g.schedule:[g.focus,g.focus,g.focus]
    const classes=g.course?Math.min(2,Math.max(0,(g.course.target-p.training)*6-(g.study??0))):0
    for(const task of hours.slice(used+automatic+classes))if(task==='照顧家庭')family++
  }
  const trip=care.find(r=>r.key==='trip'&&r.due===t)
  if(trip&&!family)rows.push({id:'trip',title:trip.title,reason:'季末已沒有探親的空閒時段，繼續推進將記錄失約。'})
  const tasks=care.filter(r=>r.key!=='trip').map(r=>{
    const left=r.need-r.done,next=Math.min(family,left)
    family-=next
    return {id:r.key,title:r.title,left,next,due:r.due}
  })
  if(active&&g.network?.pledges.length)for(const o of workOrders(g,false)){
    if(o.done<6&&!o.paused)tasks.push({id:o.key,title:o.name+' · '+o.title,left:6-o.done,next:o.next,due:o.due-1})
  }
  // 已用時段不能重排。只排除單獨也無法完成的項目，不能因為整組超載就略過每一件。
  const free=3-used
  const possible=tasks.filter(item=>item.left<=free+3*(item.due-t)).sort((a,b)=>a.due-b.due)
  let left=0,scheduled=0,shortfall=0
  const listed=new Set<string>()
  for(const [i,item] of possible.entries()){
    left+=item.left
    scheduled+=item.next
    if(possible[i+1]?.due===item.due)continue
    const missing=left-3*(item.due-t)
    // 較晚的期限只有多出缺口才會帶入新事項，不重複計算前一組的缺額。
    if(missing-scheduled<=shortfall)continue
    shortfall=missing-scheduled
    const prefix=possible.slice(0,i+1),group=prefix.filter(q=>q.next<q.left)
    const clash=missing>free
    // 略過只在這一次快轉內生效。若下一步將連其中一件也救不回來，仍須停下讓玩家取捨。
    if(clash&&skipped&&group.every(q=>skipped.has(q.id)&&q.left-q.next<=3*(q.due-t))&&
      keepable(prefix,t,free,false)===keepable(prefix,t,free,true))continue
    for(const task of group)if(!listed.has(task.id)){
      listed.add(task.id)
      const warning=clash?'多項承諾的剩餘時段不足以全部完成，請取捨並調整順序或日程。':
        '按目前安排推進將無法如期完成。'
      rows.push({id:task.id,title:task.title,reason:'尚差 '+task.left+' 個時段，本期預計投入 '+task.next+' 個時段。'+warning})
    }
  }
  return rows
}
