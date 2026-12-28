import {FileSignature,GitBranch,Landmark,Library,MapPin,Shuffle,TableProperties,UsersRound} from 'lucide-react'
import {useState} from 'react'
import {officeAt,seatOf} from '../../packages/domain/offices.ts'
import {nameOf,explainOutcome,type Session} from '../../packages/runtime/replay.ts'
import {Badge} from './shared.tsx'

function Side({session:s,label,baseline=false}:{session:Session;label:string;baseline?:boolean}){
  const name=(id?:string|null)=>nameOf(s.book,id)
  const local=!s.file.signer
  const slot=officeAt(s.book,local?'chief':'mayor',s.time.day)
  const who=slot.current[0]?.person
  const agent=slot.agents[0]
  const winner=s.decision?.winner
  const focus=who?name(who):agent?name(agent.person):slot.status
  const served=s.log.find(e=>e.id==='serve')
  const headline=local&&s.log.some(e=>e.id==='credit')?'完成任期':slot.seat.post
  const incumbent=headline==='完成任期'?name(served?.actor):focus
  const row=(title:string,value:string)=><div><dt>{title}</dt><dd>{value}</dd></div>
  const ballot=s.decision?.contender
  return <article className={'sim-side '+(baseline?'original':'alternate')}>
    <div className="side-top"><span>{baseline?'對照局':'本局'}　·　{label}</span>
      <small>{s.procedure?.method??slot.seat.org}</small></div>
    <div className="side-lead">
      <div className="sim-seal">{incumbent.length>3?'缺':incumbent[0]}</div>
      <div><small>{slot.seat.org.slice(0,3)}{headline}{agent?' · 代理收文':''}</small>
        <h2>{incumbent}</h2></div>
      <Badge tone={agent?'ochre':baseline?'jade':'red'}>{local?(served?'到任紀錄':'待到任'):agent?'正職出缺':
        s.installed?s.installed===s.procedure?.original?'原定人選':'接任人改變':slot.status}</Badge>
    </div>
    <dl>{local?<>{row('推薦',s.route?s.supported?'推薦林致遠':'未提出':'待選擇')}
      {row('是否通過',s.appointed===undefined?'尚未審議':s.appointed?'通過':'原定人選')}
      {row('實際到任',served?name(served.actor):'尚未到任')}</>:<>
      {row('新增入圍',!s.selection?'尚未審議':s.selection.list.find(c=>c.changed)?.person?
        name(s.selection.list.find(c=>c.changed)?.person)+(ballot?' · '+s.decision!.votes+' 票':''):'無')}
      {row('正式決定',winner?name(winner)+(s.installed?s.notified?' · 已公布':' · 尚未公布':' · 等待到任'):'尚未決定')}
      {row('下份公文',s.file.recipient?name(s.file.recipient)+' 收到':s.file.owner?name(s.file.owner)+' 可收文':'等候授權')}
    </>}</dl>
    <p>{s.log.at(-1)?.detail??'等待第一次推薦。'}</p>
  </article>
}

function result(s:Session){
  if(!s.selection)return s.log.at(-1)?.detail??'尚未開始任免。'
  const c=s.selection.list.find(o=>o.changed)
  if(!c){
    if(s.settings.equivalent)return '林致遠早已有同等資歷。這次推薦沒有改變入圍條件，沿用原定人選。'
    return (s.route==='noStart'?'推薦通過，但林致遠沒有到任。':s.route==='rejected'?'推薦未獲通過。':'沒有提出推薦。')+'林致遠未取得所需任期，沒有新增人選。'
  }
  const name=nameOf(s.book,c.person)
  const reason=c.person==='player'?'玩家憑既有任期參選。':'林致遠在閩侯任滿三年，取得入圍資格。'
  return reason+(!s.decision?'仍須通過表決。':s.decision.winner===c.person?
    name+'取得過半票數，'+(s.installed?'正式接任。':'等候交接。'):'得票未過半，周明岳仍然勝出。')
}

type Props={act:Session;control:Session;label:string;jump:(id:string)=>void;seed:(n:number)=>void}
export function Compare({act:s,control,label,jump,seed}:Props){
  const [id,pick]=useState('')
  const name=(who?:string)=>who?nameOf(s.book,who):'尚未發生'
  const selected=s.log.find(e=>e.id===id)??s.log.at(-1)
  const different=s.installed&&s.installed!==control.installed
  const parallel=s.log.find(e=>e.id==='parallel')
  const meeting=s.log.find(e=>e.id==='meeting')
  const p=s.procedure
  return <>
    <div className="sim-pair" aria-live="polite">
      <Side session={control} label="未推薦" baseline/>
      <Side session={s} label={label}/>
    </div>
    <div className="sim-reason"><GitBranch size={20}/><strong>{s.installed?different?'接任人改變':'接任人相同':'任免進度'}</strong>
      <span>{result(s)}</span></div>
    <section className="panel sim-flow">
      <div className="panel-head"><h2><FileSignature/>防汛公文的交接紀錄</h2>
        <small>點選步驟回到當時</small></div>
      <div className="file-route">{([
        ['issue','原件簽發',s.file.signer],['receipt','代收附件',s.file.delegate],
        ['assume','接管未辦',s.installed],['review','覆核原件',s.file.reviewer]
      ] as const).map(([id,title,who])=><button key={id} onClick={()=>jump(id)}>
        <time>{s.log.find(e=>e.id===id)?.day.slice(5).replace('-',' / ')??'—'}</time>
        <span>{title}</span><b>{name(who)}</b></button>)}</div>
    </section>
    <section className="panel">
      <div className="panel-head"><h2><UsersRound/>資格與決定</h2><small>測例 · 新增入圍者須超過 50 票</small></div>
      {p&&<p className="sim-law">{p.method}　{seatOf(s.book,p.nominate).org}提名，{seatOf(s.book,p.decide).org}決定。須有完整 {p.years} 年主官任期。</p>}
      {s.selection?<div className="table-wrap"><table className="sim-candidates"><thead>
        <tr>{['人選','符合資格','獲提名','判斷依據','結果'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{s.selection.list.map(c=><tr key={c.person}><td>{name(c.person)}</td>
          <td>{c.qualified?'符合':'未符合'}</td><td>{c.nominated?'是':'否'}</td>
          <td>{c.reason}</td><td><Badge tone={!c.admitted?'gray':c.changed?'red':'jade'}>{!c.admitted?'未入圍':
            s.decision?.winner===c.person?s.installed?'已接任':'當選':s.decision?'未當選':'已入圍'}</Badge></td></tr>)}</tbody>
      </table></div>:<button className="text-button" onClick={()=>jump('nominate')}>前往 6 月 7 日查驗資格 →</button>}
    </section>
    <div className="sim-lower">
      <section className="panel">
        <div className="panel-head"><h2><Library/>追查本局原因</h2>
          <select aria-label="要追查的結果" value={selected?.id??''} onChange={e=>pick(e.target.value)}>
            {s.log.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></div>
        {!selected&&<p>尚無已生效事件。</p>}
        {selected&&<ol className="trace">{explainOutcome(s,selected.id).map(e=>
          <li key={e.id}><button onClick={()=>{pick('');jump(e.id)}}>{e.day}　{e.title}</button>
          <p>{e.detail}</p></li>)}</ol>}
      </section>
      <div>
        <section className="panel sim-fixed"><h2><MapPin/>不受影響的事件</h2>
          <h3><Landmark size={17}/>河北 · 石家莊市長</h3>
          <p>{parallel?parallel.day+'　兩局均由'+name(parallel.actor)+'接任。':'尚未發生'}</p>
          <h3><TableProperties size={17}/>福建 · 防汛會議</h3>
          <p>{meeting?meeting.day+'　會期相同。對照局由'+name(control.log.find(e=>e.id==='meeting')?.actor)+'主持，本局由'+name(meeting.actor)+'主持。':'尚未召開'}</p>
        </section>
        <section className="panel sim-fixed"><h2><Shuffle/>人際反應</h2>
          <p>本局反應為「{s.reaction}」。兩局使用相同的人際種子，換一個種子可檢查任免結果。</p>
          <button className="text-button" onClick={()=>seed((s.settings.seed+1)%1000000)}>更換種子　{String(s.settings.seed).padStart(3,'0')} →</button>
        </section>
      </div>
    </div>
  </>
}
