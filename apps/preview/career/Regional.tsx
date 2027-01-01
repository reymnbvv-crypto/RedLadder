import {useState} from 'react'
import {ArrowRight,ChevronRight,MapPinned} from 'lucide-react'
import {Facts,Modal,Select,type Play} from './ui.tsx'
import {RelatedDeals} from './DealLinks.tsx'
import {balance} from '../../../packages/career/api.ts'
import './regional.css'

type Card=Play['view']['region']['cards'][number]
export function LocalConditions({view,expanded=false}:Pick<Play,'view'>&{expanded?:boolean}){
  const {profile,crises}=view.province
  return <>
    {!view.coordination.central&&!!profile.length&&<details open={expanded} className="st-area-record">
      <summary>地區特性</summary>
      <Facts facts={profile}/>
    </details>}
    {!!crises.length&&<details className="st-area-record">
      <summary>危機紀錄</summary>
      <Facts facts={crises}/>
    </details>}
  </>
}
function File({card,play}:{card:Card;play:Play}){
  const {act,busy,view}=play
  const [field,filter]=useState('全部')
  const choices=card.people.filter(p=>field==='全部'||p.detail.includes(field))
  const [id,setId]=useState(choices[0]?.id)
  const candidate=choices.find(p=>p.id===id)??choices[0]
  const [reply,setReply]=useState('')
  async function handle(command:Card['commands'][number]){
    const selected=command.mode==='assign'?{person:candidate.id}:{}
    if(await act({type:'works',id:card.id,mode:command.mode,...selected}))setReply(command.label+'已記入卷宗。用去 1 個時段，'+balance('精力',view.energy,view.energy-command.cost)+'。')
  }
  const button=(c:Card['commands'][number])=><button key={c.mode} className="st-quiet" type="button"
    disabled={busy||!!view.decision||!!c.disabled||c.mode==='assign'&&!candidate} onClick={()=>void handle(c)}>
    {c.label} <small>{view.energy>=c.cost?balance('精力',view.energy,view.energy-c.cost):'需精力 '+c.cost+' 點'}</small></button>
  const assign=card.commands.find(c=>c.mode==='assign')
  return <article className="st-local-file">
    <span>{card.place} · {card.field} · {card.status}</span>
    <h3>{card.title}</h3>
    <p>{card.issue}</p>
    <div className="st-term-meter"><progress aria-label="專案進度" value={card.progress} max={100}/>{card.progress}%</div>
    <Facts facts={card.facts}/>
    <RelatedDeals play={play} work={card.id}/>
    {!!card.site.length&&<section className="st-site">
      <h3>標段與安全紀錄</h3>
      <Facts facts={card.site}/>
    </section>}
    {!view.coordination.central&&card.commands.length>0&&<>
      <h3>本期處置</h3>
      <p className="st-muted">每次占 1 個時段，還有 {3-view.visits} 個時段。親自督辦每季另用 1 個時段和 4 點精力，委派後只報異常。</p>
      <div className="st-work-actions">{card.commands.filter(c=>c!==assign).map(button)}</div>
      {assign&&<>
        <div className="st-filters">{['全部','專業對口','曾有合作'].map(f=>
          <button type="button" key={f} aria-pressed={field===f} onClick={()=>filter(f)}>{f}</button>)}</div>
        {candidate?<><Select label="委派人選" value={candidate.id} options={choices.map(c=>c.id)}
          format={i=>{const p=choices.find(c=>c.id===i)!;return p.name+' · '+p.detail}} onChange={setId}/>
          <p>{candidate.name} · {candidate.detail}</p>{button(assign)}</>:<p>本組無符合分工及迴避規定的在任人選。</p>}
      </>}
      {[...new Set(card.commands.map(c=>c.disabled).filter(Boolean))].map(m=><p key={m} className="st-alert">{m}</p>)}
    </>}
    <div role="status">{reply&&<p className="st-note">{reply} {view.briefing}</p>}</div>
    <h3>原議與歷次交接</h3><Facts facts={card.history}/>
  </article>
}
export function ProjectLink(play:Play){
  const id=location.hash.split('/')[3]
  const card=play.view.region.cards.find(v=>String(v.id)===id)
  return <Modal title="地方專案 · 交接簿" close={()=>{location.hash='#career/desk'}}>
    {card?<File key={card.id} card={card} play={play}/>:<p>這份工程卷宗目前未向你開放，請從往來簿查看已知案情。</p>}
  </Modal>
}
export function WorkNotice(play:Play){
  const [selected,select]=useState<number>()
  const rows=play.view.region.cards
  const active=rows.find(v=>v.id===selected)??rows.find(v=>v.status==='異常待處理')
  if(!active)return null
  return <>
    <button type="button" className="st-work-alert" disabled={play.busy} onClick={()=>select(active.id)}>
      <span><small>異常來文 · 進度 {active.progress}%</small><strong>{active.title}</strong></span>
      <span>{play.view.coordination.central?'查閱舊卷':'查看分工'}<ChevronRight/></span>
    </button>
    {selected!==undefined&&<Modal title="地方專案 · 交接簿" close={()=>select(undefined)}>
      <File key={active.id} card={active} play={play}/>
    </Modal>}
  </>
}
export function Regional(props:Play){
  const {view,busy}=props,{region:r}=view
  const {central}=view.coordination
  const [open,setOpen]=useState(false)
  const [active,select]=useState<number>()
  if(central&&!r.cards.length)return view.province.crises.length?<section><LocalConditions view={view}/></section>:null
  const selected=r.cards.find(v=>v.id===active)
  const first=r.cards.find(v=>v.status==='異常待處理')??r.cards[0]
  const show=(card?:Card)=>{select(card?.id);setOpen(true)}
  const render=(card:Card)=><button key={card.id} type="button" className="st-work-line" onClick={()=>show(card)}>
    <span><b>{card.title}</b><small>{card.place} · {card.status} · {card.progress}%</small></span><ChevronRight/>
  </button>
  return <section>
    <div className="st-between"><h2><MapPinned/>{central?'地方舊卷':'地方專案'}</h2>
      <button type="button" disabled={busy} className="st-policy-open" onClick={()=>show()}>交接簿<ChevronRight/></button></div>
    <p className="st-muted">{central?'保留經手紀錄，地方分工由現任接辦。':r.role}</p>
    {r.total&&first?<button type="button" className="st-work-line" onClick={()=>show(first)}>
      <span><b>{first.title}</b><small>{first.status} · {first.progress}%　共 {r.total} 件在辦</small></span><ArrowRight/>
    </button>:<small>本期尚無在辦專案。</small>}
    <LocalConditions view={view}/>
    {open&&<Modal title="地方專案 · 交接簿" close={()=>setOpen(false)}>
      {selected?<><button className="st-text" type="button" onClick={()=>select(undefined)}>返回清冊</button>
        <File key={selected.id} card={selected} play={props}/></>:<>
        {!central&&<>
          <h3>{view.me.place}</h3>
          <dl className="st-civic">{view.governance.map(f=><div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
          <p className="st-muted">地方指標介於 0 至 100 點，地方財力用於公務，地方債務越高，償付負擔越重。經手新案共 {r.major} 件重大卷宗、{r.daily} 件日常案。交接及自治專案另計。</p>
        </>}
        <LocalConditions view={view} expanded/>
        <h3>在辦與原任地 · {r.total}</h3>
        {r.cards.slice(0,r.total).map(render)}
        <details className="st-term-file"><summary>已驗收與任後回查 · {r.cards.length-r.total}</summary>
          {r.cards.slice(r.total).map(render)}</details>
      </>}
    </Modal>}
  </section>
}
