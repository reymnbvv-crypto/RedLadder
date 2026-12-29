// 逐半月重播同起點、同策略的三種難度。決策只看可見條件，候選排序只進統計。
// node tools/career/competition.ts --seed=101,202 --year=1979 --difficulty=標準 --strategy=調研,熟練,失誤
import {parseArgs} from 'node:util'
import {defaults,difficulties,origins,type Decision,type Intent,type Setup} from '../../packages/career/api.ts'
import {pending,start,step,visiting} from '../../packages/career/game.ts'
import {home,me} from '../../packages/career/society.ts'
import {boss,gradeName,trainingNeed} from '../../packages/career/officials.ts'
import {age,roll} from '../../packages/career/time.ts'
import {contactActions} from '../../packages/career/network.ts'
import {policyView} from '../../packages/career/policy.ts'
import type {Game} from '../../packages/career/life.ts'

const strategies=['調研','新手','一般','熟練','失誤','留任'] as const
type Strategy=typeof strategies[number]
type Contest={grade:number;start:number;age:number;seat:number;rank:number;solo:boolean;accepted:boolean;promoting:boolean}
type Difficulty=NonNullable<Setup['difficulty']>
type Job={year:Setup['year'];seed:number;difficulty:Difficulty;strategy:Strategy}
const active=(s:Strategy)=>s==='熟練'||s==='失誤'

function routine(g:Game,strategy:Strategy){
  const p=me(g),w=g.w,f=home(g)
  const care=g.promise>=w.t||f.harmony<45||g.energy<30
  const need=p.grade<6?trainingNeed(p,w.t,p.grade+1):0
  if(strategy==='調研')return '實地調研'
  if(strategy==='留任')return '照顧家庭'
  if(strategy==='新手')return g.energy<15?'照顧家庭':'主持工作'
  if(care)return '照顧家庭'
  if(p.training<need||active(strategy)&&p.training<12)return '進修培訓'
  return '主持工作'
}

function choose(g:Game,d:Decision,strategy:Strategy,miss:boolean){
  const options=d.options.filter(o=>!o.disabled)
  const prefer=(...ids:string[])=>ids.find(id=>options.some(o=>o.id===id))??options[0].id
  const normal=()=>{
    if(strategy==='調研'||strategy==='留任')return options[0].id
    if(strategy==='新手')return prefer('course-decline','review-pass')
    if(d.kind==='施政')return options.at(-1)!.id
    if(active(strategy)){
      const check=options.find(o=>o.id.startsWith('survey-'))
      if(check)return check.id
      const share=options.find(o=>o.id.startsWith('mandate-share-'))
      if(share)return share.id
      if(d.kind==='考察核實')return /異地|跨區/.test(d.body)?prefer('review-cross','review-file'):prefer('review-file','review-cross')
      if(options.some(o=>o.id==='move')&&home(g).harmony<55)return 'move'
    }
    return options[0].id
  }
  const plan=normal()
  if(!miss)return {plan,id:plan}
  const alternative=options.find(o=>['defer','review-pass','course-decline'].includes(o.id)&&o.id!==plan)
  const other=options.find(o=>o.id!==plan)
  return {plan,id:alternative?.id??other?.id??plan}
}

export function simulate(job:Job){
  const {strategy,seed}=job
  const g=start({...defaults,year:job.year,difficulty:job.difficulty,seed,married:true,party:true})
  const w=g.w,p=me(g)
  const mistakes:Record<string,number>={}
  const contests:Contest[]=[]
  let choices=0,visits=0,reviewed=0,missed=0,attempted=0,debt=0,low=0,unhappy=0,changes=0
  const count=(k:string)=>{mistakes[k]=(mistakes[k]??0)+1}
  // 偏差抽籤有獨立通道，沒有改寫遊戲的亂數、角色屬性、對手或結果。
  const lapse=(n:number)=>strategy==='失誤'&&roll(seed,0,w.t,7120+n,5)===0
  if(active(strategy))step(g,{type:'preference',value:'主動爭取'})
  if(strategy==='留任')step(g,{type:'preference',value:'留在本地'})
  while(!g.ended){
    if(w.t-g.joined>1500||choices>3000)throw Error('推演未結束 '+JSON.stringify(job))
    const d=pending(g)
    if(d){
      const {id,plan}=choose(g,d,strategy,lapse(choices++))
      if(plan!==id)count(d.kind)
      const o=w.offer
      if(o&&(o.kind==='提拔'||o.kind==='平調')){
        const rank=o.candidates.indexOf(p.id)+1
        if(rank<1||rank>3)throw Error('徵詢與提名不符')
        contests.push({start:o.start,age:age(p.birth,w.t),grade:w.seats[o.seat].grade,seat:o.seat,rank,
          solo:o.candidates.length===1,accepted:id==='accept',promoting:o.kind==='提拔'})
      }
      if(d.kind==='考察核實'){if(id==='review-pass')missed++;else reviewed++}
      step(g,{type:'choose',id})
      continue
    }
    const focus=routine(g,strategy)
    const schedule=(strategy==='一般'||active(strategy))&&focus==='主持工作'?
      [focus,w.t%2===0?'經營人脈':'實地調研',w.t%3===0?'照顧家庭':focus] as const:[]
    if(focus!==g.focus||g.schedule.join()!==schedule.join())step(g,{type:'plan',focus,schedule:[...schedule]})
    if(active(strategy)&&w.t%12===0&&g.energy>=20){
      const view=policyView(g)
      const topic=view.topics[0]
      const fund=view.funds.find(f=>f.id===1&&f.cost<=view.budget)??view.funds[0]
      if(!view.blocked&&topic&&fund&&view.leads.length){
        if(lapse(5001))count('錯過提案')
        else{
          step(g,{type:'policy',topic:topic.id,lead:topic.recommended??view.leads[0].id,fund:fund.id})
          attempted++
          continue
        }
      }
    }
    if((active(strategy)||strategy==='一般')&&w.t%(active(strategy)?8:24)===0&&g.energy>=35){
      const superior=boss(w,p.id)
      if(superior&&!visiting(g,superior.id)){
        const options=contactActions(g,superior.id)
        const preferred:Intent=active(strategy)&&options.some(o=>o.id==='爭取推薦'&&!o.disabled)?'爭取推薦':
          visits%2===0?'請益':'合作'
        if(lapse(5002))count('錯過接洽')
        else if(options.some(o=>o.id===preferred&&!o.disabled)){
          step(g,{type:'visit',id:superior.id,intent:preferred})
          visits++
        }
      }
    }
    const before=p.terms.length
    step(g,{type:'advance',ticks:1})
    if(p.terms.length>before)changes++
    const f=home(g)
    if(f.harmony<35)low++
    if(!f.harmony)unhappy++
    debt=Math.max(debt,f.debt)
  }
  const won=(c:Contest)=>p.terms.some(a=>a.seat===c.seat&&a.from===c.start)
  const accepted=contests.filter(c=>c.accepted),success=accepted.filter(won)
  const advancement=accepted.filter(c=>c.promoting)
  const byGrade=Array.from({length:6},(_,i)=>{
    const rows=advancement.filter(c=>c.grade===i+1)
    const promoted=rows.find(won)
    return {grade:i+1,first:rows[0]?.age??null,appointed:promoted?age(p.birth,promoted.start):null,
      attempts:rows.length,solo:rows.filter(v=>v.solo).length,firstRank:rows.filter(v=>v.rank===1).length}
  })
  const mandates=g.mandates??[]
  const works=g.works.filter(v=>v.player?.consulted)
  const daily=g.projects
  return {...job,daily:daily.length,major:works.length,subjects:new Set(works.map(v=>v.topic)).size,
    failedDaily:daily.filter(v=>v.result==='限期整改').length,failedMajor:works.filter(v=>v.pass===false).length,
    delayed:works.filter(v=>v.later===false).length,health:g.health,grade:p.grade,title:gradeName(p.grade,w.t),choices,visits,changes,
    firstListed:contests.find(c=>c.promoting)?.age??null,firstPromoted:byGrade[0].appointed,
    offers:contests.length,accepted:accepted.length,declined:contests.length-accepted.length,
    won:success.length,retries:byGrade.reduce((sum,r)=>sum+Math.max(0,r.attempts-1),0),byGrade,
    reviewed,missed,attempted,completed:mandates.filter(a=>a.status==='達標').length,
    failed:mandates.filter(a=>a.status==='未達標').length,training:p.training,
    low,unhappy,peakDebt:debt/100,mistakes}
}

const {values}=parseArgs({options:{
  seed:{type:'string',default:'101'},difficulty:{type:'string'},year:{type:'string'},strategy:{type:'string'}
}})
function selected<T extends number|string>(v:string|undefined,allowed:readonly T[]){
  if(v===undefined)return allowed
  return [...new Set(v.split(','))].map(value=>{
    const item=allowed.find(x=>String(x)===value)
    if(item===undefined)throw Error('可選範圍為 '+allowed.join('、'))
    return item
  })
}
const seeds=[...new Set(values.seed.split(',').map(Number))]
if(seeds.some(n=>!Number.isInteger(n)||n<0||n>999999))throw Error('種子必須介於 0 至 999999')
const output:ReturnType<typeof simulate>[]=[]
for(const seed of seeds)for(const year of selected(values.year,origins))for(const difficulty of selected(values.difficulty,difficulties))
  for(const strategy of selected(values.strategy,strategies)){
    const row=simulate({year,seed,difficulty,strategy})
    output.push(row)
    console.log(JSON.stringify(row))
  }
for(const difficulty of difficulties)for(const strategy of strategies){
  const rows=output.filter(r=>r.strategy===strategy&&r.difficulty===difficulty)
  if(!rows.length)continue
  const average=(key:'accepted'|'won'|'missed'|'reviewed'|'retries'|'low')=>
    +(rows.reduce((sum,r)=>sum+r[key],0)/rows.length).toFixed(1)
  console.error(JSON.stringify({difficulty,strategy,runs:rows.length,grades:Array.from({length:7},(_,i)=>rows.filter(r=>r.grade===i).length),
    accepted:average('accepted'),won:average('won'),reviewed:average('reviewed'),missed:average('missed'),retries:average('retries'),low:average('low')}))
}
