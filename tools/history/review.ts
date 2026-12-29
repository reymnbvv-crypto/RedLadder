import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync, linkSync, unlinkSync, openSync, closeSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { approved, applyChanges, digest, rebuild, type Edit } from './library.ts'
import { keys,termNumber } from '../../packages/domain/schema.ts'
import {declarations} from '../../packages/domain/events.ts'
import { candidates,problem } from './extract.ts'
export { problem } from './extract.ts'

const note = z.string().trim().min(1).max(180)
const edit = z.strictObject({table:z.enum(keys), id:note, value:z.unknown()})
const input = z.strictObject({
  source:note, edition:note, rights:note, parser:note, location:note, body:z.string(),
  edits:z.array(edit).default([]), count:z.int().positive().optional(),
  target:z.union([
    z.strictObject({prefix:note,person:note}),
    z.strictObject({prefix:note,term:termNumber,rank:z.enum(['委員','候補委員'])}),
  ]).optional()
})
const decision = z.strictObject({
  expected:note, key:note, action:z.enum(['待查','退回','採用','撤回']),
  reason:note, edits:z.array(edit)
})
export type Draft = z.infer<typeof input> & {key:string; issue:string; status:string; imported:string; notes:string[]}
interface Queue { drafts: Draft[] }
interface Revision { id:string; key:string; previous:string; reason:string; edits:Edit[] }

// 只有成功取得新檔案控制代碼才負責移除暫存檔。磁碟不足、改名及建立連結失敗都須清理。
function stage(temp:string,body:string,publish:()=>void){
  const fd=openSync(temp,'wx')
  try{
    try{writeFileSync(fd,body)}finally{closeSync(fd)}
    publish()
  }finally{
    if(existsSync(temp))unlinkSync(temp)
  }
}

// 單一管理程序同步寫入，CLI 和瀏覽器均以工作區版本進行比較。
export function desk(dir = 'data/approved', work = '.local/inbox') {
  mkdirSync(work, {recursive:true})
  const file = work + '/queue.json'
  const folder = dir + '/changes'
  function save(queue:Queue) {
    const temp = work + '/' + randomUUID()
    stage(temp,JSON.stringify(queue),()=>renameSync(temp,file))
  }
  function state() {
    const queue:Queue = existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : {drafts:[]}
    const revisions:Revision[] = existsSync(folder) ? readdirSync(folder).filter(f=>f.endsWith('.json')).sort()
      .map(f=>JSON.parse(readFileSync(folder+'/'+f,'utf8'))) : []
    // 撤回以另一筆修訂反向套用。再次撤回可復原，舊的候選與異議不會消失。
    for(const d of queue.drafts){
      if(d.status==='已採用') d.status=d.notes.at(-1)?.startsWith('退回')?'退回':'待查'
    }
    const hidden=new Set<string>()
    for (const rev of revisions.toReversed()) {
      if (hidden.has(rev.id)) continue
      if (rev.key.startsWith('r')) hidden.add(rev.key)
      const draft = queue.drafts.find(d=>d.key===rev.key)
      if (draft) draft.status='已採用'
    }
    const data = approved(dir)
    const version = digest(JSON.stringify({queue,revisions,data}))
    return {queue,revisions,version,data}
  }
  function ingest(lines:string, limit=100) {
    const rows = lines.split(/\r?\n/).filter(l=>l.trim())
    const {queue,data} = state()
    let added = 0
    for (const line of rows) {
      const row = input.parse(JSON.parse(line))
      const key = digest(JSON.stringify(row))
      if (queue.drafts.some(x=>x.key===key)) continue
      let issue = problem(row.body,row.target && 'person' in row.target ? undefined : row.count)
      if(row.target && !issue){
        try{
          const lists='term' in row.target?declarations(data):undefined
          row.edits.push(...candidates(row.body,row.source,row.target,row.count,lists))
        }catch(error){issue=String(error)}
      }
      queue.drafts.push({...row,key,issue,status: issue ? '阻擋':'待查',notes:[],imported:new Date().toISOString()})
      save(queue) // 每筆完成才推進，重送同一檔即可續接。
      if (++added >= limit) break
    }
    return added
  }
  function decide(request:unknown) {
    const {key,action,reason,expected,edits} = decision.parse(request)
    const {queue,revisions,version,data} = state()
    if (version!==expected) throw Error('前版已更新，請重新載入並比對差異')
    const draft = queue.drafts.find(d=>d.key===key)
    const last = revisions.at(-1)
    if (action==='撤回' ? !last || key !== last.id : !draft || draft.status==='已採用') throw Error('裁決已失效')
    if (action==='待查' || action==='退回') {
      draft!.status=action
      draft!.notes.push(action+' · '+reason)
      if (edits.length) draft!.edits=edits
      save(queue)
      return
    }
    if (action==='採用' && (draft!.issue || !edits.length)) throw Error('未通過來源檢查或缺少事實')
    const changes = action==='撤回' ? last!.edits.map(e=>({...e,value:e.before})) : edits
    const checked = applyChanges(data,changes)
    rebuild(data)
    mkdirSync(folder,{recursive:true})
    const id='r'+String(revisions.length+1).padStart(7,'0')
    const revision = {id,key,previous:last?.id ?? 'base',reason,edits:checked}
    const temp = folder + '/' + randomUUID() + '.tmp'
    // 原子建立且不覆蓋已存在的修訂。即使程序隨即結束，重開也能由 key 辨識已採用批次。
    stage(temp,JSON.stringify(revision,null,2)+'\n',()=>linkSync(temp,folder+'/'+id+'.json'))
  }
  // 命令列與本機網頁共用 SQLite 寫鎖。程序中止後由 SQLite 自動釋放。
  function write<T>(apply:()=>T) {
    const lock = new DatabaseSync(work+'/inbox.sqlite')
    try{
      lock.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
      const result=apply()
      lock.exec('COMMIT')
      return result
    }finally{lock.close()}
  }
  return {
    state,
    ingest:(lines:string,limit=100)=>write(()=>ingest(lines,limit)),
    decide:(request:unknown)=>write(()=>decide(request))
  }
}
export type DeskState = ReturnType<ReturnType<typeof desk>['state']>
