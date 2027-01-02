import {assessmentSummary} from './officials/review.ts'
import {voiced} from './voices.ts'
import {detained,mayServe,payGrade} from './officials/model.ts'
import {regionView} from './leadership.ts'
import {Converter} from 'opencc-js/t2cn'
import type {Bundle} from '../runtime/world.ts'
import {civicLabels} from './api.ts'
import type {Dossier,Fact,Officer,RecordLine,View} from './api.ts'
import {delivery,gathering,pending,stopForNotice,visiting} from './game.ts'
import {financeView} from './finance.ts'
import {dealsView} from './deals.ts'
import {blocsView} from './blocs.ts'
import {inspectionPost,supervisorLabel} from './inspectionCareer.ts'
import {deskView} from './oversight.ts'
import {justiceView} from './justice.ts'
import {casesView} from './cases.ts'
import {studentView} from './childSupport.ts'
import {kinView} from './kin.ts'
import {holdingsView,sharesOverview} from './holdings.ts'
import {enterpriseValue,enterpriseView} from './enterprise.ts'
import {appraisalCase,followingProject,type Game} from './life.ts'
import {atWork,town,home,me,postHistory,personPost} from './society.ts'
import {agencyName,boss,canRecommend,dutySeat,isCentral,gradeName,officeStats,placeName,regions,termCalendar,title,type Person} from './officials.ts'
import {age,date,span,year,ym,isoEnd} from './time.ts'
import {historyFacts,pressAt} from './history.ts'
import {visibleNetwork,contactActions} from './network.ts'
import {disputesView} from './disputes.ts'
import {coordination} from './directives.ts'
import {governanceView} from './governance.ts'
import {policyView} from './policy.ts'
import {livingParent,careWarning,homePromises} from './household.ts'
import {atRisk} from './commitmentTime.ts'
import {councilView,exchangesView} from './council.ts'
import {centralReport} from './centralElection.ts'
import {centralDuties,centralRoles,hasCentralPost,servingOffice} from './officials/centralService.ts'
import {publicRoster,centralTitle} from './officials/congress.ts'
import {intentView} from './directory.ts'
import {planning,recused} from './assignments.ts'
import {offerTerms,careerGuidance,requestedOffice,sponsor} from './officials/appointments.ts'
import {carePolicy,familyView} from './family.ts'

const inclinations:Record<string,string>={
  爭取主政:'對能主持全局的職缺更有興趣',返鄉安家:'優先留任或轉回家鄉',
  專業深耕:'重視對口業務和專業培訓',安穩任滿:'傾向留在現職完成任期',
  跨省歷練:'願意考慮異地交流',培養後進:'願意指導晚輩，也可能具名推薦',
  進入省直:'留意省直部門的任免'
}
const simplified=Converter({from:'tw',to:'cn'})
const normalize=(s:string)=>simplified(s).toLowerCase().replace(/\s/g,'')
function card(g:Game,p:Person,lead?:number):Officer{
  const w=g.w,t=w.t,c=g.circle.find(a=>a.id===p.id)
  const here=atWork(w,p)
  const last=p.terms.at(-1)
  const place=p.seat===null&&!hasCentralPost(w,p)&&last?w.seats[last.seat].place:here
  const relation=p.id===w.player?'本人':p.id===w.spouse?'配偶':p.seat===null&&!hasCentralPost(w,p)?'已卸任':lead===p.id?supervisorLabel(g,me(g).id,p.id):c?.times?
    (c.respect>=67?'互相信任':c.respect<40?'意見分歧':'曾經往來'):c?.reason==='直屬上司'?'前上司':
    c?.reason??(me(g).seat===null||here!==town(g)?'未曾接洽':!isCentral(here)?'同地任職':
      dutySeat(w,p)?.agency===dutySeat(w,me(g))?.agency?'同機關任職':'其他機關')
  const title=[centralTitle(p,t),...centralRoles(w,p,t).filter(r=>p.seat!==null||!centralDuties(w,p).includes(r.office)).map(r=>r.office)].filter(Boolean).join(' · ')
  return {id:p.id,name:p.name,age:age(p.birth,t),place:placeName(place,t),post:personPost(w,p)+(title?' · '+title:''),
    grade:gradeName(p.grade,t),relation}
}
export function findPeople(g:Game,text:string){
  const w=g.w,t=w.t
  const q=normalize(text.slice(0,36)),lead=boss(w,me(g).id)?.id
  const result:Officer[]=[]
  if(!q)return result
  const names=regions.map(({id})=>normalize(placeName(id,t)))
  for(const p of w.people){
    const key=normalize(p.name+' '+personPost(w,p)+' '+gradeName(p.grade,t)+' '+centralTitle(p,t))
    const place=p.seat===null&&!hasCentralPost(w,p)?w.seats[p.terms.at(-1)?.seat??-1]?.place??p.home:atWork(w,p)
    if(key.includes(q)||names[place].includes(q))result.push(card(g,p,lead))
  }
  return result.sort((a,b)=>Number(b.name===text)-Number(a.name===text)||Number(a.post==='已退休')-Number(b.post==='已退休'))
}
export function dossier(g:Game,id:number):Dossier{
  // 名冊和往來選項共用可知的任職資訊，未公開拘束並非公示的職務變動。實際接洽另按當下資格核對。
  const target=g.w.people[id]
  if(target&&g.w.player!==id&&detained(target,g.w.t)){
    const people=g.w.people.slice()
    people[id]={...target,custody:undefined,additionalCustody:undefined}
    g={...g,w:{...g.w,people}}
  }
  const w=g.w,t=w.t,p=w.people[id]
  if(!p)throw Error('找不到這名官員')
  const self=id===w.player,lead=boss(w,me(g).id)?.id,c=g.circle.find(a=>a.id===id)
  const household=self||id===w.spouse,shared=c?.shared
  const f=home(g)
  const bio:Fact[]=[
    {label:'出生年月',value:ym(p.birth)+' · '+p.sex},{label:'成長地',value:placeName(p.home,Math.max(0,p.entered))},
    {label:'學歷與業務',value:p.education+' · '+p.field},
    {label:'入職時間',value:ym(p.entered)},{label:'政治面貌',value:p.party?'中共黨員':'群眾'}
  ]
  const goal=self?p.goal:shared?.goal
  if(self?p.seat!==null&&mayServe(p,t):goal||lead===p.id)bio.push({label:'目前意向',value:self?'半月日程 · '+(g.schedule.length?g.schedule.join('／'):g.focus+' × 3'):p.seat===null?personPost(w,p):
    !goal?supervisorLabel(g,me(g).id,p.id)+' · 尚待本人說明':(shared?ym(shared.at)+' 往來所知 · ':'')+goal+' · '+(inclinations[goal]??'共事觀察')})
  if(household&&f){
    const status=self?f.spouse?'配偶從事'+f.spouse.job+'工作':'未婚':'本人配偶'
    bio.push({label:'家庭近況',value:status+(f.children.length?'，有子女':'')+(f.apart?'，兩地生活':'')})
    if(!self)bio.push({label:'共同家計',value:f.pressure>1?'最近家計吃緊':f.apart?'兩地開銷拖累家計':
      f.debt?'共同帳還有借款要還':'共同帳無借款'})
  }
  else if(shared)bio.push({label:'家庭近況',value:ym(shared.at)+' 當面得知 · '+shared.family},
    {label:'往來所知',value:ym(shared.at)+' · '+shared.finances})
  const links=p.links.filter(([at,kind,other])=>at<=t&&(self||other===w.player||
    (g.contacts.includes(other)&&g.contacts.includes(p.id)&&kind==='共事'&&at>=g.joined))).toReversed().map(([at,kind,other])=>({label:ym(at)+' · '+kind,value:w.people[other].name}))
  const memories=g.network?.ties[id]?.events??[]
  for(const event of memories.slice(-12))links.unshift({label:ym(event.at)+' · '+event.kind,value:event.detail})
  const hint=visiting(g,id)
  return {...card(g,p,lead),bio,links,terms:postHistory(w,p),canVisit:!hint,canRecommend:canRecommend(w,id,t),
    actions:self||g.ended||me(g).seat===null||!mayServe(me(g),t)?[]:contactActions(g,id),hint:hint||(p.seat===null?'卸任後仍可透過舊識探詢消息，無正式任免權。':'請益可增進業務能力，合作會留下共事紀錄。')}
}
import {vitalityView} from './vitality.ts'
import {exitView,retirementForecast} from './separation.ts'
import {estateView,estateTime} from './estate.ts'
import {venturesView} from './ventures.ts'
import {commitments} from './commitments.ts'
import {legacySummary} from './legacy.ts'
// 提名當期留的是本人已採認材料的出處。每次閱覽仍依當前可見卷宗查原件。
export function reviewReceipt(g:Game,region:View['region']):View['reviewReceipt']{
  const p=me(g),review=p.assessment
  if(!review||review.at>g.w.t)return
  const files:NonNullable<View['reviewReceipt']>['files']=[]
  for(const ref of review.receipts){
    if(ref.at>review.at)continue
    const prefix=ym(ref.at)+' 驗收 · '+(ref.lead?'主持':'參與')+' · '
    if(ref.kind==='project'){
      const row=g.projects.find(v=>v.serial===ref.id&&v.owner===p.id&&v.due===ref.at&&v.result==='達標')
      if(row)files.push({text:prefix+appraisalCase(row)})
    }else{
      const work=g.works[ref.id],card=region.cards.find(v=>v.id===ref.id)
      if(card&&work?.player&&work.id===ref.id&&work.done===ref.at&&work.pass)
        files.push({text:prefix+card.place+'「'+card.title+'」',work:ref.id})
    }
  }
  const s=g.w.seats[review.seat]
  return {heading:date(review.at)+' · '+placeName(s.place,review.at)+' '+title(s,review.at),
    summary:'本次重視「'+review.priority+'」。'+review.proof+'。'+review.experience+review.gaps,files}
}
// 辦公桌備忘只讀取本人已有的資料。它不進來文佇列，不攔截快轉，略過只及本任。
export function workAdvice(g:Game,v:Pick<View,'decision'|'policy'|'boss'|'active'>):View['advice']{
  const p=me(g),t=g.w.t,term=p.terms.at(-1),muted=g.mutedAdvice
  if(g.ended||!v.active||v.decision||!term||p.seat===null||p.assignment||p.handover!==undefined||
     term.seat!==p.seat||muted?.seat===term.seat&&muted.from===term.from)return
  const advice:NonNullable<View['advice']>={}
  const {boss:head,policy}=v
  const early=t-term.from<12,plan=g.schedule.length?g.schedule:[g.focus]
  if(early&&head&&!plan.includes('經營人脈')&&!visiting(g,head.id)&&!recused(g,g.w.people[head.id])){
    const contact=g.circle.find(c=>c.id===head.id)
    if(!contact?.times||contact.last<term.from)advice.visit={id:head.id,name:head.name}
  }
  const led=p.results?.some(([at,,pass,lead,,handled=at])=>pass&&lead&&at>t-72&&at<=t&&handled>=p.inGrade)
  const eligible=!policy.inspection&&!policy.blocked&&policy.leads.length&&policy.topics.length
  const funded=policy.funds.some(f=>f.cost>0&&f.cost<=policy.budget)
  if(eligible&&early)advice.proposal='本任還能提出一項工作目標，先選議題與承辦人。'
  if(!led&&g.w.national&&!policy.inspection){
    const tracked=followingProject(g)
    const ongoing=policy.history.find(m=>m.current&&m.status==='執行中'&&!m.paper)
    if(tracked&&tracked.due-t>=3-tracked.followed!&&!plan.includes('主持工作'))
      advice.host='本級還缺主持成果。手上的公文要再跟辦 '+(3-tracked.followed!)+' 期，達標後才能計入。'
    else if(ongoing&&ongoing.progress<100&&ongoing.slots<12&&!plan.includes('主持工作'))
      advice.host='本級還缺主持成果。排入主持工作可推進「'+ongoing.name+'」，驗收達標後才計入。'
    else if(!early&&eligible&&funded)
      advice.proposal='近三年還沒有本級主持達標紀錄。可提出動支經費的任期計畫，驗收達標後才計入。'
  }
  return advice.visit||advice.proposal||advice.host?advice:undefined
}

export function display(g:Game,b:Bundle):View{
  const w=g.w,p=me(g),t=w.t,q=g.locals[town(g)],f=home(g),head=boss(w,p.id)
  const last=g.log.at(-1)
  const briefing=last?.text===g.briefing?g.wording?.receipts?.[g.log.length-1]??g.briefing:g.briefing
  const local=dossier(g,p.id),active=servingOffice(w,p),centralOnly=p.seat===null&&hasCentralPost(w,p)
  const roster=publicRoster(w)
  const member=(id:number)=>({id,name:w.people[id].name})
  const difficulty=w.difficulty??'標準'
  const kin=kinView(g),family=familyView(p,f,t,town(g),kin.people.find(k=>k.role==='配偶')?.balance)
  family.pupils=studentView(g)
  if(!livingParent(g))family.options=family.options.filter(o=>o.id!=='parents')
  const letter=voiced(pending(g),t,regions[town(g)].key)
  const decision=letter?delivery(g,letter).decision:null,dinner=family.options.find(o=>o.id==='gather')
  const invitations=dinner?gathering(g):undefined
  if(dinner)dinner.disabled??=invitations?.disabled
  const moving=decision&&family.options.find(o=>o.id==='retire-home')
  if(moving)moving.disabled??='請先答覆辦公桌上的決定。'
  const guidance=careerGuidance(w,p,t),{hints,need}=guidance,exit=exitView(g)
  const goal=centralOnly?(active?'現任'+centralDuties(w,p)+'，已交回原職權。':'中央職務暫停履職。'):p.seat===null?exit.detail[0]??exit.summary:guidance.goal
  const outstanding=g.projects.filter(v=>!v.result).sort((a,b)=>a.due-b.due),tracked=followingProject(g)
  const relations=visibleNetwork(g),target=requestedOffice(w)
  const request=target?.agency?agencyName(target.agency,t):target?placeName(target.place,t):undefined
  const ap=relations.appointment
  if(ap&&!ap.kept){
    const target=dossier(g,ap.person),intent=target.actions.find(o=>o.id===ap.action)
    ap.blocked=ap.paused?'暫停履職，原約期限仍在計算。':!target.canVisit?target.hint:intent?.disabled
  }
  const course=g.course?'在職進修 · 每半月優先排兩個時段，還需 '+Math.max(0,(g.course.target-p.training)*6-(g.study??0))+' 時段，'+ym(g.course.due)+' 截止。':''
  const objective=!g.ended&&course?course:!g.ended&&g.promise>=t?'照護承諾 · '+ym(g.promise)+' 前需安排 '+(f.arrangement?.careNeed??carePolicy.elder)+' 個時段，已完成 '+g.care+' 個。':
    g.ended?'請至履歷、紀事與家庭帳回顧這一生。':outstanding.length?
    '待查驗 '+outstanding.length+' 件 · 最近一次在 '+ym(outstanding[0].due)+'。'+(tracked?'主持工作跟辦 '+tracked.followed+'／3 期。':''):goal
  const current=p.seat===null?undefined:w.seats[p.seat]
  const cycle=current&&w.national?termCalendar(current,t+1):undefined
  const profile:Fact[]=w.national&&active&&current?[
    {label:'現職及到任',value:placeName(current.place,t)+' · '+personPost(w,p)+'，'+ym(p.terms.at(-1)!.from)+' 起'},
    {label:'職務與待遇',value:gradeName(p.grade,t)+'職務，按'+gradeName(payGrade(p,t),t)+'標準試算。'+(p.payStep?ym(p.payStep.from)+' '+p.payStep.name+'，權限仍按現職。':'')},
    ...(cycle?[{label:'下次'+cycle.name,value:ym(cycle.next)+(retirementForecast(p,t)<=cycle.next?'，需先辦到齡交接。':'，提前半年考察。')}]:[]),
    {label:'預計到齡',value:ym(retirementForecast(p,t))+'，按現職及當期制度試算。'}
  ]:[]
  const region=regionView(g,!!decision)
  const result:View={intent:intentView(g),commitments:[],start:g.start,t,year:year(t),date:date(t),elapsed:span(t-g.joined),me:local,retire:exit.summary,ended:g.ended,
    active,centralReport:centralReport(g),...centralOnly&&{centralOnly},
    ...roster&&{committee:{term:roster.term,at:roster.day??date(roster.at),full:roster.full,alternate:roster.alternate,
      vacancies:roster.vacancies,principals:roster.principals.map(member),reserves:roster.reserves.map(member)}},
    confined:detained(p,t),stopForNotice:stopForNotice(g),
    exit,vitality:vitalityView(g),legacy:legacySummary(g),estate:estateView(g),ventures:venturesView(g),after:(estateTime(g)-t)/24,
    team:g.contacts.map(id=>card(g,w.people[id],head?.id)),boss:head?card(g,head,head.id):undefined,
    stats:[...officeStats(w,t),...(regions[town(g)].province==='福建省'?historyFacts(b,t):[])],bio:[
      ...(g.start.entry?[{label:'入仕經歷',value:placeName(p.home,g.joined)+'籍，'+g.start.entry+'報到，無公職前史。'+
        (active&&current?.secretary?'只按本人分工整理調研材料，領導的簽批、任免及表決權不隨行。':'')}]:[]),
      active&&!centralOnly?{label:'難度與去向',value:difficulty+' · '+w.preference}:{label:'難度',value:difficulty},
      ...(active&&request!==undefined&&w.follow?[{label:'跟隨意願',value:request+' · '+w.people[w.follow.id].name+'任內，至 '+ym(w.follow.until)}]:[]),
      ...(active?offerTerms(w):[]),{label:'出生年月',value:ym(p.birth)+' · '+p.sex},{label:'政治面貌',value:p.party?'中共黨員':'群眾'},...(g.start.scenario||g.start.route||g.start.mirror?
        [{label:'接任日期',value:date(g.joined)},{label:'入仕時間',value:ym(p.entered)+' · 從業 '+span(t-p.entered)},{label:'學歷與業務',value:p.education+' · '+p.field+'（原專業未載）'}]:
        [{label:'家庭出身',value:g.start.background},{label:'學歷專業',value:g.start.education+' · '+g.start.major}]),
      {label:'身分',value:p.seat===null?personPost(w,p):!g.start.scenario&&!g.start.route&&!g.start.mirror&&t-g.joined<24?'見習中':'正式幹部'},{label:'分工',value:inspectionPost(g,p.id)?.title??(p.assignment?w.seats[p.assignment.seat].field+' · 交流協辦':centralOnly?centralDuties(w,p):p.seat===null?'已交接':w.seats[p.seat].field)},
      ...profile,
      {label:'現級年資',value:span(t-p.inGrade)},{label:'培訓累計',value:p.training+' 個月'+(p.training<36?'，另 '+(g.study??0)+'／6 時段':'，已達認列上限')},
      {label:'進修安排',value:course||((need>p.training?'下一級還需 '+(need-p.training)+' 個月。':'')+'六個未占用的培訓時段折算一個月，累計至 36 個月。')},
      ...(active&&!centralOnly?hints:[]),
      ...(w.leadership?.terms??[]).filter(a=>a.person===p.id&&a.office!=='公職'&&a.office!=='中央委員'&&a.from<=isoEnd(t))
        .map(a=>({label:a.office,value:a.procedure+' · '+a.from+(a.to&&a.to<=isoEnd(t)?' 至 '+a.to:centralRoles(w,p,t).includes(a)?' 起，現任':' 起，已交接')})),
      ...(w.national&&(p.grade>=6||p.central?.length)?
        [{label:'中央身分',value:centralTitle(p,t,true)||'本屆無委員身分。任職與黨代表大會選舉分開。'},
          ...(p.central??[]).map(q=>({label:'第'+q.term+'屆 · '+q.route+q.role,
            value:date(q.from)+(q.order?' · 本局候補第 '+q.order+' 順位':'')+(q.to!==undefined?' 至 '+date(q.to)+' '+q.vacated:' 起，現任')}))]:[]),
      ...assessmentSummary(w),
      {label:'最近評語',value:g.appraisal}],
    governance:isCentral(town(g))?[]:(['economy','budget','debt','work','service','stability','safety','support'] as const)
      .map(k=>({label:civicLabels[k],value:q[k]+'／100'})),
    region,reviewReceipt:reviewReceipt(g,region),stamina:'健康上限 '+g.health+' · 調研線索 '+g.insight+'/6'+
      (g.fieldwork?.found.length?' · '+placeName(g.fieldwork.place,t)+'，最早一條於 '+date(g.fieldwork.found[0])+' 取得，半年內有效':'')+
      (g.load&&g.load>=5?' · '+(g.load>=10?'負荷很重':'工作繁忙')+'，恢復放慢':'')+
      (g.exhaustion?' · 過勞 '+g.exhaustion+' 期':'')+(g.energy<30?'。情報與督辦效果下降，建議安排休養。':''),
    merit:p.merit,skill:p.skill,trust:p.trust,energy:g.energy,goal,
    deadlines:atRisk(g),exchanges:exchangesView(g),homePromises:homePromises(g),careWarning:g.ended?'':careWarning(g),council:councilView(w),
    relations,preference:w.preference??'服從安排',policy:policyView(g,!!decision),province:governanceView(g,!!decision),coordination:coordination(g,!!decision),disputes:disputesView(g,!!decision),
    focus:g.focus,schedule:g.schedule,lastSchedule:g.lastSchedule,visits:g.visits.length,decision,
    pursuits:g.pursuits??[],planning:planning(g),
    orders:{...g.orders},kin,holdings:holdingsView(g),enterprise:enterpriseView(g),finance:financeView(g),
    deals:dealsView(g),blocs:blocsView(g),
    cases:casesView(g),justice:justiceView(g),duty:deskView(g),
    family:{...family,guests:invitations?.guests??[],assets:(f.assets+sharesOverview(g)+enterpriseValue(g,true))/100},
    log:g.log.toReversed().map(({source,...entry},i)=>
      ({...entry,text:g.wording?.receipts?.[g.log.length-1-i]??entry.text})),news:pressAt(b,t,regions[town(g)].province),briefing,objective}
  result.commitments=commitments(g,result,{endorser:sponsor(w,p,t),following:request})
  result.advice=workAdvice(g,result)
  return result
}
