import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { approved, rebuild } from './library.ts'
import { keys } from '../../packages/domain/schema.ts'
import { release } from './release.ts'

mkdirSync('.local', { recursive: true })
const next = '.local/build-' + process.pid + '-' + Date.now() + '.sqlite'
const pack = rebuild(approved(), next)
const json = JSON.stringify(pack)
const {world,manifest}=release(pack)
mkdirSync('public/archive', { recursive: true })
writeFileSync('.local/pack-' + process.pid, json)
renameSync(next, '.local/archive.sqlite')
renameSync('.local/pack-' + process.pid, 'public/archive/data.json')
for(const [file,contents] of Object.entries({world,manifest})){
  const pending='.local/'+file+'-'+process.pid
  writeFileSync(pending,JSON.stringify(contents))
  renameSync(pending,'public/archive/'+file+'.json')
}
console.log('世界資料版',manifest.revision)
console.log(pack.version, Object.fromEntries(keys.map(k => [k, pack[k].length])))
