import {expect,test} from '@playwright/test'

const openings=[
  ['廣東省','廣寧縣'],['遼寧省','彰武縣'],['四川省','南部縣'],['陝西省','延長縣']
] as const

for(const [year,width,province] of [[1979,320,'廣東省'],[1991,1366,'四川省']] as const){
  test(year+' 年選省報到，名冊、辦公桌與手動讀檔地點一致',{tag:'@pages'},async({page:p})=>{
    test.setTimeout(240_000)
    await p.setViewportSize({width,height:800})
    await p.goto('./#career/new/'+year)
    const button=(name:string)=>p.getByRole('button',{name,exact:true})
    const group=p.getByRole('group',{name:'報到省份'})
    const place=p.getByLabel('報到地點',{exact:true})
    const preview=p.locator('.st-wide small')
    await expect(button('確認報到')).toBeEnabled()
    for(const [name,county] of openings){
      const item=group.getByRole('button',{name})
      await item.click()
      await expect(item).toHaveAttribute('aria-pressed','true')
      await expect(preview).toContainText(county)
      await expect(place.locator('option:checked')).toContainText(county)
      if(name==='廣東省')await expect(preview).toContainText(year===1979?'肇慶地區':'肇慶市')
      expect(await item.evaluate(el=>el.getBoundingClientRect().height>=44&&el.scrollWidth<=el.clientWidth)).toBe(true)
    }
    await place.selectOption('-1')
    await expect(group.locator('[aria-pressed=true]')).toHaveCount(0)
    await button(province).click()
    const path=await preview.innerText()
    await button('改從 '+(year===1979?1991:1979)+' 年開始').click()
    await expect(button(province)).toHaveAttribute('aria-pressed','true')
    if(province==='廣東省')await expect(preview).toContainText('肇慶市')
    await expect(preview).toHaveText(await place.locator('option:checked').innerText())
    await button('改從 '+year+' 年開始').click()
    await expect(preview).toHaveText(path)
    expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    await button('確認報到').click()
    const head=p.locator('.st-clockhead')
    await expect(head).toContainText(path.split(' · ').join(''),{timeout:year===1991?140_000:50_000})
    await expect(head).toContainText(year===1979?'1979 年 1 月上半月':'1991 年 7 月上半月')
    const initial=await head.innerText()
    await button('手動存檔').click()
    await expect(p.locator('.st-toast')).toContainText('已另存')
    await button('推進半個月').click()
    await expect(head).toContainText('下半月')
    await expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false')
    await p.locator('.st-nav a[href="#career/files"]').click()
    await button('手動').click()
    await button('讀取').click()
    await expect(head).toHaveText(initial,{useInnerText:true,timeout:50_000})
    await expect(p.locator('.st-toast[role=alert]')).toHaveCount(0)
    expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
  })
}
