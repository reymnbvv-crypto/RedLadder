import {assess} from './adjudication.ts'
import type {Action,Decision,Trial} from './api.ts'
import {lodge,type FileCase} from './cases.ts'
import {propose} from './deals.ts'
import {officer,record,unit} from './events.ts'
import {targets} from './influence.ts'
import type {Game} from './life.ts'
import {regionKey} from './officials.ts'
import {me,type Society} from './society.ts'

export type TrialFile={kind:Trial;subject:number;paid:string;original?:string}
// 各入口都用真實在任的角色、同一筆企業支出和工程簽辦。劇本只供給案源與後續的專項核查材料。
export function beginTrial(g:Game,kind:Trial,play:(g:Game,a:Action)=>void){
  play(g,{type:'choose',id:'ack'})
  const subject=me(g).id,work=g.works.find(w=>w.player?.follow)
  const target=targets(g,subject).find(t=>work&&t.work===work.id)
  if(!target)throw Error('原定工程已交接，請核對任職劇本。')
  const d=propose(g,{actor:subject,target,place:target.place,form:'現金',benefit:officer(subject),cents:1200000,
    demand:'先付款',started:'對方接洽'})
  if(!d)throw Error('未能取得重案原始約定。')
  play(g,{type:'choose',id:'contact-'+d.id+'-yes'})
  play(g,{type:'deal',id:d.id,mode:'履行',version:d.revision})
  if(!d.paid||!d.agreed||!d.intervention)throw Error('未能還原重案付款、約定及簽辦。')
  const fact=d.id+'/petition',actors=[d.partner,unit('主管機關')],at=g.w.t
  record(g,{id:fact,kind:'正式反映',subject,place:regionKey(target.place),deal:d.id,text:'工程行反映付款與承諾，須另核原始材料。',
    issue:'利益交換',actors,at,links:[d.paid,d.agreed,d.intervention],attachments:[d.paid,d.agreed,d.intervention]},actors)
  const c=lodge(g,{subject,fact,at,cause:'舉報',issue:'利益交換',place:target.place,mandatory:true,deal:d.id,work:target.work})
  c.trial={kind,subject,paid:d.paid}
}
export function trialReport(s:Society,c:FileCase,f:TrialFile){
  if(f.original)return
  const severe=f.kind!=='服刑',immediate=severe&&f.kind!=='死緩'
  const reason=!severe?'查明涉案收付。現有材料未證實造成重大損失。':
    '獨立調查報告指工程事故造成重大損失。工程檔案及責任資料顯示情節極重，另交司法機關審查。'
  const r=assess(s,c,f.subject,f.paid,reason,{majorLoss:severe,extreme:severe,immediateNecessary:immediate,
    reject:f.kind==='不予核准',stop:f.kind==='停止執行',remorse:true})
  f.original=r.source
}
export function appealReport(s:Society,c:FileCase,subject:number){
  const f=c.trial
  if(f?.kind!=='上訴改判'||!f.original||f.subject!==subject||c.reports?.some(r=>r.corrects===f.original))return
  assess(s,c,subject,f.paid,'二審調得分標原圖，事故在另一標段。更正原鑑定，仍保留已核實的收款及關說。',
    {majorLoss:false,extreme:false,immediateNecessary:false,remorse:true},f.original)
}
export function trialNext(g:Game,d:Decision|null):Action|null{
  const file=Object.values(g.cases.files).find(c=>c.trial)
  if(!file||g.ended)throw Error('重案未抵達預定程序。')
  const trial=file.trial!,h=file.current?.map(k=>g.cases.hearings[k]).find(h=>h.person===trial.subject)
  const stage=h?.court?.stage
  if(trial.kind==='重案申辯'?file.stage==='申辯'&&h?.answered===undefined:
    trial.kind==='不予核准'?stage==='核准審查':trial.kind==='停止執行'?stage==='簽令':stage==='上訴期')return null
  const choice=d?.options.find(o=>!o.disabled)
  return choice?{type:'choose',id:choice.id}:{type:'advance',ticks:1}
}
