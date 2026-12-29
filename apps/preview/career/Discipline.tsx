import {useState} from 'react'
import {Archive,BookOpenCheck,FileCheck2,Files,Landmark,MailOpen,Scale} from 'lucide-react'
import {Facts,Select,Timeline,type Play} from './ui.tsx'
import {Assignments,Posting,Patrol} from './Supervision.tsx'
import {Hearing} from './Hearing.tsx'
import './discipline.css'

const tabs=['本人卷宗','主動說明','當期制度','紀檢仕途','承辦卷宗','巡視巡察'] as const
function Source({view,act,busy}:Play){
  const {warnings,receipts}=view.cases
  const [choose,pick]=useState('')
  const item=receipts.find(o=>o.id===choose)??receipts[0]
  const blocked=busy||view.ended||!!view.decision||view.visits>=3||view.energy<2
  return <div className="st-grid">
    <section className="st-sheet">
      <h2><FileCheck2/>向組織說明</h2>
      <p>可就已知收付款或引薦主動提出說明，附上該筆材料。主管機關按當時制度核對來源和個人責任。</p>
      {!item?<p className="st-note">尚無可提交的已知憑據。</p>:<>
        <Select label="本人經手或取得的憑據" value={item.id} options={receipts.map(r=>r.id)}
          onChange={pick} format={id=>receipts.find(o=>o.id===id)!.label}/>
        <p className="st-note">{item.when} 得知<br/>{item.label}</p>
        <p className="st-muted">{view.decision?'請先處理辦公桌上的來文。':'提出說明占一個時段與兩點精力。'}</p>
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
function Personal(play:Play){
  const {view,busy,act}=play
  const {files,help}=view.cases
  const [selected,pick]=useState('')
  const [local,choose]=useState('')
  const f=files.find(row=>row.id===selected)??files[0]
  if(!f)return <section className="st-sheet">
    <h2><Archive/>本人收到的材料</h2>
    <p className="st-note">目前沒有送達本人的卷宗。接獲正式通知後，可在這裡查看獲准閱讀的材料、提交本人憑據及申請補查。</p>
  </section>
  const proof=f.options.find(o=>o.id===local)??f.options[0]
  return <><Hearing file={f.id} {...play}/><div className="st-grid">
    <section className="st-sheet">
      <h2><MailOpen/>送達與回應</h2>
      <Select label="本人收到的卷宗" options={files.map(o=>o.id)} value={f.id} onChange={pick}
        format={id=>{const c=files.find(x=>x.id===id)!;return c.when+' · '+c.name+' · '+c.status}}/>
      <h3>{f.name}</h3>
      <Timeline lines={f.log}/>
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
    </section>
    <section className="st-sheet">
      <h2><Files/>准予查閱</h2>
      <p className="st-muted">{help} 閱卷及行使申辯權利不占主動時段。</p>
      {view.start.difficulty==='寬鬆'&&!!f.documents.length&&<div className="st-note">
        <b>按收件日整理</b>
        {[...new Set(f.documents.map(d=>d.date))].map(date=>{
          const documents=f.documents.filter(d=>d.date===date)
          return <p key={date}>{date} · {documents.length} 件 · {[...new Set(documents.map(d=>d.kind))].join('、')}</p>
        })}
        {!!f.options.length&&<p>另有 {f.options.length} 件本人材料可選擇送核。</p>}
      </div>}
      <Timeline lines={f.documents} empty="目前尚無另行送達的材料。"/>
    </section>
  </div></>
}
export function Discipline(play:Play){
  const {view}=play
  const [tab,go]=useState<typeof tabs[number]>(view.decision?.kind==='辦案'||(view.duty.files.length||view.duty.dispatch.length)&&
    !view.cases.files.length?'承辦卷宗':view.duty.career.post&&!view.cases.files.length?'紀檢仕途':'本人卷宗')
  return <div className="st-discipline">
    <div className="st-heading"><h1>紀律與監督</h1><p>{view.cases.when}　·　{view.cases.agency}</p></div>
    <nav className="st-family-nav" aria-label="紀律分頁">
      {tabs.map(t=><button key={t} className="st-quiet" aria-pressed={tab===t} onClick={()=>go(t)}>{t}</button>)}
    </nav>
    {tab==='紀檢仕途'?<Posting {...play}/>:tab==='承辦卷宗'?<Assignments {...play}/>:tab==='巡視巡察'?<Patrol {...play}/>:
     tab==='主動說明'?<Source {...play}/>:tab==='當期制度'?<Procedure {...play}/>:<Personal {...play}/>}
  </div>
}
