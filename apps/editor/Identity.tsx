import {useState} from 'react'
import type { Archive } from '../../packages/domain/schema.ts'
import {identityEdits,linkedRows} from './identity.ts'

export function Identity({data,preview}:{data:Archive;preview:(v:string)=>void}){
  const [from,select]=useState('')
  const [to,target]=useState('')
  const [split,mode]=useState(false)
  const [chosen,check]=useState<string[]>([])
  const [error,say]=useState('')
  const old=data.people.find(p=>p.id===from)
  const related=linkedRows(data,from)
  return <details>
    <summary>預覽人物合併或拆分</summary>
    <p>按姓名或編號搜尋。先核對履歷、括註與出生資料，再把變更帶入下方草稿。合併時以保留的檔案為準。</p>
    <datalist id="persons">{data.people.map(p=><option key={p.id} value={p.id}>{p.name} {p.hint} {p.born} {p.native}</option>)}</datalist>
    <label>原編號<input type="text" list="persons" value={from} onChange={e=>{select(e.target.value);check([])}}/></label>
    {old&&<pre>{JSON.stringify(old,null,2)}</pre>}
    <label><input type="checkbox" checked={split} onChange={e=>{mode(e.target.checked);target('')}}/>拆分為新人物</label>
    <label>{split?'新編號':'保留編號'}<input type="text" list={split?undefined:'persons'} value={to} onChange={e=>target(e.target.value)}/></label>
    {!split&&to&&<pre>{JSON.stringify(data.people.find(p=>p.id===to),null,2)}</pre>}
    {related.map(r=>{
      const key=r.table+'/'+r.id
      return <div key={key}><label>
        <input type="checkbox" disabled={!split} checked={!split||chosen.includes(key)}
          onChange={e=>check(e.target.checked?[...chosen,key]:chosen.filter(x=>x!==key))}/>
        {'role' in r.value?r.value.start+' — '+r.value.end+' '+r.value.role:'issuer' in r.value?r.value.from+' 代理 '+r.value.seat:r.value.term+' 屆 '+r.value.rank+' 第 '+r.value.position+' 位'}
      </label></div>
    })}
    <button onClick={()=>{
      try{preview(JSON.stringify(identityEdits(data,from,to,split?chosen:undefined),null,2));say('草稿已更新，需填寫理由並採用才會寫入。')}
      catch(e){say(String(e))}
    }}>帶入裁決草稿</button>
    <p>{error}</p>
  </details>
}
