import {useEffect,useRef,useState} from 'react'
import {ArrowRight,CheckCircle2,Download,FileUp,FolderOpen,Trash2} from 'lucide-react'
import {type Bundle} from '../../packages/runtime/world.ts'
import {periodLabel} from '../../packages/runtime/canal.ts'
import {type Save,type Slot,legacy} from '../../packages/runtime/saves.ts'
import {inspect,beforeTransfer,handover,sample79} from '../../packages/runtime/inspection.ts'

export function download(value:Save){
  const a=document.createElement('a')
  a.download='仕途-鳳陽-'+value.progress.day+'-'+value.progress.id.slice(0,6)+'.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

type FilesProps={records:Slot[];busy:boolean;resume:(s:Slot)=>void;upload:(file:File)=>void;erase:(s:Slot)=>void}
export function GameFiles({records,busy,resume,upload,erase}:FilesProps){
  const input=useRef<HTMLInputElement>(null)
  return <section className="folio">
    <div className="folio-head"><h1>存檔簿</h1>
      <button className="jade-btn" disabled={busy} onClick={()=>input.current?.click()}><FileUp size={18}/>匯入 JSON</button></div>
    <input hidden aria-label="匯入存檔" type="file" accept=".json,application/json" ref={input} onChange={e=>{
      const file=e.currentTarget.files?.[0]
      e.currentTarget.value=''
      if(file)upload(file)
    }}/>
    <p>進度儲存在這個瀏覽器。每次決定或推進都會更新該局的自動檔，讀取手動檔、備份或外部檔案會另開一局。換裝置前請先匯出。</p>
    {!records.length&&<div className="blank-note">尚無本機存檔。選一個年份，翻開你的第一份案卷。</div>}
    {records.map(r=>{
      const {name,origin,day,seed}=r.value.progress
      return <article className="slot" key={r.key}>
        <div><span className="red-tag">{r.mode}</span><strong>{name}　{periodLabel(day)}</strong>
          <small>{origin==='spring'?'1979':'1991'} 開局　種子 {seed}　{new Date(r.time).toLocaleString('zh-TW')}</small>
          <small>世界版 {r.value.revision}　格式 {r.value.format}</small></div>
        <div className="file-ops"><button disabled={busy} onClick={()=>resume(r)}><FolderOpen size={17}/>讀取</button>
          <button onClick={()=>download(r.value)}><Download size={17}/>匯出</button>
          <button disabled={busy} onClick={()=>erase(r)}><Trash2 size={16}/>刪除</button></div>
      </article>
    })}
  </section>
}

export function Checks({b,load,busy}:{b:Bundle;load:(v:Save)=>void;busy:boolean}){
  const [results,set]=useState<Awaited<ReturnType<typeof inspect>>>([])
  const [error,report]=useState('')
  const [delivered,deliver]=useState(false)
  const [trial,run]=useState(0)
  const {manifest:m,world:w}=b
  const c=m.coverage
  useEffect(()=>{
    let alive=true
    inspect(b).then(rows=>{if(alive)set(rows)}).catch(e=>{if(alive)report(String(e))})
    return ()=>{alive=false}
  },[b,trial])
  const old=()=>legacy(sample79(b,'1985-02-01'))
  return <section className="folio">
    <div className="folio-head"><h1>運行驗證</h1><button className="jade-btn" onClick={()=>{report('');set([]);run(trial+1)}}>重新驗證</button></div>
    <p>使用這一版的資料重新執行測例，個人存檔不受影響。</p>
    {error?<p role="alert">{error}</p>:results.length?<div className="proofs" role="status">
      <h2>{results.filter(r=>r.pass).length} / {results.length} 項通過</h2>
      {results.map(r=><div key={r.label}>{r.pass?<CheckCircle2 size={17}/>:'失敗'} {r.label}</div>)}
    </div>:<p>正在核對兩個年代的進度…</p>}
    <h2>兩份交接前存檔</h2>
    <p>1985 年 2 月，程安補過工日，也替許桂蘭盤過庫。試讀舊格式會留下轉換前的副本，從交接清冊繼續。</p>
    <div className="file-ops"><button disabled={busy} onClick={()=>load(old())}>讀取 1985 年交接前存檔 <ArrowRight size={16}/></button>
      <button onClick={()=>download(old())}>匯出格式 1</button></div>
    <p>2003 年 6 月 7 日，林致遠已當選，還沒交接。5 日的公文由陳啟川簽發。以下為獨立的十年提拔測例。</p>
    {delivered?<p role="status">6 月 12 日，林致遠覆核並收文，原簽發人仍是陳啟川。<a href="#replay/decide/promote.62.0.0.7">比較未提拔的另一局 →</a></p>:
      <div className="file-ops"><button onClick={()=>{
        const result=handover(JSON.parse(JSON.stringify(beforeTransfer())))
        deliver(result.file.reviewer==='a'&&result.file.recipient==='a'&&result.file.signer==='old')
      }}>讀取 2003 年交接前進度並推進</button><a href="#team/grant">查看班子職權</a></div>}
    <h2>試點資料範圍</h2>
    <p>世界版 {m.revision}　核定檔 {m.data}　規則 {m.rules}　史料截至 {m.cutoff}。之後僅結算本局。</p>
    <p>全庫 {c.people} 個人物編號、{c.careers} 段履歷、{c.entries} 筆中央名冊、{c.seats} 個席位。時代背景收錄 {c.press} 則報刊索引，其中制度消息 {c.policies} 則，報載人物 {c.mentions} 位。</p>
    <p>鳳陽隸屬參考{w.county.observations.map(o=><a href={o.source} target="_blank" rel="noreferrer" key={o.when}> {o.when.slice(0,4)} 年底名錄 ↗ </a>)}。其他日期沿用劇本推定。</p>
    <ul>{c.gaps.map(g=><li key={g}>{g}</li>)}</ul>
    <p>兩個開局各抽取當日以前可用的史料。1991 年直接到任者不繼承 1979 年玩家的選擇。職位、值班人員、數值與案情均為虛構。</p>
  </section>
}
