import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import type {Action,Request,Result,Setup} from '../../../packages/career/api.ts'
import {portable,parsePortable} from '../../../packages/career/storage/codec.ts'
import {civilDay,periodOf} from '../../../packages/career/time.ts'
import {digest,type Evidence} from './record1e.ts'

export type Move=[at:number,action:Action]
export type Recording={
  id:string;setup:Setup;version:string;world:string;engine:string;worker:string
  commands:string;moves:Move[];outcome:Evidence
}

// 在獨立瀏覽器環境使用正式 Worker、IndexedDB 和匯入格式。不傳世界快照，僅送達同一局的原始指令。
export async function verify(run:Recording,worker:string,port:number){
  const {moves,outcome,setup,world,version}=run
  const term=outcome.secretary[0]
  assert(term,'本局未曾擔任總書記，不能當作換屆存讀證據。')
  const t=periodOf(civilDay(term.from))
  const handoff=outcome.keyChoices.find(q=>q.at===t&&q.title.includes('總書記')&&q.id.startsWith('high-confirm-'))
  assert(handoff,'缺少本人就任交接來文')
  const intention=outcome.keyChoices.findLast(q=>q.index<handoff.index&&/^high-(prepare|consent)-/.test(q.id))
  const before=intention&&intention.at===t?intention.index:moves.findIndex(q=>q[0]===t)
  const after=handoff.index+1
  assert(before>=0&&before<after&&after<moves.length)
  const data={version,world,setup}
  const actions=moves.map(q=>q[1])
  const json=await portable({...data,actions:actions.slice(0,before)})
  const {preview}=await import('vite'),{chromium}=await import('@playwright/test')
  const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true},logLevel:'error'})
  try{
    const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||
      (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
    try{
      const page=await browser.newPage(),base='http://127.0.0.1:'+port+'/RedLadder/'
      await page.goto(base+'version.json')
      const result=await page.evaluate(async({base,worker,json,through,one})=>{
        const client=new Worker(new URL(worker,base),{type:'module'})
        let serial=0
        function request(request:Request){
          return new Promise<Result>((resolve,reject)=>{
            const id=++serial
            client.onerror=ev=>reject(Error(ev.message))
            client.onmessage=({data})=>{
              const r:Result=data.result
              if(data.id!==id||!r?.view||r.dirty||r.error)reject(Error(r?.error||data.error||'沒有已儲存的生涯畫面'))
              else resolve(r)
            }
            client.postMessage({id,request,base})
          })
        }
        const stamp=async(value:unknown)=>{
          const bytes=new TextEncoder().encode(JSON.stringify(value))
          return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
        }
        async function saveAndLoad(old:Result){
          const saved=await request({type:'manual'})
          const slot=saved.slots.find(s=>s.mode==='手動'&&!old.slots.some(q=>q.key===s.key))
          if(!slot)throw Error('未取得獨立手動檔')
          const fresh=await request({type:'load',key:slot.key})
          const v=fresh.view!,view=await stamp(v)
          if(view!==await stamp(old.view)||view!==await stamp(saved.view))throw Error('手動存讀前後畫面有差異')
          return {view,id:v.me.id,date:v.date,t:v.t,active:v.active,central:v.centralOnly,post:v.me.post,
            terms:await stamp(v.me.terms),family:await stamp(v.family),cases:await stamp(v.cases),
            agenda:v.decision?.title,rights:v.decision?.options.filter(q=>!q.disabled).map(q=>q.id)}
        }
        try{
          let reply=await request({type:'import',json})
          const left=await saveAndLoad(reply)
          for(const action of through)reply=await request({type:'act',action})
          const right=await saveAndLoad(reply)
          const next=await request({type:'act',action:one})
          const file=await request({type:'export'})
          if(!file.json)throw Error('手動讀檔續推後未能匯出')
          return {left,right,continued:next.view!.date,file:file.json}
        }finally{client.terminate()}
      },{base,worker,json,through:actions.slice(before,after),one:actions[after]})
      const {file,...checks}=result
      const progress=await parsePortable(file)
      assert.deepEqual(progress,{...data,actions:actions.slice(0,after+1)})
      assert.equal(checks.left.id,outcome.player)
      assert.equal(checks.right.id,outcome.player)
      assert.equal(checks.left.t,moves[before][0])
      assert.equal(checks.right.t,moves[after][0])
      return {browser:browser.version(),commands:run.commands,worker:run.worker,before,after,
        ...checks,exported:digest(progress),continuedCommands:progress.actions.length}
    }finally{await browser.close()}
  }finally{await server.close()}
}
