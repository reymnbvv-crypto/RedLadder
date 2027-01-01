import {useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,BookOpen,CalendarDays,Download,FolderOpen,Landmark,RotateCcw,ScrollText} from 'lucide-react'
import {edition} from '../../../packages/career/api.ts'
import {newSummit,readSummitThrough,summitReadId,summitStep,summitView,type Summit as State,type SummitSetup} from '../../../packages/career/summit.ts'
import {base,Modal,Options,Timeline} from './ui.tsx'
import './paper.css'
import './game.css'
import './summit.css'

const years=[2007,2012,2017,2022] as const
type Setup=Required<SummitSetup>
type Journal={kind:'summit';version:string;setup:Setup;actions:string[]}
type Run={journal:Journal;current:State}
type Slot={run?:Run;raw?:string;problem?:string;dirty?:'saving'|'changed'|'failed';original?:string}
const key='shitu.summit.isolated'
const initial:Setup={year:2007,seed:2007,historical:false}
const malformed='無法重播這份推演紀錄，請檢查檔案內容及版本。'
const consequential=/^(準備交出|本屆暫不|本屆全面|本職交班|不參選|不參與總理|承諾|推動刪除|集中爭取提議|保留原條文|暫緩這項|提名|簽署主席令|記錄程序尚缺)/

// 只保存設定與已作的選擇。讀檔、重播都從頭逐步核對，不接受外部名冊、職位或指定的選任結果。
function replay(j:Journal,count=j.actions.length){
  let s=newSummit(j.setup)
  for(let n=0;n<count;n++)s=summitStep(s,j.actions[n])
  return s
}
function restore(raw:string):Run{
  let data:Journal
  try{data=JSON.parse(raw)}catch{throw Error(malformed)}
  if(data?.kind!=='summit')throw Error('請選擇高層推演檔。一般生涯存檔不能在此讀取。')
  if(data.version!==edition)throw Error('推演檔版本 '+String(data.version)+'，本版 '+edition+'。只能重播同版紀錄。')
  const {setup,actions}=data
  if(!years.includes(setup?.year)||!Number.isInteger(setup.seed)||typeof setup.historical!=='boolean'||
    !Array.isArray(actions)||!actions.every(id=>typeof id==='string'))throw Error(malformed)
  const {year,seed,historical}=setup
  const journal:Journal={kind:'summit',version:edition,setup:{year,seed,historical},actions}
  try{return {journal,current:replay(journal)}}catch{throw Error(malformed)}
}
function readSlot():Slot{
  let raw:string|undefined
  try{
    raw=localStorage.getItem(key)??undefined
    if(raw===undefined)return {}
    return {raw,run:restore(raw)}
  }catch(e){
    return {raw,problem:raw===undefined?'本機儲存未開放，請自行匯出推演檔。':e instanceof Error?e.message:malformed}
  }
}
function download(raw:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
  a.download='仕途-高層推演.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2500)
}
function SetupForm({setup,begin}:{setup:Setup;begin:(s:Setup)=>void}){
  const [year,pick]=useState(setup.year),[seed,write]=useState(String(setup.seed))
  const [historical,change]=useState(setup.historical)
  return <form className="st-sheet st-dispatch st-summit-setup" onSubmit={e=>{
    e.preventDefault()
    begin({year,seed:Number(seed),historical:year===2022||historical})
  }}>
    <h1>選擇換屆起點</h1>
    <p>從一名在任幹部的角度，經歷人選醞釀、考察、徵詢與選任。各職務分別交接，任內的決定會影響下一屆。</p>
    <div className="st-eras" role="group" aria-label="黨代會年份">{years.map(y=>
      <button key={y} type="button" aria-pressed={year===y} onClick={()=>pick(y)}><span><b>{y}</b>年</span></button>)}</div>
    <h2>2018 年修憲</h2>
    {year===2022?<p className="st-note">本局從修憲後開始，沿用 2018 年已公布的任期條款。</p>:<>
      <div className="st-filters" role="group" aria-label="修憲推演方式">
        <button type="button" aria-pressed={!historical} onClick={()=>change(false)}>允許分歧</button>
        <button type="button" aria-pressed={historical} onClick={()=>change(true)}>沿用史實</button>
      </div>
      <p className="st-muted">{historical?'沿用史實生效日。選任結果仍由本局推演。':
        '只推演國家主席、副主席的連續任職條款。主政時可選擇如何爭取支持。提議、表決與公布生效分開辦理，其他職務的規則不變。'}</p>
    </>}
    <div className="st-summit-begin">
      <label className="st-input"><span>推演種子（0 至 999999）</span>
        <input type="number" inputMode="numeric" min={0} max={999999} required value={seed} onChange={e=>write(e.target.value)}/></label>
      <button className="st-primary" type="submit">開始隔離推演 <ArrowRight/></button>
    </div>
  </form>
}

export function Summit(){
  const [slot,update]=useState(readSlot),{run,raw,dirty}=slot
  const saving=dirty==='saving'
  const [setup,configure]=useState(false),[playback,showReplay]=useState<{step:number;state:State}>()
  const [replacement,ask]=useState<Run>(),[alert,warn]=useState('')
  const input=useRef<HTMLInputElement>(null),heading=useRef<HTMLHeadingElement>(null)
  const j=run?.journal,show=setup?undefined:run
  const view=useMemo(()=>show?summitView(playback?.state??show.current):undefined,[show,playback])
  const replaying=!!playback,cursor=playback?.step??0
  function seek(step:number|null){
    if(!j||step===null){showReplay(undefined);return}
    if(step<0||step>j.actions.length)return
    const state=playback&&step===cursor+1?summitStep(playback.state,j.actions[cursor]):replay(j,step)
    showReplay({step,state})
  }
  useEffect(()=>{
    if(!heading.current){window.scrollTo(0,0);return}
    heading.current.focus({preventScroll:true})
    if(heading.current.getBoundingClientRect().top<0)window.scrollTo(0,0)
  },[view])
  useEffect(()=>{
    if(!dirty)return
    const warnClose=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warnClose)
    return ()=>window.removeEventListener('beforeunload',warnClose)
  },[dirty])
  function present(next:Slot){
    update(next)
    warn('');ask(undefined);seek(null);configure(false)
  }
  async function save(next:Run){
    if(saving)return
    const file={run:next,raw:JSON.stringify(next.journal)}
    // 衝突或儲存失敗後，匯出的是本頁紀錄，下一次寫入仍要比對最後一次讀入或寫成的原檔。
    const original=dirty?slot.original:raw
    function write(){
      if((localStorage.getItem(key)??undefined)!==original)return false
      localStorage.setItem(key,file.raw)
      return true
    }
    // 等候其他分頁釋放寫入鎖時，保留原來文與步數。結果一旦可見，存檔狀態也已確定。
    if(run&&!setup&&!replacement&&!replaying)update({...slot,raw:file.raw,original,dirty:'saving'})
    else present({...file,original,dirty:'saving'})
    try{
      const ok=navigator.locks?await navigator.locks.request(key,write):write()
      present(ok?file:{...file,original,dirty:'changed'})
    }catch{present({...file,original,dirty:'failed'})}
  }
  function reread(){
    if(saving||!confirm('重讀會放棄本頁尚未保存的進度。若要保留，請先匯出推演檔。仍要重讀嗎？'))return
    const current=readSlot()
    if(!current.run){warn(current.problem??'找不到可讀取的本機推演，請先匯出本頁進度。');return}
    present(current)
  }
  function replace(next:Run){
    if(raw!==undefined)ask(next)
    else void save(next)
  }
  function begin(setup:Setup){
    const journal:Journal={kind:'summit',version:edition,setup,actions:[]}
    try{replace({journal,current:newSummit(setup)})}catch{warn('請檢查年份與推演種子。')}
  }
  function choose(id?:string){
    if(!run||!j||saving||replaying||view?.ended)return
    try{
      const {current,actions}=id===undefined?readSummitThrough(run.current):{current:summitStep(run.current,id),actions:[id]}
      if(actions.length)void save({journal:{...j,actions:[...j.actions,...actions]},current})
    }
    catch{warn('本項決定未能登記，原進度仍在。請重新核對本期選項。')}
  }
  async function load(file:File){
    try{replace(restore(await file.text()))}catch(e){warn(e instanceof Error?e.message:malformed)}
  }
  const next=j&&view&&replaying?view.options.find(o=>o.id===j.actions[cursor]):undefined
  const readable=show&&!replaying&&summitReadId(show.current)
  return <div className="st st-summit">
    <header className="st-top" onClickCapture={e=>{
      if(dirty&&(e.target as Element).closest('a')&&(saving||!confirm('本頁推演尚未保存。請先匯出推演檔，仍要離開嗎？')))e.preventDefault()
    }}><div className="st-shell">
      <a className="st-brand" href="#career"><img src={base+'seal.svg'} width="32" height="32" alt=""/><span>仕途</span></a>
      <a href="#career"><ArrowLeft/>返回封面</a>
    </div></header>
    <main className="st-wrap" aria-label="高層隔離推演">
      <div className="st-clockhead"><div><span><Landmark/>隔離推演</span><strong>中央換屆與施政</strong></div>
        <p>人物與選任結果均為虛構。<br/>獨立存檔，無法轉入一般生涯。</p>
      </div>
      {(alert||slot.problem||dirty&&!saving)&&<p className="st-note" role="alert">{alert||slot.problem||
        (dirty==='changed'?'另一個分頁已變更本機推演，未覆蓋原檔。可匯出本頁進度後重讀本機推演。':
          '本期尚未寫入本機，離開前請匯出推演檔。')}</p>}
      <div className="st-grid">
        {view&&j?<article className="st-sheet st-dispatch st-memo">
          <div className="st-dochead"><span><CalendarDays/>{view.date}</span><small>{view.ended?'結卷':replaying?'重播':'本局來文'}</small></div>
          <h1 ref={heading} tabIndex={-1}>{view.title}</h1>
          <div className="st-summit-posts" role="group" aria-label="現職與身分">
            {view.positions.length?view.positions.map((text,i)=><span key={i}>{text}</span>):<span>本局職務均已交接</span>}
          </div>
          {view.detail.map((text,i)=><p key={i}>{text}</p>)}
          {replaying?<section className="st-summit-replay" aria-label="逐步重播">
            <h2><RotateCcw/>重播 {cursor} / {j.actions.length}</h2>
            <p>{next?'當時選擇「'+next.title+'」。'+next.detail:'已重播至原進度。'} 重播期間不改動推演檔。</p>
            <div className="st-actions">
              <button className="st-quiet" disabled={cursor===0} onClick={()=>seek(cursor-1)}>上一步</button>
              <button className="st-primary" disabled={cursor>=j.actions.length} onClick={()=>seek(cursor+1)}>下一步</button>
              <button className="st-quiet" onClick={()=>seek(null)}>返回原進度</button>
            </div>
          </section>:view.ended?<button className="st-primary" disabled={saving} onClick={()=>seek(0)}>重播本局</button>:
            <>
              <Options key={j.actions.length} busy={saving} choose={choose} question={readable?'逐步查閱':'本期決定'} items={view.options.map(o=>({
                ...o,confirm:consequential.test(o.title)?
                  '決定送出後會記入推演紀錄，無法在重播時改寫。':undefined
              }))}/>
              {readable&&<p className="st-actions">
                <button className="st-quiet" disabled={saving} onClick={()=>choose()}>讀到下一件須本人處理的事項</button>
              </p>}
            </>}
        </article>:<SetupForm setup={j?.setup??initial} begin={begin}/>}
        <div className="st-summit-files" role="complementary" aria-label="推演檔與紀事">
          <section className="st-sheet">
            <h2><FolderOpen/>推演檔</h2>
            <p className="st-muted">本機獨立儲存一局。每次決定後自動保存，可在同一版本逐步重播。</p>
            <p className="st-summit-edition" role="status">{edition}{j&&' · '+j.setup.year+' 年起 · 種子 '+j.setup.seed+
              ' · '+(j.setup.historical?'沿用史實':'允許分歧')+' · 已記 '+j.actions.length+' 步'+(saving?' · 儲存中':dirty?' · 未保存':' · 已保存')}</p>
            <div className="st-actions">
              {run&&setup&&<button className="st-primary" onClick={()=>configure(false)}>繼續原推演</button>}
              {show&&!replaying&&<button className="st-quiet" disabled={saving} onClick={()=>configure(true)}>另開推演</button>}
              {show&&!replaying&&!!j?.actions.length&&!view?.ended&&<button className="st-quiet" disabled={saving} onClick={()=>seek(0)}>逐步重播</button>}
              {raw!==undefined&&<button className="st-quiet" onClick={()=>download(raw)}><Download/>匯出推演檔</button>}
              {dirty&&!saving&&<button className="st-quiet" onClick={reread}>重讀本機推演</button>}
              {!replaying&&<button className="st-quiet" disabled={saving} onClick={()=>input.current?.click()}>讀入推演檔</button>}
              <input type="file" hidden accept=".json" aria-label="選取推演檔" ref={input} onChange={e=>{
                const file=e.target.files?.[0]
                e.target.value=''
                if(file)void load(file)
              }}/>
            </div>
          </section>
          {view?<section className="st-sheet">
            <h2><ScrollText/>本局紀事</h2>
            <Timeline key={replaying?'replay':'current'} lines={view.history.toReversed().map(x=>({...x,kind:'推演'}))} take={6}/>
          </section>:<section className="st-sheet">
            <h2><BookOpen/>推演範圍</h2>
            <p>中央委員身分與公職分列。當選總書記後，國家主席、總理及兩項軍委主席職務仍各有程序。</p>
            <p>爭取支持、分配資源、處置危機，也可提早培養接班人。2027 年起的換屆日程依假設推演。</p>
          </section>}
        </div>
      </div>
    </main>
    {replacement&&<Modal title="取代本機推演" close={()=>ask(undefined)}>
      <p>將以 {replacement.journal.setup.year} 年開始的推演取代現有紀錄。原推演未匯出的進度會被覆蓋，一般生涯存檔不受影響。</p>
      <div className="st-actions">
        {raw!==undefined&&<button className="st-quiet" onClick={()=>download(raw)}>匯出原推演</button>}
        <button className="st-quiet" onClick={()=>ask(undefined)}>取消</button>
        <button className="st-primary" onClick={()=>void save(replacement)}>確認取代</button>
      </div>
    </Modal>}
  </div>
}
