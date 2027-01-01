import {edition} from '../../packages/career/api.ts'
import { createRoot } from 'react-dom/client'
import { lazy,Suspense,useEffect,useState } from 'react'
import { LayoutDashboard,UsersRound,LibraryBig,Map,Landmark,FileChartColumn,ChevronRight,Menu,X,
  CircleHelp,BookOpen,Search,Database,PanelLeft,LockKeyhole,GitFork,Scale } from 'lucide-react'
import {Recovery} from './career/Recovery.tsx'
import { readPack } from '../../packages/runtime/archive.ts'
import { connect,db } from './shared.tsx'
import { Home,Guide } from './Home.tsx'
import {Trial} from './Play.tsx'
import { Simulation } from './Simulation.tsx'
import { People,Profile } from './People.tsx'
import { Places } from './Places.tsx'
import { Roster } from './Roster.tsx'
import { Report,Sources,SearchPage } from './References.tsx'
import '@fontsource/noto-serif-tc/700.css'
import '@fontsource/noto-sans-tc/400.css'
import './theme.css'
import './responsive.css'
import './simulation.css'
import './play.css'

declare const __DATA__:string
declare const __COMMIT__:string
const Summit=lazy(()=>import('./career/Summit.tsx').then(m=>({default:m.Summit})))
const Career=lazy(()=>import('./career/Career.tsx').then(m=>({default:m.Career})))
const menu=[
  {href:'home',label:'資料總覽',Icon:LayoutDashboard},
  {href:'people',label:'人物檔案',Icon:UsersRound},
  {href:'map',label:'歷史地圖',Icon:Map},
  {href:'roster',label:'中央名冊',Icon:Landmark},
  {href:'career',label:'仕途 · 全國篇',Icon:Landmark},
  {href:'play',label:'鳳陽水渠案',Icon:BookOpen},
  {href:'replay',label:'雙局推演',Icon:GitFork},
  {href:'team',label:'班子職權',Icon:Scale},
  {href:'sources',label:'史料來源',Icon:LibraryBig},
  {href:'report',label:'試收報告',Icon:FileChartColumn},
]
function decoded(text:string){
  try{return decodeURIComponent(text)}catch{return ''}
}
function banner(page:string){
  if(page==='search')return '查詢史料'
  if(page==='guide')return '驗收指南'
  return menu.find(m=>m.href===page)?.label??'資料總覽'
}
function view(page:string,arg:string,extra:string){
  switch(page){
    case 'people':return <People initial={arg}/>
    case 'person':return <Profile id={arg}/>
    case 'map':return <Places id={arg} initial={extra}/>
    case 'sources':return <Sources id={arg}/>
    case 'roster':return <Roster initial={arg} q0={extra}/>
    case 'replay':
    case 'team':return <Simulation team={page==='team'} initial={arg} code={extra}/>
    case 'report':return <Report/>
    case 'search':return <SearchPage q={arg}/>
    case 'guide':return <Guide/>
    default:return <Home/>
  }
}
function App(){
  const [url,set]=useState(location.hash)
  const [open,toggle]=useState(false)
  const [compact,collapse]=useState(false)
  const [page,arg='',extra='']=(url.slice(1)||'home').split('/').map(decoded)
  const current=page==='person'?'people':page
  const needsHistory=page!=='career'
  const [history,loaded]=useState<'loading'|'ready'|Error>('loading')
  // 生涯由自己的 Worker 核對世界與分包。切換至史料或舊劇本才需要查閱版整包。
  useEffect(()=>{
    if(!needsHistory||history!=='loading')return
    let current=true
    void readPack(import.meta.env.BASE_URL,__DATA__).then(data=>{
      if(current){connect(data);loaded('ready')}
    }).catch(error=>{
      if(current)loaded(error instanceof Error?error:Error('請核對資料來源。'))
    })
    return ()=>{current=false}
  },[needsHistory,history])
  useEffect(()=>{
    const navigate=()=>{set(location.hash);toggle(false);if(!location.hash.startsWith('#career'))window.scrollTo(0,0)}
    const key=(e:KeyboardEvent)=>{
      if(location.hash.startsWith('#career'))return
      if(e.key==='Escape')toggle(false)
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault()
        if(location.hash.startsWith('#search'))document.querySelector<HTMLInputElement>('.search-bar input')?.focus()
        else location.hash='search'
      }
    }
    window.addEventListener('hashchange',navigate)
    window.addEventListener('keydown',key)
    return ()=>{window.removeEventListener('hashchange',navigate);window.removeEventListener('keydown',key)}
  },[])
  useEffect(()=>{document.title=page==='career'?banner(page):page==='play'?'鳳陽水渠案 · 仕途':banner(current)+' · 仕途歷史資料庫'},[current,page])
  if(page==='career'&&arg==='summit'&&!extra)return <Suspense fallback={<p className="empty">正在調閱高層換屆測例…</p>}><Summit/></Suspense>
  if(page==='career')return <Suspense fallback={<p className="empty">正在調閱幹部名冊…</p>}><Career/></Suspense>
  if(history==='loading')return <p className="empty" role="status">正在載入史料…</p>
  if(history!=='ready')return <div className="empty"><h1>暫時無法開啟資料庫</h1><p>{history.message}</p>
    <button className="text-button" onClick={()=>loaded('loading')}>重新載入</button>
    <a href="#career">前往生涯劇本</a><Recovery/></div>
  if(page==='play')return <Trial key={arg} section={arg}/>
  return <div className={'layout'+(open?' opened':'')+(compact?' compact':'')}>
    {open&&<button className="backdrop" aria-label="關閉導覽" onClick={()=>toggle(false)}/>}
    <aside>
      <a className="brand" href="#home" onClick={()=>toggle(false)}>
        <img src={import.meta.env.BASE_URL+'seal.svg'} alt="" width="42" height="42"/>
        <span>仕途</span>
      </a>
      <button className="mobile close" aria-label="收起導覽" onClick={()=>toggle(false)}><X/></button>
      <div className="rail-label">史料查閱</div>
      <nav aria-label="資料庫導覽">{menu.map(({href,label,Icon},i)=>
        <div key={href}>
          {i===4&&<div className="rail-label separated">歷史試玩</div>}
          {i===8&&<div className="rail-label separated">資料查核</div>}
          <a href={'#'+href} aria-label={label} title={label} aria-current={current===href?'page':undefined} onClick={e=>{
            toggle(false)
            if([page,href].every(k=>['replay','team'].includes(k))&&!e.ctrlKey&&!e.metaKey){
              e.preventDefault()
              location.hash=location.hash.replace(page,href)
            }
          }}>
            <Icon size={20}/><span>{label}</span></a>
        </div>)}</nav>
      <div className="mountains" aria-hidden="true"/>
      <div className="release"><BookOpen size={19}/><div>全國篇 · {edition}<small>史料與短篇　v0.9</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="crumb">
          <button className="mobile" aria-label="展開導覽" onClick={()=>toggle(true)}><Menu size={22}/></button>
          <button className="desktop rail-toggle" title="切換側欄" aria-label="切換側欄" onClick={()=>collapse(!compact)}><PanelLeft size={19}/></button>
          <a href="#home">歷史資料庫</a><ChevronRight size={14}/><span>{banner(current)}</span>
        </div>
        <div className="tools">
          {page!=='home'&&<a href="#search" aria-label="搜尋" title="搜尋 (Ctrl + K)"><Search size={18}/></a>}
          {page==='team'||page==='replay'?<span><GitFork size={15}/>驗收模擬</span>:<span><LockKeyhole size={15}/>唯讀模式</span>}
          <a href="#guide" aria-label="驗收指南"><CircleHelp size={17}/><span>驗收指南</span></a>
        </div>
      </header>
      <main key={url}>{view(page,arg,extra)}
        <footer><span><Database size={14}/>資料版本　{db.version}</span>
          <span>規則 v0.9　·　{/^[0-9a-f]{40}$/i.test(__COMMIT__)?
            <a href={'https://github.com/reymnbvv-crypto/RedLadder/commit/'+__COMMIT__}>{__COMMIT__.slice(0,8)}</a>:
            '本機版 '+__COMMIT__.slice(0,8)}</span></footer>
      </main>
    </div>
  </div>
}
if(import.meta.env.PROD&&'serviceWorker' in navigator){
  void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js',{updateViaCache:'none'}).catch(()=>{})
}
createRoot(document.getElementById('root')!).render(<App/>)
