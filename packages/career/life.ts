import type {Decision,RecordLine,Setup,View} from './api.ts'
import {type Society,me,town,meet} from './society.ts'
import {date,limit,roll,year,ym} from './time.ts'
import {boss,holder,placeName,recordResult} from './officials.ts'
import {type Mandate,agendaField,policyStep,resolvePolicy} from './policy.ts'
import {type Network,recordTie} from './network.ts'
import dossiers from '../../data/scenarios/portfolios.json' with {type:'json'}

type Project={
  id:number;from:number;due:number;seat:number;place:number;owner:number;supervisor:number|null;method:number
  capacity:number;host?:number;result?:string;serial:number;lead:boolean;amendment?:{at:number;action:string}
}
export type Game=Society & Pick<View,'start'|'focus'|'schedule'|'energy'|'briefing'|'log'|'ended'> & {
  joined:number;agenda:(Decision & {file?:number})[];projects:Project[];nextWork:number;visits:number[];promise:number;care:number
  mandates?:Mandate[];network?:Network;study?:number
  course?:{target:number;due:number};offeredCourse?:string
  appraisal:string;partyReview:number;exam:number;documents:number;reputation:number
}
export function appraisalCase(project:Project){
  const d=dossiers[project.id]
  return ym(project.from)+'「'+d[2]+'」採取「'+d[4+project.method]+'」，'+(project.result??'仍待回查')+'。'
}
export function note(g:Game,kind:string,text:string,person?:number){
  const row:RecordLine={date:date(g.w.t),kind,text}
  if(person!==undefined)row.person=person
  g.log.push(row)
  g.briefing=text
}
export function enqueue(g:Game,kind:string,title:string,body:string,options:Decision['options'],facts:Decision['facts']=[],file?:number){
  g.agenda.push({kind,title,body,options,facts,...(file===undefined?{}:{file})})
}
// 立卷和答覆前共用同一份估算。經辦人只提供意見，預算由單位按採納的方案執行。
function costOf(g:Game,method:number){
  const p=me(g),q=g.locals[town(g)]
  const price=[6,4,1][method]+(p.grade>=5&&!p.assignment?2:0)
  return {cost:Math.min(q.budget,price),short:q.budget<price,energy:[8,4,6][method]}
}
const tradeoffs:Record<string,string[]>={
  時限:['先核實可降低失誤，等待核查恐錯過期限。','提前動員人手趕上期限，留給安全查驗的時間縮短。','協作能讓各方分攤開銷，但需預留磋商時間。'],
  安全:['先調查並做好防護，能降低本案的安全風險。','趕工可讓更多人先復工，但容易遺漏隱患。','分頭處理可減少支出，交接處需要協調查驗。'],
  財力:['先保全服務與安全，動用公帑較多，後續經費吃緊。','集中經費保住用工，後續驗收仍需補足人手。','爭取各方分擔，減輕地方負擔，成敗看協調能力。'],
  民意:['補做查核，有助釐清事實，卻可能延誤答覆。','優先交出進度，受影響的居民可能反對。','各方協商分攤，較有機會化解分歧。']
}
function newProject(g:Game,t:number){
  const p=me(g), leader=boss(g.w,p.id), place=town(g)
  const seat=g.w.seats[p.assignment?.seat??p.seat!],q=g.locals[place]
  // 年代決定可用題目，近期案卷先避開，再優先挑選玩家從未遇過且對口的案子。
  const seen=g.projects.map(row=>row.id)
  const priority=agendaField(g)
  const available=dossiers.map((d,i)=>{
    const score=(seen.includes(i)?0:100)+(priority===d[8]?36:0)+(seat.field===d[8]?14:0)
      +(d[9]==='財力'&&q.budget<25?12:0)+roll(g.w.seed,i,t,54,23)
    return {d,i,score}
  }).filter(({d})=>Number(d[0])<=year(t)&&year(t)<=Number(d[1])).sort((a,b)=>b.score-a.score||a.i-b.i)
  if(!available.length)return
  const first=g.projects.length===0
  const {i,d}=first&&g.start.year===1991&&place<=2?{i:8,d:dossiers[8]}:first&&g.start.year===1979&&p.field==='農業'?{i:0,d:dossiers[0]}:
    available.find(row=>!seen.slice(-7).includes(row.i))??available[0]
  const role=p.assignment?'提供交流組意見':p.grade===0?'擬具報告送核':p.grade<=2?'擬定執行方案':
    seat.chief?(seat.party?'主持班子協商':'統籌預算並提案'):p.grade<=4?'協調承辦單位':'召集跨區會商'
  const head=leader?leader.name+'請你'+role:'由你'+role
  const details=tradeoffs[d[9]]
  const options=details.map((detail,k)=>{
    const rate=costOf(g,k)
    return {id:'work-'+i+'-'+k,title:String(d[4+k]),detail:detail+'預算 '+rate.cost+'、精力 '+rate.energy+'。'+(rate.short?'財力不足，只能縮減執行。':'')}
  })
  enqueue(g,'施政',String(d[2]),head+'。'+d[3],options,
    [{label:'經手地',value:placeName(place,t)},{label:'地方財力',value:String(q.budget)},{label:'首要壓力',value:String(d[9])},{label:'後續查驗',value:String(d[7])}])
  g.nextWork=t+29+roll(g.w.seed,p.id,t,51,18)
}
function file(g:Game,id:number,method:number){
  const {w}=g,t=w.t,p=me(g),place=town(g),who=boss(w,p.id),q=g.locals[place]
  const task=dossiers[id],{cost,short,energy}=costOf(g,method)
  const seat=w.seats[p.assignment?.seat??p.seat!],lead=!p.assignment&&p.grade>=2
  const strength=method===0?(p.skill*2+g.energy)/3:method===1?(p.merit*2+q.safety)/3:(p.trust*2+q.support)/3
  const fit=task[9]==='時限'?[-14,9,-3]:task[9]==='安全'?[10,-12,1]:task[9]==='財力'?[-11,2,8]:[1,-7,9]
  const special=(seat.field===task[8]||p.field===task[8]?5:0)+(agendaField(g)===task[8]?5:0)
  const capacity=Math.round(strength)+special+fit[method]-(short?19:0)-(g.energy<energy?6:0)
  const due=t+27+roll(w.seed,place,t,56,17)
  g.projects.push({id,serial:g.projects.length+1,from:t,due,place,seat:p.seat!,owner:p.id,host:p.assignment?.seat,supervisor:who?.id??null,method,capacity,lead})
  q.budget=limit(q.budget-cost)
  q.safety=limit(q.safety+[4,-3,0][method])
  q.service=limit(q.service+[3,0,2][method])
  q.work=limit(q.work+[-1,5,2][method])
  p.merit=limit(p.merit+[1,3,1][method])
  g.energy=limit(g.energy-energy)
  if(who){
    meet(g,who.id,'一同經手「'+task[2]+'」',method===2?5:2)
    p.links.push([t,'共事',who.id]);who.links.push([t,'共事',p.id])
    recordTie(g,who.id,method===2?'合作':'共事',(method===2?'共同協調':'一同經手')+'「'+task[2]+'」')
  }
  g.documents++
  note(g,'立卷','「'+task[2]+'」'+(lead?'議定':'單位採納你的建議')+'「'+task[4+method]+'」。地方預算指標減 '+cost+'，'+ym(due)+' 回查'+task[7]+'。',who?.id)
}
function review(g:Game,v:Project,t:number){
  const p=me(g),q=g.locals[v.place],d=dossiers[v.id]
  const local=[q.service,q.safety,q.support][v.method]
  const pass=v.capacity+Math.round((local-50)/6)>=43+roll(g.w.seed,v.place,v.from,62,38)
  const now=holder(g.w,g.w.seats[v.host??v.seat])?.id
  const next=town(g)!==v.place||p.seat!==v.seat||p.assignment?.seat!==v.host
  const manager=now===undefined?'原單位':g.w.people[now].name
  const lead=next?(p.assignment&&p.seat===v.seat&&v.host===undefined?'你正在外交流，原單位代為跟進。':'你已調離，由'+manager+'接卷。'):''
  v.result=pass?'達標':'限期整改'
  const result=lead+ym(v.from)+'「'+d[2]+'」回查'+d[7]+'，'+(pass?'成果達標，列入考核。':'未達承諾，原經手人須說明。')
  q.support=limit(q.support+(pass?4:-5));q.budget=limit(q.budget+(pass?3:-3))
  p.merit=limit(p.merit+(pass?4:-7));p.trust=limit(p.trust+(pass?2:-4))
  recordResult(p,t,String(d[8]),pass,v.lead)
  note(g,'復核',result,now??undefined)
  if(!pass)enqueue(g,'舊案','「'+d[2]+'」的來函',result,[
    {id:'correct',title:'附上原始材料，說明責任',detail:'整理當年的紀錄，消耗精力，組織評價回升。'},
    {id:'field',title:'聯繫原班子一起補救',detail:'協調受影響的一方。當地可以挽回部分民意。'}
  ],[{label:'原任地',value:placeName(v.place,v.from)},{label:'登記時間',value:date(t)}],v.serial)
}
export function scheduleEvents(g:Game){
  const p=me(g),t=g.w.t
  policyStep(g)
  for(const v of g.projects)if(!v.result&&v.due===t)review(g,v,t)
  if(t>=g.nextWork)newProject(g,t)
  if(!g.start.scenario&&t===g.joined+24){
    p.trust=limit(p.trust+3)
    note(g,'考核','入職滿年。'+(g.start.year===1979?'單位確認留用，轉入正式幹部名冊。':'見習鑑定完成，正式定職。'))
  }
  if(!p.party&&t===g.partyReview){
    enqueue(g,'組織','支部徵詢入黨意願','支部願意安排培養聯絡人。近年的工作和群眾評價將隨材料一併考察。',[
      {id:'join',title:'遞交申請',detail:'投入培訓，滿一年後再看考察結果。'},
      {id:'wait',title:'先專心業務',detail:'保留目前身分，三年後重新考慮。'}
    ])
  }
  if(t===g.exam){
    if(p.trust>=43&&g.documents){
      p.party=true;p.partyFrom=t
      note(g,'組織','培養考察通過，黨內年資自本月起算。')
    }else{g.partyReview=t+48;note(g,'組織','工作紀錄或組織評價不足，兩年後再議。')}
  }
}
export function resolve(g:Game,id:string){
  const p=me(g),t=g.w.t
  if(id.startsWith('mandate-'))return resolvePolicy(g,id)
  if(id.startsWith('work-')){
    const [,n,k]=id.split('-')
    file(g,Number(n),Number(k))
    return
  }
  switch(id){
    case 'join':
      g.exam=t+24;g.energy=limit(g.energy-8)
      note(g,'組織','支部已收件，將於 '+ym(g.exam)+' 進行考察。');break
    case 'wait':g.partyReview=t+72;note(g,'組織','暫緩申請，保留精力投入業務。');break
    case 'field':
    case 'correct': {
      const v=g.projects.find(a=>a.serial===g.agenda[0]?.file)
      if(!v||v.amendment||v.result!=='限期整改')throw Error('舊卷已處理或案號不符。')
      v.amendment={at:t,action:id}
      if(id==='field'){
        const q=g.locals[v.place]
        q.support=limit(q.support+4)
        p.merit=limit(p.merit+2)
      }else{
        p.trust=limit(p.trust+2)
        g.energy=limit(g.energy-8)
      }
      note(g,'補件',placeName(v.place,v.from)+'「'+dossiers[v.id][2]+'」收到'+(id==='field'?'補救方案':'補充說明')+'，原始經手責任仍保留。')
      break
    }
    case 'ack':note(g,'交接','交接清單已讀。新公文按本期分工送達，過去簽署的文件仍可追查。');break
    default:throw Error('找不到對應的決定')
  }
}
