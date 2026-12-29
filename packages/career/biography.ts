import {edition} from './api.ts'
import {casesView} from './cases.ts'
import {estateTime,estateView} from './estate.ts'
import {known,officer} from './events.ts'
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
  if(p.partyFrom!==undefined&&p.partyFrom<=t)add('生平',ym(p.partyFrom),'政治面貌','入黨。其後變更另按送達決定記載。','本人基本檔案')
  const entries=(heading:Heading,kind:string,items:{at:number;text:string;source?:string}[],register=kind)=>{
    for(const entry of items){
      if(entry.at>t)continue
      const k=entry.source?known(g,who,entry.source).findLast(v=>v.how!=='傳聞'):undefined
      if(entry.source&&!k)continue
      add(heading,date(entry.at),kind,entry.text,register,k?k.how+' · '+date(k.at)+' · '+k.text:entry.text)
    }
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
        (r.assessed!==undefined?'考察始於 '+date(r.assessed)+'。':'')+(r.decided!==undefined?'核定於 '+date(r.decided)+'。':''))
    }else{
      const r=row.tour
      place(r.from,r.place,r.kind+'協辦',r.until,r.kind,'接收單位帶教為'+title(w.seats[r.seat],r.from)+'，保留原職，未承受帶教職權。')
    }
  }
  const specialist=g.inspectionCareer?.profiles[p.id]
  if(specialist)entries('仕途履歷','紀檢監察',specialist.history,'專職分工及考評')

  const performance:number[]=[],checked=g.works.filter(v=>v.player&&v.done!==undefined&&v.done<=t)
  for(const job of g.projects)performance.push(add('政績與責任',date(job.from),'經辦材料',appraisalCase(job),'日常卷宗第 '+job.serial+' 號',
    placeName(job.place,job.from)+' · '+appraisalCase(job)+'預定 '+ym(job.due)+' 回查。'))
  for(const v of g.works.filter(v=>v.player)){
    const at=v.done??v.player!.from
    const status=v.done===undefined?'尚未驗收，責任待核。':(v.pass?'達標。':'未達標。')+responsibility(v)+'。'
    const ref=add('政績與責任',date(at),story(v).name,status,'地方專案紀錄',v.player!.marks
      .filter(([a])=>a<=t).map(([a,x])=>date(a)+' '+x).join(' ')||v.player!.role)
    performance.push(ref)
    if(v.done!==undefined&&v.later!==undefined&&v.done+48<=t)
      add('歷史影響',date(v.done+48),story(v).name,story(v).after+(v.later?'表現穩定。':'仍有缺口。'),'兩年後回查')
  }
  for(const m of g.mandates??[])performance.push(add('政績與責任',date(m.from),'任期目標',placeName(m.place,m.from)+' · '+m.status,
    '任期會商及執行紀錄',m.record.map(a=>a.label+' '+a.value).join(' ')||m.status))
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
  for(const row of f.changes)if(row[0]<=t)add('家庭與財富',date(row[0]),'家事',row[1],'家庭紀事')
  for(const [at,income,expenses,cash,debt] of f.annual)if(at<=t)
    add('家庭與財富',String(year(at))+' 年','家計年結','存款 '+money(cash)+'，未清債務 '+money(debt)+'。','當年家計總帳',
      '收入 '+money(income)+'，支出 '+money(expenses)+'，年末存款 '+money(cash)+'，負債 '+money(debt)+'。')
  entries('家庭與財富','經商',g.ventures.records,'企業交接簿')
  const property=estateView(g)
  const family=add('家庭與財富',date(t),death?'遺產清冊':'資產及家計',property.summary,death?'遺產管理人報表':'當期資產清單',
    property.detail.join(' ')+' 家庭和睦 '+f.harmony+'，分居累計 '+f.apart+' 期。')
  const after:number[]=[]
  // 僅使用遺產管理人公開給本家的紀錄。身後發展另有時間，絕不改寫本人任期或生前判決。
  for(const r of property.records){
    if(r.at>end)continue
    const beyond=r.at>t
    const kind=g.estate.facts[r.source]?.kind
    const legal=kind==='身後核結'||kind==='身後待核'||kind==='遺產續核'
    const ref=add(legal?'紀律紀錄':beyond?'歷史影響':'家庭與財富',date(r.at),
      legal?kind:beyond?'身後家族追記':'家庭財產',r.text,legal?'遺產管理人收件':'家族續記')
    if(beyond)after.push(ref)
  }
  const legal:number[]=[]
  for(const file of casesView(g).files){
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
    '經手專案已驗收 '+checked.length+' 件，其中達標 '+passed+' 件，未達標 '+miss+' 件。':'目前尚無經手專案的驗收結果。',
    '經手專案驗收目錄',checked.map(v=>story(v).name+' · '+(v.pass?'達標':'未達標')).join('，')||'尚無已驗收專案。')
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
