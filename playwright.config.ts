import {defineConfig} from '@playwright/test'
import {existsSync} from 'node:fs'

const path=process.env.CHROME_BIN || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
// 發布後，僅在明確指定的 Pages 站點重跑 @pages 的玩家操作，不啟動本機服務。
const site=process.env.SHITU_PAGES_SITE
const published=site&&site.replace(/\/?$/, '/')
export default defineConfig({
  testDir:'./tests/browser',
  workers:1,
  grep:published?/@pages/:undefined,
  // 功能測例等待前史預推及年結寫入。玩家回合的耗時另以瀏覽器逐次量測。
  timeout:120_000,
  expect:{timeout:30_000},
  use:{
    launchOptions:{executablePath:path},
    baseURL:published||'http://127.0.0.1:4173/RedLadder/',
    viewport:{width:1366,height:890}
  },
  webServer:published?undefined:[
    {command:'npm run preview',url:'http://127.0.0.1:4173/RedLadder/'},
    {command:'npx --no-install vite --port 5174',url:'http://127.0.0.1:5174/apps/editor/',env:{EDITOR_TEST:'isolated'}}
  ]
})
