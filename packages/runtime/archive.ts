import {keys,links,tables,type Action,type Archive,type Pack,type Table} from '../domain/schema.ts'
import {lineageAt,type Lineage} from '../domain/lineage.ts'
import {earliest,getJurisdiction,getRoster,indexPublished} from '../domain/index.ts'
import {elections} from '../domain/events.ts'
import {archiveBook,confirmedDay,validateOffices} from '../domain/offices.ts'
import {validDay} from './calendar.ts'
import {archiveText,checkedBundle,readManifest,readTimeline,regionalHistoryAt,sha256,verifiedText,type Bundle,type Release} from './world.ts'

export type ArchiveCounts=Record<Table,number>
export type Partition={
  id:string;region:string|null;from:string|null;until:string|null
  path:string;sha256:string;bytes:number;counts:ArchiveCounts;dependsOn:string[]
}
export const archiveCounts=(data:Archive)=>Object.fromEntries(keys.map(k=>[k,data[k].length])) as ArchiveCounts
export const emptyArchive=()=>Object.fromEntries(keys.map(k=>[k,[] as unknown[]])) as Archive

// 每筆核定資料只放一處。以「表、識別碼」找出原件所在的分包，禁止同號覆蓋或缺依據。
export function dependencies(parts:Map<string,Archive>){
  const owner=new Map<string,string>()
  for(const [part,rows] of parts)for(const table of keys)for(const row of rows[table]){
    const key=table+'/'+row.id
    if(owner.has(key))throw Error('史料編號重複，請重新核對資料。')
    owner.set(key,part)
  }
  const result=new Map<string,string[]>()
  for(const [part,rows] of parts){
    const required=new Set<string>()
    function include(table:Table,id:unknown){
      const target=owner.get(table+'/'+id)
      if(!target)throw Error('史料分區缺少引用或來源，請重新載入。')
      if(target!==part)required.add(target)
    }
    for(const table of keys){
      const fields=Object.entries(links[table]??{})
      for(const row of rows[table]){
        const values:Record<string,unknown>=row
        for(const [field,target] of fields)if(values[field]!==undefined)include(target,values[field])
      }
    }
    for(const seat of rows.seats){
      if(seat.reportsTo)include('seats',seat.reportsTo)
      for(const id of seat.incompatible??[])include('seats',id)
    }
    result.set(part,[...required].sort())
  }
  return result
}

const invalid=()=>Error('史料分區清單或筆數不符，請重新載入。')
function checkCounts(counts:ArchiveCounts,actual?:Archive){
  if(!counts||Object.keys(counts).length!==keys.length||keys.some(k=>
    !Number.isSafeInteger(counts[k])||counts[k]<0||actual&&counts[k]!==actual[k].length))throw invalid()
}
function partitionIndex(manifest:Release){
  const {counts,partitions,coverage}=manifest
  if(!counts||!Array.isArray(partitions)||!partitions.length)throw invalid()
  checkCounts(counts)
  const index=new Map<string,Partition>()
  const paths=new Set<string>()
  const regions=new Set<string>()
  const total=archiveCounts(emptyArchive())
  for(const p of partitions){
    if(!p||!/^[-\w]+$/.test(p.id)||index.has(p.id)||!/^parts\/[a-f0-9]{24}\.json$/.test(p.path)||
      paths.has(p.path)||!/^[a-f0-9]{64}$/.test(p.sha256)||!Number.isSafeInteger(p.bytes)||p.bytes<=0||
      !Array.isArray(p.dependsOn)||p.dependsOn.includes(p.id)||new Set(p.dependsOn).size!==p.dependsOn.length||
      p.region!==null&&!/^[a-zA-Z][\w-]{0,80}$/.test(p.region)||
      p.from!==null&&!validDay(p.from)||p.until!==null&&(!p.from||!validDay(p.until)||p.until<=p.from))throw invalid()
    checkCounts(p.counts)
    if(p.region&&p.from===null){
      if(regions.has(p.region)||p.counts.places!==1)throw invalid()
      regions.add(p.region)
    }
    index.set(p.id,p)
    paths.add(p.path)
    for(const k of keys)total[k]+=p.counts[k]
  }
  if(partitions.some(p=>p.dependsOn.some(id=>!index.has(id))||p.region&&!regions.has(p.region))||
    regions.size!==counts.places||keys.some(k=>total[k]!==counts[k])||
    (['entries','people','careers','seats'] as const).some(k=>counts[k]!==coverage[k]))throw invalid()
  return {index,regions}
}

async function readPart(base:string,version:string,p:Partition):Promise<Archive>{
  const text=await verifiedText(base,p.path,p.sha256,p.bytes)
  const {format,version:actual,id,rows}=JSON.parse(text)
  if(format!==1||actual!==version||id!==p.id)throw Error('史料分區版本不相容，請重新載入。')
  if(!rows||Object.keys(rows).length!==keys.length)throw invalid()
  for(const k of keys){
    if(!Array.isArray(rows[k])||rows[k].some((r:unknown)=>!tables[k].safeParse(r).success))throw invalid()
  }
  checkCounts(p.counts,rows)
  if(p.region&&p.from===null&&rows.places[0]?.id!==p.region)throw invalid()
  return rows
}

// 選包依據是發行時獨立核定的清單摘要。已取得的原件還須能重算清單標示的地區與起訖。
// 未定月的離任年保留整年。事件的年、月、日精度只決定檢索區間，不補寫發生日。
function checkRanges(index:Map<string,Partition>,parts:Map<string,Archive>,data:Archive){
  const mismatch=()=>Error('史料分區清單的地區或期間與原件不符，請重新載入。')
  const locations=new Map(data.seats.map(s=>[s.id,s.place]))
  const complete=parts.size===index.size
  const lists=complete?elections(data):[]
  const ends=new Map(lists.map((e,i)=>[e.term,lists[i+1]?.when??null]))
  for(const [id,rows] of parts){
    const p=index.get(id)!
    if(rows.seats.some(s=>s.place!==p.region||p.from!==null))throw mismatch()
    let start:string|null=null,end:string|null=null
    function span(region:string|null|undefined,from:string,until:string){
      if(region!==p.region)throw mismatch()
      const day=confirmedDay(earliest(from))
      if(!start||day<start)start=day
      if(!end||until>end)end=until
    }
    for(const a of rows.authorities)span(a.place,a.start,confirmedDay(a.end))
    for(const c of rows.careers)span(c.seat?locations.get(c.seat):null,c.effective??c.start,c.relieved??confirmedDay(c.end))
    for(const g of [...rows.grants,...rows.vacancies])span(locations.get(g.seat),g.from,g.until)
    for(const e of rows.events)if('place' in e){
      const next=new Date(confirmedDay(earliest(e.when)))
      if(e.when.length===4)next.setUTCFullYear(next.getUTCFullYear()+1)
      else if(e.when.length===7)next.setUTCMonth(next.getUTCMonth()+1)
      else next.setUTCDate(next.getUTCDate()+1)
      span(e.place,e.when,next.toISOString().slice(0,10))
    }
    const vote=rows.events.find(e=>e.kind==='當選')
    if(vote){
      // 下一屆的原件可能尚未載入，整包核對時才驗證換屆日。
      if(start||p.region!==null||p.from!==vote.when||complete&&p.until!==ends.get(vote.term))throw mismatch()
    }else if(p.from!==start||p.until!==end)throw mismatch()
  }
}

// 依地域和生效區間取交集。一次查詢所需的跨區引用全部通過才替換已讀狀態。
// 部分資料只提供按日查詢，不能交給需要完整 Pack 的存檔、快轉或回放。
function reader(base:string,manifest:Release){
  const {index,regions}=partitionIndex(manifest)
  const pending=new Map<string,Promise<Archive>>()
  let loaded=new Map<string,Archive>()
  let data=emptyArchive()
  async function load(parts:Partition[]){
    const required=new Set(parts.map(p=>p.id))
    for(const id of required)for(const dep of index.get(id)!.dependsOn)required.add(dep)
    const missing=[...required].filter(id=>!loaded.has(id))
    if(!missing.length)return
    const extra=await Promise.all(missing.map(async id=>{
      let request=pending.get(id)
      if(!request){
        request=readPart(base,manifest.data,index.get(id)!).finally(()=>pending.delete(id))
        pending.set(id,request)
      }
      return [id,await request] as const
    }))
    const next=new Map([...loaded,...extra])
    for(const [id,deps] of dependencies(next)){
      if(deps.join('/')!==index.get(id)!.dependsOn.join('/'))throw invalid()
    }
    const merged=emptyArchive()
    for(const k of keys){
      const rows:{id:string}[]=merged[k]
      for(const group of next.values())for(const row of group[k])rows.push(row)
      // 與建庫時 SQLite 的 ASCII 識別碼順序相同，與回應先後及查閱順序無關。
      rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
    }
    checkRanges(index,next,merged)
    validateOffices(archiveBook(merged))
    if(next.size===index.size){
      const raw=JSON.stringify({format:1,version:manifest.data,...merged})
      if(new TextEncoder().encode(raw).length!==manifest.files.data.bytes||await sha256(raw)!==manifest.files.data.sha256||
        !(await sha256(JSON.stringify(merged))).startsWith(manifest.data))throw Error('史料整包校驗失敗，請重新載入。')
    }
    indexPublished(merged)
    loaded=next
    data=merged
  }
  function select(region:string,from:string,through=from){
    if(!validDay(from)||!validDay(through)||through<from)throw Error('無效的查詢日期')
    return [...index.values()].filter(p=>p.region===region&&(!p.from||p.from<=through)&&(!p.until||p.until>from))
  }
  function at(region:string,day:string){
    const needed=select(region,day)
    if(!regions.has(region))return {status:'未知地區'} as const
    if(needed.some(p=>!loaded.has(p.id)))return {status:'未載入'} as const
    return structuredClone({status:'已載入' as const,jurisdiction:getJurisdiction(data,region,day),roster:getRoster(data,region,day)})
  }
  async function regionAt(region:string,day:string){
    await load(select(region,day))
    return at(region,day)
  }
  async function lineage(query:Lineage,day:string,action:Action){
    // 批文可能早於交接數年。只另取相關地區的事件分包，不憑當期名冊推斷沿革。
    const q=structuredClone(query),places=new Set([...q.before,...q.after].map(x=>x.place))
    const evidence=[...index.values()].filter(p=>p.region&&places.has(p.region)&&p.counts.events)
    await load([...evidence,...[...places].flatMap(place=>select(place,day))])
    return lineageAt(data,q,day,action)
  }
  async function openings(world:Bundle['world']){
    const first=Object.values(manifest.starts).sort()[0]
    await load([...regions].flatMap(id=>select(id,first,world.cutoff)))
    for(const opening of Object.values(world.openings)){
      const {seats,jurisdictions}=regionalHistoryAt(data,opening.asOf)
      if(JSON.stringify(seats)!==JSON.stringify(opening.seats)||JSON.stringify(jurisdictions)!==JSON.stringify(opening.jurisdictions))
        throw Error('起點職務或隸屬與核定資料不符，請重新載入。')
    }
  }
  async function complete():Promise<Pack>{
    await load([...index.values()])
    return {format:1,version:manifest.data,...structuredClone(data)}
  }
  return {at,regionAt,lineage,openings,complete}
}

export async function openArchive(base:string,version:string,expected:string){
  const {at,regionAt,lineage,complete}=reader(base,await readManifest(base,version,expected))
  return {at,regionAt,lineage,complete}
}

export async function readPartitionedWorld(base:string,version:string,expected:string):Promise<Bundle>{
  const manifest=await readManifest(base,version,expected)
  const world=await readTimeline(base,manifest)
  // 只有舊清單可直接讀整包。新版缺分包時不能默用舊檔或未驗證的空資料。
  if(manifest.partitions===undefined&&manifest.counts===undefined){
    const archive=await readPack(base,version)
    if(await sha256(JSON.stringify(archive))!==manifest.files.data.sha256)throw Error('史料版本不相容')
    return checkedBundle(archive,world,manifest)
  }
  const chunks=reader(base,manifest)
  await chunks.openings(world)
  const archive=await chunks.complete()
  return checkedBundle(archive,world,manifest)
}

export async function readPack(base:string,version:string) {
  const raw=await archiveText(base,'data.json',version)
  let dataFile:Pack
  try{dataFile=JSON.parse(raw)}catch{throw Error('資料包不完整，請重新載入。')}
  const {format,version:actual,...data}=dataFile
  if (format!==1 || version!==actual) throw Error('資料版本已變更，請重新整理')
  const hash=await sha256(JSON.stringify(data))
  if (!hash.startsWith(actual)) throw Error('資料校驗失敗，請重新載入')
  return {format,version,...data} as Pack
}
