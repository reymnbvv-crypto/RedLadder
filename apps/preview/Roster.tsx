import {useState} from 'react'
import { BookOpenCheck } from 'lucide-react'
import { roll } from '../../packages/domain/index.ts'
import {committeeEvents,eventSources} from '../../packages/domain/events.ts'
import { db,person,termTitle,Filter,Badge,Head,Empty,PersonLink,SourceLink,matchesPerson } from './shared.tsx'

export function Roster({initial,q0}:{initial:string;q0:string}){
  const [term,change]=useState(initial==='19'?19:20)
  const [stage,choose]=useState(initial==='after'?'遞補':initial==='attendance'?'出席':'當選')
  const after=stage==='遞補'
  const toggle=(v:boolean)=>choose(v?'遞補':'當選')
  const [filter,show]=useState(initial==='after'?'遞補':'全部')
  const [q,set]=useState(q0)
  const [page,go]=useState(0)
  const events=committeeEvents(db).filter(e=>e.term===term)
  const event=events.find(e=>e.kind===stage)!
  const day=event.when
  const attendance=events.find(e=>e.kind==='出席')
  const list=roll(db,term,day)
  const base=list.filter(e=>e.rank==='委員').length
  const rows=list.filter(e=>(filter==='全部'||(filter==='遞補'?!!e.change:filter===e.effective))&&matchesPerson(q,person(e.person)))
  const count=25
  return <>
    <Head title="中央名冊" sub="依當選原序查閱中央委員與候補委員。括註沿用名單中的身分線索。"/>
    <section className="panel">
      <div className="panel-head">
        <div className="tabs">{[20,19].map(t=><button key={t} aria-pressed={term===t}
          onClick={()=>{change(t);go(0);show('全部');toggle(false);set('')}}>{termTitle(t)} · {t===20?2022:2017}</button>)}</div>
        <SourceLink id={'term'+term}/>
      </div>
      <div className="roll-summary"><span>原選委員 <b>{base}</b> 人</span><span>原選候補 <b>{list.length-base}</b> 人</span>
        {attendance&&<span>次日全會出席 {attendance.members} ＋ {attendance.alternates} 人 <SourceLink id={attendance.source} small/></span>}</div>
      {term===20&&<>
        <div className="tabs switch-date">{events.map(e=><button key={e.id} aria-pressed={stage===e.kind}
          onClick={()=>{choose(e.kind);go(0);show('全部')}}>{e.when.replaceAll('-','.')} {e.kind==='當選'?'大會當選':e.kind==='出席'?'一中全會出席':'遞補後'}</button>)}</div>
        <div className="notice"><BookOpenCheck size={18}/>
          <span>{stage==='出席'?'出席統計不改變當選資格。':after?'已套用三筆遞補。':'可比較三中全會的三筆遞補。'}未收齊去職資料，總數僅計原始名單。</span>
          <button className="text-button" onClick={()=>{toggle(true);show('遞補');set('');go(0)}}>只看三人</button>
          {eventSources(db,event).map(id=><SourceLink key={id} id={id} small/>)}
          {event.kind!=='遞補'&&<SourceLink id="plenum" small/>}</div>
      </>}
      <div className="panel-head toolbar"><div className="tabs">
        {['全部','委員','候補委員',...(after?['遞補']:[])].map(k=><button key={k} aria-pressed={filter===k}
          onClick={()=>{show(k);go(0)}}>{k}</button>)}</div>
        <Filter q={q} onChange={v=>{set(v);go(0)}} placeholder="搜尋姓名或括註"/>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>原序</th><th>姓名與括註</th><th>當選資格</th><th>{term===20&&after?'套用遞補':'人物編號'}</th></tr></thead>
        <tbody>{rows.slice(page*count,(page+1)*count).map(e=><tr key={e.id}>
          <td>{e.position}</td><td><PersonLink id={e.person}/></td>
          <td>{e.rank}</td><td>{after?(e.change?<Badge tone="red">遞補為委員</Badge>:e.effective):e.person}</td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length&&<Empty/>}
      <div className="pager">
        <span>共 {rows.length} 筆</span>
        <button disabled={!page} onClick={()=>go(page-1)}>上一頁</button>
        {page+1} / {Math.max(1,Math.ceil(rows.length/count))}
        <button disabled={(page+1)*count>=rows.length} onClick={()=>go(page+1)}>下一頁</button>
      </div>
    </section>
  </>
}
