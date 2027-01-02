import {expect,test} from 'vitest'
import {defaults,type Fact,type Option} from '../packages/career/api.ts'
import {estimate,familyView,household,maintenance,monthlyTravel,payFor,rates,settle,spend,willing} from '../packages/career/family.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {careWarning,familyTick,offerFacts,transferOptions} from '../packages/career/household.ts'
import type {Game} from '../packages/career/life.ts'
import {conflicts,conflictsInPost} from '../packages/career/officials.ts'
import {home,me,town} from '../packages/career/society.ts'

const request=(g:Game,id:string)=>step(g,{type:'spend',id})
const choose=(g:Game,id:string)=>step(g,{type:'choose',id})
const replay=(g:Game):Game=>JSON.parse(JSON.stringify(g))
function until(g:Game,t:number){
  while(g.w.t<t||pending(g)){
    const d=pending(g)
    if(d)choose(g,d.options.find(o=>!o.disabled)!.id)
    else step(g,{type:'advance',ticks:t-g.w.t})
  }
}
const member={id:9,grade:0,birth:-530,entered:0}
test('周轉壓力有上限，清償後不再引發財務危機，家庭失約仍須履行承諾來修復',()=>{
  const g=start({...defaults,married:true}),f=home(g),a=f.arrangement!
  a.misses=1;a.trust=42
  for(let i=0;i<12;i++)payFor(f,0,rates(0)[0],'看護',0,'父母')
  expect(f.pressure).toBe(6)
  familyTick(g,town(g))
  expect(pending(g)?.title).toBe('下個月的錢從哪裡來')
  choose(g,'house-save')
  f.pressure=118;f.debt=100;f.unpaid=0;f.cash=30000
  a.relief=0
  settle(me(g),f,1,town(g),g.w.seed,true,true)
  expect([f.debt,f.pressure]).toEqual([0,0])
  expect([a.misses,a.trust]).toEqual([1,42])
  f.pressure=118
  familyTick(g,town(g))
  expect(pending(g)).toBeNull()
})
test('季末前顯示剩餘時段與失約風險，非探親日不誤報',()=>{
  const g=start({...defaults,married:true}),f=home(g)
  f.home=town(g)+1;f.arrangement!.visits=true
  g.w.t=3
  expect(careWarning(g)).toBe('')
  g.w.t=4;g.visits=[1,2]
  expect(careWarning(g)).toContain('再接洽一次')
  g.visits.push(3)
  expect(careWarning(g)).toContain('無法依約探親')
})

let marriedOpening:string
function familyBranch():Game{
  marriedOpening??=JSON.stringify(start({...defaults,married:true,spouseType:'一般'}))
  return JSON.parse(marriedOpening)
}
// 以同一份家庭前史比對收件前後的拘束。直接送出原選項，不依賴畫面隱藏按鈕。
for(const timing of ['收件前','收件後'])test.each([
  {topic:'入學接送',blocked:['school-care'],alternative:'school-leave'},
  {topic:'兩地陪伴',blocked:['distance-care'],alternative:'distance-wait'},
  {topic:'家庭和解',blocked:['house-repair'],alternative:'share-need'},
  {topic:'配偶提出分開生活',blocked:['house-repair'],alternative:''},
  {topic:'季末探親',blocked:['apart'],alternative:'semester'},
  {topic:'長輩照護',blocked:['care','care-pair'],alternative:'nurse'}
])(timing+'受拘束，不能親自承諾「$topic」，現金不足仍可答覆',({topic,blocked,alternative})=>{
  const g=familyBranch(),p=me(g),f=home(g),a=f.arrangement!,t=g.w.t
  f.cash=0
  if(topic==='入學接送')f.children=[t-6*24]
  if(topic==='家庭和解')a.misses=2
  if(topic==='配偶提出分開生活')a.misses=3
  if(topic==='兩地陪伴'||topic==='季末探親'){
    f.home=town(g)+1
    if(topic==='兩地陪伴')f.apart=24
    else a.review=t
  }
  if(topic==='長輩照護'){f.nextCare=t;f.spouse!.stage='顧家'}
  const confine=()=>{p.custody={from:t,until:t+24,kind:'在押',source:'拘束通知'}}
  if(timing==='收件前')confine()
  familyTick(g,town(g))
  const enabled=()=>pending(g)!.options.filter(o=>!o.disabled).map(o=>o.id)
  expect(pending(g)?.kind).toBe('家事')
  if(timing==='收件後'){
    expect(enabled()).toEqual(expect.arrayContaining(blocked))
    confine()
  }
  if(topic==='入學接送')expect(enabled()).not.toContain('school-help-6')
  if(topic==='季末探親')expect(enabled()).not.toContain('move')
  for(const id of blocked){
    const before=JSON.stringify(g)
    expect.soft(enabled()).not.toContain(id)
    expect(()=>choose(g,id)).toThrow()
    expect(JSON.stringify(g)===before).toBe(true)
  }
  const reply=alternative||enabled().find(id=>!id.startsWith('divorce-'))
  expect(enabled()).toContain(reply)
  choose(g,reply!)
  expect(pending(g)).toBeNull()
  expect(f.spouse).not.toBeNull()
  expect([a.repair,g.promise,a.visits]).toEqual([-1,-1,false])
  if(topic==='長輩照護')expect(f.major.at(-1)?.reason).toBe('聘請看護')
})

test('原有季末探親在拘束期間不收交通費、不記失約，解禁後按原約繼續',()=>{
  const g=familyBranch(),p=me(g),f=home(g),a=f.arrangement!
  g.nextWork=30
  until(g,4)
  f.home=town(g)+1
  f.cash=20*rates(4)[0]
  a.visits=true
  const travel=(t:number)=>estimate(p,f,t,town(g)).travel
  expect(travel(5)).toBe(monthlyTravel(5))
  expect(careWarning(g)).toContain('季末探親')
  p.custody={kind:'服刑',from:4,until:6,source:'執行通知'}
  expect(careWarning(g)).toBe('')
  expect.soft(travel(5)).toBe(0)
  // 同筆收支改用未約定探親的家庭作對照，避免試算與月結同時多扣卻互相比對通過。
  const {expenses}=estimate(p,{...f,arrangement:{...a,visits:false}},5,town(g))
  const misses=a.misses,care=g.care
  until(g,5)
  expect.soft(f.monthly.at(-1)?.[2]).toBe(expenses)
  expect.soft([g.care,a.misses]).toEqual([care,misses])
  until(g,10)
  expect(travel(11)).toBe(monthlyTravel(11))
  expect(careWarning(g)).toContain('季末探親')
  until(g,11)
  expect([g.care,a.misses]).toEqual([care+1,misses])
})

test('分帳後兩戶的月結與年結含扶養費及債務移轉，已成年子女教育費另在協議揭露',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'}),id=g.w.spouse!
  const f=home(g),other=g.families[id]
  f.childDue=-1;f.children=[-20*24,0];f.debt=6000;f.unpaid=500;f.cash=10001
  const opening=[f,other].map(h=>({cash:h.cash,debt:h.debt}))
  request(g,'separate')
  expect(pending(g)?.body).toContain('仍由本人負擔教育費至各滿 22 歲')
  choose(g,'divorce-away')
  expect(f.children).toEqual([-20*24])
  expect(familyView(me(g),f,0,town(g)).children).toContain('本戶負擔教育費')
  until(g,25)
  for(const [k,h] of [f,other].entries()){
    const rows=h.monthly.filter(([t])=>t>=0)
    expect(rows.length).toBe(13)
    for(const entries of [rows,h.annual.filter(([t])=>t>=0)]){
      let {cash,debt}=opening[k]
      expect(entries[0][9]).toBe(k===0?-3600:3600)
      for(const [,i,o,c,d,borrow,paid,,,transfer] of entries){
        cash+=i+borrow-o
        debt+=borrow-paid+transfer
        expect([cash,debt]).toEqual([c,d])
      }
    }
  }
  const ex=f.arrangement!.previous[0]
  expect(ex.received).toBe(12*672+747)
  expect(familyView(me(g),f,25,town(g)).ledger.some(row=>row.text.includes('轉出債務 36.00 元'))).toBe(true)
})
test('購房借款只撥一次，年結後同日支出回補當年，月帳及次年可逐分對帳',()=>{
  const t=456,base=rates(t)[0],initial=30*base
  const f=household(member,0,t,99,defaults)
  f.cash=initial
  spend(f,t,'home',0)
  const down=Math.round(42*base*.30)
  expect(f.cash).toBe(initial-down)
  for(let n=t+1;n<=t+23;n+=2)settle(member,f,n,0,99,true,true)
  const old=f.cash
  spend(f,t+23,'parents',0)
  expect(f.cash).toBe(old-rates(t)[1])
  const [,i,o,c,d,finance,paid,price]=f.annual[0]
  expect([finance,price,d]).toEqual([42*base-down,42*base,42*base-down-paid])
  expect(initial+i+finance-o).toBe(c)
  expect(f.monthly.at(-1)![3]).toBe(f.cash)
  expect(f.out).toBe(0)
  for(let n=t+25;n<=t+47;n+=2)settle(member,f,n,0,99,true,true)
  let cash=initial,debt=0
  for(const [,inflow,outflow,balance,owing,loan,repay] of f.monthly){
    cash+=inflow+loan-outflow;debt+=loan-repay
    expect([cash,debt]).toEqual([balance,owing])
  }
  expect([cash,debt]).toEqual([f.cash,f.debt])
  expect(f.annual[1][5]).toBe(0)
})
test('無力支付時先受周轉額度限制，留存未付款，收入恢復後優先補繳',()=>{
  const f=household(member,0,0,1,defaults)
  const base=rates(0)[0]
  payFor(f,0,8*base,'看護',0,'父母')
  expect([f.cash,f.debt,f.unpaid]).toEqual([0,6*base,base])
  const projection=estimate(member,f,1,0)
  expect(projection.arrears).toBeGreaterThan(0)
  expect(projection.loan).toBe(0)
  settle(member,f,1,0,1,true,true)
  expect(f.unpaid).toBe(base-projection.arrears)
  expect(f.monthly[0][2]).toBe(7*base+projection.expenses)
})
test('幹部配偶沿用現職人物及任期，夫妻薪資只計一次，無法透過隨遷更換配偶職務',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'})
  const f=home(g),id=g.w.spouse!,q=g.w.people[id],other=g.families[id]
  expect(f.spouse!.name).toBe(q.name)
  expect(other.spouse!.officer).toBe(g.w.player)
  expect(conflicts(g.w,g.w.player!,id)).toBe(true)
  expect(conflictsInPost(g.w,g.w.seats[q.seat!],g.w.seats[me(g).seat!],0)).toBe(false)
  expect(familyView(me(g),f,0,town(g)).spouseId).toBe(q.id)
  const cash=()=>f.cash+f.arrangement!.own+other.cash
  const m=estimate(me(g),f,1,town(g)),old=cash()
  until(g,1)
  expect(cash()-old).toBe(m.pay+m.spouse-m.expenses)
  expect(f.spouse!.reserve).toBe(other.cash)
  expect(willing(f,1)).toBe(false)
  expect(()=>request(g,'move')).toThrow()
  request(g,'split');choose(g,'share-need')
  until(g,3)
  expect(other.contributions!.shared).toBe(estimate(me(g),f,3,town(g)).shared)
})
test('離婚可選擇照顧方，財產債務守恆，前配偶繼續任職，重讀再婚後扶養費仍逐月相符',()=>{
  const g=start({...defaults,married:true,spouseType:'幹部'})
  const id=g.w.spouse!,terms=structuredClone(g.w.people[id].terms),f=home(g)
  f.childDue=-1;f.children.push(0);f.assets=12000;f.debt=2301;f.unpaid=701;f.cash=10001
  const total=(s:Game)=>[home(s),s.families[id]].reduce((sum,h)=>sum+h.cash+h.assets-h.debt-(h.unpaid??0),0)
  const opening=total(g)
  request(g,'separate')
  const b=replay(g)
  choose(g,'divorce-away');choose(b,'divorce-keep')
  for(const branch of [g,b]){
    expect(total(branch)).toBe(opening)
    expect(branch.w.spouse).toBeUndefined()
    expect(branch.w.people[id].terms).toEqual(terms)
    expect([...home(branch).children,...branch.families[id].children]).toEqual([0])
    expect(branch.families[id].spouse).toBeNull()
    until(branch,12)
    request(branch,'match');choose(branch,'marry')
    expect(home(branch).spouse!.officer).toBeUndefined()
    until(branch,15)
  }
  const due=maintenance(f.arrangement!.previous[0],15)
  expect(f.arrangement!.previous[0].received).toBe(8*due)
  expect(home(b).arrangement!.previous[0].paid).toBe(8*due)
  expect(estimate(me(g),f,15,town(g)).outgoing).toBe(due)
  expect(estimate(me(b),home(b),15,town(b)).incoming).toBe(due)
  expect(estimate(me(g),f,18*24,town(g)).outgoing).toBe(0)
  expect(familyView(me(g),f,15,town(g)).children).toContain(g.w.people[id].name)
})
test('自行結識只在同意後成家，重讀保留介紹信。未婚可選停止安排',()=>{
  const g=start(defaults)
  request(g,'match')
  const b=replay(g),choice=pending(g)!.options.find(o=>o.id.startsWith('marry-officer-'))!
  choose(g,choice.id);choose(b,'stay-single')
  expect(home(g).spouse!.officer).toBe(Number(choice.id.split('-').at(-1)))
  expect(home(b).spouse).toBeNull()
  expect(home(b).nextMarriage).toBe(-1)
})
test('同地平調不重問分居，跨地先看房租、搬遷與配偶意願。失約和履約產生不同結果',()=>{
  const g=start({...defaults,married:true}),f=home(g)
  f.spouse!.mobile=true
  const options:Option[]=[{id:'ack',title:'辦理交接',detail:''}],facts:Fact[]=[]
  offerFacts(g,1,0,facts)
  expect(facts.map(o=>o.label)).toEqual(expect.arrayContaining(['異地居住月費','一次搬遷費','配偶意向']))
  f.home=1
  transferOptions(g,0,options,[])
  expect(options.map(o=>o.id)).toEqual(['ack'])
  transferOptions(g,2,options,[])
  expect(options.map(o=>o.id)).toContain('semester')
  f.home=0
  request(g,'together');choose(g,'house-repair')
  const b=replay(g)
  b.w.difficulty='寫實'
  until(g,12);until(b,12)
  expect(f.arrangement!.trust).toBeGreaterThan(home(b).arrangement!.trust)
  expect(home(b).arrangement!.misses).toBe(1)
  expect(f.arrangement!.careAt).toBe(6)
  expect(f.changes.at(-1)![1]).toContain('依約')
})
