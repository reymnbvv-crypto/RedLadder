import {readdirSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {edition} from '../../../packages/career/api.ts'
import {key,hash,type Move,type Plan} from './policy.ts'
import type {Result} from './metrics.ts'

export type Entry={id:string;plan:Plan;result:Result;trail?:Move[]}
export type Run=Entry&{edition:string;schema:string;engine:string;checksum:string}
const schema='career-sample-1'

let engineId:string|undefined
export function fingerprint(){
  if(engineId)return engineId
  const root=fileURLToPath(new URL('../../../',import.meta.url))
  const paths=['tools/career/sample.ts']
  for(const dir of ['packages','data/scenarios','tools/career/sample']){
    for(const file of readdirSync(join(root,dir),{recursive:true,encoding:'utf8'}))if(/\.(ts|json)$/.test(file))
      paths.push((dir+'/'+file).replaceAll('\\','/'))
  }
  engineId=hash(paths.sort().map(f=>f+' '+hash(readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n'))).join('\n'))
  return engineId
}
export function pack(plan:Plan,result:Result,trail?:Move[]):Run{
  const meta={schema,edition,engine:fingerprint(),plan,id:key(plan),result}
  return {...meta,...(trail?{trail}:{}),checksum:hash(JSON.stringify(meta))}
}
export function readRuns(paths:string[]){
  const ids=new Map<string,Run>()
  for(const path of paths){
    const lines=readFileSync(path,'utf8').trimEnd().split('\n')
    for(const [index,line] of lines.entries()){
      const where=path+' 第 '+(index+1)+' 行'
      let row:Run
      try{row=JSON.parse(line) as Run}
      catch{throw Error(where+' 不是完整 JSON，請核對分片。')}
      if(!row||row.engine!==fingerprint()||row.schema!==schema||row.edition!==edition)
        throw Error(where+' 與本機驗收工具或規則版本不同。')
      if(row.id!==key(row.plan)||pack(row.plan,row.result).checksum!==row.checksum||
        row.trail&&(hash(JSON.stringify(row.trail))!==row.result.actionDigest||row.trail.length!==row.result.actions))
        throw Error(where+' 場次、操作或結果摘要不符。')
      if(ids.has(row.id))throw Error('重複場次不可合併 · '+row.id)
      ids.set(row.id,row)
    }
  }
  return ids
}
