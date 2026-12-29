import {useState} from 'react'
import {Banknote,BookOpen,CalendarDays,ContactRound,Landmark,MessageSquare,Receipt,Search,Users,Wallet} from 'lucide-react'
import {budgets,type Intent,type Dossier,type Officer,type RecordLine} from '../../../packages/career/api.ts'
import {amount,Contact,Facts,Modal,Options,Timeline,type Play} from './ui.tsx'
import {Relations} from './Relations.tsx'
import {Scores} from './Desk.tsx'

export function Person({person:p,act,busy,close,view,error}:Play & {person:Dossier;close:()=>void;error:string}){
  const [visited,mark]=useState(false)
  return <Modal title="人物檔案" close={close}>
    <div className="st-bio"><span className="st-id">{p.name.slice(0,1)}</span>
      <div><h3>{p.name} <small>{p.age} 歲　{p.grade}</small></h3><p>{p.place} · {p.post}</p></div>
    </div>
    <p className="st-note">{p.relation}　{p.hint}</p>
    {!view.ended&&<>
      {view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
      <div className="st-actions st-visits">{p.actions.map(o=>
        <button key={o.id} className="st-quiet" title={o.disabled??o.detail} aria-label={o.title} disabled={busy||!p.canVisit||!!o.disabled} onClick={async()=>{
          if(await act({type:'visit',id:p.id,intent:o.id as Intent}))mark(true)
        }}>{o.title}</button>)}
      </div>
      {visited&&<p className="st-note" role="status"><strong>接洽回覆</strong>　{view.briefing}</p>}
      <p className="st-muted">每次接洽占一個時段和五點精力，還有 {3-view.visits} 個時段。</p>
      {p.actions.find(o=>o.id==='推薦')?.disabled&&<p className="st-muted">推薦受限 · {p.actions.find(o=>o.id==='推薦')?.disabled}</p>}
      <details className="st-notes"><summary>接洽條件與承諾</summary>
        <Facts facts={p.actions.map(o=>({label:o.title,value:o.disabled??o.detail}))}/>
      </details>
    </>}
    {error&&<p role="alert" className="st-alert">{error}</p>}
    <Facts facts={p.bio}/>
    <h3>任職履歷</h3>
    <div className="st-dates"><Facts facts={p.terms}/></div>
    <h3>已知往來</h3>
    {p.links.length?<Facts facts={p.links}/>:<p className="st-muted">未得知其他往來。曾經共事也不代表立場相同。</p>}
  </Modal>
}

export function Team(props:Play){
  const {view,busy,run,inspect}=props
  const [graph,toggle]=useState(false)
  const [q,set]=useState('')
  const [results,put]=useState<Officer[]>()
  const [query,find]=useState('')
  const [count,more]=useState(24)
  const list=results??view.team
  const contacts=new Map(view.team.map(p=>[p.id,p]))
  return <>
    <div className="st-heading"><h1>人事名冊</h1><p>查看同僚的履歷、共事經歷與眼下的打算。每次接洽占用一個時段。</p></div>
    <div className="st-filters">
      <button type="button" aria-pressed={!graph} onClick={()=>toggle(false)}>名冊</button>
      <button type="button" aria-pressed={graph} onClick={()=>toggle(true)}>關係圖與消息</button>
    </div>
    {graph?<Relations {...props}/>:<div className="st-grid st-roster">
      <section className="st-sheet">
        <form className="st-search" role="search" onSubmit={async e=>{
          e.preventDefault()
          const word=q.trim()
          more(24)
          if(!word){put(undefined);find('');return}
          const out=await run({type:'search',q:word})
          if(out){put(out.matches??[]);find(word)}
        }}>
          <Search/>
          <input type="search" placeholder="搜尋姓名、地名或職務" aria-label="查詢官員" maxLength={36}
            value={q} onChange={e=>{set(e.target.value);if(!e.target.value.trim()){put(undefined);find('')}}}/>
          <button className="st-primary" type="submit" disabled={busy}>搜尋</button>
        </form>
        <div className="st-between">
          <h2><Users/>{results?'搜尋結果':'班子與往來'}<small>{list.length} 人</small></h2>
          {results&&<button className="st-text" onClick={()=>{set('');put(undefined);find('')}}>回到班子</button>}
        </div>
        {results&&<p className="st-muted">符合「{query}」{!list.length?'的名冊暫無人選。':''}</p>}
        <div className="st-roll">{list.slice(0,count).map(p=><Contact key={p.id} person={contacts.get(p.id)??p} inspect={inspect} disabled={busy}/>)}</div>
        {list.length>count&&<button className="st-quiet" onClick={()=>more(c=>c+24)}>顯示更多 · 尚有 {list.length-count} 人</button>}
      </section>
      <div className="st-sheet st-summary">
        <section>
          <h2><ContactRound/>直屬上司</h2>
          {view.boss?<Contact person={view.boss} inspect={inspect} disabled={busy}/>:<p className="st-muted">目前沒有直屬上司資料。</p>}
          <p className="st-muted">{view.me.place}</p>
        </section>
        <section>
          <h2><MessageSquare/>我的往來</h2>
          {view.me.links.length?<Facts facts={view.me.links.slice(0,8)}/>:<p className="st-muted">尚無紀錄，從認識一位同事開始。</p>}
        </section>
      </div>
    </div>}
  </>
}

function Records({lines,inspect}:{lines:RecordLine[];inspect?:Play['inspect']}){
  const [kind,choose]=useState('全部')
  const [q,set]=useState('')
  const [edition,select]=useState('')
  const kinds=[...new Set(lines.map(l=>l.kind))]
  const years=[...new Set(lines.map(l=>l.date.slice(0,4)))]
  const filtered=lines.filter(l=>(kind==='全部'||l.kind===kind)&&l.date.startsWith(edition)
    &&(!q||l.text.includes(q.trim())))
  return <>
    <div className="st-log-tools">
      <select aria-label="紀錄類別" value={kind} onChange={e=>choose(e.target.value)}>
        <option>全部</option>{kinds.map(v=><option key={v}>{v}</option>)}
      </select>
      <select aria-label="紀錄年份" value={edition} onChange={e=>select(e.target.value)}>
        <option value="">歷年</option>{years.map(v=><option key={v}>{v}</option>)}
      </select>
      <input type="search" placeholder="搜尋紀錄" aria-label="搜尋紀錄" value={q} onChange={e=>set(e.target.value)}/>
    </div>
    <Timeline lines={filtered} inspect={inspect} key={kind+q+edition}/>
  </>
}

export function Family({view,busy,act,inspect}:Play){
  const f=view.family
  const guests=view.team.filter(p=>p.id!==f.spouseId&&p.post!=='已退休')
  const [chosen,invite]=useState<number>()
  const guest=guests.find(o=>o.id===chosen)??guests[0]
  const net=f.income-f.expenses
  const isAgreement=(id:string)=>['separate','match','together','arrange','split'].includes(id)
  const expenses=f.options.filter(o=>!isAgreement(o.id))
  const agreements=f.options.filter(o=>isAgreement(o.id))
  return <>
    <div className="st-heading">
      <h1>家庭帳</h1><p>{f.spouse}　·　{f.children}</p>
      {f.spouseId!=null&&<button type="button" className="st-text" onClick={()=>inspect(f.spouseId!)} disabled={busy}>查看配偶履歷與職務</button>}
    </div>
    <div className="st-grid">
      <div className="st-sheet">
        <div className="st-between"><h2><Wallet/>家庭財產</h2><span className="st-tag">和睦 {f.harmony} / 100</span></div>
        <dl className="st-money st-money-total">
          <div><dt>可用存款</dt><dd>{amount(f.cash)}</dd></div>
          <div><dt>房產等資產</dt><dd>{amount(f.assets)}</dd></div>
          <div><dt>待償負債</dt><dd>{amount(f.debt)}</dd></div>
        </dl>
        {!view.ended&&<>
          <h3>生活安排</h3>
          <div className="st-filters">{budgets.map(budget=><button key={budget} disabled={busy} aria-pressed={budget===f.budget}
            onClick={()=>{if(f.budget!==budget)void act({type:'budget',budget},'家計已改為'+budget+'。')}}>{budget}</button>)}</div>
          <h3>額外收支</h3>
          {guest&&expenses.some(o=>o.id==='gather')&&<div className="st-guests">
            <label className="st-input"><span>聚餐邀請對象</span>
              <select value={guest.id} aria-label="聚餐邀請對象" onChange={e=>invite(Number(e.target.value))}>
                {guests.map(p=><option value={p.id} key={p.id}>{p.name} · {p.post}</option>)}
              </select>
            </label>
          </div>}
          {expenses.length?<Options items={expenses}
            choose={id=>void act(id==='gather'?{type:'spend',id,guest:guest?.id}:{type:'spend',id})} busy={busy}/>:
            <p className="st-muted">本月已安排一筆額外收支，下個月可再安排。</p>}
          {agreements.length>0&&<>
            <h3>家庭協商</h3>
            <Options items={agreements.map(o=>view.decision?{...o,disabled:'先回辦公桌處理待辦，再展開協商。'}:o)}
              choose={id=>void act({type:'spend',id})} busy={busy}/>
          </>}
        </>}
      </div>
      <section className="st-sheet">
        <h2><Banknote/>本月預算</h2>
        <dl className="st-money">
          <div><dt>共同收入</dt><dd>{amount(f.income)}</dd></div>
          <div><dt>必要支出</dt><dd>{amount(f.expenses)}</dd></div>
        </dl>
        <div className={'st-note st-between'+(net<0?' st-alert':'')}>預估結餘 <strong>{amount(net)}</strong></div>
        <Facts facts={f.breakdown}/>
        <p className="st-muted">{f.note}</p>
      </section>
    </div>
    <section className="st-sheet st-ledger">
      <h2><Receipt/>歷年帳目</h2>
      <Records lines={f.ledger}/>
    </section>
  </>
}
export function Life({view}:Play){
  const {me,start}=view
  return <>
    <div className="st-heading"><h1>個人履歷</h1><p>入仕 {view.elapsed}　·　{view.retire}</p></div>
    <div className="st-grid">
      <section className="st-sheet">
        <div className="st-bio"><span className="st-id">{me.name.slice(0,1)}</span>
          <div><h2>{me.name} <small>{me.age} 歲　{me.grade}</small></h2>
            <p>{me.place} · {me.post}</p></div></div>
        <Scores view={view}/>
        <p className="st-note">{view.goal}</p>
        <Facts facts={view.bio}/>
        <h3>任職年表</h3>
        <div className="st-dates"><Facts facts={me.terms}/></div>
        <p className="st-muted">起點 {start.year} 年　·　世界種子 {start.seed}</p>
      </section>
      <div className="st-sheet st-summary">
        <section>
          <h2><Landmark/>地方概況</h2><Facts facts={view.governance}/>
          <p className="st-muted">地方經費與個人財產分開計算。</p>
        </section>
        <section><h2><Users/>人事概況</h2><Facts facts={view.stats}/></section>
      </div>
    </div>
  </>
}
export function Journal({view,inspect}:Play){
  const [news,read]=useState(false)
  return <div className="st-narrow st-log">
    <div className="st-heading"><h1>仕途紀事</h1><p>從報到至今，回看你的決定、同僚去向與歷年考察。</p></div>
    <div className="st-sheet">
      <div className="st-filters"><button aria-pressed={!news} onClick={()=>read(false)}><BookOpen/>本局紀事</button>
        <button aria-pressed={news} onClick={()=>read(true)}><CalendarDays/>時報</button></div>
      <Records lines={news?view.news:view.log} inspect={inspect} key={news?'news':'log'}/>
    </div>
  </div>
}
