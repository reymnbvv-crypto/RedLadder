import {useState} from 'react'
import {actions,type Archive} from '../../packages/domain/schema.ts'
import {addOffice,modes,viewDraft,type Request} from './offices.ts'

type Props={data:Archive;draft:string;source:string;preview:(v:string)=>void}
export function OfficeForm({data,draft,source,preview}:Props){
  const [message,say]=useState('')
  const [r,set]=useState<Request>({
    mode:'席次與職掌',seat:'',source:data.sources.some(s=>s.id===source)?source:'',
    from:'',until:'',grade:'',note:'',id:'',person:'',capacity:1,powers:[]
  })
  const patch=(fields:Partial<Request>)=>{set({...r,...fields});say('')}
  let records=data
  try{records=viewDraft(data,JSON.parse(draft))}catch{ /* 允許草稿在輸入中暫不完整 */ }
  const seat=records.seats.find(s=>s.id===r.seat)
  const office=r.mode==='席次與職掌',proxy=r.mode==='限期代理',gap=r.mode==='確認出缺'
  const load=(id:string,mode=r.mode)=>{
    const s=records.seats.find(o=>o.id===id)
    const rules=mode==='席次與職掌'
    patch({mode,seat:id,grade:rules?s?.grade??'':'',capacity:s?.capacity??1,
      note:'',powers:rules?s?.powers??[]:[],id:''})
  }
  function add(){
    try{
      const next=addOffice(data,JSON.parse(draft),r)
      preview(JSON.stringify(next,null,2))
      say('已更新下方草稿，共 '+next.length+' 項。請逐筆查核日期、授權範圍與出處。')
    }catch(e){say(e instanceof Error?e.message:'請檢查欄位與草稿格式')}
  }
  return <details className="office-edit">
    <summary>編輯席次、兼任、交接與代理</summary>
    <p>先核對來源及現有草稿。日期包含起日，不含迄日。只知道年份或月份的任職請保留原精度，透過下方 JSON 欄位編輯。</p>
    <div className="fields">
      <label>操作<select value={r.mode} onChange={e=>load(r.seat,e.target.value as Request['mode'])}>
        {modes.map(m=><option key={m}>{m}</option>)}</select></label>
      <label>依據<select value={r.source} onChange={e=>patch({source:e.target.value})}>
        <option value="">指定核定來源</option>
        {records.sources.map(s=><option value={s.id} key={s.id}>{s.id} · {s.title}</option>)}</select></label>
      <label>機關與席位<select value={r.seat} onChange={e=>load(e.target.value)}>
        <option value="">選擇席位</option>
        {records.seats.map(s=><option key={s.id} value={s.id}>{s.org} · {s.post} {s.slot}</option>)}</select></label>
      {office?<label>正式名額<input type="number" min={seat?.capacity||1} value={r.capacity} onChange={e=>patch({capacity:Number(e.target.value)})}/></label>:<>
        <label>新紀錄編號<input type="text" value={r.id} onChange={e=>patch({id:e.target.value})}/></label>
        <label>起日<input type="date" value={r.from} onChange={e=>patch({from:e.target.value})}/></label>
        <label>迄日<input type="date" value={r.until} onChange={e=>patch({until:e.target.value})}/></label>
        {!gap&&<><label>任職或代理人編號<input type="text" list="persons" value={r.person} onChange={e=>patch({person:e.target.value})}/></label>
          <label>{proxy?'授權單位':'職務分工'}<input type="text" value={r.note} onChange={e=>patch({note:e.target.value})}/></label></>}
      </>}
      {!gap&&!proxy&&<label>{office?'職務級別':'個人級別'}<input type="text" value={r.grade} onChange={e=>patch({grade:e.target.value})}/></label>}
    </div>
    {office&&<p>會同步調整同機關同職務的所有席次，原紀錄留在原席。原名額待考時，需有來源才可編定。</p>}
    {(office||proxy)&&<fieldset><legend>{office?'職掌':'代理範圍'}</legend>
      {actions.map(a=><label key={a}><input type="checkbox" checked={r.powers.includes(a)}
        disabled={proxy&&!seat?.powers?.includes(a)}
        onChange={e=>patch({powers:e.target.checked?[...r.powers,a]:r.powers.filter(p=>p!==a)})}/>{a}</label>)}
      {proxy&&!seat?.powers&&<p>職掌尚待確認，請先核定職權依據或帶入同批草稿。</p>}
    </fieldset>}
    {r.mode==='正式交接'&&<p>接任日會同時結束該席的原任期或出缺。姓名或交接時間待查時將停止。</p>}
    <button disabled={!r.source||!r.seat} onClick={add}>檢查並加入草稿</button>
    <p aria-live="polite">{message}</p>
  </details>
}
