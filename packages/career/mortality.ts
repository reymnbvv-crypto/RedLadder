import {settlePartnerDeath} from './estate.ts'
import {family,officer,record,unit,unschedule} from './events.ts'
import {type Game,note} from './life.ts'
import {leave} from './officials.ts'
import type {Society} from './society.ts'
import {dayLabel,firstDay} from './time.ts'

export function death(s:Society,id:number,cause:string,source:string,day=firstDay(s.w.t)){
  const {w}=s,p=w.people[id],t=w.t,who=officer(id)
  if(!p||!cause||!s.book.facts[source]||day<firstDay(t)||day>=firstDay(t+1))throw Error('缺少死亡日期或依據。')
  if(p.death)return false
  const code='death-'+id,text=p.name+'於 '+dayLabel(day)+' 去世。死因登記為'+cause+'。'
  const actors=[unit('戶籍登記'),family(id)]
  record(s,{id:code,kind:'死亡',text,actors,at:t,day,subject:id,links:[source]},actors,()=>{
    if(p.seat!==null)leave(w,p,'死亡')
  })
  for(const c of [p.custody,p.probation,...(p.additionalCustody??[]),...(p.additionalProbation??[])]){
    if(c&&t<(c.until??Infinity))c.until=t
  }
  if(p.assignment){
    p.tours.push({...p.assignment,until:Math.max(t,p.assignment.from+1)})
    delete p.assignment
  }
  p.death={at:t,cause,source:code}
  p.departure={at:t,reason:'死亡'}
  w.departures[p.retire]=(w.departures[p.retire]??[]).filter(x=>x!==id)
  if(w.reassignments)w.reassignments=w.reassignments.filter(x=>x!==id)
  delete p.awaitingPost
  for(const task of s.book.calendar.slice())if(task.personal===who)unschedule(s,task.id)
  if(w.player!==null&&w.player!==id&&'estate' in s)settlePartnerDeath(s as Game,id)
  if(w.player===id&&'agenda' in s){
    const g=s as Game
    w.offer=null
    g.agenda=[]
    g.ended=true
    note(g,'死亡',text)
  }
  return true
}
