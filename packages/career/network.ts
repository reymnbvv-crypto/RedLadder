import {intents,type Intent,type Option,type Fact} from './api.ts'
import {canRecommend,holder,index,placeName,recommendReason,title,type OfficeWorld,type Person} from './officials.ts'
import type {Game} from './life.ts'
import {atWork,me,meet,town,type Society} from './society.ts'
import {date,limit,roll,ym} from './time.ts'

type Kind='共事'|'競逐'|'提攜'|'合作'|'分歧'|'背書'|'請益'|'履約'|'失約'|'宴請'|'引薦'|'消息'|'跟隨'
type Event={at:number;kind:Kind;detail:string;other?:number}
type Tie={work:number;private:number;credit:number;public:number;events:Event[]}
type Bond=[count:number,cost:number,last:number]
type Pledge={id:number;due:number;task:string;done:number;start:number;partner?:number}
export type Network={
  ties:Record<number,Tie>
  // 只存發生過的合作。兩個方向分開，甲願意替乙擔責不等於乙支持甲。
  help:Record<number,Record<number,Bond>>
  pledges:Pledge[]
}
export type KnownNetwork={
  people:{id:number;name:string;post:string;standing:string;last:string;events:Fact[]}[]
  connections:{from:number;to:number;reason:string}[]
  promises:Fact[];signals:Fact[];perception:string
}
const network=(s:Society):Network=>s.network??={ties:{},help:{},pledges:[]}
function tie(s:Society,id:number){
  return network(s).ties[id]??={work:0,private:0,credit:0,public:0,events:[]}
}
function help(s:Society,from:number,to:number,cost:boolean){
  const row=network(s).help[from]??={}
  const b=row[to]??=[0,0,-Infinity]
  if(b[2]===s.w.t){if(cost)b[1]=Math.max(b[1],1);return}
  b[0]=Math.min(12,b[0]+1)
  if(cost)b[1]++
  b[2]=s.w.t
}
function ally(s:Society,from:number,to:number){
  const b=s.network?.help[from]?.[to]
  return !!b&&b[0]>=2&&b[1]>0&&s.w.t-b[2]<=144
}
const current=(w:OfficeWorld,p:Person)=>p.seat!==null&&holder(w,w.seats[p.seat],false)===p

// 既有主持人優先找願意合作的同事，競爭同一職缺會削弱合作。遠方也結算。
export function partners(s:Society,id:number,place:number,fallback:number|null){
  const w=s.w
  if(roll(w.seed,id,w.t,202,3)===0)return fallback
  for(const key in s.network?.help[id]){
    const other=w.people[+key]
    if(other&&other.id!==w.player&&current(w,other)&&atWork(w,other)===place&&
       !other.links.slice(-6).some(([at,k,x])=>k==='競逐'&&x===id&&w.t-at<48))return other.id
  }
  return fallback
}
export function jointWork(s:Society,a:Person,b:Person,success:boolean){
  const w=s.w
  if(!success){
    const old=s.network?.help[a.id]?.[b.id]
    if(old)old[0]=Math.max(0,old[0]-1)
    return
  }
  // 有人分出功勞，另一方才有可能承擔下次協辦。
  const share=a.goal==='培養後進'||a.trust>54&&roll(w.seed,a.id,w.t,203,3)===0
  help(s,b.id,a.id,false)
  if(share){
    help(s,a.id,b.id,true)
    if(a.merit>0&&b.merit<100){a.merit--;b.merit++}
  }
  if(w.t%24===0&&s.contacts.includes(a.id)&&s.contacts.includes(b.id)&&share){
    const observer=tie(s,a.id)
    tie(s,b.id).events.push({at:w.t,kind:'消息',detail:'公開署名 · '+a.name+'讓'+b.name+'具名。'})
    observer.events.push({at:w.t,kind:'消息',other:b.id,detail:'公開署名 · '+a.name+'把部分工作記在'+b.name+'名下。'})
  }
}
export function recordTie(g:Game,id:number,kind:Kind,detail:string,other?:number){
  const w=g.w
  if(id===w.player||!w.people[id])return
  const a=tie(g,id)
  a.events.push({at:w.t,kind,detail,...(other===undefined?{}:{other})})
  // 經手同一案或爭過職缺只留下見聞，不能由此推定雙方立場。
  if(kind==='共事'||kind==='競逐')return
  const change=kind==='分歧'?-1:kind==='失約'?-2:kind==='消息'?0:1
  if(kind==='宴請'||kind==='請益'||kind==='引薦')a.private=Math.min(5,a.private+1)
  else if(kind==='履約'||kind==='失約')a.credit=Math.max(-4,Math.min(4,a.credit+change))
  else if(kind!=='消息')a.work=Math.max(-5,Math.min(5,a.work+change))
  if(kind==='背書'||kind==='提攜'||kind==='跟隨'){
    a.public++
    help(g,me(g).id,id,true)
  }
  if(kind==='合作'||kind==='履約'||kind==='引薦'){
    help(g,id,me(g).id,kind!=='合作')
    help(g,me(g).id,id,kind==='履約')
  }
}
export function alignment(g:Game,id:number){
  const a=g.network?.ties[id]
  if(!a||id===g.w.spouse)return 0
  return Math.max(-3,Math.min(3,Math.trunc(a.work/2)+a.credit))
}
function coalition(s:Society,id:number,backer:number){
  // 需有第三位也主動付出，不能從職務或同鄉推定。
  if(!ally(s,backer,id))return false
  for(const key in s.network?.help[id]){
    const third=+key
    if(third!==backer&&ally(s,id,third)&&ally(s,third,backer)&&current(s.w,s.w.people[third]))return true
  }
  return false
}
export function backing(s:Society,id:number,seat:number){
  if(!s.network)return 0
  const w=s.w,v=w.seats[seat],p=w.people[id]
  let value=0
  // 僅採計掌握該單位情況的在任者。具名推薦已在考察採計，不重複背書。
  for(const row of index(w).byPlace[v.place]){
    if(!row.chief&&!row.committee&&row.field!==v.field)continue
    const b=row.person
    if(b===null||b===id||b===p.recommend?.by||row.grade<v.grade||!holder(w,row,false))continue
    if((id===w.player&&b===w.spouse)||(id===w.spouse&&b===w.player))continue
    if(coalition(s,id,b))value++
    else if(id===w.player){
      const a=s.network.ties[b]
      if(a){
        const score=alignment(s as Game,b)
        if(score&&a.events.some(e=>e.at>=w.t-96&&['合作','履約','失約','提攜','背書','分歧'].includes(e.kind)))value+=Math.sign(score)
        if(score<0&&a.public>1)value--
      }
    }
  }
  return Math.max(-3,Math.min(3,value))
}

function sharedTask(g:Game,id:number){
  const w=g.w,other=w.people[id],p=me(g)
  if(!other||id===p.id||id===w.spouse||!current(w,other)||other.assignment||other.grade>p.grade||atWork(w,other)!==town(g))return
  return g.network?.pledges.find(q=>q.partner===undefined&&q.id!==id&&q.due>w.t&&current(w,w.people[q.id])&&
    atWork(w,w.people[q.id])===town(g)&&q.id!==w.spouse)
}

export function contactActions(g:Game,id:number):Option[]{
  const w=g.w,p=me(g),o=w.people[id],a=w.player===id?undefined:g.network?.ties[id]
  const known=(a?.work??0)>0||(a?.private??0)>0||a?.events.some(e=>e.kind==='共事')
  const authority=o&&current(w,o)&&o.grade>p.grade&&w.spouse!==id
  const assignment=g.network?.pledges.find(q=>q.id===id)
  const work=sharedTask(g,id)
  const deny=authority?undefined:'須由有職權、無須迴避的上級出面'
  const why:Record<Intent,[string,string?]>={
    請益:['聽取業務指點，增進私交。'],
    合作:['商談共同辦事，分歧也會留在往來紀錄。'],
    推薦:['具名推薦後輩參加培訓，成敗會影響你的信用。',!canRecommend(w,id,w.t)?recommendReason(w,id,w.t)||'目前無推薦資格':undefined],
    探詢消息:['詢問對方知悉的職缺或工作往來。消息有日期與來源，可能過時。'],
    爭取推薦:['請上級根據實際合作具名推薦，對方可能拒絕。',deny||(!known?'先有實際接觸':undefined)],
    公開支持:['替對方的工作公開背書，其他同事可能據此判斷你的立場。',!known?'先有請益或合作紀錄':w.spouse===id?'涉及配偶，須迴避':undefined],
    承接要務:['答應三個月內投入六個「主持工作」時段。失約會影響信用。',deny||(assignment?'尚有未完成的承諾':undefined)],
    邀請協辦:[work?'請對方具名協辦'+w.people[work.id].name+'交付的工作。主持時段照計，按時交卷要分功，失約會連累對方。':'承接要務後可邀一位同地的同級或下級幹部具名協辦。',
      !work?'沒有合適的委託，或對方不便參與':!known?'先有請益或合作紀錄':undefined],
    跟隨調任:['向異地舊上級表達交流意願。會改為爭取交流，仍須有職缺及任用程序。',deny||(!known||atWork(w,o)===town(g)?'須為曾經往來、現已調往異地的上級':undefined)]
  }
  return intents.map(intent=>({id:intent,title:intent,detail:why[intent][0],disabled:why[intent][1]}))
}
function inquiry(g:Game,o:Person){
  const w=g.w,place=atWork(w,o),a=g.network?.ties[o.id]
  const willing=w.difficulty==='寬鬆'||(a?.private??0)+(a?.work??0)>=(w.difficulty==='寫實'?2:1)||o.goal==='培養後進'
  if(!willing)return {text:'對方只談公開業務，未透露人事消息。'}
  const s=index(w).byPlace[place].find(v=>v.opening&&v.grade>=me(g).grade&&v.grade<=me(g).grade+1&&
    (v.field===o.field||o.grade>=v.grade))
  if(s)return {text:'具名轉述 · '+placeName(place,w.t)+title(s,w.t)+'已出缺，尚無正式任用通知。'}
  const related=o.links.findLast(([at,k,id])=>w.t-at<=96&&id!==w.player&&w.people[id].seat!==null&&['共事','推薦','指導'].includes(k))
  if(related){
    const b=w.people[related[2]]
    meet(g,b.id,o.name+'曾介紹的同事')
    recordTie(g,b.id,'消息',o.name+'曾在談話中介紹這位同事。')
    return {other:b.id,text:'本人轉述 · '+ym(related[0])+'曾與'+b.name+'有「'+related[1]+'」往來，現在可向他請益。'}
  }
  const senior=index(w).byPlace[place].find(v=>v.grade>me(g).grade&&v.person!==null&&w.people[v.person].retire<=w.t+24)
  return {text:senior?'傳聞 · '+title(senior,w.t)+'可能在一年內交接，未獲證實。':'近期沒有可以核對的新消息。'}
}
export function outreach(g:Game,o:Person,intent:Intent){
  const w=g.w,id=o.id,p=me(g),name=o.name
  let text='',kind:Kind='合作',other:number|undefined
  if(intent==='探詢消息'){
    const intel=inquiry(g,o)
    text=intel.text;kind='消息';other=intel.other
  }else if(intent==='爭取推薦'){
    const a=g.network?.ties[id]
    if(a&&a.work>0&&a.credit>=0&&(a.work+a.private>=2||o.goal==='培養後進')&&o.grade>p.grade&&!o.assignment){
      p.recommend={by:id,at:w.t}
      o.links.push([w.t,'推薦',p.id]);p.links.push([w.t,'獲薦',id])
      text='願為你具名推薦，調離、退休或任職條件改變時將重新審核。'
      kind='引薦'
    }else{text='認為共同辦理的成果還不足，這次沒有出面。';kind='消息'}
  }else if(intent==='邀請協辦'){
    const q=sharedTask(g,id)!
    other=q.id
    if(o.field===p.field||alignment(g,id)>0||o.goal==='培養後進'){
      q.partner=id
      text='願為你協辦'+w.people[q.id].name+'的專項工作，約定具名分功。'
    }else{
      kind='消息'
      text='認為涉及不同分工，暫時不願一同署名。'
    }
  }else if(intent==='承接要務'){
    network(g).pledges.push({id,start:w.t,due:w.t+6,done:0,task:'主持工作'})
    text='委託你在 '+ym(w.t+6)+' 前主持專項工作，須投入六個時段。'
  }else{
    const follow=intent==='跟隨調任'
    if(follow){
      w.preference='爭取交流'
      w.follow={id,seat:o.seat!,until:w.t+48}
    }
    kind=follow?'跟隨':'背書'
    text=follow?'已收到你希望前往'+placeName(atWork(w,o),w.t)+'合作的意願，兩年內優先爭取該地職缺，對方離任即止。':'獲得你的公開支持。其他班子成員也聽到了你的表態。'
    // 只有在場且正與對方競爭的人會對公開支持產生反應。
    for(const peer of g.contacts){
      const rival=w.people[peer]
      if(atWork(w,rival)!==atWork(w,o)||!rival.links.some(([t,k,x])=>k==='競逐'&&x===id&&w.t-t<72))continue
      recordTie(g,peer,'分歧','聽聞你支持競爭對手'+name+'，對合作有所保留。',id)
    }
  }
  recordTie(g,id,kind,text,other)
  meet(g,id,intent,kind==='消息'?1:3)
  return name+' · '+text
}
export function workFor(g:Game){
  const next=g.network?.pledges.find(q=>q.done<6)
  if(next)next.done++
}
export function closePledges(g:Game,log:(text:string,id:number)=>void){
  if(!g.network)return
  g.network.pledges=g.network.pledges.filter(q=>{
    if(g.w.t<q.due)return true
    const met=q.done>=6,o=g.w.people[q.id]
    let text=(met?'履行':'未履行')+'對'+o.name+'的主持承諾，投入 '+q.done+'／6 個時段。'
    if(q.partner!==undefined){
      const a=g.w.people[q.partner],p=me(g)
      // 實際交卷才計入三方往來，三條協助分屬不同方向，單次具名不夠形成互援。
      if(met){
        if(p.merit>0&&a.merit<100){p.merit--;a.merit++}
        text+='協辦人'+a.name+'依約分功。'
        help(g,p.id,a.id,true)
        help(g,a.id,o.id,true)
      }else{
        a.trust=limit(a.trust-1)
        text+='協辦人'+a.name+'也須說明延誤。'
      }
      recordTie(g,a.id,met?'合作':'分歧',text,o.id)
      meet(g,a.id,text,met?4:-5)
    }
    recordTie(g,o.id,met?'履約':'失約',text)
    meet(g,o.id,text,met?5:-8)
    me(g).trust=limit(me(g).trust+(met?2:-3))
    log(text,o.id)
    return false
  })
}
export function visibleNetwork(g:Game):KnownNetwork{
  const w=g.w,n=g.network
  const all=Object.entries(n?.ties??{}).map(([id,t])=>({id:+id,t})).filter(({t})=>t.events.length)
    .sort((a,b)=>b.t.events.at(-1)!.at-a.t.events.at(-1)!.at)
  const people=all.map(({id,t})=>{
    const person=w.people[id],s=person.seat===null?undefined:w.seats[person.seat]
    const standing=t.credit<0?'承諾失信':t.credit>0?'履約可靠':t.work<0?'合作有分歧':t.work>=2?'多次合作':t.private>1?'常有私交':
      t.events.at(-1)?.kind==='競逐'?'競逐同職':t.events.at(-1)?.kind==='共事'?'曾經共事':'曾有往來'
    return {id,name:person.name,post:s?title(s,w.t):'已退休',standing,last:ym(t.events.at(-1)!.at),
      events:t.events.toReversed().map(e=>({label:date(e.at)+' · '+e.kind,value:e.detail}))}
  })
  const connections=all.flatMap(({id,t})=>t.events.flatMap(e=>e.other===undefined?[]:[{from:id,to:e.other,reason:e.detail}]))
  const promises=(n?.pledges??[]).map(q=>({label:w.people[q.id].name,value:q.task+' '+q.done+'／6 時段 · '+date(q.due)+' 截止'+
    (q.partner===undefined?'':' · '+w.people[q.partner].name+'協辦')}))
  const signals=all.flatMap(({id,t})=>t.events.filter(e=>e.kind==='消息').map(e=>({at:e.at,label:w.people[id].name+' · '+ym(e.at),value:e.detail})))
    .sort((a,b)=>b.at-a.at).slice(0,6)
  const endorsed=all.filter(({t})=>t.public>0&&t.events.some(e=>w.t-e.at<=96&&['跟隨','背書','提攜'].includes(e.kind)))
  const perception=endorsed.length>1?'你曾替不同人出面，旁人對你的立場看法不一。':endorsed.length?
    '近年公開支持過'+w.people[endorsed[0].id].name+'，外人可能把你視為對方的人馬。':'尚無明確的公開站隊紀錄。'
  return {people,connections,promises,signals,perception}
}
