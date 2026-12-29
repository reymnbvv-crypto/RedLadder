import type {Candidate,Contest,Hooks,OfficeWorld,Person,Review,Seat} from './model.ts'
import {eligibility,pick,sponsor} from './appointments.ts'
import {yearAt,title,local,provincial} from './regions.ts'

/** 僅保留會參與後續比較的近三年紀錄。任期、原件、參與人留在原卷宗。 */
export function recordResult(p:Person,t:number,field:string,success:boolean,lead:boolean){
  const rows=p.results??=[]
  while(rows.length&&rows[0][0]<=t-72)rows.shift()
  rows.push([t,field,success,lead])
}

export function procedure(s:Seat,t:number){
  if(s.party){
    if(s.chief&&!title(s,t).includes('地委')&&yearAt(t)>=1982)return '黨內考察、全委會選舉及報批'
    return '黨內推薦、組織考察及任命'
  }
  const elect=yearAt(t)>=1981&&!provincial(s.place)&&(s.chief||s.grade===(local(s.place)?3:5))&&!title(s,t).includes('行署')
  return elect?'提名、考察及補選':'推薦、考察及任命'
}

export function priority(w:OfficeWorld,s:Seat){
  const objectives=s.party?['培養幹部','班子協調','異地交流']:s.chief?
    ['主持全局','跨區協調','舊案接續']:['對口實績','舊案接續','專業歷練']
  return objectives[pick(w.seed,s.id,s.opening!.since,411,objectives.length)]
}

function evidence(w:OfficeWorld,s:Seat,p:Person,t:number,focus:string,h:Hooks){
  let file=0,leading=0,failed=0
  for(const [at,field,success,lead] of p.results??[]){
    if(at<=t-72||at>t)continue
    if(!success){failed++;continue}
    if(lead)leading++
    file+=1+(field===s.field?1:0)+(lead?1:0)
  }
  const current=w.seats[p.seat!]
  const different=p.tours.length>0||p.terms.some(a=>w.seats[a.seat].place!==current.place)
  const led=leading>0||current.chief||p.terms.some(a=>w.seats[a.seat].chief)
  const managed=!!current.party||p.terms.some(a=>w.seats[a.seat].party)
  const trained=p.links.some(([at,kind])=>kind==='推薦'&&at>=t-72&&at<=t)
  const relevant=Math.max(file,h.evidence?.(p.id,s.id)??0)
  const ability=focus==='主持全局'?led:focus==='培養幹部'?trained:focus==='班子協調'?managed:
    focus==='對口實績'?p.field===s.field||current.field===s.field:
    focus==='專業歷練'?p.skill>=75:focus==='舊案接續'?!!file&&!failed:different
  // 同一件事只採最有力的一份佐證。缺乏任內實績時仍可查核任職及交流經歷。
  const cross=Math.max(0,(ability?3:0)+(different?1:0)+(led?1:0)-failed)
  const record=Math.min(5,Math.max(0,relevant-failed))
  return {file:record,cross,support:Math.max(-3,Math.min(3,h.support?.(p.id,s.id)??0)),failed}
}

// 只對正式入圍者查證，其他人不需要保存資料。初排與核實分數分開，後續請益不能補寫當時的履歷。
export function shortlist(w:OfficeWorld,s:Seat,rows:Candidate[],h:Hooks):Contest{
  const t=w.t
  const focus=s.opening!.priority??=priority(w,s)
  for(const row of rows){
    const p=w.people[row.id]
    const facts=evidence(w,s,p,t,focus,h)
    const sponsorSeat=row.sponsor===null?null:w.people[row.sponsor].seat
    row.record={...facts,sponsorSeat}
  }
  return {since:t,decision:t+1,start:t+2,candidates:rows,procedure:procedure(s,t),priority:focus}
}

function pendingReview(w:OfficeWorld){
  for(const id of w.pending){
    const c=w.seats[id].opening?.contest
    if(c&&c.answer==='accept'&&!c.review&&c.decision>w.t&&c.candidates.some(a=>a.id===w.player))return c
  }
}
export function reviewOptions(w:OfficeWorld):{id:Review;title:string;detail:string;disabled?:string}[]{
  const c=pendingReview(w)
  if(!c||c.candidates.length<2)return []
  const mine=c.candidates.find(row=>row.id===w.player)!
  const facts=mine.record!
  // 強弱懸殊或沒有可核的新資料時不打斷快轉。
  if(!facts.file&&!facts.cross||Math.abs(mine.score-c.candidates.find(row=>row.id!==w.player)!.score)>1100)return []
  const options:{id:Review;title:string;detail:string;disabled?:string}[]=[]
  if(facts.file&&w.difficulty!=='寬鬆')options.push({id:'review-file',title:'調回原卷，核對本人分工',
    detail:'占一個時段。用最近三年已核實的工作，說明你在「'+c.priority+'」上的成果與責任。'})
  if(facts.cross)options.push({id:'review-cross',title:'請相關單位核對任職經歷',
    detail:'占一個時段。查核與「'+c.priority+'」有關的歷練、主持與跨區交接。'+(w.difficulty==='寫實'?'時間緊迫，未有跨地或主持紀錄時難以查實。':'')})
  if(!options.length)return []
  options.push({id:'review-pass',title:'按已有材料參評',detail:w.difficulty==='寬鬆'?'已自動附本人可查的原卷，保留時段。':'交由組織例行核實，保留時段辦理本職工作。'})
  return options
}
export function submitReview(w:OfficeWorld,id:string){
  const item=reviewOptions(w).find(option=>option.id===id)
  if(!item)throw Error('這次考察已截止或沒有可核實的材料。')
  pendingReview(w)!.review=item.id
}

function verify(w:OfficeWorld,s:Seat,c:Contest,row:Candidate,h:Hooks){
  const p=w.people[row.id],facts=row.record!
  let method:Review='review-pass'
  if(p.id===w.player){
    method=c.review??method
    if(w.difficulty==='寬鬆'&&method==='review-pass')method='review-file'
  }else{
    const willingness=(w.difficulty==='寬鬆'?-40:w.difficulty==='寫實'?22:0)+p.ambition-h.family(row.id)/2
    if(pick(w.seed,p.id,c.since,s.id+409,100)<willingness){
      method=facts.file>=facts.cross?'review-file':'review-cross'
    }
  }
  // 一次比較只認列一套補充資料。推薦者必須仍在原職，且有權出面。
  const referred=row.sponsor!==null&&sponsor(w,p,w.t)===row.sponsor&&w.people[row.sponsor].seat===facts.sponsorSeat
  const passed=Math.min(2,facts.file)
  const cross=w.difficulty==='寫實'&&facts.cross<3?0:facts.cross
  const extra=method==='review-file'?facts.file:method==='review-cross'?cross:0
  const proof=Math.max(passed,extra)
  const oldSupport=facts.support
  const support=h.support?Math.max(-3,Math.min(3,h.support(row.id,s.id))):oldSupport
  row.verified=row.score+(proof+support-Math.min(3,facts.failed)+(referred?1:row.sponsor===null?0:-1))*100
  if(!referred&&row.sponsor!==null){row.sponsor=null;row.reason='原推薦已失效，改按本人履歷比較'}
  row.proof=proof>passed&&method==='review-cross'?'相關單位核實對口歷練':proof>passed?'原卷確認工作分工':
    facts.failed?'近期仍有未達標紀錄':passed?'例行核實近期工作':'以已有任職經歷參評'
}
export function adjudicate(w:OfficeWorld,s:Seat,c:Contest,h:Hooks){
  const rows=c.candidates.filter(row=>(row.id!==w.player||c.answer==='accept')&&!eligibility(w,row.id,s.id,c.start))
  for(const row of rows)verify(w,s,c,row,h)
  return rows.sort((a,b)=>b.verified!-a.verified!||a.id-b.id)
}
