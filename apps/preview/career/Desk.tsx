import {useRef,useState} from 'react'
import {ArrowRight,Banknote,CalendarClock,ChevronDown,ChevronRight,ChevronsRight,ClipboardPenLine,House,MapPin,NotebookPen,SlidersHorizontal,Users} from 'lucide-react'
import {Regional,WorkNotice} from './Regional.tsx'
import {Council} from './Council.tsx'
import {Policy} from './Policy.tsx'
import {domains,focuses,meetingModes,preferences,type Domain,type View} from '../../../packages/career/api.ts'
import {orderScope,personalReason} from '../../../packages/career/orderScope.ts'
import {detailsCount,ReadingLevel,useDisplay,Worklist} from './Worklist.tsx'
import {month,year} from '../../../packages/career/time.ts'
import {amount,Contact,Facts,Modal,numbers,Options,Select,Timeline,type Play} from './ui.tsx'

const hints=['每格耗 3 精力，累積線索供查案。','每格耗 5 精力，督辦任期工作與承諾。','每格耗 3 精力，為下一次考察做準備。','每格耗 4 精力，爭取合作。','同住每格回復 1 精力，兩地奔波耗 2。','每格回復 7 精力。過勞解除後逐步恢復健康。']
function Plan({view,act,busy,close}:{view:View;act:Play['act'];busy:boolean;close:()=>void}){
  const [focus,prefer]=useState(view.focus)
  const [destination,setDestination]=useState(view.preference)
  const [schedule,edit]=useState(view.schedule)
  return <Modal title="安排工作" close={close}>
    <h3>長期方針</h3>
    <div className="st-filters">{focuses.map(f=><button key={f} aria-pressed={focus===f} onClick={()=>prefer(f)}>{f}</button>)}</div>
    <p className="st-muted">{hints[focuses.indexOf(focus)]}</p>
    <p className="st-muted">{view.stamina}。半月自然回復約 5 至 11 點。精力低於 30 將影響工作與查核，持續過勞會降低精力上限。</p>
    <h3>去向意願</h3>
    <div className="st-filters">{preferences.map(value=><button key={value} aria-pressed={destination===value}
      onClick={()=>setDestination(value)}>{value}</button>)}</div>
    <p className="st-muted">{{服從安排:'依所在地和專業接受徵詢。',留在本地:'只考慮現職所在地的職缺。',
      爭取交流:'願意赴外地交流和接任，仍須組織安排。',爭取黨務:'優先表達黨委工作意願，須滿足相應黨齡。',
      主動爭取:'讓更多單位了解任職意願，仍按同一程序考察。'}[destination]} 已答應的暫緩期限仍有效。</p>
    <h3>半月日程</h3>
    <div className="st-filters"><button aria-pressed={!schedule.length} onClick={()=>edit([])}>沿用方針</button>
      <button aria-pressed={!!schedule.length} onClick={()=>edit(schedule.length?schedule:[focus,focus,focus])}>自行分配</button></div>
    <div className="st-jump">{schedule.map((value,i)=><Select key={i} label={'時段'+('一二三'[i])}
      value={value} options={focuses} onChange={v=>edit(schedule.map((f,k)=>k===i?v:f))}/>)}</div>
    <p className="st-muted">每次接洽會從第一個時段起依序占用時間。本半月已用 {view.visits} 個時段。每六格培訓累計一個月，上限 36 個月。</p>
    <button className="st-primary" type="button" disabled={busy} onClick={async()=>{
      if(destination!==view.preference&&!await act({type:'preference',value:destination}))return
      if(await act({type:'plan',focus,schedule},'已更新工作安排。'))close()
    }}>確認安排 <ArrowRight/></button>
  </Modal>
}
function Orders({view,act,busy,close}:Play&{close:()=>void}){
  const [area,select]=useState<Domain|'全部'>('全部')
  const recent=view.log.filter(r=>r.kind==='委託'?(area==='全部'||r.text.startsWith(area)):
    area==='全部'?r.kind.endsWith('委託'):r.kind===area+'委託')
  return <Modal title="日常委託" close={close}>
    <p className="st-muted">逐案親議會收到更多例行來文，重點親議只請你決定要事。下列說明列出委託日常的範圍。調整立即存檔，保留已送達的通知。</p>
    <p className="st-note">已有的職權才可委託。沒有人能代你認罪、放棄救濟、批准重大處分或作出重大醫療決定。</p>
    <div className="st-orders">{domains.map(area=>{
      const stopped=!view.active&&['人事','施政','辦案'].includes(area)
      return <div key={area}>
        <Select label={area+'委託'} value={view.orders[area]} options={meetingModes} disabled={busy||stopped}
          onChange={mode=>void act({type:'order',area,mode})}/>
        <small>{stopped?'已離開職務或暫停履職，原委託不授予職權。':orderScope[area]}</small>
      </div>
    })}</div>
    <h3>交代與回執</h3>
    <div className="st-filters">{(['全部',...domains] as const).map(v=>
      <button type="button" key={v} aria-pressed={area===v} onClick={()=>select(v)}>{v}</button>)}</div>
    <Timeline key={area} lines={recent} take={5} empty="本局尚無這類委託紀錄。"/>
  </Modal>
}
// 只取本次來文。足以改變選擇的已知事實留在選項前，不從家庭帳或卷宗另補資料。
const essentials=new Set(['擬任業務重疊','協商結果','家計負擔','紀檢監察分工','照護承諾',
  '利益條件','受益人','職責','案由','送議代價','更正前決定','查核筆錄','查核'])
function Papers({view}:Pick<Play,'view'>){
  const {level}=useDisplay(),d=view.decision!
  const facts=d.facts.filter(f=>f.label!=='親答原因')
  const urgent=(f:typeof facts[number])=>essentials.has(f.label)||
    /期限|截止|到期|風險|警告|警報|搶修|救濟|時限|授權|尚餘|答覆日|送達|續核|最遲|權限/.test(f.label)||
    /最遲|屆滿|截止|期限|到期/.test(f.value)
  const visible=facts.filter(urgent),more=facts.filter(f=>!urgent(f))
  const quote=d.voice&&<blockquote className="st-voice">
    <small>{d.voice.channel} · {d.voice.source}</small>{d.voice.line}
  </blockquote>
  return <>
    {level!=='日常簡報'&&quote}
    <Facts facts={visible}/>
    {view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
    <details className="st-papers" key={level} open={level==='完整卷宗'}>
      <summary>{more.length?'隨文資料 '+more.length+' 項 · ':''}為何須本人答覆</summary>
      {level==='日常簡報'&&quote}
      <p>{personalReason(d,view.orders)}</p>
      <Facts facts={more}/>
    </details>
  </>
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

export function Desk(props:Play){
  const {view,inspect,act,busy}=props
  const {me,family,decision:d,ended}=view
  const memo=useRef<HTMLElement>(null)
  function locate(){
    const target=memo.current?.querySelector<HTMLElement>(d?'.st-choices button:enabled':'.st-clock button:enabled')
    if(!target)return
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'center'})
  }
  const [edit,show]=useState(false)
  const [orders,arrange]=useState(false)
  const net=family.income-family.expenses
  const {level}=useDisplay()
  const take=detailsCount(level)
  const recent=view.log.slice(0,take+1).filter(l=>d||l.text!==view.briefing).slice(0,take)
  const adjust=view.active&&<button className="st-text st-adjust" type="button" disabled={busy} onClick={()=>show(true)}><SlidersHorizontal/>調整方針</button>
  return <>
    <header className="st-clockhead">
      <div><span><MapPin/>{me.place}</span><strong>{view.date}</strong></div>
      <a href="#career/life">
        <div><b>{me.name}</b>　{me.age} 歲　<em>{me.grade}</em><small>{me.post}</small></div><ChevronRight/>
      </a>
    </header>
    <div className="st-grid">
      <section className="st-sheet st-dispatch">
        <header className="st-dochead"><span><ClipboardPenLine/>{ended?'生涯回顧':d?d.kind:view.active?'辦公桌':'生活紀事'}</span>
          <small className={ended?'':'st-main-stamp'}>{d?'本人須答':(view.start.scenario||view.start.route||view.start.mirror?'接任 ':'入仕 ')+view.elapsed}</small>
          {!ended&&<button type="button" disabled={busy} onClick={locate} className="st-locate" aria-label={d?'前往答覆選項':'前往推進選項'}>
            {d?'本人須答':'推進選項'}<ChevronDown aria-hidden="true"/></button>}
        </header>
        <article ref={memo} key={view.t+':'+d?.title+':'+d?.kind} aria-live="polite" className="st-memo">
          {d?<>
            <h1 className={d.kind.startsWith('人事議事')?'st-appointment':undefined}>{d.title}</h1><p>{d.body}</p>
            <Papers view={view}/>
            {(d.kind==='辦案'||d.kind==='紀律')&&<div className="st-review-link">
              {d.kind==='辦案'?<a className="st-text" href="#career/discipline/work"><NotebookPen/>查閱承辦卷宗</a>:
                <a className="st-text" href="#career/discipline/personal"><NotebookPen/>閱卷與申辯</a>}
            </div>}
            <Options items={d.options} busy={busy} choose={id=>void act({type:'choose',id})}/>
            {d.people?.length?<div className="st-brief-names" aria-label="查閱相關履歷">
              {d.people.map(p=><button className="st-text" type="button" key={p.id} disabled={busy} onClick={()=>inspect(p.id)}><NotebookPen/>{p.name}</button>)}
            </div>:null}
            <div className="st-quick">
              <a className="st-text" href="#career/team"><Users/>查人事</a>
              <a className="st-text" href="#career/family"><Banknote/>查家計</a>
              <a className="st-text" href="#career/life"><NotebookPen/>查履歷</a>
            </div>
          </>:<>
            <h1>{ended?me.name+'的一生':!view.active?me.post:view.t===(view.start.year===1979?0:300)?'報到第一天':'工作簡報'}</h1>
            <p>{ended?view.exit.detail[0]:view.briefing}</p>
            {view.active&&!!view.duty.offers.length&&<div className="st-review-link">
              <a className="st-text" href="#career/discipline/work"><NotebookPen/>本期承辦及協查申請 · {view.duty.offers.length} 份<ChevronRight/></a>
            </div>}
            {view.active&&<div className="st-mobile-plan"><span>{view.schedule.length?'自訂日程':view.focus} · {3-view.visits} 個時段</span>{adjust}</div>}
            {ended?<div className="st-actions"><a href="#career/life" className="st-quiet">遺產與家族後續</a><a href="#career/life/story" className="st-primary">人生傳記 <ArrowRight/></a></div>:
              <Clock key={view.t} {...props}/>}
            {!view.active&&!ended&&<Lifetime {...props}/>}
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
        {!ended&&<Worklist view={view}/>}
        {recent.length>0&&<section className="st-digest">
          <div className="st-between"><h3>近期紀事</h3><a className="st-text" href="#career/journal">全部紀事<ChevronRight/></a></div>
          <Timeline key={level} lines={recent} inspect={inspect}/>
        </section>}
        <ReadingLevel/>
      </section>
      <div className="st-sheet st-summary">
        <section>
          <div className="st-between"><h2><CalendarClock/>{ended?'人生回顧':view.active?'工作安排':'本人近況'}</h2>
            {adjust}
          </div>
          <div className="st-plan"><b>{view.active?view.focus:view.vitality.summary}</b><span>{ended?view.retire:'剩餘 '+(3-view.visits)+' 個時段'}</span></div>
          {view.active&&<p className="st-muted">{view.schedule.length?view.schedule.join('／'):hints[focuses.indexOf(view.focus)]}</p>}
          {!d&&view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
          <Scores view={view}/>
          <p className={view.energy<30?'st-alert':'st-muted'}>{view.stamina}</p>
          <p className="st-muted">{view.start.difficulty} · {view.active?view.preference:me.post}</p>
          <div className="st-between">
            <a className="st-text" href="#career/life/exit">{view.active?'退離公職與年資':'交接及待遇'} <ChevronRight/></a>
            {!view.confined&&!ended&&<button type="button" className="st-text" disabled={busy}
              onClick={()=>arrange(true)}><SlidersHorizontal/>日常委託</button>}
          </div>
          {view.relations.promises.length>0&&<Facts facts={view.relations.promises}/>}
          {(d||view.goal!==view.objective)&&<p className="st-focus">{view.goal}</p>}
        </section>
        {view.active&&<><Council {...props}/>
        <Regional {...props}/>
        <Policy {...props}/></>}
        <section>
          <div className="st-between"><h2><Users/>班子</h2><a className="st-text" href="#career/team">人事名冊<ChevronRight/></a></div>
          {view.duty.career.post&&<strong>{view.boss?.relation??'主管'}</strong>}
          {view.boss?<Contact person={view.boss} disabled={busy} inspect={inspect}/>:<p className="st-muted">目前沒有主管資料。</p>}
          {view.active&&(view.duty.career.lead||view.duty.career.returnHint)&&<>
            <p className="st-note">{view.duty.career.lead??view.duty.career.returnHint}</p>
            <a className="st-text" href="#career/discipline/career">核對紀檢監察分工<ChevronRight/></a>
          </>}
        </section>
        <section>
          <div className="st-between"><h2><House/>家計</h2><a className="st-text" href="#career/family">家庭帳<ChevronRight/></a></div>
          <dl className="st-money">
            <div><dt>可用存款</dt><dd>{amount(family.cash)}</dd></div>
            <div><dt>{ended?'身故當期月結餘預估':'月結餘預估'}</dt><dd className={net<0?'st-alert':''}>{amount(net)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
    {orders&&<Orders {...props} close={()=>arrange(false)}/>}
    {edit&&<Plan {...props} close={()=>show(false)}/>}
  </>
}
