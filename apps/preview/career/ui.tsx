import {createContext,useContext,useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,ArrowUpRight,BookOpen,BriefcaseBusiness,ChevronDown,ChevronRight,Handshake,House,Newspaper,Scale,Users,X} from 'lucide-react'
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
}
export const url=(page:Page)=>page==='start'?'#career':'#career/'+page
export const base=import.meta.env.BASE_URL
export const amount=yuan
export const numbers=(first:number,last:number)=>Array.from({length:last-first+1},(_,i)=>i+first)
// 只讀執行後仍有權看到的回執。主動支出以同一次指令實際消耗的差額為準。
export function outcome(before:View,next:View,action:Action,confirmation?:string){
  if(before.t!==next.t||!['finance','relative','case','right','oversight','inspectionCareer','patrol','deal','visit','bloc','asset','business','ventures','exit','vitality','legacy','estate'].includes(action.type))return
  const used=next.visits-before.visits
  const spent=before.energy-next.energy
  const changes=(['personal','joint','debt'] as const).filter(key=>before.finance[key]!==next.finance[key])
    .map(key=>balance(({personal:'本人帳',joint:'共同帳',debt:'共同負債'})[key],before.finance[key],next.finance[key],'元'))
  const cost=(used>0?'用去 '+used+' 個時段':'不占時段')+' · '+(spent>0?'用去 '+spent+' 點精力':spent<0?'回復 '+(-spent)+' 點精力':'不耗精力')+
    ' · 尚餘 '+(3-next.visits)+' 個時段 · 精力 '+next.energy+' 點'+(changes.length?'。'+changes.join('、'):'')
  let text=next.log.length>before.log.length||next.briefing!==before.briefing?next.briefing:confirmation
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
export function Select<T extends string|number>({label,value,options,format=String,onChange,disabled=false}:{
  label:string;value:T;options:readonly T[];format?:(v:T)=>string;onChange:(v:T)=>void;disabled?:boolean
}){
  return <label className="st-input"><span>{label}</span>
    <span><select value={value} aria-label={label} onChange={e=>onChange(options[e.target.selectedIndex])} disabled={disabled}>
      {options.map(v=><option key={v} value={v}>{format(v)}</option>)}
    </select><ChevronDown/></span>
  </label>
}
export function Facts({facts}:{facts:Fact[]}){
  if(!facts.length)return null
  return <dl className="st-facts">{facts.map((f,i)=><div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
}
function Consequences({o}:{o:Option}){
  return <>
    <small>{o.detail}</small>
    {o.condition&&<small className="st-condition"><b>依據</b>　{o.condition}</small>}
    {o.cost&&<small className="st-cost"><b>支出</b>　{o.cost}</small>}
    {o.income&&<small className="st-income"><b>所得</b>　{o.income}</small>}
    {o.forecast&&<small className="st-forecast"><b>預期</b>　{o.forecast}</small>}
    {o.next&&<small className="st-next"><b>後續</b>　{o.next}</small>}
    {o.risk&&<small className="st-risk"><b>風險</b>　{o.risk}</small>}
    {o.disabled&&<small className="st-alert"><b>暫不可選</b>　{o.disabled}</small>}
  </>
}
export function Options({items,choose,busy,question}:{items:Option[];question?:string;choose:(id:string)=>void;busy:boolean}){
  const prefix=useId()
  const [review,ask]=useState<Option>()
  const current=items.find(o=>o===review&&!o.disabled)
  const needsReview=(o:Option)=>!!o.confirm||/^contact-.+-yes$/.test(o.id)
  function select(o:Option){
    if(needsReview(o))ask(o)
    else choose(o.id)
  }
  return <>{question&&<h3 className="st-question">{question}</h3>}<div className="st-choices">{items.map((o,i)=><button type="button" key={o.id} onClick={()=>select(o)} aria-label={o.title}
    aria-haspopup={needsReview(o)?'dialog':undefined} aria-describedby={prefix+i} disabled={busy||!!o.disabled}>
    <span aria-hidden="true">{'甲乙丙丁戊己庚辛壬癸'[i]||i+1}</span>
    <span><strong>{o.title}</strong><span id={prefix+i}><Consequences o={o}/></span></span>
    <ChevronRight/></button>)}</div>
    {current&&<Modal title={current.title} close={()=>ask(undefined)}>
      <div className="st-confirm-selection"><Consequences o={current}/></div>
      <p className="st-alert">{current.confirm??'答應後即記下雙方約定。事後拒絕或退款，仍保留已作的承諾。'}</p>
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
