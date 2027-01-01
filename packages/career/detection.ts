import type {Cause,Issue,Origin} from './cases.ts'
import type {Deal} from './deals.ts'
import {accountOwner,officer,tenure,type Fact} from './events.ts'
import {rates} from './family.ts'
import {regionId,regions} from './officials/regions.ts'
import type {Society} from './society.ts'
import {roll,year} from './time.ts'

// 計次單位是實際核查機會及收到的材料。必辦另列，不混入抽查的分母。
type Lead={origin:Origin;rank:number;round:number;due:number;inspected?:number;checked?:number;found?:number}
export type WatchWorld={
  stats:{opportunities:number;found:number;considered:number;pursued:number;mandatory:number}
  pool:Record<string,Lead>;byPlace:Record<number,string[]>;due:Record<number,string[]>
  receipts:Record<string,true>;required:Origin[];answers:Record<string,boolean>
}
export function newWatch():WatchWorld{
  return {stats:{opportunities:0,found:0,considered:0,pursued:0,mandatory:0},
    pool:{},byPlace:{},due:{},receipts:{},required:[],answers:{}}
}
type Rule={cause:Cause;issue:Issue;rank:number;mandatory?:boolean}
const fixed=new Map<string,Cause>([
  ['正式反映','舉報'],['指定移送','指定移送'],['關聯案件','關聯案件'],['審計移送','審計'],
  ['巡視移交','巡視'],['巡察移交','巡視'],['派駐移交','主動監督'],
  ['自報','自報'],['工程事故','事故'],['干預案件','關聯案件']
])
const routine=new Map<string,Rule>([
  ['主動索求',{cause:'例行監督',issue:'利益交換',rank:1}],
  ['達成約定',{cause:'例行監督',issue:'利益交換',rank:2}],
  ['第三方代付',{cause:'審計',issue:'違規收受',rank:3}],
  ['利益款項',{cause:'審計',issue:'違規收受',rank:3}],
  ['收受財物',{cause:'審計',issue:'違規收受',rank:3}],
  ['政治引薦',{cause:'例行監督',issue:'利益交換',rank:3}],
  ['關說',{cause:'例行監督',issue:'利益交換',rank:4}],
  ['簽辦',{cause:'關聯案件',issue:'失職',rank:3}],
  ['職權干預',{cause:'例行監督',issue:'利益交換',rank:4}],
  ['私下施壓',{cause:'例行監督',issue:'干預案件',rank:4}],
  ['隱患未報',{cause:'例行監督',issue:'失職',rank:3}],
  ['利益衝突',{cause:'例行監督',issue:'利益衝突',rank:1}],
  ['違規經商',{cause:'審計',issue:'違規經商',rank:2}],
  ['來源核對',{cause:'審計',issue:'來源核對',rank:1}]
])

// 原件有明確的交易編號時直接定位。既有舉報可藉所附原件連回交易，不以舉報者身分猜測被舉報人。
const indexes=new WeakMap<Deal[],Map<string,Deal>>()
function transactions(s:Society){
  const rows=s.deals.rows
  let map=indexes.get(rows)
  if(!map){map=new Map();indexes.set(rows,map)}
  for(let i=map.size;i<rows.length;i++){
    const d=rows[i]
    map.set(d.id,d)
  }
  return map
}
function transaction(s:Society,f:Fact){
  const map=transactions(s)
  if(f.deal)return map.get(f.deal)
  const row=map.get(f.id.split('/')[0])
  if(row?.links.includes(f.id))return row
  // 早期集團揭發可能只把非標準格式的反映編號附在交易上。只有這類無主體、無附件的舊件才反查。
  if(f.kind==='正式反映'&&f.subject===undefined&&!f.links?.length)
    return s.deals.rows.findLast(d=>d.reported===f.id||d.links.includes(f.id))
}
function rule(f:Fact,d?:Deal):Rule|undefined{
  const cause=fixed.get(f.kind)
  if(cause){
    const issue=f.kind==='干預案件'?'干預案件':f.kind==='工程事故'?'失職':
      d?'利益交換':f.work!==undefined?'失職':'來源核對'
    return {cause,issue,rank:5,mandatory:true}
  }
  if(f.kind==='申報迴避'&&d?.paid&&d.form!=='承諾')
    return {cause:'自報',issue:'利益衝突',rank:5,mandatory:true}
  if(f.kind==='工程未達標'||f.kind==='任後回查'){
    if(!f.conduct?.omitted&&!f.conduct?.grave&&!f.conduct?.loss)return
    return {cause:'審計',issue:'失職',rank:f.kind==='任後回查'?4:2}
  }
  // 只抽查有交易憑據的大額來源。存款總量、親屬經商或驗收失敗本身都不推出責任。
  if(f.kind==='親屬贈與'||f.kind==='銀行借款'){
    if(!f.payment||f.payment.cents<rates(f.at)[0]*(f.kind==='親屬贈與'?2:3))return
    return {cause:'審計',issue:'來源核對',rank:1}
  }
  return routine.get(f.kind)
}
const payee=(f:Fact)=>accountOwner(f.payment?.benefit)??accountOwner(f.payment?.to)
type Reference={fact:Fact;deal?:Deal}
type Source={item:Origin;rank:number;linked:string[]}
function sources(s:Society,f:Fact):Source[]{
  if(f.at>s.w.t||!fixed.has(f.kind)&&!routine.has(f.kind)&&
    !['申報迴避','工程未達標','任後回查','親屬贈與','銀行借款'].includes(f.kind))return []
  const pressure=f.kind==='干預案件'||f.kind==='私下施壓'
  const project=['工程事故','工程未達標','任後回查','隱患未報'].includes(f.kind)
  const d=pressure||project?undefined:transaction(s,f),r=rule(f,d)
  if(!r)return []
  // 簽辦須有另一人的關說作為上游。親自經手、婉拒及一般公文不能另外產生一件關聯案。
  if(f.kind==='簽辦'){
    if(!d||f.subject===undefined||d.actor===f.subject||f.office?.holder!==officer(f.subject)||
      !f.actors.includes(f.office.holder)||!f.links?.some(id=>{
        const request=s.book.facts[id]
        return request?.kind==='關說'&&request.subject===d.actor&&request.deal===d.id&&request.at<=f.at
      }))return []
  }
  // 機關的移交原件可能由反映人或承辦人簽署，只有本人的自報和行為原件可由署名定位。
  const author=!r.mandatory||pressure||f.kind==='自報'||f.kind==='申報迴避'?accountOwner(f.office?.holder):undefined
  const target=f.subject??d?.actor??payee(f)??author
  const groups=new Map<string,{subject:number;refs:Reference[]}>()
  // 未指名的反映可附多人的原件。指名的移送只採用對應主體的附件，不能把他人交易、發生地帶進來。
  if(!pressure&&!project&&r.mandatory)for(const id of f.links??[]){
    const fact=s.book.facts[id]
    if(!fact||fact.at>f.at||f.work!==undefined&&fact.work!==undefined&&f.work!==fact.work)continue
    const deal=transaction(s,fact)
    if(d&&d!==deal)continue
    const subject=fact.subject??deal?.actor??payee(fact)??(!fixed.has(fact.kind)?accountOwner(fact.office?.holder):undefined)
    if(subject===undefined||target!==undefined&&target!==subject)continue
    if(target===undefined&&!rule(fact,deal)&&!fact.issue&&!fact.payment&&fact.kind!=='請託')continue
    const key=subject+(deal?'|交易|'+deal.id:fact.work!==undefined?'|工程|'+fact.work:'|附件')
    if(!groups.has(key))groups.set(key,{subject,refs:[]})
    groups.get(key)!.refs.push({fact,deal})
  }
  if(!groups.size&&target!==undefined)groups.set('',{subject:target,refs:[]})
  const result:Source[]=[]
  for(const {subject,refs} of groups.values()){
    if(!s.w.people[subject])continue
    const linked=refs[0]?.fact,deal=d??refs[0]?.deal
    const work=pressure?undefined:f.work??deal?.target.work??linked?.work
    const placeKey=f.place??linked?.place??linked?.office?.region??f.office?.region
    const fallback=deal?.target.place??(work===undefined?undefined:s.works[work]?.place)
    const position=placeKey??(fallback===undefined?tenure(s.w,s.w.people[subject],linked?.at??f.at)?.region:undefined)
    const place=position?regionId(position):fallback
    if(place===undefined||!regions[place])continue
    const issue=f.issue??(linked?.kind==='簽辦'&&deal?.actor!==subject?'失職':
      deal?rule(f,deal)!.issue:linked?.issue??(linked&&rule(linked)?.issue)??r.issue)
    const item:Origin={subject,place,at:s.w.t,cause:r.cause,issue,
      fact:f.id,mandatory:!!r.mandatory,...(deal?{deal:deal.id}:{}),...(work!==undefined?{work}:{})}
    result.push({item,rank:r.rank,linked:refs.filter(x=>!x.deal&&x.fact.work===undefined).map(x=>x.fact.id)})
    // 事故只憑已指明的放行原件追查同標段的往來。收件時分列案由，兩條線均須自行調取證物。
    if(f.kind==='工程事故'&&f.conduct?.chain&&work!==undefined){
      const sign=s.book.facts[f.conduct.chain.decision],business=sign&&transaction(s,sign)
      if(sign?.kind==='簽辦'&&sign.subject===subject&&sign.work===work&&sign.deal===business?.id&&
        business&&business.actor===subject&&business.target.work===work&&business.disposition===sign.id)
        result.push({item:{...item,cause:'關聯案件',issue:'利益交換',deal:business.id},rank:r.rank,linked:[]})
    }
  }
  return result
}

// 上游同一筆往來或同一工程，同一人只留一個待查入口。不同具名反映仍各自收件。
const sourceKey=(subject:number,id:string)=>subject+'|材料|'+id
const group=(o:Origin)=>o.deal?o.subject+'|交易|'+o.deal:o.work!==undefined?o.subject+'|工程|'+o.work:sourceKey(o.subject,o.fact)
const answerKey=(o:Origin)=>group(o)+'|'+o.fact
function schedule(w:WatchWorld,id:string,due:number){
  w.pool[id].due=due
  ;(w.due[due]??=[]).push(id)
}
function ingest(s:Society){
  const w=s.cases.watch
  for(const id of s.book.signals){
    const f=s.book.facts[id]
    if(!f||w.receipts['原件|'+id])continue
    const rows=sources(s,f)
    if(!rows.length)continue
    w.receipts['原件|'+id]=true
    for(const row of rows)register(s,f,row)
  }
}
function register(s:Society,f:Fact,{item,rank,linked}:Source){
  const w=s.cases.watch,t=s.w.t,key=group(item)
  if(item.mandatory){
    w.required.push(item)
    w.receipts[key]=true
    delete w.pool[key]
    // 反映人已送達單筆帳據時，不再把這張同人的收據當另一次抽查。
    for(const id of linked){
      const prior=sourceKey(item.subject,id)
      w.receipts[prior]=true
      delete w.pool[prior]
    }
    return
  }
  const prior=w.pool[key]
  // 任後回查是後來新增的現場材料。即使當年事故曾收件，仍得依新線索決定是否重查。
  const later=f.kind==='任後回查'&&(!prior||prior.origin.at<f.at)&&f.links?.some(id=>{
    const old=s.book.facts[id]
    return old?.subject===item.subject&&old.work===item.work&&old.at<f.at&&['工程事故','工程未達標'].includes(old.kind)
  })
  if(!later&&(w.receipts[key]||prior&&(prior.rank>=rank||prior.found!==undefined&&w.answers[answerKey(prior.origin)]!==false)))return
  if(!prior||prior.origin.place!==item.place){
    const entries=w.byPlace[item.place]??=[]
    if(!later||!entries.includes(key))entries.push(key)
  }
  if(prior){
    prior.origin=item
    prior.rank=rank
    delete prior.found
    // 新行為可使已停止例行抽查的舊約再受注意，但不給同一輪額外的抽籤次數。
    if(prior.due<0||prior.due>t)schedule(w,key,prior.checked===t?t+1:t)
  }else{
    w.pool[key]={origin:item,rank,round:0,due:t}
    schedule(w,key,t)
  }
}

// 1C.4 試算值，單位為百分點。三檔共用每次機會的抽樣值，角色、人際委託與畫面都不進入抽樣。
export const discoveryRates={
  暢玩:{find:12,follow:35},寬鬆:{find:12,follow:35},標準:{find:24,follow:56},寫實:{find:36,follow:78}
} as const
const ratesFor=(s:Society)=>discoveryRates[s.w.difficulty??'標準']
function exposure(s:Society,o:Origin){
  const f=s.book.facts[o.fact],p=s.w.people[o.subject],era=year(o.at)
  const term=p.terms.findLast(r=>r.from<=f.at&&f.at<(r.to??Infinity))
  const grade=term?s.w.seats[term.seat]?.grade:0
  return (era>=2018?4:era>=1993?2:0)+(grade>=4?2:0)+(f.conduct?.omitted?4:0)+
    (o.issue==='來源核對'?-7:o.issue==='利益衝突'?-3:0)
}
function draw(s:Society,o:Origin,channel:number){
  // 使用穩定的原件編號，調換線索順序不會替其他人重抽。
  let salt=channel
  for(let i=0;i<o.fact.length;i++)salt=Math.imul(salt,31)+o.fact.charCodeAt(i)
  return roll(s.w.seed,o.subject,o.at,salt,100)
}
type Inspection='巡視'|'主動監督'
function check(s:Society,lead:Lead,inspection?:Inspection):Origin|undefined{
  const t=s.w.t,stats=s.cases.watch.stats
  if(lead.found!==undefined||inspection&&lead.inspected===t)return
  if(inspection)lead.inspected=t
  else lead.checked=t
  const o={...lead.origin,at:t,cause:inspection??lead.origin.cause}
  stats.opportunities++
  const chance=ratesFor(s).find+exposure(s,o)+2*(lead.rank-3)+(inspection?18:-4*lead.round)
  if(draw(s,o,inspection?923:922)>=Math.max(1,chance))return
  stats.found++
  lead.found=t
  return o
}
export function discover(s:Society):Origin[]{
  ingest(s)
  const w=s.cases.watch,t=s.w.t,items=w.required
  w.required=[]
  w.stats.mandatory+=items.length
  // 首次未發現後一年、三年回查。之後保留原件供定向巡視及關聯案，不逐期重抽。
  for(const day of Object.keys(w.due)){
    if(+day>t)continue
    const rows=w.due[+day]
    delete w.due[+day]
    for(const key of rows){
      const lead=w.pool[key]
      if(!lead||lead.due!==+day||lead.found!==undefined)continue
      lead.due=-1
      const o=check(s,lead)
      if(o)items.push(o)
      else if(lead.round<2)schedule(w,key,t+(lead.round++===0?24:48))
    }
  }
  return items
}
export function inspectOrigins(s:Society,place:number,cause:Inspection,subject?:number,accept?:(origin:Origin)=>boolean):Origin[]{
  if(!regions[place]||subject!==undefined&&!s.w.people[subject])return []
  ingest(s)
  const w=s.cases.watch,items:Origin[]=[]
  for(const key of w.byPlace[place]??[]){
    const l=w.pool[key]
    if(!l||l.origin.place!==place||subject!==undefined&&subject!==l.origin.subject||accept&&!accept(l.origin))continue
    const o=check(s,l,cause)
    if(o)items.push(o)
  }
  return items
}
export function follow(s:Society,o:Origin){
  if(o.mandatory)return true
  const w=s.cases.watch,key=answerKey(o)
  if(w.answers[key]!==undefined)return w.answers[key]
  if(o.at>s.w.t||!s.w.people[o.subject]||!s.book.facts[o.fact]||s.book.facts[o.fact].at>o.at)return false
  const take=draw(s,o,924)<ratesFor(s).follow+exposure(s,o)
  w.stats.considered++
  if(take)w.stats.pursued++
  return w.answers[key]=take
}
