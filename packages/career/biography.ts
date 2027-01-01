import {edition} from './api.ts'
import {casesView} from './cases.ts'
import {estateTime,estateView} from './estate.ts'
import {known,officer,unit} from './events.ts'
import {money} from './family.ts'
import {justiceView} from './justice.ts'
import {legacyView} from './legacy.ts'
import {appraisalCase,type Game} from './life.ts'
import {placeName,regions,title} from './officials.ts'
import {home,me,personPost} from './society.ts'
import {age,date,dayLabel,firstDay,year,ym} from './time.ts'
import {responsibility,story} from './works.ts'

export const chapters=['生平','仕途履歷','任職地圖','政績與責任','政治關係','家庭與財富','紀律紀錄','歷史影響'] as const
type Heading=typeof chapters[number]
type Source={ref:number;register:string;when:string;original:string}
type Line={when:string;kind:string;text:string;refs:number[]}
type Sheet={title:Heading;lines:Line[]}
type Stop={province:string;area:string;label:string;turn:number;ref:number}
export type Biography={
  name:string;edition:string;asOf:string;lead:string;scope:string;chapters:Sheet[];places:Stop[]
  views:{title:string;text:string;refs:number[]}[];sources:Source[]
}

// 只在請求閱覽或匯出時編纂。證明附件另編本次閱覽序號，不輸出內部人物鍵、來源鏈與授權名冊。
export function biography(g:Game):Biography{
  const {w}=g,p=me(g),f=home(g),who=officer(p.id),end=estateTime(g),t=w.t
  const sources:Source[]=[],places:Stop[]=[]
  const sections:Sheet[]=chapters.map(title=>({title,lines:[]}))
  const proof=(register:string,when:string,original:string)=>{
    const ref=sources.length+1
    sources.push({ref,register,when,original})
    return ref
  }
  const add=(chapter:Heading,when:string,kind:string,text:string,register:string,original=text)=>{
    const ref=proof(register,when,original)
    sections[chapters.indexOf(chapter)].lines.push({when,kind,text,refs:[ref]})
    return ref
  }
  add('生平',ym(p.birth),'出生',p.name+'，'+p.sex+'，籍貫登記在'+placeName(p.home,p.birth)+'。','本人基本檔案',
    '出生年月 '+ym(p.birth)+'，性別 '+p.sex+'，原籍 '+placeName(p.home,p.birth)+'。')
  const start=add('生平',ym(p.entered),'參加工作',p.education+'學歷，從事'+p.field+'相關工作。','幹部登記表',
    '參加工作 '+ym(p.entered)+'。'+p.early+' '+p.education+' · '+p.field+'。')
  if(g.joined!==p.entered)add('生平',date(g.joined),'接任','由本期起逐項記錄本人的決定。','接任清冊')
  for(const q of p.central??[])if(q.from<=t){
    add('生平',date(q.from),'中央選任',q.route+'第'+q.term+'屆'+q.role+(q.order?'，本局候補第 '+q.order+' 順位。':'。'),'本局中央委員名冊')
    if(q.to!==undefined&&q.to<=t)add('生平',date(q.to),'中央選任','第'+q.term+'屆'+q.role+'任期結束，'+q.vacated+'。','本局中央委員名冊')
  }
  for(const q of w.leadership?.terms??[])if(q.person===p.id){
    add('仕途履歷',q.from,q.renewed?'續任':'當選',q.office+' · '+q.procedure,'中央任職登記')
    if(q.to)add('仕途履歷',q.to,'交接',q.office+' · '+(q.reason??'卸任'),'中央任職登記')
  }
  for(const row of g.nationalPolicy?.history??[])add('歷史影響',row.date,'中央施政',row.text,'施政原件與回報')
  if(p.partyFrom!==undefined&&p.partyFrom<=t)add('生平',ym(p.partyFrom),'政治面貌','入黨。其後變更另按送達決定記載。','本人基本檔案')
  const paper=(heading:Heading,kind:string,source:string,register=kind)=>{
    // 一份原件可能先有傳聞，後來才有局部通知。文字與日期都取自同一份可見記錄。
    const k=known(g,who,source).findLast(v=>v.how!=='傳聞')
    if(!k)return
    const fact=g.book.facts[source]
    const when=k.how==='親歷'&&fact?.at===k.at&&fact.day!==undefined?dayLabel(fact.day):date(k.at)
    add(heading,when,kind,k.text,register,k.how+' · '+when+' · '+k.text)
  }
  const entries=(heading:Heading,kind:string,items:{at:number;text:string;source?:string}[],register=kind)=>{
    for(const entry of items){
      if(entry.at>t)continue
      if(!entry.source){add(heading,date(entry.at),kind,entry.text,register);continue}
      paper(heading,kind,entry.source,register)
    }
  }
  // 省級專案會引用年度重點，同一原件只列一次。歷任職權均不替代當時的知情紀錄。
  const papers=(heading:Heading,kind:string,ids:string[])=>{
    for(const source of new Set(ids))if(g.book.facts[source]?.at<=t)paper(heading,kind,source)
  }
  entries('生平','診療',g.vitality.records.filter(v=>g.book.facts[v.source]?.subject===p.id),'本人健康紀錄')
  entries('生平','人事程序',g.exit.entries,'本人退離文書')
  const death=p.death&&g.book.facts[p.death.source]
  if(death)add('生平',dayLabel(death.day??firstDay(death.at)),'死亡登記',death.text,'戶籍登記原件')

  let latest=start
  function place(at:number,area:number,job:string,through:number|undefined,source:string,history:string){
    const when=ym(at)+' 至 '+(through!==undefined&&through<=t?ym(through):p.death?ym(p.death.at):'本期')
    const unit=placeName(area,at),province=regions[area].province
    const ref=add('仕途履歷',when,source,unit+' · '+job,source+'登記',history)
    const turn=places.length+1
    places.push({province,area:unit,label:job,turn,ref})
    sections[2].lines.push({when,kind:'第 '+turn+' 站',text:unit+' · '+job,refs:[ref]})
    latest=ref
  }
  const roles=[...p.terms.map(r=>({at:r.from,term:r})),...p.tours.map(r=>({at:r.from,tour:r})),
    ...(p.assignment?[{at:p.assignment.from,tour:p.assignment}]:[])].sort((a,b)=>a.at-b.at)
  for(const row of roles){
    if(row.at>t)continue
    if('term' in row){
      const r=row.term,seat=w.seats[r.seat],name=title(seat,r.from)
      place(r.from,seat.place,name,r.to,r.reason,placeName(seat.place,r.from)+' · '+name+'。'+date(r.from)+' 交接。'+
        (r.assessed!==undefined?'考察始於 '+date(r.assessed)+'。':'')+(r.decided!==undefined?'核定於 '+date(r.decided)+'。':'')+
        (r.procedure?'任用程序為'+r.procedure+'。':'')+
        (r.exception&&r.exception.at<=t?'破格核准於 '+date(r.exception.at)+'，'+r.exception.reason+'。':''))
      for(const review of r.reviews??[])if(review.at<=t)
        add('仕途履歷',date(review.at),'換屆',name+' · '+review.result+'，'+review.basis+'。','本人換屆紀錄')
    }else{
      const r=row.tour
      place(r.from,r.place,r.kind+'協辦',r.until,r.kind,'接收單位帶教為'+title(w.seats[r.seat],r.from)+'，保留原職，未承受帶教職權。')
    }
  }
  const specialist=g.inspectionCareer?.profiles[p.id]
  if(specialist)entries('仕途履歷','紀檢監察',specialist.history,'專職分工及考評')

  const performance:number[]=[],checked=g.works.filter(v=>v.player&&v.done!==undefined&&v.done<=t)
  for(const job of g.projects){
    if(job.from>t)continue
    const issued=appraisalCase({...job,result:undefined}),register='日常卷宗第 '+job.serial+' 號'
    performance.push(add('政績與責任',date(job.from),'經辦材料',issued,register,
      placeName(job.place,job.from)+' · '+issued+'預定 '+ym(job.due)+' 回查。'))
    if(job.result&&job.due<=t)performance.push(add('政績與責任',date(job.due),'經辦材料回查',appraisalCase(job),register+'回查'))
  }
  for(const v of g.works.filter(v=>v.player)){
    const at=v.done??v.player!.from
    const status=v.done===undefined?'尚未驗收，責任待核。':(v.pass?'達標。':'未達標。')+responsibility(v)+'。'
    const ref=add('政績與責任',date(at),story(v).name,status,'地方專案紀錄',v.player!.marks
      .filter(([a])=>a<=t).map(([a,x])=>date(a)+' '+x).join(' ')||v.player!.role)
    performance.push(ref)
    if(v.done!==undefined&&v.later!==undefined&&v.done+48<=t)
      add('歷史影響',date(v.done+48),story(v).name,story(v).after+(v.later?'表現穩定。':'仍有缺口。'),'兩年後回查')
  }
  for(const m of g.mandates??[]){
    if(m.from>t)continue
    const through=m.status==='達標'||m.status==='未達標'?Math.min(t,m.due):t
    performance.push(add('政績與責任',date(m.from)+(through>m.from?' 至 '+date(through):''),'任期目標',
      placeName(m.place,m.from)+' · '+m.status,'任期會商及執行紀錄',m.record.map(a=>a.label+' '+a.value).join(' ')||m.status))
  }
  if(g.province)papers('政績與責任','省級施政',[
    ...g.province.annual.map(a=>a.source),...g.province.projects.flatMap(m=>m.evidence)])
  if(g.directives)papers('政績與責任','部門協調',g.directives.flatMap(d=>d.evidence))
  if(g.crises)papers('政績與責任','危機處置',g.crises.flatMap(c=>c.reports))
  const appraisal=add('政績與責任',date(t),'最後評語',g.appraisal,'本人收到的考核記錄')
  for(const [at,kind,id] of p.links)if(at<=t)
    add('政治關係',date(at),kind,w.people[id].name+'，依當時登記列出。','本人任職往來')
  for(const [id,tie] of Object.entries(g.network?.ties??{})){
    for(const r of tie.events){
      if(r.at>t||['消息','轉述'].includes(r.kind))continue
      add('政治關係',date(r.at),r.kind,w.people[+id].name+' · '+r.detail,'本人往來紀事')
    }
  }
  entries('政治關係','故舊往來',legacyView(g).records)
  if(g.disputes)papers('政治關係','具名反映',g.disputes.flatMap(r=>r.papers))
  for(const row of f.changes)if(row[0]<=t)add('家庭與財富',date(row[0]),'家事',row[1],'家庭紀事')
  for(const [at,income,expenses,cash,debt] of f.annual)if(at<=t)
    add('家庭與財富',String(year(at))+' 年','家計年結','存款 '+money(cash)+'，未清債務 '+money(debt)+'。','當年家計總帳',
      '收入 '+money(income)+'，支出 '+money(expenses)+'，年末存款 '+money(cash)+'，負債 '+money(debt)+'。')
  entries('家庭與財富','經商',g.ventures.records,'企業交接簿')
  const s=g.estate.settlement,household='家庭和睦 '+f.harmony+'，分居累計 '+f.apart+' 期。'
  let family:number
  if(s){
    // 清冊取死亡當日的結算與登記。現行儀表也有身後執行、調解進度，不能寫入原件。
    const receipt=g.book.facts[s.source]
    const original=[
      receipt.text,'已分出配偶存款 '+money(s.spouse.cash)+'、住房權益 '+money(s.spouse.housing)+'、共同負債及未付款 '+money(s.spouse.debt+s.spouse.unpaid)+'。',
      '本人帳與定存 '+money(s.personal+s.deposit)+'，應分共同存款 '+money(s.common)+'、住房權益 '+money(s.housing)+'、其他產權 '+money(s.property)+'、企業持份淨值 '+money(s.company+s.venture)+'。',
      '先前已執行追繳 '+money(s.priorRecovery)+'，本次清償 '+money(s.paid)+'，變現費用 '+money(s.fees)+'，可分配 '+money(s.net)+'。',
      ...s.charges.map(q=>q.kind+'應付 '+money(q.due)+'，實付 '+money(q.paid)+'。')
    ]
    if(s.limitedDebt)original.push('公司淨值已計入有限責任債務 '+money(s.limitedDebt)+'。')
    if(s.reserved)original.push('保留必要生活份額 '+money(s.reserved)+'。')
    if(s.shortfall)original.push('遺產不足 '+money(s.shortfall)+'，未向其他家人收取。')
    family=add('家庭與財富',dayLabel(receipt.day??firstDay(s.at)),'遺產清冊',
      '遺產清冊 '+money(s.gross)+'，清償和變現後可分配 '+money(s.net)+'。','遺產管理人報表',original.join(' ')+' '+household)
    // 死亡當日的交接出自遺產管理人，後續年報有自己的日期，兩者都不是死者親歷。
    for(const row of g.ventures.records){
      if(!p.death||row.at!==s.at||!row.source)continue
      const fact=g.book.facts[row.source]
      if(fact?.kind!=='企業承接'||fact.at!==s.at||!fact.actors.includes(unit('遺產管理'))||
        !fact.links?.includes(p.death.source)||!g.ventures.firms.some(c=>fact.actors.includes(c.id)&&fact.links?.includes(c.source)))continue
      add('家庭與財富',dayLabel(fact.day??firstDay(s.at)),'企業承接',fact.text,'遺產管理人交接簿')
    }
  }else{
    const property=estateView(g)
    family=add('家庭與財富',date(t),'資產及家計',property.summary,'當期資產清單',property.detail.join(' ')+' '+household)
  }
  for(const r of g.estate.records){
    if(r.at>t||r.source===s?.source)continue
    const day=g.book.facts[r.source]?.day
    add('家庭與財富',day===undefined?date(r.at):dayLabel(day),'家庭財產',r.text,'家族續記')
  }
  const legal:number[]=[]
  // 登記身故與首次到職可能在同一期。空收件簿無須回推任職前的案件管轄。
  const received=g.cases.notified[p.id]?.length?casesView(g).files:[]
  for(const file of received){
    for(const e of file.log.toReversed()){
      const ref=add('紀律紀錄',e.date,e.kind,e.text,'本人收件與送件 · '+file.name)
      if(['處理決定','更正決定','重查答覆'].includes(e.kind))legal.push(ref)
    }
    for(const e of file.documents)add('紀律紀錄',e.date,'已揭露材料 · '+e.kind,e.text,'獲准查閱的本人卷宗')
  }
  for(const h of justiceView(g)){
    for(const r of h.replies)add('紀律紀錄',r.date,'申辯 · '+r.kind,r.text,'本人申辯及機關答覆')
    for(const r of h.rulings)legal.push(add('紀律紀錄',r.date,r.kind,r.text,'裁判送達紀錄'))
  }
  if(!sections[6].lines.length)add('紀律紀錄',date(t),'送達簿','截至本期，本人沒有已送達的卷宗。','本人收件目錄')
  const passed=checked.filter(v=>v.pass).length,miss=checked.length-passed
  const impact=add('歷史影響',date(t),'任後查驗',checked.length?
    '經手地方專案已驗收 '+checked.length+' 件，其中達標 '+passed+' 件，未達標 '+miss+' 件。':'目前尚無地方專案的驗收結果。',
    '經手專案驗收目錄',checked.map(v=>story(v).name+' · '+(v.pass?'達標':'未達標')).join('，')||'尚無已驗收專案。')
  // 先編完當事人生前及死亡日的原件，再按管理人實際公開的順序附上身後續報，保留既有索引。
  const after:number[]=[]
  for(const r of g.estate.records){
    if(r.at<=t||r.at>end)continue
    const fact=g.estate.facts[r.source]
    if(!fact||fact.at!==r.at)continue
    const {kind}=fact,legal=kind==='身後核結'||kind==='身後待核'||kind==='遺產續核'
    const division=kind==='分割調解'
    after.push(add(legal?'紀律紀錄':division?'家庭與財富':'歷史影響',date(r.at),
      legal||division?kind:'身後家族追記',r.text,legal||division?'遺產管理人續報':'家族續記'))
  }
  const views=[
    {title:'組織鑑定',text:'歷任 '+p.terms.length+' 職。'+g.appraisal+(legal.length?'另有已送達的正式處理或裁判，沿革依文書列示。':''),
      refs:[latest,appraisal,...legal.slice(-2)]},
    {title:'百姓記憶',text:checked.length?
      '「'+story(checked.at(-1)!).name+'」'+(checked.at(-1)!.pass?'通過了驗收。':'驗收時還有未解決的問題。')+'經手的 '+checked.length+' 項工程，辦到的有 '+passed+' 項，留下缺口的有 '+miss+' 項。':
      g.projects.length?'一件件經辦材料留下了痕跡，長期成效仍有待查。':'經手記錄還少，地方評價留白。',refs:[impact,...performance.slice(-2)]},
    {title:'家庭評語',text:(f.spouse||f.children.length?'家裡記得這些年的共同生計。':'家計留有個人的生活選擇。')+
      (f.harmony>=70?'有難處時，家人還能坐下來商量。':f.harmony<40?'相處的裂痕仍在。':'聚少離多和彼此照應，都在家計之外。')+
      (after.length?'另有家族後續記載。':''),refs:[family,...after.slice(-1)]}
  ]
  const lead=p.name+'，'+ym(p.birth)+' 生，'+ym(p.entered)+' 參加工作。'+
    (death?death.text+'終年 '+age(p.birth,t)+' 歲。':date(t)+'，'+personPost(w,p)+'。')
  return {name:p.name,edition,asOf:date(end),lead,scope:'虛構人物。限已登記的本人經歷、已送達的材料及授權家庭紀錄。評語按本局記錄推演，申辯與指控須對照最後決定。',
    chapters:sections,views,sources,places}
}
