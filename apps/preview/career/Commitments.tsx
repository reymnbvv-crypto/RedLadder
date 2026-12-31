import {useState} from 'react'
import {ArrowRight,CalendarClock,ChevronRight,ClipboardList,History,UserRound} from 'lucide-react'
import {stages,sources,type Commitment} from '../../../packages/career/commitments.ts'
import {date} from '../../../packages/career/time.ts'
import {Modal,Receipt,Select,type Play} from './ui.tsx'
import {DealActions} from './DealLinks.tsx'
import {Plan} from './Schedule.tsx'
import './commitments.css'

export const promisesUrl='#career/ties/promises'
const states=['全部',...stages] as const,groups=['全部',...sources] as const
const match=(r:Commitment,person:number)=>r.people?.includes(person)
const priority=(play:Play,r:Commitment)=>play.view.deadlines.find(d=>d.id===r.id)
const important=(r:Commitment)=>r.status==='待答覆'||r.status==='待我辦理'
const when=(r:Commitment,t:number)=>r.due===undefined?'':(r.due===t?'本期最晚辦理':'最晚 '+date(r.due))
const event=(r:Commitment)=>r.status==='已結束'&&r.at!==undefined?date(r.at):''

function FulfillVisit({play}:{play:Play}){
  const {view,act,busy}=play
  const [confirm,ask]=useState(false)
  const ap=view.relations.appointment
  if(!ap||ap.kept)return null
  const label=ap.action==='推薦'?'推薦'+ap.name+'參加後備培訓':'公開支持'+ap.name
  return <>
    <button className="st-quiet" type="button" disabled={busy||!!ap.blocked} onClick={()=>ask(true)}>{label}</button>
    {confirm&&<Modal title={label} close={()=>ask(false)}>
      <p>占 1 個時段及 5 點精力。對方會收到你的具名意見，正式任用仍依考察和表決決定。</p>
      {ap.rivalName&&<p className="st-alert">在 {date(ap.due)} 期滿前改替{ap.rivalName}出面仍會失約。</p>}
      {view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
      <div className="st-actions">
        <button className="st-quiet" onClick={()=>ask(false)}>返回考慮</button>
        <button className="st-primary" disabled={busy||!!ap.blocked} onClick={async()=>{
          if(await act({type:'visit',id:ap.person,intent:ap.action}))ask(false)
        }}>確認出面</button>
      </div>
    </Modal>}
  </>
}

function Controls({play,r,compact=false}:{play:Play;r:Commitment;compact?:boolean}){
  const {view,busy,inspect,act}=play
  const [plan,show]=useState(false)
  const order=r.order?view.relations.orders.find(o=>o.key===r.order):undefined
  const deal=r.deal?view.deals.rows.find(d=>d.id===r.deal):undefined
  return <>
    <div className="st-actions st-promise-actions">
      {r.link&&<a className="st-text" href={r.link}>{r.cta} <ChevronRight/></a>}
      {r.id==='visit'&&<FulfillVisit play={play}/>}
      {r.plan&&<button type="button" className="st-quiet" disabled={busy} onClick={()=>show(true)}>
        <CalendarClock/>安排{r.plan}</button>}
      {order&&r.plan&&view.relations.orders.filter(o=>o.done<6).length>1&&<button className="st-text" disabled={busy}
        onClick={()=>void act({type:'priority',key:order.priority?'':order.key},order.priority?'已恢復依交卷期限安排。':'下個主持時段優先辦理「'+order.title+'」。')}>
        {order.priority?'改回依期限安排':'優先辦理這件'}</button>}
      {!compact&&r.people?.[0]!==undefined&&!deal&&r.people[0]!==view.me.id&&
        <button className="st-text" disabled={busy} onClick={()=>inspect(r.people![0])}><UserRound/>查閱當事人</button>}
    </div>
    {deal&&<DealActions play={play} row={deal}/>}
    {order&&!compact&&order.task==='主持工作'&&r.plan&&order.partner===undefined&&
      <details className="st-notes"><summary>邀請協辦 · {order.assistants.length} 位人選</summary>
        <p>從同地可合作的人選打開檔案，選「邀請協辦」。交卷時須分功，主持時段仍須排足。接洽另受時段和精力限制。</p>
        <div className="st-actions">{order.assistants.map(a=><button className="st-text" disabled={busy} key={a.id}
          onClick={()=>inspect(a.id)}>{a.name} <ChevronRight/></button>)}</div>
      </details>}
    {plan&&r.plan&&<Plan {...play} suggest={r.plan} close={()=>show(false)}/>}
  </>
}

function Entry({play,r,compact=false}:{play:Play;r:Commitment;compact?:boolean}){
  const {view}=play,urgent=priority(play,r),near=r.due!==undefined&&r.due<=view.t+1
  const deal=r.deal?view.deals.rows.find(d=>d.id===r.deal):undefined
  const first=r.order&&view.relations.orders.find(o=>o.key===r.order)?.priority
  return <article className={'st-promise'+(near||urgent?' is-due':'')} aria-label={r.title}>
    <header><span>{r.group} · {r.status}{first?' · 優先':''}</span><time>{when(r,view.t)||event(r)}</time></header>
    <h3>{r.title}</h3>
    {compact?deal&&<p>{deal.target}</p>:<p>{r.detail}</p>}
    {deal&&<p className="st-promise-money">{deal.offer} · {deal.recipient} · {deal.paid}
      {deal.open&&(!compact||r.due===undefined||date(r.due)!==deal.until)&&<> · 原約至 {deal.until}</>}</p>}
    {deal?.advance&&<p>{deal.advance}</p>}
    {deal?.refund&&!deal.advance&&<p>{deal.refund}</p>}
    {!!r.next&&<p className="st-promise-next">{r.next}</p>}
    {urgent&&<p className="st-alert">{urgent.reason}</p>}
    {deal?.warning&&<p className="st-alert">{deal.warning}</p>}
    <Controls play={play} r={r} compact={compact}/>
  </article>
}

// 日常只露出最需本人動手的一件。多筆原件的處理各自獨立。
export function PromiseDigest({play}:{play:Play}){
  const {view}=play
  const open=view.commitments.filter(r=>r.status!=='已結束'),own=open.filter(important)
  const refunds=view.deals.rows.filter(d=>d.status==='已結束'&&d.refund)
  const head=open.find(r=>priority(play,r))??own.find(r=>r.status==='待我辦理'&&r.deal)??own[0]??
    open.find(r=>r.deal&&view.deals.rows.some(d=>d.id===r.deal&&d.agreed))
  return <section className="st-promise-digest" aria-label="履約摘要">
    <a className="st-between" href={promisesUrl}>
      <strong><ClipboardList/>承諾與請託</strong>
      <span>{view.deadlines.length?'臨期 '+view.deadlines.length+' 件':own.length?'待辦 '+own.length+' 件':open.length?'未結 '+open.length+' 件':'查看紀錄'}<ChevronRight/></span>
    </a>
    {!view.decision&&head&&<Entry key={head.id} r={head} play={play} compact/>}
    {!view.decision&&!head&&open.length>0&&<p className="st-muted">{open[0].title} · {open[0].status}{open[0].due!==undefined?' · '+when(open[0],view.t):''}</p>}
    {!!refunds.length&&<a className="st-text" href={promisesUrl+'/refund'}>已結束的請託仍可退還利益 · {refunds.length} 筆</a>}
    <Receipt play={play} match={a=>a.type==='deal'||a.type==='visit'}/>
  </section>
}

export function RelatedPromises({play,person,close}:{play:Play;person:number;close:()=>void}){
  const rows=play.view.commitments.filter(r=>!r.deal&&r.status!=='已結束'&&match(r,person))
  if(!rows.length)return null
  return <section className="st-related"><h3>與此人有關的承諾</h3>
    {rows.map(r=><div className="st-note" key={r.id}>
      <b>{r.title} · {r.status}</b>{r.due!==undefined&&<small>{when(r,play.view.t)}</small>}
      <p>{r.next||r.detail}</p>
      <a href={r.link??promisesUrl+'/person/'+person} onClick={close} className="st-text">{r.cta??'查閱與安排履約'} <ChevronRight/></a>
    </div>)}
  </section>
}

export function Commitments(play:Play){
  const {view}=play
  const [stage,setStage]=useState<typeof states[number]>('全部')
  const [group,setGroup]=useState<typeof groups[number]>('全部')
  const [count,more]=useState(12)
  const [, , ,mode,person]=location.hash.split('/')
  const all=view.commitments
  const subset=mode==='person'?all.filter(r=>match(r,Number(person))):mode==='urgent'?all.filter(r=>priority(play,r)):
    mode==='refund'?all.filter(r=>view.deals.rows.some(d=>d.id===r.deal&&d.refund)):all
  const grouped=subset.filter(r=>group==='全部'||r.group===group)
  const current=grouped.filter(r=>stage==='全部'||stage===r.status)
  const open=current.filter(r=>r.status!=='已結束')
  const past=current.filter(r=>r.status==='已結束')
  const list=(rows:Commitment[])=>rows.slice(0,count).map(r=><Entry key={r.id} r={r} play={play}/>)
  const next=(n:number)=>n>count&&<button className="st-quiet" onClick={()=>more(count+12)}>再看 {Math.min(12,n-count)} 筆</button>
  return <div className="st-promises">
    <div className="st-heading"><h1>承諾與請託</h1><p>本期可用 {3-view.visits} 個時段 · 精力 {view.energy}</p></div>
    {subset!==all&&<div className="st-between st-note">
      <b>{mode==='person'?'與此人有關':mode==='refund'?'仍可退還':'本期履約提醒'}</b>
      <a className="st-text" href={promisesUrl}>顯示全部承諾 <ArrowRight/></a></div>}
    <div className="st-promise-tools">
      <nav aria-label="依辦理狀態篩選" className="st-filters">{states.map(s=>
        <button type="button" key={s} aria-pressed={s===stage} onClick={()=>{setStage(s);more(12)}}>
          {s} <b>{s==='全部'?grouped.length:grouped.filter(r=>r.status===s).length}</b>
        </button>)}</nav>
      <Select label="事項來源" value={group} options={groups} onChange={s=>{setGroup(s);setStage('全部');more(12)}}/>
    </div>
    <Receipt play={play} match={a=>a.type==='deal'||a.type==='visit'}/>
    {!current.length&&<p className="st-note">{subset!==all&&!subset.length?'目前沒有符合的項目。可回到全部承諾查看最新進展。':all.length?'這一類目前沒有紀錄。':'尚無承諾。接下工作、答應請託或約定交換支持後，這裡會列出下一步。'}</p>}
    {!!open.length&&<div className="st-promise-list">{list(open)}</div>}{next(open.length)}
    {!!past.length&&(stage==='已結束'||mode==='refund'||!open.length?<div className="st-promise-list">{list(past)}{next(past.length)}</div>:
      <details className="st-promise-history"><summary><History/> 已結束 · {past.length} 筆</summary>
        <div className="st-promise-list">{list(past)}{next(past.length)}</div></details>)}
    <footer>只列出你經手或已知的事項。未來人事、調職及突發事件可能改變預計期限。完整經過保留在原案與紀事簿。</footer>
  </div>
}
