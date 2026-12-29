import {getRoster} from '../domain/index.ts'
import {archiveBook,officeAt} from '../domain/offices.ts'
import {endOfDay,getDueEvents} from '../runtime/calendar.ts'
import {enter,type Bundle} from '../runtime/world.ts'
import type {RecordLine,Setup} from './api.ts'
import {isoEnd} from './time.ts'
import history from '../../data/scenarios/careerHistory.json' with {type:'json'}

// 只帶入可用的劇本映射。未核月的交接、無名與未核程序都不生成替身。
export function protection(bundle:Bundle,year:Setup['year']){
  const opening=enter(bundle,year===1979?'spring':'south')
  return history.protected.flatMap(({seat,place,org,post})=>{
    // 開局清單沿用名冊的「已記載」。正式任職對人物鍵，代理對逐件授權鍵，同名不互換。
    const row=getRoster(bundle.archive,place,opening.asOf).find(r=>r.seat.id===seat)
    const item=opening.seats.find(s=>s.id===seat)
    if(!item||!row||item.status!==row.status||row.seat.place!==place||row.seat.org!==org||row.seat.post!==post||
      item.holders.join('|')!==row.current.map(t=>t.person).join('|')||
      item.agents.join('|')!==row.agents.map(g=>g.id).join('|'))throw Error('歷史職務或交接對應失效 '+seat)
    // 即使已核空缺，仍須有明確的生成權及任用程序。本批均未開放。
    return [place]
  })
}
const books=new WeakMap<Bundle,ReturnType<typeof archiveBook>>()
export function historyFacts(bundle:Bundle,t:number){
  let book=books.get(bundle)
  if(!book){book=archiveBook(bundle.archive);books.set(bundle,book)}
  const at=isoEnd(t)
  return history.protected.map(({seat,org,post})=>{
    if(at>bundle.world.cutoff)return {label:org+post,value:'已過史料截至日，在任者待考 · 史料保留席，未開放任用'}
    const {current,status}=officeAt(book!,seat,at)
    const names=current.map(term=>book!.people.find(p=>p.id===term.person)?.name).filter(Boolean)
    return {label:org+post,value:(names.join('、')||status)+' · 史料保留席，未開放任用'}
  })
}

const editions=new WeakMap<Bundle,Map<string,RecordLine[]>>()
function compile(bundle:Bundle,province:string){
  const local=new Map(Object.entries(history.regional).flatMap(([p,dates])=>dates.map(d=>[d,p] as const)))
  const news:RecordLine[]=bundle.world.bulletins
    .filter(n=>!local.has(n.printed)||local.get(n.printed)===province)
    .map(n=>({date:n.printed,kind:'報刊 · '+n.kind,text:n.title,source:n.source}))
  if(province==='福建省')for(const item of history.fujian){
    const date=item.printed
    news.push({date,kind:'報刊 · 福建',text:item.title,source:history.source+date.slice(0,4)+'年'+date.slice(5,7)+'月.md#L'+item.line})
  }
  // 報刊依見報日、同日順序一次排入。每局僅查到當前半月，不把整份日曆複製進存檔。
  const queue=news.map((n,i)=>({day:n.date,order:i,id:String(i),title:n.text,needs:[]}))
  return getDueEvents(queue,[],endOfDay(bundle.world.cutoff)).map(e=>news[Number(e.id)]).reverse()
}
export function pressAt(bundle:Bundle,t:number,province:string){
  let papers=editions.get(bundle)
  if(!papers){papers=new Map();editions.set(bundle,papers)}
  if(!papers.has(province))papers.set(province,compile(bundle,province))
  const at=isoEnd(t),news=papers.get(province)!.filter(n=>n.date<=at)
  if(at>bundle.world.cutoff)news.unshift({date:'1993-01-01',kind:'本局後續',text:'已越過本批報刊截至日。後續任免、區劃生效時點與地方事務依劇本推演。'})
  return news
}
