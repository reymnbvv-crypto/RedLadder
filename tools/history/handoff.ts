import { readFileSync } from 'node:fs'
import { approved, rebuild } from './library.ts'
import { batches, checkpoint, reviewLines } from './collection.ts'
import { desk } from './review.ts'

const [action='status',id,file]=process.argv.slice(2)
const pack=rebuild(approved())
const list=batches(pack)
const batch=list.find(b=>b.plan.id===id)
if(action==='status'){
  console.log('核定資料版',pack.version)
  console.log(JSON.stringify(list.map(b=>b.summary),null,2))
}else if(!batch) throw Error('請指定現有的批次編號')
else if(action==='restore'){
  console.log('新增本機待審筆數',desk().ingest(reviewLines(batch),batch.rows.length))
}else if(action==='record'){
  if(!/^\.local\/[\w-]+\.json$/.test(file??''))throw Error('請使用 .local/ 下的單一公開提案檔')
  checkpoint(batch,JSON.parse(readFileSync(file,'utf8')))
  console.log(batches(pack).find(b=>b.plan.id===id)!.summary)
}else throw Error('可使用 status、restore 或 record')
