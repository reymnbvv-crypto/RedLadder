import {useState} from 'react'
import {BookOpenCheck,Coins,HandCoins,Landmark,Receipt as LedgerIcon} from 'lucide-react'
import {balance} from '../../../packages/career/api.ts'
import type {FinanceAction} from '../../../packages/career/finance.ts'
import {amount,Facts,Receipt,Select,Timeline,type Play} from './ui.tsx'
import './finance.css'

const modes=['借款','還款','轉入家計','定存','贈與','請求資助'] as const
const effort='占 1 個時段 · 消耗 2 點精力'
export function FinancePanel(play:Play){
  const {view,busy,act}=play
  const v=view.finance
  const [mode,choose]=useState<typeof modes[number]>('借款')
  const [recipient,setRecipient]=useState('')
  const [raw,input]=useState('')
  const [source,select]=useState<'共同帳'|'本人帳'>('共同帳')
  const k=v.people.find(k=>k.id===recipient)??v.people[0]
  const relative=mode==='贈與'||mode==='請求資助'
  const personal=mode==='贈與'&&source==='本人帳'
  const cap=mode==='借款'?v.credit:mode==='還款'?v.repayable:mode==='請求資助'?null:
    (mode==='贈與'&&!personal?v.joint:v.personal)
  const cents=/^\d+(?:\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):0
  const invalid=cents<1||cents>1_000_000_000||(cap!==null&&cents>Math.round(cap*100))
  const paused=busy||view.ended||view.confined||!!view.decision||view.visits>=3||view.energy<2
  const blocked=paused||invalid||relative&&(!k||mode==='請求資助'&&!k.adult)
  async function send(a:Omit<FinanceAction,'type'>){
    if(await act({type:'finance',...a},'家庭帳已更新'))input('')
  }
  const preview=(label:string,available:number,delta:number)=>balance(label,available,(Math.round(available*100)+delta)/100,'元')
  const changed=invalid?'':mode==='請求資助'?'如獲同意 · '+preview('共同帳',v.joint,cents):
    mode==='轉入家計'?[preview('本人帳',v.personal,-cents),preview('共同帳',v.joint,cents)].join(' · '):
    mode==='借款'||mode==='還款'?[preview('共同帳',v.joint,mode==='借款'?cents:-cents),preview('共同負債',v.debt,mode==='借款'?cents:-cents)].join(' · '):
    mode==='定存'||personal?preview('本人帳',v.personal,-cents):preview('共同帳',v.joint,-cents)
  const terms={
    借款:'周轉款按月以餘款還本，未另計息。房貸分開計息，不占周轉額度。',
    還款:'先留足本月「日常生活」預算，先還周轉款，餘款再還房貸本金。',
    轉入家計:'從本人帳撥入共同帳，配偶可查到這筆錢。',
    定存:'動用本人帳存款，存期一年，年利率 '+v.interest+'%。到期自動轉回。提前解約不付息。',
    贈與:'款項存入對方的家屬帳，由親屬自行安排。每人一年可洽談一次贈與或資助。',
    請求資助:'請成年親屬贈與共同帳。對方可拒絕，接受後不需還款。每人一年只洽談一次。'
  }
  return <>
    <div className="st-grid st-finance">
      <section className="st-sheet">
        <div className="st-between"><h2><HandCoins/>家庭收付</h2><span className="st-tag">當期幣值 · 人民幣</span></div>
        <dl className="st-money st-money-total">
          <div><dt>共同帳</dt><dd>{amount(v.joint)}</dd></div>
          <div><dt>本人帳</dt><dd>{amount(v.personal)}</dd></div>
          <div><dt>共同負債 · 未清本金</dt><dd>{amount(v.debt)}</dd></div>
        </dl>
        {!view.ended&&!view.confined&&<form onSubmit={e=>{
          e.preventDefault()
          if(!blocked)void send({mode,cents,...(relative?{id:k?.id}:{}),...(mode==='贈與'?{personal}:{})})
        }}>
          <div className="st-finance-inputs">
            <Select label="收付事由" options={modes} value={mode} onChange={m=>{choose(m);input('')}}/>
            <label className="st-input"><span>金額（元）</span>
              <input name="amount" inputMode="decimal" maxLength={11} placeholder="0.00" value={raw} onChange={e=>input(e.target.value.trim())}/>
            </label>
            {relative&&!!k&&<Select label="往來親屬" options={v.people.map(c=>c.id)} value={k.id}
              onChange={setRecipient} format={id=>v.people.find(c=>c.id===id)!.label}/>}
            {mode==='贈與'&&<Select label="付款帳戶" options={['共同帳','本人帳'] as const} value={source} onChange={select}/>}
          </div>
          <p className="st-note">{terms[mode]}</p>
          {relative&&!k?<p className="st-muted">本年已沒有其他可洽談的親屬。</p>:mode==='請求資助'&&!k.adult?
            <p className="st-alert">對方尚未成年，不能要求資助。</p>:<>
            {cap!==null&&<p className="st-muted">本次上限 {amount(cap)}</p>}
            {changed&&<p role="status" className="st-note">{changed}<br/>{effort}{mode==='請求資助'?'，對方拒絕也會扣除。':''}</p>}
            {!!raw&&invalid&&<p className="st-alert">請輸入額度內的正數，最多兩位小數。</p>}
            <button type="submit" className="st-primary" disabled={blocked}>確認{mode}{!invalid?' '+amount(cents/100):''}</button>
          </>}
        </form>}
        <Receipt play={play} match={a=>a.type==='finance'&&modes.some(m=>a.mode===m)}/>
        <h3><Landmark/>一年期存單</h3>
        {v.deposits.map(d=><div className="st-note" key={d.id}>
          <div>{d.end} 到期 · {amount(d.principal)} · 年利率 {d.rate}% · 解約退回本人帳</div>
          <small>解約{effort}</small>
          <button className="st-text" disabled={paused} onClick={()=>void send({mode:'解約',id:d.id})}>提前解約，放棄利息</button>
        </div>)}
        {!v.deposits.length&&<p className="st-muted">目前沒有未到期存單。</p>}
      </section>
      <section className="st-sheet">
        <h2><Coins/>大額開支</h2>
        <p className="st-muted">每筆{effort}</p>
        <Receipt play={play} match={a=>a.type==='finance'&&!modes.some(m=>a.mode===m)}/>
        {v.care&&<>
          <h3>{v.care.name}的住院療養</h3>
          <p className="st-muted">本年可自選一次額外療養，與家事通知中的醫療帳單分開計費。家屬陪護另議，自費由共同帳支付。借款支付則列入共同負債，按月還本。</p>
          <div className="st-actions">
            <button className="st-quiet" disabled={paused||v.joint<v.care.price} onClick={()=>void send({mode:'自費醫療'})}>自費 {amount(v.care.price)}</button>
            <button className="st-quiet" disabled={paused||v.credit<v.care.price} onClick={()=>void send({mode:'借款醫療'})}>借款支付 {amount(v.care.price)}</button>
          </div>
        </>}
        <h3>學習與居住</h3>
        <p className="st-muted">費用由共同帳一次支付，存款不足時暫不能辦理。</p>
        <Facts facts={[{label:'可借額度',value:amount(v.credit)},{label:'自費進修',value:'一年一次，提升業務能力並累積一個培訓時段。'},
          {label:'整修住處',value:'一年一次，改善家人起居。'}]}/>
        <div className="st-actions">
          {v.course!==null&&<button className="st-quiet" disabled={paused||v.joint<v.course} onClick={()=>void send({mode:'進修'})}>夜校 {amount(v.course)}</button>}
          {v.repair!==null&&<button className="st-quiet" disabled={paused||v.joint<v.repair} onClick={()=>void send({mode:'修繕'})}>修繕 {amount(v.repair)}</button>}
        </div>
        {!v.course&&!v.repair&&<p className="st-muted">本期暫無新的開支提案。</p>}
        {!!v.bills.length&&<><h3><BookOpenCheck/>已知代付</h3>{v.bills.map(b=><div key={b.id} className="st-note">
          <small>{b.date} 付款 · {b.heard} 知情</small><p>{b.text}</p>
          {b.returned?<strong>已退還原付款人</strong>:b.blocked?<strong>{b.blocked}</strong>:<button className="st-quiet" disabled={paused||v.joint<b.price}
            onClick={()=>void send({mode:'退還代付',id:b.id})}>共同帳退還 {amount(b.price)}</button>}
        </div>)}</>}
      </section>
    </div>
    <section className="st-sheet st-ledger"><h2><LedgerIcon/>收付憑據</h2><Timeline lines={v.history} empty="大額交易成立後，可以在這裡核對支付及告知時間。"/></section>
  </>
}
