import {expect,test} from '@playwright/test'

test('繁簡地名搜尋，手機放大福建三個駐地後仍可逐一查詢',async({page})=>{
  await page.setViewportSize({width:360,height:800})
  await page.goto('./#search/凤阳')
  await expect(page.locator('main a[href="#play"]')).toContainText('鳳陽縣')
  await page.goto('./#search/重庆')
  await expect(page.locator('main a[href="#map/fd"]')).toContainText('豐都縣')
  await page.goto('./#map/nd/1989-05')
  await page.getByRole('button',{name:'放大附近'}).click()
  await expect(page.locator('.pin')).toHaveCount(3)
  for(const area of ['廈門市','福州市','寧德地區']){
    await page.getByLabel('定位'+area).click()
    await expect(page.locator('.map-key')).toContainText(area)
    await expect(page.locator('.posts')).toContainText('習近平')
  }
  await page.getByRole('button',{name:'顯示全圖'}).click()
  await page.getByLabel('定位正定縣').click()
  await page.getByLabel('年份').selectOption('1983')
  await expect(page.getByLabel('月份')).toHaveValue('12')
  await expect(page.locator('.posts')).not.toContainText('已核實')
  await expect(page.locator('.posts')).toContainText('交接待考')
  await page.goto('./#person/xi')
  await page.getByLabel('年份').selectOption('1969')
  await expect(page.locator('.active-role')).toContainText('交接月份待考')
  await page.goto('./#report')
  await expect(page.locator('main')).toContainText('30 人的日期解析與比對')
  await expect(page.locator('main')).toContainText(/每人約 \d+\.\d{2} 毫秒/)
})
