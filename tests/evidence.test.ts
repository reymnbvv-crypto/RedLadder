import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {lodge,mergeFiles,type FileCase,type Origin} from '../packages/career/cases.ts'
import {progressDeals,propose,type Deal} from '../packages/career/deals.ts'
import {delegate,disclose,family,inform,known,officer,readFile,receive,record,relative,tenure,unit} from '../packages/career/events.ts'
import {originDeal} from '../packages/career/interests.ts'
import {admitOrigin,evidenceOptions,findings,investigate,relay,statement,submitProof,type Channel} from '../packages/career/evidence.ts'
import {contractor,medicalCost,reimburse,transfer} from '../packages/career/finance.ts'
import {start,step} from '../packages/career/game.ts'
import {resolveRequests,targets} from '../packages/career/influence.ts'
import type {Game} from '../packages/career/life.ts'
import {home,me,town} from '../packages/career/society.ts'
import {advanceWorks,canDirect,localTeam} from '../packages/career/works.ts'

let opening:string
beforeAll(()=>{
  const g=start({...defaults,year:1991,seed:323,scenario:'takeover'})
  step(g,{type:'choose',id:'ack'})
  opening=JSON.stringify(g)
},90000)
const fresh=():Game=>JSON.parse(opening)
const all:Channel[]=['查帳','談話','職權','現場','反證']
function check(g:Game,c:FileCase){
  for(const channel of all)investigate(g,c,channel)
  return findings(g,c)[0]
}
function request(g:Game,impersonate=false){
  const p=me(g),target=targets(g,p.id).find(r=>r.work===g.works.find(v=>v.player?.follow)!.id)!
  return propose(g,{actor:p.id,place:target.place,target,started:'家屬牽線',form:'代付',
    benefit:relative(p.id,'父親'),cents:medicalCost(g),demand:'先付款',impersonate})!
}
function answer(g:Game,d:Deal,reply:'yes'|'report'){
  g.w.t=d.next
  progressDeals(g)
  step(g,{type:'choose',id:'contact-'+d.id+'-'+reply})
  if(reply==='yes')step(g,{type:'deal',id:d.id,version:d.revision,mode:'履行'})
}
function inquiry(g:Game,fact:string,overrides:Partial<Origin>={}){
  const c=lodge(g,{subject:me(g).id,place:town(g),at:g.w.t,cause:'舉報',issue:'利益交換',mandatory:true,fact,...overrides})
  c.stage='初核'
  return c
}

test('跨期複核只復用往來位置，原件、索引、卷宗及世界改變都要讀取當前紀錄',()=>{
  const g=fresh(),d=request(g),o=inquiry(g,d.paid!,{deal:d.id}).origins[0]
  const snapshot=JSON.stringify(g)
  expect(originDeal(g,o)).toBe(d)
  expect(JSON.stringify(g)).toBe(snapshot)
  const copy=JSON.parse(snapshot) as Game
  const row=copy.deals.rows.find(r=>r.id===d.id)!
  row.at++
  expect(originDeal(copy,o)).toBe(row)
  expect(originDeal(copy,o)?.at).toBe(d.at+1)
  const another={...row,id:'另一筆往來'}
  copy.deals.rows.unshift(another)
  expect(originDeal(copy,o)).toBe(row)
  o.deal=another.id
  expect(originDeal(copy,o)).toBe(another)
  expect(originDeal(g,o)).toBeUndefined()
  o.deal=d.id
  expect(originDeal(g,o)).toBe(d)
  expect(JSON.stringify(g)).toBe(snapshot)
})

test('同源消息三次轉述仍是一份來源，受益、知情、簽辦和退還依機關實際取得的時間逐件認定',()=>{
  const g=fresh(),p=me(g),d=request(g),c=inquiry(g,d.paid!,{deal:d.id})
  const folder=g.book.files[c.id],original=Object.values(folder.pieces)[0]
  let prior=original.id
  for(const name of ['經辦','覆核','轉送']){
    const copy=relay(g,c,prior,unit(name))
    expect(folder.pieces[copy].via).toBe(prior)
    prior=copy
  }
  expect(new Set(Object.values(folder.pieces).map(e=>e.source))).toEqual(new Set([original.source]))
  expect(findings(g,c)[0]).toMatchObject({liability:'未證實',facts:[],proceeds:0})
  expect(investigate(g,c,'查帳')).toBe(1)
  const first=findings(g,c)[0]
  expect(first).toMatchObject({liability:'未證實',benefits:[d.benefit],facts:[d.paid],proceeds:0})
  expect(first.knownAt).toBeUndefined()
  expect(known(g,officer(p.id),d.paid!)).toEqual([])
  answer(g,d,'yes')
  expect(findings(g,c)[0]).toEqual(first)
  g.w.t++
  // 固定可取得知情、約定、職權、工程結果和退還材料的分支，仍按各原件形成時點逐件調查。
  g.w.seed=51
  investigate(g,c,'談話')
  expect(findings(g,c)[0]).toMatchObject({liability:'收受',proceeds:d.cents,knownAt:d.at+2})
  investigate(g,c,'職權')
  const second=findings(g,c)[0]
  expect(second).toMatchObject({liability:'利益交換',proceeds:d.cents,returned:0,
    intervention:d.intervention,disposition:d.disposition})
  expect(second.outcome).toBeUndefined()
  expect(second.references.find(e=>e.fact===d.paid)?.at).toBe(d.at)
  expect(second.references.find(e=>e.fact===d.intervention)?.at).toBe(g.w.t)
  const v=g.works[d.target.work!]
  g.w.t+=6;v.end=g.w.t;v.quality=-100;v.response='協調'
  advanceWorks(g);resolveRequests(g)
  expect(d.success).toBe(false)
  expect(findings(g,c)[0].outcome).toBeUndefined()
  investigate(g,c,'現場')
  expect(findings(g,c)[0]).toMatchObject({liability:'利益交換',outcome:false})
  home(g).cash=2*d.cents
  reimburse(g,d.paid!)
  expect(findings(g,c)[0].returned).toBe(0)
  investigate(g,c,'反證')
  expect(findings(g,c)[0]).toMatchObject({liability:'利益交換',proceeds:d.cents,returned:d.cents})
  for(const channel of all)expect(investigate(g,c,channel)).toBe(0)
  const before=JSON.stringify(folder)
  for(const mode of ['標準','寬鬆','寫實'] as const){
    g.w.difficulty=mode
    expect(check(g,c).proceeds).toBe(d.cents)
  }
  expect(JSON.stringify(folder)).toBe(before)
})

test('個人送件須先獲告知，事後知情不倒推收款時知情；矛盾陳述排除後留存核對依據',()=>{
  const g=fresh(),id=me(g).id,d=request(g)
  answer(g,d,'report')
  const c=inquiry(g,d.paid!,{deal:d.id,extra:[d.disclosed!,d.recused!]}),row=check(g,c)
  expect(row.liability).toBe('澄清')
  c.stage='核對'
  expect(evidenceOptions(g,c,id)).toEqual([])
  expect(()=>submitProof(g,c,id,d.paid!)).toThrow()
  disclose(g,c.id,row.pieces[0],officer(id))
  expect(evidenceOptions(g,c,id).some(o=>o.id===d.paid)).toBe(true)
  expect(()=>submitProof(g,c,id,'未曾取得的他人私帳')).toThrow()
  submitProof(g,c,id,d.paid!)
  expect(()=>submitProof(g,c,id,d.paid!)).toThrow()
  const early=statement(g,c,id,d.paid!,'不知情',d.at)
  const late=statement(g,c,id,d.paid!,'不知情',g.w.t)
  const checked=findings(g,c)[0]
  expect(checked.disputed).toEqual([late])
  expect(checked.excluded).toEqual([late])
  expect(checked.excluded).not.toContain(early)
  expect(g.book.files[c.id].pieces[late]).toBeDefined()
  c.stage='結案'
  expect(evidenceOptions(g,c,id)).toEqual([])
  c.reopening=true
  expect(evidenceOptions(g,c,id).length).toBeGreaterThan(0)
})

test('可驗證的借款不因財富或別人的行為成為個人收受；只授審理權者不得查帳',()=>{
  const g=fresh(),p=me(g),a=localTeam(g,town(g)).filter(b=>b.id!==p.id&&b.id!==g.w.spouse)
  transfer(g,{id:'loan',from:unit('信用社'),to:family(p.id),kind:'銀行借款',text:'借款原件',cents:50000})
  const c=inquiry(g,'loan',{issue:'來源核對'}),reviewer=a[0],investigator=a[1]
  delegate(g,c.id,reviewer.id,'審理',g.w.t+4)
  delegate(g,c.id,investigator.id,'調查',g.w.t+2)
  const before=JSON.stringify(g.book.files[c.id])
  expect(()=>investigate(g,c,'查帳',reviewer.id)).toThrow()
  expect(JSON.stringify(g.book.files[c.id])).toBe(before)
  expect(investigate(g,c,'查帳',investigator.id)).toBe(1)
  expect(readFile(g,c.id,reviewer.id).some(e=>e.text.includes('借款原件'))).toBe(true)
  expect(findings(g,c)[0]).toMatchObject({liability:'澄清',proceeds:0})
  g.w.t+=2
  expect(()=>investigate(g,c,'查帳',investigator.id)).toThrow()
  const d=request(g)
  answer(g,d,'yes')
  const unrelated=inquiry(g,d.paid!,{subject:a[2].id,deal:d.id})
  expect(check(g,unrelated)).toMatchObject({subject:a[2].id,liability:'澄清',proceeds:0})
})

test('實際職責、警報和未處置皆經核對才認定失職，地方數值不折算成現金損失',()=>{
  for(const path of ['未處置','已追蹤','尚無金額','僅事故']){
    const g=fresh(),p=me(g),actor=officer(p.id),work=g.works.find(v=>v.player?.follow)!.id
    const info={actors:[actor],subject:p.id,office:tenure(g.w,p),work,at:g.w.t}
    if(path==='已追蹤')record(g,{...info,id:'checked',kind:'工程追蹤',text:'已查核並安排修正。'})
    record(g,{...info,id:'incident',kind:'工程事故',text:'現場記錄。',links:path==='已追蹤'?['checked']:[],
      conduct:path==='僅事故'?{}:{role:'主管',noticeAt:g.w.t-1,omitted:true,loss:path==='尚無金額'?undefined:4200,grave:true}})
    const c=inquiry(g,'incident',{issue:'失職',work})
    investigate(g,c,'現場')
    const raw=findings(g,c)[0]
    expect(raw.liability).toBe(path==='僅事故'?'未證實':'失職')
    expect(raw.loss).toBe(path==='尚無金額'||path==='僅事故'?0:4200)
    if(path==='已追蹤'){
      expect(investigate(g,c,'反證')).toBe(1)
      expect(findings(g,c)[0]).toMatchObject({liability:'澄清',loss:0,grave:false})
    }
  }
})

test('壓案人另核當時任期，不能把原案金流轉成施壓者收入；任期錯誤的署名不得採認',()=>{
  const g=fresh(),d=request(g)
  answer(g,d,'yes')
  const other=localTeam(g,town(g)).find(x=>x.id!==d.actor)!
  const signed=tenure(g.w,other)!
  for(const correct of [true,false]){
    const id=correct?'pressure':'mismatch'
    record(g,{id,kind:'干預案件',subject:other.id,issue:'干預案件',at:g.w.t,conduct:{role:'施壓'},
      office:correct?signed:{...signed,from:signed.from-1},actors:[officer(other.id),unit('受理機關')],
      links:[d.paid!,d.intervention!],text:'施壓延後查核。'})
    const c=inquiry(g,id,{subject:other.id,issue:'干預案件'})
    const row=check(g,c)
    expect(row.proceeds).toBe(0)
    expect(row.facts).not.toContain(d.paid)
    expect(row.liability).toBe(correct?'干預案件':'未證實')
    expect(row.excluded.length).toBe(correct?0:1)
  }
})

test('正式更正只排除同一人、同一來源的指定原件，不改原帳和取得時間',()=>{
  const g=fresh(),d=request(g)
  answer(g,d,'yes')
  const c=inquiry(g,d.paid!,{deal:d.id,extra:[d.agreed!,d.intervention!]}),row=check(g,c)
  expect(row.liability).toBe('利益交換')
  const payment=JSON.stringify(g.book.facts[d.paid!]),original=row.references.find(r=>r.fact===d.paid)!
  g.w.t++
  const correction={kind:'更正',actors:[unit('核對機關')],links:[d.paid!],deal:d.id,
    at:g.w.t,conduct:{refutes:[d.paid!]},text:'該筆帳務不可採為本案的收款證明。'}
  record(g,{...correction,id:'another',subject:localTeam(g,town(g)).find(p=>p.id!==d.actor)!.id})
  record(g,{...correction,id:'correct',subject:d.actor})
  inquiry(g,'another',{deal:d.id})
  expect(check(g,c).liability).toBe('利益交換')
  inquiry(g,'correct',{deal:d.id})
  expect(findings(g,c)[0]).toMatchObject({liability:'利益交換',proceeds:d.cents})
  investigate(g,c,'反證')
  const changed=findings(g,c)[0]
  expect(changed.excluded).toContain(original.piece)
  expect(changed.proceeds).toBe(0)
  expect(changed.liability).not.toBe('利益交換')
  expect(g.book.files[c.id].pieces[original.piece].at).toBe(original.at)
  expect(JSON.stringify(g.book.facts[d.paid!])).toBe(payment)
})

test('同一獨立給付先遭抽查、次期補入反映，保留兩次收件只認列一筆收受',()=>{
  const g=fresh(),id=me(g).id,person=officer(id),payer=contractor(g).id
  transfer(g,{id:'funds',from:payer,to:person,benefit:person,cents:3200,kind:'利益款項',text:'企業付款。'})
  const c=inquiry(g,'funds',{issue:'違規收受',cause:'審計'})
  g.w.seed=8 // 本人就收款經過作證，後續反映只增列收件。
  expect(check(g,c)).toMatchObject({liability:'收受',proceeds:3200})
  g.w.t++
  record(g,{id:'complaint',at:g.w.t,kind:'正式反映',actors:[payer,unit('收件')],links:['funds'],text:'另附原收款憑證。'})
  const o:Origin={...c.origins[0],fact:'complaint',at:g.w.t,cause:'舉報'}
  c.origins.push(o)
  admitOrigin(g,c,o)
  check(g,c)
  expect(findings(g,c)).toHaveLength(1)
  expect(findings(g,c)[0]).toMatchObject({liability:'收受',proceeds:3200,facts:['funds']})
  expect(Object.values(g.book.files[c.id].pieces).filter(e=>e.evidence?.channel==='受理')).toHaveLength(2)
})

test('同案分別核對收款人和受託者。受託者婉拒或署名分開認定，均不算入他人的收款',()=>{
  for(const path of ['婉拒','有權簽辦','無權代簽']){
    const g=fresh(),p=me(g),v=g.works.find(v=>v.player?.follow)!,signed=path!=='婉拒'
    const b=localTeam(g,town(g)).find(x=>x.id!==p.id&&(path==='無權代簽'?x.grade===0:canDirect(g,v,x)))!
    const mine=officer(p.id),payer=contractor(g).id,actors=[mine,officer(b.id)],at=g.w.t
    transfer(g,{id:'benefit',from:payer,to:mine,benefit:mine,cents:20000,kind:'利益款項',text:'請託企業交付款項。'})
    record(g,{id:'pledge',kind:'達成約定',actors:[mine,payer],subject:p.id,at,text:'承諾代為關說。'},[mine,payer])
    record(g,{id:'lobby',kind:'關說',actors,subject:p.id,office:tenure(g.w,p),at,text:'轉請現任過問。',links:['pledge','benefit']},actors)
    record(g,{id:'reply',kind:signed?'簽辦':'婉拒關說',actors,subject:b.id,office:tenure(g.w,b),at,work:v.id,
      text:signed?'受託者署名。':'受託者婉拒。',links:['lobby']},actors)
    const c=inquiry(g,'reply')
    const another={...c.origins[0],subject:b.id}
    c.subjects.push(b.id);c.origins.push(another)
    admitOrigin(g,c,another)
    check(g,c)
    const [one,two]=findings(g,c)
    expect(one).toMatchObject({subject:p.id,liability:'利益交換',proceeds:20000})
    expect(two).toMatchObject({subject:b.id,liability:path==='無權代簽'?'未證實':signed?'失職':'澄清',proceeds:0,intervention:'lobby'})
    if(path==='無權代簽'){
      expect(two.disposition).toBeUndefined()
      expect(two.excluded.length).toBeGreaterThan(0)
    }else expect(two.disposition).toBe('reply')
  }
})

test('保留移入原卷的舊號與缺號，補件不碰撞，重複原件及同一人陳述只保留最早取得的引用',()=>{
  const g=fresh(),id=g.w.seats.find(s=>s.place===town(g)&&s.person!==null&&!s.party&&s.grade===0)!.person!
  const owner=officer(id),payer=contractor(g).id
  transfer(g,{id:'paid',from:payer,to:owner,benefit:owner,kind:'利益款項',text:'獨立付款。',cents:6000})
  const first=inquiry(g,'paid',{subject:id,issue:'違規收受'}),folder=g.book.files[first.id]
  const old=Object.values(folder.pieces)[0],kept=first.id+'/evidence/2'
  receive(g,first.id,{...old,id:kept,kind:'轉述',via:old.id})
  g.w.seed=8 // 同一份親歷陳述隨卷移入，另卷核對仍按原抽樣。
  const early=check(g,first)
  expect(early.knownAt,'應先取得 '+owner+' 本人的親歷陳述').toBe(g.w.t)
  expect(folder.pieces[kept].via).toBe(old.id)
  g.w.t++
  const second=lodge(g,{...first.origins[0],at:g.w.t,issue:'利益交換'},true)
  expect(first.designation??second.designation).toBeUndefined()
  second.stage='初核'
  expect(check(g,second).proceeds).toBe(6000)
  mergeFiles(g,second,first)
  const [only]=findings(g,second)
  expect(findings(g,second)).toHaveLength(1)
  expect(only.proceeds).toBe(6000)
  expect(only.references).toEqual(early.references)
  expect(g.book.files[second.id].pieces[kept]).toEqual(folder.pieces[kept])
})

test('僅有轉告與單方說法不證明本人同意。單方證言可列為矛盾，但不能取代本人知情原件',()=>{
  const g=fresh(),id=me(g).id,d=request(g),who=officer(id)
  inform(g,d.paid!,who,'告知','經他人轉述的說法。',unit('旁人'))
  const c=inquiry(g,d.paid!,{deal:d.id})
  record(g,{id:'claim',kind:'達成約定',text:'對方稱已同意。',at:g.w.t,subject:id,
    actors:[who,d.partner,d.benefit],links:[d.paid!]},[d.partner])
  c.origins[0].extra=['claim']
  const first=check(g,c)
  expect(first.liability).toBe('未證實')
  expect(first.knownAt).toBeUndefined()
  expect(first.facts).not.toContain('claim')
  c.stage='核對'
  disclose(g,c.id,first.pieces[0],who)
  expect(evidenceOptions(g,c,id)).toEqual([])
  inform(g,d.paid!,who,'告知','請託人持付款憑證來說明。'+g.book.facts[d.paid!].text,d.partner)
  const denial=statement(g,c,id,d.paid!,'不知情')
  const after=check(g,c)
  expect(after.disputed).toContain(denial)
  expect(after.excluded).not.toContain(denial)
  expect(after.proceeds).toBe(0)
})

test('親屬冒名、本人核對和默許依當時原件分列。親屬的私下表態不倒填本人知情或答應請託',()=>{
  const g=fresh(),p=me(g),d=request(g,true),c=inquiry(g,d.paid!,{deal:d.id})
  g.w.seed=55 // 分別調得親屬冒名、本人核對與默許三份材料。
  const first=check(g,c)
  expect(first.facts).toContain(d.impersonated)
  expect(first.reasons.join('')).toContain('借用本人名義')
  expect(first).toMatchObject({liability:'未證實',proceeds:0,benefits:[d.benefit]})
  expect(first.knownAt).toBeUndefined()
  expect(known(g,officer(p.id),d.impersonated!)).toEqual([])
  const paid=JSON.stringify(g.book.facts[d.paid!])
  g.w.t=d.next
  progressDeals(g)
  expect(known(g,officer(p.id),d.impersonated!)).toEqual([])
  step(g,{type:'choose',id:'contact-'+d.id+'-check'})
  expect(known(g,officer(p.id),d.impersonated!)[0]).toMatchObject({how:'告知',at:g.w.t})
  expect(findings(g,c)[0]).toEqual(first)
  const later=check(g,c)
  expect(later.facts).toContain(d.checked)
  expect(later).toMatchObject({liability:'未證實',knownAt:d.at+2,proceeds:0})
  g.w.t++
  step(g,{type:'deal',id:d.id,version:d.revision,mode:'默許'})
  expect(findings(g,c)[0]).toEqual(later)
  const kept=check(g,c)
  expect(kept.facts).toContain(d.tolerated)
  expect(kept.reasons.join('')).toContain('默許親屬保留利益')
  expect(kept).toMatchObject({liability:'未證實',knownAt:d.at+2,proceeds:0})
  expect(d.agreed).toBeUndefined()
  expect(kept.intervention).toBeUndefined()
  expect(JSON.stringify(g.book.facts[d.paid!])).toBe(paid)
})

test('僅有親屬單方聲稱或別人的核對紀錄，不列為本人知情或同意',()=>{
  const g=fresh(),d=request(g),c=inquiry(g,d.paid!,{deal:d.id}),at=g.w.t
  const who=officer(d.actor),other=relative(d.actor,'母親')
  record(g,{id:'self-claim',kind:'默許保留',subject:d.actor,deal:d.id,actors:[who,d.benefit],at,text:'家人稱對方同意。',links:[d.paid!]},[d.benefit])
  record(g,{id:'wrong-recipient',kind:'核對代付',subject:d.actor,deal:d.id,actors:[who,other],at,text:'另筆核對。',links:[d.paid!]},[who,other])
  d.links.push('self-claim','wrong-recipient')
  const row=check(g,c)
  expect(row.facts).not.toContain('self-claim')
  expect(row.knownAt).toBeUndefined()
  expect(row.reasons.join('')).not.toMatch(/默許親屬|找受益親屬/)
  expect(row.proceeds).toBe(0)
})

test('正式交接後的隱瞞紀錄可查同一人任前答覆，不能沿著附件拿家屬的整本帳或認定本人經營',()=>{
  for(const same of [true,false]){
    const g=fresh(),p=me(g),id=officer(p.id),at=g.w.t,prior=same?id:officer(p.id+1)
    const kin=relative(p.id,'手足'),payer=unit('委託人')
    record(g,{id:'private',at:at-2,kind:'親屬贈與',actors:[kin,payer],payment:{from:payer,to:kin,cents:500},text:'另筆親屬交易。'},[kin])
    record(g,{id:'before',at:at-1,kind:'任前取捨',actors:[prior],text:'已收到家業報表。',links:['private']},[prior])
    record(g,{id:'entry',at,kind:'利益衝突',subject:p.id,office:tenure(g.w,p),actors:[id],text:'交接後未報告。',links:['before']},[id])
    const c=inquiry(g,'entry',{issue:'利益衝突'}),r=check(g,c)
    expect(r.facts).toEqual(same?['entry','before']:[])
    expect(r.liability).toBe('未證實')
    expect(r.knownAt).toBe(same?at-1:undefined)
    expect(r.proceeds).toBe(0)
    expect(r.reasons.join('').includes('交接時未申報')).toBe(same)
    expect(Object.values(g.book.files[c.id].pieces).some(p=>p.fact==='private')).toBe(false)
  }
})

test('未列為被查人的介紹人、實際簽辦者或親屬受益者，不得以承辦授權自行調查該案',()=>{
  for(const role of ['介紹','署名','受益']){
    const g=fresh(),d=request(g),id=localTeam(g,town(g)).find(p=>p.id!==d.actor&&p.id!==g.w.spouse)!.id
    if(role==='介紹')d.broker=id
    if(role==='署名')d.signedBy=id
    if(role==='受益')d.benefit=relative(id,'母親')
    const c=inquiry(g,d.paid!,{deal:d.id})
    delegate(g,c.id,id,'調查',g.w.t+4)
    const before=JSON.stringify(g.book.files[c.id])
    expect(()=>investigate(g,c,'查帳',id)).toThrow()
    expect(JSON.stringify(g.book.files[c.id])).toBe(before)
  }
})

test('同一人同一反映所附兩項工程分別取得及認定，不吃掉第二個案由或引用別件損失',()=>{
  const g=fresh(),p=me(g),at=g.w.t,work=g.works.slice(0,2).map(v=>v.id)
  const links=work.map((id,i)=>{
    const fact='incident-'+i
    record(g,{id:fact,kind:'工程事故',subject:p.id,work:id,at,text:'事故原始記錄。',actors:[officer(p.id)],
      conduct:{role:'主責',omitted:true,noticeAt:at-1,loss:1000*(i+1)}})
    return fact
  })
  record(g,{id:'both',at,kind:'正式反映',subject:p.id,actors:[unit('受理機關')],text:'同函兩件。',links})
  const c=inquiry(g,'both',{issue:'失職',work:work[0]})
  expect(check(g,c)).toMatchObject({loss:1000,facts:[links[0]]})
  const additional={...c.origins[0],work:work[1]}
  c.origins.push(additional)
  admitOrigin(g,c,additional)
  check(g,c)
  expect(findings(g,c).map(f=>[f.loss,f.facts])).toEqual([[1000,[links[0]]],[2000,[links[1]]]])
})
