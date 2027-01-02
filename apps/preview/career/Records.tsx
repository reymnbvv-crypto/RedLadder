import {useState} from 'react'
import {Banknote,BookOpen,CalendarDays,ContactRound,Landmark,MessageSquare,Receipt as LedgerIcon,Search,Users,Wallet} from 'lucide-react'
import type {Intent,Dossier,Officer,RecordLine} from '../../../packages/career/api.ts'
import {amount,Contact,Facts,Modal,Options,Receipt,Select,showIntent,Timeline,type Play} from './ui.tsx'
import {Relations} from './Relations.tsx'
import type {Group} from '../../../packages/career/directory.ts'
import {Later} from './Later.tsx'
import {RelatedPromises} from './Commitments.tsx'
import {RelatedDeals} from './DealLinks.tsx'
import {Scores} from './Desk.tsx'
import {LocalConditions} from './Regional.tsx'
import {FinancePanel} from './Finance.tsx'
import {HoldingsPanel} from './Holdings.tsx'
import {KinPanel} from './Kin.tsx'
import {EnterprisePanel} from './Enterprise.tsx'
import {meetingModes,type Domain} from '../../../packages/career/api.ts'
import {orderScope} from '../../../packages/career/orderScope.ts'

export function Person(props:Play & {person:Dossier;close:()=>void}){
  const {person:p,act,busy,close,view}=props
  const [visited,mark]=useState(false)
  const [confirming,confirm]=useState<string>()
  const current=p.actions.find(o=>o.id===confirming&&o.confirm&&!o.disabled)
  const visit=async(intent:Intent)=>{
    confirm(undefined)
    if(await act({type:'visit',id:p.id,intent}))mark(true)
  }
  const roles=new Set(view.relations.directory.groups.flatMap(group=>group.rows.filter(row=>row.id===p.id).map(row=>row.role)))
  return <Modal title="人物檔案" close={close}>
    <div className="st-bio"><span className="st-id">{p.name.slice(0,1)}</span>
      <div><h3>{p.name} <small>{p.age} 歲　{p.grade}</small></h3><p>{p.place} · {p.post}</p></div>
    </div>
    {!!roles.size&&<div className="st-known-roles">{[...roles].map(role=><small key={role}>{role}</small>)}</div>}
    <p className="st-note">{p.relation}　{p.hint}</p>
    <RelatedPromises play={props} person={p.id} close={close}/>
    <RelatedDeals play={props} person={p.id} close={close}/>
    {view.active&&!!p.actions.length&&<>
      {view.relations.orders.some(o=>o.done<6)&&p.actions.some(o=>!o.disabled&&['承接要務','培養後進'].includes(o.id))&&
        <p className="st-muted">目前另有 {view.relations.orders.filter(o=>o.done<6).length} 件差事，還需 {view.relations.orders.reduce((n,o)=>n+6-o.done,0)} 個時段。接下新差事要另排 6 個主持工作時段。</p>}
      {view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
      <div className="st-actions st-visits">{p.actions.map(o=>
        <button key={o.id} className="st-quiet" title={o.disabled??o.detail} aria-label={o.id==='推薦'?'推薦後備培訓':o.title} disabled={busy||!p.canVisit||!!o.disabled}
          onClick={()=>o.confirm?confirm(o.id):void visit(o.id as Intent)}>{o.id==='推薦'?'推薦後備培訓':o.title}</button>)}
      </div>
      {current&&<Modal title="確認變更立場" close={()=>confirm(undefined)}>
        <p>{current.detail}</p><p className="st-alert">{current.confirm}</p>
        <div className="st-actions"><button type="button" className="st-quiet" onClick={()=>confirm(undefined)}>返回考慮</button>
          <button type="button" className="st-primary" disabled={busy} onClick={()=>void visit(current.id as Intent)}>確認{current.title}</button></div>
      </Modal>}
      {visited&&<p className="st-note" role="status"><strong>接洽回覆</strong>　{view.briefing}</p>}
      <p className="st-muted">每半月可主動接洽同一人一次。每次占 1 個時段和 5 點精力，還有 {3-view.visits} 個時段。</p>
      {p.actions.find(o=>o.id==='推薦')?.disabled&&<p className="st-muted">推薦受限 · {p.actions.find(o=>o.id==='推薦')?.disabled}</p>}
      <details className="st-notes"><summary>接洽條件與承諾</summary>
        <Facts facts={p.actions.map(o=>({label:o.title,value:o.disabled??o.detail}))}/>
      </details>
    </>}
    <Facts facts={p.bio}/>
    <h3>任職履歷</h3>
    <div className="st-dates"><Facts facts={p.terms}/></div>
    <h3>已知往來</h3>
    {p.links.length?<Facts facts={p.links}/>:<p className="st-muted">未得知其他往來。曾經共事也不代表立場相同。</p>}
  </Modal>
}

function Posting({view,act,busy}:Play){
  const {options,current,limits}=view.intent
  const [key,pick]=useState('')
  const byKey=new Map(options.map(o=>[o.key,o]))
  const choice=byKey.get(key)??options.find(o=>!o.blocked)??options[0]
  const locked=busy||!!view.decision
  return <section className="st-aim" aria-label="任用去向">
    <h3>任用去向</h3>
    <p aria-live="polite">{current||'尚未提出具體意願'}</p>
    <p className="st-muted">表達意願不占時段或精力。能否任用仍取決於實缺、資格、競爭與組織安排。</p>
    {!!limits?.length&&<Facts facts={limits}/>}
    <Select label="已知去向" value={choice.key} options={[...byKey.keys()]} onChange={pick} disabled={busy}
      format={key=>{const o=byKey.get(key)!;return o.title+(o.blocked?'（暫不可選）':'')}}/>
    <div aria-live="polite">
      <strong>{choice.title}</strong>
      <small>消息來源 · {choice.source}</small>
      <p className="st-muted">{choice.detail}</p>
      {choice.blocked&&<p className="st-alert">{choice.blocked}</p>}
    </div>
    {view.decision&&<a className="st-text" href="#career/desk">先處理「{view.decision.title}」</a>}
    <div className="st-actions">
      <button type="button" className="st-primary" disabled={locked||!!choice.blocked}
        onClick={()=>void act({type:'aim',key:choice.key},'已提出任用意願。')}>{current?'更改意願':'提出意願'}</button>
      {current&&<button type="button" className="st-quiet" disabled={locked}
        onClick={()=>void act({type:'aim',key:''},'已撤回任用意願。')}>撤回意願</button>}
    </div>
  </section>
}

export function Team(props:Play){
  const {view,busy,run,inspect}=props
  const {central,agency}=view.coordination
  const {directory,promises,perception}=view.relations
  const route=location.hash.split('/')[2]
  const [area,select]=useState<Group|'名冊'|'關係圖與消息'>(route==='network'?'關係圖與消息':route==='contacts'?'名冊':'升遷關係人')
  const tabs=[...directory.groups.map(g=>g.label),'名冊','關係圖與消息'] as const
  const group=directory.groups.find(g=>g.label===area)
  const [scope,filter]=useState('全部')
  // 委派直接用交接簿當期的人選，避免另推資格或把舊案錯當現職權。
  const projects=new Map<number,string[]>()
  if(area==='下屬'&&!central)for(const item of view.region.cards){
    const assign=item.commands.find(c=>c.mode==='assign')
    if(!assign)continue
    for(const o of item.people){
      const key='「'+item.title+'」'+(o.detail.includes('專業對口')?'對口':'')+(assign.disabled?'（'+assign.disabled+'）':'')
      projects.set(o.id,[...projects.get(o.id)??[],key])
    }
  }
  const rows=group?.rows.filter(r=>scope==='全部'||(scope==='委派人選'?projects.has(r.id):r.role===scope))??[]
  const [q,set]=useState('')
  const [results,put]=useState<Officer[]>()
  const [query,find]=useState('')
  const [count,more]=useState(24)
  const list=results??view.team
  const contacts=new Map(view.team.map(p=>[p.id,p]))
  function change(item:typeof area){
    select(item);filter('全部')
    set('');put(undefined);find('');more(24)
  }
  return <>
    <div className="st-heading"><h1>人事名冊</h1><p>{central?
      (agency||'中央機關')+' · 班子與分工按機關查閱，往來紀錄包含曾接洽的其他單位。':
      '按當前職權與已知往來查人。點選姓名可看履歷、核對紀錄或安排接洽。'}</p></div>
    <div className="st-filters st-people-tabs" role="group" aria-label="人事分類">
      {tabs.map(item=><button key={item} type="button" aria-label={item} aria-pressed={item===area}
        onClick={()=>change(item)}>{item}{item==='人情與承諾'&&!!promises.length&&<b>{promises.length}</b>}</button>)}
    </div>
    {area==='人情與承諾'&&<a className="st-text" href="#career/ties/promises">查看全部承諾與請託</a>}
    {area==='關係圖與消息'?<Relations {...props}/>:<div className="st-grid st-roster">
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
          <input name="officer" type="search" placeholder="搜尋姓名、地名或職務" aria-label="查詢官員" maxLength={36}
            value={q} onChange={e=>{set(e.target.value);if(!e.target.value.trim()){put(undefined);find('')}}}/>
          <button className="st-primary" type="submit" disabled={busy}>搜尋</button>
        </form>
        {group&&!results?<div className="st-role-sheet">
          <h2><Users/>{group.label}<small>{rows.length} 筆</small></h2>
          {(area==='升遷關係人'||area==='競爭者')&&<strong className="st-role-target">{directory.target}</strong>}
          <p className="st-muted">{group.hint}</p>
          {area==='升遷關係人'&&showIntent(view)&&<Posting {...props}/>}
          {area==='下屬'&&<div className="st-filters">{(central?['全部','直屬下屬']:['全部','直屬下屬','委派人選']).map(key=>
            <button key={key} type="button" aria-pressed={scope===key} onClick={()=>{filter(key);more(24)}}>{key}</button>)}</div>}
          <div className="st-roll">
            {rows.slice(0,count).map((r,i)=><button type="button" key={r.id+'-'+i} className="st-role-card"
              disabled={busy} onClick={()=>inspect(r.id)}>
              <span className="st-role-name"><strong>{r.name}</strong><span>{r.role}</span><small>{r.standing}</small></span>
              <span>{r.place} · {r.post} · {r.grade}</span>
              {projects.has(r.id)&&<span className="st-role-plan">交接簿委派人選 · {projects.get(r.id)!.join('、')}</span>}
              <span className="st-role-plan">{r.next}</span>
              <small>{r.source}</small>
            </button>)}
          </div>
          {rows.length>count&&<button type="button" className="st-quiet" onClick={()=>more(c=>c+24)}>顯示更多 · 尚有 {rows.length-count} 筆</button>}
          {!rows.length&&<p className="st-note">{scope==='委派人選'?'當前沒有可供委派的專案人選。':scope==='直屬下屬'?'目前沒有直屬下屬。':group.empty}</p>}
        </div>:<>
        <div className="st-between">
          <h2><Users/>{results?'搜尋結果':central?'機關同僚與往來':'班子與往來'}<small>{list.length} 人</small></h2>
          {results&&<button className="st-text" onClick={()=>change(area)}>回到{area}</button>}
        </div>
        {results&&<p className="st-muted">符合「{query}」的名冊{list.length?'共 '+list.length+' 人。':'暫無人選。'}</p>}
        <div className="st-roll">{list.slice(0,count).map(p=><Contact key={p.id} person={contacts.get(p.id)??p} inspect={inspect} disabled={busy}/>)}</div>
        {list.length>count&&<button className="st-quiet" onClick={()=>more(c=>c+24)}>顯示更多 · 尚有 {list.length-count} 人</button>}
        </>}
      </section>
      <div className="st-sheet st-summary">
        {!!promises.length&&area!=='人情與承諾'&&<section>
          <h2><MessageSquare/>待履行承諾</h2>
          <Facts facts={promises.slice(0,3)}/>
          <button className="st-text" onClick={()=>change('人情與承諾')}>查看人情與承諾</button>
        </section>}
        <section>
          <h2><ContactRound/>{view.boss?.relation??'主管'}</h2>
          {view.boss?<Contact person={view.boss} inspect={inspect} disabled={busy}/>:<p className="st-muted">目前沒有主管資料。</p>}
          {view.duty.career.lead&&<p className="st-note">{view.duty.career.lead}</p>}
          <p className="st-muted">{view.goal}</p>
        </section>
        <section className="st-dates">
          <h2><MessageSquare/>我的往來</h2>
          <p className="st-muted">{perception}</p>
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
      <select name="recordType" aria-label="紀錄類別" value={kind} onChange={e=>choose(e.target.value)}>
        <option>全部</option>{kinds.map(v=><option key={v}>{v}</option>)}
      </select>
      <select name="recordYear" aria-label="紀錄年份" value={edition} onChange={e=>select(e.target.value)}>
        <option value="">歷年</option>{years.map(v=><option key={v}>{v}</option>)}
      </select>
      <input name="recordSearch" type="search" placeholder="搜尋紀錄" aria-label="搜尋紀錄" value={q} onChange={e=>set(e.target.value)}/>
    </div>
    <Timeline lines={filtered} inspect={inspect} key={kind+q+edition}/>
  </>
}

const sections=['日常家計','收付','親屬','資產','企業'] as const
export function Family(props:Play){
  const {view,busy,act,inspect}=props
  const [part,show]=useState<typeof sections[number]>(location.hash.startsWith('#career/family/kin/')?'親屬':'日常家計')
  const domain:Domain=part==='企業'?'企業':part==='資產'||part==='收付'?'財產':'家事'
  const f=view.family,{outlook}=f
  const deposits=view.finance.deposits
  const investments=view.holdings.items.filter(x=>!x.disputed&&x.portion===100)
  const guests=view.team.filter(p=>f.guests.includes(p.id))
  const [chosen,invite]=useState<number>()
  const guest=guests.find(o=>o.id===chosen)??guests[0]
  const net=f.income-f.expenses
  const isAgreement=(id:string)=>['separate','match','together','arrange','split'].includes(id)
  const isHome=(id:string)=>id==='home'||id.startsWith('home-')
  const housing=f.options.filter(o=>isHome(o.id))
  const expenses=f.options.filter(o=>!isAgreement(o.id)&&!isHome(o.id))
  const dinner=expenses.find(o=>o.id==='gather')
  const agreements=f.options.filter(o=>isAgreement(o.id))
  return <>
    <div className="st-heading">
      <h1>家庭帳</h1><p>{f.spouse}　·　{f.children}</p>
      {f.spouseId!=null&&<button type="button" className="st-text" onClick={()=>inspect(f.spouseId!)} disabled={busy}>查看配偶履歷與職務</button>}
    </div>
    <nav className="st-family-nav" aria-label="家計分頁">
      {sections.map(s=><button className="st-quiet" key={s} aria-pressed={s===part} onClick={()=>show(s)}>{s}</button>)}
      {!view.ended&&!view.confined&&<span className="st-muted">剩餘 {3-view.visits} 個時段 · 精力 {view.energy}</span>}
    </nav>
    {view.confined&&<p className="st-note">人身受限期間只可查閱家庭帳。醫療和遺囑由「履歷」辦理，案件依送達文書處理。</p>}
    {part!=='日常家計'&&!view.ended&&!view.confined&&<div className="st-between st-house-order">
      <p className="st-muted">{view.decision?<a href="#career/desk">先處理「{view.decision.title}」</a>:view.visits>=3||view.energy<2?
        '本期時段或精力不足，仍可查閱。':'查閱不花時間。主動辦理每次占 1 個時段及 2 點精力。'}</p>
      <Select label={domain+'委託'} options={meetingModes} value={view.orders[domain]} disabled={busy}
        onChange={mode=>void act({type:'order',area:domain,mode},'已更新'+domain+'安排')}/>
      {view.orders[domain]!=='重點親議'&&<small>{view.orders[domain]==='逐案親議'?
        domain==='家事'?'年末另議下一年的家用預算。':domain==='企業'?'每年親自核對參股企業的經營安排。':'估值明顯變動時另議是否轉售。':
        orderScope[domain]}</small>}
    </div>}
    <Receipt play={props} match={a=>part==='資產'&&a.type==='asset'||part==='企業'&&a.type==='business'}/>
    {part==='收付'?<FinancePanel {...props}/>:part==='親屬'?<KinPanel {...props}/>:part==='資產'?<HoldingsPanel {...props}/>:
      part==='企業'?<EnterprisePanel {...props}/>:<>
    <div className="st-grid">
      <div className="st-sheet">
        <div className="st-between"><h2><Wallet/>家庭財產</h2><span className="st-tag">和睦 {f.harmony} / 100</span></div>
        <dl className="st-money st-money-total">
          <div><dt>共同帳餘額</dt><dd>{amount(f.cash)}</dd></div>
          <div><dt>住房與共有權益</dt><dd>{amount(f.assets)}</dd></div>
          <div><dt>待償負債</dt><dd>{amount(f.debt)}</dd></div>
        </dl>
        <section aria-label="家計概況" className={'st-outlook'+(outlook.warning?' st-short':'')}>
          <div className="st-between"><strong>可用餘額</strong><b>{amount(outlook.available)}</b></div>
          <p>已預留一個月的缺口及其餘未付款。{outlook.text}</p>
          {!!outlook.future.length&&<><strong>已知的家庭安排</strong>
            <ul>{outlook.future.map((row,i)=><li key={i}>{row}</li>)}</ul></>}
        </section>
        {f.agreements.length>0&&<>
          <h3>住處與家庭約定</h3>
          <Facts facts={f.agreements}/>
        </>}
        {!!f.pupils?.length&&<>
          <h3>子女成長與資助</h3>
          {view.decision&&<p className="st-muted">先處理辦公桌上的決定，再調整教育或答覆子女。</p>}
          {f.pupils.map(row=><details className="st-pupil" key={row.id}>
            <summary>{row.title}</summary>
            <p className="st-muted">{row.detail}</p>
            {!view.ended&&!view.confined&&row.options.length>0&&
              <Options items={row.options} choose={id=>void act({type:'spend',id})} busy={busy||!!view.decision}/>}
          </details>)}
        </>}
        {!view.ended&&!view.confined&&<>
          <h3>生活安排</h3>
          <p className="st-muted">選定後每月從共同帳支付，隨時能調整。長期短缺會消耗積蓄。</p>
          <div className="st-filters st-budgets" role="group" aria-label="生活水準">
            {f.budgetOptions.map(({budget,costs,balance,effect})=><button type="button" key={budget} disabled={busy}
              aria-label={budget} aria-pressed={budget===f.budget} aria-description={[costs,balance,effect].join('。')}
              onClick={()=>{if(f.budget!==budget)void act({type:'budget',budget},'家計已改為'+budget+'。')}}>
              <strong>{budget}</strong>
              <span><span>{costs}</span><span>{balance}</span><small>{effect}</small></span>
            </button>)}
          </div>
          {housing.length>0&&<details className="st-housing">
            <summary>住房安排 · 比較住處與費用</summary>
            <p className="st-muted">每月可辦一件住房或額外收支。報價以當年幣值估算，房貸按購屋時約定計息。另購的投資住房請到「資產」查閱。</p>
            <Options items={housing} choose={id=>void act({type:'spend',id})} busy={busy}/>
          </details>}
          <h3>額外收支</h3>
          {guest&&dinner&&<div className="st-guests">
            <label className="st-input"><span>聚餐邀請對象</span>
              <select name="guest" value={guest.id} aria-label="聚餐邀請對象" disabled={busy||!!dinner.disabled} onChange={e=>invite(Number(e.target.value))}>
                {guests.map(p=><option value={p.id} key={p.id}>{p.name} · {p.post}</option>)}
              </select>
            </label>
          </div>}
          {expenses.length?<Options items={expenses}
            choose={id=>void act(id==='gather'?{type:'spend',id,guest:guest?.id}:{type:'spend',id})} busy={busy}/>:
            <p className="st-muted">本月已安排一筆額外收支，下個月可再安排。</p>}
          {agreements.length>0&&<>
            <h3>家庭協商</h3>
            {view.decision&&<p className="st-muted">請先<a href="#career/desk">處理「{view.decision.title}」</a>，再商量新安排。</p>}
            <Options items={agreements} choose={id=>void act({type:'spend',id})} busy={busy||!!view.decision}/>
          </>}
        </>}
      </div>
      <section className="st-sheet">
        <h2><Banknote/>本月家用預算</h2>
        <dl className="st-money">
          <div><dt>共同收入</dt><dd>{amount(f.income)}</dd></div>
          <div><dt>預計支出</dt><dd>{amount(f.expenses)}</dd></div>
        </dl>
        <div className={'st-note st-between'+(net<0?' st-alert':'')}>預估結餘 <strong>{amount(net)}</strong></div>
        <Facts facts={f.breakdown}/>
        <p className="st-muted">{f.note}</p>
        <h3>今年收支與準備金</h3>
        <Facts facts={outlook.details}/>
        <p className="st-muted">年內實支包含大額購置、轉帳與還本。借入款只計入現金增減。</p>
        <h3>本人資產與養老</h3>
        <Facts facts={[
          {label:'本人帳',value:amount(view.finance.personal)},
          {label:'定存本金',value:amount(deposits.reduce((n,d)=>n+d.principal,0))+(deposits.length?'，下一筆 '+deposits[0].end+' 到期':'')},
          {label:'本人獨有資產',value:amount(investments.reduce((n,item)=>n+item.share,0))+'，未計入共同帳。'}
        ]}/>
        <p className="st-muted">在「收付」安排定存或轉入家計，在「資產」查估值與持分。退休後仍須支付房貸和家用，遺囑在「履歷」辦理。</p>
      </section>
    </div>
    <section className="st-sheet st-ledger">
      <h2><LedgerIcon/>歷年帳目</h2>
      <Records lines={f.ledger}/>
    </section>
    </>}
  </>
}
function Committee({view,inspect,busy}:Play){
  const c=view.committee
  if(!c)return null
  return <details className="st-committee">
    <summary>第{c.term}屆中央委員會名冊</summary>
    <p className="st-muted">{c.at} 選出 · 本局模擬名額。當選委員可與公職並存，專職調任以交接日為準。</p>
    {view.centralReport&&<>
      <h3>中央分工{view.centralReport.projected?' · 推演':''}</h3>
      {['總書記','黨軍委主席','國家主席','國家副主席','國家軍委主席','國務院總理','政治局常委','政治局委員'].map(office=>{
        const rows=view.centralReport!.cabinet.filter(a=>a.office===office)
        return rows.length?<div key={office}><b>{office}</b><div className="st-filters">{rows.map(a=>
          <button key={a.id} type="button" disabled={busy} onClick={()=>inspect(a.id)}>{a.name}{a.id===view.me.id?'（本人）':''}{rows.length===1?' · '+a.from:''}</button>
        )}</div></div>:null
      })}
      {view.centralReport.amendment!=='待議'&&<p>主席、副主席連任條款修正案 · {view.centralReport.amendment}</p>}
      {!!view.centralReport.policy?.length&&<details><summary>施政紀錄與跨屆回報</summary>{view.centralReport.policy.map((a,i)=>
        <p key={i}><small>{a.date}</small>　{a.text}</p>)}</details>}
      <details><summary>近期中央公報</summary>{view.centralReport.history.map((a,i)=>
        <p key={i}><small>{a.date}</small>　{a.text}</p>)}</details>
    </>}
    <p>正式委員 {c.principals.length}／{c.full} 人　待遞補 {c.vacancies} 席</p>
    <div className="st-filters">{c.principals.map(person=>
      <button type="button" key={person.id} disabled={busy} onClick={()=>inspect(person.id)}>{person.name}{person.id===view.me.id?'（本人）':''}</button>)}</div>
    <p>候補委員 {c.reserves.length}／{c.alternate} 人 · 依原順位排列</p>
    <div className="st-filters">{c.reserves.map(person=>
      <button type="button" key={person.id} disabled={busy} onClick={()=>inspect(person.id)}>{person.name}{person.id===view.me.id?'（本人）':''}</button>)}</div>
  </details>
}
export function Life(play:Play){
  const {view}=play,c=view.coordination
  const {me,start}=view
  const takeover=!!(start.scenario||start.route||start.mirror)
  return <>
    <div className="st-heading"><h1>個人履歷</h1><p>{takeover?'接任':'入仕'} {view.elapsed}　·　{view.retire}</p></div>
    <Later play={play}>
    <div className="st-grid">
      <section className="st-sheet">
        <div className="st-bio"><span className="st-id">{me.name.slice(0,1)}</span>
          <div><h2>{me.name} <small>{me.age} 歲　{me.grade}</small></h2>
            <p>{me.place} · {me.post}</p></div></div>
        <Scores view={view}/>
        <p className="st-note">{view.goal}</p>
        <Facts facts={view.bio}/>
        <Committee {...play}/>
        {view.reviewReceipt&&<section>
          <h3>最近一次考察回執</h3>
          <strong>{view.reviewReceipt.heading}</strong>
          <p>{view.reviewReceipt.summary}</p>
          {view.reviewReceipt.files.length?<details>
            <summary>已採認且可回查的原卷 · {view.reviewReceipt.files.length} 件</summary>
            {view.reviewReceipt.files.map((f,i)=>f.work===undefined?<p key={i}>{f.text}</p>:
              <a key={i} className="st-text" href={'#career/desk/work/'+f.work}>{f.text} · 查閱工程卷宗</a>)}
          </details>:<p className="st-muted">本次無法逐件指認可回查的採認原卷。</p>}
        </section>}
        <h3>任職年表</h3>
        <div className="st-dates"><Facts facts={me.terms}/></div>
        <p className="st-muted">{takeover?'接任於 '+view.bio.find(b=>b.label==='接任日期')?.value:'起點 '+start.year+' 年'}　·　世界種子 {start.seed}</p>
      </section>
      <div className="st-sheet st-summary">
        {c.central?<section className="st-coordination">
          <h2><Landmark/>機關概況</h2>
          {c.agency&&!c.role.startsWith(c.agency)&&<strong>{c.agency}</strong>}
          {c.role&&<p>{c.role}</p>}
          <Facts facts={c.brief}/>
          {view.active&&!!(c.options.length||c.history.length||c.brief.length)&&
            <a className="st-text" href="#career/desk/coordination">查看部門協調</a>}
        </section>:<section>
          <h2><Landmark/>地方概況</h2><Facts facts={view.governance}/>
          <p className="st-muted">地方經費與個人財產分開計算。</p>
          <LocalConditions view={view}/>
          {view.active&&!!(c.options.length||c.history.length||c.brief.length)&&
            <a className="st-text" href="#career/desk/coordination">查看政策協調</a>}
        </section>}
        <section><h2><Users/>人事概況</h2><Facts facts={view.stats}/></section>
      </div>
    </div>
    </Later>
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
