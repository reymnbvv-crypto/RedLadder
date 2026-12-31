// 事件文稿只描述玩家已收到的決定。匯入工具與遊戲共用校驗，沒有任意運算式、物件路徑或新增行動的入口。
import {z} from 'zod'
import {civilDay,firstDay,periodOf} from './time.ts'
import {eventTypes} from './eventTypes.ts'
import {civicLabels} from './api.ts'
import {regions} from './officials/regions.ts'
import portfolios from '../../data/scenarios/portfolios.json' with {type:'json'}
import offices from '../../data/scenarios/officials.json' with {type:'json'}
import laws from '../../data/scenarios/regimes.json' with {type:'json'}
import history from '../../data/approved/events.json' with {type:'json'}

const places=new Set(regions.map(r=>r.key))
const sectors=new Set(['黨務','行政','紀檢','監察','離任',...offices.fields,...offices.smallFields,...offices.partyOffices])
export const chapters:Record<string,{from:string;before?:string}>=laws.chapters
// 來源若只知年或月，在完整期間過後才可引用，不預告未來事件。
export const references=new Map(history.events.map(({id,when})=>{
  const [y,m]=when.split('-').map(Number)
  const last=when.length===10?when:new Date(Date.UTC(y,m||12,0)).toISOString().slice(0,10)
  return [id,last]
}))
const text=z.string().trim().min(1).max(500)
const short=text.max(100)
const copy=z.strictObject({
  title:short.optional(),story:z.string().trim().min(1).optional(),effect:text.optional(),
  forecast:text.optional(),risk:text.optional(),next:text.optional(),
  confirm:text.optional(),result:text.optional()
}).refine(c=>Object.keys(c).length>0,'不可為空')
const grade=z.int().min(0).max(offices.grades.length-1)
const year=z.int().min(1979).max(2200)
const schema=z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9._-]{2,79}$/),type:short,role:short,stage:short,source:z.literal('本局虛構'),
  from:year.optional(),to:year.optional(),region:short.optional(),office:short.optional(),
  minGrade:grade.optional(),maxGrade:grade.optional(),chapter:short.optional(),reference:short.optional(),
  action:short.optional(),topic:short.optional(),tags:z.array(short).max(20).optional(),
  weight:z.int().min(1).max(10000).optional(),cooldown:z.int().min(0).max(1200).optional(),
  title:short.optional(),summary:text,question:short.optional(),background:text.optional(),dialogue:text.optional(),channel:short.optional(),
  options:z.record(z.string().regex(/^[a-z][a-z0-9_]*$/),copy).optional()
})
export const eventColumns=Object.keys(schema.shape)
export type EventRow=z.infer<typeof schema>
export type EventBook={version:1;rows:EventRow[]}
const topics:Record<string,string[]>={
  'deal.contact':['工程驗收','人事推薦','資源分配'],'deal.notice':['工程驗收','人事推薦','資源分配'],
  'career.offer':['交流','任職'],'policy.work':portfolios.map(d=>d.id)
}
// 以下欄位必須由該角色的來文提供。不能從人物名冊、案件原卷或其他人的帳戶取得。
export const factTokens={
  交接日:'handover',原任地:'origin',來訪人:'visitor',利益條件:'offer',受益人:'beneficiary',
  辦理期限:'deadline',辦理權限:'authority',案由:'subject',職責:'duty'
} as const
const common=['標題','事由','日期','地區','階段','身分']
function fieldsFor(type:string){
  const fields=new Set(common)
  if(type==='career.offer')fields.add('交接日')
  if(type.startsWith('deal.')){
    for(const key of ['利益條件','受益人','企業名稱'])fields.add(key)
    if(type==='deal.contact'||type==='deal.notice')
      for(const key of ['辦理期限','辦理權限','請託標的'])fields.add(key)
  }
  if(type.startsWith('visit.'))fields.add('來訪人')
  if(type.startsWith('duty.'))fields.add('案由').add('職責')
  if(type==='policy.recall')fields.add('原任地')
  return fields
}
// 「點」只配指標，「塊」要有金額語境，保留「一點時間」「一塊下鄉」等自然敘事。
const numeral='[零〇一二兩三四五六七八九十百千萬億]+'
const metric='(?:'+[...Object.values(civicLabels),'財力','財政','預算','債務','民意','精力','實績','組織評價','能力','健康','信任'].join('|')+')'
const amount=new RegExp(numeral+'(?:成(?!不變)|個?時段|個?百分點|元|票|倍|塊(?:錢|現金|補貼|報酬)|點'+metric+')')
const points=new RegExp(metric+'(?:可能|預計|預估|有望)?[將會]?(?:(?:上升|下降|增加|減少|提升|降低|提高|增|減|升|降)了?)?'+numeral+'個?點')
const cash=new RegExp('(?:收取|付|花|支出|補貼|現金)了?'+numeral+'塊|(?!一塊)'+numeral+'塊(?=左右|上下|[，。！？、,.!?]|$)')
function quantified(text:string){
  const s=text.replace(/\s/g,'')
  return /[0-9０-９%％↑↓→↗↘]|[二三四五六七八九十百千萬]分之|減半|翻倍|翻了?一番|(?:增加|降低|提高|[增減多少])了?一半/.test(s)
    ||amount.test(s)||points.test(s)||cash.test(s)
}
export function variables(s:string){
  return [...s.matchAll(/\{([^{}]+)\}/g)].map(m=>m[1])
}
export function readEventBook(raw:unknown,locations?:string[]):EventBook{
  const book=z.strictObject({version:z.literal(1),rows:z.array(z.unknown()).min(1)}).safeParse(raw)
  if(!book.success)throw Error('eventBook 必須是 version 1，rows 至少一筆。')
  const rows:EventRow[]=[],errors:string[]=[],seen=new Map<string,string>()
  for(const [i,value] of book.data.rows.entries()){
    const at=locations?.[i]??'rows 第 '+(i+1)+' 筆'
    const id=(value as {id?:unknown}|null)?.id
    const fail=(key:string,message:string)=>errors.push(at+' ['+ (typeof id==='string'?id:'未命名')+'] '+key+' '+message)
    const result=schema.safeParse(value)
    if(!result.success){
      for(const issue of result.error.issues)fail(issue.path.join('.')||'row',issue.message)
      continue
    }
    const r=result.data
    if(seen.has(r.id))fail('id','重複，前見 '+seen.get(r.id))
    else seen.set(r.id,at)
    const from=r.from??1979,to=r.to??2200
    if(from>to)fail('from/to','年代顛倒')
    if((r.minGrade??0)>(r.maxGrade??offices.grades.length-1))fail('minGrade/maxGrade','職級顛倒')
    if(r.region&&!places.has(r.region))fail('region','查無此區劃')
    if(r.office&&!sectors.has(r.office))fail('office','查無此機關類別')
    if(r.reference){
      const when=references.get(r.reference)
      if(!when||from<Number(when.slice(0,4))||when>to+'-12-16')fail('reference','查無核定事件或適用年代早於該史料')
    }
    if(r.chapter){
      const rule=Object.hasOwn(chapters,r.chapter)&&chapters[r.chapter]
      if(!rule||r.chapter==='pilot16')fail('chapter','查無制度或試點不適用')
      else{
        // 史料可引用時，該制度仍須有效。兩者須同時涵蓋至少一個半月的首日。
        const start=Math.max(civilDay(from+'-01-01'),civilDay(rule.from),civilDay(references.get(r.reference??'')??rule.from))
        const t=periodOf(start),available=firstDay(firstDay(t)<start?t+1:t)
        if(available>civilDay(to+'-12-16')||rule.before&&available>=civilDay(rule.before))
          fail('chapter','適用年代、制度與史料沒有共同可用的半月')
      }
    }
    if(!!r.dialogue!==!!r.channel)fail('dialogue/channel','談話與場合須同時填寫')
    if(!Object.hasOwn(eventTypes,r.type)){fail('type','未註冊的事件類型');continue}
    if(Object.hasOwn(eventTypes,r.id)&&r.id!==r.type)fail('id','已保留為其他類型的共用底稿')
    const def=eventTypes[r.type]
    if(r.role!==def.role)fail('role','應為'+def.role)
    if(r.stage!==def.stage)fail('stage','應為'+def.stage)
    if(r.topic&&!topics[r.type]?.includes(r.topic))fail('topic','不適用於該類型')
    if(!Object.keys(def.actions).length)fail('type','事件沒有有效行動')
    if(r.action&&!Object.hasOwn(def.actions,r.action))fail('action','無此行動')
    const fields=fieldsFor(r.type)
    function check(key:string,s?:string,extras:string[]=[]){
      if(!s)return
      if(/[{}]/.test(s.replace(/\{[^{}]+\}/g,'')))fail(key,'變數括號不完整')
      for(const token of variables(s))if(!fields.has(token)&&!extras.includes(token))fail(key,'不能使用 {'+token+'}')
    }
    for(const key of ['title','summary','question','background','dialogue'] as const)check(key,r[key])
    if(r.channel&&/[{}]/.test(r.channel))fail('channel','場合不可引用變數')
    for(const [action,o] of Object.entries(r.options??{})){
      const name='options.'+action
      if(!Object.hasOwn(def.actions,action))fail(name,'無此行動')
      for(const [key,s] of Object.entries(o))check(name+'.'+key,s,['選項','說明',...(key==='result'?['結果']:[])])
      // 成本及量化結果只由規則提供，選文可補充事前可知的質性預期。
      if(o.story&&o.effect)fail(name+'.story','舊欄 effect 與 story 請擇一填寫')
      if(o.forecast&&quantified(o.forecast))fail(name+'.forecast','數值、機率與方向符號由規則提供')
      if(o.forecast&&variables(o.forecast).length)fail(name+'.forecast','預期使用獨立文字，不轉錄帳款或來文')
      if(o.title&&!o.title.includes('{選項}'))fail(name+'.title','須保留 {選項} 的人名、票態及標記')
      if(o.result&&variables(o.result).some(token=>token!=='結果'))fail(name+'.result','回執不可轉錄來文欄位')
      if(o.result&&!o.result.includes('{結果}'))fail(name+'.result','須保留 {結果} 的實際回執')
    }
    rows.push(r)
  }
  if(errors.length)throw Error('eventBook 驗證失敗（'+errors.length+' 項）\n'+errors.join('\n'))
  return {version:1,rows}
}
