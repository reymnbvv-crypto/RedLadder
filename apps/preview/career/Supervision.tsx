import {DecisionSheet} from './Decision.tsx'
import {useState} from 'react'
import {BadgeCheck,BookMarked,BriefcaseBusiness,Files,FileSearch,Landmark,MapPinned,Network,NotebookPen,Users} from 'lucide-react'
import {date} from '../../../packages/career/time.ts'
import {assisted,balance,type Action} from '../../../packages/career/api.ts'
import {Facts,Modal,Receipt,Select,Timeline,type Play} from './ui.tsx'
import {rankedDuties,rankedVisits} from './Worklist.tsx'
import './supervision.css'

type Operation={label:string;action:Action;description?:string;detail?:string}
function Actions({play,items,register}:{play:Play;items:Operation[];register?:string}){
  const {view,act,busy}=play
  const [confirm,ask]=useState<Operation>()
  if(!items.length)return null
  // 卷內迴避免扣，巡視任務中的迴避仍是一次主動辦理。另行調閱依當局難度。
  function cost(a:Action){
    if(a.type!=='oversight')return 2
    if(a.mode==='申請迴避')return 0
    return a.mode==='提請監督'||a.mode==='調閱'?view.duty.cost:2
  }
  function blockedBy({action:a}:Operation){
    if(view.ended||view.confined)return '目前僅能查閱。'
    if(view.decision&&!(a.type==='oversight'&&a.file&&view.decision.kind==='辦案'&&
      view.decision.options.some(x=>x.id.startsWith('inspect-'+a.file+'-'))))return '須先答覆其他來文。'
    if(cost(a)&&view.visits>=3)return '本半月時段已用完。'
    return view.energy<cost(a)?'精力不足。':''
  }
  const blocked=(o:Operation)=>busy||!!blockedBy(o)
  function charge(o:Operation){
    const value=cost(o.action)
    if(!value)return '不占時段，不扣精力。'
    return '1 個時段 · '+(blockedBy(o)?'需 '+value+' 點精力':balance('精力',view.energy,view.energy-value))
  }
  async function send(o:Operation){
    const ok=await act(o.action,'已辦理 · '+o.label)
    if(ok)ask(undefined)
  }
  return <div className="st-official">
    {items.map((o,i)=><button type="button" key={i} aria-label={o.label} disabled={blocked(o)} className="st-quiet"
      onClick={()=>o.action.type==='oversight'&&o.action.mode==='調閱'?void send(o):ask(o)}>
      <strong>{o.label}</strong>
      {o.action.type==='oversight'&&o.action.mode==='調閱'?<FileSearch/>:<small>{o.description??o.detail}</small>}
      <small>{charge(o)}{blockedBy(o)&&' · '+blockedBy(o)}</small>
    </button>)}
    {confirm&&<Modal title={confirm.label} close={()=>ask(undefined)}>
      {register&&<p className="st-note">{register}</p>}
      <p>{confirm.description??confirm.detail}</p>
      <p className="st-note">{charge(confirm)}</p>
      <div className="st-actions">
        <button type="button" className="st-quiet" disabled={busy} onClick={()=>ask(undefined)}>再想一想</button>
        <button type="button" className="st-primary" disabled={blocked(confirm)}
          onClick={()=>void send(confirm)}>確認辦理</button>
      </div>
    </Modal>}
  </div>
}
function Allocation({view}:Play){
  return <p className="st-muted">{view.decision&&view.decision.kind!=='辦案'?'請先處理辦公桌來文。':
    '本期餘 '+(3-view.visits)+' 個時段，精力 '+view.energy+'。主動工作各有時段與精力開銷。查閱已入卷材料、卷內申請迴避及必要答覆不占時段。'}</p>
}
export function Posting(play:Play){
  const {view}=play,{career}=view.duty
  return <div className="st-grid st-posting">
    <section className="st-sheet">
      <h2><BriefcaseBusiness/>{career.title}</h2>
      {career.lead&&<p>{view.boss?.relation??'主管'} · {view.boss?.name??'待補'}<br/>{career.lead}</p>}
      {career.returnHint&&<p className="st-note">{career.returnHint}</p>}
      {!!view.duty.offers.length&&<a className="st-text" href="#career/discipline/work">查看本期承辦及協查申請</a>}
      {career.detail.map((d,i)=><p key={i} className="st-note">{d}</p>)}
      <p>任期與證書決定能否接受委派。競聘分工另核辦案履歷，行政晉升另行考察。</p>
      {career.post?.qualified&&<p>一般新卷有缺時可在當期申請，急案直接派員。上級可徵調下級同線人員協查，逐卷授權。</p>}
      <Allocation {...play}/>
      <Actions play={play} items={career.options}/>
      <Receipt play={play} match={a=>a.type==='inspectionCareer'}/>
    </section>
    <section className="st-sheet"><h2><BadgeCheck/>專業履歷</h2>
      <Timeline lines={career.history.map(o=>({date:date(o.at),kind:'紀檢監察',text:o.text}))}
        empty="尚未參加專業訓練或擔任紀檢監察職務。"/>
    </section>
  </div>
}
function Initiative(play:Play){
  const {places}=play.view.duty
  const [place,go]=useState(-1)
  const item=places.find(r=>r.place===place)??places[0]
  const reply=<Receipt play={play} match={a=>a.type==='oversight'&&a.mode==='提請監督'}/>
  if(!item)return reply
  return <section className="st-sheet st-supervise">
    <h2><FileSearch/>主動監督</h2>
    <p>可查核分管轄區的單位或個人，每期每地僅限一次。初步發現提交機關處理，不當然授予本人閱卷權。</p>
    <Select label="監督地區" value={item.place} options={places.map(p=>p.place)}
      format={i=>places.find(p=>p.place===i)!.name} onChange={go}/>
    {reply}
    <Target key={item.place} play={play} item={item}/>
  </section>
}
// 已核地區會移出名單。無論自行切換或系統改列下一地，都不能沿用上一地選定的人。
function Target({play,item}:{play:Play;item:Play['view']['duty']['places'][number]}){
  const {view}=play
  const [person,pick]=useState(-1)
  const id=item.people.some(q=>q.id===person)?person:-1
  return <>
    <Select label="核查對象" value={id} options={[-1,...item.people.map(p=>p.id)]} onChange={pick}
      format={i=>i<0?'按分工例行核查':item.people.find(p=>p.id===i)!.name}/>
    <Actions play={play} items={[{label:'提請主動監督',description:'按當期管轄及有限情報調查。',
      action:{type:'oversight',at:view.t,mode:'提請監督',place:item.place,...(id>=0?{person:id}:{})}}]}/>
  </>
}
function Delegation(play:Play){
  const rows=play.view.duty.dispatch
  const [file,choose]=useState(''),[person,assign]=useState(-1)
  const selected=rows.find(r=>r.id===file)??rows[0]
  if(!selected)return null
  const agent=selected.actions.find(m=>m.person===person)??selected.actions[0]
  const entry=(id:string)=>{
    const index=rows.findIndex(r=>r.id===id)
    return (rows.length>1?'第 '+(index+1)+' 件 · ':'')+rows[index].name
  }
  const register=entry(selected.id)
  return <section className="st-sheet st-supervise st-delegation">
    <h2><Users/>分配調查工作</h2>
    <p>分工表只列收件及進度，核簽前另有閱卷程序。</p>
    <Select label="收件及階段" value={selected.id} options={rows.map(r=>r.id)}
      format={entry} onChange={choose}/>
    <p className="st-current-entry" aria-live="polite">{register}</p>
    {selected.plans.length>0&&<>
      <h3>初核範圍</h3>
      <p>只依收件登記核對關聯。維持現狀可直接推進，立案後不再調整分卷。</p>
      <Actions key={selected.id} play={play} items={selected.plans} register={register}/>
    </>}
    {!!selected.batches.length&&<Project key={selected.id} play={play} items={selected.batches} register={register}/>}
    <h3>指定核查方向</h3>
    <p>交由已獲委派的成員先查一個方向。</p>
    <Select label="調查成員" value={agent.person} options={selected.actions.map(m=>m.person)}
      format={id=>selected.actions.find(m=>m.person===id)!.name} onChange={assign}/>
    <Actions key={selected.id+'-'+agent.person} play={play} items={agent.choices} register={register+'。交辦給'+agent.name+'。'}/>
  </section>
}
function Project({play,items,register}:{play:Play;items:Operation[];register:string}){
  const [choice,pick]=useState(0)
  const current=items[choice]?choice:0,item=items[current]
  return <>
    <h3>專案分組</h3>
    <Select label="專案分組及方向" value={current} options={items.map((_,i)=>i)} format={i=>items[i].label} onChange={pick}/>
    <p className="st-note" aria-live="polite">{item.label}</p>
    <Actions play={play} items={[{...item,label:'核定專案分組'}]} register={register+'。'+item.label}/>
  </>
}
function Applications(play:Play){
  const {offers}=play.view.duty
  if(!offers.length)return null
  return <section className="st-sheet st-supervise">
    <h2><FileSearch/>承辦及協查申請</h2>
    <p>分工通知只列可申請的工作。閱卷範圍和期限依個案委派決定。</p>
    <Allocation {...play}/>
    <Actions play={play} items={offers}/>
  </section>
}
type Assigned=Play['view']['duty']['files'][number]
function Inquiry({play,file}:{play:Play;file:Assigned}){
  const {view,run,busy,data}=play,q=data.inquiry
  const [open,show]=useState(true),[list,switchList]=useState(false),[index,pick]=useState(0),[which,choose]=useState(0)
  const authorized=q&&q.file===file.id&&q.version===file.version&&q.actor===view.me.id&&
    q.sheets.every(row=>view.duty.files.some(other=>other.id===row.file))
  if(!open||!authorized)return <button type="button" className="st-quiet st-inquiry-button" disabled={busy}
    onClick={()=>{show(true);void run({type:'inquiry',file:file.id,version:file.version})}}>
    <Network/>展開調查網絡</button>
  const sheet=q.sheets[index]??q.sheets[0],matter=sheet.matters[which]??sheet.matters[0]
  return <section className="st-inquiry" aria-label="調查網絡">
    <div className="st-between"><h3>調查網絡</h3><button type="button" className="st-text" onClick={()=>show(false)}>收合</button></div>
    <p className="st-muted">限本次委派。按來源合看原件和轉述，兩份獨立原件可作交叉核對。列名與責任分開認定。</p>
    {q.sheets.length>1&&<Select label="已獲授權的關聯卷" value={q.sheets.indexOf(sheet)} options={q.sheets.map((_,i)=>i)}
      format={i=>q.sheets[i].title} onChange={n=>{pick(n);choose(0)}}/>}
    {!!sheet.common.length&&<p className="st-note">{sheet.common.join('、')} · {sheet.agency}</p>}
    {sheet.matters.length>1&&<Select label="查核事項" value={sheet.matters.indexOf(matter)} options={sheet.matters.map((_,i)=>i)}
      format={i=>'第 '+(i+1)+' 件 · '+sheet.matters[i].title} onChange={choose}/>}
    {!matter?<p>尚無准予調閱的具體事項。</p>:<>
      <div className="st-actions" role="group" aria-label="調查網絡檢視">
        <button type="button" className="st-quiet" aria-pressed={!list} onClick={()=>switchList(false)}>關聯脈絡</button>
        <button type="button" className="st-quiet" aria-pressed={list} onClick={()=>switchList(true)}>逐件清單</button>
      </div>
      <div className="st-inquiry-subject">
        <strong>{matter.subjects.join('、')}</strong>
        <p>{matter.title}</p>
        <small>{matter.status} · {matter.items.length} 個來源</small>
      </div>
      <div className={list?'st-inquiry-list':'st-inquiry-tree'}>
        {matter.items.map((row,i)=><details key={index+'-'+which+'-'+i} open={!list}>
          <summary><strong>{row.label}</strong> · {row.status}{row.excluded?' · 有排除紀錄':''}
            <small>{row.when} · {row.channels.join('、')}{row.copies>1?' · 同源 '+row.copies+' 份':''}</small>
          </summary>
          <p>{row.text}</p>
          {!!row.points.length&&<ul>{row.points.map((point,j)=><li key={j}>
            <span>{point.role}</span> {point.label}{point.when&&<small>{point.when}</small>}
          </li>)}</ul>}
        </details>)}
      </div>
      <h4>分項查核</h4>
      <Facts facts={matter.checks.map(row=>({label:row.label,value:row.status}))}/>
      {matter.result.map((s,i)=><p key={i}>{s}</p>)}
    </>}
  </section>
}
export function Assignments(play:Play){
  const {view,act,busy}=play,files=rankedDuties(view)
  const [selected,choose]=useState('')
  const file=files.find(r=>r.id===selected)??files[0]
  const dispatchOnly=!file&&view.duty.dispatch.length>0
  const d=view.decision?.kind==='辦案'&&file&&view.decision.options.some(o=>o.id.startsWith('inspect-'+file.id+'-'))?view.decision:null
  return <div className="st-grid st-posting">
    <div className="st-register">
      {dispatchOnly&&<Delegation {...play}/>}
      <section className="st-sheet"><h2><Files/>承辦卷宗</h2>
      <Receipt play={play} match={a=>a.type==='oversight'&&a.mode!=='提請監督'} follow={play.receipt?.action.type==='oversight'&&file&&play.receipt.action.file===file.id?'本卷交回期限 · '+file.until:undefined}/>
      {!file?<p className="st-note">本期沒有獲得授權的承辦卷宗。結案、迴避、任期或分工異動時收回原權限。</p>:<>
        <Select label="選擇承辦卷宗" value={file.id} options={files.map(o=>o.id)}
          format={id=>{const f=files.find(r=>r.id===id)!;return f.title+' · '+f.stage}} onChange={choose}/>
        <Facts facts={[{label:'承辦機關',value:file.agency},{label:'本案分工',value:file.role===file.stage?file.role:file.role+' · '+file.stage+'階段'},
          {label:'交回期限',value:file.until},{label:'同組',value:file.members.join('、')}]}/>
        {assisted(view.start.difficulty)&&<div className="st-note">
          <b>本期辦案整理</b>
          <p>手上共 {files.length} 件，{files.filter(f=>f.mandatory).length} 件待本人答覆。{file.mandatory?'請先處理本案待辦。':''}</p>
          <p>本案現可閱 {file.materials.length} 份，可見 {file.replies.length} 項答覆。本期尚有 {3-view.visits} 個時段。</p>
          {file.role==='調查'&&<p>{file.options.some(o=>o.action.mode==='調閱')?
            '可另行'+file.options.filter(o=>o.action.mode==='調閱').map(o=>o.label).join('、')+'。請一併核對有利與不利材料。':
            '本期無其他可調閱項目，請核對已入卷材料。'}</p>}
          {file.role!=='調查'&&<p>核對當事人意見和程序依據後再簽辦。材料不足時，依權限退補或呈請覆核。</p>}
        </div>}
        <h3>授權材料</h3>
        <Timeline key={file.id} lines={file.materials} empty="尚無獲准調閱的材料。"/>
        <Inquiry key={file.id+'-'+file.version} play={play} file={file}/>
        <details key={file.id+'-procedure'} open={file.role!=='調查'}><summary>認定、申辯及程序依據</summary>
          {[...file.lines,...file.replies,...file.disposition,...file.approval,...file.route].map((s,i)=><p key={i}>{s}</p>)}
        </details>
        <Allocation {...play}/>
        <Actions play={play} items={file.options}/>
      </>}
      </section>
      {file&&!!file.history.length&&<section className="st-sheet"><h2><NotebookPen/>處理意見</h2>
        <Timeline key={file.id} lines={file.history.toReversed()}/></section>}
    </div>
    <div className="st-register">
      {d?<section className="st-sheet st-answer"><h2><BookMarked/>{d.title}</h2>
        <DecisionSheet play={play} embedded/>
      </section>:<section className="st-sheet"><h2><Landmark/>權限提示</h2>
        <p>{file?'僅可處理現有委派的程序，未分工的事項交相應機關。':dispatchOnly?
          '本期可依收件登記分配工作。核准閱卷後，才會顯示材料與當事人答覆。':'先在紀檢仕途核對職前訓練、轉任及當期資格。'}巡視來件與案件調查須另行分工，法院獨立裁判。</p>
        <a className="st-text" href="#career/desk">查看辦公桌來文</a></section>}
      {!dispatchOnly&&<Delegation {...play}/>}
      <Applications {...play}/>
      <Initiative {...play}/>
    </div>
  </div>
}
export function Patrol(play:Play){
  const {view}=play,{offers}=view.duty.visits,tasks=rankedVisits(view)
  const [key,pick]=useState('')
  const item=tasks.find(r=>r.id===key)??tasks[0]
  return <div className="st-grid st-posting">
    <section className="st-sheet">
      <h2><MapPinned/>巡視、巡察與派駐</h2>
      <Receipt play={play} match={a=>a.type==='patrol'} follow={play.receipt?.action.type==='patrol'&&item?.id===play.receipt.action.id?item.due:undefined}/>
      {!item?<p className="st-note">目前沒有派任或收到進駐通知。先核對當期制度，分工與迴避條件按每次任務審查。</p>:<>
        <Select label="本期及過去的任務" options={tasks.map(r=>r.id)} value={item.id} onChange={pick}
          format={id=>tasks.find(r=>r.id===id)!.title}/>
        <Facts facts={[{label:'分工',value:item.role},{label:'進度',value:item.phase},...(item.due?[{label:'期限',value:item.due}]:[])]}/>
        <p className="st-note">{item.summary}</p>
        {!!item.team.length&&<p>{item.team.join('、')}</p>}
        <Actions play={play} items={item.actions}/>
        {item.records.map((r,i)=><p key={i}>{r}</p>)}
      </>}
    </section>
    <section className="st-sheet">
      <h2><Users/>參加任務</h2><Allocation {...play}/>
      {!offers.length?<p>本期沒有可參加的任務。巡視組負責受理、了解、報告、移交及回訪，個案須由有權機關另行辦理。</p>:
        <Actions play={play} items={offers}/>}
    </section>
  </div>
}
