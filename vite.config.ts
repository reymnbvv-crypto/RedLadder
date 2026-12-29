import { defineConfig } from 'vite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import react from '@vitejs/plugin-react'
import { localReview } from './tools/history/server.ts'
export default defineConfig(({command,isPreview})=>({
  base:command==='build'||isPreview?'/RedLadder/':'/',
  define:{
    __DATA__:JSON.stringify(JSON.parse(readFileSync('public/archive/data.json','utf8')).version),
    __RELEASE__:JSON.stringify(createHash('sha256').update(readFileSync('public/archive/manifest.json')).digest('hex')),
    __COMMIT__:JSON.stringify(process.env.GITHUB_SHA||'local'),
  },
  plugins:[react(),localReview()],
  build:{rollupOptions:{output:{manualChunks(id){
    if(id.includes('/node_modules/opencc-js/'))return 'text-search'
  }}}},
  server:{host:'127.0.0.1',port:5173,strictPort:true,cors:false,fs:{deny:['**/.local/**','**/.git/**','**/.env*','**/*.{crt,pem}']}},
}))
