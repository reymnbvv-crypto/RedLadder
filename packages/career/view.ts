import {Converter} from 'opencc-js/t2cn'
import type {Bundle} from '../runtime/world.ts'
import type {Dossier,Fact,Officer,RecordLine,View} from './api.ts'
import {pending,visiting} from './game.ts'
import type {Game} from './life.ts'
import {atWork,town,home,me,postHistory,personPost} from './society.ts'
import {boss,canRecommend,eligibility,gradeName,index,officeStats,placeName,regions,type Person} from './officials.ts'
import {age,date,isoEnd,span,year,ym} from './time.ts'
import {familyView} from './family.ts'

const inclinations:Record<string,string>={
  爭取主政:'對能主持全局的職缺更有興趣',返鄉安家:'優先留任或轉回家鄉',
  專業深耕:'重視對口業務和專業培訓',安穩任滿:'傾向留在現職完成任期',
  跨省歷練:'願意考慮異地交流',培養後進:'願意指導晚輩，也可能具名推薦',
  進入省直:'留意省直部門的任免'
}
const simplified=Converter({from:'tw',to:'cn'})
const normalize=(s:string)=>simplified(s).toLowerCase().replace(/\s/g,'')
function card(g:Game,p:Person,lead?:number):Officer{
  const w=g.w,t=w.t,c=g.circle.find(a=>a.id===p.id)
  const here=atWork(w,p)
  const last=p.terms.at(-1)
  const place=p.seat===null&&last?w.seats[last.seat].place:here
  const relation=p.id===w.player?'本人':p.seat===null?'已卸任':lead===p.id?'直屬上司':c?.times?
    (c.respect>=67?'互相信任':c.respect<40?'意見分歧':'曾經往來'):c?.reason==='直屬上司'?'前上司':
    c?.reason??(here===town(g)?'同地任職':'未曾接洽')
  return {id:p.id,name:p.name,age:age(p.birth,t),place:placeName(place,t),post:personPost(w,p),
    grade:gradeName(p.grade,t),relation}
}
export function findPeople(g:Game,text:string){
  const w=g.w,t=w.t
  const q=normalize(text.slice(0,36)),lead=boss(w,me(g).id)?.id
  const result:Officer[]=[]
  if(!q)return result
  const names=regions.map(({id})=>normalize(placeName(id,t)))
  for(const p of w.people){
    const key=normalize(p.name+' '+personPost(w,p)+' '+gradeName(p.grade,t))
    const place=p.seat===null?w.seats[p.terms.at(-1)!.seat].place:atWork(w,p)
    if(key.includes(q)||names[place].includes(q))result.push(card(g,p,lead))
  }
  return result.sort((a,b)=>Number(b.name===text)-Number(a.name===text)||Number(a.post==='已退休')-Number(b.post==='已退休'))
}
export function dossier(g:Game,id:number):Dossier{
  const w=g.w,t=w.t,p=w.people[id]
  if(!p)throw Error('找不到這名官員')
  const self=id===w.player,lead=boss(w,me(g).id)?.id,c=g.circle.find(a=>a.id===id)
  const f=g.families[id]
  const known=self||(c?.times??0)>=2
  const bio:Fact[]=[
    {label:'出生年月',value:ym(p.birth)+' · '+p.sex},{label:'成長地',value:placeName(p.home,Math.max(0,p.entered))},
    {label:'學歷與業務',value:p.education+' · '+p.field},
    {label:'入職時間',value:ym(p.entered)},{label:'政治面貌',value:p.party?'中共黨員':'群眾'}
  ]
  if(self||known||lead===p.id||town(g)===atWork(w,p))bio.push({label:'目前意向',value:self?g.focus:p.seat===null?'已退休':p.goal+' · '+(inclinations[p.goal]??'共事觀察')})
  if(known&&f){
    bio.push({label:'家庭近況',value:(f.spouse?'配偶從事'+f.spouse.job+'工作':'未婚')+(f.children.length?'，有子女':'')+(f.apart?'，兩地生活':'')})
    if(!self)bio.push({label:'往來所知',value:f.pressure>1?'最近家計吃緊':f.apart?'兩地開銷拖累家計':
      f.spouse&&f.spouse.resume>t?'配偶正在找新工作':f.debt?'還有借款要還':'未聽說有財務困難'})
  }
  const links=p.links.filter(([at,kind,other])=>at<=t&&(self||other===w.player||known||
    (g.contacts.includes(other)&&kind==='共事'))).toReversed().map(([at,kind,other])=>({label:ym(at)+' · '+kind,value:w.people[other].name}))
  const hint=visiting(g,id)
  return {...card(g,p,lead),bio,links,terms:postHistory(w,p),canVisit:!hint,canRecommend:canRecommend(w,id,t),
    hint:hint||'請益可增進業務能力，合作會留下共事紀錄。'}
}
function notices(g:Game,b:Bundle):RecordLine[]{
  const t=g.w.t,at=isoEnd(t),province=regions[town(g)].province
  const news=b.world.bulletins.filter(n=>n.printed<=at&&(!['農事','地方','汛情'].includes(n.kind)||province==='安徽省'&&!n.title.includes('萊西')))
    .map(n=>({date:n.printed,kind:'報刊 · '+n.kind,text:n.title}))
  if(at>b.world.cutoff)news.push({date:'1993-01-01',kind:'本局後續',text:'已越過本批報刊截至日。後續任免、區劃生效時點與地方事務依劇本推演。'})
  return news.reverse()
}
export function display(g:Game,b:Bundle):View{
  const w=g.w,p=me(g),t=w.t,q=g.locals[town(g)],f=home(g),head=boss(w,p.id)
  const local=dossier(g,p.id)
  const next=index(w).byGrade[p.grade+1]?.find(s=>s.field===p.field)??index(w).byGrade[p.grade+1]?.[0]
  const missing=next?eligibility(w,p.id,next.id,t):''
  const goal=g.ended?'已到齡交接':p.assignment?p.assignment.kind+'至 '+ym(p.assignment.until)+'，保留原職。':
    next?'下一級 '+gradeName(next.grade,t)+' · '+(missing||'基本條件已具備，仍須有缺額並通過考察。'):'已達地方試點開放的最高層級。'
  const outstanding=g.projects.filter(v=>!v.result)
  const objective=!g.ended&&g.promise>=t?'照護承諾 · '+ym(g.promise)+' 前需安排五個時段，已完成 '+g.care+' 個。':
    g.ended?'請至履歷、紀事與家庭帳回顧這一生。':outstanding.length?
    '待查驗 '+outstanding.length+' 件 · 最近一次在 '+ym(outstanding[0].due)+'。':goal
  return {start:g.start,t,year:year(t),date:date(t),elapsed:span(t-g.joined),me:local,retire:(g.ended?'已退休 ':'預計退休 ')+ym(p.retire),ended:g.ended,
    team:g.contacts.map(id=>card(g,w.people[id],head?.id)),boss:head?card(g,head,head.id):undefined,
    stats:officeStats(w,t),bio:[{label:'出生年月',value:ym(p.birth)+' · '+p.sex},{label:'政治面貌',value:p.party?'中共黨員':'群眾'},{label:'家庭出身',value:g.start.background},{label:'學歷專業',value:g.start.education+' · '+g.start.major},
      {label:'身分',value:g.ended?'退休':t-g.joined<24?'見習中':'正式幹部'},{label:'分工',value:p.assignment?w.seats[p.assignment.seat].field+' · 交流協辦':p.seat===null?'已交接':w.seats[p.seat].field},
      {label:'現級年資',value:span(t-p.inGrade)},{label:'培訓累計',value:p.training+' 個月'},
      {label:'最近評語',value:g.appraisal}],
    governance:[{label:'地方財力',value:String(q.budget)},{label:'就業',value:String(q.work)},
      {label:'公共服務',value:String(q.service)},{label:'安全',value:String(q.safety)},{label:'民意',value:String(q.support)}],
    merit:p.merit,skill:p.skill,trust:p.trust,energy:g.energy,goal,
    focus:g.focus,schedule:g.schedule,visits:g.visits.length,decision:pending(g),
    family:familyView(p,f,t,town(g)),log:g.log.toReversed(),news:notices(g,b),briefing:g.briefing,objective}
}
