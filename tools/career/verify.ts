import {parentPort,Worker,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {newSociety,societyStep} from '../../packages/career/society.ts'
import {age,date} from '../../packages/career/time.ts'
import {placeName,gradeName,type OfficeWorld} from '../../packages/career/officials.ts'
import {gzipSync} from 'node:zlib'

type Report=ReturnType<typeof simulate>
const percentile=(v:number[],p:number)=>v.length?v.slice().sort((a,b)=>a-b)[Math.ceil(v.length*p)-1]:0
function audit(w:OfficeWorld){
  if(w.totals.hired-w.totals.retired!==w.seats.length-w.pending.length)throw Error('在職人數不守恆')
  let empty=0
  for(const s of w.seats){
    if(s.person===null){
      empty++
      if(!s.opening||s.opening.agent!==null&&s.opening.expires<=w.t)throw Error('出缺、代理期限有誤 '+s.id)
    }else{
      const p=w.people[s.person]
      if(s.opening||p.seat!==s.id||p.retire<=w.t||p.grade!==s.grade||p.terms.at(-1)?.seat!==s.id)
        throw Error('任職、席次或退離不符 '+s.id)
    }
  }
  if(w.pending.length!==empty)throw Error('重複出缺')
}
function simulate(seed:number,start:number,stress:boolean){
  const begin=performance.now()
  const stop=start?1500:1344
  let s=newSociety(seed)
  // 1991 年直開使用相同的前史。驗證計時前重讀完整開局。
  for(let t=1;t<=start;t++)societyStep(s,t)
  if(start)s=JSON.parse(JSON.stringify(s))
  const w=s.w
  const base={...w.totals},previous=base.vacancies.length
  const flags:Record<string,number>={}
  const long=new Set<number>()
  const grades=new Set<string>()
  let longest=0
  let maxOpen=0,pressure=0,restored:number|null=null
  const periods:number[]=[]
  for(let t=start+1;t<=stop;t++){
    try{
      if(stress&&t===start+24){
        w.suspendHiringUntil=t+72
        for(const p of w.people)if(p.seat!==null&&p.retire>t+24&&p.retire<t+82){
          p.retire=t+12
          ;(w.departures[p.retire]??=[]).push(p.id)
        }
      }
      const tick=performance.now()
      societyStep(s,t)
      periods.push(performance.now()-tick)
      audit(w)
      if(t%6===0){
        maxOpen=Math.max(w.pending.length,maxOpen)
        pressure=Math.max(pressure,w.supply.demand-w.supply.matched)
        for(const [key,v] of Object.entries(w.shortage))if(v===4){
          const [place,grade]=key.split('-').map(Number)
          const label=placeName(place,t)+' '+gradeName(grade,t)
          flags[label]=(flags[label]||0)+1
        }
        if(stress&&t>=start+96&&restored===null&&w.pending.length<40)restored=t-start-96
      }
      for(const id of w.pending){
        const elapsed=t-w.seats[id].opening!.since
        longest=Math.max(longest,elapsed)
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
  const vacancies=w.totals.vacancies.slice(previous)
  return {seed,start,stop,stress,live,ages,people:w.people.length,retired:w.totals.retired-base.retired,
    promoted:w.totals.promoted-base.promoted,arrivals:w.totals.hired-base.hired,across:w.totals.crossed-base.crossed,
    gapAlerts:w.totals.gaps-base.gaps,flags,pressure,restored,maxOpen,open:w.pending.length,
    long:[...long],grades:[...grades],longest,endLong:w.pending.filter(i=>stop-w.seats[i].opening!.since>=24),
    median:percentile(vacancies,.5),p95:percentile(vacancies,.95),worst:percentile(vacancies,1),
    maxActing:w.totals.maxActing,tickP95:+percentile(periods,.95).toFixed(2),ms:Math.round(performance.now()-begin),
    bytes:seed===1?gzipSync(JSON.stringify(s)).byteLength:0}
}
if(parentPort){
  const {first,count,stride}=workerData
  for(let seed=first;seed<=count;seed+=stride)for(const start of [0,300])parentPort.postMessage(simulate(seed,start,false))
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
      unfilledLong:runs.filter(r=>r.endLong.length).length,maxWaiting:range(r=>r.longest),gapAlerts:range(r=>r.gapAlerts),
      gaps:Object.entries(flags).sort((a,b)=>b[1]-a[1]).slice(0,5),maxActing:range(r=>r.maxActing),
      seedOneGzip:runs.find(r=>r.seed===1)?.bytes,tickP95:range(r=>r.tickP95),durationMs:range(r=>r.ms)}))
    console.log(JSON.stringify(simulate(1,start,true)))
  }
}
