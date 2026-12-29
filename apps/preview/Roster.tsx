import {useState} from 'react'
import { BookOpenCheck } from 'lucide-react'
import { roll } from '../../packages/domain/index.ts'
import {committeeEvents,eventSources} from '../../packages/domain/events.ts'
import { db,person,termTitle,chineseNumber,Filter,Badge,Head,Empty,PersonLink,SourceLink,matchesPerson } from './shared.tsx'

export function Roster({initial,q0}:{initial:string;q0:string}){
  const calendar=committeeEvents(db)
  const elections=calendar.filter(e=>e.kind==='當選').reverse()
  const [selected,choose]=useState(()=>{
    if(!initial)return elections[0]?.id
    if(initial==='after'||initial==='attendance')return calendar.findLast(e=>e.kind===(initial==='after'?'遞補':'出席'))?.id
    if(initial.startsWith('event-'))return initial.slice(6)
    return elections.find(e=>String(e.term)===initial)?.id
  })
  const [filter,show]=useState(initial==='after'?'遞補':'全部')
  const [q,set]=useState(q0)
  const [page,go]=useState(0)
  const event=calendar.find(e=>e.id===selected)
  if(!event)return <Empty>沒有對應的屆次或程序紀錄。</Empty>
  const term=event.term
  const election=elections.find(e=>e.term===term)!
  const events=calendar.filter(e=>e.term===term)
  const lastReplacement=events.findLast(e=>e.kind==='遞補')
  const after=events.some(e=>e.kind==='遞補'&&e.when<=event.when)
  const day=event.when
  const attendance=event.kind==='出席'?event:events.find(e=>e.kind==='出席')
  const list=roll(db,term,day)
  const base=list.filter(e=>e.rank==='委員').length
  const replaced=lastReplacement?roll(db,term,lastReplacement.when).filter(e=>e.change).length:0
  const rows=list.filter(e=>(filter==='全部'||(filter==='遞補'?!!e.change:filter===e.effective))&&matchesPerson(q,person(e.person)))
  const count=25
  return <>
    <Head title="中央名冊" sub="依當選原序查閱中央委員與候補委員。括註沿用名單中的身分線索。"/>
    <section className="panel">
      <div className="panel-head">
        <div className="tabs">{elections.map(e=><button key={e.id} aria-pressed={term===e.term}
          onClick={()=>{choose(e.id);go(0);show('全部');set('')}}>{termTitle(e.term)} · {e.when.slice(0,4)}</button>)}</div>
        <SourceLink id={election.source}/>
      </div>
      {!list.length?<Empty>此屆已登記當選日期，名冊仍待核。</Empty>:<>
      <div className="roll-summary"><span>原選委員 <b>{base}</b> 人</span><span>原選候補 <b>{list.length-base}</b> 人</span>
        {attendance&&<span>{attendance.when} 出席 {attendance.members} ＋ {attendance.alternates} 人 <SourceLink id={attendance.source} small/></span>}</div>
      {events.length>1&&<>
        <div className="tabs switch-date">{events.map(e=><button key={e.id} aria-pressed={selected===e.id}
          onClick={()=>{choose(e.id);go(0);show('全部')}}>{e.when.replaceAll('-','.')} {e.kind==='當選'?'大會當選':e.kind==='出席'?'全會出席':'遞補後'}</button>)}</div>
        <div className="notice"><BookOpenCheck size={18}/>
          <span>{event.kind==='出席'?'出席統計不改變當選資格。':after?'截至當日已核對 '+list.filter(e=>e.change).length+' 筆遞補。':''}未收齊去職資料，總數僅計原始名單。</span>
          {lastReplacement&&replaced>0&&<button className="text-button" onClick={()=>{choose(lastReplacement.id);show('遞補');set('');go(0)}}>只看{chineseNumber(replaced)}人</button>}
          {eventSources(db,event).map(id=><SourceLink key={id} id={id} small/>)}
          {lastReplacement&&event.id!==lastReplacement.id&&<SourceLink id={lastReplacement.source} small/>}</div>
      </>}
      <div className="panel-head toolbar"><div className="tabs">
        {['全部','委員','候補委員',...(after?['遞補']:[])].map(k=><button key={k} aria-pressed={filter===k}
          onClick={()=>{show(k);go(0)}}>{k}</button>)}</div>
        <Filter q={q} onChange={v=>{set(v);go(0)}} placeholder="搜尋姓名或括註"/>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>原序</th><th>姓名與括註</th><th>當選資格</th><th>{after?'套用遞補':'人物編號'}</th></tr></thead>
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
      </>}
    </section>
  </>
}
