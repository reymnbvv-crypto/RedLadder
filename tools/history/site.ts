import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {approved,rebuild} from './library.ts'
import {release} from './release.ts'
import {offline} from './offline.ts'
import {edition} from '../../packages/career/service.ts'

const pack=rebuild(approved())
const output=readFileSync('dist/archive/data.json','utf8')
if(output!==JSON.stringify(pack)) throw Error('部署包重建不一致')
const {world,manifest}=release(pack,undefined,(path,expected)=>{
  const text=readFileSync('dist/archive/'+path,'utf8')
  if(text!==expected||/pilot-07|demo-07|公開候選摘要|queue\.json/.test(text))
    throw Error('核定分區重建不符 '+path)
})
for(const [file,contents] of Object.entries({world,manifest})){
  const text=readFileSync('dist/archive/'+file+'.json','utf8')
  if(text!==JSON.stringify(contents)||/pilot-07|demo-07|公開候選摘要|queue\.json/.test(text))
    throw Error('世界資料內容不符 '+file)
}
const artwork=['city-gate.webp','canal.webp','ridges.svg','seal.svg']
const allowed=['index.html','archive/data.json','archive/world.json','archive/manifest.json','archive/parts',
  ...manifest.partitions!.map(p=>'archive/'+p.path),...artwork]
for(const path of readdirSync('dist',{recursive:true,encoding:'utf8'})){
  if(allowed.includes(path)||path==='assets'||path==='archive')continue
  if(!/^assets\/[\w-]+\.(?:woff2?|js|css)$/.test(path))throw Error('未列入發布清單 '+path)
  if(path.endsWith('.js')&&/x-review|data\/candidates|data\/collection|公開候選摘要|裁決理由|queue\.json|\/apps\/editor/.test(readFileSync('dist/'+path,'utf8')))throw Error('管理功能外洩')
}
const notices=['@fontsource/noto-sans-tc','@fontsource/noto-serif-tc','lucide-react','react','react-dom','scheduler','zod','opencc-js']
writeFileSync('dist/licenses.txt',notices.map(name=>name+'\n'+readFileSync('node_modules/'+name+'/LICENSE','utf8')).concat(['THIRD_PARTY_LICENSES.md','LICENSES/Apache-2.0.txt'].map(file=>readFileSync('node_modules/opencc-js/'+file,'utf8'))).join('\n\n'))
const buildId=readFileSync('dist/index.html','utf8').match(/name="shitu-build" content="([\w-]+)"/)?.[1]
if(!buildId||process.env.GITHUB_SHA&&buildId!==process.env.GITHUB_SHA)throw Error('靜態頁建置識別不一致')
offline(manifest,artwork,buildId)
const worker=readdirSync('dist/assets').find(path=>/^careerWorker-[\w-]+\.js$/.test(path))
if(!worker||!readFileSync('dist/assets/'+worker,'utf8').includes(edition))throw Error('生涯模組缺少版本標記')
const version={career:edition,careerWorker:'assets/'+worker,commit:buildId,version:pack.version,format:pack.format,rules:manifest.rules,world:manifest.revision}
writeFileSync('dist/version.json',JSON.stringify(version)+'\n')
console.log(version)
