// 遊戲先決定有哪些行動和可見欄位。選文層只接收這份來函，不讀人事內檔、私帳或未送達卷宗。
import {z} from 'zod'
import type {Decision} from './api.ts'
import {year} from './time.ts'
import voices from '../../data/scenarios/careerVoices.json' with {type:'json'}

const stages={
  接任:['候選人','接受'],交流:['候選人','接受'],照護:['候選人','延後'],迴避:['候選人','利益處理'],意願有效:['候選人','接受'],
  接洽:['受託人','接受條件','婉拒'],事後知情:['受託人','查明'],離職給付:['受託人','拒收'],
  交回原件:['原經手人','原件'],維護:['現任','檢修'],救援:['現任','救援'],整改:['現任','補救'],說明:['原經手人','說明'],
  推薦:['受託人','推薦'],作證:['受託人','背書']
} as const
type Stage=keyof typeof stages
const tests={
  接受:/^accept$/,延後:/^postpone$/,利益處理:/^interest-/,接受條件:/^contact-.+-yes$/,婉拒:/^contact-.+-no$/,
  查明:/^contact-.+-check$/,拒收:/^contact-.+-decline$/,原件:/^sendcopy-/,檢修:/^maintain-/,救援:/^rescue-/,
  補救:/^field$/,說明:/^correct$/,推薦:/^approach-refer-/,背書:/^approach-back-/
}
const fields={交接日:'handover',原任地:'origin',來訪人:'visitor'}
const date=z.int().min(1979).max(2200)
const row=z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9-]{1,48}$/),stage:z.enum(Object.keys(stages) as Stage[]),
  role:z.enum(['候選人','受託人','原經手人','現任']),channel:z.enum(['談話','徵詢函','私下來話','家中傳話','查詢函','會商']),
  action:z.enum(Object.keys(tests) as (keyof typeof tests)[]),from:date.default(1979),to:date.default(2200),
  region:z.string().regex(/^[a-z][a-z0-9-]+$/).optional(),source:z.literal('本局虛構').default('本局虛構'),
  requires:z.array(z.enum(Object.keys(fields) as (keyof typeof fields)[])).default([]),line:z.string().trim().min(1).max(180)
}).refine(r=>{
  const [role,...actions]=stages[r.stage]
  const tokens=[...r.line.matchAll(/\{([^{}]+)\}/g)].map(m=>m[1])
  return r.from<=r.to&&r.role===role&&actions.some(a=>a===r.action)&&
    !/[{}]/.test(r.line.replace(/\{[^{}]+\}/g,''))&&tokens.every(k=>r.requires.some(key=>key===k))
},'對話的日期、角色、行動或所需欄位不符')
export function readVoices(raw:unknown){
  const data=z.strictObject({version:z.literal(1),rows:z.array(row)}).parse(raw)
  if(new Set(data.rows.map(r=>r.id)).size!==data.rows.length)throw Error('談話編號重複')
  return data
}
const book=readVoices(voices)
function stage(d:Decision,has:(a:keyof typeof tests)=>boolean):Stage|undefined{
  switch(d.kind){
    case '組織徵詢':
      return has('利益處理')?'迴避':has('延後')&&d.facts.some(f=>f.key==='care')?'照護':
        d.facts.some(f=>f.key==='prior')?'意願有效':d.topic==='交流'?'交流':'接任'
    case '利益往來':return has('拒收')?'離職給付':d.notified||has('查明')?'事後知情':'接洽'
    case '舊案回訪':return has('原件')?'交回原件':has('救援')?'救援':'維護'
    case '舊案':return has('補救')?'整改':'說明'
    case '來訪':return has('推薦')?'推薦':'作證'
  }
}
// 同一公開來函的措辭不因第三人的未知事實或查閱次數改變，缺文沿用原本的中性案情。
export function voiced(d:Decision|null,t:number,region:string,data=book):Decision|null{
  if(!d)return null
  const has=(a:keyof typeof tests)=>d.options.some(o=>!o.disabled&&tests[a].test(o.id))
  const scene=stage(d,has)
  if(!scene)return d
  const y=year(t)
  const value=(k:keyof typeof fields)=>d.facts.find(f=>f.key===fields[k])?.value
  const matches=data.rows.filter(r=>r.stage===scene&&r.from<=y&&y<=r.to&&(!r.region||r.region===region)&&
    has(r.action)&&r.requires.every(k=>value(k)))
  const pool=matches.some(r=>r.region)?matches.filter(r=>r.region):matches
  if(!pool.length)return d
  let key=data.version
  for(const char of [t,region,d.kind,d.title,d.options[0]?.id,scene].join('/'))key=(Math.imul(key,31)+char.charCodeAt(0))>>>0
  const {id,channel,line,source}=pool[key%pool.length]
  return {...d,voice:{id,channel,source,line:line.replace(/\{([^{}]+)\}/g,(_,k:keyof typeof fields)=>value(k)!)}}
}
