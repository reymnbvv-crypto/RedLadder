import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { approved, rebuild } from './library.ts'
import { keys } from '../../packages/domain/schema.ts'

mkdirSync('.local', { recursive: true })
const next = '.local/build-' + process.pid + '-' + Date.now() + '.sqlite'
const pack = rebuild(approved(), next)
const json = JSON.stringify(pack)
mkdirSync('public/archive', { recursive: true })
writeFileSync('.local/pack-' + process.pid, json)
renameSync(next, '.local/archive.sqlite')
renameSync('.local/pack-' + process.pid, 'public/archive/data.json')
console.log(pack.version, Object.fromEntries(keys.map(k => [k, pack[k].length])))
