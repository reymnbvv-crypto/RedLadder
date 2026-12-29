import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {edition} from '../../packages/career/api.ts'
import {agency,casesTick,interfere,lodge,mergeFiles,scope,seek,separateFile,terminal,type FileCase} from '../../packages/career/cases.ts'
import {duty,officer,readFile,record,unit} from '../../packages/career/events.ts'
import {contractor,transferBatch,type Transfer} from '../../packages/career/finance.ts'
import {initInspectionCareer,inspectionCareerTick,inspectionMission,inspectionPost,inspectors} from '../../packages/career/inspectionCareer.ts'
import {holder,leave,parentOf,province,regions,regionKey} from '../../packages/career/officials.ts'
import {newSociety,societyStep,type Society} from '../../packages/career/society.ts'
import {assignCase,caseCandidates,leaveCase,teamDuty,teamRole,teamTick} from '../../packages/career/taskforce.ts'
import {date,firstDay} from '../../packages/career/time.ts'

// Node.js 24。預設依序對照行政監察時期和監委時期。可單跑 --year 1991 或 --year 2021。
// 使用同一份合成專項審計移送，當期各有 200 名具名收款人。只構造收款和送達，不寫入案件結論或人員權限。
const args=parseArgs({options:{year:{type:'string'},seed:{type:'string',default:'761'},ticks:{type:'string',default:'24'}}})
const seed=Number(args.values.seed),ticks=Number(args.values.ticks),size=200
const years=args.values.year===undefined?[1991,2021]:[Number(args.values.year)]
assert(years.every(y=>y===1991||y===2021),'年份須為 1991 或 2021')
assert(Number.isSafeInteger(seed)&&seed>0&&seed<=2147483647,'種子須為正整數')
assert(Number.isSafeInteger(ticks)&&ticks>=12&&ticks<=120,'推進期數須為 12 到 120 的整數')
const batch='合成專項審計'
const auditor=unit('專項審計組')
const ms=(value:number)=>Math.round(value*1000)/1000
const digest=(text:string)=>createHash('sha256').update(text).digest('hex')
type Counts=Record<string,number>
function increment(group:Counts,key:string){group[key]=(group[key]??0)+1}
function stats(values:number[]){
  const sorted=values.slice().sort((a,b)=>a-b)
  const percentile=(p:number)=>sorted[Math.ceil(values.length*p)-1]
  return {samples:values.length,medianMs:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),
    maxMs:sorted.at(-1),over10s:values.filter(v=>v>10_000).length}
}
function start(year:number){
  const time=performance.now(),s=newSociety(seed)
  // 僅使用封存前史推進到收款前，保留真實任期、交流和換屆。之後切回一般自治社會。
  const at=(year-1979)*24+12
  for(let t=1;t<at;t++)societyStep(s,t,undefined,undefined,'1AB 試玩前史')
  initInspectionCareer(s)
  const opening=JSON.stringify(s)
  return {opening,startupMs:ms(performance.now()-time)}
}
type Receipt={id:string;person:number;place:number;source:number;cents:number}
const cold=(s:Society,id:number)=>s.w.people[id].seat===null
function receipts(s:Society){
  const {w}=s,entries:Receipt[]=[],payments:Transfer[]=[]
  const pools=regions.map(place=>w.seats.filter(a=>{
    if(a.place!==place.id||a.person===null||s.inspectionCareer!.active[a.person])return false
    const p=holder(w,a,false)
    return p&&p.retire>w.t+2&&s.families[p.id]&&p.terms.at(-1)!.from<=w.t
  }).sort((a,b)=>a.grade-b.grade||a.id-b.id))
  // 輪流從所有現有地區取人，不以單一縣的資料或寫死的席位編號替代跨省。
  for(let rank=0;entries.length<size;rank++){
    assert(pools.some(p=>p[rank]),'現任官員樣本不足')
    for(const pool of pools){
      if(entries.length===size)break
      const seat=pool[rank]
      if(!seat)continue
      const person=seat.person!,place=seat.place,i=entries.length,id=batch+'/收據/'+person
      const source=i%3===0?regions.find(r=>province[r.id]!==province[place])!.id:place
      const loan=i%3===1,medical=i%3===2,cents=500+i,who=officer(person)
      const from=loan?unit('信用社'):contractor(s,source).id
      const kind=loan?'銀行借款':medical?'第三方代付':'利益款項'
      payments.push({id,from,to:medical?unit('醫院'):who,benefit:who,cents,kind,text:'合成查帳收據 '+i+' · '+kind})
      entries.push({id,person,place,source,cents})
    }
  }
  assert(transferBatch(s,payments))
  assert.equal(transferBatch(s,payments),false,'重送原件不得重複付款')
  return entries
}
function depart(s:Society,id:number){
  const p=s.w.people[id]
  leave(s.w,p)
  p.resigned=s.w.t
  p.departure={at:s.w.t,reason:'辭職'}
}
function send(s:Society,list:Receipt[]){
  // 款項已發生，換屆和辭職可能改變收件時的身分。只有正式送交的憑據參與本次受理。
  societyStep(s,s.w.t+1,undefined,undefined,'1AB 試玩前史')
  const former=list.filter(r=>!cold(s,r.person)&&!s.w.people[r.person].assignment&&
    s.w.people[r.person].terms.at(-1)!.from<s.w.t&&!s.inspectionCareer!.active[r.person]).slice(0,4)
  assert(former.length)
  for(const row of former)depart(s,row.person)
  record(s,{id:batch,actors:[auditor],kind:'審計移送',at:s.w.t,text:'逐一核對收據及本人身分。',links:list.map(r=>r.id)},[auditor])
  casesTick(s)
  const files=s.cases.byFact[batch].map(id=>s.cases.files[id])
  assert.equal(files.length,size)
  assert.equal(new Set(files.flatMap(c=>c.subjects)).size,size)
  assert(files.every(c=>s.cases.active.includes(c.id)&&c.subjects.length===1))
  for(const c of files)assert.equal(lodge(s,c.origins[0]).id,c.id,'原移送重送須沿用原卷')
  return {files,former:former.length}
}

const activeMember=(s:Society,c:FileCase)=>c.team?.members.find(m=>m.from<=s.w.t&&m.until>s.w.t&&teamDuty(s,c,m.person)==='調查')
function forbidden(s:Society,c:FileCase,id:number){
  assert.equal(duty(s,c.id,id),undefined)
  assert.equal(teamDuty(s,c,id),undefined)
  assert.throws(()=>readFile(s,c.id,id),/無權/)
  assert.throws(()=>seek(s,c,'查帳',id),/未獲告知/)
}
function exercise(s:Society,files:FileCase[],list:Receipt[]){
  const {w}=s
  // 個人、舊承辦人都不能只憑曾持有的卷號閱讀。收回授權後重新派案，不改寫原授權事實。
  const original=files.find(c=>activeMember(s,c))!
  assert(original,'沒有可驗證的具名承辦')
  const first=activeMember(s,original)!,subject=original.subjects[0]
  assert(readFile(s,original.id,first.person).length)
  forbidden(s,original,subject)
  assert.throws(()=>assignCase(s,original,subject,'調查'),/未獲告知/)
  assert(leaveCase(s,original,first.person,true))
  forbidden(s,original,first.person)
  assert(!caseCandidates(s,original,'調查').includes(first.person))
  assert.throws(()=>assignCase(s,original,first.person,'調查'),/未獲告知/)
  const changed=files.find(c=>{
    const m=activeMember(s,c)
    return m&&m.person!==first.person&&w.people[m.person].terms.at(-1)!.from<w.t&&!w.people[m.person].assignment
  })!
  assert(changed,'沒有可驗證的在任承辦')
  const former=activeMember(s,changed)!
  depart(s,former.person)
  forbidden(s,changed,former.person)
  inspectionCareerTick(s)
  assert.equal(inspectionPost(s,former.person),undefined)
  teamTick(s)
  assert.equal(s.book.files[changed.id].grants[former.grant].until,w.t)
  forbidden(s,changed,former.person)

  // 不同的提辦授權不能只憑機關名稱移併。直接驗證即使同批、同名機關也會拒絕。
  const designated=files.find(c=>c.designation&&files.some(b=>b.id!==c.id&&b.primary===c.primary))
  if(designated){
    const peer=files.find(b=>b.id!==designated.id&&b.primary===designated.primary)!
    const rev=[designated.revision,peer.revision]
    assert.throws(()=>mergeFiles(s,designated,peer),/未獲告知/)
    assert.deepEqual([designated.revision,peer.revision],rev)
  }
  // 模擬機關另核同一審計原件，限定原有法定管轄。先查帳再分出一人，驗證已核實材料不會錯歸。
  const groups=new Map<string,FileCase[]>()
  for(const c of files){
    const a=agency(c)
    if(a.power!=='調查'||c.designation||c===original||c===changed)continue
    const key=a.kind+'/'+a.place+'/'+a.name,group=groups.get(key)??[]
    group.push(c)
    groups.set(key,group)
  }
  const group=[...groups.values()].sort((a,b)=>b.length-a.length)[0].slice(0,8)
  assert(group.length>=3,'缺少可移併的同源案件')
  const root=group[0],split=group[1].subjects[0]
  for(const c of group.slice(1))mergeFiles(s,root,c)
  assert.equal(root.subjects.length,group.length)
  seek(s,root,'查帳')
  const invoice=list.find(r=>r.person===split)!.id
  const proof=Object.values(s.book.files[root.id].pieces).find(p=>p.fact===invoice)
  assert(proof,'併案查帳未取得應有憑據')
  const child=separateFile(s,root,split)
  assert.deepEqual(s.book.files[child.id].pieces[proof.id],proof)
  assert(!s.book.files[root.id].pieces[proof.id])
  for(const c of group.slice(1))assert(s.book.files[c.id].grants.every(g=>g.until<=w.t))

  // 只從本期可依法提辦的卷宗抽取施壓情境。上級核准與特別專案均交正式程序核實。
  let pressure=0,projects=0
  for(const c of files){
    if(pressure>=8)break
    const a=agency(c),kind=a.kind
    if(terminal(c)||group.includes(c)||c===original||c===changed||a.place<0||a.power!=='調查'||
      kind==='司法'||kind==='主管'||c.designation)continue
    const by=parentOf(a.place)
    if(by===a.place)continue
    const check=scope(s,c,{kind,by,to:by,source:'權限預查',fromDay:firstDay(w.t)})
    if(check.primary.designation!=='權限預查'||check.primary.power!=='調查')continue
    const author=list.find(r=>r.place===a.place&&!c.subjects.includes(r.person)&&
      !cold(s,r.person)&&holder(w,w.seats[w.people[r.person].seat!],false)?.id===r.person)
    if(!author)continue
    interfere(s,c,author.person,'包庇',true)
    pressure++
    if(!agency(c).designation)continue
    const candidate=caseCandidates(s,c,'調查').find(id=>inspectionPost(s,id)!.place!==agency(c).place)
    if(candidate===undefined)continue
    const assignment=assignCase(s,c,candidate,'調查')
    assert(assignment.project)
    assert.equal(inspectionMission(s,candidate)?.source,assignment.source)
    projects++
  }
  teamTick(s)
  return {separateDesignationsChecked:!!designated,merged:group.length-1,separated:1,recused:first.person,departedInspector:former.person,
    recusedFile:original.id,formerFile:changed.id,pressure,projects}
}
function discussions(s:Society,files:FileCase[]){
  let interviews=0
  for(const c of files){
    if(c.stage!=='初核')continue
    const m=activeMember(s,c)
    if(!m)continue
    seek(s,c,'談話',m.person)
    interviews++
  }
  return interviews
}

function requestReview(s:Society,list:Receipt[]){
  const file=Object.values(s.cases.files).find(c=>c.stage==='結案'&&c.subjects.length===1&&c.result?.length&&
    c.origins.some(o=>o.fact===batch)&&list.some(r=>r.person===c.subjects[0]&&s.book.facts[r.id].kind==='銀行借款'))
  assert(file,'找不到已按程序結案、可另附補件的借款卷')
  const subject=file.subjects[0],receipt=list.find(r=>r.person===subject)!,proof=receipt.id+'/核款',id=receipt.id+'/補送'
  const known=[auditor,officer(subject)]
  record(s,{id:proof,kind:'合法來源',at:s.w.t,actors:known,subject,links:[receipt.id],text:'信用社交來原借款覆核回執。'},known)
  record(s,{id,kind:'審計移送',at:s.w.t,actors:[auditor],subject,links:[batch,proof,receipt.id],
    place:regionKey(receipt.source),text:'另有核款資料送達，請復核原案。'},[auditor])
  return {file:file.id,id,prior:JSON.stringify(file.result)}
}
type Check={grants:number;personal:number;denied:number;maxDuties:number;roles:Counts;offices:Counts;projects:number}
function verify(s:Society,owner:Map<string,number>,check:Check){
  const busy=new Map<number,number>(),t=s.w.t
  for(const c of Object.values(s.cases.files)){
    const folder=s.book.files[c.id],a=agency(c)
    const members=c.team?.members.filter(m=>m.from<=t&&m.until>t)??[]
    // 權限逐筆對照授權起訖、實際履歷、任期、角色、關聯機關與個案職務，而非只讀團隊名單。
    for(const m of members){
      const p=inspectionPost(s,m.person)
      assert(p?.qualified&&p.id===m.post&&p.kind===a.kind)
      assert.equal(teamDuty(s,c,m.person),m.role)
      assert.equal(duty(s,c.id,m.person),m.role)
      assert.equal(teamRole(c),m.role)
      assert(!c.subjects.includes(m.person)&&!c.team!.excluded.includes(m.person))
      assert.equal(a.power,'調查')
      assert(scope(s,c).channels.some(q=>q.kind===a.kind&&q.place===a.place&&q.power===a.power&&q.designation===a.designation))
      const visible=readFile(s,c.id,m.person)
      assert(visible.every(e=>folder.pieces[e.id].audience.includes(m.role)&&e.at<=t))
      if(m.project){
        assert(a.designation&&s.book.facts[a.designation])
        const mission=inspectionMission(s,m.person)
        assert(mission?.kind==='專案'&&mission.source===m.source)
        check.projects++
      }else assert(p.place===a.place&&!inspectionMission(s,m.person))
      const n=(busy.get(m.person)??0)+1
      assert(n<=(m.project||p.role==='承辦'?1:p.role==='主管'?3:2),'個人持卷超過實際職責')
      busy.set(m.person,n)
      check.maxDuties=Math.max(check.maxDuties,n)
      check.grants++
      increment(check.roles,m.role)
      increment(check.offices,p.kind)
    }
    for(const g of folder.grants){
      if(g.until<=t||g.from>t)continue
      assert(members.some(m=>m.role===g.role&&officer(m.person)===g.office.holder),'留有非現任團員的授權')
    }
    if(!c.origins.some(o=>o.fact===batch))continue
    for(const e of Object.values(folder.pieces)){
      const person=owner.get(e.fact)
      if(person===undefined)continue
      assert(c.subjects.includes(person)&&person===e.evidence?.subject,'未經移送即取得他人收據 '+c.id+' · '+e.id)
      const source=s.book.facts[e.fact]
      assert(source.at<=e.at&&e.at<=t)
    }
    for(const person of c.subjects){
      assert.equal(duty(s,c.id,person),undefined)
      const allowed=folder.disclosed[officer(person)]
      if(!allowed){
        if(c.at===t||c.closed===t){
          assert.throws(()=>readFile(s,c.id,person),/無權/)
          check.denied++
        }
        continue
      }
      for(const e of readFile(s,c.id,person)){
        const p=folder.pieces[e.id],subject=p.evidence?.subject
        assert(allowed[e.id]<=t&&p.kind!=='證言'&&p.kind!=='轉述')
        assert(subject===undefined||subject===person,'當事人看到了他人的專屬材料')
        check.personal++
      }
    }
  }
}
function verifyRetention(s:Society,raw:Map<string,string>,owner:Map<string,number>){
  let edges=0,pieces=0,acquisitions=0,archived=0
  const receipts=new Set<string>(),states:Counts={},findings:Counts={}
  for(const [id,before] of raw)assert.equal(JSON.stringify(s.book.facts[id]),before,'原件遭改寫 '+id)
  for(const f of Object.values(s.book.facts)){
    for(const id of f.links??[]){
      const prior=s.book.facts[id]
      assert(prior&&(prior.day??firstDay(prior.at))<=(f.day??firstDay(f.at)),'原件缺漏或時間倒置 '+f.id)
      edges++
    }
  }
  for(const c of Object.values(s.cases.files)){
    const docs=s.book.files[c.id].pieces
    for(const e of Object.values(docs)){
      assert(s.book.facts[e.fact].at<=e.at&&e.at<=s.w.t)
      if(e.via)assert(docs[e.via]?.source===e.source)
      pieces++
      if(owner.has(e.fact)){receipts.add(e.fact);acquisitions++}
    }
    if(!c.origins.some(o=>o.fact===batch))continue
    increment(states,c.stage)
    archived+=c.archived?.length??0
    for(const row of c.result??[]){
      assert(c.subjects.includes(row.subject))
      increment(findings,row.liability)
      for(const e of row.references){
        assert.equal(docs[e.piece]?.fact,e.fact,'認定引用了不存在的證據')
        if(owner.has(e.fact))assert.equal(owner.get(e.fact),row.subject,'認定引用錯人的收據')
      }
    }
  }
  const pending=[]
  for(const [id,subject] of owner){
    if(receipts.has(id))continue
    const c=Object.values(s.cases.files).find(c=>!c.into&&c.origins.some(o=>o.fact===batch&&o.subject===subject))
    assert(c&&!terminal(c),'未取得應核對的收據便已結案 '+id)
    const a=agency(c)
    pending.push({file:c.id,subject,receipt:id,stage:c.stage,agency:a.name,power:a.power,reason:c.entries.at(-1)?.text})
  }
  return {facts:Object.keys(s.book.facts).length,edges,pieces,unchanged:raw.size,distinctReceipts:receipts.size,
    noAcquisition:pending.length,pending,receiptPieces:acquisitions,archived,states,findings}
}

function sample(opening:string,resume:boolean){
  let s:Society=JSON.parse(opening)
  const owner=new Map<string,number>()
  const begin=performance.now(),list=receipts(s)
  for(const r of list)owner.set(r.id,r.person)
  const beforeSend=performance.now()
  const {files,former}=send(s,list)
  const afterSend=performance.now(),initial=s.w.t
  const raw=new Map([batch,...owner.keys()].map(id=>[id,JSON.stringify(s.book.facts[id])]))
  for(const r of list){
    const payment=s.book.facts[r.id].payment
    assert(payment?.benefit===officer(r.person)&&payment.cents===r.cents)
    assert.equal(s.book.facts[r.id].place,regionKey(r.source))
  }
  const powers:Counts={},status:Counts={}
  for(const c of files){
    const a=agency(c)
    increment(powers,a.kind+' · '+a.power)
    increment(status,scope(s,c).status)
  }
  const cross=files.filter(c=>c.routes.some(r=>r.cross)).length
  assert(cross>0&&cross<size,'跨省和同省來件均須覆蓋')
  const firstAssignment=files.filter(c=>activeMember(s,c)).length
  const prior=performance.now(),exerciseStats=exercise(s,files,list),exerciseMs=ms(performance.now()-prior)
  const checks:Check={grants:0,personal:0,denied:0,maxDuties:0,roles:{},offices:{},projects:0}
  verify(s,owner,checks)
  const turns=[]
  let interviews=0,reopened:string|undefined,checkpointBytes=0,saveMs=0,readMs=0
  const hashes=[digest(JSON.stringify(s))]
  for(let i=1;i<=ticks;i++){
    // 分支只在中途多做一次 JSON 存讀。精確比對逐期世界摘要，不讓存讀時間混入推進樣本。
    if(i===4){
      const at=performance.now(),json=JSON.stringify(s)
      saveMs=ms(performance.now()-at)
      checkpointBytes=Buffer.byteLength(json)
      if(resume){
        const at=performance.now()
        s=JSON.parse(json)
        readMs=ms(performance.now()-at)
      }
    }
    const at=performance.now()
    const review=i===5?requestReview(s,list):undefined
    const start=performance.now()
    societyStep(s,s.w.t+1)
    const end=performance.now()
    if(i===1)interviews=discussions(s,files)
    const elapsed=ms(performance.now()-at)
    if(review){
      const c=s.cases.files[review.file]
      assert(c.origins.some(o=>o.fact===review.id)&&c.reopening,'補送未依原卷重查')
      assert.equal(JSON.stringify(c.archived!.at(-1)!.findings),review.prior,'重查改寫原認定')
      reopened=c.id
    }
    verify(s,owner,checks)
    const recused=s.cases.files[exerciseStats.recusedFile],formerFile=s.cases.files[exerciseStats.formerFile]
    assert(!teamDuty(s,recused,exerciseStats.recused))
    assert(!teamDuty(s,formerFile,exerciseStats.departedInspector))
    assert.equal(s.w.t,initial+i)
    const phases:Counts={}
    for(const id of s.cases.active)increment(phases,s.cases.files[id].stage)
    const memory=process.memoryUsage()
    turns.push({at:s.w.t,advanceMs:ms(end-start),withActionsMs:elapsed,active:s.cases.active.length,phases,
      heapBytes:memory.heapUsed,rssBytes:memory.rss})
    hashes.push(digest(JSON.stringify(s)))
  }
  const retention=verifyRetention(s,raw,owner)
  assert.equal(retention.states['合併']??0,exerciseStats.merged,'不應只因同批審計封面自動合併獨立案件')
  assert(interviews>0&&reopened&&checks.grants&&checks.denied,'未覆蓋必驗路徑')
  const slowest=turns.reduce((peak,o)=>o.advanceMs>peak.advanceMs?o:peak)
  const members=Object.values(s.cases.files).flatMap(c=>c.team?.members??[])
  const counts={people:s.w.people.length,places:regions.length,seats:s.w.seats.length,inspectors:inspectors(s).length,
    assignments:members.length,assignedPeople:new Set(members.map(m=>m.person)).size,projects:members.filter(m=>m.project).length,
    cases:s.cases.stats,activeAtEnd:s.cases.active.length,peakActive:Math.max(size,...turns.map(t=>t.active))}
  const timing={preparationMs:ms(beforeSend-begin),receiptAndAssignmentMs:ms(afterSend-beforeSend),exerciseMs,
    advance:stats(turns.map(t=>t.advanceMs)),withActions:stats(turns.map(t=>t.withActionsMs)),slowest,
    peakHeapBytes:Math.max(...turns.map(t=>t.heapBytes)),peakRssBytes:Math.max(...turns.map(t=>t.rssBytes))}
  return {hashes,counts,start:date(initial),end:date(s.w.t),timing,turns,checks,saveMs,readMs,checkpointBytes,
    intake:{separateFiles:files.length,former,cross,firstAssignment,powers,status},exercise:{...exerciseStats,interviews,reopened},
    retention}
}
function scenario(year:number){
  const {opening,startupMs}=start(year)
  const initial=sample(opening,false)
  const replay=sample(opening,true)
  assert.deepEqual(replay.hashes,initial.hashes,'續跑分支與逐期重播分歧')
  assert.deepEqual(replay.checks,initial.checks)
  const {hashes,readMs:_,...report}=initial
  return {year,seed,ticks,startupMs,openingBytes:Buffer.byteLength(opening),...report,
    replay:{equalStates:hashes.length,finalDigest:hashes.at(-1),hashes,loadMs:replay.readMs,timing:replay.timing,turns:replay.turns}}
}
// 每組逐半月推進採最鄰近上排名次。合成移送、重播及操作成本另列，不能替代瀏覽器第一幀驗收。
const report={edition,node:process.version,platform:process.platform,arch:process.arch,peoplePerBatch:size,
  method:'無玩家，封存前史至送達日。跨省合成審計，具名承辦初核談話，異動與迴避，併分案，另附新材料重查。',
  units:'半月引擎毫秒，含操作另列，記憶體為位元組。排除驗證、序列化和摘要時間。',runs:years.map(scenario)}
console.log(JSON.stringify({...report,processPeakRssKiB:process.resourceUsage().maxRSS}))
