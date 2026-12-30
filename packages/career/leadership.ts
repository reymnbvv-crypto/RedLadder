import type {Action,Decision,Fact} from './api.ts'
import {type Game,enqueue,note} from './life.ts'
import {me,town,meet} from './society.ts'
import {conflicts,dutySeat,local,placeName,provincial,title,reviewOptions} from './officials.ts'
import {hasMeeting} from './council.ts'
import {agendaField} from './policy.ts'
import {alignment,recordTie} from './network.ts'
import {type Work,type Original,story,hiddenRisk,concern,topicOf,selectTopic,canDirect,operatives,localTeam,inOffice,handover,launch,mitigate,planCost,planDebt,responsibility,isRecused} from './works.ts'
import {limit,roll,ym} from './time.ts'
import topics from '../../data/scenarios/policy.json' with {type:'json'}
import stories from '../../data/scenarios/works.json' with {type:'json'}

type Instruction=Extract<Action,{type:'works'}>
const active=(g:Game,place:number)=>g.works.filter(v=>v.place===place&&!v.done)
const who=(g:Game,id:number)=>g.w.people[id]?.name??'暫缺'
const seatOf=(g:Game)=>dutySeat(g.w,me(g))!
function role(g:Game){
  if(me(g).supervision)return '紀檢監察分工，地方專案由原單位接辦'
  const a=seatOf(g)
  if(me(g).assignment)return '工作組調研，向接收單位建議'
  if(provincial(a.place))return a.chief?'統籌省直部門，協調各地執行':'彙整地市方案，擬具省直會簽意見'
  if(a.chief)return a.party?'召集班子定方向，政府負責執行':'編列預算提案，按班子意見執行'
  if(me(g).grade<(local(a.place)?2:4))return '核實現場，呈報建議'
  return a.committee?'代表分管部門參議':'擬訂部門方案，協調分工'
}
export function briefingAt(g:Game,place:number):Fact[]{
  const q=g.locals[place],rows=active(g,place)
  const result=[{label:'公開季報',value:'財力 '+q.budget+' · 債務 '+q.debt+' · 在辦 '+rows.length+' 件'}]
  const contact=g.circle.find(c=>c.times>0&&inOffice(g,c.id,place)&&c.id!==g.w.spouse)
  const v=rows.find(v=>v.warned)??rows[0]
  if(v&&contact)result.push({label:who(g,contact.id)+'轉述',value:story(v).name+(v.warned?'曾有異常，成因待查。':'尚在執行，未經交接核實。')})
  else if(v)result.push({label:'公示項目',value:story(v).name+' · 原定 '+ym(v.end)+' 驗收，內情待赴任查核。'})
  return result
}
export function assignmentReport(g:Game,place:number){
  return active(g,place).map(v=>({label:'交接 · '+story(v).name,value:'原議 '+who(g,v.author)+'，承辦 '+who(g,v.executor)+
    ' · 進度 '+v.progress+'% · 原借款 '+v.loan+(v.warned?' · 有異常紀錄':'')}))
}
function engage(g:Game,v:Work){
  return v.player??={from:g.w.t,role:role(g),marks:[]}
}
function minute(g:Game,v:Work,text:string,id?:number){
  engage(g,v).marks.push([g.w.t,text])
  note(g,'地方專案','「'+story(v).name+'」'+text,id)
}
export const submissionCost=(g:Game)=>seatOf(g).chief&&!me(g).assignment?8:4
function counsel(g:Game,i:number,serial:number){
  const place=town(g),q={...g.locals[place]},topic=topics[i],data=stories[topic.id as keyof typeof stories]
  const original:Original={serial,at:g.w.t,place,topic:i,seat:seatOf(g).id,local:q,fault:hiddenRisk(g,place,i)}
  const facts=[{label:'收文',value:ym(original.at)+' · 第 '+serial+' 號'},{label:'你的分工',value:role(g)},
    {label:'收文時現況',value:'財力 '+q.budget+' · 債務 '+q.debt+' · '+topic.risk},
    {label:'追蹤至',value:data.after+'，驗收兩年後回查'}]
  const a=seatOf(g),p=me(g)
  const tips=['先帶動就業，安全薄弱的地方工期吃緊','留時間把關，就業不足時難讓工人久等','分攤成本，民意低落時協調困難']
  facts.push({label:'基礎條件',value:'就業 '+q.work+' · 生態安全 '+q.safety+' · 民意 '+q.support})
  const sign=p.assignment||p.grade<(local(a.place)?2:4)?'呈報建議，須經主管簽發':a.chief&&a.party?'主持議案，協調相左立場':
    a.chief?'編列經費，承擔執行責任':'提請部門會簽，對口業務可增強執行'
  facts.push({label:'送議代價',value:sign+' · '+submissionCost(g)+' 精力'})
  const options:Decision['options']=data.plans.map((title,k)=>({id:'major-'+i+'-'+k+'-0',title,
    detail:tips[k]+'。擬支 '+planCost(k)+'、舉債 '+planDebt(k)+'。財力缺口轉借款，未獲過半支持須縮編。'}))
  options.push({id:'survey-'+i,title:'暫不表態，先查原件',detail:'精力須達 30。用一條調研線索與 5 精力，核實隱情後再選方案。'})
  g.agenda.push({kind:'重大卷宗',title:data.name,body:placeName(place,g.w.t)+' · '+data.issue,options,facts,original})
}
function decide(g:Game,original:Original,plan:number){
  const {place,topic:i}=original,checked=original.checked!==undefined
  const a=seatOf(g),p=me(g)
  const lead=localTeam(g,place).filter(b=>b!==p&&!conflicts(g.w,p.id,b.id))
    .sort((x,y)=>Number(y.field===topics[i].field)-Number(x.field===topics[i].field)||y.grade-x.grade)[0]
  const drafting=p.assignment||p.grade<(local(place)?2:4)
  const author=drafting?lead:p
  // 經辦意見先由上級簽發，主官則要通過集體討論。
  const signed=!drafting||checked||p.skill+alignment(g,lead.id)*5+(p.field===topics[i].field?10:0)>=
    36+roll(g.w.seed,i,g.w.t,390,45)
  const v=launch(g,place,i,author,signed?plan:1,original)
  const involvement=engage(g,v)
  involvement.proposed=plan;involvement.consulted=true
  if(checked){
    involvement.checked=original.checked
    involvement.marks.push([original.checked!,'查核第 '+original.serial+' 號原件 · '+concern(v)])
    v.quality+=4
  }
  const q=g.locals[place]
  v.quality+=Math.round(((v.plan===0?q.safety:v.plan===1?q.work:q.support)-55)/5)
  if(v.plan===1&&q.work<50)q.stability=limit(q.stability-4)
  if(!drafting&&a.field===topics[i].field)v.quality+=4
  if(g.energy<30)v.quality-=5
  g.energy-=submissionCost(g)
  const data=story(v)
  minute(g,v,(drafting?author.name+(signed?'採用建議。':'覆核後改按穩妥方案提案。'):'提案送議。')+
    '會簽 '+v.yes+'／'+v.total+' 支持，'+(v.yes*2<=v.total?'改按縮編方案。':'')+'核定「'+data.plans[v.plan]+'」，'+who(g,v.executor)+'經辦。')
}
function alert(g:Game,v:Work){
  const a=engage(g,v),d=story(v),here=canDirect(g,v,me(g))
  a.alert=g.w.t
  const warning=v.warned?'有異常報告':'進入中期查驗'
  const options:Decision['options']=[
    {id:'rectify-'+v.id,title:(here?'':'提請')+d.repair,detail:'追加 5 財力，不足舉債。工期延長一季，補救風險。耗 8 精力。'},
    {id:'convene-'+v.id,title:here?'由承辦召集協調':'整理證詞，請主管協調',detail:'短期減少用工，成效視承辦人的組織評價而定。耗 3 精力。'},
    {id:'retain-'+v.id,title:here?'維持原定期限':'按原案覆文',detail:'保住眼前進度和用工，已收到的警報與處置會一併存卷。'}
  ]
  if(here){
    const a=seatOf(g)
    if(a.chief&&a.party)options.unshift({id:'consult-'+v.id,title:'請班子逐一表態，爭取部門支援',
      detail:'耗 6 精力。支持者願意分攤，反對者多時只能維持原案，留下協商紀錄。'})
    else if(a.chief)options.unshift({id:'reserve-'+v.id,title:provincial(v.place)?'調整省直專項撥款':'調用預備費，增派現場人手',
      detail:'耗 6 精力和 8 財力，不延後驗收。'})
    else options.unshift({id:'technical-'+v.id,title:'以部門名義出具專項覆驗報告',detail:'耗 6 精力。對口經驗能抵銷更多施工風險。'})
  }
  if(a.checked===undefined)options.push({id:'auditwork-'+v.id,title:'請人覆核原始報告',
    detail:'精力須達 30。用 1 條調研線索、1 個時段和 5 精力，核實後再決定。'})
  enqueue(g,'中期查驗',d.name+' · '+warning,d.turn+' 原定採「'+d.plans[v.plan]+'」。'+(here?'你能主持調整。':'你可建議處置，由主管核定。'),options,
    [{label:'承辦',value:who(g,v.executor)+' · 進度 '+v.progress+'%'},{label:'財力',value:String(g.locals[v.place].budget)},
      {label:'查核',value:a.checked!==undefined?concern(v):'尚未查驗原件。'}])
}
// 閱卷期間仍能往來。畫面與提交共用此判斷，不把舊的禁用理由寫回原件。
function checkFile(g:Game,command:string,file?:Original,v?:Work){
  if(file){
    if(file.place!==town(g)||file.seat!==seatOf(g)?.id)return '分工已交接，請移交現任。'
    if(command==='major'&&g.energy<submissionCost(g))return '精力不足，無法送議。'
  }else{
    if(!v?.player||v.done!==undefined||v.response)return '案件已處理或已結束。'
    if(isRecused(g,me(g).id,v.id))return '已申報迴避，請退回辦公室。'
    if(v.place!==town(g))return '已無正式處置權。'
    if(['consult','reserve','technical'].includes(command)){
      const seat=seatOf(g)
      const role=seat?.chief?(seat.party?'consult':'reserve'):'technical'
      if(!canDirect(g,v,me(g))||role!==command)return '已無正式處置權。'
      if(command==='reserve'&&g.locals[v.place].budget<8)return '預備費不足'
    }
    const cost=command==='rectify'?8:command==='convene'?3:command==='retain'||command==='auditwork'?0:6
    if(g.energy<cost)return '精力不足'
  }
  if(command==='auditwork'||command==='survey'){
    if(file?.checked!==undefined||v?.player?.checked!==undefined)return '原件已核實'
    if(g.energy<30)return '過勞，無法查證（精力須達 30）'
    if(!g.insight)return '缺少調研線索'
    if(command==='auditwork'&&g.visits.length>=3)return '本期時段已用完'
  }
}
export function workDecision(g:Game,entry:Game['agenda'][number]):Decision{
  if(entry.kind!=='中期查驗'&&entry.kind!=='重大卷宗')return entry
  const {original,...visible}=entry
  const v=entry.kind==='中期查驗'?g.works[Number(entry.options[0].id.split('-')[1])]:undefined
  const options:Decision['options']=entry.options.map(o=>({
    ...o,disabled:checkFile(g,o.id.split('-')[0],original,v)
  }))
  if(options.every(o=>o.disabled))options.push({id:'return-file',title:'將來文退回辦公室',detail:'交回現任單位處理，不代簽也不動用經費。'})
  const facts=v?visible.facts.map(f=>f.label==='財力'?{...f,value:String(g.locals[v.place].budget)}:f):visible.facts
  return {...visible,options,facts}
}
export function answerWork(g:Game,id:string){
  const entry=g.agenda[0]
  if(!entry||entry.kind!=='中期查驗'&&entry.kind!=='重大卷宗')return false
  if(!workDecision(g,entry).options.some(o=>o.id===id&&!o.disabled))throw Error('案件條件已變，請重新核對。')
  if(id==='return-file'){
    note(g,'地方專案','「'+entry.title+'」已退回辦公室。')
    return true
  }
  const [command,key,k]=id.split('-'),i=Number(key)
  if(command==='auditwork'){
    const v=g.works[i],a=engage(g,v)
    g.insight--;g.energy-=5;g.visits.push(-1);a.checked=g.w.t;a.supervised=g.w.t;v.quality+=4
    minute(g,v,'覆核原件 · '+concern(v))
    alert(g,v)
    // 仍在同一份來文上決策，先於排隊等候的其他事項。
    g.agenda.splice(1,0,g.agenda.pop()!)
    return true
  }
  if(command==='survey'){
    const original={...entry.original!,checked:g.w.t}
    const data=stories[topics[original.topic].id as keyof typeof stories]
    const finding=original.fault?data.find:data.clear
    const options=entry.options.filter(o=>o.id.startsWith('major-')).map(o=>({...o,id:o.id.replace(/-0$/,'-1')}))
    const facts=[...entry.facts,{label:'查核筆錄',value:finding}]
    g.insight--;g.energy-=5
    g.agenda.splice(1,0,{...entry,original,options,facts})
    return true
  }
  if(command==='major'){decide(g,entry.original!,Number(k));return true}
  if(['consult','reserve','technical'].includes(command)){
    const v=g.works[i],p=v.player!
    p.supervised=g.w.t;g.energy-=6
    if(command==='reserve'){
      g.locals[v.place].budget-=8;v.cost+=8;v.quality+=12;v.response='修正'
      minute(g,v,'調用預備費 8 點，保留原定工期。')
    }else if(command==='consult'){
      const board=localTeam(g,v.place).filter(b=>b!==me(g)&&g.w.seats[b.seat!].committee&&
        !conflicts(g.w,b.id,me(g).id)&&!isRecused(g,b.id,v.id))
      const vote=board.filter(b=>b.trust+alignment(g,b.id)*8>roll(g.w.seed,b.id,v.id,378,95))
      const ok=vote.length*2>board.length
      mitigate(g,v,ok?'協調':'照舊')
      const text='部門支援 '+vote.length+'／'+board.length+'，'+(ok?'由各部門抽調人手。':'支持不足，維持原議。')
      for(const b of board)recordTie(g,b.id,'消息',story(v).name+(vote.includes(b)?' · 同意調度':' · 保留意見'))
      minute(g,v,text)
    }else{
      v.quality+=me(g).field===topicOf(v).field?14:6;v.response='協調'
      minute(g,v,'完成部門專項覆驗，送交主管備查。')
    }
    return true
  }
  if(!['rectify','convene','retain'].includes(command))return false
  const v=g.works[i],p=v.player!,mode=command==='rectify'?'修正':command==='convene'?'協調':'照舊'
  if(mode==='照舊'&&v.warned)p.ignored=true
  if(mode!=='照舊')p.supervised=g.w.t
  g.energy=limit(g.energy-(mode==='修正'?8:mode==='協調'?3:0))
  const adopted=canDirect(g,v,me(g))||p.checked!==undefined||me(g).trust>=roll(g.w.seed,v.id,g.w.t,381,85)
  if(!adopted&&mode!=='照舊')p.informed=g.w.t
  mitigate(g,v,adopted?mode:'照舊')
  minute(g,v,adopted?'中期決議 · '+v.response+'。':'意見已呈報，主管決定照舊。')
  return true
}
export function workStep(g:Game,last:number){
  const {w}=g,t=w.t,place=town(g),p=me(g)
  for(const v of g.works){
    if(!v.done&&p.supervision)continue
    if(v.done&&v.later!==undefined&&t>v.done+48)continue
    if(!v.done&&(v.manager===p.id||v.executor===p.id||v.place===place&&v.desk===p.seat)&&
       (place!==last||p.terms.at(-1)?.from===t))handover(g,v)
    if(!v.done&&isRecused(g,p.id,v.id))continue
    if(!v.player&&!v.done&&v.place===place&&v.manager===p.id&&v.chair!==p.id){
      const hand=engage(g,v)
      hand.marks.push([t,'接任監督，原決策仍按當時分工查對。'])
    }
    const a=v.player
    if(!a)continue
    if(place!==last&&v.place===last&&!v.done){
      a.marks.push([t,'離開原任地，交還監督權。'])
    }
    if(v.done){
      if(t===v.done){
        const result=responsibility(v)
        minute(g,v,(v.pass?'驗收通過':'未達標')+' · '+result+'。兩年後再查。')
        const colleague=w.people[v.executor]
        if(colleague&&colleague!==p&&!conflicts(w,p.id,colleague.id))
          recordTie(g,colleague.id,v.pass?'合作':'分歧',story(v).name+' · '+result)
      }else if(t===v.done+48)minute(g,v,'任後回查 · '+story(v).after+(v.later?'穩定，效益延續。':'出現缺口，地方負擔增加。'))
      continue
    }
    if(v.place!==place)continue
    const review=a.consulted&&a.assigned===undefined&&t>=v.from+18
    if(!v.response&&a.alert===undefined&&(v.warned||review||a.follow&&t>a.from)){
      alert(g,v)
      // 接任試玩先呈報指定事故，同一半月的家庭及其他來文仍按原順序等候。
      if(a.follow&&g.agenda.length>1)g.agenda.unshift(g.agenda.pop()!)
    }
  }
  if(p.supervision||g.agenda.length||w.offer||active(g,place).length>=4)return
  const count=g.works.filter(v=>v.player?.consulted).length
  if(g.projects.length<2*(count+1))return
  const i=selectTopic(g,place,p,true,agendaField(g))
  if(i!==undefined&&g.energy>=submissionCost(g))counsel(g,i,count+1)
}

function messenger(g:Game,v:Work){
  const p=me(g),x=v.player
  if(!x||v.place===town(g)||v.done)return
  const past=[x.assigned,v.executor,...g.circle.filter(c=>c.times>0).map(c=>c.id)]
  return past.flatMap(id=>id===undefined||!inOffice(g,id,v.place)||conflicts(g.w,p.id,id)||isRecused(g,id,v.id)?[]:[g.w.people[id]])
    .find(b=>b.grade<p.grade&&(x.assigned===b.id||g.circle.some(c=>c.id===b.id&&c.times>0)))
}
function effects(g:Game,v:Work,blocked:boolean){
  const p=me(g),here=town(g)===v.place,active=p.seat!==null&&!p.supervision&&!v.done&&!g.ended&&!isRecused(g,p.id,v.id)
  const direct=active&&here&&canDirect(g,v,p)
  const authority=direct&&v.manager===p.id
  const contact=active?messenger(g,v):undefined
  const candidates=direct?operatives(g,v,p).filter(b=>b.id!==v.executor):[]
  const commands:{mode:Instruction['mode'];label:string;cost:number;disabled?:string}[]=[]
  function action(mode:Instruction['mode'],label:string,cost:number,limit?:string){
    commands.push({mode,label,cost,disabled:blocked?'請先答覆辦公桌上的決定':g.visits.length>=3?'時段已滿':g.energy<cost?'精力不足':limit})
  }
  if(active&&here&&v.player?.checked===undefined)action('inspect','現場查核',6,g.energy<30?'過勞，先安排休養':undefined)
  if(direct){
    const changed=v.player?.ordered===g.w.t?'本期已調整分工，下半月可再議':undefined
    if(!authority||!v.player?.direct)action('direct','親自督辦',10,changed??(g.energy<30?'精力不足以親辦':undefined))
    if(candidates.length)action('assign','委派承辦',4,changed)
    if(authority&&v.player?.direct)action('release','交回日常督辦',2,changed)
  }
  if(contact&&!v.player?.advice){
    action('appeal','請舊部轉達風險',4)
    action('refer','向承辦引薦舊部',5,contact.id===v.executor?'舊部已是本案承辦人':undefined)
  }
  return {commands,candidates,contact}
}
export function workAction(g:Game,a:Instruction,blocked:boolean){
  const v=g.works[a.id]
  if(!v)throw Error('查無專案。')
  const {commands,candidates,contact}=effects(g,v,blocked),action=commands.find(row=>row.mode===a.mode)
  if(!action||action.disabled)throw Error(action?.disabled??'已無權辦理此案。')
  const b=candidates.find(r=>r.id===a.person)
  if(a.mode==='assign'?!b:a.person!==undefined)throw Error('請核對現任、分工和迴避規定。')
  const p=me(g),x=engage(g,v),{w}=g,t=w.t
  g.energy-=action.cost;g.visits.push(-1)
  if(a.mode==='appeal'||a.mode==='refer'){
    const other=contact!,pass=other.trust+alignment(g,other.id)*10+(other.goal==='安穩任滿'?-12:0)>roll(w.seed,other.id,v.id,395,101)
    const intro=a.mode==='refer'
    x.advice=other.name+(pass?intro?'接受引薦，協助承辦核對清單。':'願意轉呈意見，現任同意複核。':'婉拒過問，交由現任處理。')
    if(pass){
      v.quality+=intro&&other.field===topicOf(v).field?9:5
      if(intro&&w.people[v.executor]){
        other.links.push([t,'共事',v.executor]);w.people[v.executor].links.push([t,'共事',other.id])
      }
    }
    recordTie(g,other.id,pass?intro?'引薦':'合作':'分歧',x.advice)
    minute(g,v,x.advice,other.id)
    return
  }
  if(a.mode==='inspect'){
    x.checked=t;x.supervised=t;v.quality+=4
    minute(g,v,'現場查核 · '+concern(v));return
  }
  x.ordered=t
  if(a.mode==='release'){
    x.direct=false;x.supervised=t
    minute(g,v,'例行進度交回承辦，重大異常仍須上報。');return
  }
  v.manager=p.id;v.desk=p.seat!
  x.direct=a.mode==='direct'
  if(b){
    v.executor=b.id;x.assigned=b.id;x.staffed=t
    delete x.supervised
    x.badFit=b.field!==topicOf(v).field&&b.skill<65
    if(g.energy<30)v.quality-=4
    meet(g,b.id,'專案承辦',2)
    recordTie(g,b.id,'共事',story(v).name+' · 領受委派，尚待驗收')
    minute(g,v,'委派'+b.name+'承辦，例行進度由其負責，重大異常請示。',b.id)
  }else{
    x.supervised=t
    if(!x.led)v.quality+=p.skill>=70?7:4
    x.led=true
    minute(g,v,'親自督辦，每季另占一個時段和 4 精力。')
  }
  ;(v.transfers??=[]).push([t,v.manager,v.executor])
}
export function supervise(g:Game,t:number){
  if(me(g).supervision)return
  if(t%6!==0)return
  for(const v of active(g,town(g))){
    if(v.manager!==g.w.player||!v.player?.direct||!canDirect(g,v,me(g)))continue
    if(g.visits.length>=3||g.energy<12){v.quality-=3;note(g,'督辦',story(v).name+'未能按時到場，進度查驗打折。');continue}
    g.visits.push(-1);g.energy-=4
    v.quality+=g.energy>=30?3:1
    v.player.supervised=t
  }
}
function card(g:Game,v:Work,blocked:boolean){
  const {w}=g,x=v.player,d=story(v),{commands,contact,candidates}=effects(g,v,blocked)
  const history:Fact[]=[{label:ym(v.from)+' 原議',value:who(g,v.author)+'提出 · '+d.plans[v.plan]+'，會簽 '+v.yes+'／'+v.total+
    (v.opposed!==undefined?'，'+who(g,v.opposed)+'保留意見':'')+'。原主管 '+who(g,v.chair)+'，原承辦 '+who(g,v.original)+'。'}]
  for(const [at,owner,person] of v.transfers??[])history.push({label:ym(at)+' 交接',value:who(g,owner)+'監督，'+who(g,person)+'承辦。'})
  if(v.warned)history.push({label:ym(v.warned)+' 異常報告',value:d.turn+' · '+(v.response??'待處理')})
  for(const [at,text] of x?.marks??[])history.push({label:ym(at)+' 經手',value:text})
  if(v.done&&!x)history.push({label:ym(v.done)+' 驗收',value:v.pass?'達標':'未達標'})
  if(v.later!==undefined&&!x)history.push({label:ym(v.done!+48)+' 回查',value:d.after+(v.later?'穩定':'出現缺口')})
  history.sort((a,b)=>a.label.slice(0,7).localeCompare(b.label.slice(0,7)))
  return {id:v.id,title:d.name,place:placeName(v.place,w.t),field:topicOf(v).field,issue:d.issue,progress:v.progress,
    status:v.done?v.pass?'驗收通過':'未達標':v.warned&&!v.response?'異常待處理':v.place!==town(g)?'原任地':v.manager===w.player&&x?.direct?'親辦':x?.assigned===v.executor&&x?'委派':'執行中',
    facts:[{label:'核定',value:d.plans[v.plan]+' · 累計支出 '+v.cost+'，借款 '+v.loan},
      {label:'分工',value:who(g,v.manager)+'監督，'+who(g,v.executor)+'承辦'},
      {label:v.done?'任後回查':'預定驗收',value:v.done?ym(v.done+48)+' · '+d.after:ym(v.end)},
      {label:'查核',value:x?.checked!==undefined?concern(v):v.done?'以驗收紀錄為準':'尚未查核'},
      {label:'你的職權',value:v.done?'已結案':isRecused(g,me(g).id,v.id)?'已申報迴避，本案轉交其他人處理':v.place!==town(g)?contact?'僅可請'+contact.name+'協助，對方可婉拒':'已離任，無可聯絡的舊部':
        canDirect(g,v,me(g))?'可調度本案人手，依選人和監督紀錄追責':'可協助查證，由主管決定分工'}],
    history,commands,people:candidates.map(b=>({id:b.id,name:b.name,detail:title(w.seats[b.seat!],w.t)+' · '+
      (b.field===topicOf(v).field?'專業對口':b.skill>=65?'有跨線經驗':'需加強覆核')+(alignment(g,b.id)>0?' · 曾有合作':'')}))}
}
export function regionView(g:Game,hasDecision=false){
  const place=town(g),rows=g.works.filter(v=>v.place===place||v.player),open=rows.filter(v=>!v.done)
  const closed=rows.filter(v=>v.done&&(v.player||v.place===place)).reverse()
  const blocked=hasDecision||!!me(g).supervision||!!g.agenda.length||!!g.w.offer||!!reviewOptions(g.w).length||hasMeeting(g.w)
  return {role:g.ended||me(g).seat===null?'已離任':role(g),total:open.length,major:g.works.filter(v=>v.player?.consulted).length,daily:g.projects.length,
    cards:[...open.reverse(),...closed].map(v=>card(g,v,blocked))}
}
export type RegionView=ReturnType<typeof regionView>
