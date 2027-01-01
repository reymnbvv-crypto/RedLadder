import {expect,test} from '@playwright/test'
import {edition} from '../../packages/career/api.ts'

test('頁面、版本檔與離線包使用同一建置識別，只淘汰本站舊快取',{tag:'@pages'},async({page:p,context})=>{
  test.setTimeout(240000)
  // 初訪純資料檔，先在同一來源留下前一批快取，接著讓正式 SW 完整安裝及接管。
  const response=await p.goto('./version.json')
  expect(response?.ok()).toBe(true)
  const version=await response!.json()
  expect(version.career).toBe(edition)
  const id:string=version.commit
  if(process.env.GITHUB_SHA)expect(id).toBe(process.env.GITHUB_SHA)
  else expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  const old=await p.evaluate(async()=>{
    const scope=new URL('.',location.href).href,name='shitu-'+scope+'-previous'
    const previous=await caches.open(name)
    await previous.put(scope+'index.html',new Response('舊分頁'))
    await caches.open('another-application')
    return name
  })
  await p.goto('./')
  await expect(p.locator('meta[name="shitu-build"]')).toHaveAttribute('content',id)
  const link=p.locator('main footer a[href*="/commit/"]')
  if(process.env.GITHUB_SHA)await expect(link).toHaveAttribute('href','https://github.com/reymnbvv-crypto/RedLadder/commit/'+id)
  else{
    await expect(link).toHaveCount(0)
    await expect(p.locator('main footer')).toContainText('本機版 '+id.slice(0,8))
  }
  await p.locator('.career-invite a[href="#career"]').click()
  const footer=p.locator('.st-colophon')
  for(const part of [version.career,id.slice(0,8),'離線就緒'])await expect(footer).toContainText(part,{timeout:120000})
  await expect.poll(()=>p.evaluate(()=>caches.keys())).not.toContain(old)
  const local=await p.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready
    const {port1,port2}=new MessageChannel()
    const message=new Promise<string>(resolve=>{port1.onmessage=e=>{resolve(e.data);port1.close()}})
    navigator.serviceWorker.controller!.postMessage('career',[port2])
    const index=await caches.match(registration.scope+'index.html')
    const parsed=new DOMParser().parseFromString(await index!.text(),'text/html')
    const manifest=await caches.match(registration.scope+'archive/manifest.json',{ignoreSearch:true})
    const {partitions,coverage}=await manifest!.json()
    let entries=0
    for(const part of partitions){
      const cached=await caches.match(registration.scope+'archive/'+part.path+'?v='+part.sha256)
      if(!cached)throw Error('快取缺少資料分包')
      const bytes=await cached.arrayBuffer()
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
      if(digest!==part.sha256||bytes.byteLength!==part.bytes)throw Error('快取分包與清單不符')
      entries+=JSON.parse(new TextDecoder().decode(bytes)).rows.entries.length
    }
    if(!partitions.length||entries!==coverage.entries)throw Error('名冊未完整離線保存')
    return {
      controller:await message,cache:parsed.querySelector('meta[name="shitu-build"]')?.getAttribute('content'),
      versionCached:!!await caches.match(registration.scope+'version.json'),other:await caches.has('another-application')
    }
  })
  expect(local).toEqual({controller:id,cache:id,versionCached:false,other:true})
  // 未造訪的試玩也必須能在安裝完成後斷網進入，包含獨立載入的高層程式與樣式。
  await context.setOffline(true)
  await p.reload()
  await p.getByRole('link',{name:'情境試玩'}).click()
  for(const title of ['同一筆代付','十年前的舊案','判決後的人生','離開官場'])
    await expect(p.getByRole('heading',{name:new RegExp('^'+title)}).first()).toBeVisible()
  await p.getByRole('link',{name:/中央換屆與施政/}).click()
  await p.getByRole('button',{name:'開始隔離推演'}).click()
  await expect(p.locator('.st-summit article h1')).toBeVisible()
  if(process.env.SHITU_PAGES_SITE)console.log('公開站離線重載與隔離推演通過',p.url(),id,version.career)
})

test('舊頁面與控制器仍一致，離線可續玩，重連時網站換版會提醒並保留進度',async({page:p,context})=>{
  await p.goto('./#career/new/1979')
  await p.getByLabel('姓名',{exact:true}).fill('鄭芝蘭')
  await p.getByRole('button',{name:'確認報到',exact:true}).click()
  const clock=p.locator('.st-clockhead'),footer=p.locator('.st-colophon'),warning=p.locator('.st-update')
  await expect(clock).toContainText('鄭芝蘭')
  await expect(footer).toContainText('離線就緒')
  await context.setOffline(true)
  await p.reload()
  await expect(clock).toContainText('鄭芝蘭')
  await expect(footer).toContainText('離線就緒')
  await expect(warning).toHaveCount(0)
  await p.getByRole('button',{name:'推進半個月',exact:true}).click()
  await expect(clock).toContainText('1979 年 1 月下半月')
  await p.getByRole('button',{name:'兩隊先行，保留救濟糧',exact:true}).click()
  await expect(p.locator('.st-memo')).toContainText('秋後分糧')
  await expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false')
  // 只換線上版本檔。頁面、離線控制器與本局的 IndexedDB 始終使用正式建置。
  await context.route('**/version.json',route=>route.fulfill({json:{commit:'next-release'}}))
  await context.setOffline(false)
  await expect(warning).toContainText('網站與本頁版本不同')
  await expect(footer).toContainText('版本不同')
  await context.unroute('**/version.json')
  await warning.getByRole('button',{name:'重新整理'}).click()
  await expect(clock).toContainText('鄭芝蘭')
  await expect(clock).toContainText('1979 年 1 月下半月')
  await expect(p.locator('.st-memo')).toContainText('秋後分糧')
  await expect(footer).toContainText('離線就緒')
  await expect(warning).toHaveCount(0)
})

test.describe('啟動時失去核定資料包',()=>{
  test.use({serviceWorkers:'block'})
  test('歷史整包不阻擋生涯，當前入口缺必要資料仍可備份、重試，不開放改寫',async({page:p,context})=>{
    test.setTimeout(120000)
    await p.setViewportSize({width:320,height:740})
    const button=(name:string)=>p.getByRole('button',{name,exact:true})
    await p.goto('./#career/new/1979')
    await button('確認報到').click()
    await expect(p.locator('.st-clockhead strong')).toBeVisible({timeout:40000})
    const backup=async()=>{
      const [file]=await Promise.all([p.waitForEvent('download'),button('匯出').click()])
      const chunks:Buffer[]=[]
      for await(const part of await file.createReadStream())chunks.push(Buffer.from(part))
      return Buffer.concat(chunks).toString('utf8')
    }
    await p.locator('.st-nav a[href="#career/files"]').click()
    await expect(p.locator('.st-files article')).toHaveCount(1)
    const original=await backup()
    expect(JSON.parse(original).setup.year).toBe(1979)
    const history='**/archive/data.json*',parts='**/archive/parts/**'
    const requests:string[]=[]
    await context.route(history,route=>{requests.push(route.request().url());return route.abort('failed')})
    await p.reload()
    await expect(p.locator('.st-files article')).toHaveCount(1,{timeout:30000})
    expect(await backup()).toBe(original)
    expect(requests).toEqual([])
    await button('讀取').click()
    await expect(p.locator('.st-clockhead strong')).toBeVisible({timeout:30000})
    await p.locator('.st-colophon a[href="#home"]').click()
    const verifyRecovery=async()=>{
      await expect(button('查看本機生涯存檔')).toBeVisible({timeout:30000})
      await button('查看本機生涯存檔').click()
      const shelf=p.locator('.career-recovery')
      await expect(shelf.locator('article')).toHaveCount(1)
      await expect(shelf).toContainText('1979 年')
      await expect(shelf.getByRole('button',{name:/讀取|改名|刪除/})).toHaveCount(0)
      expect(await backup()).toBe(original)
      expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
    }
    await verifyRecovery()
    expect(requests).toHaveLength(1)
    await context.unroute(history)
    await button('重新載入').click()
    await expect(p.getByLabel('搜尋資料庫')).toBeVisible()
    await context.route(parts,route=>route.abort('failed'))
    await p.goto('./#career/files')
    await p.reload()
    await verifyRecovery()
    await context.unroute(parts)
    await button('重試載入').click()
    await expect(p.locator('.st-files article')).toHaveCount(1,{timeout:30000})
    expect(await backup()).toBe(original)
  })
})
