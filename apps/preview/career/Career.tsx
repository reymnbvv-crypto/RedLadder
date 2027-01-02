import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Archive,BookOpen,Check,ChevronLeft,Download,FolderOpen,LoaderCircle,Save,X} from 'lucide-react'
import {edition,type Action,type Dossier,type Request,type Result} from '../../../packages/career/api.ts'
import {send} from '../careerClient.ts'
import {base,Modal,ModalError,outcome,tabs,url,type Page,type Play} from './ui.tsx'
import {AllPages,LocalNavigation,Navigation,Reading,useReading} from './Worklist.tsx'
import {ProjectLink} from './Regional.tsx'
import {Commitments,promisesUrl} from './Commitments.tsx'
import {Deals} from './Deals.tsx'
import {Discipline} from './Discipline.tsx'
import {Register,Samples,Start} from './Start.tsx'
import {Files} from './Files.tsx'
import {download,Recovery} from './Recovery.tsx'
import {Desk} from './Desk.tsx'
import {centralReadId,readCentralNotices} from './centralRead.ts'
import {Family,Journal,Life,Person,Team} from './Records.tsx'
import './paper.css'
import './game.css'

declare const __COMMIT__:string
const pin='shitu.career.latest'
const lost='這局還沒有保存。建議先匯出備份，仍要離開嗎？'
function remember(key:string){
  try{sessionStorage.setItem(pin,key);localStorage.setItem(pin,key)}catch{/* 隱私模式仍可從存檔簿讀取 */}
}
function lastKey(){
  try{return sessionStorage.getItem(pin)||localStorage.getItem(pin)}catch{return null}
}
function screen():Page{
  const page=location.hash.split('/')[1]
  if(page==='new'||page==='files'||page==='samples')return page
  return tabs.find(t=>t[0]===page)?.[0]??'start'
}
const inGame=(page:Page)=>tabs.some(([key])=>page===key)
const blank:Result={version:'',slots:[],places:[],usage:{bytes:0}}
export function Career(){
  const page=screen()
  const route=location.hash
  const display=useReading()
  const [data,update]=useState<Result>(blank)
  const [busy,working]=useState(false)
  const [offline,ready]=useState<'連線版'|'離線就緒'|'版本不同'>('連線版')
  const [changed,websiteChanged]=useState(false)
  useEffect(()=>{
    if(!import.meta.env.PROD||!('serviceWorker' in navigator))return
    let port:MessagePort|undefined
    let attempt=0
    // 同一舊版頁面與控制器可能彼此吻合。連線時另核對不在離線清單中的版本檔。
    async function remote(){
      if(!navigator.onLine||document.hidden)return
      const current=++attempt
      try{
        const res=await fetch(base+'version.json',{cache:'no-store'})
        const record=res.ok&&await res.json()
        if(current===attempt&&record?.commit)websiteChanged(record.commit!==__COMMIT__)
      }catch{/* 離線時以本機控制器為準 */}
    }
    function check(){
      port?.close()
      ready('連線版')
      const controller=navigator.serviceWorker.controller
      if(!controller)return
      const channel=new MessageChannel()
      port=channel.port1
      port.onmessage=e=>{ready(e.data===__COMMIT__?'離線就緒':'版本不同');channel.port1.close()}
      controller.postMessage('career',[channel.port2])
    }
    check()
    void remote()
    window.addEventListener('online',remote)
    document.addEventListener('visibilitychange',remote)
    navigator.serviceWorker.addEventListener('controllerchange',check)
    return ()=>{
      attempt++
      window.removeEventListener('online',remote)
      document.removeEventListener('visibilitychange',remote)
      port?.close()
      navigator.serviceWorker.removeEventListener('controllerchange',check)
    }
  },[])
  const [failure,setFailure]=useState<{message:string}>()
  const alert=failure?.message??''
  function warn(message:string){setFailure(message?{message}:undefined)}
  const [receipt,setReceipt]=useState<Play['receipt']>()
  const [notice,tell]=useState('')
  const [person,show]=useState<Dossier>()
  const state=useRef<Result>(blank)
  const resumePanel=useRef<Page|undefined>(undefined)
  const lock=useRef(false)
  const [travel,report]=useState('')
  const [reading,progress]=useState<{done:number;total:number}>()
  function replay(done:number,total:number){progress({done,total})}
  const pause=useRef(false)
  const [remaining,remind]=useState<number|'餘生'>()
  const warned=useRef('')
  const signature=(v:Play['view'])=>JSON.stringify([v.t,v.deadlines,v.visits,v.energy,v.schedule,v.focus,v.pursuits])
  useEffect(()=>()=>{pause.current=true},[page])
  const positions=useRef<Record<string,number>>({})
  const {view,dirty}=data
  const modalError=useMemo(()=>failure&&dirty?
    {message:failure.message+' 請關閉視窗，再將尚未保存的進度另存或匯出。'}:failure,[failure,dirty])
  const active=inGame(page)&&view
  const year=location.hash.split('/')[2]==='1991'?1991:1979
  function inspect(id:number){
    if(view?.me.id===id){location.hash=url('life');return}
    void run({type:'person',id}).then(res=>{if(res?.person)show(res.person)})
  }
  function publish(next:Result){
    if(next.key&&!next.dirty&&(next.view||next.viewUnavailable))remember(next.key)
    if(!next.view){show(undefined);setReceipt(undefined)}
    state.current=next
    update(next)
  }
  // 整段期間維持同一把操作鎖。每年各自保存，在通知、交職、拘束改變及存檔失敗時交回玩家。
  async function forward(span:number|'餘生',override=false){
    if(!view||lock.current||dirty||view.ended||view.decision||span==='餘生'&&view.active)return
    if(!override&&view.deadlines.length&&signature(view)!==warned.current){
      remind(span)
      return
    }
    setReceipt(undefined)
    let previous=view
    const until=span==='餘生'?Infinity:view.t+span
    pause.current=false
    lock.current=true;working(true);warn('');tell('')
    positions.current={};window.scrollTo(0,0)
    try{
      while(previous.t<until&&!pause.current){
        const ticks=Math.min(until-previous.t,24)
        if(previous.t>view.t)report('已推演至 '+previous.date)
        else if(span==='餘生'||!view.active&&span>24)report('正在逐年推演…')
        // 單步沒有中間停點。起步提醒已在上方處理，保留單步原本的存檔指令。
        const action:Action=ticks===1?{type:'advance',ticks}:{type:'advance',ticks,watch:true}
        const next=await send({type:'act',action})
        const current=next.view
        publish(next)
        if(next.error)throw Error(next.error)
        if(!current||next.dirty||current.ended||current.decision||current.stopForNotice||screen()!=='desk'||
          current.active!==previous.active||current.confined!==previous.confined||
          current.exit.records.length!==previous.exit.records.length)return
        if(!pause.current&&current.t<until&&current.deadlines.length){
          remind(span==='餘生'?span:until-current.t)
          return
        }
        if(current.t-previous.t!==ticks)return
        previous=current
      }
      if(pause.current&&previous.t<until)tell('已暫停於 '+previous.date+'。')
    }catch(e){
      warn(e instanceof Error?e.message:'推演中斷，請核對最後一次存檔。')
    }finally{
      report('');working(false);lock.current=false
    }
  }
  async function readCentral(){
    if(lock.current||dirty||!view||state.current.view!==view||!centralReadId(view)||screen()!=='desk')return
    setReceipt(undefined)
    pause.current=false
    lock.current=true;working(true);warn('');tell('')
    positions.current={};window.scrollTo(0,0)
    const moved=()=>screen()!=='desk'||location.hash!==route
    try{
      const count=await readCentralNotices(state.current,()=>pause.current||moved(),async(action,n)=>{
        report('正在查閱第 '+n+' 份中央來文…')
        const next=await send({type:'act',action})
        publish(next)
        return next
      })
      if(count&&!moved()&&!state.current.dirty)tell('已查閱 '+count+' 份中央來文。'+(pause.current?'已暫停。':''))
    }catch(e){
      warn(e instanceof Error?e.message:'查閱中斷，請核對最後一次存檔。')
    }finally{
      report('');working(false);lock.current=false
    }
  }
  async function run(request:Request,panel?:Page,success?:string){
    if(lock.current)return
    if(state.current.dirty&&['create','sample','load','import'].includes(request.type)&&!confirm(lost))return
    lock.current=true;working(true);warn('');tell('')
    try{
      let next=await send(request,replay)
      if(request.type==='list'&&inGame(screen())&&!next.view&&!next.error){
        const key=lastKey()
        const saved=next.slots.find(s=>s.key===key&&s.mode==='自動'&&s.version===next.version)??next.slots.find(s=>s.mode==='自動'&&s.version===next.version)
        if(saved)next=await send({type:'load',key:saved.key},replay)
        else location.replace('#career')
      }
      if(next.json){
        download(next.json)
        delete next.json
      }
      // 手動存檔和匯出不會改變當局。讀回、切換或執行任何指令後必須重新編纂。
      const before=state.current
      if(before.biography&&next.key&&before.key===next.key&&next.view&&
        ['manual','export','list','current','person','search','rename'].includes(request.type))
        next={...next,biography:before.biography}
      if(next.viewUnavailable)resumePanel.current??=panel
      else if(before.viewUnavailable&&next.view){
        panel??=resumePanel.current??(inGame(screen())?undefined:'desk')
        resumePanel.current=undefined
      }
      if(!next.error&&next.view&&(['load','import','create','sample'].includes(request.type)||before.key!==next.key)){display.clear();warned.current='';remind(undefined)}
      publish(next)
      if(next.error)throw Error(next.error)
      if(request.type==='act'){
        const record=before.view&&next.view?outcome(before.view,next.view,request.action,success):undefined
        setReceipt(record)
        if(record)success=request.action.type==='deal'&&page!=='ties'?record.text:undefined
        if(request.action.type==='advance'||request.action.type==='choose'||request.action.type==='policy'){
          positions.current={};window.scrollTo(0,0)
        }else if(request.action.type==='spend'&&next.view?.decision&&!view?.decision){
          panel='desk'
        }else if(request.action.type==='visit'&&next.person){
          const current=next.person
          show(open=>open?.id===current.id?current:open)
        }else if(request.action.type==='works')tell(next.view?.briefing??'分工已記入卷宗。')
        else if(request.action.type==='spend')tell(next.view?.briefing??'已記入本局。')
      }
      if(success)tell(success)
      if(panel){
        positions.current={}
        location.hash=url(panel)
      }
      return next
    }catch(e){
      warn(e instanceof Error?e.message:'未能完成操作，請稍後重試。')
    }finally{progress(undefined);working(false);lock.current=false}
  }
  useLayoutEffect(()=>{
    show(undefined)
    remind(undefined)
    setReceipt(undefined)
    window.scrollTo(0,positions.current[route]??0)
    if(page==='files'||!state.current.version||(inGame(page)&&!state.current.view))void run({type:'list'})
    const record=()=>{positions.current[route]=window.scrollY}
    window.addEventListener('scroll',record)
    return ()=>window.removeEventListener('scroll',record)
  },[route])
  useEffect(()=>{
    if(!notice)return
    const timeout=setTimeout(()=>tell(''),notice.length>30?5000:3100)
    return ()=>clearTimeout(timeout)
  },[notice])
  useEffect(()=>{
    if(!busy&&!dirty)return
    const warnClose=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warnClose)
    return ()=>window.removeEventListener('beforeunload',warnClose)
  },[busy,dirty])
  async function act(action:Action,success?:string){
    const result=await run({type:'act',action},undefined,success)
    return !!result
  }
  const session={data,busy,run}
  const play:Play={...session,receipt,view:view!,busy:busy||!!dirty,act,inspect,forward,readCentral}
  const save=()=>void run({type:'manual'},undefined,'已另存手動檔。')
  const warning=<div className="st-toast" role={alert||dirty?'alert':'status'}>
    {dirty||alert?<><span>{alert} {dirty&&'尚未保存，請先手動另存或匯出。'}</span>
      {dirty&&<><button onClick={save} disabled={busy}>另存</button>
        <button onClick={()=>void run({type:'export'})} disabled={busy}><Download/>匯出</button></>}
      {!dirty&&!!data.version&&<button onClick={()=>warn('')} aria-label="關閉提示"><X/></button>}</>:<>
      <Check/><span>{notice}</span><button onClick={()=>tell('')} aria-label="關閉提示"><X/></button></>}
  </div>
  return <Reading.Provider value={display}><ModalError.Provider value={modalError}><div className={'st'+(page==='start'?' st-front':'')+(active?' st-active':'')} onClickCapture={e=>{
    const link=(e.target as Element).closest?.('a')
    if(!link)return
    if((busy&&data.version)||dirty&&!link.hash.startsWith('#career')&&!confirm(lost)){e.preventDefault();return}
    if(link.hash===url('desk')){
      positions.current[link.hash]=0
      if(page==='desk')window.scrollTo(0,0)
    }
  }}>
    <header className="st-top"><div className="st-shell">
      <a className="st-brand" href="#career" title="封面">
        <img src={base+'seal.svg'} width="32" height="32" alt=""/>
        <span>{page==='start'?'生涯劇本':'仕途'}</span>
      </a>
      {active&&<Navigation page={page} view={view}/>}
      <div className="st-nav">
        {active?<><small aria-live="polite">{busy?'處理中…':dirty?'尚未保存':'已自動保存'}</small>
          <button title="手動存檔" aria-label="手動存檔" disabled={busy} onClick={save}><Save/><span>手動存檔</span></button></>:
          <>{view&&page==='new'&&<a href="#career/desk"><ChevronLeft/>返回本局</a>}
            <a href="#play" aria-label="鳳陽水渠案"><BookOpen/><span>鳳陽水渠案</span></a>
            <a href="#home" aria-label="歷史資料庫"><Archive/><span>歷史資料庫</span></a></>}
        {page!=='start'&&page!=='files'&&<a href="#career/files"><FolderOpen/>存檔簿</a>}
      </div>
    </div></header>
    {reading&&<div className="st-toast st-replay" role="status">
      <span>{reading.done===reading.total?'已重播，正在核對存檔':'重播本局操作'}　{reading.done}／{reading.total}</span>
      <progress value={reading.done} max={reading.total} aria-label="重播進度"/>
    </div>}
    {travel&&<div className="st-toast" role="status"><span>{travel}</span>
      <button type="button" disabled={pause.current} onClick={()=>{pause.current=true;report('本段完成後暫停')}}>本段結束後暫停</button>
    </div>}
    <div className="st-content" aria-busy={busy}>
      {busy&&<div className="st-progress" aria-hidden="true"/>}
      {(alert||notice||dirty)&&warning}
      {(changed||offline==='版本不同')&&<div className="st-shell st-update" role="status">
        <span>{changed?'網站與本頁版本不同。':'離線資料與本頁版本不同。'}{dirty?'請先另存或匯出本局。':'請連線後重新整理，讓兩者同步。'}</span>
        <button className="st-quiet" type="button" disabled={busy||dirty} onClick={()=>location.reload()}>重新整理</button>
      </div>}
      {data.viewUnavailable?<main className="st-wrap st-narrow">
        <section className="st-sheet">
          <h1>暫時無法顯示本局</h1>
          <p>{dirty?'最新進度尚未保存，請先另存或匯出。':'本局仍在。重新顯示只會讀取目前進度，不會再次執行操作。'}</p>
          <div className="st-actions">
            <button className="st-primary" type="button" disabled={busy} onClick={()=>void run({type:'current'})}>重新顯示本局</button>
            {!dirty&&<button className="st-quiet" type="button" disabled={busy} onClick={()=>void run({type:'export'})}>匯出本局</button>}
          </div>
        </section>
      </main>:alert&&!data.version&&!view&&!busy?<main className="st-wrap st-narrow">
        <div className="st-empty"><h1>生涯資料未載入</h1>
          <button type="button" className="st-primary" onClick={()=>void run({type:'list'})}>重試載入</button></div>
        <Recovery/>
      </main>:page==='start'?<Start {...session}/>:page==='new'?<Register key={year} year={year} {...session}/>:
        page==='files'?<Files {...session}/>:page==='samples'?<Samples {...session}/>:active?<main className="st-wrap">
          {page!=='desk'&&<div className="st-context">
            <a href="#career/desk"><ChevronLeft/>回辦公桌</a>
            <span>{view.date}　{view.me.name} · {view.me.grade}</span>
            {view.decision&&<a href="#career/desk" className="st-tag">待辦 · {view.decision.kind}</a>}
          </div>}
          <LocalNavigation page={page}/>
          {page==='team'?<Team key={route} {...play}/>:page==='family'?<Family key={route} {...play}/>:page==='journal'?<Journal {...play}/>:
            page==='ties'?route===promisesUrl||route.startsWith(promisesUrl+'/')?<Commitments {...play} key={route}/>:<Deals {...play}/>:page==='discipline'?<Discipline key={route} {...play}/>:page==='life'?<Life {...play}/>:<Desk key={route} {...play}/>}
          {route.startsWith('#career/desk/work/')&&<ProjectLink {...play}/>}
          <AllPages/>
          {page==='desk'&&remaining!==undefined&&!view.decision&&view.deadlines.length>0&&<Modal title="履約期限提醒" close={()=>remind(undefined)}>
            <div className="st-promise-alert">
              <p>{view.date} · 照目前安排繼續推進，可能錯過以下事項。</p>
              <ul>{view.deadlines.map(r=><li key={r.id}><strong>{r.title}</strong><br/>{r.reason}</li>)}</ul>
              <p>可以先處理，也可以接受失約風險。推進時不會代你簽辦或答應請託。</p>
              <div className="st-actions">
                <a className="st-primary" href={promisesUrl+'/urgent'} onClick={()=>remind(undefined)}>前往處理</a>
                <button className="st-quiet" disabled={busy} onClick={()=>{
                  warned.current=signature(view)
                  remind(undefined)
                  void forward(remaining,true)
                }}>仍然推進</button>
                <button className="st-text" onClick={()=>remind(undefined)}>留在本期</button>
              </div>
            </div>
          </Modal>}
          {person&&<Person {...play} person={person} close={()=>show(undefined)}/>}
        </main>:<main className="st-wrap"><div className="st-empty">
          {busy?<><LoaderCircle className="st-turn"/>正在讀取生涯…</>:<a href="#career/files">前往存檔簿</a>}
        </div></main>}
    </div>
    <div className="st-colophon"><div className="st-shell"><span>《仕途》　{edition}　{__COMMIT__.slice(0,8)}　{changed?'版本不同':offline}</span>
      <span>人物與案件均為虛構{!active&&'　·　進度儲存在本機'}</span>
      {active&&<div><a href="#career">回到封面</a><a href="#home">歷史資料庫</a><button disabled={busy} onClick={()=>void run({type:'export'})}>匯出本局</button></div>}
    </div></div>
  </div></ModalError.Provider></Reading.Provider>
}
