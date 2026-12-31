import type {Decision,Option} from './api.ts'
import type {Game} from './life.ts'
import {date,dayLabel,firstDay,year} from './time.ts'
import {placeName,province,prefecture,regions} from './officials/regions.ts'
import {chapters,factTokens,references,readEventBook,variables,type EventBook,type EventRow} from './eventBook.ts'
import {eventAction,eventType,eventTypes} from './eventTypes.ts'
import data from '../../data/scenarios/eventBook.json' with {type:'json'}

// 此處只傳入本人職位和已交付的來文。先抽事件、後選文，沒有事件時不遍歷題庫。
export type Reader={t:number;place:number;grade:number;office:string[];until?:Record<string,number>}
export function indexEvents(book:EventBook){
  const index=new Map<string,EventRow[]>()
  for(const row of book.rows){
    const group=index.get(row.type)??[]
    group.push(row)
    index.set(row.type,group)
  }
  for(const group of index.values())group.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  return index
}
const index=indexEvents(readEventBook(data))
type Values=Record<string,string|undefined>
const fill=(s:string,v:Values)=>s.replace(/\{([^{}]+)\}/g,(_,k:string)=>v[k]!)
function eligible(r:EventRow,d:Decision,c:Reader,values:Values){
  const {t,place,grade,office,until}=c
  if((until?.[r.id]??0)>t||year(t)<(r.from??1979)||year(t)>(r.to??2200)||
    grade<(r.minGrade??0)||grade>(r.maxGrade??Infinity)||r.office&&!office.includes(r.office)||
    r.region&&![place,prefecture[place],province[place]].some(p=>regions[p].key===r.region)||
    r.topic&&r.topic!==d.topic||r.action&&!d.options.some(o=>!o.disabled&&eventAction(r.type,o.id)===r.action))return false
  if(r.reference&&dayLabel(firstDay(t))<references.get(r.reference)!)return false
  if(r.chapter){
    const law=chapters[r.chapter],day=dayLabel(firstDay(t))
    if(day<law.from||law.before&&day>=law.before)return false
  }
  return [r.title,r.summary,r.question,r.background,r.dialogue,...Object.values(r.options??{}).flatMap(o=>Object.values(o))]
    .every(s=>!s||variables(s).every(k=>['選項','說明','結果'].includes(k)||!!values[k]))
}
function draw(rows:EventRow[],key:string){
  if(!rows.length)return
  let x=0
  for(const char of key)x=(Math.imul(x,31)+char.charCodeAt(0))>>>0
  let pick=x%rows.reduce((n,r)=>n+(r.weight??1),0)
  return rows.find(r=>(pick-=r.weight??1)<0)
}
// 選項名稱中的動態人名、票態、失約提示及確認文不可被文稿沖掉。時段與精力由規則傳入。
function wording(o:Option,action:string,fields:Values,copy?:NonNullable<EventRow['options']>[string]):Option{
  if(!copy)return {...o,action}
  const v={...fields,選項:o.title,說明:o.detail}
  const add=(original:string,s?:string)=>s?[original,fill(s,v)].filter(Boolean).join(' '):original
  const next={...o,action}
  if(copy.title)next.title=fill(copy.title,v)
  // 敘事可包住本人原有的說明，但不能刪除、重複解析或換掉當前的成本及預警。
  const narrative=copy.story??copy.effect
  if(narrative)next.detail=narrative.includes('{說明}')?fill(narrative,v):add(o.detail,narrative)
  if(copy.forecast)next.forecast=add(o.forecast??'',copy.forecast)
  if(copy.next)next.next=add(o.next??'',copy.next)
  if(copy.risk)next.risk=add(o.risk??'',copy.risk)
  if(copy.confirm)next.confirm=add(o.confirm??'',copy.confirm)
  return next
}
export function presentEvent(d:Decision,c:Reader,book=index){
  const type=eventType(d)
  if(!type)return {decision:d}
  const {stage,role}=eventTypes[type]
  const v:Values={日期:date(c.t),地區:placeName(c.place,c.t),標題:d.title,事由:d.body,階段:stage,身分:role,...d.values}
  for(const [token,key] of Object.entries(factTokens))v[token]=d.facts.find(f=>f.key===key)?.value
  const candidates=book.get(type)?.filter(r=>eligible(r,d,c,v))??[]
  // id 等於 type 是共用底稿，變體只需填寫不同之處。找不到可用的文字就保留原文。
  const base=candidates.find(r=>r.id===type)
  const variant=draw(candidates.filter(r=>r!==base),[c.t,c.place,type,d.title,...d.options.map(o=>o.id)].join('/'))
  const row=variant??base
  const event:NonNullable<Decision['event']>={type,stage,role,variant:row?.id}
  const question=variant?.question??base?.question
  if(question)event.question=fill(question,v)
  const background=variant?.background??base?.background
  if(background)event.background=fill(background,v)
  const heading=variant?.title??base?.title
  const title=heading?fill(heading,v)+(heading.includes('{標題}')?'':' · '+d.title):d.title
  const decision:Decision={...d,event,title,
    body:row?fill(row.summary,v)+(row.summary.includes('{事由}')?'':' '+d.body):d.body,
    options:d.options.map(o=>{
      const action=eventAction(type,o.id)
      if(!action)return o
      const original=base?.options?.[action],extra=variant?.options?.[action]
      // 舊稿 effect 是 story 的別名。變體依同一個欄位覆寫底稿。
      return wording(o,action,v,extra?{...original,...extra,story:extra.story??extra.effect??original?.story}:original)
    })}
  const talk=variant?.dialogue?variant:base
  if(talk?.dialogue)decision.voice={id:talk.id,source:talk.source,channel:talk.channel!,line:fill(talk.dialogue,v)}
  // 成功答覆後才更新冷卻和回執。不把結果字串、未選變體或整份題庫送給介面。
  function remember(g:Game,id:string,logStart:number){
    const o=d.options.find(option=>option.id===id)
    if(!o)return
    const action=eventAction(type,id)
    const result=variant?.options?.[action]?.result??base?.options?.[action]?.result
    const message=g.log[logStart]
    if(result&&message){
      const text=fill(result,{結果:message.text})
      const memory=g.wording??={}
      const receipts=memory.receipts??={}
      receipts[logStart]=text
    }
    if(row?.cooldown){
      const memory=g.wording??={}
      const until=memory.until??={}
      for(const [key,expiry] of Object.entries(until))if(expiry<=c.t)delete until[key]
      until[row.id]=c.t+row.cooldown*2
    }
  }
  return {decision,remember}
}
