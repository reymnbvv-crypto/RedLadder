import type {Cause,Issue,Origin} from './cases.ts'
import type {Deal} from './deals.ts'
import {accountOwner,officer,tenure,type Fact} from './events.ts'
import {rates} from './family.ts'
import {regionId,regions} from './officials/regions.ts'
import type {Society} from './society.ts'
import {roll} from './time.ts'
import {isBenefit,oversightRates} from './supervision.ts'

// 計次單位是實際核查機會及收到的材料。必辦另列，不混入抽查的分母。
type Lead={origin:Origin;rank:number;places?:Record<number,Origin>;start?:number;inspected?:number;found?:number}
type Window={subject:number;start:number;keys:string[];chance:number}

export type WatchWorld={
  stats:{opportunities:number;found:number;considered:number;pursued:number;mandatory:number}
  pool:Record<string,Lead>;byPlace:Record<number,string[]>;due:Record<number,string[]>
  recent:Record<number,string[]>;fresh:string[];latest:Record<number,number>;windows:Record<string,Window>
  receipts:Record<string,number>;required:Origin[];answers:Record<string,boolean>
}
export function newWatch():WatchWorld{
  return {stats:{opportunities:0,found:0,considered:0,pursued:0,mandatory:0},
    pool:{},byPlace:{},due:{},recent:{},fresh:[],latest:{},windows:{},receipts:{},required:[],answers:{}}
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
  ['挪取公款',{cause:'審計',issue:'違規收受',rank:3}],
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
// 正式收件及親辦直接移送共用，不能等同一材料日後又作普通抽查。
export function requiredReceipt(w:WatchWorld,item:Origin){
  const key=group(item)
  w.receipts[key]=Math.max(item.at,w.receipts[key]??-Infinity)
  if(w.pool[key]?.origin.at<=item.at)delete w.pool[key]
}
function ingest(s:Society){
  const w=s.cases.watch
  for(const id of s.book.signals){
    const f=s.book.facts[id]
    if(!f||w.receipts['原件|'+id]!==undefined)continue
    const rows=sources(s,f)
    if(!rows.length)continue
    w.receipts['原件|'+id]=f.at
    for(const row of rows)register(s,f,row)
  }
}
function register(s:Society,f:Fact,{item,rank,linked}:Source){
  const w=s.cases.watch,key=group(item)
  if(item.mandatory){
    w.required.push(item)
    requiredReceipt(w,item)
    // 反映人已送達單筆帳據時，不再把這張同人的收據當另一次抽查。
    for(const id of linked){
      const prior=sourceKey(item.subject,id)
      w.receipts[prior]=item.at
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
  // 即使先有較高順位的關說，事成後付款也須計入。約定、退還和合法入帳不算實收。
  const paid=isBenefit(f)
  if(paid)(w.recent[item.subject]??=[]).push(f.id)
  // 舊卷曾收到約定，不代表離任後的新給付也已查得。
  const supplied=w.receipts[key],newPayment=paid&&f.at>Math.max(supplied??-Infinity,prior?.found??-Infinity)
  if(!later&&!newPayment&&(supplied!==undefined||prior&&(!paid&&prior.rank>=rank||
    prior.found!==undefined&&w.answers[answerKey(prior.origin)]!==false)))return
  if(!prior||prior.origin.place!==item.place){
    const entries=w.byPlace[item.place]??=[]
    if(!entries.includes(key))entries.push(key)
  }
  if(!prior||later||rank>prior.rank||paid&&(prior.rank<=rank||prior.found!==undefined)){
    w.pool[key]={origin:item,rank,...(prior?.places?{places:prior.places}:{})}
  }
  if(prior&&prior.origin.place!==item.place){
    // 同約異地的收據和簽辦，各自只能在有權核對的地方查閱。
    const places=w.pool[key].places??={}
    places[prior.origin.place]=prior.origin
    places[item.place]=item
  }
  w.fresh.push(key)
}

function benefits(s:Society,subject:number){
  const w=s.cases.watch,t=s.w.t
  const ids=w.recent[subject]
  if(!ids)return []
  w.recent[subject]=ids.filter(id=>s.book.facts[id].at>t-72)
  return w.recent[subject].map(id=>{
    const f=s.book.facts[id]
    const deal=f.deal??transaction(s,f)?.id
    return !f.deal&&deal?{...f,deal}:f
  })
}

// 以本人第一份可抽查材料起算十二個月。只保留這一輪的最高風險及原件索引。
// 先處理同批必辦材料，避免剛收件的具名反映消耗該人的一般監督。
function addWindows(s:Society){
  const w=s.cases.watch,t=s.w.t,dirty=new Set<string>()
  for(const key of w.fresh){
    const l=w.pool[key]
    if(!l||l.found!==undefined)continue
    const subject=l.origin.subject
    let start=w.latest[subject]
    if(start===undefined||t>=start+24){
      start=w.latest[subject]=t
      w.windows[subject+'/'+start]={subject,start,keys:[],chance:-1}
    }
    const id=subject+'/'+start,row=w.windows[id]
    if(!row)continue // 本輪已發現，不再以其他交易補抽
    if(!row.keys.includes(key))row.keys.push(key)
    l.start=start
    dirty.add(id)
  }
  w.fresh=[]
  return dirty
}
// 同一隨機值逐步開放 70%、90%、100% 的額度。後續有新實收時只上調門檻。
function ordinary(s:Society,id:string,portion:7|9|10){
  const w=s.cases.watch,t=s.w.t,row=w.windows[id]
  if(!row)return
  const {subject,start}=row
  const leads=row.keys.map(k=>w.pool[k]).filter(l=>l?.start===start&&l.found===undefined)
  if(!leads.length){delete w.windows[id];return}
  const first=row.chance<0
  if(portion===7){
    const paid=benefits(s,subject)
    for(const l of leads){
      const f=s.book.facts[l.origin.fact]
      row.chance=Math.max(row.chance,oversightRates(s,subject,t,paid,f.at).find)
    }
    if(first){
      ;(w.due[start+24]??=[]).push(id)
      ;(w.due[start+72]??=[]).push(id)
    }
  }
  if(first||portion!==7)w.stats.opportunities++
  if(portion===10)delete w.windows[id]
  if(roll(s.w.seed,subject,start,922,100000)>=Math.round(row.chance*portion*100))return
  // 選一件具體線索。收受史、未被選到的交易及原始風險值不隨案送達。
  const weight=(l:Lead)=>{
    const f=s.book.facts[l.origin.fact]
    return isBenefit(f)?f.payment.cents/rates(f.at)[0]:0
  }
  const lead=leads.sort((a,b)=>weight(b)-weight(a)||b.rank-a.rank||
    (a.origin.fact<b.origin.fact?-1:1))[0]
  lead.found=t
  w.stats.found++
  delete w.windows[id]
  return {...lead.origin,at:t}
}
export function discover(s:Society):Origin[]{
  ingest(s)
  const w=s.cases.watch,t=s.w.t,items=w.required
  w.required=[]
  w.stats.mandatory+=items.length
  for(const id of addWindows(s)){
    const o=ordinary(s,id,7)
    if(o)items.push(o)
  }
  for(const day of Object.keys(w.due)){
    if(+day>t)continue
    for(const id of w.due[+day]){
      const row=w.windows[id]
      if(!row)continue
      const o=ordinary(s,id,+day===row.start+24?9:10)
      if(o)items.push(o)
    }
    delete w.due[+day]
  }
  return items
}
function draw(s:Society,o:Origin,channel:number){
  let salt=channel
  for(let i=0;i<o.fact.length;i++)salt=Math.imul(salt,31)+o.fact.charCodeAt(i)
  return roll(s.w.seed,o.subject,o.at,salt,10000)/100
}
type Inspection='巡視'|'主動監督'
export function inspectOrigins(s:Society,place:number,cause:Inspection,subject?:number,accept?:(origin:Origin)=>boolean):Origin[]{
  if(!regions[place]||subject!==undefined&&!s.w.people[subject])return []
  ingest(s)
  const w=s.cases.watch,items:Origin[]=[],t=s.w.t
  for(const key of w.byPlace[place]??[]){
    const l=w.pool[key]
    const local=l?.origin.place===place?l.origin:l?.places?.[place]
    if(!l||!local||l.found!==undefined||l.inspected===t||
      subject!==undefined&&subject!==local.subject||accept&&!accept(local))continue
    l.inspected=t
    const o={...local,at:t,cause},f=s.book.facts[o.fact]
    // 另有管轄和明確核查範圍，沿用定向核查加成，不挪用其他地區的收受史。
    const chance=oversightRates(s,o.subject,t,[f],f.at).find+18
    w.stats.opportunities++
    if(draw(s,o,923)>=chance)continue
    l.found=t
    w.stats.found++
    items.push(o)
  }
  return items
}
export function follow(s:Society,o:Origin,scope:readonly Origin[]=[o]){
  if(o.mandatory)return true
  const w=s.cases.watch,key=answerKey(o)
  if(w.answers[key]!==undefined)return w.answers[key]
  const f=s.book.facts[o.fact]
  if(o.at>s.w.t||!s.w.people[o.subject]||!f||f.at>o.at)return false
  // 只按所收線索，不讀同約未發現的附件、收受史、他人的原件或後來才送到的材料。
  // 三年後才發現的本件金額仍可見，只有其他案件的次數受三年限制。
  const known=scope.flatMap(q=>{
    const r=s.book.facts[q.fact]
    if(q.subject!==o.subject||q.at>o.at||!r||r.at>o.at||r.id!==o.fact&&r.at<=o.at-72||!isBenefit(r))return []
    return [!r.deal&&q.deal?{...r,deal:q.deal}:r]
  })
  const take=draw(s,o,924)<oversightRates(s,o.subject,o.at,known,f.at).follow
  w.stats.considered++
  if(take)w.stats.pursued++
  return w.answers[key]=take
}
