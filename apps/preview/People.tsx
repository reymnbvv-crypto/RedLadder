import { useState } from 'react'
import { FileUser, ArrowRight, ChevronRight, ScrollText, MapPin, BookOpen, Route } from 'lucide-react'
import { getCareer, stateAt } from '../../packages/domain/index.ts'
import type { Career,Person } from '../../packages/domain/schema.ts'
import { confirmedDay } from '../../packages/domain/offices.ts'
import { Head, trial, db, person, place, matchesPerson, Badge, Filter, Empty, titleOf, SourceLink, date, period, termTitle, Back } from './shared.tsx'
import { exampleMonth,Month } from './Places.tsx'

export function People({initial=''}:{initial?:string}) {
  const [q,set]=useState(initial)
  const [all,show]=useState(false)
  const list=(all?db.people:trial.cases.filter(c=>!c.absent).map(c=>c.person)).filter(p=>matchesPerson(q,p))
  const [page,go]=useState(0)
  const count=30
  return <>
    <Head title="人物檔案" sub={'試收 '+trial.cases.length+' 人的早年經歷。名冊中尚待核對的跨屆同名紀錄分開列出。'}/>
    <section className="panel">
      <div className="panel-head"><div className="tabs">{['試收人物','全部索引'].map((s,i)=>
        <button key={s} aria-pressed={all===!!i} onClick={()=>{show(!!i);go(0)}}>{s}</button>)}</div>
        <Filter q={q} placeholder="搜尋姓名、籍貫或編號" onChange={v=>{set(v);go(0)}}/>
      </div>
      <p className="note">共 {list.length} 筆{all?' · 編號數包含跨屆待核項目':''}</p>
      <div className="profile-grid">{list.slice(page*count,page*count+count).map(p=><ProfileCard key={p.id} p={p}/>)}</div>
      {!list.length&&<Empty/>}
      {list.length>count&&<div className="pager">
        <button disabled={!page} onClick={()=>go(page-1)}>上一頁</button>
        {page+1} / {Math.ceil(list.length/count)}
        <button disabled={(page+1)*count>=list.length} onClick={()=>go(page+1)}>下一頁</button></div>}
    </section>
  </>
}
export function ProfileCard({p}:{p:Person}){
  const rows=getCareer(db,p.id)
  const first=db.entries.find(e=>e.person===p.id)
  return <a className="profile" href={'#person/'+p.id}>
    <span className="monogram">{p.name[0]}</span>
    <div><strong>{titleOf(p)}</strong>
      <small>{p.native|| (first?termTitle(first.term)+first.rank:'籍貫待查')}　{rows.length?rows.length+' 筆履歷':'履歷待查'}</small></div>
    <ChevronRight size={16}/></a>
}
function placeMonth(c:Career,id:string){
  const sample=exampleMonth(id)
  if(stateAt(c,sample)==='期間內')return sample
  const start=confirmedDay(c.effective??c.start).slice(0,7)
  return stateAt(c,start)==='期間內'?start:c.start.length===4?c.start+'-06':c.start
}

export function Profile({id}:{id:string}){
  const p=person(id)
  const rows=getCareer(db,id)
  const jumps=new Map<string,string>()
  const seatsById=new Map(db.seats.map(seat=>[seat.id,seat]))
  for(const c of rows){
    const seat=c.seat&&seatsById.get(c.seat)
    if(!seat)continue
    if(c.start.length===4&&rows.some(other=>other.end===c.start&&other.seat&&seatsById.get(other.seat)?.place===seat.place))
      jumps.set(c.start+'-05','轉任待考')
    const month=placeMonth(c,seat.place)
    jumps.set(month,place(seat.place).name.replace(/(?:地區|市|縣)$/,''))
  }
  const [month,set]=useState(Array.from(jumps.keys()).find(m=>rows.some(c=>{
    const seat=c.seat&&seatsById.get(c.seat)
    return seat&&m===exampleMonth(seat.place)&&stateAt(c,m)==='期間內'
  }))??jumps.keys().next().value??'1991-07')
  if(!p)return <Empty>找不到這份檔案。<Back to="people">人物檔案</Back></Empty>
  const names=db.people.filter(n=>n.original===p.original&&n.id!==p.id)
  const seats=db.entries.filter(e=>e.person===id)
  const now=rows.filter(c=>stateAt(c,month)==='期間內')
  const maybe=rows.some(c=>stateAt(c,month)==='交接待考')
  const refs=[...new Set([p.source,...rows.map(c=>c.source),...rows.flatMap(c=>c.detailSource?[c.detailSource]:[])])]
  const comp=db.sources.find(s=>s.id===p.source)?.kind==='彙編'
  return <>
    <Back to="people">人物檔案</Back>
    <section className="panel bio">
      <span className="monogram">{p.name[0]}</span>
      <div><h1>{titleOf(p)}</h1><p>原名錄字形　{p.original}　 ·　編號 {p.id}</p>
      <p>{p.born?date(p.born)+'生':'出生年月待查'}　 ·　{p.native?'籍貫 '+p.native:'籍貫待查'}</p></div>
      <div className="bio-ref">{refs.map(r=><SourceLink id={r} key={r}/>)}</div>
    </section>
    {names.length>0&&<div className="notice">同名條目　{names.map(x=>
      <a className="person-link" key={x.id} href={'#person/'+x.id}>{titleOf(x)} · {x.id}<ArrowRight size={15}/></a>)}<span>
      {['wk-hn','wk-pla'].includes(id)?'兩人均當選二十屆委員，履歷分開。':'同名線索另列，跨屆身分仍須核對。'}</span></div>}
    <div className="main-grid inner">
      <section className="panel">
        <div className="panel-head"><h2><Route/>履歷時間軸</h2><span className="muted">{rows.length} 筆</span></div>
        {comp&&<p className="note">下列經歷摘自二手彙編，待原發布機關資料複核。</p>}
        {jumps.size>0&&<div className="tabs career-jumps">
          {Array.from(jumps).map(([m,n])=>
            <button aria-pressed={month===m} key={m} onClick={()=>set(m)}>{m.slice(0,4)} {n}</button>)}
        </div>}
        {!!rows.length&&<div className="active-role"><Month value={month} set={set}/>
          <strong>{now.map(c=>c.role).join('、')||(maybe?'交接月份待考':'此月未收錄')}</strong></div>}
        <div className="timeline">
          {rows.map(c=>{
            const active=stateAt(c,month)
            const seat=c.seat&&seatsById.get(c.seat)
            const point=!seat||active==='期間內'?month:placeMonth(c,seat.place)
            return <div className={'time-row '+(active==='期間內'?'current':'')} key={c.id}>
              <div className="time-label">{period(c.start)} ─ {period(c.end)}</div>
              <div><strong>{c.role}</strong><div className="row">
                <span>{c.type}</span>{active==='交接待考'&&<Badge tone="ochre">交接待考</Badge>}
                {seat&&<a className="more" href={'#map/'+seat.place+'/'+point}><MapPin size={13}/>查看駐地</a>}
                <SourceLink id={c.source} small/>{c.detailSource&&<SourceLink id={c.detailSource}/>}
              </div></div>
            </div>
          })}
        </div>
        {!rows.length?<Empty>目前只收錄名冊身分，早年履歷待查。</Empty>:<p className="hint">任期含起月，不含迄月。僅記年份的交接不指定月份。試收以 1991 年以前至當年開始的經歷為主。</p>}
      </section>
      <div>
        <section className="panel">
          <h2><ScrollText/>中央委員會</h2>
          {seats.map(e=>{
            const change=db.promotions.find(x=>x.entry===e.id)
            return <div className="membership" key={e.id}>
              <a className="person-link" href={'#roster/'+e.term+'/'+encodeURIComponent(p.name)}>{termTitle(e.term)} · {e.rank}<ChevronRight size={14}/></a>
              <p>原序 {e.position}{e.annotation?'　'+e.annotation:''}</p>
              <SourceLink id={e.source}/>
              {change&&<p>{change.day} 遞補委員 <SourceLink id={change.source} small/></p>}
            </div>
          })}
          {!seats.length&&<Empty>試點兩屆未收錄此人。</Empty>}
        </section>
        <section className="panel">
          <h2><BookOpen/>資料精度</h2>
          <p className="note">{id==='xi'?'1983 年由副書記轉任書記，具體月份待考。1985 年 6 月調往福建。':rows.length?'括號內的在職進修另待整理。相同年份的短任不推算交接順序。':'同名者的經歷不會移入本檔。'}</p>
          <a className="more" href="#report"><FileUser size={15}/>查看試收報告</a>
        </section>
      </div>
    </div>
  </>
}
