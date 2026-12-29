import {useState} from 'react'
import {Landmark,Scale,UsersRound} from 'lucide-react'
import {actions,type Action} from '../../packages/domain/schema.ts'
import {officeAt,resolveAuthority,intersections,seatOf,holding,type OfficeBook} from '../../packages/domain/offices.ts'
import {nameOf,type Session} from '../../packages/runtime/replay.ts'
import {sharedTerms,readBook} from '../../packages/domain/index.ts'
import {Badge,db,person,PersonLink,titleOf,termTitle,SourceLink} from './shared.tsx'

function Overlap({book,day,historical=false}:{book:OfficeBook;day:string;historical?:boolean}){
  const [left,first]=useState(historical?'wk-hn':'acting')
  const [right,second]=useState(historical?'wk-pla':'deputy')
  const rows=intersections(book,left,right,day)
  const both=historical?sharedTerms(db,left,right,day):[]
  const display=(id:string)=>historical?titleOf(person(id)):nameOf(book,id)
  const picker=(value:string,set:(id:string)=>void,label:string)=><select aria-label={label} value={value} onChange={e=>set(e.target.value)}>
    {book.people.map(p=><option key={p.id} value={p.id}>{display(p.id)}</option>)}</select>
  const jobs=holding(book,left,day)
  return <div className="sim-overlap">
    <div className="pair-picker">{picker(left,first,'人物甲')}與{picker(right,second,'人物乙')}</div>
    <h3>{display(left)} · 當日正式任職 {jobs.length} 席</h3>
    {jobs.map(j=><p key={j.seat.id}>{j.seat.org}　{j.seat.post}　{j.duty}
      {historical&&<SourceLink id={j.source} small/>}</p>)}
    {historical&&<div className="row"><PersonLink id={left}/><PersonLink id={right}/></div>}
    <h3>截至 {day} 的交集</h3>
    {both.map(t=><p key={t.term}>同列{termTitle(t.term)}名冊　{t.left.rank}、{t.right.rank}　<SourceLink id={t.left.source} small/></p>)}
    {left===right?<p>請選兩位不同的人。</p>:!rows.length?<p>目前沒有可確認的共事紀錄。</p>:rows.map(r=>{
      const a=seatOf(book,r.left.seat),b=seatOf(book,r.right.seat)
      return <div key={r.left.id+'-'+r.right.id} className="overlap-row">
        <Badge tone="jade">{r.kind}</Badge> {a.org} · {a.post}、{b.post}
        <p>{r.kind==='同席前後任'?r.start+' 交接':r.kind==='交接年份待考'?r.start+' 年，交接日未詳':
          r.start+(r.end===null?' 至今':' 至 '+r.end+' 前')}</p>
      </div>
    })}
    <p className="hint">僅比較已收錄的任職與名冊。同屆不等於共事，兩者都不足以推論派系或私交。</p>
  </div>
}

export function Team({session:s,label}:{session:Session;label:string}){
  const {book,time:{day}}=s
  const [id,select]=useState('mayor')
  const [action,setAction]=useState<Action>('收文')
  const [historic,change]=useState(false)
  const [at,setAt]=useState('2022-10-22')
  const info=officeAt(book,id,day)
  const authority=resolveAuthority(book,id,day,action)
  const name=(who?:string|null)=>nameOf(book,who)
  const seat=info.seat
  const agent=info.agents[0]
  const term=info.current[0]
  return <>
    <section className="panel power-panel">
      <div className="panel-head">
        <h2><Scale/>職權查詢</h2>
        <span>{label}　·　{day}</span>
      </div>
      <div className="office-query">
        <div>
          <select aria-label="查詢席位" value={id} onChange={e=>select(e.target.value)}>
            {book.seats.map(p=><option key={p.id} value={p.id}>{p.org} · {p.post}{p.slot?' '+p.slot:''}</option>)}
          </select>
          <div className="tabs">{actions.map(a=><button key={a} aria-pressed={action===a} onClick={()=>setAction(a)}>{a}</button>)}</div>
        </div>
        <div className="authority" aria-live="polite">
          <span>{seat.post}　·　{action}</span>
          <h3>{authority.actor?name(authority.actor):'無可確認的經手人'}　<Badge tone={authority.actor?'jade':'ochre'}>{authority.reason}</Badge></h3>
          <p>{info.status}{term?' · '+name(term.person)+(term.duty?' · '+term.duty:''):''}{info.canGenerate?' · 可生成虛構任職者':' · 不開放生成'}</p>
          {agent&&<p>{name(agent.person)}自 {agent.from} 起至 {agent.until} 前只可{agent.powers.join('、')}。</p>}
        </div>
      </div>
    </section>
    <section className="panel">
      <div className="panel-head"><h2><Landmark/>班子名冊</h2><small>點選職務查權限。代理不占正式席次。</small></div>
      <div className="table-wrap"><table className="sim-posts">
        <thead><tr>{['機關','職務與席次','現職者','職務級別','個人級別','分工與代理'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{book.seats.map(p=>{
          const o=officeAt(book,p.id,day),t=o.current[0]
          return <tr key={p.id} className={id===p.id?'chosen':''}><td>{p.org}</td>
            <td><button className="text-button" onClick={()=>{
              select(p.id);document.querySelector('.power-panel')?.scrollIntoView({block:'nearest'})
            }}>{p.post}{p.slot?' '+p.slot+'/'+o.capacity:''}</button></td>
            <td>{t?name(t.person):<Badge tone={o.vacant?'ochre':'gray'}>{o.status}</Badge>}</td>
            <td>{p.grade}</td><td>{t?.personalGrade??'—'}</td>
            <td>{o.agents.length?o.agents.map(g=>name(g.person)+'代理'+g.powers.join('、')).join('；'):t?.duty??(o.canGenerate?'可生成':'—')}</td>
          </tr>
        })}</tbody></table></div>
    </section>
    <section className="panel">
      <div className="panel-head"><h2><UsersRound/>兩人交集</h2>
        <div className="tabs"><button aria-pressed={!historic} onClick={()=>change(false)}>本局人物</button>
          <button aria-pressed={historic} onClick={()=>change(true)}>史料 · 兩位王凱</button></div>
      </div>
      {historic&&<label>史料查詢日　<input type="date" value={at} min="1978-01-01" max="2024-07-18" onChange={e=>{
        if(e.target.value&&e.target.validity.valid)setAt(e.target.value)
      }}/></label>}
      <Overlap key={String(historic)} historical={historic} day={historic?at:day} book={historic?readBook(db):book}/>
    </section>
  </>
}
