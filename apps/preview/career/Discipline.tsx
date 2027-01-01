import {assisted} from '../../../packages/career/api.ts'
import {useLayoutEffect,useState} from 'react'
import {Archive,BookOpenCheck,FileCheck2,Files,Landmark,MailOpen,Scale} from 'lucide-react'
import {ownPending,pendingReply,useDisplay} from './Worklist.tsx'
import {Facts,Modal,Receipt,Select,Timeline,type Play} from './ui.tsx'
import {Assignments,Posting,Patrol} from './Supervision.tsx'
import {Hearing} from './Hearing.tsx'
import './discipline.css'

const routes={本人卷宗:'personal',主動說明:'statement',當期制度:'procedure',紀檢仕途:'career',承辦卷宗:'work',巡視巡察:'patrol'} as const
const tabs=Object.keys(routes) as (keyof typeof routes)[]
function Source(play:Play){
  const {view,act,busy}=play
  const {warnings,receipts}=view.cases
  const [choose,pick]=useState('')
  const item=receipts.find(o=>o.id===choose)??receipts[0]
  const blocked=busy||view.ended||!!view.decision||view.visits>=3||view.energy<2
  return <div className="st-grid">
    <section className="st-sheet">
      <h2><FileCheck2/>向組織說明</h2>
      <p>可就已知收付款、約定或本人簽辦主動提出說明，附上該筆材料。主管機關按當時制度核對來源和個人責任。</p>
      <Receipt play={play} match={a=>a.type==='case'&&a.mode==='自行說明'}/>
      {!item?<p className="st-note">尚無可提交的已知憑據。</p>:<>
        <Select label="本人經手或取得的憑據" value={item.id} options={receipts.map(r=>r.id)}
          onChange={pick} format={id=>receipts.find(o=>o.id===id)!.label}/>
        <p className="st-note">{item.when} 得知<br/>{item.label}</p>
        <p className="st-muted">{view.decision?'請先處理辦公桌上的來文。':'提出說明占1 個時段與2 點精力。'}</p>
        <button className="st-primary" disabled={blocked}
          onClick={()=>void act({type:'case',mode:'自行說明',id:item.id},'已向主管機關提交說明')}>具名說明並附憑據</button>
      </>}
    </section>
    <section className="st-sheet">
      <h2><Scale/>利益衝突</h2>
      <p className="st-muted">這裡整理本人已知的事項，實際調查以正式通知為準。</p>
      <Timeline lines={warnings} empty={view.start.difficulty==='寫實'?'寫實模式請逐筆核對自己的往來。':'沒有需要另行核對的往來提醒。'}/>
      <a className="st-text" href="#career/ties">查閱利益往來</a>
    </section>
  </div>
}
function Procedure({view}:Play){
  const {place,agency,system,channels,measures,rules,notes}=view.cases
  return <div className="st-grid">
    <section className="st-sheet">
      <h2><Landmark/>現職與受理機關</h2>
      <p className="st-note">{place} · {agency}</p>
      <Facts facts={channels}/>
      <h3>可用措施</h3>
      <p>{measures.join('、')||'目前只列受理和移送。'}</p>
      <p className="st-muted">各案仍須核對身分、案由、交接日、辦案權限、授權與批准條件。</p>
      {notes.map(line=><p className="st-note" key={line}>{line}</p>)}
    </section>
    <section className="st-sheet">
      <h2><BookOpenCheck/>制度沿革</h2>
      <p className="st-muted">{system.iso} 起的本半月。遇制度交接，以實際程序日為準。</p>
      <Facts facts={[
        {label:'黨內監督',value:system.party},{label:'行政監督',value:system.administration},
        {label:'職務犯罪偵查或調查',value:system.criminal},{label:'人身限制',value:system.detention},
        {label:'巡視',value:system.inspection},{label:'巡察',value:system.patrol},
        {label:'派駐',value:system.stationed}
      ]}/>
      <h3>本期管轄依據</h3>
      <p>{rules.join('、')||'尚待核對當地交接。'}</p>
      <p className="st-muted">依公開轉錄和劇本設定推演，未核定的地方交接日另列待核。虛構案情不涉及史料人物。</p>
    </section>
  </div>
}
function Contact({play,file}:{play:Play;file:Play['view']['cases']['files'][number]}){
  const {view,busy,act}=play
  const [person,pick]=useState(-1),[mode,ask]=useState<'爭取支持'|'請託干預'>()
  const friend=file.contacts.find(q=>q.id===person)??file.contacts[0]
  if(!friend)return file.response?<p className="st-note">{file.response}</p>:null
  const blocked=busy||view.ended||view.confined||!!view.decision||view.visits>=3||view.energy<2
  return <>
    <h3>聯絡舊識</h3>
    <p>可請認識的人支持依法核查，對方也可能拒絕。每輪只聯絡一人，占1 個時段與2 點精力。</p>
    <Select label="可聯絡的舊識" value={friend.id} options={file.contacts.map(p=>p.id)}
      format={id=>file.contacts.find(p=>p.id===id)!.name} onChange={pick}/>
    <p className="st-muted">上次往來 · {friend.when}{view.decision?'。請先答覆辦公桌上的來文。':''}</p>
    <div className="st-actions">
      <button type="button" className="st-quiet" disabled={blocked} onClick={()=>ask('爭取支持')}>爭取支持</button>
      {friend.intervene&&<button type="button" className="st-quiet" disabled={blocked} onClick={()=>ask('請託干預')}>請託干預</button>}
    </div>
    {mode&&<Modal title={mode} close={()=>ask(undefined)}>
      <p>{mode==='爭取支持'?'請'+friend.name+'具名要求一併查證有利材料。證據是否成立由承辦機關核實。':
        '請'+friend.name+'私下要求擱置調查。對方可能反映這次請託，你和出面的人都可能另案受查。原始材料會保留。'}</p>
      <div className="st-actions">
        <button type="button" className="st-quiet" disabled={busy} onClick={()=>ask(undefined)}>再想一想</button>
        <button type="button" className="st-primary" disabled={blocked}
          onClick={()=>void act({type:'case',mode,id:file.id,at:view.t,person:friend.id},'已聯絡'+friend.name)}>確認聯絡</button>
      </div>
    </Modal>}
  </>
}
function Personal(play:Play){
  const {view,busy,act}=play
  const {files,help}=view.cases
  const {unread,read,level}=useDisplay()
  const [selected,pick]=useState(()=>location.hash.endsWith('/unread')?files.find(unread)?.id??'':'')
  const [local,choose]=useState('')
  const f=files.find(row=>row.id===selected)??files.find(row=>pendingReply(view,row.id))??
    files.find(row=>ownPending(view,row))??files.find(unread)??files[0]
  if(!f)return <section className="st-sheet">
    <h2><Archive/>本人收到的材料</h2>
    <p className="st-note">目前沒有送達本人的卷宗。接獲正式通知後，可在這裡查看獲准閱讀的材料、提交本人憑據及申請補查。</p>
  </section>
  const proof=f.options.find(o=>o.id===local)??f.options[0]
  const hearing=<Hearing key={f.id} file={f.id} {...play}/>
  const decision=pendingReply(view,f.id)
  const prioritizeDefense=!!view.justice.find(r=>r.file===f.id)&&!!decision
  const take=level==='日常簡報'?3:level==='完整卷宗'?24:8
  const filing=<div className="st-grid st-filing">
    <section className="st-sheet">
      <h2><MailOpen/>送達與回應</h2>
      <Select label="本人收到的卷宗" options={files.map(o=>o.id)} value={f.id} onChange={id=>{pick(id);choose('')}}
        format={id=>{const c=files.find(x=>x.id===id)!;return c.when+' · '+c.name+' · '+c.status}}/>
      <Receipt play={play} match={a=>a.type==='case'&&a.mode!=='自行說明'&&a.id===f.id}/>
      {decision&&<small>本人須答 · {decision.title}</small>}
      {proof&&<>
        <h3>提交本人材料</h3>
        <Select label="可用材料" options={f.options.map(o=>o.id)} value={proof.id}
          onChange={choose} format={id=>f.options.find(o=>o.id===id)!.label}/>
        <p className="st-note">{proof.label}</p>
        <button type="button" disabled={busy} className="st-primary"
          onClick={()=>void act({type:'case',mode:'送件',id:f.id,source:proof.id},'已提交材料')}>送交核實</button>
      </>}
      {f.more&&<button type="button" disabled={busy} className="st-quiet"
        onClick={()=>void act({type:'case',mode:'補查',id:f.id},'已請求補查')}>申請補充核實</button>}
      <Contact key={f.id} play={play} file={f}/>
      <h3>{f.name}</h3>
      <Timeline key={f.id} lines={f.log} take={take}/>
    </section>
    <section className="st-sheet">
      <h2><Files/>准予查閱</h2>
      <p className="st-muted">{help} 閱卷及行使申辯權利不占主動時段。</p>
      {assisted(view.start.difficulty)&&!!f.documents.length&&<div className="st-note">
        <b>按收件日整理</b>
        {[...new Set(f.documents.map(d=>d.date))].map(date=>{
          const documents=f.documents.filter(d=>d.date===date)
          return <p key={date}>{date} · {documents.length} 件 · {[...new Set(documents.map(d=>d.kind))].join('、')}</p>
        })}
        {!!f.options.length&&<p>另有 {f.options.length} 件本人材料可選擇送核。</p>}
      </div>}
      <div className="st-between st-read-marker">
        <small>{unread(f)?'本頁尚有未讀送達':'已標記本卷現有送達'}</small>
        {unread(f)&&<button type="button" className="st-text" onClick={()=>{pick(f.id);read(f)}}>本卷標為已讀</button>}
      </div>
      <Timeline key={f.id} lines={f.documents} take={take} empty="目前尚無另行送達的材料。"/>
    </section>
  </div>
  return <>{prioritizeDefense?hearing:filing}{prioritizeDefense?filing:hearing}</>
}
export function Discipline(play:Play){
  const {view}=play
  const {unread,showDiscipline}=useDisplay()
  const route=location.hash.split('/')[2]
  const start=():typeof tabs[number]=>{
    if(route==='unread')return '本人卷宗'
    const target=tabs.find(t=>routes[t]===route)
    if(target)return target
    if(view.cases.files.some(f=>pendingReply(view,f.id)))return '本人卷宗'
    if(view.decision?.kind==='辦案'||view.duty.files.length||view.duty.dispatch.length)return '承辦卷宗'
    if(view.duty.visits.tasks.some(t=>t.due))return '巡視巡察'
    if(view.cases.files.some(f=>ownPending(view,f)||unread(f)))return '本人卷宗'
    return view.duty.career.post?'紀檢仕途':'本人卷宗'
  }
  const [tab,go]=useState(start)
  useLayoutEffect(()=>showDiscipline(routes[tab]),[tab,showDiscipline])
  // 從專頁直達時，切換後讓網址與卷宗一致。「紀律」總入口仍依當期來文選卷。
  const select=(t:keyof typeof routes)=>{
    if(route)location.hash='#career/discipline/'+routes[t]
    else go(t)
  }
  const personal=tab==='本人卷宗'||tab==='主動說明'
  return <div className="st-discipline">
    <div className="st-heading"><h1>紀律與監督</h1><p>{view.cases.when}　·　{view.cases.agency}</p></div>
    <nav className="st-family-nav" aria-label="紀律分頁">
      {tabs.map(t=>{
        const other=t==='主動說明'||t==='當期制度'||t===(personal?'承辦卷宗':'本人卷宗')
        return <button key={t} className={other?'st-quiet':'st-quiet st-wide-tab'} aria-pressed={tab===t}
          onClick={()=>select(t)}>{t}</button>
      })}
    </nav>
    {tab==='紀檢仕途'?<Posting {...play}/>:tab==='承辦卷宗'?<Assignments {...play}/>:tab==='巡視巡察'?<Patrol {...play}/>:
     tab==='主動說明'?<Source {...play}/>:tab==='當期制度'?<Procedure {...play}/>:<Personal {...play}/>}
  </div>
}
