import {useState} from 'react'
import {BookMarked,Gavel,Landmark,MessageSquareText,Signature} from 'lucide-react'
import type {RightAction} from '../../../packages/career/justice.ts'
import {Modal,Options,Receipt,Select,Timeline,type Play} from './ui.tsx'
import {pendingReply} from './Worklist.tsx'
import './hearing.css'

type Entry=Play['view']['justice'][number]
type Request={title:string;detail:string;action:RightAction}
function Answer({row,view,busy,act}:{row:Entry}&Pick<Play,'view'|'busy'|'act'>){
  const [topic,pick]=useState(0)
  const [index,select]=useState(0)
  const [ask,confirm]=useState<Request|null>(null)
  const {file,round,revision}=row
  const base={type:'right' as const,file,round,revision}
  const items=row.topics
  const subject=items[topic]??items[0]
  const option=subject?.options[index]??subject?.options[0]
  const action=(mode:RightAction['mode'],index?:number):RightAction=>({...base,mode,index})
  const response=async(q:RightAction)=>{
    if(await act(q,'已登記本人意見及回覆')){confirm(null);select(0)}
  }
  const submit=()=>{
    const q={...action('陳述',subject.options.indexOf(option)),topic:items.indexOf(subject)}
    if(option.confirm)confirm({title:'確認本人陳述',detail:option.description+' 此項陳述將隨卷保存。',action:q})
    else void response(q)
  }
  return <>
    {subject&&<section className="st-sheet">
      <h2><MessageSquareText/>逐項申辯</h2>
      <p className="st-muted">可分次送出，已交意見逐筆保留。送交審理前請核對答覆。</p>
      {items.length>1&&view.start.difficulty!=='寫實'&&<div className="st-note">
        <b>已送達 {items.length-1} 項爭點</b>　共 {items.reduce((n,d)=>n+d.detail.length,0)} 件可供核對。
        {view.start.difficulty==='寬鬆'&&<>
          <p>先核對承辦分工，再按爭點逐件檢查。收件日和當時的任職日期可能不同。</p>
          <ol>{items.slice(1).map((d,i)=><li key={i}>
            <button className="st-text" type="button" aria-pressed={d===subject}
              onClick={()=>{pick(i+1);select(0)}}>{d.title}（{d.detail.length} 件）</button>
            {d.options.some(o=>o.label==='提交本人取得的材料')&&' · 本人有材料可提交'}
          </li>)}</ol>
        </>}
      </div>}
      <Select label="選擇爭點" value={items.indexOf(subject)} options={items.map((_,i)=>i)}
        format={i=>items[i].title} onChange={n=>{pick(n);select(0)}}/>
      <div className="st-proof">{subject.detail.map((text,i)=><p key={i}>{text}</p>)}</div>
      {option?<><Select label="本人意見" value={subject.options.indexOf(option)} options={subject.options.map((_,i)=>i)}
        format={i=>subject.options[i].label} onChange={select}/>
        <p>{option.description}</p>
        <button className="st-primary" disabled={busy} onClick={submit}>提出這項意見</button></>:
        <p className="st-note">這一項沒有其他可提出的意見。</p>}
      {row.offer&&<button className="st-quiet" disabled={busy} onClick={()=>confirm({
        title:'主動繳回',detail:'由本人可用餘額繳回 '+row.offer+'。這筆款項另記收據，仍須依原始事實審理。',action:action('主動繳回')
      })}>主動繳回 {row.offer}</button>}
    </section>}
    {!!row.replies.length&&<section className="st-sheet">
      <h2><Signature/>申辯與答覆</h2>
      <Timeline lines={row.replies.toReversed()}/>
    </section>}
    {(row.amounts.length>0||row.indictment)&&<section className="st-sheet">
      <h2><BookMarked/>涉案金額</h2>
      {row.indictment&&<p className="st-note">{row.indictment}</p>}
      {row.amounts.map((a,i)=><details key={i}>
        <summary>{a.when} · 原給付 {a.paid}</summary>
        <p>線索涉及 {a.discovered}，原件核實 {a.proved}。</p>
        <p>處理決定認定 {a.recognized} · 起訴計入 {a.included}</p>
      </details>)}
      <p className="st-muted">限本輪已送達的本人材料。同一給付按原件列一次，退還及追繳另計。</p>
    </section>}
    {row.decision&&<section className="st-sheet">
      <h2><Landmark/>處理決定</h2>
      <p className="st-note">{row.decision}</p>
      {row.reasons.map((r,i)=><p key={i}>{r}</p>)}
      {!!row.basis.length&&<details><summary>處理依據</summary>{row.basis.map((line,i)=><p key={i}>{line}</p>)}</details>}
      {row.remedies.map(r=><div className="st-remedy" key={r.number}>
        <strong>{r.description}</strong>
        <p>{r.status}</p>
        {r.canApply&&<>
          <button className="st-primary" disabled={busy} onClick={()=>void response(action('提出救濟',r.number))}>提出申請</button>
          <button className="st-quiet" disabled={busy} onClick={()=>confirm({title:'不申請這一項救濟',
            detail:'這次將不再提出'+r.description+'。其他程序分別辦理。',action:action('不申請',r.number)})}>不申請本項</button>
        </>}
      </div>)}
      {row.receipts.map((t,i)=><p className="st-remedy" key={i}>{t.label}
        <button className="st-quiet" disabled={busy||!t.allow} onClick={()=>confirm({title:'繳納未清款項',
          detail:t.label+'。以本人現有餘額繳納，差額另列。',action:action('繳納',i)})}>以本人餘額繳納</button>
      </p>)}
    </section>}
    {!!row.rulings.length&&<section className="st-sheet">
      <h2><Gavel/>裁判紀錄</h2>
      <Timeline lines={row.rulings.toReversed()}/>
      <p className="st-muted">刑事裁判與原處理分列。尚在上訴期或未完成覆核的裁判，請續查送達紀錄。</p>
    </section>}
    {ask&&<Modal title={ask.title} close={()=>confirm(null)}>
      <p>{ask.detail}</p>
      <button className="st-primary" disabled={busy} onClick={()=>void response(ask.action)}>本人確認</button>
      <button className="st-quiet" disabled={busy} onClick={()=>confirm(null)}>再核對</button>
    </Modal>}
  </>
}
export function Hearing({file,...props}:Play&{file:string}){
  const {view,busy,act}=props
  const row=view.justice.find(r=>r.file===file)
  const decision=pendingReply(view,file)
  return <div className="st-grid st-hearing">
    <Receipt play={props} match={a=>a.type==='right'&&a.file===file}/>
    {row&&<Answer key={file+'-'+row.round} row={row} {...props}/>}
    {decision&&<section className="st-sheet st-answer">
      <h2><BookMarked/>辦公桌待答覆</h2>
      <h3>{decision.title}</h3>
      <p>{decision.body}</p>
      {decision.facts.map((f,i)=><p key={i} className="st-note">{f.label}　{f.value}</p>)}
      <Options question={decision.event?.question} items={decision.options} busy={busy} choose={id=>void act({type:'choose',id})}/>
    </section>}
  </div>
}
