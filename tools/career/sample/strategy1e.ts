import {defaults,origins,type Action,type Decision,type Difficulty,type Intent,type Setup} from '../../../packages/career/api.ts'
import {coordination} from '../../../packages/career/directives.ts'
import {intentView} from '../../../packages/career/directory.ts'
import {pending,visiting} from '../../../packages/career/game.ts'
import {governanceView} from '../../../packages/career/governance.ts'
import type {Game} from '../../../packages/career/life.ts'
import {contactActions} from '../../../packages/career/network.ts'
import {boss,gradeName,trainingNeed} from '../../../packages/career/officials.ts'
import {needsRotation} from '../../../packages/career/officials/appointments.ts'
import {detained,mayServe} from '../../../packages/career/officials/model.ts'
import {policyView} from '../../../packages/career/policy.ts'
import {home,me} from '../../../packages/career/society.ts'
import {vitalityView} from '../../../packages/career/vitality.ts'
import {response,type Plan} from './policy.ts'

// 先封名單。只從普通基層報到，不按成敗換種子，不給策略傳入候選分數或未發生事件。
const samples:[Difficulty,number][]=[
  ['暢玩',42],['暢玩',1979],['暢玩',1991],['暢玩',2027],
  ['寬鬆',42],['寬鬆',1979],['標準',42],['寫實',42]
]
export const plans=origins.flatMap(year=>samples.map(([difficulty,seed],i)=>{
  const setup:Setup={...defaults,year,seed,difficulty,age:20,education:'大專',place:-1,party:true,mortality:'緩和'}
  const plan:Plan={year,seed,difficulty,route:'熟練遊玩',orders:'重點親議',years:'餘生'}
  return {id:year+'-'+(i+1),setup,plan}
}))

const rotate=(g:Game)=>needsRotation(g.w,me(g),g.w.t)
function reply(g:Game,d:Decision,plan:Plan,preparation:{successor?:string}){
  const p=me(g),options=d.options.filter(o=>!o.disabled)
  if(d.kind==='中央人選'){
    const details=d.facts.find(q=>q.key==='records')?.value.match(/主持完成 (\d+) 件，未成 (\d+) 件/)
    const report=options.find(o=>o.id==='congress-report')
    if(report&&(!details||Math.min(Number(details[1])*2,4)>Number(details[2])))return report.id
    if(options.some(o=>o.id==='congress-consent'))return 'congress-consent'
  }
  if(options.some(o=>o.id.startsWith('high-'))){
    const terms=g.w.leadership?.terms.filter(a=>a.person===p.id&&a.office==='總書記').length??0
    const retire=terms>=2||terms===1&&g.w.t-p.birth>=75*24
    const priority=[...(retire?['retire']:[]),'prepare','consent','run','nominate','sign','read','confirm',
      'law-wide','law-committee','law-vote','law-publish']
    for(const key of priority){
      const option=options.find(o=>o.id.startsWith('high-'+key+'-'))
      if(option)return option.id
    }
    // 保持跨次人選一致；只比較本次願意接洽且公布年齡者，不讀推演內的成功率。
    const proposals=options.map(o=>({o,mode:o.id.replace(/^high-(?:policy-\d+-)?/,'').replace(/-\d+$/,''),
      age:Number(o.detail.match(/(\d+)\s*歲/)?.[1]??100)}))
    for(const mode of ['team','flood',...(retire?['promise']:[]),'recommend']){
      const people=proposals.filter(q=>q.mode.startsWith(mode+'-')&&/^\d+$/.test(q.mode.slice(mode.length+1)))
      const chosen=people.find(q=>q.mode===mode+'-'+preparation.successor&&q.age<65)??people.sort((a,b)=>a.age-b.age)[0]
      if(chosen){
        preparation.successor=chosen.mode.slice(mode.length+1)
        return chosen.o.id
      }
    }
    for(const mode of ['receipt','plan-risk','check-inspect','check-approve','team-office','flood-self','flood-local','check-office','collective','next']){
      const chosen=proposals.find(q=>q.mode===mode)
      if(chosen)return chosen.o.id
    }
    if(options.length===1)return options[0].id
    throw Error('未列入事前方案的高層決策 '+d.title+' '+options.map(o=>o.id))
  }
  const kind=d.title.split(' · ')[0]
  if(d.kind==='組織徵詢'){
    const experience=d.facts.find(x=>x.key==='lateralExperience')?.value
    if(kind==='平調'&&!experience?.includes('可補本級輪崗')&&options.some(o=>o.id==='defer-lateral'))return 'defer-lateral'
    if((kind==='借調'&&(!rotate(g)||p.tours.some(a=>a.from>=p.inGrade))||kind==='掛職'&&(!rotate(g)||p.grade>=5))&&options.some(o=>o.id==='defer'))return 'defer'
  }
  return response(plan,d,kind,false)
}

function schedule(g:Game,election:boolean):Action|undefined{
  const p=me(g),t=g.w.t,work='主持工作',care='照顧家庭',study='進修培訓'
  const train=p.grade<8&&p.training<Math.max(18,trainingNeed(p,t,p.grade+1))
  const help=home(g).harmony<48||g.promise>=t
  const slots:Game['focus'][]=g.energy<(election?85:44)||g.exhaustion>0||g.health<85?['休養調整',care,work]:
    g.network?.pledges.length?[help?care:'實地調研',work,work]:
    help?[care,care,work]:train?[study,study,work]:
    ['實地調研',p.trust<73?'經營人脈':work,work]
  if(g.focus!==slots[0]||g.schedule.join()!==slots.join())return {type:'plan',focus:slots[0],schedule:slots}
}

function contact(g:Game,count:number):Action|undefined{
  const p=me(g),head=boss(g.w,p.id)
  const ids=new Set([...(head?[head.id]:[]),...g.contacts])
  const cycle:Intent[]=['承接要務','請益','爭取推薦','合作','請益','爭取推薦']
  const intent=cycle[count%cycle.length]
  for(const id of ids){
    if(id===g.w.spouse||visiting(g,id,intent))continue
    const list=contactActions(g,id)
    if(list.some(o=>o.id===intent&&!o.disabled))return {type:'visit',id,intent}
    if(id===head?.id&&list.some(o=>o.id==='請益'&&!o.disabled))return {type:'visit',id,intent:'請益'}
  }
}

// 只看本人待辦、任職表、已知職缺、公開日程及可選行動。中斷後沿原命令重建拜訪間隔。
export function strategy(plan:Plan){
  let aim=-1,visit=-1,local=-1,policy=-1,directive=-1,count=0,health=-1,election=-1
  const preparation:{successor?:string}={}
  return (g:Game):Action=>{
    const d=pending(g)
    if(d?.kind==='中央人選')election=g.w.t+8
    if(d)return {type:'choose',id:reply(g,d,plan,preparation)}
    const t=g.w.t,p=me(g),active=p.seat!==null&&mayServe(p,t)&&!detained(p,t)
    if(active){
      const value=rotate(g)?'爭取交流':'主動爭取'
      if(value!==g.w.preference)return {type:'preference',value}
      const routine=schedule(g,t<=election)
      if(routine)return routine
    }
    if(g.visits.length<3&&g.energy>=2&&t>=health){
      health=t+4
      const v=vitalityView(g)
      for(const mode of ['按期回診','調養復健','養成作息','安排體檢']){
        if(mode==='安排體檢'&&t-p.birth<40*24)continue
        const option=v.options.find(o=>o.action.mode===mode)
        if(option)return option.action
      }
    }
    if(active&&t>election&&g.visits.length<3&&g.energy>=38){
      if(t>=aim&&p.grade<8){
        aim=t+4
        const view=intentView(g)
        if(!view.current){
          const offers=view.options.filter(o=>!o.blocked&&o.key.startsWith('post/'))
          const target=offers.find(o=>o.detail.includes('可申報越級'))??
            offers.find(o=>o.detail.startsWith(gradeName(p.grade+1,t)))??(rotate(g)?offers[0]:undefined)
          if(target)return {type:'aim',key:target.key}
        }
      }
      if(t>=visit&&!g.course){
        visit=t+4
        const a=contact(g,count++)
        if(a)return a
      }
      if(t>=local){
        local=t+6
        const v=governanceView(g)
        const job=[...v.inspect,...v.projects,...v.annual].find(o=>!o.disabled)
        if(job)return {type:'province',key:job.id}
      }
      if(t>=policy){
        policy=t+12
        const v=policyView(g),q=v.topics.find(a=>a.recommended!==undefined)
        const fund=v.funds.find(a=>a.id===1&&a.cost+20<=v.budget)??v.funds.find(a=>a.id===0&&a.cost<=v.budget)
        if(!v.blocked&&q?.recommended!==undefined&&fund)
          return {type:'policy',topic:q.id,lead:q.recommended,fund:fund.id}
      }
      if(t>=directive){
        directive=t+24
        const proposal=coordination(g).options.find(o=>!o.disabled)
        if(proposal)return {type:'directive',key:proposal.id}
      }
    }
    return {type:'advance',ticks:active?2:24,watch:true}
  }
}
