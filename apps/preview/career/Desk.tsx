import {useRef,useState} from 'react'
import {ArrowRight,CalendarClock,ChevronDown,ChevronRight,ChevronsRight,ClipboardPenLine,House,MapPin,NotebookPen,SlidersHorizontal,Users} from 'lucide-react'
import {Regional,WorkNotice} from './Regional.tsx'
import {Council} from './Council.tsx'
import {Policy} from './Policy.tsx'
import {domains,meetingModes,type Domain,type View} from '../../../packages/career/api.ts'
import {previewSchedule} from '../../../packages/career/timetable.ts'
import {orderScope} from '../../../packages/career/orderScope.ts'
import {detailsCount,ReadingLevel,useDisplay,Worklist} from './Worklist.tsx'
import {month,year} from '../../../packages/career/time.ts'
import {amount,Contact,Facts,Modal,numbers,Receipt,Select,showIntent,Timeline,type Play} from './ui.tsx'

import {DecisionSheet} from './Decision.tsx'
import {centralReadId} from './centralRead.ts'
import {commitmentAction,PromiseDigest} from './Commitments.tsx'
import {Plan,scheduleOf} from './Schedule.tsx'
function Orders({view,act,busy,close}:Play&{close:()=>void}){
  const [area,select]=useState<Domain|'全部'>('全部')
  const recent=view.log.filter(r=>r.kind==='委託'?(area==='全部'||r.text.startsWith(area)):
    area==='全部'?r.kind.endsWith('委託'):r.kind===area+'委託')
  return <Modal title="日常委託" close={close}>
    <p className="st-muted">逐案親議會收到更多例行來文，重點親議只請你決定要事。下列說明列出委託日常的範圍。調整立即存檔，保留已送達的通知。</p>
    <p className="st-note">已有的職權才可委託。沒有人能代你認罪、放棄救濟、批准重大處分或作出重大醫療決定。</p>
    <div className="st-orders">{domains.map(area=>{
      const stopped=(!view.active||view.centralOnly===true)&&['人事','施政','辦案'].includes(area)
      return <div key={area}>
        <Select label={area+'委託'} value={view.orders[area]} options={meetingModes} disabled={busy||stopped}
          onChange={mode=>void act({type:'order',area,mode})}/>
        <small>{stopped?'原職已交接或暫停履職，原委託不授予職權。':orderScope[area]}</small>
      </div>
    })}</div>
    <h3>交代與回執</h3>
    <div className="st-filters">{(['全部',...domains] as const).map(v=>
      <button type="button" key={v} aria-pressed={area===v} onClick={()=>select(v)}>{v}</button>)}</div>
    <Timeline key={area} lines={recent} take={5} empty="本局尚無這類委託紀錄。"/>
  </Modal>
}
function Clock({view,forward,busy}:Play){
  const next=view.t+1
  const [y,setYear]=useState(year(next))
  const [m,setMonth]=useState(month(next))
  const [h,setHalf]=useState(next%2)
  const [custom,expand]=useState(false)
  const ticks=(y-1979)*24+(m-1)*2+h-view.t
  const advance=(n:number)=>forward(n)
  return <div className="st-clock">
    <button className="st-primary" disabled={busy} aria-describedby="clock-hint" onClick={()=>advance(view.active?240:72)}>推進至下一件事 <ChevronsRight/></button>
    <div className="st-fast">
      {[[1,'半個月'],[2,'一個月'],[24,'一年']].map(([n,name])=><button className="st-quiet" key={n}
        aria-label={'推進'+name} disabled={busy} onClick={()=>advance(Number(n))}>{name}</button>)}
      <button className="st-custom" aria-expanded={custom} type="button" onClick={()=>expand(!custom)}><ChevronDown/>指定年月</button>
      {custom&&<>
        <div className="st-jump">
          <Select label="年份" value={y} options={numbers(year(next),year(view.t+1200))} onChange={setYear}/>
          <Select label="月份" value={m} options={numbers(1,12)} onChange={setMonth}/>
          <Select label="半月" value={h} options={[0,1]} onChange={setHalf} format={n=>n?'下半月':'上半月'}/>
          <button className="st-quiet" disabled={busy||ticks<1||ticks>1200} onClick={()=>advance(ticks)}>前往</button>
        </div>
        {(ticks<1||ticks>1200)&&<span className="st-alert">請選擇未來五十年內的日期。</span>}
      </>}
    </div>
    <small id="clock-hint">{view.active?'日常事務自動辦理，遇任免和重要決定會停下。':'「下一件事」每次最多推進三年，遇待辦或身分變化會先停下。'}跨年推演每年存檔，可中途暫停。</small>
  </div>
}

function Lifetime({busy,forward}:Play){
  return <div className="st-life-advance">
    <div className="st-actions">
      <button type="button" disabled={busy} className="st-quiet" onClick={()=>forward(240)}>推進十年</button>
      <button type="button" disabled={busy} className="st-quiet" onClick={()=>forward('餘生')}>推演餘生</button>
    </div>
    <small>長程推演需要較多時間，遇到本人決定或身分變化就停下來。</small>
  </div>
}

export function Scores({view}:{view:View}){
  return <div className="st-scores">
    {([['實績',view.merit],['能力',view.skill],['評價',view.trust],['精力',view.energy]] as const).map(([text,value])=>
      <div key={text}><span>{text}<b>{value}</b></span>
        <div className={'st-track'+(value<30?' st-low':'')}><i style={{width:value+'%'}}/></div>
      </div>)}
  </div>
}

function WorkAdvice({play,arrange}:{play:Play;arrange:()=>void}){
  const {view:{advice},busy,inspect,act}=play
  if(!advice)return null
  const {visit,proposal,host}=advice
  return <div role="complementary" className="st-work-advice" aria-label="本任備忘">
    <div className="st-between"><strong><NotebookPen/>本任備忘</strong>
      <button type="button" className="st-text" disabled={busy}
        onClick={()=>void act({type:'dismissAdvice'},'本任不再顯示工作備忘。')}>本任略過</button>
    </div>
    {visit&&<div>剛到任，可以向上級請益，了解分工。
      <button type="button" className="st-text" disabled={busy} onClick={()=>inspect(visit.id)}>拜訪{visit.name}<ChevronRight/></button>
    </div>}
    {proposal&&<div>{proposal}<a className="st-text" href="#career/desk/policy">擬定任期目標<ChevronRight/></a></div>}
    {host&&<div>{host}<button type="button" className="st-text" disabled={busy} onClick={arrange}>安排主持時段<ChevronRight/></button></div>}
  </div>
}

export function Desk(props:Play){
  const {view,inspect,busy}=props
  const {me,family,decision:d,ended}=view
  const readable=centralReadId(view)
  const memo=useRef<HTMLElement>(null)
  function locate(){
    const target=memo.current?.querySelector<HTMLElement>(d?'.st-choices button:enabled,.st-compare-toggle[aria-expanded="true"]':'.st-clock button:enabled')
    if(!target)return
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'center'})
  }
  const [edit,show]=useState<boolean|'主持工作'>(false)
  const [orders,arrange]=useState(false)
  const net=family.income-family.expenses
  const {level}=useDisplay()
  const take=detailsCount(level)
  const recent=view.log.slice(0,take+1).filter(l=>d||l.text!==view.briefing).slice(0,take)
  const digest=<>
        {!ended&&<Worklist view={view}/>}
        {recent.length>0&&<section className="st-digest">
          <div className="st-between"><h3>近期紀事</h3><a className="st-text" href="#career/journal">全部紀事<ChevronRight/></a></div>
          <Timeline key={level} lines={recent} inspect={inspect}/>
        </section>}
        <ReadingLevel/>
  </>
  const adjust=view.active&&!view.centralOnly&&<button className="st-text st-adjust" type="button" disabled={busy} onClick={()=>show(true)}><SlidersHorizontal/>安排工作</button>
  return <>
    <header className="st-clockhead">
      <div><span><MapPin/>{me.place}</span><strong>{view.date}</strong></div>
      <a href="#career/life">
        <div><b>{me.name}</b>　{me.age} 歲　<em>{me.grade}</em><small>{me.post}</small></div><ChevronRight/>
      </a>
    </header>
    <div className={d?'st-grid st-pending-layout':'st-grid'}>
      <section className="st-sheet st-dispatch">
        <header className="st-dochead"><span><ClipboardPenLine/>{ended?'生涯回顧':d?d.kind:view.active?'辦公桌':'生活紀事'}</span>
          {d&&<span className="st-available">{3-view.visits} 個時段 · 精力 {view.energy} 點</span>}
          <small className={ended?'':'st-main-stamp'}>{readable?'公報查閱':d?'本人須答':(view.start.scenario||view.start.route||view.start.mirror?'接任 ':'入仕 ')+view.elapsed}</small>
          {!ended&&<button type="button" disabled={busy} onClick={locate} className="st-locate" aria-label={d?'前往答覆選項':'前往推進選項'}>
            {readable?'逐步查閱':d?'本人須答':'推進選項'}<ChevronDown aria-hidden="true"/></button>}
        </header>
        <article ref={memo} key={view.t+':'+d?.title+':'+d?.kind} aria-live="polite" className="st-memo">
          {d?<>
            <DecisionSheet play={props}/>
            {readable&&<p className="st-actions">
              <button className="st-quiet" type="button" disabled={busy} onClick={props.readCentral}>讀到下一件須本人處理的事項</button>
              <small>只查閱本期選任公報及施政結果，逐筆存檔。</small>
            </p>}
          </>:<>
            <h1>{ended?me.name+'的一生':!view.active?me.post:view.t===(view.start.year===1979?0:300)?'報到第一天':'工作簡報'}</h1>
            <p>{ended?view.exit.detail[0]:view.briefing}</p>
            {view.active&&!!view.duty.offers.length&&<div className="st-review-link">
              <a className="st-text" href="#career/discipline/work"><NotebookPen/>本期承辦及協查申請 · {view.duty.offers.length} 份<ChevronRight/></a>
            </div>}
            {view.active&&!view.centralOnly&&<div className="st-mobile-plan"><span>半月日程 · {3-view.visits} 個時段</span>{adjust}</div>}
            {ended?<div className="st-actions"><a href="#career/life" className="st-quiet">遺產與家族後續</a><a href="#career/life/story" className="st-primary">人生傳記 <ArrowRight/></a></div>:
              <Clock key={view.t} {...props}/>}
            {!view.active&&!ended&&<Lifetime {...props}/>}
            {!ended&&<PromiseDigest play={props}/>}
            <WorkAdvice play={props} arrange={()=>show('主持工作')}/>
            {!view.active&&!ended&&<div className="st-quick">
              <a className="st-text" href="#career/life/vitality">健康與醫療</a>
              {!view.confined&&<><a className="st-text" href="#career/life/ventures">下海經商</a>
                <a className="st-text" href="#career/life/legacy">故舊往來</a></>}
              <a className="st-text" href="#career/life/estate">遺囑與家族</a>
            </div>}
            {view.active&&<WorkNotice {...props}/>}
            {view.objective&&<div className="st-note">{view.objective}</div>}
          </>}
        </article>
        {d&&<Receipt play={props} match={commitmentAction}/>}
        {!d&&digest}
      </section>
      {d&&<section className="st-sheet st-recent">{digest}</section>}
      <div className="st-sheet st-summary">
        <section>
          <div className="st-between"><h2><CalendarClock/>{ended?'人生回顧':view.active?'工作安排':'本人近況'}</h2>
            {adjust}
          </div>
          <div className="st-plan"><b>{view.centralOnly?me.post:view.active?'半月日程':view.vitality.summary}</b><span>{ended?view.retire:'剩餘 '+(3-view.visits)+' 個時段'}</span></div>
          {view.active&&!view.centralOnly&&<p className="st-muted">預定　{previewSchedule(view.planning,scheduleOf(view),view.pursuits).tasks.join(' ／ ')}</p>}
          {view.active&&view.lastSchedule&&(d||!view.briefing.includes(view.lastSchedule))&&<p className="st-note">{view.lastSchedule}</p>}
          {!d&&view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
          <Scores view={view}/>
          <p className={view.energy<30?'st-alert':'st-muted'}>{view.stamina}</p>
          <p className="st-muted">{view.start.difficulty} · {view.active&&!view.centralOnly?view.preference:me.post}</p>
          {showIntent(view)&&<div className="st-between">
            {view.intent.current&&<small>{view.intent.current}</small>}
            <a className="st-text" href="#career/team">查看任用去向<ChevronRight/></a>
          </div>}
          <div className="st-between">
            <a className="st-text" href="#career/life/exit">{view.active?'退離公職與年資':'交接及待遇'} <ChevronRight/></a>
            {!view.confined&&!ended&&<button type="button" className="st-text" disabled={busy}
              onClick={()=>arrange(true)}><SlidersHorizontal/>日常委託</button>}
          </div>
          {view.relations.promises.length>0&&<Facts facts={view.relations.promises}/>}
          {(d||view.goal!==view.objective)&&<p className="st-focus">{view.goal}</p>}
        </section>
        {view.active&&!view.centralOnly&&<><Council {...props}/>
        <Regional {...props}/></>}
        {(view.active||!!view.policy.history.length||!!view.policy.cases.length)&&<Policy {...props}/>}
        <section>
          <div className="st-between"><h2><Users/>班子</h2><a className="st-text" href="#career/team">人事名冊<ChevronRight/></a></div>
          {view.boss?<Contact person={view.boss} disabled={busy} inspect={inspect}/>:<p className="st-muted">目前沒有主管資料。</p>}
          {view.active&&(view.duty.career.lead||view.duty.career.returnHint)&&<>
            <p className="st-note">{view.duty.career.lead??view.duty.career.returnHint}</p>
            <a className="st-text" href="#career/discipline/career">核對紀檢監察分工<ChevronRight/></a>
          </>}
        </section>
        <section>
          <div className="st-between"><h2><House/>家計</h2><a className="st-text" href="#career/family">家庭帳<ChevronRight/></a></div>
          <dl className="st-money">
            <div><dt>共同帳餘額</dt><dd>{amount(family.cash)}</dd></div>
            <div><dt>{ended?'身故當期月結餘預估':'月結餘預估'}</dt><dd className={net<0?'st-alert':''}>{amount(net)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
    {orders&&<Orders {...props} close={()=>arrange(false)}/>}
    {edit&&<Plan {...props} suggest={edit==='主持工作'?edit:undefined} close={()=>show(false)}/>}
  </>
}
