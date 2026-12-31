import {Banknote,BookOpenCheck,Files,NotebookPen,Users} from 'lucide-react'
import type {Fact} from '../../../packages/career/api.ts'
import {personalReason} from '../../../packages/career/orderScope.ts'
import {useDisplay} from './Worklist.tsx'
import {Facts,Options,type Play} from './ui.tsx'

function Evidence({facts,position=false}:{facts:Fact[];position?:boolean}){
  if(!facts.length)return null
  const label=position?'相關立場與承諾':'決策依據'
  return <section className={position?'st-positions':'st-basis'} aria-label={label}>
    <h3>{position?<Users/>:<BookOpenCheck/>}{label}</h3>
    <Facts facts={facts}/>
  </section>
}

// 辦公桌與卷宗共用一份已送達的決定。未分類欄位一律留在正文，只有明定的附件可以收合。
export function DecisionSheet({play,embedded=false}:{play:Play;embedded?:boolean}){
  const {view,act,busy,inspect}=play,d=view.decision!
  const {level}=useDisplay()
  const basis=d.facts.filter(f=>!f.section||f.section==='basis')
  const interests=d.facts.filter(f=>f.section==='position')
  const more=d.facts.filter(f=>f.section==='attachment')
  const quote=d.voice&&<blockquote className="st-voice">
    <small>{d.voice.channel}</small>{d.voice.line} <small className="st-voice-source">{d.voice.source}</small>
  </blockquote>
  return <div className={embedded?'st-decision':'st-decision st-spread'}>
    <div className="st-brief">
      {!embedded&&<h1 className={d.kind.startsWith('人事議事')?'st-appointment':undefined}>{d.title}</h1>}
      <p className="st-subject">{d.body}</p>
      {level!=='日常簡報'&&quote}
      <Evidence facts={basis}/>
      <Evidence facts={interests} position/>
      {d.dealIds?.map(id=><a key={id} className="st-text" href={'#career/ties/deal/'+id}>
        <NotebookPen/>查閱{view.deals.rows.find(r=>r.id===id)?.company}的請託</a>)}
      {view.careWarning&&!embedded&&<p className="st-alert">{view.careWarning}</p>}
      {!embedded&&(d.kind==='辦案'||d.kind==='紀律')&&<div className="st-review-link">
        {d.kind==='辦案'?<a className="st-text" href="#career/discipline/work"><NotebookPen/>查閱承辦卷宗</a>:
          <a className="st-text" href="#career/discipline/personal"><NotebookPen/>閱卷與申辯</a>}
      </div>}
      {!!d.people?.length&&<div className="st-brief-names" aria-label="查閱相關履歷">
        {d.people.map(p=><button className="st-text" type="button" key={p.id} disabled={busy} onClick={()=>inspect(p.id)}><NotebookPen/>{p.name}</button>)}
      </div>}
    </div>
    <section className="st-solutions" aria-label="處理方案">
      <Options key={JSON.stringify([view.t,d.kind,d.title,...d.options.map(o=>o.id)])}
        question={d.event?.question??'如何答覆這份來文？'} items={d.options} busy={busy} choose={id=>void act({type:'choose',id})}/>
    </section>
    <div className="st-supplement">
      <details className="st-papers" key={level+':'+d.options[0]?.id} open={level==='完整卷宗'}>
        <summary><Files/>隨文資料 · 為何須本人答覆</summary>
        {level==='日常簡報'&&quote}
        <p>{personalReason(d,view.orders)}</p>
        {d.event?.background&&<p>{d.event.background}</p>}
        <Facts facts={more}/>
      </details>
      {!embedded&&<div className="st-quick">
        <a className="st-text" href="#career/team"><Users/>查人事</a>
        <a className="st-text" href="#career/family"><Banknote/>查家計</a>
        <a className="st-text" href="#career/life"><NotebookPen/>查履歷</a>
      </div>}
    </div>
  </div>
}
