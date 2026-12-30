// 本次外審的鳳陽對照局。只用正常報到和介面可見的操作，不撥案、不保證錄用。
// node tools/career/inspection-audit.ts
import {defaults,edition,type Action} from '../../packages/career/api.ts'
import {start,pending,parseAction,step,stopForNotice} from '../../packages/career/game.ts'
import {deskView} from '../../packages/career/oversight.ts'
import {date} from '../../packages/career/time.ts'

function audit(seed:number,inspection:'紀檢'|'監察'){
  const g=start({...defaults,year:1991,seed,inspection,party:inspection==='紀檢'})
  const begin=g.w.t,visible=new Set<string>(),periods=new Set<number>(),reviewed=new Set<string>()
  const approved=new Set<string>(),invitations=new Set<string>(),log:{date:string;event:string}[]=[]
  let posted=0,qualified=0,reports=0,answers=0,applications=0
  const act=(action:Action)=>step(g,parseAction(action))
  const record=(event:string)=>log.push({date:date(g.w.t),event})
  function answer(){
    for(let i=0; ;i++){
      const d=pending(g)
      if(!d)return
      const option=d.options.find(o=>!o.disabled)
      if(!option||i>=100)throw Error(date(g.w.t)+' 未能完成 '+d.kind)
      act({type:'choose',id:option.id})
      if(d.kind==='辦案'){answers++;record(option.title)}
    }
  }
  type Desk=ReturnType<typeof deskView>
  const free=(cost:number)=>!pending(g)&&g.visits.length<3&&g.energy>=cost
  function see(view:Desk){
    if(view.files.length)periods.add(g.w.t)
    for(const f of view.files)visible.add(f.id)
    for(const o of view.offers)if(o.action.file)invitations.add(o.action.file)
  }
  function handle(view:Desk){
    see(view)
    if(view.offers.length&&free(2)){
      const {action,label}=view.offers[0]
      const before=new Set(view.files.map(f=>f.id))
      record(label+(stopForNotice(g)?'（有提醒）':''))
      act(action)
      applications++
      view=deskView(g)
      for(const f of view.files)if(!before.has(f.id))approved.add(f.id)
      see(view)
    }
    for(const f of view.files){
      const read=f.options.find(o=>o.action.mode==='調閱')
      if(!read||reviewed.has(f.id)||!free(view.cost))continue
      act(read.action)
      record(f.id+' · '+read.label)
      reviewed.add(f.id)
      view=deskView(g)
    }
    return view
  }
  while(!g.ended&&g.w.t<begin+480){
    answer()
    let view=deskView(g)
    if(view.career.post)posted++
    if(view.career.post?.qualified)qualified++
    view=handle(view)
    for(const mode of ['回歸','培訓','競聘']){
      if(!free(2))break
      const item=view.career.options.find(({action:a})=>a.mode===mode&&(mode!=='回歸'||a.track===inspection)&&
        (mode!=='競聘'||a.role==='調查'))
      if(item){act(item.action);view=deskView(g);break}
    }
    if(view.places.length&&g.w.t%4===0&&free(view.cost)){
      act({type:'oversight',mode:'提請監督',place:view.places[0].place,at:g.w.t})
      reports++
      handle(deskView(g))
    }
    answer()
    act({type:'advance',ticks:1})
  }
  return {edition,seed,inspection,periods:g.w.t-begin,posted,qualified,reports,invitations:invitations.size,applications,
    approved:approved.size,direct:[...visible].filter(k=>!approved.has(k)).length,visible:visible.size,
    visiblePeriods:periods.size,reviewed:reviewed.size,answers,log}
}
console.log(JSON.stringify([audit(1011,'紀檢'),audit(1012,'監察')],null,2))
