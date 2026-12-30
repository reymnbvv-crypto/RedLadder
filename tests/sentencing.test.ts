import {expect,test} from 'vitest'
import {criminalProcedure,deathReview,ordinarySuspension,recommendSentence,sentence,
  type CriminalAct,type DeathInput,type SentenceInput} from '../packages/career/sentencing.ts'
import {civilDay as day} from '../packages/career/time.ts'

function act(date:string,yuan:number,more:Partial<CriminalAct>={}):CriminalAct{
  return {id:'收款原件',day:day(date),offense:'受賄',cents:Math.round(yuan*100),official:true,usedOffice:true,
    intent:true,received:true,forBenefit:true,...more}
}
function input(date:string,yuan:number,more:Partial<CriminalAct>={},caseData:Partial<SentenceInput>={}):SentenceInput{
  return {acts:[act(date,yuan,more)],day:day(date),birthDay:day('1954-07-01'),proven:true,...caseData}
}
const consequence={exceptional:true,particularlyBadImpact:true,extraordinaryLoss:true}
const modern=(yuan:number,more:Partial<CriminalAct>={},q:Partial<SentenceInput>={})=>input('2024-01-01',yuan,more,q)

test('每筆行為查要件，親屬收取、未收付承諾、已及時退還和事後補退分開',()=>{
  expect(sentence(modern(40_000,{}, {proven:false})).status).toBe('證據不足')
  for(const row of [{intent:false},{official:false},{usedOffice:false},{received:false},{forBenefit:false},
    {returnedPromptly:true},{offense:'貪污' as const,publicProperty:false}]){
    expect(sentence(modern(40_000,row)).status).toBe('不構成')
  }
  expect(sentence(modern(40_000,{offense:'貪污',publicProperty:true,forBenefit:false})).status).toBe('可追訴')
  expect(sentence(modern(40_000,{solicited:true,forBenefit:false})).status).toBe('可追訴')
  expect(sentence(modern(40_000,{solicited:true,received:false})).status).toBe('待核')
  expect(sentence(modern(40_000,{}, {repaid:true})).status).toBe('可追訴')
  expect(sentence(modern(40_000,{official:false,priorArrangement:true})).status).toBe('可追訴')
  expect(sentence(modern(40_000,{mediated:true,improper:false})).status).toBe('不構成')
  expect(sentence(modern(40_000,{mediated:true,improper:true})).status).toBe('可追訴')
  expect(()=>sentence(modern(40_000,{cents:1.2}))).toThrow()
})

test('1979 暫核舊幣制，1980 受賄與貪污分檔，1982 特別決定跨界不冒定',()=>{
  expect(sentence(input('1979-12-31',2000)).status).toBe('待核')
  expect(sentence(input('1980-01-01',5_000_000,consequence,{extreme:true})))
    .toMatchObject({maxMonths:60,capital:false,life:false})
  expect(sentence(input('1981-12-31',1_000,{majorLoss:true}))).toMatchObject({minMonths:60,maxMonths:180})
  expect(sentence(input('1981-12-31',1_000,{offense:'貪污',publicProperty:true,exceptional:true},{extreme:true})))
    .toMatchObject({life:true,capital:true})
  expect(sentence(input('1982-03-31',5_000_000,consequence,{extreme:true})).capital).toBe(false)
  expect(sentence(input('1982-04-01',5_000_000,consequence,{extreme:true})).capital).toBe(true)
  const cross=(transition82?:CriminalAct['transition82'])=>sentence(input('1982-03-31',5_000_000,
    {...consequence,transition82},{extreme:true,day:day('1982-05-02')}))
  expect(cross().status).toBe('待核')
  expect(cross({day:day('1982-04-30'),finding:'投案自首'}).maxMonths).toBe(60)
  expect(cross({day:day('1982-05-01'),finding:'投案自首'}).status).toBe('待核')
  expect(cross({day:day('1982-05-01'),finding:'查明持續隱瞞拒不投案或坦白檢舉'}).capital).toBe(true)
  expect(sentence(input('1986-01-01',5_000_000,consequence,{extreme:true})).capital).toBe(true)
})

test('瀆職依實際毀損與損害日計時效，受賄金額維持零，未查明主體及舊案保留待核',()=>{
  const abuse=(lossCents:number,date='2013-01-09',government=true)=>sentence(input(date,0,
    {offense:'濫用職權',received:false,government,lossCents,lossDay:day('2014-01-10')},
    {day:day('2015-02-01'),investigationDay:day('2014-01-11')}))
  expect(abuse(150_000_000,'2013-01-08').status).toBe('待核')
  expect(abuse(150_000_000,'2013-01-09',false).status).toBe('待核')
  expect(abuse(29_999_999).status).toBe('不構成')
  expect(abuse(30_000_000)).toMatchObject({status:'可追訴',cents:0,maxMonths:36,detention:true,expires:day('2019-01-10')})
  expect(abuse(149_999_999).maxMonths).toBe(36)
  expect(abuse(150_000_000)).toMatchObject({status:'可追訴',cents:0,minMonths:36,maxMonths:84,capital:false,
    fineMax:0,expires:day('2024-01-10')})
})

test('1991 貪賄一般金額以分檢查。受賄另有重大因果損失分支，索賄從重不自動判死',()=>{
  const check=(yuan:number,more:Partial<CriminalAct>={})=>sentence(input('1991-07-01',yuan,more,{extreme:true}))
  expect(check(1999.99).status).toBe('不構成')
  expect(check(1999.99,{serious:true})).toMatchObject({maxMonths:24,detention:true})
  expect(check(2000)).toMatchObject({minMonths:12,maxMonths:84})
  expect(check(9999.99,{serious:true})).toMatchObject({minMonths:84,maxMonths:120})
  expect(check(10000)).toMatchObject({minMonths:60,life:false,capital:false})
  expect(check(49999.99,{exceptional:true})).toMatchObject({life:true,capital:false})
  expect(check(50000,{solicited:true})).toMatchObject({life:true,capital:false})
  expect(check(50000,{exceptional:true})).toMatchObject({life:false,capital:true})
  expect(check(9999.99,{majorLoss:true})).toMatchObject({minMonths:120,life:false})
  expect(check(10000,{majorLoss:true})).toMatchObject({life:true,capital:true,confiscation:'應併'})
  expect(check(10000,{majorLoss:true,offense:'貪污',publicProperty:true}).capital).toBe(false)
  expect(sentence(input('1991-07-01',10000,{majorLoss:true})).capital).toBe(false)
  expect(sentence(input('1991-07-01',4999.99,{}, {surrender:true})).exempt).toBe(true)
  expect(sentence(input('1991-07-01',5000,{}, {surrender:true})).exempt).toBe(false)
})

test('1997 刑訴一月換版，刑法十月換版。舊行為未決從舊兼從輕，已確定者保留原判',()=>{
  const old=input('1997-09-30',3000)
  expect(criminalProcedure(old.day).law).toContain('1996')
  expect(sentence(old).status).toBe('可追訴')
  const changed={...old,day:day('1997-10-01')}
  expect(sentence(changed)).toMatchObject({status:'不構成',law:'1997 刑法'})
  expect(sentence({...changed,finalDay:old.day}).status).toBe('待核')
  expect(sentence(input('1997-10-01',10_000,{majorLoss:true},{extreme:true})).capital).toBe(false)
  expect(sentence(input('1997-10-01',50_000))).toMatchObject({minMonths:60,life:false})
  expect(sentence(input('1997-10-01',100_000))).toMatchObject({minMonths:120,life:true})
  expect(sentence(input('1997-10-01',99_999.99,{exceptional:true},{extreme:true})).capital).toBe(false)
  expect(sentence(input('1997-10-01',100_000,{exceptional:true},{extreme:true})).capital).toBe(true)
  const acts=[act('1997-09-30',6000),act('1997-10-01',6000,{id:'第二筆'})]
  expect(sentence(input('1999-01-01',0,{}, {acts}))).toMatchObject({status:'可追訴',law:'1997 刑法',cents:1_200_000})
})

test('修正案九與 2016 解釋分開，單筆與法定特定情節門檻各自跳檔',()=>{
  const pending=input('2015-11-01',10000)
  expect(sentence(pending).status).toBe('待核')
  expect(sentence({...pending,day:day('2016-04-18')}).status).toBe('不構成')
  expect(sentence(modern(9999.99,{aggravations:['多次索賄']})).status).toBe('不構成')
  expect(sentence(modern(10000,{solicited:true})).status).toBe('不構成')
  expect(sentence(modern(10000,{aggravations:['謀取職務提拔調整']})).status).toBe('可追訴')
  expect(sentence(modern(10000,{aggravations:['救災等特定款物']})).status).toBe('不構成')
  expect(sentence(modern(29999.99)).status).toBe('不構成')
  expect(sentence(modern(30000))).toMatchObject({maxMonths:36,fineMin:10_000_000,fineMax:50_000_000})
  expect(sentence(modern(100000,{aggravations:['故意犯罪前案']}))).toMatchObject({minMonths:36,maxMonths:120})
  expect(sentence(modern(199999.99)).maxMonths).toBe(36)
  expect(sentence(modern(200000))).toMatchObject({minMonths:36,maxMonths:120,fineMin:20_000_000})
  expect(sentence(modern(1500000,{...consequence,aggravations:['多次索賄']},{extreme:true})))
    .toMatchObject({minMonths:120,life:true,capital:false})
  expect(sentence(modern(3000000))).toMatchObject({minMonths:120,life:true,capital:false,fineMin:50_000_000})
})

test('利用影響力受賄單列。核對關係、斡旋與不正當利益，無無期或死刑',()=>{
  const row:Partial<CriminalAct>={...consequence,offense:'利用影響力受賄',official:false,influence:true,mediated:true,improper:true}
  expect(sentence(input('2009-02-27',3000000,row)).status).toBe('不構成')
  expect(sentence(modern(3000000,row,{extreme:true}))).toMatchObject({minMonths:84,maxMonths:180,capital:false,life:false})
  expect(sentence(modern(3000000,{...row,improper:false})).status).toBe('不構成')
  expect(sentence(modern(3000000,{...row,influence:false})).status).toBe('不構成')
})

test('2016 死刑條件缺一即排除，審判時懷孕及已滿七十五歲另排除',()=>{
  const full=modern(3_000_000,consequence,{extreme:true})
  expect(sentence(full).capital).toBe(true)
  for(const change of [{exceptional:false},{extraordinaryLoss:false},{particularlyBadImpact:false}]){
    expect(sentence({...full,acts:[{...full.acts[0],...change}]}).capital).toBe(false)
  }
  expect(sentence({...full,pregnant:true}).capital).toBe(false)
  expect(sentence({...full,birthDay:day('1949-01-01')}).capital).toBe(false)
  expect(sentence({...full,birthDay:day('1949-01-02')}).capital).toBe(true)
  expect(recommendSentence(full)).toMatchObject({kind:'死緩',lifeWithoutParole:false})
  expect(recommendSentence({...full,lifelongNecessary:true})).toMatchObject({kind:'死緩',lifeWithoutParole:true})
  expect(recommendSentence({...full,immediateNecessary:true})).toMatchObject({kind:'死刑',lifeWithoutParole:false})
})

test('未處理各筆金額去重，排除未證要件及過時效部分。刑度不取決於傳聞筆數',()=>{
  const payments=[act('2020-01-01',20000),act('2021-01-01',15000,{id:'另筆'})]
  const facts=modern(0,{}, {acts:payments})
  const result=recommendSentence(facts)
  expect(result.band.cents).toBe(3_500_000)
  expect(recommendSentence({...facts,acts:[payments[0],...payments]})).toEqual(result)
  expect(recommendSentence({...facts,acts:[...payments,act('2023-01-01',5_000_000,
    {id:'未核',intent:false,solicited:true,exceptional:true})]}).months).toBe(result.months)
  expect(()=>sentence({...facts,acts:[...payments,{...payments[1],cents:1}]})).toThrow()
  expect(sentence({...facts,acts:[act('2016-05-01',30000),act('2023-01-01',50000,{id:'另筆'})]}).cents).toBe(5_000_000)
  expect(sentence({...facts,continued:true,acts:[act('2016-05-01',30000),act('2023-01-01',50000,{id:'另筆'})]}).cents).toBe(8_000_000)
})

test('追訴依法律上限與各版例外，時效內另犯才重算，舊行為不能只憑立案逃避即失去時效',()=>{
  const old=input('1991-07-01',5000)
  const expired={...old,day:day('2001-07-01')}
  expect(sentence(expired)).toMatchObject({status:'過時效',expires:expired.day})
  expect(sentence({...expired,day:expired.day-1}).status).toBe('可追訴')
  expect(sentence({...expired,chargedDay:expired.day-1}).status).toBe('可追訴')
  const escape={investigationDay:old.day+3,escapeDay:old.day+4}
  expect(sentence({...expired,...escape}).status).toBe('過時效')
  expect(sentence({...expired,...escape,compulsionDay:old.day+3}).status).toBe('可追訴')
  expect(sentence({...expired,subsequentOffenseDays:[expired.day-1]}).status).toBe('可追訴')
  expect(sentence({...expired,subsequentOffenseDays:[expired.day]}).status).toBe('過時效')
  const recent=input('2017-01-01',30000,{}, {day:day('2022-01-01')})
  expect(sentence(recent).status).toBe('過時效')
  expect(sentence({...recent,unfiledComplaintDay:day('2021-01-01')}).status).toBe('可追訴')
  expect(sentence({...recent,investigationDay:day('2019-01-01'),escapeDay:day('2019-01-02')}).status).toBe('可追訴')
  const large=input('1997-12-01',4_000_000,{}, {day:day('2017-12-01')})
  expect(sentence(large).status).toBe('過時效')
  expect(sentence({...large,supremeProsecutorApproval:true}).status).toBe('可追訴')
})

test('具體建議在法定範圍，免刑保留定罪。拘役、無期與追訴分開',()=>{
  const relief={confessed:true,remorse:true,repaid:true,reducedHarm:true,beforeCharge:true}
  expect(recommendSentence(modern(30000,{},relief)).kind).toBe('免予刑事處罰')
  expect(recommendSentence(modern(30000,{},{...relief,beforeCharge:false})).kind).toBe('拘役')
  expect(recommendSentence(modern(3_000_000,{extraordinaryLoss:true})).kind).toBe('無期徒刑')
  expect(recommendSentence(modern(30000,{}, {proven:false})).kind).toBe('無罪')
  for(const value of [30_000,199_999,200_000,2_999_999,3_000_000]){
    const r=recommendSentence(modern(value))
    expect(r.kind).toBe('有期徒刑')
    expect(r.months).toBeGreaterThanOrEqual(r.band.minMonths)
    expect(r.months).toBeLessThanOrEqual(r.band.maxMonths)
    expect(r.fineCents).toBeGreaterThanOrEqual(r.band.fineMin)
    expect(r.fineCents).toBeLessThanOrEqual(r.band.fineMax)
  }
})

test('一般上訴、申訴、退補、移送後先行拘留的日期各自適用',()=>{
  expect(criminalProcedure(day('1979-12-31')).judgmentDays).toBe(0)
  expect(criminalProcedure(day('1991-12-31'))).toMatchObject({judgmentDays:10,rulingDays:5,complaintDays:7,
    supplementMonths:1,supplementLimit:-1,executionDays:7})
  expect(criminalProcedure(day('1997-01-01')).supplementLimit).toBe(2)
  expect(criminalProcedure(day('2018-10-25')).transferDetentionDays).toBe(0)
  expect(criminalProcedure(day('2018-10-26'))).toMatchObject({transferDetentionDays:10,transferExtraDays:4})
})

const immediate:DeathInput={kind:'死刑',day:day('2025-01-05'),crimeDay:day('2022-08-15'),
  finalDay:day('2024-12-28'),supremeApproved:true,orderReceivedDay:day('2024-12-30')}
const stay:DeathInput={kind:'死緩',day:day('2025-07-01'),crimeDay:day('2021-04-01'),
  finalDay:day('2023-06-30'),pronouncedDay:day('2023-07-01'),higherApproved:true}

test('最高法核准、收令、停止、重簽和實際執行分開，日期超過七日不得自動補執行',()=>{
  expect(deathReview({...immediate,supremeApproved:false}).next).toBe('待覆核')
  expect(deathReview({...immediate,rejected:true}).next).toBe('不核准')
  expect(deathReview({...immediate,orderReceivedDay:undefined}).next).toBe('待簽發')
  for(const reason of [{error:true},{pregnant:true},{majorMerit:true}]){
    expect(deathReview({...immediate,...reason})).toMatchObject({next:'停止執行',canExecute:false})
  }
  expect(deathReview({...immediate,stoppedDay:day('2024-12-31')}).next).toBe('待簽發')
  expect(deathReview(immediate)).toMatchObject({next:'可執行',dueDay:day('2025-01-06')})
  expect(deathReview({...immediate,day:day('2025-01-07')}).canExecute).toBe(false)
})

test('死緩按核准文書宣告或送達日起二年。舊行為減刑、重大立功、終身監禁和期滿後另案',()=>{
  expect(deathReview({...stay,pronouncedDay:undefined}).next).toBe('待核')
  expect(deathReview({...stay,day:stay.day-1})).toMatchObject({next:'死緩考驗',dueDay:stay.day})
  expect(deathReview(stay).next).toBe('減為無期徒刑')
  expect(deathReview({...stay,majorMerit:true})).toMatchObject({next:'減為有期徒刑',months:300})
  expect(deathReview({...stay,crimeDay:day('2011-04-30'),majorMerit:true}).months).toBe(216)
  expect(deathReview({...stay,lifeWithoutParole:true}).next).toBe('終身監禁')
  expect(deathReview({...stay,intentionalCrimeDay:stay.day,verified:true,egregious:true}).next).toBe('減為無期徒刑')
  const old:DeathInput={kind:'死緩',crimeDay:day('1991-06-01'),finalDay:day('1992-01-01'),day:day('1994-01-01'),higherApproved:true}
  expect(deathReview(old).next).toBe('待核')
  expect(deathReview({...old,educationDay:old.day-1}).next).toBe('待核')
  expect(deathReview({...old,educationDay:old.day+1}).next).toBe('待核')
  expect(deathReview({...old,educationDay:old.day,merit:true}).next).toBe('減為無期徒刑')
  expect(deathReview({...old,educationDay:old.day,resisted:true}).next).toBe('待核')
  expect(deathReview({...old,crimeDay:day('1987-11-01'),finalDay:day('1988-02-01'),educationDay:day('1990-03-01')}).next).toBe('待核')
  expect(deathReview({...old,remorse:true}).next).toBe('減為無期徒刑')
  expect(deathReview({...old,remorse:true,merit:true}).months).toBe(216)
})

test('死緩期間故意犯罪須核實及獨立核准，未執行時依法重算',()=>{
  const breach={...stay,intentionalCrimeDay:day('2024-03-01')}
  expect(deathReview(breach).next).toBe('待核')
  expect(deathReview({...breach,verified:true}).next).toBe('重算死緩')
  expect(deathReview({...breach,verified:true,egregious:true}).next).toBe('待覆核')
  expect(deathReview({...breach,verified:true,egregious:true,rejected:true}).next).toBe('重算死緩')
  expect(deathReview({...breach,verified:true,recommencedDay:day('2024-05-01')}))
    .toMatchObject({next:'死緩考驗',dueDay:day('2026-05-01'),canExecute:false})
})

test('普通緩刑保留原主刑、附加刑及考驗期間，另核累犯、社區影響與職務犯罪特別限制',()=>{
  const suspension={lessSerious:true,noRepeatRisk:true,noCommunityHarm:true,completeRepayment:true}
  const q=modern(30_000,{}, {suspension,confessed:true,repaid:true,remorse:true})
  const r=recommendSentence(q),review=ordinarySuspension(q)
  expect(r.kind).toBe('拘役')
  expect(r.fineCents).toBeGreaterThan(0)
  expect(r.probationMonths).toBe(review.months)
  expect(review.minMonths).toBe(r.months)
  expect(review.maxMonths).toBe(12)
  expect(ordinarySuspension({...q,pregnant:true})).toMatchObject({available:true,mandatory:true})
  expect(ordinarySuspension({...q,birthDay:day('1949-01-01')}).mandatory).toBe(true)
  for(const change of [{recidivist:true},{gangLeader:true},{noCommunityHarm:false},{noRepeatRisk:false},
    {lessSerious:false},{completeRepayment:false},{multiple:true},{vile:true,strongReaction:true,committeeApproved:true}]){
    expect(ordinarySuspension({...q,suspension:{...suspension,...change}}).available).toBe(false)
  }
  const solicited={...q,acts:[{...q.acts[0],solicited:true}]}
  expect(ordinarySuspension(solicited).available).toBe(false)
  expect(ordinarySuspension({...solicited,suspension:{...suspension,committeeApproved:true}}).available).toBe(true)
  const boundary={...q,acts:[{...q.acts[0],cents:20_000_000}]}
  expect(recommendSentence(boundary).months).toBe(36)
  expect(ordinarySuspension(boundary).available).toBe(true)
  expect(ordinarySuspension({...q,acts:[{...q.acts[0],cents:300_000_000}]}).available).toBe(false)
  const old=input('1991-01-01',5000,{}, {suspension:{lessSerious:true,noRepeatRisk:true},remorse:true})
  expect(ordinarySuspension(old).available).toBe(true)
  const special=input('1996-06-26',5000,{}, {suspension,confessed:true,repaid:true,remorse:true})
  expect(ordinarySuspension(special).available).toBe(true)
  expect(ordinarySuspension({...special,suspension:{...suspension,priorEconomicPenalty:true}}).available).toBe(false)
})

test('舊死緩不得由抗拒一欄推定期內事實。核准、另案與重新起算的時間逐一驗證',()=>{
  const old:DeathInput={kind:'死緩',crimeDay:day('1991-06-01'),finalDay:day('1992-01-01'),day:day('1994-01-01'),
    higherApproved:true,supremeApproved:true,verified:true,egregious:true,resisted:true,remorse:true,
    orderReceivedDay:day('1993-12-30')}
  expect(deathReview(old).next).toBe('待核')
  expect(deathReview({...old,resistanceDay:day('1993-12-01')}).canExecute).toBe(true)
  expect(deathReview({...old,resistanceDay:day('1993-12-31')}).canExecute).toBe(false)
  expect(deathReview({...old,resistanceDay:old.day}).next).toBe('減為無期徒刑')
  expect(deathReview({...stay,rejected:true,finalDay:undefined}).next).toBe('不核准')
  expect(deathReview({...stay,recommencedDay:day('2024-05-01')}).next).toBe('待核')
  const reset={...stay,intentionalCrimeDay:day('2024-03-01'),recommencedDay:day('2024-03-01'),verified:true}
  expect(deathReview(reset).next).toBe('死緩考驗')
  expect(deathReview({...reset,egregious:true}).next).toBe('待核')
  expect(deathReview({...reset,recommencedDay:day('2024-02-29')}).next).toBe('待核')
  expect(deathReview({...immediate,stoppedDay:immediate.day+1}).next).toBe('待核')
})

test('離退休後收取事先約定款與另行斡旋分流，不倒用後來的身分範圍',()=>{
  const delayed={official:false,priorArrangement:true,retired:true}
  expect(sentence(input('2000-07-20',12000,delayed)).status).toBe('待核')
  expect(sentence(input('2000-07-21',12000,delayed)).status).toBe('可追訴')
  expect(sentence(input('2000-07-21',12000,{...delayed,retired:false})).status).toBe('待核')
  expect(sentence(input('2003-11-13',12000,{...delayed,retired:false})).status).toBe('可追訴')
  const earlier=input('1991-01-01',12000,{official:false,influence:true,mediated:true})
  expect(sentence(earlier).status).toBe('可追訴')
  expect(sentence({...earlier,day:day('1997-10-01')}).status).toBe('待核')
  expect(sentence(input('1986-01-01',12000,{solicited:true,forBenefit:false})).status).toBe('待核')
  expect(sentence(input('1988-01-21',12000,{solicited:true,forBenefit:false})).status).toBe('可追訴')
})

test('舊法特別嚴重款、生命保護及從舊從輕分開核實，不補造無期裁判',()=>{
  const old=input('1991-07-01',50000,{exceptional:true},{extreme:true})
  expect(recommendSentence(old).kind).toBe('死緩')
  expect(recommendSentence({...old,pregnant:true}).kind).toBe('待核')
  expect(recommendSentence({...old,extreme:false}).kind).toBe('待核')
  const changed={...old,day:day('1997-10-01')}
  expect(recommendSentence(changed).kind).toBe('無期徒刑')
  expect(sentence(changed).basis.join('')).not.toContain('刑法第 12 條解釋')
  expect(sentence({...changed,day:day('1998-01-13')}).basis.join('')).toContain('刑法第 12 條解釋')
  const previous=input('2009-02-27',50000,{offense:'利用影響力受賄'})
  expect(sentence(previous).basis.join('')).not.toContain('修正案七')
  const probation=input('2011-06-01',7500,{}, {suspension:{lessSerious:true,noRepeatRisk:true,noCommunityHarm:true,
    priorRuleChecked:true},remorse:true,confessed:true,repaid:true,minor:false,merit:false})
  expect(ordinarySuspension(probation).basis.join('')).not.toMatch(/廢止司法解釋|修正後刑法/)
})

test('各版金額交界逐分掃描，重播一致，判刑、罰金、死刑和終身監禁各不越界',()=>{
  const years=['1980-01-01','1986-01-01','1988-01-21','1991-07-01','1997-10-01','2015-11-01','2016-04-18','2026-05-01']
  const thresholds=[2000,5000,10000,30000,50000,100000,200000,1500000,3000000]
  let checked=0
  for(const date of years)for(const threshold of thresholds)for(const offset of [-1,0,1]){
    for(const severe of [false,true]){
      const value=threshold+offset/100
      const sample=input(date,value,severe?{...consequence,aggravations:['多次索賄']}: {},
        {extreme:severe,lifelongNecessary:severe})
      const result=recommendSentence(sample),b=result.band
      if(JSON.stringify(result)!==JSON.stringify(recommendSentence(sample)))throw Error('重播不一致')
      if(result.kind==='有期徒刑'&&(result.months<b.minMonths||result.months>b.maxMonths))throw Error('刑期越界')
      if(result.kind==='拘役'&&!b.detention||result.kind==='無期徒刑'&&!b.life)throw Error('刑種越界')
      if(result.fineCents&&(result.fineCents<b.fineMin||result.fineCents>b.fineMax))throw Error('罰金越界')
      if(result.kind==='死緩'&&(!b.capital||!b.suspendedDeath||!severe||result.months!==24))throw Error('死緩越界')
      if(result.kind==='死刑')throw Error('未有立即執行必要性判斷')
      if(result.lifeWithoutParole&&(result.kind!=='死緩'||sample.day<day('2015-11-01')))throw Error('終身監禁越界')
      checked++
    }
  }
  expect(checked).toBe(432)
})
