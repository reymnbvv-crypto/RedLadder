import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Banknote,CalendarClock,ChevronDown,ChevronRight,ChevronsRight,ClipboardPenLine,House,MapPin,NotebookPen,SlidersHorizontal,Users} from 'lucide-react'
import {Regional,WorkNotice} from './Regional.tsx'
import {Council} from './Council.tsx'
import {Policy} from './Policy.tsx'
import {focuses,preferences,type View} from '../../../packages/career/api.ts'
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
      close()
      await act({type:'plan',focus,schedule},'已更新工作安排。')
    }}>確認安排 <ArrowRight/></button>
  </Modal>
}
function Clock({view,act,busy}:Play){
  const next=view.t+1
  const [y,setYear]=useState(year(next))
  const [m,setMonth]=useState(month(next))
  const [h,setHalf]=useState(next%2)
  const [custom,expand]=useState(false)
  const ticks=(y-1979)*24+(m-1)*2+h-view.t
  const advance=(n:number)=>void act({type:'advance',ticks:n})
  return <div className="st-clock">
    <button className="st-primary" disabled={busy} onClick={()=>advance(240)}>推進至下一件事 <ChevronsRight/></button>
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
    <small>日常事務自動辦理，遇到任免和重要決定就會停下。</small>
  </div>
}

// 一年一段，沿用手動推進與存檔。每段交還介面，遇有待覆、任職或拘束變化即停。
function Lifetime({view,busy,run}:Play){
  const [running,toggle]=useState(false)
  const pause=useRef(false)
  useEffect(()=>()=>{pause.current=true},[])
  async function forward(){
    pause.current=false
    toggle(true)
    try{
      let prev=view
      while(!pause.current){
        const next=await run({type:'act',action:{type:'advance',ticks:24}})
        const v=next?.view
        if(!v||next.dirty||v.t<=prev.t||v.ended||v.decision||v.active||v.confined!==prev.confined||
          v.exit.records.length!==prev.exit.records.length||v.t-prev.t<24)return
        prev=v
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      }
    }finally{toggle(false)}
  }
  return <div className="st-life-advance">
    {running?<button type="button" className="st-quiet" onClick={()=>{pause.current=true}}>本段結束後暫停</button>:
      <button type="button" disabled={busy} className="st-quiet" onClick={()=>void forward()}>推演餘生</button>}
    <small aria-live="polite">{running?'已推演至 '+view.date+'。':'每年存檔，遇到本人決定或身分變化就停下來。'}</small>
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
  const [edit,show]=useState(false)
  const net=family.income-family.expenses
  const recent=view.log.slice(0,4).filter(l=>d||l.text!==view.briefing).slice(0,3)
  const adjust=view.active&&<button className="st-text" type="button" disabled={busy} onClick={()=>show(true)}><SlidersHorizontal/>調整方針</button>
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
          <small>{d?'待辦':(view.start.scenario||view.start.route||view.start.mirror?'接任 ':'入仕 ')+view.elapsed}</small></header>
        <article key={view.t+':'+d?.title+':'+d?.kind} aria-live="polite" className="st-memo">
          {d?<>
            <h1 className={d.kind.startsWith('人事議事')?'st-appointment':undefined}>{d.title}</h1><p>{d.body}</p>
            <Facts facts={d.facts}/>
            {view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
            {d.people?.length?<div className="st-brief-names" aria-label="查閱相關履歷">
              {d.people.map(p=><button className="st-text" type="button" key={p.id} disabled={busy} onClick={()=>inspect(p.id)}><NotebookPen/>{p.name}</button>)}
            </div>:null}
            <div className="st-quick">
              {d.kind==='辦案'&&<a className="st-text" href="#career/discipline"><NotebookPen/>查閱承辦卷宗</a>}
              {d.kind==='紀律'&&<a className="st-text" href="#career/discipline"><NotebookPen/>閱卷與申辯</a>}
              <a className="st-text" href="#career/team"><Users/>查人事</a>
              <a className="st-text" href="#career/family"><Banknote/>查家計</a>
              <a className="st-text" href="#career/life"><NotebookPen/>查履歷</a>
            </div>
            <Options items={d.options} busy={busy} choose={id=>void act({type:'choose',id})}/>
          </>:<>
            <h1>{ended?me.name+'的一生':!view.active?me.post:view.t===(view.start.year===1979?0:300)?'報到第一天':'工作簡報'}</h1>
            <p>{ended?view.exit.detail[0]:view.briefing}</p>
            {!view.active&&!ended&&<div className="st-quick">
              <a className="st-text" href="#career/life/vitality">健康與醫療</a>
              {!view.confined&&<><a className="st-text" href="#career/life/ventures">下海經商</a>
                <a className="st-text" href="#career/life/legacy">故舊往來</a></>}
              <a className="st-text" href="#career/life/estate">遺囑與家族</a>
            </div>}
            {view.active&&<WorkNotice {...props}/>}
            {view.objective&&<div className="st-note">{view.objective}</div>}
            {view.active&&<div className="st-mobile-plan"><span>{view.schedule.length?'自訂日程':view.focus} · {3-view.visits} 個時段</span>{adjust}</div>}
            {ended?<div className="st-actions"><a href="#career/life" className="st-quiet">遺產與家族後續</a><a href="#career/life/story" className="st-primary">人生傳記 <ArrowRight/></a></div>:
              <Clock key={view.t} {...props}/>}
          </>}
        </article>
        {!view.active&&!ended&&!d&&<Lifetime {...props}/>}
        {recent.length>0&&<section className="st-digest">
          <div className="st-between"><h3>近期紀事</h3><a className="st-text" href="#career/journal">全部紀事<ChevronRight/></a></div>
          <Timeline lines={recent} inspect={inspect}/>
        </section>}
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
          <a className="st-text" href="#career/life/exit">{view.active?'退離公職與年資':'交接及待遇'} <ChevronRight/></a>
          {view.relations.promises.length>0&&<Facts facts={view.relations.promises}/>}
          {(d||view.goal!==view.objective)&&<p className="st-focus">{view.goal}</p>}
        </section>
        {view.active&&<><Council {...props}/>
        <Regional {...props}/>
        <Policy {...props}/></>}
        <section>
          <div className="st-between"><h2><Users/>班子</h2><a className="st-text" href="#career/team">人事名冊<ChevronRight/></a></div>
          {view.boss?<Contact person={view.boss} disabled={busy} inspect={inspect}/>:<p className="st-muted">目前沒有直屬上司資料。</p>}
        </section>
        <section>
          <div className="st-between"><h2><House/>家計</h2><a className="st-text" href="#career/family">家庭帳<ChevronRight/></a></div>
          <dl className="st-money">
            <div><dt>可用存款</dt><dd>{amount(family.cash)}</dd></div>
            <div><dt>{ended?'離任前月結餘預估':'月結餘預估'}</dt><dd className={net<0?'st-alert':''}>{amount(net)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
    {edit&&<Plan {...props} close={()=>show(false)}/>}
  </>
}
