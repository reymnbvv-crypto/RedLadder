import policy from '../../data/scenarios/eldercare.json' with {type:'json'}
import living from '../../data/scenarios/livelihood.json' with {type:'json'}
import type {Setup} from './api.ts'
import type {Kin} from './kin.ts'
import {age,roll,year} from './time.ts'

export type Elder={
  role:'父親'|'母親';birth:number;track:keyof typeof policy.benefits;origin:number
  treatment?:{at:number;start:number;until:number;kind:number;plan?:CarePlan}
}
export const plans={
  care:'親自輪班','care-pair':'配偶分工','care-home':'接來同住','care-kin':'手足輪班',
  'care-local':'在原居地照護',nurse:'聘請看護'
}
export type CarePlan=keyof typeof plans

// 親屬退休後保留原職業類別，不能因改記「退休」而喪失既有的保障。
export function track(k:Kin,background:Setup['background']):Elder['track']{
  if(k.job==='退休'&&k.role==='父親')
    return ({工農家庭:'農戶',知識分子:'教職',基層幹部:'公職',高幹子弟:'公職',經商家庭:'自營'} as const)[background]
  return k.job==='務農'?'農戶':k.job==='店務'?'自營':k.job.includes('教師')?'教職':k.job.includes('幹部')?'公職':'職工'
}
export function benefits(e:Elder,t:number){
  const rows=policy.benefits[e.track]
  const [,coverage,pension,support]=rows.findLast(r=>r[0]<=year(t))??rows[0]
  return {coverage,pension,support}
}
export function upkeep(e:Elder,t:number,living:number){
  const years=age(e.birth,t)
  // 家庭購買補給及代繳費用，並非另入家屬私帳的贈與。
  return Math.round(living*(years<60?5:benefits(e,t).support+(years>=75?3:0))/100)
}
export const episode=(kind:number)=>policy.episodes[kind]
const risk=(e:Elder,t:number)=>policy.ageBands.findLast(row=>row[0]<=age(e.birth,t))!

export function onset(e:Elder,t:number,seed:number,id:number){
  const draw=roll(seed,id,t,1251,100)
  const kind=risk(e,t).slice(2).findIndex(bound=>draw<bound)
  // 從下一次尚未結算的月底起，完整計收約定月份。
  const start=t+1+t%2
  return {kind,at:t,start,until:start+episode(kind).months*2}
}

export function nextVisit(e:Elder,t:number,seed:number,id:number){
  const months=risk(e,t)[1]+roll(seed,id,t,1252,19)
  return Math.max(t+2*months,e.treatment!.until)
}

// 分擔僅可動用各人當下可付的餘額。保留日用，手足無力或不願時由共同帳承擔餘款。
export function medicalBill(e:Elder,t:number,base:number,living:number,patient?:Kin,sibling?:Kin){
  const total=Math.round(base*episode(e.treatment!.kind).bill)
  const insured=Math.round(total*benefits(e,t).coverage/100)
  const own=Math.min(Math.max(0,(patient?.cash??0)-living*2),Math.round((total-insured)*.25))
  const other=sibling&&sibling.dead===undefined&&sibling.trust>=50&&age(sibling.birth,t)>=22?
    Math.min(Math.max(0,sibling.cash-living*2),Math.round((total-insured-own)*.25)):0
  return {total,insured,own,other,joint:total-insured-own-other}
}
export function nursingCost(e:Elder,t:number,base:number,place:number,choice=e.treatment?.plan){
  const r=e.treatment
  // 上半月試算用本月月底，首筆新安排可以立即看見下次月結費用。
  const close=t%2?t:t+1
  if(!r||!choice||close>=r.until)return 0
  const basic=episode(r.kind).monthly
  // 半年輪班或已預付看護結束，仍需照護的長輩改由當地接手。已接來的留在同住地。
  const fee=choice==='care-home'?.08:choice==='care-local'||close>=r.start+living.care.periods?.21:
    choice==='care'&&e.origin!==place?.06:choice==='care-kin'?.04:0
  return Math.round(base*(basic+fee))
}

const tracks=Object.keys(policy.benefits) as Elder['track'][]
// 沒有具名親屬帳的自治家庭只保留正在進行的療程。同一父母的年齡與保障不因下次發病重抽。
export function autonomousEpisode(id:number,birth:number,place:number,t:number,seed:number):Elder{
  const i=roll(seed,id,t,1250,2)
  const years=(i===0?25:23)+roll(seed,id,birth,757+i,4)
  const track=tracks[roll(seed,id,birth,1253+i,tracks.length)]
  const e:Elder={role:i===0?'父親':'母親',birth:birth-years*24,track,origin:place}
  e.treatment={...onset(e,t,seed,id),plan:'care-local'}
  return e
}
