// 一般報到，只用可操作的畫面與正式指令。選擇期間不讀品質、金流上限、暗案、證據與裁判。
// node tools/career/high-risk.ts --seed 1 --rate 9 --save .local/risk.json
// node tools/career/high-risk.ts --replay .local/risk.json
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {defaults,edition,type Action,type Decision,type Setup} from '../../packages/career/api.ts'
import {pending,parseAction,parseSetup,start,step} from '../../packages/career/game.ts'
import {me} from '../../packages/career/society.ts'
import {mayServe} from '../../packages/career/officials/model.ts'
import {dealsView} from '../../packages/career/deals.ts'
import {regionView} from '../../packages/career/leadership.ts'
import {justiceView} from '../../packages/career/justice.ts'
import {receiptLedger} from '../../packages/career/receiptLedger.ts'
import type {Game} from '../../packages/career/life.ts'
import {fingerprint} from './sample/record.ts'
import {hash} from './sample/policy.ts'

type Plan={seed:number;rate:number;staff:boolean;early:boolean;counter:boolean;later:boolean;repair:boolean;appeal:boolean;from?:number
  repay?:boolean;branch?:{at:number;actions:string}}
type Entry={t:number;action:Action}
type Route={edition:string;engine:string;plan:Plan;setup:Setup;trace:Entry[];result:ReturnType<typeof report>}
function answer(d:Decision,plan:Plan){
  const list=d.options.filter(o=>!o.disabled)
  const selected=list.find(o=>/^(retain-|archivecopy-)|-(counsel|challenge)$/.test(o.id)||
    o.id.startsWith(plan.repair?'maintain-':'continuework-')||o.id.endsWith(plan.appeal?'-appeal':'-accept'))
  const choice=selected??(d.kind==='重大卷宗'&&d.title.includes('夜班')?list[2]:undefined)??list[0]
  assert(choice,'無可用答覆 · '+d.title)
  return choice.id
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
    submit({type:'advance',ticks:plan.from!==undefined&&plan.from>t?Math.min(plan.from-t,ticks):ticks})
  }
}
function report(g:Game,trace:Entry[]){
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
  return {until:g.w.t,grade:p.grade,departure:p.departure,cause:p.death?.cause,contracts,receipts,cases,
    judgments:justiceView(g).flatMap(h=>h.rulings.map(r=>[r.date,r.kind])),count:trace.length,
    actions:hash(JSON.stringify(trace)),world:hash(JSON.stringify(g))}
}
function run(plan:Plan,prior?:Route):Route{
  const setup=parseSetup({...defaults,year:1991,seed:plan.seed,party:true,place:-1,major:'法律',
    background:'高幹子弟',difficulty:'寬鬆',married:true})
  const g=start(setup),trace:Entry[]=[]
  // 分支仍由報到起算。只讀指定日期以前的操作，不能用舊局狀態替換工程、證據或裁判。
  if(prior&&plan.branch){
    assert.equal(prior.engine,fingerprint())
    assert.equal(prior.edition,edition)
    assert.deepEqual(parseSetup(prior.setup),setup)
    assert.equal(hash(JSON.stringify(prior.trace)),plan.branch.actions)
    for(const row of prior.trace){
      if(row.t>=plan.branch.at)break
      assert.equal(g.w.t,row.t)
      const action=parseAction(row.action)
      step(g,action)
      trace.push({t:row.t,action})
    }
    assert.equal(g.w.t,plan.branch.at,'分岔點必須是原操作實際抵達的半月')
  }
  route(g,plan,trace)
  return {edition,engine:fingerprint(),plan,setup,trace,result:report(g,trace)}
}
function verify(r:Route){
  assert.equal(r.engine,fingerprint())
  assert.equal(r.edition,edition)
  assert(!r.setup.scenario&&!r.setup.route&&!r.setup.inspection&&!r.setup.trial&&!r.setup.mirror&&!r.setup.audition)
  const g=start(parseSetup(r.setup))
  for(const row of r.trace){
    assert.equal(g.w.t,row.t)
    step(g,parseAction(row.action))
  }
  assert.equal(JSON.stringify(report(g,r.trace)),JSON.stringify(r.result),'重播與原局分歧')
}
const word={type:'string'} as const,flag={type:'boolean'} as const
const {values:v}=parseArgs({options:{seed:word,rate:word,from:word,staff:flag,early:flag,counter:flag,later:flag,repair:flag,accept:flag,
  branch:word,at:word,repay:flag,save:word,replay:word}})
if(v.replay){
  const r=JSON.parse(readFileSync(v.replay,'utf8')) as Route
  verify(r)
  console.log('同版逐項重播相符',r.result.actions,r.result.world)
}else{
  const rate=Number(v.rate??9),seed=Number(v.seed??1)
  assert(rate>0&&rate<=20)
  const from=v.from===undefined?undefined:Number(v.from)
  assert(from===undefined||Number.isSafeInteger(from)&&from>=300&&from<=1260,'請指定 1991 報到後四十年內的半月期號。')
  assert((v.branch===undefined)===(v.at===undefined),'請同時指定分支原局與期別')
  const prior=v.branch?JSON.parse(readFileSync(v.branch,'utf8')) as Route:undefined
  const branch=prior?{at:Number(v.at),actions:prior.result.actions}:undefined
  if(branch)assert(Number.isSafeInteger(branch.at)&&branch.at>=300&&branch.at<1260)
  const row=run({seed,rate,from,branch,repay:!!v.repay,staff:!!v.staff,early:!!v.early,counter:!!v.counter,later:!!v.later,repair:!!v.repair,appeal:!v.accept},prior)
  if(v.save)writeFileSync(v.save,JSON.stringify(row)+'\n',{flag:'wx'})
  console.log(JSON.stringify({plan:row.plan,engine:row.engine,...row.result}))
}
