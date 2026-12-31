import {expect,test} from 'vitest'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {strToU8,zipSync} from 'fflate'
import {eventImport} from '../tools/career/eventImport.ts'
import {readEventBook} from '../packages/career/eventBook.ts'

const row={id:'deal.test01',type:'deal.contact',role:'受託人',stage:'初次接洽',summary:'{事由}',source:'本局虛構'}
function sandbox(){
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/event-test-')
  const book=dir+'/book.json'
  const run=(...args:string[])=>eventImport(['--book',book,...args])
  return {book,run,file:(name:string,value:string|Uint8Array)=>{
    const path=dir+'/'+name
    writeFileSync(path,value)
    return path
  },current:()=>readFileSync(book,'utf8')}
}

test('從實體 JSONL 一次匯入 100 筆，可先試算、檢查，再以 JSON 更新其中一筆',async()=>{
  const {book,file,run,current}=sandbox()
  const data=Array.from({length:100},(_,i)=>({...row,id:'deal.batch.'+i,summary:'來意之'+i+'。{事由}'}))
  const batch=file('batch.jsonl',data.map(r=>JSON.stringify(r)).join('\n'))
  expect(await run(batch)).toContain('未寫入')
  expect(existsSync(book)).toBe(false)
  expect(await run(batch,'--write')).toContain('新增 100')
  expect(await run('--check')).toContain('100 筆')
  const before=current()
  const patch=file('patch.json',JSON.stringify({version:1,rows:[{...data[0],summary:'更正。{事由}'}]}))
  await expect(run(patch,'--write')).rejects.toThrow('--update')
  expect(current()).toBe(before)
  expect(await run(patch,'--write','--update')).toContain('替換 1')
  const {rows}=readEventBook(JSON.parse(current()))
  expect(rows).toHaveLength(100)
  expect(rows[0].summary).toBe('更正。{事由}')
  expect(rows.slice(1)).toEqual(JSON.parse(before).rows.slice(1))
})

test('CSV 正確讀取 UTF-8、雙引號、換行、數字和選項，空欄位沿用預設',async()=>{
  const {file,run,current}=sandbox()
  const options={agree:{risk:'留下約定紀錄。'}}
  const data={...row,summary:'「來談, 見面」\n{事由}',title:'',tags:['工程'],options,from:1992,weight:10}
  const csv='\uFEFF'+Object.keys(data).join(',')+'\r\n'+Object.values(data).map(v=>'"'+
    (typeof v==='string'?v:JSON.stringify(v)).replaceAll('"','""')+'"').join(',')
  await run(file('notes.csv',csv),'--write')
  expect(JSON.parse(current()).rows[0]).toMatchObject({...row,summary:data.summary,tags:data.tags,options,from:1992,weight:10})
})

test('格式錯誤、同批重複、未知欄位或錯誤選項都不覆蓋有效的資料庫',async()=>{
  const {file,run,current}=sandbox()
  await run(file('ok.jsonl',JSON.stringify(row)),'--write')
  const before=current()
  const bad=(name:string,text:string)=>run(file(name,text),'--write','--update')
  await expect(bad('dup.json',JSON.stringify({version:1,rows:[row,row]}))).rejects.toThrow()
  await expect(bad('dup.csv','id,id\na,b')).rejects.toThrow('重複')
  await expect(bad('wrong.json',JSON.stringify({version:2,rows:[row]}))).rejects.toThrow()
  await expect(bad('bad.jsonl','\n{\n\nx')).rejects.toThrow(/第 2 行[\s\S]*第 4 行/)
  await expect(bad('bad.csv','id,options\n\nx,abc\ny,1a')).rejects.toThrow(/第 3 行 options[\s\S]*第 4 行 options/)
  await expect(bad('wrong.csv',Object.keys(row).join(',')+',from\n\n'+Object.values(row).join(',')+',bad')).rejects.toThrow(/第 3 行.*from/)
  await expect(bad('option.jsonl',JSON.stringify({...row,options:{fake:{risk:'無法辦理'}}}))).rejects.toThrow()
  await expect(bad('column.jsonl',JSON.stringify({...row,hidden:'私帳'}))).rejects.toThrow()
  expect(current()).toBe(before)
})

// 建立包含中文行內字串與數值欄的最小工作簿，測試需真正解開 XLSX。
function workbook(formula=false){
  const cells=[Object.keys(row).concat('from'),[...Object.values(row),1980]]
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const rows=cells.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((value,j)=>
    '<c r="'+String.fromCharCode(65+j)+(i+1)+'" '+(typeof value==='number'?
      't="n">'+(formula?'<f>1979+1</f>':'')+'<v>'+value+'</v>':'t="inlineStr"><is><t>'+value+'</t></is>')+'</c>').join('')+'</row>').join('')
  return zipSync({
    'xl/workbook.xml':strToU8('<workbook xmlns:r="'+rel+'"><sheets><sheet name="請託" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':strToU8('<Relationships><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml':strToU8('<worksheet><sheetData>'+rows+'</sheetData></worksheet>')
  })
}
test('Excel 只接受固定值，避免誤用過期快取',async()=>{
  const {file,run,current}=sandbox()
  await run(file('notes.xlsx',workbook()),'--write')
  expect(JSON.parse(current()).rows[0]).toMatchObject({...row,from:1980})
  await expect(run(file('formula.xlsx',workbook(true)),'--write','--update')).rejects.toThrow('公式')
})
