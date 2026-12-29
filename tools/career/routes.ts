// 逐半月重跑 REVIEW_1AB 的八條路線。初排只用於測試，玩家頁面看不到此資料。
import {defaults,origins,type Setup} from '../../packages/career/api.ts'
import {start,step,pending,visiting} from '../../packages/career/game.ts'
import {me,home} from '../../packages/career/society.ts'
import {boss,gradeName} from '../../packages/career/officials.ts'

export function compare(setup:Setup,route:number,stay=false){
  const g=start(setup),w=g.w,p=me(g),f=home(g)
  let ask=0,defers=0,low=0,debt=0,zero=0,turn=0,choices=0,training=route>=4&&route<=6
  const courses:{grade:number;at:number;months:number}[]=[]
  const contests:{rank:number;at:number;seat:number}[]=[]
  const final=(['實地調研','實地調研','實地調研','主持工作','實地調研','經營人脈','主持工作','照顧家庭'] as const)[route]
  step(g,{type:'plan',focus:training?'進修培訓':final,schedule:[]})
  if(stay)step(g,{type:'preference',value:'留在本地'})
  const grades=Array(7).fill(0) as number[]
  // 舊升遷對照僅統計在職期間，晚年與再任另用 sample.ts 推演。
  while(!g.ended&&p.seat!==null){
    const d=pending(g)
    if(d){
      if(++choices>600)throw Error('待辦未解決')
      let choice=d.options.find(o=>!o.disabled)!
      if(d.kind==='施政'){
        const method=[0,1,2,1,0,0,1,0][route]
        if(d.options[method]&&!d.options[method].disabled)choice=d.options[method]
      }
      if(choice.id==='course-attend')courses.push({grade:p.grade,at:w.t,months:p.training})
      const o=w.offer
      if(o){
        ask++
        if(route===7&&f.home!==w.seats[o.seat].place&&d.options.some(x=>x.id==='defer'&&!x.disabled)){
          choice=d.options.find(x=>x.id==='defer'&&!x.disabled)!
          defers++
        }
        if(choice.id==='accept'&&(o.kind==='平調'||o.kind==='提拔')){
          const rank=o.candidates.indexOf(p.id)+1
          if(rank<1||rank>3)throw Error('不正確的候選人數')
          contests.push({rank,seat:o.seat,at:o.start})
        }
      }
      step(g,{type:'choose',id:choice.id})
      continue
    }
    if(w.t-g.joined>1500)throw Error('退休檢核超過推演範圍')
    if(training&&p.training>=12){step(g,{type:'plan',focus:final,schedule:[]});training=false}
    if(route===6&&g.energy>=25){
      const lead=boss(w,p.id)
      if(lead&&!visiting(g,lead.id))step(g,{type:'visit',id:lead.id,intent:turn++%2===0?'請益':'合作'})
    }
    grades[p.grade]++
    step(g,{type:'advance',ticks:1})
    if(f.harmony<35)low++
    if(!f.harmony)zero++
    debt=Math.max(debt,f.debt)
  }
  const complete=g.projects.filter(x=>x.result)
  const win=contests.filter(c=>p.terms.some(row=>row.from===c.at&&row.seat===c.seat))
  return {year:setup.year,seed:setup.seed,route,stay,end:p.departure?.reason??'離任',courses,grade:gradeName(p.grade,w.t),grades,choices,ask,defers,
    rank:counts(contests),win:counts(win),repeated:g.projects.length-new Set(g.projects.map(a=>a.id)).size,
    corrected:complete.filter(x=>x.result==='限期整改').length,reviewed:complete.length,low,zero,debt,
    merit:p.merit,skill:p.skill,trust:p.trust,training:p.training}
}
function counts(list:{rank:number}[]){return [1,2,3].map(rank=>list.filter(c=>c.rank===rank).length)}
const requested=Number(process.argv[2]??6)
if(!Number.isInteger(requested)||requested<1||requested>6)throw Error('每組種子數應為 1 到 6')
// 以同一批種子、同一個顧家方針，比較每次暫緩與長期留在本地。
const stay=process.argv.includes('--stay')
const shard=Number(process.argv.find(x=>x.startsWith('--seed='))?.slice(7)??0)
if(!Number.isInteger(shard)||shard<0||shard>requested)throw Error('種子序號超出測試範圍')
for(let i=shard||1;i<=(shard||requested);i++)for(const year of origins)for(let route=stay?7:0;route<8;route++){
  console.log(JSON.stringify(compare({...defaults,year,seed:i*101},route,stay)))
}
