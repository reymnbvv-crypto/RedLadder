import {useRef,useState} from 'react'
import {Download,FilePenLine,FolderOpen,HardDrive,Play,Save,Trash2,Upload} from 'lucide-react'
import type {Slot} from '../../../packages/career/api.ts'
import {Back,Modal,type Session} from './ui.tsx'

function bytes(n:number){
  return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KiB':n<1073741824?(n/1048576).toFixed(2)+' MiB':(n/1073741824).toFixed(1)+' GiB'
}
const time=(s:Slot)=>new Date(s.time).toLocaleString('zh-TW',{dateStyle:'medium',timeStyle:'short',hourCycle:'h23'})
export function Files({data:{usage,slots,view,key,version,dirty},busy,run}:Session){
  const [filter,set]=useState('全部')
  const [edit,rename]=useState<Slot>()
  const [label,type]=useState('')
  const [message,warn]=useState('')
  const file=useRef<HTMLInputElement>(null)
  const visible=slots.filter(s=>filter==='全部'||filter===s.mode)
  const stale=!!edit&&!slots.some(s=>s.key===edit.key&&s.stamp===edit.stamp)
  async function upload(source?:File){
    if(!source)return
    warn('')
    if(source.size>8*1024*1024){warn('請匯入 8 MiB 以內的生涯 JSON。');return}
    try{await run({type:'import',json:await source.text()},'desk','已匯入，另建新局。')}
    catch{warn('讀取檔案失敗，請檢查檔案是否完整。')}
  }
  return <main className="st-wrap st-narrow">
    <div className="st-between"><Back active={!!view}/>
      <div className="st-actions">
        <input name="careerFile" type="file" hidden ref={file} accept=".json,application/json" aria-label="選擇生涯檔案"
          onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
        <button className="st-quiet" disabled={busy} onClick={()=>file.current?.click()}><Upload/>匯入</button>
        {view&&<>
          <button className="st-quiet" disabled={busy} onClick={()=>void run({type:'export'})}><Download/>匯出本局</button>
          <button className="st-primary" disabled={busy} onClick={()=>void run({type:'manual'},undefined,'已另存手動檔。')}><Save/>手動存檔</button>
        </>}
      </div>
    </div>
    <div className="st-heading"><h1>存檔簿</h1><p>每局自動保留最近一份決定前的備份。讀取手動檔或備份會另開一局，原件仍在。</p></div>
    <div className="st-sheet st-files">
      {message&&<p role="alert" className="st-alert">{message}</p>}
      <div className="st-between">
        <div className="st-filters">{['全部','自動','手動','決定前'].map(v=><button key={v} onClick={()=>set(v)} aria-pressed={filter===v}>{v}</button>)}</div>
        <small><HardDrive/> {slots.length} 份 · 共用資料合計 {bytes(usage.bytes)}</small>
      </div>
      {!visible.length&&<div className="st-empty"><FolderOpen/><h3>還沒有{filter==='全部'?'':filter}存檔</h3>
        <p>{view?'可在上方手動存檔，記下這一刻。':'從報到那天開始，走過的每一步都會記在這裡。'}</p></div>}
      {visible.map(s=>{
        const source=slots.find(x=>x.key===s.parent)
        const current=s.key===key
        return <article key={s.key}>
          <div><p><span className="st-tag">{current?'本局':s.mode}</span>
            <strong>{s.label||s.name}</strong>{s.label?' · '+s.name:''}　{s.date}</p>
            <p>{s.post}</p><small>{time(s)}　·　{bytes(s.bytes)}
              {source&&<span>　·　源自{source.label||source.name+'的'+source.mode+'檔'}</span>}
              {version!==s.version&&<span>　·　舊版 {s.version}，保留檔案供匯出</span>}</small></div>
          <div className="st-actions">
            <button className="st-quiet" title="重新命名" disabled={busy} onClick={()=>{rename(s);type(s.label||'')}}><FilePenLine/>改名</button>
            <button className="st-quiet" disabled={busy} onClick={()=>void run({type:'export',key:s.key})}><Download/>匯出</button>
            <button className="st-quiet" disabled={busy||(current&&dirty)} title="刪除存檔" onClick={()=>{
              if(confirm((current?'這會關閉正在遊玩的生涯。':'')+'要刪除 '+(s.label||s.name)+' 的這一份'+s.mode+'存檔嗎？此操作無法復原。'))
                void run({type:'forget',key:s.key,stamp:s.stamp},undefined,'已刪除此存檔。')
            }}><Trash2/>刪除</button>
            <button className="st-primary" disabled={busy||version!==s.version} onClick={()=>{
              if(current)location.hash='#career/desk'
              else void run({type:'load',key:s.key},'desk',s.mode==='自動'?'已載入自動檔。':'已讀取，另建新局。')
            }}><Play size={14}/>{current?'繼續':'讀取'}</button>
          </div>
        </article>
      })}
      <p className="st-muted">僅儲存在本機瀏覽器。各檔案共用相同資料段，換裝置前請先匯出備份。支援 8 MiB 以內的生涯 JSON。{usage.quota!=null&&'瀏覽器估計此網站可用額度約 '+bytes(usage.quota)+'。'}</p>
    </div>
    {edit&&<Modal title="重新命名" close={()=>rename(undefined)}>
      <form onSubmit={async e=>{
        e.preventDefault()
        if(stale||busy)return
        if(await run({type:'rename',key:edit.key,label,stamp:edit.stamp},undefined,'已更新存檔名稱。'))rename(undefined)
      }}>
        <label className="st-input"><span>存檔名稱</span><input name="slotName" placeholder={edit.name} maxLength={24} value={label} onChange={e=>type(e.target.value)}/></label>
        {stale&&<p className="st-note">請關閉此視窗，核對最新存檔後再選擇改名。</p>}
        <button type="submit" className="st-primary" disabled={stale||busy}>儲存名稱</button>
      </form>
    </Modal>}
  </main>
}
