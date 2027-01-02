import {useId,useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {focuses,preferences,pursuits,type View} from '../../../packages/career/api.ts'
import {date} from '../../../packages/career/time.ts'
import {previewSchedule} from '../../../packages/career/timetable.ts'
import {Facts,Modal,Select,showIntent,type Play} from './ui.tsx'

export function scheduleOf(view:View){
  return view.schedule.length?view.schedule:[view.focus,view.focus,view.focus]
}
function benefits(view:View){
  return {
    實地調研:['−3','有機會提高能力和實績，持續調研可取得線索。'+(view.planning.national?'同一分工的線索保留半年。':'')],
    主持工作:['−5','推進任期目標和交辦事項，有機會增加實績。分期主持有助取得考察所需成果。'],
    進修培訓:['−3','有機會提高能力。每 6 個時段認列 1 個月培訓，供任用考察，最多 36 個月。'],
    經營人脈:['−4','向上級請益、聯絡同僚和下屬，累積合作經歷，有機會提高評價。自動聯絡同一人間隔兩個月，手動接洽優先，每半月可約一次。'],
    照顧家庭:[view.planning.separate?'−2':'+1','履行照護與陪伴約定，有機會增進家庭和睦。'+(view.planning.separate?'已計入兩地奔波。':'')],
    休養調整:['+7','減輕工作負荷，過勞解除後可逐步恢復健康。']
  }
}
export function Plan({view,act,busy,close,suggest}:{suggest?:'主持工作'|'照顧家庭';view:View;act:Play['act'];busy:boolean;close:()=>void}){
  const prefix=useId()
  const [destination,setDestination]=useState(view.preference)
  const [schedule,edit]=useState(()=>scheduleOf(view))
  const [delegated,delegate]=useState(view.pursuits)
  const [priority,setPriority]=useState(view.relations.orders.find(o=>o.priority)?.key??'')
  const orders=view.relations.orders.filter(o=>o.done<6&&!o.paused)
  const hints=benefits(view)
  const forecast=previewSchedule(view.planning,schedule,delegated)
  const changed=schedule.join()!==scheduleOf(view).join()||delegated.join()!==view.pursuits.join()||
    priority!==(view.relations.orders.find(o=>o.priority)?.key??'')
  return <Modal title="安排工作" close={close}>
    <h3 className="st-between">半月日程 <small>可重複選擇，每半月沿用</small></h3>
    <div className="st-plan-slots">{schedule.map((value,i)=><Select key={i} label={'時段'+('一二三'[i])}
      value={value} options={focuses} describedBy={prefix+value} disabled={busy}
      onChange={v=>edit(schedule.map((f,k)=>k===i?v:f))}/>)}</div>
    {suggest&&<div className="st-plan-quick"><strong>安排{suggest}</strong>
      <div className="st-filters">{[1,2,3].map(n=><button key={n} type="button" aria-pressed={schedule.filter(f=>f===suggest).length===n}
        disabled={busy} onClick={()=>edit([...schedule.filter(f=>f!==suggest),...Array(3).fill('休養調整')].slice(0,3-n).concat(Array(n).fill(suggest)))}>每半月排 {n} 個時段</button>)}</div>
    </div>}
    <div className="st-plan-preview" aria-live="polite">
      <div className="st-between"><strong>本期預定</strong>
        <span className={forecast.energy<30?'st-alert':''}>精力 {view.energy} → {forecast.energy}，恢復後約 {forecast.recovered}</span></div>
      <p>{forecast.tasks.map((task,i)=><span key={i}>{i>0&&' ／ '}
        {task===schedule[i]?task:<b>{task}</b>}</span>)}</p>
    </div>
    <div className="st-plan-effects">{[...new Set(schedule)].map(value=><div key={value} id={prefix+value}>
      <strong>{value}<small>每格精力 {hints[value][0]}</small></strong><span>{hints[value][1]}</span>
    </div>)}</div>
    <h3 className="st-between">持續委託 <small>用「經營人脈」時段辦理</small></h3>
    <div className="st-pursuits" role="group" aria-label="持續委託">
      {pursuits.map(item=><label key={item}>
        <input type="checkbox" checked={delegated.includes(item)} disabled={busy||!view.planning.national&&item!=='爭取培訓'}
          onChange={()=>delegate(pursuits.filter(v=>v===item?!delegated.includes(v):delegated.includes(v)))}/>{item}
      </label>)}
    </div>
    {!!delegated.length&&!schedule.includes('經營人脈')&&
      <p className="st-alert" role="status">目前未排「經營人脈」，委託會保留，排入時段後才會辦理。</p>}
    <p className="st-muted">{view.planning.national?'委託升遷或交流，每半月最多登記一個符合意願的職缺，保留你指定的去向。':'試點僅能委託培訓。'}
      委託培訓且未獲選派時，每半月優先用一格補課。其餘時段照常聯絡，重要決定由你答覆。</p>
    {delegated.includes('爭取培訓')&&<small>{view.planning.course?'選派進修期間不另排補課。':view.planning.training?
      '下一級培訓還需 '+view.planning.training+' 個時段。':'目前無須補課。'}</small>}
    <h3>去向意願</h3>
    <div className="st-filters">{preferences.map(value=><button key={value} aria-pressed={destination===value}
      disabled={busy} onClick={()=>setDestination(value)}>{value}</button>)}</div>
    <p className="st-muted">{{服從安排:'依所在地和專業接受徵詢。',留在本地:'只考慮現職所在地的職缺，委託也不向外地爭取。',
      爭取交流:'願意赴外地交流和接任。委託只登記異地或跨機關職缺。',爭取黨務:'優先表達黨委工作意願，須滿足相應黨齡。委託只登記黨務職缺。',
      主動爭取:'讓更多單位了解任職意願，仍按同一程序考察。'}[destination]} 已答應的暫緩期限仍有效。</p>
    {showIntent(view)&&<div className="st-between">
      <small>{view.intent.current||'也可向組織說明想去的地區、部門或職位。'}</small>
      {changed||destination!==view.preference||busy?<small>確認安排後，可到人事名冊查看任用去向。</small>:
        <a className="st-text" href="#career/team" onClick={close}>查看任用去向<ArrowRight/></a>}
    </div>}
    {!!view.relations.orders.length&&<>
      <h3>交辦與帶教</h3>
      <p className="st-muted">每個「主持工作」時段只交給一件差事，依期限先後安排。任期施政可同時受益。接洽、督辦、照護及進修優先占用時段，精力不足時會休息。</p>
      {orders.length>1&&<Select label="優先辦理" value={priority} options={['',...orders.map(o=>o.key)]}
        format={key=>{const r=orders.find(o=>o.key===key);return r?r.name+' · '+r.title:'依交卷期限'}} onChange={setPriority}/>}
      <Facts facts={view.relations.orders.map(o=>({label:o.name+' · '+o.title,value:o.done+'／6 · '+(o.done>=6?'等待交卷':
        '最晚 '+date(o.due-1)+' 安排'+(changed?'':o.eta?'，預估 '+date(o.eta)+' 完成':'，目前日程預估只能完成 '+o.forecast+' 個時段'))}))}/>
      {changed&&<small>確認後按新日程重新估算，突發事件可能改變進度。</small>}
    </>}
    {!!view.homePromises.length&&<><h3>照護安排</h3>
      <Facts facts={view.homePromises.map(o=>({label:o.title,value:o.done+'／'+o.need+' · '+date(o.due)+' 前安排。'+o.advice}))}/>
      {view.homePromises.length>1&&<p className="st-muted">長輩照護與陪伴分開計算，在職時先履行較早到期的一份。季末探親可兼顧照護。</p>}</>}
    <h3>時段與精力</h3>
    <p className="st-muted">本半月已用 {view.visits} 個時段。接洽從第一格起依序占用，督辦、預留照護及選派進修優先。預定按目前狀況估算，突發事件可能改變結果。</p>
    <p className="st-muted">{view.stamina}。自然恢復受年齡、健康、家計與近期負荷影響。精力低於 30 將影響工作與查核，持續過勞會降低精力上限。</p>
    {view.lastSchedule&&<p className="st-note st-plan-last">{view.lastSchedule}</p>}
    <div className="st-plan-submit"><button className="st-primary" type="button" disabled={busy} onClick={async()=>{
      if(priority!==(view.relations.orders.find(o=>o.priority)?.key??'')&&!await act({type:'priority',key:priority}))return
      if(destination!==view.preference&&!await act({type:'preference',value:destination}))return
      if(await act({type:'plan',focus:schedule[0],schedule,pursuits:delegated},'已更新工作安排。'))close()
    }}>確認安排 <ArrowRight/></button></div>
  </Modal>
}
