import {expect,test,type Page} from '@playwright/test'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const link=(p:Page,name:string)=>p.getByRole('link',{name,exact:true})
const ready=(p:Page)=>expect(p.locator('.st-content')).toHaveAttribute('aria-busy','false',{timeout:60000})
async function sample(p:Page,name:string){
  await p.goto('./#career/samples')
  await button(p,name+'試玩').click()
  await expect(p.locator('.st-active')).toBeVisible({timeout:80000})
  await ready(p)
}
test.describe('當下資格、操作錯誤與閱讀進度',()=>{
  test.setTimeout(100000)
  test('已保存的回覆缺少畫面時只要求目前狀態，不能再次推進',async({page:p})=>{
    // 僅在測試分頁隱去第一個成功推進的畫面，實際進度及存檔均由正式 Worker 建立。
    await p.addInitScript(()=>{
      const WorkerClass=window.Worker
      window.Worker=class extends WorkerClass{
        constructor(url:string|URL,options?:WorkerOptions){
          super(url,options)
          if(options?.name!=='仕途生涯')return
          let once=true
          this.addEventListener('message',event=>{
            const result=event.data.result
            if(!once||result?.view?.t!==1||result.dirty||result.error)return
            once=false
            delete result.view
            result.viewUnavailable=true
            result.error='決定已保存，請勿重送。未能顯示本局，請重新讀取畫面或先匯出。'
          })
        }
      }
    })
    await p.goto('./#career/new/1979')
    await button(p,'確認報到').click()
    await expect(p.locator('.st-clockhead')).toBeVisible({timeout:30000})
    await button(p,'推進半個月').click()
    await expect(p.getByRole('alert')).toContainText('決定已保存')
    await expect(button(p,'推進半個月')).toHaveCount(0)
    await button(p,'重新顯示本局').click()
    await expect(p.locator('.st-clockhead')).toContainText('1979 年 1 月下半月')
    await expect(p.locator('.st-memo h1')).toHaveText('包產試點的名額')
    const [file]=await Promise.all([p.waitForEvent('download'),button(p,'匯出本局').click()])
    const chunks:Buffer[]=[]
    for await(const part of await file.createReadStream())chunks.push(Buffer.from(part))
    expect(JSON.parse(Buffer.concat(chunks).toString('utf8')).actions).toEqual([{type:'advance',ticks:1}])
  })
  test('本人重案仍在申辯時，可查工程原議，不能接手督辦或指派',async({page:p})=>{
    await sample(p,'重案申辯')
    await link(p,'辦公桌').click()
    await expect(p.locator('.st-memo h1')).toHaveText('當事人陳述與申辯')
    await button(p,'交接簿').click()
    const dialog=p.getByRole('dialog')
    for(const project of ['蓋了兩次章的欠條','堤腳冒出的清水']){
      await dialog.locator('.st-work-line:visible').filter({hasText:project}).click()
      await expect(dialog).toContainText('原議與歷次交接')
      const actions=dialog.locator('.st-local-file button.st-quiet')
      await expect(actions).toHaveCount(3)
      for(const action of await actions.all())await expect(action).toBeDisabled()
      await expect(dialog).toContainText('請先答覆辦公桌上的決定')
      await button(p,'返回清冊').click()
    }
  })

  test('資助按 Enter 與提交鈕使用相同條件，子女未成年不發送，成年親屬可正常請求',async({page:p})=>{
    await sample(p,'三人爭一缺')
    await button(p,'婉拒調動').click()
    await ready(p)
    await link(p,'家庭').click()
    await button(p,'收付').click()
    const relative=p.getByLabel('往來親屬'),amount=p.getByLabel('金額（元）')
    await p.getByLabel('收付事由').selectOption({label:'請求資助'})
    // 這位候選人的家庭有未成年子女。取這一家的子女與父親，不依名冊順序選人。
    const child=await relative.locator('option').filter({hasText:/^子女 \S+$/}).first().innerText()
    const father=await relative.locator('option').filter({hasText:/^父親 \S+$/}).innerText()
    await relative.selectOption({label:child})
    await amount.fill('1')
    await expect(p.locator('.st-finance form')).toContainText('對方尚未成年')
    await expect(p.locator('.st-finance form [type=submit]')).toHaveCount(0)
    // 觀察忙碌標記，避免把「送出後被引擎拒絕」誤判為前端已攔截。
    const sends=await p.locator('.st-content').evaluateHandle(node=>{
      const sent:string[]=[]
      const observer=new MutationObserver(()=>sent.push('已送出'))
      observer.observe(node,{attributes:true,attributeFilter:['aria-busy']})
      return {sent,observer}
    })
    await amount.press('Enter')
    await ready(p)
    expect(await sends.evaluate(({sent,observer})=>{observer.disconnect();return sent})).toEqual([])
    await sends.dispose()
    await expect(p.locator('.st-toast[role=alert]')).toHaveCount(0)
    await relative.selectOption({label:father})
    await amount.press('Enter')
    await ready(p)
    await expect(amount).toHaveValue('')
    await expect(p.locator('.st-content')).toContainText('剩餘 2 個時段')
  })

  test('兩個分頁同時改名，過期送出留在原對話框並提示失敗，重新選擇後才可改名',async({page:p,context})=>{
    await p.setViewportSize({width:320,height:720})
    await p.goto('./#career/new/1979')
    await button(p,'確認報到').click()
    await expect(p.locator('.st-clockhead')).toBeVisible({timeout:30000})
    await link(p,'存檔簿').click()
    await button(p,'改名').click()
    await p.locator('dialog input').fill('本頁舊名稱')
    const other=await context.newPage()
    await other.goto('./#career/files')
    await button(other,'改名').click()
    await other.locator('dialog input').fill('另一頁新名稱')
    await button(other,'儲存名稱').click()
    await expect(other.locator('.st-files article')).toContainText('另一頁新名稱')
    await button(p,'儲存名稱').click()
    const dialog=p.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toContainText('請重新核對存檔簿')
    await expect(dialog.getByRole('alert')).toBeInViewport()
    await expect(dialog.locator('input')).toHaveValue('本頁舊名稱')
    await expect(button(p,'儲存名稱')).toBeDisabled()
    await button(p,'關閉').click()
    await expect(p.locator('.st-files article')).toContainText('另一頁新名稱')
    await button(p,'改名').click()
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await dialog.locator('input').fill('重新核對後')
    await button(p,'儲存名稱').click()
    await expect(p.locator('.st-files article')).toContainText('重新核對後')
  })

  test('同局另存及匯出本局保留傳記卷次與捲動位置，推進後需重新編纂',async({page:p})=>{
    await p.setViewportSize({width:390,height:844})
    await sample(p,'提前退休')
    await button(p,'申請提前退休').click()
    await button(p,'確認辦理').click()
    await ready(p)
    await link(p,'回辦公桌推進').click()
    for(let i=0;i<2;i++){
      await button(p,'推進至下一件事').click()
      await ready(p)
    }
    await link(p,'履歷').click()
    await link(p,'人生傳記').click()
    await button(p,'編纂人生傳記').click()
    const chapter=button(p,'仕途履歷')
    await chapter.click()
    await p.locator('.st-story .st-passage').last().scrollIntoViewIfNeeded()
    const position=await p.evaluate(()=>scrollY)
    expect(position).toBeGreaterThan(0)
    const manual=button(p,'手動存檔')
    await manual.focus()
    await expect(manual).toBeFocused()
    expect(await p.evaluate(()=>scrollY)).toBe(position)
    await manual.scrollIntoViewIfNeeded()
    expect(await p.evaluate(()=>scrollY)).toBe(position)
    await manual.click()
    await ready(p)
    await expect(chapter).toHaveAttribute('aria-pressed','true')
    expect(await p.evaluate(()=>scrollY)).toBe(position)
    const exportGame=button(p,'匯出本局')
    await exportGame.scrollIntoViewIfNeeded()
    const beforeExport=await p.evaluate(()=>scrollY)
    await Promise.all([p.waitForEvent('download'),exportGame.click()])
    await ready(p)
    await expect(chapter).toHaveAttribute('aria-pressed','true')
    await expect(button(p,'匯出傳記')).toBeAttached()
    expect(await p.evaluate(()=>scrollY)).toBe(beforeExport)
    await link(p,'辦公桌').click()
    await button(p,'推進半個月').click()
    await ready(p)
    await link(p,'履歷').click()
    await link(p,'人生傳記').click()
    await expect(button(p,'編纂人生傳記')).toBeVisible()
  })
})
