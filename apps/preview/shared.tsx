import { useState,type ReactNode } from 'react'
import { ChevronRight,ExternalLink,Search,X,ArrowRight,FileText,ArrowLeft } from 'lucide-react'
import type { Pack,Person } from '../../packages/domain/schema.ts'
import { Converter } from 'opencc-js/t2cn'
import { indexPublished } from '../../packages/domain/index.ts'
import { report } from '../../packages/domain/report.ts'

export let db:Pack
export let trial:ReturnType<typeof report>
export const people=new Map<string,Person>()
export let years:number[]=[]
export function connect(pack:Pack) {
  db=pack
  people.clear()
  normalized.clear()
  indexPublished(pack)
  trial=report(pack)
  const dates=[...db.careers.flatMap(c=>[c.start,c.end]),...db.authorities.flatMap(a=>[a.start,a.end]),
    ...db.events.map(e=>e.when)]
  const span=dates.reduce(([lo,hi],when)=>{
    const y=Number(when.slice(0,4))
    return [Math.min(lo,y),Math.max(hi,y)]
  },[1979,1991])
  years=Array.from({length:span[1]-span[0]+1},(_,i)=>i+span[0])
  for (const person of db.people){
    people.set(person.id,person)
    searchString(titleOf(person))
    searchString(person.original+(person.hint??''))
  }
  for(const row of db.careers)searchString(row.role)
  for(const row of db.places)searchString(row.name)
}

export const place=(id:string)=>db.places.find(p=>p.id===id)!
export const source=(id:string)=>db.sources.find(s=>s.id===id)!
export const person=(id:string)=>people.get(id)!
export const titleOf=(p:Person)=>p.name+(p.hint?'（'+p.hint+'）':'')
export const date=(s:string)=>s.replace(/^(\d{4})(?:-(\d\d))?$/,(_,y,m)=>y+' 年'+(m?' '+Number(m)+' 月':''))
export const period=(s:string)=>s.replace('-','.')
export function chineseNumber(n:number){
  if(!Number.isInteger(n)||n<0||n>=100)return String(n)
  const digits='零一二三四五六七八九'
  if(n<10)return digits[n]
  return (n<20?'':digits[Math.floor(n/10)])+'十'+(n%10?digits[n%10]:'')
}
export const termTitle=(n:number)=>chineseNumber(n)+'屆'
// 原字形留給資料頁。兩側使用同一套字典查詢，不把同名者併為同一人。
const simplify=Converter({from:'tw',to:'cn'})
const normalized=new Map<string,string>()
export function searchString(s:string){
  const cached=normalized.get(s)
  if(cached!==undefined)return cached
  const text=simplify(s.toLowerCase().replace(/[\s（）()·，、.]/g,''))
  if(normalized.size<50000)normalized.set(s,text)
  return text
}
export function matches(q:string,...values:(string|undefined)[]){
  const key=searchString(q)
  return values.some(v=>v&&searchString(v).includes(key))
}
export const matchesPerson=(q:string,p:Person)=>matches(q,titleOf(p),p.original+(p.hint??''),p.native,p.id)

export function Badge({children,tone='jade'}:{children:ReactNode;tone?:string}){
  return <span className={'badge '+tone}>{children}</span>
}
export function Head({title,sub,children}:{title:string;sub?:string;children?:ReactNode}){
  return <div className="page-head"><div><h1>{title}</h1>{sub&&<p>{sub}</p>}</div>{children}</div>
}
export function More({to,children}:{to:string;children:ReactNode}){
  return <a className="more" href={'#'+to}>{children}<ArrowRight size={16}/></a>
}
export function SourceLink({id,small=false}:{id:string;small?:boolean}){
  const item=source(id)
  return <a href={'#sources/'+id} className="source-link" title={item.title}>
    <FileText size={14}/>{small?'出處':item.title}</a>
}
export function SourceCard({id}:{id:string}) {
  const item=source(id)
  return <div className="source-card"><div><Badge tone="sand">{item.kind}</Badge>
    <a href={'#sources/'+item.id}>{item.title}</a></div>
    <p>{item.detail}</p>
    <a className="more" target="_blank" rel="noreferrer" href={item.url}>查看原文 <ExternalLink size={14}/></a>
  </div>
}
export function PersonLink({id}:{id:string}){
  return <a className="person-link" href={'#person/'+id}>{titleOf(person(id))}<ChevronRight size={15}/></a>
}
export function Back({to,children}:{to:string;children:ReactNode}){
  return <a className="back" href={'#'+to}><ArrowLeft size={16}/>{children}</a>
}
export function Filter({q,onChange,placeholder}:{q:string;onChange:(s:string)=>void;placeholder:string}){
  return <label className="filter"><Search size={17}/><input aria-label={placeholder} placeholder={placeholder}
    value={q} onChange={e=>onChange(e.target.value)}/>{q&&<button aria-label="清空" onClick={()=>onChange('')}><X size={16}/></button>}</label>
}
export function Empty({children='沒有相符的紀錄，請改用其他關鍵字。'}:{children?:ReactNode}){
  return <p className="empty">{children}</p>
}

export function SearchBar({initial='',focus=false}:{initial?:string;focus?:boolean}){
  const [q,set]=useState(initial)
  function submit(){
    if(q.trim())location.hash='search/'+encodeURIComponent(q.trim())
  }
  return <form className="search-bar" role="search" onSubmit={e=>{e.preventDefault();submit()}}>
    <Search size={21}/><input autoFocus={focus} maxLength={80} type="search" value={q} onChange={e=>set(e.target.value)}
      aria-label="搜尋資料庫" placeholder="搜尋人物、地名、機關或史料" required/>
    <button type="submit">搜尋</button>
  </form>
}
