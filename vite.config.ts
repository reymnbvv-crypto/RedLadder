import { defineConfig } from 'vite'
import {readFileSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import react from '@vitejs/plugin-react'
import { localReview } from './tools/history/server.ts'
const buildId=process.env.GITHUB_SHA||randomUUID()
export default defineConfig(({command,isPreview})=>({
  base:command==='build'||isPreview?'/RedLadder/':'/',
  define:{
    __DATA__:JSON.stringify(JSON.parse(readFileSync('public/archive/data.json','utf8')).version),
    __RELEASE__:JSON.stringify(createHash('sha256').update(readFileSync('public/archive/manifest.json')).digest('hex')),
    __COMMIT__:JSON.stringify(buildId),
  },
  plugins:[react(),localReview(),{
    name:'career-build-id',
    transformIndexHtml(){return [{tag:'meta',attrs:{name:'shitu-build',content:buildId},injectTo:'head'}]}
  },{
    // 目標瀏覽器已支援 WOFF2。移除同一字型的重複 WOFF 檔，保留分段按需載入。
    name:'fontsource-woff2',enforce:'pre',apply:'build',
    transform(code,id){
      if(/\/node_modules\/@fontsource\/noto-(sans|serif)-tc\/\d+\.css$/.test(id)){
        return code.replace(/,\s*url\([^)]*\.woff\) format\('woff'\)/g,'')
      }
    }
  }],
  build:{rollupOptions:{output:{manualChunks(id){
    if(id.includes('/node_modules/opencc-js/'))return 'text-search'
  }}}},
  server:{host:'127.0.0.1',port:5173,strictPort:true,cors:false,fs:{deny:['**/.local/**','**/.git/**','**/.env*','**/*.{crt,pem}']}},
}))
