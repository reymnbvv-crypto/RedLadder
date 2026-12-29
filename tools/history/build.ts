import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { approved, rebuild } from './library.ts'
import { keys } from '../../packages/domain/schema.ts'
import { release } from './release.ts'

mkdirSync('.local', { recursive: true })
const next = '.local/build-' + process.pid + '-' + Date.now() + '.sqlite'
const pack = rebuild(approved(), next)
const json = JSON.stringify(pack)
const parts=new Map<string,string>()
const {world,manifest}=release(pack,undefined,(path,text)=>parts.set(path,text))
mkdirSync('public/archive/parts', { recursive: true })
writeFileSync('.local/pack-' + process.pid, json)
renameSync(next, '.local/archive.sqlite')
renameSync('.local/pack-' + process.pid, 'public/archive/data.json')
for(const [path,text] of parts){
  const pending='.local/part-'+process.pid
  writeFileSync(pending,text)
  renameSync(pending,'public/archive/'+path)
}
// 核定區域或期別縮減時，已撤下的產物不得再由 Vite 帶入發布目錄。
for(const name of readdirSync('public/archive/parts')){
  if(/^[a-f0-9]{24}\.json$/.test(name)&&!parts.has('parts/'+name))
    renameSync('public/archive/parts/'+name,'.local/retired-'+process.pid+'-'+name)
}
for(const [file,contents] of Object.entries({world,manifest})){
  const pending='.local/'+file+'-'+process.pid
  writeFileSync(pending,JSON.stringify(contents))
  renameSync(pending,'public/archive/'+file+'.json')
}
console.log('世界資料版',manifest.revision)
console.log(pack.version, Object.fromEntries(keys.map(k => [k, pack[k].length])))
