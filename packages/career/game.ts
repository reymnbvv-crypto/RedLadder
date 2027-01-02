import {nationalPolicyTick,answerNationalPolicy} from './centralPolicy.ts'
import {answerCentral,centralTick,answerReform} from './centralElection.ts'
import {atRisk} from './commitmentTime.ts'
import {oldWorkStep,workDecision,submissionCost,supervise,assignmentReport,workAction,workStep,answerWork,briefingAt} from './leadership.ts'
import {story,responsibility} from './works.ts'
import {access,checkAim,registerAim,pursueOpening} from './directory.ts'
import {stageScenario,takeRole,takeExitRole,sceneWorld} from './scenes.ts'
import scenes from '../../data/scenarios/careerScenes.json' with {type:'json'}
import {resolveApproach,approachStep} from './approach.ts'
import {answerMeeting,meetingBrief,meetingDecision,setMode,hasMeeting} from './council.ts'
import {planMeetings} from './council.ts'
import {inspectionCareerSchema,inspectionCareerAction,initInspectionCareer,inspectionLead,inspectionPost,supervisorLabel} from './inspectionCareer.ts'
import {visitSchema,visitAction,patrolReminders} from './visit.ts'
import {deskSchema,deskAction,deskDecision,answerDesk,preserveDesk} from './oversight.ts'
import {orderText,delegated} from './orders.ts'
import {takeMirror,mirrorWorld,introduce} from './mirror.ts'
import {beginTrial} from './trial.ts'
import {newVitality,initVitality,vitalitySchema,vitalityTick,vitalityDecision,answerVitality,vitalityAction} from './vitality.ts'
import {newEstate,estateSchema,estateAction,estateTick,settleEstate,estateAfter} from './estate.ts'
import {newVentures,venturesSchema,venturesTick,venturesAction,ventureDecision,answerVenture} from './ventures.ts'
import {newExit,exitSchema,exitDecision,exitAction,answerExit,exitTick,checkRetirements} from './separation.ts'
import {newLegacy,legacySchema,legacyDecision,legacyAction,answerLegacy,rememberDeparture,legacyTick} from './legacy.ts'
import {balance,lifeRoutes,mortalities,mirrors,trials,domains,pursuits,type Domain,type Orders} from './api.ts'
import {assetSchema,newHoldings,syncHoldings,holdingsTick,assetAction,checkAsset,assetResolve,assetReply} from './holdings.ts'
import {settleChildCredit,spendEducation} from './childSupport.ts'
import {kinSchema,syncKin,kinTick,kinAction,changeKin} from './kin.ts'
import {businessOffer,businessAnswer,businessSchema,newEnterprise,syncEnterprise,enterpriseTick,businessAction,businessResolve,businessReply} from './enterprise.ts'
import {financeSchema,syncFinance,financeTick,financeAction} from './finance.ts'
import {dealSchema,dealAction,currentDeal,dealResolve,contactReply,incoming} from './deals.ts'
import {blocSchema,blocAction,personalBloc} from './blocs.ts'
import {rightSchema,rightsDecision,answerRight,rightAction} from './justice.ts'
import {caseSchema,caseAction,caseResolve} from './cases.ts'
import {z} from 'zod'
import {centralDuties,hasCentralPost,servingOffice} from './officials/centralService.ts'
import {mayHold,mayServe,detained} from './officials/model.ts'
import {beforeAdvance,family,officer,unit,record,tenure} from './events.ts'
import {agencyName,isCentral,province,regionKey} from './officials/regions.ts'
import {meetingModes,scenarios,backgrounds,budgets,entryAge,entryTracks,requiredSchool,focuses,majors,schools,difficulties,preferences,intents,spouseTypes,type Action,type Decision,type Setup} from './api.ts'
import {presentEvent} from './eventText.ts'
import {addPlayer,dutySeat,answerOffer,boss,index,trainingNeed,reviewOptions,submitReview,gradeName,placeName,entryPlaces,places,title,type Hooks} from './officials.ts'
import {type Game,appraisalCase,followProject,note,enqueue,resolve,reviewProjects,scheduleEvents,projectDecision,fileRoutine,orderAgenda,recallDecision} from './life.ts'
import {householdRecovery,planning,recover,timetable} from './assignments.ts'
import {occupiedLabel,previewSchedule,taskLabel} from './timetable.ts'
import {home,me,meet,newSociety,societyStep,town,updateCircle,personPost,hooks} from './society.ts'
import {estimate,expenseText,household,money,spend} from './family.ts'
import {initHousehold,familyTick,familyResolve,familySpend,familyDecision,offerFacts,livingParent,careSlots,syncHousehold,owesCare} from './household.ts'
import {retiredGuide,offerRecommendation,contactActions,recordTie,outreach,workFor,closePledges,prioritize,routineContact,discussionSucceeds} from './network.ts'
import {deferTerms,offerTerms,needsRotation,recommendation} from './officials/appointments.ts'
import {disputeStep,disputeAction,resolveDispute,disputeDecision} from './disputes.ts'
import {congressDecision,answerCongress} from './officials/congress.ts'
import {directiveStep,directiveDecision,directiveAction} from './directives.ts'
import {crisisStep,crisisDecision} from './crisis.ts'
import {governanceStep,allocationDecision,provinceAction,provinceEvidence} from './governance.ts'
import {scope as policyScope,proposePolicy,policyDecision,policyEvidence,workOnPolicy,policyStep} from './policy.ts'
import {date,limit,month,roll,span,year,ym} from './time.ts'

const id=z.string().min(1).max(64)
const setupSchema=z.strictObject({
  entry:z.enum(entryTracks).optional(),
  mortality:z.enum(mortalities).optional(),route:z.enum(lifeRoutes).optional(),
  mirror:z.enum(mirrors).optional(),inspection:z.enum(['紀檢','監察']).optional(),
  trial:z.enum(trials).optional(),
  audition:z.literal('雙職家庭').optional(),
  scenario:z.enum(scenarios).optional(),
  year:z.union([z.literal(1979),z.literal(1991)]),seed:z.int().min(0).max(999999),
  name:z.string().trim().min(1).max(12).regex(/^[^\u0000-\u001f<>]+$/),sex:z.enum(['男','女']),
  age:z.int().min(19).max(29),month:z.int().min(1).max(12),
  background:z.enum(backgrounds),education:z.enum(schools),major:z.enum(majors),
  place:z.int().refine(n=>n===-1||entryPlaces.some(p=>p.id===n)),party:z.boolean(),married:z.boolean(),
  difficulty:z.enum(difficulties).default('標準'),spouseType:z.enum(spouseTypes).default('一般')
})
const actionSchema=z.discriminatedUnion('type',[
  exitSchema,vitalitySchema,estateSchema,venturesSchema,legacySchema,
  z.strictObject({type:z.literal('after'),years:z.int().min(0).max(30)}),
  assetSchema,kinSchema,businessSchema,financeSchema,dealSchema,blocSchema,caseSchema,rightSchema,inspectionCareerSchema,visitSchema,deskSchema,
  z.strictObject({type:z.literal('order'),area:z.enum(domains),mode:z.enum(meetingModes)}),
  z.strictObject({type:z.literal('advance'),ticks:z.int().min(1).max(1200),watch:z.literal(true).optional()}),
  z.strictObject({type:z.literal('choose'),id}),
  z.strictObject({type:z.literal('dismissAdvice')}),
  z.strictObject({type:z.literal('budget'),budget:z.enum(budgets)}),
  z.strictObject({type:z.literal('priority'),key:z.string().max(64)}),
  z.strictObject({type:z.literal('plan'),focus:z.enum(focuses),schedule:z.array(z.enum(focuses)).refine(a=>!a.length||a.length===3),
    pursuits:z.array(z.enum(pursuits)).max(pursuits.length).refine(a=>a.length===new Set(a).size).optional()}),
  z.strictObject({type:z.literal('visit'),id:z.int().nonnegative(),intent:z.enum(intents)}),
  z.strictObject({type:z.literal('spend'),id,guest:z.int().nonnegative().optional()}),
  z.strictObject({type:z.literal('meeting'),mode:z.enum(meetingModes)}),
  z.strictObject({type:z.literal('works'),id:z.int().nonnegative(),mode:z.enum(['inspect','direct','assign','release','appeal','refer']),person:z.int().nonnegative().optional()}),
  z.strictObject({type:z.literal('dispute'),key:z.string().min(1).max(160)}),
  z.strictObject({type:z.literal('directive'),key:z.string().min(1).max(160)}),
  z.strictObject({type:z.literal('province'),key:z.string().min(1).max(144)}),
  z.strictObject({type:z.literal('policy'),topic:z.string().min(1).max(32),lead:z.int().nonnegative(),fund:z.int().min(0).max(2)}),
  z.strictObject({type:z.literal('aim'),key:z.string().max(240)}),
  z.strictObject({type:z.literal('preference'),value:z.enum(preferences)})
])
export function parseSetup(raw:unknown):Setup{
  const parsed=setupSchema.safeParse(raw)
  if(!parsed.success)throw Error('請檢查姓名、出生月、年齡與入仕資料。')
  const s=parsed.data
  if(s.entry){
    if(s.route||s.mirror||s.trial||s.audition||s.scenario||s.inspection)throw Error('機關入仕限一般生涯，不能併用試玩或紀檢監察分工。')
    if(schools.indexOf(s.education)<schools.indexOf(requiredSchool(s.entry)))throw Error(s.entry+'報到至少須有'+requiredSchool(s.entry)+'學歷。')
    if(s.entry==='領導秘書'&&!s.party)throw Error('省委辦公廳領導秘書須有黨員資格。')
  }
  if(s.route&&(s.year!==1991||s.seed!==scenes.seed||s.scenario||s.audition||s.trial||s.mirror||s.inspection))throw Error('離職試玩須使用原定的任職前史。')
  if(s.mirror&&(s.year!==1991||s.seed!==scenes.seed||s.scenario||s.audition||s.trial))throw Error('角色對照須使用原定的案件時間線。')
  if(s.inspection&&(s.mirror||s.scenario||s.audition||s.inspection==='紀檢'&&!s.party||s.inspection==='監察'&&s.year===1979))
    throw Error('選擇紀檢線須有黨員資格。1979 年尚未恢復行政監察機關。')
  if(s.trial&&(s.year!==1991||s.seed!==scenes.seed||s.scenario!=='takeover'))throw Error('重案試玩須使用原定交接劇本。')
  if(s.audition&&(s.year!==1991||s.seed!==scenes.reunion.seed||s.scenario||!s.married||!s.party||s.spouseType!=='幹部'))
    throw Error('雙職家庭試玩須使用原定夫妻的報到資料。')
  if(s.year===1979&&s.education==='研究生')throw Error('本批 1979 年入仕限中專、大專與大學學歷。')
  if(s.married&&s.age<(s.year===1979?20:22)-(s.sex==='女'?2:0))throw Error('本劇本開局時尚未達到結婚年齡。')
  if(s.age<entryAge(s.education))throw Error('依本劇本學制，尚未達到畢業年齡。')
  return s
}
export function parseAction(raw:unknown):Action{
  const parsed=actionSchema.safeParse(raw)
  if(!parsed.success)throw Error('無效的生涯操作。')
  return parsed.data
}
// 1991 直開要重走 300 個半月。匯入或對照同一起局時只共用最後一份無玩家前史，
// 本人、職權、家庭與之後的每個指令仍逐局建立。不同種子及史料保留席不得混用。
let lastOpening:{key:string;json:string}|undefined
function opening1991(seed:number,protectedCities:readonly string[]|undefined,audition:Setup['audition'],national:boolean):ReturnType<typeof newSociety>{
  const key=JSON.stringify([seed,protectedCities,audition,national])
  if(lastOpening?.key!==key){
    const world=newSociety(seed,protectedCities,national&&!audition)
    for(let t=1;t<=300;t++)societyStep(world,t,undefined,undefined,audition?'1AB 試玩前史':undefined)
    lastOpening={key,json:JSON.stringify(world)}
  }
  return JSON.parse(lastOpening.json)
}
export function personalState(){
  return {vitality:newVitality(),ventures:newVentures(),legacy:newLegacy(),estate:newEstate(),exit:newExit(),
    kin:{people:[]},holdings:newHoldings(),enterprise:newEnterprise(),
    orders:Object.fromEntries(domains.map(k=>[k,'重點親議'])) as Orders,orderId:0}
}
// 隔離對照由驗收工具指定，玩家建局、版本辨識與匯入不接受範圍參數。
export function start(raw:Setup,protectedCities?:readonly string[],scope:'全國'|'皖閩對照'='全國'):Game{
  let setup=parseSetup(raw)
  let {seed}=setup
  const s=setup.mirror?mirrorWorld(protectedCities,setup.mirror):(setup.route||setup.scenario)?sceneWorld(protectedCities):setup.year===1991?opening1991(seed,protectedCities,setup.audition,scope==='全國'):newSociety(seed,protectedCities,scope==='全國')
  const joined=s.w.t
  const role=setup.mirror?takeMirror(s,setup.mirror):setup.route?takeExitRole(s,setup.route):setup.scenario?takeRole(s,setup.scenario):null
  if(role){setup=setup.trial?{...role.setup,trial:setup.trial}:role.setup;seed=setup.seed}
  const counties=s.w.national?entryPlaces:places
  const place=setup.place===-1?counties[roll(seed,0,joined,41,counties.length)].id:setup.place
  const birth=joined-(month(joined)-setup.month+12)%12*2-24*setup.age
  const education=setup.education,bg=setup.background
  const skill=52+schools.indexOf(education)*5+(bg==='知識分子'?4:0)
  const trust=54+(bg==='高幹子弟'?8:bg==='基層幹部'?5:0)
  const field=({財經:'財政',中文:'文教',法律:'綜合',工業:'工業',農業:'農業'} as const)[setup.major]
  const p=role?.p??addPlayer(s.w,joined,{...setup,track:setup.entry,birth,home:place,field,skill,trust})
  s.w.difficulty=setup.difficulty
  s.w.preference='服從安排'
  if(!role)p.early=''
  const station=setup.entry?s.w.seats[p.seat!].place:place
  if(role){
    // 只補玩家專有的分帳約定。原任的子女、居所、收支和配偶都已有前史。
    const f=s.families[p.id]
    f.arrangement=household(p,place,joined,seed,{...setup,married:false}).arrangement!
    if(f.spouse&&f.home!==place){f.arrangement.visits=true;f.arrangement.review=joined+12}
    setup.married=!!f.spouse
  }else s.families[p.id]=household(p,station,joined,seed,setup)
  const g:Game={...s,start:{...setup,place},joined,agenda:[],projects:[],visits:[],energy:85,insight:0,exhaustion:0,health:100,
    ...personalState(),
    focus:'實地調研',schedule:[],nextWork:joined+1,promise:-1,care:0,partyReview:joined+14,exam:-1,documents:0,
    appraisal:'尚待首次考核',reputation:0,log:[],briefing:'',ended:false}
  initHousehold(g)
  initVitality(g)
  if(!setup.audition&&!setup.scenario&&!setup.mirror)initInspectionCareer(g,setup.inspection)
  updateCircle(g)
  if(setup.route){
    g.nextWork=joined+6
    syncFamily(g)
    note(g,'接任',p.name+'已服務 '+span(joined-p.entered)+'。可在履歷比較繼續留任、提前退休與辭去公職。未核准前仍按原職辦事。')
    return g
  }
  if(setup.mirror){syncFamily(g);introduce(g,setup.mirror);return g}
  if(setup.scenario){
    stageScenario(g)
    if(setup.scenario==='study')courseOffer(g)
    syncFamily(g)
    if(setup.trial)beginTrial(g,setup.trial,step)
    // 來安會商保留原議日分工。先按原班底送議，次期才辦理監察人事交接。
    if(setup.scenario!=='policy')initInspectionCareer(g)
    return g
  }
  const path=setup.year===1979?(education==='大學'?'工農兵學員分配':'地方選調'):'畢業分配'
  const lead=boss(s.w,p.id),post=inspectionPost(g,p.id)
  if(setup.entry==='領導秘書'&&lead&&lead.grade>=7){
    meet(g,lead.id,'隨班聽取交代',1)
    note(g,'分工',lead.name+'交代你準備調研摘要，先核對材料，再向本人報告。可在往來中請益，不能代行批示、表決或任免。',lead.id)
  }
  note(g,'報到',path+'。在'+placeName(station,joined)+'擔任'+personPost(g.w,p)+'，'+
    (post?(lead?'編制主管 · '+lead.name+'。':'編制主管待補。')+inspectionLead(g,post)+'。':lead?'向'+lead.name+'報到。':'等候分工。')+
    '先接手一份材料，滿年考核留用。'+(setup.entry?'本局入仕前無公職。可爭取地方副科實缺或下基層交流，按實際履歷考察。':''),lead?.id)
  syncFamily(g)
  return g
}
function syncFamily(g:Game){
  syncKin(g)
  syncHoldings(g)
  syncEnterprise(g)
  syncFinance(g)
}
function settleFamily(g:Game){
  syncFamily(g)
  kinTick(g)
  settleChildCredit(g)
  holdingsTick(g)
  enterpriseTick(g)
  financeTick(g)
  estateTick(g)
  venturesTick(g)
}
function changeOrder(g:Game,area:Domain,mode:Orders[Domain]){
  if(g.orders[area]===mode)return
  if(area==='辦案')preserveDesk(g)
  const owner=officer(me(g).id),text=orderText(area,mode)
  record(g,{id:'order-'+g.orderId,at:g.w.t,kind:'委託範圍',actors:[owner],text},[owner])
  g.orders[area]=mode
  g.orderId++
  note(g,'委託',text)
}
function notify(g:Game,last=town(g)):Hooks['event']{
  return e=>{
    if(e.kind==='人事委託'&&e.seat!==undefined&&e.people.includes(me(g).id)){
      const seat=g.w.seats[e.seat]
      delegated(g,'人事',g.w.t+'-'+(seat.key??seat.id)+'-'+(seat.opening?.contest?.since??g.w.t),unit('組織部門會務組'),e.text)
      return
    }
    if(e.kind==='退休'||e.kind==='辭職')rememberDeparture(g,e.people[0])
    const player=me(g)
    const mine=e.people.includes(player.id)
    const primary=e.people[0]===player.id
    const id=e.people.find(i=>i!==player.id)
    if(mine||e.people[0]===g.w.spouse&&g.w.spouse!==undefined||e.kind==='改組'||(id!==undefined&&g.contacts.includes(id)&&['推薦','任免','退休'].includes(e.kind))){
      note(g,e.kind,e.text,id)
    }
    if(primary&&id!==undefined&&e.kind==='推薦')recordTie(g,id,'引薦',e.text)
    if(!primary)return
    if(e.kind==='落選'){
      if(id!==undefined){
        meet(g,id,'同一職缺的競爭者')
        recordTie(g,id,'競逐',e.text)
      }
      // 落選已登記於紀事，沒有新職權要交接。逐案親議仍可要求每件停讀。
      if(g.orders.人事==='逐案親議')enqueue(g,'人事','本次考察結果',e.text,[{id:'ack-result',title:'留任，記下考察意見',detail:'保留原職和已累積的資歷。'}])
    }
    if(['回任','任免','交流'].includes(e.kind)){
      const t=g.w.t,place=town(g)
      const options:Decision['options']=[{id:'ack',title:'辦理交接',detail:'確認分工、生效日期及原職去向。'}]
      const facts:Decision['facts']=[{key:'currentPost',label:'現職',value:personPost(g.w,player)},{key:'grade',label:'職務層次',value:gradeName(player.grade,t)}]
      if(!isCentral(place))facts.push(...assignmentReport(g,place))
      enqueue(g,e.kind,'任職通知 · '+placeName(place,t),e.text,options,facts)
    }
  }
}
function personalDecision(g:Game){
  return vitalityDecision(g)??exitDecision(g)??ventureDecision(g)??legacyDecision(g)
}
// 已發出的來文保留原文，操作資格從目前的資產、權益及往來重新核對。
function currentNotice(g:Game,entry:Decision):Decision{
  const first=entry.options[0]?.id
  if(!first||!/^(asset|business|contact)-/.test(first))return entry
  const held=detained(me(g),g.w.t)
  const options=held?undefined:first.startsWith('asset-')?assetReply(g,first):
    first.startsWith('business-')?businessReply(g,first):contactReply(g,entry.options)
  if(options?.some(o=>!o.disabled))return {...entry,options}
  const reason=held?'人身受限，暫不能辦理。':'標的或處理權限已變更。'
  return {...entry,options:[{id:'notice-expired-'+first,title:'查閱並結束本件待辦',detail:reason+'原件仍保留，未作承諾或處置。'}]}
}
export function pending(g:Game):Decision|null{
  if(g.ended)return null
  const rights=rightsDecision(g)
  if(rights)return rights
  const life=personalDecision(g)
  if(life)return life
  const duty=deskDecision(g)
  if(duty)return duty
  if(g.centre?.letter)return g.centre.letter.decision
  const o=g.w.offer
  if(!o){
    const options=reviewOptions(g.w)
    if(options.length){
      const entry=g.w.pending.map(i=>g.w.seats[i]).find(s=>s.opening?.contest?.answer==='accept'&&!s.opening.contest.review)
      if(!entry)throw Error('未找到待核的職缺。')
      const c=entry.opening!.contest!
      const file=c.candidates.find(r=>r.id===g.w.player)?.record?.personal
      return {kind:'考察核實',title:'考察補件 · '+title(entry,g.w.t),body:'本次重視「'+c.priority+'」。可請人查證一項既有紀錄。其他人也有機會主動補件。',
        facts:[{key:'place',label:'擬任地',value:placeName(entry.place,g.w.t)},{key:'deadline',label:'比較日期',value:date(c.decision)},
          {key:'remaining',label:'本期剩餘',value:(3-g.visits.length)+' 個時段'},
          ...file?[{key:'personalFile',label:'本人送審履歷',value:file.experience+file.gaps}]:[]],
        options:options.map(v=>v.id==='review-pass'?v:g.visits.length>=3?{...v,disabled:'本半月時段已用完'}:
          {...v,cost:balance('剩餘時段',3-g.visits.length,2-g.visits.length,'個時段')})}
    }
    if(g.agenda.length){
      const entry=recallDecision(g,g.agenda[0])
      if(entry.kind==='施政')return projectDecision(g,entry)
      if(entry.kind==='中期查驗'||entry.kind==='重大卷宗'||entry.kind==='舊案回訪')return workDecision(g,entry)
      if(entry.options[0]?.id.startsWith('petition-'))return disputeDecision(g,entry)
      if(entry.options[0]?.id.startsWith('joint-'))return directiveDecision(g,entry)
      if(entry.options[0]?.id.startsWith('crisis-'))return crisisDecision(g,entry)
      if(entry.options[0]?.id.startsWith('grant-'))return allocationDecision(g,entry)
      if(entry.options[0]?.id.startsWith('mandate-'))return policyDecision(g,entry)
      if(entry.kind==='舊案'||entry.kind==='組織'){
        const choices=entry.options.map(o=>o.id==='join'||o.id==='correct'?
          {...o,cost:g.energy<8?'精力需 8 點，現有 '+g.energy+' 點':balance('精力',g.energy,g.energy-8),disabled:g.energy<8?'精力不足，需 8 點。':undefined}:o)
        if(entry.kind==='舊案'&&choices.every(o=>o.disabled))
          choices.push({id:'file-receipt',title:'簽收來函，依原卷核對',detail:'本次無法補件或聯繫原單位，照實登記。原考核結果及責任保留。'})
        return {...entry,options:choices}
      }
      return currentNotice(g,familyDecision(g,entry))
    }
    const consent=congressDecision(g.w,3-g.visits.length)
    if(consent)return consent
    if(!hasMeeting(g.w))return null
    const h=hooks(g,notify(g)),d=meetingDecision(g.w,g.visits.length,h)
    return d?meetingBrief(g,d,h):null
  }
  const p=me(g),t=g.w.t,s=g.w.seats[o.seat],f=home(g)
  const tour=o.kind==='掛職'||o.kind==='借調'
  const grade=tour?p.grade:s.grade
  // 名義待遇跟人，專業津貼跟分工。調任與交流都須先交回原分工，不能預支尚未核定的新津貼。
  const incoming=p.inspectionPay?{...p,inspectionPay:undefined}:p
  const stay=estimate(p,f,t,town(g)),go=estimate(incoming,f,t,s.place,'current',grade)
  const facts:Decision['facts']=[
    {key:'hereBalance',label:'現職預估月餘',value:money(stay.delta)},
    {key:'thereBalance',label:'赴任預估月餘',value:money(go.delta)},
    {key:'handover',label:'預定交接',value:date(o.start)}]
  if(o.kind==='平調'&&p.seat!==null){
    const current=g.w.seats[p.seat],active=inspectionPost(g,p.id)
    const training=s.opening?.contest?.candidates.find(a=>a.id===p.id)?.development
    const delta=go.delta-stay.delta
    const rotation=needsRotation(g.w,p,o.start)
    const scope=(post:typeof current)=>placeName(post.place,t)+' '+title(post,t)+'（'+post.field+' · '+policyScope(post)+'）'
    const experience=current.place!==s.place?(province[current.place]===province[s.place]?'省內異地':'跨省或中央地方交流'):
      current.agency!==s.agency?'跨機關任職':current.field!==s.field?'同地跨業務分工':'同地轉換職務'
    facts.push({key:'lateralScope',label:'平調職掌',value:(active?active.title+'（'+active.track+' · '+active.role+'）':scope(current))+' → '+scope(s)+'。'},
      {key:'lateralExperience',label:'歷練變化',value:experience+'，同級年資保留。'+
        (rotation?'到任後可補本級輪崗經歷。':'')+(training?'培養交流接續原有提拔等待時間。':'一般平調到任後留任兩年。')+'仍須另經提拔考察。'},
      {key:'lateralBalance',label:'家庭月餘差額',value:(delta>0?'+':'')+money(delta)+'（赴任減現職，按現有家庭安排，不含一次搬遷費）。'})
  }
  if(tour){
    const host=s.agency?agencyName(s.agency,t)+' · '+s.field:placeName(s.place,t)+' · 由'+title(s,t)+'帶教'
    facts.push({key:'host',label:'接收機關',value:host+(o.until?'，預計 '+date(o.until)+' 回任。':'')})
  }
  if(g.w.national)facts.push({key:'offerPay',label:'赴任月薪試算',value:money(go.pay)+'，按交接後職務與個人待遇核計。'+
      (p.inspectionPay?.at===t?'不含原分工的專業津貼。':'')},
    {key:'authorityStart',label:'職權生效',value:tour?'僅協助接收單位，原職保留。':'考察、議決與任命完成並交接後，方可按新職掌辦理。'})
  const contest=tour&&g.inspectionCareer?.choices.find(c=>c.person===p.id)
  const post=inspectionPost(g,p.id)
  if(contest||post){
    const warning=contest?'接受交流將撤回本輪申請，暫緩或婉拒則繼續複核。':''
    const handover=!post?'':!tour?'獲選到任時交回現有分工與授權，保留專業履歷。可依新職資格申請延續或回歸。':
      g.inspectionCareer?.travel?(isCentral(s.place)||isCentral(post.place)?
        '中央交流到任時交還原卷與授權，只跟班研習，不授辦案權，期滿複核回任。':
        '專業交流到任時交回原卷授權，期滿複核原分工。兩地個案另核。'):
      '一般交流到任時交回紀檢監察分工與個案授權。期滿可依資格申請回歸，保留專業履歷。'
    facts.push({key:'mandate',label:'紀檢監察分工',value:warning+handover})
  }
  if(!isCentral(s.place))facts.push(...briefingAt(g,s.place))
  offerFacts(g,s.place,grade,facts,incoming,stay,go)
  const origin=town(g),away=origin!==s.place,cross=province[origin]!==province[s.place]
  const prior=g.w.deferred
  const restricted=prior&&prior.until>t?prior:undefined
  for(const fact of offerTerms(g.w))facts.push({section:'position',...fact})
  const care=owesCare(g),moving=away&&f.home!==s.place&&!!f.spouse
  if(care)facts.push({section:'position',key:'care',label:'照護承諾',value:'交接期間原有照護與陪伴約定照常計算。'})
  const business=businessOffer(g)
  if(business)facts.push(...business.facts)
  // 紀檢跨區協查另有核准期間，不能自行推遲。正式職缺的署理到期也不能延長。
  const flexible=tour?!g.inspectionCareer?.travel&&!!o.until&&o.until+2<p.retire:
    !!s.opening&&s.opening.expires>o.start+2&&p.retire>o.start+2
  const options:Decision['options']=business?.options.slice()??[
    {id:'accept',title:'接受徵詢',detail:tour?'保留原職，按期回任。':'參與考察，正式到任後才會取得新職權。'}]
  if(!business&&flexible&&(care||moving||g.projects.some(v=>!v.result&&v.due>=o.start&&v.due<o.start+2))){
    options.push({id:'postpone',title:care?'先安排照護，延後報到':moving?'先安頓家人，延後報到':'等本月查驗結束再交接',
      detail:(tour?'保留交流名額，回任日順延至 '+date(o.until!+2)+'。':'照常參加考察，獲選才生效。')+
        '延至 '+date(o.start+2)+' 交接，屆時再核資格。'})
  }
  if(o.kind==='平調')options.push({id:'defer-lateral',title:'只暫緩平調',detail:'退出本次，為期半年。'+deferTerms(g.w,true,false)})
  options.push({id:'defer',title:o.kind==='平調'?'暫緩一般徵詢':'申請暫緩',detail:'退出本次，為期半年。'+deferTerms(g.w,false,tour)})
  if(away&&restricted?.scope!=='local')options.push({id:'local',title:'兩年內只考慮本地',detail:'退出本次徵詢，'+date(t+48)+' 前只考慮任職地內的升遷與調整。'})
  if(cross&&!restricted)options.push({id:'province',title:'兩年內暫不跨省',detail:'退出本次徵詢，'+date(t+48)+' 前只考慮省內安排。'})
  options.push({id:'refuse',title:'婉拒調動',detail:'留任完成手頭工作，'+date(t+30)+' 前不再徵詢。'})
  return {
    kind:'組織徵詢',topic:tour?'交流':'任職',title:o.kind+' · '+placeName(s.place,t),body:(tour?s.field+'工作組':title(s,t)+'（'+gradeName(s.grade,t)+'）')+'。'+o.reason,
    facts,options
  }
}

// 宴請另受每月額外收支限制。離職者只能邀請原有工作圈中仍在任的同事。
export function gathering(g:Game){
  const w=g.w
  const guests=g.contacts.filter(id=>id!==w.player&&id!==w.spouse&&w.people[id].seat!==null&&!g.visits.includes(id))
  const disabled=g.visits.length>=3?'本半月時段已滿。':
    !guests.length?'工作圈內暫無可邀請的在任同事。':undefined
  return {guests,disabled}
}
// 手動接洽先占本半月的時段。兩個月的往來間隔只用於日程自動選人。
export function visiting(g:Game,id:number){
  const p=g.w.people[id],t=g.w.t
  if(!p||id===g.w.player||g.ended||me(g).seat===null||!mayServe(me(g),t)||p.death||detained(p,t)||p.seat===null&&!retiredGuide(g,p))return '目前無法公務往來'
  if(g.visits.includes(id))return '本半月已接洽過此人，下一期可再約。'
  if(g.visits.length>=3)return '本半月時段已滿。'
  if(g.energy<5)return '先安排休養'
  if(g.agenda.some(d=>d.original)&&g.energy-5<submissionCost(g))return '需為重大卷宗送議保留 '+submissionCost(g)+' 點精力'
  return access(g,id)
}
function visit(g:Game,a:Extract<Action,{type:'visit'}>){
  const reason=visiting(g,a.id)
  if(reason)throw Error(reason)
  const w=g.w,p=me(g),other=w.people[a.id],t=w.t
  const intent=contactActions(g,a.id).find(item=>item.id===a.intent)
  if(!intent||intent.disabled)throw Error(intent?.disabled??'無此接洽方式。')
  g.visits.push(a.id)
  g.energy-=5
  if(a.intent!=='請益'&&a.intent!=='合作'&&a.intent!=='推薦'){
    note(g,'人際',outreach(g,other,a.intent),a.id)
    return
  }
  const success=discussionSucceeds(g,other,a.intent)
  const relation=g.circle.find(c=>c.id===a.id)
  const train=a.intent==='請益',refer=a.intent==='推薦'
  let reply=refer?'已提交後備培訓推薦，須經正式任免才算升遷。':train?
    (success?'取得業務指點。':'對方讓你先補齊手邊材料。'):
    (success?'分工獲認同，兩人共同承擔這份工作。':'兩人對時程意見不合。')
  if(refer)other.recommend=recommendation(w,p.id)
  else if(train&&success){
    if(p.skill<100&&(p.skill<80||roll(w.seed,a.id,t,73,5)===0)){
      p.skill=limit(p.skill+1)
      reply+='專業能力有所提升。'
    }else reply+='熟悉的做法還須在新工作中驗證。'
  }else if(!train)p.trust=limit(p.trust+(success?1:-1))
  if(other.id!==w.spouse&&!other.assignment&&!refer&&success&&relation&&relation.respect>=65&&other.grade>p.grade&&other.goal==='培養後進'&&offerRecommendation(g,other)){
    note(g,'推薦',other.name+'願意為你具名推薦，下次考察仍須達到任職資格。',other.id)
  }
  const outcome=recordTie(g,a.id,refer?'提攜':success?(train?'請益':'合作'):'分歧',reply)
  if(outcome)reply+=outcome
  meet(g,a.id,a.intent,refer?8:success?6:-2)
  p.links.push([t,refer?'推薦':train?'受教':'共事',other.id])
  other.links.push([t,refer?'獲薦':train?'指導':'共事',p.id])
  note(g,'人際',a.intent+' · '+other.name+'，'+reply,other.id)
}
// 試點每地、每級每年一個在職進修名額。只比較仍缺課且可完成的同級人員。
function courseOffer(g:Game){
  const w=g.w,p=me(g),t=w.t
  if(g.course||p.grade<2||p.grade>=(w.national?8:6)||!mayHold(p,t)||p.assignment||w.offer||p.seat===null||t-p.inGrade<24)return
  const target=trainingNeed(p,t,p.grade+1),left=6*(target-p.training)-(g.study??0)
  const key=p.grade+'-'+target+'-'+year(t)
  if(left<=0||p.retire<=t+Math.ceil(left/2)||g.offeredCourse===key)return
  const rating=(q:typeof p)=>q.trust+q.merit+Math.min(12,Math.floor((t-q.inGrade)/12))
  for(const seat of index(w).byPlace[town(g)]){
    if(seat.person===null||seat.person===p.id||seat.grade!==p.grade)continue
    const other=w.people[seat.person]
    const missing=trainingNeed(other,t,p.grade+1)-other.training
    if(other.assignment||t-other.inGrade<24||missing<=0||other.retire<=t+missing*3||!mayHold(other,t))continue
    if(rating(other)>rating(p)||rating(other)===rating(p)&&other.id<p.id)return
  }
  g.offeredCourse=key
  enqueue(g,'培訓','年度在職進修選派','本地同級有一個進修名額，按本年實績、評價和任職時間比較。接下後每半月優先用兩個空閒時段上課，原工作、家庭與承諾仍要照辦。',[
    {id:'course-attend',title:'參加在職進修',detail:'最快 '+ym(t+Math.ceil(left/2))+' 完成。接洽或照護占用時段會推遲結業，期限內只按實際出席認列。'},
    {id:'course-decline',title:'保留目前的工作安排',detail:'放棄本次名額。明年可重新競逐，也可自行排課。'}
  ],[{key:'requirement',label:'下一級要求',value:target+' 個月（試點）'},{key:'missing',label:'尚缺',value:left+' 個培訓時段'},{key:'deadline',label:'課程截止',value:ym(t+left)}])
}
// 調研線索只代表手上還能追查的材料。已核實的隱患、案件及過去的來文另有原件。
export function fieldwork(g:Game,t:number,research=0){
  if(!g.w.national)return
  const p=me(g),seat=dutySeat(g.w,p),a=g.fieldwork
  if(!seat||!mayServe(p,g.w.t)){
    delete g.fieldwork
    g.insight=0
    return
  }
  const division=inspectionPost(g,p.id)?.id,place=town(g)
  const since=p.assignment?.from??p.terms.at(-1)!.from
  if(!a||a.place!==place||a.seat!==seat.id||a.since!==since||a.division!==division){
    const lost=a&&g.insight>0
    g.fieldwork={place,seat:seat.id,since,...(division===undefined?{}:{division}),found:[]}
    g.insight=0
    if(lost)note(g,'調研','分工或地區已變，未核實線索不再沿用。原卷和已查明的事實仍可查閱。',undefined,t)
  }
  const file=g.fieldwork!
  // 督辦或收到來文後先用最早一筆。時效半年，連續留在同地調研也不會每半月發現新問題。
  if(file.found.length>g.insight)file.found.splice(0,file.found.length-g.insight)
  while(file.found.length&&file.found[0]+12<=t)file.found.shift()
  const interval=research===1?5:research===2?4:p.skill>=80&&g.energy>=55?2:3
  if(research&&(file.last===undefined||t-file.last>=interval)&&file.found.length<6){
    file.found.push(t)
    file.last=t
  }
  g.insight=file.found.length
}
function routine(g:Game,t:number){
  const p=me(g),f=home(g),place=town(g)
  // 部委日程照計精力、能力與考績。地方指標只由實際任職地或有承接地的政策變動。
  const q=isCentral(place)?undefined:g.locals[place]
  let research=0
  const oldEnergy=g.energy,used=g.visits.length,notes=g.log.length
  supervise(g,t)
  const {slots,rest,care}=timetable(g,t,g.visits.length,g.energy)
  // 只留最近一次結算，以免同一期其他來文蓋過時段安排，或改排下期時回寫上期結果。
  const done:string[]=g.visits.map((id,i)=>i>=used?'親自督辦':occupiedLabel(id))
  let checkedPost=false
  for(const {i,task,energy,delegated} of slots){
    done.push(taskLabel(task,g.schedule[i]??g.focus,delegated))
    const lucky=(c:number,n:number)=>roll(g.w.seed,p.id,t,80+i*10+c,n)===0
    g.energy=energy
    if(task==='休養調整')continue
    if(task==='照顧家庭'){
      g.care++
      if(lucky(1,3))f.harmony=limit(f.harmony+1)
    }else if(task==='體力不足'){
      if(lucky(2,6))p.merit=limit(p.merit-1)
    }else if(task==='主持工作'){
      workFor(g)
      workOnPolicy(g)
      if(g.energy<30&&!lucky(3,2))continue
      if(lucky(1,p.merit<75?10:36)){
        if(q)q.work=limit(q.work+1)
        p.merit=limit(p.merit+1)
      }
    }else if(task==='經營人脈'){
      // 只使用實際排到的人脈格。查職缺與一般往來擇一，不再扣手動接洽的費用。
      const request=checkedPost?undefined:pursueOpening(g)
      checkedPost=true
      if(request){
        done[i]=request.summary
        note(g,'人事委託',request.text)
        continue
      }
      const contact=routineContact(g)
      if(contact){
        done[i]='經營人脈（'+contact.intent+' · '+g.w.people[contact.id].name+'）'
        note(g,'人際委託',contact.text,contact.id)
      }else done[i]='經營人脈（暫無合適人選）'
      if(lucky(7,p.trust<75?10:42))p.trust=limit(p.trust+1)
    }else if(task==='進修培訓'){
      // 三個時段折合半個月。未占用的格子都能累積，零頭隨同版進度保存。
      if(p.training<36){
        g.study=(g.study??0)+1
        if(g.study>=6){p.training++;g.study-=6}
      }
      if(lucky(4,p.skill<80?18:350))p.skill=limit(p.skill+1)
      if(delegated)note(g,'人事委託','利用一個人脈時段進修，已計入下一級培訓。')
    }else{
      workOnPolicy(g,'實地調研')
      if(g.energy>=30)research++
      if(lucky(1,p.merit<75?16:70)){
        if(q)q.service=limit(q.service+1)
        p.merit=limit(p.merit+1)
      }
      if(lucky(2,p.skill<80?46:620))p.skill=limit(p.skill+1)
    }
  }
  const study=slots.some(s=>s.task==='進修培訓')?'培訓累計 '+p.training+' 個月'+
    (p.training>=36?'，已達認列上限':'，另 '+(g.study??0)+'／6 時段')+'。':''
  g.lastSchedule='本期實辦　'+(done.every(v=>v===done[0])?done[0]+' × 3':done.join(' ／ '))+'。'+study
  if(g.log.length===notes)g.briefing=g.lastSchedule
  if(slots.some(s=>s.task==='主持工作'))followProject(g)
  // 疲憊時會自然放慢節奏。連續硬撐才累積長期負擔，一次休息無法消掉舊疾。
  const next=recover(g,t,g.energy,g.lastRecovery??Math.max(85,oldEnergy),g.load??0,rest,care,g.visits.length)
  if(g.w.national){
    fieldwork(g,t,research)
    g.load=next.load
    if(next.warn)
      note(g,'工作負荷','近期工作、外出或應急處置接連不斷，精力恢復放慢。可減少奔波、交辦日常或留出休養時段。',undefined,t)
  }else if(research)g.insight=Math.min(6,g.insight+1)
  else if(t%6===0)g.insight=Math.max(0,g.insight-1)
  g.energy=next.energy
  if(g.w.national)g.lastRecovery=g.energy
  const tired=g.energy<30
  g.exhaustion=tired?g.exhaustion+1:Math.max(0,g.exhaustion-(rest?3:1))
  if(tired&&g.exhaustion%4===0)g.health=Math.max(65,g.health-2)
  if(rest&&g.exhaustion===0)g.health=limit(g.health+1)
  if(tired&&(oldEnergy>=30||g.exhaustion===4))
    note(g,'過勞','精力不足，現場查證與工作品質下降。可在半月日程安排休養，連續四期過勞會影響健康。',undefined,t)
  g.visits=[]
  return rest>0
}
function tick(g:Game){
  const w=g.w,p=me(g),t=w.t+1,f=home(g)
  // 雙職試玩要能重建特定的夫妻任職履歷。交接點後直接沿用正常的半月推演。
  const fixed=g.start.audition==='雙職家庭'&&t<=scenes.reunion.t
  if(g.start.audition&&!fixed&&!g.inspectionCareer)initInspectionCareer(g)
  const last=town(g),old=boss(w,p.id)?.id,prev=p.seat,news=f.changes.length
  const prior=inspectionPost(g,p.id),tour=p.assignment
  const beforeTransfer=estimate(p,f,w.t,last)
  const personal=p.seat===null||!mayServe(p,w.t)
  const rested=!personal&&routine(g,t)
  if(personal){
    delete g.lastSchedule
    const care=Math.min(Math.max(0,3-g.visits.length),careSlots(g,t))
    g.care+=care
    const rest=householdRecovery(g,t,care)
    g.visits=[]
    g.exhaustion=Math.max(0,g.exhaustion-1)
    g.energy=Math.min(g.health,g.energy+6+rest)
    if(w.national){g.load=Math.max(0,(g.load??0)-3);g.lastRecovery=g.energy}
    g.briefing=hasCentralPost(w,p)?'本期按中央分工履職，日常交由各部門與地方辦理。':'本期無在職分工，按送達文書處理案件及家事。'
  }
  checkRetirements(g,t)
  societyStep(g,t,notify(g,last),{
    departure:()=>{
      const committee=hooks(g,notify(g,last))
      centralTick(g,committee)
      if(!g.centre?.letter)nationalPolicyTick(g,committee)
      exitTick(g)
    },
    evidence:(id,seat)=>Math.max(id===p.id?policyEvidence(g,seat):0,provinceEvidence(g,id,seat)),sync:()=>syncHousehold(g)
  },fixed?'1AB 試玩前史':undefined)
  if(g.start.scenario==='policy'&&!g.inspectionCareer)initInspectionCareer(g)
  fieldwork(g,t)
  if(p.death)return rested
  const post=inspectionPost(g,p.id)
  if(prior?.id!==post?.id){
    const end=prior?prior.title+'已交接，原卷授權收回。':''
    const enter=post?'現任'+post.title+'。'+inspectionLead(g,post)+'。':p.assignment?'一般交流期滿後可依資格申請回歸。':'專業履歷保留。'
    note(g,'紀檢監察',end+enter)
  }else if(tour&&!p.assignment&&!post&&p.seat!==null&&mayServe(p,t)&&
    g.inspectionCareer?.profiles[p.id]?.terms.at(-1)?.until===tour.from){
    note(g,'紀檢監察','交流結束，專業履歷保留。可到「紀檢仕途」依現職資格申請回歸，原卷另核。')
  }
  // 交接當期仍需交卷或解除，不能讓離開公職的人永遠背著待辦。
  closePledges(g,(text,id)=>note(g,'履約',text,id))
  if(w.national){
    crisisStep(g)
    governanceStep(g)
    directiveStep(g)
    disputeStep(g)
  }
  if(p.seat===null||!mayServe(p,t)){
    g.agenda=g.agenda.filter(a=>!['辦公','任免','回任','交流','重大卷宗','中期查驗','培訓','組織'].includes(a.kind)&&
      !a.options[0]?.id.startsWith('mandate-'))
    g.briefing=servingOffice(w,p)?'中央履職 · '+centralDuties(w,p)+'。原職已交接，任內工作與舊案繼續追蹤。':
      personPost(w,p)+(p.centralService?'，暫停履職':'')+'。家庭、健康及案件仍逐期結算。'
    if(t%6===0||prev!==p.seat)updateCircle(g)
    w.offer=null
    delete g.course
    reviewProjects(g)
    if(w.national)policyStep(g)
    oldWorkStep(g)
    familyTick(g,last,personal,beforeTransfer)
    settleFamily(g)
    for(const [,text] of f.changes.slice(news))note(g,'家事',text)
    return rested
  }
  if(g.course&&(p.training>=g.course.target||t>=g.course.due)){
    note(g,'培訓',p.training>=g.course.target?'進修結業，培訓已達本次選派目標。任用仍須另行考察。':'課程到期，已修時段保留，剩餘部分可自行排課。')
    delete g.course
  }
  familyTick(g,last,personal,beforeTransfer)
  settleFamily(g)
  for(const [,text] of f.changes.slice(news))note(g,'家事',text)
  const current=boss(w,p.id)
  if(t%6===0||prev!==p.seat||old!==current?.id||last!==town(g))updateCircle(g)
  if(current&&old!==current.id){
    note(g,'班子','新的'+supervisorLabel(g,p.id,current.id)+'是'+current.name+'（'+personPost(w,current)+'）。此前的評語和承諾仍在。',current.id)
  }
  if(t%24===23){
    const lastFile=g.projects.at(-1)
    const verified=g.works.findLast(v=>v.player&&v.done!==undefined&&v.done>t-24)
    const lead=current?.name??'組織'
    const reason=p.merit>=75?'完成重點任務，可承擔更多分工':p.skill>=68?'業務紮實，仍需獨當一面的成果':'需累積現場經驗與跨部門合作'
    g.appraisal=lead+'評語 · '+(lastFile?appraisalCase(lastFile):g.lastSchedule??'')+reason+'。'
    if(verified)g.appraisal+='「'+story(verified).name+'」'+responsibility(verified)+'。'
    if(current&&current.goal==='培養後進')g.appraisal+='可多向我請益，爭取下一輪後備培訓。'
    p.trust=limit(p.trust*.85+(p.merit>=75?11:9)+(current&&g.circle.some(c=>c.id===current.id&&c.respect>=62)?2:0))
    p.merit=limit(p.merit*.83+9)
    const gap=p.grade<(w.national?8:6)?trainingNeed(p,t,p.grade+1)-p.training:0
    if(gap>0)g.appraisal+='下一級培訓尚缺 '+(gap*6-(g.study??0))+' 個時段，可在半月日程自行排課。'
    note(g,'年評',g.appraisal,current?.id)
    courseOffer(g)
  }
  if(t%6===5&&t%24!==23){
    const m=estimate(p,f,t,town(g))
    note(g,'季報',(g.lastSchedule??'')+'本季末實績 '+p.merit+'、組織評價 '+p.trust+'。家庭每月預估'+(m.delta>=0?'結餘 ':'短缺 ')+money(Math.abs(m.delta))+'。')
  }
  scheduleEvents(g)
  workStep(g,last)
  approachStep(g)
  if(!fixed)incoming(g)
  return rested
}
// 家計負責實際收付。這裡只建立可回查的原件，不會再扣款。親屬私帳另依告知時點處理。
function receipts(g:Game,from:number){
  const p=me(g),f=home(g),actor=officer(p.id),payer=family(p.id)
  for(let i=from;i<f.major.length;i++){
    const x=f.major[i]
    const parent=x.beneficiary==='父母'&&x.reason==='給父母添家用'?
      g.kin.people.find(k=>(k.role==='父親'||k.role==='母親')&&k.dead===undefined):undefined
    const payee=parent?.id??unit('收款方-'+x.id),paid=x.paid??x.amount
    record(g,{id:'expense-'+x.id,at:x.at,place:regionKey(x.place),office:tenure(g.w,p,x.at),kind:'家計',
      text:x.reason+' · '+x.beneficiary+'，'+expenseText(x),actors:[actor,payer,payee],
      ...(paid?{payment:{from:payer,to:payee,cents:paid}}:{})},parent?[actor,payee]:[actor],
      parent&&paid?()=>changeKin(g,parent,paid):undefined)
  }
}
// 同期多筆補缺只提醒一次。委託日常仍可自行看通知，不攔截連續推進。
const invitation=(g:Game)=>g.inspectionCareer?.invited===g.w.t&&g.orders.辦案!=='委託日常'
// 一段恰好走滿 24 期時，介面也要停在當期本人期限及巡視提醒，不可接著再走一年。
export function stopForNotice(g:Game){
  const latest=g.log.at(-1)
  if(invitation(g)||me(g).vital?.disability?.from===g.w.t)return true
  return latest?.kind==='任務提醒'&&latest.date===date(g.w.t)||!!beforeAdvance(g,me(g).id)
}
// 資格與結算永遠依原始來文。選文只使用本人在本期可見的欄位與職務。
export function eventReader(g:Game){
  const p=me(g),post=inspectionPost(g,p.id),seat=dutySeat(g.w,p)
  // 調入紀檢監察後仍保留編制座席，原行政業務已交接。
  const office=post?[post.track]:seat?[seat.party?'黨務':'行政',seat.field]:['離任']
  return {t:g.w.t,place:town(g),grade:p.grade,office,until:g.wording?.until}
}
export function delivery(g:Game,d:Decision){
  return presentEvent(d,eventReader(g))
}
// 只在本人本期的紀事上補實際差額，不寫入可供別人調閱的收據，也不把預估列為實收。
function recordCosts(g:Game){
  const energy=g.energy,slots=3-g.visits.length,{cash,debt,arrangement}=home(g)
  const own=arrangement?.own
  return (start:number)=>{
    const i=g.log.length-1
    if(i<start||me(g).death)return
    const f=home(g),entry=g.log[i],original=g.wording?.receipts?.[i]??entry.text
    const actual:string[]=[]
    function add(key:string,from:number,to:number,unit:'點'|'個時段'|'元'){
      if(from===to)return
      const text=balance(key,from,to,unit)
      if(!original.includes(text))actual.push(text)
    }
    add('剩餘時段',slots,3-g.visits.length,'個時段')
    add('精力',energy,g.energy,'點')
    if(own!==undefined&&f.arrangement)add('本人帳',own/100,f.arrangement.own/100,'元')
    add('共同帳',cash/100,f.cash/100,'元')
    add('共同負債',debt/100,f.debt/100,'元')
    if(actual.length){
      const receipts=(g.wording??={}).receipts??={}
      receipts[i]=original+' 本次結算 · '+actual.join('、')+'。'
    }
  }
}

// 驗收工具可讀取每期結算後的結果。觀察者不進入存檔或參與任何取樣與決定。
export function step(g:Game,a:Action,observe?:()=>void){
  if(a.type==='after'){
    if(!g.ended||!me(g).death)throw Error('本人尚在世，不能推演身後家族。')
    estateAfter(g,a.years)
    return
  }
  const n=home(g).major.length
  const seated=me(g).seat
  const logStart=g.log.length
  const settle=a.type==='choose'||a.type==='spend'?recordCosts(g):undefined
  const reply=a.type==='choose'?pending(g):null
  const remember=reply?delivery(g,reply).remember:undefined
  execute(g,a,reply,observe)
  if(g.fieldwork)fieldwork(g,g.w.t)
  if(a.type==='choose')remember?.(g,a.id,logStart)
  settle?.(logStart)
  if(me(g).death||a.type!=='advance'&&seated!==me(g).seat)
    closePledges(g,(text,id)=>note(g,'履約',text,id))
  if(me(g).death){
    settleChildCredit(g)
    settleEstate(g)
    return
  }
  if(a.type!=='advance'){
    receipts(g,n)
    syncFamily(g)
    if(a.type==='patrol')patrolReminders(g)
  }
  // 同期結算後只撤回已無權處置的估值／分割，保留同批其他標的。
  g.agenda=g.agenda.filter(entry=>{
    const key=entry.options[0]?.id
    if(!key?.startsWith('asset-')||assetReply(g,key))return true
    note(g,'財產',entry.title+' · 資產已結清或轉手，原估值待辦撤回。')
    return false
  })
}
export function preflight(g:Game,a:Action){
  return checkAction(g,a,a.type==='choose'?pending(g):null)
}
function checkAction(g:Game,a:Action,reply:Decision|null){
  if(a.type==='after'){
    if(!g.ended||!me(g).death)throw Error('本人尚在世，不能推演身後家族。')
    return
  }
  if(g.ended)throw Error('本人已故，不能再作決定。')
  const w=g.w,t=w.t,p=me(g)
  if(p.death)throw Error('本人已故，不能再作決定。')
  if(detained(p,t)&&!['advance','choose','right','case','estate','vitality'].includes(a.type))throw Error('人身受限期間只能處理准許的家事、醫療與案件。')
  if((p.seat===null||!mayServe(p,t))&&(['meeting','works','policy','directive','dispute','province','preference','aim','visit','plan','priority','dismissAdvice'].includes(a.type)||
    a.type==='bloc'&&!personalBloc(a.mode)||
    a.type==='deal'&&!['退還','反映線索'].includes(a.mode)))
    throw Error('目前未在職或已暫停履職。')
  if((a.type==='works'||a.type==='policy'||a.type==='directive'||a.type==='province')&&inspectionPost(g,p.id))throw Error('已調任紀檢監察，原行政業務須由接任者處理。')
  if(a.type==='advance'&&(pending(g)||beforeAdvance(g,p.id)))throw Error('請先處理當前的決定。')
  if(a.type==='spend'&&(a.id==='retire-home'||a.id.startsWith('edu-'))&&pending(g))throw Error('請先答覆辦公桌上的決定。')
  if(a.type==='choose'){
    const choice=reply?.options.find(o=>o.id===a.id)
    if(!choice||choice.disabled)throw Error('決定已失效或不具備條件。')
    return choice
  }
  if(a.type==='aim'){
    if(pending(g))throw Error('請先處理當前的決定。')
    checkAim(g,a.key)
  }
  if(a.type==='visit'){
    const reason=visiting(g,a.id)
    if(reason)throw Error(reason)
  }
  if(['exit','vitality','estate','ventures','legacy','finance','relative','business','asset','deal','bloc','patrol','inspectionCareer'].includes(a.type)){
    if(pending(g))throw Error('請先答覆當前來文。')
    if(g.visits.length>=3||g.energy<2)throw Error('本期時段或精力不足。')
  }
  if(a.type==='asset')checkAsset(g,a)
  if(a.type==='deal'&&a.mode!=='提議')currentDeal(g,a)
}
function execute(g:Game,a:Exclude<Action,{type:'after'}>,reply:Decision|null,observe?:()=>void){
  const choice=checkAction(g,a,reply)
  const w=g.w,t=w.t,p=me(g)
  switch(a.type){
    case 'exit':case 'vitality':case 'estate':case 'ventures':case 'legacy':{
      if(a.type==='exit')exitAction(g,a)
      else if(a.type==='vitality')vitalityAction(g,a)
      else if(a.type==='estate')estateAction(g,a)
      else if(a.type==='ventures')venturesAction(g,a)
      else legacyAction(g,a)
      g.visits.push(-1);g.energy-=2
      return
    }
    case 'order':
      if(['人事','施政','辦案'].includes(a.area)&&(p.seat===null||!mayServe(p,t)))throw Error('離任或停職期間不能改動公務委託。')
      if(a.area==='人事')planMeetings(w,a.mode,hooks(g,notify(g)))
      changeOrder(g,a.area,a.mode)
      return
    case 'finance':case 'relative':case 'business':case 'asset':case 'deal':case 'bloc':
      if(a.type==='finance')financeAction(g,a)
      else if(a.type==='deal')dealAction(g,a)
      else if(a.type==='bloc')blocAction(g,a)
      else if(a.type==='relative')kinAction(g,a)
      else if(a.type==='business')businessAction(g,a)
      else assetAction(g,a)
      g.visits.push(-1)
      g.energy-=2
      return
    case 'oversight':{
      const d=pending(g)
      if(d&&d.kind!=='辦案')throw Error('請先處理本期的待辦。')
      deskAction(g,a)
      return
    }
    case 'patrol':case 'inspectionCareer':{
      if(a.type==='patrol')visitAction(g,a)
      else inspectionCareerAction(g,p.id,a)
      g.visits.push(-1);g.energy-=2
      return
    }
    case 'right':rightAction(g,a);return
    case 'case':
      if(a.mode==='自行說明'||a.mode==='爭取支持'||a.mode==='請託干預'){
        if(pending(g)||g.visits.length>=3||g.energy<2)throw Error('請先處理來文，另留 1 個時段與 2 點精力。')
        caseAction(g,a)
        g.visits.push(-1)
        g.energy-=2
      }else caseAction(g,a)
      return
    case 'advance':{
      // 從提醒繼續推進時，只略過這次已看過且仍有餘裕的撞期組合。
      const skipped=a.watch?new Set(atRisk(g).map(r=>r.id)):undefined
      for(let i=0;i<a.ticks&&!g.ended;i++){
        const n=home(g).major.length
        const incapacity=p.vital?.disability?.source
        const seated=p.seat!==null,active=servingOffice(w,p),duties=centralDuties(w,p),confined=detained(p,w.t),lastPaper=g.exit.entries.length
        const rested=tick(g)
        receipts(g,n)
        if(!g.ended){
          legacyTick(g)
          vitalityTick(g,rested)
          if(!g.ended)orderAgenda(g)
          if(!g.ended&&g.orders.施政==='委託日常'&&g.agenda[0]?.kind==='施政'&&
            !w.offer&&!rightsDecision(g)&&!personalDecision(g)&&!deskDecision(g)&&!hasMeeting(w)&&!reviewOptions(w).length)
            fileRoutine(g)
        }
        const duty=patrolReminders(g)
        observe?.()
        if(g.ended||duty||invitation(g)||incapacity!==p.vital?.disability?.source||seated!==(p.seat!==null)||active!==servingOffice(w,p)||duties!==centralDuties(w,p)||
          confined!==detained(p,w.t)||lastPaper!==g.exit.entries.length||
          g.centre?.letter||w.offer||g.agenda.length||hasMeeting(w)||rightsDecision(g)||personalDecision(g)||deskDecision(g)||
          reviewOptions(w).length||congressDecision(w,3-g.visits.length)||beforeAdvance(g,p.id)||skipped&&atRisk(g,skipped).length)break
      }
      return
    }
    case 'choose':{
      if(!choice)throw Error('決定已失效或不具備條件。')
      if(a.id.startsWith('high-')){
        const before=p.seat
        const committee=hooks(g,notify(g))
        if(a.id.startsWith('high-policy-')){
          answerNationalPolicy(g,committee,a.id)
        }else if(a.id.startsWith('high-law-'))answerReform(g,committee,a.id)
        else answerCentral(g,committee,a.id)
        if(!g.centre?.letter)nationalPolicyTick(g,committee)
        if(before!==p.seat||p.seat===null){
          exitTick(g)
          syncHousehold(g)
          if(p.seat===null){
            w.offer=null
            delete g.course
            g.agenda=g.agenda.filter(a=>!['辦公','任免','回任','交流','重大卷宗','中期查驗','培訓','組織'].includes(a.kind)&&
              !a.options[0]?.id.startsWith('mandate-'))
          }
        }
        return
      }
      if(a.id.startsWith('health-'))return answerVitality(g,a.id)
      if(a.id.startsWith('exit-'))return answerExit(g,a.id)
      if(a.id.startsWith('venture-'))return answerVenture(g,a.id)
      if(a.id.startsWith('legacy-'))return answerLegacy(g,a.id)
      if(a.id.startsWith('inspect-'))return answerDesk(g,a.id)
      if(a.id.startsWith('right-'))return answerRight(g,a.id)
      if(w.offer){
        const id=a.id==='postpone'?'accept':businessAnswer(g,a.id)??a.id
        if(id==='pending')return
        if(id!=='accept'&&id!=='defer'&&id!=='defer-lateral'&&id!=='refuse'&&id!=='province'&&id!=='local')throw Error('須答覆組織徵詢。')
        answerOffer(w,t,id,hooks(g,notify(g)),a.id==='postpone')
      }else if(a.id.startsWith('meeting-')){
        const from=g.log.length
        answerMeeting(w,a.id,hooks(g,notify(g)),g.visits)
        if(a.id==='meeting-verify'&&g.log.length===from)note(g,'議事','已調閱原卷補核分工，待會上表態。')
      }else if(a.id.startsWith('congress-')){
        note(g,'中央選任',answerCongress(w,a.id,g.visits)+'。登記本人意願，公職照舊。')
      }else if(a.id.startsWith('review-')){
        submitReview(w,a.id)
        if(a.id!=='review-pass')g.visits.push(-1)
        note(g,'考察',choice.title+'。材料已送組織核實，下一期比較。')
      }else{
        if(a.id.startsWith('notice-expired-'))note(g,'來文',g.agenda[0].title+' · '+choice.detail)
        else if(a.id.startsWith('ledger-')){
          const budget=budgets.find(b=>a.id==='ledger-'+b)
          if(!budget)throw Error('家計已變動，請重新核對。')
          home(g).budget=budget
          note(g,'家計','年末議定家用預算為'+budget+'。')
        }else if(a.id.startsWith('asset-'))assetResolve(g,a.id)
        else if(a.id.startsWith('contact-'))dealResolve(g,a.id)
        else if(a.id.startsWith('petition-'))resolveDispute(g,a.id)
        else if(a.id.startsWith('inquiry-'))caseResolve(g,a.id)
        else if(a.id.startsWith('business-'))businessResolve(g,a.id)
        else if(a.id==='course-attend'){
          const p=me(g),target=trainingNeed(p,t,p.grade+1)
          const left=6*(target-p.training)-(g.study??0)
          g.course={target,due:t+left}
          note(g,'培訓','參加在職進修，每半月優先安排兩個空閒時段，至 '+ym(t+left)+' 截止。')
        }else if(a.id==='course-decline')note(g,'培訓','放棄選派名額，維持原工作安排。')
        else if(!resolveApproach(g,a.id)&&!familyResolve(g,a.id)&&!answerWork(g,a.id))resolve(g,a.id)
        g.agenda.shift()
      }
      return
    }
    case 'aim':note(g,'任用意願',registerAim(g,a.key));return
    case 'preference':
      if(a.value!=='爭取交流')delete w.follow
      w.preference=a.value
      note(g,'去向','已向組織表達「'+a.value+'」的意願。已開始的考察和暫緩約定仍有效。')
      return
    case 'meeting':setMode(w,a.mode,hooks(g,notify(g)));changeOrder(g,'人事',a.mode);return
    case 'works':workAction(g,a,!!pending(g));return
    case 'dispute':disputeAction(g,a.key,!!pending(g));return
    case 'directive':directiveAction(g,a.key,!!pending(g));return
    case 'province':provinceAction(g,a.key,!!pending(g));return
    case 'policy':proposePolicy(g,a,!!pending(g));return
    case 'budget':
      home(g).budget=a.budget;g.briefing='家用預算改為'+a.budget+'，下次月結生效。';return
    case 'visit':visit(g,a);return
    case 'spend':{
      if(reviewOptions(w).length&&['separate','match','together','arrange','split'].includes(a.id))throw Error('請先完成考察補件。')
      if(a.id==='parents'&&!livingParent(g))throw Error('父母已故，不能再匯家用。')
      if(familySpend(g,a.id))return
      if(a.id.startsWith('edu-'))return spendEducation(g,a.id)
      const dinner=a.id==='gather'?gathering(g):undefined
      if(dinner?.disabled)throw Error(dinner.disabled)
      const guest=dinner?w.people[a.guest??dinner.guests[0]]:undefined
      if(dinner&&(!guest||!dinner.guests.includes(guest.id)))throw Error('請從工作圈選一名在任的同事。')
      const f=home(g),prior=f.cash,sale=a.id==='home-sell'?f.dwelling:undefined,principal=sale?.principal??0
      const text=spend(f,t,a.id,town(g),guest?.name,p)
      if(sale){
        const person=officer(p.id),from=unit('購房人-'+f.id+'-'+t),to=family(f.id),net=f.cash-prior+principal
        record(g,{id:'sale-'+f.id+'-'+t,at:t,kind:'住房權益',actors:[person,from,to],links:g.holdings.housing.slice(-1),
          place:regionKey(sale.place),text:'出售住房持分，扣費後實收 '+money(net)+'，清償房貸本金 '+money(principal)+'。',
          payment:{from,to,cents:net}},[person])
      }
      if(a.id==='bridge'||a.id==='own'){
        const person=officer(me(g).id),from=a.id==='bridge'?unit('信用社'):person,to=family(me(g).id)
        record(g,{id:'budget-'+f.id+'-'+t,at:t,kind:'調度',actors:[...new Set([person,from,to])],
          text:text+' '+money(f.cash-prior),payment:{from,to,cents:f.cash-prior}},[person])
      }
      if(a.id==='gather'){
        g.visits.push(guest!.id)
        g.reputation++
        const reply=guest!.goal==='專業深耕'?'席間談及業務分工。':'席間交換了近況。'
        recordTie(g,guest!.id,'宴請','自費聚餐 · '+reply)
        meet(g,guest!.id,'自費聚餐',1)
        note(g,'人際',guest!.name+'出席聚餐，'+reply,guest!.id)
        if(g.reputation>2)me(g).trust=limit(me(g).trust-2)
      }
      note(g,'家計',text+'，可用存款剩 '+money(f.cash)+'。'+(a.id==='gather'?'宴客排場受到議論，保留自費紀錄。':''))
      return
    }
    case 'priority':prioritize(g,a.key);return
    case 'dismissAdvice':{
      const {seat,from}=p.terms.at(-1)!
      g.mutedAdvice={seat,from}
      return
    }
    case 'plan':{
      g.schedule=a.schedule.length?a.schedule.slice():[a.focus,a.focus,a.focus]
      g.focus=g.schedule[0]
      if(a.pursuits)g.pursuits=a.pursuits.slice()
      const plan=previewSchedule(planning(g),g.schedule,g.pursuits)
      g.briefing='半月日程，本期預定　'+plan.tasks.join(' ／ ')+'。'
      return
    }
  }
}
export const summary=(g:Game)=>({name:g.start.name,date:date(g.w.t),year:year(g.w.t),post:personPost(g.w,me(g))})
