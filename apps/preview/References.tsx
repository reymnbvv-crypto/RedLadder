import { useState } from 'react'
import { ArrowRight, LibraryBig, MapPin, ClipboardCheck, FileText } from 'lucide-react'
import inspection from '../../data/inspection.json'
import county from '../../data/approved/era/county.json'
import {committeeEvents,elections,eventSources} from '../../packages/domain/events.ts'
import { Head, db, trial, Back, Empty, Filter, Badge, PersonLink, matches, matchesPerson, More, SourceCard, SourceLink, SearchBar, termTitle } from './shared.tsx'
import { ProfileCard } from './People.tsx'

export function Sources({id}:{id:string}){
  const [q,set]=useState('')
  const [tab,show]=useState('全部')
  const types=['全部',...new Set(db.sources.map(s=>s.kind))]
  const list=db.sources.filter(s=>matches(q,s.title,s.detail,s.id,s.kind)&&(tab==='全部'||s.kind===tab))
  if(id){
    const s=db.sources.find(x=>x.id===id)
    const found=new Set(db.careers.filter(c=>[c.source,c.detailSource,c.reliefSource].includes(id)).map(c=>c.person))
    const related=db.people.filter(p=>p.source===id||found.has(p.id))
    const events=committeeEvents(db).filter(e=>eventSources(db,e).includes(id))
    return <>
      <Back to="sources">史料來源</Back>
      {!s?<Empty/>:<section className="panel">
        <Head title={s.title}/><SourceCard id={id}/>
        <h2 className="section-title"><LibraryBig/>收錄位置</h2>
        {events.length?events.map(e=><More key={e.id} to={'roster/event-'+e.id}>查看名冊 · {termTitle(e.term)} {e.kind}</More>):
        s.kind==='區劃'?<More to={/199[67]/.test(id)?'map/fd':'map/zd'}>查看區劃沿革</More>:
          <div className="profile-grid">{related.map(p=><ProfileCard key={p.id} p={p}/>)}</div>}
      </section>}
    </>
  }
  return <>
    <Head title="史料來源" sub="出處連到固定版本的公開轉錄與彙編。彙編和轉載仍須回查原發布資料。"/>
    <section className="panel">
      <div className="panel-head"><div className="tabs">{types.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>show(t)}>{t}</button>)}</div>
      <Filter placeholder="搜尋來源" q={q} onChange={set}/></div>
      <p className="note">共 {list.length} 項來源記錄</p>
      <div className="source-grid">{list.map(s=><SourceCard key={s.id} id={s.id}/>)}</div>
      {!list.length&&<Empty/>}
    </section>
  </>
}

export function SearchPage({q}:{q:string}){
  const roles=new Set(db.careers.filter(c=>matches(q,c.role)).map(c=>c.person))
  const persons=db.people.filter(p=>matchesPerson(q,p)||roles.has(p.id))
  const inCounty=matches(q,county.name,county.province,county.district)
  const areas=db.places.filter(p=>matches(q,p.name)||db.seats.some(s=>s.place===p.id&&matches(q,s.org,s.post))||
    db.authorities.some(a=>a.place===p.id&&matches(q,a.parent)))
  const refs=db.sources.filter(s=>matches(q,s.title,s.detail))
  const terms=elections(db).map(e=>e.term).filter(n=>matches(q,termTitle(n),n+'屆','中央委員會','候補委員'))
  return <>
    <Head title="查詢史料"/><SearchBar initial={q} focus/>
    {!q?<p className="note">輸入人名、地名、機關或史料標題開始查詢。</p>:<>
      <p className="note">「{q}」的搜尋結果</p>
      {!!areas.length&&<section className="panel"><h2><MapPin/>地點與機關</h2>
        <div className="row">{areas.map(p=><More key={p.id} to={'map/'+p.id}>{p.name}</More>)}</div></section>}
      {inCounty&&<section className="panel"><h2><MapPin/>試玩地區</h2>
        <More to="play">{county.province} · {county.district} · {county.name}水渠案</More>
        <div className="row">{county.observations.map(o=><a className="source-link" key={o.when}
          href={o.source} target="_blank" rel="noreferrer">{o.when} 年底名錄</a>)}</div>
      </section>}
      {!!terms.length&&<section className="panel"><h2>中央名冊</h2>
        <div className="row">{terms.map(t=><More to={'roster/'+t} key={t}>{termTitle(t)}</More>)}</div></section>}
      {!!persons.length&&<section className="panel">
        <div className="panel-head"><h2>人物與履歷</h2><span>{persons.length} 筆</span></div>
        <div className="profile-grid">{persons.map(p=><ProfileCard key={p.id} p={p}/>)}</div>
      </section>}
      {!!refs.length&&<section className="panel">
        <div className="panel-head"><h2>史料來源</h2><span>{refs.length} 項</span></div>
        <div className="source-grid">{refs.map(s=><SourceCard key={s.id} id={s.id}/>)}</div>
      </section>}
      {!persons.length&&!areas.length&&!terms.length&&!refs.length&&!inCounty&&<Empty/>}
    </>}
  </>
}

export function Report(){
  const [mode,set]=useState('全部')
  const [q,change]=useState('')
  const {cases,held,missing,count,checked}=trial
  const absent=cases.filter(c=>!c.rows.length).length
  const faults=cases.reduce((n,c)=>n+c.failures,0)
  const subset=cases.filter(c=>(mode==='全部'||(mode==='時間抽核'?c.checked:held.includes(c))) && matchesPerson(q,c.person))
  return <>
    <Head title="試收報告" sub={'抽取 '+cases.length+' 人，查核 1991 年底以前開始的主線履歷。未找到早年來源者仍計入分母。'}/>
    <section className="panel">
      <h2><ClipboardCheck/>履歷覆蓋</h2>
      <div className="numbers">
        {[[cases.length-absent+' / '+cases.length,'有早年來源的人數'],[count,'早年履歷筆數'],[missing,'缺起月或迄月'],[count?(100*missing/count).toFixed(1):'—','每百筆缺月待查']].map(([n,label])=>
          <div key={label}><b>{n}</b><p>{label}</p></div>)}
      </div>
      <p className="note">來源可用率 {cases.length?((cases.length-absent)*100/cases.length).toFixed(1)+'%':'待計'}。{inspection.dates} 段履歷中，廈門市委常委與副市長分列兩筆。其餘晚期經歷不列入早年統計。</p>
      <p className="note">共 {held.length} 人缺月或缺早年履歷。彙編來源另列待複核，月份完整仍需確認職稱與身分。</p>
    </section>
    <section className="panel">
      <h2><FileText/>逐人裁決</h2>
      <div className="panel-head toolbar">
        <div className="tabs">{['全部','缺月或缺文','時間抽核'].map(t=><button key={t} aria-pressed={mode===t} onClick={()=>set(t)}>{t}</button>)}</div>
        <Filter q={q} onChange={change} placeholder="搜尋試收人物"/>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>姓名</th><th>早年履歷</th><th>缺月</th><th>裁決</th><th>依據</th></tr></thead>
        <tbody>{subset.map(c=><tr key={c.person.id}><td>{c.absent?c.person.original+' · '+c.person.id:<PersonLink id={c.person.id}/>}</td>
          <td>{c.rows.length}</td><td>{c.rows.length?c.missing:'—'}</td><td>
            {c.mismatch?<Badge tone="red">需複核</Badge>:!c.rows.length?<Badge tone="gray">缺履歷</Badge>:c.missing?<Badge tone="ochre">保留年精度</Badge>:<Badge>按月收錄</Badge>}</td>
          <td>{c.absent?'人物檔待補':<SourceLink id={c.person.source}/>}</td></tr>)}</tbody>
      </table></div>
      {!subset.length&&<Empty/>}
    </section>
    <section className="panel">
      <h2>查核方法與限制</h2>
      <p className="note">比對本機來源摘段，未匹配的主線日期為 {inspection.miss} / {inspection.dates}。另抽取 {cases.filter(c=>c.checked).length} 人重核 {checked} 個任期區間，起訖錯配 {faults} 筆。這項檢查只比對指定版本，無法驗證原文自身是否漏載。</p>
      <p className="note">一次本機測量中，30 人的日期解析與比對共 {inspection.ms} 毫秒，每人約 {(inspection.ms/30).toFixed(2)} 毫秒。未包含尋找來源、閱讀、裁決及建庫時間。人工工時與 AI 用量沒有獨立計量，暫不外推全量成本。</p>
      <p className="note">十七屆轉錄出現兩個缺字，十八屆兩段正文皆為空值，兩屆均未發布。十九、二十屆共比對 752 筆原序與姓名。</p>
      <ul>{inspection.corrections.map(c=><li key={c}>{c}</li>)}</ul>
      <a className="more" href="#sources">查看史料來源 <ArrowRight size={16}/></a>
    </section>
  </>
}
