export const year=(t:number)=>1979+Math.floor(t/24)
export const month=(t:number)=>Math.floor(((t%24+24)%24)/2)+1
export const date=(t:number)=>year(t)+' 年 '+month(t)+' 月'+(t%2?'下':'上')+'半月'
export const ym=(t:number)=>year(t)+'.'+String(month(t)).padStart(2,'0')
export const isoEnd=(t:number)=>{
  const end=t%2?new Date(Date.UTC(year(t),month(t),0)).getUTCDate():15
  return ym(t).replace('.','-')+'-'+end
}
export const age=(birth:number,t:number)=>Math.floor((t-birth)/24)
export const limit=(v:number)=>Math.max(0,Math.min(100,Math.round(v)))
export const months=(ticks:number)=>Math.floor(ticks/2)
export function span(ticks:number){
  const m=months(ticks)
  return [m>=12?Math.floor(m/12)+' 年':'',m%12?m%12+(ticks%2?' 個半月':' 個月'):ticks%2?'半個月':''].filter(Boolean).join(' ')||'未滿半月'
}
// 每個事件按領域、人物與發生時點各自抽取。查閱順序不進入結算。
export function roll(seed:number,id:number,t:number,channel:number,max:number){
  let x=seed^Math.imul(0x9e3779b1,id+1)^Math.imul(0x85ebca6b,t+5)^Math.imul(0xc2b2ae35,channel)
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)%max
}

// 程序日採公曆整日，不使用客戶端時區。半月的第一天是 1 日或 16 日。
const dayLength=86_400_000
export const firstDay=(t:number)=>Date.UTC(year(t),month(t)-1,t%2?16:1)/dayLength
export function civilDay(iso:string){
  const value=Date.parse(iso+'T00:00:00Z')/dayLength
  if(!Number.isSafeInteger(value)||dayLabel(value)!==iso)throw Error('程序日期無效')
  return value
}
export const dayLabel=(day:number)=>new Date(day*dayLength).toISOString().slice(0,10)
export function periodOf(day:number){
  const d=new Date(day*dayLength)
  return 24*(d.getUTCFullYear()-1979)+d.getUTCMonth()*2+(d.getUTCDate()>15?1:0)
}
// 不把送達當日算入期間。期末遇休假時由適用制度提供調整後的工作日。
export function dueDay(served:number,days:number,closed:readonly number[]=[]){
  if(!Number.isSafeInteger(served)||!Number.isSafeInteger(days)||days<1)throw Error('送達日或期限無效')
  let end=served+days
  while(closed.includes(end))end++
  return end
}
