import {expect,test,type Locator} from '@playwright/test'

async function selected(tab:Locator){
  await expect(tab).toHaveAttribute('aria-pressed','true')
  const colors=()=>tab.evaluate(async el=>{
    await Promise.all(el.getAnimations().map(a=>a.finished))
    const style=getComputedStyle(el)
    return [style.color,style.backgroundColor]
  })
  const normal=await colors()
  await tab.hover()
  expect(await colors()).toEqual(normal)
}

async function reachable(target:Locator){
  // 捲到邊界時字型的次像素寬度會使可見比例略小於一，另核對按鈕兩緣與中央的實際命中。
  await expect(target).toBeInViewport({ratio:.99})
  await expect.poll(()=>target.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.width>=44&&r.height>=44&&[4,r.width/2,r.width-4].every(x=>
      el.contains(document.elementFromPoint(r.left+x,r.top+r.height/2)))
  })).toBe(true)
}

test('玩法在窄螢幕可搜尋繁簡關鍵字、讀到底及關閉回封面',async({page:p})=>{
  await p.setViewportSize({width:320,height:720})
  await p.goto('./#career')
  const help=p.getByRole('button',{name:'玩法',exact:true})
  await help.click()
  const book=p.getByRole('dialog',{name:'第一次入仕'})
  const query=book.getByRole('searchbox',{name:'查找玩法'})
  const close=book.getByRole('button',{name:'關閉',exact:true})
  await expect(book).toContainText('正省部級')
  await expect(book).toContainText('再由常委中選出總書記')
  await expect(book).toContainText('手機從「政務」')
  await query.fill('调研')
  await expect(book).toContainText('半年內有效')
  await expect(book).not.toContainText('奢華')
  await query.fill('家計')
  await expect(book).toContainText('額外收入中斷')
  await query.fill('沒有這條說明')
  await expect(book.getByRole('status')).toContainText('找不到')
  await book.getByRole('button',{name:'清除'}).click()
  await expect(query).toHaveValue('')
  await book.getByRole('heading',{name:'試玩與本機存檔'}).scrollIntoViewIfNeeded()
  expect(await book.evaluate(el=>el.scrollTop>0&&el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await reachable(close)
  await close.click()
  await expect(book).toHaveCount(0)
  await expect(p.getByRole('link',{name:'建立人物'})).toBeVisible()
})

test('手機查人生卷、往來與家計後，仍可回到同一份待答覆的中央調研提案',async({page:p})=>{
  test.setTimeout(120_000)
  const button=(name:string)=>p.getByRole('button',{name,exact:true})
  const link=(name:string)=>p.getByRole('link',{name,exact:true})
  const fit=async(width:number)=>{
    await p.setViewportSize({width,height:800})
    await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    await expect(p.locator('.st-toast[role=alert]')).toHaveCount(0)
  }
  await p.goto('./#career/new/1979')
  await expect(button('確認報到')).toBeEnabled({timeout:60_000})
  for(const width of [390,320]){
    await fit(width)
    expect(await p.locator('.st-top a').evaluateAll(items=>items.every(el=>{
      const r=el.getBoundingClientRect()
      return r.height>=44&&r.width>=44
    }))).toBe(true)
    expect(await p.locator('.st-teaser .st-crop').evaluate(async el=>{
      await document.fonts.ready
      const range=document.createRange()
      range.selectNodeContents(el.lastChild!)
      return range.getClientRects().length
    })).toBe(1)
  }
  await button('確認報到').click()
  await expect(p.locator('.st-clockhead')).toContainText('鳳陽縣',{timeout:60_000})
  for(const width of [390,320]){
    await fit(width)
    const controls=p.locator('.st-colophon :is(a,button)')
    await expect(controls).toHaveCount(3)
    expect(await controls.evaluateAll(items=>items.every(el=>{
      const r=el.getBoundingClientRect()
      return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=innerWidth
    }))).toBe(true)
  }
  await p.locator('.st-local-coordination').getByRole('button',{name:'查看事項'}).click()
  await button('提報農業部 · 農產品產銷銜接').click()
  const memo=p.locator('.st-memo')
  await expect(memo).toContainText('農產品產銷銜接')
  const title=await memo.locator('h1').innerText()
  const balance=await p.locator('.st-available').innerText()
  await link('個人').click()
  const context=p.locator('.st-context')
  await expect(context.locator('.st-tag')).toContainText('待辦')
  expect(await context.evaluate(el=>{
    const info=el.querySelector('span')!.getBoundingClientRect()
    return info.top>=el.querySelector('.st-tag')!.getBoundingClientRect().bottom&&info.width>=el.clientWidth-1
  })).toBe(true)
  const tabs=p.getByRole('navigation',{name:'履歷與人生'})
  const story=tabs.getByRole('link',{name:'人生傳記'})
  await expect(tabs).toBeVisible()
  expect(await tabs.evaluate(el=>getComputedStyle(el,'::before').content)).toContain('左右滑動')
  await tabs.hover()
  await p.mouse.wheel(600,0)
  await reachable(story)
  await story.click()
  await expect(button('編纂人生傳記')).toBeEnabled()
  await fit(390)
  await reachable(story)
  await link('關係').click()
  await button('反映與申辯').click()
  await p.mouse.move(0,0)
  await selected(button('反映與申辯'))
  await expect(p.getByRole('heading',{name:'具名反映',exact:true})).toBeVisible()
  await link('家庭').click()
  await selected(button('日常家計'))
  await link('政務').click()
  const intent=p.getByRole('region',{name:'任用去向'})
  await expect(intent.getByRole('button',{name:'提出意願'})).toBeDisabled()
  await intent.getByRole('link',{name:/先處理/}).click()
  await expect(memo.locator('h1')).toHaveText(title)
  await expect(p.locator('.st-available')).toHaveText(balance)
  await button('前往答覆選項').click()
  const first=memo.locator('.st-choices button:enabled').first()
  await expect(first).toBeFocused()
  await reachable(first)
  await fit(1366)
  await link('往來').click()
  await button('反映與申辯').click()
  await p.mouse.move(0,0)
  await selected(button('反映與申辯'))
  await expect(p.getByRole('heading',{name:'具名反映',exact:true})).toBeVisible()
  await link('回辦公桌').click()
  await expect(memo.locator('h1')).toHaveText(title)
  await button('彙整已有報表').click()
  await expect(p.locator('.st-available')).toHaveCount(0)
})
