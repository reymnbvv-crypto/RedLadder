import {terminal,type FileCase} from './cases.ts'
import {hearings} from './justice.ts'
import type {Game} from './life.ts'
import {me,societyStep,type Society} from './society.ts'
import {date} from './time.ts'

type Issue={amount:number;original:string;key:string}
export type AfterReview={
  file:string;stage:FileCase['stage'];through:number
  result?:{at:number;pending?:boolean;text:string;claims:Issue[];refs:string[]}
}

// 身故當期的程序正本仍可和已匯出的版本對照。只有當事人的未結卷及明確關聯卷才需要再推演。
// 推進到家族實際查閱的周年就停。從身故快照重建，避免把未來結果放入尚未走到該年的存檔。
export function followFiles(g:Game,end:number){
  const p=me(g),before=g.cases,death=p.death
  if(!death||end<=g.w.t)return []
  const direct=before.byPerson[p.id]??[],related=new Set(direct)
  for(const id of direct)for(const ref of before.files[id]?.related??[])related.add(ref)
  const open=before.active.filter(id=>related.has(id)&&!terminal(before.files[id])&&before.files[id].stage!=='暫存')
  if(!open.length)return []
  const {w,book,finance,blocs,cases,inspectionCareer,patrol,deals,families,works,locals,network}=g
  const s:Society=structuredClone({w,book,finance,blocs,cases,inspectionCareer,patrol,deals,families,works,locals,network,
    detail:[],contacts:[],circle:[]})
  s.w.player=null
  delete s.w.spouse
  delete s.w.reunion
  delete s.w.pendingTour
  s.w.offer=null
  const result:AfterReview[]=[],unresolved=new Set(open),accounted=new Set<string>()
  for(let t=w.t+1;t<=end&&unresolved.size;t++){
    societyStep(s,t)
    for(const id of unresolved){
      const c=s.cases.files[id]
      if(!terminal(c)&&c.stage!=='暫存'&&t<end)continue
      unresolved.delete(id)
      const row:AfterReview={file:id,stage:c.stage,through:t}
      result.push(row)
      if(!c.subjects.includes(p.id))continue
      if(c.stage==='暫存'&&before.notified[p.id]?.includes(id)){
        row.result={at:t,pending:true,text:date(t)+' 本人生前收到通知的事項暫存待核。未作新的責任或財物決定。',refs:[death.source],claims:[]}
      }
      if(c.stage!=='結案')continue
      const h=hearings(s,c).find(h=>h.person===p.id)
      const decision=h?.effect?.decision
      const refs=[death.source]
      const claims:Issue[]=[]
      for(const key of h?.keys??[]){
        const charge=s.cases.treasury.charges[key]
        if(accounted.has(key)||!charge?.active||charge.person!==p.id||charge.kind!=='追繳')continue
        const original=g.book.facts[charge.original]
        if(!original?.payment||original.at>death.at)continue
        const old=before.treasury.charges[key]
        const prior=old?.active?Math.max(old.taken,old.charged):old?.taken??0
        const due=Math.min(charge.charged,original.payment.cents)-Math.max(prior,charge.taken)
        if(due<=0)continue
        accounted.add(key)
        claims.push({key,amount:due,original:original.id})
        refs.push(original.id)
      }
      // 其他當事人各自辦結。家屬只收本人已獲通知事項的歸卷回執與需要遺產管理人處理的決定。
      if(!claims.length&&!before.notified[p.id]?.includes(id))continue
      const original=decision&&s.book.facts[decision.source]
      const detail=original&&original.at>death.at&&original.subject===p.id?original.text:
        h?.court?'生前裁判依當時效力留存，未執行的本人刑罰不再執行。':'本人事項已核結，生前程序紀錄留存。'
      row.result={at:t,text:date(t)+' 收到本人事項的歸卷回執。'+detail,refs,claims}
    }
  }
  return result
}
