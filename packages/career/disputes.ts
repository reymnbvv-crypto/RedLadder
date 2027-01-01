import {effort,type Decision,type Fact,type Option} from './api.ts'
import {lodge} from './cases.ts'
import {inform,known,knownOriginal,officer,record,tenure,unit,type Tenure} from './events.ts'
import {inspectionPost} from './inspectionCareer.ts'
import {businessExcluded,inLawConflict,relatedOfficer} from './interests.ts'
import {enqueue,note,type Game} from './life.ts'
import {recordTie} from './network.ts'
import {boss,holder,regionKey,sameOffice,title,type Person} from './officials.ts'
import {detained,mayLead,mayServe,mayVote} from './officials/model.ts'
import {me} from './society.ts'
import {limit,roll,ym} from './time.ts'

type Mode='核對'|'失實'|'排斥'
type Stage='待說明'|'待核實'|'待答覆'|'移送'|'已結'
export type Representation={
  // seen 僅記收件時的分管人。原信另行密送，不能以當時的人號推定後續知情或授權。
  id:number;at:number;place:number;by:number;target:number;seen?:number
  origin:Tenure;role:Tenure;mode:Mode;stage:Stage;due:number
  roster:string;allegation:string;papers:string[];reply?:string;received?:string
  referred?:string;closed?:number;result?:string;correction?:string
}
export type Disputes={options:Option[];history:Fact[];notice:string}
const stamp=(id:number)=>'representation/'+id+'/'
const label=(r:Representation)=>'第 '+(r.id+1)+' 件 · '+ym(r.at)
const deadline=(r:Representation,actor:number)=>'petition-'+r.id+'-'+actor+'-'
function office(g:Game,p:Person){
  const {w}=g,s=p.seat===null?undefined:w.seats[p.seat]
  if(s&&!p.assignment&&!p.supervision&&!inspectionPost(g,p.id)&&mayServe(p,w.t)&&holder(w,s,false)===p&&(!s.party||mayVote(p,w.t)))return s
}
function friction(g:Game,id:number){
  const {w}=g
  return !!g.network?.ties[id]?.events.some(e=>w.t-e.at<=48&&['競逐','分歧','失約','改投','疏遠'].includes(e.kind))||
    me(g).links.some(([at,kind,other])=>other===id&&kind==='競逐'&&w.t-at<=48)
}
const recuse=(g:Game,a:number,b:number)=>inLawConflict(g.w,a,b)||relatedOfficer(g,a,b)
function supervisor(g:Game,target:Person){
  const role=office(g,target),lead=role&&boss(g.w,target.id,false),seat=lead&&office(g,lead)
  // 代理人仍可能有自己的正式職務，不能拿代理席的級別當作他的實任分工。
  if(role&&lead&&seat&&seat.grade>role.grade&&mayLead(lead,g.w.t)&&
    !businessExcluded(g,lead.id,seat.place,'組織')&&!recuse(g,lead.id,target.id))return lead
}
function recipient(g:Game,by:number,target:Person){
  const lead=supervisor(g,target)
  if(lead&&!recuse(g,lead.id,by))return lead.id
}
function canExclude(g:Game,by:Person,target:Person){
  return supervisor(g,target)===by&&friction(g,by.id===g.w.player?target.id:by.id)
}
function contacts(g:Game){
  const p=me(g),s=office(g,p)
  if(!g.w.national||!s||g.ended)return []
  // 只接受本人能見的現任同事，中央不同機關、掛職、已離任、家庭迴避均排除。
  return g.contacts.flatMap(id=>{
    const q=g.w.people[id],place=q&&office(g,q)
    return place&&!recuse(g,p.id,id)&&sameOffice(s,place)?[q]:[]
  }).sort((a,b)=>Number(friction(g,b.id))-Number(friction(g,a.id)))
}
function choices(g:Game,blocked:boolean){
  const {w}=g,p=me(g)
  const last=g.disputes?.findLast(r=>r.by===p.id)
  // 摘由不含反映者。不能從個別同事的按鈕狀態反查具名人。
  const underReview=g.disputes?.some(r=>r.target===p.id&&r.stage!=='已結')
  const reason=underReview?'本人分工核對中，待結案後可再送。':blocked?'請先處理目前來文。':last&&last.at+24>w.t?'前次已受理，'+ym(last.at+24)+' 起可再送。':
    g.visits.length>=3?'本期時段已用完。':g.energy<4?'需 4 點精力。':undefined
  return contacts(g).slice(0,3).flatMap(q=>{
    const s=w.seats[q.seat!],name=q.name+'（'+title(s,w.t)+'）'
    const prefix=[w.t,p.seat,p.terms.at(-1)!.from,q.id,s.id,q.terms.at(-1)!.from].join('/')+'/'
    const onFile=g.disputes?.some(a=>a.stage!=='已結'&&a.by===p.id&&a.target===q.id)
    const row=(mode:Mode,heading:string,detail:string,confirm?:string)=>({
      target:q.id,mode,option:{id:prefix+mode,title:heading+' · '+q.name,detail:name+'。'+detail,cost:effort(4,1),
        disabled:reason||(onFile?'同一人的材料已在核對。':undefined),confirm} as Option})
    const list=[row('核對','核對分工','請組織按任職原件核對這次署名。保留異議，不預先認定責任。'),
      row('失實','捏造未到任','明知對方已到任，仍具名指稱冒領實績。原簽與本人知情都有紀錄，可能遭追責。',
        '你已會核分工聯。仍要捏造'+q.name+'未到任並具名反映？')]
    if(canExclude(g,p,q))list.push(row('排斥','排除異議者','因個人分歧批示不讓下屬參與聯辦，可能構成打擊報復。本次不能撤銷對方職務。',
      '要因先前分歧將'+q.name+'排除在本次聯辦之外？'))
    return list
  })
}
export function disputesView(g:Game,blocked=false):Disputes{
  const who=officer(me(g).id),history:Fact[]=[]
  for(const r of (g.disputes??[]).toReversed()){
    const seen=r.papers.flatMap(k=>known(g,who,k).map(h=>h.text))
    if(seen.length)history.push({label:label(r),value:seen.join(' ')})
  }
  return {options:choices(g,blocked).map(a=>a.option),history,
    notice:'僅列當期與你共事且能核對分工的同事。具名反映只啟動核對，指控、澄清及對經手人的追責分開送達。實際收付款或案件線索請依原件反映。'}
}
function signed(g:Game,r:Representation,kind:string,text:string,by:number,readers:number[],links:string[]){
  const id=stamp(r.id)+r.papers.length,officeKey=unit(regionKey(r.place))
  const witnesses=[...new Set(readers.filter(a=>!g.w.people[a].death))].map(officer)
  record(g,{id,at:g.w.t,kind,subject:by,actors:[officeKey,...witnesses],links,text,place:regionKey(r.place)},witnesses)
  r.papers.push(id)
  if(witnesses.includes(officer(g.w.player!)))note(g,kind,text)
  return id
}
function report(g:Game,r:Representation,kind:string,text:string,subject:number,links:string[]){
  const id=signed(g,r,kind,text,subject,[r.target,r.by],links)
  // 雙方可收到本人涉及的結果。主管只按送達當期的原分工收通知，不移交原信或追認親歷。
  const target=g.w.people[r.target],now=tenure(g.w,target)
  if(!now||now.holder!==r.role.holder||now.seat!==r.role.seat||now.from!==r.role.from||
    now.region!==r.role.region||now.tour!==undefined)return
  const lead=recipient(g,r.by,target)
  if(lead===undefined)return
  inform(g,id,officer(lead),'通知',text,unit(regionKey(r.place)))
  if(lead===g.w.player)note(g,kind,text)
}
function open(g:Game,by:Person,target:Person,mode:Mode){
  const {w}=g,a=office(g,by),b=office(g,target),origin=tenure(w,by),role=tenure(w,target)
  if(!a||!b||!origin||!role||!sameOffice(a,b)||mode==='排斥'&&!canExclude(g,by,target))throw Error('兩人分工已變。')
  const list=g.disputes??=[],id=list.length,place=a.place,at=w.t
  const readers=[officer(by.id),officer(target.id)]
  const roster=stamp(id)+'roster',allegation=stamp(id)+'letter'
  const seen=recipient(g,by.id,target)
  const r:Representation={id,place,origin,role,at,by:by.id,target:target.id,mode,seen,
    stage:target.id===w.player?'待說明':'待核實',due:at+2,roster,allegation,papers:[]}
  // 分工聯兩人都見過，具名反映另行密送。收到摘由的一方不能藉連結調閱具名人。
  record(g,{id:roster,at,kind:'分工核對聯',subject:target.id,office:role,place:regionKey(place),
    actors:[unit(regionKey(place)),...readers],text:ym(at)+'按在冊分工核對，'+target.name+'已到任'+title(b,at)+'。'},readers)
  const kind=mode==='核對'?'具名核對申請':mode==='失實'?'具名失實反映':'打擊報復批示'
  const text=mode==='核對'?'請核對'+target.name+'在分工表上的署名及到任時間。':
    mode==='失實'?'具名反映稱'+target.name+'尚未到任卻在當期材料署名。':'因個人分歧，批示將'+target.name+'排除在本期聯辦以外。'
  record(g,{id:allegation,at,kind,subject:by.id,office:origin,place:regionKey(place),links:[roster],
    actors:[officer(by.id),unit(regionKey(place))],conduct:{affected:target.id},text},[officer(by.id)])
  r.papers.push(roster,allegation)
  list.push(r)
  if(mode==='排斥'){
    // 只影響本次具體合作。名冊、舊實績和原簽均不得刪除。
    const peer=by.id===w.player?target:by
    recordTie(g,peer.id,'分歧','本期聯辦因分歧中止，分工紀錄送核。')
    const bonds=g.network?.help[by.id]?.[target.id]
    if(bonds)bonds[3]=Math.max(bonds[3]??0,at+2)
  }
  if(by.id===w.player)note(g,'具名收件',text+'材料已收，尚未作結論。',target.id)
  if(target.id===w.player){
    const message=mode==='排斥'?'本期你被排除在聯辦之外，組織請你說明當時分工。':
      '有人反映你未到任就在材料上署名。這是來信的說法，尚未查實。'
    r.received=signed(g,r,'分工核對通知',message,target.id,[target.id],[roster])
    invite(g,r)
  }
  return r
}
export function disputeAction(g:Game,key:string,blocked=false){
  const a=choices(g,blocked).find(x=>x.option.id===key)
  if(!a||a.option.disabled)throw Error(a?.option.disabled??'同事、任期或受理條件已改變。')
  open(g,me(g),g.w.people[a.target],a.mode)
  g.energy-=4
  g.visits.push(-1)
}

function invite(g:Game,r:Representation){
  const target=r.stage==='待說明',person=target?r.target:r.by
  const body=g.book.facts[r.received!].text
  const ask=target?'核對你在當期的分工與到任時間':'核對你署名的反映與分工原件'
  enqueue(g,target?'分工核對':'具名說明',ask,body,options(g,r),[
    {label:'事由',value:label(r)},
    {label:'本人曾見',value:g.book.facts[r.roster].text},
    {label:'處理範圍',value:'按原任期查核，不授予接任後的卷宗或簽批權。'}
  ],r.id)
}
function options(g:Game,r:Representation):Option[]{
  const prefix=deadline(r,me(g).id)
  const doc=knownOriginal(g,officer(me(g).id),r.roster),held=detained(me(g),g.w.t)
  const list:Option[]=r.stage==='待說明'?[
    {id:prefix+'record',title:'以原分工聯申辯',detail:'交回自己簽收的分工聯，請核對原任期。',disabled:!doc?'原聯待查。':undefined},
    {id:prefix+'explain',title:'陳述當時工作',detail:'說明到崗經過，請收件單位另調任期檔。'},
    {id:prefix+'reserve',title:'暫不陳述',detail:'交由單位核實，沒有答覆也不推定指控屬實。'}
  ]:[
    {id:prefix+'correct',title:'更正並附原聯',detail:'另作書面更正。原反映仍在案，經手責任另查。',disabled:!doc?'原聯待查。':undefined},
    {id:prefix+'maintain',title:'維持原說法',detail:'保留原說法，交由組織將任期、簽收與陳述一併查核。'}]
  if(held)for(const row of list)if(/-(record|correct)$/.test(row.id))row.disabled='人身受限，暫不能調取原聯。'
  return list
}
export function disputeDecision(g:Game,entry:Game['agenda'][number]):Decision{
  const r=g.disputes?.[entry.file??-1],p=me(g)
  if(!r||!(r.stage==='待說明'&&r.target===p.id||r.stage==='待答覆'&&r.by===p.id)||
    !entry.options[0]?.id.startsWith(deadline(r,p.id))||!r.received||!known(g,officer(p.id),r.received).length)
    return {kind:entry.kind,title:'核對通知失效',body:'送達對象或答覆階段已改變。',facts:[],
      options:[{id:'notice-expired-petition',title:'結束這份待辦',detail:'不代當事人答覆。'}]}
  return {...entry,options:options(g,r)}
}
export function resolveDispute(g:Game,id:string){
  const entry=g.agenda[0],r=g.disputes?.[entry?.file??-1],p=me(g)
  if(!r||!entry||!id.startsWith(deadline(r,p.id))||!disputeDecision(g,entry).options.some(o=>o.id===id&&!o.disabled))
    throw Error('核對通知或答覆階段已改變。')
  const key=id.slice(deadline(r,p.id).length)
  if(r.stage==='待說明'){
    r.reply=signed(g,r,'本人說明',key==='record'?'檢附分工聯，請核實署名時的職務。':
      key==='explain'?'已說明到任經過，請另調檔案。':'本人暫不陳述。',p.id,[p.id],key==='record'?[r.received!,r.roster]:[r.received!])
    r.stage='待核實'
    r.due=g.w.t+(key==='record'?1:key==='explain'?2:3)
  }else{
    if(key==='correct')r.correction=signed(g,r,'具名更正','已交回分工聯並書面更正，原簽仍交查核。',p.id,[p.id],[r.roster,r.allegation])
    else signed(g,r,'維持陳述','已表示維持原說法。',p.id,[p.id],[r.allegation])
    refer(g,r)
  }
}
function refer(g:Game,r:Representation){
  const issue=r.mode==='失實'?'誣告陷害':'打擊報復'
  // 收件人只轉送具體原件，惡意及責任仍要經既有取證、核對、申辯、審理及救濟。
  const c=lodge(g,{at:g.w.t,subject:r.by,cause:'舉報',issue,place:r.place,fact:r.allegation,
    extra:[r.roster,...(r.correction?[r.correction]:[])],mandatory:true},true)
  r.referred=c.id
  r.stage='移送'
  if(r.by===g.w.player)note(g,'具名材料','原件交主管機關核實。收件尚未認定本人責任。')
}
function close(g:Game,r:Representation,result:string){
  r.result=result
  r.stage='已結'
  r.closed=g.w.t
}
function audit(g:Game,r:Representation){
  const {w}=g,person=w.people[r.target]
  // 熟人傳聞不能代替到任日。對方當年的任期不因換人、停職或者退休而消失。
  const previous=tenure(w,person,r.at),roster=g.book.facts[r.roster],letter=g.book.facts[r.allegation]
  const actual=previous&&roster.office&&previous.from===roster.office.from&&previous.seat===roster.office.seat&&
    previous.holder===roster.office.holder&&previous.tour===undefined&&roster.subject===r.target&&roster.at===r.at
  if(!actual){
    signed(g,r,'核對未結','任期與簽收紀錄尚不完整，不能據此認定冒領或惡意。',r.target,[r.by,r.target],[r.allegation])
    return close(g,r,'證據不足')
  }
  const text=person.name+'在當期確已到任，署名符合分工。'+(r.mode==='排斥'?'收回排除批示，原有分工不變。':'未認定冒領。')
  report(g,r,'反映澄清',text,r.target,[r.roster])
  if(r.mode==='核對')return close(g,r,'核對完成')
  if(!letter.links?.includes(r.roster)||!knownOriginal(g,officer(r.by),r.roster))return close(g,r,'未核得經手人知情')
  if(r.by!==w.player)return refer(g,r)
  r.stage='待答覆'
  r.received=signed(g,r,'具名說明通知','原分工聯與你的具名批註不符，請說明。',r.by,[r.by],[r.allegation,r.roster])
  invite(g,r)
}
function follow(g:Game,r:Representation){
  const {w}=g,c=g.cases.files[r.referred!]
  if(c.stage==='合併'&&c.into){r.referred=c.into;return}
  if(c.stage!=='結案')return
  const result=c.result?.find(row=>row.subject===r.by&&row.facts.includes(r.allegation)&&row.facts.includes(r.roster)&&
    row.liability===(r.mode==='失實'?'誣告陷害':'打擊報復'))
  if(!result){
    signed(g,r,'核查答覆','個人責任未經證實，沒有另扣信用。',r.by,[r.by],[r.allegation])
    return close(g,r,'未證實')
  }
  const by=w.people[r.by]
  if(!by.death)by.trust=limit(by.trust-(r.correction?2:5))
  const fact='核實'+by.name+'的'+result.liability+'責任。'+(r.correction?'另附本人書面更正。':'')+'處理依所送達的決定。'
  report(g,r,'反映追責',fact,r.by,[r.roster,r.allegation])
  if(w.player===r.target||w.player===r.by)recordTie(g,w.player===r.target?r.by:r.target,'疏遠',fact)
  close(g,r,result.liability)
}
function opportunity(g:Game){
  const {w}=g,p=me(g)
  if(w.t-g.joined<12||w.t%6!==0||g.disputes?.some(r=>w.t-r.at<48||r.stage!=='已結'))return
  // 只在當事人有近期競爭或失和時反應，不對全國名冊擲骰，也不用尚未送達的案情。
  // 自治人物初始操守為 68～98。只從其中低端且爭取意願強的本人尋找，毋須先涉案。
  const q=contacts(g).find(a=>friction(g,a.id)&&a.integrity<74&&a.ambition>=65&&
    roll(w.seed,a.id,w.t,2246,100)<Math.min(36,8+Math.floor((a.ambition-a.integrity)/3)))
  if(q)open(g,q,p,canExclude(g,q,p)?'排斥':'失實')
}
export function disputeStep(g:Game){
  if(!g.w.national||g.ended)return
  for(const r of g.disputes??[]){
    if(r.stage==='待核實'&&r.due<=g.w.t)audit(g,r)
    else if(r.stage==='移送')follow(g,r)
  }
  opportunity(g)
}
