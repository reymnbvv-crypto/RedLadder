import data from '../../data/scenarios/education.json' with {type:'json'}
import type {Actor} from './events.ts'
import type {Kin} from './kin.ts'
import {age,roll,year} from './time.ts'

// 人物編號沿用親屬簿，轉戶、雙生與成年均保留同一人的求學經過。
export type Pupil={
  id:Actor;birth:number;here:boolean;ability:number;interest:number;entryDraw:number;dead?:number;entry?:Kin['study']
  level?:number;stage?:number;careStage?:number;practice:number;training:number;company:number;qualification?:string
  help?:{at:number;phase:number;title:string;paid:number;method:string;source?:string;remaining?:number;last?:number}[]
}
export function pupil(seed:number,who:number,k:Kin,order:number,here:boolean):Pupil{
  return {id:k.id,birth:k.birth,here,ability:roll(seed,who,k.birth,3180+order*2,100),
    interest:roll(seed,who,k.birth,3181+order*2,100),entryDraw:roll(seed,k.birth,k.birth+18*24,764+order,100),practice:0,training:0,company:0}
}
const era=(t:number)=>data.eras.findLast(row=>row.year<=year(t))??data.eras[0]
export function stageOf(years:number,p?:Pupil){
  return data.stages[years<3?0:years<6?1:years<12?2:years<15?3:years<18?4:
    p&&(p.entry??studyChoice(p,p.entryDraw))!=='繼續升學'?6:5]
}
export function levelOf(stage:typeof data.stages[number],p?:Pupil){
  return p?.stage===stage.from&&p.level!==undefined&&p.level<stage.fees.length?p.level:0
}
export function monthlyFee(stage:typeof data.stages[number],t:number,base:number,level:number){
  const factor=era(t)
  const scale=stage.from===18?factor.university:factor.scale
  const supplies=(stage.from===6||stage.from===12)&&year(t)>=2008&&level===0
  return Math.round(base*stage.fees[level]*(supplies?.55:scale)/12)
}
// 同一份孩子名單算衣食及教育，月結、分戶和預算共用。選配費用只計差價。
export function childCosts(children:number[],t:number,base:number,living:number,pupils?:Pupil[]){
  let subsistence=0,fees=0,premium=0
  for(let i=0;i<children.length;i++){
    const birth=children[i],years=age(birth,t)
    if(years<0||years>=22)continue
    let student:Pupil|undefined
    if(pupils){
      let order=0
      for(let j=0;j<i;j++)if(children[j]===birth)order++
      student=pupils.find(p=>p.here&&p.birth===birth&&order--===0)
    }
    if((student?.dead??Infinity)<=t)continue
    const stage=stageOf(years,student),level=levelOf(stage,student),fee=monthlyFee(stage,t,base,level)
    subsistence+=Math.round(living*stage.living)
    fees+=fee
    if(level)premium+=fee-monthlyFee(stage,t,base,0)
  }
  return {total:subsistence+fees,subsistence,fees,premium}
}
// 只按已付月數累積經驗。任意切換選項、家庭尚有欠款，均不能憑空增加。
export function educationMonth(pupils:Pupil[],t:number){
  for(const p of pupils){
    const years=age(p.birth,t)
    if(!p.here||(p.dead??Infinity)<=t||years<0||years>=22)continue
    const effort=levelOf(stageOf(years,p),p)
    if(years<18)p.practice+=effort
    else p.training+=effort
  }
}
const progress=(p:Pupil)=>Math.min(18,Math.floor(p.practice/12))+Math.min(12,p.company*4)
export function studyChoice(p:Pupil,draw:number):NonNullable<Kin['study']>{
  // 願意升學還要看自身條件與當年考試。偏好實作或招考的孩子會另作選擇。
  const accepted=p.interest>=25&&draw<Math.min(92,15+p.ability*.55+progress(p))
  return accepted?'繼續升學':p.interest<45?'學徒訓練':'準備招考'
}
export function graduate(p:Pupil,draw:number){
  // 大學及職訓另按這四年的實際投入計，早年的優勢無法取代成年後的學習。
  const passed=draw<Math.min(94,24+p.ability*.52+progress(p)/2+Math.floor(p.training/8))
  return !passed?'一般就業':p.entry==='學徒訓練'?'技術結業':p.entry==='準備招考'?'通過招考初試':'完成高等教育'
}
export function aidRequest(p:Pupil,t:number,married:boolean){
  const years=age(p.birth,t)
  if(years<22||years>=29)return
  const phase=years<25?22:25
  if(p.help?.some(h=>h.phase===phase))return
  const title=phase===22?p.qualification==='完成高等教育'&&p.interest>=60?'繼續深造':'就業安頓':
    married?'婚後安家':year(t)>=1998&&p.interest>=45?'購屋頭款':year(t)>=1987?'創業本金':'就業安頓'
  return {phase,title,months:data.support[title]}
}
