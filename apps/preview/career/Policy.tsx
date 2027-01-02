import {useEffect,useRef,useState} from 'react'
import {ArrowRight,ChevronRight,Landmark} from 'lucide-react'
import {Facts,Modal,Options,Select,type Play} from './ui.tsx'
import {balance,civicLabels} from '../../../packages/career/api.ts'
import './policy.css'

type Agenda=Play['view']['policy']
function Proposal({policy,act,busy,close}:{policy:Agenda;act:Play['act'];busy:boolean;close:()=>void}){
  const [topic,setTopic]=useState(policy.topics[0])
  const [lead,setLead]=useState(policy.leads.find(a=>a.id===topic.recommended)??policy.leads[0])
  const [fund,setFund]=useState(policy.funds.find(f=>f.id===1&&f.cost<=policy.budget)??policy.funds[0])
  const label=(s:Agenda['leads'][number])=>s.name+' · '+s.post+'（'+s.specialty+'）'
  const choose=async()=>{
    const ok=await act({type:'policy',topic:topic.id,lead:lead.id,fund:fund.id})
    if(ok){close();window.scrollTo(0,0)}
  }
  return <>
    <h3>任內重點 <small>每任限一項 · {policy.collective?'三年':'兩年'}</small></h3>
    <div className="st-filters">{policy.topics.map(a=>
      <button key={a.id} type="button" aria-pressed={a.id===topic.id} onClick={()=>{
        setTopic(a)
        setLead(policy.leads.find(row=>row.id===a.recommended)??lead)
      }}>{a.name}</button>)}</div>
    <div className="st-note" aria-live="polite">
      <strong>{topic.field} · {topic.metric}</strong>
      <p>{topic.goal}。{topic.risk}。</p>
    </div>
    <Select label="承辦人選" value={lead.id} disabled={policy.leads.length===1}
      options={policy.leads.map(p=>p.id)} format={id=>label(policy.leads.find(x=>x.id===id)!)}
      onChange={id=>setLead(policy.leads.find(x=>x.id===id)!)}/>
    <p className="st-muted">{lead.specialty===topic.field?'人選專長對口，有利如期完成。':'跨業務協作，需要留意進度。'}{policy.leads.length>1?'限符合分工且無須迴避的在任人員。':''}</p>
    <h3>地方財力 <small>目前可用 {policy.budget} 點</small></h3>
    <div className="st-filters">{policy.funds.map(f=>
      <button key={f.id} disabled={f.cost>policy.budget} aria-pressed={f.id===fund.id} type="button"
        onClick={()=>setFund(f)}>{f.name} · {f.cost} 點</button>)}</div>
    <p className="st-muted" aria-live="polite">{fund.hint}{fund.cost>0&&<>按原案通過後 {balance(civicLabels.budget,policy.budget,policy.budget-fund.cost)}。</>}</p>
    <p className="st-muted">每半年核對進度，驗收時需完成 100%。每半年實際{!policy.collective&&!fund.cost?
      '主持工作與實地調研合計':'主持工作'}滿六個時段有助推進，十二個時段以上效果更好。{policy.collective?
      (fund.cost?'對口案卷達標、具名分工與應急經費有助降低風險。':'以經手的對口案卷和分工紀錄核驗。'):
      fund.cost?'對口案卷達標也有幫助。':''}調任後由接任者續辦。</p>
    <p className="st-note">提案立即用去 {policy.filing}。答覆不另占時段。</p>
    <button type="button" className="st-primary" disabled={busy} onClick={()=>void choose()}>
      {policy.collective?'提交議案':'送出工作計畫'}<ArrowRight/>
    </button>
  </>
}
function Archive({policy}:{policy:Agenda}){
  return <>
    {policy.history.length>0&&<>
      <h3>任期卷宗 <small>保留原任與接手紀錄</small></h3>
      {policy.history.map((row,i)=><details open={i===0||row.guarantee==='政策'&&row.status==='執行中'} className="st-term-file" key={i}>
        <summary><strong>{row.name}</strong><span>{row.guarantee==='政策'&&row.status!=='退回'?'具名承諾 · ':''}{row.status}</span></summary>
        <small>{row.place} · {row.post} · {row.period}</small>
        {row.status!=='退回'&&<>
          <p>{row.goal}。原承辦人為{row.lead}，{row.status==='送議'?'預計':''}動用地方財力 {row.cost} 點。</p>
          {row.guarantee==='政策'&&row.status==='執行中'&&<p className="st-alert">
            你已具名承諾。驗收時須完成 100%，未達標另扣組織評價 6 點，調任後仍須負責。
          </p>}
          {row.guarantee==='經費'&&row.status==='執行中'&&<p className="st-note">
            已預留 3 點應急經費。達標後退回地方財力，未達標則用於善後。
          </p>}
          <div className="st-term-meter"><progress aria-label={row.name+'完成度'} value={row.progress} max={100}/>{row.progress}%</div>
          {row.evidence&&<small>近三年已驗收，可作為考察材料。</small>}
        </>}
        <Facts facts={row.record}/>
      </details>)}
    </>}
    {policy.cases.length>0&&<details className="st-term-file">
      <summary><strong>經手公文</strong><span>共 {policy.cases.length} 件</span></summary>
      {policy.cases.map((row,i)=><div className="st-term-record" key={i}>
        <small>{row.date} · {row.place}</small>
        <p><b>{row.name}</b>　{row.action}</p>
        <small>{row.result}</small>
      </div>)}
    </details>}
  </>
}
export function ProvinceBook({view,act,busy,close}:Pick<Play,'view'|'act'|'busy'>&{close:()=>void}){
  const p=view.province
  const [reply,record]=useState('')
  const status=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(reply)status.current?.scrollIntoView({block:'nearest'})},[reply])
  const current=!!p.role&&view.active&&!view.confined&&!view.ended
  const locked=busy||!!view.decision||!current
  async function choose(key:string){
    if(locked)return
    if(!await act({type:'province',key}))return
    if(p.projects.some(o=>o.id===key)){
      close()
      window.scrollTo(0,0)
    }else record(key)
  }
  return <div className="st-province-book">
    {current&&<>
      <h3>{p.role}</h3>
      <p className="st-muted">{p.advice}</p>
      <div role="status" ref={status}>{reply&&<p className="st-note">{view.briefing}</p>}</div>
      <p>本半月尚餘 {3-view.visits} 個時段 · 精力 {view.energy} 點</p>
      {!!p.annual.length&&<Options question="年度重點 · 擇一" items={p.annual} busy={locked} choose={choose}/>}
      {!!p.projects.length&&<Options question="重大專案 · 擇一會商" items={p.projects} busy={locked} choose={choose}/>}
      {!!p.inspect.length&&<>
        <h3>在辦專案 · 逐案督辦</h3>
        <Options items={p.inspect} busy={locked} choose={choose}/>
      </>}
    </>}
    {!!p.history.length&&<>
      <h3>施政與交接紀錄</h3>
      <Facts facts={p.history}/>
    </>}
  </div>
}
function CoordinationBook({view,act,busy,close}:Pick<Play,'view'|'act'|'busy'>&{close:()=>void}){
  const c=view.coordination
  const locked=busy||!!view.decision||!view.active||view.confined||view.ended
  async function choose(key:string){
    if(locked||!await act({type:'directive',key}))return
    close()
    window.scrollTo(0,0)
  }
  return <div className="st-province-book">
    {c.role&&<h3>{c.role}</h3>}
    {c.advice&&<p className="st-muted">{c.advice}</p>}
    <Facts facts={c.brief}/>
    {!!c.options.length&&<>
      <h3>本期可辦事項</h3>
      <p className="st-muted">{view.decision?'請先答覆「'+view.decision.title+'」。':
        '尚餘 '+(3-view.visits)+' 個時段 · 精力 '+view.energy+' 點'}</p>
      <Options items={c.options} busy={locked} choose={choose}/>
    </>}
    {!!c.history.length&&<>
      <h3>協調與交接紀錄</h3>
      <Facts facts={c.history}/>
    </>}
  </div>
}
export function Policy({view,act,busy}:Play){
  const linked=location.hash==='#career/desk/policy'
  const fromBrief=location.hash==='#career/desk/coordination'
  const {policy:a,province:p,coordination:c}=view
  const archive=!!(a.history.length||a.cases.length)
  const readOnly=c.central||view.centralOnly||a.inspection||!view.active
  const hasFiles=!!(c.brief.length||c.options.length||c.history.length)
  const coordinated=hasFiles||!a.inspection&&(c.central||!!c.role)
  // 往來簿中的任期承諾指向原卷。調入中央後，仍應打開該提案的交接紀錄。
  const [book,show]=useState<'policy'|'province'|'coordination'|undefined>(
    linked&&(!readOnly||archive)?'policy':fromBrief&&hasFiles?'coordination':undefined)
  const running=a.history.find(m=>m.current&&m.status!=='退回')
  const close=()=>{
    show(undefined)
    if(linked||fromBrief)location.replace('#career/desk')
  }
  if(view.centralOnly&&!archive&&!hasFiles&&!p.history.length)return null
  return <section className="st-policy">
    {a.inspection&&view.active&&<>
      <div className="st-between">
        <h2><Landmark/>紀檢監察</h2>
        <a className="st-policy-open" href="#career/discipline/career">查看訓練與分工<ChevronRight/></a>
      </div>
      <p>{a.role}</p>
      <p className="st-muted">{a.advice}</p>
      {view.duty.career.post?.qualified&&<a className="st-text" href="#career/discipline/work">查看承辦卷宗<ChevronRight/></a>}
    </>}
    {!readOnly&&<>
      <div className="st-between"><h2><Landmark/>任期目標</h2><button type="button" disabled={busy} className="st-policy-open"
        onClick={()=>show('policy')}>{a.blocked?'查看卷宗':'擬定目標'}<ChevronRight/></button></div>
      {running?<><p>{running.name} · {running.status}</p>
        <div className="st-term-meter"><progress aria-label="任期目標進度" value={running.progress} max={100}/>{running.progress}%</div>
        <small>{running.period}</small></>:<p className="st-muted">{a.role} · {a.blocked||a.advice}</p>}
    </>}
    {view.active&&coordinated&&<div className={c.central?'st-coordination':'st-coordination st-local-coordination'}>
      <div className="st-between">
        <h2><Landmark/>{c.central?'部門協調':'政策協調'}</h2>
        {hasFiles&&<button type="button" className="st-policy-open" aria-haspopup="dialog" disabled={busy}
          onClick={()=>show('coordination')}>{c.options.length?'查看事項':'查閱紀錄'}<ChevronRight/></button>}
      </div>
      {c.central&&c.agency&&!c.role.startsWith(c.agency)&&<strong>{c.agency}</strong>}
      {c.role&&<p>{c.role}</p>}
      {c.advice&&<p className="st-muted">{c.advice}</p>}
      {book==='coordination'&&<Modal title={c.central?(c.agency||'中央機關')+' · 部門協調':'政策協調'} close={close}>
        <CoordinationBook view={view} act={act} busy={busy} close={close}/>
      </Modal>}
    </div>}
    {readOnly&&archive&&<button type="button" className="st-text" aria-haspopup="dialog" disabled={busy}
      onClick={()=>show('policy')}>查閱地方施政舊卷<ChevronRight/></button>}
    {view.active&&(p.role||!!p.history.length)&&<div className="st-province-entry">
      <button type="button" className="st-policy-open" aria-haspopup="dialog" disabled={busy} onClick={()=>show('province')}>
        {p.role?'省級施政':'省級專案紀錄'}<ChevronRight/>
      </button>
      {p.role&&<>
        <strong>{p.role}</strong>
        <p className="st-muted">{p.advice}</p>
      </>}
      {book==='province'&&<Modal title={p.role?'省級施政':'省級專案紀錄'} close={close}>
        <ProvinceBook view={view} act={act} busy={busy} close={close}/>
      </Modal>}
    </div>}
    {book==='policy'&&(!readOnly||archive)&&<Modal title={readOnly?'地方施政舊卷':'施政簿 · '+a.role} close={close}>
      {readOnly?<Archive policy={a}/>:<div className="st-policy-desk">
        {linked&&<Archive policy={a}/>}
        <p>{a.advice}</p>
        {a.members.length>0&&<details className="st-term-file">
          <summary>本期議事成員 <span>{a.members.length} 人</span></summary>
          <Facts facts={a.members.map(p=>({label:p.name,value:p.post}))}/>
        </details>}
        {a.blocked?a.blocked!==a.advice&&<p className="st-muted">{a.blocked}</p>:<Proposal policy={a} act={act} busy={busy} close={close}/>}
        {!linked&&<Archive policy={a}/>}
      </div>}
    </Modal>}
  </section>
}
