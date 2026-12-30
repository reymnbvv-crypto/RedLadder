// node tools/career/repetition.ts <帶 --trail 的主樣本分片…>
// 同局同題類，沿用 1C.8 的文字比較口徑，不把旁白修辭當成新玩法。
import assert from 'node:assert/strict'
import {parseAction,pending,start,step} from '../../packages/career/game.ts'
import type {Decision} from '../../packages/career/api.ts'
import {config,key} from './sample/policy.ts'
import {plans} from './sample/plan.ts'
import {baseline,measure} from './sample/metrics.ts'
import {pack,readRuns} from './sample/record.ts'

const runs=readRuns(process.argv.slice(2)),groups=new Map<string,ReturnType<typeof fresh>>()
function fresh(){
  return {years:0,answers:0,stops:0,read:0,loss:0,inspection:0,rights:0,title:0,choices:0,both:0,same:0,revisits:0}
}
function count(k:string){
  if(!groups.has(k))groups.set(k,fresh())
  return groups.get(k)!
}
function keys(d:Decision){
  const opts=d.options.filter(o=>!o.disabled).map(o=>o.title)
  const full=d.options.map(o=>[o.title,o.detail,o.disabled])
  return {title:[d.title],choices:opts,both:[d.title,opts],same:[d.title,d.body,d.facts,full]}
}
const revisits:unknown[]=[]
for(const plan of plans({count:'5'})){
  const id=key(plan),run=runs.get(id)
  assert(run?.trail,id+' 缺少操作分片')
  const g=start(config(plan)),from=g.w.t,prior=baseline(g)
  const by=[count('全部'),count(id),count(plan.route),count(plan.orders)]
  const seen=new Set<string>()
  const last=new Map<string,{at:number;body:string;facts:Decision['facts'];seat?:number}>()
  let stop=false
  for(const {at,action,prompt,file} of run.trail){
    assert.equal(g.w.t,at,id+' 日期')
    if(action.type==='choose'){
      const d=pending(g)
      assert(d&&d.kind===prompt,id+' 題類')
      const batch=[...by,count('題類/'+d.kind)]
      const read=action.id==='ack-result'||action.id==='reviewed-work'
      for(const a of batch){
        a.answers++
        if(stop)a.stops++
        if(read)a.read++
        if(action.id==='ack-result')a.loss++
        if(action.id==='reviewed-work')a.inspection++
        if(/^(right-|inquiry-)/.test(action.id))a.rights++
      }
      const fields=keys(d)
      for(const field of Object.keys(fields) as (keyof typeof fields)[]){
        const tag=JSON.stringify([field,d.kind,fields[field]])
        if(seen.has(tag))for(const a of batch)a[field]++
        seen.add(tag)
      }
      // 標記需要逐筆判讀的近三個月重訪。期別、責任人及卷號分開核對，未假定同標題等於同案。
      const identity=JSON.stringify([d.kind,d.title,file,d.people?.map(p=>p.id),d.options.map(o=>o.id)])
      const previous=last.get(identity)
      const current={at,body:d.body,facts:d.facts,seat:d.kind==='組織徵詢'?g.w.offer?.seat:undefined}
      if(previous&&at-previous.at<=6){
        for(const a of batch)a.revisits++
        revisits.push({id,at,previous:previous.at,kind:d.kind,title:d.title,file,action:action.id,
          before:previous,now:current})
      }
      last.set(identity,current)
    }else assert.equal(prompt,undefined)
    step(g,parseAction(action))
    stop=action.type==='advance'&&!!pending(g)
  }
  for(const a of by)a.years+=(g.w.t-from)/24
  assert.equal(pack(plan,measure(plan,g,from,prior,run.trail)).checksum,run.checksum,id+' 結算')
  console.error('逐項相符 · '+id)
}
for(const [k,v] of groups)if(k.startsWith('題類/'))v.years=count('全部').years
console.log(JSON.stringify({summary:Object.fromEntries(groups),revisits},null,2))
