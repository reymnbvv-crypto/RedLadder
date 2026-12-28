import { randomUUID } from 'node:crypto'
import {copyFileSync, mkdirSync, mkdtempSync} from 'node:fs'
import type { Plugin } from 'vite'
import { desk } from './review.ts'

export function localReview(): Plugin {
  return {
    name:'local-review', apply:'serve',
    configureServer(server) {
      const token=randomUUID()
      const service=process.env.EDITOR_TEST==='isolated'?testDesk():desk()
      server.middlewares.use('/review',async (req,res)=>{
        const authority='127.0.0.1:'+server.config.server.port
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Content-Type','application/json')
        const send=(status:number,data:unknown)=>{res.statusCode=status;res.end(JSON.stringify(data))}
        if (req.headers.host!==authority || (req.headers.origin && req.headers.origin!=='http://'+authority))
          return send(403,{error:'限本機同源連線'})
        try {
          if (req.method==='GET') return send(200,{...service.state(),token})
          if (req.method!=='POST' || !req.headers.origin || req.headers['x-review']!==token)
            return send(403,{error:'工作階段已過期'})
          let raw=''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            raw+=chunk
            if (raw.length>2_000_000) return send(413,{error:'請拆分檔案'})
          }
          const body=JSON.parse(raw)
          if (typeof body.lines==='string') service.ingest(body.lines)
          else service.decide(body)
          send(200,{...service.state(),token})
        } catch(error) { send(409,{error:String(error)}) }
      })
    }
  }
}

function testDesk(){
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/browser-')
  copyFileSync('data/approved/core.json',dir+'/core.json')
  return desk(dir,dir+'/inbox')
}
