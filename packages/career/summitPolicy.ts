import plan from '../../data/scenarios/summitPolicy.json' with {type:'json'}
import calendar from '../../data/scenarios/summit.json' with {type:'json'}
import directions from '../../data/scenarios/directions.json' with {type:'json'}
import regimes from '../../data/scenarios/regimes.json' with {type:'json'}
import hazards from '../../data/scenarios/crises.json' with {type:'json'}
import {agencyName,placeName,regionalEffect,regionalProfile,regionId} from './officials/regions.ts'
import {civicTrend,type Civic} from './society.ts'
import {held,type Summit,type SummitView} from './summit.ts'
import {civilDay,limit,periodOf,roll} from './time.ts'
import {planCost,planEffect,workFunding} from './works.ts'

type Officer=Summit['people'][number]
type Proposal='risk'|'match'|'survey'|'stop'
type Stage='會商'|'汛情'|'覆核'|'接班'|'交接'
type Action=SummitView['options'][number]
type Site={
  place:number;risk:number;grant:number;local:number;loan:number;progress:number
  relief:number;loss:number;before:number;after?:number;repair?:number
}
type RecordLine={date:string;text:string}
type Cycle={
  year:number;owner:number;stage:Stage;proposal:Proposal;submitted:string;balance:number;sites:Site[]
  due?:string;reply?:string
  decision?:'兩地推行'|'縮為試點'|'暫緩'|'未通過'|'不立項';started?:string
  lead?:number;disaster?:{date:string;by?:number;mode:string;loss:number}
  findings?:{date:string;by?:number;successes:number};successor?:number
  reform?:{scheduled:string;authority:string;checked:string;due?:string;effective?:string;scope:number[]}
  follow?:{date:string;chair:number;passed:number};background?:RecordLine
}
export type SummitPolicy={
  areas:Record<number,Civic>;cycles:Cycle[]
  // 普通生涯逐期送達，名單與地方現況僅於本次辦理時傳入。
  nominees?:number[]
  ballot?:{year:number;passed:boolean;text:string}
}

const program=directions.programs.find(o=>o.agency===plan.program)!
const hazard=hazards[plan.flood.kind as keyof typeof hazards]
const period=(s:Summit)=>periodOf(civilDay(s.date))
const here=(s:Summit,id:number)=>placeName(id,period(s))
const campaign=(s:Summit)=>s.policy?.cycles.findLast(o=>o.year===s.year)
const chief=(s:Summit)=>s.people.find(p=>p&&held(s,p.id,'總書記'))
const unresolved=(s:Summit)=>s.policy?.cycles.filter(o=>o.year<s.year&&o.started&&!o.follow)??[]
const entry=(s:Summit,text:string)=>s.history.push({date:s.date,text})
const badge=(s:Summit,p:Officer)=>p.name+' · '+(s.policy?.nominees?'現任':'曾任')+p.post+' · '+p.stance
const fit=(p:Officer)=>p.health>=40&&p.energy>=20
const cautious=(p:Officer)=>p.stance==='穩健'||p.stance==='安穩任滿'
const available=(s:Summit)=>s.people.filter(p=>(s.policy?.nominees??[1,2]).includes(p.id)&&p.id!==s.player&&p.rights&&
  (held(s,p.id,'公職')||held(s,p.id,'中央委員')))
const lastTerm=(s:Summit)=>!s.policy?.nominees&&s.year>=calendar.projection.through
const invalid=()=>Error('請重新核對當屆分工、施政階段與簽辦人。')

// 各屆沿用同一對地市的八項指標。收入、債務、完成的工事和災損均留給下屆。
function initial(s:Summit,place:number):Civic{
  const p=regionalProfile(place,period(s))
  return {budget:Math.round(p.fiscal/3),debt:limit(65-p.fiscal/2),service:p.urban,safety:45,
    economy:p.fiscal,stability:54,work:p.transport,support:52}
}
function site(s:Summit,place:number){
  return s.policy?.areas[place]??initial(s,place)
}
function labels(s:Summit){
  return plan.sites.map(r=>{
    const place=regionId(r.key),c=site(s,place),condition=regionalProfile(place,period(s))
    return here(s,place)+' · '+condition.industry+'，交通 '+condition.transport+'，地方財力 '+c.budget+
      '，債務 '+c.debt+'。'+r.voice
  })
}
function charge(p:Officer,expense:number){
  p.energy=limit(p.energy-expense)
  if(p.energy<25)p.health=limit(p.health-2)
}
function assess(p:Officer,result:number,crisis=false){
  p.merit=limit(p.merit+result)
  p.support=limit(p.support+Math.sign(result)*Math.ceil(Math.abs(result)/2))
  if(crisis)p.crisis=limit(p.crisis-result)
}

export function recordPolicyBackground(s:Summit,date:string){
  if(date<s.date)throw invalid()
  // 保留不受本案影響的既有制度日。只有進入當日以後才顯示，後推年代不補造史實。
  const o=campaign(s),ref=plan.background[String(s.year) as keyof typeof plan.background]
  const law=regimes.chapters[ref as keyof typeof regimes.chapters]
  if(law&&!o?.background&&law.from>=s.date&&law.from<=date){
    const line={date:law.from,text:'制度背景 · '+law.title+'生效。'}
    if(o)o.background={...line}
    s.history.push(line)
  }
}
function forward(s:Summit,o:Cycle,stage:Stage,date:string){
  if(s.policy?.nominees){
    o.stage=stage
    o.due=date
    return
  }
  recordPolicyBackground(s,date)
  o.stage=stage
  s.date=date
}
// 交辦只是一項任務。人選可拒絕，承接不等於獲得新職位，未接受者不追記功過。
function delegate(s:Summit,o:Cycle,id:number,task:'前期會商'|'跨省救援'|'驗收覆核'){
  const p=available(s).find(p=>p.id===id)
  if(!p)return
  const crisis=task==='跨省救援'
  const reluctant=crisis?o.lead===id:cautious(p)&&o.proposal==='risk'
  const score=p.energy/2+p.support/3+p.health/4+(reluctant?-20:10)
  if(!fit(p)||score<roll(s.seed,id,o.year,crisis?2722:task==='驗收覆核'?2725:2721,100)){
    entry(s,p.name+'婉拒'+task+'任務，改由'+(crisis?'兩地先行處理':'主管部門按原分工承接')+'。')
    return
  }
  charge(p,crisis?11:7)
  entry(s,p.name+'接受'+task+'任務，會簽及正式任免另辦。')
  return p.id
}
function start(s:Summit,mode:Proposal){
  const state:SummitPolicy=s.policy??={areas:{},cycles:[]}
  const sites=plan.sites.map(r=>{
    const place=regionId(r.key),c=state.areas[place]??=initial(s,place)
    return {place,risk:limit(r.risk+(50-c.safety)/2),grant:0,local:0,loan:0,progress:0,
      relief:0,loss:0,before:c.work}
  })
  const o:Cycle={year:s.year,owner:s.player,stage:'會商',submitted:s.date,proposal:mode,balance:directions.annual,sites}
  state.cycles.push(o)
  entry(s,'本局提議 · '+plan.priority.find(a=>a.id===mode)!.title+'。提議不作核撥憑據。')
  charge(s.people[o.owner],mode==='survey'?6:3)
  forward(s,o,'會商',(s.year+1)+'-04-16')
}

// 中央會商與地方實支分開。主管部門、會簽方、財政部門齊備，才按當期核定範圍動支。
function authorize(s:Summit,o:Cycle,late=false){
  const p=s.people[s.player],t=period(s),host=agencyName(program.agency,t),joint=agencyName(program.joint,t)
  const ballot=s.policy?.ballot
  if(!late&&ballot?.year===o.year)entry(s,ballot.text)
  if(s.policy?.nominees&&(ballot?.year!==o.year||!ballot.passed)&&o.proposal!=='stop'){
    o.decision='未通過'
    entry(s,'本案未獲集體議決通過，未撥款。')
    return
  }
  const backing=p.support+Math.round((p.merit-50)/3)-(fit(p)?0:15)
  const ok=host&&joint&&agencyName('finance',t)&&backing>=25&&o.balance>=6
  const risk=o.proposal!=='match'
  const ranked=o.sites.slice().sort((a,b)=>risk?b.risk-a.risk:
    regionalProfile(b.place,t).fiscal-regionalProfile(a.place,t).fiscal)
  if(!ok||o.proposal==='stop'){
    o.decision=o.proposal==='stop'?'不立項':'未通過'
    entry(s,o.proposal==='stop'?'兩省沿用年度養護，不另啟動專項。':'未備妥部門會簽、配套或支持，專項未獲核准，未撥款。')
    return
  }
  if(o.proposal==='survey'&&!late){
    o.decision='暫緩'
    entry(s,'兩省先交勘查表。補助暫緩，汛期前沒有新工事。')
    return
  }
  const single=backing<45||o.balance<8||late
  if(!ranked.slice(0,single?1:2).some(r=>site(s,r.place).budget<100)){
    o.decision='未通過'
    entry(s,'擬補助地方已無可收款額，未核撥本項補助。')
    return
  }
  o.decision=single?'縮為試點':'兩地推行'
  o.started=s.date
  entry(s,host+'牽頭「'+program.topic+'」，經'+joint+'會簽，由財政部核撥。'+
    (single?'只核准一地先行。':risk?'依橋況分配。':'依地方配套能力分配。'))
  for(const [i,row] of ranked.entries()){
    if(single&&i)break
    const c=site(s,row.place)
    // 沿用地方工程的常規造價及缺口轉債。實際補助不超過本地可收款額。
    const grant=Math.min(i===0?6:2,100-c.budget)
    if(grant<=0)continue
    o.balance-=grant;c.budget+=grant
    const bill=workFunding(c,planCost(1)),improved=planEffect(c,1)
    c.budget=bill.budget;c.debt=bill.debt
    c[improved.metric]=improved.target
    row.grant=grant;row.local=bill.cost-grant;row.loan=bill.loan
    const lead=o.lead===undefined?undefined:s.people[o.lead]
    row.progress=limit(42+regionalEffect(row.place,t,program.field)*4+regionalProfile(row.place,t).fiscal/4+
      ((lead?.skill??58)-60)/3+grant*3-row.risk/4-bill.loan*3+roll(s.seed,row.place,o.year,2723,11))
    entry(s,here(s,row.place)+'承接。補助 '+grant+' 點，地方支出 '+row.local+' 點，另借 '+row.loan+' 點。')
  }
}
function agree(s:Summit,o:Cycle,choice:string){
  if(choice!=='office')o.lead=delegate(s,o,Number(choice),'前期會商')
  authorize(s,o)
  forward(s,o,'汛情',(s.year+2)+'-'+plan.flood.monthDay)
  if(!s.policy?.nominees)entry(s,'本局汛情 · '+plan.flood.reason)
}

function flood(s:Summit,o:Cycle,mode:string){
  const p=s.people[s.player],self=mode==='self'
  const by=self?s.player:mode==='local'?undefined:delegate(s,o,Number(mode),'跨省救援')
  const lead=by===undefined?undefined:s.people[by]
  const cost=Math.min(o.balance,self?4:lead?3:1)
  o.balance-=cost
  charge(p,self?16:3)
  if(self)p.health=limit(p.health-1)
  entry(s,(self?'親赴一線':lead?lead.name+'統籌':'由兩地先行處理')+'，'+(self?hazard.evacuate:hazard.repair)+'。動用預備額 '+cost+' 點。')
  let loss=0
  for(const [i,r] of o.sites.entries()){
    const c=site(s,r.place),profile=regionalProfile(r.place,period(s))
    r.relief=i?Math.floor(cost/2):Math.ceil(cost/2)
    const strain=14+Math.round(r.risk/15)+Number(profile.hazard===plan.flood.kind)*3+roll(s.seed,r.place,o.year,2724,4)
    const protectedBy=Math.floor(c.safety/12)+Math.floor(profile.transport/20)+Math.floor((r.progress+r.grant*2)/13)
      +r.relief*2+(lead?Math.floor(lead.skill/15):1)
    r.loss=Math.max(1,strain-protectedBy)
    loss+=r.loss
    const repair=workFunding(c,Math.ceil(r.loss/3))
    c.budget=repair.budget;c.debt=repair.debt
    c.stability=limit(c.stability-Math.ceil(r.loss/2));c.work=limit(c.work-r.loss)
    c.support=limit(c.support+(r.loss<=5?2:-2))
    entry(s,here(s,r.place)+' · 已整修 '+r.progress+'%，救援款 '+r.relief+' 點，交通中斷 '+r.loss+
      ' 天。地方搶修支出 '+repair.cost+' 點，另借 '+repair.loan+' 點。')
  }
  o.disaster={date:s.date,by,mode,loss}
  const grade=loss<=11?5:loss<=17?1:-5
  assess(p,grade,true)
  if(lead&&!self)assess(lead,grade,true)
  forward(s,o,'覆核',(s.year+3)+'-10-01')
}
// 以實際通行與橋況校正部門完工數。新撥的補助不能追溯抵銷已發生的災損。
function verify(s:Summit,o:Cycle,mode:string){
  const p=s.people[s.player],independent=mode==='inspect'
  if(o.decision==='暫緩'){
    if(mode==='cancel'){
      o.decision='未通過';entry(s,'勘查完成，未核准本屆新建。汛期損失留卷。')
    }else{
      authorize(s,o,true)
      if(o.started){
        forward(s,o,'覆核',(s.year+4)+'-10-01')
        if(s.policy?.nominees)return
      }
    }
  }
  let by:number|undefined
  if(o.started){
    if(mode.startsWith('counter-'))by=delegate(s,o,Number(mode.slice(8)),'驗收覆核')
    else if(independent){by=s.player;charge(p,10)}
    else by=available(s).find(v=>v.id===o.lead&&fit(v))?.id
  }
  let successes=0
  for(const r of o.sites){
    const c=site(s,r.place)
    if(!r.grant)continue
    const skill=by===undefined?58:s.people[by].skill
    const support=Math.trunc((c.service-c.debt)/25)+regionalEffect(r.place,period(s),program.field)
    const revise=independent||by!==undefined&&by!==o.lead
    const late=o.proposal==='survey'
    r.progress=limit(r.progress+(late?14:27)+support+Math.round((skill-60)/3)-Math.ceil(r.loss/4))
    const repair=revise&&r.progress<95?Math.min(2,o.balance):0
    r.repair=repair;o.balance-=repair;r.progress=limit(r.progress+repair*5)
    const success=r.progress>=90&&r.loss<=10
    if(success)successes++
    const before=c.work
    c.work=limit(c.work+(success?7:-2))
    c.economy=limit(c.economy+(success?2:-1))
    c.support=limit(c.support+(success?2:-1))
    r.after=c.work
    entry(s,here(s,r.place)+'實地覆核 '+r.progress+'%，'+(success?'通行達標':'仍須整改')+'。加固支出 '+repair+
      ' 點，'+civicTrend('work',before,c.work)+'。')
  }
  o.findings={date:s.date,by,successes}
  if(o.started){
    const count=o.sites.filter(x=>x.grant>0).length
    const grade=successes===count?5:successes?1:-4
    assess(p,grade)
    if(o.lead!==undefined&&o.lead!==p.id){
      const lead=s.people[o.lead]
      assess(lead,grade)
      if(grade<0&&lead.stance==='改革'){
        lead.stance='穩健'
        entry(s,lead.name+'因實地覆核未達標，改主張先核財力再推廣。')
      }
    }
    if(by!==undefined&&by!==o.lead&&by!==s.player)assess(s.people[by],2)
    entry(s,'驗收記錄 · '+successes+' 地達標。由下屆另查橋面耐用與後續養護，原經手責任保留。')
    extension(s,o,o.started,o.findings.date)
  }
  forward(s,o,'接班',(s.year+5)+'-04-16')
}

// 只按已經啟動並完成查驗的試點推行養護改革。後續推廣的生效期與兩地名單獨立留存。
function extension(s:Summit,o:Cycle,authority:string,checked:string){
  const scheduled=(s.year+4)+'-04-01'
  const scope=o.sites.filter(r=>r.grant&&r.progress>=90&&r.loss<=10&&site(s,r.place).debt<60).map(r=>r.place)
  const date=checked<scheduled?scheduled:(s.year+5)+'-02-01'
  o.reform={scheduled,authority,checked,scope,due:date}
  if(s.policy?.nominees)return
  forward(s,o,'覆核',date)
  applyPolicyReforms(s)
}
// 到施行日才寫回地方及公布結果，跨半月保存的只有已核定方案。
export function applyPolicyReforms(s:Summit){
  for(const o of s.policy?.cycles??[]){
    const reform=o.reform
    if(!reform?.due||reform.due>s.date)continue
    const {scope,authority,checked,scheduled}=reform
    delete reform.due
    if(scope.length)reform.effective=s.date
    for(const id of scope){
      const c=site(s,id)
      c.service=limit(c.service+2)
    }
    entry(s,'本局養護改革 · 依 '+authority+' 立項、'+checked+' 驗收，'+(scope.length?
      (s.date===scheduled?'如期':'延後')+'推行橋況與通行雙重考核，適用'+scope.map(id=>here(s,id)).join('、')+'。':
      '沒有符合橋況、通行與負債條件的地區，暫不推行。'))
  }
}

function succession(s:Summit,o:Cycle,choice:string){
  const promise=choice.startsWith('promise-')
  const p=available(s).find(q=>q.id===Number(choice.split('-')[1]))
  delete s.successor
  if(p){
    const conflict=cautious(p)&&o.proposal==='risk'&&o.findings?.successes===0
    const willing=fit(p)&&!conflict&&p.support+p.merit>=110
    if(willing){
      s.successor=o.successor=p.id
      entry(s,'換屆前向組織推薦'+p.name+'。本人願接受考察，仍須依本屆資格與選任程序決定。')
    }else entry(s,p.name+(conflict?'對專項結果有不同意見':'認為時機未到')+'，婉謝接班建議。')
    if(promise){
      const year=o.year+5
      if(!s.promises.some(x=>x.person===o.owner&&x.office==='總書記'&&x.year===year))
        s.promises.push({person:o.owner,office:'總書記',year})
      entry(s,'另作承諾 · '+year+' 年換屆交出總書記職務，不以推薦人選當選為條件。其他職務分別交接。')
    }
  }else entry(s,lastTerm(s)?'末屆分工與施政結果已核對，後續換屆未作推演。':
    '未提出接班意向。人選依考察、提名與選舉程序產生。')
  forward(s,o,'交接',(o.year+5)+'-06-30')
}

// 跨屆回查只增加一份回執。原當事人、原簽發日、補助及當時的驗收結論均不改寫。
function revisit(s:Summit,head:Officer){
  for(const old of unresolved(s)){
    let passed=0
    const details:string[]=[]
    for(const r of old.sites){
      if(!r.grant)continue
      const c=site(s,r.place),bill=workFunding(c,2)
      const adopted=old.reform?.effective&&old.reform.effective<=s.date&&old.reform.scope.includes(r.place)
      const score=r.progress+Math.floor(c.safety/10)-Math.floor(c.debt/7)-r.loss-bill.loan*3+(adopted?4:0)
      const safe=score>=85
      if(safe)passed++
      c.budget=bill.budget;c.debt=bill.debt
      c.safety=limit(c.safety+(safe?3:-4))
      details.push(here(s,r.place)+(safe?'保持通行':'需補強')+'，養護實支 '+bill.cost+' 點，另借 '+bill.loan+' 點')
    }
    old.follow={date:s.date,chair:head.id,passed}
    const former=s.people[old.owner],grade=passed===details.length?2:-2
    assess(former,grade)
    if(old.lead!==undefined)assess(s.people[old.lead],grade)
    entry(s,'跨屆回查 · '+head.name+'主持核對 '+old.started+' 由'+former.name+'統籌的原案。'+details.join('。')+'。')
  }
}
function notices(s:Summit,o?:Cycle){
  const info:string[]=[]
  if(o){
    info.push('本屆專項餘額 '+o.balance+'／'+directions.annual+' 點。'+(o.decision?'會商結論 · '+o.decision+'。':''))
    if(o.reform)info.push('橋況與通行雙重考核 · '+(o.reform.effective?
      o.reform.effective+' 起適用於'+o.reform.scope.map(id=>here(s,id)).join('、'):'暫不推行')+'。')
    for(const r of o.sites){
      const c=site(s,r.place)
      info.push(here(s,r.place)+' · 補助 '+r.grant+'，已整修 '+r.progress+'%，地方財力 '+c.budget+'，債務 '+c.debt+
        (o.disaster?'，中斷 '+r.loss+' 天':'')+'。')
    }
  }
  return info
}
const prefix=(s:Summit)=>'policy-'+s.year+'-'
function actions(s:Summit){
  const p=s.people[s.player],head=chief(s),o=campaign(s)
  const last=lastTerm(s)
  const detail:string[]=[],options:Action[]=[]
  const add=(mode:string,title:string,body:string)=>options.push({id:prefix(s)+mode,title,detail:body})
  const next=()=>options.push(last?{id:'next',title:'結束本次推演',detail:'這是末屆，保留現任職務與未到期的原件，不再推演換屆。'}:
    {id:'next',title:'進入下一階段',detail:'按各職務現有任期與本局有效規定辦理交接。'})
  if(!head||head.id!==p.id||o&&o.owner!==p.id&&!s.policy?.nominees){
    detail.push('目前沒有主持這項議程的職權。當年的分工與已生效決定保留。')
    if(head&&unresolved(s).length)
      add('receipt','查收原任期回執','現任按原案查驗，只登記回執，不再代表現任簽批。')
    else next()
    return {title:'任後回查',detail,options}
  }
  detail.push('虛構施政推演 · '+p.name+' · 健康 '+p.health+'，精力 '+p.energy+(s.policy?.nominees?'':'，支持 '+p.support)+'。')
  if(unresolved(s).length){
    add('receipt','核對上屆工事','在新一輪立項前查驗原有工事，由兩地支付養護費，按原分工回查。')
    return {title:'跨屆養護查驗',detail,options}
  }
  if(!o){
    detail.push('兩地申請危橋整修。中央本期可支援 '+directions.annual+' 點，每地造價 '+planCost(1)+
      ' 點。動支前須會商，地方自籌不足將轉為債務。',...labels(s))
    for(const option of plan.priority)add('plan-'+option.id,option.title,option.detail)
    return {title:'國家治理 · 危橋整修',detail,options}
  }
  detail.push(...notices(s,o))
  const candidates=available(s)
  switch(o.stage){
    case '會商':{
      const host=agencyName(program.agency,period(s)),joint=agencyName(program.joint,period(s))
      detail.push('已提議「'+plan.priority.find(a=>a.id===o.proposal)!.title+'」。'+host+'請'+joint+
        '會簽，財政部要求保留預備費。核准兩地時先後補助 6、2 點。支持不足可能縮為試點或暫停。')
      add('team-office','由主管部門辦理','維持原分工，行政首長及承辦人按部門權限辦理。')
      if(o.proposal!=='stop')for(const v of candidates)
        add('team-'+v.id,'請'+v.name+'協調',badge(s,v)+'。可以婉拒。接受後參與試點協調，驗收結果列入考察。')
      return {title:'部門會商與地方配套',detail,options}
    }
    case '汛情':{
      detail.push((s.policy?.nominees?'本局推演 · ':'汛情與橋況均為隔離測例。')+plan.flood.reason)
      if(fit(p))add('flood-self','親赴一線，先轉移居民','動用預備額 4 點，需精力 16 點。'+hazard.evacuate+'。')
      else detail.push('健康或精力不足，請委派現任協調。')
      for(const v of candidates)add('flood-'+v.id,'請'+v.name+'帶隊',badge(s,v)+'。願意承接時動用 3 點，計入本人危機處置經歷。')
      add('flood-local','兩省先行處置','撥應急款 1 點。'+hazard.repair+'，其他費用由地方籌措。')
      return {title:'跨省汛情 · 如何調度',detail,options}
    }
    case '覆核':{
      if(o.decision==='暫緩')detail.push('勘查表已齊，兩省仍要求核撥。重新會商最多可先辦一地，無法抵銷上次的災損。')
      if(o.decision==='暫緩'&&s.policy?.nominees){
        add('check-approve','重新會商，核准試點','如獲核准，先動工，次年再驗收。')
        add('check-cancel','本屆結束研究','不再追加支出，保留勘查表與汛期記錄。')
        return {title:'勘查回報 · 是否立項',detail,options}
      }
      if(o.started||o.decision==='暫緩'){
        add('check-office','由原任分工彙報','按原分工核對完成度，保留餘款。')
        if(fit(p))add('check-inspect','親自抽查','消耗精力 10 點。對有缺口的橋梁逐地核准加固，最多各 2 點。')
        const alt=candidates.find(v=>v.id!==o.lead)
        if(alt)add('check-counter-'+alt.id,'另請'+alt.name+'覆核',badge(s,alt)+'。另派一人查證，若發現進度落後可用餘款補強。')
        if(o.decision==='暫緩')add('check-cancel','本屆結束研究','不再追加支出，保留勘查表與汛期記錄。')
      }else add('check-office','聽取兩省回報','核對既有災損及本屆未立項原因，不將未做的工程計入政績。')
      return {title:'兩地回報 · 進度與通行',detail,options}
    }
    case '接班':{
      if(last)detail.push('本次推演止於本屆施政。保留各人經歷，不再提出下一屆的推薦或交班承諾。')
      for(const v of candidates){
        const experience=[o.lead===v.id?o.started?'試點協調':'前期會商':'',o.disaster?.by===v.id?'跨省救援':'',
          o.findings?.by===v.id?'驗收覆核':''].filter(Boolean).join('、')||'未經手本屆專項'
        detail.push(badge(s,v)+' · '+experience+'。'+(s.policy?.nominees?'':'實績 '+v.merit+'，支持 '+v.support+'。'))
        if(last)continue
        add('recommend-'+v.id,'建議考察'+v.name,'表明接班意向，保留本人去留。對方可婉拒，推薦不等於當選。')
        add('promise-'+v.id,'承諾交班，推薦'+v.name,'即使對方婉拒，仍承諾下屆交出總書記一職。其他任職另議。')
      }
      if(last)add('collective','核對末屆履歷','只登記本屆分工與施政結果。')
      else add('collective','不指定人選','由組織另行考察，不提出接班意向或新增承諾。')
      return {title:last?'末屆施政與履歷':'接班意向與交班承諾',detail,options}
    }
    case '交接':
      if(o.started)detail.push(last?'修橋原件留卷，推演範圍外的後續驗收尚無結果。':'修橋原件移交下屆。後續驗收按實際在任者辦理。')
      next()
      return {title:'本屆施政交接',detail,options}
  }
}

export function policyComplete(s:Summit){
  return s.phase==='施政'&&actions(s).options.some(x=>x.id==='next')
}
export function policyView(s:Summit):SummitView{
  if(s.phase!=='施政')throw invalid()
  const positions=s.terms.filter(r=>r.person===s.player&&r.from<=s.date&&(!r.to||r.to>s.date))
    .map(r=>r.office==='公職'?r.procedure:r.office)
  const view=actions(s),reply=campaign(s)?.reply
  if(reply)view.detail.unshift(reply)
  return {date:s.date,...view,history:s.history.map(r=>({...r})),positions,ended:false}
}
// 只取剛辦完的這一步。摘要先列答覆、實際承辦和本次實支，原始逐筆事件照常保留。
export function policyDispatch(before:Summit,after:Summit,id:string){
  const lines=after.history.slice(before.history.length).map(r=>r.text)
  const old=campaign(before),o=campaign(after),mode=id.slice(prefix(before).length)
  if(!old||!o||!/^(team|flood|check)-/.test(mode))return {summary:'',details:lines.join('')}
  const by=mode.startsWith('team-')?o.lead:mode.startsWith('flood-')?o.disaster?.by:o.findings?.by
  const who=by===undefined?mode.startsWith('flood-')?'兩地先行處理':'主管部門':after.people[by].name
  const delegate=mode.match(/^(?:team|flood|check-counter)-(\d+)$/)
  const n=delegate?lines.findIndex(text=>text.startsWith(after.people[Number(delegate[1])].name)&&/接受|婉拒/.test(text)):-1
  const answer=n<0?'':lines.splice(n,1)[0]
  const summary=answer+'實際接手 · '+who+'，中央本次支出 '+(old.balance-o.balance)+' 點。'
  return {summary,details:lines.join('')}
}
export function policyStep(s:Summit,id:string):Summit{
  if(s.phase!=='施政'||id==='next'||!actions(s).options.some(x=>x.id===id))throw invalid()
  const q=structuredClone(s),o=campaign(q),mode=id.slice(prefix(q).length)
  if(mode==='receipt')revisit(q,chief(q)!)
  else if(!o)start(q,mode.slice(5) as Proposal)
  else if(o.stage==='會商')agree(q,o,mode.slice(5))
  else if(o.stage==='汛情')flood(q,o,mode.slice(6))
  else if(o.stage==='覆核')verify(q,o,mode.slice(6))
  else if(o.stage==='接班')succession(q,o,mode)
  else throw invalid()
  if(o&&!q.policy?.nominees){
    const {summary}=policyDispatch(s,q,id)
    if(summary)o.reply=summary
    else delete o.reply
  }
  return q
}
