import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { localReview } from './tools/history/server.ts'
export default defineConfig(({command})=>({
  base:command==='build'?'/RedLadder/':'/',
  plugins:[react(),localReview()],
  server:{host:'127.0.0.1',port:5173,strictPort:true,cors:false,fs:{deny:['**/.local/**','**/.git/**','**/.env*','**/*.{crt,pem}']}},
}))
