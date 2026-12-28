import {useEffect,useState} from 'react'
import {ChevronLeft,ChevronRight,GitFork,Pause,Play,RotateCcw,SlidersHorizontal} from 'lucide-react'
import {agenda,defaults,replay,type Settings} from '../../packages/runtime/replay.ts'
import {compare,endOfDay,validDay} from '../../packages/runtime/calendar.ts'
import type {Route} from '../../packages/runtime/appointment.ts'
import {Compare} from './Compare.tsx'
import {Team} from './Team.tsx'
import {More} from './shared.tsx'

const routes:Record<Route,string>={
  promote:'提拔林致遠',direct:'玩家參選',control:'未推薦',rejected:'推薦未通過',noStart:'未到任'
}
const stops=['offer','serve','credit','issue','grant','decide','assume','review','meeting']
const event=(id:string)=>agenda.find(e=>e.id===id)
const last=agenda.at(-1)!
const first='1993-03-01'
const inRange=(d:string)=>validDay(d)&&d>=first&&d<=last.day
const encode=(r:Route,s:Settings)=>[r,s.votes,+s.equivalent,+(s.vacancy==='任期屆滿'),s.seed].join('.')
function decode(code:string){
  const [route,votes,credit,regular,seed]=code.split('.')
  const settings:Settings={
    votes:/^([0-9]{1,2}|100)$/.test(votes)?+votes:defaults.votes,
    seed:/^[0-9]{1,6}$/.test(seed)?+seed:defaults.seed,
    equivalent:credit==='1',vacancy:regular==='1'?'任期屆滿':'屆中調離'
  }
  return {route:Object.hasOwn(routes,route)?route as Route:'promote' as const,settings}
}
export function Simulation({team,initial,code}:{team:boolean;initial:string;code:string}){
  const home=team?'grant':'meeting'
  const [key,setKey]=useState(event(initial)||inRange(initial)?initial:home)
  const [{route,settings},setPlan]=useState(()=>decode(code))
  const [playing,play]=useState(false)
  const selected=event(key)
  const point=selected??endOfDay(key)
  const act=replay(point,route,settings)
  const control=replay(point,'control',settings)
  const index=act.log.length-1
  const link='/'+key+'/'+encode(route,settings)
  const advance=(id:string)=>{play(false);setKey(id)}
  const update=(patch:Partial<Settings>)=>setPlan({route,settings:{...settings,...patch}})
  useEffect(()=>{
    const page=team?'team':'replay'
    if(location.hash.split('/')[0]==='#'+page)
      history.replaceState(null,'','#'+page+link)
  },[link,team])
  useEffect(()=>{
    if(!playing)return
    if(!agenda[index+1]){play(false);return}
    const id=setTimeout(()=>setKey(agenda[index+1].id),2050)
    return ()=>clearTimeout(id)
  },[index,playing])
  function reset(){advance(home);setPlan(decode(''))}
  const previous=selected?index-1:index
  function revisit(id:string){
    advance(id)
    document.querySelector('.sim-clock')?.scrollIntoView({block:'start'})
  }
  return <div className="simulation">
    <div className="sim-heading">
      <div><h1>{team?'班子與職權':'十年提拔，誰接任市長？'}</h1>
        <p><span>虛構劇本</span> 福州 · 1993 — 2003　人物、職權與程序僅供驗收</p></div>
      <div><button onClick={reset}><RotateCcw size={15}/>重設</button>
        <More to={(team?'replay':'team')+link}>{team?'回到雙局推演':'查看本局班子'}</More></div>
    </div>
    <section className="sim-clock" aria-label="事件回放">
      <div className="sim-now">
        <div className="sim-steer">
          <button onClick={()=>{if(playing)play(false);else{if(index===agenda.length-1)setKey('offer');play(true)}}}
            aria-label={playing?'暫停回放':'自動回放'} title={playing?'暫停':'自動回放'}>
            {playing?<Pause size={17} fill="currentColor"/>:<Play size={16} fill="currentColor"/>}</button>
          <button aria-label="上一事件" disabled={previous<0} onClick={()=>advance(agenda[previous].id)}><ChevronLeft/></button>
          <button aria-label="下一事件" disabled={index>=agenda.length-1} onClick={()=>advance(agenda[index+1].id)}><ChevronRight/></button>
        </div>
        <label className="sim-date">{point.day.replaceAll('-',' · ')}
          <input type="date" aria-label="跳至日期" value={point.day} min={first} max={last.day}
            onChange={e=>{if(inRange(e.target.value))advance(e.target.value)}}/></label>
        <select aria-label="選擇回放事件" value={key} onChange={e=>advance(e.target.value)}>
          {!selected&&<option value={key}>當日結束</option>}
          {agenda.map((e,i)=><option key={e.id} value={e.id}>{i+1}．{e.title}</option>)}
        </select>
        <small>{index+1} / {agenda.length} 事件</small>
      </div>
      <div className="sim-rail">{stops.map((id,i)=>{
        const e=event(id)!
        const active=compare(e,point)<=0&&(!stops[i+1]||compare(event(stops[i+1])!,point)>0)
        return <button key={id} onClick={()=>advance(id)} aria-pressed={active}
          className={compare(e,point)<=0?'past':''}><time>{e.day.slice(0,4)==='2003'?e.day.slice(5).replace('-',' / '):e.day.slice(0,4)}</time>
          <i/>{e.title}</button>
      })}</div>
    </section>
    {team?<Team session={act} label={routes[route]}/>:<>
      <section className="panel sim-options">
        <div className="sim-routes"><strong><GitFork size={18}/>本局行動</strong>
          {Object.entries(routes).map(([id,label])=><button type="button" key={id} aria-pressed={route===id}
            onClick={()=>setPlan({settings,route:id as Route})}>{label}</button>)}</div>
        <div className="sim-inputs">
          <label className="ballot">挑戰者得票
            <input type="range" min="0" max="100" value={settings.votes} aria-label="挑戰者得票"
              onChange={e=>update({votes:Number(e.target.value)})}/>
            <b>{settings.votes}</b> / 100</label>
          <label><input type="checkbox" checked={settings.equivalent} onChange={e=>update({equivalent:e.target.checked})}/>林已有同等資歷</label>
          <label><SlidersHorizontal size={15}/><select aria-label="出缺原因" value={settings.vacancy} onChange={e=>update({vacancy:e.target.value as Settings['vacancy']})}>
            <option>屆中調離</option><option>任期屆滿</option></select></label>
        </div>
      </section>
      <Compare act={act} control={control} label={routes[route]} jump={revisit} seed={n=>update({seed:n})}/>
    </>}
  </div>
}
