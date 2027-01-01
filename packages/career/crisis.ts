// 一地一次天候事件。氣候、實測、個人簽辦與地方支出各有原件，跨任期沿同一案號處理。
import scenarios from '../../data/scenarios/crises.json' with {type:'json'}
import {balance,civicLabels,type Decision,type Fact,type Option} from './api.ts'
import {lodge} from './cases.ts'
import {drawEvent,dueWork,inform,known,knownOriginal,officer,openWindow,record,schedule,tenure,unit,unschedule,
  type Actor,type Fact as Original} from './events.ts'
import {businessExcluded} from './interests.ts'
import {enqueue,note,type Game} from './life.ts'
import {activeRegions,conflicts,holder,index,isCentral,local,placeName,prefecture,province,provincial,
  recordResult,regionActive,regionKey,title,type Person,type Seat} from './officials.ts'
import {regionalProfile} from './officials/regions.ts'
import {detained,mayVote} from './officials/model.ts'
import {me} from './society.ts'
import {date,firstDay,limit,roll,ym} from './time.ts'
import {topicOf} from './works.ts'

type Duty='plan'|'guard'|'rescue'|'aid'|'rebuild'|'reply'
type Phase=Duty|'audit'|'follow'|'closed'
type Choice=Option&{fund:number;energy:number;crew?:number}
type Act={at:number;by?:number;phase:Duty;source:string;mode:string;place:number;fund:number;crew?:number}
type Warning={at:number;person:number;source:string;seat?:number;from?:number}
export type Crisis={
  id:number;place:number;hazard:keyof typeof scenarios;from:number;phase:Phase
  acts:Act[];pending?:Warning;latest?:string;receipt?:string;reports:string[]
  impact?:{at:number;source:string;households:number;delayed:number;works:number[];projects:number[];excess:number}
  remaining:number;prevented:number;relief:number;resilience:number;file?:string
}
const invalid=()=>Error('請重新核對災情報告、現任分工和可用財力。')
const captions:Record<Duty,string>={plan:'聯防部署',guard:'預警準備',rescue:'搶險救援',aid:'追加支援',rebuild:'善後重建',reply:'原件核對'}
const address=(c:Crisis,t:number)=>placeName(c.place,t)+' · '+c.hazard
const key=(c:Crisis)=>'crisis-'+c.id+'-'
const action=(c:Crisis,phase:Duty)=>c.acts.find(r=>r.phase===phase)
const localDesk=(c:Crisis,duty:Duty)=>duty==='plan'||duty==='aid'?province[c.place]:duty==='rebuild'?prefecture[c.place]:c.place
const head=(place:number)=>provincial(place)?8:local(place)?4:6
const agency=(place:number)=>unit('防災值班室/'+regionKey(place))
const affected=(c:Crisis)=>c.remaining+' 戶仍待恢復基本供應'
const weather='地方氣象預警',followup='防災續辦'

// 每省每年只判一次預警機會。各地按災種分散在相應季節，機會與強度不因玩家調入、讀檔或選文改變。
function season(g:Game){
  const {w}=g,t=w.t,base=t-t%24
  if(!openWindow(g,'crisis/season',base))return
  const basins=new Map<number,number[]>()
  for(const {id} of activeRegions(w)){
    if(isCentral(id)||provincial(id)||!index(w).byPlace[id].length)continue
    const area=province[id]
    if(!basins.has(area))basins.set(area,[])
    basins.get(area)!.push(id)
  }
  for(const [area,list] of basins){
    // 相鄰兩年不另抽同省同類大型警報，已發生的危機不受冷卻限制。
    const tag='crisis/region/'+area
    if(roll(w.seed,area,base,8910,100)>=22||(g.book.windows?.[tag]??-Infinity)>base-48)continue
    const place=drawEvent({seed:w.seed,t:base},area,8911,[{id:'weather',weight:1,items:list.map(id=>({
      id:regionKey(id),weight:local(id)?3:1,value:id
    }))}])
    if(place===undefined)continue
    const profile=regionalProfile(place,t)
    const due=base+scenarios[profile.hazard].start+roll(w.seed,place,base,8913,3)
    if(due<t)continue
    openWindow(g,tag,base)
    schedule(g,{id:tag,day:firstDay(due),kind:weather,subject:String(place)})
  }
}
function later(g:Game,c:Crisis,phase:Phase,delay:number){
  c.phase=phase
  schedule(g,{id:key(c)+'next',day:firstDay(g.w.t+delay),kind:followup,subject:String(c.id)})
}
function official(g:Game,c:Crisis,seat:Seat){
  const p=holder(g.w,seat,false),field=scenarios[c.hazard].field
  if(!p||p.supervision?.at===g.w.t||seat.party&&!mayVote(p,g.w.t))return
  if([c.place,seat.place].some(place=>businessExcluded(g,p.id,place,field)||
    businessExcluded(g,p.id,place,'財政')))return
  return p
}
// 省委協調，地方分管先查險，現任行政主官組織救援；請援與重建分別使用省、市財力。
// 只按當期實任及分工選人。預備名冊、掛職、原任及同級待遇均不給予簽批權。
function responsible(g:Game,c:Crisis,phase:Duty){
  if(phase==='reply'){
    const id=action(c,'guard')?.by,p=id===undefined?undefined:g.w.people[id]
    return p&&!p.death&&!detained(p,g.w.t)?p:undefined
  }
  const place=localDesk(c,phase),field=scenarios[c.hazard].field
  let selected:Person|undefined,best=-1
  for(const seat of index(g.w).byPlace[place]){
    if(!!seat.party!==(phase==='plan')||seat.grade<head(place)-1||
      !seat.chief&&seat.field!=='綜合'&&seat.field!==field)continue
    const p=official(g,c,seat)
    if(!p)continue
    const score=phase==='guard'?(seat.chief?0:seat.field===field?3:2):seat.chief?3:seat.field==='綜合'?2:1
    if(score>best){selected=p;best=score}
  }
  return selected
}
function witnesses(g:Game,c:Crisis){
  const p=me(g)
  if(p.seat===null)return false
  const seat=g.w.seats[p.seat]
  return [c.place,prefecture[c.place],province[c.place]].includes(seat.place)&&
    seat.grade>=head(seat.place)-1&&(seat.chief||seat.field==='綜合'||seat.field===scenarios[c.hazard].field)&&
    official(g,c,seat)===p
}
// 僅記本人曾閱的節錄。後來調離者不會自動讀到現場內報或調查卷。
function report(g:Game,c:Crisis,source:string,personal=false){
  const f=g.book.facts[source],who=officer(me(g).id)
  if(!personal&&!witnesses(g,c))return
  if(!known(g,who,source).length)inform(g,source,who,'通知',f.text)
  if(!c.reports.includes(source))c.reports.push(source)
}
function original(g:Game,c:Crisis,tag:string,kind:string,text:string,by?:Person,
  extra:Pick<Original,'conduct'|'links'>&{crew?:number}={},commit?:()=>void){
  const id=key(c)+tag,at=g.w.t,actors:Actor[]=[agency(c.place)]
  if(by)actors.push(officer(by.id))
  if(extra.crew!==undefined)actors.push(officer(extra.crew))
  if(by?.seat!=null&&c.phase!=='reply'){
    const desk=g.w.seats[by.seat].place
    if(desk!==c.place)actors.push(agency(desk))
  }
  const references=[...new Set([...(c.latest?[c.latest]:[]),...(extra.links??[])])]
  const fact:Original={id,at,kind,text,actors,place:regionKey(c.place),links:references}
  if(by){
    fact.subject=by.id
    if(c.phase!=='reply')fact.office=tenure(g.w,by)
  }
  if(extra.conduct)fact.conduct=extra.conduct
  if(!record(g,fact,actors,commit))throw invalid()
  c.latest=id
  return id
}
function force(g:Game,c:Crisis,p:Person){
  const field=scenarios[c.hazard].field
  return index(g.w).byPlace[c.place].flatMap(seat=>{
    if(seat.party||seat.grade>=p.grade||seat.chief)return []
    const officer=official(g,c,seat)
    if(!officer||officer.id===g.w.player||conflicts(g.w,p.id,officer.id))return []
    const local=seat.field==='綜合'||seat.field==='民政',technical=seat.field===field||officer.field===field
    return [{person:officer,evacuate:seat.grade*2+Number(local)*6,repair:seat.grade+Number(technical)*9}]
  })
}
function choices(g:Game,c:Crisis,duty:Duty,p?:Person){
  const script=scenarios[c.hazard],place=localDesk(c,duty),q=g.locals[place],items:Choice[]=[]
  const add=(id:string,title:string,detail:string,fund:number,energy:number,forecast:string,risk:string,crew?:number)=>{
    const short=q.budget<fund
    const cost=[fund?(short?'所需財力 '+fund+' 點':balance(civicLabels.budget,q.budget,q.budget-fund)):'',
      energy?'精力 −'+energy+' 點':''].filter(Boolean).join(' · ')
    items.push({id:key(c)+id+(crew===undefined?'':'-'+crew),title,detail,fund,energy,crew,
      cost:cost||'無新增支出',forecast,risk,disabled:short?'撥付單位可用財力不足。':
        p?.id===g.w.player&&g.energy<energy?'精力不足，無法親辦。':undefined})
  }
  if(duty==='plan'){
    add('joint','安排跨地聯防','請鄰近地方預先核對交通和安置點。',0,5,'有助提前避險。','借用人手會影響本期生產。')
    add('reserve','保留機動力量','指定聯絡人，提醒各地留車、留人，待實報後馳援。',0,3,'若需要增援，可縮短支援時間。','事前能動用的人手較少。')
    add('patrol','按現有分區值守','由地方值班室按原定分工通知各地。',0,0,'維持例行巡查。','跨區支援須臨時聯繫。')
  }else if(duty==='guard'){
    add('fortify','提前處置險點',script.protect+'，同步通知居民。',3,5,'可減少受影響住戶。','停工避險會影響生產。')
    add('warn','逐戶通報','立即發出警報，按名冊聯繫居民，自行轉移物資。',0,0,'讓住戶有時間準備。','來不及處理險點。')
    add('delay','壓下警報，維持開工','明知須立即通知仍暫扣來文，照常生產。',0,0,'可少停部分工。','居民可能錯失避險時間。若因此增加損害，須核對原簽責任。')
    items.at(-1)!.confirm='確定暫扣已簽收的警報？受影響住戶可能錯過避險時間。'
  }else if(duty==='rescue'){
    const staff=p?force(g,c,p):[]
    const first=staff.toSorted((a,b)=>b.evacuate-a.evacuate||a.person.id-b.person.id)[0]?.person
    const next=staff.toSorted((a,b)=>b.repair-a.repair||a.person.id-b.person.id)
    const second=(next.find(x=>x.person!==first)??next[0])?.person
    if(first)add('evacuate','由'+first.name+'先安置居民',script.evacuate+'。',3,6,'較快恢復基本供應。','設施搶修得另調人手。',first.id)
    if(second)add('repair','由'+second.name+'帶隊搶修',script.repair+'。',2,4,'有利於後續恢復。','部分住戶得多等一段時間。',second.id)
    add('standard','按預案維持救助','值班隊伍就地救助，回報尚未恢復供應的住戶。',0,0,'保留後續應急財力。','受困地區等候時間較長。')
  }else if(duty==='aid'){
    add('grant','調撥車隊和物資','由省級統一支付運送和臨時安置費。',6,5,'可支援較多住戶。','會壓縮其他地方可用的財力。')
    add('supply','先送應急物資','按地方回報調撥急需物資。',3,2,'部分缺口可及時補上。','偏遠地區仍可能等不到支援。')
    add('coordinate','協調鄰近地方支援','請鄰近地方調劑現有人手，不另撥款。',0,0,'保留省級財力。','調劑所得視現有運力而定。')
  }else if(duty==='rebuild'){
    add('strengthen','重建並補強',script.rebuild+'，逐戶核對恢復情況。',5,5,'有助長期防護。','會擠壓地方其他建設。')
    add('restore','先恢復供應','按原有規模修復設施，安排後續巡查。',2,2,'有助恢復日常生活。','原來的薄弱處仍在。')
    add('patch','分批處理','保留臨時供應，由現有人手逐處修補。',0,0,'保留本期財力。','恢復較慢，長期防護仍須複驗。')
  }else{
    add('attach','附上本人簽收回執','交代當時收文和決定，附本人持有的原件。',0,0,'可供核對原任期。','調查仍會獨立取證。')
    add('archive','請調閱單位存檔','不另附私存副本，請機關調取當時材料。',0,0,'保留本人陳述權。','不會撤回既有原件。')
  }
  return items
}

// 自治者也從同一批合資格行動中選擇。危險偏好不能代替有簽批權的現任，空缺時只按預案運作。
function routine(g:Game,c:Crisis,duty:Duty,p:Person|undefined,items:Choice[]){
  const budget=g.locals[localDesk(c,duty)].budget
  const careful=p&&(p.integrity>=76||p.goal==='安穩任滿')
  const delay=p&&p.ambition>82&&p.integrity<72&&g.locals[c.place].work<55
  const want={
    plan:careful?'joint':'reserve',guard:delay?'delay':careful&&budget>=7?'fortify':'warn',
    rescue:careful?'evacuate':'repair',aid:budget>18&&c.remaining>800?'grant':'supply',
    rebuild:careful&&budget>10?'strengthen':'restore',reply:'attach'
  }
  const base={plan:'patrol',guard:'warn',rescue:'standard',aid:'coordinate',rebuild:'patch',reply:'archive'}
  const find=(id:string)=>items.find(o=>!o.disabled&&o.id.startsWith(key(c)+id))
  return p&&find(want[duty])||find(base[duty])!
}
const choiceId=(c:Crisis,o:Choice)=>o.id.substring(key(c).length).split('-')[0]
function option({fund,energy,crew,...o}:Choice):Option{return o}
function current(g:Game,c:Crisis,duty:Duty){
  const p=responsible(g,c,duty),q=c.pending
  if(!q||q.at!==g.w.t||p?.id!==q.person||p.id!==g.w.player)return false
  return duty==='reply'||p.seat===q.seat&&p.terms.at(-1)?.from===q.from
}
function instruction(g:Game,c:Crisis,duty:Duty,p:Person){
  const script=scenarios[c.hazard],place=localDesk(c,duty),locality=placeName(c.place,g.w.t)
  const earlier=action(c,'guard')
  const subject={
    plan:'地方請求入季前協調人車。先定聯防分工，財力另由行政機關核撥。',
    guard:script.warning+' 值班室要求立即通知居民，不能等到下一期。',
    rescue:script.impact+' 現場清點有 '+c.impact?.households+' 戶受影響。救援隊已先行出發。',
    aid:'地方請求省級支援，'+affected(c)+'。已投入的物資不再重撥。',
    rebuild:'現場已轉入善後，'+(c.remaining?affected(c):'受影響住戶已恢復基本供應')+'。須再決定設施如何修復。',
    reply:'調查人員核對'+locality+'災前通報。請說明原任期收文和簽辦，救災與重建由現任處理。'
  }
  const facts:Fact[]=[{key:'place',label:'事發地',value:locality},
    {key:'authority',label:'辦理身分',value:duty==='reply'?'原經手人，僅就本人經歷說明':placeName(place,g.w.t)+' · '+title(g.w.seats[p.seat!],g.w.t)},
    {key:'deadline',label:'答覆期限',value:date(g.w.t)+'內'}]
  if(duty!=='plan'&&duty!=='reply')facts.push({key:'budget',label:'可用財力',value:placeName(place,g.w.t)+' '+g.locals[place].budget+' 點'})
  if(earlier&&(duty==='rescue'||duty==='reply')){
    const f=g.book.facts[earlier.source]
    facts.push({key:'signed',label:'災前簽辦',section:'attachment',value:date(f.at)+' '+f.text})
  }
  const receipt=action(c,'rescue')
  if(receipt&&(duty==='aid'||duty==='rebuild'))facts.push({key:'rescue',label:'救援回報',section:'attachment',value:g.book.facts[receipt.source].text})
  return {kind:'重大危機',title:address(c,g.w.t)+' · '+captions[duty],body:subject[duty],facts}
}
function envelope(g:Game,entry:Decision){
  const match=entry.options[0]?.id.match(/^crisis-(\d+)-/)
  const c=match?g.crises?.[Number(match[1])]:undefined
  if(!c||!c.pending||!g.w.national||c.phase==='audit'||c.phase==='follow'||c.phase==='closed')throw invalid()
  return {c,duty:c.phase}
}
export function crisisDecision(g:Game,entry:Decision):Decision{
  const {c,duty}=envelope(g,entry)
  if(!current(g,c,duty))return {kind:'重大危機',title:entry.title,body:'收件後原任期或辦理資格已變更。',facts:[],
    options:[{id:key(c)+'handover',title:'交回值班室',detail:'改由合資格的現任接辦。本人原有的簽收及決定仍留存。'}]}
  // 只能撤回受阻的帶隊人選，不能在送達後自動改成另一人而沿用先前的選擇。
  const items=choices(g,c,duty,me(g))
  return {...entry,options:entry.options.map(o=>{
    const now=items.find(item=>item.id===o.id)
    return now?option(now):{...o,disabled:'原帶隊人選已調離或須迴避。'}
  })}
}
// 只採實際完工、仍有用的建設。以驗收及後續檢修為準，不以當年提案、工期或撥款代替。
function protection(g:Game,c:Crisis){
  const wanted=scenarios[c.hazard].works,completed:number[]=[],projects:number[]=[]
  let shield=0
  for(let i=g.works.length-1;i>=0;i--){
    const v=g.works[i]
    if(v.from<g.w.t-240)break
    if(v.place!==c.place||v.done===undefined||v.done>g.w.t||!wanted.includes(topicOf(v).id))continue
    const contract=v.contract
    const fixed=contract?.service?.mode==='停用檢修'
    if(!fixed&&(!v.pass||contract?.defect||contract?.damage))continue
    completed.push(v.id)
    shield+=v.done>=g.w.t-120?8:4
    if(shield>=16)break
  }
  // 省級專案要查到事發地市有實際撥款及驗收進度，另一地達標不能替本地抵減災損。
  for(const o of g.province?.projects??[]){
    if(o.state!=='達標'||o.due<g.w.t-240||o.due>g.w.t||!wanted.includes(o.topic))continue
    const r=o.requests.find(a=>a.place===prefecture[c.place]&&a.grant>0)
    if(!r||r.work.reduce((sum,x)=>sum+(x.at<=g.w.t?x.change:0),0)<94)continue
    projects.push(o.id)
    shield+=o.due>=g.w.t-120?6:3
  }
  return {shield:Math.min(16,shield),completed,projects}
}
function strike(g:Game,c:Crisis){
  const {w}=g,t=w.t,q=g.locals[c.place],profile=regionalProfile(c.place,t),{shield,completed,projects}=protection(g,c)
  const exposure=48+roll(w.seed,c.place,t,8914,37)+Math.round((profile.urban-profile.transport)/10)
  const net=exposure-shield-Math.round(q.safety/4)-c.prevented
  const scale=15+Math.round(profile.urban/6),severity=Math.max(2,net),households=severity*scale
  // 同一場災害按及時通報的可達效果複核，不能把整場天災歸在簽辦人名下。
  const guard=action(c,'guard')!
  const excess=guard.mode==='delay'?(severity-Math.max(2,net-7))*scale:0
  const harm=Math.ceil(severity/10),delayed=Math.max(1,Math.round(households*(105-profile.transport)/150))
  const text=address(c,t)+'。'+scenarios[c.hazard].impact+' '+households+' 戶基本供應中斷。'+
    (completed.length?'查有已驗收可用的'+completed.map(i=>topicOf(g.works[i]).name).join('、')+'。':'')+
    (projects.length?'省級防護專案在本地已有驗收紀錄。':completed.length?'':'未查到可用的相關完工防護項目。')
  const source=original(g,c,'impact','災情清冊',text,undefined,{links:[guard.source],conduct:{affected:households}},()=>{
    q.service=limit(q.service-harm);q.stability=limit(q.stability-Math.ceil(harm/2))
    q.economy=limit(q.economy-Math.ceil(harm/3));q.support=limit(q.support-Math.ceil(harm/2))
    c.remaining=households
  })
  c.impact={at:t,source,households,delayed,works:completed,projects,excess}
  report(g,c,source)
}
function restore(g:Game,c:Crisis,percentage:number){
  const served=Math.min(c.remaining,Math.round(c.impact!.households*percentage/100))
  c.remaining-=served
  c.relief+=served
  const q=g.locals[c.place]
  if(served>=200)q.service=limit(q.service+1)
  return '本次恢復 '+served+' 戶，尚餘 '+c.remaining+' 戶。'
}
function apply(g:Game,c:Crisis,duty:Duty,p:Person|undefined,item:Choice){
  const t=g.w.t,mode=choiceId(c,item),place=localDesk(c,duty),q=g.locals[c.place],budget=g.locals[place]
  if(item.disabled||item.fund>budget.budget||!p&&item.fund)throw invalid()
  const lead=p?.seat!=null?title(g.w.seats[p.seat],t)+p.name:'地方值班室'
  const actor=duty==='reply'?(p?.name??'原單位檔案室'):lead
  const expense=item.fund?' '+balance(placeName(place,t)+'財力',budget.budget,budget.budget-item.fund)+'。':''
  const text=actor+' · '+item.title+'。'+expense
  const kind=mode==='delay'?'災前壓報':duty==='reply'?'舊案回覆':captions[duty]
  const source=original(g,c,duty,kind,text,p,{links:mode==='attach'?[c.receipt!]:[],crew:item.crew},()=>{
    budget.budget-=item.fund
    if(p?.id===g.w.player)g.energy-=item.energy
  })
  c.acts.push({at:t,by:p?.id,phase:duty,source,mode,place,fund:item.fund,crew:item.crew})
  let effect=''
  if(duty==='plan'){
    if(mode==='joint'){c.prevented+=6;q.work=limit(q.work-1)}
    else if(mode==='patrol')c.prevented+=2
    later(g,c,'guard',1)
  }else if(duty==='guard'){
    if(mode==='fortify'){c.prevented+=16;q.work=limit(q.work-2)}
    else if(mode==='warn')c.prevented+=7
    else q.work=limit(q.work+1)
    later(g,c,'rescue',1)
  }else if(duty==='rescue'){
    const team=item.crew===undefined?undefined:g.w.people[item.crew],impact=c.impact!
    const fit=team&&team.field===scenarios[c.hazard].field
    const execution=team?Math.round((team.skill-50)/3)+(fit?6:0):0
    const transport=Math.round(impact.delayed/impact.households*10)
    const share=(mode==='evacuate'?54:mode==='repair'?44:31)+execution-transport
    effect=restore(g,c,Math.max(15,share))
    if(mode==='repair')c.resilience+=3
    if(mode==='evacuate')q.stability=limit(q.stability+2)
    // 已挽回的部分不重複求援。未達門檻的缺口交由地市善後。
    if(c.remaining>=400)later(g,c,'aid',1)
    else later(g,c,'rebuild',3)
  }else if(duty==='aid'){
    const reserve=action(c,'plan')?.mode==='reserve'?9:0
    const share=mode==='grant'?37:mode==='supply'?23:Math.floor(regionalProfile(c.place,t).transport/10)
    effect=restore(g,c,share+reserve)
    later(g,c,'rebuild',2)
  }else if(duty==='rebuild'){
    if(mode==='strengthen')c.resilience+=10
    else if(mode==='restore')c.resilience+=4
    effect=restore(g,c,mode==='strengthen'?35:mode==='restore'?28:12)
    q.stability=limit(q.stability+(c.remaining?-1:2))
    q.support=limit(q.support+(c.remaining?-1:2))
    later(g,c,'audit',2)
  }
  const update=effect?original(g,c,duty+'-report','安置清點',text+effect):source
  if(duty!=='reply'||p?.id===g.w.player)report(g,c,update,p?.id===g.w.player)
  if(p?.id===g.w.player)note(g,'重大危機',address(c,t)+'。'+text+effect)
  if(duty==='reply')forward(g,c)
}
function acknowledge(g:Game,c:Crisis,p?:Person){
  const tag=c.receipt?'guard-new-receipt':'guard-receipt'
  c.receipt=original(g,c,tag,'防災警報簽收',address(c,g.w.t)+'。'+scenarios[c.hazard].warning+
    ' 須立即通知受影響住戶。'+(p?p.name+'收悉。':'值班室收悉。'),p)
  report(g,c,c.receipt,p?.id===g.w.player)
}
function send(g:Game,c:Crisis,duty:Duty){
  c.phase=duty
  const p=responsible(g,c,duty),choicesNow=choices(g,c,duty,p)
  if(duty==='guard')acknowledge(g,c,p)
  if(!p||p.id!==g.w.player){
    apply(g,c,duty,p,routine(g,c,duty,p,choicesNow))
    return
  }
  const d=instruction(g,c,duty,p)
  const source=c.latest!
  if(!known(g,officer(p.id),source).length)inform(g,source,officer(p.id),'通知',d.body)
  c.pending={at:g.w.t,person:p.id,source,seat:p.seat??undefined,from:p.terms.at(-1)?.from}
  enqueue(g,d.kind,d.title,d.body,choicesNow.map(option),d.facts)
}
export function resolveCrisis(g:Game,id:string){
  const entry=g.agenda[0]
  if(!entry)throw invalid()
  const {c,duty}=envelope(g,entry)
  const decision=crisisDecision(g,entry)
  if(!decision.options.some(o=>o.id===id&&!o.disabled))throw invalid()
  if(id===key(c)+'handover'){
    delete c.pending
    const successor=responsible(g,c,duty)
    const p=successor?.id===g.w.player?undefined:successor
    original(g,c,duty+'-transfer','防災轉交','原收文者辦理資格變更，值班室重核分工。')
    if(duty==='guard')acknowledge(g,c,p)
    apply(g,c,duty,p,routine(g,c,duty,p,choices(g,c,duty,p)))
    note(g,'重大危機',address(c,g.w.t)+' · 原件轉交，未沿用你原職的授權。')
    return
  }
  const item=choices(g,c,duty,me(g)).find(o=>o.id===id)
  if(!item||item.disabled)throw invalid()
  delete c.pending
  apply(g,c,duty,me(g),item)
}
// 初查只移交原件。事後調任不能改寫簽署人，沒有追加財力、工程未過或單純受災均不推定失職。
function forward(g:Game,c:Crisis){
  const guard=action(c,'guard')!,review=key(c)+'audit',impact=c.impact!
  if(guard.by!==undefined&&g.book.facts[review]?.conduct?.affected&&guard.mode==='delay'&&!c.file){
    const file=lodge(g,{at:g.w.t,subject:guard.by,place:c.place,cause:'事故',issue:'失職',mandatory:true,
      fact:guard.source,extra:[c.receipt!,impact.source,review,action(c,'reply')!.source]})
    c.file=file.id
  }
  later(g,c,'follow',c.from+24-g.w.t)
}
function assess(g:Game,c:Crisis){
  const {w}=g,guard=action(c,'guard')!,impact=c.impact!,by=guard.by
  const signature=g.book.facts[guard.source],receipt=c.receipt!,notice=g.book.facts[receipt]
  const check=by!==undefined&&guard.mode==='delay'&&impact.excess>0&&signature.subject===by&&
    notice.subject===by&&signature.office&&signature.office.seat===notice.office?.seat&&
    signature.office.from===notice.office.from&&signature.links?.includes(receipt)&&
    !!knownOriginal(g,officer(by),receipt)
  const text=address(c,w.t)+' · 查核時仍有 '+c.remaining+' 戶依賴臨時供應。'+
    (check?'住戶名冊與預警時間不符，移交核對當時的簽辦及延誤影響，責任尚待查明。':'未查得壓下警報造成額外受災的材料。')
  const source=original(g,c,'audit','災情核對',text,undefined,{
    links:[receipt,guard.source,impact.source],conduct:check?{affected:impact.excess}:undefined
  })
  report(g,c,source,by===w.player)
  if(check)send(g,c,'reply')
  else later(g,c,'follow',c.from+24-w.t)
}
function review(g:Game,c:Crisis){
  const {w}=g,q=g.locals[c.place],impact=c.impact!
  const {shield}=protection(g,c)
  const durable=c.resilience+shield>=9
  const recovery=Math.round((q.service+q.safety)/10)+c.resilience+Math.floor(shield/2)
  const followUp=c.remaining>0?'後續修復按戶覆核。'+restore(g,c,recovery):'善後清冊所列住戶均已恢復供應。'
  const restored=c.remaining<=impact.households*.12
  const text=address(c,w.t)+' · '+ym(c.from)+' 災情滿一年。'+followUp+
    (durable?'補強或既有防護仍有效。':'仍有薄弱環節須納入日後巡查。')
  const source=original(g,c,'follow','災後復驗',text,undefined,{},()=>{
    q.safety=limit(q.safety+(durable?3:-1))
    q.service=limit(q.service+(restored?2:-1))
    q.support=limit(q.support+(restored?1:-1))
  })
  // 同案同人只列一次實績。救援與善後不能頂替原簽責任，旁觀或收文均不算主持。
  const credits=new Map<number,{ok:boolean;lead:boolean;at:number}>()
  for(const a of c.acts){
    if(a.phase==='reply'||a.by===undefined)continue
    const result=a.phase==='guard'?a.mode!=='delay'&&impact.households<1200:
      a.phase==='plan'?impact.households<1200||restored:a.phase==='rebuild'?durable&&restored:restored
    const prior=credits.get(a.by)
    credits.set(a.by,{ok:result&&(prior?.ok??true),lead:true,at:a.at})
    if(a.crew!==undefined&&!credits.get(a.crew)?.lead)credits.set(a.crew,{ok:restored,lead:false,at:a.at})
  }
  for(const [id,{ok,lead,at}] of credits){
    const p=w.people[id]
    if(!p||p.death)continue
    recordResult(p,w.t,scenarios[c.hazard].field,ok,lead,'危機處置',at)
    p.merit=limit(p.merit+(ok?lead?2:1:-1))
  }
  const hadRole=credits.has(w.player!)
  report(g,c,source,hadRole)
  if(hadRole)note(g,'危機回查',text+' 原任期的實際分工已記入考察。')
  c.phase='closed'
}
export function crisisStep(g:Game){
  const {w}=g
  if(!w.national||w.player===null||g.ended||w.t<0)return
  season(g)
  for(const task of dueWork(g)){
    if(task.kind!==weather&&task.kind!==followup)continue
    unschedule(g,task.id)
    const n=Number(task.subject)
    if(task.kind===weather){
      if(!regionActive(n,w.t)||isCentral(n)||provincial(n)||!index(w).byPlace[n].length)continue
      const list=g.crises??=[]
      const c:Crisis={id:list.length,from:w.t,place:n,hazard:regionalProfile(n,w.t).hazard,
        phase:'plan',acts:[],reports:[],remaining:0,prevented:0,relief:0,resilience:0}
      list.push(c)
      original(g,c,'warning','氣象預警',address(c,w.t)+' · 地方預報本季有較大風險，請先協調聯防。')
      send(g,c,'plan')
      continue
    }
    const c=g.crises?.[n]
    if(!c||c.pending||c.phase==='closed')continue
    if(c.phase==='follow')review(g,c)
    else if(c.phase==='audit')assess(g,c)
    else{
      if(c.phase==='rescue')strike(g,c)
      send(g,c,c.phase)
    }
  }
}
export function crisisView(g:Game):Fact[]{
  if(!g.w.national||!g.crises)return []
  const who=officer(me(g).id),rows:Fact[]=[]
  for(let i=g.crises.length-1;i>=0&&rows.length<10;i--){
    const c=g.crises[i]
    for(let j=c.reports.length-1;j>=0&&rows.length<10;j--){
      const f=g.book.facts[c.reports[j]]
      const seen=known(g,who,f.id).at(-1)
      if(seen)rows.push({label:ym(f.at)+' '+address(c,f.at)+' · '+f.kind,value:seen.text})
    }
  }
  return rows
}
