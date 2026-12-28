import {defineConfig} from '@playwright/test'
import {existsSync} from 'node:fs'

const path=process.env.CHROME_BIN || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
export default defineConfig({
  testDir:'./tests/browser',
  workers:1,
  timeout:40_000,
  expect:{timeout:9_000},
  use:{
    launchOptions:{executablePath:path},
    baseURL:'http://127.0.0.1:4173/RedLadder/',
    viewport:{width:1366,height:890}
  },
  webServer:[
    {command:'npm run preview',url:'http://127.0.0.1:4173/RedLadder/'},
    {command:'npx --no-install vite --port 5174',url:'http://127.0.0.1:5174/apps/editor/',env:{EDITOR_TEST:'isolated'}}
  ]
})
