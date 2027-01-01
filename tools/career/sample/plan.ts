import {difficulties,originalDifficulties,meetingModes,origins} from '../../../packages/career/api.ts'
import {careers,routes,key,type Plan} from './policy.ts'

export type Selection={suite?:string;year?:string;seed?:string;count?:string;difficulty?:string;route?:string;years?:string;orders?:string;shard?:string}
function positive(value:string,limit:number){
  if(!/^[1-9]\d*$/.test(value)||Number(value)>limit)throw Error('超出允許範圍 1～'+limit+' · '+value)
  return Number(value)
}
function fixed<T extends string>(word:string|undefined,domain:readonly T[]){
  if(!word||word==='mixed')return
  const value=domain.find(v=>v===word)
  if(!value)throw Error('可用名稱為 '+domain.join('、')+' · '+word)
  return value
}
// 保留舊版抽樣配對順序。暢玩由 --difficulty 明選。每年代固定 100 個相同種子。每 15 個涵蓋 5 條路線 × 3 種難度，再輪替委託。
export function plans(q:Selection={}){
  if(q.seed&&q.count)throw Error('指定單一種子時不必再指定數量。')
  const [part,total,...extra]=(q.shard??'1/1').split('/').map(v=>positive(v,100000))
  if(extra.length||!total||part>total)throw Error('分片用 1/10 到 10/10。')
  const seed=q.seed?positive(q.seed,999999):undefined,count=seed?1:positive(q.count??'100',999999)
  if(total>count)throw Error('分片數不能超過每個年代的種子數。')
  const years=q.years==='life'||q.years==='餘生'?'餘生':q.years&&q.years!=='auto'?positive(q.years,120):undefined
  const difficulty=fixed(q.difficulty,difficulties)
  const suite=fixed(q.suite,['baseline','career'] as const)
  const route=fixed(q.route,[...routes,...careers,'固定首項'] as const)
  if(suite==='career'&&(q.orders||route||years==='餘生'))throw Error('完整生涯清單含自治組，指定單一路線或委託時請另開分片。')
  if(route==='無玩家'&&(years==='餘生'||q.orders))throw Error('無玩家指定年數即可，沒有餘生和委託。')
  const choice=q.orders==='paired'?'paired':fixed(q.orders,meetingModes)
  const picks:Plan[]=[]
  for(let i=Math.floor((part-1)*count/total);i<Math.floor(part*count/total);i++){
    const n=seed??i+1,idx=n-1
    for(const [k,year] of origins.entries()){
      if(q.year&&q.year!=='both'&&Number(q.year)!==year)continue
      const r=route??(suite==='career'?careers[idx%careers.length]:routes[idx%routes.length])
      const modes=r==='無玩家'?['自治'] as const:choice==='paired'?['逐案親議','委託日常'] as const:
        [choice??(suite==='career'||careers.some(c=>c===r)||r==='固定首項'?'重點親議':meetingModes[(Math.floor(idx/15)+k)%meetingModes.length])]
      for(const orders of modes)picks.push({year,seed:n,route:r,orders,
        difficulty:difficulty??originalDifficulties[(idx+k)%originalDifficulties.length],years:years??(suite==='career'||careers.some(c=>c===r&&c!=='無玩家')||r==='固定首項'?46:r==='退休'?32:15)})
    }
  }
  if(!picks.length)throw Error('年代請指定 1979、1991 或 both。')
  if(new Set(picks.map(key)).size!==picks.length)throw Error('場次重複。')
  return picks
}
