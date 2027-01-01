import {assisted} from '../api.ts'
import {assessmentDimensions,assessmentOf,type AssessmentDimension,type Candidate,type Contest,type Hooks,type OfficeWorld,type Person,type Review,type ResultSource,type ReviewFile,type Seat} from './model.ts'
import {ym} from '../time.ts'
import {developmentTransfer,dossier,eligibility,pick,priority,sponsor} from './appointments.ts'
export {priority} from './appointments.ts'
import {boss,conflicts,holder,yearAt,title,local,provincial} from './regions.ts'
import {businessExcluded,inLawConflict} from '../interests.ts'

/** 補件須查近三年原件，較早的主持成果只留年度摘要。 */
export function recordResult(p:Person,t:number,field:string,success:boolean,lead:boolean,dimension?:AssessmentDimension,handledAt=t,source?:ResultSource){
  const rows=p.results??=[]
  while(rows.length&&rows[0][0]<=t-72)rows.shift()
  // 一次驗收只入卷一次。專項任務另註實際主題，保留原業務線供查核分工。
  // 同期辦結可直接查首欄。延後回查保留經手日，同級調任仍可作本級實績，另查是否屬於新任期。
  if(source)rows.push([t,field,success,lead,dimension??null,handledAt,source])
  else if(handledAt<t)rows.push([t,field,success,lead,dimension??null,handledAt])
  else rows.push(dimension?[t,field,success,lead,dimension]:[t,field,success,lead])
  if(success&&lead){
    // 十年內各年度只保留一項主持紀錄，按驗收日入檔，跨任期仍跟隨原承辦人。
    const past=p.achievements??=[]
    while(past.length&&past[0][0]<=t-240)past.shift()
    if(past.length&&yearAt(past.at(-1)![0])===yearAt(t))past.pop()
    past.push(dimension?[t,field,dimension]:[t,field])
  }
}

/** 僅列本人近三年經手的已結工作，不查他人材料、考察分數或內部意見。 */
export function assessmentSummary(w:OfficeWorld):{label:string;value:string}[]{
  if(!w.national||w.player===null)return []
  const p=w.people[w.player],totals=new Map<AssessmentDimension,{ok:number;led:number;failed:number;last:number}>()
  for(const [at,field,success,lead,dimension] of p.results??[]){
    if(at<=w.t-72||at>w.t||at<p.entered)continue
    const key=dimension??assessmentOf(field)
    if(!key)continue
    const count=totals.get(key)??{ok:0,led:0,failed:0,last:at}
    count.last=Math.max(count.last,at)
    if(success){count.ok++;if(lead)count.led++}
    else count.failed++
    totals.set(key,count)
  }
  return assessmentDimensions.flatMap(label=>{
    const c=totals.get(label)
    return c?[{label,value:'近三年達標 '+c.ok+' 件（其中主持 '+c.led+' 件），未達標 '+c.failed+' 件 · 最近 '+ym(c.last)}]:[]
  })
}

export function procedure(s:Seat,t:number){
  if(s.agency){
    if(s.party)return '黨內推薦、中央組織考察及任命'
    if(s.grade===8)return yearAt(t)>=1983?'總理提名、全國人大或常委會決定及國家主席任命':
      '總理提名、全國人大或常委會決定'
    if(s.grade===7)return '組織考察及國務院任命'
    return '本機關推薦、考察及任命'
  }
  if(provincial(s.place)&&s.grade>=7){
    if(s.party)return s.chief||s.field==='綜合'?'黨內考察、全委會選舉及報批':'黨內推薦、組織考察及任命'
    if(yearAt(t)<1981)return '組織考察及地方革委會人事調整'
    return s.chief?'組織考察、提名及省級人大選舉':'組織考察、提名及省級人大或常委會補任'
  }
  if(s.party){
    if(s.chief&&!title(s,t).includes('地委')&&yearAt(t)>=1982)return '黨內考察、全委會選舉及報批'
    return '黨內推薦、組織考察及任命'
  }
  const elect=yearAt(t)>=1981&&!provincial(s.place)&&(s.chief||s.grade===(local(s.place)?3:5))&&!title(s,t).includes('行署')
  return elect?'提名、考察及補選':'推薦、考察及任命'
}

function evidence(w:OfficeWorld,s:Seat,p:Person,t:number,focus:string,h:Hooks,excluded?:readonly number[]){
  const {file,failed,different,led,ability,ledHere,matchedHere,span}=dossier(w,p,s,t,focus)
  const extra=h.evidence?.(p.id,s.id)??0
  const relevant=Math.max(file,extra)
  // 同一件事只採最有力的一份佐證。缺乏任內實績時仍可查核任職及交流經歷。
  const cross=Math.max(0,(ability?3:0)+(different?1:0)+(led?1:0)-failed)
  const record=Math.min(5,Math.max(0,relevant-failed))
  const facts={file:record,cross,support:Math.max(-3,Math.min(3,h.support?.(p.id,s.id,excluded)??0)),failed}
  if(p.id!==w.player)return facts
  // 只有本人留存本次送審材料。日後補進的成績與同月同題的其他卷宗均不得回填。
  const receipts:ReviewFile['receipts']=[]
  const recent=(p.results??[]).filter(([at,,success])=>success&&at>t-72&&at<=t&&at>=p.entered)
  if(file>=extra&&record)for(const [at,,,lead,,,source] of recent){
    if(source)receipts.push({...source,at,lead})
  }
  const experience='近三年達標 '+recent.length+' 件，'+(ledHere?'有':'無')+'本級主持、'+
    (matchedHere?'有':'無')+'本級對口成果，'+(different?'有':'無')+'跨地或跨機關經歷。'
  const missing=[!ledHere&&'本級主持',!matchedHere&&'本級對口成果',!different&&'跨地或跨機關歷練',
    s.grade>=7&&span<24&&'相隔一年以上的本級達標紀錄'].filter(Boolean)
  const gaps=missing.length?'可再補強'+missing.join('、')+'。':'相關經歷已有紀錄，仍須綜合比較。'
  return {...facts,personal:{experience,gaps,receipts}}
}

// 只對正式入圍者查證，其他人不需要保存資料。初排與核實分數分開，後續請益不能補寫當時的履歷。
export function shortlist(w:OfficeWorld,s:Seat,rows:Candidate[],h:Hooks):Contest{
  const t=w.t
  const focus=s.opening!.priority??=priority(w,s,h)
  const excluded=w.national?rows.map(r=>r.id):undefined
  for(const row of rows){
    const p=w.people[row.id]
    if(developmentTransfer(w,p,s,t))row.development=true
    const facts=evidence(w,s,p,t,focus,h,excluded)
    const sponsorSeat=row.sponsor===null?null:w.people[row.sponsor].seat
    row.record={...facts,sponsorSeat,...w.national&&row.sponsor!==null&&{sponsorAt:p.recommend?.at}}
  }
  return {since:t,decision:t+1,start:t+2,candidates:rows,procedure:procedure(s,t),priority:focus}
}

function pendingReview(w:OfficeWorld){
  for(const id of w.pending){
    const c=w.seats[id].opening?.contest
    if(c&&c.answer==='accept'&&!c.review&&c.decision>w.t&&c.candidates.some(a=>a.id===w.player))return c
  }
}
export function reviewOptions(w:OfficeWorld):{id:Review;title:string;detail:string;cost?:string;disabled?:string}[]{
  const c=pendingReview(w)
  if(!c||c.candidates.length<2)return []
  const mine=c.candidates.find(row=>row.id===w.player)!
  const facts=mine.record!
  // 強弱懸殊或沒有可核的新資料時不打斷快轉。
  if(!facts.file&&!facts.cross||Math.abs(mine.score-c.candidates.find(row=>row.id!==w.player)!.score)>1100)return []
  const options:{id:Review;title:string;detail:string;cost?:string;disabled?:string}[]=[]
  if(facts.file&&!assisted(w.difficulty))options.push({id:'review-file',title:'調回原卷，核對本人分工',
    cost:'1 個時段',detail:'用最近三年已核實的工作，說明你在「'+c.priority+'」上的成果與責任。'})
  if(facts.cross)options.push({id:'review-cross',title:'請相關單位核對任職經歷',
    cost:'1 個時段',detail:'查核與「'+c.priority+'」有關的歷練、主持與跨區交接。'+(w.difficulty==='寫實'?'時間緊迫，未有跨地或主持紀錄時難以查實。':'')})
  if(!options.length)return []
  options.push({id:'review-pass',title:'按已有材料參評',detail:assisted(w.difficulty)?'已自動附本人可查的原卷，保留時段。':'交由組織例行核實，保留時段辦理本職工作。'})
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
    if(assisted(w.difficulty)&&method==='review-pass')method='review-file'
  }else{
    const willingness=(assisted(w.difficulty)?-40:w.difficulty==='寫實'?22:0)+p.ambition-h.family(row.id)/2
    if(pick(w.seed,p.id,c.since,s.id+409,100)<willingness){
      method=facts.file>=facts.cross?'review-file':'review-cross'
    }
  }
  // 一次比較只認列一套補充資料。推薦者必須仍在原職，且有權出面。
  const excludedByCase=(by:number)=>c.recusals?.includes(by)||w.national&&c.candidates.some(r=>
    r.id===by||conflicts(w,by,r.id)||inLawConflict(w,by,r.id))
  const referred=row.sponsor!==null&&!excludedByCase(row.sponsor)&&
    (!w.national||facts.sponsorAt===p.recommend?.at)&&
    sponsor(w,p,w.t,s)===row.sponsor&&w.people[row.sponsor].seat===facts.sponsorSeat
  const passed=Math.min(2,facts.file)
  const cross=w.difficulty==='寫實'&&facts.cross<3?0:facts.cross
  const extra=method==='review-file'?facts.file:method==='review-cross'?cross:0
  const proof=Math.max(passed,extra)
  const excluded=w.national?[...c.candidates.map(r=>r.id),...(c.recusals??[])]:undefined
  if(row.sponsor!==null)excluded?.push(row.sponsor)
  // 另聽取原單位現任主管意見。個案迴避、同榜競逐和已具名推薦的人不能重複出面。
  let opinion=0
  if(w.national&&s.grade>=3&&h.speaker){
    const manager=boss(w,p.id)
    if(manager&&manager.seat!==null&&manager.id!==row.sponsor&&!excludedByCase(manager.id)&&
      holder(w,w.seats[manager.seat],false)===manager&&!businessExcluded({w},manager.id,s.place,s.field)){
      opinion=Math.max(-2,Math.min(2,h.speaker(manager.id,p.id)))
      if(opinion)excluded?.push(manager.id)
    }
  }
  const support=h.support?Math.max(-3,Math.min(3,h.support(row.id,s.id,excluded))):w.national?0:facts.support
  row.verified=row.score+(proof+support+opinion-Math.min(3,facts.failed)+(referred?1:row.sponsor===null?0:-1))*100
  if(!referred&&row.sponsor!==null){row.sponsor=null;row.reason='原推薦已失效，改按本人履歷比較'}
  row.proof=proof>passed&&method==='review-cross'?'相關單位核實對口歷練':proof>passed?'原卷確認工作分工':
    passed?'例行核實近期工作':'以已有任職經歷參評'
  if(row.exception)row.proof+=row.exception.leap?'，上級越級審批已複核':'，上級破格審批已複核'
  if(opinion&&p.id===w.player)row.proof+=opinion>0?'，現任主管支持調任':'，現任主管有保留'
  if(p.id===w.player&&facts.personal){
    // 只列實際整卷認列的佐證。改採歷練核實、或例行核實只採部分時不臆測是哪一卷。
    const full=proof>0&&proof===facts.file&&(method==='review-file'||proof===passed)
    p.assessment={at:w.t,seat:s.id,priority:c.priority,proof:row.proof,
      ...facts.personal,receipts:full?facts.personal.receipts:[]}
  }
}
export function adjudicate(w:OfficeWorld,s:Seat,c:Contest,h:Hooks){
  const rows=c.candidates.filter(row=>(row.id!==w.player||c.answer==='accept')&&!eligibility(w,row.id,s.id,c.start,h))
  for(const row of rows)verify(w,s,c,row,h)
  return rows.sort((a,b)=>b.verified!-a.verified!||a.id-b.id)
}
