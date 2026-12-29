import {z} from 'zod'
import {backgrounds,budgets,entryAge,focuses,majors,schools,type Action,type Decision,type Setup} from './api.ts'
import {addPlayer,answerOffer,boss,canRecommend,gradeName,placeName,places,title,type Hooks} from './officials.ts'
import {type Game,appraisalCase,note,enqueue,resolve,scheduleEvents} from './life.ts'
import {home,me,meet,newSociety,societyStep,town,updateCircle,personPost,atWork,hooks} from './society.ts'
import {estimate,household,money,rates,spend} from './family.ts'
import {date,limit,month,roll,span,year,ym} from './time.ts'

const id=z.string().min(1).max(64)
const setupSchema=z.strictObject({
  year:z.union([z.literal(1979),z.literal(1991)]),seed:z.int().min(0).max(999999),
  name:z.string().trim().min(1).max(12).regex(/^[^\u0000-\u001f<>]+$/),sex:z.enum(['男','女']),
  age:z.int().min(19).max(29),month:z.int().min(1).max(12),
  background:z.enum(backgrounds),education:z.enum(schools),major:z.enum(majors),
  place:z.int().min(-1).max(places.length-1),party:z.boolean(),married:z.boolean()
})
const actionSchema=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('advance'),ticks:z.int().min(1).max(1200)}),
  z.strictObject({type:z.literal('choose'),id}),
  z.strictObject({type:z.literal('budget'),budget:z.enum(budgets)}),
  z.strictObject({type:z.literal('plan'),focus:z.enum(focuses),schedule:z.array(z.enum(focuses)).refine(a=>!a.length||a.length===3)}),
  z.strictObject({type:z.literal('visit'),id:z.int().nonnegative(),intent:z.enum(['請益','推薦','合作'])}),
  z.strictObject({type:z.literal('spend'),id})
])
export function parseSetup(raw:unknown):Setup{
  const parsed=setupSchema.safeParse(raw)
  if(!parsed.success)throw Error('請檢查姓名、出生月、年齡與入仕資料。')
  const s=parsed.data
  if(s.year===1979&&s.education==='研究生')throw Error('本批 1979 年入仕限中專、大專與大學學歷。')
  if(s.married&&s.age<(s.year===1979?20:22)-(s.sex==='女'?2:0))throw Error('本劇本開局時尚未達到結婚年齡。')
  if(s.age<entryAge(s.education))throw Error('依本劇本學制，尚未達到畢業年齡。')
  return s
}
export function parseAction(raw:unknown):Action{
  const parsed=actionSchema.safeParse(raw)
  if(!parsed.success)throw Error('無效的生涯操作。')
  return parsed.data
}
export function start(raw:Setup):Game{
  const setup=parseSetup(raw)
  const {seed}=setup
  const s=newSociety(seed)
  const joined=setup.year===1979?0:300
  for(let t=1;t<=joined;t++)societyStep(s,t)
  const place=setup.place===-1?roll(seed,0,joined,41,places.length):setup.place
  const birth=joined-(month(joined)-setup.month+12)%12*2-24*setup.age
  const education=setup.education,bg=setup.background
  const skill=52+schools.indexOf(education)*5+(bg==='知識分子'?4:0)
  const trust=54+(bg==='高幹子弟'?8:bg==='基層幹部'?5:0)
  const field=({財經:'財政',中文:'文教',法律:'綜合',工業:'工業',農業:'農業'} as const)[setup.major]
  const p=addPlayer(s.w,joined,{...setup,birth,home:place,field,skill,trust})
  p.early=''
  const f=household(p,place,joined,seed,setup)
  s.families[p.id]=f
  const g:Game={...s,start:{...setup,place},joined,agenda:[],projects:[],visits:[],energy:85,
    focus:'實地調研',schedule:[],nextWork:joined+1,promise:-1,care:0,partyReview:joined+14,exam:-1,documents:0,
    appraisal:'尚待首次考核',reputation:0,log:[],briefing:'',ended:false}
  updateCircle(g)
  const path=setup.year===1979?(education==='大學'?'工農兵學員分配':'地方選調'):'畢業分配'
  const lead=boss(s.w,p.id)
  note(g,'報到',path+'。在'+placeName(place,joined)+'擔任'+personPost(g.w,p)+'，'+
    (lead?'向'+lead.name+'報到。':'等候分工。')+'先接手一份材料，滿年考核留用。',lead?.id)
  return g
}
function notify(g:Game):Hooks['event']{
  return e=>{
    const player=me(g)
    const mine=e.people.includes(player.id)
    const primary=e.people[0]===player.id
    const id=e.people.find(i=>i!==player.id)
    if(mine||e.kind==='改組'||(id!==undefined&&g.contacts.includes(id)&&['推薦','任免','退休'].includes(e.kind))){
      note(g,e.kind,e.text,id)
    }
    if(!primary)return
    if(e.kind==='落選'){
      if(id!==undefined)meet(g,id,'同一職缺的競爭者')
      enqueue(g,'人事','本次考察結果',e.text,[{id:'ack',title:'留任，記下考察意見',detail:'保留原職和已累積的資歷。'}])
    }
    if(['回任','任免','交流'].includes(e.kind)){
      const t=g.w.t,place=town(g),h=home(g)
      const options:Decision['options']=[{id:'ack',title:'辦理交接',detail:'確認分工、生效日期及原職去向。'}]
      const facts=[{label:'現職',value:personPost(g.w,player)},{label:'職務層次',value:gradeName(player.grade,t)}]
      if(h.spouse&&h.home!==place){
        const m=estimate(player,h,t,place)
        facts.push({label:'分居每月結餘',value:money(m.delta)},{label:'家庭可動用',value:money(h.cash)})
        options.splice(0,1,{id:'apart',title:'先獨自赴任',detail:'配偶保留原工作。兩地居住成本每月增加 '+money(m.housing)+'。'},
          {id:'move',title:'全家隨遷',detail:'搬遷需 '+money(2*rates(t)[2])+'，配偶約三個月沒有收入。',disabled:h.spouse.mobile?undefined:'配偶希望留在原單位，暫不同意搬家。'})
      }
      enqueue(g,e.kind,'任職通知 · '+placeName(place,t),e.text,options,facts)
    }
  }
}
export function pending(g:Game):Decision|null{
  if(g.ended)return null
  const o=g.w.offer
  if(!o)return g.agenda[0]??null
  const p=me(g),t=g.w.t,s=g.w.seats[o.seat],f=home(g),diff=f.home!==s.place
  const tour=o.kind==='掛職'||o.kind==='借調'
  const grade=tour?p.grade:s.grade
  const stay=estimate(p,f,t,town(g)),go=estimate(p,f,t,s.place,'current',grade)
  const facts=[
    {label:'現職月餘',value:money(stay.delta)},
    {label:'赴任月餘',value:money(go.delta)},
    {label:'預定交接',value:date(o.start)}]
  if(f.spouse&&diff){
    facts.push({label:'隨遷首月',value:f.spouse.mobile?money(estimate(p,f,t,s.place,'move',grade).delta-rates(t)[2]*2):'配偶希望留任'})
    if(go.delta<0)facts.push({label:'存款可支應',value:Math.floor(f.cash/-go.delta)+' 個月'})
  }
  return {
    kind:'組織徵詢',title:o.kind+' · '+placeName(s.place,t),body:(tour?s.field+'工作組':title(s,t)+'（'+gradeName(s.grade,t)+'）')+'。'+o.reason,
    facts,options:[
      {id:'accept',title:'接受徵詢',detail:tour?'保留原職，按期回任。':'參與考察，正式到任後才會取得新職權。'},
      {id:'defer',title:'申請暫緩',detail:'說明家庭安排，本次退出，半年內暫緩徵詢。'},
      {id:'refuse',title:'婉拒調動',detail:'留下完成手頭工作，短期內減少機會，組織評價下降。'}
    ]
  }
}

export function visiting(g:Game,id:number){
  const p=g.w.people[id],t=g.w.t
  if(!p||p.seat===null||id===g.w.player||g.ended)return '目前無法公務往來'
  if(g.visits.includes(id)||g.visits.length>=3)return '本半月已接洽或時段已滿'
  if(g.energy<5)return '先安排休養'
  const past=g.circle.find(c=>c.id===id)
  const introduced=me(g).links.some(link=>link[2]===id)||g.contacts.some(i=>g.w.people[i].links.some(link=>link[2]===id))
  if(!introduced&&!past&&atWork(g.w,p)!==town(g))return '須先有工作交集或經人引薦'
  if(past?.times&&t-past.last<4)return '上次已談過，兩個月後再約'
  return ''
}
function visit(g:Game,a:Extract<Action,{type:'visit'}>){
  const reason=visiting(g,a.id)
  if(reason)throw Error(reason)
  const w=g.w,p=me(g),other=w.people[a.id],t=w.t
  if(a.intent==='推薦'&&!canRecommend(w,a.id,t))throw Error('目前沒有推薦此人的資格')
  g.visits.push(a.id)
  g.energy-=5
  const guidance=other.goal==='培養後進'&&a.intent==='請益'?18:
    other.goal==='專業深耕'&&a.intent==='合作'&&other.field===w.seats[p.assignment?.seat??p.seat!].field?12:0
  const success=p.field===other.field||roll(w.seed,a.id,Math.floor(t/6),74,100)<other.trust+guidance
  const relation=g.circle.find(c=>c.id===a.id)
  const train=a.intent==='請益',refer=a.intent==='推薦'
  const reply=refer?'已提交後備培訓推薦，須經正式任免才算升遷。':train?
    (success?'取得業務指點，專業能力有所提升。':'對方讓你先補齊手邊材料。'):
    (success?'分工獲認同，兩人共同承擔這份工作。':'兩人對時程意見不合。')
  if(refer)other.recommend={by:p.id,at:t}
  else if(train&&success)p.skill=limit(p.skill+1)
  else if(!train)p.trust=limit(p.trust+(success?1:-1))
  if(!refer&&success&&relation&&relation.respect>=65&&other.grade>p.grade&&other.goal==='培養後進'){
    p.recommend={by:other.id,at:t}
    note(g,'推薦',other.name+'願意為你具名推薦，下次考察仍須達到任職資格。',other.id)
  }
  meet(g,a.id,a.intent,refer?8:success?6:-2)
  p.links.push([t,refer?'推薦':train?'受教':'共事',other.id])
  other.links.push([t,refer?'獲薦':train?'指導':'共事',p.id])
  note(g,'人際',a.intent+' · '+other.name+'，'+reply,other.id)
}
function routine(g:Game,t:number){
  const p=me(g),f=home(g),q=g.locals[town(g)]
  const plan=g.schedule.length?g.schedule:[g.focus,g.focus,g.focus]
  for(const [i,task] of plan.entries()){
    if(i<g.visits.length)continue
    const lucky=(c:number,n:number)=>roll(g.w.seed,p.id,t,80+i*10+c,n)===0
    if(task==='照顧家庭'){
      g.care++;g.energy=limit(g.energy+3)
      if(lucky(1,3))f.harmony=limit(f.harmony+1)
    }else if(g.energy<10){
      g.energy+=3
      if(lucky(2,6))p.merit=limit(p.merit-1)
    }else if(task==='主持工作'){
      if(lucky(3,3))g.energy--
      if(lucky(1,7)){q.work=limit(q.work+1);p.merit=limit(p.merit+1)}
    }else if(task==='經營人脈'){
      if(lucky(7,7))p.trust=limit(p.trust+1)
      if(lucky(6,4))g.energy--
    }else if(task==='進修培訓'){
      if(i===g.visits.length&&t%2)p.training++
      if(lucky(4,10))p.skill=limit(p.skill+1)
    }else{
      if(lucky(1,12)){q.service=limit(q.service+1);p.merit=limit(p.merit+1)}
      if(lucky(2,32))p.skill=limit(p.skill+1)
    }
  }
  if(t%2===1)g.energy=limit(g.energy+(f.harmony>=55?2:1)-(f.pressure>1?2:0))
  g.visits=[]
}
function tick(g:Game){
  const w=g.w,p=me(g),t=w.t+1,f=home(g)
  const last=town(g),old=boss(w,p.id)?.id,prev=p.seat,news=f.changes.length
  g.briefing='本期依「'+g.focus+'」辦理，沒有需要立即答覆的來文。'
  routine(g,t)
  societyStep(g,t,notify(g))
  if(p.seat===null){
    g.ended=true;g.agenda=[]
    note(g,'退休','到齡交接，任職 '+span(t-g.joined)+'。歷任 '+p.terms.length+' 職，'+p.tours.length+' 次交流，留下 '+g.projects.length+' 份工作卷宗。'+
      '退休時為'+gradeName(p.grade,t)+'，家庭存款 '+money(f.cash)+'。')
    return
  }
  for(const [,text] of f.changes.slice(news))note(g,'家事',text)
  const current=boss(w,p.id)
  if(t%6===0||prev!==p.seat||old!==current?.id||last!==town(g))updateCircle(g)
  if(current&&old!==current.id){
    note(g,'班子','新的直屬上司是'+current.name+'（'+personPost(w,current)+'）。此前的評語和承諾仍在。',current.id)
  }
  if(t%24===23){
    const lastFile=g.projects.at(-1)
    const lead=current?.name??'組織'
    const reason=p.merit>=75?'完成重點任務，可承擔更多分工':p.skill>=68?'業務紮實，仍需獨當一面的成果':'需累積現場經驗與跨部門合作'
    g.appraisal=lead+'評語 · '+(lastFile?appraisalCase(lastFile):'報到後安排'+g.focus+'。')+reason+'。'
    if(current&&current.goal==='培養後進')g.appraisal+='可多向我請益，爭取下一輪後備培訓。'
    p.trust=limit(p.trust*.89+(p.merit>=75?10:7)+(current&&g.circle.some(c=>c.id===current.id&&c.respect>=62)?2:0))
    p.merit=limit(p.merit*.91+4)
    note(g,'年評',g.appraisal,current?.id)
  }
  if(t%6===5&&t%24!==23){
    const m=estimate(p,f,t,town(g))
    note(g,'季報',g.focus+'，本季末實績 '+p.merit+'、組織評價 '+p.trust+'。家庭每月預估'+(m.delta>=0?'結餘 ':'短缺 ')+money(Math.abs(m.delta))+'。')
  }
  scheduleEvents(g)
}
export function step(g:Game,a:Action){
  if(g.ended)throw Error('本局已交接退休。')
  const w=g.w,t=w.t
  switch(a.type){
    case 'advance':{
      if(pending(g))throw Error('請先處理當前的決定。')
      for(let i=0;i<a.ticks&&!g.ended;i++){
        tick(g)
        if(w.offer||g.agenda.length)break
      }
      return
    }
    case 'choose':{
      const choice=pending(g)?.options.find(option=>option.id===a.id)
      if(!choice||choice.disabled)throw Error('決定已失效或不具備條件。')
      if(w.offer){
        if(a.id!=='accept'&&a.id!=='defer'&&a.id!=='refuse')throw Error('須答覆組織徵詢。')
        answerOffer(w,t,a.id,hooks(g,notify(g)))
      }else{
        resolve(g,a.id);g.agenda.shift()
      }
      return
    }
    case 'budget':
      home(g).budget=a.budget;g.briefing='日常開銷改為'+a.budget+'，下次月結生效。';return
    case 'visit':visit(g,a);return
    case 'spend':{
      const f=home(g),text=spend(f,t,a.id,town(g))
      if(a.id==='gather'){
        g.reputation++
        me(g).trust=limit(me(g).trust+(g.reputation>2?-2:1))
      }
      note(g,'家計',text+'，可用存款剩 '+money(f.cash)+'。'+(a.id==='gather'?'宴客排場受到議論，保留自費紀錄。':''))
      return
    }
    case 'plan':
      g.focus=a.focus;g.schedule=a.schedule.slice();g.briefing='工作採「'+g.focus+'」方針。';return
  }
}
export const summary=(g:Game)=>({name:g.start.name,date:date(g.w.t),year:year(g.w.t),post:personPost(g.w,me(g))})
