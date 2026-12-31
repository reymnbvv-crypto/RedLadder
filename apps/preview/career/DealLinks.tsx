import {useState} from 'react'
import {ChevronRight} from 'lucide-react'
import {date} from '../../../packages/career/time.ts'
import {Modal,type Play} from './ui.tsx'

type Row=Play['view']['deals']['rows'][number]
export const dealLink=(id:string)=>'#career/ties/deal/'+id

// 人物、工程與清單只呈現原件准許的操作，送出時仍由引擎逐筆核對版本與權限。
export function DealActions({play,row,close}:{play:Play;row:Row;close?:()=>void}){
  const {view,act,busy}=play
  const [selected,review]=useState<'履行'|'關說'>()
  const restriction=view.decision?'先答覆「'+view.decision.title+'」，再回來辦理。':
    view.visits>=3?'本半月沒有空閒時段。':view.energy<2?'精力不足 2 點，請先休養。':''
  const modes=row.actions.filter(m=>m==='履行'||m==='關說')
  const title=(m:'履行'|'關說')=>m==='履行'?row.direct:row.lobby
  async function confirm(mode:'履行'|'關說'){
    if(await act({type:'deal',id:row.id,version:row.version,mode})){
      review(undefined)
      close?.()
    }
  }
  return <>
    {!!modes.length&&restriction&&<small className="st-alert">{restriction}</small>}
    <div className="st-actions st-fulfill">
      {modes.map(m=><button type="button" className="st-quiet" key={m} aria-haspopup="dialog" disabled={busy||!!restriction} onClick={()=>review(m)}>{title(m)}</button>)}
      <a className="st-text" onClick={close} href={dealLink(row.id)}>{row.status==='待答覆'?'查閱並答覆':'查看原約'}<ChevronRight/></a>
    </div>
    {selected&&modes.includes(selected)&&<Modal title={title(selected)} close={()=>review(undefined)}>
      <strong>{row.company} · {row.target}</strong>
      <p>{row.subject}</p><p>{row.offer} · {row.recipient} · {row.paid}</p>
      <p className="st-alert">{selected==='履行'?row.warning??'將以現職具名簽辦，留下經手紀錄。':'轉達會留下關說紀錄。對方可能拒絕，拒絕後不能重試。'}</p>
      <p>占 1 個時段及 2 點精力。辦理結果依原案程序核對。</p>
      {view.careWarning&&<p className="st-alert">{view.careWarning}</p>}
      <div className="st-actions">
        <button className="st-quiet" onClick={()=>review(undefined)}>返回考慮</button>
        <button className="st-primary" disabled={busy||!!restriction} onClick={()=>void confirm(selected)}>確認辦理</button>
      </div>
    </Modal>}
  </>
}

export function RelatedDeals({play,person,work,close}:{play:Play;person?:number;work?:number;close?:()=>void}){
  const rows=play.view.deals.rows.filter(r=>person!==undefined?r.people.includes(person):work!==undefined&&r.workId===work)
  if(!rows.length)return null
  const show=(r:Row)=><div className="st-note" key={r.id}>
    <b>{r.company} · {r.status}</b><p>{r.target}</p>
    <small>{r.offer} · {r.paid}</small>
    <p>{r.next}</p>
    {r.due!==undefined&&<small>最晚辦理　{date(r.due)}</small>}
    <DealActions play={play} row={r} close={close}/>
  </div>
  const closed=rows.filter(r=>r.status==='已結束')
  return <section className="st-related"><h3>相關利益請託</h3>
    {rows.filter(r=>r.status!=='已結束').map(show)}
    {!!closed.length&&<details><summary>已結束 {closed.length} 筆</summary>{closed.map(show)}</details>}
  </section>
}
