import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { desk } from './review.ts'
const path = resolve(process.argv[2] || '.local/batch.jsonl')
if (!path.startsWith(resolve('.local') + '/')) throw Error('請將候選檔放在專案 .local/ 目錄')
console.log('新增候選筆數',desk().ingest(readFileSync(path,'utf8'), Number(process.argv[3] || 100)))
