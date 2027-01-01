import {balance,civicLabels,type Action,type Decision,type Fact,type Option} from './api.ts'
import {type Game,enqueue,note} from './life.ts'
import {me,town,meet,civicTrend,type Civic} from './society.ts'
import {conflicts,dutySeat,isCentral,local,placeName,provincial,title,reviewOptions} from './officials.ts'
import {hasMeeting} from './council.ts'
import {personalView} from './blocs.ts'
import {agendaField} from './policy.ts'
import {alignment,recordTie} from './network.ts'
import {type Work,type Original,story,hiddenRisk,concern,topicOf,selectTopic,canDirect,operatives,localTeam,inOffice,handover,launch,mitigate,planCost,planDebt,planEffect,fundingText,rectificationCost,responsibility,isRecused,workOffice,workFunds} from './works.ts'
import {limit,roll,ym} from './time.ts'
import {acknowledgeWarning,backupService,siteDecision,siteManager,earlierWarning,respondToRecall,retainService,rescue,responseFees} from './workRisk.ts'
import {money} from './family.ts'
import {knownOriginal,officer,record,tenure} from './events.ts'
import {mayServe,mayVote} from './officials/model.ts'
import {businessExcluded,relatedOfficer} from './interests.ts'
import topics from '../../data/scenarios/policy.json' with {type:'json'}
import stories from '../../data/scenarios/works.json' with {type:'json'}

type Instruction=Extract<Action,{type:'works'}>
const active=(g:Game,place:number)=>g.works.filter(v=>v.place===place&&!v.done)
const who=(g:Game,id:number)=>g.w.people[id]?.name??'暫缺'
const seatOf=(g:Game)=>dutySeat(g.w,me(g))!
// 情境只給既有辦理權和一件具體隱患。沿用預算、承包、簽收和一般生涯的交接決定。
export function stageHazard(g:Game){
  const t=g.w.t,p=me(g),place=town(g),topic=topics.findIndex(a=>a.id==='water')
  const v=launch(g,place,topic,p,2,{serial:1,at:t,place,topic,seat:p.seat!,local:{...g.locals[place]},fault:true})
  const d=story(v)
  v.warned=t
  v.player={from:t,role:'主責縣長',follow:true,marks:[[t,'簽收下游反映，查驗待辦。']]}
  const warning=acknowledgeWarning(g,v,p.id)
  if(!warning||!v.contract)throw Error('試玩標段缺少合約或承辦席位。')
  const text=d.issue+' '+g.book.facts[warning].text
  note(g,'情境試玩',text)
  enqueue(g,'交接','下游的停水通知',text+' 下半月決定是否停工複驗。完工後仍須追蹤實際運轉情形。',[
    {id:'ack',title:'調閱工程清冊',detail:'可在辦公桌存檔，比較停工與先行使用的結果。'}
  ],[{key:'authority',label:'主責',value:placeName(place,t)+' · '+title(seatOf(g),t)},
    {key:'contract',section:'attachment',label:'標段',value:g.book.facts[v.contract.source].text},
    {key:'plan',label:'原議',value:d.plans[v.plan]},{key:'budget',label:civicLabels.budget,value:g.locals[place].budget+' 點'}])
}
function role(g:Game){
  if(me(g).supervision)return '紀檢監察分工，地方專案由原單位接辦'
  const a=seatOf(g)
  if(me(g).assignment)return '工作組調研，向接收單位建議'
  if(isCentral(a.place))return '依機關職掌協調地方與對口部門'
  if(provincial(a.place))return a.chief?'統籌省直部門，協調各地執行':'彙整地市方案，擬具省直會簽意見'
  if(a.chief)return a.party?'召集班子定方向，政府負責執行':'編列預算提案，按班子意見執行'
  if(me(g).grade<(local(a.place)?2:4))return '核實現場，呈報建議'
  return a.committee?'代表分管部門參議':'擬訂部門方案，協調分工'
}
export function briefingAt(g:Game,place:number):Fact[]{
  const q=g.locals[place],rows=active(g,place)
  const result:Fact[]=[{key:'quarterly',section:'attachment',label:'公開季報',value:'地方財力 '+q.budget+' 點 · 地方債務 '+q.debt+' 點 · 在辦 '+rows.length+' 件'}]
  const contact=g.circle.find(c=>c.times>0&&inOffice(g,c.id,place)&&c.id!==g.w.spouse)
  const v=rows.find(v=>v.warned)??rows[0]
  if(v&&contact)result.push({key:'hearsay',section:'position',label:who(g,contact.id)+'轉述',value:story(v).name+(v.warned?'曾有異常，成因待查。':'尚在執行，未經交接核實。')})
  else if(v)result.push({key:'public_project',label:'公示項目',value:story(v).name+' · 原定 '+ym(v.end)+' 驗收，內情待赴任查核。'})
  return result
}
export function assignmentReport(g:Game,place:number):Fact[]{
  return active(g,place).map(v=>({key:'assigned_project',section:v.warned?'basis':'attachment',
    label:'交接 · '+story(v).name,value:'原議 '+who(g,v.author)+'，承辦 '+who(g,v.executor)+
    ' · 進度 '+v.progress+'% · 累計借款 '+v.loan+' 點'+(v.warned?' · 有異常紀錄':'')}))
}
function engage(g:Game,v:Work){
  return v.player??={from:g.w.t,role:role(g),marks:[]}
}
function minute(g:Game,v:Work,text:string,id?:number){
  engage(g,v).marks.push([g.w.t,text])
  note(g,'地方專案','「'+story(v).name+'」'+text,id)
}
export const submissionCost=(g:Game)=>seatOf(g).chief&&!me(g).assignment?8:4
// 一般承辦人向在任主管送議，交流人員只能經帶教席。重讀來文不會把另一任視為原簽發人。
function authorOf(g:Game,i:number){
  const p=me(g),place=town(g),{w}=g
  const team=localTeam(g,place).filter(b=>b!==p&&!conflicts(w,p.id,b.id))
  if(w.national){
    const official=workOffice(g,p,place)
    if(!official||!team.length||!workFunds(g,p.id,place)||businessExcluded(g,p.id,place,topics[i].field))return
    if(p.assignment)return official
  }
  if(!p.assignment&&p.grade>=(local(place)?2:4))return p
  return team.filter(b=>!w.national||b.grade>p.grade)
    .sort((x,y)=>Number(y.field===topics[i].field)-Number(x.field===topics[i].field)||y.grade-x.grade)[0]
}
function sameTerm(prior:ReturnType<typeof tenure>,now:ReturnType<typeof tenure>){
  return prior&&now&&prior.holder===now.holder&&prior.seat===now.seat&&prior.from===now.from&&
    prior.region===now.region&&prior.tour===now.tour
}
function reviewOfficer(g:Game,v:Work){
  const p=me(g),office=workOffice(g,p,v.place)
  if(!office||isRecused(g,p.id,v.id)||isRecused(g,office.id,v.id))return
  if(canDirect(g,v,p))return p
  // 協辦的意見須交給現任主責人，空缺時不能以舊承辦人名義逕行修正。
  const lead=g.w.people[v.manager]
  if(!lead||lead===p||!inOffice(g,lead.id,v.place)||isRecused(g,lead.id,v.id)||conflicts(g.w,p.id,lead.id)||
     lead.seat!==v.desk&&!canDirect(g,v,lead))return
  return lead
}
function counsel(g:Game,i:number,serial:number){
  const place=town(g),q={...g.locals[place]},topic=topics[i],data=stories[topic.id as keyof typeof stories]
  const author=authorOf(g,i)
  if(!author)return
  const original:Original={serial,at:g.w.t,place,topic:i,seat:seatOf(g).id,local:q,fault:hiddenRisk(g,place,i)}
  const facts:Fact[]=[
    {key:'received',section:'attachment',label:'收文',value:ym(original.at)+' · 第 '+serial+' 號'},
    {key:'authority',label:'你的分工',value:role(g)},
    {key:'resources',label:'收文時現況',value:'地方財力 '+q.budget+' 點 · 地方債務 '+q.debt+' 點 · '+topic.risk},
    {key:'follow_up',label:'追蹤至',value:data.after+'，驗收兩年後回查'}]
  const a=seatOf(g),p=me(g)
  const tips=['先帶動就業，安全薄弱的地方工期吃緊','留時間把關，就業不足時難讓工人久等','分攤成本，民意低落時協調困難']
  facts.push({key:'conditions',label:'基礎條件',value:'就業 '+q.work+' · 生態安全 '+q.safety+' · 民意支持 '+q.support})
  const sign=p.assignment||p.grade<(local(a.place)?2:4)?'呈報建議，須經主管簽發':a.chief&&a.party?'主持議案，協調相左立場':
    a.chief?'編列經費，承擔執行責任':'提請部門會簽，對口業務可增強執行'
  facts.push({key:'submission',label:'送議程序',value:sign+(g.w.national&&author!==p?'（'+author.name+'）':'')})
  facts.push({key:'vote',label:'核定條件',value:'地方財力缺口轉借款。主管可改案，會簽未過半須調整方案。'})
  const options:Decision['options']=data.plans.map((title,k)=>({id:'major-'+i+'-'+k+'-0',title,
    detail:('byPlan' in data?data.byPlan[k].tip:tips[k])+'。'}))
  options.push({id:'survey-'+i,title:'暫不表態，先查原件',detail:'精力須達 30 點。核實隱情後再選方案。'})
  g.agenda.push({kind:'重大卷宗',title:data.name,body:placeName(place,g.w.t)+' · '+data.issue,options,facts,original})
  if(g.w.national){
    const d=g.agenda.at(-1)!
    d.assigned=tenure(g.w,p)
    d.approval=tenure(g.w,author)
  }
}
function decide(g:Game,original:Original,plan:number){
  const {place,topic:i}=original,checked=original.checked!==undefined
  const a=seatOf(g),p=me(g)
  const author=authorOf(g,i)
  if(!author)throw Error('工程送議分工或簽發人已變。')
  const drafting=author!==p
  // 經辦意見先由上級簽發，主官則要通過集體討論。
  const signed=!drafting||checked||p.skill+alignment(g,author.id)*5+(p.field===topics[i].field?10:0)>=
    36+roll(g.w.seed,i,g.w.t,390,45)
  const before={...g.locals[place]},energy=g.energy
  const v=launch(g,place,i,author,signed?plan:1,original)
  if(g.w.national&&drafting){
    const actors=[officer(p.id),officer(author.id)],at=g.w.t,id='work-'+v.id+'/proposal'
    record(g,{id,at,kind:'工程建議',work:v.id,subject:p.id,actors,office:tenure(g.w,p),
      text:p.name+'提報「'+story(v).name+'」，建議採用「'+story(v).plans[plan]+'」。'},actors)
    record(g,{id:id+'/approval',at,kind:'工程送議',work:v.id,subject:author.id,actors,office:tenure(g.w,author),links:[id],
      text:author.name+(signed?'採納建議':'調整方案')+'後簽發，會商核定「'+story(v).plans[v.plan]+'」。'},actors)
  }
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
  const data=story(v),metric=planEffect(before,v.plan).metric
  const receipt=[balance('精力',energy,g.energy),fundingText(before,planCost(v.plan),planDebt(v.plan)),
    balance(civicLabels[metric],before[metric],q[metric])]
  if(q.stability!==before.stability)receipt.push(balance(civicLabels.stability,before.stability,q.stability))
  minute(g,v,(drafting?author.name+(signed?'採用建議。':'覆核後改按穩妥方案提案。'):'提案送議。')+
    '會簽 '+v.yes+'／'+v.total+' 支持，'+(v.yes*2<=v.total?'改按縮編方案。':'')+'核定「'+data.plans[v.plan]+'」，'+who(g,v.executor)+'經辦。'+receipt.join(' · ')+'。')
}
function alert(g:Game,v:Work){
  const reviewer=g.w.national?reviewOfficer(g,v):undefined
  if(g.w.national&&!reviewer)return
  const a=engage(g,v),d=story(v),here=canDirect(g,v,me(g))
  if(here)acknowledgeWarning(g,v,me(g).id)
  a.alert=g.w.t
  const warning=v.warned?'有異常報告':'進入中期查驗'
  const grain=topicOf(v).id==='grain'
  const options:Decision['options']=[
    {id:'rectify-'+v.id,title:(here?'':'提請')+d.repair,detail:(here?'':'如獲採納，')+(grain?'先補足口糧，種穀留作春播。查驗延後一季。':'工期延長一季，補救風險。')},
    {id:'convene-'+v.id,title:here?'由承辦召集協調':'整理證詞，請主管協調',detail:'短期減少用工，成效視承辦人的組織評價而定。'},
    {id:'retain-'+v.id,title:here?'維持原定期限':'按原案覆文',detail:'保住眼前進度和用工，已收到的警報與處置會一併存卷。',
      ...(v.contract&&v.warned?{risk:(here?'你將批准':'若建議獲採，主管將批准')+'先行使用，複驗前可能帶險運轉。'}:{}),
      ...(v.contract&&v.warned&&here?{confirm:'警報已簽收。複驗前先行使用可能造成事故，放行決定會留在工程原卷。'}:{})}
  ]
  if(here){
    const a=seatOf(g)
    if(a.chief&&a.party)options.unshift({id:'consult-'+v.id,title:'請班子逐一表態，爭取部門支援',
      detail:'支持者願意分攤，留下協商紀錄。',risk:'未過半數只能維持原案。'})
    else if(a.chief)options.unshift({id:'reserve-'+v.id,title:provincial(v.place)?'調整省直專項撥款':'調用預備費，增派現場人手',
      detail:'增派人手，不延後驗收。'})
    else options.unshift({id:'technical-'+v.id,title:'以部門名義出具專項覆驗報告',detail:grain?'請熟悉糧務的人核對出庫單與各戶實領數。':'對口經驗能抵銷更多施工風險。'})
  }
  if(a.checked===undefined)options.push({id:'auditwork-'+v.id,title:'請人覆核原始報告',
    detail:'精力須達 30 點。核實後再決定。'})
  enqueue(g,'中期查驗',d.name+' · '+warning,d.turn+' 原定採「'+d.plans[v.plan]+'」。'+(here?'你能主持調整。':'你可建議處置，由主管核定。'),options,
    [{key:'lead',section:'position',label:'承辦',value:who(g,v.executor)+' · 進度 '+v.progress+'%'},
      {key:'budget',label:civicLabels.budget,value:g.locals[v.place].budget+' 點'},
      {key:'inspection',label:'查核',value:a.checked!==undefined?concern(v):'尚未查驗原件。'}])
  if(reviewer){
    const d=g.agenda.at(-1)!
    d.assigned=tenure(g.w,me(g))
    d.approval=tenure(g.w,reviewer)
    // 帶教人轉呈意見，主責人決定是否採納。兩席分屬不同人時均須核對原任期。
    if(me(g).assignment)a.reviewHost=tenure(g.w,workOffice(g,me(g),v.place)!)
  }
  return true
}
// 閱卷期間仍能往來。畫面與提交共用此判斷，不把舊的禁用理由寫回原件。
function checkFile(g:Game,command:string,file?:Original,v?:Work){
  const p=me(g)
  if(p.seat===null||p.supervision||!mayServe(p,g.w.t))return '現已無權辦理，請移交現任。'
  if(file){
    if(file.place!==town(g)||file.seat!==seatOf(g)?.id)return '分工已交接，請移交現任。'
    if(businessExcluded(g,p.id,file.place,topics[file.topic].field))return '業務已申報迴避，請退回辦公室。'
    if(command==='major'&&g.energy<submissionCost(g))return '精力不足，無法送議。'
  }else{
    if(!v?.player||v.done!==undefined||v.response)return '案件已處理或已結束。'
    if(isRecused(g,me(g).id,v.id))return '已申報迴避，請退回辦公室。'
    if(v.place!==town(g))return '已無正式處置權。'
    if((command==='rectify'||command==='reserve')&&!workFunds(g,p.id,v.place))return '財政分工已移交。'
    if(['consult','reserve','technical'].includes(command)){
      const seat=seatOf(g)
      const role=seat?.chief?(seat.party?'consult':'reserve'):'technical'
      if(!canDirect(g,v,me(g))||role!==command)return '已無正式處置權。'
      if(command==='reserve'&&g.locals[v.place].budget<8)return '預備費不足'
    }
    if(command!=='auditwork'&&g.energy<reviewEnergy(command))return '精力不足'
  }
  if(command==='auditwork'||command==='survey'){
    if(file?.checked!==undefined||v?.player?.checked!==undefined)return '原件已核實'
    if(g.energy<30)return '過勞，無法查證（精力須達 30）'
    if(!g.insight)return '缺少調研線索'
    if(command==='auditwork'&&g.visits.length>=3)return '本期時段已用完'
  }
}
const reviewEnergy=(command:string)=>command==='rectify'?8:command==='convene'?3:command==='retain'?0:command==='auditwork'?5:6
const energyCost=(g:Game,n:number)=>g.energy<n?'需精力 '+n+' 點':balance('精力',g.energy,g.energy-n)
const workTrend=(q:Civic,key:keyof Civic,delta:number)=>civicTrend(key,q[key],limit(q[key]+delta))
// 原件記錄收件當時的情形。重讀時僅用現有公開指標和本人的權限估算，既不預投票也不預判採納。
function workTerms(g:Game,o:Option,original?:Original,v?:Work):Option{
  const [command,,slot]=o.id.split('-')
  const disabled=checkFile(g,command,original,v)
  if(command==='survey'||command==='auditwork'){
    const slots=command==='auditwork'?' · 時段 −1':''
    return {...o,disabled,cost:energyCost(g,5)+' · 調研線索 −1'+slots}
  }
  if(original&&command==='major'){
    if(!seatOf(g)||original.place!==town(g)||original.seat!==seatOf(g).id)return {...o,disabled}
    const q=g.locals[original.place],plan=Number(slot),{metric,target}=planEffect(q,plan)
    const cost=energyCost(g,submissionCost(g))+' · 按原案核准後 '+fundingText(q,planCost(plan),planDebt(plan))
    const forecast='按原案 '+civicTrend(metric,q[metric],target)+
      (plan===1&&q.work<50?' · '+workTrend(q,'stability',-4):'')
    return {...o,cost,forecast,disabled,...(g.energy<30?{risk:'精力不足 30 點，送議品質受影響。'}:{})}
  }
  if(!v||v.place!==town(g))return {...o,disabled}
  const q=g.locals[v.place],direct=canDirect(g,v,me(g))
  const terms=[reviewEnergy(command)?energyCost(g,reviewEnergy(command)):'']
  let forecast:string|undefined
  if(command==='rectify')terms.push((direct?'':'採納後 ')+fundingText(q,rectificationCost))
  if(command==='reserve')terms.push(q.budget>=8?fundingText(q,8):'需地方財力 8 點')
  if(command==='convene')forecast=(direct?'':'採納後 ')+workTrend(q,'work',-1)
  if(command==='retain')forecast=workTrend(q,'work',2)
  if(command==='consult')forecast='過半 '+workTrend(q,'work',-1)+' · 未過半 '+workTrend(q,'work',2)
  const cost=terms.filter(Boolean).join(' · ')
  return {...o,disabled,...(cost?{cost}:{}),...(forecast?{forecast}:{})}
}
export function workDecision(g:Game,entry:Game['agenda'][number]):Decision{
  if(entry.kind==='舊案回訪')return revisitDecision(g,entry)
  if(entry.kind!=='中期查驗'&&entry.kind!=='重大卷宗')return entry
  const {original,assigned,approval,...visible}=entry
  const v=entry.kind==='中期查驗'?g.works[Number(entry.options[0].id.split('-')[1])]:undefined
  const current=g.w.national&&(original?authorOf(g,original.topic):v&&reviewOfficer(g,v))
  const host=v&&me(g).assignment&&workOffice(g,me(g),v.place)
  const stale=g.w.national&&(!current||!sameTerm(assigned,tenure(g.w,me(g)))||!sameTerm(approval,tenure(g.w,current))||
    host&&!sameTerm(v?.player?.reviewHost,tenure(g.w,host)))
  const options=entry.options.map(o=>stale?{...o,disabled:'本案須迴避或分工已交接，已無正式處置權。'}:workTerms(g,o,original,v))
  if(options.every(o=>o.disabled))options.push({id:'return-file',title:'將來文退回辦公室',detail:'交回現任單位處理，不代簽也不動用經費。'})
  const facts=v&&!stale?visible.facts.map(f=>f.key==='budget'?{...f,value:g.locals[v.place].budget+' 點'}:f):visible.facts
  return {...visible,options,facts}
}
export function answerWork(g:Game,id:string){
  const entry=g.agenda[0]
  if(!entry||entry.kind!=='中期查驗'&&entry.kind!=='重大卷宗'&&entry.kind!=='舊案回訪')return false
  if(!workDecision(g,entry).options.some(o=>o.id===id&&!o.disabled))throw Error('案件條件已變，請重新核對。')
  if(id==='return-file'){
    note(g,'地方專案','「'+entry.title+'」已退回辦公室。')
    return true
  }
  const [command,key,k]=id.split('-'),i=Number(key)
  if(entry.kind==='舊案回訪'){
    const v=g.works[i],c=v.contract!
    let message:string
    if(command==='sendcopy'||command==='archivecopy'){
      respondToRecall(g,v,command==='sendcopy')
      message=command==='sendcopy'?'送交本人當年簽收的警報原件，已請現任單位複驗。':'答覆由現任單位查檔，未另附文件。'
    }else if(command==='rescue'||command==='relief'){
      rescue(g,v,command==='rescue')
      message=g.book.facts[c.damage!.rescue!].text
    }else{
      retainService(g,v,command==='maintain'?'停用檢修':command==='restrict'?'限制使用':'維持運轉')
      message=g.book.facts[c.service!.source].text
    }
    minute(g,v,message)
    return true
  }
  if(command==='auditwork'){
    const v=g.works[i],a=engage(g,v)
    g.insight--;g.energy-=5;g.visits.push(-1);a.checked=g.w.t;a.supervised=g.w.t;v.quality+=4
    minute(g,v,'覆核原件 · '+concern(v)+' 用去 1 條調研線索、1 個時段、5 點精力。')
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
    const facts=[...entry.facts,{key:'finding',label:'查核筆錄',value:finding},
      {key:'survey',label:'已用',value:'查核原件已用 1 條調研線索、5 點精力。'}]
    g.insight--;g.energy-=5
    g.agenda.splice(1,0,{...entry,original,options,facts})
    return true
  }
  if(command==='major'){decide(g,entry.original!,Number(k));return true}
  if(['consult','reserve','technical'].includes(command)){
    const v=g.works[i],p=v.player!
    p.supervised=g.w.t;g.energy-=reviewEnergy(command)
    if(command==='reserve'){
      g.locals[v.place].budget-=8;v.cost+=8;v.quality+=12;v.response='修正'
      minute(g,v,'調用預備費，保留原定工期。'+balance(civicLabels.budget,g.locals[v.place].budget+8,g.locals[v.place].budget)+'，用去 6 點精力。')
    }else if(command==='consult'){
      const board=localTeam(g,v.place).filter(b=>b!==me(g)&&g.w.seats[b.seat!].committee&&
        !conflicts(g.w,b.id,me(g).id)&&!isRecused(g,b.id,v.id)&&
        (!g.w.national||mayVote(b,g.w.t)&&!relatedOfficer(g,b.id,me(g).id)))
      const vote=board.filter(b=>b.trust+alignment(g,b.id)*8+
        personalView(g,b.id,me(g).id)*10>roll(g.w.seed,b.id,v.id,378,95))
      const ok=vote.length*2>board.length
      const jobs=g.locals[v.place].work
      mitigate(g,v,ok?'協調':'照舊',me(g).id)
      const text='部門支援 '+vote.length+'／'+board.length+'，'+(ok?'由各部門抽調人手。':'支持不足，維持原議。')
      for(const b of board)recordTie(g,b.id,'消息',story(v).name+(vote.includes(b)?' · 同意調度':' · 保留意見'))
      minute(g,v,text+balance(civicLabels.work,jobs,g.locals[v.place].work)+'，用去 6 點精力。')
    }else{
      v.quality+=me(g).field===topicOf(v).field?14:6;v.response='協調'
      minute(g,v,'完成部門專項覆驗，送交主管備查。用去 6 點精力。')
    }
    if(command!=='consult')siteDecision(g,v,me(g).id)
    return true
  }
  if(!['rectify','convene','retain'].includes(command))return false
  const v=g.works[i],p=v.player!,mode=command==='rectify'?'修正':command==='convene'?'協調':'照舊'
  const direct=canDirect(g,v,me(g))
  if(mode==='照舊'&&v.warned&&direct)p.ignored=true
  if(mode!=='照舊')p.supervised=g.w.t
  const before={...g.locals[v.place]},cost=reviewEnergy(command)
  g.energy=limit(g.energy-cost)
  const adopted=direct||p.checked!==undefined||me(g).trust>=roll(g.w.seed,v.id,g.w.t,381,85)
  if(!adopted&&mode!=='照舊')p.informed=g.w.t
  mitigate(g,v,adopted?mode:'照舊',direct?me(g).id:v.manager)
  const report=adopted?'中期決議 · '+v.response+'。':'意見已呈報，主管決定照舊。'
  const outcome=v.response==='修正'?fundingText(before,rectificationCost):balance(civicLabels.work,before.work,g.locals[v.place].work)
  minute(g,v,report+outcome+'。'+(cost?'用去 '+cost+' 點精力。':''))
  return true
}
function revisitDecision(g:Game,{assigned,...entry}:Game['agenda'][number]):Decision{
  const v=g.works[Number(entry.options[0].id.split('-')[1])],p=me(g),c=v?.contract
  const copy=entry.options[0].id.startsWith('sendcopy-'),aid=entry.options[0].id.startsWith('rescue-')
  const pending=aid?c?.damage?.at===g.w.t&&!c.damage.rescue:c?.recall===g.w.t&&!c.service
  const current=!!c&&siteManager(g,v)?.id===p.id
  const valid=pending&&(copy?!current&&!!earlierWarning(g,v,p):current&&(!g.w.national||sameTerm(assigned,tenure(g.w,p))))
  if(valid){
    const q=g.locals[v.place]
    return {...entry,options:entry.options.map(o=>{
      const cmd=o.id.split('-')[0]
      if(cmd==='rescue')return {...o,cost:fundingText(q,responseFees.rescue),
        forecast:workTrend(q,'support',4)+' · '+workTrend(q,'stability',3)}
      if(cmd==='maintain')return {...o,cost:fundingText(q,responseFees.maintain),
        forecast:workTrend(q,'safety',3)+' · '+workTrend(q,'work',-2)}
      if(cmd==='restrict')return {...o,cost:fundingText(q,responseFees.restrict)}
      return o
    })}
  }
  return {...entry,options:[{id:'return-file',title:'退回現任單位',detail:'交接、迴避或權限已變，原件退回，不代簽。'}]}
}
// 事故與回查來文沿用辦公桌的簽收程序。原任卸職後僅可就本人留存的警報作答。
export function oldWorkStep(g:Game){
  const p=me(g),t=g.w.t
  if(p.death||g.ended||t%6!==0)return
  for(const v of g.works){
    const c=v.contract
    if(!c?.opening||c.recall!==t&&c.damage?.at!==t)continue
    if(g.agenda.some(d=>d.kind==='舊案回訪'&&d.options[0].id.endsWith('-'+v.id)))continue
    const current=siteManager(g,v)?.id===p.id,name=story(v).name,where=placeName(v.place,t)
    if(c.damage){
      const a=c.damage
      if(current&&!a.rescue)enqueue(g,'舊案回訪',name+' · '+a.severity+'事故',g.book.facts[a.source].text,[
        {id:'rescue-'+v.id,title:'增派救援，安排臨時安置',detail:'縮短服務中斷期，緩解民怨。'},
        {id:'relief-'+v.id,title:'啟動現場預案',detail:'動用既有救援人手，維持原定搶修工期。'}
      ],[{key:'reaction',section:'position',label:where,value:g.book.facts[a.reaction].text},
        {key:'repair',label:'搶修',value:'預估 '+a.days+' 天。救援與原決策責任分開調查。'}])
      else if(v.player)minute(g,v,'收到事故通報。'+g.book.facts[a.source].text+'救援由現任單位負責。')
      if(current&&!a.rescue&&g.w.national)g.agenda.at(-1)!.assigned=tenure(g.w,p)
      continue
    }
    if(c.service)continue
    if(current)enqueue(g,'舊案回訪',name+' · 投用後複測',g.book.facts[c.defect!].text,[
      {id:'maintain-'+v.id,title:'停用檢修後再開放',detail:'排除已知隱患。',risk:'就業短期減少。'},
      {id:'restrict-'+v.id,title:'限制使用，加密巡檢',detail:'降低負荷。',risk:'仍有未修復的部分。'},
      {id:'continuework-'+v.id,title:'照常運轉',detail:'不追加支出。維持現有負荷，簽收與決定分別存卷。',
        risk:'未排除的隱患可能擴大損失。',confirm:'已收到不合格的複測報告，繼續運轉可能擴大損失。'}
    ],[{key:'opening',label:where,value:'地方財力 '+g.locals[v.place].budget+' 點。'+g.book.facts[c.opening].text},
      {key:'warning',label:'當時警報',value:story(v).turn}])
    if(current&&g.w.national)g.agenda.at(-1)!.assigned=tenure(g.w,p)
    if(!current){
      const copy=earlierWarning(g,v,p)
      if(copy)enqueue(g,'舊案回訪',name+' · 來函核對舊卷',where+'複測發現缺口，請核對當年警報。你可轉交留存的原件，現任才有權決定停用或檢修。',[
        {id:'sendcopy-'+v.id,title:'附上警報回執，建議檢修',detail:'將當時簽收的原件送回，有助接任者決定停用檢修。'},
        {id:'archivecopy-'+v.id,title:'答覆請調閱原卷',detail:'由現任單位按檔案核對，不另付證件，也不變更舊紀錄。'}
      ],[{key:'receipt',label:'本人留存 · '+ym(g.book.facts[copy].at),value:g.book.facts[copy].text}])
    }
  }
}
export function workStep(g:Game,last:number){
  oldWorkStep(g)
  const {w}=g,t=w.t,place=town(g),p=me(g)
  for(const v of g.works){
    if(v.done&&v.later!==undefined&&t>v.done+48)continue
    if(!v.done&&(v.manager===p.id||v.executor===p.id||v.place===place&&v.desk===p.seat)&&
       (w.national||!p.supervision&&(place!==last||p.terms.at(-1)?.from===t)))handover(g,v)
    if(!v.done&&p.supervision)continue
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
      const sent=alert(g,v)
      // 接任試玩先呈報指定事故，同一半月的家庭及其他來文仍按原順序等候。
      if(sent&&a.follow&&g.agenda.length>1)g.agenda.unshift(g.agenda.pop()!)
    }
  }
  if(p.supervision||g.agenda.length||w.offer||isCentral(place)||active(g,place).length>=4)return
  const count=g.works.filter(v=>v.player?.consulted).length
  if(g.projects.length<2*(count+1))return
  if(!localTeam(g,place).some(member=>member!==p&&!conflicts(w,p.id,member.id)))return
  const i=selectTopic(g,place,p,true,agendaField(g))
  if(i!==undefined&&g.energy>=submissionCost(g))counsel(g,i,count+1)
}

function messenger(g:Game,v:Work){
  const p=me(g),x=v.player
  if(!x||v.place===town(g)||v.done)return
  const past=[x.assigned,v.executor,...g.circle.filter(c=>c.times>0).map(c=>c.id)]
  return past.flatMap(id=>id===undefined||!inOffice(g,id,v.place)||conflicts(g.w,p.id,id)||isRecused(g,id,v.id)?[]:[g.w.people[id]])
    .find(b=>b.grade<p.grade&&(!g.w.national||!relatedOfficer(g,p.id,b.id))&&
      (x.assigned===b.id||g.circle.some(c=>c.id===b.id&&c.times>0&&c.last<=g.w.t)))
}
function effects(g:Game,v:Work,blocked:boolean){
  const p=me(g),here=town(g)===v.place,active=p.seat!==null&&mayServe(p,g.w.t)&&!p.supervision&&!v.done&&!g.ended&&!isRecused(g,p.id,v.id)
  const direct=active&&here&&canDirect(g,v,p)
  const authority=direct&&v.manager===p.id
  const contact=active?messenger(g,v):undefined
  const candidates=direct?operatives(g,v,p).filter(b=>b.id!==v.executor):[]
  const commands:{mode:Instruction['mode'];label:string;cost:number;disabled?:string}[]=[]
  function action(mode:Instruction['mode'],label:string,cost:number,limit?:string){
    commands.push({mode,label,cost,disabled:blocked?'請先答覆辦公桌上的決定':g.visits.length>=3?'時段已滿':g.energy<cost?'精力不足':limit})
  }
  if(active&&here&&(!g.w.national||workOffice(g,p,v.place))&&v.player?.checked===undefined)
    action('inspect','現場查核',6,g.energy<30?'過勞，先安排休養':undefined)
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
    const other=contact!,intro=a.mode==='refer',response=personalView(g,other.id,p.id)
    // 舊部可自決是否出面。原任者的意見不等同現任核准，不能替空缺、迴避或停職者辦理。
    const reserved=w.national&&((g.network?.help[other.id]?.[p.id]?.[3]??0)>t||response<0)
    const fit=other.field===topicOf(v).field
    const motive=w.national?(fit&&other.goal==='專業深耕'?8:!intro&&other.integrity>=75?6:0)+response*10:0
    const willing=!reserved&&other.trust+alignment(g,other.id)*10+(other.goal==='安穩任滿'?-12:0)+motive>roll(w.seed,other.id,v.id,395,101)
    const recipient=w.people[intro?v.executor:v.manager]
    const current=recipient&&inOffice(g,recipient.id,v.place)&&!isRecused(g,recipient.id,v.id)&&
      !relatedOfficer(g,p.id,recipient.id)&&(!intro||!relatedOfficer(g,other.id,recipient.id))
    const pass=willing&&(!w.national||current)
    x.advice=other.name+(pass?intro?'接受引薦，協助承辦核對清單。':'願意轉呈意見，現任同意複核。':
      willing?'願意聯繫，現任分工仍待核對，本次未經手。':'婉拒過問，交由現任處理。')
    if(pass){
      v.quality+=intro&&fit?9:5
      if(intro&&w.people[v.executor]){
        other.links.push([t,'共事',v.executor]);w.people[v.executor].links.push([t,'共事',other.id])
      }
    }
    if(w.national){
      const actors=[...new Set([officer(p.id),officer(other.id),...(pass?[officer(recipient.id)]:[])])]
      record(g,{id:'relay-'+v.id+'-'+p.id,kind:intro?'舊部引薦':'舊部轉達',actors,at:t,text:x.advice,work:v.id,
        subject:pass?recipient.id:undefined,office:pass?tenure(w,recipient):undefined},actors)
    }
    recordTie(g,other.id,pass?intro?'引薦':'合作':willing?'消息':'分歧',x.advice)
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
    x.led=true;x.ledAt=t
    minute(g,v,'親自督辦，每季另用 1 個時段和 4 點精力。')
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
    v.player.supervised=t;v.player.ledAt=t
  }
}
function siteHistory(g:Game,v:Work){
  const c=v.contract,rows:Fact[]=[]
  if(!c)return rows
  const p=me(g),who=officer(p.id)
  const direct=!g.ended&&canDirect(g,v,p)
  const append=(source:string|undefined,label:string,authorized=false)=>{
    if(!source||!authorized&&!knownOriginal(g,who,source))return
    const fact=g.book.facts[source]
    if(fact?.at<=g.w.t)rows.push({label:ym(fact.at)+' '+label,value:fact.text})
  }
  append(c.source,'承包',direct)
  const backup=direct&&backupService(g,v)
  if(backup)rows.push({label:'跨區供水備援',value:'調度範圍含'+backup+'。工程中斷可能波及鄰區。範圍依模擬水系列示，實際損失另查。'})
  for(const code of c.warnings??[])append(code,'簽收',direct)
  append(c.decision,'決定',direct)
  if(c.tested!==undefined&&direct&&v.done!==undefined){
    rows.push({label:ym(v.done)+' 品質',value:'實測 '+c.tested+'／100。'+
      (c.opening?'缺口未排除即投用。':c.defect?'複測發現缺口，尚未投用。':'已完成品質查驗。')})
    append(c.defect,'複測',true)
    append(c.opening,'投用',true)
  }
  append(c.sent,'舊卷',direct)
  append(c.service?.source,'維護',direct)
  const loss=c.damage
  if(loss&&(direct||v.player?.marks.some(([at,text])=>at>=loss.at&&text.includes('收到事故通報')))){
    append(loss.source,loss.severity+'事故',true)
    if(direct){
      append(loss.reaction,'民情',true)
      append(loss.rescue,'救援',true)
      rows.push({label:'服務中斷',value:'預估 '+loss.days+' 日，救援追加支出另列。'})
    }
  }
  return rows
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
    status:v.done?v.pass?'驗收通過':'未達標':me(g).seat===null?'原任經手':v.warned&&!v.response?'異常待處理':v.place!==town(g)?'原任地':v.manager===w.player&&x?.direct?'親辦':x?.assigned===v.executor&&x?'委派':'執行中',
    facts:[{label:'核定',value:d.plans[v.plan]+' · 累計動用地方財力 '+v.cost+' 點，借款 '+v.loan+' 點'},
      {label:'分工',value:who(g,v.manager)+'監督，'+who(g,v.executor)+'承辦'},
      {label:v.done?'任後回查':'預定驗收',value:v.done?ym(v.done+48)+' · '+d.after:ym(v.end)},
      {label:'查核',value:x?.checked!==undefined?concern(v):v.done?'以驗收紀錄為準':'尚未查核'},
      {label:'你的職權',value:v.done?'已結案':me(g).seat===null?'已交職，無現職分工':isRecused(g,me(g).id,v.id)?'已申報迴避，本案轉交其他人處理':v.place!==town(g)?contact?'僅可請'+contact.name+'協助，對方可婉拒':'已離任，無可聯絡的舊部':
        canDirect(g,v,me(g))?'可調度本案人手，依選人和監督紀錄追責':'可協助查證，由主管決定分工'}],
    history,site:siteHistory(g,v),commands,people:candidates.map(b=>({id:b.id,name:b.name,detail:title(w.seats[b.seat!],w.t)+' · '+
      (b.field===topicOf(v).field?'專業對口':b.skill>=65?'有跨線經驗':'需加強覆核')+(alignment(g,b.id)>0?' · 曾有合作':'')}))}
}
export function regionView(g:Game,hasDecision=false){
  const place=town(g),active=me(g).seat!==null,rows=g.works.filter(v=>v.player||active&&v.place===place),open=rows.filter(v=>!v.done)
  const closed=rows.filter(v=>v.done).reverse()
  const blocked=hasDecision||!!me(g).supervision||!!g.agenda.length||!!g.w.offer||!!reviewOptions(g.w).length||hasMeeting(g.w)
  return {role:g.ended||me(g).seat===null?'已離任':role(g),total:open.length,major:g.works.filter(v=>v.player?.consulted).length,daily:g.projects.length,
    cards:[...open.reverse(),...closed].map(v=>card(g,v,blocked))}
}
export type RegionView=ReturnType<typeof regionView>
