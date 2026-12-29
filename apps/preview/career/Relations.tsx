import {useState} from 'react'
import {ArrowUpRight,GitFork,History,ScrollText} from 'lucide-react'
import {Facts,Select,type Play} from './ui.tsx'

const points=[[168,33],[274,95],[274,209],[168,271],[62,209],[62,95]]
const center=[168,152]
const categories=['全部','工作','人事','消息'] as const
const topics={全部:/.*/,工作:/共事|合作|分歧|履約|失約/,人事:/競逐|背書|提攜|引薦|跟隨/,消息:/消息|請益|宴請/}

export function Relations({view,inspect,busy}:Play){
  const {people,connections,promises,signals,perception}=view.relations
  const [topic,filter]=useState<typeof categories[number]>('全部')
  const [id,choose]=useState<number>()
  const pool=people.filter(p=>p.events.some(e=>topics[topic].test(e.label)))
  const selected=pool.find(p=>p.id===id)??pool[0]
  const shown=pool.slice(0,6)
  if(selected&&!shown.includes(selected))shown[5]=selected
  const links=connections.filter(c=>shown.some(p=>p.id===c.from)&&shown.some(p=>p.id===c.to))
  const point=(id:number)=>points[shown.findIndex(p=>p.id===id)]
  return <div className="st-grid st-network">
    <section className="st-sheet">
      <div className="st-between">
        <h2><GitFork/>往來關係圖</h2>
        <div className="st-filters">{categories.map(item=>
          <button type="button" key={item} aria-pressed={item===topic} onClick={()=>filter(item)}>{item}</button>)}</div>
      </div>
      <p className="st-muted">{perception}</p>
      {!selected?<div className="st-empty"><h3>還沒有這類往來</h3>
        <p>先從班子與往來中選一名同僚，向他請益或提出合作。</p></div>:<>
        <div className="st-chart">
          <svg viewBox="0 0 336 304" aria-hidden="true">
            {shown.map((p,i)=><line key={p.id} x1={center[0]} y1={center[1]} x2={points[i][0]} y2={points[i][1]}
              className={p===selected?'on':''}/>)}
            {links.map(({from,to},i)=><line key={i} x1={point(from)[0]} y1={point(from)[1]}
              x2={point(to)[0]} y2={point(to)[1]} className="indirect"/>)}
          </svg>
          <b>{view.me.name}<small>本人</small></b>
          {shown.map((p,i)=><button key={p.id} type="button" aria-pressed={p===selected} onClick={()=>choose(p.id)}
            style={{left:points[i][0]/3.36+'%',top:points[i][1]/3.04+'%'}}>
            <strong>{p.name}</strong><small>{p.standing}</small>
          </button>)}
        </div>
        <p className="st-muted">實線為本人已知往來，虛線為轉述或公開紀錄。每次顯示最近六人，可切換查閱舊識。</p>
        <Select label="查閱往來" options={pool.map(p=>p.id)} value={selected.id} onChange={choose}
          format={v=>{const p=pool.find(p=>p.id===v)!;return p.name+' · '+p.post+' · '+p.last}}/>
        <div className="st-between"><h3>{selected.name} · {selected.standing}</h3>
          <button type="button" className="st-text" disabled={busy} onClick={()=>inspect(selected.id)}>打開人物檔案<ArrowUpRight/></button>
        </div>
        <Facts facts={selected.events.filter(e=>topics[topic].test(e.label))}/>
      </>}
    </section>
    <div className="st-sheet st-summary">
      <section><h2><ScrollText/>待履行承諾</h2>{promises.length?<Facts facts={promises}/>:<p className="st-muted">目前沒有對同僚的工作承諾。</p>}</section>
      <section><h2><History/>消息來源</h2>{signals.length?<Facts facts={signals}/>:<p className="st-muted">可向相識的幹部探詢。轉述可能過時，調動以正式通知為準。</p>}</section>
    </div>
  </div>
}
