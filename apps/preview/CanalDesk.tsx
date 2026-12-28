import {useState,type ReactNode} from 'react'
import {ArrowRight,ChevronRight,ChevronsRight,ExternalLink,LockKeyhole,MapPin,Newspaper,NotepadText,ScrollText,UsersRound} from 'lucide-react'
import {type Bundle,careerInWorld} from '../../packages/runtime/world.ts'
import {type Game,action,age,eventsFor,finale,hasSurvey,isSenior,periodLabel,powers,scene,shift,unavailable,witness} from '../../packages/runtime/canal.ts'

function Plan({s}:{s:Game}){
  const bypass=action(s,'bypass')
  const move=action(s,'relocate')
  const build=action(s,'build')
  const measured=hasSurvey(s)
  return <>
    <svg className="draft" viewBox="0 0 320 169" role="img" aria-label={bypass?'廠牆已退到渠外':move?'原址不再建廠':'舊渠與廠牆的交點'}>
      <defs><pattern id="pencil" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="#b89b6e" strokeWidth="1"/></pattern></defs>
      <g stroke="#958b71" fill="none">
        <path d="M0 39L75 19L126 21L211 3M7 54L72 33L143 35L211 20L320 27M0 124L65 115L134 132L200 150L298 138M20 164L79 141L167 162"/>
        <path d="M25 0L64 169M36 0L75 169M269 0L241 169M280 0L252 169"/>
      </g>
      <path d="M0 90Q70 70 163 95T320 67" stroke="#337985" strokeWidth="10" opacity=".45" fill="none" strokeDasharray={measured||build?'none':'7 5'}/>
      <g fill="url(#pencil)" stroke="#6f6042" strokeWidth="1.6">
        <path d="M70 44h16v13H70z M91 48h15v12H91z M78 64h14v7H78z"/>
        {!move&&<path d={bypass?'M128 39H237V84L128 72Z':'M128 39H237V119H128Z'} stroke="#9f392a" strokeDasharray={bypass||build?'none':'5 2'}/>}
      </g>
      <g fill="#493f30" fontSize="12"><text x="69" y="26">渠北</text><text x="149" y="63">{move?'已遷出':build||bypass?'機械廠':'擬建廠區'}</text>
        <text x="9" y="110" fill="#27626a">舊渠</text><text x="292" y="24">北</text>
        <path d="M298 29l-6 17 6-4 6 4z"/>
      </g>
      {!bypass&&!move&&<circle cx="128" cy="87" r="12" fill="none" stroke="#b3412f" strokeWidth="2"/>}
    </svg>
    <p>{move?'另覓新址。':bypass?'圍牆後退，預留排水帶。':build?'廠牆已阻斷舊渠。':measured?'已標出水口，具備提出改圖的依據。':'虛線為傳聞走向，水口有待核實。'}</p>
  </>
}

function Evidence({s}:{s:Game}){
  const spring=isSenior(s)
  const transfer=action(s,'file')||s.borrowed
  const drawer=spring||s.copied||s.pending==='review'||!!s.outcome
  const items=['出工簿','交接清冊','廠址草圖']
  const [doc,view]=useState(s.day>='1991-07-01'?2:s.day>='1985-02-01'?1:0)
  return <div className="evidence">
    <div>{items.map((t,i)=><button key={t} aria-pressed={doc===i} onClick={()=>view(i)}
      disabled={i===2&&s.day<'1991-07-01'||i===1&&s.day<'1985-02-01'}>{t}</button>)}</div>
    <article className="slip"><h3>{['冬修出工簿','移交清冊','機械廠選址圖'][doc]}</h3>
      {doc===2?<Plan s={s}/>:!drawer?<p>未取得舊卷。請先到庫房查閱或等候案卷移交。</p>:doc===1?
        <dl>
          <dt>卷宗</dt><dd>{spring?transfer?s.borrowed?'冬修材料一箱':'原簿、散頁三張':'待逐項點收':'冬修材料一箱'}</dd>
          <dt>保管人</dt><dd>{s.owner}</dd>
          <dt>抄件</dt><dd>{s.copied?'已取得':'未持有'}</dd>
          <dt>原經手</dt><dd>{spring?s.playerSigned?s.name:s.pending==='ledger'?'待簽':'許桂蘭代核':'另案待核'}</dd>
        </dl>:<>
          <dl>
            <dt>原表合計</dt><dd>八十四工日</dd>
            <dt>散頁三張</dt><dd>三 ＋ 四 ＋ 五</dd>
            <dt>應記合計</dt><dd>九十六工日</dd>
            <dt>簿上登記</dt><dd>{s.ledger==='已補'?'九十六':spring?'八十四':'待核原件'}</dd>
          </dl>
          <span className="seal-mark">{s.ledger==='壓件'?'無異議':s.ledger==='已補'?'已補登':'待核'}</span>
        </>}
    </article>
    <small>本局材料 · 虛構　{doc===2?'示意圖，非實測地圖':'按交接記錄更新'}</small>
  </div>
}

function RecordBook({s}:{s:Game}){
  const [annual,set]=useState(false)
  return <div>
    <label className="yr"><input checked={annual} type="checkbox" onChange={e=>set(e.target.checked)}/>包含年度結轉</label>
    <div className="notes-scroll">
      {s.log.filter(r=>annual||r.tag!=='年結').reverse().map((r,i)=><article key={i}>
        <small>{r.day}　·　{r.tag}</small><strong>{r.title}</strong><p>{r.body}</p>
      </article>)}
    </div>
  </div>
}

function Personnel({s}:{s:Game}){
  return <div className="personnel">
    <h3>{s.name} · {s.officer}</h3>
    <p>{powers(s)}。{s.trained?'已參加縣裡培訓。':''}</p>
    <p>出工簿保管人　{s.owner}<br/>1979 年經手簽字　{s.playerSigned?s.name:s.pending==='ledger'?'尚未簽字':isSenior(s)?'同事代核':'到任前，與你無涉'}</p>
    <h3>許桂蘭 · 保管員</h3>
    <p>{s.debt?'你還欠她一次替班。':s.stats.trust>0?'她願意替你找舊卷，也會據實作證。':s.stats.trust<0?'她對你的處理方式心存疑慮。':'還沒有答應替你作證。'}</p>
    <p>本年值班　{witness(s)}<br/>種子 {s.seed}　·　已過 {s.steps} 個半月</p>
    <details><summary>查看 {s.staff.length} 位虛構值班人員</summary><p className="names">{s.staff.join('　')}</p></details>
  </div>
}
function News({b,s}:{b:Bundle;s:Game}){
  const bulletins=b.world.bulletins.slice(0,s.history.cursor).reverse()
  const career=careerInWorld(b,'xi',s.day).at(-1)
  return <div className="notes-scroll">
    <p className="note-hint">史料截至 {s.history.asOf}。報載姓名不授予職權，隸屬依年末名錄推定。查看外部出處需連線。</p>
    <details><summary>當時任職與制度消息</summary>
      <p>已收錄 {s.history.policies.length} 則制度消息。</p>
      {career&&<p>習近平最近一筆已知履歷<br/>{career.start}　{career.role}</p>}
      {s.history.seats.map(r=>{
        const seat=b.archive.seats.find(o=>o.id===r.id)!
        return <p key={r.id}>{seat.org}{seat.post}　{r.holders.map(id=>b.archive.people.find(p=>p.id===id)?.name).join('、')||r.status}</p>
      })}
    </details>
    {bulletins.map(n=><article key={n.id}>
      <small>{n.printed} 見報　·　{n.kind}</small>
      <a href={n.source} rel="noreferrer" target="_blank">{n.title} <ExternalLink size={13}/></a>
      {n.occurred&&<p>發生於 {n.occurred}</p>}
      {n.names&&<p>報載　{n.names.join('、')}</p>}
    </article>)}
  </div>
}
const tabs=[['案卷',ScrollText],['人事',UsersRound],['紀事',NotepadText],['時報',Newspaper]] as const
function Sidebar({s,b}:{s:Game;b:Bundle}){
  const [tab,set]=useState(0)
  return <div className="desk-side">
    <div className="desk-tabs">{tabs.map(([t,Icon],i)=><button aria-pressed={tab===i} key={t} onClick={()=>set(i)}><Icon size={17}/>{t}</button>)}</div>
    <section className="desk-side-body">
      {tab===0?<Evidence key={s.day} s={s}/>:tab===1?<Personnel s={s}/>:tab===2?<RecordBook s={s}/>:<News b={b} s={s}/>}
    </section>
    <section className="balance"><h3>本局變化 <small>相對於開局</small></h3>
      <div>{([['信任','trust'],['表現','merit'],['家庭','family'],['排水','water'],['招工','jobs'],['收支','budget']] as const).map(([label,key])=>{
        const v=s.stats[key]
        return <span key={key}>{label}<strong className={v<0?'loss':v>0?'gain':''}>{v>0?'+':''}{v}</strong></span>
      })}</div>
    </section>
  </div>
}

type DeskProps={b:Bundle;s:Game;busy:boolean;move:(to:string,key?:string)=>void;controls:ReactNode;restart:()=>void}
function Next({s,busy,move}:{s:Game;busy:boolean;move:DeskProps['move']}){
  const [month,setMonth]=useState(shift(s.day).slice(0,7))
  const [half,setHalf]=useState(shift(s.day).slice(8))
  const next=eventsFor(s.origin).find(e=>e.day>s.day)?.day??finale
  const target=month+'-'+half
  const valid=!!month&&target>s.day&&target<=finale
  const last=s.log.filter(l=>l.tag==='選擇').at(-1)!
  return <>
    <div className="doc-head">辦理回音 <small>{last.day}</small></div>
    <h1>{last.title}</h1>
    <p className="reading">{last.body}</p>
    {s.day!==last.day&&<p className="ink-note">你已推進至 {periodLabel(s.day)}，事件與年度結轉保留在紀事裡。</p>}
    <div className="time-skip">
      <button disabled={busy} className="jade-btn" onClick={()=>move(finale)}>
        {next===finale?'查看結案':'推進至下一件事'}<ChevronsRight size={20}/></button>
      <div className="file-ops">
        <button disabled={busy} onClick={()=>move(shift(s.day))}>推進半個月</button>
        <button disabled={busy} onClick={()=>move(shift(s.day,24)>finale?finale:shift(s.day,24))}>推進一年</button>
      </div>
      <details><summary>指定年月</summary>
        <div className="file-ops">
          <input type="month" aria-label="指定年月" value={month} min={s.day.slice(0,7)} max="1993-01" onChange={e=>setMonth(e.target.value)}/>
          <select value={half} aria-label="半月" onChange={e=>setHalf(e.target.value)}><option value="01">上半月</option><option value="16">下半月</option></select>
          <button disabled={busy||!valid} onClick={()=>move(target)}>前往</button>
        </div>
      </details>
      <small>推進途中遇到需要你決定的事就會停下。</small>
    </div>
  </>
}

export function CanalDesk({s,b,busy,move,controls,restart}:DeskProps){
  const e=scene(s)
  const end=s.outcome
  const after=s.day>b.world.cutoff
  const items=eventsFor(s.origin)
  const current=items.filter(i=>i.day<=s.day).length
  const printed=b.world.bulletins.slice(0,s.history.cursor)
  const contextDay=e?.id==='ledger'?'1978-12-24':e?.id==='flood'?'1991-07-15':undefined
  const lead=printed.find(n=>n.printed===contextDay)??printed.at(-1)
  const flood=s.log.find(l=>l.title==='渠北告急')
  return <div className="desk">
    <div className="desk-title">
      <div><strong>鳳陽水渠案</strong><span>{after?'本局後續':'虛構案情'}</span></div>
      <div className="save-buttons">{controls}</div>
    </div>
    <header className="era">
      <div className={'season '+(s.day<'1991-07-01'?'spring':'south')}/>
      <div className="era-info">
        <span><MapPin size={14}/>安徽省 · {s.history.region} · 鳳陽縣</span>
        <strong>{periodLabel(s.day)}</strong>
        <div>{s.name}　{age(s)} 歲　<i/>　{s.officer}</div>
      </div>
    </header>
    <div className="desk-grid">
      <article className="paper" aria-live="polite">
        {end?<><div className="doc-head">結案回執 <small>鳳陽 · 存查</small></div>
          <h1>{end.title}</h1>
          <div className="outcomes">
            <h3>十二個工日</h3><p>{end.account}</p>
            <h3>廠址與水路</h3><p>{end.project}</p>
            <h3>組織意見</h3><p>{end.career}</p>
            <h3>回到家</h3><p>{end.family}</p>
          </div>
          <details className="trail"><summary>回看本局 {current} 次決定</summary>
            {s.log.filter(r=>r.action).map(l=><p key={l.action}><strong>{l.day}　{l.title}</strong><br/>{l.body}</p>)}</details>
          <p className="ink-note">史料止於 {b.world.cutoff}，此後只結算你的選擇。短篇至此完結。</p>
          <button className="jade-btn" onClick={restart}>返回劇本選擇 <ArrowRight size={17}/></button>
        </>:e?<div key={e.id}>
          <div className="doc-head"><span>第 {current} / {items.length} 卷　·　{e.chapter}</span><small>{e.doc}</small></div>
          <h1>{e.title}</h1><p className="reading">{e.body}</p>
          {e.id==='grain'&&s.debt&&<p className="ink-note">那年是許桂蘭替你挨戶跑的，你還欠她一次替班。</p>}
          {e.id==='flood'&&<p className="ink-note">{flood?.body}</p>}
          {e.id==='plan'&&s.borrowed&&<p className="ink-note">你可以動用縣裡的測量隊，免去鄉裡的重測費。</p>}
          {e.id==='review'&&<p className="ink-note">{!isSenior(s)?'你只須交代到任後的工作。':s.playerSigned?'冬修簿上留有你的簽字。':'當年由許桂蘭代為核對。'}</p>}
          <p className="pencil">{e.foot}</p>
          <div className="options">{e.options.map((o,i)=>{
            const locked=unavailable(s,o.id)
            return <button key={o.id} disabled={busy||!!locked} onClick={()=>move(s.day,o.id)}>
              <b>{'甲乙丙丁'[i]}</b>
              <span><strong>{o.title}</strong><small>{locked||o.cost}</small></span>
              {locked?<LockKeyhole size={16}/>:<ChevronRight size={18}/>}
            </button>
          })}</div>
        </div>:<Next key={s.day} s={s} busy={busy} move={move}/>}
        {lead&&!after&&<a className="dispatch" href={lead.source} rel="noreferrer" target="_blank">
          <Newspaper size={18}/><span>時報　{lead.printed}<strong>{lead.title}</strong></span><ExternalLink size={15}/></a>}
      </article>
      <Sidebar b={b} s={s}/>
    </div>
    <p className="fiction">隸屬按名錄推定，地方數值為遊戲模擬。時報按見報日期開放。</p>
  </div>
}
