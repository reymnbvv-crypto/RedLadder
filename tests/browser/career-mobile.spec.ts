import {expect,test,type Locator,type Page} from '@playwright/test'

const widths=[320,360,390,430,768,1366]
const viewport=(width:number)=>({width,height:width<390?720:width<600?844:890})
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const link=(p:Page,name:string)=>p.getByRole('link',{name,exact:true})
const ready=async(p:Page)=>{
  await expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false',{timeout:60000})
  await expect(p.locator('.st-toast[role=alert]')).toHaveCount(0)
}
async function fit(p:Page,width:number){
  await p.setViewportSize(viewport(width))
  await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
}
// 不先聚焦、點擊或捲動。按鈕全高須可見，並核對中心與上下緣內側的實際命中。
async function direct(target:Locator){
  await expect(target).toBeEnabled()
  await expect.poll(()=>target.evaluate(el=>{
    const {x,y,width,height,bottom,right}=el.getBoundingClientRect()
    const hit=[6,height/2,height-6].every(d=>el.contains(document.elementFromPoint(x+width/2,y+d)))
    if(width>=44&&height>=44&&x>=0&&right<=innerWidth&&y>=0&&bottom<=innerHeight&&hit)return '可操作'
    return JSON.stringify({x,y,width,height,bottom,hit})
  }),{message:await target.innerText()}).toBe('可操作')
}
async function sample(p:Page,name:string){
  await p.goto('./#career/samples')
  await button(p,name+'試玩').click()
  await expect(p.locator('.st-active')).toBeVisible({timeout:80000})
  await ready(p)
}
async function confirm(p:Page,name:string){
  await button(p,name).click()
  await button(p,'確認辦理').click()
  await ready(p)
}

test.describe('窄螢幕生涯操作',()=>{
  test.use({hasTouch:true,viewport:viewport(320)})
  test.setTimeout(180000)

  test('長地名、婚姻與種子欄的版面和鍵盤順序一致',async({page:p})=>{
    await p.goto('./#career/new/1991')
    await p.getByLabel('入仕年齡').selectOption({label:'28 歲'})
    const place=p.getByLabel('報到地點')
    await expect(button(p,'確認報到')).toBeEnabled({timeout:60000})
    const longest=await place.evaluate((el:HTMLSelectElement)=>[...el.options].sort((a,b)=>b.text.length-a.text.length)[0].text)
    await place.selectOption({label:longest})
    await expect(p.locator('.st-wide small')).toHaveText(longest)
    for(const status of ['已婚','未婚']){
      await p.getByLabel('婚姻狀況').selectOption({label:status})
      await expect(p.getByLabel('配偶職業')).toHaveCount(status==='已婚'?1:0)
      const fields=p.locator('.st-input-grid :is(select,input,button):enabled')
      await expect(p.locator('.st :is(input,select,textarea):not([name]):not([id])')).toHaveCount(0)
      for(const width of widths){
        await fit(p,width)
        const order=await fields.evaluateAll(rows=>{
          const pos=rows.map((el,index)=>({index,r:el.getBoundingClientRect()}))
          return pos.sort((a,b)=>Math.abs(a.r.y-b.r.y)>3?a.r.y-b.r.y:a.r.x-b.r.x).map(item=>item.index)
        })
        expect(order).toEqual(order.map((_,i)=>i))
      }
      await fit(p,320)
      await fields.first().focus()
      for(const field of (await fields.all()).slice(1)){
        await p.keyboard.press('Tab')
        await expect(field).toBeFocused()
      }
      await expect(p.getByLabel('世界種子')).toBeFocused()
    }
  })

  test('五個入口保留各頁直達，決定、推進及指定步長直接可見，簡報詳略不代答',async({page:p})=>{
    await p.goto('./#career/new/1979')
    await button(p,'確認報到').click()
    const memo=p.locator('.st-memo')
    await expect(memo).toBeVisible({timeout:60000})
    await expect(memo.locator('.st-promise-digest')).toHaveCount(0)
    const tabs=p.getByRole('navigation',{name:'生涯選單'})
    const check=async()=>{
      for(const width of widths){
        await fit(p,width)
        await expect(tabs.getByRole('link')).toHaveText(width>840?['辦公桌','人事','家庭','往來','紀律','履歷','紀事']:['辦公桌','政務','關係','家庭','個人'])
        await direct(memo.locator('.st-choices button:enabled,.st-clock button.st-primary').first())
        if(await memo.locator('.st-clock').count())await direct(button(p,'推進一年'))
        if(width<=840)for(const x of await tabs.getByRole('link').all())await direct(x)
      }
      await fit(p,320)
    }
    await check()
    await button(p,'推進至下一件事').click()
    await ready(p)
    await expect(memo.locator('h1')).toHaveText('包產試點的名額')
    await expect(memo.locator('.st-promise-digest')).toHaveCount(0)
    await expect(memo.locator('.st-question')).toContainText('春荒口糧')
    await expect(memo.locator('.st-cost').first()).toContainText('地方財力 49 → 47 點 · 精力 84 → 80 點')
    for(const width of [1366,841,840,320]){
      await fit(p,width)
      // 來文有整體滑入動畫。待字型和動畫就緒，在同一畫面中量三欄，避免混用不同時間的座標。
      const [brief,choices,papers]=await memo.evaluate(async el=>{
        await document.fonts.ready
        await Promise.all(el.getAnimations().map(a=>a.finished))
        return ['.st-brief','.st-solutions','.st-supplement'].map(selector=>{
          const {top,bottom,left,right}=el.querySelector(selector)!.getBoundingClientRect()
          return {top,bottom,left,right}
        })
      })
      if(width>840){
        expect(choices.left).toBeGreaterThan(brief.right)
        expect(papers.left).toBe(brief.left)
      }else{
        expect(choices.top).toBeGreaterThanOrEqual(brief.bottom)
        expect(papers.top).toBeGreaterThanOrEqual(choices.bottom)
      }
    }
    await check()
    const level=p.getByLabel('簡報詳略')
    await expect(level).toHaveValue('重點親議')
    for(const value of ['日常簡報','完整卷宗','重點親議']){
      await level.selectOption(value)
      await expect(memo.locator('h1')).toHaveText('包產試點的名額')
      await expect(memo.locator('.st-papers')).toHaveJSProperty('open',value==='完整卷宗')
    }
    await memo.locator('summary').click()
    await expect(memo.locator('.st-papers').getByText(/這份施政來文/)).toBeVisible()
    await expect(memo.locator('.st-papers').getByText(/地方財力用於這份方案/)).toBeVisible()
    await memo.locator('.st-choices button:enabled').first().click()
    await ready(p)
    await check()
    for(const [name,path] of [['政務','team'],['關係','ties'],['家庭','family'],['個人','life'],['辦公桌','desk'],
      ['人事','team'],['往來','ties'],['紀律','discipline'],['履歷','life'],['紀事','journal'],['辦公桌','desk']]){
      await link(p,name).click()
      await expect(p).toHaveURL(new RegExp('#career/'+path+'$'))
      await fit(p,320)
    }
    await link(p,'關係').click()
    await link(p,'關係圖').click()
    await expect(button(p,'關係圖與消息')).toHaveAttribute('aria-pressed','true')
    await p.goBack()
    await expect(p.locator('.st-deals')).toBeVisible()
    await link(p,'辦公桌').click()
    await button(p,'手動存檔').click()
    await ready(p)
    await expect(p.locator('.st-toast')).toContainText('已另存')
  })

  test('承辦有待辦仍能直達人事與本人卷，切換卷宗同步更新本區入口',async({page:p})=>{
    await sample(p,'代付批准')
    const nav=p.getByRole('navigation',{name:'本區入口'}),files=p.locator('.st-discipline')
    const active=nav.locator('a[aria-current=page]')
    await expect(files).toContainText('案件呈請核簽')
    for(const width of [390,320]){
      await fit(p,width)
      await expect(nav.getByRole('link')).toHaveText(['人事名冊','承辦卷宗','巡視巡察','紀檢仕途'])
      await expect(active).toHaveText('承辦卷宗')
      for(const x of await nav.getByRole('link').all())await direct(x)
    }
    await link(p,'政務').click()
    await expect(active).toHaveText('人事名冊')
    for(const name of ['巡視巡察','紀檢仕途','承辦卷宗']){
      await nav.getByRole('link',{name}).click()
      await expect(active).toHaveText(name)
    }
    await expect(files).toContainText('案件呈請核簽')
    await button(p,'本人卷宗').click()
    await expect(link(p,'個人')).toHaveAttribute('aria-current','page')
    await expect(nav.getByRole('link')).toHaveText(['履歷與人生','本人案件','紀事簿','存檔管理'])
    await expect(active).toHaveText('本人案件')
    await expect(files).not.toContainText('7,200.00')
    await nav.getByRole('link',{name:'履歷與人生'}).click()
    await expect(active).toHaveText('履歷與人生')
    await link(p,'政務').click()
    await expect(files).toContainText('案件呈請核簽')
    await nav.getByRole('link',{name:'人事名冊'}).click()
    await expect(active).toHaveText('人事名冊')
  })

  test('退離、長推進和創業後的按鈕不被底欄蓋住，所有寬度均能讀完整選項',async({page:p})=>{
    await sample(p,'辭職下海')
    await direct(button(p,'呈請辭去公職'))
    await confirm(p,'呈請辭去公職')
    await link(p,'回辦公桌推進').click()
    for(let i=0;i<2;i++){
      await button(p,'推進至下一件事').click()
      await ready(p)
    }
    await direct(button(p,'推進十年'))
    await direct(button(p,'推演餘生'))
    await link(p,'下海經商').click()
    const tabs=p.getByRole('navigation',{name:'履歷與人生'})
    for(const width of [1366,390,320]){
      await fit(p,width)
      await expect(tabs.getByRole('link')).toHaveCount(7)
      expect(await tabs.getByRole('link').evaluateAll(items=>new Set(items.map(el=>el.getBoundingClientRect().top)).size)).toBe(1)
      if(width<=390)await direct(tabs.locator('a[aria-current=page]'))
    }
    for(const action of ['商量創業資金','異地創業']){
      await confirm(p,action)
      if(action==='異地創業'){
        const drawer=p.locator('.st-later details').filter({hasText:'另行安排經營事項'})
        await expect(drawer.locator('button').first()).toBeHidden()
        await drawer.locator('summary').click()
        await expect(drawer.locator('button').first()).toBeVisible()
      }
      for(const width of widths){
        await fit(p,width)
        await direct(link(p,'回辦公桌推進'))
        expect(await p.locator('.st-later .st-actions button').evaluateAll(items=>items.every(el=>el.scrollWidth<=el.clientWidth+1))).toBe(true)
      }
      await fit(p,320)
    }
    await p.addStyleTag({content:'.st-active { font-size: 125% } .st-active :is(button,a,small) { font-size: 1em !important }'})
    await fit(p,320)
    await link(p,'回辦公桌推進').click()
    await fit(p,320)
    await expect(button(p,'推進至下一件事')).toBeEnabled()
  })
})
