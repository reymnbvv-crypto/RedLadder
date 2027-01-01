// 普通生涯的中央議程。人物、當屆委員、資歷和公職只取本局，與獨立推演共用日曆、資格及比較程序。
import data from '../../data/scenarios/summit.json' with {type:'json'}
import {calendar,initiative,proposal,vote,publish,judgment,ranking,selection,type Election,type Summit,type SummitPerson} from './summit.ts'
import {type Decision,type Option} from './api.ts'
import {type Game,note} from './life.ts'
import {me,personPost} from './society.ts'
import {settleCentralPosts,type Hooks,type Person} from './officials.ts'
import {currentPrincipals} from './officials/congress.ts'
import {exclusive,servingOffice,substantive} from './officials/centralService.ts'
import {checkRetirements} from './separation.ts'
import {civilDay,dayLabel,firstDay,isoEnd,limit,periodOf,roll,year} from './time.ts'

type Office=Exclude<Election,'中央委員'>
type Task={date:string;office:Office|'意向';cause?:string;nominee?:number;by?:number;accepted?:boolean}
type Line={date:string;office:Task['office']|'修憲';text:string;outcome?:string;cause?:string}
type Letter={kind:'選擇'|'簽署'|'交接'|'查閱'|'回執';decision:Decision}
export type CentralAgenda={
  year:number;queue:Task[];serial:number;session:Summit['session'];history:Line[];letter?:Letter
  amendment:Summit['amendment'];promises:Summit['promises'];successor?:number;successorYear?:number
}
const party:Office[]=['政治局委員','政治局常委','總書記','黨軍委主席']
const state:Office[]=['國家主席','國家軍委主席','國家副主席','國務院總理']
const alive=(from:string,to:string|undefined,day:string)=>from<=day&&(!to||to>day)
const serving=(g:Game,office:Office,day:string)=>g.w.leadership!.terms.filter(r=>r.office===office&&alive(r.from,r.to,day))
const mine=(g:Game,office:Office,day:string)=>serving(g,office,day).some(q=>q.person===g.w.player)
const simulated=(y:number)=>y<2007||y>=2027?' · 推演':''
const invalid=()=>Error('本期中央程序已結束或本人權限已改變，請重查議程。')
function history(g:Game,task:Task,text:string,outcome?:string){
  const c=g.centre!
  c.history.push({date:task.date,office:task.office,text,...task.cause&&{cause:task.cause},...outcome&&{outcome}})
  if(outcome)note(g,'中央選任',task.date+' · '+text+' '+outcome)
}
function ask(c:CentralAgenda,task:Task,kind:Letter['kind'],title:string,body:string,actions:Option[],facts:Decision['facts']=[]){
  const number=++c.serial
  c.letter={kind,decision:{kind:'中央選任',title,body,facts:[
    {label:'程序日',value:task.date+simulated(c.year)},{label:'屆次',value:'第'+calendar(c.year).term+'屆中央委員會'},
    ...task.cause?[{label:'屆中事由',value:task.cause}]:[],...facts
  ],options:actions.map(a=>({...a,id:'high-'+a.id+'-'+number}))}}
}
function result(g:Game,task:Task,text:string,personal:string,handing=false){
  const c=g.centre!
  history(g,task,text,personal)
  c.queue.shift()
  if(personal)ask(c,task,handing?'交接':'查閱',task.office+' · '+(handing?'辦理交接':'選任公報'),text+' '+personal,
    [{id:handing?'confirm':'read',title:handing?'確認交接':'查閱結果',detail:handing?'核對生效日、本人分工及原職去向。':'本項已議決，查閱不變更結果。'}])
}
export function profile(g:Game,p:Person,h:Hooks):SummitPerson{
  const w=g.w,self=p.id===w.player,v=p.vital
  const support=p.seat===null?0:h.support?.(p.id,p.seat)??0
  const tie=w.roster?.principals.reduce((n,id)=>id===p.id?n:n+(h.speaker?.(id,p.id)??0),0)??0
  const good=p.results?.filter(a=>a[0]>w.t-72&&a[2]&&a[3]).length??0
  return {id:p.id,name:p.name,birth:dayLabel(firstDay(p.birth)),partyFrom:p.partyFrom===undefined?'':dayLabel(firstDay(p.partyFrom)),
    citizen:true,rights:true,post:personPost(w,p),stance:p.goal,skill:p.skill,
    merit:limit(p.merit+Math.min(6,good*2)),support:limit(p.trust*.78+p.integrity*.22+support+Math.max(-6,Math.min(6,tie))),
    health:v?.disability?0:self?g.health:limit(82-Math.ceil((v?.episode?.severity??0)/3)),
    energy:self?g.energy:limit(80-(v?.fatigue??0)),crisis:Math.max(0,60-p.integrity)}
}
// 臨時比較表只活在本次議決內。所有名額均用既有 person id，中央委員任期只讀，不寫回高層職務表。
export function centralPanel(g:Game,h:Hooks,date:string):Summit{
  const w=g.w,c=g.centre!,day=civilDay(date)
  const ids=currentPrincipals(w,h,day).filter(id=>{
    const p=w.people[id]
    // 已交出一項實職但仍在本屆班子者可繼續接受其他職務的考察，待職期間不帶原職權。
    return servingOffice(w,p)||!!(p.awaitingPost?.source.startsWith('central-')&&p.retire>w.t&&p.resigned===undefined&&
      p.departure?.reason==='卸任'&&w.leadership!.terms.some(a=>a.person===id&&a.year===c.year&&
        a.office==='政治局委員'&&alive(a.from,a.to,date)))
  })
  const people=ids.map(id=>profile(g,w.people[id],h))
  const terms:Summit['terms']=ids.map((person,seat)=>({person,seat,office:'中央委員',year:c.year,
    from:dayLabel(w.people[person].central!.at(-1)!.fromDay),procedure:selection.中央委員,renewed:false}))
  return {date,year:c.year,seed:w.seed,player:me(g).id,people,terms:terms.concat(w.leadership!.terms),phase:'徵詢',
    session:c.session,promises:c.promises,amendment:c.amendment,successor:c.successor,history:[]}
}
function assessment(g:Game,s:Summit,office:Office,id:number){
  if(id===s.player&&s.session.assessment)return s.session.assessment
  const p=s.people.find(a=>a.id===id)
  if(!p)return '不在本屆可履職的正式委員名冊'
  const reason=judgment(s,p,office)
  if(reason)return reason
  const person=g.w.people[id]
  if(office==='政治局常委'&&person.grade<7&&!s.terms.some(r=>r.person===id&&r.office==='政治局委員'&&r.year<s.year))
    return '尚缺省部級或上屆政治局歷練'
  if(office==='總書記'&&!s.terms.some(r=>r.person===id&&r.year<s.year&&r.office==='政治局常委')){
    // 例外接班仍要先取得當屆常委資格。只按同一人的主政、支持及實績判斷。
    if(s.successor!==id&&(person.grade<7||p.merit<72||p.support<65))return '同屆接班的主政歷練、實績或支持不足'
  }
  if(substantive(office)&&person.grade<7&&!s.terms.some(r=>r.person===id&&r.office==='政治局常委'&&r.year===s.year))
    return '尚缺省部級或常委歷練'
  return ''
}
function direction(g:Game,task:Task,h:Hooks,answer?:string){
  const c=g.centre!,p=me(g),w=g.w
  const incumbent=w.leadership!.terms.some(r=>r.person===p.id&&alive(r.from,r.to,task.date))
  const qualified=currentPrincipals(w,h,civilDay(task.date)).includes(p.id)&&servingOffice(w,p)
  if(!qualified&&!incumbent){c.queue.shift();return}
  const eligible=qualified&&p.grade>=6&&g.energy>=16&&g.health>=25
  if(!answer&&eligible){
    const choices:Option[]=[
      {id:'prepare',title:'陳述實績，爭取支持',detail:'提交本人的主政與交流履歷，參加逐職考察。',cost:'精力 −4'},
      {id:'consent',title:'接受組織考察',detail:'按已核實的履歷參加比較，各職可以分別答覆。'}]
    if(incumbent)choices.push({id:'partial',title:'交出主要職務',detail:'只參加政治局與常委的考察，各實職分別交接。'})
    choices.push({id:'retire',title:incumbent?'本屆全面交班':'本屆不參選',detail:'不再爭取本屆高層職務。原任至交接日，委員與普通公職另計。',confirm:'確認本屆不參加高層選任？'})
    ask(c,task,'選擇','換屆醞釀 · 本人意見','中央委員會名冊已公布。全會先選政治局，再由本屆政治局選出常委。總書記須出自當屆常委。',choices,
      [{label:'任職',value:personPost(w,p)},{label:'考察依據',value:'近年履職、組織評價、共事支持、健康與本屆分工。'}])
    return
  }
  c.session.mode=answer==='partial'?'交班':answer==='retire'?'退休':!eligible?'暫緩':'參選'
  if(!eligible)c.session.assessment=qualified?'健康或精力不足，未通過本輪履職評估':'本人不具本屆選任資格'
  if(answer==='prepare'){
    g.energy-=4
    const recent=(p.achievements??[]).filter(a=>a[0]>w.t-120).length
    const record=(p.results??[]).filter(a=>a[0]>w.t-120&&a[2]&&a[3]).length
    const work=Math.min(3,record+Number(incumbent))
    c.session.effort=2+Math.min(3,recent)+(w.difficulty==='暢玩'?4+work*2:w.difficulty==='寬鬆'?2+work:0)
  }
  const intention=answer==='partial'?'保留政治局及常委考察，交回其餘實職':answer==='retire'?incumbent?'全面交班':'不參選':
    !eligible?'資格或履職條件不符':answer==='prepare'?'陳述實績並爭取支持':'接受組織考察'
  history(g,task,'換屆意向已登記。',intention+'。')
  c.queue.shift()
}
function install(g:Game,h:Hooks,task:Task,office:Office,winners:number[],why:string){
  const c=g.centre!,w=g.w,day=task.date,id=me(g).id,terms=w.leadership!.terms
  const old=serving(g,office,day),prior=old.some(a=>a.person===id),won=winners.includes(id)
  const continuing=!!task.cause
  const previous=substantive(office)?old[0]??terms.findLast(a=>a.office===office&&a.to&&a.to<=day):undefined
  const hold=!winners.length&&(office==='國家主席'||office==='國家副主席')&&old.length
  if(!continuing&&!hold)for(const a of old){
    a.to=day
    a.reason=winners.includes(a.person)?'經本屆程序續任':a.person===id?why:'屆滿另選'
  }
  const seats=new Set(continuing?old.map(a=>a.seat):[])
  const changes=winners.some(pid=>exclusive(office)&&terms.some(q=>q.person===pid&&exclusive(q.office)&&q.office!==office&&alive(q.from,q.to,day)))
  for(const person of winners){
    if(exclusive(office))for(const q of terms){
      if(q.person===person&&q.office!==office&&exclusive(q.office)&&alive(q.from,q.to,day)){
        q.to=day
        q.reason='就任'+office+'，同日移交原職'
      }
    }
    let seat=0
    while(seats.has(seat))seat++
    seats.add(seat)
    terms.push({person,office,seat,year:c.year,from:day,procedure:(continuing?'屆中補選 · ':'')+selection[office],
      renewed:old.some(a=>a.person===person),...previous&&{predecessor:previous.person}})
  }
  const lead=office==='國務院總理'&&task.by!==undefined?w.people[task.by].name+'提名，':''
  const report=selection[office]+'。'+(winners.length?substantive(office)?lead+w.people[winners[0]].name+'出任'+office+'。':
    office+(continuing?'遞補':'選出')+winners.length+'人。':hold?'尚無繼任人選，原任履職至接替者就職。':'未產生合格人選，保留缺額。')
  const involved=prior||won||w.roster?.principals.includes(id)||task.by===id
  const past=terms.some(a=>a.person===id&&a.office==='政治局常委'&&a.year<c.year)
  const personal=!involved?'':continuing&&prior?'本人仍在任，原任期不變。':won?(prior?'本人續任。':office==='總書記'&&!past?'本人經本屆依序入局、入常，通過特殊接班選任。':'本人當選。'):
    (prior&&!hold?'本人卸任。':'')+(why||'本次比較落選')+'。'
  let pledge=''
  if(!continuing&&office==='總書記'){
    const promise=c.promises.find(v=>v.person===id&&v.year===c.year&&v.office===office&&!v.result)
    if(promise){
      const broken=task.accepted===true
      promise.result=broken?'失信':'履約'
      pledge=broken?'曾承諾交班，仍參選，失信於同僚。':'本屆未再參選，交班承諾已履行。'
      const p=me(g)
      p.trust=limit(p.trust+(broken?-7:1))
    }
    if(c.successorYear===c.year&&c.successor!==undefined){
      pledge+='上屆推薦的'+w.people[c.successor].name+(winners.includes(c.successor)?'當選。':'未接任。')
      delete c.successor
      delete c.successorYear
    }
  }
  result(g,task,report,personal+pledge,won||prior&&!continuing&&!hold)
  if(!hold&&(substantive(office)||changes)){
    checkRetirements(g,w.t)
    settleCentralPosts(w,h)
  }
}
function elect(g:Game,h:Hooks,task:Task,office:Office,answer?:string){
  const c=g.centre!,w=g.w,id=me(g).id,day=task.date
  const before=serving(g,office,day),prior=before.some(q=>q.person===id)
  const s=centralPanel(g,h,day),cfg=calendar(c.year)
  const cap=office==='政治局委員'?cfg.bureau:office==='政治局常委'?cfg.standing:1
  if(task.cause&&before.length>=cap){c.queue.shift();return}
  const reason=assessment(g,s,office,id)
  if(task.accepted===undefined&&!answer&&!reason&&(!task.cause||!prior)){
    const detail=office==='總書記'?'須已當選本屆常委，另核主政實績、支持、健康及接班意見。':
      office==='政治局委員'?'只比較當屆正式委員，當選不改變現任公職。':
      office==='政治局常委'?'只比較本屆政治局委員。常委席次包含在政治局名額內。':
      '依當日職權與任職條件另行比較，本職當選不等同取得其他職務。'
    const promised=c.promises.some(a=>a.person===id&&a.office===office&&a.year===c.year&&!a.result)
    ask(c,task,'選擇',office+' · '+(task.cause?'屆中接替':prior?'續任考察':'人選徵詢'),detail,[
      {id:'run',title:prior?'接受續任考察':'參加本職選任',detail:selection[office]+'。須經實際比較。',
        ...promised&&{confirm:'先前承諾本屆交出'+office+'，參選即使落選仍會失信。確定參選？'}},
      {id:'withdraw',title:prior?'交出本職':'本職不參選',detail:'本次只退出這一職，連帶需要本職資格的後續考察也會受影響。'}
    ],[{label:'本次名額',value:(cap-(task.cause?before.length:0))+' 席'},{label:'原任',value:prior?'本人在任':'本人未任本職'},
      ...promised?[{label:'交班承諾',value:'曾承諾本屆交出'+office+'，再次參選會失信。'}]:[]])
    return
  }
  if(answer==='run'||answer==='withdraw')task.accepted=answer==='run'
  const declined=task.accepted===false
  const list=ranking(s,office,declined).filter(pid=>!assessment(g,s,office,pid)&&(!task.cause||!before.some(a=>a.person===pid)))
  let winners=list.slice(0,cap-(task.cause?before.length:0))
  let why=declined?(prior?'本人主動交班':'本人不參選此職'):reason
  if(office==='國務院總理'){
    const president=serving(g,'國家主席',day)[0]?.person
    if(president===undefined||!servingOffice(w,w.people[president])||h.underInquiry?.(president)){
      result(g,task,'國家主席未能履行提名程序，總理任命待辦。',prior?'原任續辦交接。':'')
      return
    }
    if(task.nominee===undefined&&president===id&&list.length&&!answer?.startsWith('nominate-')){
      ask(c,task,'選擇','國務院總理 · 主席提名','請從通過資格核對的人選中提名一人。另交全國人大決定，再由國家主席任命。',
        list.slice(0,3).map(pid=>({id:'nominate-'+pid,title:'提名'+w.people[pid].name,detail:personPost(w,w.people[pid])})))
      return
    }
    if(task.nominee===undefined){
      const nominee=answer?.startsWith('nominate-')?Number(answer.slice(9)):list[0]
      if(nominee!==undefined&&!list.slice(0,3).includes(nominee))throw invalid()
      task.nominee=nominee
      task.by=president
    }
    const proposed=task.nominee
    if(proposed===undefined||!list.includes(proposed)||task.by!==president){
      result(g,task,'未有合格提名，保留原任至另行辦理。',prior||president===id?'提名未成。':'')
      return
    }
    if(president===id&&answer!=='sign'){
      ask(c,task,'簽署','國務院總理 · 簽署主席令','全國人大已決定人選為'+w.people[proposed].name+'，請履行任命程序。',
        [{id:'sign',title:'簽署主席令',detail:'任命生效後辦理原職交接。'}])
      return
    }
    winners=[proposed]
    if(!why&&proposed!==id)why='本次未獲提名'
  }
  install(g,h,task,office,winners,why||'本次比較落選')
}
function processQueue(g:Game,h:Hooks,answer?:string){
  const c=g.centre!
  while(!c.letter&&c.queue.length){
    const q=c.queue[0]
    if(periodOf(civilDay(q.date))!==g.w.t)throw invalid()
    if(q.office==='意向')direction(g,q,h,answer)
    else elect(g,h,q,q.office,answer)
    answer=undefined
  }
}
export function answerCentral(g:Game,h:Hooks,id:string){
  const c=g.centre,d=c?.letter
  if(!c||!d||!d.decision.options.some(a=>a.id===id&&!a.disabled))throw invalid()
  const reply=id.slice(5,id.lastIndexOf('-'))
  delete c.letter
  if(d.kind==='交接'||d.kind==='查閱'){
    note(g,'中央紀事',d.decision.facts[0].value+' · '+d.decision.title+'已'+(d.kind==='交接'?'確認交接。':'查閱。'))
    processQueue(g,h)
  }else processQueue(g,h,reply)
}
function opening(g:Game,y:number):CentralAgenda{
  const prev=g.centre
  return {year:y,session:{mode:'參選',effort:0},history:prev?.history??[],serial:prev?.serial??0,queue:[],
    promises:prev?.promises??[],...prev?.successorYear===y&&{successor:prev.successor,successorYear:y},amendment:prev?.amendment??{result:'待議',historical:true,total:data.reform.total}}
}
export function centralTick(g:Game,h:Hooks){
  const w=g.w,r=w.roster,t=w.t
  if(!w.national||!r||g.start.scenario||g.start.mirror||g.start.audition||g.start.route||g.start.trial)return
  const y=year(r.at)
  if(y<1982||y!==1982+5*(r.term-12))return
  const cfg=calendar(y),on=(date:string)=>periodOf(civilDay(date))===t
  if(on(cfg.plenum)&&r.term===cfg.term&&g.centre?.year!==y){
    w.leadership??={terms:[]}
    g.centre=opening(g,y)
    g.centre.queue.push({date:cfg.plenum,office:'意向'},...party.map(office=>({date:cfg.plenum,office})))
  }
  const c=g.centre
  if(!c||!w.leadership||c.year!==y||c.letter)return
  if(c.year===2017&&reform(g,h))return
  if(on(cfg.national)&&!c.history.some(a=>a.office==='國家主席'&&a.date===cfg.national)){
    for(const office of state.slice(0,3))c.queue.push({date:cfg.national,office})
  }
  if(on(cfg.premier)&&!c.history.some(a=>a.office==='國務院總理'&&a.date===cfg.premier))c.queue.push({date:cfg.premier,office:'國務院總理'})
  // 屆中只有已中止的任期可觸發一次補選，上一屆、正常屆滿和單純落選不觸發。
  const date=dayLabel(firstDay(t)),previous=dayLabel(firstDay(t-1))
  for(const office of party.concat(state)){
    const loss=w.leadership.terms.findLast(a=>a.office===office&&a.year===y&&a.to&&a.to<date&&a.to>=previous)
    if(!loss||c.queue.some(q=>q.office===office)||c.history.some(q=>q.office===office&&q.date===date))continue
    c.queue.push({date,office,cause:w.people[loss.person].name+'於 '+loss.to+' 卸任'+office+'，'+(loss.reason==='身故'?'身故出缺':'任期提前終止')+'。'})
  }
  processQueue(g,h)
}
export function centralReport(g:Game){
  const w=g.w,c=g.centre
  if(!c||!w.leadership)return
  const date=isoEnd(w.t)
  const cabinet=w.leadership.terms.filter(q=>alive(q.from,q.to,date)).map(q=>({
    id:q.person,name:w.people[q.person].name,office:q.office,from:q.from,procedure:q.procedure
  }))
  return {term:calendar(c.year).term,projected:c.year<2007||c.year>=2027,cabinet,
    policy:g.nationalPolicy?.history.slice(-16).reverse(),amendment:c.amendment.result,
    history:c.history.slice(-12).reverse().map(a=>({date:a.date,text:(a.cause??'')+a.text+(a.outcome??'')}))}
}

// 修正案的四道程序按當期日期分別觸發。沿用同一部選任法規，不移動遊戲時間。
function reform(g:Game,h:Hooks,answer?:string):boolean{
  const c=g.centre!,a=c.amendment,law=data.reform
  const day=a.result==='待議'?law.recommend:a.result==='醞釀中'?law.propose:
    a.result==='已提議'?law.vote:a.result==='待公布'?law.promulgate:undefined
  if(!day||periodOf(civilDay(day))!==g.w.t)return false
  const involved=mine(g,'總書記',day)&&servingOffice(g.w,me(g))&&(a.result==='待議'||!a.historical)
  if(involved&&!answer){
    const n=++c.serial
    const option=(id:string,title:string,detail:string)=>({id:'high-law-'+id+'-'+n,title,detail})
    const choices=a.result==='待議'
    const options=choices?[
      option('wide','廣泛徵詢後提出建議','說明換屆與交接安排，尋求正式提議。'),
      option('focus','集中爭取提議','較易形成正式提議，代表團對交班的顧慮可能降低表決支持。'),
      option('keep','保留原文','主席、副主席仍各自限連任兩屆。'),
      option('defer','暫緩本次建議','不交付本次程序，繼續沿用原條款。')]:
      a.result==='醞釀中'?[option('committee','交由全國人大常委會審議','由常委會決定是否正式提議。')]:
      a.result==='已提議'?[option('vote','核閱全體代表表決紀錄','贊成須達全體代表三分之二。')]:
      [option('publish','確認主席團公布施行','公布後的選任才適用修正案。')]
    c.letter={kind:choices?'選擇':'簽署',decision:{kind:'中央修憲',title:'國家主席、副主席 · 連續任職條款',
      body:'本局推演只涉及主席、副主席的連續任職限制。總理、黨職和軍委規定各自適用。',
      facts:[{label:'程序日',value:day},{label:'進度',value:a.result},...a.yes===undefined?[]:[{label:'贊成',value:a.yes+'／'+a.total+' 票'}]],options}}
    return true
  }
  const s=centralPanel(g,h,day)
  if(!s.people.some(p=>p.id===s.player))s.people.push(profile(g,me(g),h))
  if(a.result==='待議'){
    if(involved){a.historical=false;a.total=law.simulatedTotal}
    initiative(s,answer??'law-wide')
  }else if(a.result==='醞釀中')proposal(s,'law-committee')
  else if(a.result==='已提議')vote(s)
  else publish(s)
  for(const row of s.history){
    c.history.push({...row,office:'修憲'})
    note(g,'中央修憲',row.date+' · '+row.text)
  }
  // 1 月兩道程序落在同一半月，3 月表決與公布同日，均逐筆處理。
  return reform(g,h)
}
export function answerReform(g:Game,h:Hooks,id:string){
  const c=g.centre
  if(!c?.letter||c.letter.decision.kind!=='中央修憲'||!c.letter.decision.options.some(o=>o.id===id))throw invalid()
  delete c.letter
  if(!reform(g,h,id.slice(5,id.lastIndexOf('-'))))centralTick(g,h)
}

// 兩個會議分開計算，同一委員在同一會議只計一次。關係與派系經既有議事意見入口計入。
export function consultLeadership(g:Game,h:Hooks,id:string){
  const c=g.centre!,s=g.nationalPolicy!,p=me(g),w=g.w,plan=s.cycles.at(-1)?.proposal
  const lead=Number(id.split('-')[4]),day=isoEnd(w.t)
  const panel=centralPanel(g,h,day),support=profile(g,p,h).support
  const consult=(office:'政治局常委'|'政治局委員')=>{
    const members=panel.people.filter(a=>panel.terms.some(r=>r.office===office&&r.year===c.year&&r.person===a.id&&alive(r.from,r.to,day)))
    const objections=members.filter(a=>{
      if(a.id===p.id)return false
      const coalition=(h.speaker?.(a.id,p.id)??0)+(Number.isInteger(lead)?h.speaker?.(a.id,lead)??0:0)
      const caution=a.stance==='安穩任滿'&&plan==='risk'||a.stance==='爭取主政'&&plan==='match'
      const weight=35+support*.4+coalition*8+(plan==='survey'?10:0)-(caution?18:0)
      return roll(w.seed,a.id,c.year,office==='政治局常委'?941:942,100)>=weight
    })
    const yes=members.length-objections.length
    return {passed:yes>members.length/2,text:office+'贊成 '+yes+'／'+members.length+
      (objections.length?'，'+objections.slice(0,2).map(q=>q.name).join('、')+'等對配套與分工持保留意見。':'。')}
  }
  const a=consult('政治局常委'),b=consult('政治局委員')
  s.ballot={year:c.year,passed:a.passed&&b.passed,text:a.text+b.text}
}
