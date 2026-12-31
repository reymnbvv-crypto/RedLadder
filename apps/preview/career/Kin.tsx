import {useState} from 'react'
import {MailOpen,Users} from 'lucide-react'
import type {KinAction} from '../../../packages/career/kin.ts'
import {Facts,Options,Timeline,type Play} from './ui.tsx'
import './kin.css'

export function KinPanel({view,act,busy}:Play){
  const {people}=view.kin
  const route='#career/family/kin/'
  const [selected,select]=useState(()=>location.hash.startsWith(route)?
    people.find(p=>route+encodeURIComponent(p.id)===location.hash)?.id:people[0]?.id)
  if(!people.length)return <p className="st-muted">目前沒有親屬紀錄。</p>
  const k=people.find(p=>p.id===selected)
  if(!k)return <p className="st-muted">查無這位親屬。<a className="st-text" href="#career/family/kin">返回親屬名冊</a></p>
  const reply=k.letters.find(l=>l.date===view.date&&l.kind==='家庭商議')
  const held=view.confined?'人身受限，暫時不能自行處理。':view.decision?'請先到辦公桌處理「'+view.decision.title+'」。':view.visits>=3?'本半月時段已用完。':
    view.energy<2?'精力不足，請先休息。':''
  return <div className="st-grid st-kin">
    <section className="st-sheet">
      <div className="st-between"><h2><Users/>親屬往來</h2><small>選人查閱不占時段</small></div>
      <div className="st-kin-roster" role="group" aria-label="選擇親屬">
        {people.map(p=><button type="button" key={p.id} aria-pressed={p.id===k.id} onClick={()=>select(p.id)}>
          <small>{p.role} · {p.years} 歲{p.relation==='已故'?' · 已故':''}</small>
          <strong>{p.name}</strong>
        </button>)}
      </div>
      <div className="st-between"><h3>{k.role}　{k.name}</h3><span className="st-tag">{k.relation}</span></div>
      <Facts facts={[
        {label:'生活安排',value:k.residence},
        {label:'最近得知的近況',value:k.job+' · '+k.jobAt},
        {label:'家屬帳',value:k.balance},
        ...(k.inLaw?[{label:'姻親',value:k.inLaw}]:[]),
        ...(k.agreement?[{label:'財務約定',value:k.agreement}]:[])
      ]}/>
      <p className="st-muted">家人各自保管積蓄。上次告知後，帳上金額和工作都可能有變動。</p>
      {!!k.options.length&&<>
        <h3>找{k.name}談談</h3>
        <p className="st-muted">每次占 1 個時段，消耗 2 點精力。本期還有 {3-view.visits} 個時段。</p>
        {(held||view.careWarning)&&<p className="st-alert">{held||view.careWarning}</p>}
        <div role="status">{reply&&<p className="st-note">{reply.text}</p>}</div>
        <Options busy={busy||!!held} items={k.options} choose={mode=>void act({
          type:'relative',id:k.id,mode:mode as KinAction['mode']
        },'已記下'+k.name+'的回覆')}/>
      </>}
      {k.years<18&&k.relation!=='已故'&&!view.ended&&<p className="st-note">成年後才可商議個人財務。</p>}
    </section>
    <section className="st-sheet">
      <h2><MailOpen/>{k.name}的家書與約定</h2>
      <Timeline key={k.id} lines={k.letters} take={6} empty="尚未收到家書。"/>
    </section>
  </div>
}
