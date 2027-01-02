import type {Pursuit,View} from './api.ts'
import {limit} from './time.ts'

type Focus=View['focus']
type Slot={i:number;task:Focus|'體力不足';energy:number;delegated:boolean}
type Rules={reserved:boolean;separate:boolean;course:boolean;study:number;training:number}
type Recovery={
  health:number;car?:boolean;support:number;before:number;prior:number;separate:boolean
  national:boolean;senior:boolean;travel:boolean;crisis:boolean
}
// 編輯日程只傳本人已知的限制。精力已扣掉辦過的事及本期預定的親自督辦。
export type Planning=Rules & Recovery & {occupied:string[];energy:number}

export const occupiedLabel=(id:number)=>id>=0?'人際接洽':id===-2?'會前查核':'已占用'
export function taskLabel(task:Slot['task'],plan:Focus,delegated:boolean){
  if(delegated)return '進修培訓（委託）'
  if(task!==plan&&task==='照顧家庭')return '家庭照護（預留）'
  if(task!==plan&&task==='進修培訓')return '進修培訓（選派）'
  return task
}

// 已接洽、督辦的時段不再分派。缺精力未出席的課不抵堂數，後一格仍會補課。
export function allocate(plan:readonly Focus[],rules:Rules,used:number,energy:number,pursuits?:readonly Pursuit[]){
  // 手排的課已足額時不再占用經營人脈。其餘只在第一個有精力的空檔補一堂。
  let seek=!rules.course&&!!pursuits?.includes('爭取培訓')&&rules.training>0&&plan.includes('經營人脈')
  if(seek&&plan.includes('進修培訓'))seek=arrange(plan,rules,used,energy,false).training>0
  return arrange(plan,rules,used,energy,seek)
}
function arrange(plan:readonly Focus[],rules:Rules,used:number,energy:number,seek:boolean){
  let {study,training}=rules
  let lessons=0,rest=0,care=0
  const slots:Slot[]=[]
  for(let i=used;i<plan.length;i++){
    const due=rules.course&&study>0&&lessons<2
    let task:Slot['task']=i===used&&rules.reserved?'照顧家庭':due?'進修培訓':plan[i]
    const delegated=seek&&task==='經營人脈'&&energy>=9
    if(delegated){task='進修培訓';seek=false}
    if(task==='休養調整'){energy=limit(energy+7);rest++}
    else if(task==='照顧家庭'){energy=limit(energy+(rules.separate?-2:1));care++}
    else if(energy<9){energy+=2;task='體力不足'}
    else{
      if(task==='進修培訓'){lessons++;study=Math.max(0,study-1);training=Math.max(0,training-1)}
      energy-=task==='主持工作'?5:task==='經營人脈'?4:3
    }
    slots.push({i,task,energy,delegated})
  }
  return {slots,energy,study,training,rest,care,used}
}

export const travelSaving=(r:Pick<Recovery,'car'|'travel'|'separate'>,care:number)=>
  r.car&&(r.travel||care>0&&r.separate)?1:0
export function replenishment(r:Recovery,energy:number,rest:number,care:number,used:number){
  let gain=7+(energy<55?3:0)+r.support
  gain+=travelSaving(r,care)
  if(!r.national)return {energy:Math.min(r.health,limit(energy+gain)),load:0,warn:false}
  const strained=r.before-energy>=14||used===3||care>0&&r.separate||r.travel
  const demand=Number(strained)+Number(r.travel)+Number(r.crisis)
  const load=Math.min(12,Math.max(0,r.prior+(rest?-4:demand||-2)))
  gain+=3-Math.floor(load/5)-(r.health<80?1:0)-(r.senior&&load>=3?1:0)
  return {energy:Math.min(r.health,limit(energy+gain)),load,warn:load>=5&&r.prior<5}
}

export function previewSchedule(input:Planning,draft:readonly Focus[],pursuits?:readonly Pursuit[]){
  const {slots,energy,rest,care,used}=allocate(draft,input,input.occupied.length,input.energy,pursuits)
  const tasks=input.occupied.concat(slots.map(s=>taskLabel(s.task,draft[s.i],s.delegated)))
  return {tasks,energy,recovered:replenishment(input,energy,rest,care,used).energy}
}
