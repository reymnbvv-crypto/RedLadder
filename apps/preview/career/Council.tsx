import {useState} from 'react'
import {BookOpenCheck,Landmark} from 'lucide-react'
import {meetingModes} from '../../../packages/career/api.ts'
import {Facts,Modal,type Play} from './ui.tsx'

export function Council({view,act,inspect,busy}:Play){
  const linked=location.hash==='#career/desk/council'
  const [visible,show]=useState(linked)
  const close=()=>{
    show(false)
    if(linked)location.replace('#career/desk')
  }
  const board=view.council
  if(!board)return visible?<Modal title="人事議事簿" close={close}>
    <p className="st-muted">目前無權查閱議事簿。</p>
  </Modal>:null
  const exchange=view.decision?.facts.some(f=>f.key==='promise'||f.key==='exchange')
  const modes={
    '重點親議':'要職、分歧和既有承諾由你親議。全國生涯另依職掌、本人推薦與近期往來篩選重點。其餘由班子照常辦理。',
    '逐案親議':'本期尚未議決的案件和往後的任免都送到桌前。',
    '委託日常':'日常案件按考察辦理，分歧或已有約定仍會請你表態。委託不計為個人提名。'
  }
  return <section className="st-board">
    <div className="st-between"><h2><Landmark/>人事議事</h2>
      <button type="button" className="st-text" onClick={()=>show(true)}><BookOpenCheck/>議事簿</button></div>
    <p>{board.position}</p>
    {board.warning&&<p className="st-alert">{board.warning}</p>}
    {board.promises.length>0&&<>
      <h3>交換支持 · 待兌現與核對</h3>
      <Facts facts={board.promises}/>
      {exchange&&<a className="st-text" href="#career/desk">回到本案 · {view.decision?.title}</a>}
    </>}
    {board.agenda.length>0&&<Facts facts={board.agenda}/>}
    <div className="st-filters">{meetingModes.map(mode=>
      <button type="button" disabled={busy} key={mode} aria-pressed={mode===board.mode}
        onClick={()=>void act({type:'meeting',mode})}>{mode}</button>)}</div>
    <p className="st-muted">{modes[board.mode]}已送達的議題仍須答覆。</p>
    {board.minutes[0]&&<div className="st-ruling"><small>{board.minutes[0].label}</small><p>{board.minutes[0].value}</p></div>}
    {visible&&<Modal title="人事議事簿" close={close}>
      <p>{board.position}。只能議決所管的人選。本人或配偶列入名單時須迴避。每一席都要分開投票，表態後仍須等候交接。</p>
      <p>親自提名並支持的人選上任滿一年後，按任內實績回訪。暫緩上會只退回補查，支持約定留待再議。主官多次投給不同人選，上級可能約談，持續僵持才會考慮調整班子。</p>
      <p>交換支持須雙方在首案都投給約定人選。即使人選落選，也要在後續表決回報。改投或棄權會失信，因迴避、離任或逾期無法表決則解除。</p>
      <p>會前點選首項「依組織意見辦理」，只交由班子處理這一席，仍會核對先前承諾。日常委託設定不變。</p>
      <p>等候議案或開票期間無須另找同僚。若企業也請你推薦人選，須另從往來簿辦理。</p>
      <h3>同席幹部</h3>
      <div className="st-filters">{board.members.map(m=><button key={m.id} disabled={busy} type="button"
        onClick={()=>{if(!linked)show(false);inspect(m.id)}}>{m.name}</button>)}</div>
      {board.promises.length>0&&<><h3>交換支持進度</h3><Facts facts={board.promises}/></>}
      <h3>議決與回訪</h3>
      {board.minutes.length?<Facts facts={board.minutes}/>:<p className="st-muted">目前沒有議決紀錄。</p>}
      <p className="st-muted">這裡留存最近十二筆。更早的結果可查閱紀事。名單、發言與票數依本局虛構班子推演。</p>
    </Modal>}
  </section>
}
