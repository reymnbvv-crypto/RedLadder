import {expect,test} from 'vitest'
import {initialize} from '../packages/career/officials/generation.ts'
import {buildPosts,regionId,regionKey,title} from '../packages/career/officials/regions.ts'
import {jurisdiction,jurisdictionCode,inspectionArea,measureDecision,officeAt,regime,supervisionPlan,
  type MeasureRequest,type OfficeEntry} from '../packages/career/regimes.ts'
import type {Society} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'

const cn=regionId('central'),ah=regionId('ah'),fj=regionId('fj')
const at=(date:string)=>periodOf(civilDay(date))
const when=(date:string)=>regime(at(date),civilDay(date))
const detention:MeasureRequest={phase:'立案',role:'承辦',authorized:true,approved:true,collective:true,written:true,
  team:2,serious:true,evidence:true,unresolved:true,risk:'串供滅證'}
const office=(region:string,date:string):OfficeEntry=>({region,kind:'國家監察',state:'已核設立',fromDay:civilDay(date),
  handoverDay:civilDay(date),source:'受控交接記錄'})

test('中央工作地與管轄碼相互對應，恢復紀檢、設部、條例施行、監察法及派駐各按當日',()=>{
  expect(jurisdictionCode(cn)).toBe(-1)
  expect(inspectionArea(-1)).toBe(cn)
  expect(jurisdictionCode(ah)).toBe(ah)
  expect(officeAt(when('1979-01-01'),'黨紀',cn).state).toBe('制度推定')
  expect(officeAt(when('1979-01-01'),'黨紀',ah).state).toBe('待核')
  expect(officeAt(when('1986-12-01'),'行政監察',cn).state).toBe('未適用')
  expect(officeAt(when('1987-07-01'),'行政監察',cn).state).toBe('待核')
  expect(officeAt(when('1990-12-09'),'行政監察',cn).state).toBe('制度推定')
  expect(officeAt(when('2018-03-19'),'國家監察',cn).state).toBe('未適用')
  expect(officeAt(when('2018-03-20'),'國家監察',cn).state).toBe('制度推定')
  expect(officeAt(when('2018-03-20'),'行政監察',cn).state).toBe('未適用')
  expect(supervisionPlan(when('1991-07-01'),cn,'派駐').available).toBe(true)
  expect(supervisionPlan(when('1991-07-01'),ah,'派駐').available).toBe(false)
  expect(supervisionPlan(when('2020-01-01'),cn,'巡視').available).toBe(true)
  expect(supervisionPlan(when('2020-01-01'),cn,'巡察').available).toBe(false)
})
test('中央實席分列處級經手人，兩機關不同期開缺，不能回填監察部',()=>{
  for(const [iso,n] of [['1979-01-01',0],['1987-06-16',0],['1987-07-01',8],['2024-11-01',8]] as const){
    const t=at(iso),s=buildPosts(undefined,true,t)
    const rows=s.filter(a=>a.agency==='supervision')
    expect(rows).toHaveLength(n)
    expect(s.filter(a=>a.agency==='discipline')).toHaveLength(8)
    if(!n)continue
    const deputies=rows.filter(a=>a.grade===3)
    expect(deputies).toHaveLength(3)
    expect(new Set(deputies.map(a=>title(a,t))).size).toBe(3)
    expect(new Set(s.map(a=>a.key)).size).toBe(s.length)
    expect(deputies.every(a=>title(a,t).startsWith(t<at('2018-04-01')?'監察部':'國家監察委員會'))).toBe(true)
  }
})
test('2016 京晉浙先行試點只認當地有效交接，不能把推開日期當作接手',()=>{
  const t=at('2017-05-01'),w=initialize(57,t,undefined,true),s={w} as Society
  for(const key of ['bj','sx','zj','ah']){
    const place=regionId(key)
    const person=w.seats.find(x=>x.place===place&&!x.party&&x.grade===5)!.person!
    const j=jurisdiction(s,person,t)
    expect(j.regime.transition).toBe(place===ah?'未推開':'交接待核')
    const proof=office(key,'2017-04-28')
    const fixed=jurisdiction(s,person,t,undefined,{offices:[proof]})
    expect(fixed.regime.administration).toBe(place===ah?'行政監察':'監察委員會')
    if(place!==ah){
      expect(fixed.primary.basis).toContain('pilot16')
      expect(fixed.primary.power).toBe('調查')
      expect(j.channels.some(a=>a.kind==='行政監察'&&a.power==='調查')).toBe(false)
    }
  }
})
test('副省部以上與部委按中央管理，省直實職依省級程序。明示權限不足仍須轉送',()=>{
  const t=at('2024-07-01'),w=initialize(41,t,undefined,true),s={w} as Society
  for(const seat of [
    w.seats.find(a=>a.agency==='finance'&&a.grade===4)!,
    w.seats.find(a=>a.place===ah&&a.grade===7&&!a.party)!,
    w.seats.find(a=>a.place===ah&&a.grade===8&&!a.party)!,
    w.seats.find(a=>a.place===ah&&a.grade===6&&!a.party)!
  ]){
    const person=seat.person!,central=seat.place===cn||seat.grade>=7
    const j=jurisdiction(s,person)
    expect(j.primary).toMatchObject({kind:'國家監察',power:'調查',level:central?'中央':'省',
      region:central?'cn':regionKey(ah),place:central?-1:ah})
    expect(measureDecision(j,'國家監察','留置',detention).allowed).toBe(central)
    expect(measureDecision(j,'國家監察','留置',{...detention,nationalFiled:true,collective:false}).allowed).toBe(false)
    expect(measureDecision(j,'國家監察','留置',{...detention,nationalFiled:true,team:1}).allowed).toBe(false)
    expect(measureDecision(j,'國家監察','留置',{...detention,nationalFiled:true}).allowed).toBe(true)
    for(const by of [-1,cn])for(const to of [-1,cn]){
      const designation={kind:'國家監察' as const,by,to,source:'上級提辦',fromDay:civilDay('2024-07-01')}
      const branch=jurisdiction(s,person,t,undefined,{designation})
      expect(branch.primary.power).toBe(central?'受理轉送':'調查')
      expect(branch.primary.designation).toBe(central?undefined:'上級提辦')
      expect(branch.primary.place).toBe(-1)
    }
    if(!central)continue
    const barred=jurisdiction(s,person,t,undefined,{offices:[{...office('cn','2019-01-01'),state:'無權閱覽'}]})
    expect(barred.primary.power).toBe('受理轉送')
    expect(measureDecision(barred,'國家監察','核閱',detention).allowed).toBe(false)
  }
})
test('中央可按當時有效指定書交別省辦理，過期或本省冒用同一署名無效',()=>{
  const t=at('2024-04-01'),w=initialize(53,t,undefined,true),s={w} as Society
  const subject=w.seats.find(a=>a.place===ah&&a.grade===5&&!a.party)!.person!
  const day=civilDay('2024-04-01')
  const designation={kind:'國家監察' as const,by:-1,to:fj,source:'中央指定原件',fromDay:day,untilDay:day+2}
  const j=jurisdiction(s,subject,t,day,{designation})
  expect(j.primary).toMatchObject({place:fj,designation:designation.source,power:'調查'})
  expect(jurisdiction(s,subject,t,day+2,{designation}).primary.power).toBe('受理轉送')
  expect(jurisdiction(s,subject,t,day,{designation:{...designation,by:ah}}).primary.power).toBe('受理轉送')
})
