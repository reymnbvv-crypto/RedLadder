import {existsSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {dirname,extname,resolve,sep} from 'node:path'
import {parseArgs} from 'node:util'
import {parse} from 'csv-parse/sync'
import readExcel from 'read-excel-file/node'
import {eventColumns,readEventBook} from '../../packages/career/eventBook.ts'

const official='data/scenarios/eventBook.json'
const usage='npm run events -- --check 或 npm run events -- .local/檔名.{xlsx,csv,jsonl,json} [--book .local/副本.json] [--update] [--write]'
const numbers=new Set(['from','to','weight','cooldown','minGrade','maxGrade'])
const fromJSON=(text:string,at:string)=>{
  try{return JSON.parse(text)}
  catch{throw Error(at+' 的 JSON 格式有誤')}
}
function readText(path:string){
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path))
}

type Line={record:unknown[];info:{lines:number}}
async function sheet(path:string):Promise<Line[]>{
  if(extname(path).toLowerCase()==='.csv')
    return parse(readText(path),{skip_empty_lines:true,info:true}) as unknown as Line[]
  const sheets=await readExcel(path,{detailed:true})
  if(sheets.length!==1||sheets[0].mergedCells.length)
    throw Error('請使用一張工作表，勿合併儲存格')
  return sheets[0].cells.map((cells,i)=>({
    info:{lines:i+1},record:cells.map((cell,j)=>{
      if(cell?.formula!==undefined)throw Error('第 '+(i+1)+' 行第 '+(j+1)+' 欄請貼上值，勿使用公式')
      return cell?.value
    })
  }))
}

function checked(rows:unknown[],locations:string[],errors:string[]){
  try{
    const book=readEventBook({version:1,rows},locations)
    if(!errors.length)return book
  }catch(e){errors.push((e as Error).message)}
  throw Error(errors.join('\n'))
}

function columns(lines:Line[]){
  const keys=lines[0]?.record.map(v=>typeof v==='string'?v.trim():'')??[]
  if(!keys.includes('id')||keys.includes('')||new Set(keys).size!==keys.length)
    throw Error('首行須含 id，欄位名稱不可空白或重複')
  const unknown=keys.filter(key=>!eventColumns.includes(key))
  if(unknown.length)throw Error('首行含有未知欄位 '+unknown.join('、'))
  const rows:Record<string,unknown>[]=[],locations:string[]=[]
  const errors:string[]=[]
  for(const {record,info} of lines.slice(1)){
    const at='第 '+info.lines+' 行'
    const row:Record<string,unknown>=Object.create(null)
    record.forEach((cell,j)=>{
      const key=keys[j],value=typeof cell==='string'?cell.trim():cell
      if(value==null||value==='')return
      if(key==='options'||key==='tags'){
        try{row[key]=fromJSON(String(value),at+' '+key)}
        catch(e){errors.push((e as Error).message)}
      }else if(numbers.has(key)&&typeof value==='string'&&/^-?\d+$/.test(value))row[key]=Number(value)
      else row[key]=value
    })
    if(Object.keys(row).length){rows.push(row);locations.push(at)}
  }
  return checked(rows,locations,errors)
}

async function readBatch(path:string){
  const ext=extname(path).toLowerCase()
  if(ext==='.json')return readEventBook(fromJSON(readText(path),path))
  if(ext==='.jsonl'){
    const locations:string[]=[],rows:unknown[]=[],errors:string[]=[]
    readText(path).split(/\r?\n/).forEach((line,i)=>{
      if(!line.trim())return
      const at='第 '+(i+1)+' 行'
      try{rows.push(fromJSON(line,at));locations.push(at)}
      catch(e){errors.push((e as Error).message)}
    })
    return checked(rows,locations,errors)
  }
  if(ext!=='.csv'&&ext!=='.xlsx')throw Error(usage)
  return columns(await sheet(path))
}

// 只允許專案內的來源與指定事件庫。相同暫存檔只容許一人寫入，再核對讀入時的原文。
function local(path:string){
  const full=resolve(path),root=resolve('.')+sep
  if(!full.startsWith(root)||realpathSync(dirname(full))!==dirname(full)||
    existsSync(full)&&realpathSync(full)!==full)throw Error('請使用專案內的實體檔案')
  return full
}
function publish(path:string,before:string|undefined,after:string){
  const temp=path+'.tmp'
  writeFileSync(temp,after,{flag:'wx'})
  try{
    if((existsSync(path)?readText(path):undefined)!==before)throw Error('事件庫已更新，請重新核對')
    renameSync(temp,path)
  }catch(e){unlinkSync(temp);throw e}
}

export async function eventImport(args:string[]){
  const {values:{book=official,write,update,check},positionals}=parseArgs({
    args,allowPositionals:true,options:{book:{type:'string'},write:{type:'boolean'},update:{type:'boolean'},check:{type:'boolean'}}
  })
  if(check?positionals.length||write||update:positionals.length!==1)throw Error(usage)
  const path=local(book)
  if(path!==resolve(official)&&(!path.startsWith(resolve('.local')+sep)||extname(path)!=='.json'))
    throw Error('副本須為 .local/ 下的 JSON 事件庫')
  const before=existsSync(path)?readText(path):undefined
  if(before===undefined&&(check||path===resolve(official)))throw Error('找不到事件庫 '+book)
  const rows=before===undefined?[]:readEventBook(fromJSON(before,book)).rows
  if(check)return book+' 已驗證 '+rows.length+' 筆'
  const file=local(positionals[0])
  if(file===path)throw Error('請另備來源檔')
  const batch=await readBatch(file)
  const index=new Map(rows.map(r=>[r.id,r]))
  const overlap=batch.rows.filter(r=>index.has(r.id))
  if(overlap.length&&!update)
    throw Error('既有 ID 重複，確認要整列替換才加 --update\n'+overlap.map(r=>r.id).join('\n'))
  for(const row of batch.rows)index.set(row.id,row)
  const result=readEventBook({version:1,rows:[...index.values()]})
  if(write)publish(path,before,JSON.stringify(result,null,2)+'\n')
  return [write?'已寫入':'試算，未寫入',book,'新增',batch.rows.length-overlap.length,'替換',overlap.length,'合計',result.rows.length,'筆'].join(' ')
}

if(import.meta.main){
  eventImport(process.argv.slice(2)).then(console.log).catch(e=>{
    console.error(e.message)
    process.exitCode=1
  })
}
