import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, CalendarDays, MapPin, Landmark, Map, Link2, Compass, ArrowRight } from 'lucide-react'
import { getJurisdiction, getRoster } from '../../packages/domain/index.ts'
import { Head, db, place, date, Badge, SourceLink, More, PersonLink, Empty } from './shared.tsx'

const examples:Record<string,string>={zd:'1984-12',fd:'1996-12',xm:'1987-06',nd:'1989-05',fz:'1991-07'}
const locations=Object.keys(examples)
const comparisons:Record<string,string>={zd:'1986-12',fd:'1997-12'}
const years=Array.from({length:29},(_,i)=>i+1978)
const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'))
function validMonth(value:string){
  const [y,m]=value.split('-')
  return years.includes(Number(y)) && months.includes(m)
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
  const [where,setPlace]=useState('zd')
  const [month,set]=useState(examples.zd)
  function change(next:string){
    setPlace(next)
    set(examples[next])
  }
  return <section className="panel job-panel">
    <div className="panel-head"><h2><Landmark/>地方任職查詢</h2>
      <More to={'map/'+where+'/'+month}>歷史地圖</More>
    </div>
    <div className="controls"><label className="select place-select"><MapPin size={17}/>
      <select aria-label="選擇地區" value={where} onChange={e=>change(e.target.value)}>
        {locations.map(k=><option key={k} value={k}>{place(k).name}</option>)}</select><ChevronDown size={16}/></label>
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
  return <div className="dot-map">
    <div className="map-label"><Compass size={18}/> 駐地示意</div>
    <div className="map-direction">北 ↑</div>
    <svg viewBox="0 0 560 365" preserveAspectRatio="none" aria-hidden="true">
      <defs><pattern id="squares" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="#8d846a" strokeWidth="0.6" opacity=".33"/></pattern></defs>
      <rect width="560" height="365" fill="url(#squares)"/>
      <g stroke="#a2a58f" opacity=".4" strokeDasharray="3 5">
        <path d="M0 196H560M313 0V365"/>
      </g>
    </svg>
    {db.places.map(p=><button key={p.id} aria-label={'定位'+p.name} aria-pressed={where===p.id} title={p.name+' · '+p.lon+'°E, '+p.lat+'°N'}
      className={'pin pin-'+p.id} onClick={()=>onSelect(p.id)}
      style={{left:((p.lon-105)*5.1+5)+'%',top:((41-p.lat)*4.25+7)+'%'}}>
      <span>{p.name}</span></button>)}
    <small>{place(where).lon}° E · {place(where).lat}° N　駐地概位，無界線</small>
    <div className="map-key">{parent?.parent??'隸屬待查'}<Link2 size={16}/>{place(where).name}</div>
  </div>
}
export function Places({id,initial}:{id:string;initial:string}){
  const [where,select]=useState(locations.includes(id)?id:'zd')
  const [month,update]=useState(validMonth(initial)?initial:examples[where])
  function move(k:string,m:string){
    select(k); update(m)
    history.replaceState(null,'','#map/'+k+'/'+m)
  }
  const change=(k:string)=>move(k,examples[k])
  const set=(m:string)=>move(where,m)
  const a=getJurisdiction(db,where,month)
  const comp=comparisons[where]
  return <>
    <Head title="歷史地圖" sub="選擇駐地與年月，比對地方隸屬和當期任職。"/>
    <div className="panel map-panel">
      <div className="panel-head"><div className="tabs">
        {locations.map(k=><button aria-pressed={where===k} key={k} onClick={()=>change(k)}>{place(k).name}</button>)}
      </div><Month value={month} set={set}/></div>
      <div className="map-content"><DotMap where={where} month={month} onSelect={change}/>
        <div className="map-info"><div className="panel-head"><h2>{place(where).name}</h2><span>{date(month)}</span></div>
          <Jurisdiction id={where} month={month}/>
          <p className="hint">{a?.note??'此月隸屬尚待查證。可選取其他月份，或回到有記錄的時間。'}</p>
          <Posts id={where} month={month}/>
          <button className="text-button" onClick={()=>set(examples[where])}>回到 {date(examples[where])}</button>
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
