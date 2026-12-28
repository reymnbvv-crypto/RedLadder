import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { tables, type Archive } from '../../packages/domain/schema.ts'
import { digest } from './library.ts'

const id = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)
const label = z.string().trim().min(1).max(72).regex(/^[\p{Script=Han} a-zA-Z0-9.()（）·_-]+$/u)
const task = z.strictObject({ id, source: id, location: label, topic: label })
const manifest = z.strictObject({
  format: z.literal(1), id, title: label, parser: id, tasks: z.array(task).min(1)
})
// 公開候選只容許結構化摘錄。原文、整份工作佇列和裁決草稿沒有匯出路徑。
const edit = z.discriminatedUnion('table', [
  z.strictObject({ table: z.literal('people'), value: tables.people }),
  z.strictObject({ table: z.literal('careers'), value: tables.careers }),
  z.strictObject({ table: z.literal('entries'), value: tables.entries }),
  z.strictObject({ table: z.literal('promotions'), value: tables.promotions }),
  z.strictObject({ table: z.literal('authorities'), value: tables.authorities }),
  z.strictObject({ table: z.literal('grants'), value: tables.grants }),
  z.strictObject({ table: z.literal('vacancies'), value: tables.vacancies }),
  z.strictObject({ table: z.literal('seats'), value: tables.seats }),
  z.strictObject({ table: z.literal('events'), value: tables.events }),
  z.strictObject({ table: z.literal('witnesses'), value: tables.witnesses }),
])
const base = {
  publishable: z.literal(true), batch: id, task: id,
  previous: z.string().regex(/^[a-f0-9]{64}$/),
  elapsedSeconds: z.number().nonnegative().optional()
}
const item = z.discriminatedUnion('state', [
  z.strictObject({ ...base, state:z.literal('candidate'), edits:z.array(edit).min(1) }),
  z.strictObject({ ...base, state:z.literal('deferred'), reason:z.enum(['缺月','同名待辨','來源歧異','缺少依據']) }),
  z.strictObject({ ...base, state:z.literal('failed'), reason:z.enum(['缺文','拒絕存取','缺字','格式變更']), retryAfter:z.iso.date().optional() }),
])
type Task = z.infer<typeof task>
type Item = z.infer<typeof item>
type Plan = z.infer<typeof manifest>
const hash = (data:unknown) => digest(JSON.stringify(data))
const read = (path:string) => JSON.parse(readFileSync(path,'utf8'))
const sequence = (index:number) => String(index+1).padStart(6,'0')+'.json'

function validate(input:unknown, plan:Plan, next:Task|undefined, previous:string) {
  const row = item.parse(input)
  if(row.previous!==previous || row.batch!==plan.id || row.task!==next?.id)
    throw Error('批次、前版或下一筆任務不符，請先讀取交接摘要')
  if(row.state==='candidate'){
    const seen=new Set<string>()
    for(const {table,value} of row.edits){
      if ((table==='seats'?value.ruleSource:value.source)!==next.source) throw Error('候選與任務來源不符')
      const key=table+'/'+value.id
      if(seen.has(key)) throw Error('同筆候選重複 '+key)
      seen.add(key)
    }
  }
  return row
}

export function batches(data:Archive, root='data'){
  const dir=root+'/collection'
  const visited=new Set<string>()
  const result=readdirSync(dir).sort().map(file=>{
    const plan=manifest.parse(read(dir+'/'+file))
    if(file!==plan.id+'.json' || new Set(plan.tasks.map(t=>t.id)).size!==plan.tasks.length)
      throw Error('批次檔名或任務識別碼錯誤 '+file)
    visited.add(plan.id)
    const sources=plan.tasks.map(t=>{
      const source=data.sources.find(s=>s.id===t.source)
      if(!source) throw Error('無此來源 '+t.source)
      return source.url
    })
    const folder=root+'/candidates/'+plan.id
    const files=existsSync(folder)?readdirSync(folder).filter(f=>!f.endsWith('.tmp')).sort():[]
    let head=hash({plan,sources})
    const rows:Item[]=[]
    for(const [i,name] of files.entries()){
      if(name!==sequence(i)) throw Error('候選紀錄缺號或檔名錯誤 '+name)
      const row=validate(read(folder+'/'+name),plan,plan.tasks[i],head)
      head=hash(row)
      rows.push(row)
    }
    const next=plan.tasks[rows.length] as Task|undefined
    const summary={
      batch:plan.id, parser:plan.parser, total:plan.tasks.length, processed:rows.length,
      candidates:rows.filter(r=>r.state==='candidate').length,
      unresolved:rows.filter(r=>r.state!=='candidate').map(({task,state,reason,...rest})=>({
        task,state,reason,...('retryAfter' in rest?{retryAfter:rest.retryAfter}:{})
      })),
      next:next??null, previous:head
    }
    return {plan,rows,folder,summary}
  })
  if(existsSync(root+'/candidates')) for(const name of readdirSync(root+'/candidates')){
    if(!visited.has(name)) throw Error('候選沒有批次清單 '+name)
  }
  return result
}

type Batch = ReturnType<typeof batches>[number]
export function checkpoint(batch:Batch,input:unknown) {
  const {plan,folder,rows,summary}=batch
  const row=validate(input,plan,summary.next??undefined,summary.previous)
  mkdirSync(folder,{recursive:true})
  const temp=folder+'/'+randomUUID()+'.tmp'
  writeFileSync(temp,JSON.stringify(row,null,2)+'\n',{flag:'wx'})
  try{
    // 以檔名保證同一序號只能建立一次。中斷時只有完整檔案才計入進度。
    linkSync(temp,folder+'/'+sequence(rows.length))
  }finally{unlinkSync(temp)}
}

export function reviewLines({plan,rows}:Batch){
  return rows.flatMap((row,i)=>{
    if(row.state!=='candidate')return []
    const {source,location,topic}=plan.tasks[i]
    return [JSON.stringify({
      source,location,parser:plan.parser,edition:plan.id+'-'+row.task,
      rights:'公開候選摘要，請回查原文後裁決',
      body:topic+' · '+source+' '+location,
      edits:row.edits.map(({table,value})=>({table,id:value.id,value}))
    })]
  }).join('\n')
}
