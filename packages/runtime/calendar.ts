export interface Event {
  id:string
  title:string
  day:string
  order:number
  needs:string[]
}
export type Point={day:string;order:number}
export const endOfDay=(day:string):Point=>({day,order:Number.MAX_SAFE_INTEGER})
export const compare=(a:Point,b:Point)=>a.day===b.day?a.order-b.order:a.day<b.day?-1:1
const next=(a:Event,b:Event)=>compare(a,b)||a.id.localeCompare(b.id,'en')
export function validDay(day:string){
  return /^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&
    new Date(day).toISOString().slice(0,10)===day
}

// 同一時刻的前提優先，再依固定編號。缺前提、循環或重號一律中止。
export function getDueEvents(events:Event[],completed:string[],target:Point){
  if(!validDay(target.day)||!Number.isSafeInteger(target.order))throw Error('無效日期或日內順序')
  const sorted=events.toSorted(next)
  const available=new Set<string>()
  const todo:Event[]=[]
  for(let i=0;i<sorted.length;){
    const group=[sorted[i++]]
    while(i<sorted.length&&compare(group[0],sorted[i])===0)group.push(sorted[i++])
    while(group.length){
      const index=group.findIndex(e=>e.needs.every(dep=>available.has(dep)))
      if(index<0)throw Error('事件前提缺漏、倒置或循環 '+group[0].id)
      const [event]=group.splice(index,1)
      if(!validDay(event.day)||!Number.isSafeInteger(event.order)||available.has(event.id))
        throw Error('事件重複或時點無效 '+event.id)
      available.add(event.id)
      if(compare(event,target)<=0&&!completed.includes(event.id))todo.push(event)
    }
  }
  return todo
}
