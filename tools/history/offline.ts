import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import type {Release} from '../../packages/runtime/world.ts'

export function archiveAssets(manifest:Release,indexHash:string){
  return [
    'archive/data.json?v='+manifest.data,
    'archive/world.json?v='+manifest.files.world.sha256,
    ...(manifest.partitions??[]).map(p=>'archive/'+p.path+'?v='+p.sha256),
    'archive/manifest.json?v='+indexHash
  ]
}

// 用輸出內容命名快取。固定索引、史料和靜態資源要同批通過完整性檢查。
export function offline(manifest:Release,art:string[],buildId:string){
  const hash=(path:string)=>createHash('sha256').update(readFileSync('dist/'+path))
  const index='archive/manifest.json'
  const files=[
    'index.html',...art,
    ...readdirSync('dist/assets').filter(p=>/\.(js|css)$/.test(p)).map(p=>'assets/'+p),
    ...archiveAssets(manifest,hash(index).digest('hex'))
  ]
  const records=files.map(path=>[path,'sha256-'+hash(path.split('?')[0]).digest('base64')])
  const key=createHash('sha256').update(JSON.stringify(records)).digest('hex')
  const code=`const root=self.registration.scope
const prefix='shitu-'+root+'-'
const name=prefix+'${key}'
const assets=new Map(${JSON.stringify(records)}.map(([file,digest])=>[new URL(file,root).href,digest]))
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(name)
  await cache.addAll(Array.from(assets,([url,integrity])=>new Request(url,{cache:'reload',integrity})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await self.clients.claim()
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k)
})()))
self.addEventListener('message',e=>{
  if(e.data==='career')e.ports[0]?.postMessage(${JSON.stringify(buildId)})
  if(e.data==='version')e.ports[0]?.postMessage('${hash(index).digest('hex')}')
})
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||!req.url.startsWith(root))return
  const url=new URL(req.url)
  const doc=req.mode==='navigate' && [root,root+'index.html'].includes(url.origin+url.pathname)
  const font=req.destination==='font'&&req.url.startsWith(root+'assets/')
  if(!doc&&!assets.has(req.url)&&!font)return
  event.respondWith((async()=>{
    const cache=await caches.open(name)
    if(doc){
      try{
        const response=await fetch(req,{cache:'no-cache'})
        if(response.ok)return response
      }catch{}
      return await cache.match(root+'index.html')||Response.error()
    }
    const hit=await cache.match(req)
    if(hit)return hit
    const fresh=await fetch(req)
    if(font&&fresh.ok)await cache.put(req,fresh.clone()).catch(()=>{})
    return fresh
  })())
})
`
  new Function(code)
  writeFileSync('dist/sw.js',code)
}
