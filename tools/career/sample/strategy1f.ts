import {defaults,origins,type Action,type Decision,type Setup} from '../../../packages/career/api.ts'
import {studentView} from '../../../packages/career/childSupport.ts'
import {dealsView} from '../../../packages/career/deals.ts'
import {estimate,expenses,rates} from '../../../packages/career/family.ts'
import {pending} from '../../../packages/career/game.ts'
import {holdingsView} from '../../../packages/career/holdings.ts'
import {quotation} from '../../../packages/career/housing.ts'
import type {Game} from '../../../packages/career/life.ts'
import {detained,mayServe} from '../../../packages/career/officials/model.ts'
import {home,me,town} from '../../../packages/career/society.ts'
import {inspector,recruitment,response,type Plan} from './policy.ts'
import {strategy as compete} from './strategy1e.ts'

// 每個年代內，同組共用種子和基本履歷，從公開的普通報到入口開始。編號先於實跑確定。
const roster=[
  ['清廉普通',42,'一般工作'],['清廉積極升遷',42,'熟練遊玩'],
  ['家庭優先',2027,'家庭優先'],['合法財富',2027,'一般工作'],
  ['偶發貪腐',54,'一般工作'],['長期謀利',54,'高風險謀利'],['大額高風險',54,'高風險謀利'],
  ['紀檢監察',323,'紀檢監察']
] as const
export const plans=origins.flatMap(year=>roster.map(([name,seed,route],i)=>{
  const difficulty=name==='大額高風險'?'寫實':'標準'
  const setup:Setup={...defaults,year,seed,difficulty,place:-1,party:true,married:true,mortality:'標準',
    ...(name==='紀檢監察'?{inspection:'紀檢' as const,major:'法律' as const}:{})}
  const plan:Plan={year,seed,difficulty,route,orders:'重點親議',years:'餘生'}
  return {id:year+'-'+(i+1),name,setup,plan,lifetime:name==='家庭優先'||name==='長期謀利'}
}))
export type Sample=typeof plans[number]

export function terminal(g:Game,s:Sample){
  const p=me(g)
  return !!g.ended||!s.lifetime&&p.seat===null&&!!p.departure&&['提前退休','退休','病退'].includes(p.departure.reason)
}

function residence(g:Game,preferMarket:boolean):Action|undefined{
  const f=home(g),place=town(g),t=g.w.t
  if(f.dwelling)return
  const options=expenses(f,t,place,me(g))
  for(const id of preferMarket?['home','home-large','home-unit']:['home-reform','home','home-large','home-unit']){
    if(!options.some(o=>o.id===id&&!o.disabled))continue
    if(id==='home'||id==='home-reform'){
      const {down,house}=quotation(f.spouse?f.home:place,t,id)
      if(f.cash-down<rates(t)[0]*3||f.unpaid||house.payment>estimate(me(g),f,t,place).income*.4)continue
    }
    if(id==='home-unit'&&f.residence?.kind==='寬敞公房')continue
    return {type:'spend',id}
  }
}
function support(g:Game):Action|undefined{
  const f=home(g),t=g.w.t,buffer=Math.floor(f.cash/rates(t)[0])
  for(const row of studentView(g)){
    const keys=[buffer>=18?'2':buffer>=6?'1':'0','care',...(buffer>=18?['full']:[]),'half','loan','refuse']
    for(const key of keys){
      const option=row.options.find(o=>o.id.endsWith('-'+key)&&!o.disabled)
      if(option)return {type:'spend',id:option.id}
    }
  }
}
function safeInvestment(g:Game):Action|undefined{
  const f=home(g),t=g.w.t,[base]=rates(t),own=f.arrangement!.own
  if(f.unpaid||f.cash<3*base){
    if(own>base)return {type:'finance',mode:'轉入家計',cents:Math.min(own-base,base*3)}
    return
  }
  const bond=holdingsView(g).quotes.find(q=>q.name==='國債')
  if(bond&&f.cash>=bond.price*100+12*base){
    const offer=bond.choices.find(c=>c.action.account==='共同'&&!c.disabled)
    if(offer)return offer.action
  }
  if(own>2*base)return {type:'finance',mode:'定存',cents:Math.min(own-base,1_000_000_000)}
}

export function strategy(s:Sample){
  const {name,plan}=s,once=name==='偶發貪腐',large=name==='大額高風險',persistent=large||name==='長期謀利'
  const seek=persistent||once,ambitious=persistent||name==='清廉積極升遷'
  const active=compete({...plan,route:'熟練遊玩'})
  const desk={desk:0}
  let housing=-1,school=-1,invest=-1,saving=-1,inspect=-1,invited=-1,offer=-1,check=-1,number=0,committed=false
  function answer(g:Game,d:Decision):Action{
    if(d.kind==='利益往來'){
      const risk=seek&&(!once||!committed)
      const id=response({...plan,route:risk?'高風險謀利':'一般工作'},d)
      if(id.endsWith('-yes')||id.endsWith('-tacit')||id.endsWith('-receive'))committed=true
      check=-1
      return {type:'choose',id}
    }
    if(ambitious||d.kind==='中央人選'||d.options.some(o=>o.id.startsWith('high-')))return active(g)
    return {type:'choose',id:response(plan,d,g.w.offer?.kind)}
  }
  function solicit(g:Game):Action|undefined{
    const t=g.w.t
    if(t<check)return
    check=t+2
    const v=dealsView(g)
    for(const mode of ['履行','關說','接受'] as const){
      const row=v.rows.find(r=>r.open&&r.actions.includes(mode)&&(mode!=='接受'||!once||!committed))
      if(!row)continue
      if(mode==='接受')committed=true
      check=t
      return {type:'deal',mode,id:row.id,version:row.version}
    }
    if(t<offer||once&&(committed||number>0))return
    const req=v.requests.find(q=>q.route.startsWith('本人署名'))??v.requests.find(q=>q.route.startsWith('請'))
    const who=v.forms.find(q=>q.form==='現金')?.people[0]
    const partner=v.companies.find(o=>o.id===req?.contract?.id)??v.companies[number%v.companies.length]
    if(!req||!partner||!who)return
    offer=t+(large?6:12)
    number++
    return {type:'deal',mode:'提議',id:req.id,version:t,form:'現金',partner:partner.id,
      benefit:who.id,demand:'先付款',cents:v.base*(large?24:once?1:2)}
  }
  return (g:Game):Action=>{
    const d=pending(g)
    // 本人提出後，對方可能直接允諾，無須自己再按一次「接受」。
    if(once&&!committed&&(number>0||d?.kind==='利益往來'))committed=dealsView(g).rows.some(r=>r.agreed)
    if(d)return answer(g,d)
    const p=me(g),t=g.w.t,f=home(g),free=g.visits.length<3&&g.energy>=2&&!detained(p,t)
    const service=p.seat!==null&&mayServe(p,t)&&!detained(p,t)
    if(service&&free&&name==='紀檢監察'){
      if(g.inspectionCareer?.invited===t&&invited!==t){
        invited=t
        const a=recruitment(g).apply
        if(a)return a
      }
      if(t>=inspect){
        inspect=t+6
        const duty=inspector(g,desk)
        if(duty)return duty
      }
    }
    if(service&&free&&seek){
      const a=solicit(g)
      if(a)return a
    }
    if(service&&t>=housing){
      housing=t+12
      const a=residence(g,name==='合法財富'||large)
      if(a)return a
    }
    if(service&&name==='家庭優先'&&t>=school){
      school=t+6
      const a=support(g)
      if(a)return a
    }
    if(service&&name==='合法財富'){
      if(t>=saving){
        saving=t+24
        if(f.budget!=='節儉')return {type:'budget',budget:'節儉'}
      }
      if(free&&t>=invest){
        invest=t+24
        const a=safeInvestment(g)
        if(a)return a
      }
    }
    if(ambitious){
      const a=active(g)
      if(a.type!=='advance')return a
    }else if(service){
      const care=name==='家庭優先'||f.harmony<45||g.promise>=t
      const slots:Game['focus'][]=g.energy<36||g.health<85||g.exhaustion>0?['休養調整','照顧家庭','實地調研']:
        care?['照顧家庭','照顧家庭','主持工作']:['主持工作','實地調研','照顧家庭']
      if(g.focus!==slots[0]||g.schedule.join()!==slots.join())return {type:'plan',focus:slots[0],schedule:slots}
    }
    return {type:'advance',ticks:1}
  }
}
