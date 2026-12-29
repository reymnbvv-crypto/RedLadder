import {useEffect,useRef,useState} from 'react'
import {ArrowRight,BookOpenCheck,Database,FolderOpen,PencilLine,Play,RotateCcw,Save as SaveIcon,WifiOff} from 'lucide-react'
import {db} from './shared.tsx'
import {readWorld,type Bundle,type Origin} from '../../packages/runtime/world.ts'
import {begin,advanceGame,periodLabel,type Game} from '../../packages/runtime/canal.ts'
import {slots,persist,snapshot,findWorld,parseSave,restore,forget,type Slot,type Save} from '../../packages/runtime/saves.ts'
import {Checks,GameFiles,download} from './GameFiles.tsx'
import {CanalDesk} from './CanalDesk.tsx'

declare const __RELEASE__:string
declare const __COMMIT__:string
const base=import.meta.env.BASE_URL
const chapters=[
  {origin:'spring',year:1979,time:'一月',title:'開春',rank:'公社文書',line:'三戶人家少記了十二個工日。你若留下補帳，就趕不上去縣裡培訓的車了。',count:7},
  {origin:'south',year:1991,time:'七月',title:'南方來信',rank:'縣工作組辦事員',line:'剛到縣裡報到，你就收到機械廠的選址圖。一道舊渠穿過了擬建的廠房。',count:5}
] as const

function Title({start,busy,last,resume}:{start:(o:Origin,n:string,k:number)=>void;busy:boolean;last?:Slot;resume:(slot:Slot)=>void}){
  const [name,rename]=useState('程安')
  const [seed,setSeed]=useState('79')
  return <div className="opening">
    <div className="title-lead">
      <span>安徽 · 滁縣地區</span>
      <h1>鳳陽水渠案<em>試玩</em></h1>
      <p>一條水渠，兩個年代。選擇你到鳳陽報到的那一年。</p>
    </div>
    <div className="volumes">
      {chapters.map(c=><button key={c.origin} className="volume" disabled={busy}
        aria-label={'從 '+c.year+' 年開始'} onClick={()=>start(c.origin,name,Number(seed||'NaN'))}>
        <span className={'season '+c.origin}><span>{c.year} <small>{c.time}</small></span></span>
        <span className="vol-body">
          <span className="vol-title"><strong>{c.title}</strong>{c.rank} · 22 歲</span>
          <span className="vol-plot">{c.line}</span>
          <span className="vol-action">從 {c.year} 年開始 <ArrowRight size={18}/><small>{c.count} 次決定</small></span>
        </span>
      </button>)}
    </div>
    <div className="new-player">
      <details><summary><PencilLine size={16}/> {name||'姓名'}　·　種子 {seed}　<span>修改</span></summary>
        <div><label>姓名<input maxLength={12} value={name} onChange={e=>rename(e.target.value)}/></label>
          <label>種子<input type="number" value={seed} min="0" max="999999" onChange={e=>setSeed(e.target.value)}/></label></div>
        <p>同樣的種子會重現相同的值班人員與汛情。可用 0 至 999999 的整數。</p>
      </details>
      {last&&<button className="jade-btn" disabled={busy} onClick={()=>resume(last)}>
        <Play size={15}/>繼續上次　{last.value.progress.name} · {last.value.progress.day.slice(0,7)}</button>}
    </div>
    <p className="fiction">取材自當年報導與區劃名錄，月份隸屬為推定。人物與水渠案情均屬虛構。</p>
  </div>
}

type Run={b:Bundle;s:Game;previous?:string;unsaved?:boolean}
type Panel='desk'|'files'|'checks'|'start'
export function Trial({section}:{section:string}){
  const [b,pack]=useState<Bundle>()
  const [notice,tell]=useState('')
  const [error,warn]=useState('')
  const [list,read]=useState<Slot[]>([])
  const [busy,working]=useState(false)
  const lock=useRef(false)
  const [live,put]=useState<Run>()
  const [page,open]=useState<Panel>(section==='checks'?'checks':section==='saves'?'files':'start')
  const [offline,ready]=useState(false)
  useEffect(()=>{
    readWorld(base,db,__RELEASE__).then(pack).catch(e=>warn(String(e)))
    slots().then(read).catch(()=>warn('無法讀取本機存檔，請保留匯出的 JSON 檔案。'))
    if(import.meta.env.PROD&&'serviceWorker' in navigator){
      const check=()=>{
        const channel=new MessageChannel()
        channel.port1.onmessage=e=>{ready(e.data===__RELEASE__);channel.port1.close()}
        navigator.serviceWorker.controller?.postMessage('version',[channel.port2])
      }
      check()
      navigator.serviceWorker.addEventListener('controllerchange',check)
      return ()=>navigator.serviceWorker.removeEventListener('controllerchange',check)
    }
  },[])
  async function task(run:()=>Promise<void>){
    if(lock.current)return
    lock.current=true
    working(true);warn('');tell('')
    try{await run()}catch(e){warn(e instanceof Error?e.message:'操作失敗，原檔未變更。');window.scrollTo(0,0)}
    finally{working(false);lock.current=false}
  }
  if(!b)return <div className="folio"><h1>鳳陽水渠案</h1><p>{error||'正在核對劇本與史料…'}</p><a href="#home">回到歷史資料庫</a></div>
  function show(next:Panel){
    open(next);tell('');warn('');window.scrollTo(0,0)
  }
  function leave(next:Panel){
    if(busy)return
    if(next==='start'&&live?.unsaved&&!confirm('這局還沒保存，確定放棄目前進度？'))return
    if(next==='start')put(undefined)
    show(next)
  }
  async function save(run:Run,backup?:Save){
    show('desk')
    try{
      const slot=await persist(run.b,run.s,false,run.previous,backup)
      put({...run,previous:slot.value.format===2?slot.value.checksum:undefined,unsaved:false})
      read(await slots())
      tell(backup?'已轉換，原件另存備份':'已自動保存')
    }catch(e){
      put({...run,unsaved:true})
      warn((e instanceof Error?e.message:'儲存空間不足')+'　尚未保存，請匯出這局進度。')
    }
  }
  async function load(raw:unknown,auto=false){
    const value=parseSave(raw)
    const world=await findWorld(b!,value.revision)
    const s=await restore(world,value)
    if(live?.unsaved&&!confirm('將離開未保存的進度，仍要讀取嗎？'))return
    if(auto&&value.format===2){
      put({b:world,s,previous:value.checksum})
      show('desk');tell('已讀回自動檔')
    }else{
      s.id=crypto.randomUUID()
      await save({b:world,s},value.format===1?value:undefined)
    }
  }
  const resume=(slot:Slot)=>task(()=>load(slot.value,slot.mode==='自動'))
  const files=<GameFiles busy={busy} records={list} resume={resume}
    erase={r=>task(async()=>{
      if(!confirm('從本機刪除 '+r.value.progress.name+' 的這筆'+r.mode+'存檔？'))return
      await forget(r)
      const active=live&&r.mode==='自動'&&r.value.format===2&&r.value.progress.id===live.s.id&&r.value.checksum===live.previous
      if(active)put({...live,s:{...live.s,id:crypto.randomUUID()},previous:undefined,unsaved:true})
      read(await slots())
      tell(active?'已刪除此存檔。繼續推進目前開啟的本局時，將另存為新局。':'已刪除此存檔')
    })}
    upload={file=>task(async()=>{
      if(file.size>1024*1024)throw Error('存檔大於 1 MB，無法讀取。')
      let json:unknown
      try{json=JSON.parse(await file.text())}catch{throw Error('無法解析 JSON，原檔未變更。')}
      await load(json)
    })}/>
  const last=list.find(r=>r.mode==='自動')
  return <div className="play-app">
    <div className="play-head"><div>
      <button className="play-brand" disabled={busy} onClick={()=>leave('start')} aria-label="劇本選擇">
        <img width="35" height="35" src={base+'seal.svg'} alt=""/>仕途</button>
      <div className="play-nav">
        {page!=='start'&&<button disabled={busy} onClick={()=>leave(page!=='desk'&&live?'desk':'start')}>
          <RotateCcw size={16}/>{page!=='desk'&&live?'返回本局':'選劇本'}</button>}
        <button disabled={busy} aria-pressed={page==='files'} onClick={()=>{leave('files');slots().then(read).catch(()=>warn('無法取得存檔'))}}>
          <FolderOpen size={17}/>存檔簿</button>
        <button disabled={busy} aria-pressed={page==='checks'} onClick={()=>leave('checks')}><BookOpenCheck size={17}/>運行驗證</button>
        <a href="#home" aria-label="歷史資料庫" onClick={e=>{
          if(busy||live?.unsaved&&!confirm('本局還沒保存，確定離開嗎？'))e.preventDefault()
        }}><Database size={16}/><span>歷史資料庫</span></a>
      </div>
    </div></div>
    <main>
      {error&&<div className="canal-error" role="alert">{error}</div>}
      {notice&&page!=='desk'&&<p role="status">{notice}</p>}
      {page==='files'?files:page==='checks'?<Checks b={b} busy={busy} load={v=>task(()=>load(v))}/>:
        page==='desk'&&live?<CanalDesk b={live.b} s={live.s} busy={busy}
          controls={<><small role="status">{busy?'處理中…':live.unsaved?'尚未保存':notice}</small>
            <button disabled={busy} onClick={()=>task(async()=>{
              await persist(live.b,live.s,true)
              read(await slots());tell('已另存手動檔')
            })}><SaveIcon size={16}/>手動存檔</button>
            <button disabled={busy} onClick={()=>task(async()=>download(await snapshot(live.s)))}>匯出</button></>}
          move={(day,key)=>task(()=>save({...live,s:advanceGame(live.b,live.s,day,key)}))}
          restart={()=>leave('start')}/>:
        <Title last={last} resume={resume} busy={busy} start={(origin,n,seed)=>task(()=>save({b,s:begin(b,origin,n,seed,crypto.randomUUID())}))}/>}
      <footer><span>{offline?<><WifiOff size={14}/>離線就緒</>:'連線版'}　·　世界版 {(page==='desk'&&live?live.b:b).manifest.revision}</span>
        <span>《仕途》 0.9　·　{__COMMIT__.slice(0,8)}　<a href="#guide">驗收指南</a></span></footer>
    </main>
  </div>
}
