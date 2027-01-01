import {parentPort,Worker,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {newSociety,societyStep} from '../../packages/career/society.ts'
import {initInspectionCareer} from '../../packages/career/inspectionCareer.ts'
import {coalition} from '../../packages/career/network.ts'
import {age,date} from '../../packages/career/time.ts'
import {holder,reconcileActing,placeName,gradeName,places,local,regionKey,type OfficeWorld,type Seat} from '../../packages/career/officials.ts'
import {gzipSync} from 'node:zlib'
import {checkPost,checkRelease,type Handover} from './tenure-audit.ts'

type Report=ReturnType<typeof simulate>
const percentile=(v:number[],p:number)=>v.length?v.slice().sort((a,b)=>a-b)[Math.ceil(v.length*p)-1]:0
const stresses=['專業外流','鄰縣爭人','機關合併','多人受限'] as const
type Stress=boolean|typeof stresses[number]
type Shock={out:number;closed:number;affected:number;after:number}
// 合併後舊席仍可查閱，新增職位也須具備獨立的地區與職位鍵。建制變動當期即核對。
function auditKeys(w:OfficeWorld){
  const keys=new Set<string>()
  for(const s of w.seats){
    if(!s.key?.startsWith(regionKey(s.place)+'/')||keys.has(s.key))throw Error('職位識別碼不符或重複 '+s.id)
    keys.add(s.key)
  }
}
function audit(w:OfficeWorld,shock?:Shock){
  const handovers:Handover[]=[]
  // 撤職、候任、死亡和再任都可能改變在職人數，不能把所有離席都歸為退休。
  let absent=0,transferred=0
  for(const p of w.people){
    if(p.seat===null){
      absent++
      if(!p.departure&&!p.awaitingPost)transferred++
      if(p.terms.at(-1)?.to===undefined)throw Error('離任缺任期終點 '+p.id)
    }else if(w.seats[p.seat]?.person!==p.id||p.death)throw Error('席位未對應在世本人 '+p.id)
  }
  const active=w.people.length-absent,filled=w.seats.length-w.pending.length-(shock?.closed??0)
  if(transferred!==(shock?.out??0)||w.totals.hired!==w.people.length||w.totals.retired>absent||active!==filled){
    // 久缺續查可能跨過原觀察終點，仍要能找回失去任期或待職依據的人。
    const away=w.people.filter(p=>p.seat===null&&!p.departure&&!p.awaitingPost).map(p=>p.id)
    throw Error('在職人數不守恆 '+date(w.t)+' '+JSON.stringify({active,filled,absent,retired:w.totals.retired,
      hired:w.totals.hired,people:w.people.length,expectedOut:shock?.out??0,away}))
  }
  let empty=0
  const acting=new Set<number>(),reserved=new Set<number>()
  for(const s of w.seats){
    if(s.closedAt!==undefined){
      if(s.person!==null||s.opening||holder(w,s))throw Error('已合併的舊席仍有人事活動')
      continue
    }
    if(s.person===null){
      empty++
      const o=s.opening
      if(!o||o.agent!==null&&(!holder(w,s)||acting.has(o.agent)))throw Error('出缺、代理期限有誤 '+s.id)
      if(o.agent!==null)acting.add(o.agent)
      for(const row of o.contest?.candidates??[]){
        if(reserved.has(row.id))throw Error('同時被兩席占用 '+row.id)
        reserved.add(row.id)
      }
    }else{
      const handover=checkPost(w,s)
      if(handover)handovers.push(handover)
    }
  }
  if(w.pending.length!==empty)throw Error('重複出缺')
  return handovers
}
// 隔離的壓力世界。只在開始時注入一次衝擊，不改出生、級別、任職資格或一般補缺次序。
// 調出按淨流出另計，不列退休。合併後舊編號只能查前史，新缺循同一提名程序。
function inject(w:OfficeWorld,kind:Exclude<Stress,boolean>):Shock{
  const t=w.t
  const near=new Set(places.slice(0,3).map(p=>p.id))
  const limited=new Set(places.slice(0,9).map(p=>p.id))
  const shock:Shock={out:0,closed:0,affected:0,after:0}
  function depart(s:Seat){
    const p=w.people[s.person!]
    const term=p.terms.at(-1)!
    if(term.seat!==s.id||term.to!==undefined||term.from>=t)throw Error('外流前提無效')
    term.to=t
    p.seat=s.person=null
    s.opening={since:t,previous:p.id,next:t+1,agent:null,expires:t+6}
    w.pending.push(s.id)
    shock.affected++;shock.out++
  }
  const settled=w.seats.filter(s=>s.person!==null&&w.people[s.person].terms.at(-1)!.from<t)
  if(kind==='專業外流'){
    for(const s of settled)if(w.people[s.person!].field==='工業'&&local(s.place))depart(s)
  }else if(kind==='鄰縣爭人'){
    for(const s of settled)if(near.has(s.place)&&s.grade>=2)depart(s)
  }else if(kind==='多人受限'){
    for(const s of settled)if(s.grade>=3&&limited.has(s.place)){
      w.people[s.person!].discipline=t+48
      shock.affected++
    }
    shock.after=48
  }else{
    for(const {id:place} of places){
      const pair=settled.filter(s=>s.place===place&&s.grade===2&&['工業','商業'].includes(s.field))
      if(pair.length!==2)continue
      for(const s of pair){
        depart(s)
        w.pending.pop()
        delete s.opening
        s.closedAt=t
        shock.closed++
      }
      const id=w.seats.length,field='工業',title='縣工商部門主任'
      const key=[regionKey(place),field,title,1].join('/')
      w.seats.push({id,key,place,field,title,grade:2,chief:false,person:null,
        opening:{since:t,next:t+1,agent:null,expires:t+6}})
      w.pending.push(id)
    }
  }
  reconcileActing(w)
  auditKeys(w)
  if(!shock.affected)throw Error('壓力未觸發 '+kind)
  return shock
}
function simulate(seed:number,start:number,stress:Stress){
  const begin=performance.now()
  const stop=start?1500:1344
  let s=newSociety(seed,undefined,!process.argv.includes('--pilot'))
  // 1991 年直開使用相同的前史。驗證計時前重讀完整開局。
  for(let t=1;t<=start;t++)societyStep(s,t)
  if(start)s=JSON.parse(JSON.stringify(s))
  const w=s.w
  // 與完整無玩家抽樣一致。直開前史仍按原口徑，報到當期才啟用專業分工。
  if(w.national){
    w.difficulty='標準'
    initInspectionCareer(s)
  }
  auditKeys(w)
  const base={...w.totals},previous=base.vacancies.length
  const before={...w.council!.counts}
  let prior=new Set<string>(),formed=0,dissolved=0,peak=0
  const flags:Record<string,number>={}
  const long=new Set<number>()
  const grades=new Set<string>()
  let peakWorks=0,peakHandovers=0
  let longest=0
  const inspectionGaps=new Map<number,{seat:number;key:string;since:number;elapsed:number}>()
  let maxOpen=0,pressure=0,restored:number|null=null
  let shock:Shock|undefined
  const handovers:Handover[]=[]
  let pending:Handover[]=[]
  const periods:number[]=[]
  for(let t=start+1;t<=stop;t++){
    try{
      if(stress===true&&t===start+24){
        w.suspendHiringUntil=t+72
        for(const p of w.people)if(p.seat!==null&&p.retire>t+24&&p.retire<t+82){
          p.retire=t+12
          ;(w.departures[p.retire]??=[]).push(p.id)
        }
      }
      const tick=performance.now()
      societyStep(s,t)
      periods.push(performance.now()-tick)
      if(typeof stress==='string'&&t===start+120)shock=inject(w,stress)
      for(const row of pending)checkRelease(w,row)
      pending=audit(w,shock)
      handovers.push(...pending)
      if(t%6===0){
        const sites=new Map<number,Set<number>>()
        let changes=0
        for(const v of s.works){
          if(v.transfers?.at(-1)?.[0]===t)changes++
          if(v.done)continue
          if(!w.people[v.author]||!w.people[v.chair]||v.progress<0||v.progress>100||v.end<=t)
            throw Error('地方專案原議或工期失效')
          const ids=sites.get(v.place)??new Set<number>()
          if(ids.has(v.topic))throw Error('同地重複立案')
          ids.add(v.topic);sites.set(v.place,ids)
        }
        peakWorks=Math.max(peakWorks,[...sites.values()].reduce((n,x)=>n+x.size,0))
        peakHandovers=Math.max(peakHandovers,changes)
        for(const q of s.locals)if(Object.keys(q).length!==8||Object.values(q).some(x=>!Number.isInteger(x)||x<0||x>100))
          throw Error('地方指標超出範圍')
      }
      if(t%24===0){
        // 每年只檢視有往來的方向。重組後再次出現也算一次，不能當成派系人數。
        const active=new Set<string>()
        for(const [from,people] of Object.entries(s.network?.help??{}))
          for(const to of Object.keys(people))if(coalition(s,+to,+from))active.add(from+'-'+to)
        if(t>start+24){
          for(const key of active)if(!prior.has(key))formed++
          for(const key of prior)if(!active.has(key))dissolved++
        }
        prior=active
        peak=Math.max(peak,active.size)
      }
      if(t%6===0){
        maxOpen=Math.max(w.pending.length,maxOpen)
        pressure=Math.max(pressure,w.supply.demand-w.supply.matched)
        for(const [key,v] of Object.entries(w.shortage))if(v===4){
          const [place,grade]=key.split('-').map(Number)
          const label=placeName(place,t)+' '+gradeName(grade,t)
          flags[label]=(flags[label]||0)+1
        }
        if(stress===true&&t>=start+96&&restored===null&&w.pending.length<40)restored=t-start-96
        if(shock&&t>start+120&&t>=start+120+shock.after&&restored===null&&w.pending.length<40&&w.supply.matched===w.supply.demand)
          restored=t-start-120-shock.after
      }
      for(const id of w.pending){
        const elapsed=t-w.seats[id].opening!.since
        longest=Math.max(longest,elapsed)
        const seat=w.seats[id]
        if(seat.grade===3&&(seat.agency==='discipline'||seat.agency==='supervision')&&
          elapsed>(inspectionGaps.get(id)?.elapsed??-1))
          inspectionGaps.set(id,{seat:id,key:seat.key??String(id),since:seat.opening!.since,elapsed})
        if(elapsed>=24){long.add(id);grades.add(gradeName(w.seats[id].grade,t))}
      }
    }catch(e){throw Error('種子 '+seed+' '+date(t)+' '+String(e))}
  }
  let live=0
  const ages=[0,0,0,0,0]
  for(const p of w.people){
    if(!s.families[p.id])throw Error('缺家庭 '+p.id)
    if(p.seat===null)continue
    live++
    ages[Math.min(4,Math.max(0,Math.floor(age(p.birth,stop)/10)-2))]++
  }
  const endLong=w.pending.filter(i=>stop-w.seats[i].opening!.since>=24)
  const recover:{seat:number;after:number|null}[]=[]
  if(endLong.length||pending.length){
    const continuation=structuredClone(s)
    for(const seat of endLong)recover.push({seat,after:null})
    for(let extra=1;extra<=120&&(pending.length||recover.some(q=>q.after===null));extra++){
      societyStep(continuation,stop+extra)
      for(const row of pending)checkRelease(continuation.w,row)
      pending=audit(continuation.w,shock)
      for(const row of recover)if(row.after===null&&continuation.w.seats[row.seat].person!==null)row.after=extra
    }
  }
  const vacancies=w.totals.vacancies.slice(previous)
  const counts=w.council!.counts
  const meetings=Object.fromEntries(Object.entries(counts).map(([k,n])=>[k,n-before[k as keyof typeof counts]]))
  const works={total:s.works.length,complete:s.works.filter(v=>v.done).length,passed:s.works.filter(v=>v.pass).length,
    continued:s.works.filter(v=>v.transfers?.length).length,reviewed:s.works.filter(v=>v.later!==undefined).length,peakWorks,peakHandovers}
  return {seed,start,stop,stress,shock,live,ages,meetings,works,alliances:{peak,formed,dissolved,active:prior.size},people:w.people.length,retired:w.totals.retired-base.retired,
    promoted:w.totals.promoted-base.promoted,arrivals:w.totals.hired-base.hired,across:w.totals.crossed-base.crossed,
    gapAlerts:w.totals.gaps-base.gaps,flags,pressure,restored,maxOpen,open:w.pending.length,handovers,
    long:[...long],grades:[...grades],longest,endLong,recover,inspectionGaps:[...inspectionGaps.values()],
    median:percentile(vacancies,.5),p95:percentile(vacancies,.95),worst:percentile(vacancies,1),
    maxActing:w.totals.maxActing,tickP95:+percentile(periods,.95).toFixed(2),ms:Math.round(performance.now()-begin),
    bytes:seed===1&&typeof stress!=='string'?gzipSync(JSON.stringify(s)).byteLength:0}
}
if(parentPort){
  const {first,count,stride}=workerData
  for(let seed=first;seed<=count;seed+=stride)for(const start of [0,300])parentPort.postMessage(simulate(seed,start,false))
}else if(process.argv.includes('--stress')){
  for(const start of [0,300])for(const stress of stresses){
    const {long,...report}=simulate(1,start,stress)
    console.log(JSON.stringify({...report,longCount:long.length}))
  }
}else{
  const count=Number(process.argv[2]??1)
  if(!Number.isInteger(count)||count<1||count>1000)throw Error('指定每個年代的種子數，範圍 1…1000')
  const stride=Math.min(3,count,availableParallelism())
  const results:Report[]=[]
  const workers=Array.from({length:stride},(_,i)=>new Promise<void>((resolve,reject)=>{
    const child=new Worker(new URL(import.meta.url),{workerData:{first:i+1,stride,count}})
    child.on('message',(r:Report)=>{
      results.push(r)
      if(count<=2||process.argv.includes('--detail'))console.log(JSON.stringify(r))
      if(results.length%10===0)console.error('已驗 '+results.length+' / '+count*2)
    })
    child.on('error',reject)
    child.on('exit',code=>code?reject(Error('推演中斷 '+code)):resolve())
  }))
  await Promise.all(workers)
  for(const start of [0,300]){
    const runs=results.filter(r=>r.start===start)
    if(runs.length!==count)throw Error('未完成全部種子')
    const range=(get:(r:Report)=>number)=>[Math.min(...runs.map(get)),Math.max(...runs.map(get))]
    const flags:Record<string,number>={}
    for(const r of runs)for(const [key,v] of Object.entries(r.flags))flags[key]=(flags[key]??0)+v
    console.log(JSON.stringify({origin:date(start),seeds:count,live:range(r=>r.live),people:range(r=>r.people),
      ageBands:[0,1,2,3,4].map(i=>range(r=>r.ages[i])),open:range(r=>r.open),worst:range(r=>r.worst),
      vacanciesMedian:range(r=>r.median),vacanciesP95:range(r=>r.p95),promotions:range(r=>r.promoted),across:range(r=>r.across),
      overYear:runs.filter(r=>r.long.length).length,levels:[...new Set(runs.flatMap(r=>r.grades))],
      unfilledLong:runs.filter(r=>r.endLong.length).length,followUp:runs.flatMap(r=>r.recover.map(a=>({seed:r.seed,...a}))),maxWaiting:range(r=>r.longest),gapAlerts:range(r=>r.gapAlerts),
      gaps:Object.entries(flags).sort((a,b)=>b[1]-a[1]).slice(0,5),maxActing:range(r=>r.maxActing),
      decisions:range(r=>r.meetings.heard),changed:range(r=>r.meetings.changed),delayed:range(r=>r.meetings.delayed),
      deals:range(r=>r.meetings.deals),kept:range(r=>r.meetings.kept),broken:range(r=>r.meetings.broken),swaps:range(r=>r.meetings.swaps),
      formed:range(r=>r.alliances.formed),dissolved:range(r=>r.alliances.dissolved),
      seedOneGzip:runs.find(r=>r.seed===1)?.bytes,tickP95:range(r=>r.tickP95),durationMs:range(r=>r.ms)}))
    console.log(JSON.stringify(simulate(1,start,true)))
  }
}
