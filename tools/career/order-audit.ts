import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {defaults,domains,meetingModes,type Orders} from '../../packages/career/api.ts'
import {officer} from '../../packages/career/events.ts'
import {parseSetup,pending,start,step} from '../../packages/career/game.ts'
import type {Game} from '../../packages/career/life.ts'
import {assignedFile,deskView} from '../../packages/career/oversight.ts'
import {inspectionPost} from '../../packages/career/inspectionCareer.ts'
import {teamDuty} from '../../packages/career/taskforce.ts'
import {detained} from '../../packages/career/officials/model.ts'
import {date,year} from '../../packages/career/time.ts'

// 每次只留一局，由同一份存檔起跑。每半月查案量，分開記錄停下的期數與同一期間所需的答覆次數。
// 例：node tools/career/order-audit.ts --year=1979 --seed=1979 --ticks=24
//     node tools/career/order-audit.ts --mirror=代付調查 --ticks=24 --area=辦案 --desk
const {values}=parseArgs({options:{
  desk:{type:'boolean'},
  year:{type:'string'},seed:{type:'string'},ticks:{type:'string',default:'24'},
  difficulty:{type:'string',default:'標準'},mirror:{type:'string'},inspection:{type:'string'},area:{type:'string'}
}})
const chosen=domains.filter(area=>values.area===undefined||area===values.area)
if(!chosen.length)throw Error('請指定人事、施政、家事、財產、企業、辦案或人際其中一項。')
const ticks=Number(values.ticks)
if(!Number.isSafeInteger(ticks)||ticks<1||ticks>2400)throw Error('期數須為 1 至 2400 之間的整數。')
const setup=parseSetup({...defaults,year:Number(values.year??(values.mirror?1991:defaults.year)),
  seed:Number(values.seed??(values.mirror?323:defaults.seed)),difficulty:values.difficulty,
  ...(values.mirror?{mirror:values.mirror}:{}),...(values.inspection?{party:true,inspection:values.inspection}:{})})
const opening=JSON.stringify(start(setup))
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const add=(table:Record<string,number>,key:string)=>{table[key]=(table[key]??0)+1}
// 同一案的承辦介面按在任授權編號，當事人介面按個人送達順序。先對回實卷再計數。
function fileId(g:Game,id:string){
  const n=id.match(/^(?:right|inquiry-(?:ok|more))-receipt-([1-9]\d*)(?=-|$)/)?.[1]
  const desk=id.match(/^inspect-(docket-\d+)-/)?.[1]
  const key=n?g.cases.notified[g.w.player!]?.[Number(n)-1]:desk?assignedFile(g,desk).c.id:undefined
  if(!key||!g.cases.files[key])throw Error('無法將本次答覆對到原案。')
  return g.cases.files[key].id
}
function simulate(mode:Orders['人事']){
  const g:Game=JSON.parse(opening),owner=g.w.player!,begin=g.w.t,end=begin+ticks
  const atStart=g.orderId,p=g.w.people[owner]
  for(const area of chosen)if(g.orders[area]!==mode)step(g,{type:'order',area,mode})
  const counts:Record<string,number>={},receipts:Record<string,number>={},byCase:Record<string,number>={}
  const desk={具資格:0,承辦中:0,僅可申請:0,無可見案源:0,可親自調閱或會商:0,卷數:0,委派:0,同卷再委派:0}
  const seen=new Set<string>(),grants=new Set<string>()
  const annual:Record<number,{推進半月:number;停點:number;本人涉案:number;承辦停點:number;職責提醒:number;答覆:number;同時承辦峰值:number}>={}
  let stops=0,answers=0,peak=0,last=g.log.length,transition=false
  for(;;){
    const row=annual[year(g.w.t)]??={推進半月:0,停點:0,本人涉案:0,承辦停點:0,職責提醒:0,答覆:0,同時承辦峰值:0}
    if(g.w.t>begin)row.推進半月++
    const duty=g.cases.active.filter(k=>teamDuty(g,g.cases.files[k],owner))
    // 含報到日與終點，只在每期首次答覆前查看一次，不替本人接案。補缺通知不反查身分。
    if(values.desk&&inspectionPost(g,owner)?.qualified){
      const v=deskView(g)
      desk.具資格++
      if(v.files.length)desk.承辦中++
      else if(v.offers.length)desk.僅可申請++
      else desk.無可見案源++
      if(v.files.some(f=>f.options.some(o=>o.action.mode==='調閱'||o.action.mode==='會商')))desk.可親自調閱或會商++
      for(const key of duty){
        const m=g.cases.files[key].team!.members.findLast(a=>a.person===owner&&a.from<=g.w.t&&a.until>g.w.t)
        if(!m)throw Error('在辦職責沒有對應的委派紀錄')
        if(grants.has(m.source))continue
        grants.add(m.source)
        if(seen.has(key))desk.同卷再委派++
        seen.add(key)
      }
    }
    row.同時承辦峰值=Math.max(duty.length,row.同時承辦峰值)
    peak=Math.max(peak,duty.length)
    const alerts=g.log.slice(last).filter(r=>r.kind==='任務提醒')
    row.職責提醒+=alerts.length
    last=g.log.length
    let stopped=transition||alerts.length>0,personal=false,deskStopped=false,n=0
    if(stopped){stops++;row.停點++}
    for(let d=pending(g);d;d=pending(g)){
      const choice=d.options.find(o=>!o.disabled)
      if(!choice||++n>200)throw Error('無法完成當期待辦，期別 '+g.w.t+'，'+d.title)
      const id=choice.id
      if(!stopped){stopped=true;stops++;row.停點++}
      if(!personal&&(d.kind==='紀律'||id.startsWith('inquiry-'))){personal=true;row.本人涉案++}
      if(!deskStopped&&d.kind==='辦案'){deskStopped=true;row.承辦停點++}
      if(d.kind==='辦案'||d.kind==='紀律')add(byCase,fileId(g,id))
      add(counts,d.kind)
      answers++
      row.答覆++
      step(g,{type:'choose',id})
    }
    if(g.ended||g.w.t>=end)break
    const employed=p.seat!==null,custody=detained(p,g.w.t),papers=g.exit.entries.length
    step(g,{type:'advance',ticks:1})
    transition=!!g.ended||employed!==(p.seat!==null)||custody!==detained(p,g.w.t)||papers!==g.exit.entries.length
  }
  for(const r of Object.values(g.book.facts)){
    if(r.at<begin||!r.actors.includes(officer(owner)))continue
    if(r.id.startsWith('delegate-')||r.kind==='委託家事'||r.kind==='委託保養')add(receipts,r.kind)
  }
  return {範圍:mode,設定異動:g.orderId-atStart,自:date(begin),至:date(g.w.t),實跑半月:g.w.t-begin,停點:stops,答覆:answers,同時承辦峰值:peak,每案答覆:byCase,答覆分類:counts,
    代辦回執:receipts,年度:annual,結束:!!g.ended,存檔摘要:hash(JSON.stringify(g)),
    ...(values.desk?{案源:{...desk,卷數:seen.size,委派:grants.size}}:{})}
}
console.log(JSON.stringify({開局:setup,開局摘要:hash(opening),期數:ticks,調整領域:chosen,
  選擇:'同一開局依序答覆第一個可用選項，包含截止期。設定異動另計。必答、職責提醒與身分轉換按半月合併為一個停點。',
  比較:meetingModes.map(simulate)},null,2))
