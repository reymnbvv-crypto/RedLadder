import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, CalendarDays, MapPin, Landmark, Map, Link2, Compass, ArrowRight } from 'lucide-react'
import { getJurisdiction, getRoster, readBook } from '../../packages/domain/index.ts'
import {localEvents,eventSources,type LocalEvent} from '../../packages/domain/events.ts'
import {resolveAuthority} from '../../packages/domain/offices.ts'
import {actions,type Action} from '../../packages/domain/schema.ts'
import { Head, db, years, place, date, Badge, SourceLink, More, PersonLink, Empty } from './shared.tsx'

const examples:Record<string,string>={zd:'1984-12',fd:'1996-12',xm:'1987-06',nd:'1989-05',fz:'1991-07'}
const locations=()=>db.places.map(p=>p.id)
export function exampleMonth(id:string){
  const date=examples[id]??db.authorities.find(a=>a.place===id)?.start??localEvents(db).find(e=>e.place===id)?.when
  return date?(date.length===4?date+'-06':date.slice(0,7)):'1991-07'
}
const comparisons:Record<string,string>={zd:'1986-12',fd:'1997-12'}
const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'))
function validMonth(value:string){
  const [y,m]=value.split('-')
  return /^\d{4}-\d{2}$/.test(value)&&years.includes(Number(y)) && months.includes(m)
}
export function Month({value,set}:{value:string;set:(s:string)=>void}){
  const [y,m]=value.split('-')
  function shift(step:number) {
    const i=years.indexOf(+y)*12+months.indexOf(m)+step
    return years[Math.floor(i/12)]+'-'+months[i%12]
  }
  return <div className="month select">
    <button aria-label="上個月" disabled={!validMonth(shift(-1))} onClick={()=>set(shift(-1))}><ChevronLeft size={16}/></button>
    <CalendarDays size={17}/>
    <select aria-label="年份" value={y} onChange={e=>set(e.target.value+'-'+m)}>
      {years.map(n=><option value={n} key={n}>{n} 年</option>)}
    </select>
    <select aria-label="月份" value={m} onChange={e=>set(y+'-'+e.target.value)}>
      {months.map(n=><option value={n} key={n}>{n} 月</option>)}
    </select>
    <button aria-label="下個月" disabled={!validMonth(shift(1))} onClick={()=>set(shift(1))}><ChevronRight size={16}/></button>
  </div>
}

export function Jurisdiction({id,month}:{id:string;month:string}){
  const authority=getJurisdiction(db,id,month)
  return <div className="jurisdiction">
    <MapPin size={16}/>{authority?.parent || '上級待查'} <ChevronRight size={14}/>{place(id).name}
    {authority && <Badge tone={authority.note.startsWith('推定')?'ochre':'jade'}>{authority.note.startsWith('推定')?'推定':'已核實'}</Badge>}
    {authority&&<SourceLink id={authority.source} small/>}
  </div>
}

function Posts({id,month}:{id:string;month:string}){
  const rows=getRoster(db,id,month)
  return <>{rows.length?<div className="table-wrap"><table className="posts">
    <thead><tr><th>機關</th><th>職務</th><th>任職者</th><th>史料狀態</th></tr></thead>
    <tbody>{rows.map(({seat,current,possible})=>{
      const names=current.length?current:possible
      return <tr key={seat.id}><td>{seat.org}</td><td>{seat.post}</td><td>{names.length?
        names.map(c=><PersonLink key={c.id} id={c.person}/>):'未收錄'}</td>
        <td><Badge tone={current.length?'jade':possible.length?'ochre':'gray'}>{current.length?'已核實':possible.length?'交接待考':'待查'}</Badge></td></tr>
    })}</tbody></table></div>:<Empty>本期僅收錄區劃，地方任職待查。</Empty>}</>
}
export function PlacePanel(){
  const [where,setPlace]=useState(locations().includes('zd')?'zd':locations()[0])
  const [month,set]=useState(exampleMonth(where))
  if(!where)return <Empty>地區待補</Empty>
  function change(next:string){
    setPlace(next)
    set(exampleMonth(next))
  }
  return <section className="panel job-panel">
    <div className="panel-head"><h2><Landmark/>地方任職查詢</h2>
      <More to={'map/'+where+'/'+month}>歷史地圖</More>
    </div>
    <div className="controls"><label className="select place-select"><MapPin size={17}/>
      <select aria-label="選擇地區" value={where} onChange={e=>change(e.target.value)}>
        {locations().map(k=><option key={k} value={k}>{place(k).name}</option>)}</select><ChevronDown size={16}/></label>
      <Month value={month} set={set}/></div>
    <Jurisdiction id={where} month={month}/>
    <Posts id={where} month={month}/>
    <p className="hint">僅顯示已收錄的職務。姓名待查時，該席可能仍有人在任。</p>
  </section>
}

function Snapshot({id,month,set,active}:{id:string;month:string;set:(s:string)=>void;active:boolean}){
  const item=getJurisdiction(db,id,month)!
  const rows=getRoster(db,id,month).flatMap(s=>s.current)
  return <div className={'snapshot '+(active?'selected':'')}>
    <button onClick={()=>set(month)}>{date(month)}<ArrowRight size={15}/></button>
    <h3>{item.parent}</h3><p>轄下　{place(id).name}</p>
    {id==='zd'&&<p>縣委書記　{rows.length?<PersonLink id={rows[0].person}/>:'待查'}</p>}
    <SourceLink id={item.source}/>
  </div>
}

function DotMap({where,month,onSelect}:{where:string;month:string;onSelect:(id:string)=>void}) {
  const parent=getJurisdiction(db,where,month)
  const [zoom,setZoom]=useState(false)
  const center=place(where)
  const near=db.places.filter(p=>Math.hypot(center.lon-p.lon,center.lat-p.lat)<=3)
  const points=zoom?near:db.places
  function axis(values:number[]){
    let low=Infinity,high=-Infinity
    for(const n of values){low=Math.min(low,n);high=Math.max(high,n)}
    return (n:number)=>high===low ? 0.5 : (n-low)/(high-low)
  }
  const lon=axis(points.map(p=>p.lon)),lat=axis(points.map(p=>p.lat))
  // 圓點保留經緯相對位置，過近的文字以細線引到較空的位置，不把標籤間距當成實際距離。
  const pins:{id:string;name:string;x:number;y:number;label:number}[]=[]
  for(const p of points.slice().sort((a,b)=>a.lat-b.lat)){
    const x=13+lon(p.lon)*69,y=19+(1-lat(p.lat))*(zoom?39:51)
    let label=y
    while(label>17&&pins.some(q=>Math.abs(q.x-x)<26&&Math.abs(q.label-label)<10))label-=10
    pins.push({id:p.id,name:p.name,x,y,label})
  }
  return <div className="dot-map">
    <div className="map-label"><Compass size={18}/> 駐地示意
      <button className="text-button" onClick={()=>setZoom(!zoom)}>{zoom?'顯示全圖':'放大附近'}</button>
    </div>
    <div className="map-direction">北 ↑</div>
    <svg viewBox="0 0 560 365" preserveAspectRatio="none" pointerEvents="none" aria-hidden="true">
      <defs><pattern id="squares" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="#8d846a" strokeWidth="0.6" opacity=".33"/></pattern></defs>
      <rect width="560" height="365" fill="url(#squares)"/>
      <g stroke="#a2a58f" opacity=".4" strokeDasharray="3 5">
        <path d="M0 196H560M313 0V365"/>
      </g>
    </svg>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" pointerEvents="none" aria-hidden="true">
      {pins.map(p=>p.label!==p.y&&<g key={p.id}>
        <line x1={p.x} x2={p.x} y1={p.y} y2={p.label} stroke="#64755e" strokeWidth=".4"/>
        <circle cx={p.x} cy={p.y} r=".7" fill="#3b6b59"/>
      </g>)}
    </svg>
    {pins.map(p=><button key={p.id} aria-label={'定位'+p.name} aria-pressed={where===p.id}
      title={p.name+' · '+place(p.id).lon+'°E, '+place(p.id).lat+'°N'}
      className="pin" onClick={()=>onSelect(p.id)}
      style={{left:p.x+'%',top:p.label+'%'}}>
      <span style={p.x>60?{left:'auto',right:22}:undefined}>{p.name}</span></button>)}
    <small>{place(where).lon}° E · {place(where).lat}° N　駐地概位，無界線</small>
    <div className="map-key">{parent?.parent??'隸屬待查'}<Link2 size={16}/>{place(where).name}</div>
  </div>
}
function EventBar({events,index,month,choose}:{events:LocalEvent[];index:number;month:string;choose:(e:LocalEvent)=>void}){
  const item=events[index]
  const next=index<0?events.findIndex(e=>e.when.slice(0,7)>month):index+1
  const prev=index<0?(next<0?events.length:next)-1:index-1
  const career=item?.kind==='任職'?db.careers.find(c=>c.id===item.career):undefined
  return <div className="event-bar">
    <div className="event-controls">
      <button disabled={!events[prev]} aria-label="上一次變動" onClick={()=>choose(events[prev])}><ChevronLeft size={17}/>上一次</button>
      <select aria-label="地方事件時間軸" value={item?.id??''} onChange={e=>choose(events.find(row=>row.id===e.target.value)!)}>
        {!item&&<option value="" disabled>選擇一筆地方事件</option>}
        {events.map(e=><option key={e.id} value={e.id}>{e.when}　{e.title}</option>)}</select>
      <button disabled={!events[next]} aria-label="下一次變動" onClick={()=>choose(events[next])}>下一次<ChevronRight size={17}/></button>
    </div>
    {item?<div className="event-info">
      <Badge tone={item.kind==='批准'?'ochre':'jade'}>{item.kind}</Badge>
      {career&&<PersonLink id={career.person}/>}
      {item.when.length===4?'僅知年份。月份用來查詢，不代表交接月。':item.kind==='批准'?'批覆不代表當日已交接。':
        item.kind==='區劃快照'?'年底名錄，實際交接日待查。':'依履歷月份查當時職務。'}
      {eventSources(db,item).map(id=><SourceLink key={id} id={id} small/>)}
    </div>:<p className="hint">本月未登記事件，可切換前後變動查閱史料。</p>}
  </div>
}

function Powers({where,at}:{where:string;at:string}){
  const [id,pick]=useState('')
  const [what,set]=useState<Action>('收文')
  const seats=db.seats.filter(s=>s.place===where)
  if(!seats.length)return null
  const seat=seats.find(s=>s.id===id)??seats[0]
  const result=resolveAuthority(readBook(db),seat.id,at.length===7?at+'-01':at,what)
  return <div className="evidence-power">
    <select aria-label="史料席位" value={seat.id} onChange={e=>pick(e.target.value)}>
      {seats.map(s=><option key={s.id} value={s.id}>{s.post}</option>)}</select>
    <select aria-label="史料職權" value={what} onChange={e=>set(e.target.value as Action)}>
      {actions.map(a=><option key={a}>{a}</option>)}</select>
    {result.actor&&<PersonLink id={result.actor}/>}<Badge tone={result.actor?'jade':'ochre'}>{result.reason}</Badge>
    {result.source&&<SourceLink id={result.source} small/>}
  </div>
}

export function Places({id,initial}:{id:string;initial:string}){
  const places=locations()
  const [where,select]=useState(places.includes(id)?id:places.includes('zd')?'zd':places[0])
  const [query,key]=initial.split('~')
  const [month,update]=useState(validMonth(query)?query:exampleMonth(where))
  const [selected,focus]=useState(key)
  if(!where)return <Empty>地區待補</Empty>
  const events=localEvents(db)
  const candidates=events.filter(e=>e.place===where&&month.startsWith(e.when.slice(0,7)))
  const current=candidates.find(e=>e.id===selected)??candidates.at(-1)
  const at=current?.kind==='批准'?current.when:month
  function move(k:string,m:string,id=''){
    select(k); update(m);focus(id)
    history.replaceState(null,'','#map/'+k+'/'+m+(id?'~'+id:''))
  }
  const change=(k:string)=>move(k,exampleMonth(k))
  const set=(m:string)=>move(where,m)
  const a=getJurisdiction(db,where,at)
  const comp=comparisons[where]
  return <>
    <Head title="歷史地圖" sub="選擇駐地與年月，比對地方隸屬和當期任職。"/>
    <div className="panel map-panel">
      <div className="panel-head"><div className="tabs">
        {places.map(k=><button aria-pressed={where===k} key={k} onClick={()=>change(k)}>{place(k).name}</button>)}
      </div><Month value={month} set={set}/></div>
      <EventBar events={events} index={current?events.indexOf(current):-1} month={month}
        choose={e=>move(e.place,e.when.length===4?e.when+'-06':e.when.slice(0,7),e.id)}/>
      <div className="map-content"><DotMap where={where} month={at} onSelect={change}/>
        <div className="map-info"><div className="panel-head"><h2>{place(where).name}</h2><span>{date(month)}</span></div>
          <Jurisdiction id={where} month={at}/>
          <p className="hint">{a?.note??'此月隸屬尚待查證。可選取其他月份，或回到有記錄的時間。'}</p>
          <Posts id={where} month={at}/>
          <Powers where={where} at={at}/>
          <button className="text-button" onClick={()=>set(exampleMonth(where))}>回到 {date(exampleMonth(where))}</button>
        </div>
      </div>
    </div>
    {comp?<section className="panel">
      <div className="panel-head"><h2><Map/>改隸前後</h2>
      <div className="tabs">{['zd','fd'].map(k=><button key={k} aria-pressed={where===k} onClick={()=>change(k)}>{place(k).name}</button>)}</div></div>
      <div className="twins">{[examples[where],comp].map(m=><Snapshot key={m} id={where} month={m} active={m===month} set={set}/>)}</div>
      <p className="note">{where==='zd'?'1986 年 4 月 5 日批准改隸，實際交接日期待查。兩份資料的代碼分別為 130123、130124，暫不採碼。':'1997 年 3 月 14 日批准設直轄市，12 月 20 日批覆調整。豐都由重慶直管，與涪陵區分列。舊涪陵市代碼和實際交接日期待查。'}</p>
      <div className="row"><SourceLink id={where==='zd'?'decision1986':'decision1997'}/><SourceLink id="errata"/></div>
    </section>:<section className="panel"><h2><Map/>其他區劃案例</h2><div className="row">
      <button className="text-button" onClick={()=>change('zd')}>正定縣 · 1984 與 1986 年底</button>
      <button className="text-button" onClick={()=>change('fd')}>豐都縣 · 1996 與 1997 年底</button>
    </div></section>}
  </>
}
