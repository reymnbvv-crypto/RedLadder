import {createContext,useContext,useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,ArrowUpRight,BookOpen,BriefcaseBusiness,ChevronDown,ChevronRight,Columns2,Handshake,House,Newspaper,Scale,Users,X} from 'lucide-react'
import {balance,yuan} from '../../../packages/career/api.ts'
import type {Action,Fact,Officer,Option,RecordLine,Request,Result,View} from '../../../packages/career/api.ts'

export const tabs=[
  ['desk','辦公桌',BriefcaseBusiness],['team','人事',Users],['family','家庭',House],['ties','往來',Handshake],
  ['discipline','紀律',Scale],['life','履歷',BookOpen],['journal','紀事',Newspaper]
] as const
export type Area=typeof tabs[number][0]
export type Page=Area|'start'|'files'|'new'|'samples'
export type Session={
  data:Result
  busy:boolean
  run:(request:Request,panel?:Page,success?:string)=>Promise<Result|undefined>
}
export type Play=Session & {
  receipt?:{action:Action;text:string;cost:string}
  view:View
  act:(action:Action,success?:string)=>Promise<boolean>
  inspect:(id:number)=>void
  forward:(span:number|'餘生')=>void
  readCentral:()=>void
}
export const url=(page:Page)=>page==='start'?'#career':'#career/'+page
export const base=import.meta.env.BASE_URL
export const amount=yuan
export const numbers=(first:number,last:number)=>Array.from({length:last-first+1},(_,i)=>i+first)
export const showIntent=(view:View)=>view.active&&!view.confined&&!view.ended&&view.intent.options.length>0
// 只讀執行後仍有權看到的回執。主動支出以同一次指令實際消耗的差額為準。
export function outcome(before:View,next:View,action:Action,confirmation?:string){
  if(before.t!==next.t||!['finance','relative','case','right','oversight','inspectionCareer','patrol','deal','dispute','visit','plan','priority','bloc','asset','business','ventures','exit','vitality','legacy','estate'].includes(action.type))return
  const used=next.visits-before.visits
  const spent=before.energy-next.energy
  const changes=(['personal','joint','debt'] as const).filter(key=>before.finance[key]!==next.finance[key])
    .map(key=>balance(({personal:'本人帳',joint:'共同帳',debt:'共同負債'})[key],before.finance[key],next.finance[key],'元'))
  const cost=(used>0?'用去 '+used+' 個時段':'不占時段')+' · '+(spent>0?'用去 '+spent+' 點精力':spent<0?'回復 '+(-spent)+' 點精力':'不耗精力')+
    ' · 尚餘 '+(3-next.visits)+' 個時段 · 精力 '+next.energy+' 點'+(changes.length?'。'+changes.join('、'):'')
  let text=next.log.length>before.log.length||next.briefing!==before.briefing?next.briefing:confirmation
  if(action.type==='priority')text=next.briefing
  if(action.type==='plan'){
    const first=next.relations.orders.find(o=>o.priority)
    text='已更新半月日程 · '+next.schedule.join(' ／ ')+'。'+
      (next.pursuits.length?'持續委託 '+next.pursuits.join('、')+'。':'')+
      (first?'主持時段優先辦理「'+first.title+'」。':'')
  }
  if(action.type==='oversight'&&action.mode==='申請迴避'&&!next.duty.files.some(f=>f.id===action.file))
    text='已登記迴避，交回本案閱卷和處理權。'
  if(action.type==='ventures'||action.type==='exit'||action.type==='vitality'||action.type==='estate'||action.type==='legacy'){
    const rows=next[action.type].records
    if(rows.length>before[action.type].records.length)text=rows.at(-1)?.text??text
  }
  if(!text)return
  return {action,text,cost}
}
export function Receipt({play,match,follow}:{play:Play;match:(action:Action)=>boolean;follow?:string}){
  const {receipt}=play
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(ref.current&&!play.busy)ref.current.scrollIntoView({block:'nearest'})
  },[receipt])
  if(!receipt||!match(receipt.action))return null
  return <div className="st-receipt" ref={ref} role="status">
    <strong>{receipt.text}</strong>
    <small>{receipt.cost}</small>
    {follow&&<small>{follow}</small>}
  </div>
}

export function Back({active}:{active?:boolean}){
  return <a className="st-text" href={active?url('desk'):url('start')}><ArrowLeft/>{active?'返回本局':'回到封面'}</a>
}
export function Select<T extends string|number>({label,value,options,format=String,onChange,disabled=false,describedBy}:{
  label:string;value:T;options:readonly T[];format?:(v:T)=>string;onChange:(v:T)=>void;disabled?:boolean;describedBy?:string
}){
  const id=useId()
  return <label className="st-input" htmlFor={id}><span>{label}</span>
    <span><select id={id} value={value} aria-label={label} aria-describedby={describedBy} onChange={e=>onChange(options[e.target.selectedIndex])} disabled={disabled}>
      {options.map(v=><option key={v} value={v}>{format(v)}</option>)}
    </select><ChevronDown/></span>
  </label>
}
export function Facts({facts}:{facts:Fact[]}){
  if(!facts.length)return null
  return <dl className="st-facts">{facts.map((f,i)=><div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
}
// 比較和確認只讀本次已送達的方案。所有入口保留完整行動描述及限制。
const ordinal=(i:number)=>'甲乙丙丁戊己庚辛壬癸'[i]||String(i+1)
const fields=[
  ['detail','做法','st-detail'],['condition','依據','st-condition'],['cost','支出','st-cost'],
  ['income','所得','st-income'],['forecast','預期','st-forecast'],['next','後續','st-next'],
  ['risk','風險','st-risk'],['disabled','暫不可選','st-alert']
] as const
function confirmText(o:Option){
  return o.confirm||(/^contact-.+-yes$/.test(o.id)?'答應後即記下雙方約定。事後拒絕或退款，仍保留已作的承諾。':undefined)
}
function Consequences({o}:{o:Option}){
  return fields.map(([key,label,style])=>o[key]&&<small key={key} className={style}>
    {key!=='detail'&&<b>{label}</b>}
    {key==='cost'&&o.cost?.includes(' · ')?<span className="st-payments">
      {o.cost.split(' · ').map((part,i)=><span key={i}>{i>0&&<span> · </span>}{part}</span>)}
    </span>:o[key]}
  </small>)
}

// 切換到已在另一欄的方案時對調兩欄。改變視窗寬度仍保留原來比對的一對。
function Comparison({items,close}:{items:Option[];close:()=>void}){
  const [narrow]=useState(()=>window.matchMedia('(max-width:840px)'))
  const [size,resize]=useState(narrow.matches?2:3)
  useEffect(()=>{
    const sync=()=>resize(narrow.matches?2:3)
    sync()
    narrow.addEventListener('change',sync)
    return ()=>narrow.removeEventListener('change',sync)
  },[narrow])
  const [order,change]=useState(()=>items.map((_,i)=>i))
  const shown=order.slice(0,size),canSwap=shown.length<items.length
  const heading=(i:number)=>ordinal(i)+'　'+items[i].title
  const rows=[...fields,['confirm','答覆前確認','st-alert']] as const
  function swap(col:number,index:number){
    const next=[...order]
    next[order.indexOf(index)]=order[col]
    next[col]=index
    change(next)
  }
  return <>
    <table className="st-comparison" aria-label="方案比較">
      <caption>{canSwap?'點選欄首可換方案。':''}比較時不會送出答覆。</caption>
      <thead><tr>{shown.map((i,col)=><th key={col} scope="col" aria-label={heading(i)}>
        {canSwap?<label><span aria-hidden="true">{heading(i)}</span><ChevronDown aria-hidden="true"/>
          <select name={'comparison'+col} aria-label={'比較第 '+(col+1)+' 欄'} value={i} onChange={e=>swap(col,Number(e.target.value))}>
            {items.map((item,j)=><option key={item.id} value={j}>{heading(j)}</option>)}
          </select>
        </label>:<span>{heading(i)}</span>}
      </th>)}</tr></thead>
      {rows.map(([key,label,style])=>{
        const values=shown.map(i=>key==='confirm'?confirmText(items[i]):items[i][key])
        if(!values.some(Boolean))return null
        return <tbody key={key} className={style}>
          <tr><th scope="rowgroup" colSpan={shown.length}>{label}</th></tr>
          <tr>{values.map((v,col)=><td key={col}>
            {v&&(key==='cost'||key==='income'||key==='forecast')?
              v.split(' · ').map((part,index)=><div key={index}>{part}</div>):v||'—'}
          </td>)}</tr>
        </tbody>
      })}
    </table>
    <button type="button" className="st-text st-compare-return" onClick={close}><ArrowLeft/>回到答覆選項</button>
  </>
}

export function Options({items,choose,busy,question}:{items:Option[];question?:string;choose:(id:string)=>void;busy:boolean}){
  const prefix=useId()
  const [review,ask]=useState<Option>()
  const current=items.find(o=>o===review&&!o.disabled)
  const [comparing,compare]=useState(false)
  const toggle=useRef<HTMLButtonElement>(null)
  function close(){
    compare(false)
    toggle.current?.focus({preventScroll:true})
    toggle.current?.scrollIntoView({block:'nearest'})
  }
  function select(o:Option){
    if(confirmText(o))ask(o)
    else choose(o.id)
  }
  const showToggle=!!question&&items.length>1
  const trends=question&&items.some(o=>o.forecast&&/[↑↓]/.test(o.forecast))
  return <>{question&&<div className="st-choice-head">
    <h3 className="st-question">{question}</h3>
    {showToggle&&<button type="button" className="st-text st-compare-toggle" ref={toggle}
      aria-label={comparing?'返回選項':'比較方案'} aria-expanded={comparing} aria-controls={prefix} onClick={()=>comparing?close():compare(true)}
      onKeyDown={e=>{if(comparing&&e.key==='Escape')close()}}>
      {comparing?<><ArrowLeft/>返回<span>選項</span></>:<><Columns2/>比較<span>方案</span></>}
    </button>}
  </div>}
    {showToggle&&comparing?<div id={prefix} onKeyDown={e=>{if(e.key==='Escape')close()}}>
      <Comparison items={items} close={close}/>
    </div>:<div className="st-choices" id={prefix}>{items.map((o,i)=><button type="button" key={o.id} onClick={()=>select(o)} aria-label={o.title}
      aria-haspopup={confirmText(o)?'dialog':undefined} aria-describedby={prefix+i} disabled={busy||!!o.disabled}>
      <span aria-hidden="true">{ordinal(i)}</span>
      <span><strong>{o.title}</strong><span id={prefix+i}><Consequences o={o}/></span></span>
      <ChevronRight/></button>)}</div>}
    {trends&&<p className="st-trend-note">預期中 ↑ 表示上升，↓ 表示下降，雙箭頭代表變化較大。</p>}
    {current&&<Modal title={current.title} close={()=>ask(undefined)}>
      <div className="st-confirm-selection"><Consequences o={current}/></div>
      <p className="st-alert">{confirmText(current)}</p>
      <div className="st-actions">
        <button className="st-quiet" onClick={()=>ask(undefined)}>返回考慮</button>
        <button className="st-primary" disabled={busy} onClick={()=>{ask(undefined);choose(current.id)}}>確認答覆</button>
      </div>
    </Modal>}</>
}
// showModal 會使視窗外的提示不可操作。只顯示此次開啟之後收到的錯誤。
export const ModalError=createContext<{message:string}|undefined>(undefined)
export function Modal({children,close,title}:{children:ReactNode;close:()=>void;title:string}){
  const ref=useRef<HTMLDialogElement>(null)
  const error=useContext(ModalError),previous=useRef(error)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    const prev=document.documentElement.style.overflow
    document.documentElement.style.overflow='hidden'
    return ()=>{dialog.close();document.documentElement.style.overflow=prev}
  },[])
  return <dialog className="st-modal" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===ref.current)close()}}>
    <div><div className="st-modal-head"><h2>{title}</h2>
      <button type="button" aria-label="關閉" onClick={close}><X/></button>
      {error&&error!==previous.current&&<div className="st-modal-error" role="alert">{error.message}</div>}</div>
      <div className="st-modal-content">{children}</div>
    </div></dialog>
}
export function Timeline({lines,inspect,take=12,empty='目前尚無紀錄。'}:{
  lines:RecordLine[];inspect?:Play['inspect'];take?:number;empty?:string
}){
  const [count,more]=useState(take)
  return <div className="st-timeline">
    {!lines.length&&<p className="st-muted">{empty}</p>}
    {lines.slice(0,count).map((line,i)=><div key={i}><div>
      <time>{line.date}</time><span>{line.kind}</span></div><p>{line.text}
      {line.source?.startsWith('https://github.com/')&&<a className="st-text" href={line.source} target="_blank" rel="noreferrer">查報刊索引<ArrowUpRight/></a>}
      {inspect&&line.person!=null&&<button className="st-text" type="button" onClick={()=>inspect(line.person!)}>查閱人物<ArrowUpRight/></button>}</p>
    </div>)}
    {lines.length>count&&<button className="st-quiet" onClick={()=>more(c=>c+take)}>顯示較早紀錄 · 尚有 {lines.length-count} 筆 <ChevronDown/></button>}
  </div>
}
export function Contact({person,inspect,disabled}:{person:Officer;inspect:Play['inspect'];disabled?:boolean}){
  return <button type="button" className="st-contact" disabled={disabled} onClick={()=>inspect(person.id)}>
    <span>{person.name.slice(0,1)}</span><span><strong>{person.name}</strong> <small>{person.age} 歲　{person.relation}</small>
    <span>{[person.place,person.post,person.grade].filter(Boolean).join(' · ')}</span></span><ChevronRight/>
  </button>
}
