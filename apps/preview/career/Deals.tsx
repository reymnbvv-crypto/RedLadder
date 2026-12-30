import {useState} from 'react'
import {ArrowRight,FileText,Handshake,Mail,Scale} from 'lucide-react'
import {meetingModes} from '../../../packages/career/api.ts'
import type {DealAction} from '../../../packages/career/deals.ts'
import {orderScope} from '../../../packages/career/orderScope.ts'
import {amount,Facts,Modal,Options,Receipt,Select,Timeline,type Play} from './ui.tsx'
import {BlocsPanel} from './Blocs.tsx'
import './deals.css'

type Data=Play['view']['deals']
type Row=Data['rows'][number]
type Benefits=Data['forms'][number]['people'][number]['id']

const tabs=['接洽','往來簿','利益集團'] as const
const answers={
  婉拒:['婉拒請託','不作承諾。已經交付的利益另行處理。'],
  報告迴避:['報告並迴避','向主管申報接洽情形，此後不再經手該案。'],
  反映線索:['反映線索','提交親自掌握的材料，請受理機關核實。'],
  接受:['同意約定','接受目前條件，留下約定原件，是否介入公務仍須另行決定。'],
  還價:['修改條件','另議金額、受益人或付款時機。對方仍可能拒絕。'],
  履行:['親自簽辦','以現職介入處理，保留簽辦紀錄，結果仍取決於正式程序。'],
  關說:['請熟人過問','向在任者轉達。對方可以拒絕，談話仍會留下紀錄。'],
  退還:['退還利益','本人收款由個人帳退還，家人受益由共同帳償付。實物退回原物。'],
  查明:['核對經過','找家人查明先前的接洽和代付。未承諾替對方辦事。'],
  默許:['默許保留','同意家人留下代付，未承諾介入公務。表態另行留存。'],
  撤回:['撤回約定','停止辦理，已受益部分仍需另行處理。']
} as const
const names={現金:'現金',代付:'住院費代付',實物:'郵票收藏',承諾:'日後引薦'} as const
function Terms({play,row,done,back}:{play:Play;row?:Row;done:()=>void;back?:()=>void}){
  const {view,busy,act}=play
  const v=view.deals
  const [selected,pick]=useState('')
  const [recipient,setRecipient]=useState<Benefits>()
  const [who,setWho]=useState('')
  const [broker,appoint]=useState(-1)
  const [form,choose]=useState<Row['form']>(row?.form??'現金')
  const [timing,when]=useState<Row['demand']>(row?.demand??'事成酬謝')
  const [raw,input]=useState(String((row?.cents||v.base)/100))
  const [review,ask]=useState(false)
  const request=v.requests.find(c=>c.id===selected)??v.requests[0]
  const company=v.companies.find(c=>c.id===who)??v.companies.find(c=>c.id===request?.contract?.id)??v.companies[0]
  const peers=v.brokers.filter(b=>b.id!==request?.person)
  const by=peers.find(b=>b.id===broker)
  const people=v.forms.find(f=>f.form===form)!.people
  const benefit=people.find(p=>p.id===(recipient??row?.benefit))??people[0]
  const locked=form==='承諾'||form==='代付'
  const demand=form==='承諾'||timing==='離任後給付'&&form!=='現金'?'事成酬謝':timing
  const cents=form==='代付'?v.medical:form==='承諾'?0:/^\d+(?:\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):0
  const invalid=!benefit||form!=='承諾'&&(cents<=0||cents>5_000_000_000)
  const held=busy||!view.active||!!view.decision||view.visits>=3||view.energy<2
  const sensitive=demand==='離任後給付'||cents>=2*v.base
  if(!row&&(!company||!request))return <div className="st-note">
    <p>當下沒有能經手的請託。</p>
    <p>須有實際經管的工程、設備或人事議案，或有願意接洽的在任熟人。借調不會取得接收單位的簽署權。</p>
    <a href="#career/team">查看班子與舊識 <ArrowRight/></a>
  </div>
  async function submit(){
    if(held||invalid)return
    const terms={cents,demand,benefit:benefit.id,form}
    const action:DealAction=row?{type:'deal',mode:'還價',id:row.id,version:row.version,...terms}:
      {type:'deal',mode:'提議',id:request.id,version:view.t,partner:company.id,broker:by?.id,...terms}
    if(await act(action,'已記下本次接洽'))done()
  }
  return <form className="st-terms" onSubmit={e=>{
    e.preventDefault()
    if(sensitive)ask(true)
    else void submit()
  }}>
    {!row&&<>
      <Select label="涉及公務" options={v.requests.map(o=>o.id)} value={request.id} onChange={pick}
        format={id=>v.requests.find(o=>o.id===id)!.label}/>
      <p className="st-deal-target">{request.label}</p>
      {request.contract&&<p className="st-note">契約記載由{request.contract.text}。能否付款還要核對企業週轉與當時職權。</p>}
      <p className="st-muted">{request.route}。{request.kind==='人事推薦'?'須在本輪表決前辦妥，調任或換屆後重核。':''}</p>
      <div className="st-finance-inputs">
        <Select label="接洽企業" options={v.companies.map(c=>c.id)} value={company.id} onChange={setWho}
          format={id=>v.companies.find(c=>c.id===id)!.name}/>
        <Select label="介紹人" options={[-1,...peers.map(o=>o.id)]} value={by?.id??-1} onChange={appoint}
          format={id=>peers.find(o=>o.id===id)?.name??'親自接洽'}/>
      </div>
    </>}
    <div className="st-finance-inputs">
      <Select label="索求利益" options={v.forms.map(o=>o.form)} value={form} onChange={choose} format={id=>names[id]}/>
      {!!benefit&&<Select label="受益人" options={people.map(k=>k.id)} value={benefit.id} onChange={setRecipient}
        format={id=>people.find(k=>k.id===id)!.label}/>}
      {!locked?<label className="st-input"><span>{form==='實物'?'收藏品價值（元）':'金額（元）'}</span>
        <input inputMode="decimal" value={raw} onChange={e=>input(e.target.value)}/></label>:
        <p className="st-note">{form==='代付'?('住院費 '+amount(cents/100)):'引薦一位當地在任官員，不涉及現金。'}</p>}
      {form!=='承諾'&&<Select label="給付條件" options={form==='現金'?['先付款','事成酬謝','離任後給付'] as const:['先付款','事成酬謝'] as const} value={demand} onChange={when}/>}
    </div>
    {demand==='離任後給付'&&<p className="st-note">在職時經手辦成，離開公職後再由本人決定是否收款。退離不清除原約及簽辦責任。</p>}
    {invalid&&<p className="st-alert">{benefit?'請核對金額，最多填寫兩位小數。':'沒有合適的受益人。'}</p>}
    <p className="st-note">對方可接受、還價、拒絕或反映情況。即使沒有成交，談話也可能成為後續材料。</p>
    <div className="st-actions">
      <button className="st-primary" type="submit" disabled={held||invalid} aria-haspopup={sensitive?'dialog':undefined}>
        {row?'提出新條件':'提出請託條件'}<ArrowRight/></button>
      {back&&<button type="button" className="st-quiet" onClick={back}>取消修改</button>}
    </div>
    {review&&<Modal title="核對請託條件" close={()=>ask(false)}>
      <p>{row?.target??request.label}</p>
      <Facts facts={[{label:'接洽企業',value:row?.company??company.name},{label:'受益人',value:benefit.label},
        {label:'給付',value:names[form]+' '+amount(cents/100)+' · '+demand}]}/>
      <p className="st-alert">送出後會留下索求原件。即使對方未答應，日後仍可核查這次接洽。</p>
      <div className="st-actions">
        <button type="button" className="st-quiet" onClick={()=>ask(false)}>返回修改</button>
        <button type="button" className="st-primary" disabled={held||invalid} onClick={()=>{ask(false);void submit()}}>確認提出</button>
      </div>
    </Modal>}
  </form>
}
function Log({play}:{play:Play}){
  const {view,busy,act}=play,rows=view.deals.rows
  const [selected,pick]=useState('')
  const [edit,change]=useState(false)
  const row=rows.find(o=>o.id===selected)??rows[0]
  const held=busy||view.confined||view.ended||!!view.decision||view.visits>=3||view.energy<2
  if(!row)return <div className="st-sheet"><h2><FileText/>往來簿</h2><p className="st-note">尚未收到請託，也沒有親自提出的條件。</p></div>
  return <div className="st-grid">
    <section className="st-sheet">
      <h2><Handshake/>{row.company}</h2>
      <Select label="查閱往來" options={rows.map(d=>d.id)} value={row.id} onChange={id=>{pick(id);change(false)}}
        format={id=>{const d=rows.find(r=>r.id===id)!;return d.at+'　'+d.stage+' · '+d.target}}/>
      <h3>{row.target}</h3>
      <Facts facts={[{label:'接洽經過',value:row.started+(row.broker?' · '+row.broker+'引介':'')},
        {label:'條件',value:row.offer},{label:'受益人',value:row.recipient},
        ...(row.received?[{label:'實際給付',value:row.received}]:[]),
        {label:'目前狀況',value:row.stage+' · '+row.paid},
        ...(row.open?[{label:'約定期限',value:row.until+'，原案結束即無法介入'}]:[])]}/>
      {row.advance&&<p className="st-note"><strong>代付與處理</strong>　{row.advance}</p>}
      {row.route&&<p className="st-note">{row.route}</p>}
      {row.warning&&<p className="st-alert">{row.warning}</p>}
      {edit&&row.actions.includes('還價')?<Terms play={play} row={row} done={()=>change(false)} back={()=>change(false)}/>:
        <Options busy={held} items={row.actions.map(id=>({id,title:answers[id][0],detail:answers[id][1],
          confirm:id==='履行'?row.warning??'將以現職經手並留下簽辦原件。':id==='默許'?'向家人表示同意留下利益，保留本人知情的原件。':
            id==='接受'?'立下約定後，即使事後撤回或退款，原約仍會保留。':undefined}))}
          choose={id=>id==='還價'?change(true):void act({type:'deal',mode:id as DealAction['mode'],id:row.id,version:row.version},'往來簿已更新')}/>}
    </section>
    <section className="st-sheet">
      <h2><FileText/>本人經手與得知的記錄</h2>
      <Timeline key={row.id} lines={row.history.toReversed()}/>
    </section>
  </div>
}
export function Deals(play:Play){
  const {view,busy,act}=play,v=view.deals
  const count=v.rows.filter(d=>d.open).length
  const [current,go]=useState<typeof tabs[number]>(count||!view.active?'往來簿':'接洽')
  const tab=!view.active&&current==='接洽'?'往來簿':current
  return <div className="st-deals">
    <div className="st-heading"><h1>利益往來</h1><p>{count?count+' 筆未結清':'目前沒有未結清的約定'}</p></div>
    <nav className="st-family-nav" aria-label="往來分頁">
      {tabs.filter(t=>t!=='接洽'||view.active).map(t=><button className="st-quiet" key={t} aria-pressed={tab===t} onClick={()=>go(t)}>{t}</button>)}
      {!view.confined&&!view.ended&&<span className="st-muted">剩餘 {v.left} 個時段 · 精力 {view.energy}</span>}
    </nav>
    {!view.active&&<p className="st-muted">{view.confined||view.ended?'目前僅供查閱。':
      view.decision?<a href="#career/desk">先處理「{view.decision.title}」</a>:view.visits>=3||view.energy<2?'本期時段或精力不足，仍可查閱。':
      '現已離開原職或暫停履職。仍可退還符合條件的財物、停止互助或具名反映線索，每次占一個時段及兩點精力。'}</p>}
    {view.active&&<div className="st-between st-house-order">
      <p className="st-muted">{view.decision?<a href="#career/desk">先處理「{view.decision.title}」</a>:view.visits>=3||view.energy<2?
        '本期時段或精力不足，仍可查閱。':'每次主動交涉占一個時段及兩點精力。'}</p>
      <Select label="人際委託" options={meetingModes} value={view.orders.人際} disabled={busy}
        onChange={mode=>void act({type:'order',area:'人際',mode},'已更新往來安排')}/>
      <small>{view.orders.人際==='逐案親議'?'每次接到企業請託都先停下。':view.orders.人際==='重點親議'?
        '一般接洽記入往來簿，重要請託停下來親議。':orderScope.人際}</small>
    </div>}
    <Receipt play={play} match={a=>a.type==='deal'||a.type==='bloc'}/>
    {tab==='利益集團'?<BlocsPanel {...play}/>:tab==='往來簿'?<Log play={play}/>:<div className="st-grid">
      <section className="st-sheet"><h2><Mail/>主動接洽</h2><Terms play={play} done={()=>go('往來簿')}/></section>
      <section className="st-sheet"><h2><Scale/>公務與家計</h2>
        <Facts facts={[{label:'共同帳',value:amount(view.finance.joint)},{label:'個人積蓄',value:amount(view.finance.personal)},
          {label:'住院費估算',value:amount(v.medical/100)},{label:'家庭負擔',value:v.pressure}]}/>
        <p className="st-note">家庭需要周轉時，也可在「家庭」辦理借款、使用積蓄或和親屬商議。</p>
        <a href="#career/family">回到家庭帳 <ArrowRight/></a>
        <h3>已知往來</h3>
        {v.rows.length?<Timeline lines={v.rows.slice(0,4).map(d=>({date:d.at,kind:d.stage,text:d.company+' · '+d.target}))}/>:
          <p className="st-muted">只有親自經手或確實得知的接洽才會記入往來簿。</p>}
      </section>
    </div>}
  </div>
}
