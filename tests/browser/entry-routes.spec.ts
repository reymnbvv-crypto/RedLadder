import {expect,test} from '@playwright/test'
import {readFile} from 'node:fs/promises'

for(const [year,entry,width,post] of [[1979,'領導秘書',320,'省委辦公廳領導秘書'],[1991,'中央機關',1366,'國家教育委員會高等教育司辦事員']] as const){
  test(year+' 年'+entry+'報到、履歷及同版匯出重播',async({page:p})=>{
    test.setTimeout(320_000)
    await p.setViewportSize({width,height:840})
    await p.goto('./#career/new/'+year)
    const button=(name:string)=>p.getByRole('button',{name,exact:true})
    const field=(name:string)=>p.getByLabel(name,{exact:true})
    const clock=p.locator('.st-clockhead')
    await expect(button('確認報到')).toBeEnabled()
    await field('入仕起點').selectOption('省直機關')
    await expect(p.locator('.st-teaser')).toContainText('新單位')
    await expect(field('原籍地點')).toHaveCount(1)
    await field('入仕起點').selectOption(entry)
    await field('所學專業').selectOption('中文')
    await expect(field('報到分工')).toHaveCount(0)
    if(year===1979){
      await expect(field('政治面貌')).toBeDisabled()
      await expect(field('政治面貌')).toHaveValue('1')
      await expect(p.locator('form')).toContainText('不能代行簽批')
    }else{
      await expect(p.locator('form [role="status"]')).toContainText('300 個半月')
      await expect(p.locator('form [role="status"]')).toContainText('本機存檔')
      await expect(p.locator('form [role="status"]')).not.toContainText('%')
    }
    expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    await button('確認報到').click()
    await expect(clock).toContainText(post,{timeout:180_000})
    await clock.getByRole('link').click()
    await expect(p.locator('.st-content')).toContainText(entry+'報到，無公職前史')
    if(year===1991){
      const roster=p.locator('.st-committee')
      await expect(roster).toContainText('第13屆中央委員會名冊')
      await roster.locator('summary').click()
      await expect(roster).toContainText('待遞補')
      await expect(roster.locator('button').first()).toBeVisible()
    }
    await p.locator('.st-nav a[href="#career/files"]').click()
    const [download]=await Promise.all([p.waitForEvent('download'),button('匯出本局').click()])
    const buffer=await readFile(await download.path())
    expect(JSON.parse(buffer.toString()).setup.entry).toBe(entry)
    await p.getByLabel('選擇生涯檔案').setInputFiles({name:'一般生涯.json',mimeType:'application/json',buffer})
    await expect(clock).toContainText(post,{timeout:120_000})
    await expect(p.locator('.st-toast[role="alert"]')).toHaveCount(0)
  })
}
