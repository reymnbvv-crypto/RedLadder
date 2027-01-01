import {expect,test} from 'vitest'
import {collectPayment,criminalInput,obligation,restorePayment} from '../packages/career/adjudication.ts'
import {lodge,newCases} from '../packages/career/cases.ts'
import type {Finding} from '../packages/career/evidence.ts'
import {family,newBook,officer,record,unit} from '../packages/career/events.ts'
import {salary} from '../packages/career/family.ts'
import {newFinance,transfer} from '../packages/career/finance.ts'
import {holder,leave,retireTick,type Seat} from '../packages/career/officials.ts'
import {enroll,initialize} from '../packages/career/officials/generation.ts'
import {centralDuties,centralTermsAt} from '../packages/career/officials/centralService.ts'
import {jurisdiction} from '../packages/career/regimes.ts'
import {mayHold,mayJoin,mayLead,mayRecruit,mayServe,mayVote,payGrade,paySeniority} from '../packages/career/officials/model.ts'
import {correct,impose,remedyDeadline,remedyResponse,resumeOffice,sanctions,sanctionTick} from '../packages/career/sanctions.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {civilDay,firstDay,periodOf} from '../packages/career/time.ts'
import {checkPost,checkRelease} from '../tools/career/tenure-audit.ts'

const base=newSociety(831)
const when=(iso:string)=>periodOf(civilDay(iso))
function sample(iso='2024-02-01',partyPost=false,grade=2){
  const t=when(iso),initial=grade>=7?initialize(831,t,undefined,true):base.w
  const w={...initial,t,seats:initial.seats.map(a=>({...a})),people:initial.people.slice(),pending:[] as number[],
    departures:{} as Record<number,number[]>,totals:structuredClone(initial.totals)}
  const office=w.seats.find(a=>!!a.party===partyPost&&a.grade===grade&&a.person!==null)!
  const p=w.people[office.person!]=structuredClone(w.people[office.person!])
  w.player=p.id
  p.terms=[{seat:office.id,from:-12,reason:'試點原職'}]
  p.party=true
  p.partyFrom=0
  p.inGrade=-12
  p.retire=t+360
  w.departures[p.retire]=[p.id]
  const s:Society={...base,w,cases:newCases()}
  function fact(liability:Finding['liability'],extra:Partial<Finding>={}):Finding{
    const group=extra.group??'核實事項',source=group+'-原件'
    return {liability,group,issue:'利益交換',subject:p.id,conductAt:t,proceeds:0,loss:0,returned:0,grave:false,
      reasons:['經核實。'],pieces:[group+'-證據'],sources:[source],facts:[source],benefits:[],disputed:[],excluded:[],references:[],...extra}
  }
  return {s,p,w,office,t,fact}
}

test('舊案分開查行為日及現任中央實職。撤銷黨職不代替國家職務交接',()=>{
  const {s,p,w,office,t,fact}=sample('2024-02-01',false,7)
  leave(w,p)
  p.retire=t
  p.centralService={from:t,former:office.id}
  const base={person:p.id,year:2022,seat:0,from:'2024-02-01',procedure:'受控決議',renewed:false}
  w.leadership={terms:[{...base,office:'總書記'},{...base,office:'國家主席'}]}
  const rows=[fact('利益交換',{conductAt:t-10,proceeds:50000})]
  expect(jurisdiction(s,p.id,t,firstDay(t),{conductAt:t-10})).toMatchObject({status:'調任',active:true,origin:office.place})
  const set=sanctions(s,p.id,rows,'原任卷',{lines:['黨紀'],day:firstDay(t)+1})
  expect(set).toMatchObject({party:'撤銷黨內職務',removal:true})
  impose(s,set)
  expect(centralTermsAt(w,p.id,'2024-02-01')).toHaveLength(2)
  expect(centralDuties(w,p)).toBe('國家主席')
  expect(p.awaitingPost).toBeUndefined()
  expect(p.departure).toBeUndefined()
  expect(sanctions(s,p.id,rows,'另核原職',{lines:['政務'],day:firstDay(t)+2})).toMatchObject({administration:'降級',benefits:'無'})
  const current=sanctions(s,p.id,[fact('利益交換',{grave:true,proceeds:50000})],'現任卷',{lines:['政務'],day:firstDay(t)+3})
  expect(current.administration).toBe('撤職')
  impose(s,current)
  expect(centralDuties(w,p)).toBe('')
  expect(p.centralService).toBeUndefined()
  expect(p.awaitingPost?.former).toBe(office.id)
})

test('逐人處理，未證實、查明無責和無可用證據均不奪職，不以同卷他人財物追繳',()=>{
  const {s,p,fact}=sample()
  const other=fact('利益交換',{subject:p.id+1,proceeds:500000,grave:true})
  for(const own of [fact('未證實'),fact('澄清'),fact('收受',{pieces:[],proceeds:800})]){
    const set=sanctions(s,p.id,[own,other],'卷甲')
    expect(set).toMatchObject({conclusion:own.liability==='澄清'?'澄清':'未證實',administration:'無',party:'無',
      organization:'無',effects:[],recovery:0,refer:false,removal:false,dismissal:false})
  }
})
test.each([true,false])('自治戶追繳先核本人份額，款已用盡後不得用家屬入帳代償。共同戶 %s',joint=>{
  const {s,p,w}=sample('1991-03-01')
  w.player=null
  s.book=newBook();s.cases=newCases();s.finance=newFinance()
  s.families=s.families.slice()
  const f=s.families[p.id]=structuredClone(s.families[p.id]),actor=officer(p.id)
  const spouse=s.families.find(v=>v?.spouse)!.spouse!
  Object.assign(f,{cash:0,spouse:joint?spouse:null,children:[],changes:[],debt:0,unpaid:0})
  transfer(s,{id:'原收',from:unit('出資戶'),to:actor,cents:1000,kind:'利益款項',text:'本人收現。'})
  if(joint){
    transfer(s,{id:'支用',from:actor,to:unit('市場'),cents:1000,kind:'支出',text:'原款已花完。'})
    transfer(s,{id:'家屬',from:unit('配偶單位'),to:family(p.id),cents:500,kind:'工資',text:'配偶薪資匯入合計帳。'})
  }
  const charge=obligation(s,p.id,'原收',1000)
  expect(collectPayment(s,charge)).toBe(joint?0:1000)
  expect(f.cash).toBe(joint?500:0)
  expect(charge.charged-charge.taken).toBe(joint?1000:0)
  expect(collectPayment(s,charge)).toBe(0)
  expect(charge.items).toHaveLength(joint?0:1)
})
test('罰金只按本人可辨識的個人戶實收，保留生活費和家屬共有款，更正按原收據發還',()=>{
  const {s,p,w,t}=sample('1991-03-01')
  w.player=null
  s.book=newBook();s.cases=newCases()
  s.families=s.families.slice()
  const f=s.families[p.id]=structuredClone(s.families[p.id]),actor=officer(p.id)
  Object.assign(f,{cash:1234567,spouse:null,children:[],changes:[],debt:0,unpaid:0})
  const id='判決'
  record(s,{id,kind:'二審改判',subject:p.id,actors:[actor],at:t,text:'併處罰金。'},[actor])
  const charge=obligation(s,p.id,id,50000,'罰金')
  f.children=[t-12]
  expect(collectPayment(s,charge)).toBe(0)
  expect(f.cash).toBe(1234567)
  expect(charge).toMatchObject({active:true,charged:50000,taken:0})
  f.children=[]
  expect(collectPayment(s,charge)).toBe(50000)
  expect(collectPayment(s,charge)).toBe(0)
  expect(f.cash).toBe(1184567)
  restorePayment(s,charge,30000)
  restorePayment(s,charge,30000)
  expect(f.cash).toBe(1204567)
  expect(charge).toMatchObject({charged:30000,taken:30000})
  expect(charge.items).toHaveLength(2)
  restorePayment(s,charge)
  expect(f.cash).toBe(1234567)
  f.cash=200
  expect(collectPayment(s,obligation(s,p.id,id,50000,'罰金'))).toBe(0)
  expect(f.cash).toBe(200)
})

test('政務警告六個月與黨內警告一年分計，均不停止普通履職，與玩家身分及難度無關',()=>{
  for(const line of ['政務','黨紀'] as const){
    const {s,w,p,t,fact}=sample()
    const decide=()=>sanctions(s,p.id,[fact('收受',{proceeds:9600})],'警告',{lines:[line]})
    const set=decide()
    for(const difficulty of ['寬鬆','標準','寫實'] as const){
      s.w.difficulty=difficulty
      s.w.player=null
      expect(decide()).toEqual(set)
    }
    expect([set.party,set.administration]).toEqual(line==='黨紀'?['警告','無']:['無','警告'])
    const state=impose(s,set),end=t+(line==='黨紀'?24:12)
    expect(mayHold(p,end-1)).toBe(false)
    expect(mayHold(p,end)).toBe(true)
    expect(mayHold(p,t,p.grade)).toBe(true)
    expect(mayServe(p,t)&&mayVote(p,t)).toBe(true)
    expect(p.seat).toBe(state.before.seat)
    expect(w.pending).toEqual([])
    expect(()=>impose(s,set)).toThrow()
  }
})

test('1991 行政監察一般決定十五日複審，貪賄特別規定三個月辦理，主管與監察程序區分',()=>{
  const {s,p,t,fact}=sample('1991-03-01')
  const noParty={lines:['行政'] as ['行政']}
  const general=sanctions(s,p.id,[fact('失職')],'一般',noParty)
  const [review,again]=general.remedies
  expect(review).toMatchObject({kind:'複審',deadline:firstDay(t)+15,response:'1個月'})
  expect(again).toMatchObject({kind:'複核',after:0,response:'2個月'})
  expect(again.deadline).toBeUndefined()
  expect(remedyDeadline(again,firstDay(t)+15)).toBeUndefined()
  const original=sanctions(s,p.id,[fact('失職')],'主管',{...noParty,issuer:'主管'})
  expect(original.remedies[0]).toMatchObject({kind:'申訴',agency:'同級行政監察機關'})
  expect(original.remedies[0].deadline).toBeUndefined()
  for(const [proceeds,allowed] of [[49999,['警告','記過','記大過','降級']],[50000,['記大過','降級','撤職']],
    [100000,['撤職','開除']],[199999,['撤職','開除']]] as const){
    const set=sanctions(s,p.id,[fact('利益交換',{proceeds,outcome:true})],'特別',noParty)
    expect(allowed).toContain(set.administration)
    expect(set.remedies[0]).toMatchObject({kind:'申訴',response:'3個月'})
    expect(set.remedies[0].deadline).toBeUndefined()
    expect(set.refer).toBe(true)
  }
})

test('不倒套新制。1991 純黨務另核身分，入黨前行為及早年影響期不挪用現行限制',()=>{
  const first=sample('1979-01-01')
  const set=sanctions(first.s,first.p.id,[first.fact('失職')],'早期')
  expect(set.issuer).toBe('主管')
  expect(set.effects).toEqual([])
  expect(set.remedies.find(r=>r.kind==='複議')?.limit).toBe('1個月')
  const {s,p,fact,t}=sample('1991-04-01',true)
  const party=sanctions(s,p.id,[fact('收受',{proceeds:2300})],'黨內')
  expect(party).toMatchObject({party:'警告',administration:'無'})
  p.partyFrom=t
  expect(sanctions(s,p.id,[fact('收受',{conductAt:t-1})],'入黨前').party).toBe('無')
})

test('未結舊案從輕，已結案複查保留原規定。嚴重警告的影響期採行為時較輕版本',()=>{
  const {s,p,t,fact}=sample()
  const old=fact('收受',{proceeds:4200,conductAt:when('2008-01-01')})
  expect(sanctions(s,p.id,[old],'舊案').administration).toBe('警告')
  const closed=sanctions(s,p.id,[old],'舊案複查',{closedDay:civilDay('2011-01-01')})
  expect(closed.administration).toBe('記過')
  for(const [date,length] of [['2009-01-01',24],['2016-01-01',36]] as const){
    const set=sanctions(s,p.id,[fact('違規經商',{conductAt:when(date)})],date,{lines:['黨紀']})
    expect(set.party).toBe('嚴重警告')
    expect(set.effects.find(e=>e.scope==='任用')?.until).toBe(t+length)
  }
})

test('同一半月跨過 1988 年 9 月 13 日，以核實行為日選規則，不用較晚的舉報日替代',()=>{
  for(const [date,admin] of [['1988-09-12','降級'],['1988-09-13','撤職']] as const){
    const {s,p,fact}=sample('1988-09-16'),day=civilDay(date),at=periodOf(day)
    s.book=structuredClone(s.book)
    const actor=officer(p.id)
    record(s,{id:'受託',kind:'職權干預',subject:p.id,at,day,text:'核對職權。',actors:[actor]})
    record(s,{id:'舉報',kind:'正式反映',subject:p.id,at,day:civilDay('1988-09-14'),text:'提交原件。',actors:[actor]})
    const row=fact('利益交換',{conductAt:at,facts:['受託','舉報'],proceeds:100000})
    const set=sanctions(s,p.id,[row],'行為日')
    expect(set.decisions[0].conductDay).toBe(day)
    expect(set.administration).toBe(admin)
    expect(()=>sanctions(s,p.id,[row],'機關錯置',{issuer:'國家監察'})).toThrow()
  }
})

test('日數與月數分開。跨閏月的政務複審、複核以及人事處理直接申訴，各自從收件日起算',()=>{
  const {s,p,fact}=sample('2024-01-31'),start=civilDay('2024-01-31')
  const [first,second]=sanctions(s,p.id,[fact('收受')],'政務',{day:start,lines:['政務']}).remedies
  expect(first.deadline).toBe(civilDay('2024-02-29'))
  expect(remedyDeadline(first,start,[civilDay('2024-02-29')])).toBe(civilDay('2024-03-01'))
  expect(second.deadline).toBeUndefined()
  expect(remedyDeadline(second,civilDay('2024-02-29'))).toBe(civilDay('2024-03-29'))
  expect(remedyResponse(second,civilDay('2024-02-29'))).toBe(civilDay('2024-04-29'))
  const personnel=sanctions(s,p.id,[fact('失職')],'任免',{day:start,issuer:'主管',lines:['行政']})
  expect(personnel.remedies[0].deadline).toBe(start+30)
  const appeal=personnel.remedies.find(r=>r.kind==='申訴'&&r.after===0)!
  expect(remedyDeadline(appeal,start)).toBe(start+15)
  expect(remedyResponse(appeal,start,true)).toBe(start+90)
  const party=sanctions(s,p.id,[fact('失職')],'黨紀',{day:start,lines:['黨紀']})
  expect(party.remedies[0].deadline).toBeUndefined()
  expect(party.remedies[0].response).toBe('3個月')
})

test('同卷獨立事項按本人分別認定，扣回已退額，同類期合併上限四十八月，降級不逕撤職',()=>{
  const {s,p,t,fact,office}=sample()
  const rows=['甲','乙','丙'].map(group=>fact('利益交換',{group,proceeds:42000,returned:4000}))
  const set=sanctions(s,p.id,[...rows,rows[0]],'合併',{lines:['政務']})
  expect(set).toMatchObject({administration:'降級',recovery:3*38000,refer:true,removal:false})
  expect(set.decisions).toHaveLength(3)
  impose(s,set)
  expect(mayHold(p,t+95)).toBe(false)
  expect(mayHold(p,t+96)).toBe(true)
  expect(paySeniority(p,t+25)).toBe(t)
  expect(paySeniority(p,t+96)).toBe(t+96)
  expect(payGrade(p,t+96)).toBe(office.grade-1)
  expect(p.seat).toBe(office.id)
  expect(mayServe(p,t)).toBe(true)
})

test('已退休者仍受核查及財物處理，不再給在職政務處分或重新開缺',()=>{
  const {s,p,w,t,fact}=sample()
  w.t--
  leave(w,p)
  p.retire=w.t
  p.departure={at:w.t,reason:'退休'}
  w.t++
  const set=sanctions(s,p.id,[fact('利益交換',{conductAt:t-3,proceeds:36000})],'退休舊案')
  expect(set).toMatchObject({removal:false,dismissal:false,administration:'無',refer:true,recovery:36000})
  expect(set.benefits).toContain('待遇')
  const before=structuredClone(w.pending)
  p.pension={from:w.t-2,service:36,permille:900}
  const original=salary(p,t,0),next=salary(p,t+2,0)
  const state=impose(s,set)
  expect(salary(p,t,0)).toBe(original)
  expect(salary(p,t+2,0)).toBe(Math.round(next*.9))
  w.t=t+2
  correct(s,state,sanctions(s,p.id,[fact('澄清')],'更正退休舊案',{review:state}))
  expect(salary(p,t+2,0)).toBe(Math.round(next*.9))
  expect(salary(p,t+4,0)).toBe(next)
  expect(w.pending).toEqual(before)
  expect(p.departure?.reason).toBe('退休')
  expect(p.awaitingPost).toBeUndefined()
})

test('留黨察看僅按期遮罩黨內表決，同一行政席不因黨外建議逕被撤銷',()=>{
  const {s,p,t,office,fact}=sample()
  const advisory=sanctions(s,p.id,[fact('利益交換',{proceeds:50000})],'黨內建議',{lines:['黨紀']})
  expect(advisory).toMatchObject({party:'嚴重警告',removal:false,administration:'無'})
  expect(advisory.effects[0].until).toBe(t+48)
  const set=sanctions(s,p.id,[fact('利益交換',{proceeds:50000,outcome:true})],'察看',{lines:['黨紀']})
  expect(set.party).toContain('留黨察看')
  impose(s,set)
  expect(mayServe(p,t)).toBe(true)
  expect(p.seat).toBe(office.id)
  expect(p.party).toBe(true)
  expect(mayVote(p,t+23)).toBe(false)
  expect(mayVote(p,t+24)).toBe(true)
  expect(mayHold(p,t+24,p.grade)).toBe(false)
  expect(mayHold(p,t+72,p.grade)).toBe(true)
})

test('公職處分、黨籍、申訴與生效刑事裁判各有獨立依據。證據不足和輕罪不起訴不混用',()=>{
  const {s,p,t,fact}=sample(),rows=[fact('收受',{proceeds:800})]
  for(const verdict of ['證據不足','無罪'] as const){
    expect(sanctions(s,p.id,rows,verdict,{verdict})).toMatchObject({dismissal:false,removal:false,expelled:false})
  }
  for(const verdict of ['輕罪不起訴','免刑','罰金'] as const){
    expect(sanctions(s,p.id,rows,verdict,{verdict})).toMatchObject({administration:'撤職',dismissal:false,removal:true})
    expect(sanctions(s,p.id,rows,verdict,{verdict,adverse:true})).toMatchObject({dismissal:true})
  }
  const set=sanctions(s,p.id,rows,'判刑',{verdict:'故意犯罪判刑'})
  expect(set).toMatchObject({dismissal:true,expelled:true,removal:true,refer:false})
  impose(s,set)
  expect(p.departure?.reason).toBe('開除')
  expect(p.resigned).toBeUndefined()
  expect(p.seat).toBeNull()
  expect(mayServe(p,t)||mayHold(p,t)||mayRecruit(p,t)||mayJoin(p,t)).toBe(false)
  expect(mayJoin(p,t+120)).toBe(true)
  expect(mayRecruit(p,t+120)).toBe(false)
})

test('撤職降履歷職級，實際出缺後安排低一級職務。原席留給接班，未宣告退休',()=>{
  const {s,p,w,t,office,fact}=sample()
  const pay=p.payStep={grade:3,from:t-24,name:'職級並行'},prior=salary(p,t,office.place)
  const set=sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000})],'撤職',{lines:['政務']})
  expect(set).toMatchObject({administration:'撤職',removal:true,dismissal:false,gradeLoss:1})
  const initial=impose(s,set)
  expect(p.terms.at(-1)?.to).toBe(t)
  expect(p.grade).toBe(office.grade-1)
  expect(p.payStep).toBeUndefined()
  expect(payGrade(p,t)).toBe(office.grade-1)
  expect(salary(p,t,office.place)).toBeLessThan(prior)
  expect(p.awaitingPost?.former).toBe(office.id)
  expect(mayHold(p,t)).toBe(false)
  expect(mayHold(p,t,p.grade)).toBe(true)
  expect(w.pending).toContain(office.id)
  expect(resumeOffice(s,p.id,office.id)).toBe(false)
  const alternate=w.seats.find(a=>a.place===office.place&&a.grade===p.grade&&!a.party&&a.person!==null)!
  const actor=w.people[alternate.person!]=structuredClone(w.people[alternate.person!])
  w.t++
  leave(w,actor)
  sanctionTick(s)
  expect(p.seat).toBe(alternate.id)
  expect(alternate.person).toBe(p.id)
  expect(w.pending).not.toContain(alternate.id)
  expect(p.terms.at(-1)?.predecessor).toBe(actor.id)
  expect(office.person).toBeNull()
  expect(p.departure).toBeUndefined()
  expect(w.reassignments).toEqual([])
  w.t++
  correct(s,initial,sanctions(s,p.id,[fact('澄清')],'復職',{review:initial}))
  expect(p.grade).toBe(office.grade)
  expect(p.payStep).toEqual(pay)
  expect(payGrade(p,w.t)).toBe(pay.grade)
  expect(p.seat).toBe(office.id)
  expect(alternate.person).toBeNull()
  expect(p.terms.map(r=>r.seat)).toEqual([office.id,alternate.id,office.id])
})
test('維持撤職不重扣。改判降級恢復原待遇後仍受本案薪級限制',()=>{
  const {s,p,w,t,office,fact}=sample()
  p.payStep={grade:3,from:t-24,name:'職級並行'}
  const rows=[fact('利益交換',{outcome:true,proceeds:50000,conductAt:t-2})]
  const first=impose(s,sanctions(s,p.id,rows,'原決定',{lines:['政務']}))
  w.t++
  const kept=correct(s,first,sanctions(s,p.id,rows,'維持撤職',{lines:['政務'],review:first}))
  expect([p.grade,p.inGrade,payGrade(p,w.t)]).toEqual([1,t,1])
  w.t++
  const lighter=correct(s,kept,sanctions(s,p.id,[{...rows[0],outcome:false}],'改判降級',{lines:['政務'],review:kept}))
  expect(lighter.decision.administration).toBe('降級')
  expect(p.seat).toBe(office.id)
  expect([p.grade,p.payStep?.grade,payGrade(p,w.t)]).toEqual([2,3,2])
  w.t++
  correct(s,lighter,sanctions(s,p.id,[fact('澄清')],'撤銷',{review:lighter}))
  expect(payGrade(p,w.t)).toBe(3)
})
test.each([true,false])('另案撤職未撤銷前不復薪，兩案均撤銷才恢復原待遇。先撤原案 %s',first=>{
  const {s,p,w,t,fact,office}=sample()
  p.payStep={grade:3,from:t-24,name:'職級並行'}
  const cases=['甲','乙'].map(name=>{
    const set=sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000,conductAt:t-2,group:name})],name,{lines:['政務']})
    const decision=impose(s,set)
    w.t++
    return decision
  })
  expect([p.grade,payGrade(p,w.t)]).toEqual([0,0])
  for(const i of first?[0,1]:[1,0]){
    correct(s,cases[i],sanctions(s,p.id,[fact('澄清')],'撤銷'+i,{review:cases[i]}))
    if(i===(first?0:1))expect([p.grade,payGrade(p,w.t)]).toEqual([1,1])
    w.t++
  }
  expect([p.grade,payGrade(p,w.t),p.seat,p.awaitingPost]).toEqual([2,3,office.id,undefined])
})
test('報到當期撤職又平反，原職及待遇留存，不執行已撤銷的交接',()=>{
  const {s,p,w,t,fact,office}=sample()
  p.terms[0].from=t
  p.payStep={grade:3,from:t-24,name:'職級並行'}
  const old=impose(s,sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000})],'原決定',{lines:['政務']}))
  expect(checkPost(w,office)?.person).toBe(p.id)
  correct(s,old,sanctions(s,p.id,[fact('澄清')],'撤銷',{review:old}))
  expect(checkPost(w,office)).toBeUndefined()
  w.t++;sanctionTick(s)
  expect([p.seat,p.grade,payGrade(p,w.t),w.reassignments]).toEqual([office.id,2,3,[]])
})
test('副省部撤職後按新級重排到齡。低一級到任當期平反，次期先前的到齡已失效',()=>{
  const {s,p,w,t,office,fact}=sample('2024-02-01',false,7)
  p.sex='男';p.birth=t-60*24+2
  const original=p.retire=retireTick(p.birth,p.sex,p.grade,true)
  w.departures={[original]:[p.id]}
  const old=impose(s,sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000})],'原決定',{lines:['政務']}))
  expect([p.grade,p.retire,w.departures[original],w.departures[t+2]]).toEqual([6,t+2,[],[p.id]])
  const lower=w.seats.find(a=>a.place===office.place&&a.grade===6&&!a.party&&a.person!==null)!
  w.t++;leave(w,w.people[lower.person!]);sanctionTick(s)
  expect(p.seat).toBe(lower.id)
  correct(s,old,sanctions(s,p.id,[fact('澄清')],'復級',{review:old}))
  expect([p.grade,p.retire,w.departures[t+2],w.departures[original]]).toEqual([6,original,[],[p.id]])
  w.t++;sanctionTick(s)
  expect([p.grade,p.seat,p.retire,w.departures[original]]).toEqual([7,office.id,original,[p.id]])
})
test('撤職後新級已過到齡日，次期才辦退休。退休後平反不再倒轉交接',()=>{
  const {s,p,w,t,office,fact}=sample('2024-02-01',false,7)
  p.sex='男';p.birth=t-61*24
  const original=p.retire=retireTick(p.birth,p.sex,p.grade,true),retired=w.totals.retired
  w.departures={[original]:[p.id]}
  const old=impose(s,sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000})],'原決定',{lines:['政務']}))
  expect([p.retire,w.departures[t+1],w.departures[original]]).toEqual([t+1,[p.id],[]])
  w.t++;sanctionTick(s)
  expect(p.departure).toEqual({at:t+1,reason:'退休'})
  expect(w.totals.retired).toBe(retired+1)
  w.t++
  correct(s,old,sanctions(s,p.id,[fact('澄清')],'復級',{review:old}))
  expect([p.grade,p.retire,p.seat,office.person,w.departures[original]]).toEqual([7,t+1,null,null,[]])
  expect(p.departure).toEqual({at:t+1,reason:'退休'})
})
test('換屆卸任半年內到齡不補缺，超過半年才可接指定的合適同級實缺',()=>{
  const {s,p,w,t,office}=sample()
  leave(w,p)
  p.awaitingPost={source:'換屆',from:t,former:office.id,grade:p.grade,restored:false,rotation:true}
  const slot=w.seats.find(a=>a.place===office.place&&a.grade===p.grade&&a.id!==office.id&&!a.party&&a.person!==null)!
  const actor=w.people[slot.person!]=structuredClone(w.people[slot.person!])
  leave(w,actor)
  slot.opening!.placement={person:p.id,until:t+1}
  w.t++
  p.retire=w.t+12
  expect(resumeOffice(s,p.id,slot.id)).toBe(false)
  p.retire++
  slot.opening!.placement.person=actor.id
  expect(resumeOffice(s,p.id,slot.id)).toBe(false)
  slot.opening!.placement.person=p.id
  expect(resumeOffice(s,p.id,slot.id)).toBe(true)
})
test('落位當期平反先留復級依據，再次期交接，不改零長度任期或覆寫原席後任',()=>{
  for(const occupied of [false,true]){
    const {s,p,w,t,office,fact}=sample()
    const initial=impose(s,sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000})],'撤職',{lines:['政務']}))
    const alternate=w.seats.find(a=>a.place===office.place&&a.grade===p.grade&&!a.party&&a.person!==null)!
    const actor=w.people[alternate.person!]=structuredClone(w.people[alternate.person!])
    w.t++;leave(w,actor);sanctionTick(s)
    expect(p.seat).toBe(alternate.id)
    if(occupied)office.opening!.contest={since:t} as NonNullable<typeof office.opening>['contest']
    const state=correct(s,initial,sanctions(s,p.id,[fact('澄清')],'復職',{review:initial}))
    expect(state.changes.join('')).toContain('復級')
    expect(checkPost(w,alternate)).toBeUndefined()
    sanctionTick(s)
    expect(p.seat).toBe(alternate.id)
    w.t++;sanctionTick(s)
    expect(alternate.person).toBeNull()
    expect(p.grade).toBe(office.grade)
    expect(p.terms[1]).toMatchObject({seat:alternate.id,from:t+1,to:t+2})
    if(occupied){
      expect(office.opening?.contest).toBeDefined()
      expect(p.awaitingPost).toMatchObject({restored:true,grade:office.grade})
    }else expect(p.seat).toBe(office.id)
  }
})
test.each([['1987-03-01',false],['1991-03-01',true],['2002-03-01',true]] as const)(
  '刑事交付執行後卸下實職，原制處分與單有羈押分開 %s %s',(date,party)=>{
    const {s,p,w,t,office,fact}=sample(date,party)
    const options={confessed:true,remorse:true},rows=[fact('利益交換',{proceeds:640000})]
    p.custody={source:'判刑',kind:'服刑',from:t,until:t+48}
    const before=sanctions(s,p.id,rows,'未判',options)
    expect(before.removal).toBe(false)
    const set=sanctions(s,p.id,rows,'已執行',{...options,verdict:'故意犯罪判刑'})
    expect(set.administration).toBe(before.administration)
    expect(set.dismissal).toBe(false)
    impose(s,set)
    expect(w.pending).toContain(office.id)
    expect(p.seat).toBeNull()
    expect(p.grade).toBe(office.grade)
    expect(mayServe(p,t)).toBe(false)
    w.t++;sanctionTick(s)
    expect(p.seat).toBeNull()
  })


test('組織免職與黨紀政務並列，限制不相加。交接當期先停權，任期仍有起訖',()=>{
  const {s,p,w,t,office,fact}=sample()
  p.terms[0].from=t
  const set=sanctions(s,p.id,[fact('失職',{grave:true,loss:9000})],'事故')
  expect(set.organization).toBe('免職')
  expect(set.remedies.some(a=>a.line==='組織')).toBe(true)
  impose(s,set)
  expect(mayLead(p,t+23)).toBe(false)
  expect(mayLead(p,t+24)).toBe(true)
  expect(mayServe(p,t)).toBe(false)
  expect(p.pendingRelease).toBeDefined()
  expect(checkPost(w,office)).toMatchObject({at:t,person:p.id})
  const release=p.pendingRelease
  delete p.pendingRelease
  expect(()=>checkPost(w,office)).toThrow('任職資格或職級不符')
  p.pendingRelease=release
  w.t++
  sanctionTick(s)
  expect(p.terms[0].to).toBe(t+1)
  expect(w.pending).toContain(office.id)
  expect(p.pendingRelease).toBeUndefined()
  expect(p.retire).toBeGreaterThan(w.t)
})

test('免職及到任當期停權都立即撤回代理，原補缺時程不變',()=>{
  for(const arrived of [false,true]){
    const {s,p,w,t,office,fact}=sample()
    if(arrived)p.terms[0].from=t
    const previous=w.people.find(q=>q.id!==p.id)!.id
    const opening={since:t-1,previous,agent:p.id,next:t+1,expires:t+5}
    const acting:Seat={...office,id:w.seats.length,key:office.key+'/代理測試',grade:3,person:null,opening:{...opening}}
    w.seats.push(acting)
    w.pending.push(acting.id)
    expect(holder(w,acting)).toBe(p)
    impose(s,sanctions(s,p.id,[fact('失職',{grave:true,loss:9000})],'事故'))
    expect(acting.opening).toEqual({...opening,agent:null})
    expect(w.pending).toContain(acting.id)
    expect(acting.person).toBeNull()
    expect(holder(w,acting)).toBeUndefined()
    expect(p.seat).toBe(arrived?office.id:null)
  }
})

test('到任同一期撤職，停權須能對回處分及移交佇列，次期舊任期必須結束',()=>{
  const {s,p,w,t,office,fact}=sample()
  p.terms[0].from=t
  expect(checkPost(w,office)).toBeUndefined()
  p.terms[0].predecessor=p.id
  expect(()=>checkPost(w,office)).toThrow('前任沒有同席交接紀錄')
  delete p.terms[0].predecessor
  p.grade--
  expect(()=>checkPost(w,office)).toThrow('任職資格或職級不符')
  p.grade++
  impose(s,sanctions(s,p.id,[fact('利益交換',{outcome:true,proceeds:50000})],'當期撤職',{lines:['政務']}))
  expect(p.grade).toBe(office.grade-1)
  const release=checkPost(w,office)!
  expect(release).toEqual({at:t,seat:office.id,person:p.id,term:0})
  expect(mayServe(p,t)).toBe(false)
  for(const change of [
    ()=>{p.pendingRelease!.source='別案'},()=>{p.terms[0].from--},()=>{p.restrictions=[]},
    ()=>{w.reassignments=[]},()=>{p.grade--},()=>{p.sanctionEffects![0].corrected=t}
  ]){
    const copy=structuredClone(p),queue=w.reassignments
    change()
    expect(()=>checkPost(w,office)).toThrow('交接當期停權與處分不符')
    Object.assign(p,copy);w.reassignments=queue
  }
  w.t++
  expect(()=>checkPost(w,office)).toThrow()
  expect(()=>checkRelease(w,release)).toThrow()
  sanctionTick(s)
  expect(p.terms[0].to).toBe(t+1)
  expect(()=>checkRelease(w,release)).not.toThrow()
  expect(office.person).toBeNull()
})

test('原處分撤銷，同一席位仍為空缺時另起任期，黨籍及錄用復權，既有交接歷史不改寫',()=>{
  const {s,p,w,t,office,fact}=sample()
  const old=impose(s,sanctions(s,p.id,[fact('利益交換',{proceeds:60000,conductAt:t-2})],'舊決定',{verdict:'故意犯罪判刑'}))
  const term=structuredClone(p.terms.at(-1))
  w.t+=24
  const next=sanctions(s,p.id,[fact('澄清')],'改判',{verdict:'無罪',review:old})
  const state=correct(s,old,next)
  expect(old.corrected).toBe(w.t)
  expect(state.changes.join('')).toContain('恢復名譽')
  expect(state.changes.join('')).toContain('返還')
  expect(p.terms[0]).toEqual(term)
  expect(p.terms.at(-1)).toMatchObject({seat:office.id,from:w.t})
  expect(mayServe(p,w.t)&&mayHold(p,w.t)&&mayVote(p,w.t)&&mayRecruit(p,w.t)).toBe(true)
  expect(mayServe(p,t)).toBe(false)
  expect(w.pending).not.toContain(office.id)
  expect(w.departures[p.retire]).toContain(p.id)
  expect(()=>correct(s,old,next)).toThrow()
})

test('更正時已有接班人，不移動現任。另案停職保留，解除後由相當職級空缺承接',()=>{
  const {s,p,w,t,office,fact}=sample()
  const old=impose(s,sanctions(s,p.id,[fact('收受',{conductAt:t-2})],'原判',{verdict:'剝奪政治權利'}))
  w.t++
  const successor=enroll(w,w.t,office)
  w.pending=w.pending.filter(id=>id!==office.id)
  p.restrictions!.push({scope:'履職',source:'獨立案件',from:t,until:t+6})
  const state=correct(s,old,sanctions(s,p.id,[fact('澄清')],'重核',{review:old}))
  expect(state.changes.join('')).toContain('待安排')
  expect(mayServe(p,w.t)).toBe(false)
  expect(office.person).toBe(successor.id)
  expect(resumeOffice(s,p.id,office.id)).toBe(false)
  const seat=w.seats.find(a=>a.place===office.place&&a.grade===p.grade&&a.id!==office.id&&!a.party&&a.person!==null)!
  const actor=w.people[seat.person!]=structuredClone(w.people[seat.person!])
  w.t=t+6
  leave(w,actor)
  sanctionTick(s)
  expect(p.seat).toBe(seat.id)
  expect(office.person).toBe(successor.id)
  expect(p.restrictions?.find(r=>r.source==='獨立案件')?.until).toBe(t+6)
})

test('申訴不得加重，拒絕前保持原狀。減輕時扣除已執行期間，恢復原薪級',()=>{
  const {s,p,w,t,fact}=sample()
  const old=impose(s,sanctions(s,p.id,[fact('利益交換',{proceeds:36000})],'原核',{lines:['政務']}))
  expect(payGrade(p,t)).toBe(p.grade-1)
  w.t+=6
  const worse=sanctions(s,p.id,[fact('利益交換',{proceeds:36000,outcome:true})],'加重',{lines:['政務'],review:old})
  const before=structuredClone([p,old])
  expect(()=>correct(s,old,worse)).toThrow()
  expect([p,old]).toEqual(before)
  const next=sanctions(s,p.id,[fact('收受',{proceeds:36000})],'減輕',{lines:['政務'],review:old})
  const updated=correct(s,old,next)
  w.t+=4
  const reviewed=correct(s,updated,sanctions(s,p.id,[fact('收受',{proceeds:36000})],'維持',{lines:['政務'],review:updated}))
  expect(reviewed.executedAt).toBe(t)
  expect(payGrade(p,w.t)).toBe(p.grade)
  expect(mayHold(p,t+11)).toBe(false)
  expect(mayHold(p,t+12)).toBe(true)
})

test.each(['1988-01-20','1988-01-21'])('依已核原件 %s 區分本期刑法版本，後報日期與其他當事人不可覆蓋',iso=>{
  const {s,p,fact,t,office}=sample('1988-01-31')
  s.book=newBook()
  s.cases=newCases()
  const day=civilDay(iso),person=officer(p.id),other=unit('經手人')
  record(s,{id:'原款',at:t,day,subject:p.id,actors:[person,other],kind:'利益款項',text:'原款。',
    payment:{from:other,to:person,cents:1200000}},[person,other])
  const report=civilDay('1988-01-25')
  record(s,{id:'另人收款',at:t,day:report,subject:p.id+1,actors:[other],kind:'利益款項',text:'他人收款。'},[other])
  record(s,{id:'正式舉報',at:t,day:report,subject:p.id,actors:[other],kind:'正式反映',text:'報告日期在後。',
    issue:'利益交換',links:['原款']},[other])
  const c=lodge(s,{fact:'正式舉報',at:t,subject:p.id,place:office.place,cause:'舉報',issue:'利益交換',mandatory:true})
  const row=fact('收受',{proceeds:1200000,facts:['原款','正式舉報','另人收款']})
  const {input}=criminalInput(s,c,p.id,[row],civilDay('1988-01-31'))
  expect(input.acts).toHaveLength(1)
  expect(input.acts[0].day).toBe(day)
  expect(input.acts[0].day>=civilDay('1988-01-21')).toBe(iso==='1988-01-21')
})
