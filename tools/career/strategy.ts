import type {Decision} from '../../packages/career/api.ts'
import type {Game} from '../../packages/career/life.ts'
import {home,me} from '../../packages/career/society.ts'
import {trainingNeed} from '../../packages/career/officials.ts'
import dossiers from '../../data/scenarios/portfolios.json' with {type:'json'}

export const strategies=['調研','新手','一般','熟練','失誤','留任'] as const
export type Strategy=typeof strategies[number]
export const active=(s:Strategy)=>s==='熟練'||s==='失誤'

export function routine(g:Game,strategy:Strategy){
  const p=me(g),w=g.w,f=home(g)
  const care=g.promise>=w.t||f.harmony<45
  const need=p.grade<6?trainingNeed(p,w.t,p.grade+1):0
  if(strategy==='調研')return '實地調研'
  if(strategy==='留任')return '照顧家庭'
  if(strategy==='新手')return g.energy<15?'照顧家庭':'主持工作'
  if(g.energy<35||g.exhaustion>0||g.health<100)return '休養調整'
  if(care)return '照顧家庭'
  if(p.training<need||active(strategy)&&p.training<12)return '進修培訓'
  return '主持工作'
}

// 只把畫面上已核實的原文對應回卷宗選項。未查證時不讀隱患、種子或內部品質。
function daily(d:Decision,options:Decision['options']){
  const clue=d.facts.find(f=>f.label==='實地調研 · 已核實')?.value
  const priority=({id,detail}:Decision['options'][number])=>{
    const [,file,choice]=id.split('-')
    const plans=dossiers[Number(file)]?.[10]
    const finding=Array.isArray(plans)?plans[Number(choice)]?.finding:undefined
    const risk=finding&&clue?.startsWith(finding+'。')
    return (risk?-16:0)+(detail.includes('財力不足')?-8:0)+(detail.includes('不足，須加派')?-4:0)+
      (detail.includes('符合現職分工')?2:0)+(detail.includes('充足')?1:0)
  }
  return options.reduce((best,o)=>priority(o)>priority(best)?o:best).id
}

export function choose(g:Game,d:Decision,strategy:Strategy,miss:boolean){
  const options=d.options.filter(o=>!o.disabled)
  const prefer=(...ids:string[])=>ids.find(id=>options.some(o=>o.id===id))??options[0].id
  const normal=()=>{
    if(strategy==='調研'||strategy==='留任')return options[0].id
    if(strategy==='新手')return prefer('course-decline','review-pass')
    if(d.kind==='施政')return daily(d,options)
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
