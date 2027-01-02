import {expect,test} from '@playwright/test'
import {domains} from '../../packages/career/api.ts'

test('窄螢幕核對難度說明、分別改七項委託，離線重讀仍保留時段和原通知',{tag:'@pages'},async({page:p,context})=>{
  test.setTimeout(120000)
  await p.setViewportSize({width:320,height:720})
  const button=(name:string)=>p.getByRole('button',{name,exact:true})
  const panel=p.getByRole('dialog',{name:'日常委託'})
  const ready=async()=>{
    await expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false',{timeout:30000})
    await expect(p.locator('.st-toast[role="alert"]')).toHaveCount(0)
  }
  await p.goto('./#career/new/1979')
  const note=p.locator('.st-difficulty').filter({has:p.getByRole('heading',{name:'生涯難度',exact:true})})
  for(const [name,text] of [['暢玩','組織優先培養'],['寬鬆','較少因例行監督'],['寫實','追查機會較高'],['標準','視年代、職務及暴露程度']]){
    await button(name).click()
    await expect(note).toContainText(text)
    await expect(note).toContainText('同一人一年共用一次普通監督額度')
    if(name==='暢玩')await expect(note).toContainText('例行監督發現和追查的機會最低')
    await expect(note).toContainText('量刑不因難度改變')
    await expect(note).toContainText('每次耗 '+(name==='寬鬆'||name==='暢玩'?1:name==='寫實'?3:2)+' 點精力')
  }
  await button('確認報到').click()
  await button('日常委託').click()
  await expect(panel.locator('select')).toHaveCount(7)
  await expect(panel).toContainText('保留已送達的通知')
  const select=(area:string)=>panel.getByLabel(area+'委託',{exact:true})
  const changed=(i:number)=>i%2?'逐案親議':'委託日常'
  for(const [i,area] of domains.entries()){
    const control=select(area)
    await expect(control).toHaveValue('重點親議')
    await control.selectOption(changed(i))
    await ready()
    await expect(control).toHaveValue(changed(i))
    await expect(panel.locator('.st-timeline')).toContainText(area+'改為「'+changed(i)+'」')
  }
  expect(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true)
  await button('關閉').click()
  await expect(p.locator('.st-plan')).toContainText('剩餘 3 個時段')
  await button('推進至下一件事').click()
  await ready()
  const notice=p.locator('.st-memo h1')
  const title=await notice.innerText()
  await button('日常委託').click()
  await select('辦案').selectOption('委託日常')
  await ready()
  await button('關閉').click()
  await expect(notice).toHaveText(title)
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await context.setOffline(true)
  await p.reload()
  await expect(notice).toHaveText(title,{timeout:45000})
  await button('日常委託').click()
  for(const [i,area] of domains.entries())await expect(select(area)).toHaveValue(area==='辦案'?'委託日常':changed(i))
  await panel.getByRole('button',{name:'辦案',exact:true}).click()
  await expect(panel.locator('.st-timeline')).toContainText('辦案改為「委託日常」')
  await expect(panel.locator('.st-timeline')).not.toContainText('人事改為')
})
