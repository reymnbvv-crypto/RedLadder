import type {Archive} from './schema.ts'

export type Milestone=Archive['events'][number]
export type LocalEvent=Extract<Milestone,{place:string}>
export type CommitteeEvent=Extract<Milestone,{term:number}>

export const committeeEvents=(data:Archive)=>data.events.filter((e):e is CommitteeEvent=>'term' in e)
  .sort((a,b)=>a.when.localeCompare(b.when)||a.id.localeCompare(b.id))

// 排序只供查閱。年度未定月、月末快照都不因此取得精確交接日。
export const localEvents=(data:Archive)=>{
  const order=(e:LocalEvent)=>e.kind==='區劃快照'?e.when+'-99':e.when
  return data.events.filter((e):e is LocalEvent=>'place' in e)
    .sort((a,b)=>order(a).localeCompare(order(b))||a.id.localeCompare(b.id))
}

export function eventSources(data:Archive,event:Milestone){
  return [event.source,...data.witnesses.filter(w=>w.event===event.id).map(w=>w.source)]
}

export const elections=(data:Archive)=>committeeEvents(data).filter(e=>e.kind==='當選')
// 0.9 兩份已核名單的原始名額，獨立保存以免改變已發行的資料包。
// 新屆次直接在「當選」事件填寫兩組名額，與「出席」人數分開。
export const originalLists=[
  {term:19,when:'2017-10-24',source:'term19',members:204,alternates:172},
  {term:20,when:'2022-10-22',source:'term20',members:205,alternates:171}
]
export function declarations(data:Archive){
  const lists=new Set(data.sources.filter(s=>s.kind==='名單').map(s=>s.id))
  return elections(data).map((e,i,sorted)=>{
    if(i&&sorted[i-1].term>=e.term)throw Error('當選屆次重複或先後有誤 '+e.id)
    if(!lists.has(e.source))throw Error('當選缺名單來源 '+e.id)
    const old=originalLists.find(row=>row.source===e.source)
    if(old&&(old.term!==e.term||old.when!==e.when||
      e.members!==undefined&&old.members!==e.members||e.alternates!==undefined&&old.alternates!==e.alternates))
      throw Error('當選日期或名額與來源不符 '+e.id)
    const members=e.members??old?.members,alternates=e.alternates??old?.alternates
    if(members===undefined||alternates===undefined)throw Error('當選名額缺漏 '+e.id)
    return {term:e.term,when:e.when,source:e.source,members,alternates}
  })
}
export function electedTerm(data:Archive,day:string){
  return elections(data).filter(e=>e.when<=day).at(-1)?.term
}

export function validateEvents(data:Archive){
  const seen=new Set<string>()
  const terms=declarations(data)
  for(const event of data.events){
    const key=[event.kind,event.when,'place' in event?event.place:event.term,'career' in event?event.career:''].join('/')
    if(seen.has(key))throw Error('同一事件重複登記，請追加佐證 '+event.id)
    seen.add(key)
    const sources=eventSources(data,event)
    if(new Set(sources).size!==sources.length)throw Error('同一來源重複佐證 '+event.id)
    if('term' in event&&electedTerm(data,event.when)!==event.term)throw Error('屆次或生效日期錯誤 '+event.id)
    if(event.kind==='任職'&&!data.careers.some(c=>c.id===event.career&&c.start===event.when&&
      data.seats.some(s=>s.id===c.seat&&s.place===event.place)))throw Error('任職事件缺相符履歷 '+event.id)
    if(event.kind==='區劃快照'&&!data.authorities.some(a=>a.place===event.place&&a.start===event.when&&a.source===event.source))
      throw Error('快照缺隸屬紀錄 '+event.id)
  }
  for(const term of new Set(data.entries.map(e=>e.term))){
    const event=terms.find(e=>e.term===term)
    if(!event)throw Error('大會當選事件缺漏 '+term)
    const list=data.entries.filter(e=>e.term===term)
    if(list.some(e=>e.source!==event.source))throw Error('名冊來源與當選事件不符 '+term)
    for(const rank of ['委員','候補委員']){
      const rows=list.filter(e=>e.rank===rank)
      const count=rank==='委員'?event.members:event.alternates
      if(rows.length!==count||rows.some(e=>e.position>count))throw Error('名額或原序不符 '+term+' '+rank)
    }
  }
  for(const change of data.promotions){
    const term=data.entries.find(e=>e.id===change.entry)?.term
    if(!data.events.some(e=>e.kind==='遞補'&&e.when===change.day&&e.term===term&&e.source===change.source))
      throw Error('遞補缺相符公報 '+change.id)
  }
}
