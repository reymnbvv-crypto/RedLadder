import {useState} from 'react'
import {ArrowUpRight,GitFork,History,ScrollText,Users} from 'lucide-react'
import {Facts,Select,type Play} from './ui.tsx'
import type {KnownNetwork} from '../../../packages/career/network.ts'
import './relations.css'

const categories=['全部','工作','人事','承諾','消息'] as const
const topics={全部:/.*/,工作:/共事|合作|聯辦|分歧|帶教|分功|指導|受教/,人事:/競逐|背書|提攜|引薦|跟隨|提名|支持|改投|疏遠|徵詢/,承諾:/約定|履約|失約|帶教|承諾/,消息:/消息|請益|宴請|轉述/}
type Node=KnownNetwork['people'][number]
const target=-1
const personal=(e:Node['events'][number])=>!/聯辦|轉述/.test(e.label)&&!e.value.startsWith('公開署名')

// 以第三人為中心時，只列有具名紀錄的相連者，不把主角認識的人自動併入對方的圈子。
function neighbours(props:Play,center:number,topic:typeof categories[number]):Node[]{
  const {view:{me,relations:{people,connections,promises,directory}}}=props
  const matches=topics[topic]
  if(center===target){
    const rows=new Map<number,Node>()
    for(const group of directory.groups){
      if(group.label!=='升遷關係人'&&group.label!=='競爭者')continue
      for(const r of group.rows){
        const item=rows.get(r.id)??{id:r.id,name:r.name,post:r.post,rank:r.rank,last:r.grade,standing:r.role,direct:false,events:[]}
        item.events.push({label:group.label+' · '+r.role,value:r.source+'。'+r.next})
        rows.set(r.id,item)
      }
    }
    return [...rows.values()]
  }
  if(center===me.id){
    return people.flatMap(o=>{
      const events=o.events.filter(e=>matches.test(e.label))
      if(topic==='承諾')for(const q of promises){
        if(q.person===o.id&&!events.some(e=>e.value===q.value))events.unshift({label:'待履行承諾',value:q.value})
      }
      return events.length?[{...o,direct:o.direct&&events.some(personal),events}]:[]
    })
  }
  const focus=people.find(o=>o.id===center)
  const linked=new Map<number,Node>()
  const direct=focus?.events.filter(e=>personal(e)&&matches.test(e.label))
  if(focus?.direct&&direct?.length)linked.set(me.id,{
    id:me.id,name:me.name,post:me.post,rank:directory.rank,last:focus.last,standing:'與我往來',direct:true,events:direct
  })
  for(const edge of connections){
    if(!matches.test(edge.reason)||edge.from!==center&&edge.to!==center)continue
    const id=edge.from===center?edge.to:edge.from
    const p=people.find(o=>o.id===id)
    if(!p)continue
    const node=linked.get(id)??{...p,standing:'共同紀錄',direct:false,events:[]}
    if(!node.events.some(e=>e.value===edge.reason))node.events.push({label:'具名紀錄',value:edge.reason})
    linked.set(id,node)
  }
  return [...linked.values()]
}

export function Relations(props:Play){
  const {view,inspect,busy}=props
  const {people,promises,signals,minutes,perception,directory}=view.relations
  const [topic,filter]=useState<typeof categories[number]>('全部')
  const [id,choose]=useState<number>()
  const [focus,recenter]=useState(view.me.id)
  const lookup=new Map(people.map(o=>[o.id,o]))
  const center=focus===target||lookup.has(focus)?focus:view.me.id
  const job=center===target
  const focal=lookup.get(center)
  const label=(id:number)=>id===target?directory.target:id===view.me.id?view.me.name+' · 本人':
    lookup.get(id)!.name+' · '+lookup.get(id)!.post
  function move(id:number){
    recenter(id);choose(undefined);filter('全部')
  }
  const pool=neighbours(props,center,topic)
  const selected=pool.find(o=>o.id===id)??pool[0]
  const rank=focal?.rank??directory.rank
  const tiers=job?['升遷關係人','競爭者']:['職級較高','同級','職級較低']
  const layer=(o:Node)=>job?Number(o.events[0].label.startsWith('競爭者')):1+Math.sign(rank-o.rank)
  return <div className="st-grid st-network">
    <section className="st-sheet">
      <h2><GitFork/>往來關係圖</h2>
      <p className="st-muted">{perception}</p>
      <Select label="關係圖中心" options={[view.me.id,target,...lookup.keys()]} value={center} onChange={move} format={label}/>
      {!job&&<div className="st-filters">{categories.map(item=>
        <button type="button" key={item} aria-pressed={item===topic} onClick={()=>{filter(item);choose(undefined)}}>{item}</button>)}</div>}
      {!selected?<div className="st-empty">
        <h3>還沒有這類往來</h3>
        <p>{focal?'尚未取得涉及其他人的具名紀錄。':'可從人事名冊中選一位同僚，向他請益或提出合作。'}</p>
        <button className="st-quiet" type="button" onClick={()=>move(job||focal?view.me.id:target)}>
          {job||focal?'以本人為中心':'查考察關係人'}</button>
      </div>:<>
        <div className="st-chart st-tree">
          <header>{label(center)}</header>
          {tiers.map((name,i)=>{
            const list=pool.filter(o=>layer(o)===i)
            if(!list.length)return null
            const shown=list.slice(0,3)
            if(list.includes(selected)&&!shown.includes(selected))shown[2]=selected
            return <div key={name} className="st-tier">
              <div>{name}<small>{list.length} 人</small></div>
              <section>{shown.map(o=>
                <button key={o.id} type="button" className={o.direct?'':'st-indirect'}
                  aria-pressed={o===selected} onClick={()=>choose(o.id)}>
                  <strong>{o.name}</strong><small>{o.standing}</small>
                </button>)}</section>
            </div>
          })}
        </div>
        <p className="st-muted">{job?'依職務列出可能相關的人員，實際人選和議事權須逐案核對。':
          '依職級分層。實框為本人往來，虛框為通報或轉述。'}每層節選三人，下方可查全部。</p>
        <Select label="查閱往來" options={pool.map(p=>p.id)} value={selected.id} onChange={choose}
          format={v=>{const p=pool.find(p=>p.id===v)!;return p.name+' · '+p.post+' · '+p.last}}/>
        <h3>{selected.name} · {selected.standing}</h3>
        <div className="st-actions">
          {selected.id!==view.me.id&&<button type="button" className="st-text" disabled={busy} onClick={()=>inspect(selected.id)}>打開人物檔案<ArrowUpRight/></button>}
          {(lookup.has(selected.id)||selected.id===view.me.id)&&<button type="button" className="st-text" onClick={()=>move(selected.id)}>
            以{selected.name}為中心<GitFork/></button>}
        </div>
        <Facts facts={selected.events.slice(0,6)}/>
        {selected.events.length>6&&<details key={selected.id} className="st-link-note"><summary>另有 {selected.events.length-6} 筆較早紀錄</summary>
          <Facts facts={selected.events.slice(6)}/></details>}
      </>}
    </section>
    <div className="st-sheet st-summary">
      {!!(view.disputes.options.length||view.disputes.history.length)&&<section>
        <a className="st-text" href="#career/ties/disputes">具名反映與處理紀錄<ArrowUpRight/></a>
      </section>}
      <section><h2><ScrollText/>待履行承諾</h2><a className="st-text" href="#career/ties/promises">查閱與辦理承諾</a>{promises.length?promises.map((q,i)=><div key={q.person+'-'+i}>
        <Facts facts={[q]}/><button type="button" className="st-text" disabled={busy} onClick={()=>inspect(q.person)}>
          查閱{q.label}<ArrowUpRight/></button>
      </div>):<p className="st-muted">目前沒有未履行的承諾。</p>}</section>
      <section><h2><Users/>本地聯辦紀錄</h2>{minutes.length?<Facts facts={minutes}/>:<p className="st-muted">在任地發布聯辦通報後，可查閱主持、分功與交接。</p>}
        <p className="st-muted">共同署名只說明分工。任免意見仍取決於在任職權、過往履約及當次人選。</p>
      </section>
      <section><h2><History/>消息來源</h2>{signals.length?<Facts facts={signals}/>:<p className="st-muted">可向相識的幹部探詢。轉述可能過時，調動以正式通知為準。</p>}</section>
    </div>
  </div>
}
