import {useState} from 'react'
import {Download,FolderOpen} from 'lucide-react'
import {exportStored} from '../../../packages/career/storage.ts'
import {list} from '../../../packages/career/storage/library.ts'

export function download(json:string){
  const object=URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=object
  a.download='仕途-生涯-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(object),2000)
}

type LocalFiles=Awaited<ReturnType<typeof list>>
export function Recovery(){
  const [files,show]=useState<LocalFiles>(),[busy,setBusy]=useState(false),[message,report]=useState('')
  async function perform(slot?:LocalFiles[number]){
    if(busy)return
    setBusy(true)
    report('')
    try{
      if(slot){
        download(await exportStored(slot.key,slot.stamp))
        report('已匯出「'+(slot.label||slot.name)+'」的生涯決定紀錄。')
      }else show(await list())
    }catch(e){report(e instanceof Error?e.message:'無法讀取本機存檔，請保留瀏覽器資料。')}
    finally{setBusy(false)}
  }
  return <section className="career-recovery" aria-label="生涯存檔備份">
    <h2>先備份生涯</h2>
    <p>資料庫暫時不可用，仍可匯出這個瀏覽器裡的生涯決定紀錄。請保留原檔，待同版資料恢復後再匯入。</p>
    <button type="button" className="text-button" disabled={busy} onClick={()=>void perform()}>
      <FolderOpen size={17}/>{files?'重新列出本機存檔':'查看本機生涯存檔'}</button>
    {message&&<p role="status">{message}</p>}
    {files&&!files.length&&<p>這個瀏覽器尚無生涯存檔。</p>}
    {files?.map(s=><article key={s.key}>
      <div><b>{s.label||s.name} · {s.mode}</b><br/>{s.date} · {s.version}<br/>
        <small>保存於 {new Date(s.time).toLocaleString('zh-TW',{hour12:false})}</small></div>
      <button className="text-button" type="button" disabled={busy} onClick={()=>void perform(s)}><Download size={16}/>匯出</button>
    </article>)}
  </section>
}
