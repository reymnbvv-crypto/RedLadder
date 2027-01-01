import {useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {focuses,plannedSlots,preferences,type View} from '../../../packages/career/api.ts'
import {date} from '../../../packages/career/time.ts'
import {Facts,Modal,Select,showIntent,type Play} from './ui.tsx'

export const hints=['每個時段消耗 3 點精力。全國篇同一分工持續調研可取得當地線索，半年後失效，已核實的原件保留。','每個時段消耗 5 點精力，督辦任期工作與承諾。','每個時段消耗 3 點精力，為下一次考察做準備。','每個時段消耗 4 點精力，爭取合作。','同住每個時段回復 1 點精力，兩地奔波消耗 2 點精力。','每個時段回復 7 點精力。過勞解除後逐步恢復健康。']
export function Plan({view,act,busy,close,suggest}:{suggest?:'主持工作'|'照顧家庭';view:View;act:Play['act'];busy:boolean;close:()=>void}){
  const [focus,prefer]=useState(view.focus)
  const [destination,setDestination]=useState(view.preference)
  const [schedule,edit]=useState(view.schedule)
  const [priority,setPriority]=useState(view.relations.orders.find(o=>o.priority)?.key??'')
  const orders=view.relations.orders.filter(o=>o.done<6&&!o.paused)
  const draft=schedule.length?schedule:[focus,focus,focus]
  const changed=focus!==view.focus||schedule.join()!==view.schedule.join()||priority!==(view.relations.orders.find(o=>o.priority)?.key??'')
  return <Modal title="安排工作" close={close}>
    {suggest&&<div className="st-note"><strong>{suggest}</strong>　從下次推進起，每半月按日程執行，直到再調整。
      <div className="st-filters">{[1,2,3].map(n=><button key={n} type="button" aria-pressed={schedule.length>0&&draft.filter(f=>f===suggest).length===n}
        onClick={()=>edit([...draft.filter(f=>f!==suggest),...Array(3).fill('休養調整')].slice(0,3-n).concat(Array(n).fill(suggest)))}>每半月排 {n} 個時段</button>)}</div>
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
    <h3>長期方針</h3>
    <div className="st-filters">{focuses.map(f=><button key={f} aria-pressed={focus===f} onClick={()=>prefer(f)}>{f}</button>)}</div>
    <p className="st-muted">{hints[focuses.indexOf(focus)]}</p>
    <p className="st-muted">{view.stamina}。自然恢復受年齡、健康、家計與近期負荷影響。精力低於 30 將影響工作與查核，持續過勞會降低精力上限。</p>
    <h3>去向意願</h3>
    <div className="st-filters">{preferences.map(value=><button key={value} aria-pressed={destination===value}
      onClick={()=>setDestination(value)}>{value}</button>)}</div>
    <p className="st-muted">{{服從安排:'依所在地和專業接受徵詢。',留在本地:'只考慮現職所在地的職缺。',
      爭取交流:'願意赴外地交流和接任，仍須組織安排。',爭取黨務:'優先表達黨委工作意願，須滿足相應黨齡。',
      主動爭取:'讓更多單位了解任職意願，仍按同一程序考察。'}[destination]} 已答應的暫緩期限仍有效。</p>
    {showIntent(view)&&<div className="st-between">
      <small>{view.intent.current||'也可向組織說明想去的地區、部門或職位。'}</small>
      {changed||destination!==view.preference||busy?<small>確認安排後，可到人事名冊查看任用去向。</small>:
        <a className="st-text" href="#career/team" onClick={close}>查看任用去向<ArrowRight/></a>}
    </div>}
    <h3>半月日程</h3>
    <div className="st-filters"><button aria-pressed={!schedule.length} onClick={()=>edit([])}>沿用方針</button>
      <button aria-pressed={!!schedule.length} onClick={()=>edit(schedule.length?schedule:[focus,focus,focus])}>自行分配</button></div>
    <div className="st-jump">{schedule.map((value,i)=><Select key={i} label={'時段'+('一二三'[i])}
      value={value} options={focuses} onChange={v=>edit(schedule.map((f,k)=>k===i?v:f))}/>)}</div>
    <p className="st-note">本期預定　{plannedSlots(focus,schedule,view.visits)}{schedule.length?'。自訂日程優先於方針。':''}</p>
    <p className="st-muted">每次接洽會從第一個時段起依序占用時段。本半月已用 {view.visits} 個時段。每 6 個培訓時段累計一個月，上限 36 個月。</p>
    <div className="st-plan-submit"><button className="st-primary" type="button" disabled={busy} onClick={async()=>{
      if(priority!==(view.relations.orders.find(o=>o.priority)?.key??'')&&!await act({type:'priority',key:priority}))return
      if(destination!==view.preference&&!await act({type:'preference',value:destination}))return
      if(await act({type:'plan',focus,schedule},'已更新工作安排。'))close()
    }}>確認安排 <ArrowRight/></button></div>
  </Modal>
}
