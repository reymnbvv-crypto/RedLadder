import type {Decision,RecordLine,Setup,View} from './api.ts'
import {type Society,home,me,town,meet} from './society.ts'
import {date,limit,roll,year,ym} from './time.ts'
import {boss,placeName} from './officials.ts'
import {money,marry,relocate,rates,payFor} from './family.ts'
import dossiers from '../../data/scenarios/portfolios.json' with {type:'json'}

type Project={
  id:number;from:number;due:number;seat:number;place:number;owner:number;supervisor:number|null;method:number
  capacity:number;host?:number;result?:string
}
export type Game=Society & Pick<View,'start'|'focus'|'schedule'|'energy'|'briefing'|'log'|'ended'> & {
  joined:number;agenda:Decision[];projects:Project[];nextWork:number;visits:number[];promise:number;care:number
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
export function enqueue(g:Game,kind:string,title:string,body:string,options:Decision['options'],facts:Decision['facts']=[]){
  g.agenda.push({kind,title,body,options,facts})
}
function newProject(g:Game,t:number){
  const p=me(g), leader=boss(g.w,p.id), place=town(g)
  let available=dossiers.map((d,i)=>({d,i})).filter(({d,i})=>Number(d[0])<=year(t)&&year(t)<=Number(d[1])&&!g.projects.slice(-7).some(project=>project.id===i))
  if(!available.length)available=dossiers.map((d,i)=>({d,i})).filter(({d})=>Number(d[0])<=year(t)&&year(t)<=Number(d[1]))
  const same=available.filter(({d})=>p.field===d[8])
  if(same.length&&roll(g.start.seed,place,t,55,2))available=same
  const first=g.projects.length===0
  const {i,d}=first&&g.start.year===1991&&place<=2?{i:8,d:dossiers[8]}:first&&g.start.year===1979&&p.field==='農業'?{i:0,d:dossiers[0]}:
    available[roll(g.start.seed,place,t,54,available.length)]
  const role=p.assignment?'交流組提出初步意見':p.grade===0?'撰寫報告':p.grade<=2?'擬定執行方案':p.grade<=4?'主持協調':'召集跨區會商'
  const head=leader?leader.name+'請你'+role:'由你'+role
  const details=[
    '加做現場核查，進度較慢。公共服務和安全優先，需多用地方預算。',
    '搶在考核前見效，能帶動就業。若追蹤不到位，日後由原經手人說明。',
    '交由兩方協作，節省公帑。考驗人脈、履約紀錄與協調能力。'
  ]
  enqueue(g,'施政',String(d[2]),head+'。'+d[3],details.map((detail,k)=>({id:'work-'+i+'-'+k,title:String(d[4+k]),detail})),
    [{label:'經手地',value:placeName(place,t)},{label:'後續查驗',value:String(d[7])}])
  g.nextWork=t+29+roll(g.w.seed,p.id,t,51,18)
}
function file(g:Game,id:number,method:number){
  const {w}=g,t=w.t,p=me(g),place=town(g),who=boss(w,p.id),q=g.locals[place]
  const task=dossiers[id],cost=[7,4,1][method],special=p.field===task[8]?8:0
  const strength=method===0?(p.skill+g.energy)/2:method===1?(p.merit+q.safety)/2:(p.trust+q.support)/2
  const capacity=Math.round(strength)+special+(q.budget<cost?-18:0)
  const due=t+20+roll(w.seed,place,t,56,24)
  g.projects.push({id,from:t,due,place,seat:p.seat!,owner:p.id,host:p.assignment?.seat,supervisor:who?.id??null,method,capacity})
  q.budget=limit(q.budget-cost)
  q.safety=limit(q.safety+[6,-3,1][method])
  q.service=limit(q.service+[4,0,2][method])
  q.work=limit(q.work+[0,7,3][method])
  p.merit=limit(p.merit+[2,6,1][method])
  g.energy=limit(g.energy-[8,4,6][method])
  if(who){
    meet(g,who.id,'一同經手「'+task[2]+'」',method===2?5:2)
    p.links.push([t,'共事',who.id]);who.links.push([t,'共事',p.id])
  }
  g.documents++
  note(g,'立卷','「'+task[2]+'」採用「'+task[4+method]+'」。地方預算指標減 '+cost+'，'+ym(due)+' 回查'+task[7]+'。',who?.id)
}
function review(g:Game,v:Project,t:number){
  const p=me(g),q=g.locals[v.place],d=dossiers[v.id]
  const pass=v.capacity+Math.floor((v.method===2?q.support:q.safety)/5)>=35+[0,15,6][v.method]+roll(g.w.seed,v.place,v.from,62,43)
  const now=g.w.seats[v.host??v.seat].person
  const next=town(g)!==v.place||p.seat!==v.seat||p.assignment?.seat!==v.host
  const manager=now===null?'原單位':g.w.people[now].name
  const lead=next?(now===p.id?'你正在外交流，原單位代為跟進。':'你已調離，由'+manager+'接卷。'):''
  v.result=pass?'達標':'限期整改'
  const result=lead+ym(v.from)+'「'+d[2]+'」回查'+d[7]+'，'+(pass?'成果達標，列入考核。':'未達承諾，原經手人須說明。')
  q.support=limit(q.support+(pass?6:-5));q.budget=limit(q.budget+(pass?5:-4))
  p.merit=limit(p.merit+(pass?6:-9));p.trust=limit(p.trust+(pass?3:-4))
  note(g,'復核',result,now??undefined)
  if(!pass)enqueue(g,'舊案','「'+d[2]+'」的來函',result,[
    {id:'correct',title:'附上原始材料，說明責任',detail:'整理當年的紀錄，消耗精力，組織評價回升。'},
    {id:'field',title:'聯繫原班子一起補救',detail:'協調受影響的一方。當地可以挽回部分民意。'}
  ],[{label:'原任地',value:placeName(v.place,v.from)},{label:'登記時間',value:date(t)}])
}
export function scheduleEvents(g:Game){
  const p=me(g),h=home(g),t=g.w.t
  for(const v of g.projects)if(!v.result&&v.due===t)review(g,v,t)
  if(t>=g.nextWork)newProject(g,t)
  if(t===g.joined+24){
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
  if(!h.spouse&&h.nextMarriage===t)enqueue(g,'家事','留在同一座城','有人願意和你成家，前提是往後遇到調動要先商量。婚後雙方各自保留部分收入。',[
    {id:'marry',title:'成家，一起負擔生活',detail:'配偶有自己的職業和去留意願。'},
    {id:'single',title:'暫緩婚事',detail:'三年後再考慮。'}
  ])
  if(t===g.promise){
    if(g.care>=5){h.harmony=limit(h.harmony+9);note(g,'家事','你履行了陪伴承諾，一家人按約在家團聚。')}
    else{h.harmony=limit(h.harmony-12);note(g,'家事','你答應過這半年多回家，最後仍然失約。')}
    g.promise=-1
  }
  if(t===h.nextCare){
    const cost=3*rates(t)[1]
    enqueue(g,'家事','家裡來了封急信','老人出院後需要一段時間照護。家裡希望你這半年多抽空回來。',[
      {id:'care',title:'答應回家輪班',detail:'接下來半年安排至少五個照顧家庭時段，或直接採用照顧家庭方針。'},
      {id:'nurse',title:'與家人合請看護',detail:'家計需支出 '+money(cost)+'，不足部分形成借款。'}
    ],[{label:'可動用存款',value:money(h.cash)}])
    h.nextCare=t+120+2*roll(g.w.seed,p.id,t,12,48)
  }
}
export function resolve(g:Game,id:string){
  const p=me(g),f=home(g),t=g.w.t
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
    case 'marry':
      marry(f,g.w.seed,t)
      note(g,'家事','與'+f.spouse!.name+'成家。'+f.spouse!.job+'的收入有七成二繳入家用。');break
    case 'single':f.nextMarriage=t+72;note(g,'家事','婚事暫緩，三年後再議。');break
    case 'move':
      relocate(f,town(g),t)
      note(g,'家事','一家人搬到新任地，配偶需重新找工作。');break
    case 'apart':note(g,'家事','暫時分居兩地，下次月結起分攤兩地開銷。');break
    case 'care':g.promise=t+12;g.care=0;note(g,'家事','已答應家裡，半年內安排五個照護時段。');break
    case 'nurse':
      payFor(f,t,3*rates(t)[1],'聘請看護',town(g),'父母')
      f.harmony=limit(f.harmony+4);note(g,'家事','照護費已付，詳見家庭帳。');break
    case 'field': {
      const q=g.locals[g.projects.findLast(v=>v.due===t)!.place]
      q.support=limit(q.support+4)
      p.merit=limit(p.merit+3);note(g,'補件','原單位收到補救方案，舊有簽字和經手責任仍保留。');break
    }
    case 'correct':
      p.trust=limit(p.trust+4);g.energy=limit(g.energy-10);note(g,'補件','原卷附上補充說明，保留初版和補件日期。');break
    case 'ack':note(g,'交接','交接清單已讀。新公文按本期分工送達，過去簽署的文件仍可追查。');break
    default:throw Error('找不到對應的決定')
  }
}
