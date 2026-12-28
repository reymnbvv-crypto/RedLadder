import trial from '../../data/trial.json' with {type:'json'}
import type { Archive } from './schema.ts'
import { getCareer } from './index.ts'

export function report(pack: Archive){
  const cases=trial.sample.map(s=>{
    const person=pack.people.find(p=>p.id===s.id)!
    const rows=getCareer(pack,s.id).filter(c=>c.start<'1992')
    const missing=rows.filter(c=>c.start.length===4||c.end.length===4).length
    const proof=trial.proof.find(p=>p.person===s.id)
    const dates=proof?.dates ?? []
    const failures=dates.slice(1).filter((end,i)=>!rows.some(r=>r.start===dates[i]&&r.end===end)).length
    const mismatch=person.original!==s.original||rows.length!==s.expected||failures>0
    return {person,rows,missing,mismatch,checked:!!proof,failures}
  })
  const count=cases.reduce((sum,c)=>sum+c.rows.length,0)
  const missing=cases.reduce((sum,c)=>sum+c.missing,0)
  const held=cases.filter(c=>c.mismatch || !c.rows.length || c.missing)
  return {cases,count,missing,held,checked:trial.proof.reduce((n,p)=>n+p.dates.length-1,0)}
}
