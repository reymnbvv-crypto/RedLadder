import {ym} from '../time.ts'
import {businessExcluded,inLawConflict} from '../interests.ts'
import config from '../../../data/scenarios/officials.json' with {type:'json'}
import {mayHold,mayLead,mayServe,type Candidate,type Hooks,type LinkKind,type OfficeWorld,type Person,type Seat,type Supply} from './model.ts'
import {boss,conflicts,familyConflict,gradeName,index,local,prefecture,province,provincial,regions,sameAgency,yearAt} from './regions.ts'

// 人事抽籤獨立於家庭事件、姓名和介面查詢。引數包含任免發生時間和席位。
export function pick(seed:number,id:number,t:number,channel:number,n:number){
  let x=seed^Math.imul(id+1,0x9e3779b1)^Math.imul(t+11,0xa6df29bb)^Math.imul(channel,0x9e1ab2f3)
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)%n
}
export const clamp=(n:number)=>Math.min(100,Math.max(0,Math.round(n)))
export function link(w:OfficeWorld,a:number,b:number,kind:LinkKind,other:LinkKind=kind){
  if(a===b)return
  w.people[a].links.push([w.t,kind,b])
  w.people[b].links.push([w.t,other,a])
}
export function retireTick(birth:number,sex:Person['sex'],grade:number){
  // 2015 年後縣處級女幹部按 60 歲試算（特殊組別的延退待核）。
  if(sex==='女'&&grade>=3&&birth+55*24>=(2015-1979)*24+4)return birth+60*24
  const original=birth+24*(sex==='男'?60:55)
  const elapsed=original-24*(2025-1979)
  return original+(elapsed<0?0:2*Math.min(36,1+Math.floor(elapsed/8)))
}
const currentRules=(t:number)=>{
  const y=yearAt(t)
  for(let i=config.rules.length-1;i>0;i--)if(config.rules[i].from<=y)return config.rules[i]
  return config.rules[0]
}
export function recommendReason(w:OfficeWorld,id:number,t:number,by=w.player){
  const me=by===null?undefined:w.people[by]
  const target=w.people[id]
  if(!me||!target||me.seat===null||target.seat===null)return '雙方須在職'
  if(conflicts(w,me.id,id))return '配偶考察須迴避'
  const role=w.seats[target.seat]
  if(inLawConflict(w,me.id,id)||businessExcluded({w},me.id,role.place,role.field))return '涉及家族關係或分工迴避，不可推薦'
  if(me.assignment||target.assignment)return '交流期間不可代原單位推薦'
  if(me.grade<=target.grade)return '只能推薦較低職級的後輩'
  if(w.seats[me.seat].place!==w.seats[target.seat].place)return '只限本地任職的幹部'
  if(!sameAgency(w.seats[me.seat],role))return '只限同一機關任職的幹部'
  if(!mayServe(me,t))return '推薦人履職受限'
  if(!mayHold(target,t))return '任用資格受限'
  if(target.recommend&&t-target.recommend.at<48)return '已列培養名單，'+ym(target.recommend.at+48)+' 後再議'
  return ''
}
export function canRecommend(w:OfficeWorld,id:number,t:number){
  return !recommendReason(w,id,t)
}
export function trainingNeed(p:Person,t:number,grade:number){
  const rule=currentRules(t)
  return Math.max(p.education==='中專'&&grade>=3?rule.diploma:0,grade>p.grade?rule.study[grade]??0:0)
}
function partyReady(p:Person,grade:number,t:number){
  return p.party&&p.partyFrom!==undefined&&p.partyFrom<=t-(grade>=5?72:grade>=3?24:0)
}
export function requestedPlace(w:OfficeWorld){
  const a=w.follow
  if(!a||w.t>=a.until||w.preference!=='爭取交流')return
  const contact=w.people[a.id]
  if(contact?.seat===a.seat&&!contact.assignment&&w.seats[a.seat].person===contact.id)return w.seats[a.seat].place
}
export function allowedDestination(w:OfficeWorld,place:number,t:number){
  const d=w.deferred
  if(d&&d.until>t&&(d.scope==='local'?d.place!==place:province[d.place]!==province[place]))return false
  const origin=w.player===null?null:w.people[w.player].seat
  return !('留在本地'===w.preference&&origin!==null&&w.seats[origin].place!==place)
}
function experienced(w:OfficeWorld,p:Person,t:number,minimum:number){
  let ticks=0
  for(const term of p.terms)if(local(w.seats[term.seat].place)){
    ticks+=(term.to??t)-term.from
    if(ticks>=minimum)return true
  }
  for(const tour of p.tours)if(local(tour.place)&&!local(w.seats[p.terms.find(q=>q.from<=tour.from&&(q.to??t)>tour.from)!.seat].place))ticks+=tour.until-tour.from
  return ticks>=minimum
}
export function eligibility(w:OfficeWorld,id:number,seat:number,t:number):string{
  return rejection(w,id,seat,t,true)
}
function rejection(w:OfficeWorld,id:number,seat:number,t:number,explain=false):string{
  const p=w.people[id],s=w.seats[seat]
  if(!p||!s||p.seat===null||p.seat===seat||p.entered>t||p.retire<=t)return '不在職或已到齡'
  if(w.resignation?.person===id||p.handover!==undefined)return '離職交接中'
  if(s.closedAt!==undefined&&t>=s.closedAt)return '原席已撤銷'
  if(!mayHold(p,t,s.grade)||s.grade>0&&!mayLead(p,t))return '考察暫停'
  if(p.assignment&&p.assignment.until>t)return '交流至 '+ym(p.assignment.until)+'，回任後再審'
  if(p.holdUntil>t)return !explain?'留任':'現職留任至 '+ym(p.holdUntil)+' 方可調整'
  if(s.grade<p.grade||s.grade>p.grade+1)return '職務層次不符'
  const rule=currentRules(t)
  if(s.chief&&rule.rotation&&local(s.place)&&p.home===s.place)return '成長地迴避'
  if(familyConflict(w,id,s,t))return '與配偶職務衝突，須另案迴避'
  return qualifications(w,p,t,s.grade,!!s.party,explain)
}
// 履歷與逐案審查共用年資、培訓和輪崗規則。查履歷才列完整缺項，
// 大量名冊篩選在第一個不合格條件就停止，不建立日期文案。
function qualifications(w:OfficeWorld,p:Person,t:number,grade:number,party:boolean,explain:boolean,all?:string[]){
  const rule=currentRules(t)
  if((party||grade>=5)&&!partyReady(p,grade,t)){
    const text=grade>=5?'試點高階黨務年資未滿三年':grade>=3?'黨務年資未滿一年':'黨務崗位限黨員'
    if(!all)return text
    all.push(text)
  }
  const need=trainingNeed(p,t,grade)
  if(p.training<need){
    if(!explain)return '培訓'
    const text=(p.education==='中專'?'學歷補修':'任職')+'培訓尚缺 '+(need-p.training)+' 個月（試點）'
    if(!all)return text
    all.push(text)
  }
  if(p.grade===grade)return ''
  if(t-p.inGrade<rule.years[grade]*24){
    if(!explain)return '年資'
    const text='現級年資須滿 '+rule.years[grade]+' 年，最早 '+ym(p.inGrade+rule.years[grade]*24)
    if(!all)return text
    all.push(text)
  }
  if(grade>=3){
    if(t-p.entered<5*24){
      if(!all)return '工齡未滿五年'
      all.push('工齡未滿五年')
    }
    if(!experienced(w,p,t,rule.townYears*24)){
      if(!all)return '基層經驗不足'
      all.push('基層經驗不足')
    }
    if(rule.rotation){
      let count=0
      for(let i=p.terms.length-1;i>=0&&count<2;i--)if(w.seats[p.terms[i].seat].grade===p.grade)count++
      if(count<2&&!p.tours.some(o=>o.kind==='掛職'&&o.from>=p.inGrade&&o.until<=t)){
        const text='還需要同級交流或掛職經驗'
        if(!all)return text
        all.push(text)
      }
    }
  }
  return ''
}
// 實際提名和接班預測共用交流條件，現任地及返鄉另按個別職務查核迴避。
type Exchange={id:number;origin:number;home:number;scope:'local'|'province'|'all'}
function exchangeScope(p:Person,t:number,pressure:number):Exchange['scope']{
  if(pressure>=80||p.goal==='返鄉安家'||p.goal==='安穩任滿'&&p.retire-t<6*24)return 'local'
  return pressure<45&&(p.goal==='跨省歷練'||p.ambition>=68)?'all':'province'
}
function reaches(scope:Exchange['scope'],origin:number,home:number,place:number){
  return place===origin||place===home||scope==='all'||scope==='province'&&province[place]===province[origin]
}
export function sponsor(w:OfficeWorld,p:Person,t:number){
  const r=p.recommend
  if(r&&t>=r.at&&t-r.at<48&&r.by!==p.id){
    const by=w.people[r.by]
    if(inLawConflict(w,r.by,p.id)||p.seat!==null&&r.by===w.player&&
      businessExcluded({w},r.by,w.seats[p.seat].place,w.seats[p.seat].field))return null
    if(by?.seat!=null&&!conflicts(w,p.id,by.id)&&!by.assignment&&mayServe(by,t)&&by.grade>p.grade)return r.by
  }
  return null
}
// 先看當地上一輪施政結果。優先項跟著職缺保存，補徵或複核不得臨時改題。
export function priority(w:OfficeWorld,s:Seat,h?:Hooks){
  const needs=h?.needs?.(s.place)
  if(needs&&Math.min(needs.budget,needs.work,needs.service,needs.safety,needs.support)<40){
    const proposals:[number,string,boolean][]=[
      [needs.budget,'財力整頓',s.field==='財政'],
      [needs.safety,'民生安全',['水利','交通'].includes(s.field)],
      [needs.work,'穩定就業',['工業','商業','農業'].includes(s.field)],
      [needs.service,'公共服務',['文教','民政'].includes(s.field)],
      [needs.support,'班子協調',!!s.party]
    ]
    const weak=proposals.filter(([v,,own])=>v<40&&(own||s.chief||s.field==='綜合')).sort((a,b)=>a[0]-b[0])[0]
    if(weak)return weak[1]
  }
  const objectives=s.party?['培養幹部','班子協調','異地交流']:s.chief?
    ['主持全局','跨區協調','舊案接續']:['對口實績','舊案接續','專業歷練']
  return objectives[pick(w.seed,s.id,s.opening?.since??w.t,411,objectives.length)]
}

function matches(focus:string,target:string,field:string){
  switch(focus){
    case '財力整頓':return field==='財政'
    case '民生安全':return field==='水利'||field==='交通'
    case '穩定就業':return field==='工業'||field==='農業'||field==='商業'
    case '公共服務':return field==='文教'||field==='民政'
    default:return field===target
  }
}

function reservedForDevelopment(w:OfficeWorld,p:Person,t:number){
  const r=p.reserve
  return r&&r.at<=t&&t-r.at<24&&r.grade===p.grade&&p.seat!==null&&r.place===w.seats[p.seat].place
}
function improvement(w:OfficeWorld,p:Person,t:number){
  const f=p.feedback
  if(!f||f.grade!==p.grade||t-f.at>=48||f.at>t)return true
  if(p.terms.at(-1)!.from>f.at||p.tours.some(x=>x.until>f.at&&x.until<=t))return true
  if(f.priority==='培養幹部'&&p.links.some(([at,k])=>k==='推薦'&&at>f.at&&at<=t))return true
  return p.results?.some(([at,field,success,lead])=>success&&at>f.at&&at<=t&&(lead||matches(f.priority,f.field,field)))??false
}

function advice(p:Person,focus:string){
  if(!p.grade)return '先累積對口的達標卷宗，或爭取交流並按期回任。'
  switch(focus){
    case '跨區協調':case '異地交流':return '可爭取異地掛職或平調，回任後再評。'
    case '培養幹部':return '可推薦符合條件的後輩，或以新的主持成果再爭取。'
    case '主持全局':case '班子協調':return '可爭取主持任期議題，完成後再評。'
    default:return '可補上對口的達標卷宗，或以新的主持成果再爭取。'
  }
}

export function recordSetback(w:OfficeWorld,p:Person,s:Seat,focus:string){
  p.setbacks++
  p.feedback={at:w.t,grade:p.grade,priority:focus,field:s.field}
  return '兩年內再爭取同類職缺時，組織會留意新材料。'+advice(p,focus)
}

export function careerGuidance(w:OfficeWorld,p:Person,t:number){
  const grade=p.grade+1,hints:{label:string;value:string}[]=[]
  if(p.seat===null||p.retire<=t)return {goal:'已到齡交接',need:0,hints}
  if(!index(w).byGrade[grade]?.length)return {goal:w.national?'已達正省部級，仍可參與同級交流。':'已達地方試點開放的最高層級。',need:0,hints}
  const party=w.preference==='爭取黨務'
  const missing:string[]=[]
  qualifications(w,p,t,grade,party,true,missing)
  if(p.holdUntil>t)missing.push('現職須留任至 '+ym(p.holdUntil))
  if(!mayHold(p,t))missing.push('考察暫停')
  if(p.assignment&&p.assignment.until>t)missing.push('交流至 '+ym(p.assignment.until)+'，回任後再審')
  const goal='下一級 '+gradeName(grade,t)+(party?'（黨務）':'')+' · '+(missing.join('，')||'基本條件已具備，仍須有缺額並通過考察。')
  const limits:string[]=[]
  if(currentRules(t).rotation&&index(w).byGrade[grade].some(s=>s.chief&&s.place===p.home))limits.push('成長地的縣級主官須迴避')
  if(w.spouse!==undefined)limits.push('與配偶職務衝突的席位須迴避')
  if(limits.length)hints.push({label:'個別職缺',value:limits.join('，')+'。另查各席位條件。'})
  const recent=p.results?.some(([at,,ok,lead])=>ok&&lead&&at>t-72&&at<=t)
  const signal=reservedForDevelopment(w,p,t)?'年度比較中表現受到肯定，後續仍按具體缺額考察。':
    p.grade===0?'先把調研報告和經手卷宗做好，核驗達標後可作為考察材料。':
    recent?'近三年有主持達標紀錄，可留意重視這類經驗的職缺。':'近三年缺少主持達標紀錄。可接下任期議題，留意驗收與交接。'
  hints.push({label:'培養動向',value:signal})
  if(p.feedback&&!improvement(w,p,t))hints.push({label:'考察回饋',value:'上次重視「'+p.feedback.priority+'」。'+ym(p.feedback.at+48)+' 前再議同類職缺，仍須看新材料。'+advice(p,p.feedback.priority)})
  return {goal,need:trainingNeed(p,t,grade),hints}
}

// 每年按實際任職地、級別分組。只在本年選拔少數人列入培養，與任用資格分開。
// 家庭負擔、本人目標和參與意願影響其他幹部的投入。玩家則按自己的日程累積。
export function develop(w:OfficeWorld,t:number,h:Hooks){
  const groups=new Map<number,{person:Person;value:number}[]>()
  for(const s of w.seats){
    if(s.person===null||s.grade>=(w.national?8:6))continue
    const p=w.people[s.person]
    if(p.retire<=t+24||p.assignment||!mayHold(p,t))continue
    const last=p.results?.at(-1)
    if(p.id!==w.player){
      const drive=p.ambition+(p.goal==='專業深耕'||p.goal==='爭取主政'?16:0)
        -(p.goal==='安穩任滿'?25:0)-h.family(p.id)/2+(w.difficulty==='寫實'?18:w.difficulty==='寬鬆'?-20:0)
      if(pick(w.seed,p.id,t,513,100)<drive){
        if(p.training<trainingNeed(p,t,s.grade+1)||p.training<12)p.training+=1
        if(last?.[0]===t&&last[2]){
          if(p.skill<86||pick(w.seed,p.id,t,514,4)===0)p.skill=clamp(p.skill+1)
          if(last[3]&&p.trust<85)p.trust++
        }
      }
    }
    if(t-p.inGrade<24)continue
    let record=0
    for(const [at,,ok,lead] of p.results??[])if(at>t-72&&at<=t)record+=ok?lead?3:1:-3
    const value=p.merit*.34+p.skill*.20+p.trust*.24+p.integrity*.12+Math.min(8,p.training/2)
      +Math.max(-8,Math.min(9,record))+Math.min(4,(t-p.inGrade)/24)
    const key=s.place*10+s.grade
    const group=groups.get(key)??[]
    group.push({person:p,value})
    groups.set(key,group)
  }
  for(const group of groups.values()){
    group.sort((a,b)=>b.value-a.value||a.person.id-b.person.id)
    for(const {person:p,value} of group.slice(0,Math.ceil(group.length/5))){
      if(value<65)break
      p.reserve={at:t,grade:p.grade,place:w.seats[p.seat!].place}
    }
  }
}

// 對口分工、過去主持及跨地履歷由所有候選者按同一標準比較。十年內的代表作
// 可支持提名，只有三年內的原卷才可在補件時查核。
export function dossier(w:OfficeWorld,p:Person,s:Seat,t:number,focus:string){
  const current=w.seats[p.seat!]
  let file=0,leading=0,failed=0,relevant=0
  for(const [at,field,success,lead] of p.results??[]){
    if(at<=t-72||at>t)continue
    if(!success){failed++;continue}
    if(lead)leading++
    const applies=matches(focus,s.field,field)
    if(applies)relevant++
    file+=1+(applies?1:0)+(lead?1:0)
  }
  let past=0
  for(const [at,field] of p.achievements??[])if(at>t-240&&at<=t-72)past+=matches(focus,s.field,field)?2:1
  const different=p.tours.some(a=>a.until<=t&&a.place!==current.place)||p.terms.some(a=>w.seats[a.seat].place!==current.place)
  const led=leading>0||current.chief||p.terms.some(a=>w.seats[a.seat].chief)
  const managed=focus==='班子協調'&&(!!current.party||p.terms.some(a=>w.seats[a.seat].party))
  const trained=focus==='培養幹部'&&p.links.some(([at,kind])=>kind==='推薦'&&at>=t-72&&at<=t)
  const skillMatch=matches(focus,s.field,p.field)||matches(focus,s.field,current.field)
  const ability=focus==='主持全局'?led:focus==='培養幹部'?trained:focus==='班子協調'?managed:
    focus==='專業歷練'?p.skill>=75&&skillMatch:focus==='舊案接續'?!!file&&!failed:
    focus==='異地交流'||focus==='跨區協調'?different:relevant>0||skillMatch
  const selection=(ability?5:0)+Math.min(4,relevant*2)+Math.min(3,leading*1.5)+Math.min(3,past)
    +Math.min(2,file/2)-Math.min(4,failed*2)+(reservedForDevelopment(w,p,t)?4:0)
    -(!improvement(w,p,t)&&(p.feedback!.priority===focus||p.feedback!.field===s.field)?6:0)
  return {file,failed,led,different,ability,selection}
}

// 考察分數不能跳過資格。分數只供組織比較，傳給當事人的評語不洩露對手私事。
export function evaluate(w:OfficeWorld,p:Person,s:Seat,t:number,focus=s.opening?.priority??priority(w,s)):Candidate{
  const old=w.seats[p.seat!]
  const same=p.field===s.field,known=old.place===s.place
  const endorsed=sponsor(w,p,t)
  const merit=p.merit*.25
  const fit=Math.min(100,34+Math.min(20,(t-p.inGrade)/8)+(same?24:0)+(known?14:0)+Math.min(10,(t-p.entered)/24))*.20
  const trust=p.trust*.15
  const skill=p.skill*.15
  const team=(50+p.trust*.2+(known?18:0)+(endorsed===null?0:10))*.10
  const integrity=p.integrity*.10
  const growth=(Math.min(50,(p.retire-t)/12)+p.ambition/2)*.05
  const record=dossier(w,p,s,t,focus)
  // 起步看業務，處級以上逐步加重職缺所需的經驗。通用能力不再單獨決定初排。
  const weight=s.grade>=5?1:s.grade>=3?.72:.32
  const general=merit+fit+trust+skill+team+integrity+growth
  const score=Math.round((general*(1-weight*.18)+weight*record.selection)*100)
  const reason=record.ability?'具備「'+focus+'」所需經歷':endorsed!==null?'獲原單位具名推薦':p.merit>=80?'前任工作實績突出':
    same?'具備'+s.field+'方面的業務經歷':known?'熟悉當地業務與班子':p.skill>75?'專業能力較強':'有可銜接的任職經驗'
  return {id:p.id,score,sponsor:endorsed,reason}
}

// 團聚申請只把本人或配偶列入指定地的同級平調名冊。沒有額外評分，
// 不得略過三年現職、留任、迴避、雙重提名限制或跨地暫緩的約定。
export function reunionWait(w:OfficeWorld,p:Person,place:number){
  const t=w.t
  if(p.seat===null)return '已離崗'
  if(w.seats[p.seat].place===place)return '已在當地任職'
  if(p.id===w.player){
    if(!allowedDestination(w,place,t))return w.deferred&&w.deferred.until>t?'暫緩異地至 '+ym(w.deferred.until):'方針限留在本地'
    if(w.offer||w.pendingTour)return '正處理另一份徵詢'
    if(t<w.nextOffer)return '下次徵詢在 '+ym(w.nextOffer)+' 以後'
  }
  const ready=Math.max(p.terms.at(-1)!.from+72,p.holdUntil,p.assignment?.until??t)
  if(p.retire<=Math.max(t,ready)+26)return '交接後距退休不足一年'
  if(ready>t)return '現職滿三年並可調動在 '+ym(ready)
  return ''
}
function reunionCandidates(w:OfficeWorld,s:Seat,reserved:Set<number>){
  const r=w.reunion,t=w.t
  if(!r||r.until<=t||r.place!==s.place||s.opening?.viaExchange||w.spouse===undefined||w.player===null)return []
  const applicants=r.who==='雙方'?[w.player,w.spouse]:[r.who==='本人'?w.player:w.spouse]
  return applicants.filter(id=>{
    const p=w.people[id]
    return p.grade===s.grade&&!reserved.has(id)&&!reunionWait(w,p,s.place)&&!rejection(w,id,s.id,t+2)
  })
}

// 同期各缺共用初篩，保留原順序及抽樣起點。只跳過整期都不可能到任者。
// 當期新調入或新報到者仍在留任期。資格、意願與重複提名逐職複核。
function screened(w:OfficeWorld,pool:Seat[],grade:number,t:number,cache:Map<number,number[]>){
  const key=grade*2+Number(pool[0].grade===grade)
  let rows=cache.get(key)
  if(rows)return rows
  rows=[]
  const start=t+2
  for(let i=0;i<pool.length;i++){
    const id=pool[i].person
    if(id===null)continue
    const p=w.people[id]
    if(p.retire<=start+24||p.holdUntil>start||p.terms.at(-1)!.from>t-(p.grade===grade?72:24))continue
    if(!qualifications(w,p,start,grade,false,false))rows.push(i)
  }
  cache.set(key,rows)
  return rows
}
// 先由所在地推薦，再從同省及跨省交流名冊補入。其他地區也能爭取該缺。
// 每個職位的候選人獨立判定，正式生效前再核一次當時的任職資格。
export function nominees(w:OfficeWorld,s:Seat,t:number,h:Hooks,reserved:Set<number>,alternates?:Candidate[],cache?:Map<number,number[]>){
  const family=w.reunion?reunionCandidates(w,s,reserved):undefined
  const applicant=w.player===null?undefined:w.people[w.player]
  // 科員也能異地平調。本人選擇爭取交流時，接收地先查對口實缺，騰出的原職留待正常增補。
  const requested=requestedPlace(w)
  const lateral=s.grade===0&&w.national&&w.preference==='爭取交流'&&applicant?.grade===0&&
    (requested===undefined?applicant.field===s.field:s.place===requested)&&!s.opening?.viaExchange&&
    !reserved.has(applicant.id)&&!family?.includes(applicant.id)&&!reunionWait(w,applicant,s.place)&&
    !rejection(w,applicant.id,s.id,t+2)
  if(s.grade===0&&!family?.length&&!lateral)return []
  const ix=index(w)
  const interested:Candidate[]=[]
  const start=t+2
  const focus=s.opening?.priority??priority(w,s,h)
  if(s.opening)s.opening.priority=focus
  for(const id of family??[]){
    const row=evaluate(w,w.people[id],s,t,focus)
    row.reason='申請夫妻團聚平調，'+row.reason
    interested.push(row)
  }
  if(lateral&&applicant){
    const row=evaluate(w,applicant,s,t,focus)
    row.reason='爭取異地平調，'+row.reason
    interested.push(row)
    // 另看有意調入的現任科員，復用正常的跨區意願與資格。相同職缺只排一份名冊。
    const pool=ix.byGrade[0],offset=pick(w.seed,s.id,t,901,pool.length)
    for(let i=0;i<pool.length&&interested.length<3;i++){
      const source=pool[(i+offset)%pool.length],id=source.person
      if(id===null||id===w.player||id===w.spouse||reserved.has(id)||source.place===s.place||source.field!==s.field)continue
      const other=w.people[id]
      if(other.goal!=='跨省歷練'&&other.home!==s.place||
        !reaches(exchangeScope(other,t,h.family(id)),source.place,other.home,s.place)||
        reunionWait(w,other,s.place)||rejection(w,id,s.id,start))continue
      interested.push(evaluate(w,other,s,t,focus))
    }
  }
  if(s.grade===0)return interested.sort((a,b)=>b.score-a.score||a.id-b.id).slice(0,3)
  const openToPlayer=w.nextOffer<=t&&!w.offer&&!w.pendingTour
  const allowTransfer=!s.opening?.viaExchange&&s.grade>0&&pick(w.seed,s.id,t,44,5)===0
  const cross=pick(w.seed,s.id,t,42,5)===0
  function consider(old:Seat){
    const id=old.person
    if(id===null||reserved.has(id)||family?.includes(id))return
    const p=w.people[id]
    if(id===w.player&&(!openToPlayer||p.assignment||!allowedDestination(w,s.place,t)))return
    if(old.grade===s.grade&&s.grade>0&&!allowTransfer)return
    if(old.grade===s.grade&&(old.place===s.place&&old.field===s.field&&!!old.party===!!s.party||t-p.terms.at(-1)!.from<3*24))return
    if(p.retire<=start+24||p.terms.at(-1)!.from>t-24||rejection(w,id,s.id,start))return
    if(p.id!==w.player){
      if(!reaches(exchangeScope(p,t,h.family(p.id)),old.place,p.home,s.place))return
      if(p.grade===s.grade&&p.goal==='安穩任滿')return
      if(p.grade===s.grade&&old.place!==s.place&&p.goal!=='跨省歷練'&&p.goal!=='返鄉安家'&&p.ambition<55)return
      const stance=old.grade===s.grade?28:65
      const effort=(w.difficulty==='寫實'?12:w.difficulty==='寬鬆'?-10:0)+(reservedForDevelopment(w,p,t)?12:0)
      const desire=stance+p.ambition/4+effort+
        (p.goal==='專業深耕'?(s.field===p.field?16:-20):p.goal==='爭取主政'&&s.chief?22:
          p.goal==='進入省直'&&provincial(s.place)?20:p.goal==='安穩任滿'?-25:0)
      if(pick(w.seed,p.id,t,s.id+123,100)>=desire)return
    }
    interested.push(evaluate(w,p,s,t,focus))
  }
  // 職缺多時不掃描全省名冊。先列本地符合者，再抽查外地調入意願。
  for(const old of ix.byPlaceGrade[s.place][s.grade-1])consider(old)
  if(allowTransfer)for(const old of ix.byPlaceGrade[s.place][s.grade])consider(old)
  const reach=(grade:number,n:number)=>{
    const pool=ix.byGrade[grade],offset=pick(w.seed,s.id,t,grade,pool.length)
    // 仍按抽樣前的原始位置計算名額，不能讓初篩改變誰獲得考察機會。
    const rows=cache&&pool.length&&(broad||s.grade>=5)?screened(w,pool,s.grade,t,cache):undefined
    let pivot=0
    if(rows)while(pivot<rows.length&&rows[pivot]<offset)pivot++
    for(let k=0;k<(rows?.length??pool.length);k++){
      const pos=rows?rows[(pivot+k)%rows.length]:(k+offset)%pool.length
      const distance=pos>=offset?pos-offset:pos+pool.length-offset
      if(distance>=n&&interested.length)break
      const old=pool[pos]
      if(old.place===s.place)continue
      if(!cross&&province[old.place]!==province[s.place]&&interested.length)continue
      consider(old)
    }
  }
  const scope=w.difficulty==='寫實'?2:w.difficulty==='寬鬆'?0:1
  const broad=s.opening&&t-s.opening.since>=4
  // 高階職缺另查同省後備名冊。每人只詢問一次，統一檢查外調意願與職務迴避。
  const breadth=s.grade>=5?[32,64,128][scope]:s.grade>=3?[14,24,40][scope]:16
  reach(s.grade-1,broad?ix.byGrade[s.grade-1].length:breadth)
  if(s.grade>=3&&!broad){
    const applied=new Set(interested.map(c=>c.id))
    for(const old of ix.byGrade[s.grade-1]){
      if(old.person===null||applied.has(old.person)||old.place===s.place||province[old.place]!==province[s.place])continue
      if(reservedForDevelopment(w,w.people[old.person],t))consider(old)
    }
  }
  if(allowTransfer)reach(s.grade,10)
  if(w.player!==null&&openToPlayer&&!interested.some(c=>c.id===w.player)){
    const p=w.people[w.player]
    if(p.seat!==null){
      const old=w.seats[p.seat]
      const district=prefecture[old.place]===prefecture[s.place]&&!provincial(old.place)&&!provincial(s.place)
      const outreach=w.preference==='爭取黨務'&&s.party||w.preference==='爭取交流'&&old.place!==s.place
      const request=requestedPlace(w)
      const chance=request===s.place?100:request!==undefined?0:outreach?85:w.preference==='主動爭取'?50:p.grade>=2?0:district?40:p.field===s.field?20:5
      if(old.place!==s.place&&(cross||outreach||province[old.place]===province[s.place])&&
        pick(w.seed,p.id,t,190+s.id,100)<chance&&(s.grade===p.grade+1||s.grade===p.grade&&allowTransfer))consider(old)
    }
  }
  // 單人初報先查材料。若實績薄弱則退回補徵，兩個月後擴查全表，
  // 至多三個月再按已有經歷評議，期間絕不放寬法定資格或強制任命。
  if(interested.length===1&&s.opening&&s.grade>=3&&t-s.opening.since<6){
    const only=interested[0]
    const report=dossier(w,w.people[only.id],s,t,focus)
    if((!report.ability&&!report.file)||only.score<(s.grade>=5?7000:6500))return []
  }
  interested.sort((a,b)=>b.score-a.score||a.id-b.id)
  // 只有經資格、交流意願與原單位查核的在榜人選可供補提。另案占用在實際補提時再查。
  if(alternates&&w.player!==null)for(let i=3;i<interested.length;i++){
    if(interested[i].sponsor===w.player)alternates.push(interested[i])
  }
  return interested.slice(0,3)
}

// 二分圖最大匹配只做預警，不會在預測時任命、調整任期或消耗亂數。
export function matchPosts(rows:number[][]){
  const personToSeat=new Map<number,number>()
  const matched=new Set<number>()
  function augment(i:number,checked:Set<number>):boolean{
    for(const id of rows[i]){
      if(checked.has(id))continue
      checked.add(id)
      const prev=personToSeat.get(id)
      if(prev===undefined||augment(prev,checked)){
        personToSeat.set(id,i)
        return true
      }
    }
    return false
  }
  for(let i=0;i<rows.length;i++){
    const free=rows[i].find(id=>!personToSeat.has(id))
    if(free!==undefined){personToSeat.set(free,i);matched.add(i)}
    else if(augment(i,new Set()))matched.add(i)
  }
  return {matched,personToSeat}
}

export function gradeForecast(w:OfficeWorld,t:number,pressure:(id:number)=>number=()=>0,years=1):Supply{
  const then=t+24*years
  const ix=index(w),gaps:Supply['gaps']=[]
  const rule=currentRules(then)
  let demand=0,qualified=0,matched=0
  let extras:Seat[]=[]
  // 由高至低結算需求。上級人選留下的空缺一併放入下一級比對，同一人只屬於一個職級。
  for(let grade=ix.byGrade.length-1;grade>0;grade--){
    const seats=extras
    extras=[]
    for(const s of ix.byGrade[grade])if(s.person===null||w.people[s.person].retire<=then)seats.push(s)
    if(!seats.length)continue
    demand+=seats.length
    // 按地區、省份彙計缺額，另記須迴避的主官席。每人只需查現任地、成長地及交流範圍。
    const byPlace=new Uint32Array(regions.length),byProvince=new Uint32Array(regions.length)
    const leaders=new Uint32Array(regions.length)
    for(const s of seats){
      byPlace[s.place]++
      byProvince[province[s.place]]++
      if(rule.rotation&&s.chief&&local(s.place))leaders[s.place]++
    }
    function hasOpening(scope:Exchange['scope'],origin:number,home:number){
      if(byPlace[home]>leaders[home])return true
      // 成長地只剩須迴避的主官席時，仍可接任交流範圍內的其他缺額。
      if(scope==='all')return seats.length>byPlace[home]
      if(scope==='local')return origin!==home&&byPlace[origin]>0
      return byProvince[province[origin]]>(province[origin]===province[home]?byPlace[home]:0)
    }
    const generic=ix.byGrade[grade].find(a=>!a.party&&(!a.chief||!local(a.place)))
    const pools:Exchange[]=[]
    const near:number[][]=regions.map(()=>[])
    for(const old of ix.byGrade[grade-1]){
      const id=old.person
      if(id===null)continue
      // 夫妻的任職迴避隨地點、崗位改變，不能僅沿用代表席的結果。
      const spouses=w.spouse!==undefined&&(id===w.player||id===w.spouse)
      if(spouses||!generic?seats.every(s=>rejection(w,id,s.id,then)):rejection(w,id,generic.id,then))continue
      const p=w.people[id],origin=old.place,home=p.home,scope=exchangeScope(p,then,pressure(id))
      if(!hasOpening(scope,origin,home))continue
      near[origin].push(pools.length)
      pools.push({id,origin,home,scope})
    }
    qualified+=pools.length
    // 先嘗試產生完整的本地優先匹配，失敗才展開全部候選邊做增廣。
    const taken=new Set<number>()
    const fits=(id:number,s:Seat)=> (!s.party||partyReady(w.people[id],grade,then))&&!familyConflict(w,id,s,then)&&
      (id!==w.player||allowedDestination(w,s.place,then))
    function choices(s:Seat){
      const avoid=rule.rotation&&s.chief&&local(s.place)
      const candidates:number[]=[]
      for(const p of pools)if(reaches(p.scope,p.origin,p.home,s.place)&&(!avoid||p.home!==s.place)&&fits(p.id,s))candidates.push(p.id)
      return candidates
    }
    for(const s of seats){
      const avoid=rule.rotation&&s.chief&&local(s.place)
      const home=near[s.place].find(i=>!taken.has(pools[i].id)&&(!avoid||pools[i].home!==s.place)&&fits(pools[i].id,s))
      const p=home===undefined?pools.find(v=>reaches(v.scope,v.origin,v.home,s.place)&&(!avoid||v.home!==s.place)&&!taken.has(v.id)&&fits(v.id,s)):pools[home]
      if(!p)break
      taken.add(p.id)
    }
    if(taken.size!==seats.length){
      const result=matchPosts(seats.map(choices))
      taken.clear()
      for(const id of result.personToSeat.keys())taken.add(id)
      seats.forEach((s,i)=>{
        if(result.matched.has(i))return
        const group=gaps.find(g=>g.place===s.place&&g.grade===s.grade)
        if(group)group.count++
        else gaps.push({place:s.place,grade:s.grade,count:1})
      })
    }
    matched+=taken.size
    if(grade>1)for(const id of taken)extras.push(w.seats[w.people[id].seat!])
  }
  return {demand,qualified,matched,gaps}
}
export function mentor(w:OfficeWorld,p:Person,t:number){
  if(p.grade<1||p.seat===null)return
  // 同一地區只取下一級候選人，按實績降冪、編號升冪取一位，不建立完整排序。
  let target:Person|undefined
  for(const s of index(w).byPlaceGrade[w.seats[p.seat].place][p.grade-1]){
    if(s.person===null)continue
    const junior=w.people[s.person]
    if(junior.recommend||junior.id===w.player||conflicts(w,p.id,junior.id))continue
    if(target&&(target.merit>junior.merit||target.merit===junior.merit&&target.id<junior.id))continue
    if(boss(w,junior.id)===p)target=junior
  }
  if(!target)return
  target.recommend={at:t,by:p.id}
  link(w,p.id,target.id,'推薦','獲薦')
  target.training=Math.min(36,target.training+2)
  return target
}
