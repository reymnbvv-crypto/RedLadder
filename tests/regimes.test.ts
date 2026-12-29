import {expect,test} from 'vitest'
import data from '../data/scenarios/regimes.json' with {type:'json'}
import {parentOf,province,regionKey,regions,type Person} from '../packages/career/officials.ts'
import {filingDecision,recusalDecision,jurisdiction,measureDecision,officeAt,regime,supervisionPlan,
  type CaseContext,type MeasureRequest,type OfficeEntry} from '../packages/career/regimes.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {civilDay,firstDay,periodOf} from '../packages/career/time.ts'

const base=newSociety(1979)
const ah=0,fj=regions.find(d=>d.level==='county'&&province[d.id]!==province[ah])!.id
const prefecture=parentOf(ah),provinceId=province[ah]
const post=(place:number,title:string)=>base.w.seats.find(a=>a.place===place&&a.title===title)!
const office=post(ah,'縣府辦主任'),leader=post(ah,'縣長'),author=post(ah,'縣委書記')
const civil=(date:string)=>periodOf(civilDay(date))
const regimeAt=(date:string)=>regime(civil(date),civilDay(date))
function fixture(date:string,seat=office){
  const t=civil(date)
  const p:Person={...base.w.people[0],id:0,party:true,partyFrom:0,retire:2000,seat:seat.id,
    terms:[{seat:seat.id,from:0,reason:'起任'}],tours:[]}
  const s:Society={...base,w:{...base.w,t,people:[p]}}
  const resolve=(ctx?:CaseContext)=>jurisdiction(s,p.id,t,civilDay(date),ctx)
  return {s,p,resolve}
}
const start:MeasureRequest={phase:'初核',role:'承辦',authorized:true,approved:true}
const filed:MeasureRequest={...start,phase:'立案',team:2,written:true}
const custody:MeasureRequest={...filed,serious:true,evidence:true,unresolved:true,risk:'串供滅證',
  collective:true,superior:true}

test('半月內依法定程序日換版，公布、施行與交接分開',()=>{
  expect(regime(0).iso).toBe('1979-01-01')
  expect(regime(300).iso).toBe('1991-07-01')
  expect(regime(300).party).toBe('案件審理條例')
  expect(regime(300,civilDay('1991-07-13')).party).toBe('違紀案件審理程序')
  expect(()=>regime(300,civilDay('1991-07-16'))).toThrow()
  expect(()=>regime(300,firstDay(300)+.25)).toThrow()
  expect(regimeAt('1990-12-08').administration).toBe('主管機關')
  expect(regimeAt('1990-12-09').administration).toBe('行政監察')
  expect(regimeAt('1994-03-25').sources).not.toContain('party94')
  expect(regimeAt('1994-05-01').sources).toContain('party94')
  expect(regimeAt('2010-06-25').sources).toContain('a97')
  expect(regimeAt('2010-10-01').sources).toContain('a10')
  expect(regimeAt('2016-12-26').transition).toBe('未推開')
  expect(regimeAt('2017-11-05').transition).toBe('交接待核')
  expect(regimeAt('2018-03-16').transition).toBe('交接待核')
  expect(regimeAt('2018-03-20').administration).toBe('監察委員會')
  expect(regimeAt('2023-12-19').sources).not.toContain('rule24')
  expect(regimeAt('2024-01-01').sources).toContain('rule24')
  expect(regimeAt('2025-01-20').sources).not.toContain('civil07')
  for(const rule of Object.values(data.chapters)){
    if('before' in rule)expect(civilDay(rule.before)).toBeGreaterThan(civilDay(rule.from))
    if('published' in rule)expect(civilDay(rule.published)).toBeLessThanOrEqual(civilDay(rule.from))
  }
})

test('1979 地方紀檢恢復待核。黨組織收件、主管機關及司法移交各走自己的路',()=>{
  const {resolve,p}=fixture('1979-01-01')
  const j=resolve()
  expect(j.primary.kind).toBe('主管')
  expect(j.channels.find(a=>a.kind==='黨紀')).toMatchObject({power:'受理轉送',office:{state:'待核'}})
  expect(resolve({criminal:true}).primary).toMatchObject({kind:'司法',power:'受理轉送'})
  expect(officeAt(j.regime,'行政監察',ah).state).toBe('未適用')
  expect(officeAt(j.regime,'國家監察',ah).state).toBe('未適用')
  p.party=false
  expect(resolve().channels.some(a=>a.kind==='黨紀')).toBe(false)
  expect(fixture('1980-01-01').resolve({criminal:true}).primary).toMatchObject({kind:'司法',power:'偵查'})
  const late=fixture('1991-07-01')
  late.p.partyFrom=100
  expect(late.resolve({conductAt:99}).party).toBe(false)
  expect(late.resolve({conductAt:100}).party).toBe(true)
  expect(()=>late.resolve({conductDay:civilDay('1991-07-02')})).toThrow()
})

test('1991 縣級部門、縣長、黨務和地區行署分流。行政監察與檢察偵查不合併',()=>{
  const ordinary=fixture('1991-07-01')
  ordinary.p.party=false
  const j=ordinary.resolve({major:true})
  expect(j.primary).toMatchObject({kind:'行政監察',level:'縣',power:'調查'})
  expect(j.reportTo).toContain('本級政府')
  expect(j.channels.some(a=>a.kind==='黨紀')).toBe(false)
  expect(ordinary.resolve({criminal:true}).primary.power).toBe('偵查')
  const county=fixture('1991-07-01',leader)
  expect(county.resolve().primary).toMatchObject({place:prefecture,power:'受理轉送'})
  expect(county.resolve().primary.name).not.toContain('地區監察局')
  const request={kind:'行政監察',by:provinceId,to:provinceId,fromDay:firstDay(300),source:'省級提辦決定'} as const
  expect(county.resolve({designation:request}).primary).toMatchObject({level:'省',power:'調查'})
  expect(fixture('2001-07-01',leader).resolve().primary).toMatchObject({place:prefecture,power:'調查'})
  const party=fixture('1991-07-01',author).resolve()
  expect(party.primary.kind).toBe('黨紀')
  expect(party.channels.some(c=>c.kind==='行政監察')).toBe(false)
})

test('對同級委員、常委及主管部門管理案件，核對初核分工、立案報批和管轄',()=>{
  const before=fixture('2017-10-23',author).resolve().channels.find(a=>a.kind==='黨紀')!
  const after=fixture('2017-10-24',author).resolve().channels.find(a=>a.kind==='黨紀')!
  expect(before.approval.join()).toContain('同級可初核')
  expect(after.approval.join()).toContain('上級紀委初核')
  const member=fixture('2022-07-01').resolve({committee:'黨委委員'})
  expect(member.reportTo).toContain('上級紀檢監察機關')
  const channel=(date:string)=>fixture(date).resolve({department:provinceId}).channels.find(a=>a.kind==='黨紀')!
  expect(channel('1995-01-01').place).toBe(ah)
  expect(channel('2019-01-01').place).toBe(provinceId)
})

test('用有來源的本局交接紀錄決定試點承接，機關未設、空缺、無權與交接不明分開',()=>{
  const transfer:OfficeEntry={kind:'國家監察',state:'已核設立',region:regionKey(ah),source:'虛構交接紀錄',
    fromDay:civilDay('2018-01-05'),handoverDay:civilDay('2018-01-10')}
  const offices=[transfer]
  const samePeriod=(date:string)=>fixture(date).resolve({offices,criminal:true})
  expect(samePeriod('2018-01-04').primary.power).toBe('受理轉送')
  expect(samePeriod('2018-01-09').primary).toMatchObject({kind:'司法',power:'偵查'})
  expect(samePeriod('2018-01-10').primary.kind).toBe('國家監察')
  expect(samePeriod('2018-01-10').channels.find(a=>a.kind==='司法')?.power).toBe('審查起訴')
  expect(measureDecision(samePeriod('2018-01-10'),'國家監察','留置',custody).allowed).toBe(false)
  const {resolve}=fixture('2022-07-01')
  for(const state of ['已核空缺','未載入','無權閱覽','待核'] as const){
    const channel=resolve({offices:[{...transfer,state}]}).primary
    expect(channel.power).toBe('受理轉送')
    expect(channel.office.state).toBe(state)
    if(state==='無權閱覽')expect(channel.office.source).toBeUndefined()
  }
  expect(resolve({offices:[transfer,transfer]}).primary.power).toBe('受理轉送')
})

test('跨省調任不自動轉案。請示、上級指定、撤回及省准分開',()=>{
  const {p,s,resolve}=fixture('2023-03-05')
  p.terms[0].to=850
  p.seat=post(fj,'縣府辦主任').id
  p.terms.push({from:850,seat:p.seat,reason:'跨省調任'})
  const ctx={conductAt:800,major:true}
  const j=resolve(ctx)
  expect(j).toMatchObject({status:'調任',origin:ah,place:fj,cross:true})
  expect(j.primary).toMatchObject({place:fj,power:'調查'})
  expect(resolve({...ctx,dispute:true}).primary.power).toBe('受理轉送')
  const decision={kind:'國家監察',by:-1,to:ah,source:'指定原任地承辦',fromDay:firstDay(s.w.t)} as const
  expect(resolve({...ctx,dispute:true,designation:decision}).primary.place).toBe(ah)
  expect(resolve({...ctx,dispute:true,designation:{...decision,untilDay:civilDay('2023-03-05')}}).primary.power).toBe('受理轉送')
  const assigned=fixture('2023-03-05',leader)
  const order={...decision,by:prefecture}
  expect(assigned.resolve({designation:order}).primary.power).toBe('受理轉送')
  expect(assigned.resolve({designation:{...order,provincialApproval:true}}).primary.power).toBe('調查')
})

test('退休前後、離職前後及死亡其他程序分立，取原任職務而非現住地',()=>{
  const {p,resolve}=fixture('2024-12-01')
  p.terms[0].to=900
  p.seat=null
  p.departure={at:900,reason:'提前退休'}
  expect(resolve().status).toBe('退休')
  expect(resolve().active).toBe(false)
  expect(resolve().primary).toMatchObject({place:ah,power:'調查'})
  expect(resolve({conductAt:901}).primary.power).toBe('受理轉送')
  expect(resolve({conductAt:901,afterServiceLink:true}).primary.power).toBe('調查')
  p.departure={at:900,reason:'辭職'}
  expect(resolve({conductAt:901,afterServiceLink:true}).primary.power).toBe('受理轉送')
  expect(resolve({conductAt:899}).primary.power).toBe('調查')
  p.death={at:901,cause:'病故',source:'死亡登記'}
  const j=resolve({conductAt:899,criminal:true})
  expect(j.status).toBe('死亡')
  expect(j.channels.find(a=>a.kind==='黨紀')?.approval.join()).toContain('書面結論')
  expect(measureDecision(j,'國家監察','留置',custody).allowed).toBe(false)
  expect(measureDecision(j,'國家監察','核閱',{...filed,crime:true}).allowed).toBe(false)
  expect(measureDecision(j,'國家監察','核閱',{...filed,crime:true,superior:true}).allowed).toBe(true)
})

test('1990、1994、1997 與 2004 的調取、封存、存款及派出監察措施分開',()=>{
  const old=fixture('1991-07-01').resolve(),financial={...filed,related:true,necessary:true,chief:true,corruption:true}
  expect(measureDecision(old,'行政監察','通知暫停支付',financial).allowed).toBe(true)
  expect(measureDecision(old,'行政監察','查詢存款',{...financial,chief:false}).allowed).toBe(false)
  expect(measureDecision(old,'黨紀','查詢存款',financial).allowed).toBe(false)
  const party=fixture('1994-05-01').resolve()
  expect(measureDecision(party,'黨紀','封存',{...start,chief:true}).allowed).toBe(false)
  expect(measureDecision(party,'黨紀','調取',start).allowed).toBe(true)
  expect(measureDecision(party,'黨紀','查詢存款',financial).allowed).toBe(true)
  const revised=fixture('1997-05-09').resolve()
  expect(measureDecision(revised,'行政監察','通知暫停支付',financial).allowed).toBe(false)
  expect(measureDecision(revised,'行政監察','凍結',financial).allowed).toBe(false)
  expect(measureDecision(revised,'行政監察','聲請法院保全',financial).allowed).toBe(true)
  expect(measureDecision(revised,'行政監察','查詢存款',{...financial,corruption:false}).allowed).toBe(false)
  const staffed=fixture('2004-10-01').resolve()
  const q:MeasureRequest={...financial,role:'派駐',task:{subject:0,region:regionKey(ah),kind:'行政監察',
    fromDay:staffed.regime.day,untilDay:staffed.regime.day+1,measures:['查詢存款']}}
  expect(measureDecision(staffed,'行政監察','查詢存款',q).allowed).toBe(false)
  expect(measureDecision(staffed,'行政監察','查詢存款',{...q,issuer:true}).allowed).toBe(true)
})

test('授權限職務、個案和時點。審理與巡視人員不能據此取證或留置',()=>{
  const j=fixture('2022-07-01').resolve()
  for(const role of ['審理','巡視','巡察','借調','派駐'] as const){
    expect(measureDecision(j,'國家監察','留置',{...custody,role}).allowed).toBe(false)
  }
  const task:NonNullable<MeasureRequest['task']>={subject:0,region:regionKey(ah),kind:'國家監察',
    fromDay:j.regime.day,untilDay:j.regime.day+1,measures:['調取']}
  const borrowed:MeasureRequest={...filed,role:'借調',task}
  expect(measureDecision(j,'國家監察','調取',borrowed).allowed).toBe(true)
  expect(measureDecision(j,'國家監察','扣押',borrowed).allowed).toBe(false)
  expect(measureDecision(j,'國家監察','調取',{...borrowed,conflict:true}).allowed).toBe(false)
  expect(measureDecision(j,'國家監察','調取',{...borrowed,task:{...task,subject:1}}).allowed).toBe(false)
  const next=fixture('2022-07-02').resolve()
  expect(measureDecision(next,'國家監察','調取',borrowed).allowed).toBe(false)
  expect(measureDecision(j,'黨紀','留置',custody).allowed).toBe(false)
  expect(measureDecision(j,'司法','留置',custody).allowed).toBe(false)
})

test('留置要件缺一即退。縣市報上級批准，省報國家監委備案。搜查另查犯罪、搜查證、見證與錄影',()=>{
  const j=fixture('2023-01-01').resolve()
  expect(measureDecision(j,'國家監察','留置',custody).allowed).toBe(true)
  for(const overrides of [{phase:'初核' as const},{collective:false},{superior:false},{team:1},{written:false},
    {serious:false},{evidence:false},{unresolved:false},{risk:undefined},{authorized:false},{approved:false}]){
    expect(measureDecision(j,'國家監察','留置',{...custody,...overrides}).allowed).toBe(false)
  }
  const provincial=fixture('2023-01-01').resolve({management:provinceId})
  expect(measureDecision(provincial,'國家監察','留置',custody).allowed).toBe(false)
  expect(measureDecision(provincial,'國家監察','留置',{...custody,nationalFiled:true,superior:false}).allowed).toBe(true)
  const search={...filed,warrant:true,witness:true,crime:true,monitoring:true}
  expect(measureDecision(j,'國家監察','搜查',search).allowed).toBe(true)
  for(const overrides of [{warrant:false},{witness:false},{crime:false},{monitoring:false}]){
    expect(measureDecision(j,'國家監察','搜查',{...search,...overrides}).allowed).toBe(false)
  }
})

test('2025 新措施按六月施行日切換。立案前管護另核法定對象及重大安全風險',()=>{
  const old=fixture('2025-05-31').resolve(),j=fixture('2025-06-01').resolve()
  const q:MeasureRequest={...filed,chief:true,danger:true,serious:true,guard:'自動投案',waitGround:'不具留置情形'}
  for(const next of ['強制到案','責令候查','管護'] as const){
    expect(measureDecision(old,'國家監察',next,q).allowed).toBe(false)
    expect(measureDecision(j,'國家監察',next,q).allowed).toBe(true)
    expect(measureDecision(j,'國家監察',next,{...q,chief:false}).allowed).toBe(false)
  }
  const early:MeasureRequest={...q,phase:'初核'}
  expect(measureDecision(j,'國家監察','管護',early).allowed).toBe(true)
  for(const overrides of [{detained:true},{danger:false},{guard:undefined},{guard:'訊問主動交代重大職務犯罪' as const,crime:true}]){
    expect(measureDecision(j,'國家監察','管護',{...early,...overrides}).allowed).toBe(false)
  }
  expect(measureDecision(j,'國家監察','強制到案',early).allowed).toBe(false)
  expect(measureDecision(j,'國家監察','責令候查',{...q,waitGround:undefined}).allowed).toBe(false)
  expect(measureDecision(j,'國家監察','調查實驗',early).allowed).toBe(true)
})

test('市縣巡察、中央及省級巡視、派出機構各按版本及層級。整改與回報有不同起算點',()=>{
  expect(supervisionPlan(regime(300),provinceId,'巡視').available).toBe(false)
  expect(supervisionPlan(regime(300),ah,'派駐','行政監察').available).toBe(true)
  expect(supervisionPlan(regimeAt('2009-07-02'),provinceId,'巡視').periods.map(p=>[p.count,p.unit]))
    .toEqual([[60,'工作日'],[12,'月']])
  expect(regimeAt('2016-10-27').patrol).toBe('由省推動設置')
  expect(supervisionPlan(regimeAt('2017-07-09'),ah,'巡察').available).toBe(false)
  expect(supervisionPlan(regimeAt('2017-07-10'),ah,'巡察').available).toBe(true)
  expect(supervisionPlan(regimeAt('2017-07-10'),ah,'巡視').available).toBe(false)
  expect(supervisionPlan(regimeAt('2017-07-10'),provinceId,'巡察').available).toBe(false)
  expect(supervisionPlan(regimeAt('2024-02-07'),provinceId,'巡視').periods.map(p=>p.count)).toEqual([2,3])
  const latest=supervisionPlan(regimeAt('2024-02-08'),provinceId,'巡視')
  expect(latest.periods.map(p=>p.count)).toEqual([6,6])
  expect(new Set(latest.periods.map(p=>p.trigger)).size).toBe(2)
})

test('立案權限、可查性、具體事實、責任與批准逐一檢核。難度不改必辦條件',()=>{
  const {s,resolve}=fixture('1991-07-01'),j=resolve()
  const q={checkable:true,facts:true,liability:true,approved:true}
  expect(filingDecision(j,'行政監察',q).next).toBe('立案')
  expect(filingDecision(j,'行政監察',{...q,facts:false}).next).toBe('補核')
  expect(filingDecision(j,'行政監察',{...q,liability:false}).next).toBe('不立案')
  expect(filingDecision(j,'行政監察',{...q,approved:false}).next).toBe('報批')
  expect(filingDecision(j,'行政監察',{...q,conflict:true}).next).toBe('受理轉送')
  expect(filingDecision(j,'司法',q).allowed).toBe(false)
  expect(filingDecision(j,'司法',{...q,criminal:true}).allowed).toBe(true)
  s.w.difficulty='寫實'
  expect(filingDecision(resolve(),'行政監察',q)).toEqual(filingDecision(j,'行政監察',q))
  const successor=fixture('2024-01-01').resolve()
  expect(filingDecision(successor,'司法',{...q,criminal:true}).next).toBe('受理轉送')
  expect(filingDecision(successor,'國家監察',q).approval.join()).toContain('同級黨委主要負責人')
  expect(filingDecision(successor,'國家監察',{...q,role:'巡視'}).allowed).toBe(false)
  expect(filingDecision(successor,'國家監察',{...q,role:'借調'}).allowed).toBe(false)
  expect(filingDecision(successor,'國家監察',{...q,role:'派駐',authorized:true}).basis).toContain('station22')
})

test('審理、調查、複查分工與迴避分開。申請待決及已確認有利益衝突的效力有別',()=>{
  const reviewer=fixture('1991-07-13').resolve()
  expect(recusalDecision(reviewer,'黨紀',{role:'審理',requested:true})).toMatchObject({conflict:false,pendingContinues:true})
  const investigator=fixture('1994-05-01').resolve()
  expect(recusalDecision(investigator,'黨紀',{role:'調查',requested:true}).pendingContinues).toBe(true)
  expect(recusalDecision(investigator,'黨紀',{role:'調查',keyWitness:true}).conflict).toBe(true)
  const now=fixture('2025-06-01').resolve()
  for(const row of [{subjectKin:true},{reporterKin:true},{witness:true},{interest:true},{other:true}]){
    expect(recusalDecision(now,'國家監察',{role:'調查',...row}).conflict).toBe(true)
  }
  expect(recusalDecision(now,'國家監察',{role:'審理',investigated:true}).conflict).toBe(true)
  expect(recusalDecision(now,'國家監察',{role:'複查',reviewed:true}).conflict).toBe(true)
  expect(recusalDecision(now,'國家監察',{role:'調查',head:true,requested:true}).decidedBy).toContain('上級')
})

test('舊制檢察機關偵查可核閱已有材料，收件、迴避、審查起訴及強制處置不能借用偵查權',()=>{
  const file=fixture('2009-03-01').resolve({criminal:true})
  const request={phase:'初核',role:'承辦',authorized:true} as const
  expect(file.primary.power).toBe('偵查')
  expect(measureDecision(file,'司法','核閱',request).allowed).toBe(true)
  expect(measureDecision(file,'司法','核閱',{...request,phase:'立案'}).allowed).toBe(true)
  for(const change of [{conflict:true},{authorized:false},{role:'派駐'},{role:'巡視'},{phase:'線索'}] as const)
    expect(measureDecision(file,'司法','核閱',{...request,...change}).allowed).toBe(false)
  for(const measure of ['訊問','凍結','查詢存款','談話','調取','留置'] as const)
    expect(measureDecision(file,'司法',measure,{...request,phase:'立案',approved:true}).allowed).toBe(false)
  for(const day of ['1979-01-01','2018-01-01','2018-03-20','2024-06-01'])
    expect(measureDecision(fixture(day).resolve({criminal:true}),'司法','核閱',request).allowed).toBe(false)
})
