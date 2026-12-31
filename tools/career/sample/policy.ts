import {createHash} from 'node:crypto'
import {defaults,domains,type Action,type Decision,type Setup,type Orders} from '../../../packages/career/api.ts'
import {receivedFile} from '../../../packages/career/cases.ts'
import {dealsView} from '../../../packages/career/deals.ts'
import {pending,start,step,parseAction} from '../../../packages/career/game.ts'
import {initInspectionCareer,inspectionCareerView} from '../../../packages/career/inspectionCareer.ts'
import type {Game} from '../../../packages/career/life.ts'
import {detained,mayServe} from '../../../packages/career/officials/model.ts'
import {assignedFile,deskView} from '../../../packages/career/oversight.ts'
import {exitView} from '../../../packages/career/separation.ts'
import {me,newSociety,societyStep,type Society} from '../../../packages/career/society.ts'

export const routes=['清廉','涉險','長期謀利','紀檢','退休'] as const
export type Route=typeof routes[number]|'無玩家'
export type Plan={
  year:Setup['year'];seed:number;difficulty:NonNullable<Setup['difficulty']>
  route:Route;orders:Orders['人事']|'自治';years:number|'餘生'
}
export const key=(p:Plan)=>[p.year,p.seed,p.difficulty,p.route,p.orders,p.years].join('/')
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export const config=(p:Plan):Setup=>({...defaults,year:p.year,seed:p.seed,difficulty:p.difficulty,
  ...(p.route==='退休'?{age:29,sex:'女' as const,name:'沈明慧'}:{}),
  place:-1,married:true,party:true,mortality:'標準'})
export function world(p:Plan){
  if(p.route!=='無玩家')return start(config(p))
  if(p.years==='餘生')throw Error('無玩家場次請指定年數。')
  const s=newSociety(p.seed,undefined,true)
  // 1991 報到前史沿用 start 的無玩家預推。抽樣窗口及難度均從報到日開始。
  if(p.year===1991)for(let i=1;i<=300;i++)societyStep(s,i)
  s.w.difficulty=p.difficulty
  initInspectionCareer(s)
  return s
}

export type Move={at:number;action:Action;prompt?:string;file?:string;office?:{energy:number;insight:number;health:number;detail:number;contacts:number}}
type Goal={next:number;proposals:number;attempted:number;follow:boolean;desk:number}
function fileId(g:Game,id:string){
  const receipt=id.match(/^(?:right|inquiry-(?:ok|more))-(receipt-\d+)(?=-|$)/)?.[1]
  const desk=id.match(/^inspect-(docket-\d+)-/)?.[1]
  return receipt?receivedFile(g,receipt).id:desk?assignedFile(g,desk).c.id:undefined
}

// 答覆只看本次呈現且可選的選項。每次正式通知都保留一條輸入，不更改存檔中的待辦。
function reply(plan:Plan,d:Decision){
  const options=d.options.filter(o=>!o.disabled)
  if(!options.length)throw Error('沒有可答覆的選項 · '+d.kind+' '+d.title)
  const priorities=d.kind==='利益往來'?[plan.route==='長期謀利'?'yes':plan.route==='清廉'?'report':'no']:
    d.kind==='辦案'?['登記干預','整理報告','送覆核','核簽','拒絕請託']:
    d.kind==='紀律'?['review','send','challenge','appeal','counsel','ok']:
    d.kind==='健康'?['hospital','consult','rest','basic']:[]
  for(const end of priorities){
    const o=options.find(o=>o.id.endsWith('-'+end))
    if(o)return o.id
  }
  return options[0].id
}

function bargain(g:Game,p:Plan,state:Goal):Action|undefined{
  const t=g.w.t,once=p.route==='涉險'
  if(once&&state.proposals&&!state.follow)return
  const view=dealsView(g)
  const previous=view.rows.find(r=>r.open&&(!once||r.started==='本人提出')&&
    (r.actions.includes('履行')||r.actions.includes('關說')||r.actions.includes('接受')))
  if(previous){
    const mode=previous.actions.includes('履行')?'履行':previous.actions.includes('關說')?'關說':'接受'
    state.follow=mode==='接受'
    return {type:'deal',mode,id:previous.id,version:previous.version}
  }
  state.follow=false
  if(once&&state.proposals||t<state.attempted+12)return
  const offers=view.requests.filter(r=>r.route.startsWith('本人署名')||r.route.startsWith('請'))
  const request=offers.find(r=>r.route.startsWith('本人署名'))??offers[0]
  const benefit=view.forms.find(f=>f.form==='現金')?.people[0]
  const partner=view.companies[state.proposals%view.companies.length]
  if(!request||!partner||!benefit)return
  state.proposals++
  state.follow=true
  state.attempted=t
  return {type:'deal',mode:'提議',id:request.id,version:t,partner:partner.id,
    form:'現金',benefit:benefit.id,demand:'先付款',cents:view.base*(once?1:2)}
}
function inspector(g:Game,state:Goal):Action|undefined{
  const t=g.w.t,career=inspectionCareerView(g,me(g).id)
  const actions=career.options.map(o=>o.action)
  const transfer=actions.find(a=>a.mode==='轉入'||a.mode==='回歸')
  if(transfer)return transfer
  const study=actions.find(a=>a.mode==='培訓')
  if(!career.post||!career.post.qualified)return study
  if(g.energy>=3){
    const v=deskView(g)
    const file=v.files.flatMap(c=>c.options).find(o=>o.action.mode==='調閱'||o.action.mode==='會商')
    if(file)return file.action
    if(v.places.length){
      const place=v.places[state.desk++%v.places.length].place
      return {type:'oversight',mode:'提請監督',at:t,place}
    }
  }
  return study
}
function initiate(g:Game,plan:Plan,state:Goal):Action|undefined{
  const p=me(g),t=g.w.t
  if(t<state.next)return
  state.next=t+6
  if(detained(p,t)||g.visits.length>=3||g.energy<2||p.seat===null)return
  if(plan.route==='退休'&&t-p.entered>=480){
    const option=exitView(g).options.find(o=>o.action.mode==='提前退休')
    if(option&&t>=state.attempted+24){
      state.attempted=t
      return option.action
    }
  }
  if(!mayServe(p,t))return
  if(plan.route==='紀檢')return inspector(g,state)
  if(plan.route==='涉險'||plan.route==='長期謀利'){
    const action=bargain(g,plan,state)
    if(action&&state.follow)state.next=t
    return action
  }
}

// 餘生只在死亡時算完成。極限用於報錯，不能在生日到達時自動判本人死亡。
export function play(s:Society,plan:Plan,trail:Move[]){
  const from=s.w.t,until=from+24*(plan.years==='餘生'?140:plan.years)
  if(!('agenda' in s)){
    while(s.w.t<until)societyStep(s,s.w.t+1)
    return
  }
  const g=s as Game
  function submit(action:Action,prompt?:Decision){
    const a=parseAction(action),at=g.w.t
    const file=a.type==='choose'?fileId(g,a.id):a.type==='oversight'&&a.file?assignedFile(g,a.file).c.id:undefined
    const office=a.type==='advance'&&me(g).seat!==null&&mayServe(me(g),at)?
      {energy:g.energy,insight:g.insight,health:g.health,detail:g.detail.length,contacts:g.contacts.length}:undefined
    step(g,a)
    if(a.type==='advance'&&at>=g.w.t)throw Error('推進未改變日期')
    trail.push({at,action:a,...(office?{office}:{}),...(prompt?{prompt:prompt.kind}:{}),...(file?{file}:{})})
  }
  if(plan.orders!=='自治'&&plan.orders!=='重點親議')for(const area of domains)
    submit({type:'order',mode:plan.orders,area})
  const state:Goal={next:from,proposals:0,attempted:from-24,follow:false,desk:0}
  let last=from,count=0
  while(!g.ended){
    if(last!==g.w.t){last=g.w.t;count=0}
    if(++count>300)throw Error('同半月超過 300 次操作，需查核待辦。')
    const prompt=pending(g)
    if(prompt){
      const id=reply(plan,prompt)
      submit({type:'choose',id},prompt)
      if(prompt.kind==='利益往來'&&id.endsWith('-yes'))state.next=g.w.t
      continue
    }
    if(g.w.t>=until)break
    const action=initiate(g,plan,state)
    if(action){submit(action);continue}
    const dynamic=plan.route==='紀檢'||plan.route==='長期謀利'||plan.route==='涉險'&&!state.proposals||
      plan.route==='退休'&&me(g).seat!==null&&g.w.t-me(g).entered>=474
    submit({type:'advance',ticks:Math.min(until-g.w.t,dynamic?Math.max(1,state.next-g.w.t):24)})
  }
  if(plan.years==='餘生'&&!me(g).death)throw Error('餘生達到安全上限，尚未有死亡登記。')
}
