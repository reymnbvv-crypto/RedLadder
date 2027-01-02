import {mayServe} from './officials/model.ts'
import type {Fact} from './api.ts'
import {enqueue,note,type Game} from './life.ts'
import {atWork,me,meet,personPost,town} from './society.ts'
import {boss,canRecommend,holder,sameOffice,type Person} from './officials.ts'
import {hasMeeting} from './council.ts'
import {network,outreach,recordTie,workload} from './network.ts'
import {assignment,brief,recused} from './assignments.ts'
import {date,roll} from './time.ts'

// 上級請託要職、同僚約定互相作證、後輩爭取推薦。先有可履行的對象與條件，
// 才會收到來訪。涉及兩人時只答應一方，之後的實際接洽決定是否履約。
export function approachStep(g:Game){
  const w=g.w,t=w.t,p=me(g),n=g.network
  if(w.offer||g.ended||g.agenda.length||n?.promiseTo||n?.pledges.length||
     p.assignment||p.seat===null||p.retire<=t+12||!mayServe(p,t)||hasMeeting(w))return
  const elapsed=t-(n?.lastVisit??g.joined-18)
  if(elapsed<48||t%6!==0||elapsed<66&&roll(w.seed,p.id,t,221,3)!==0)return
  const available=(o:Person)=>o.id!==p.id&&!recused(g,o)&&o.retire>t+12&&
    o.seat!==null&&holder(w,w.seats[o.seat],false)===o&&atWork(w,o)===town(g)&&sameOffice(w.seats[p.seat!],w.seats[o.seat])
  const nearby=g.contacts.map(id=>w.people[id]).filter(available)
  const first=boss(w,p.id)
  const junior=nearby.filter(o=>canRecommend(w,o.id,t)&&o.ambition>=45)
  const peers=nearby.filter(o=>o.grade===p.grade&&o.goal!=='安穩任滿')
  // 同一任內同一人不重提原條件。近來確曾一起辦事、履約或換了職責，才有再來的理由。
  const seen=n?.requests??[]
  const slots=[
    {kind:'work' as const,candidates:first&&available(first)&&first.grade>p.grade?[first]:[]},
    {kind:'refer' as const,candidates:junior},{kind:'back' as const,candidates:peers}
  ].map(({kind,candidates})=>({kind,candidates:candidates.filter(o=>{
    const last=seen.findLast(x=>x.person===o.id&&x.kind===kind&&x.seat===o.seat&&x.host===p.seat&&
      x.from===p.terms.at(-1)?.from)
    const events=n?.ties[o.id]?.events??[]
    const conflict=events.findLast(x=>['失約','分歧','改投','履約','合作','帶教'].includes(x.kind))
    if(conflict&&['失約','分歧','改投'].includes(conflict.kind)&&t-conflict.at<72)return false
    return !last||!!conflict&&conflict.at>last.at&&['履約','合作','帶教'].includes(conflict.kind)
  })})).filter(x=>x.candidates.length)
  if(!slots.length)return
  const {kind,candidates:pool}=slots[roll(w.seed,p.id,t,222,slots.length)]
  const o=pool[roll(w.seed,p.id,t,223,pool.length)]
  const rival=pool.find(a=>a!==o&&a.grade===o.grade)
  const facts:Fact[]=[
    {key:'visitor',section:'position',label:'來訪人',value:o.name+' · '+personPost(w,o)},
    {key:'deadline',label:'答應後最遲履約',value:date(t+(kind==='work'?5:11))}]
  const ledger=network(g)
  ledger.lastVisit=t
  for(const person of rival&&kind!=='work'?[o,rival]:[o]){
    const history=n?.ties[person.id]?.events.findLast(v=>['履約','合作','帶教'].includes(v.kind))
    if(history)facts.push({key:'history',section:'attachment',label:person.name+' · 前情',value:date(history.at)+' '+history.detail})
    ledger.requests??=[]
    ledger.requests.push({kind,person:person.id,seat:person.seat!,host:p.seat,from:p.terms.at(-1)!.from,at:t})
  }
  const decline={id:'approach-pass',title:'先不作承諾',detail:'聽過來意，這次不接下新工作。'}
  if(kind==='work'){
    const issue=brief(g,assignment(g,o,'主持工作'))
    enqueue(g,'來訪',o.name+'請你主持專項工作「'+issue.title+'」',issue.detail+'可邀同僚具名協辦，交卷時須分功。',[
      decline,{id:'approach-work',title:'接下差事',detail:'答應主持這項工作。',
        next:'在工作安排中排完六個「主持工作」時段，每個實際投入的時段用 5 點精力。'+workload(g),risk:'逾期損及信用。'}
    ],facts,o.id)
    return
  }
  const action=kind==='refer'?'推薦':'公開支持'
  const issue=kind==='refer'?'這期後備培訓只準備一份推薦書':'這次專項只打算替一位同事具名背書'
  const ask=kind==='refer'?'希望你推薦參加後備培訓，仍須另行考察':'希望你為下一項工作公開背書'
  const proposal=(a:Person,b?:Person)=>({
    id:'approach-'+kind+'-'+a.id+(b?'-'+b.id:''),
    title:'答應'+a.name,
    detail:'承諾替'+a.name+'出面，仍須另行辦理。',
    next:'到'+a.name+'的人物檔案接洽「'+action+'」，屆時用 1 個時段和 5 點精力。',
    risk:(b?'改替'+b.name+'出面或逾期':'逾期')+'會失信，組織評價下降。'
  })
  if(rival)facts.push({key:'rival',section:'position',label:'另有請託',value:rival.name+' · '+personPost(w,rival)})
  enqueue(g,'來訪',kind==='refer'?'後備培訓的請託':'同僚提議互相作證',o.name+ask+'。'+issue+'。'+
    (rival?rival.name+'也來爭取。':'')+'依約出面後，對方也願為你經手的工作作證。這份承諾不能保證人事結果。',[
    decline,proposal(o,rival),...(rival?[proposal(rival,o)]:[])
  ],facts,o.id)
}

export function resolveApproach(g:Game,id:string){
  if(!id.startsWith('approach-'))return false
  const {w}=g,d=g.agenda[0]
  if(d?.kind!=='來訪'||d.file===undefined||!d.options.some(o=>o.id===id))throw Error('找不到這次來訪。')
  const [,kind,target,other]=id.split('-')
  const o=w.people[target===undefined?d.file:+target]
  if(w.national&&kind!=='pass'){
    const p=me(g),request=g.network?.requests?.findLast(r=>r.kind===kind&&r.person===o.id)
    if(!request||p.seat!==request.host||p.terms.at(-1)!.from!==request.from||o.seat!==request.seat||
      o.terms.at(-1)!.from>request.at||holder(w,w.seats[o.seat],false)!==o||holder(w,w.seats[p.seat],false)!==p||
      recused(g,o)||kind==='work'&&boss(w,p.id)!==o||kind==='refer'&&!canRecommend(w,o.id,w.t)){
      note(g,'來訪','任職或迴避條件已變，這次來意不再適用，沒有另作承諾。',o.id)
      return true
    }
  }
  if(kind==='work'){
    note(g,'來訪',outreach(g,o,'承接要務'),o.id)
    return true
  }
  if(kind==='pass'){
    const text='聽取'+o.name+'的請託，沒有另外承諾。'
    meet(g,o.id,text);recordTie(g,o.id,'消息',text);note(g,'來訪',text,o.id)
    return true
  }
  const action=kind==='refer'?'推薦':'公開支持',due=w.t+12,rival=other===undefined?undefined:+other
  if(network(g).promiseTo)throw Error('已有未完成的約定。')
  network(g).promiseTo={id:o.id,due,action,...w.national&&{from:w.t},...(rival===undefined?{}:{rival})}
  const text='答應最遲 '+date(due-1)+' 到'+o.name+'的人物檔案「'+action+'」。同一人每半月只能接洽一次。'+
    (rival===undefined?'':'已婉拒'+w.people[rival].name+'，若改替他出面將失信。')
  meet(g,o.id,text);recordTie(g,o.id,'約定',text,rival)
  if(rival!==undefined){
    meet(g,rival,'提出請託')
    recordTie(g,rival,'消息','對方爭取'+action+'，你答應了'+o.name+'。',o.id)
  }
  note(g,'來訪',text,o.id)
  return true
}
