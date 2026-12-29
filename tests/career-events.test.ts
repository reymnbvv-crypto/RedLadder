import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {start,pending,step} from '../packages/career/game.ts'
import {home,me} from '../packages/career/society.ts'
import {holder} from '../packages/career/officials.ts'
import {mayHold,mayServe} from '../packages/career/officials/model.ts'
import {civilDay,dayLabel,dueDay,periodOf,firstDay} from '../packages/career/time.ts'
import {beforeAdvance,collect,delegate,disclose,dueWork,duty,firm,inform,known,officer,openFile,readFile,record,
  relative,schedule,tenure,unit,unschedule,withdraw,type Exhibit,type Fact} from '../packages/career/events.ts'

function payment(){
  const g=start(defaults),p=me(g),payer=firm('工程行甲'),parent=relative(p.id,'父親'),hospital=unit('醫院')
  const event:Fact={id:'bill:57',at:0,kind:'住院代付',actors:[payer,parent,hospital],text:'工程行代父親支付住院費 120 元',
    payment:{from:payer,to:hospital,cents:12000,benefit:parent}}
  const cash={firm:32000,hospital:0,benefit:0}
  const submit=()=>record(g,event,[payer,parent],()=>{
    cash.firm-=12000
    cash.hospital+=12000
    cash.benefit+=12000
  })
  submit()
  return {g,p,payer,parent,event,cash,submit}
}
test('同一支付入帳一次，知情前後獨立，重送、同名及補入真人均不改原帳',()=>{
  const {g,p,payer,parent,event,cash,submit}=payment()
  expect(submit()).toBe(false)
  expect(cash).toEqual({firm:20000,hospital:12000,benefit:12000})
  const before=JSON.stringify(g.book)
  expect(known(g,officer(p.id),event.id)).toEqual([])
  for(const who of [payer,parent])expect(known(g,who,event.id)[0].text).toBe(event.text)
  const other=g.w.people[1]
  other.name=p.name
  expect(known(g,officer(other.id),event.id)).toEqual([])
  expect(()=>record(g,{...event,id:'historical-entry',actors:[...event.actors,'person:real' as never]})).toThrow()
  expect(()=>record(g,{...event,payment:{...event.payment!,cents:9}})).toThrow()
  expect(()=>record(g,{...event,id:'bill:58',links:['missing']})).toThrow()
  expect(JSON.stringify(g.book)).toEqual(before)
  step(g,{type:'advance',ticks:1})
  inform(g,event.id,officer(p.id),'傳聞','家人說有人幫忙墊付',parent)
  expect(known(g,officer(p.id),event.id,0)).toEqual([])
  expect(known(g,officer(p.id),event.id)[0].text).not.toContain('120')
  expect(g.book.facts[event.id]).toEqual(event)
})
test('巡視只見移交函、承辦按任期閱卷，撤回授權、轉任和越權送件都不改事實',()=>{
  const {g,p,event,cash}=payment(),[inspect,investigate]=g.contacts
  openFile(g,'甲案')
  delegate(g,'甲案',inspect,'巡視',8)
  delegate(g,'甲案',investigate,'調查',8)
  const proof:Exhibit={id:'支付回單',kind:'原件',text:'住院費回單 120 元',source:'銀行憑證甲',fact:event.id,at:g.w.t,audience:['調查','審理']}
  collect(g,'甲案',investigate,proof)
  collect(g,'甲案',investigate,{...proof,id:'收到反映',kind:'轉述',via:proof.id,text:'家屬費用來源待核實',audience:['巡視','調查']})
  expect(readFile(g,'甲案',inspect).map(r=>r.text)).toEqual(['家屬費用來源待核實'])
  expect(readFile(g,'甲案',investigate)).toHaveLength(2)
  const before=JSON.stringify(g.book)
  expect(()=>readFile(g,'甲案',p.id)).toThrow()
  expect(()=>collect(g,'甲案',inspect,{...proof,id:'越權'})).toThrow()
  expect(()=>collect(g,'甲案',investigate,{...proof,id:'錯源',kind:'轉述',source:'另件',via:proof.id})).toThrow()
  expect(()=>collect(g,'乙案',investigate,proof)).toThrow()
  expect(JSON.stringify(g.book)).toEqual(before)
  expect(g.w.t).toBe(0)
  disclose(g,'甲案','收到反映',officer(p.id))
  expect(readFile(g,'甲案',p.id)).toHaveLength(1)
  expect(JSON.stringify(readFile(g,'甲案',p.id))).not.toMatch(/120|銀行憑證|bill:57/)
  const copy=JSON.parse(JSON.stringify(g))
  expect(readFile(copy,'甲案',investigate)).toEqual(readFile(g,'甲案',investigate))
  const q=g.w.people[investigate]
  const occupation=tenure(g.w,q)!
  q.terms.at(-1)!.to=1
  g.w.t=1
  q.terms.push({seat:q.seat!,from:1,reason:'另任'})
  expect(tenure(g.w,q,0)).toEqual(occupation)
  expect(duty(g,'甲案',investigate)).toBeUndefined()
  expect(()=>readFile(g,'甲案',investigate)).toThrow()
  withdraw(g,'甲案',investigate)
  expect(()=>delegate(g,'甲案',investigate,'審理',10)).toThrow()
  withdraw(g,'甲案',inspect)
  expect(()=>readFile(g,'甲案',inspect)).toThrow()
  expect(g.book.facts[event.id]).toEqual(event)
  expect(cash.benefit).toBe(12000)
})
test('任用、履職分別生效，調查授權不越過到期、在押與死亡',()=>{
  const g=start(defaults),p=me(g),seat=g.w.seats[p.seat!]
  openFile(g,'乙案')
  delegate(g,'乙案',p.id,'調查',4)
  p.restrictions=[{from:0,until:2,scope:'任用',source:'考察中止'}]
  expect(mayHold(p,0)).toBe(false)
  expect(holder(g.w,seat)).toBe(p)
  expect(duty(g,'乙案',p.id)).toBe('調查')
  p.restrictions.push({from:2,until:3,scope:'履職',source:'停職'})
  g.w.t=2
  expect(mayHold(p,2)).toBe(true)
  expect(holder(g.w,seat)).toBeUndefined()
  expect(duty(g,'乙案',p.id)).toBeUndefined()
  g.w.t=3
  expect(duty(g,'乙案',p.id)).toBe('調查')
  g.w.t=4
  expect(duty(g,'乙案',p.id)).toBeUndefined()
  p.custody={kind:'在押',from:4,until:7,source:'司法'}
  expect(mayServe(p,4)).toBe(false)
  expect(mayServe(p,7)).toBe(true)
  p.death={at:8,cause:'病故',source:'醫院'}
  expect(mayHold(p,8)).toBe(false)
  expect(mayServe(p,8)).toBe(false)
})
test('十日期限跨年、閏年及假日。本人未答不越期，同日自治依編號排序',()=>{
  expect(dayLabel(dueDay(civilDay('1999-12-26'),10))).toBe('2000-01-05')
  expect(dayLabel(dueDay(civilDay('2000-02-19'),10))).toBe('2000-02-29')
  expect(dayLabel(dueDay(civilDay('2001-02-19'),10,[civilDay('2001-03-01')]))).toBe('2001-03-02')
  expect(()=>civilDay('2001-02-29')).toThrow()
  const g=start(defaults),p=me(g),day=dueDay(civilDay('1979-01-09'),10)
  const job={day,subject:'審判',kind:'覆核'}
  schedule(g,{...job,id:'b'})
  schedule(g,{...job,id:'a'})
  schedule(g,{...job,id:'right',personal:officer(p.id)})
  while(pending(g))step(g,{type:'choose',id:pending(g)!.options.find(o=>!o.disabled)!.id})
  step(g,{type:'advance',ticks:24})
  expect(g.w.t).toBe(periodOf(day))
  expect(beforeAdvance(g,p.id)?.day).toBe(day)
  expect(firstDay(g.w.t)).toBeLessThanOrEqual(day)
  expect(dueWork(g).map(v=>v.id)).toEqual(['a','b'])
  expect(()=>step(g,{type:'advance',ticks:24})).toThrow()
  unschedule(g,'right')
  expect(beforeAdvance(g,p.id)).toBeUndefined()
})
test('正常家庭支出有當期任職原件，快轉、重讀及重播不重複記帳',()=>{
  const go=(speed:number)=>{
    const g=start({...defaults,background:'高幹子弟'})
    const cash=home(g).cash
    step(g,{type:'spend',id:'parents'})
    const x=home(g).major.at(-1)!,row=g.book.facts['expense-'+x.id]
    expect(row.office).toEqual(tenure(g.w,me(g)))
    expect(row.payment?.cents).toBe(cash-home(g).cash)
    while(g.w.t<18){
      const choice=pending(g)
      if(choice)step(g,{type:'choose',id:choice.options.find(o=>!o.disabled)!.id})
      else step(g,{type:'advance',ticks:Math.min(18-g.w.t,speed)})
    }
    return {book:g.book,cash:home(g).cash,next:pending(g)}
  }
  expect(JSON.stringify(go(1))).toEqual(JSON.stringify(go(24)))
})
