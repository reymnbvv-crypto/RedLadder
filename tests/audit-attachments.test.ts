import {expect,test} from 'vitest'
import {casesTick,mergeFiles,seek,separateFile} from '../packages/career/cases.ts'
import {family,officer,readFile,record,unit} from '../packages/career/events.ts'
import {contractor,transferBatch} from '../packages/career/finance.ts'
import {initInspectionCareer} from '../packages/career/inspectionCareer.ts'
import {newSociety} from '../packages/career/society.ts'
import {syncTeam,teamDuty} from '../packages/career/taskforce.ts'

function audit(){
  const g=newSociety(761)
  g.w.t=288
  initInspectionCareer(g)
  const [a,b]=g.w.people.filter(p=>p.seat!==null&&g.w.seats[p.seat].place===0&&p.grade<2&&
    !g.w.seats[p.seat].party&&p.retire>g.w.t&&!g.inspectionCareer!.active[p.id]).map(p=>p.id)
  const from=contractor(g,0).id
  transferBatch(g,[
    {id:'a',from,to:family(a),cents:999,kind:'收受財物',text:'甲的家庭收款。'},
    {id:'b',from,to:unit('醫院'),benefit:officer(b),cents:777,kind:'第三方代付',text:'乙的醫療代付。'}])
  record(g,{id:'all',kind:'審計移送',actors:[unit('審計組')],at:g.w.t,text:'分別核實甲乙兩人。',links:['a','b']})
  casesTick(g)
  g.w.t++
  casesTick(g)
  const by=(id:number)=>g.cases.files[g.cases.byPerson[id][0]]
  return {g,a:by(a),b:by(b)}
}
test('同一份審計移送夾帶多人收據，各卷承辦人只取到本卷的收款與代付原件',()=>{
  const {g,a,b}=audit()
  expect(a.id).not.toBe(b.id)
  expect(g.book.facts.a.subject).toBeUndefined()
  expect(g.book.facts.b.subject).toBeUndefined()
  for(const [c,id] of [[a,'a'],[b,'b']] as const){
    seek(g,c,'查帳')
    const documents=Object.values(g.book.files[c.id].pieces).filter(e=>e.kind==='原件')
    expect(documents.map(e=>e.fact)).toEqual([id])
    expect(documents[0].evidence?.subject).toBe(c.subjects[0])
    const investigator=syncTeam(g,c)[0].person
    expect(teamDuty(g,c,investigator)).toBe('調查')
    expect(readFile(g,c.id,investigator).filter(e=>e.kind==='原件').map(e=>e.text)).toHaveLength(1)
  }
})
test('先併卷查帳再分案，逐人已核實的原收據及原編號隨本人移卷',()=>{
  const {g,a,b}=audit()
  mergeFiles(g,a,b)
  seek(g,a,'查帳')
  const docs=Object.values(g.book.files[a.id].pieces).filter(e=>e.kind==='原件')
  expect(docs.map(e=>e.fact).sort()).toEqual(['a','b'])
  const child=separateFile(g,a,b.subjects[0])
  for(const [file,key] of [[a,'a'],[child,'b']] as const){
    const rows=Object.values(g.book.files[file.id].pieces).filter(e=>e.kind==='原件')
    expect(rows.map(e=>e.fact)).toEqual([key])
    expect(rows[0].id).toBe(docs.find(e=>e.fact===key)!.id)
    if(file.stage==='受理'){g.w.t++;casesTick(g)}
    seek(g,file,'查帳')
    expect(Object.values(g.book.files[file.id].pieces).filter(e=>e.kind==='原件')).toHaveLength(1)
  }
})
