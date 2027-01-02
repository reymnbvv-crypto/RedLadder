import {z} from 'zod'
import life from '../../data/scenarios/livelihood.json' with {type:'json'}
import names from '../../data/scenarios/officials.json' with {type:'json'}
import type {Option,RecordLine} from './api.ts'
import {benefits,track} from './eldercare.ts'
import {inform,known,knownOriginal,officer,record,relative,type Actor} from './events.ts'
import {graduate,pupil,stageOf,studyChoice} from './education.ts'
import {formerPupils,maintenance,money,post,rates,schooling,settleFormer,type Partner} from './family.ts'
import {note,type Game} from './life.ts'
import {home,me,meet,personPost,town} from './society.ts'
import {detained} from './officials/model.ts'
import {age,date,limit,roll,year,ym} from './time.ts'

type AccountLine=[at:number,income:number,out:number,balance:number]
type Relationship={from:number;until?:number;role:string;guardian?:Actor}
export type Kin={
  id:Actor;name:string;role:string;birth:number;job:string;trust:number;cash:number;dead?:number
  ties:Relationship[];letters:string[];monthly:AccountLine[];annual:AccountLine[]
  knownAt?:number;knownCash?:number;statement?:string;knownJob:string;jobAt:number
  lastTalk?:number;agreement?:{from:number;until:number};houseTrust?:number
  marriage?:{at:number;source:string;parent:number;spouse:Actor;last?:number}
  study?:'繼續升學'|'學徒訓練'|'準備招考'
}
export type KinBook={people:Kin[];through?:number}
export const kinSchema=z.strictObject({
  type:z.literal('relative'),mode:z.enum(['ask','explain','agree','visit']),
  id:z.custom<Actor>(a=>typeof a==='string'&&/^(officer:\d+|kin:\d+:.{1,64})$/.test(a))
})
export type KinAction=z.infer<typeof kinSchema>
export const partnerId=(homeId:number,s:Partner):Actor=>s.officer===undefined?relative(homeId,s.id):officer(s.officer)

// 離婚後幹部沿用本人原帳。一般配偶改看分戶餘額，不能再加一次婚前積蓄。
function source(g:Game,k:Kin){
  if(k.role!=='配偶'&&k.role!=='前配偶')return
  const f=home(g),ex=f.arrangement!.previous.find(x=>partnerId(f.id,x.partner)===k.id)
  const partner=ex?.partner??f.spouse
  if(!partner||partnerId(f.id,partner)!==k.id)throw Error('配偶帳戶對應失效。')
  const ledger=partner.officer===undefined?undefined:g.families[partner.officer]
  if(partner.officer!==undefined&&!ledger)throw Error('配偶的家屬帳尚未載入。')
  return {partner,ledger,ex,pupils:ex?formerPupils(f,ex):undefined}
}
export function kinCash(g:Game,k:Kin){
  const s=source(g,k)
  return s?.ledger?.cash??s?.ex?.balance??s?.partner.reserve??k.cash
}
// 夫妻月結、幹部個人帳和扶養期間的分戶收支都由原家計處理。
function independent(s:ReturnType<typeof source>,t:number){
  return !s||!!s.ex&&!s.ledger&&!maintenance(s.ex,t)&&!(s.ex.guardian==='對方'&&schooling(s.ex.children,t,undefined,s.pupils))
}
// 一般收支和贈與、投資都歸到發生月。月結當日再動帳也要更新該月與該年。
function postPersonal(k:Kin,t:number,income:number,out:number){
  for(const rows of [k.monthly,k.annual]){
    const last=rows.at(-1),period=rows===k.monthly?2:24
    if(!last||Math.floor(last[0]/period)!==Math.floor(t/period))rows.push([t,income,out,k.cash])
    else{last[0]=t;last[1]+=income;last[2]+=out;last[3]=k.cash}
  }
  if(k.monthly.length>12)k.monthly.shift()
}
export function changeKin(g:Game,k:Kin,delta:number){
  const next=kinCash(g,k)+delta
  if(!g.kin.people.includes(k)||!Number.isSafeInteger(delta)||!Number.isSafeInteger(next)||delta<0&&next<0)
    throw Error('親屬帳戶餘額不足或金額無效。')
  const s=source(g,k)
  if(s?.ledger)post(s.ledger,g.w.t,Math.max(0,delta),Math.max(0,-delta))
  if(s?.ex){
    if(!s.ledger)s.ex.balance=next
  }else if(s)s.partner.reserve=next
  k.cash=next
  if(independent(s,g.w.t)&&delta)postPersonal(k,g.w.t,Math.max(0,delta),Math.max(0,-delta))
}

function relativeName(g:Game,role:string,birth:number){
  const p=me(g),seed=g.w.seed
  const surname=role==='母親'?life.surname[roll(seed,p.id,birth,750,life.surname.length)]:Array.from(p.name)[0]
  const used=new Set([p.name,...names.reserve,...g.kin.people.map(k=>k.name)])
  const given=role==='父親'?names.male:role==='母親'?names.female:names.first
  const middle=year(birth)<1950?names.older:year(birth)<1980?names.first:names.younger
  for(let i=0;i<80;i++){
    const name=surname+middle[roll(seed,p.id,birth,751+i*2,middle.length)]+given[roll(seed,p.id,birth,752+i*2,given.length)]
    if(!used.has(name))return name
  }
  throw Error('本局親屬姓名不足。')
}
function occupation(g:Game,birth:number,role:string){
  const years=age(birth,g.w.t)
  if(years<6)return '學齡前'
  if(years<22)return '在學'
  if(years>=60)return '退休'
  if(role==='父親')return ({工農家庭:'務農',知識分子:'教師',基層幹部:'鄉鎮幹部',高幹子弟:'機關幹部',經商家庭:'店務'})[g.start.background]
  return life.job[roll(g.w.seed,me(g).id,birth,754,life.job.length)]
}
function kinship(g:Game,id:Actor,birth:number,tie:Relationship,partner?:Partner){
  const p=me(g),t=g.w.t,f=home(g)
  let k=g.kin.people.find(r=>r.id===id)
  if(!k){
    const name=partner?.name??relativeName(g,tie.role,birth)
    const job=partner?.job??occupation(g,birth,tie.role)
    const trust=58+roll(g.w.seed,p.id,birth,755,16)
    const cash=partner||age(birth,t)<22?0:rates(t)[0]*(2+roll(g.w.seed,p.id,birth,756,7))
    k={id,name,birth,job,role:tie.role,trust,cash,ties:[],letters:[],monthly:[],annual:[],knownJob:job,jobAt:t}
    g.kin.people.push(k)
    if(cash)record(g,{id:'kin-savings:'+id,at:t,kind:'親屬前史',actors:[id],
      text:name+'過去的工作積蓄 '+money(cash)+'。'},[id])
  }
  const prior=k.ties.at(-1)
  if(!prior||prior.role!==tie.role||prior.guardian!==tie.guardian){
    if(prior)prior.until=tie.from
    k.ties.push(tie)
    k.role=tie.role
    if(tie.role==='前配偶'){
      delete k.agreement
      delete k.houseTrust
      k.trust=limit(k.trust-18)
    }
    const key='kin-link:'+id+':'+tie.from+':'+tie.role+':'+(tie.guardian??'')
    const text=tie.role==='前配偶'?'與'+k.name+'分戶，個人財產各自保留。':
      tie.role==='配偶'?'與'+k.name+'成家，保留原來的個人帳。':
      tie.role==='子女'?k.name+(tie.guardian===officer(p.id)?'在本戶生活。':'隨前配偶生活。'):
      k.name+'是你的'+tie.role+'。'
    record(g,{id:key,at:tie.from,kind:'親屬沿革',actors:[officer(p.id),id],text},[officer(p.id),id])
    k.letters.push(key)
  }
  if(partner){
    const q=partner.officer===undefined?undefined:g.w.people[partner.officer]
    if(q?.death)k.dead=q.death.at
    k.job=q&&q.seat!==null?personPost(g.w,q):partner.resume>t?'待業':partner.job
    if(tie.role==='配偶'){
      // 家事失約會影響原本的夫妻信任，另一方向的贈與與商議也要回到同一份約定。
      const a=f.arrangement!
      k.trust=limit(a.trust+(k.houseTrust===undefined?0:k.trust-k.houseTrust))
      k.houseTrust=a.trust=k.trust
      if(k.knownJob!==k.job){k.jobAt=t;k.knownJob=k.job}
    }
    k.cash=kinCash(g,k)
  }
}

// 保留原任家庭及歷次分戶。子女按出生半月及同胎次序辨識，移戶不換人物。
export function syncKin(g:Game){
  const p=me(g),f=home(g),t=g.w.t
  if(!g.kin.people.length){
    for(const [n,role] of ['父親','母親','手足'].entries()){
      const years=[25,23,2][n]+roll(g.w.seed,p.id,p.birth,757+n,4)
      kinship(g,relative(p.id,role),p.birth-years*24,{from:p.birth,role})
    }
  }
  syncElders(g)
  function partner(s:Partner,until?:number){
    const birth=s.officer===undefined?Math.min(s.from-20*24,p.birth+(roll(g.w.seed,p.id,s.from,760,5)-2)*24):
      g.w.people[s.officer].birth
    const id=partnerId(f.id,s)
    if(until===undefined||!g.kin.people.some(k=>k.id===id))kinship(g,id,birth,{from:s.from,role:'配偶'},s)
    if(until!==undefined)kinship(g,id,birth,{from:until,role:'前配偶'},s)
  }
  const births=new Map<number,number>()
  function child(birth:number,guardian:Actor,from:number){
    if(birth>t)return
    const order=births.get(birth)??0
    births.set(birth,order+1)
    const id=relative(f.id,'子女-'+birth+'-'+order)
    if(from>birth&&!g.kin.people.some(k=>k.id===id))kinship(g,id,birth,{from:birth,role:'子女',guardian:officer(p.id)})
    kinship(g,id,birth,{from,role:'子女',guardian})
    const students=f.arrangement!.pupils??=[],k=g.kin.people.find(r=>r.id===id)!
    const here=guardian===officer(p.id)
    let person=students.find(v=>v.id===id)
    if(!person){
      person=pupil(g.w.seed,f.id,k,order,here)
      students.push(person)
    }
    if(person.here!==here){person.here=here;delete person.level}
    if(k.dead!==undefined)person.dead=k.dead
    if(k.study)person.entry=k.study
    else if(age(birth,t)>=18)person.entry??=studyChoice(person,person.entryDraw)
  }
  for(const ex of f.arrangement!.previous){
    if((ex.deceased??Infinity)<=t)continue
    partner(ex.partner,ex.until)
    if(ex.guardian==='對方'){
      for(const birth of ex.children)child(birth,partnerId(f.id,ex.partner),ex.until)
      if(ex.partner.officer!==undefined)g.families[ex.partner.officer].transferred=formerPupils(f,ex)
    }
  }
  if(f.spouse)partner(f.spouse)
  for(const birth of f.children){
    const moved=f.arrangement!.previous.find(ex=>ex.deceased!==undefined&&ex.guardian==='對方'&&ex.children.includes(birth))
    child(birth,officer(p.id),moved?.deceased??birth)
  }
}

export function spouseCanCare(g:Game){
  const f=home(g),s=f.spouse,t=g.w.t
  if(!s||!['顧家','退休'].includes(s.stage??'')||f.arrangement!.trust<45)return false
  const partner=s.officer===undefined?undefined:g.w.people[s.officer]
  return !partner||!detained(partner,t)&&(partner.death?.at??Infinity)>t
}

// 家計試算不依賴私人帳本。只保留父母的補給類別、原居地及仍在執行的療程。
export function syncElders(g:Game){
  const f=home(g),a=f.arrangement!,t=g.w.t
  if(a.parentsLostAt!==undefined)return
  const parents=g.kin.people.filter(k=>k.role==='父親'||k.role==='母親')
  const elders=a.elders??=[]
  for(const k of parents){
    const role=k.role
    if(role!=='父親'&&role!=='母親')continue
    const e=elders.find(x=>x.role===role)
    if((k.dead??Infinity)<=t){
      if(!e)continue
      if(e.treatment){
        // 可能同一期先有來文，再於月結後確認身故。只撤掉這位的未決選項或未到期承諾。
        g.agenda=g.agenda.filter(d=>!d.facts.some(row=>row.key==='carePatient'&&row.value===role))
        if(e.treatment.at+life.care.periods===g.promise&&g.promise>=t){
          g.promise=-1
          delete a.careNeed
        }
        f.changes.push([t,role+'已故，停止後續醫療及照護安排。'])
      }
      elders.splice(elders.indexOf(e),1)
    }else if(!e)elders.push({role,birth:k.birth,track:track(k,g.start.background),origin:me(g).home})
    else{
      e.birth=k.birth
      if(k.job!=='退休')e.track=track(k,g.start.background)
      const r=e.treatment
      if(r&&t>=r.until){
        f.changes.push([t,role+'本次療程結束，停止按月收費。'])
        delete e.treatment
      }else if(r&&t<r.start+life.care.periods&&(
        r.plan==='care-kin'&&!g.kin.people.some(person=>person.role==='手足'&&person.dead===undefined)||
        r.plan==='care-pair'&&!spouseCanCare(g))){
        if(r.plan==='care-pair'&&r.at+life.care.periods===g.promise){
          g.promise=-1
          delete a.careNeed
        }
        r.plan='care-local'
        f.changes.push([t,role+'改由原居地協助照護，按月支付服務費。'])
      }
    }
  }
  if(parents.length===2&&!elders.length)a.parentsLostAt=Math.max(...parents.map(k=>k.dead!))
}

const deceased=(k:Kin,t:number)=>k.dead!==undefined&&k.dead<=t
const agreed=(k:Kin,t:number)=>!!k.agreement&&k.agreement.from<=t&&t<k.agreement.until
const together=(g:Game,k:Kin)=>home(g).home===town(g)&&(k.role==='配偶'||
  k.role==='子女'&&k.ties.at(-1)?.guardian===officer(me(g).id)&&age(k.birth,g.w.t)<22)
const recent=(k:Kin,t:number)=>k.lastTalk!==undefined&&k.lastTalk<=t&&k.lastTalk>t-24
// 願意主動提起與本人已經得知分開，發生告知後才會留下可見紀錄。
export function canShare(g:Game,k:Kin){
  const t=g.w.t
  if(deceased(k,t)||age(k.birth,t)<18)return false
  return agreed(k,t)&&k.trust>=45||k.trust>=78&&(together(g,k)||recent(k,t))
}
const topics=new Set(['第三方代付','親屬置產','創業','經營'])
const report=(k:Kin,t:number,mode:string)=>'kin-report:'+k.id+':'+t+':'+mode
function share(g:Game,k:Kin,mode:KinAction['mode']|'quarter'|'news'){
  const {t}=g.w,player=officer(me(g).id),cash=kinCash(g,k),id=report(k,t,mode)
  const latest=k.monthly.at(-1),ex=source(g,k)?.ex,month=ex?.expenses
  const details=mode==='ask'?'':month&&ex?ym(month.at)+' 分戶生活費 '+money(month.living)+'、教育費 '+money(month.tuition)+
    '，實付 '+money(month.paid)+'。另補繳 '+money(month.arrears)+'、還本 '+money(month.principal)+
    '，期末未付 '+money(ex.unpaid)+'、借款 '+money(ex.debt)+'。':
    latest?ym(latest[0])+' 的家屬帳收入 '+money(latest[1])+'，支出 '+money(latest[2])+'。':''
  const text=k.name+'說明近況（'+k.job+'），家屬帳結存 '+money(cash)+'。'+details
  if(!record(g,{id,at:t,kind:'家產說明',actors:[k.id],text},[k.id]))return
  inform(g,id,player,'告知',text,k.id)
  k.letters.push(id)
  k.knownAt=k.jobAt=t
  k.knownCash=cash
  k.knownJob=k.job
  k.statement=id
  // 只轉告親屬本人親歷的財務事項。案件、轉述與原件所連的其他材料沒有隨同閱覽權。
  for(const key of Object.keys(g.book.heard[k.id]??{})){
    const entry=g.book.facts[key]
    if(!entry||entry.at>t||!topics.has(entry.kind)||!entry.actors.includes(k.id))continue
    const direct=known(g,k.id,key).find(r=>r.how==='親歷')
    if(!direct||knownOriginal(g,player,key))continue
    inform(g,key,player,'告知',k.name+'說，'+(entry.at<t?date(entry.at)+' · ':'')+direct.text,k.id)
  }
}

// 本戶已有配偶薪資及扶養分帳。其他親屬保留近十二月明細和歷年彙總，不把例行月結逐筆複製到案件簿。
function settleKin(g:Game,k:Kin){
  const t=g.w.t,years=age(k.birth,t)
  const s=source(g,k)
  if(!independent(s,t))return
  if(s?.ex){
    if(s.ex.settled===t)return
    const {pay,out}=settleFormer(s.ex,t,0,0,0)
    k.cash=s.ex.balance
    postPersonal(k,t,pay,out)
    return
  }
  if(years<22&&!s)return
  const [base,living]=rates(t)
  const elder=k.job==='退休'?home(g).arrangement?.elders?.find(e=>e.role===k.role):undefined
  const rate=s?s.partner.resume>t?0:s.partner.rate:elder?benefits(elder,t).pension:k.job==='退休'?65:78+roll(g.w.seed,me(g).id,k.birth,761,38)
  const result=k.role==='子女'?home(g).arrangement!.pupils?.find(p=>p.id===k.id)?.qualification:undefined
  const skill=result&&result!=='一般就業'&&years<60?8:0
  const income=Math.round(base*(rate+skill)/100),amount=kinCash(g,k)+income
  const out=Math.min(Math.max(0,amount),living)
  k.cash=amount-out
  postPersonal(k,t,income,out)
}
function employment(g:Game,k:Kin){
  const t=g.w.t
  if(k.role==='配偶'||k.role==='前配偶'||(t-k.birth)%24!==0)return
  const years=age(k.birth,t)
  const f=home(g),student=k.role==='子女'?f.arrangement!.pupils?.find(p=>p.id===k.id):undefined
  if(student?.here&&[0,3,6,12,15,18].includes(years))
    f.changes.push([t,k.name+'進入'+stageOf(years,student).title+'階段，可在日常家計安排新的托育或教育預算。'])
  if(years===18&&k.role==='子女'){
    const seed=roll(g.w.seed,k.birth,t,764,100)
    k.study=student?.entry??(seed<30?'準備招考':seed<55||home(g).unpaid&&seed<75?'學徒訓練':'繼續升學')
    const text=k.name+'自己選擇'+k.study+'，日後自行決定求職和經營。',id='kin-study:'+k.id
    record(g,{id,at:t,kind:'親屬求學',text,actors:[k.id]},[k.id])
    if(student?.here||together(g,k)||canShare(g,k)){
      inform(g,id,officer(me(g).id),'告知',text,k.id)
      k.letters.push(id)
    }
  }
  if(student&&years===22){
    student.qualification=graduate(student,roll(g.w.seed,k.birth,t,3187,100))
    if(student.here)f.changes.push([t,k.name+student.qualification+'，自此獨立負擔生活，另可在日常家計決定是否資助。'])
  }
  if(student&&years===25)f.changes.push([t,k.name+'來信商量成家立業的開支，可在日常家計回覆。'])
  let job=k.job
  if([6,22,60].includes(years))job=occupation(g,k.birth,k.role)
  else if(years>22&&years<60&&life.job.includes(job)&&roll(g.w.seed,k.birth,t,762,12)===0)
    job=life.job[roll(g.w.seed,k.birth,t,763,life.job.length)]
  if(job===k.job)return
  const id='kin-job:'+k.id+':'+t,text=k.name+'現在'+(job==='退休'?'已退休':'是'+job)+'。'
  record(g,{id,at:t,kind:'親屬轉職',actors:[k.id],text},[k.id])
  k.job=job
  if(together(g,k)||canShare(g,k)){
    inform(g,id,officer(me(g).id),'告知',text,k.id)
    k.knownJob=job;k.jobAt=t
    k.letters.push(id)
  }
}
export function kinTick(g:Game){
  const t=g.w.t
  if(g.kin.through!==undefined&&g.kin.through>=t)return
  syncKin(g)
  for(const k of g.kin.people){
    if(deceased(k,t))continue
    employment(g,k)
    if(t%2===1)settleKin(g,k)
    if(!canShare(g,k))continue
    if(k.agreement&&agreed(k,t)){
      if((t-k.agreement.from)%6===0&&t>k.agreement.from)share(g,k,'quarter')
    }else if(t%24===23&&(k.knownAt===undefined||k.knownAt<t-12))share(g,k,'news')
  }
  g.kin.through=t
}

const conversation=(k:Kin,t:number,mode:KinAction['mode'])=>'kin-talk:'+k.id+':'+t+':'+mode
function affinity(g:Game,k:Kin){
  const m=k.marriage
  return m&&knownOriginal(g,officer(me(g).id),m.source)&&g.estate.people[m.spouse]?.deceased===undefined?m:undefined
}
function unavailable(g:Game,k:Kin,mode:KinAction['mode']){
  const t=g.w.t
  if(g.ended||deceased(k,t))return '目前無法聯絡。'
  if(age(k.birth,t)<18)return '成年後才可商議個人財務。'
  if(g.book.facts[conversation(k,t,mode)]||g.book.facts[report(k,t,mode)])return '這半月已談過，下一期再聯絡。'
  if(mode==='agree'&&agreed(k,t))return '雙方已有約定。'
  if(mode==='visit'){
    const m=affinity(g,k)
    if(!m)return '目前沒有已知的姻親可接洽。'
    if(m.last!==undefined&&t-m.last<24)return '一年內已商議過。'
  }
}
export function kinAction(g:Game,a:KinAction){
  const k=g.kin.people.find(r=>r.id===a.id)
  if(!k||!prompts.some(([id])=>id===a.mode))throw Error('目前無法聯絡。')
  const disabled=unavailable(g,k,a.mode)
  if(disabled)throw Error(disabled)
  const t=g.w.t,player=officer(me(g).id),id=conversation(k,t,a.mode)
  if(a.mode==='visit'){
    const m=affinity(g,k)!,q=g.w.people[m.parent]
    const willing=k.trust>=55&&!q.death&&!detained(q,t)&&roll(g.w.seed,q.id,t,765,100)<q.trust+15
    const text=willing?k.name+'邀兩家會面，與'+q.name+'討論晚輩的求學和就業。人事或案件若有利害關係仍須迴避。':
      k.name+'未能安排這次會面，家人仍按自己的意願往來。'
    const actors=willing?[player,k.id,officer(q.id)]:[player,k.id]
    record(g,{id,at:t,kind:'姻親往來',actors,text,links:[m.source]},actors)
    m.last=t
    k.letters.push(id)
    if(willing)meet(g,q.id,'姻親來訪',2)
    else k.trust=limit(k.trust-1)
    note(g,'姻親往來',text)
    return
  }
  const rapport=k.trust+(together(g,k)?8:0)+(recent(k,t)?4:0)
  const accepted=rapport>=({ask:55,explain:48,agree:65})[a.mode]
  const reply=a.mode==='agree'?(accepted?'同意從本期起每季報一次收支，一年後再商量。':'不願長期報帳，仍各自管理。'):
    a.mode==='ask'?(accepted?'願意談談近況和個人積蓄。':'聊了家常，暫且不談個人財務。'):
    accepted?'說明了個人收支，也希望你尊重自己的安排。':'不願交代家屬帳，這次談得不愉快。'
  const text=k.name+reply
  record(g,{id,at:t,kind:'家庭商議',actors:[player,k.id],text},[player,k.id])
  k.letters.push(id)
  k.lastTalk=t
  k.trust=limit(k.trust+(a.mode==='ask'?4:a.mode==='explain'?(accepted?-2:-5):accepted?2:-1))
  if(k.role==='配偶')k.houseTrust=home(g).arrangement!.trust=k.trust
  if(accepted){
    if(a.mode==='agree')k.agreement={from:t,until:t+24}
    share(g,k,a.mode)
  }
  note(g,'家庭商議',text)
}
const prompts=[
  ['ask','詢問近況','先聊家常，對方可以保留自己的財務安排。'],
  ['explain','要求說明收支','直接詢問積蓄與近期往來，對方可以拒絕說明。'],
  ['agree','商議財務安排','提議每季互通一次收支，各自保管帳戶。'],
  ['visit','商議兩家走親','請家人安排與姻親見面。雙方都可以婉拒，不能替任何人承諾人事安排。']
] as const
export function kinView(g:Game){
  const t=g.w.t,player=officer(me(g).id)
  // 包含親屬自行通知的交易。家書日期按收到的時間排，另記較早的實際發生日期。
  const messages=new Map<Actor,{at:number;line:RecordLine}[]>()
  for(const id of Object.keys(g.book.heard[player]??{})){
    const entry=g.book.facts[id]
    if(!entry||!topics.has(entry.kind))continue
    const messagesForFact=known(g,player,id)
    for(const r of messagesForFact){
      if(r.how!=='告知'||!r.by||!entry.actors.includes(r.by))continue
      // 同期同一親屬補送原件時合併顯示，知情簿仍保留先前的片段來信。
      if(messagesForFact.some(m=>m!==r&&m.at===r.at&&m.by===r.by&&m.how==='告知'&&
        m.text.endsWith(entry.text)&&!r.text.endsWith(entry.text)))continue
      const list=messages.get(r.by)??[]
      list.push({at:r.at,line:{date:date(r.at),kind:'家人告知',text:r.text}})
      messages.set(r.by,list)
    }
  }
  const people=g.kin.people.map(k=>{
    const letters=k.letters.flatMap(id=>known(g,player,id)
      .filter(r=>r.how==='親歷'||r.how==='告知'&&r.by===k.id)
      .map(r=>({at:r.at,line:{date:date(r.at),kind:r.how==='告知'?'家人告知':g.book.facts[id].kind,text:r.text}})))
      .concat(messages.get(k.id)??[]).reverse().sort((a,b)=>b.at-a.at).map(r=>r.line)
    const holder=k.ties.at(-1)?.guardian
    const dead=deceased(k,t),years=age(k.birth,dead?k.dead!:t)
    const withPlayer=home(g).arrangement?.elders?.some(e=>e.role===k.role&&e.treatment?.plan==='care-home'&&e.treatment.until>t)
    const residence=dead?'已故':withPlayer?'療程中與本人同住':k.role==='子女'?(years>=22?'已獨立生活':holder===player?'本戶':'隨前配偶'):
      k.role==='配偶'?(together(g,k)?'同住':'兩地生活'):'另戶生活'
    const disclosed=k.statement&&k.knownAt!==undefined&&k.knownAt<=t&&k.knownCash!==undefined&&
      known(g,player,k.statement).some(r=>r.by===k.id&&r.how==='告知')
    const balance=disclosed?money(k.knownCash!)+' · '+date(k.knownAt!)+' 告知':'尚未說明個人積蓄'
    const relation=dead?'已故':k.trust>=70?'願意商量':k.trust>=50?'保持往來':'仍有顧慮'
    const agreement=!dead&&agreed(k,t)?'每季說明一次，'+date(k.agreement!.until)+' 到期':''
    const match=affinity(g,k)
    const options:Option[]=dead||years<18||g.ended?[]:prompts.filter(([id])=>id!=='visit'||match)
      .map(([id,title,detail])=>({id,title,detail,disabled:unavailable(g,k,id),
        ...(id==='agree'?{next:'同意後從本期起至 '+date(t+24)+'，家屬帳仍由對方保管。'}:{}),
        ...(id==='ask'?{forecast:'有助增進親屬信任'}:id==='explain'?{risk:'可能損及親屬信任。'}:{})}))
    const inLaw=match?date(match.at)+' · 與'+g.w.people[match.parent].name+'家結親':undefined
    return {id:k.id,name:k.name,role:k.role,years,job:k.knownJob,jobAt:date(k.jobAt),residence,balance,relation,agreement,letters,options,inLaw}
  })
  return {people}
}
export type KinView=ReturnType<typeof kinView>
