import {useState} from 'react'
import {ArrowUpRight,CarFront,FileCheck2,House,Images,Landmark,ScrollText,ShoppingBag} from 'lucide-react'
import {amount,Facts,Modal,Timeline,type Play} from './ui.tsx'
import './holdings.css'

type Assets=Play['view']['holdings']
type Product=Assets['quotes'][number]['name']
type Option=Assets['quotes'][number]['choices'][number]
const describe=(option:Option)=>[option.detail,option.cost,option.income].filter(Boolean).join(' ')
const icons={商品住宅:House,家用汽車:CarFront,郵票收藏:Images,國債:Landmark}

export function HoldingsPanel({view,busy,act}:Play){
  const v=view.holdings
  const [market,selectMarket]=useState<Product>(v.quotes[0]?.name)
  const [focus,select]=useState('')
  const [pending,confirm]=useState<{option:Option;subject:string}>()
  const spec=v.quotes.find(row=>row.name===market)??v.quotes[0]
  const active=v.items.find(x=>x.id===focus)??v.items[0]
  const paused=busy||view.ended||view.confined||!!view.decision||view.visits>=3||view.energy<2
  const value=v.items.reduce((sum,x)=>sum+x.value,0)
  const rights=v.items.reduce((sum,x)=>sum+x.share,0)
  const actions=(options:Option[],subject:string)=><div className="st-asset-actions">
    {options.map(option=><div key={option.label}>
      <button type="button" className="st-quiet" disabled={paused||!!option.disabled}
        onClick={()=>confirm({option,subject})}>{option.label}<ArrowUpRight/></button>
      <small>{describe(option)}{option.disabled&&<span className="st-alert"> {option.disabled}</span>}</small>
    </div>)}
  </div>
  async function submit(){
    if(!pending||paused)return
    const {action}=pending.option
    if(await act(action,'產權與收付紀錄已更新。')){
      confirm(undefined)
      if(action.mode==='買入')select('')
    }
  }
  return <>
    <div className="st-grid st-assets">
      <section className="st-sheet">
        <div className="st-between"><h2><ShoppingBag/>本期市場</h2><span className="st-tag">按當年幣值試算</span></div>
        <dl className="st-money">
          <div><dt>共同帳可用</dt><dd>{amount(v.joint)}</dd></div>
          <div><dt>本人帳</dt><dd>{amount(v.own)}</dd></div>
        </dl>
        {!view.ended&&!view.confined&&<>
          <div className="st-filters" aria-label="本期可買項目">
            {v.quotes.map(q=><button key={q.name} type="button" aria-pressed={q.name===spec.name}
              onClick={()=>selectMarket(q.name)}>{q.name}</button>)}
          </div>
          <h3 className="st-between">{spec.name}<strong>{amount(spec.price)}</strong></h3>
          <p>{spec.note}</p>
          <p className="st-muted">持有每滿一年重估，本期試算範圍 {spec.low}% 至 {spec.high}%。轉售費為當時估值的 {spec.fee}%。</p>
          {actions(spec.choices,spec.name)}
          <p className="st-note">{v.delegated?'只有已授權的車輛與住宅會自動保養。買賣及分割仍需本人決定。':
            view.orders['財產']==='逐案親議'?'年度估值漲跌達 8% 時，會送辦公桌請你決定去留。':
            '年度估值記入財產沿革。離婚後的共有產權需另行商議。'}</p>
        </>}
        <p className="st-muted">{v.source}</p>
      </section>
      <section className="st-sheet">
        <div className="st-between"><h2><FileCheck2/>持有清冊</h2><span className="st-tag">{v.items.length} 筆</span></div>
        <dl className="st-money">
          <div><dt>整體估值</dt><dd>{amount(value)}</dd></div>
          <div><dt>本人持分</dt><dd>{amount(rights)}</dd></div>
        </dl>
        <small>原自住房權益 {amount(v.dwelling)}，已列入家庭帳，另行計算。</small>
        {active?<><div className="st-asset-list">
          {v.items.map(x=>{
            const Icon=icons[x.name]
            return <button type="button" key={x.id} aria-pressed={x.id===active.id} onClick={()=>select(x.id)}>
              <Icon/><span>{x.name} · 第 {x.number} 號<small>{x.at} · {x.owner}</small></span><b>{amount(x.value)}</b>
            </button>
          })}
        </div>
        <h3>第 {active.number} 號 · {active.name} <small>· {active.place}</small></h3>
        <Facts facts={[
          {label:'取得時間及原價',value:active.at+' · '+amount(active.price)},
          {label:'估值增減',value:amount(active.value-active.price)},
          {label:'本人持分',value:active.portion+'% · '+amount(active.share)},
          {label:'下次估值',value:active.review},
          ...(active.cap?[{label:'保養委託',value:(v.delegated?'已授權':'暫停執行')+' · 每年上限 '+amount(active.cap)}]:[])
        ]}/>
        {active.disputed&&<p className="st-note">分割協議持續有效。可用本人帳存款承接全部產權，也可變賣後分別入帳。</p>}
        {!view.ended&&!view.confined&&actions(active.actions,'第 '+active.number+' 號 · '+active.at+' 購置的'+active.name)}
        <details key={active.id}><summary>查本筆產權與估值紀錄</summary><Timeline lines={active.history}/></details>
        </>:<p className="st-note">尚未在市場購置資產。轉售或結清後仍可查閱下方憑據。</p>}
      </section>
    </div>
    <section className="st-sheet st-ledger">
      <h2><ScrollText/>財產沿革</h2>
      <p className="st-muted">共同財產及本人投資可逐筆查閱。親屬獨資項目按得知時間記錄。</p>
      <Timeline lines={v.history}/>
    </section>
    {pending&&<Modal title={'確認'+pending.option.label} close={()=>confirm(undefined)}>
      <h3>{pending.subject}</h3><p>{describe(pending.option)}</p>
      <button type="button" className="st-primary" onClick={()=>void submit()} disabled={paused}>確認{pending.option.label}</button>
    </Modal>}
  </>
}
