import {expect,test} from '@playwright/test'
test('本機審核、舊版衝突、撤回及工作階段保護',async({page,context,request})=>{
  const url='http://127.0.0.1:5174/apps/editor/'
  const blocked=await request.post('http://127.0.0.1:5174/review',{data:{lines:''}})
  expect(blocked.status()).toBe(403)
  await page.goto(url)
  await expect(page.locator('header')).toContainText(/[a-f0-9]{12}/)
  const edits=[{table:'people',id:'wk-hn',value:{id:'wk-hn',source:'term20',name:'王凱',original:'王凯',hint:'測試用'}}]
  const body=JSON.stringify({source:'試驗',edition:'1',location:'頁一',parser:'text-v1',rights:'測試',body:'測試原文',edits})
  await page.locator('input[type=file]').setInputFiles({name:'sample.jsonl',mimeType:'text/plain',buffer:Buffer.from(body)})
  await expect(page.getByText('測試原文',{exact:true})).toBeVisible()
  const old=await context.newPage()
  await old.goto(url)
  await expect(old.getByText('測試原文',{exact:true})).toBeVisible()
  for(const tab of [page,old]){
    await tab.getByLabel('裁決理由').fill('試驗核定')
    await tab.getByRole('button',{name:'採用'}).click()
    if(tab===page)await expect(page.getByText('撤回 r0000001')).toBeVisible()
  }
  await expect(old.getByRole('status')).toContainText('前版已更新')
  await page.getByLabel('裁決理由').fill('撤回試驗')
  await page.getByText('撤回 r0000001').click()
  await expect(page.getByText('撤回 r0000002')).toBeVisible()
  await page.getByText('預覽人物合併或拆分').click()
  await page.getByLabel('原編號').fill('xi')
  await page.getByLabel('拆分為新人物').check()
  await page.getByLabel('新編號').fill('split')
  await page.getByLabel('河北省正定縣委書記').check()
  await page.getByText('帶入裁決草稿').click()
  await expect(page.locator('textarea')).toHaveValue(/xi-04/)
  await expect(page.locator('textarea')).not.toHaveValue(/xi-05/)
})
