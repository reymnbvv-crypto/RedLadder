import {useState} from 'react'
import {BookOpen,Handshake,Store} from 'lucide-react'
import {amount,Facts,Modal,Select,Timeline,type Play} from './ui.tsx'
import './enterprise.css'

type Choice=Play['view']['enterprise']['firms'][number]['choices'][number]

const describe=(c:Choice)=>[c.detail,c.income,c.forecast,c.next,c.risk].filter(Boolean).join(' ')

export function EnterprisePanel({view,busy,act}:Play){
  const v=view.enterprise
  const [who,select]=useState('')
  const [focus,setFocus]=useState('')
  const [pending,confirm]=useState<Choice>()
  const person=v.contacts.find(k=>k.id===who)??v.contacts.find(k=>!k.disabled)??v.contacts[0]
  const company=v.firms.find(c=>c.manager===focus)??v.firms.find(c=>c.amount!==undefined)??v.firms[0]
  const paused=busy||view.ended||view.confined||!!view.decision||view.visits>=3||view.energy<2
  const r=company?.annual
  async function discuss(){
    if(!person||person.disabled||paused)return
    if(await act({type:'business',mode:'商議創業',id:person.id})){
      setFocus(person.id)
    }
  }
  async function submit(){
    if(!pending||paused)return
    if(await act(pending.action))confirm(undefined)
  }
  return <div className="st-grid st-enterprise">
    <section className="st-sheet">
      <div className="st-between"><h2><Handshake/>與家人商議</h2><span className="st-tag">共同帳 {amount(v.joint)}</span></div>
      <p>可詢問創業意願，也能再談現有事業。親屬自行決定是否動用家屬帳起步，動用共同帳須另行確認。</p>
      {!view.ended&&!view.confined&&person&&<>
        <div className="st-enterprise-talk">
          <Select label="選擇親屬" options={v.contacts.map(k=>k.id)} value={person.id} disabled={busy}
            format={id=>v.contacts.find(k=>k.id===id)!.label} onChange={select}/>
          <button type="button" className="st-primary" disabled={paused||!!person.disabled} onClick={()=>void discuss()}>商議創業與出資</button>
        </div>
        {person.disabled&&<p className="st-muted">{person.disabled}</p>}
      </>}
      <h2><Store/>{v.year} <small>已知 {v.firms.length} 家</small></h2>
      {company?<div>
        <div className="st-filters" role="group" aria-label="已知企業">
          {v.firms.map(c=><button type="button" key={c.id} aria-pressed={company.id===c.id}
            onClick={()=>setFocus(c.manager)}>{c.name}</button>)}
        </div>
        <h3>{company.name} <small>{company.place} · {company.field}</small></h3>
        <p className="st-muted">{company.asOf} 的帳目 · {company.heard} 得知</p>
        <dl className="st-money">
          <div><dt>報表結存</dt><dd>{amount(company.cash)}</dd></div>
          <div><dt>本戶收益權估值</dt><dd>{company.exited?'已退資':company.amount===undefined?'未出資':amount(company.amount)}</dd></div>
        </dl>
        <p>經營人為{company.managerName}。{company.rights}</p>
        {company.relocation&&<p className="st-note">外地接單　{company.relocation}</p>}
        {company.assigned&&<p className="st-note">最近分工紀錄　{company.assigned}</p>}
        {company.reported&&<p className="st-muted">已申報親屬關係。涉及這家企業的公務仍須迴避。</p>}
        {company.conflict&&!company.reported&&<p className="st-alert">{company.amount===undefined?
          '親屬企業與目前職務有關聯。本人未持份，仍可提出迴避。':company.conflict}</p>}
        {r&&<><h3>{r.date} 年度結算</h3>
          <Facts facts={[{label:'營業收入',value:amount(r.sales)},{label:'成本及稅費',value:amount(r.cost)},
            {label:'本年盈虧',value:amount(r.profit)},{label:'已分紅',value:amount(r.distributed)},
            ...(r.transition?[{label:'其中轉往外地成本',value:amount(r.transition)}]:[])]}/>
        </>}
        {!view.ended&&!view.confined&&company.choices.map(c=><div className="st-enterprise-choice" key={c.label}>
          <button type="button" className="st-quiet" disabled={paused||!!c.disabled} onClick={()=>confirm(c)}>{c.label}</button>
          <span><small>{describe(c)}</small>{c.disabled&&<small className="st-alert">{c.disabled}</small>}</span>
        </div>)}
      </div>:<p className="st-note">還沒收到企業帳目。可以選一位家人談談，或到「親屬」詢問近況。</p>}
    </section>
    <section className="st-sheet">
      <h2><BookOpen/>出資與經營紀錄</h2>
      <p className="st-muted">親屬獨資的帳目依實際告知列示。共同權益由配偶代表，不能借用親屬名義規避從業限制。</p>
      {company&&<Timeline key={company.id} lines={company.history} take={5}/>}
      <details className="st-notes"><summary>查看本局出資約定</summary>
        <p>早期按家庭副業試算。收益權以出資約定為準，未賦予在任幹部經營權。家人掌理日常收付，每滿一年結帳。</p>
        <p>盈餘先補往年虧損，再取當年可分收益的一半按份分紅。退資按當時結存計算，可能低於出資額。</p>
        <p>重大虧損、分戶或利益衝突會送請本人決定。選「逐案親議」還會收到每年結算的協商通知。</p>
      </details>
    </section>
    {pending&&company&&<Modal title={pending.label} close={()=>confirm(undefined)}>
      <h3>{company.name}</h3><p>{describe(pending)}</p>
      <div className="st-actions">
        <button className="st-quiet" type="button" disabled={busy} onClick={()=>confirm(undefined)}>取消</button>
        <button className="st-primary" type="button" disabled={paused} onClick={()=>void submit()}>確認{pending.label}</button>
      </div>
    </Modal>}
  </div>
}
