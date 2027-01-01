import {z} from 'zod'
import settings from '../../data/scenarios/vitality.json' with {type:'json'}
import scenes from '../../data/scenarios/careerScenes.json' with {type:'json'}
import {balance,type Decision} from './api.ts'
import {family,officer,record,unit} from './events.ts'
import {money,moneyFlow,rates} from './family.ts'
import {cashOf,transfer} from './finance.ts'
import {note,type Game} from './life.ts'
import {death} from './mortality.ts'
import type {Person} from './officials/model.ts'
import {hasCentralPost,substantive} from './officials/centralService.ts'
import {me,type Society} from './society.ts'
import {age,firstDay,limit,roll,year,ym} from './time.ts'

export type Condition=keyof typeof settings.conditions
export type Diagnosis={condition:Condition;severity:number;source?:string}
type Treatment='基本診療'|'休養治療'|'住院治療'|'院內會診'
type Illness={
  condition:Condition;severity:number;since:number;source:string;visits:number;strain:number
  treatment?:Treatment;follow?:number;decision?:number
}
export type VitalRecord={
  constitution:number;habits:number;fatigue:number;last:number;next?:number;through?:number
  serial:number;episode?:Illness;chronic?:Condition;exam?:number;rest?:number;actionAt?:number
  disability?:{from:number;review:number;source:string;rehab:number}
  history?:string;previousCap?:number
}
export type Vitality={
  due:Record<number,number[]>;through?:number
  records:{at:number;text:string;source:string}[]
}
export const newVitality=():Vitality=>({due:{},records:[]})
const actions=['養成作息','安排體檢','按期回診','調養復健'] as const
export const vitalitySchema=z.strictObject({type:z.literal('vitality'),mode:z.enum(actions)})
export type VitalityAction=z.infer<typeof vitalitySchema>
type Choice={label:string;description:string;action:VitalityAction}
const denied=()=>Error('請核對本人的診療紀錄、目前狀態與可用餘額。')
function custody(p:Person,t:number){
  const current=(c:NonNullable<Person['custody']>)=>c.from<=t&&t<(c.until??Infinity)
  return p.custody&&current(p.custody)?p.custody.kind:p.additionalCustody?.find(current)?.kind
}
const medical=(t:number)=>settings.care.findLast(([y])=>year(t)>=y)?.[1]??0
const healthy=(p:Person)=>!p.death
export function incapacitated(s:Society,id:number):boolean{
  const p=s.w.people[id]
  return !!p&&healthy(p)&&!!p.vital?.disability&&p.vital.disability.from<=s.w.t
}
function state(g:Game,p:Person):VitalRecord{
  const score=(n:number,k:number)=>roll(g.w.seed,p.id,p.birth,n,k)
  return p.vital??={constitution:42+score(1710,47),habits:42+score(1711,28),fatigue:0,last:g.w.t,serial:0}
}
function queue(g:Game,p:Person,at:number){
  const v=p.vital!,due=g.vitality.due
  if(v.next===at)return
  if(v.next!==undefined&&due[v.next]){
    const ids=due[v.next],i=ids.indexOf(p.id)
    if(i>=0)ids.splice(i,1)
    if(!ids.length)delete due[v.next]
  }
  v.next=at
  ;(due[at]??=[]).push(p.id)
}
// 只有在到期前還有需要追蹤的角色才會進入下輪。診療、失能與服刑個案不因調離近身圈中斷。
function interval(p:Person,t:number){
  if(custody(p,t))return 4
  const years=age(p.birth,t)
  return years>=65?6:years>=40?12:24
}
function enroll(g:Game,id:number){
  const p=g.w.people[id],t=g.w.t
  if(!p||!healthy(p))return
  const v=state(g,p),gap=interval(p,t)
  const initial=v.next===undefined
  if(initial)v.last=t
  v.through=t+24
  if(initial||v.next!>t+gap)queue(g,p,t+1+roll(g.w.seed,id,p.birth,1712,gap))
}
// 前史與自治世界不建玩家健康檔。既有報到或交接時才登記個人，之後才逐批擴及相關人員。
export function initVitality(g:Game):void{
  if(g.w.player===null)return
  g.vitality??=newVitality()
  const p=me(g)
  if(healthy(p)&&p.vital?.next===undefined)enroll(g,p.id)
}
function entry(g:Game,p:Person,kind:string,text:string,links:string[]=[],day=firstDay(g.w.t)){
  const v=p.vital!,t=g.w.t,who=officer(p.id),id='health/'+p.id+'/'+v.serial
  const actors=[who,unit('醫療機構')]
  const refs=[...new Set([...links,...(v.history?[v.history]:[])])]
  record(g,{id,kind,text,at:t,day,subject:p.id,actors,...(refs.length?{links:refs}:{})},actors)
  v.history=id
  v.serial++
  if(p.id===g.w.player){
    g.vitality.records.push({at:t,text,source:id})
    note(g,kind,text)
  }
  return id
}
function price(t:number,ill?:Illness){
  const percent=ill?settings.cost.referralPercent+ill.severity:settings.cost.checkupPercent
  return Math.max(1,Math.round(rates(t)[1]*percent/100))
}
function pay(g:Game,p:Person,cents:number,why:string){
  const v=p.vital!,id='health/'+p.id+'/cost/'+v.serial
  if(!transfer(g,{id,from:family(p.id),to:unit('醫療機構'),benefit:officer(p.id),cents,
    kind:'醫療支出',text:why+'，共同帳支付 '+money(cents)+'。',links:v.history?[v.history]:[]}))throw denied()
  return id
}
function medicalLeave(g:Game,p:Person){
  const v=p.vital!,t=g.w.t
  if(v.disability)return
  const source=entry(g,p,'失能評估','目前無法承擔原有工作，暫停履職並安排三個月後複查。')
  v.disability={from:t,review:t+6,source,rehab:0}
  for(const scope of ['履職','任用'] as const)(p.restrictions??=[]).push({scope,source,from:t})
}
function reviewAbility(g:Game,p:Person){
  const t=g.w.t,v=p.vital!,d=v.disability
  if(!d||t<d.review)return
  const years=age(p.birth,t)
  const chance=55+(v.constitution-60)+medical(t)*4+Math.min(28,d.rehab*9)-Math.max(0,years-60)
  if((v.episode?.severity??0)<40&&roll(g.w.seed,p.id,t,1713,100)<Math.max(15,chance)){
    for(const r of p.restrictions??[])if(r.source===d.source&&r.until===undefined)r.until=t
    delete v.disability
    entry(g,p,'失能複查','複查確認恢復工作能力，解除本次醫療限制。其他任用與履職條件另核。',[d.source])
  }else{
    d.review=t+12
    entry(g,p,'失能複查','尚需照護與復健，半年後再做功能評估。',[d.source])
  }
}
function applyCap(g:Game,p:Person){
  if(p.id!==g.w.player||!healthy(p))return
  const v=p.vital!
  if(v.episode||v.disability){
    v.previousCap??=g.health
    const impairment=Math.max(v.episode?.severity??0,v.disability?65:0)
    g.health=Math.min(g.health,Math.max(65,100-Math.ceil(impairment/3)))
    g.energy=Math.min(g.energy,g.health)
  }else if(v.previousCap!==undefined){
    g.health=Math.max(g.health,v.previousCap-Math.floor(g.exhaustion/4)*2)
    delete v.previousCap
  }
}
function followUp(g:Game,p:Person){
  const t=g.w.t,v=p.vital!,ill=v.episode
  const gap=ill?ill.decision!==undefined||ill.severity>=75?1:ill.severity>=45?2:4:interval(p,t)
  queue(g,p,Math.max(t+1,Math.min(t+gap,v.disability?.review??Infinity)))
}
function treatment(g:Game,p:Person,care:Treatment){
  const v=p.vital!,ill=v.episode!,t=g.w.t
  if(care==='院內會診'&&ill.severity<85&&roll(g.w.seed,p.id,ill.decision??t,1715,100)>=55+6*medical(t)){
    care='基本診療'
    entry(g,p,'醫療回覆','院內評估後維持基本診療，繼續追蹤。')
  }
  const charge=care==='住院治療'?price(t,ill):0
  const receipt=charge?pay(g,p,charge,'自費轉診住院'):undefined
  ill.treatment=care
  delete ill.decision
  if(care==='休養治療'){
    if(p.id===g.w.player)g.energy=Math.min(g.energy,35)
    v.fatigue=Math.max(0,v.fatigue-15)
  }
  const text=care+'。'+(charge?'共同帳支付 '+money(charge)+'。':'本次無額外自費。')
  entry(g,p,'治療安排',text,[ill.source,...(receipt?[receipt]:[])])
  followUp(g,p)
}
function propose(g:Game,p:Person){
  const v=p.vital!,ill=v.episode!,t=g.w.t
  if(ill.severity<60||ill.treatment||ill.decision!==undefined)return
  if(p.id===g.w.player){
    ill.decision=t
    return
  }
  const confined=custody(p,t)
  const paid=!confined&&g.families[p.id]&&cashOf(g,family(p.id))>=price(t,ill)+2*rates(t)[1]
  const prefer=roll(g.w.seed,p.id,t,1714,100)<ill.severity
  treatment(g,p,confined?'院內會診':paid&&prefer?'住院治療':prefer?'休養治療':'基本診療')
}
// 個案入口只收已知診斷及來源。療效、失能、病故仍依後續病程判斷。
export function diagnose(g:Game,id:number,episode:Diagnosis):void{
  const p=g.w.people[id],t=g.w.t,{condition,severity,source}=episode
  const f=source===undefined?undefined:g.book.facts[source]
  if(!p||p.death||p.vital?.episode||!Object.hasOwn(settings.conditions,condition)||
    !Number.isSafeInteger(severity)||severity<1||severity>100||source!==undefined&&
    (!f||(f.day??firstDay(f.at))>firstDay(t)||f.subject!==id&&!f.actors.includes(officer(id))))throw denied()
  g.vitality??=newVitality()
  const v=state(g,p)
  const text=condition+'，'+(severity>=85?'病況危重，須密切觀察。':severity>=60?'病況較重，須商定治療方式。':'已安排基本診療與追蹤。')
  const report=entry(g,p,'健康診斷',text,source?[source]:[])
  v.episode={condition,severity,since:t,source:report,visits:0,strain:0}
  v.last=t
  if(severity>=85)medicalLeave(g,p)
  propose(g,p)
  applyCap(g,p)
  followUp(g,p)
}
function key(ill:Illness){return 'health-'+ill.source.slice(7).replaceAll('/','-')+'-'+ill.decision+'-'}
export function vitalityDecision(g:Game):Decision|null{
  if(g.w.player===null||g.ended)return null
  const p=me(g),ill=p.vital?.episode,t=g.w.t
  if(p.death||!ill||ill.decision===undefined)return null
  const prefix=key(ill),cost=price(t,ill),confined=custody(p,t)
  const options:Decision['options']=[{id:prefix+'basic',title:'接受基本診療',detail:'依現有醫療條件安排治療，不另支出。'}]
  if(confined){
    options.push({id:prefix+'consult',title:'申請院內會診',detail:'由院內醫療人員進一步評估。刑期與羈押仍依司法程序處理。',forecast:'如獲會診，有助病情恢復',
      risk:ill.severity<85?'評估後可能維持基本診療。':undefined})
  }else{
    options.push({id:prefix+'rest',title:'集中休養配合治療',detail:'暫將精力留給休養，減少過勞負擔。',
      cost:g.energy>35?balance('精力',g.energy,35):undefined,forecast:'有助病情恢復'})
    const available=cashOf(g,family(p.id))
    options.push({id:prefix+'hospital',title:'自費轉診住院',detail:'轉往醫院住院，接受進一步治療。',cost:moneyFlow('共同帳',available,-cost),forecast:'較有助病情恢復',
      ...(available<cost?{disabled:'共同帳存款不足。'}:{})})
  }
  return {kind:'健康',title:ill.condition+'的治療安排',body:'醫療人員建議儘快決定後續治療。治療可能改善病況，仍有失能或惡化的風險。',
    facts:[{key:'assessment',label:'評估時間',value:ym(ill.decision)},{key:'condition',label:'病況',value:ill.severity>=85?'危重':'較重'},
      {key:'situation',label:'所在情況',value:confined??(p.seat!==null||hasCentralPost(g.w,p)?'任職期間':'離任後')}],options}
}
export function answerVitality(g:Game,id:string):void{
  const q=vitalityDecision(g),choice=q?.options.find(o=>o.id===id)
  if(!choice||choice.disabled)throw denied()
  const p=me(g),ill=p.vital!.episode!
  const tag=id.slice(key(ill).length)
  treatment(g,p,tag==='hospital'?'住院治療':tag==='rest'?'休養治療':tag==='consult'?'院內會診':'基本診療')
}
// 自然死亡與病程終點只提出一份醫療依據。生死、刑期終止和後續交接由共用死亡登記處理。
function conclude(g:Game,p:Person,ill?:Illness){
  if(!healthy(p))return
  const t=g.w.t,day=firstDay(t+1)-1,confined=custody(p,t),injury=ill?.condition==='意外受傷'
  const cause=confined?(confined==='死緩'?'死緩期間':confined)+(injury?'意外死亡':'病故'):
    injury?'意外死亡':!ill?'自然死亡':age(p.birth,t)<65?'因病早逝':'因病去世'
  const report=entry(g,p,'臨終診斷',ill?ill.condition+'持續惡化，未能救回。':'高齡衰弱，生命徵象停止。',ill?[ill.source]:[],day)
  death(g,p.id,cause,report,day)
}
function progress(g:Game,p:Person,ill:Illness){
  const v=p.vital!,t=g.w.t,years=age(p.birth,t)
  if(ill.decision!==undefined)return
  const old=ill.severity,profile=settings.conditions[ill.condition]
  const follow=ill.follow!==undefined&&ill.follow>=ill.since
  const assisted=ill.treatment==='住院治療'?8:ill.treatment==='院內會診'?5:ill.treatment==='休養治療'?4:0
  const care=medical(t)+assisted+(follow?4:0)
  const base=8+care+Math.floor((v.constitution-55)/10)+Math.trunc((v.habits-50)/16)
  const burden=profile.burden+Math.floor(Math.max(0,years-55)/10)+Math.floor(v.fatigue/25)+(old>=80?6:old>=60?3:0)
  const improvement=base-burden+roll(g.w.seed,p.id,t,1716,11)-5
  ill.visits++
  ill.severity=limit(old-improvement)
  delete ill.follow
  if(ill.severity<=8){
    const residual=ill.condition==='慢性病'||roll(g.w.seed,p.id,ill.since,1717,100)<profile.residual
    if(residual&&ill.condition!=='意外受傷'&&ill.condition!=='呼吸道感染')v.chronic=ill.condition
    delete v.episode
    entry(g,p,'康復',ill.condition+'已緩解。'+(v.chronic?'仍須留意'+v.chronic+'並按期追蹤。':'')+
      (v.disability?'工作能力另待複查。':''),[ill.source])
    return
  }
  if(ill.severity>=85||ill.severity>=65&&ill.visits>=3)medicalLeave(g,p)
  if(ill.severity>=60&&!ill.treatment){
    propose(g,p)
    return
  }
  if(old>=60&&ill.severity<60)entry(g,p,'診療追蹤','病況趨穩，繼續治療並觀察恢復情形。')
  if(old<85&&ill.severity>=85)entry(g,p,'診療追蹤','病情轉為危重，已安排密切觀察。')
  if(ill.severity<60){ill.strain=Math.max(0,ill.strain-12);return}
  // 累積重症負擔與當期危險分開，康復中可減少負擔。早逝選項只影響非司法致死風險。
  const multiplier=years<65?settings.early[g.start.mortality??'標準']:100
  const burdenChange=ill.severity-77+Math.floor(Math.max(0,years-65)/6)-care-Math.max(0,improvement)
  ill.strain=limit(ill.strain+(burdenChange>0?Math.round(burdenChange*multiplier/100):burdenChange))
  const danger=Math.max(1,(ill.severity-60)**2+ill.strain*8+Math.max(0,years-50)*4-care*25)
  if(ill.strain>=100||roll(g.w.seed,p.id,t,1718,1_000_000)<danger*multiplier)conclude(g,p,ill)
}
function risks(g:Game,p:Person,elapsed:number){
  const t=g.w.t,years=age(p.birth,t),v=p.vital!
  const [,sick,accident,natural]=settings.annual.findLast(([a])=>years>=a)??settings.annual[0]
  const screening=v.exam!==undefined&&t-v.exam<24
  const profile=Math.max(45,105+Math.floor((60-v.constitution)/2)+Math.floor((55-v.habits)/2)+
    v.fatigue+(v.chronic?35:0)+(v.disability?22:0)+(custody(p,t)?12:0)-medical(t)*4)
  const hit=(rate:number,weight:number,channel:number)=>
    roll(g.w.seed,p.id,t,channel,24_000_000)<rate*weight*elapsed
  if(hit(natural,profile,1719)){conclude(g,p);return}
  const injury=hit(accident,100+Math.floor(v.fatigue/2),1720)
  if(!injury&&!hit(sick,profile,1721))return
  const kind=roll(g.w.seed,p.id,t,1722,100)
  const condition:Condition=injury?'意外受傷':v.chronic&&kind<36?v.chronic:
    kind<(years<45?58:24)?'呼吸道感染':kind<68?'慢性病':kind<86?'心血管疾病':'腦血管疾病'
  const sudden=roll(g.w.seed,p.id,t,1723,100)<(injury?17:4)
  const severity=limit(16+roll(g.w.seed,p.id,t,1724,44)+Math.floor(Math.max(0,years-40)/2)+
    Math.floor(v.fatigue/5)+(sudden?30:0)-medical(t)-(screening&&!injury?10:0))
  diagnose(g,p.id,{condition,severity:Math.max(1,severity)})
}
function attend(g:Game,id:number){
  const p=g.w.people[id],v=p?.vital,t=g.w.t
  if(!v||v.next===undefined||v.next>t)return
  delete v.next
  if(!healthy(p)||id!==g.w.player&&!custody(p,t)&&!v.episode&&!v.disability&&(v.through??-1)<t)return
  if(id!==g.w.player){
    const strain=v.disability||v.episode?.treatment==='休養治療'||v.episode?.treatment==='住院治療'?-3:
      (g.families[id]?.pressure??0)+(custody(p,t)?2:0)
    v.fatigue=Math.min(35,Math.max(0,v.fatigue+strain-1))
    if(v.disability&&v.disability.review<=t)v.disability.rehab+=Number(v.habits>=50)
  }
  const elapsed=Math.min(interval(p,t),Math.max(0,t-v.last))
  v.last=t
  if(v.episode)progress(g,p,v.episode)
  else if(elapsed)risks(g,p,elapsed)
  if(!healthy(p))return
  reviewAbility(g,p)
  applyCap(g,p)
  followUp(g,p)
}
// 每半月只更新本人負荷和到期紀錄，普通人物按季納入。排程與亂數均可隨存檔重播。
export function vitalityTick(g:Game,rest=false):void{
  if(g.w.player===null||g.ended)return
  initVitality(g)
  const p=me(g),world=g.vitality,t=g.w.t
  if(t<=g.joined||world.through!==undefined&&world.through>=t)return
  if(g.start.audition==='雙職家庭'&&t<=scenes.reunion.t&&healthy(p)&&!p.vital!.episode){
    p.vital!.last=t
    queue(g,p,scenes.reunion.t+1)
    world.through=t
    return
  }
  if(healthy(p)){
    // 只認本期履行過的休養時段。方針可能已被自訂日程、接洽或照護覆蓋。
    const v=p.vital!
    const recovering=!!v.disability||v.episode?.treatment==='休養治療'||v.episode?.treatment==='住院治療'
    const over=!recovering&&(g.energy<30||(p.seat!==null||hasCentralPost(g.w,p))&&!custody(p,t)&&g.exhaustion>0)
    v.fatigue=Math.max(0,Math.min(50,v.fatigue+(over?3:-1)-(rest||recovering?3:0)))
    if(t%6===0)v.habits=limit(v.habits+(rest?1:over&&v.habits>25?-1:0))
    const gap=v.fatigue>=30||custody(p,t)?4:interval(p,t)
    if(v.next!>t+gap)queue(g,p,t+gap)
  }
  if(t%6===0){
    const group=new Set([...g.detail,...g.circle.slice(-12).map(c=>c.id)])
    if(g.w.spouse!==undefined)group.add(g.w.spouse)
    // 同屆名冊上的虛構成員共用健康與死亡登記。列入追蹤不建立私交，也不向本人公開病歷。
    const roster=g.w.roster
    if(roster)for(const id of [...roster.principals,...roster.reserves])group.add(id)
    // 黨職與國家職務分期交班，卸任委員但仍有中央實職者繼續按季追蹤。
    for(const row of g.w.leadership?.terms??[]){
      if(substantive(row.office)&&!group.has(row.person)&&hasCentralPost(g.w,g.w.people[row.person]))group.add(row.person)
    }
    for(const id of group)if(id!==p.id)enroll(g,id)
  }
  for(const file of g.cases.active){
    const c=g.cases.files[file]
    if(c.filed===undefined&&c.stage!=='司法'&&c.stage!=='執行')continue
    for(const id of c.subjects)if(id!==p.id)enroll(g,id)
  }
  const dates=world.through===t-1?[t]:Object.keys(world.due).map(Number).filter(d=>d<=t).sort((a,b)=>a-b)
  for(const date of dates){
    const ids=world.due[date]
    if(!ids)continue
    delete world.due[date]
    for(const id of ids)attend(g,id)
  }
  world.through=t
}

function options(g:Game):Choice[]{
  if(g.w.player===null||g.ended)return []
  const p=me(g),v=p.vital,t=g.w.t
  if(!healthy(p)||!v||v.actionAt===t||v.episode?.decision!==undefined)return []
  const available:Choice[]=[]
  const add=(mode:VitalityAction['mode'],description:string,label:string=mode)=>
    available.push({label,description,action:{type:'vitality',mode}})
  if(v.rest===undefined||t-v.rest>=12)add('養成作息','規劃規律作息與適度活動，逐步減輕過勞。')
  if(!v.episode&&(v.exam===undefined||t-v.exam>=24)){
    const cost=price(t)
    if(custody(p,t))add('安排體檢','按現有醫療條件檢查，追蹤既有慢性病。','申請例行檢查')
    else if(cashOf(g,family(p.id))>=cost)add('安排體檢',moneyFlow('共同帳',cashOf(g,family(p.id)),-cost)+'。未來一年有利及早發現疾病。')
  }
  if(v.episode&&v.episode.follow===undefined&&v.episode.since<t)
    add('按期回診','依現有療程回診，有助下一次病情評估，無額外自費。')
  if(v.disability)add('調養復健','配合復健安排，改善日常活動能力，依複查結果決定後續。')
  return available
}
export function vitalityAction(g:Game,a:VitalityAction):void{
  if(!vitalitySchema.safeParse(a).success||!options(g).some(o=>o.action.mode===a.mode))throw denied()
  const t=g.w.t,p=me(g),v=p.vital!
  switch(a.mode){
    case '養成作息':
      v.rest=t;v.habits=limit(v.habits+8);v.fatigue=Math.max(0,v.fatigue-12)
      entry(g,p,'生活調整','重新安排作息，減少連續過勞。')
      break
    case '安排體檢':{
      const cost=custody(p,t)?0:price(t)
      const receipt=cost?pay(g,p,cost,'例行體檢'):undefined
      v.exam=t
      entry(g,p,'健康檢查',(v.chronic?'安排追蹤'+v.chronic+'。':'完成例行檢查。')+
        (cost?'共同帳支付 '+money(cost)+'。':'無額外自費。'),receipt?[receipt]:[])
      break
    }
    case '按期回診':
      v.episode!.follow=t
      entry(g,p,'診療追蹤','依約回診，核對現有療程與恢復情形。')
      break
    case '調養復健':{
      const d=v.disability!
      d.rehab=Math.min(5,d.rehab+1)
      d.review=Math.max(t+1,d.review-1)
      if(v.next===undefined||v.next>d.review)queue(g,p,d.review)
      entry(g,p,'復健','完成本期復健，預定 '+ym(d.review)+' 複查。',[d.source])
      break
    }
  }
  v.actionAt=t
}
function conditionSummary(p:Person){
  const v=p.vital
  if(p.death)return '已故 · '+p.death.cause
  if(!v)return '尚未建檔'
  const e=v.episode
  if(e)return e.condition+' · '+(e.severity>=85?'危重':e.severity>=60?'較重':'治療追蹤')
  if(v.disability)return '持續復健'
  return v.chronic?v.chronic+' · 追蹤中':v.fatigue>=25?'過勞累積':'狀況平穩'
}
export function vitalityView(g:Game){
  const p=me(g),v=p.vital,detail:string[]=[]
  if(v&&healthy(p)){
    const constitution=v.constitution>=75?'較佳':v.constitution>=55?'一般':'較弱'
    detail.push('體質'+constitution+' · 作息'+(v.habits>=70?'規律':v.habits>=45?'尚可':'需調整')+
      ' · 過勞負荷'+(v.fatigue>=30?'較高':v.fatigue>=10?'累積中':'輕'))
    if(v.exam!==undefined)detail.push('上次體檢 '+ym(v.exam))
    if(v.episode){
      const e=v.episode
      detail.push(e.decision!==undefined?'等待本人選擇治療方式。':(e.treatment??'基本診療')+'，預定 '+ym(v.next!)+' 追蹤。')
    }
    if(v.disability)detail.push('失能照護中，預定 '+ym(v.disability.review)+' 複查工作能力。')
    if(v.chronic&&v.episode)detail.push('既往病史 · '+v.chronic)
  }
  const records=(g.vitality?.records??[]).filter(r=>r.at<=g.w.t&&g.book.facts[r.source]?.subject===p.id)
    .map(({at,text,source})=>({at,text,source}))
  return {summary:conditionSummary(p),detail,records,options:options(g)}
}

export {state as vitalState}
