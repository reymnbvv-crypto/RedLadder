import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowRight,BookOpen,ClipboardCheck,Download,FileText,MapPin} from 'lucide-react'
import type {Biography} from '../../../packages/career/biography.ts'
import {date} from '../../../packages/career/time.ts'
import {Modal,Receipt,Timeline,type Play} from './ui.tsx'
import './later.css'

const labels={resume:'履歷概況',exit:'退離公職',vitality:'健康與醫療',legacy:'故舊往來',ventures:'下海經商',estate:'遺囑與家族',story:'人生傳記'} as const
type Tab=keyof typeof labels
type Folder=Exclude<Tab,'resume'|'story'>
type Choice=Play['view'][Folder]['options'][number]
function download(b:Biography){
  const refs=(item:{refs:number[]})=>'　〔原件 '+item.refs.join('、')+'〕'
  const body=['《仕途》　'+b.name+'傳',b.edition+'　編至 '+b.asOf,b.lead,b.scope,
    ...b.chapters.flatMap(c=>['','【'+c.title+'】',...c.lines.map(l=>l.when+'　'+l.kind+'　'+l.text+refs(l))]),
    '','【各方評語】',...b.views.map(v=>v.title+'　'+v.text+refs(v)),
    '','【原件摘錄】',...b.sources.map(s=>'〔'+s.ref+'〕'+s.register+'　'+s.when+'　'+s.original)]
  const anchor=document.createElement('a')
  const url=URL.createObjectURL(new Blob(['\ufeff',body.join('\r\n')],{type:'text/plain;charset=utf-8'}))
  anchor.href=url
  anchor.download='仕途-'+b.name.replace(/[\\/:*?"<>|]/gu,'')+'傳-'+b.edition+'.txt'
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),2500)
}
function LifeMap({b,show}:{b:Biography;show:(n:number)=>void}){
  const provinces=[...new Set(b.places.map(x=>x.province))]
  return <div className="st-life-map">
    <p className="st-muted">依任職地分組，中央機關另列。站號對應下方的任職次序，點選地名可看交接紀錄。</p>
    <div>{provinces.map(province=><section key={province}>
      <h3><MapPin/>{province}</h3>
      {b.places.filter(s=>s.province===province).map(s=>
        <button type="button" key={s.turn} onClick={()=>show(s.ref)}>
          <span>{s.turn}</span><span>{s.area}<small>{s.label}</small></span>
        </button>)}
    </section>)}</div>
  </div>
}
function Story({play}:{play:Play}){
  const b=play.data.biography
  const [page,read]=useState(0),[ref,show]=useState(0),[count,more]=useState(16)
  if(!b)return <section className="st-sheet st-story">
    <h2><BookOpen/>{play.view.me.name}傳</h2>
    <p>從本人經歷、送達文書和家庭紀錄整理八卷。可逐條對照原件，匯出時會一併附上三份評語和可查閱的摘錄。</p>
    <button className="st-primary" type="button" disabled={play.busy} onClick={()=>void play.run({type:'biography'})}>
      編纂人生傳記 <ArrowRight/></button>
  </section>
  const source=b.sources[ref-1],section=b.chapters[page]
  const links=(refs:number[])=><div className="st-actions">{refs.map(n=><button key={n} type="button" className="st-text"
    onClick={()=>show(n)}><FileText/>原件 {n}</button>)}</div>
  return <article className="st-sheet st-story">
    <header className="st-between"><h2><BookOpen/>{b.name}傳</h2>
      <button className="st-primary" type="button" onClick={()=>download(b)}><Download/>匯出傳記</button>
    </header>
    <p className="st-muted">{b.edition}　編至 {b.asOf}　·　{b.sources.length} 份原件</p>
    <p>{b.lead}</p><p className="st-muted">{b.scope}</p>
    <div className="st-filters" aria-label="傳記卷目">{[...b.chapters.map(s=>s.title),'三方評語'].map((title,i)=>
      <button type="button" key={title} aria-pressed={i===page} onClick={()=>{read(i);more(16)}}>{title}</button>)}</div>
    {section?<>
      {section.title==='任職地圖'&&<LifeMap b={b} show={show}/>}
      {!section.lines.length&&<p>本卷尚無正式紀錄。</p>}
      {section.lines.slice(0,count).map((line,i)=><section className="st-passage" key={i}>
        <small>{line.when}　·　{line.kind}</small><p>{line.text}</p>{links(line.refs)}
      </section>)}
      {count<section.lines.length&&<button type="button" className="st-quiet" onClick={()=>more(count+24)}>續讀 · 尚有 {section.lines.length-count} 筆</button>}
    </>:b.views.map(v=><section className="st-passage" key={v.title}>
      <h3>{v.title}</h3><p>{v.text}</p>{links(v.refs)}
    </section>)}
    {source&&<Modal title={'原件 '+ref} close={()=>show(0)}>
      <p className="st-muted">{source.register}　·　{source.when}</p>
      <p>{source.original}</p>
    </Modal>}
  </article>
}
function File({play,tab}:{play:Play;tab:Folder}){
  const {view,busy,act}=play
  const {summary,records,detail,options}=view[tab]
  const [choice,set]=useState<Choice>()
  const restricted=view.confined&&tab!=='estate'&&tab!=='vitality'
  const blocked=busy||restricted||!!view.decision||view.visits>=3||view.energy<2
  const after=view.ended&&tab==='estate'
  const optional=(o:Choice)=>o.action.type==='ventures'&&['守成','技改','擴張','競標','借款','公開接洽'].includes(o.action.mode)
  const regular=options.filter(optional),main=options.filter(o=>!optional(o))
  const controls=(items:Choice[])=>items.length>0&&<div className="st-actions">
    {items.map((o,i)=><button type="button" key={i} className="st-quiet"
      disabled={blocked} onClick={()=>set(o)}>{o.label}</button>)}
  </div>
  return <div className="st-grid">
    <section className="st-sheet st-later">
      <h2>{summary}</h2>
      {!view.ended&&!view.decision&&<a className="st-text" href="#career/desk">回辦公桌推進 <ArrowRight/></a>}
      <Receipt play={play} match={a=>a.type===tab}/>
      {after&&detail.map((text,i)=><p key={i}>{text}</p>)}
      {after&&<>
        <h3>身後家族續記</h3>
        <p>已推演至身後第 {view.after} 年。追記親屬去向、財產和經營變化，個人履歷留在去世當日。</p>
        <div className="st-filters">{[1,5,10,30].filter(n=>n>view.after).map(years=>
          <button type="button" key={years} disabled={busy} onClick={()=>void act({type:'after',years},'已更新家庭續記，可重新編纂傳記。')}>讀至身後 {years} 年</button>)}</div>
        <a href="#career/life/story" className="st-text">查看人生傳記 <ArrowRight/></a>
      </>}
      {view.decision&&<a className="st-text" href="#career/desk">先回覆「{view.decision.title}」 <ArrowRight/></a>}
      {restricted&&<p className="st-muted">人身受限，這裡只供查閱。可依送達文書處理案件，或查看准許的醫療與遺囑安排。</p>}
      {!view.ended&&!restricted&&options.length>0&&<>
        <h3>本人辦理</h3>
        <small>本期剩餘 {3-view.visits} 個時段，精力 {view.energy} 點。每項占 1 個時段，消耗 2 點精力。</small>
        {controls(main)}
        {regular.length>0&&<details className="st-papers" key={view.t}>
          <summary>另行安排經營事項（{regular.length}）</summary>
          <p>若無需另作安排，可直接回辦公桌推進。收入、支出與債務會在年報結算。</p>
          {controls(regular)}
        </details>}
      </>}
      {!after&&detail.map((text,i)=><p key={i}>{text}</p>)}
    </section>
    <section className="st-sheet"><h2><ClipboardCheck/>{labels[tab]}紀錄</h2>
      <Timeline lines={records.toReversed().map(x=>({date:date(x.at),text:x.text,kind:labels[tab]}))}/>
    </section>
    {choice&&<Modal title={choice.label} close={()=>set(undefined)}>
      <p>{choice.description}</p>
      <p className="st-muted">本期占 1 個時段，消耗 2 點精力，會保留決定前存檔。</p>
      <div className="st-actions"><button type="button" className="st-primary" disabled={blocked}
        onClick={async()=>{if(await act(choice.action,'已登記，請核對最新紀錄。'))set(undefined)}}>確認辦理</button>
        <button type="button" className="st-quiet" onClick={()=>set(undefined)}>暫不辦理</button></div>
    </Modal>}
  </div>
}
export function Later({play,children}:{play:Play;children:ReactNode}){
  const {view}=play
  const route=location.hash.split('/')[2]
  const tab=Object.keys(labels).find(x=>x===route) as Tab|undefined??
    (view.ended?'estate':view.start.route&&view.active?'exit':view.start.route==='辭職下海'&&!view.active?'ventures':'resume')
  const tabs=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{
    const bar=tabs.current!,current=bar.querySelector('a[aria-current=page]')!
    // 只調整分頁列的橫向位置，勿將傳記或存檔前的閱讀位置捲回頁首。
    function reveal(){
      const strip=bar.getBoundingClientRect(),item=current.getBoundingClientRect()
      if(item.left<strip.left||item.right>strip.right)
        bar.scrollLeft+=item.left-strip.left-(strip.width-item.width)/2
    }
    reveal()
    const observer=new ResizeObserver(reveal)
    observer.observe(bar)
    observer.observe(current)
    return ()=>observer.disconnect()
  },[tab])
  return <>
    <nav ref={tabs} aria-label="履歷與人生" className="st-life-tabs">{(Object.keys(labels) as Tab[]).map(key=>
      <a key={key} aria-current={key===tab?'page':undefined} href={'#career/life/'+key}>{labels[key]}</a>)}</nav>
    {tab==='resume'?children:tab==='story'?<Story play={play}/>:<File key={tab} play={play} tab={tab}/>}
  </>
}
