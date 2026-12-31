import {expect,test} from '@playwright/test'

for(const [year,width,province,county,industry,hazard] of [
  [1979,320,'廣東省','廣寧縣','竹木加工與造紙','山災'],
  [1991,1366,'四川省','南部縣','河谷稻作與漁業','洪澇']
] as const){
  test(year+' 年'+county+'基層報到，可查地方條件與八項指標，無省級施政權',async({page})=>{
    test.setTimeout(120_000)
    const button=(name:string)=>page.getByRole('button',{name,exact:true})
    await page.setViewportSize({width,height:800})
    await page.goto('./#career/new/'+year)
    await page.getByRole('group',{name:'報到省份'}).getByRole('button',{name:province}).click()
    await button('確認報到').click()
    await expect(page.locator('.st-clockhead')).toContainText(county,{timeout:50_000})
    const local=page.locator('.st-summary .st-area-record').filter({hasText:'地區特性'})
    const heading=local.locator('summary')
    await heading.click()
    expect(await heading.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    await expect(local.locator('dl')).toBeVisible()
    for(const fact of [county,industry,'人口','防範'+hazard,'城鎮化','交通','財政基礎','本局推演']){
      await expect(local.locator('dl')).toContainText(fact)
    }
    const terms=await local.locator('dl').innerText()
    await expect(button('省級施政')).toHaveCount(0)
    await expect(page.locator('.st-province-entry')).toHaveCount(0)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    await button('交接簿').click()
    const book=page.getByRole('dialog',{name:'地方專案 · 交接簿'})
    await expect(book.locator('.st-civic dt')).toHaveText(['經濟','地方財力','地方債務','就業','公共服務','社會穩定','生態安全','民意支持'])
    await expect(book.locator('.st-area-record').filter({hasText:'地區特性'}).locator('dl')).toHaveText(terms,{useInnerText:true})
    expect(await book.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    await page.keyboard.press('Escape')
    await expect(book).toHaveCount(0)
    await expect(page.locator('.st-toast[role=alert]')).toHaveCount(0)
  })
}

test('縣級移交財政後仍能在手機提交不動支的任期重點',async({page:p})=>{
  test.setTimeout(140_000)
  const button=(name:string)=>p.getByRole('button',{name,exact:true})
  await p.setViewportSize({width:320,height:760})
  await p.goto('./#career/samples')
  await button('任前的家族報表試玩').click()
  for(const name of ['申請調整職務分工','調回原卷，核對本人分工','推進至下一件事','辦理交接']){
    await button(name).click({timeout:75000})
    await expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false')
  }
  await button('擬定目標').click()
  const panel=p.getByRole('dialog')
  await expect(panel.getByRole('button',{name:'日常回訪 · 0 點'})).toBeVisible()
  await expect(panel).toContainText('財政分工已移交')
  await expect(panel).not.toContainText('全面推行')
  expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  await button('提交議案').click()
  await expect(button('按原案表決')).toBeVisible()
  await expect(button('增列應急經費後表決')).toHaveCount(0)
  await button('按原案表決').click()
  await expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false')
  await expect(p.locator('.st-toast[role=alert]')).toHaveCount(0)
})
