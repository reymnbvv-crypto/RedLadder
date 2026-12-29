import trial from '../../data/trial.json' with {type:'json'}
import type { Archive,Person } from './schema.ts'
import { getCareer } from './index.ts'

export function report(pack: Archive,input:typeof trial=trial){
  const people=new Map(pack.people.map(p=>[p.id,p]))
  const cases=input.sample.map(s=>{
    const found=people.get(s.id)
    const person:Person=found??{id:s.id,name:s.original,original:s.original,source:''}
    const rows=found?getCareer(pack,s.id).filter(c=>c.start<'1992'):[]
    const missing=rows.filter(c=>c.start.length===4||c.end.length===4).length
    const proof=input.proof.find(p=>p.person===s.id)
    const dates=proof?.dates ?? []
    const failures=dates.slice(1).filter((end,i)=>!rows.some(r=>r.start===dates[i]&&r.end===end)).length
    const mismatch=!found||person.original!==s.original||rows.length!==s.expected||failures>0
    return {person,absent:!found,rows,missing,mismatch,checked:!!proof,failures}
  })
  const count=cases.reduce((sum,c)=>sum+c.rows.length,0)
  const missing=cases.reduce((sum,c)=>sum+c.missing,0)
  const held=cases.filter(c=>c.mismatch || !c.rows.length || c.missing)
  return {cases,count,missing,held,checked:input.proof.reduce((n,p)=>n+Math.max(0,p.dates.length-1),0)}
}
