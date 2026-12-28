import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import type { DeskState } from '../../tools/history/review.ts'
import type { Edit } from '../../tools/history/library.ts'
import { Identity } from './Identity.tsx'
import { OfficeForm } from './OfficeForm.tsx'
import './review.css'

const pretty=(v:unknown)=>JSON.stringify(v,null,2)
type State=DeskState & {token:string}
function Review(){
  const [db,set]=useState<State>(), [idx,select]=useState(0)
  const [draft,write]=useState('[]'), [reason,note]=useState(''), [message,say]=useState('')
  const [previous,remember]=useState('')
  async function load(body?:unknown) {
    try{
      const res=await fetch('/review',body ? {method:'POST',headers:{'x-review':db!.token,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
      const json=await res.json()
      if(!res.ok) throw Error(json.error)
      if (!body && db) remember(draft)
      set(json)
      say(body ? '已儲存，請檢視最新修訂與候選狀態。':'')
      note('')
    }catch(error){say(String(error))}
  }
  useEffect(()=>{void load()},[])
  const items=db?.queue.drafts || []
  const item=items[idx], last=db?.revisions.at(-1)
  const prior=items.slice(0,idx).reverse().find(d=>d.source===item?.source && d.location===item.location)
  useEffect(()=>write(pretty(item?.edits ?? [])),[item])
  function submit(action:string){
    try{void load({action,reason,key:action==='撤回'?last?.id:item?.key,expected:db?.version,
      edits:action==='撤回'?[]:JSON.parse(draft)})}catch{say('請修正 JSON 後再送出。')}
  }
  let diff='請檢查格式'
  try{
    diff=pretty(JSON.parse(draft).map((e:Edit)=>db?.data[e.table].find(x=>x.id===e.id)??null))
  }catch{ /* 暫時不完整的 JSON */ }
  return <main>
    <header><strong>仕途　史料審核</strong>本機限定　{db?.version.slice(0,12)}<button onClick={()=>load()}>重新載入</button></header>
    <p>選取 JSONL 來源檔，每次最多 100 筆。重選同一檔案即可續接。</p>
    <input type="file" accept=".jsonl,.txt" onChange={async e=>{
      const f=e.target.files?.[0]; e.target.value=''
      if(f) await load({lines:await f.text()})
    }}/>
    <p role="status">{message}</p>
    <article><nav><b>候選清單　{items.length}</b>{items.map((it,i)=>
      <button key={it.key} aria-current={i===idx} onClick={()=>{select(i);remember('')}}>
      {it.source}　{it.location}<br/>{it.status} · {it.edition}</button>)}</nav>
    <div>{item && <>
      <h2>{item.source}　{item.location}</h2>
      <p>{item.rights} · {item.parser} · {item.imported}</p>
      {db?.data.sources.filter(s=>s.id===item.source).map(s=><a key={s.id} href={s.url} target="_blank" rel="noreferrer">查核來源 · {s.title}</a>)}
      {prior && <details><summary>上次匯入的原文與候選</summary><pre>{prior.body}{'\n'}{pretty(prior.edits)}</pre></details>}
      <pre>{item.body}</pre><strong>{item.issue}</strong>
      {item.notes.map((line,i)=><p key={i}>{line}</p>)}
      {previous && <details open><summary>重新載入前的編輯</summary><pre>{previous}</pre></details>}
      {db&&item.status!=='已採用'&&<Identity key={item.key} data={db.data} preview={v=>{remember(draft);write(v)}}/>}
      {db&&item.status!=='已採用'&&<OfficeForm key={item.key+'-office'} source={item.source} data={db.data} draft={draft} preview={v=>{remember(draft);write(v)}}/>}
      <section><div>目前核定值<pre>{diff}</pre></div>
      <label>本次修改（JSON 陣列）<textarea rows={14} value={draft} onChange={e=>write(e.target.value)}/></label></section>
      </>}
      <label>裁決理由<input type="text" value={reason} maxLength={180} onChange={e=>note(e.target.value)}/></label>
      {item && ['採用','待查','退回'].map(a=><button key={a} disabled={!reason.trim()||item.status==='已採用'||!!item.issue&&a==='採用'} onClick={()=>submit(a)}>{a}</button>)}
      {last && <button disabled={!reason.trim()} onClick={()=>submit('撤回')}>撤回 {last.id}</button>}
      <details><summary>修訂紀錄</summary><pre>{pretty(db?.revisions)}</pre></details>
    </div></article>
  </main>
}
createRoot(document.getElementById('root')!).render(<Review/>)
