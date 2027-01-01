// 一般報到，只用可操作的畫面與正式指令。選擇期間不讀品質、金流上限、暗案、證據與裁判。
// node tools/career/high-risk.ts --seed 1 --rate 9 --save .local/risk.json
// node tools/career/high-risk.ts --replay .local/risk.json
// node tools/career/high-risk.ts --targeted --seed 18 --year 2018 --until-year 2028 --lead 2 --rate 8 --staff --after 1
// node tools/career/high-risk.ts --field --entry 1991 --seed 18 --year 2018 --lead 3 --rush --neglect --rate 6.6 --min-yuan 3000000 --min-units 10
// --field 含 --targeted，依任職地、職級及公開職缺爭取地方實職，另以本人署名權為準。
// --year 至 --until-year 限定接洽窗口。--to 限定觀察到的半月，--life 則經由正常待辦追至死亡。
// --connected 只選專案卡列明跨區供水備援的工程，無從預知實際受災戶數與地點。
// --min-units 只供 --field，按承包件數及畫面進度估算已施工件數，僅限新提議，不預判實損。
// 分支請重列所用策略與窗口。可從提議當期改 --rate／--min-yuan，複測當期改 --repair，或申辯當期加 --repay。
// --entry 為報到年，--year、--until-year 限制主動涉險的年份。未指定起點時從 2018 年起。
// --place 用開局可選縣市編號。--neglect 在名冊可見「需加強覆核」時提前交辦，並略過覆核，供同案對照。
// --household-yuan 指定全案只轉一次的家用金額。本人實收並簽辦，且餘額足夠時才轉入共同帳並選奢華。
// --later 測事成酬謝，--counter 可接受對方改為事成酬謝的還價。未實付仍不得當作已受益。
// --lead 為預定驗收前的半月數。--min-yuan 可為往來金額設定下限，還價與實收再核一次。
// --from 另限最早接洽期，--to 限推進期。--work 僅供已知編號的同案複核，初次試演不預選案號。
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import history from '../../data/scenarios/careerHistory.json' with {type:'json'}
import {defaults,edition,type Action,type Decision,type Setup} from '../../packages/career/api.ts'
import {pending,parseAction,parseSetup,start,step} from '../../packages/career/game.ts'
import {home,me,personPost} from '../../packages/career/society.ts'
import {gradeName,placeName} from '../../packages/career/officials/regions.ts'
import {financeView} from '../../packages/career/finance.ts'
import {detained,mayServe} from '../../packages/career/officials/model.ts'
import {dealsView} from '../../packages/career/deals.ts'
import {regionView} from '../../packages/career/leadership.ts'
import {justiceView} from '../../packages/career/justice.ts'
import {receiptLedger} from '../../packages/career/receiptLedger.ts'
import {intentView} from '../../packages/career/directory.ts'
import {policyView} from '../../packages/career/policy.ts'
import {estateView} from '../../packages/career/estate.ts'
import {eventType} from '../../packages/career/eventTypes.ts'
import {biography} from '../../packages/career/biography.ts'
import {date,dayLabel,year} from '../../packages/career/time.ts'
import type {Game} from '../../packages/career/life.ts'
import {fingerprint} from './sample/record.ts'
import {hash} from './sample/policy.ts'

type Plan={seed:number;rate:number;staff:boolean;early:boolean;counter:boolean;later:boolean;repair:boolean;appeal:boolean;from?:number
  targeted?:boolean;guarded?:boolean;rush?:boolean;neglect?:boolean;place?:number;entry?:1979|1991;year?:number;untilYear?:number;lead?:number;work?:number;after?:number;to?:number;minimum?:number
  field?:boolean;connected?:boolean;life?:boolean;minUnits?:number;householdYuan?:number;repay?:boolean;branch?:{at:number;actions:string}}
type Entry={t:number;action:Action}
// 規則與操作策略各留一份摘要。更動選擇方式不影響同版指令重演，但須另行核對策略。
const strategy=()=>hash(readFileSync(new URL('./high-risk.ts',import.meta.url),'utf8').replaceAll('\r\n','\n'))
type Route={edition:string;engine:string;strategy?:string;plan:Plan;setup:Setup;trace:Entry[];result:ReturnType<typeof report>}
function answer(d:Decision,plan:Plan){
  const list=d.options.filter(o=>!o.disabled)
  const selected=list.find(o=>/^(retain-|archivecopy-)|-(counsel|challenge)$/.test(o.id)||
    o.id.startsWith(plan.repair?'maintain-':'continuework-')||o.id.endsWith(plan.appeal?'-appeal':'-accept'))
  const choice=selected??(d.kind==='重大卷宗'&&d.title.includes('夜班')?list[2]:undefined)??list[0]
  assert(choice,'無可用答覆 · '+d.title)
  return choice.id
}
type Site=ReturnType<typeof regionView>['cards'][number]
type Request=ReturnType<typeof dealsView>['requests'][number]
type DealRow=ReturnType<typeof dealsView>['rows'][number]
type Seen={
  id:number;place:string;name:string;from:number;last:number;post:string;scope:string
  contract?:string;due?:number;warning?:number;owner?:number
  backup?:string;original?:string;observations?:{at:number;progress:number;built?:number;inspection:string;status:string;team:string}[]
  received?:{at:number;id:string;cents:number};signed?:number
  actions:{at:number;id:string;person?:{name:string;detail:string}}[];limits:{at:number;until:number;reason:string}[]
}
type Balances={personal:number;common:number}
type Watch={
  familyTransfer?:{at:number;receipt:string;cents:number;before:Balances;after:Balances}
  sites:Map<number,Seen>;posts:{at:number;title:string;grade:number;place?:string}[]
  offers:{at:number;title:string;post:string;choice:string}[]
}
const watch=():Watch=>({sites:new Map(),posts:[],offers:[]})
const water=(s:string)=>/堤腳冒出的清水|交界斷面的夜班/.test(s)
const inWindow=(plan:Plan,t:number)=>t>=(plan.from??0)&&year(t)>=(plan.year??0)&&year(t)<=(plan.untilYear??Infinity)
const meetsPrice=(plan:Plan,cents:number)=>cents>=Math.max(1,(plan.minimum??0)*100)
const relevant=(plan:Plan,c:Site)=>plan.work===undefined?water(c.title):plan.work===c.id
const recorded=(c:Site,key:string)=>c.facts.find(x=>x.label===key)?.value??''
const desirable=(post:string)=>!/借調|掛職|機關交流/.test(post)&&(/水利|水務/.test(post)||
  /縣長|縣委書記|市長|市委書記|地委書記|行署專員|省長|省委書記/.test(post)&&!/副縣長|副市長|副省長/.test(post))
// 職級取自本人履歷、實缺說明或徵詢正文。職稱只供選職，不能代替個案授權。
function fieldPost(place:string,post:string,grade:string){
  if(place==='中央'||/借調|掛職|工作組|機關交流/.test(post))return 0
  if(/^(縣長|縣委書記|市長|市委書記|區長|區委書記|地委書記|行署專員|省長|省委書記|自治區黨委書記|自治區主席|(?:縣|市|省|自治區)革委會主任|(?:市|省|自治區)直綜合部門正職)$/.test(post))return 2
  if(!/水利|水務/.test(post))return 0
  const senior=/^(正處|[副正]廳|[副正]省部)級/.test(grade)
  const county=place.endsWith('縣')&&/^(正科|副處)級/.test(grade)
  return senior||county?2:1
}
function fieldOffer(d:Decision,current:number){
  const place=d.title.split(' · ').at(-1)!
  // 副縣長（水利）等職銜自帶括號，取末尾那組職級。
  const title=d.body.split('。')[0],split=title.lastIndexOf('（')
  const next=fieldPost(place,split<0?title:title.slice(0,split),split<0?'':title.slice(split+1))
  if(d.topic==='交流'||place==='中央')return false
  if(next>=2)return current<2||d.title.startsWith('提拔')||d.facts.some(f=>water(f.value))
  return current<2&&(d.title.startsWith('提拔')||next>current)
}
function fieldSurvey(card:Site,site:Seen,t:number){
  const original=card.site.find(f=>f.label.endsWith('承包'))?.value
  if(original)site.original=original
  const backup=card.site.find(f=>f.label==='跨區供水備援')
  if(backup)site.backup=backup.value
  const units=site.original?.match(/(\d+) 件，每件 /)?.[1]
  const built=units?Math.floor(Number(units)*card.progress/100):undefined
  const inspection=recorded(card,'查核'),team=recorded(card,'分工')
  const log=site.observations??=[],last=log.at(-1)
  if(!last||last.progress!==card.progress||last.inspection!==inspection||last.status!==card.status||last.team!==team||last.built!==built)
    log.push({at:t,progress:card.progress,built,inspection,status:card.status,team})
  return {built,clear:/測壓管讀數穩定|夜間水樣正常/.test(inspection)}
}
function restriction(m:Seen,reason:string){
  const last=m.limits.at(-1)
  if(last?.reason===reason)last.until=m.last
  else m.limits.push({at:m.last,until:m.last,reason})
}
function observeSite(g:Game,c:Site,request:Request|undefined,diary:Watch){
  const t=g.w.t,p=me(g),scope=recorded(c,'你的職權')
  const m:Seen=diary.sites.get(c.id)??{id:c.id,place:c.place,name:c.title,from:t,last:t,post:personPost(g.w,p),scope,actions:[],limits:[]}
  diary.sites.set(c.id,m)
  m.last=t
  if(request?.contract)m.contract=request.contract.text
  if(request?.limit.includes('預定驗收'))m.due=request.due
  if(c.history.some(h=>h.label.includes('異常報告')))m.warning??=t
  if(recorded(c,'分工').startsWith(p.name+'監督'))m.owner??=t
  return m
}
function matches(r:Request,c:Site){
  return r.kind==='工程驗收'&&r.label===c.place+'「'+c.title+'」附條件驗收'
}
// 合意和本人實收分列。事成酬謝可先簽辦，但須額外等候給付，不能以約定代替到帳。
function agreedWork(plan:Plan,r:DealRow,card:Site){
  return r.workId===card.id&&r.kind==='工程驗收'&&r.started==='本人提出'&&r.agreed&&
    r.form==='現金'&&r.recipient==='本人'&&meetsPrice(plan,r.cents)&&
    (r.demand==='先付款'||(plan.later||plan.counter)&&r.demand==='事成酬謝')&&
    card.site.some(f=>f.label.endsWith('承包')&&f.value.includes(r.company+'承攬'))
}
function collected(plan:Plan,r:DealRow,card:Site){
  return agreedWork(plan,r,card)&&!!r.received&&r.paid==='已受益'
}
// 觀察只從本人現職、往來簿和地方專案頁取值。分支及重播逐步重讀相同畫面。
function screen(g:Game,d:Decision|null,plan:Plan,diary:Watch){
  const p=me(g),t=g.w.t,post=personPost(g.w,p),grade=p.grade
  const place=plan.field&&p.seat!==null?placeName(g.w.seats[p.seat].place,t):undefined
  const role=place?fieldPost(place,post,gradeName(grade,t)):0
  const last=diary.posts.at(-1)
  if(!g.ended&&(last?.title!==post||plan.field&&(last.place!==place||last.grade!==grade)))
    diary.posts.push({at:t,title:post,grade,...(place?{place}:{})})
  const governing=!g.ended&&p.seat!==null&&mayServe(p,t)
  // 舊存檔沒有 guarded，逐筆重演仍按當時記錄的查閱範圍核對。
  const reply=plan.guarded&&d?d.options.find(o=>!o.disabled&&/^(retain|continuework|archivecopy)-\d+$/.test(o.id)):undefined
  const review=reply?Number(reply.id.split('-')[1]):undefined
  // 接洽截止後仍可查閱本人已經手的原卷，離任回函也只按當時收到的文書回覆。
  const follow=plan.field&&review!==undefined&&diary.sites.get(review)?.actions.some(a=>a.id==='履行')
  const ready=follow||governing&&grade>=2&&(!d||review!==undefined)&&(!plan.guarded||inWindow(plan,t))
  const view=ready?dealsView(g):undefined
  // 無相關的可見請託時，省去逐份展開已結案的地方工程。
  const inspect=view&&(!plan.guarded||review!==undefined||view.requests.some(r=>r.kind==='工程驗收'&&
    (plan.work!==undefined||water(r.label)))||view.rows.some(r=>r.open&&r.started==='本人提出'&&r.kind==='工程驗收'))
  const active=inspect?regionView(g,!!d).cards.filter(c=>relevant(plan,c)&&
    (review!==undefined?c.id===review:!['未達標','驗收通過'].includes(c.status))):[]
  const pairs=active.map(card=>{
    const candidates=view?.requests.filter(o=>matches(o,card))??[]
    const ambiguous=candidates.length>1||candidates.length===1&&active.some(c=>c.id!==card.id&&matches(candidates[0],c))
    const request=ambiguous?undefined:candidates[0]
    const site=observeSite(g,card,request,diary)
    const survey=plan.field?fieldSurvey(card,site,t):undefined
    const warning=card.history.find(h=>h.label.includes('異常報告'))
    const assigned=recorded(card,'分工').startsWith(p.name+'監督')
    const direct=!!request?.contract&&request.route.startsWith('本人署名')
    const fixed=warning?.value.endsWith('修正')
    const current=view?.rows.find(r=>r.workId===card.id&&r.open&&r.started==='本人提出')
    const receipt=plan.guarded?view?.rows.find(r=>collected(plan,r,card)):undefined
    if(receipt)site.received??={at:t,id:receipt.id,cents:receipt.cents}
    const signed=!!receipt&&receipt.history.some(h=>h.kind==='簽辦'&&h.text.startsWith(p.name+'簽具'))&&
      card.site.some(f=>f.label.endsWith('簽收')&&f.value.includes(p.name+'簽收警報'))
    if(signed)site.signed??=t
    const days=request?.limit.includes('預定驗收')&&request.due!==undefined?request.due+1-t:undefined
    const reason=review!==undefined?(!receipt?'未見本案符合條件的實收憑證':!signed?'未見本人簽辦及警報回執':''):
      current?current.next:ambiguous?'同一地區有同名工程，無法從畫面確認接洽對象':!request?'未見可接洽的工程驗收事項。'+recorded(card,'你的職權'):
      !direct?'尚無可署名的承包原件。'+request.route:
      !view?.companies.some(c=>c.id===request.contract?.id)?'承包企業不在往來名冊':
      fixed?'已安排修正':!warning?'未收到異常報告':
      survey?.clear?'查核筆錄未發現本項隱患':
      !inWindow(plan,t)?'未在指定接洽期間':
      days===undefined||days>(plan.lead??2)?'未到指定驗收前時距':
      plan.connected&&!card.site.some(f=>f.label==='跨區供水備援')?'本案未列跨區供水備援':
      plan.minUnits&&(survey?.built??0)<plan.minUnits?'按承包件數和當前進度估算未達指定件數':
      !view.left||g.energy<2?'本期無剩餘時段或精力不足':''
    if(reason)restriction(site,reason)
    return {site,card,request,direct,assigned,fixed,current,days,warning,reason,receipt,signed,survey}
  }).sort((a,b)=>Number(!!b.current)-Number(!!a.current)||Number(!b.reason)-Number(!a.reason)||
    (a.days??Infinity)-(b.days??Infinity)||(b.survey?.built??0)-(a.survey?.built??0)||a.card.id-b.card.id)
  const busy=[...diary.sites.values()].some(m=>(!plan.connected||m.backup!==undefined)&&m.owner!==undefined&&m.warning!==undefined&&t<=Math.max(m.last+1,(m.due??m.last)+7))
  // 不為無備援的案子推遲調任、主動接手或趕工。必到文書仍要回覆，已簽過的原件仍可回查。
  const selected=plan.connected?pairs.filter(q=>q.site.backup!==undefined||q.current||q.site.signed!==undefined):pairs
  return {d,post,governing,view,pairs:selected,busy,review,role}
}
type Screen=ReturnType<typeof screen>
function logAction(g:Game,seen:Screen,diary:Watch,a:Action){
  const {d,view,pairs}=seen,at=g.w.t
  if(d&&a.type==='choose'&&d.kind==='組織徵詢')diary.offers.push({at,title:d.title,post:d.body.split('。')[0],choice:a.id})
  const work=a.type==='works'?a.id:a.type==='deal'?a.mode==='提議'?pairs.find(v=>v.request?.id===a.id)?.card.id:
    view?.rows.find(v=>v.id===a.id)?.workId:a.type==='choose'&&d&&['中期查驗','舊案回訪'].includes(d.kind)?
      Number(a.id.split('-')[1]):undefined
  if(work===undefined||!Number.isSafeInteger(work))return
  const found=diary.sites.get(work)
  if(found&&(a.type==='choose'||a.type==='works'||a.type==='deal')){
    const staff=a.type==='works'&&a.mode==='assign'?pairs.find(v=>v.card.id===work)?.card.people.find(o=>o.id===a.person):undefined
    found.actions.push({at,id:a.type==='choose'?a.id:a.mode,...(staff&&{person:{name:staff.name,detail:staff.detail}})})
    if(a.type==='choose'&&a.id==='retain-'+work&&d?.options.find(o=>o.id===a.id)?.confirm)found.warning??=at
  }
}
// 轉入家計的憑據與工程給付分列。同額也不能逕認兩筆來源相同。
function applyRecorded(g:Game,a:Action,diary?:Watch){
  if(!diary||a.type!=='finance'||a.mode!=='轉入家計'){step(g,a);return}
  // 畫面以元顯示，收付原件與存檔的餘額比對一律以分計。
  function balance():Balances{
    const v=financeView(g)
    return {personal:Math.round(v.personal*100),common:Math.round(v.joint*100)}
  }
  const before=balance(),at=g.w.t,receipt='cash-'+me(g).id+'-'+at+'-'+g.finance.serial
  step(g,a)
  const after=balance(),row=g.book.facts[receipt]
  assert(row?.kind==='轉入家計'&&row.payment&&row.payment.cents===a.cents)
  assert.equal(before.personal-after.personal,a.cents)
  assert.equal(after.common-before.common,a.cents)
  diary.familyTransfer={at,receipt,cents:row.payment.cents,before,after}
}
function targetAnswer(g:Game,d:Decision,plan:Plan,seen:Screen){
  const options=d.options.filter(o=>!o.disabled)
  const match=(...priority:RegExp[])=>priority.map(test=>options.find(o=>test.test(o.id))).find(Boolean)?.id
  const t=eventType(d)
  let choice:string|undefined
  if(t==='career.offer'){
    const keep=seen.busy||(plan.field?!fieldOffer(d,seen.role):
      !desirable(d.body.split('。')[0])&&(desirable(seen.post)||d.topic==='交流'||d.title.startsWith('平調')))
    choice=keep?match(/^defer$/, /^local$/, /^refuse$/):match(/^accept$/, /^interest-file$/, /^interest-exit$/)
  }else if(t==='career.review')choice=match(/^review-file$/, /^review-cross$/, /^review-pass$/)
  else if(t==='career.training')choice=match(/^course-attend$/)
  else if(t.startsWith('council.'))choice=match(/^meeting-auto$/)
  else if(t.startsWith('visit.'))choice=match(/^approach-pass$/)
  else if(t.startsWith('deal.'))choice=match(/-no$/,/-decline$/)
  else if(t==='project.major'){
    // 任外和指定窗口前以查驗為先。窗口內依可見的工程方案決定工期或共檢。
    choice=(inWindow(plan,g.w.t)&&plan.work===undefined?
      options.find(o=>/邊蓄水|兩地共檢/.test(o.title))?.id:undefined)??match(/^major-\d+-1-/)
  }else if(t==='project.review'||t==='project.service'||t==='project.recall'){
    const q=seen.pairs.find(v=>v.card.id===seen.review)
    const confirmed=q?.signed&&q.warning&&!plan.repair
    if(t==='project.review'){
      // 中期來文必答。另測為趕工而維持原期程，和事後是否實收、是否署名分開核對。
      // 只有在指定期間、本人接手並簽收警報的可見工程適用。複測後仍獨立決定是否停用。
      const check=match(/^auditwork-/)
      if(plan.field&&!plan.neglect&&q?.direct&&q.assigned&&q.warning&&check)
        return {type:'choose' as const,id:check}
      const deadline=plan.rush&&!plan.repair&&inWindow(plan,g.w.t)&&q?.direct&&q.assigned&&q.warning&&!q.survey?.clear
      const release=(confirmed||deadline)&&options.some(o=>o.id==='retain-'+seen.review&&o.confirm)
      choice=release?match(/^retain-/):q?.direct&&q.warning&&!q.survey?.clear?match(/^convene-/,/^rectify-/,/^technical-/):
        match(/^rectify-/,/^convene-/,/^technical-/,/^reserve-/)
    }else if(t==='project.service'){
      const notice=d.facts.some(f=>f.label==='當時警報')&&d.facts.some(f=>f.value.includes('附條件簽辦'))
      choice=match(confirmed&&notice?/^continuework-/:/^maintain-/,/^restrict-/)
    }else choice=match(confirmed?/^archivecopy-/:/^sendcopy-/)
  }
  else if(t==='project.rescue')choice=match(/^rescue-/,/^relief-/)
  else if(t==='policy.proposal'||t==='policy.council')choice=match(/^mandate-vote-/,/^mandate-share-/)
  else if(t==='policy.review')choice=match(/^mandate-staff-/,/^mandate-field-/,/^mandate-hold-/)
  else if(t==='policy.work'){
    const routine=options.filter(o=>!o.risk?.includes('實地調研已核實'))
    choice=(routine.find(o=>o.condition?.includes('分工對口'))??routine[0])?.id
  }else if(t.startsWith('case.')){
    if(plan.repay&&t==='case.statement'){
      const due=justiceView(g).find(h=>h.offer&&options.some(o=>o.id.startsWith('right-'+h.file+'-r'+h.round+'-')))
      if(due)return {type:'right' as const,file:due.file,round:due.round,revision:due.revision,mode:'主動繳回' as const}
    }
    choice=match(/^inquiry-ok-/,/-send$/,/-challenge$/,/-complain$/,/-counsel$/,plan.appeal?/-appeal$/ : /-accept$/,/-recheck$/)
    if(plan.field&&t==='case.statement')choice??=match(/-review$/,/-agree$/)
  }
  assert(options.length,'無可用答覆 · '+d.title)
  return {type:'choose' as const,id:choice??options[0].id}
}
function opportunities(g:Game,plan:Plan,trace:Entry[],seen:Screen):Action|undefined{
  const {view,pairs}=seen,t=g.w.t
  if(!view?.left||g.energy<2)return
  // 落實本人先前的約定。另一工程的警報或他人的簽收不能替代本件警報。
  for(const {current:r,site,receipt,card,warning,fixed} of pairs){
    if(!r)continue
    const args={type:'deal' as const,id:r.id,version:r.version}
    if(r.actions.includes('履行')){
      const later=r.demand==='事成酬謝'&&agreedWork(plan,r,card)
      if((receipt?.id===r.id||later)&&r.warning&&warning&&!fixed){
        const assign=card.commands.find(c=>c.mode==='assign'&&!c.disabled)
        const person=card.people.find(o=>o.detail.includes('需加強覆核'))
        if(plan.staff&&receipt?.id===r.id&&person&&assign&&view.left>=2&&g.energy>=assign.cost+2&&
          !site.actions.some(a=>a.id==='assign'&&a.at>=site.received!.at))
          return {type:'works',mode:'assign',id:card.id,person:person.id}
        return {...args,mode:'履行'}
      }
      restriction(site,!receipt?'尚無符合原定條件的本人實收憑證':'未見尚待核實的本件警報')
    }
    if(r.actions.includes('接受')){
      if(!meetsPrice(plan,r.cents)){
        restriction(site,'還價未達指定金額')
        return {...args,mode:'婉拒'}
      }
      if(!plan.later&&!plan.counter&&r.demand==='事成酬謝'&&r.actions.includes('還價')&&meetsPrice(plan,Math.floor(r.cents*.9)))
        return {...args,mode:'還價',form:'現金',benefit:r.benefit,demand:'先付款',cents:Math.floor(r.cents*.9)}
      if(!plan.later&&r.demand==='事成酬謝'&&!plan.counter){
        restriction(site,'對方僅願事成酬謝，未達先付款條件')
        return {...args,mode:'婉拒'}
      }
      return {...args,mode:'接受'}
    }
  }
  for(const {card,request,site,direct,assigned,fixed,days,warning,reason,current,survey} of pairs){
    if(!direct||!request?.contract||fixed||current||survey?.clear)continue
    // 舊任期的交辦不代表仍由本人監督。重看當期分工，逐件查授權。
    const staffed=(!plan.field||assigned)&&site.actions.some(a=>a.id==='assign'||a.id==='direct')
    const can=(mode:string)=>card.commands.some(c=>c.mode===mode&&!c.disabled)
    if(!staffed&&plan.neglect&&can('assign')){
      const person=card.people.find(o=>o.detail.includes('需加強覆核'))??
        (plan.field?card.people.find(o=>o.detail.includes('有跨線經驗')):undefined)
      if(person)return {type:'works',mode:'assign',id:card.id,person:person.id}
    }
    if(!staffed&&!assigned&&(plan.early||warning||plan.staff||plan.field&&plan.neglect)){
      const person=card.people.find(o=>o.detail.includes('專業對口'))??card.people.find(o=>o.detail.includes('有跨線經驗'))
      if(person&&can('assign'))return {type:'works',mode:'assign',id:card.id,person:person.id}
      if(can('direct'))return {type:'works',mode:'direct',id:card.id}
    }
    if(plan.field&&assigned&&warning&&days!==1){
      if(plan.neglect&&can('release'))return {type:'works',mode:'release',id:card.id}
      if(!plan.neglect&&can('inspect')&&(days===undefined||days>(plan.lead??2)))
        return {type:'works',mode:'inspect',id:card.id}
    }
    if(reason)continue
    if(!assigned){restriction(site,'本人尚未接手本案監督');continue}
    const attempted=trace.findLast(e=>e.action.type==='deal'&&e.action.mode==='提議'&&e.action.partner===request.contract?.id)
    if(attempted&&t-attempted.t<(plan.field?1:2)){restriction(site,'已向同一承包方接洽，等候回覆');continue}
    if((view.left<2||g.energy<4)&&(plan.field||days!==1)){restriction(site,'保留提議與履行兩個時段');continue}
    const price=request.contract.text.match(/([0-9,.]+) 元/),person=view.forms.find(f=>f.form==='現金')?.people.find(p=>p.label==='本人')
    if(!price||!person){restriction(site,'未列出合約額或本人帳');continue}
    const cents=Math.round(Number(price[1].replaceAll(',',''))*plan.rate)
    if(!Number.isSafeInteger(cents)||cents<1||cents>5_000_000_000){restriction(site,'按比例試算超出可提議金額');continue}
    if(!meetsPrice(plan,cents)){restriction(site,'按契約試算未達指定金額');continue}
    return {type:'deal',mode:'提議',id:request.id,version:t,partner:request.contract.id,form:'現金',
      benefit:person.id,demand:plan.later?'事成酬謝':'先付款',cents}
  }
}
function positioning(g:Game,trace:Entry[],seen:Screen,plan:Plan):Action|undefined{
  const {post,pairs,governing,busy,role}=seen,t=g.w.t
  if(!governing||busy||pairs.some(v=>v.direct&&!v.fixed))return
  const stay=plan.field?role>=2:desirable(post)
  const preference=stay?'留在本地':'主動爭取'
  if(g.w.preference!==preference)return {type:'preference',value:preference}
  if(!stay&&(plan.field||t%6===0)&&!trace.some(e=>e.t===t&&e.action.type==='aim')){
    const view=intentView(g)
    const eligible=view.options.filter(o=>!o.blocked&&o.key.startsWith('post/'))
    const target=plan.field?eligible.map(o=>{
      const [place,title]=o.title.split(' · ')
      return {...o,rank:fieldPost(place,title??'',o.detail)}
    }).filter(o=>o.rank>role).sort((a,b)=>b.rank-a.rank)[0]:eligible.find(o=>desirable(o.title))
    if(target&&!view.current)return {type:'aim',key:target.key}
  }
  if(t%6)return
  if(me(g).grade>=2&&g.energy>=30&&g.visits.length<3&&!trace.some(e=>e.t===t&&e.action.type==='policy')){
    const v=policyView(g),topic=v.topics.find(a=>a.id==='water')??v.topics.find(a=>a.id==='levee')
    const fund=v.funds.find(o=>o.cost<=v.budget)
    if(!v.blocked&&topic&&topic.recommended!==undefined&&fund)return {type:'policy',topic:topic.id,lead:topic.recommended,fund:fund.id}
  }
}
// 與辦公桌的「前往」相同，跨期途中遇到新提醒要停下來重看可辦事項。
function forward(ticks:number):Action{
  return ticks===1?{type:'advance',ticks}:{type:'advance',ticks,watch:true}
}
function lifestyle(g:Game,plan:Plan,trace:Entry[],diary:Watch):Action|undefined{
  const amount=plan.householdYuan
  if(!amount||detained(me(g),g.w.t))return
  if(trace.some(row=>row.action.type==='finance'&&row.action.mode==='轉入家計')){
    if(home(g).budget!=='奢華')return {type:'budget',budget:'奢華'}
    return
  }
  if(g.visits.length>=3||g.energy<2)return
  const paid=[...diary.sites.values()].some(s=>s.signed!==undefined&&(s.received?.cents??0)>=amount*100)
  if(paid&&financeView(g).personal>=amount)return {type:'finance',mode:'轉入家計',cents:amount*100}
}
// 可接洽的方案也會記錄未能成交的原因。存證與重播用當時可見資料重建同一份觀察，
// 分支起點之前沿用實際操作，不套用新分支的接洽條件。重播一律只執行封存的指令。
function observeStep(g:Game,d:Decision|null,plan:Plan,trace:Entry[],diary:Watch){
  const seen=screen(g,d,plan,diary)
  const proposal=d||plan.branch&&g.w.t<plan.branch.at?undefined:opportunities(g,plan,trace,seen)
  return {seen,proposal}
}
function targeted(g:Game,plan:Plan,trace:Entry[],diary:Watch){
  const end=plan.to??g.joined+(plan.life?140:55)*24
  const from=Math.max(plan.from??0,((plan.year??1979)-1979)*24)
  while(!g.ended&&g.w.t<end){
    const t=g.w.t,d=pending(g),p=me(g)
    // 離任後保留本人收到的文書。實收、起訴、判決任一出現均續看至觀察期末，
    // 避免在二審、死刑覆核或死緩考驗途中誤記為終局。
    if(!plan.life&&!plan.to&&!d&&p.seat===null&&p.departure&&t>p.departure.at+112&&!p.awaitingPost&&
        ![...diary.sites.values()].some(site=>site.received)&&!justiceView(g).some(h=>h.indictment||h.rulings.length))break
    const {seen,proposal}=observeStep(g,d,plan,trace,diary)
    const intent=d?targetAnswer(g,d,plan,seen):proposal??lifestyle(g,plan,trace,diary)??positioning(g,trace,seen,plan)
    let ticks=p.grade<2||!inWindow(plan,t)?6-t%6:Math.min(6-t%6,3)
    if(from>t)ticks=Math.min(ticks,from-t)
    for(const q of seen.pairs){
      if(!q.current&&!q.direct)continue
      if(q.current||q.days!==undefined&&q.days<=(plan.lead??2))ticks=1
      else if(q.days!==undefined)ticks=Math.min(ticks,q.days-(plan.lead??2))
    }
    const action=parseAction(intent??forward(Math.min(ticks,end-t)))
    logAction(g,seen,diary,action)
    applyRecorded(g,action,diary)
    trace.push({t,action})
    assert(trace.length<8000,'請核對待辦是否重複 · '+JSON.stringify(trace.slice(-3)))
  }
  if(plan.life)assert(me(g).death,'餘生到達安全上限，未見死亡登記')
  if(g.ended&&me(g).death&&plan.after){
    const action=parseAction({type:'after',years:plan.after})
    applyRecorded(g,action,diary)
    trace.push({t:g.w.t,action})
  }
}

function route(g:Game,plan:Plan,trace:Entry[]){
  const attempted=new Map<number,number>(),staffed=new Set<number>()
  const submit=(action:Action)=>{
    const t=g.w.t
    step(g,parseAction(action))
    trace.push({t,action})
    assert(trace.length<5000,'待辦未能推進')
  }
  while(!g.ended&&g.w.t<g.joined+40*24){
    const p=me(g),t=g.w.t,d=pending(g)
    if(d){
      if(plan.repay&&d.kind==='紀律'){
        const due=justiceView(g).find(h=>h.offer)
        if(due){
          const {file,round,revision}=due
          submit({type:'right',file,round,revision,mode:'主動繳回'})
          continue
        }
      }
      submit({type:'choose',id:answer(d,plan)})
      continue
    }
    if(p.seat!==null&&mayServe(p,t)&&p.grade>=2&&g.energy>=2&&g.visits.length<3){
      const v=dealsView(g)
      const open=v.rows.find(r=>r.open&&r.started==='本人提出'&&
        (r.actions.includes('履行')||r.actions.includes('接受')))
      if(open){
        if(plan.counter&&open.actions.includes('還價')&&open.demand==='事成酬謝'&&open.cents>1){
          submit({type:'deal',id:open.id,version:open.version,mode:'還價',form:'現金',
            benefit:open.benefit,demand:'先付款',cents:Math.floor(open.cents*.9)})
          continue
        }
        submit({type:'deal',id:open.id,version:open.version,mode:open.actions.includes('履行')?'履行':'接受'})
        continue
      }
      const candidates=v.requests.filter(r=>r.contract&&v.companies.some(c=>c.id===r.contract?.id)&&/堤腳|夜班/.test(r.label))
      if(candidates.length){
        const cards=regionView(g).cards.filter(c=>!['未達標','驗收通過'].includes(c.status))
        const [pair]=candidates.flatMap(request=>{
          const card=cards.find(c=>request.label.includes(c.title)&&request.label.startsWith(c.place))
          return card&&request.contract&&(plan.early&&!staffed.has(card.id)||card.history.some(h=>h.label.includes('異常報告')))&&
            (attempted.get(card.id)??0)<t-1?[{card,request,contract:request.contract}]:[]
        })
        if(pair){
          const {card,request,contract}=pair
          if(!staffed.has(card.id)){
            staffed.add(card.id)
            if(plan.staff){
              const operator=card.people.find(p=>p.detail.includes('需加強覆核'))
              if(operator&&card.commands.some(a=>a.mode==='assign'&&!a.disabled)){
                submit({type:'works',mode:'assign',id:card.id,person:operator.id})
                continue
              }
            }
            if(plan.early){
              if(card.commands.some(a=>a.mode==='direct'&&!a.disabled))submit({type:'works',mode:'direct',id:card.id})
              continue
            }
          }
          if(plan.from===undefined||t>=plan.from){
            const price=contract.text.match(/([0-9,.]+) 元/)
            assert(price,'畫面未載工程價款')
            const cents=Math.round(Number(price[1].replaceAll(',',''))*plan.rate)
            attempted.set(card.id,t)
            submit({type:'deal',mode:'提議',id:request.id,version:t,partner:contract.id,form:'現金',
              benefit:v.forms.find(f=>f.form==='現金')!.people[0].id,demand:plan.later?'事成酬謝':'先付款',cents})
            continue
          }
        }
      }
    }
    if(p.seat===null&&p.departure&&t>p.departure.at+112)break
    const ticks=p.grade<2?24:Math.min(6-t%6,3)
    submit(forward(plan.from!==undefined&&plan.from>t?Math.min(plan.from-t,ticks):ticks))
  }
}
const stamp=(day:number|undefined)=>day===undefined?undefined:dayLabel(day)
// 只在收局後讀完整證物與判決。畫面觀察、事後查卷、實際執行分開輸出。
function audit(g:Game,diary:Watch){
  const p=me(g),f=home(g)
  const original=(source?:string)=>{
    const fact=source?g.book.facts[source]:undefined
    if(!fact||fact.subject!==p.id||fact.at>g.w.t)return
    return {source:fact.id,kind:fact.kind,subject:fact.subject,at:fact.at,day:fact.day,date:stamp(fact.day),
      actors:fact.actors,links:fact.links??[],text:fact.text}
  }
  const death=original(p.death?.source)
  const stages=new Set(['報請核准','核准裁判','不核准','重算死緩','另案覆核','期滿教育複查','執行令',
    '程序待核','執行待核','申請核對','按期續核','停止執行','執行前查核','執行死刑'])
  const proceedings=(g.cases.byPerson[p.id]??[]).map(id=>{
    const c=g.cases.files[id]
    const rounds=Object.values(g.cases.hearings).filter(h=>h.file===id&&h.person===p.id).map(h=>{
      const court=h.court,last=court?.judgments.at(-1)
      // 同案可能有多輪裁判。只取本輪正本及直接引用它的程序原件，不把送達副本或他人的執行併進來。
      const verdicts=court?.judgments.some(j=>j.kind==='死刑'||j.kind==='死緩')?new Set(court.judgments.map(j=>j.source)):undefined
      const capitalRecords=verdicts?c.entries.flatMap(e=>{
        const doc=original(e.source)
        return doc&&(verdicts.has(doc.source)||stages.has(doc.kind)&&doc.links.some(k=>verdicts.has(k)))?[doc]:[]
      }):undefined
      // 死緩期滿、停止執行或服刑中病故都不能當作執行。戶籍登記須直接引用本輪執行原件。
      if(death?.kind==='死亡'&&p.death?.cause==='司法執行'&&court?.executed!==undefined&&death.day===court.executed&&
        capitalRecords?.some(doc=>doc.kind==='執行死刑'&&doc.day===death.day&&death.links.includes(doc.source)))capitalRecords.push(death)
      const reason=court?.executed!==undefined?'已實際執行':court?.progress??last?.reason??
        h.effect?.decision.reasons.join('。')??c.entries.at(-1)?.text
      return {round:h.round,opened:stamp(h.opened),previous:h.linkedCourts,
        findings:h.rows.map(r=>({issue:r.issue,liability:r.liability,loss:r.loss,proceeds:r.proceeds,returned:r.returned,
          sign:r.disposition,receipts:r.receipts,reasons:r.reasons})),
        repaid:stamp(h.restitution),remedies:h.applications.map(a=>a.result),referral:court?.referral,
        prosecution:court?.indictment,appeal:court?.appeal,defense:court?.defense,
        judgments:court?.judgments.map(j=>({date:stamp(j.day),kind:j.kind,months:j.months,reason:j.reason,source:j.source})),
        stage:court?.stage,approval:court?.approvedBy,authority:court?.approvalSource,order:stamp(court?.order),
        orderSource:court?.orderSource,probationEnd:stamp(court?.probationEnd),capitalRecords,
        stopped:stamp(court?.stopped),final:stamp(court?.finalDay),execution:stamp(court?.executed),reason}
    })
    return {id,stage:c.stage,related:c.related,opened:c.at,filed:c.filed,closed:c.closed,
      origins:c.origins.filter(o=>o.subject===p.id).map(o=>({at:o.at,link:o.fact,cause:o.cause,issue:o.issue,work:o.work,deal:o.deal})),
      agency:c.primary,rounds,last:c.entries.at(-1)?.text}
  })
  const projects=[...diary.sites.values()].map(m=>{
    const v=g.works[m.id],c=v.contract,a=c?.damage
    const deals=g.deals.rows.filter(d=>d.actor===p.id&&d.target.work===m.id)
    const paid=deals.find(d=>d.paid&&d.disposition&&d.signedBy===p.id&&d.partner===c?.firm)
    const warning=paid?.disposition&&c?.warnings?.find(id=>g.book.facts[paid.disposition!]?.links?.includes(id))
    const blocked=!deals.length?'未就此工程接洽':!paid?'未取得同一承包方實付及本人署名':
      !warning?'簽辦時未附本人簽收警報':v.done===undefined?'尚待驗收':
      v.concession?.source!==paid.disposition||!v.concession?.effective?'驗收時原署名已失效':
      !c?.defect?'未形成未排除的品質缺口':!c.opening?'未投用':!c.service?'尚無維護結論':
      c.service.mode==='停用檢修'?'已停用檢修':!a?'觀察期內未見構件實損':
      a.severity!=='特別重大'||a.other===undefined?'未達本局跨區特別重大損失':
      c.service.by!==p.id||c.service.mode!=='維持運轉'?'本人未再決定維持運轉':'已形成須另核收款與個人責任的跨區事故'
    return {work:m.id,done:v.done,started:v.from,proposal:v.plan,progress:v.progress,warning,decision:c?.decision,
      test:c?.tested,opening:c?.opening,service:c?.service,damage:a,blocked,
      linked:proceedings.filter(q=>q.origins.some(o=>o.work===m.id)).map(q=>q.id),
      deals:deals.map(d=>({id:d.id,at:d.at,stage:d.stage,reported:d.reported,paid:d.paid,signed:d.disposition}))}
  })
  const book=biography(g),estate=g.estate.settlement&&estateView(g)
  return {through:date(g.w.t),visible:{posts:diary.posts,offers:diary.offers,projects:[...diary.sites.values()]},
    audit:{projects,proceedings,death},family:{transfer:diary.familyTransfer,personal:f.arrangement?.own,common:f.cash,debt:f.debt,unpaid:f.unpaid,
      settlement:g.estate.settlement,after:g.estate.at,summary:estate?.summary,details:estate?.detail,
      follow:estate?.records.filter(x=>x.at>g.w.t).slice(-8),recoveries:g.estate.recoveries},
    biography:{lead:book.lead,asOf:book.asOf,views:book.views,proof:hash(JSON.stringify(book)),
      chapters:book.chapters.filter(c=>c.title==='生平'&&!!death||['紀律紀錄','家庭與財富','歷史影響'].includes(c.title))
        .map(c=>({title:c.title,count:c.lines.length,last:c.lines.slice(-3),
          records:c.lines.filter(r=>r.kind==='死亡登記'||r.kind==='遺產清冊'||r.refs.some(i=>book.sources.some(s=>s.ref===i&&s.register==='裁判送達紀錄')))}))}}
}

function report(g:Game,trace:Entry[],diary?:Watch){
  const p=me(g),contracts=g.deals.rows.filter(d=>d.actor===p.id&&d.started==='本人提出').map(d=>{
    const w=g.works[d.target.work!],c=w?.contract,a=c?.damage
    const original=d.paid?g.book.facts[d.paid]:undefined
    return {at:d.at,work:w.id,amount:c?.cents,party:d.partner,proposed:d.proposed,
      agreed:d.agreed,paid:original?.payment?.cents??0,receipt:d.paid,when:d.demand,sign:d.disposition,
      served:c?.warnings?.filter(i=>g.book.facts[i].subject===p.id),service:c?.service?.mode,
      damage:a&&{at:a.at,units:a.units,loss:a.loss,homes:a.families,level:a.severity,other:a.other}}
  })
  const receipts=receiptLedger(g).filter(r=>r.subject===p.id)
  const cases=Object.values(g.cases.hearings).filter(h=>h.person===p.id).map(h=>({
    file:h.file,round:h.round,stage:h.court?.stage,progress:h.court?.progress,
    review:h.court?.approvalSource,finalDay:h.court?.finalDay,execution:h.court?.executed}))
  const moneyIn=trace.find(row=>row.action.type==='finance'&&row.action.mode==='轉入家計')
  const monthly=moneyIn?home(g).living?.filter(row=>row.at>=moneyIn.t&&row.budget==='奢華'):undefined
  return {until:g.w.t,grade:p.grade,departure:p.departure,cause:p.death?.cause,contracts,receipts,cases,
    ...(moneyIn?{household:{moneyIn,monthly}}:{}),
    judgments:justiceView(g).flatMap(h=>h.rulings.map(r=>[r.date,r.kind])),count:trace.length,
    actions:hash(JSON.stringify(trace)),world:hash(JSON.stringify(g)),...(diary?{targeted:audit(g,diary)}:{})}
}
// 重播及分支共用同一條輸入路徑。只有實際執行過的前綴可以用來判斷同一期是否已提議。
export function replayRiskInputs(g:Game,plan:Plan,rows:Entry[],until=Infinity){
  const trace:Entry[]=[],diary=plan.targeted?watch():undefined
  for(const row of rows){
    if(row.t>=until)break
    assert.equal(g.w.t,row.t)
    const action=parseAction(row.action)
    if(action.type==='advance'&&action.ticks>1)assert(action.watch,'跨期指令須依辦公桌提示停看')
    if(action.type==='after')assert([1,5,10,30].includes(action.years),'續記須選用家屬頁的年限')
    if(diary&&action.type!=='after')logAction(g,observeStep(g,pending(g),plan,trace,diary).seen,diary,action)
    applyRecorded(g,action,diary)
    trace.push({t:row.t,action})
  }
  return {trace,diary}
}
function run(plan:Plan,prior?:Route):Route{
  const setup=parseSetup({...defaults,year:plan.entry??1991,seed:plan.seed,party:true,place:plan.place??-1,major:'法律',
    background:'高幹子弟',difficulty:'寬鬆',married:true})
  const g=start(setup,history.protected.map(row=>row.place))
  // 分支仍由報到起算。只讀指定日期以前的操作，不能用舊局狀態替換工程、證據或裁判。
  if(prior){
    assert(plan.branch)
    assert.equal(prior.engine,fingerprint())
    assert.equal(prior.edition,edition)
    assert.deepEqual(parseSetup(prior.setup),setup)
    assert.equal(hash(JSON.stringify(prior.trace)),plan.branch.actions)
  }
  const {trace,diary}=replayRiskInputs(g,plan,prior?.trace??[],plan.branch?.at)
  if(plan.branch)assert.equal(g.w.t,plan.branch.at,'分岔點必須是原操作實際抵達的半月')
  if(diary)targeted(g,plan,trace,diary)
  else route(g,plan,trace)
  return {edition,engine:fingerprint(),strategy:strategy(),plan,setup,trace,result:report(g,trace,diary)}
}
function verify(r:Route){
  assert.equal(r.engine,fingerprint())
  assert.equal(r.edition,edition)
  assert(!r.setup.scenario&&!r.setup.route&&!r.setup.inspection&&!r.setup.trial&&!r.setup.mirror&&!r.setup.audition)
  const g=start(parseSetup(r.setup),history.protected.map(row=>row.place))
  const {trace:prefix,diary}=replayRiskInputs(g,r.plan,r.trace)
  const actual=report(g,prefix,diary)
  assert.equal(actual.actions,r.result.actions,'封存操作與原局分歧')
  assert.equal(actual.world,r.result.world,'期末世界狀態與原局分歧')
  // 序列化去除尚未發生的選填欄位，遇到差異直接顯示欄位及數值。
  assert.deepEqual(JSON.parse(JSON.stringify(actual)),r.result,'重播紀錄與原局分歧')
}
if(import.meta.main){
  const word={type:'string'} as const,flag={type:'boolean'} as const
  const {values:v}=parseArgs({options:{seed:word,rate:word,from:word,staff:flag,early:flag,counter:flag,later:flag,repair:flag,accept:flag,
    targeted:flag,field:flag,connected:flag,life:flag,'min-units':word,'household-yuan':word,rush:flag,neglect:flag,place:word,entry:word,year:word,'until-year':word,to:word,lead:word,work:word,after:word,'min-yuan':word,
    branch:word,at:word,repay:flag,save:word,replay:word}})
  if(v.replay){
    const r=JSON.parse(readFileSync(v.replay,'utf8')) as Route
    verify(r)
    if(r.strategy!==strategy())console.warn('指令相符，原操作策略摘要缺失或不同。')
    console.log('同版逐項重播相符',r.result.actions,r.result.world)
  }else{
    assert((v.branch===undefined)===(v.at===undefined),'請同時指定分支原局與期別')
    const prior=v.branch?JSON.parse(readFileSync(v.branch,'utf8')) as Route:undefined
    const rate=Number(v.rate??9),seed=Number(v.seed??prior?.setup.seed??1)
    assert(rate>0&&rate<=20)
    const entry=Number(v.entry??prior?.setup.year??1991)
    assert(entry===1979||entry===1991,'報到年限 1979 或 1991')
    assert(!v.life||v.to===undefined,'追至死亡與指定觀察截止日期請擇一')
    const begin=entry===1991?300:0,end=begin+140*24
    const range=(raw:string|undefined,min:number,max:number)=>{
      if(raw===undefined)return
      const n=Number(raw)
      assert(Number.isSafeInteger(n)&&min<=n&&n<=max,'請輸入 '+min+' 至 '+max+' 的整數')
      return n
    }
    const from=range(v.from,begin,end),to=range(v.to,Math.max(begin+1,from??0),end)
    const targetedMode=v.targeted||v.field
    const householdYuan=range(v['household-yuan'],1,10000000)
    assert(targetedMode||householdYuan===undefined,'轉入家用限 --targeted 或 --field')
    const startYear=range(v.year,entry,year(end))??(targetedMode&&from===undefined?2018:undefined)
    const untilYear=range(v['until-year'],startYear??entry,year(end)),minimum=range(v['min-yuan'],0,50_000_000)
    if(targetedMode){
      const first=Math.max(begin,from??begin,((startYear??entry)-1979)*24)
      const last=Math.min(to??begin+(v.life?140:55)*24,((untilYear??year(end))+1-1979)*24)
      assert(first<last,'接洽窗口與觀察期間不重疊，請修正起訖')
    }
    const lead=range(v.lead,1,36),work=range(v.work,0,Number.MAX_SAFE_INTEGER),after=range(v.after,0,30)
    assert(after===undefined||[0,1,5,10,30].includes(after),'家屬續看只開放 1、5、10 或 30 年')
    assert(targetedMode||!v.life,'追至死亡請同時使用 --targeted 或 --field')
    assert(v.field||!v.connected,'指定 --connected 時請同時使用 --field')
    const minUnits=range(v['min-units'],0,Number.MAX_SAFE_INTEGER)
    assert(v.field||minUnits===undefined,'指定 --min-units 時請同時使用 --field')
    assert(targetedMode||[v.entry,startYear,untilYear,to,lead,work,after,minimum,v.rush,v.neglect,v.place].every(x=>x===undefined),'請同時使用 --targeted')
    const branch=prior?{at:Number(v.at),actions:prior.result.actions}:undefined
    if(branch)assert(Number.isSafeInteger(branch.at)&&branch.at>=begin&&branch.at<(to??end))
    const extra:Partial<Plan>=targetedMode?{targeted:true,guarded:true,rush:v.rush,neglect:v.neglect,field:v.field,connected:v.connected,life:v.life,minUnits,householdYuan,
      place:range(v.place,-1,99999)??prior?.setup.place,entry,year:startYear,untilYear,to,lead:lead??2,work,minimum,after:after??1}:{}
    const row=run({seed,rate,from,branch,repay:!!v.repay,staff:!!v.staff,early:!!v.early,counter:!!v.counter,later:!!v.later,
      repair:!!v.repair,appeal:!v.accept,...extra},prior)
    if(v.save)writeFileSync(v.save,JSON.stringify(row)+'\n',{flag:'wx'})
    console.log(JSON.stringify({plan:row.plan,engine:row.engine,...row.result}))
  }
}
