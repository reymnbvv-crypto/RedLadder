import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync, linkSync, unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { approved, applyChanges, digest, rebuild, type Edit } from './library.ts'
import { keys } from '../../packages/domain/schema.ts'

const note = z.string().trim().min(1).max(180)
const edit = z.strictObject({table:z.enum(keys), id:note, value:z.unknown()})
const input = z.strictObject({
  source:note, edition:note, rights:note, parser:note, location:note, body:z.string(),
  edits:z.array(edit).default([]), count:z.int().positive().optional()
})
const decision = z.strictObject({
  expected:note, key:note, action:z.enum(['待查','退回','採用','撤回']),
  reason:note, edits:z.array(edit)
})
export type Draft = z.infer<typeof input> & {key:string; issue:string; status:string; imported:string; notes:string[]}
interface Queue { drafts: Draft[] }
interface Revision { id:string; key:string; previous:string; reason:string; edits:Edit[] }

export function problem(body:string, expected?:number) {
  if (!body.trim() || /(?:^|\s)(nan|null|undefined)(?=\s|$)/i.test(body)) return '來源缺文'
  if (/[?？�□]/u.test(body)) return '姓名或正文缺字'
  if (expected && body.trim().split(/\s+/u).length !== expected) return '名額不符'
  return ''
}

// 單一管理程序同步寫入，CLI 和瀏覽器均以工作區版本進行比較。
export function desk(dir = 'data/approved', work = '.local/inbox') {
  mkdirSync(work, {recursive:true})
  const file = work + '/queue.json'
  const folder = dir + '/changes'
  function save(queue:Queue) {
    const temp = work + '/' + randomUUID()
    writeFileSync(temp, JSON.stringify(queue), {flag:'wx'})
    renameSync(temp,file)
  }
  function state() {
    const queue:Queue = existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : {drafts:[]}
    const revisions:Revision[] = existsSync(folder) ? readdirSync(folder).filter(f=>f.endsWith('.json')).sort()
      .map(f=>JSON.parse(readFileSync(folder+'/'+f,'utf8'))) : []
    for (const rev of revisions) {
      const draft = queue.drafts.find(d=>d.key===rev.key)
      if (draft) draft.status='已採用'
    }
    const data = approved(dir)
    const version = digest(JSON.stringify({queue,revisions,data}))
    return {queue,revisions,version,data}
  }
  function ingest(lines:string, limit=100) {
    const rows = lines.split(/\r?\n/).filter(l=>l.trim())
    const {queue} = state()
    let added = 0
    for (const line of rows) {
      const row = input.parse(JSON.parse(line))
      const key = digest(JSON.stringify(row))
      if (queue.drafts.some(x=>x.key===key)) continue
      const issue = problem(row.body,row.count)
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
    writeFileSync(temp,JSON.stringify(revision,null,2)+'\n',{flag:'wx'})
    // 原子建立且不覆蓋已存在的修訂。即使程序隨即結束，重開也能由 key 辨識已採用批次。
    linkSync(temp,folder+'/'+id+'.json')
    unlinkSync(temp)
  }
  return {state,ingest,decide}
}
export type DeskState = ReturnType<ReturnType<typeof desk>['state']>
