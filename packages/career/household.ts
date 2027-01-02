import {splitDwelling} from './housing.ts'
import {detained,mayServe} from './officials/model.ts'
import {assisted,type Decision,type Fact,type Option} from './api.ts'
import {
  affordable,cashOutlook,carePolicy,companyNeed,credit,estimate,expenseText,familyActions,formerPupils,introduction,maintenance,marriageAge,marriageType,
  marry,money,moneyFlow,jointCharge,monthlyTravel,payFor,post,rates,relocate,retiredMove,salary,schooling,settle,settleFormer,willing,
  type Household,type PreviousHome
} from './family.ts'
import {type Game,enqueue,note} from './life.ts'
import {boss,conflictsInPost,placeName,regionId,regions,type Person} from './officials.ts'
import {formerCentralDuty,hasCentralPost} from './officials/centralService.ts'
import {atWork,home,me,meet,personPost,town,type Society} from './society.ts'
import {age,date,limit,month,roll,ym} from './time.ts'
import {hasMeeting} from './council.ts'
import {ledgerChoices} from './finance.ts'
import {changeKin,spouseCanCare,syncElders} from './kin.ts'
import {benefits,episode,medicalBill,nextVisit,nursingCost,onset,plans,type CarePlan} from './eldercare.ts'
import {sharesOverview} from './holdings.ts'
import {enterpriseValue} from './enterprise.ts'
import {careerChoice,careerProposal,careerStep,coupleOptions,householdComparison,outlook,partnerIncome,resignReason} from './couple.ts'

const plan=(s:Society)=>home(s).arrangement!
const cancel:Option={id:'house-cancel',title:'維持現況',detail:'保留目前的安排。'}
const shareText='按比例分攤，本人留一成、配偶留兩成八，分別存入本人帳與家屬帳。'
const careText='半年內安排 '+carePolicy.companionship+' 個照顧家庭時段。'
const accompaniment=new Set(['house-repair','school-care','course-care','distance-care'])
const hasSchedule=(g:Game)=>me(g).seat!==null&&mayServe(me(g),g.w.t)
function careAdvice(g:Game,elder:boolean){
  if(!hasSchedule(g))return '沒有在職日程時，每月底為每份約定各留一個空閒時段，履約後停止。'+
    (elder&&assisted(g.w.difficulty)?'上半月若有空閒，也會安排長輩照護。':'')
  if(elder&&assisted(g.w.difficulty))return '會優先安排空閒時段。'
  if(!elder&&g.w.difficulty!=='寫實')return '每月底預留一個空閒時段，已履約則停止。'
  return '可採照顧家庭方針或自己排入日程。'
}

// 只從本局確有任職、未婚且雙方無職務衝突的人中介紹，不為婚姻憑空增加職缺。
function match(g:Game){
  const {w}=g,t=w.t,p=me(g),here=town(g),lead=boss(w,p.id)
  const known=new Set(g.circle.map(x=>x.id))
  let selected:Person|undefined,best=-Infinity
  for(const q of w.people){
    if(q.seat===null||q.sex===p.sex||q.id===lead?.id||q.assignment||!marriageAge(q,t))continue
    const f=g.families[q.id],distance=Math.abs(age(p.birth,t)-age(q.birth,t))
    if(f.spouse||f.children.length||distance>12||q.name===p.name||plan(g).previous.some(e=>e.partner.officer===q.id))continue
    const seat=w.seats[q.seat]
    if(p.seat!==null&&conflictsInPost(w,w.seats[p.seat],seat,t)||boss(w,q.id)?.id===p.id)continue
    if(p.assignment&&conflictsInPost(w,w.seats[p.assignment.seat],seat,t))continue
    const score=(known.has(q.id)?12:0)+(seat.place===here?24:regions[here].province===regions[seat.place].province?8:0)
      -distance*2+roll(w.seed,q.id,t,113,10)
    if(score>best){selected=q;best=score}
  }
  return selected
}
function propose(g:Game){
  const t=g.w.t,f=home(g),other=introduction(f,g.w.seed,t),q=match(g)
  const options:Option[]=[{id:'marry',title:'與'+other.name+'成家',detail:other.job+'，月收入約 '+
    money(Math.round(rates(t)[0]*other.rate/100))+'，'+(other.mobile?'願意商量隨遷。':'希望繼續留在原單位。')}]
  if(q)options.push({id:'marry-officer-'+q.id,title:'與'+q.name+'成家',detail:age(q.birth,t)+' 歲，'+
    placeName(atWork(g.w,q),t)+personPost(g.w,q)+'。希望'+q.goal+'，會保留現職，適用親屬迴避。'})
  options.push({id:'single',title:'暫緩婚事',detail:'三年後再談，半年後也可從家庭帳主動聯繫。'},
    {id:'stay-single',title:'暫不考慮成家',detail:'不再安排介紹，想法改變時可在家庭帳重啟。'})
  enqueue(g,'家事',plan(g).previous.length?'重新組成家庭':'親友來信談婚事',
    '經親友介紹，對方願意一起生活。'+shareText+'往後雙方可重談家用。'+
    (plan(g).previous.length?'前段婚姻的子女照顧及扶養費仍照約定執行。':''),options)
}

function register(g:Game,q?:Person){
  const f=home(g),a=plan(g),{w}=g,t=w.t,p=me(g)
  if(f.spouse||!marriageAge(p,t))throw Error('目前無法辦理婚事。')
  if(q){
    const other=g.families[q.id],there=atWork(w,q)
    if(other.spouse||q.seat===null)throw Error('對方目前無法成家。')
    w.spouse=q.id
    f.home=there
    f.spouse={id:'幹部-'+q.id,officer:q.id,job:personPost(w,q),name:q.name,from:t,rate:0,
      salary:salary(q,t,there),reserve:other.cash,resume:t,mobile:false}
    other.spouse={id:'幹部-'+p.id,officer:p.id,job:personPost(w,p),name:p.name,from:t,rate:0,
      reserve:a.own,resume:t,mobile:false}
    other.nextMarriage=other.childDue=-1
    other.linked=true
    other.home=there
    other.changes.push([t,'與'+p.name+'成家，保留個人帳，另撥家用。'])
    f.changes.push([t,'與'+q.name+'成家，'+(p.seat===null?'配偶保留原職。':'雙方各自任職。')])
    f.nextMarriage=-1
    f.childDue=t+30+2*roll(w.seed,p.id,t,114,36)
    meet(g,q.id,'夫妻')
  }else marry(f,w.seed,t)
  if(age(p.birth,t)>=43||(q&&age(q.birth,t)>=43))f.childDue=-1
  delete a.widowed
  a.trust=72;a.misses=0;a.contract='比例';a.warning=t+24;a.visits=f.home!==town(g)
  a.review=a.visits?t+12:-1
  if(q)syncPartner(g)
}
export function initHousehold(g:Game){
  if(!g.start.married||marriageType(g.start)!=='幹部')return
  const q=match(g)
  if(!q)throw Error('這一局沒有適齡且無任職衝突的單身幹部。可選一般職業或換一個種子。')
  register(g,q)
}

// 交回地方職後按中央任地試算薪俸。退休、待職仍按最後的實際任地核算。
function payPlace({w}:Society,p:Person){
  if(p.seat===null&&(hasCentralPost(w,p)||formerCentralDuty(w,p)))return regionId('central')
  return w.seats[p.terms.at(-1)!.seat].place
}
function syncPartner(s:Society){
  const {w}=s,t=w.t,f=home(s),spouse=f.spouse!,a=plan(s)
  const q=w.people[spouse.officer!],other=s.families[q.id]
  if((q.death?.at??Infinity)<=t)return
  const present=q.seat!==null||hasCentralPost(w,q)
  const there=present?atWork(w,q):f.home
  const role=present||q.awaitingPost?personPost(w,q):spouse.job
  if(there!==f.home||role!==spouse.job){
    f.changes.push([t,'配偶'+q.name+' · '+placeName(there,t)+role+'。'])
    if(there!==f.home){
      f.home=there
      if(there!==town(s)){
        a.review=t+12
        f.changes.push([t,'配偶已調動，暫居兩地，半年後協商。'])
      }
    }
  }
  spouse.job=role
  careerStep(s)
  spouse.salary=partnerIncome(q,spouse,t,payPlace(s,q))
  spouse.reserve=other.cash
  // 婚前房產仍在幹部本人帳。共同帳只記可居住的地點，避免另收同地租金。
  spouse.ownPlace=other.dwelling?.let?undefined:other.dwelling?.place
  other.contributions={pay:spouse.salary,shared:estimate(me(s),f,t,town(s)).shared}
  other.home=f.home;other.harmony=f.harmony;other.apart=f.apart;other.pressure=f.pressure
  other.spouse!.job=personPost(w,me(s));other.spouse!.reserve=a.own
  if(other.children.length!==f.children.length)other.children=f.children.slice()
  // 無普通席位的配偶仍按當期分帳約定入帳一次，含中央履職、待職或退休。
  if(q.seat===null)settle(q,other,t,f.home,w.seed,true)
}

// 任免後、月結前接入當期任職。玩家共同帳以 estimate 同一計算取扶養費，對方帳在此記相反方向。
export function syncHousehold(s:Society){
  const {w}=s,t=w.t
  if(w.player===null||me(s).death)return
  const f=home(s)
  if(w.spouse!==undefined)syncPartner(s)
  if(t%2===0||f.last>=t)return
  const previous=plan(s).previous
  if(!previous.length)return
  // 扶養依分戶順序先撥。額度用盡時，帳面未付仍由本戶月結統一記帳，
  // 分戶只註明其中的扶養部分，補繳入帳後才把同額撥給對方。
  const m=estimate(me(s),f,t,town(s))
  let available=f.cash+m.income+credit(f,t),repayment=m.arrears
  for(const ex of previous){
    if((ex.deceased??Infinity)<=t||ex.settled===t)continue
    const amount=maintenance(ex,t)
    const students=formerPupils(f,ex)
    const tuition=ex.guardian==='對方'?schooling(ex.children,t,undefined,students):0
    const q=ex.partner.officer===undefined?undefined:w.people[ex.partner.officer]
    const separate=q?.seat===null&&!hasCentralPost(w,q)
    if(!amount&&!tuition&&!ex.unreceived&&!separate)continue
    const outgoing=ex.guardian==='本人'?amount:0
    const paid=Math.min(amount-outgoing,available),repaid=Math.min(ex.unreceived??0,repayment)
    const incoming=paid+repaid
    available-=paid
    repayment-=repaid
    if(ex.unreceived||paid<amount-outgoing)ex.unreceived=(ex.unreceived??0)+amount-outgoing-incoming
    ex.paid+=outgoing;ex.received+=incoming
    if(q){
      ex.settled=t
      const other=s.families[q.id]
      if(students)other.transferred=students
      // 在職者（含中央專職）的教育費與生活費由常規月結扣除。退休者走退休金帳。
      post(other,t,incoming,outgoing+(separate?tuition:0))
      if(separate){
        other.contributions={pay:partnerIncome(q,ex.partner,t,payPlace(s,q)),shared:0}
        settle(q,other,t,other.home,w.seed,true)
        delete other.contributions
      }
    }else settleFormer(ex,t,incoming,outgoing,tuition)
  }
}

function allocation(f:Household,guardian:PreviousHome['guardian'],t:number){
  const children=f.children.filter(b=>b>=f.spouse!.from&&age(b,t)<18)
  const percent=children.length?(guardian==='本人'?40:60):50
  const portion=(amount:number)=>Math.floor(amount*percent/100)
  const own=f.arrangement!.previous.reduce((sum,e)=>sum+(e.unreceived??0),0)
  const d=f.dwelling,privateHome=d&&d.at<f.spouse!.from
  return {children,guardian,cash:portion(f.cash),assets:portion(f.assets-(privateHome?d.value:0)),debt:portion(f.debt-(privateHome?d.principal:0)),unpaid:portion(Math.max(0,(f.unpaid??0)-own))}
}
function separationOption(f:Household,t:number,guardian:PreviousHome['guardian']):Option{
  const share=allocation(f,guardian,t),minor=share.children.length
  return {id:guardian==='本人'?'divorce-keep':'divorce-away',title:'確認離婚'+(minor?'，由'+guardian+'照顧孩子':''),
    detail:f.spouse!.name+'分得共同帳存款 '+money(share.cash)+'、房產權益 '+money(share.assets)+'，分擔債務 '+money(share.debt)+
      (share.unpaid?'、未付帳款 '+money(share.unpaid):'')+'。',
    cost:share.cash?moneyFlow('共同帳',f.cash,-share.cash):undefined,
    risk:'簽字即離婚並分戶，原有團聚申請和陪伴約定結束。',
    next:minor?(guardian==='本人'?'每月收取 ':'每月支付 ')+money(minor*Math.round(rates(t)[1]*.28))+
      ' 扶養費至各滿 18 歲。教育費由'+guardian+'負擔至各滿 22 歲。':undefined}
}
function separation(g:Game,requested=false){
  const t=g.w.t,f=home(g),s=f.spouse!,options:Option[]=[{id:'house-repair',title:'先給彼此半年',detail:careText}]
  const students=f.children.filter(b=>age(b,t)>=18&&age(b,t)<22)
  options.push(separationOption(f,t,'本人'))
  if(allocation(f,'對方',t).children.length)options.push(separationOption(f,t,'對方'))
  if(!requested)options.push(cancel)
  enqueue(g,'家事',requested?s.name+'提出分開生活':'商談離婚',
    '本人帳和家屬帳各自保留。共同帳由照顧未成年子女的一方分六成，其餘四成。沒有共同未成年子女則均分。前段婚姻的安排照舊。另購的共有資產與企業收益權按同一比例分持，實物去留與折價另議。分配比例為本局協議，扶養費按當年水平調整。'+
    (students.length?'本戶另有 '+students.length+' 名 18 至 21 歲在學子女，仍由本人負擔教育費至各滿 22 歲，目前每月 '+money(schooling(students,t,undefined,f.arrangement?.pupils))+'。':''),
    options,[{key:'jointCash',label:'共同帳可分存款',value:money(f.cash)},{key:'homeValue',label:'房產權益',value:money(f.assets)},
      {key:'jointAssets',label:'另購共有資產',value:money(sharesOverview(g))},{key:'jointBusiness',label:'共同企業權益',value:money(enterpriseValue(g,true))},{key:'jointDebt',label:'共同負債',value:money(f.debt)}])
}
function divorce(g:Game,guardian:PreviousHome['guardian']){
  const f=home(g),a=plan(g),s=f.spouse!,{w}=g,t=w.t
  const share=allocation(f,guardian,t)
  const ex:PreviousHome={...share,partner:s,until:t,balance:s.reserve+share.cash,paid:0,received:0}
  a.previous.push(ex)
  if(f.dwelling&&f.dwelling.at>=s.from)splitDwelling(f,share.children.length?(guardian==='本人'?40:60):50)
  f.assets-=share.assets
  if(share.unpaid)f.unpaid!-=share.unpaid
  post(f,t,0,share.cash,0,0,0,-share.debt)
  if(guardian==='對方')f.children=f.children.filter(b=>!share.children.includes(b))
  if(s.officer!==undefined){
    const other=g.families[s.officer]
    other.spouse=null;delete other.contributions
    other.assets+=share.assets
    if(share.unpaid)other.unpaid=(other.unpaid??0)+share.unpaid
    post(other,t,share.cash,0,0,0,0,share.debt)
    other.children=guardian==='對方'?share.children.slice():[]
    other.nextMarriage=t+36+roll(w.seed,s.officer,t,117,96)
    other.apart=0;other.changes.push([t,'與'+me(g).name+'離婚，分得 '+money(share.cash)+' 存款、'+money(share.assets)+
      ' 房產權益，承擔 '+money(share.debt)+' 債務及 '+money(share.unpaid)+' 未付帳款。'])
    delete w.reunion;delete w.spouse
  }
  f.spouse=null;f.home=town(g);f.apart=0;f.childDue=-1;f.nextMarriage=t+72
  a.trust=60;a.misses=0;a.visits=false;a.review=-1;a.matchAfter=t+12
  const child=a.schoolCompanion===undefined?undefined:a.pupils?.[a.schoolCompanion]
  if(!child||!f.children.includes(child.birth)){
    a.repair=-1;a.careAt=0;delete a.schoolCompanion;delete a.task;delete a.companyHelp
  }
  delete a.careerTerm;delete a.awayReview
  const text='與'+s.name+'離婚。對方分得 '+money(share.cash)+' 存款、'+money(share.assets)+' 房產權益，承擔 '+
    money(share.debt)+' 債務。'+(share.unpaid?'未付帳款分擔 '+money(share.unpaid)+'。':'')+
    (share.children.length?'子女由'+guardian+'照顧，未成年扶養費按月結算。':'')
  f.changes.push([t,text]);note(g,'家事',text,s.officer)
}

function intent(f:Household,t:number){
  const spouse=f.spouse!,a=f.arrangement!
  if(spouse.resume>t)return '正待復工，'+ym(spouse.resume)+' 後再議。'
  if(a.trust<45)return '對過去的失約仍有顧慮，希望先履行陪伴約定。'
  if(f.children.some(b=>[11,14,17].includes(age(b,t))))return '孩子接近畢業，想先留到學期末。'
  if(f.pressure)return '家計吃緊，希望保留一份穩定收入。'
  return '希望留在目前的工作崗位。'
}
type Monthly=ReturnType<typeof estimate>
const rentTotal=(m:Monthly)=>m.shelter.rate+m.housing
const due=(m:Monthly)=>m.shelter.principal+m.shelter.interest
// 通知只保存交接前的八個已知金額。其後的住處、照護時段和餘款隨查閱重新試算。
function previousBudget(m:Monthly){
  return {pay:m.pay,income:m.income,spouse:m.spouse,shared:m.shared,rent:rentTotal(m),due:due(m),fees:m.education.fees,nursing:m.nursing}
}
function transferBudget(g:Game,before:NonNullable<Decision['beforeTransfer']>,m:Monthly,facts:Fact[]){
  const f=home(g),s=f.spouse,t=g.w.t,a=plan(g)
  const compare=(old:number,next:number)=>old===next?money(next):money(old)+' → '+money(next)
  facts.push({key:'transferIncome',label:'調任前後月入',value:'本人 '+compare(before.pay,m.pay)+
    '，共同帳實收 '+compare(before.income,m.income)+'。'})
  if(s)facts.push({key:'transferPartner',label:'配偶工作',value:(s.resume>t?'待復工':s.job)+
    '，月入 '+compare(before.spouse,m.spouse)+'，繳家用 '+compare(before.shared,m.shared)+'。'})
  const rent=compare(before.rent,rentTotal(m))
  facts.push({key:'transferHousing',label:'住處與月租',value:m.shelter.kind+(m.away?'，兩地月租合計 ':'，月租 ')+rent+
    (m.travel?'，另預付探親交通 '+money(m.travel):'')+
    (due(m)||before.due?'，房貸應繳本息 '+compare(before.due,due(m)):'')+
    (m.shelter.rentIn?'，另收租 '+money(m.shelter.rentIn):'')+'。'})
  if(m.tuition){
    const final=f.children.some(b=>[11,14,17].includes(age(b,t)))
    const need=a.schoolCompanion!==undefined&&a.repair>t?companyNeed(a)-a.careAt:0
    facts.push({key:'transferSchool',label:'子女每月開支',value:'衣食 '+money(m.education.subsistence)+
      '，托育及教育 '+compare(before.fees,m.education.fees)+'。'+
      (final?'孩子接近畢業，搬遷時須考慮學期安排。':'沿用現行方案。')+
      (need>0?'陪伴尚需 '+need+' 個時段。':'')})
  }
  if(m.care){
    const need=g.promise>t?(a.careNeed??carePolicy.elder)-g.care:0
    facts.push({key:'transferElders',label:'長輩每月開支',value:'贍養 '+money(m.care-m.nursing)+
      (m.nursing||before.nursing?'，醫療及照護 '+compare(before.nursing,m.nursing):'')+'。'+
      (need>0?date(g.promise-1)+' 前尚需 '+need+' 個照護時段。':'')})
  }
}
// 當期先付搬遷費，才有可用於本月還本的存款。未付本金留在原房貸，不另列生活欠款。
function relocation(g:Game,place:number,p=me(g),grade=p.grade){
  const f=home(g),t=g.w.t,cost=f.home===place?0:2*rates(t)[2],cash=Math.max(0,f.cash-cost)
  const m=estimate(p,{...f,cash},t,place,'move',grade),short=m.shelter.principal-m.mortgage
  const loan=due(m)?'，房貸應繳本息 '+money(due(m))+(short?'，其中未付本金 '+money(short):''):''
  return {cost,cash,m,loan}
}
function moveDetail({m,loan}:ReturnType<typeof relocation>){
  return '配偶繳家用 '+money(m.shared)+'，新居月租 '+money(m.shelter.rate)+'，免兩地往返'+loan+'。本月結餘 '+money(m.delta)+'，另計搬遷費。'
}
function moveAmount(fact:Fact,move:ReturnType<typeof relocation>):Fact[]{
  const {m,cost,cash}=move
  if(fact.key==='moveMonths')return m.delta<0?[{...fact,value:Math.floor(cash/-m.delta)+' 個月'}]:[]
  if(fact.key==='moveBalance'||fact.key==='moveFirstBalance')return [{...fact,value:money(fact.key==='moveBalance'?m.delta:m.delta-cost)}]
  if(fact.key==='transferMove')return [{...fact,value:moveDetail(move)}]
  return [fact]
}
export function offerFacts(g:Game,place:number,grade:number,facts:Fact[],p=me(g),
  before=estimate(me(g),home(g),g.w.t,town(g)),m=estimate(p,home(g),g.w.t,place,'current',grade)){
  const f=home(g),t=g.w.t
  transferBudget(g,previousBudget(before),m,facts)
  if(!f.spouse)return
  if(f.home===place){
    if(before.away)facts.push({key:'livingPlan',section:'position',label:'家庭安排',value:'回到家人所在地，不再分攤兩地住費。'})
    return
  }
  const move=relocation(g,place,p,grade),agree=willing(f,t)
  facts.push({key:'familyPlace',label:'家庭居地',value:placeName(f.home,t)},
    {key:'rentAway',label:'異地居住月費',value:money(m.housing)},
    {key:'spouseIntent',section:'position',label:'配偶意向',value:f.spouse.officer!==undefined?outlook(g):agree?'願意商量搬遷，約'+(f.spouse.mobile?'三':'八')+'個月沒有工作收入。':intent(f,t)})
  if(f.spouse.officer!==undefined){
    const comparisons:Fact[]=[]
    householdComparison(g,place,grade,comparisons,p)
    facts.push(...comparisons.flatMap(row=>moveAmount(row,move)))
  }
  if(m.delta<0)facts.push({key:'cashMonths',label:'存款可支應',value:Math.floor(f.cash/-m.delta)+' 個月'})
  if(agree||facts.some(item=>item.key==='moveBalance')){
    facts.push({key:'transferMove',label:agree?'隨遷後每月':'若辭職隨遷',value:moveDetail(move)})
    if(agree){
      if(!facts.some(item=>item.key==='moveCost'))facts.push({key:'moveCost',label:'一次搬遷費',value:money(move.cost)})
      facts.push({key:'moveFirstBalance',label:'隨遷首月結餘',value:money(move.m.delta-move.cost)})
    }
  }
}
function semesterEnd(t:number){
  const current=month(t)
  return t+2*(current<7?7-current:13-current)-t%2
}
function moveReason(g:Game){
  const f=home(g),t=g.w.t
  return willing(f,t)?affordable(f,2*rates(t)[2]):f.spouse!.officer!==undefined?outlook(g):intent(f,t)
}
function livingApart(g:Game):Option[]{
  const f=home(g),s=f.spouse!,t=g.w.t,cost=2*rates(t)[2]
  const options:Option[]=[{id:'apart',title:'先獨自赴任',detail:'配偶留在原地。',
    next:'每季末安排 1 個時段探親，每月由共同帳另預付交通費 '+money(monthlyTravel(t))+'。'}]
  if(s.stage==='交接')return [{id:'ack',title:'等候交接',detail:outlook(g)}]
  if(!g.w.reunion)options.push({id:'semester',title:'先分居到學期末',detail:'保留原住處，暫不固定往返。'+ym(semesterEnd(t))+' 再協商。'})
  if(s.officer===undefined||s.stage)options.push({id:'move',title:'全家隨遷',cost:moneyFlow('共同帳',f.cash,-cost),detail:
    (s.stage==='退休'?retiredMove(s):s.officer===undefined?'配偶約'+(s.mobile?'三':'八')+'個月沒有工作收入。':
      s.stage==='再就業'||s.stage==='求職'?'配偶需在新居地重新求職。':'不改變配偶目前的工作安排。'),
    disabled:moveReason(g)})
  options.push(...coupleOptions(g))
  return options
}
export function transferOptions(g:Game,last:number,options:Option[],facts:Fact[],before?:Monthly){
  const f=home(g),place=town(g),t=g.w.t,p=me(g)
  const m=estimate(p,f,t,place)
  if(before){
    facts.push({key:'hereBalance',label:'交接前預估月餘',value:money(before.delta)})
    if(last===place||!f.spouse||place===f.home)
      facts.push({key:'monthlyBalance',label:'到任預估月餘',value:money(m.delta)})
  }
  if(last===place){
    if(before)transferBudget(g,previousBudget(before),m,facts)
    return
  }
  offerFacts(g,place,p.grade,facts,p,before??estimate(p,f,t,last),m)
  if(!f.spouse||place===f.home)return
  if(f.spouse.officer===undefined||!plan(g).visits)facts.push({key:'monthlyBalance',label:plan(g).visits?'分居每月結餘':'未計探親月餘',value:money(m.delta)})
  facts.push({key:'jointCash',label:'共同帳',value:money(f.cash)})
  // 在外借調後回到原工作地，若家庭仍在第三地，沿用既有約定。
  if(f.apart>0&&(plan(g).visits||plan(g).review>t)&&me(g).tours.at(-1)?.until===t)return
  options.splice(0,options.length,...livingApart(g))
}
function negotiate(g:Game){
  const f=home(g),t=g.w.t,here=town(g)
  const facts:Fact[]=[{key:'jointCash',label:'共同帳',value:money(f.cash)},{key:'monthlyBalance',label:'現行每月結餘',value:money(estimate(me(g),f,t,here).delta)}]
  if(f.home===here){
    facts.push({key:'spouseIntent',section:'position',label:'配偶意向',value:outlook(g)})
    householdComparison(g,here,me(g).grade,facts)
    enqueue(g,'家事','商量配偶的工作','雙方同住，後續如調到外地，可另談團聚。',[...coupleOptions(g),cancel],facts)
    return
  }
  const options=livingApart(g)
  options[0].title='繼續兩地生活，定期探親'
  offerFacts(g,town(g),me(g).grade,facts)
  const s=f.spouse!
  const how=s.stage==='退休'?'配偶已經退休，可以重新選定住處。':s.officer!==undefined&&!s.stage?
    '團聚申請只登記同級平調意願，有實缺仍須通過考察和親屬迴避。不限制正常提拔。':'工作、住所和孩子的安排可以分開考慮。'
  enqueue(g,'家事','兩地生活的下一步','已分居 '+f.apart+' 個月。'+how,options,facts)
}
function householdBudget(g:Game){
  const f=home(g),t=g.w.t,a=plan(g),m=estimate(me(g),f,t,town(g))
  const fixed=Math.round(rates(t)[0]*.6)
  enqueue(g,'家事','商量家用怎麼分攤','雙方保管各自積蓄。配偶停薪時暫停繳款，恢復收入再照約分擔。',[
    {id:'share-rate',title:'按比例繳家用',detail:shareText,disabled:a.trust<45?'先履行先前的家庭承諾，配偶目前只接受定額或分項。':undefined},
    {id:'share-fixed',title:'每月固定繳款',detail:'配偶每月分擔 '+money(fixed)+'，最高以當月收入為限，物價上漲時要重談。'},
    {id:'share-need',title:'按生活必需品分攤',detail:'配偶負擔日常採買，本月上限 '+money(Math.round(rates(t)[1]*.85))+'。'},
    cancel
  ],[{key:'sharingPlan',section:'position',label:'原有約定',value:a.contract},{key:'spouseIncome',label:'配偶月收入',value:money(m.spouse)},{key:'monthlyBalance',label:'每月家庭結餘',value:money(m.delta)}])
}
export function familySpend(g:Game,id:string){
  const f=home(g),t=g.w.t
  if(g.agenda.some(d=>d.options.some(o=>o.id.startsWith('divorce-'))))throw Error('請先確認分帳協議或維持現況。')
  if(id==='move'&&g.agenda.some(d=>d.options.some(o=>o.id==='move')))throw Error('請在辦公桌確認待辦的隨遷安排。')
  if(!['separate','together','split','arrange','match','retire-home'].includes(id))return false
  if(g.agenda.length||g.w.offer||hasMeeting(g.w))throw Error('請先處理辦公桌上的決定，再開始新的家庭協商。')
  const option=familyActions(me(g),f,t,town(g)).find(o=>o.id===id)
  if(!option||option.disabled)throw Error(option?.disabled??'目前無法辦理這項家庭安排。')
  if(id==='retire-home'){
    const a=plan(g),cost=2*rates(t)[2]
    payFor(f,t,cost,option.title,f.home,'家庭')
    a.retiredHome={place:f.home,from:me(g).pension!.from}
    a.visits=false;a.review=-1;delete a.awayReview
    f.apart=0;f.lastSpend=t
    const text='退休後搬至'+placeName(f.home,t)+'與家人同住，搬遷費由共同帳支付 '+money(cost)+'。原任地核定的退休待遇不變。'
    f.changes.push([t,text])
    g.briefing=text
    note(g,'家計',text)
    return true
  }
  if(id==='separate')separation(g)
  if(id==='split')householdBudget(g)
  if(id==='match')propose(g)
  if(id==='arrange')negotiate(g)
  if(id==='together')enqueue(g,'家事','把時間留給家人','家人希望你能抽出時間，履行後再談去留與分帳。',[
    {id:'house-repair',title:'答應陪伴',detail:careText},cancel])
  g.briefing='家庭協商已送到辦公桌，請先回覆。'
  return true
}

// 有公務日程時保留原來的方針和自訂安排。暫無日程者每月底可為兩件承諾各留一格。
export function careSlots(g:Game,t:number,elderDone=g.care,companyDone=plan(g).careAt){
  const a=plan(g)
  if(detained(me(g),t))return 0
  const elder=g.promise>=t&&elderDone<(a.careNeed??carePolicy.elder)
  const company=a.repair>=t&&companyDone<companyNeed(a)
  const visit=a.visits&&t%6===5&&home(g).home!==town(g)
  if(t%2===1&&(elder||company)&&!hasSchedule(g))return Number(elder)+Number(company)
  return Number(visit||g.w.difficulty!=='寫實'&&t%2===1&&company||assisted(g.w.difficulty)&&elder)
}
export const reservedCare=(g:Game,t:number)=>careSlots(g,t)>0
// 交卷試算與實際照護共用同一分法。陪伴與長輩照護同時有效時，一格只認列一份。
export function careCredit(g:Game,t:number,slots:number,elderDone:number,companyDone:number,automatic=false){
  const a=plan(g)
  if(a.repair<t)return {elder:slots,company:0}
  if(g.promise<t)return {elder:slots,company:slots}
  const company=Math.max(0,companyNeed(a)-companyDone)
  const elder=Math.max(0,(a.careNeed??carePolicy.elder)-elderDone)
  const given=automatic&&slots===2&&company&&elder?1:
    Math.min(company,a.repair<g.promise?slots:Math.max(0,slots-elder))
  return {elder:slots-given,company:given}
}
// 手動排程仍有照護承諾。徵詢時不能用自動排班的空位判斷家庭負擔。
export function owesCare(g:Game){
  const a=plan(g)
  return g.promise>=g.w.t&&g.care<(a.careNeed??carePolicy.elder)||
    a.repair>=g.w.t&&a.careAt<companyNeed(a)
}
// 到期的那一期會先執行日程，再做結算。畫面上的「最晚安排」因此是前一個半月。
export function homePromises(g:Game){
  const a=plan(g),t=g.w.t,held=detained(me(g),t)
  const rows:{key:string;title:string;due:number;need:number;done:number;advice:string;automatic:boolean}[]=[]
  if(g.ended)return rows
  function add(key:string,title:string,due:number,need:number,done:number,elder:boolean){
    const automatic=!hasSchedule(g)||assisted(g.w.difficulty)||!elder&&g.w.difficulty!=='寫實'
    const advice=held?'人身受限，暫時不能親自照護。':done>=need?'時段已足，屆時由家人確認。':
      careAdvice(g,elder)+(automatic?'其他接洽會占用空閒時段。':'每排一次「照顧家庭」計一個時段。')
    rows.push({key,title,due:due-1,need,done:Math.min(need,done),advice,automatic})
  }
  if(g.promise>t)add('elder','長輩照護',g.promise,a.careNeed??carePolicy.elder,g.care,true)
  if(a.repair>t)add('company',a.task??'陪伴家人',a.repair,companyNeed(a),a.careAt,false)
  rows.sort((x,y)=>x.due-y.due)
  if(a.visits&&home(g).home!==town(g)){
    const due=t+(10-t%6)%6
    rows.push({key:'trip',title:'兩地探親',due,need:1,done:0,automatic:true,
      advice:held?'人身受限期間暫停探親。':'季末自動預留一個空閒時段探親。若都被占用，家人會記下失約。'})
  }
  return rows
}
export function careWarning(g:Game){
  const t=g.w.t+1,a=plan(g),needed=careSlots(g,t)
  if(g.ended||!needed)return ''
  const visit=a.visits&&home(g).home!==town(g)&&t%6===5
  if(needed>1)return '兩份照護承諾 · '+(g.visits.length>=3?'本半月時段已滿，無法自動安排照護。':
    g.visits.length===2?'只剩一個時段，本月只能完成一項照護。':'月底需留兩個時段，分別照護長輩及陪伴家人。')
  return (visit?'季末探親':'家庭照護')+' · '+(g.visits.length===3?
    '本半月時段已滿，無法'+(visit?'依約探親。':'自動安排照護。'):
    '需保留一個時段，'+(g.visits.length===2?'再接洽一次或補件就會占用最後一個時段。':'推進時會優先安排。'))
}
function promiseResult(g:Game,kept:boolean,description:string){
  const a=plan(g),f=home(g)
  f.harmony=limit(f.harmony+(kept?9:-7))
  if(f.spouse){
    a.trust=limit(a.trust+(kept?16:-15))
    a.misses=Math.max(0,a.misses+(kept?-1:1))
    if(!kept&&a.misses===1)description+='家人希望下次先商量，再答應工作或調動。'
    if(!kept&&a.misses>=2){
      a.contract='分項'
      description+='配偶改成只分攤日常採買，可以從家庭帳重談。'
    }
  }
  f.changes.push([g.w.t,description])
  note(g,kept?'家庭履約':'家庭失約',description)
}
export const livingParent=(g:Game)=>g.kin.people.some(k=>(k.role==='父親'||k.role==='母親')&&k.dead===undefined)
function careDecision(g:Game){
  const f=home(g),t=g.w.t,p=me(g),[base,living]=rates(t)
  if(!livingParent(g))return
  syncElders(g)
  const elders=plan(g).elders
  if(!elders?.length||elders.some(e=>e.treatment))return
  const e=elders[roll(g.w.seed,p.id,t,1250,elders.length)]
  const parent=g.kin.people.find(k=>k.role===e.role)!
  const sibling=g.kin.people.find(k=>k.role==='手足'&&k.dead===undefined)
  const r=e.treatment=onset(e,t,g.w.seed,p.id)
  const illness=episode(r.kind)
  // 來信時這次診療已發生。按實際分攤記一次醫療費，選項只決定之後的照護。
  const b=medicalBill(e,t,base,living,parent,sibling)
  if(b.own)changeKin(g,parent,-b.own)
  if(b.other&&sibling)changeKin(g,sibling,-b.other)
  payFor(f,t,b.joint,illness.name,e.origin,e.role)
  const receipt=f.major.at(-1)!
  receipt.effect='原費用 '+money(b.total)+'，保障抵付 '+money(b.insured)+'，長輩自付 '+money(b.own)+'，手足分擔 '+money(b.other)
  const helper=spouseCanCare(g)
  const here=town(g)
  function offer(id:CarePlan,title:string,detail:string,charge?:number):Option{
    const initial=nursingCost(e,r.start,base,here,id)
    const later=nursingCost(e,r.start+carePolicy.periods,base,here,id)
    return {id,title,detail,cost:charge?jointCharge(f,t,charge):undefined,
      forecast:'按本年估算，藥費及照護每月 '+money(initial)+
        (later&&later!==initial?'，半年後改由當地接手，每月 '+money(later):'')+'。'}
  }
  const options:Option[]=[]
  if(!detained(p,t)){
    options.push(offer('care','答應回家輪班','半年內安排 '+carePolicy.elder+' 個照顧家庭時段。'+
      (e.origin!==here?'另計往返原居地的陪診交通費。':'')))
    if(helper)options.push(offer('care-pair','與配偶分擔照護','配偶願意接手起居，你需在半年內安排 '+carePolicy.shared+' 個時段陪診。'))
    const shared=f.residence?.kind==='同住父母家'&&f.residence.place===here&&f.home===here&&e.origin===here
    if(!shared)options.push(offer('care-home','接到身邊同住','療程期間住在本人任地，先付安置費，半年內安排 3 個時段陪診。',living))
  }
  if(sibling&&sibling.trust>=55&&age(sibling.birth,t)>=22)
    options.push(offer('care-kin','請手足就近輪班','手足願意照應半年，家裡按月貼補交通費。'))
  options.push(offer('nurse','與家人合請看護','一次預付半年看護費，不占用本人的日程。',living*3),
    offer('care-local','在原居地安排照護','委託住處附近的人手定期上門，服務費隨月結算。'))
  enqueue(g,'家事',e.role+'的'+illness.name+(illness.name.endsWith('照護')?'':'與照護'),
    e.role+parent.name+'來信說，這次'+illness.name+'的帳單已經分攤。'+
    '從 '+ym(r.start)+' 到 '+ym(r.until-2)+'，需要 '+illness.months+' 個月的照應。'+
    (f.apart?'你和配偶住在兩地，輪班還要協調兩邊的日程。':''),options,[
    {key:'carePatient',label:'需要照護',value:e.role},
    {key:'careLocation',label:'原居地',value:placeName(e.origin,t)},
    {key:'careBenefits',label:'醫療保障',value:e.track+' · 本次抵付 '+benefits(e,t).coverage+'%'},
    {key:'careReceipt',label:'本戶診療帳',value:expenseText(receipt)},
    {key:'jointCash',label:'共同帳',value:money(f.cash)},
    {key:'creditLimit',label:'可借額度',value:money(credit(f,t))}])
  f.nextCare=nextVisit(e,t,g.w.seed,p.id)
}

function arrangeCare(g:Game,id:CarePlan){
  const t=g.w.t,f=home(g),a=plan(g),living=rates(t)[1]
  const patient=g.agenda[0]?.facts.find(row=>row.key==='carePatient')?.value
  const r=a.elders?.find(e=>e.role===patient)?.treatment
  if(patient&&(!r||r.plan))throw Error('這次照護安排已結束。')
  if(r)r.plan=id
  const text=(patient??'父母')+' · '+plans[id]+'。'
  if(id==='nurse'||id==='care-home'){
    payFor(f,t,id==='nurse'?3*living:living,id==='nurse'?'聘請看護':'長輩安置',town(g),patient??'父母')
    if(id==='nurse'){
      f.harmony=limit(f.harmony+4)
      return text+'照護費 · '+expenseText(f.major.at(-1)!)+'。'
    }
  }
  if(id==='care'||id==='care-pair'||id==='care-home'){
    g.promise=t+carePolicy.periods;g.care=0;a.lastCare=0
    a.careNeed=id==='care'?carePolicy.elder:id==='care-pair'?carePolicy.shared:3
    return text+'半年內安排 '+a.careNeed+' 個照護時段。'
  }
  return text+'由下次月結起支付照護費。'
}
const schoolCost=(t:number,years:number)=>rates(t)[1]*(years===6?1:years===14?2:3)
function education(g:Game){
  const f=home(g),a=plan(g),t=g.w.t
  for(const birth of f.children){
    const years=age(birth,t),when=birth+years*24
    if(![6,14,17].includes(years)||a.school?.includes(when))continue
    a.school??=[];a.school.push(when)
    a.schoolTarget=a.pupils?.findIndex(p=>p.here&&p.birth===birth)
    const cost=schoolCost(t,years)
    const what=years===6?'入學接送':years===14?'升學備考':'報考與住宿'
    const subject=years===6?'孩子要上小學，放學以後還沒人接。':years===14?'孩子面臨升學考試，晚自習後需要有人照應。':
      '孩子想去外地讀書，希望家人幫忙選校、報名和安頓住宿。'
    enqueue(g,'家事','孩子的'+what,subject+(f.apart?'你在異地工作，家裡一直盼著能多回來幾趟。':'')+
      '每月教育費仍照常列支。',[
      {id:'school-care',title:years===6?'親自輪班接送':'陪孩子準備升學',detail:careText,
        disabled:a.repair!==-1?'已有陪伴約定，這半年不能再答應一份。':undefined},
      {id:'school-help-'+years,title:years===17?'補貼報名與安頓費':'請親友幫忙照顧',detail:'另外支付就學協助費。',cost:moneyFlow('共同帳',f.cash,-cost),disabled:affordable(f,cost)},
      {id:'school-leave',title:'維持工作安排',detail:'不額外支出或調整日程。',risk:'家人得自己設法，可能影響信任。'}
    ],[{key:'familyPlace',section:'attachment',label:'家庭所在地',value:placeName(f.home,t)},{key:'educationCost',label:'每月子女衣食及教育',value:money(schooling(f.children,t,undefined,a.pupils))}])
    return true
  }
  return false
}
function distanceReview(g:Game){
  const f=home(g),a=plan(g),t=g.w.t
  const milestone=[120,60,24].find(m=>m<=f.apart&&m>(a.awayReview??0))
  if(!milestone)return
  a.awayReview=milestone
  const m=estimate(me(g),f,t,town(g))
  const text=milestone===24?'按季見面也很難一起照顧長輩。':milestone===60?'近五年兩地奔波，家裡想討論能否多留些日子。':
    '兩個住處維持了十年，工作以外很少有全家一起過的日子。'
  enqueue(g,'家事','分居已滿'+milestone/12+'年',text+'配偶希望談談接下來的安排。',[
    {id:'distance-care',title:'約好半年多陪家人',detail:careText,disabled:a.repair!==-1?'已有陪伴約定。':undefined},
    {id:'distance-plan',title:'重新商量住處',detail:'一起比較保留原職、調動與搬遷的代價。'},
    {id:'distance-wait',title:'先以兩邊的工作為重',detail:'沿用原本安排。',risk:'家人難免有些失望。'}
  ],[{key:'apartCost',label:'每月兩地費用',value:money(m.housing+m.travel)},
    ...(f.spouse?.application?[{key:'reunionPlan',section:'position' as const,label:'現行協議',value:f.spouse.application}]:[])])
}
function aidOption(g:Game){
  const amount=Math.min(plan(g).own,3*rates(g.w.t)[0])
  return {id:'house-aid',title:'由本人補貼',detail:'撥入共同帳。',cost:amount?moneyFlow('本人帳',plan(g).own,-amount):undefined,
    income:amount?moneyFlow('共同帳',home(g).cash,amount):undefined,disabled:amount?undefined:'本人帳沒有存款'}
}
function financialReview(g:Game){
  const t=g.w.t,f=home(g),a=plan(g),m=estimate(me(g),f,t,town(g))
  const more=Math.round(m.spouse*.72)-m.shared
  enqueue(g,'家事','下個月的錢從哪裡來',cashOutlook(f,m).text+'周轉借款上限按本年基準月薪六倍扣除周轉本金估算，按揭另計。超額帳款留待日後補繳。',[
    {id:'house-save',title:'縮減日常開支',detail:'改採節儉的家用預算，優先補繳欠款。'},
    ...(more>0?[{id:'share-rate',title:'重談家用，改按比例',detail:'本月可多分攤 '+money(more)+'。'+shareText,
      disabled:a.trust<45?'配偶希望先履行陪伴約定。':undefined}]:[]),
    aidOption(g),
    {id:'house-continue',title:'先維持家用預算',detail:'若不足將繼續借款。',risk:'欠款會影響家人意願和精力。'}
  ],[{key:'monthlyBalance',label:'每月預估結餘',value:money(m.delta)},{key:'jointDebt',label:'共同負債',value:money(f.debt)},{key:'unpaid',label:'未付帳款',value:money(f.unpaid??0)}])
  a.relief=t+72
}
// 待辦期間仍能開銷、還款或更換預算。只更新當下條件，保留原來的當事人與來文順序。
export function familyDecision(g:Game,entry:Decision):Decision{
  if(!['家事','家計','任免','回任','交流'].includes(entry.kind))return entry
  const f=home(g),t=g.w.t,p=me(g),here=town(g),current=estimate(p,f,t,here)
  const held=detained(p,t),a=plan(g)
  const spouse=f.spouse?.officer===undefined?undefined:g.w.people[f.spouse.officer]
  const ledger=entry.kind==='家計'?ledgerChoices(g):undefined
  const refreshed:Fact[]=[]
  if(entry.facts.some(row=>row.key==='transferIncome'))
    transferBudget(g,entry.beforeTransfer??previousBudget(current),current,refreshed)
  let move:ReturnType<typeof relocation>|undefined
  const moving=()=>move??=relocation(g,here)
  const charge=(o:Option,cents:number,disabled=affordable(f,cents))=>({...o,cost:moneyFlow('共同帳',f.cash,-cents),disabled})
  const options=entry.options.map(o=>{
    if(ledger)return {...o,...ledger.find(v=>v.id===o.id)}
    if(f.spouse&&(o.id==='divorce-keep'||o.id==='divorce-away'))
      return {...o,...separationOption(f,t,o.id==='divorce-keep'?'本人':'對方')}
    if((o.id==='course-care'||o.id==='course-help')&&(!spouse||spouse.seat===null||!mayServe(spouse,t)))
      return {...o,disabled:'配偶目前不能履職，無法參加在職進修。'}
    if(o.id==='apart'||o.id.startsWith('reunion-')&&o.id!=='reunion-cancel'){
      if(held)return {...o,disabled:'人身受限期間不能承諾定期探親。'}
      if(o.id!=='apart'&&spouse&&detained(spouse,t))return {...o,disabled:'配偶人身受限，暫不能辦理團聚調動。'}
    }
    if(o.id==='care-kin'&&!g.kin.people.some(k=>k.role==='手足'&&k.dead===undefined&&k.trust>=55&&age(k.birth,t)>=22))
      return {...o,disabled:'手足目前無法協助。'}
    if(o.id==='care-home')o={...o,cost:jointCharge(f,t,rates(t)[1])}
    const elder=o.id==='care'||o.id==='care-pair'||o.id==='care-home'
    if(elder||accompaniment.has(o.id)){
      if(held)return {...o,disabled:'人身受限期間不能承諾親自照護。'}
      if(o.id==='care-pair'&&!spouseCanCare(g))
        return {...o,disabled:'配偶目前不能分擔照護。'}
      if(!elder&&a.repair!==-1)return {...o,disabled:'已有陪伴約定，'+ym(a.repair)+' 回顧。'}
      return {...o,next:'最晚 '+date(t+carePolicy.periods-1)+' 安排完畢。'+careAdvice(g,elder),
        risk:'失約會影響家庭和睦。'}
    }
    if(o.id==='house-aid')return aidOption(g)
    if(o.id==='apart'||o.id==='semester'||['reunion-self','reunion-spouse','reunion-third'].includes(o.id)){
      const visits=o.id!=='semester'
      const m=estimate(p,{...f,arrangement:{...a,visits}},t,here,'apart')
      return {...o,forecast:(o.id.startsWith('reunion-')?'候缺期間':'分居期間')+'每月結餘 '+money(m.delta)+
        '，含兩地月租 '+money(rentTotal(m))+(m.travel?'、探親交通 '+money(m.travel):'')+'。'}
    }
    if(o.id==='move'){
      const {cost,m,loan}=moving()
      return {...charge(o,cost,moveReason(g)),forecast:'隨遷後本月結餘 '+money(m.delta)+'，新居月租 '+money(m.shelter.rate)+
        loan+'。首月扣搬遷費後 '+money(m.delta-cost)+'。'}
    }
    if(o.id==='nurse')return {...o,cost:jointCharge(f,t,3*rates(t)[1])}
    if(o.id==='course-help')return charge(o,2*rates(t)[1])
    if(o.id.startsWith('school-help-'))return charge(o,schoolCost(t,Number(o.id.split('-')[2])))
    if(o.id==='share-rate'||o.id==='share-fixed'||o.id==='share-need'){
      const contract=o.id==='share-rate'?'比例':o.id==='share-fixed'?'定額':'分項'
      const m=estimate(p,{...f,arrangement:{...a,contract,fixed:Math.round(rates(t)[0]*.6)}},t,here)
      return {...o,forecast:'下次月結 · 配偶繳入共同帳 '+money(m.shared)+'，每月'+(m.delta<0?'短缺 ':'結餘 ')+money(Math.abs(m.delta))}
    }
    if(o.id==='house-save'||o.id==='house-continue'){
      const m=o.id==='house-save'?estimate(p,{...f,budget:'節儉'},t,here):current
      return {...o,forecast:'共同帳每月'+(m.delta<0?'短缺 ':'結餘 ')+money(Math.abs(m.delta))}
    }
    if(o.id==='resign-confirm'||o.id==='resign-talk')return {...o,disabled:resignReason(g)}
    if(o.id==='job-search')return charge(o,Math.round(rates(t)[1]/2))
    return o
  })
  // 配偶提出分居時仍可暫緩答覆，無法親自陪伴不代表已同意分帳。
  if(held&&options.some(o=>o.id.startsWith('divorce-'))&&!options.some(o=>o.id===cancel.id))
    options.push({...cancel,title:'暫緩分帳',detail:'保留目前安排，未承諾親自陪伴。'})
  const facts=entry.facts.flatMap((fact):Fact[]=>{
    const update=(value:string)=>[{...fact,value}]
    switch(fact.key){
      case 'jointCash':return update(money(f.cash))
      case 'creditLimit':return update(money(credit(f,t)))
      case 'jointDebt':return update(money(f.debt))
      case 'unpaid':return update(money(f.unpaid??0))
      case 'homeValue':return update(money(f.assets))
      case 'jointAssets':return update(money(sharesOverview(g)))
      case 'jointBusiness':return update(money(enterpriseValue(g,true)))
      case 'monthlyBalance':return update(money(current.delta))
      case 'cashMonths':return current.delta<0?update(Math.floor(f.cash/-current.delta)+' 個月'):[]
      case 'visitBalance':return update(money(estimate(p,{...f,arrangement:{...a,visits:true}},t,here,'apart').delta))
      case 'rentAway':return update(money(current.housing))
      case 'transferIncome':case 'transferPartner':case 'transferHousing':case 'transferSchool':case 'transferElders':{
        const row=refreshed.find(v=>v.key===fact.key)
        return row?update(row.value):[]
      }
      case 'transferMove':case 'moveBalance':case 'moveFirstBalance':case 'moveMonths':return moveAmount(fact,moving())
      default:return [fact]
    }
  })
  return {...entry,options,facts}
}
export function familyTick(g:Game,last:number,automaticCare=false,before?:Monthly){
  const {w}=g,t=w.t,f=home(g),a=plan(g)
  if(w.spouse!==undefined){
    const other=g.families[w.spouse]
    f.spouse!.reserve=other.cash
    if(other.children.length!==f.children.length)other.children=f.children.slice()
  }
  if(f.spouse){
    f.spouse.willing??=f.spouse.mobile
    f.spouse.mobile=willing(f,t)
  }
  const care=Math.max(0,g.care-a.lastCare)
  const {elder,company:available}=careCredit(g,t,care,a.lastCare,a.careAt,automaticCare)
  g.care-=care-elder
  a.lastCare=g.care
  if(f.home===town(g)){
    a.visits=false;a.review=-1;f.apart=0
    delete a.awayReview
  }else if(a.visits&&t%6===5&&!detained(me(g),t)&&care===0&&last===town(g)){
    promiseResult(g,false,'原定探親的時段被其他工作占用。')
  }
  if(a.repair!==-1){
    a.careAt=Math.min(companyNeed(a),a.careAt+available)
    if(t>=a.repair){
      const kept=a.careAt>=companyNeed(a)
      const task=a.task??'陪伴約定'
      if(a.schoolCompanion!==undefined){
        const pupil=a.pupils?.[a.schoolCompanion]
        if(kept&&pupil?.here)pupil.company++
        delete a.schoolCompanion
      }
      promiseResult(g,kept,kept?'依約完成'+task+'，家人願意重新商量去向。':'沒有履行半年的'+task+'。')
      if(!kept&&a.task==='分擔進修期間的家務'&&f.spouse)delete f.spouse.courseAt
      a.repair=-1
      delete a.task;delete a.companyHelp
    }
  }
  if(g.promise>=t&&!livingParent(g)){
    g.promise=-1
    delete a.careNeed
    note(g,'家事','長輩已故，原照護約定結束。')
  }
  if(t===g.promise){
    const kept=g.care>=(a.careNeed??carePolicy.elder)
    promiseResult(g,kept,kept?'依約完成長輩照護，家人總算能喘口氣。':'你答應過這半年多回家，最後仍然失約。')
    g.promise=-1
    delete a.careNeed
  }
  if(f.spouse?.courseAt===t&&w.spouse!==undefined){
    const q=w.people[w.spouse]
    if(q.seat!==null&&mayServe(q,t)){
      q.training=Math.min(36,q.training+6)
      f.changes.push([t,q.name+'完成在職進修，累計 '+q.training+' 個月培訓紀錄。'])
    }else f.changes.push([t,q.name+(q.seat===null?'已離開機關':'暫停履職')+'，原定培訓不再列入考察。'])
    delete f.spouse.courseAt
  }
  // 大事依期限逐一處理。通知與回任在同一半月時，不再追加相同的隨遷問題。
  if(t>=f.nextCare)careDecision(g)
  // 同一半月可能同時交接、調職和履約。完成本期照護分配後再附上家庭比較。
  if(before||last!==town(g)){
    const notice=g.agenda.find(d=>d.kind==='任免'||d.kind==='回任'||d.kind==='交流')
    if(notice){
      if(before)notice.beforeTransfer=previousBudget(before)
      transferOptions(g,last,notice.options,notice.facts,before)
    }
  }
  if(g.agenda.length||w.offer)return
  if(w.resignation)return
  if(!detained(me(g),t)&&!f.spouse&&f.nextMarriage!==-1&&t>=f.nextMarriage&&marriageAge(me(g),t))return propose(g)
  if(a.review!==-1&&t>=a.review&&f.spouse&&f.home!==town(g)){
    a.review=-1
    return negotiate(g)
  }
  if(a.relief<=t&&(f.unpaid||(f.deficitMonths??0)>=2||f.pressure>=3)){
    const m=estimate(me(g),f,t,town(g))
    if(f.unpaid||cashOutlook(f,m).urgent||f.pressure>=3&&f.cash+m.delta<0)return financialReview(g)
  }
  if(education(g))return
  if(w.spouse!==undefined&&careerProposal(g))return
  if(f.spouse&&a.repair===-1&&a.warning<=t&&(a.misses>=2||f.harmony<35)){
    a.warning=t+(a.misses>=3?96:48)
    if(a.misses>=3||f.harmony<25)separation(g,true)
    else enqueue(g,'家事','家人希望重新商量','長期壓力或多次失約讓家人心有疑慮。可以安排陪伴，或先各自負擔必要支出。',[
      {id:'house-repair',title:'半年內多留時間給家人',detail:careText},
      {id:'share-need',title:'先分開管帳',detail:'配偶只分攤日常採買，其他開支由本人負擔。'}
    ])
  }else if(f.spouse&&f.apart>=24){
    distanceReview(g)
  }
}

export function familyResolve(g:Game,id:string){
  const {w}=g,t=w.t,f=home(g),a=plan(g),place=town(g)
  let text=''
  if(id.startsWith('marry-officer-')||id==='marry'){
    // 以已送達的介紹信編號為準。閱讀介紹後與同僚接洽，不會把對象換人。
    const q=id==='marry'?undefined:w.people[Number(id.slice('marry-officer-'.length))]
    if(id!=='marry'&&(!q||'marry-officer-'+q.id!==id))throw Error('婚事對象已變動。')
    register(g,q)
    text='與'+f.spouse!.name+'成家。'+shareText+(a.visits?'暫按季探親，半年後再談。':'')
  }else switch(id){
    case 'house-cancel':
      if(f.home!==place&&g.agenda[0]?.options.some(o=>o.id==='resign-confirm')){
        negotiate(g)
        text='配偶保留公職，重新商量兩地生活。'
      }else text='維持現有家庭安排。'
      break
    case 'single':case 'stay-single':
      f.nextMarriage=id==='single'?t+72:-1;a.matchAfter=t+12
      text=id==='single'?'婚事暫緩，三年後再議。':'暫不安排婚事，日後可主動請親友介紹。';break
    case 'move':
      if(!willing(f,t)||affordable(f,2*rates(t)[2]))throw Error('目前無法隨遷，可先分居再議。')
      relocate(f,place,t)
      if(w.spouse!==undefined)syncPartner(g)
      f.harmony=limit(f.harmony+6)
      text='一家人搬到新任地，搬家費由共同帳支付 '+money(2*rates(t)[2])+'。'+(f.spouse!.stage==='退休'?retiredMove(f.spouse!):f.spouse!.stage==='顧家'?'配偶繼續照顧家庭。':'配偶可在當地重新找工作。');break
    case 'semester':case 'apart':
      a.visits=id==='apart';a.review=a.visits?-1:semesterEnd(t)
      text=a.visits?'保留兩地住處，按季探親，按月分攤交通與居住費。':'先分居到 '+ym(a.review)+'，學期結束再議。';break
    case 'care':case 'care-pair':case 'care-home':case 'care-kin':case 'care-local':case 'nurse':
      text=arrangeCare(g,id);break
    case 'share-fixed':case 'share-rate':case 'share-need':
      a.contract=id==='share-fixed'?'定額':id==='share-rate'?'比例':'分項'
      a.fixed=Math.round(rates(t)[0]*.6)
      text='家用改採'+a.contract+'方式分擔，下次月結生效。';break
    case 'house-repair':case 'school-care':case 'course-care':case 'distance-care':
      a.repair=t+carePolicy.periods;a.careAt=0;a.lastCare=g.care
      a.task=id==='school-care'?'陪伴孩子就學':id==='course-care'?'分擔進修期間的家務':id==='distance-care'?'兩地陪伴':'陪伴約定'
      if(id==='school-care')a.schoolCompanion=a.schoolTarget
      if(id==='course-care')f.spouse!.courseAt=a.repair
      text='約好 '+ym(a.repair)+' 前留出 '+carePolicy.companionship+' 個時段，完成'+a.task+'。';break
    case 'course-help':
      payFor(f,t,2*rates(t)[1],'進修期間家務協助',f.home,'配偶')
      f.spouse!.courseAt=t+carePolicy.periods
      text='共同帳支付 '+money(2*rates(t)[1])+' 請人幫忙，配偶預計 '+ym(f.spouse!.courseAt)+' 結業。';break
    case 'school-help-6':case 'school-help-14':case 'school-help-17':
      payFor(f,t,schoolCost(t,Number(id.split('-')[2])),'就學協助',f.home,'子女')
      if(a.schoolTarget!==undefined&&!f.unpaid){
        const child=a.pupils?.[a.schoolTarget]
        if(child?.here)child.practice+=12
      }
      f.harmony=limit(f.harmony+4)
      text='共同帳支付就學協助費 '+money(schoolCost(t,Number(id.split('-')[2])))+'。';break
    case 'school-leave':case 'course-later':case 'distance-wait':
      text=id==='school-leave'?'讓家人另想辦法安排就學。':id==='course-later'?'配偶錯過這次進修機會。':'繼續維持兩地原有安排。'
      f.harmony=limit(f.harmony-4);if(f.spouse)a.trust=limit(a.trust-6)
      break
    case 'distance-plan':negotiate(g);text='重新商量兩地生活與工作。';break
    case 'house-save':f.budget='節儉';text='家用預算改為節儉，優先清償欠款。';break
    case 'house-continue':text='暫時維持原有家用預算。';break
    case 'house-aid':{
      const amount=Math.min(a.own,3*rates(t)[0]);a.own-=amount
      post(f,t,amount,0);text='由本人帳撥入共同帳 '+money(amount)+'。';break
    }
    case 'divorce-keep':case 'divorce-away':divorce(g,id==='divorce-keep'?'本人':'對方');return true
    default:{
      const answer=careerChoice(g,id)
      if(answer===undefined)return false
      text=answer
    }
  }
  f.changes.push([t,text]);note(g,'家事',text,f.spouse?.officer)
  return true
}
