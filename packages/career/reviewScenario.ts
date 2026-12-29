// 考察補件試玩只預設同批接任角色與財政專項原件，徵詢、核實、投票和交接走正常程序。
import {note,type Game} from './life.ts'
import {recordTie} from './network.ts'
import {boss,eligibility,holder,index,placeName,recordResult,title,type Contest,type OfficeWorld,type Person,type Seat} from './officials.ts'
import {evaluate,sponsor} from './officials/appointments.ts'
import {me} from './society.ts'

export function reviewRoster(w:OfficeWorld,skip:Set<number>){
  const free=(s:Seat)=>{
    const p=holder(w,s,false)
    return p&&!skip.has(p.id)&&p.retire>w.t+48&&p.terms.at(-1)!.from<w.t
  }
  const seats=index(w).byGrade
  const target=seats[4].find(s=>s.title==='財政部門正職'&&free(s))
  if(!target)throw Error('沒有可安排交接的財政部門正職。')
  const pool=seats[3].filter(free).map(s=>w.people[s.person!]).filter(p=>
    (p.field==='財政'||w.seats[p.seat!].field==='財政')&&!p.terms.some(x=>w.seats[x.seat].chief)&&
    sponsor(w,p,w.t)===null&&!eligibility(w,p.id,target.id,w.t+2))
  if(pool.length<3)throw Error('財政補件試玩未找到三位合資格的副處幹部。')
  return {role:w.seats[pool[0].seat!],target,pool}
}
export function reviewCase(g:Game,skip:Set<number>,opening:(g:Game,s:Seat,skip:Set<number>,people:Person[])=>Contest){
  const {w}=g,{target,pool}=reviewRoster(w,skip),p=me(g),superior=boss(w,p.id)
  const text='接手'+placeName(w.seats[p.seat!].place,w.t)+' '+title(w.seats[p.seat!],w.t)+'。'+
    '近三次協辦財政專項均完成驗收，原卷可以核對實際分工。'
  note(g,'考察補件',text,superior?.id)
  if(superior)recordTie(g,superior.id,'共事','已向'+superior.name+'報告專項協辦情況。')
  p.results=[]
  p.achievements=p.achievements?.filter(([at])=>at<=w.t-72)
  for(const offset of [12,8,3])recordResult(p,w.t-offset,'財政',true,false)
  const ranked=pool.map(person=>({person,score:evaluate(w,person,target,w.t,'對口實績').score}))
    .sort((a,b)=>b.score-a.score||a.person.id-b.person.id)
  const batch=ranked.slice(0,3).map(r=>r.person)
  if(!batch.includes(p))throw Error('考察補件情境的副處幹部未入圍。')
  opening(g,target,skip,batch)
}
