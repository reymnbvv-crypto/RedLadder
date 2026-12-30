import {useState} from 'react'
import {MessagesSquare,Users} from 'lucide-react'
import type {BlocAction} from '../../../packages/career/blocs.ts'
import {Options,Select,Timeline,type Play} from './ui.tsx'
import './blocs.css'

export function BlocsPanel({view,busy,act}:Play){
  const {items,history}=view.blocs
  const [selected,select]=useState('')
  const row=items.find(x=>x.id===selected)??items[0]
  const held=view.confined||view.ended?'目前僅供查閱。':view.decision?'請先到辦公桌處理「'+view.decision.title+'」。':view.visits>=3?'本半月已無空閒時段。':
    view.energy<2?'請先休息，恢復精力。':''
  return <div className="st-grid st-blocs">
    <section className="st-sheet">
      <h2><Users/>政治互助</h2>
      <p className="st-muted">{view.active?'親自約定或經手引介後，可以就該筆往來商議聲援。支持會隨調任、競爭和履約情況改變。':
        '原職已交回或暫停，不能商議聲援。停止互助後，已收付款項與經手紀錄仍會留存。'}</p>
      {!row?<p className="st-note">目前沒有親自參與的約定。一般同事往來可到人事頁查閱。</p>:<>
        <Select label="選擇往來" options={items.map(x=>x.id)} value={row.id} onChange={select} format={id=>{
          const d=items.find(x=>x.id===id)!
          return d.date+' · '+d.partner+' · '+d.title
        }}/>
        <div className="st-between"><h3>{row.partner}</h3><small>{row.date} 約定</small></div>
        <p className="st-note">{row.text}</p>
        {!!row.options.length&&<>
          {view.active&&<p className="st-muted">同一家企業每季可商議一次。停止互助與具名反映另計，每次仍占一個時段及兩點精力。</p>}
          {(held||view.careWarning)&&<p className="st-alert">{held||view.careWarning}</p>}
          <Options busy={busy||!!held} items={row.options} choose={mode=>void act({
            type:'bloc',id:row.id,mode:mode as BlocAction['mode']
          },'已記下本次往來')}/>
        </>}
      </>}
    </section>
    <section className="st-sheet">
      <h2><MessagesSquare/>親歷與回信</h2>
      <p className="st-muted">{view.orders.人際==='逐案親議'?'收到立場變動的信件時，會逐筆提醒。':view.orders.人際==='重點親議'?
        '遇到分歧或失去優先聲援時，會另行提醒。':'人際往來已委託處理。立場變動的來信留在這裡，不另行提醒。'}</p>
      <Timeline lines={history} take={7} empty="日後收到的答覆與通知會依知情日期列在這裡。"/>
    </section>
  </div>
}
