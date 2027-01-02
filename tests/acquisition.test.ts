import {expect,test} from 'vitest'
import {acquire,acquisitionRate,testimonySource,type AcquisitionKind} from '../packages/career/acquisition.ts'
import {difficulties} from '../packages/career/api.ts'
import {casesTick,lodge,seek,type FileCase,type Origin} from '../packages/career/cases.ts'
import type {Deal} from '../packages/career/deals.ts'
import {delegate,firm,inform,newBook,officer,record,relative,tenure,unit,type Actor,type Exhibit,type Fact} from '../packages/career/events.ts'
import {findings} from '../packages/career/evidence.ts'
import {newSociety,type Society} from '../packages/career/society.ts'

const base=newSociety(511),at=24*(1998-1979),payer=firm('工程行'),who=officer(0),kin=relative(0,'父親')
function sample(){
  const s:Society={...base,book:newBook(),blocs:{groups:{},byOfficer:{}},w:{...base.w,t:at,people:base.w.people.slice()}}
  const d:Deal={id:'交易',actor:0,partner:payer,benefit:kin,at,until:at+24,stage:'已約定',links:[],revision:1,talks:0,
    target:{kind:'工程驗收',place:0,label:'工程'},started:'對方接洽',form:'代付',cents:10000,demand:'先付款',next:at}
  const row=(kind:string,actors:Actor[],extra:Partial<Fact>={})=>{
    const f={id:kind,kind,text:kind+'原話',subject:0,at,deal:d.id,actors,...extra}
    record(s,f,actors)
    d.links.push(f.id)
    return s.book.facts[f.id]
  }
  const pact=row('達成約定',[who,payer,kin])
  const pay=row('第三方代付',[payer,unit('醫院'),kin],{payment:{from:payer,to:unit('醫院'),benefit:kin,cents:10000},links:[pact.id]})
  const returnOfPay=row('退還代付',[who,payer,kin],{payment:{from:who,to:payer,benefit:kin,cents:10000},links:[pay.id]})
  const signature=row('職權干預',[who],{links:[pact.id]})
  const letter=row('正式反映',[unit('受理')],{links:[pay.id,pact.id]})
  const o:Origin={subject:0,cause:'舉報',issue:'利益交換',place:0,at,fact:letter.id,deal:d.id,mandatory:true}
  const c:FileCase={id:'甲',at,stage:'初核',subjects:[0],origins:[o],primary:'紀委',routes:[],entries:[],
    related:[],next:at,revision:0,channel:0}
  function results(f:Fact,witness?:Actor,pieces:Exhibit[]=[]){
    return Array.from({length:256},(_,seed)=>{
      s.w.seed=seed
      return acquire(s,c,c.origins,pieces,f,d,witness)
    })
  }
  return {s,c,o,d,row,pact,pay,returnOfPay,signature,letter,results}
}
function subset(a:boolean[],b:boolean[]){
  expect(a.every((ok,i)=>!ok||b[i])).toBe(true)
  expect(a).not.toEqual(b)
}
function original(f:Fact):Exhibit{
  return {id:f.id+'正本',fact:f.id,source:f.id,kind:'原件',at,text:f.text,audience:['調查'],evidence:{group:'交易',channel:'查帳'}}
}
test('六類材料逐段按形成年代取得，2018 年以後沿用末段',()=>{
  const kinds:AcquisitionKind[]=['公務文件','收付','企業','第三人有效證言','私約','家屬參與']
  const years=[[1979,65,35,35,25,15,20],[1992,70,45,40,30,20,25],[1998,75,55,50,35,25,30],
    [2008,85,65,60,40,30,35],[2013,90,75,70,45,35,40],[2018,95,85,80,50,40,45]]
  for(const [i,[year,...rates]] of years.entries()){
    const t=(year-1979)*24
    expect(kinds.map(kind=>acquisitionRate(t,kind))).toEqual(rates)
    if(i)expect(kinds.map(kind=>acquisitionRate(t-1,kind))).toEqual(years[i-1].slice(1))
  }
  expect(kinds.map(kind=>acquisitionRate(24*(2040-1979),kind))).toEqual(years.at(-1)!.slice(1))
})

test('收付、職權、私約與反證分查，換人、改難度、分卷與跨年代重查不抽第二次',()=>{
  const {s,c,pay,pact,signature,returnOfPay,results}=sample()
  const read=()=>[pay,pact,signature,returnOfPay].map(f=>results(f))
  const [a,b,h,r]=read()
  for(const runs of [a,b,h,r])expect(new Set(runs).size).toBe(2)
  expect(a.some((ok,i)=>ok&&!h[i])).toBe(true)
  expect(h.some((ok,i)=>ok&&!a[i])).toBe(true)
  expect(r).not.toEqual(a)
  s.w.t+=24*30
  c.id='乙'
  for(const difficulty of difficulties){
    s.w.difficulty=difficulty
    s.w.player=difficulty==='標準'?null:0
    expect(read()).toEqual([a,b,h,r])
  }
})

test('必辦、提及原件、巡視移交線索及明確交件互相區分，親自收件仍不補生證言',()=>{
  const {o,letter,pay,pact,results}=sample()
  const initial=results(pay),terms=results(pact),testimony=results(pay,kin)
  expect(new Set(testimony).size).toBe(2)
  letter.kind='巡視移交'
  expect(results(pay)).toEqual(initial)
  letter.kind='正式反映'
  letter.attachments=[pay.id]
  expect(results(pay).every(Boolean)).toBe(true)
  expect(results(pact)).toEqual(terms)
  expect(results(pay,kin)).toEqual(testimony)
  for(const kind of ['審計移送','指定移送']){
    letter.kind=kind
    expect(results(pact).every(Boolean)).toBe(true)
  }
  letter.kind='關聯案件'
  o.extra=[pact.id]
  expect(results(pact).every(Boolean)).toBe(true)
  o.fact=pay.id
  expect(results(pay).every(Boolean)).toBe(true)
  o.mandatory=false
  expect(results(pay)).toEqual(initial)
  expect(results(pay,undefined,[original(pay)]).every(Boolean)).toBe(true)
})

test('沒有本人親歷或具名完整告知不產生證言，已故者不能補錄',()=>{
  const {s,results,pay}=sample()
  expect(results(pay,who).some(Boolean)).toBe(false)
  inform(s,pay.id,who,'傳聞',pay.text,payer)
  inform(s,pay.id,who,'告知',pay.text,officer(1))
  inform(s,pay.id,who,'告知','有人出錢',payer)
  expect(testimonySource(s,pay,who)).toBeUndefined()
  s.w.t++
  inform(s,pay.id,who,'告知',pay.text,payer)
  expect(testimonySource(s,pay,who)).toMatchObject({at:s.w.t,how:'告知'})
  expect(new Set(results(pay,who)).size).toBe(2)
  expect(testimonySource(s,pay,kin)).toMatchObject({at,how:'親歷'})
  s.w.people[0]={...s.w.people[0],death:{at:s.w.t,cause:'病故',source:'紀錄'}}
  expect(results(pay,who).some(Boolean)).toBe(false)
})

test('立案及獨立原件各只提高一次取得率，重送、轉述、無效職權與受理不算新佐證',()=>{
  const {results,c,pay,pact}=sample()
  const first=results(pay),doc=original(pact)
  const bad={...doc,evidence:{...doc.evidence!,validOffice:false}}
  expect(results(pay,undefined,[bad,{...doc,kind:'轉述'},{...doc,kind:'證言'}])).toEqual(first)
  const better=results(pay,undefined,[doc])
  subset(first,better)
  expect(results(pay,undefined,[doc,{...doc,id:'移入'}])).toEqual(better)
  c.filed=at
  subset(better,results(pay,undefined,[doc]))
})

test('同一證人的立場、失約及具名配合只改取得機會，不替代本人知情',()=>{
  const {s,d,pay,letter,results}=sample()
  const baseline=results(pay,payer)
  const group=s.blocs.groups[payer]={partner:payer,first:d.id,serial:0,until:at+48,members:{0:d.id},
    pacts:{[d.id]:{id:d.id,officers:[0],last:at,stage:'已約定'}}}
  const support=results(pay,payer)
  subset(support,baseline)
  delete group.pacts[d.id]
  d.stage='失約'
  d.finished=at
  const broken=results(pay,payer)
  subset(baseline,broken)
  letter.actors.push(payer)
  subset(broken,results(pay,payer))
  expect(results(pay,who).some(Boolean)).toBe(false)
})

// 只走 1998 年的案件程序。約定、一份職權原件及兩筆代付都已發生，機關另依來件逐一核實。
function inquiry(seed:number,vague=false){
  const s=structuredClone(base)
  s.w.t=at
  s.w.seed=seed
  const p=s.w.people.find(p=>p.seat!==null&&s.w.seats[p.seat].place===0&&p.grade>=2&&
    !s.w.seats[p.seat].party&&p.retire>at+48)!
  const seat=s.w.seats[p.seat!],subject=p.id,actor=officer(subject),benefit=relative(subject,'父親')
  const deal='同約代付',links=['約定','第一筆','第二筆','職權']
  s.deals.rows.push({id:deal,actor:subject,partner:payer,benefit,at,until:at+24,stage:'已約定',links,revision:1,talks:0,
    target:{kind:'資源分配',place:0,label:'設備',field:seat.field},started:'對方接洽',form:'代付',cents:5000,
    demand:'先付款',next:at+1,agreed:'約定',paid:'第一筆',intervention:'職權'})
  const parties=[payer,actor,benefit],hospital=unit('醫院')
  record(s,{id:'約定',kind:'達成約定',actors:parties,at,deal,subject,text:'同意為企業辦理設備分配。'},parties)
  for(const [id,cents] of [['第一筆',2000],['第二筆',3000]] as const){
    const actors=[payer,hospital,benefit]
    record(s,{id,kind:'第三方代付',at,deal,subject,actors,links:['約定'],text:id+'醫療代付款。',
      payment:{from:payer,to:hospital,benefit,cents}},actors)
    inform(s,id,actor,'傳聞',s.book.facts[id].text)
  }
  record(s,{id:'職權',kind:'職權干預',at,deal,subject,actors:[actor],office:tenure(s.w,p),
    links:['約定'],text:'親自辦理設備分配。'},[actor])
  function send(id:string,refs:string[],attached:string[]=[]){
    record(s,{id,kind:'正式反映',text:'疑有往來，請核實。',at:s.w.t,subject,deal,actors:[unit('受理')],issue:'利益交換',
      links:refs,attachments:attached})
    return lodge(s,{at:s.w.t,subject,deal,fact:id,cause:'舉報',issue:'利益交換',place:0,mandatory:true})
  }
  const c=send('初函',vague?[]:links)
  const rows=()=>Object.values(s.book.files[c.id].pieces)
  const step=(n=1)=>{for(let i=0;i<n;i++){s.w.t++;casesTick(s)}}
  return {s,c,rows,step,send,links,actor}
}

test.each(['只載案號','另附傳聞'])('空泛反映先核管轄再暫存，完整附件送達後按原卷重查 · %s',condition=>{
  const {s,c,rows,step,send,links}=inquiry(9,true)
  if(condition==='另附傳聞'){
    const {subject,deal}=c.origins[0]
    record(s,{id:'街坊傳話',kind:'傳聞',subject,deal,at,actors:[unit('街坊')],text:'聽說有人代付。',links:['第一筆']})
    expect(send('來函轉述',['街坊傳話'])).toBe(c)
  }
  step()
  expect(c.stage).toBe('初核')
  expect(c.routes.length).toBeGreaterThan(0)
  step(3)
  expect(rows().map(p=>p.evidence?.channel)).not.toContain('查帳')
  expect(c.stage).toBe('暫存')
  expect(s.cases.active).not.toContain(c.id)
  expect(c.filed).toBeUndefined()
  expect(rows().every(p=>p.evidence?.channel==='受理')).toBe(true)
  expect(findings(s,c)[0]).toMatchObject({liability:'未證實',facts:[],proceeds:0})
  expect(()=>send('附件不符',['約定'],['第一筆'])).toThrow()
  expect(s.book.facts['附件不符']).toBeUndefined()
  expect(send('補交',links,links)).toBe(c)
  expect(s.cases.stats.reopened).toBe(1)
  expect(s.cases.active).toContain(c.id)
  expect(c.stage).toBe('受理')
  step(2)
  expect(c.stage).toBe('立案')
  expect(findings(s,c)[0]).toMatchObject({liability:'利益交換',proceeds:5000})
})

test.each([[4,false,true],[16,true,false]] as const)('收付和職權可分別取得，無權查帳不動卷，親辦與自治同結果 · %i',(seed,payment,office)=>{
  const {s,c,rows,step}=inquiry(seed)
  step()
  expect(c.stage).toBe('初核')
  const auto=structuredClone(s),file=auto.cases.files[c.id]
  const investigator=s.w.people.find(p=>p.seat!==null&&p.retire>at+12&&!c.subjects.includes(p.id))!.id
  s.w.player=investigator
  const before=structuredClone(rows())
  expect(()=>seek(s,c,'查帳',investigator)).toThrow()
  expect(rows()).toEqual(before)
  delegate(s,c.id,investigator,'調查',s.w.t+1)
  for(const channel of ['查帳','職權'] as const){
    expect(seek(s,c,channel,investigator)).toBe(seek(auto,file,channel))
    expect(seek(s,c,channel,investigator)).toBe(0)
  }
  const docs=rows().filter(p=>p.kind==='原件')
  expect(docs.some(p=>p.evidence?.channel==='查帳')).toBe(payment)
  expect(docs.some(p=>p.evidence?.channel==='職權')).toBe(office)
  expect(rows()).toEqual(Object.values(auto.book.files[file.id].pieces))
  expect(findings(s,c)).toEqual(findings(auto,file))
  s.w.t++
  expect(()=>seek(s,c,'職權',investigator)).toThrow()
})

test('同約查實一筆只計該筆，傳聞不補本人證言。重送線索不重抽，另交正本再補查',()=>{
  const {s,c,rows,step,actor,send,links}=inquiry(9)
  step(2)
  expect(c.stage).toBe('立案')
  const proof=()=>findings(s,c)[0]
  const first=rows().find(p=>p.fact==='第一筆'&&p.kind==='原件')
  expect(first).toBeDefined()
  expect(proof()).toMatchObject({liability:'利益交換',proceeds:2000,receipts:[{fact:'第一筆'}]})
  expect(send('同文重送',links)).toBe(c)
  step()
  expect(c.stage).toBe('調查')
  expect(seek(s,c,'查帳')).toBe(0)
  expect(proof().proceeds).toBe(2000)
  expect(rows().some(p=>p.evidence?.witness===actor&&p.evidence.channel==='談話')).toBe(false)
  expect(proof().knownAt).toBeUndefined()
  expect(send('另附正本',['第二筆'],['第二筆'])).toBe(c)
  step()
  expect(proof().proceeds).toBe(5000)
  expect(rows().filter(p=>p.fact==='第一筆'&&p.kind==='原件')).toEqual([first])
  expect(rows().find(p=>p.fact==='第二筆'&&p.kind==='原件')?.at).toBe(s.w.t)
  expect(proof().knownAt).toBeUndefined()
})
