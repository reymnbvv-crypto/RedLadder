import {createContext,useContext,useEffect,useState} from 'react'
import {Bell,BookOpen,BriefcaseBusiness,ChevronRight,Clock3,House,Landmark,Network,UserRound} from 'lucide-react'
import type {View} from '../../../packages/career/api.ts'
import {Select,tabs,url,type Page} from './ui.tsx'

type Received=View['cases']['files'][number]
const levels=['日常簡報','重點親議','完整卷宗'] as const
type Level=typeof levels[number]
export const detailsCount=(level:Level)=>level==='日常簡報'?1:level==='重點親議'?3:8

// 只比較本頁已收到的文書，讀取另一個存檔時清空。閱讀習慣不寫進角色或操作紀錄。
function signature(f:Received){
  const sent=f.log.filter(line=>!['補查申請','本人送件'].includes(line.kind))
  return [sent.length,f.documents.length,sent[0]?.date,f.documents.at(-1)?.date].join('/')
}
export function useReading(){
  const [narrow]=useState(()=>window.matchMedia('(max-width:840px)'))
  const [compact,resize]=useState(narrow.matches)
  useEffect(()=>{
    const sync=()=>resize(narrow.matches)
    sync()
    narrow.addEventListener('change',sync)
    return ()=>narrow.removeEventListener('change',sync)
  },[narrow])
  const [manual,change]=useState<Level>()
  const level:Level=manual??(compact?'重點親議':'完整卷宗')
  const [discipline,showDiscipline]=useState('personal')
  const [seen,mark]=useState<Record<string,string>>({})
  return {level,change,automatic:manual===undefined,discipline,showDiscipline,clear:()=>mark({}),
    unread:(f:Received)=>f.log.length+f.documents.length>0&&seen[f.id]!==signature(f),
    read:(f:Received)=>mark(prev=>({...prev,[f.id]:signature(f)}))}
}
export const Reading=createContext<ReturnType<typeof useReading>|null>(null)
export const useDisplay=()=>useContext(Reading)!
export function ReadingLevel(){
  const {level,change,automatic}=useDisplay()
  return <div className="st-reading">
    <Select label="簡報詳略" options={levels} value={level} onChange={change}/>
    <div className="st-between">
      <small>{automatic?'隨視窗寬度切換':'本次固定顯示'}</small>
      <button type="button" className="st-text" onClick={()=>change(automatic?level:undefined)}>
        {automatic?'固定目前詳略':'恢復自動'}
      </button>
    </div>
  </div>
}

export function pendingReply(view:View,file:string){
  const d=view.decision
  if(d?.kind!=='紀律')return null
  const row=view.justice.find(r=>r.file===file)
  return d.options.some(o=>o.id==='inquiry-ok-'+file||row&&o.id.startsWith('right-'+file+'-r'+row.round+'-'))?d:null
}
export function ownPending(view:View,f:Received){
  return f.more||!!f.options.length||view.justice.some(r=>r.file===f.id&&r.remedies.some(x=>x.canApply))
}
export function rankedDuties(view:View){
  const reply=(file:string)=>view.decision?.kind==='辦案'&&view.decision.options.some(o=>o.id.startsWith('inspect-'+file+'-'))
  const priority=(f:View['duty']['files'][number])=>reply(f.id)?0:f.mandatory?1:2
  // 日期由 time.date 產生。年、月採數字順序，同月上半月在前。
  return view.duty.files.toSorted((a,b)=>priority(a)-priority(b)||a.until.localeCompare(b.until,'zh-TW',{numeric:true}))
}

export function rankedVisits(view:View){
  const first=(row:View['duty']['visits']['tasks'][number])=>row.due?.match(/\d{4}-\d{2}-\d{2}/g)?.sort()[0]??'9999-12-31'
  return view.duty.visits.tasks.toSorted((a,b)=>first(a).localeCompare(first(b)))
}

const mobile=[
  ['desk','辦公桌',BriefcaseBusiness],['team','政務',Landmark],['ties','關係',Network],
  ['family','家庭',House],['life','個人',UserRound]
] as const
function area(page:Page,discipline:string){
  const detail=location.hash.split('/')[2]
  if(page==='discipline')return discipline==='personal'||discipline==='statement'?'life':'team'
  if(page==='team'&&(detail==='contacts'||detail==='network'))return 'ties'
  return page==='journal'?'life':page
}
export function Navigation({page,view}:{page:Page;view:View}){
  const {unread,discipline}=useDisplay()
  const current=area(page,discipline)
  const waiting=view.cases.files.some(unread)
  const assigned=view.duty.files.some(f=>f.mandatory)||view.decision?.kind==='辦案'
  return <nav className="st-tabs" aria-label="生涯選單">
    {tabs.map(([id,name,Icon])=><a key={id} className="st-wide-link" href={url(id)} aria-current={id===page?'page':undefined}
      title={id==='desk'&&view.decision?'有待辦事項':undefined}><Icon/>{name}
      {(id==='desk'&&view.decision||id==='discipline'&&(waiting||assigned))&&<span aria-hidden="true"/>}</a>)}
    {mobile.map(([id,name,Icon])=><a key={'m-'+id} className="st-small-link"
      href={id==='team'&&assigned&&page!=='discipline'?'#career/discipline/work':url(id)} aria-current={id===current?'page':undefined}
      title={id==='desk'&&view.decision?'有待辦事項':id==='team'&&assigned?'有待處理的承辦卷宗':id==='life'&&waiting?'有未讀送達':undefined}>
      <Icon/>{name}{(id==='desk'&&view.decision||id==='team'&&assigned||id==='life'&&waiting)&&<span aria-hidden="true"/>}</a>)}
  </nav>
}

const sections={
  team:[['team','人事名冊'],['discipline/work','承辦卷宗'],['discipline/patrol','巡視巡察'],['discipline/career','紀檢仕途']],
  ties:[['ties','利益往來'],['ties/promises','承諾與請託'],['team/contacts','人物名冊'],['team/network','關係圖']],
  life:[['life','履歷與人生'],['discipline/personal','本人案件'],['journal','紀事簿'],['files','存檔管理']]
} as const
export function LocalNavigation({page}:{page:Page}){
  const {discipline}=useDisplay()
  const key=area(page,discipline)
  if(key!=='team'&&key!=='ties'&&key!=='life')return null
  const current=page==='discipline'?'discipline/'+discipline:page==='life'?'life':location.hash.slice('#career/'.length)
  return <nav className="st-section-links" aria-label="本區入口">
    {sections[key].map(([route,name])=><a key={route} href={'#career/'+route}
      aria-current={route===current||route==='ties/promises'&&current.startsWith(route+'/')?'page':undefined}>{name}</a>)}
  </nav>
}
export function AllPages(){
  return <nav className="st-other-links" aria-label="各頁直達"><BookOpen/>{tabs.filter(([id])=>id!=='desk'&&id!=='family')
    .map(([id,name])=><a href={url(id)} key={id}>{name}</a>)}</nav>
}

export function Worklist({view}:{view:View}){
  const {unread}=useDisplay()
  const own=view.cases.files.filter(f=>ownPending(view,f)&&!pendingReply(view,f.id))
  const receipts=view.cases.files.filter(unread)
  const assigned=rankedDuties(view)
  const visits=rankedVisits(view).filter(t=>t.due)
  // 有本人來文時只在次要待辦列提示其他臨期原約，避免把當前請託顯示兩遍。
  const urgent=view.decision?view.deadlines.filter(x=>!view.decision?.dealIds?.includes(x.id)):[]
  if(!own.length&&!assigned.length&&!receipts.length&&!visits.length&&!view.duty.dispatch.length&&!urgent.length)return null
  return <nav className="st-worklist" aria-label="交辦與送達">
    {!!urgent.length&&<a href="#career/ties/promises/urgent"><Clock3/>另有臨期承諾 · {urgent.length} 件<ChevronRight/></a>}
    {!!own.length&&<a href="#career/discipline/personal"><BookOpen/>本人可回應 · {own.length} 卷<ChevronRight/></a>}
    {assigned.length?<a href="#career/discipline/work"><Clock3/><span>承辦 {assigned.length} 卷 · {assigned[0].until} 交回</span><ChevronRight/></a>:
      !!view.duty.dispatch.length&&<a href="#career/discipline/work"><Clock3/>可分配調查工作<ChevronRight/></a>}
    {!!visits.length&&<a href="#career/discipline/patrol"><Clock3/><span>巡視巡察 · {visits[0].due}</span><ChevronRight/></a>}
    {!!receipts.length&&<a href="#career/discipline/unread"><Bell/>未讀送達 · {receipts.length} 卷<ChevronRight/></a>}
  </nav>
}
