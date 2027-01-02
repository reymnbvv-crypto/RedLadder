import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {discloseTo,journal,lodge,notice,type FileCase,type Origin} from '../packages/career/cases.ts'
import {autonomousReply,defend,disputes,replySchema,type Ground,type Reply} from '../packages/career/defense.ts'
import {delegate,duty,inform,officer,record,relative,tenure,unit,withdraw} from '../packages/career/events.ts'
import {admitOrigin,findings,investigate} from '../packages/career/evidence.ts'
import {contractor,transfer} from '../packages/career/finance.ts'
import {start} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {me,town} from '../packages/career/society.ts'
import {firstDay} from '../packages/career/time.ts'
import {launch,localTeam,selectTopic} from '../packages/career/works.ts'

let opening:string
beforeAll(()=>{opening=JSON.stringify(start({...defaults,seed:229}))},30000)
const fresh=():Game=>JSON.parse(opening)
function inquiry(g:Game,fact:string,extras:Partial<Origin>={}){
  const c=lodge(g,{subject:me(g).id,place:town(g),at:g.w.t,cause:'舉報',issue:'違規收受',mandatory:true,fact,...extras})
  c.stage='初核'
  return c
}
function funds(g:Game,witness?:number){
  // 固定親歷者能在補查時作證的分支。查帳後仍須另行談話才能核實知情。
  g.w.seed=11
  const who=officer(me(g).id)
  transfer(g,{id:'payment',from:contractor(g).id,to:who,benefit:who,cents:1800,kind:'利益款項',
    text:'本人收取工程行款項。',witnesses:witness!==undefined?[officer(witness)]:[]})
  const c=inquiry(g,'payment')
  investigate(g,c,'查帳')
  c.stage='核對'
  return c
}
const options=(g:Game,c:FileCase,id=me(g).id)=>disputes(g,c,id).flatMap(d=>d.options.map(o=>o.reply))
function choice(g:Game,c:FileCase,ground:Ground){
  const result=options(g,c).find(a=>a.ground===ground)
  if(!result)throw Error('缺少申辯選項 '+ground)
  return result
}
function challenge(g:Game,c:FileCase,ground:Ground){return defend(g,c,me(g).id,choice(g,c,ground))}
const colleagues=(g:Game)=>localTeam(g,town(g)).filter(b=>b.id!==me(g).id&&b.id!==g.w.spouse)

test('閱卷職務與當事人取得材料分開，收到通知可一鍵表示無異議，拒絕假造的案由、人員或原件',()=>{
  const g=fresh(),id=me(g).id,c=funds(g)
  delegate(g,c.id,id,'審理',g.w.t+2)
  expect(disputes(g,c,id)).toEqual([])
  expect(autonomousReply(g,c,id)).toEqual([])
  const day=firstDay(g.w.t)+3
  notice(g,c,id,'核對','請就已收到的內容說明。',day)
  const q=choice(g,c,'無異議')
  expect(q).toEqual({ground:'無異議',group:'全案'})
  expect(JSON.stringify(disputes(g,c,id))).not.toContain('payment')
  const before=JSON.stringify(g.book)
  const invalid:Reply[]=[{ground:'不知情',group:'原件/payment',source:'payment'},
    {...q,source:'payment'},{...q,person:id},{...q,group:'其他'},{ground:'申請迴避',group:'全案',person:id}]
  for(const fake of invalid)expect(()=>defend(g,c,id,fake)).toThrow()
  expect(()=>defend(g,c,colleagues(g)[0].id,q)).toThrow()
  expect(()=>defend(g,structuredClone(c),id,q)).toThrow()
  expect(replySchema.safeParse({...q,exclude:1}).success).toBe(false)
  expect(defend(g,c,id,q)).toMatchObject({accepted:true,investigate:false,subject:id,day})
  for(const stage of ['受理','初核','立案','調查','批准','合併','結案','暫存'] as const){
    c.stage=stage
    expect(disputes(g,c,id)).toEqual([])
    expect(()=>defend(g,c,id,q)).toThrow()
  }
  expect(JSON.stringify(g.book)).toBe(before)
})

test('親歷收款後否認，機關補查本人當時知情並排除矛盾說法。重送不重複證詞或金額',()=>{
  const g=fresh(),id=me(g).id,c=funds(g)
  discloseTo(g,c,id)
  expect(findings(g,c)[0].liability).toBe('未證實')
  const original=JSON.stringify(g.book.facts)
  const result=challenge(g,c,'不知情')
  expect(result).toMatchObject({group:'原件/payment',accepted:false,investigate:true})
  expect(findings(g,c)[0]).toMatchObject({liability:'收受',proceeds:1800,knownAt:0})
  expect(findings(g,c)[0].excluded).toHaveLength(1)
  const count=Object.keys(g.book.files[c.id].pieces).length
  expect(challenge(g,c,'不知情')).toEqual(result)
  expect(Object.keys(g.book.files[c.id].pieces)).toHaveLength(count)
  expect(challenge(g,c,'承認')).toMatchObject({accepted:true,investigate:true})
  expect(findings(g,c)[0].proceeds).toBe(1800)
  expect(JSON.stringify(g.book.facts)).toBe(original)
})

test('親屬代付後才得知，可說明原收付時不知情，個人已知的時間和證言不倒推',()=>{
  const g=fresh(),id=me(g).id,payer=contractor(g).id,patient=relative(id,'父親')
  transfer(g,{id:'bill',from:payer,to:unit('醫院'),benefit:patient,cents:2400,kind:'第三方代付',text:'企業代付住院費。'})
  const c=inquiry(g,'bill')
  investigate(g,c,'查帳')
  g.w.t++
  inform(g,'bill',officer(id),'告知','有人代付住院費。',payer)
  c.stage='申辯'
  discloseTo(g,c,id)
  expect(options(g,c).some(q=>q.ground==='承認')).toBe(false)
  expect(challenge(g,c,'不知情').accepted).toBe(true)
  expect(findings(g,c)[0]).toMatchObject({liability:'未證實',proceeds:0,disputed:[],excluded:[]})
})

test('事先同意代付不證明付款當時已知履約，另有核實的親自確認才排除該項說法',()=>{
  for(const confirmed of [false,true]){
    const g=fresh(),id=me(g).id,who=officer(id),payer=contractor(g).id,patient=relative(id,'父親')
    record(g,{id:'agreement',kind:'達成約定',subject:id,at:g.w.t,actors:[who,payer,patient],
      text:'同意由企業日後為家人代付住院費。'},[who,payer])
    const paid=++g.w.t
    transfer(g,{id:'bill',from:payer,to:unit('醫院'),benefit:patient,cents:2400,kind:'第三方代付',
      links:['agreement'],text:'企業已將款項支付給醫院。'})
    if(confirmed)record(g,{id:'confirmation',kind:'知情',subject:id,at:g.w.t,actors:[who,payer],
      text:'當面核對該筆代付款項。',links:['bill']},[who,payer])
    g.w.t++
    inform(g,'bill',who,'告知','企業表示款項已付。',payer)
    // 兩卷均隨收據交付原約。只有第二卷另有當面確認的紀錄。
    const c=inquiry(g,'bill',{extra:confirmed?['agreement','confirmation']:['agreement']})
    investigate(g,c,'查帳')
    c.stage='核對'
    discloseTo(g,c,id)
    expect(challenge(g,c,'不知情').accepted).toBe(!confirmed)
    const row=findings(g,c)[0]
    expect(row.knownAt).toBe(confirmed?paid:undefined)
    expect(row.excluded).toHaveLength(confirmed?1:0)
    expect(row.facts).toContain('agreement')
    expect(row.proceeds).toBe(2400)
  }
})

test('同一爭點包含本人的收款及親屬的代付，知情證明、爭執和答覆仍按單據分開',()=>{
  const g=fresh(),id=me(g).id,payer=contractor(g).id,who=officer(id)
  transfer(g,{id:'cash',from:payer,to:who,cents:1500,kind:'利益款項',text:'本人經手一筆給付。'})
  transfer(g,{id:'bill',from:payer,to:unit('醫院'),benefit:relative(id,'父親'),cents:2400,
    kind:'第三方代付',text:'企業另為家人支付住院費。'})
  const c=inquiry(g,'cash',{extra:['bill']})
  investigate(g,c,'查帳')
  c.stage='核對'
  discloseTo(g,c,id)
  const replies=options(g,c).filter(a=>a.ground==='不知情')
  expect(replies).toHaveLength(2)
  for(const q of replies){
    const fact=g.book.files[c.id].pieces[q.source!].fact
    expect(defend(g,c,id,q).accepted).toBe(fact==='bill')
  }
  expect(findings(g,c)[0].proceeds).toBe(1500)
})

test('自主陳述優先交出本人掌握的退還憑證，核實後調整未退金額，保留原收款與個人責任',()=>{
  const g=fresh(),id=me(g).id,c=funds(g)
  investigate(g,c,'談話')
  discloseTo(g,c,id)
  g.w.t++
  const who=officer(id)
  transfer(g,{id:'payment-return',from:who,to:contractor(g).id,benefit:who,cents:800,
    kind:'退還款項',links:['payment'],text:'退還其中一部分款項。'})
  c.stage='審理'
  expect(findings(g,c)[0].returned).toBe(0)
  const [q]=autonomousReply(g,c,id)
  expect(q).toEqual({ground:'補充核實',source:'payment-return',group:'原件/payment'})
  expect(defend(g,c,id,q)).toMatchObject({accepted:true,investigate:true})
  expect(findings(g,c)[0]).toMatchObject({proceeds:1800,returned:800,liability:'收受'})
  const before=JSON.stringify(g.book)
  expect(()=>defend(g,c,id,q)).toThrow()
  expect(JSON.stringify(g.book)).toBe(before)
})

test('司法階段逐件核對行為時任期，署名不符者可指出矛盾，合法署名不因異議撤銷',()=>{
  for(const mismatch of [true,false]){
    const g=fresh(),p=me(g),office=tenure(g.w,p)!
    record(g,{id:'order',at:g.w.t,kind:'干預案件',actors:[officer(p.id),unit('受理機關')],subject:p.id,
      office:mismatch?{...office,from:office.from-1}:office,conduct:{role:'施壓'},text:'要求擱置調查。'})
    const c=inquiry(g,'order',{issue:'干預案件'})
    investigate(g,c,'職權')
    c.stage='司法'
    discloseTo(g,c,p.id)
    expect(disputes(g,c,p.id)[1].detail[0]).toContain('署名任期')
    if(mismatch)expect(autonomousReply(g,c,p.id)).toEqual([choice(g,c,'指出矛盾')])
    expect(challenge(g,c,'指出矛盾').accepted).toBe(mismatch)
    expect(challenge(g,c,'非本人職權').accepted).toBe(mismatch)
    expect(findings(g,c)[0].liability).toBe(mismatch?'未證實':'干預案件')
  }
})

test('核對署名時實際調取尚未核實的更正文件，排除指定原件，當事人不能藉此讀取未披露內容',()=>{
  const g=fresh(),p=me(g),office=tenure(g.w,p)!
  record(g,{id:'order',at:g.w.t,kind:'干預案件',actors:[officer(p.id),unit('受理機關')],subject:p.id,
    office,conduct:{role:'施壓'},text:'發函要求暫緩查核。'})
  record(g,{id:'revised',kind:'更正',at:g.w.t,actors:[unit('簽核機關')],subject:p.id,
    conduct:{refutes:['order']},text:'承辦人的內部更正紀錄。',links:['order']})
  const c=inquiry(g,'order',{issue:'干預案件',extra:['revised']})
  investigate(g,c,'職權')
  c.stage='核對'
  discloseTo(g,c,p.id)
  expect(findings(g,c)[0].liability).toBe('干預案件')
  const before=disputes(g,c,p.id)
  expect(challenge(g,c,'指出矛盾').accepted).toBe(true)
  expect(findings(g,c)[0]).toMatchObject({liability:'澄清',facts:['revised']})
  expect(disputes(g,c,p.id)).toEqual(before)
  expect(JSON.stringify(before)).not.toContain('revised')
})

test('當事人可要求機關核實不具名的承辦分工，有直接利害才撤回有效授權，其餘分工與卷證保留',()=>{
  const g=fresh(),[witness,other]=colleagues(g),c=funds(g,witness.id),id=me(g).id
  discloseTo(g,c,id)
  const menu=disputes(g,c,id)
  delegate(g,c.id,other.id,'審理',g.w.t+4)
  delegate(g,c.id,witness.id,'調查',g.w.t+3)
  expect(disputes(g,c,id)).toEqual(menu)
  const doc=g.book.files[c.id],before=JSON.stringify(doc.pieces)
  const r=challenge(g,c,'申請迴避')
  expect(r).toMatchObject({accepted:true,investigate:false,exclude:witness.id})
  expect(r.answer).not.toContain(witness.name)
  expect(duty(g,c.id,witness.id)).toBeUndefined()
  expect(duty(g,c.id,other.id)).toBe('審理')
  expect(doc.grants).toHaveLength(2)
  expect(challenge(g,c,'申請迴避').accepted).toBe(false)
  expect(JSON.stringify(doc.pieces)).toBe(before)
})

test('收到具名承辦通知後方能指定迴避，未獲授權者、授權已撤者均不能重送',()=>{
  const g=fresh(),[witness,other]=colleagues(g),c=funds(g,witness.id),id=me(g).id
  delegate(g,c.id,witness.id,'調查',g.w.t+3)
  discloseTo(g,c,id)
  const q:Reply={ground:'申請迴避',group:'全案',person:witness.id}
  expect(()=>defend(g,c,id,q)).toThrow()
  notice(g,c,id,'通知','請就'+witness.name+'出具的收據陳述。')
  expect(()=>defend(g,c,id,q)).toThrow()
  notice(g,c,id,'承辦分工','本件由'+witness.name+'承辦。')
  expect(options(g,c)).toContainEqual(q)
  expect(()=>defend(g,c,id,{...q,person:other.id})).toThrow()
  expect(defend(g,c,id,q)).toMatchObject({accepted:true,exclude:witness.id})
  expect(()=>defend(g,c,id,q)).toThrow()
})

test('全案迴避逐人同時查家庭、跨角色、多人施壓，無關承辦繼續，通知不洩漏未具名者',()=>{
  const g=fresh(),[spouse,head,first,second,other]=colleagues(g),c=funds(g),p=me(g)
  discloseTo(g,c,p.id)
  for(const q of [spouse,head,first,second,other])delegate(g,c.id,q.id,'調查',g.w.t+3)
  withdraw(g,c.id,head.id)
  delegate(g,c.id,head.id,'批准',g.w.t+3)
  const family=g.families[spouse.id]
  family.spouse={id:'配偶',name:p.name,from:g.w.t,job:'幹部',rate:0,reserve:0,resume:g.w.t,mobile:false,officer:p.id}
  for(const q of [first,second])journal(g,c,'施壓','干預本案',q.id)
  const answer=challenge(g,c,'申請迴避')
  expect(answer.accepted).toBe(true)
  for(const q of [spouse,head,first,second]){
    expect(answer.answer).not.toContain(q.name)
    expect(duty(g,c.id,q.id)).toBeUndefined()
    expect(c.team?.excluded).toContain(q.id)
  }
  expect(duty(g,c.id,other.id)).toBe('調查')
  expect(challenge(g,c,'申請迴避').accepted).toBe(false)
})

test('同名承辦人不能從一則具名通知辨識個人編號，仍能交由機關逐人查核及迴避',()=>{
  const g=fresh(),[witness,other]=colleagues(g),c=funds(g,witness.id),id=me(g).id
  other.name=witness.name
  delegate(g,c.id,other.id,'調查',g.w.t+4)
  delegate(g,c.id,witness.id,'調查',g.w.t+4)
  notice(g,c,id,'承辦分工','本件由'+witness.name+'承辦。')
  expect(options(g,c).some(q=>q.person!==undefined)).toBe(false)
  expect(challenge(g,c,'申請迴避')).toMatchObject({accepted:true,exclude:witness.id})
  expect(duty(g,c.id,other.id)).toBe('調查')
})

test('同卷多人只取得本人爭點，其他人通知、陳述選項或自述均不能替用',()=>{
  const g=fresh(),id=me(g).id,c=funds(g),other=colleagues(g)[0]
  record(g,{id:'private',at:g.w.t,kind:'干預案件',actors:[officer(other.id),unit('受理機關')],subject:other.id,
    office:tenure(g.w,other),conduct:{role:'施壓'},text:'另一人的未公開原件。'})
  const o:Origin={...c.origins[0],fact:'private',subject:other.id,issue:'干預案件'}
  c.origins.push(o);c.subjects.push(other.id)
  admitOrigin(g,c,o)
  investigate(g,c,'職權')
  discloseTo(g,c,other.id)
  notice(g,c,other.id,'核對','請查閱所附原件。')
  expect(disputes(g,c,id)).toEqual([])
  discloseTo(g,c,id)
  expect(JSON.stringify(disputes(g,c,id))).not.toContain('private')
  expect(JSON.stringify(disputes(g,c,other.id))).not.toContain('payment')
  const q=options(g,c,other.id).find(a=>a.ground==='指出矛盾')!
  const before=JSON.stringify(g.book)
  expect(()=>defend(g,c,id,q)).toThrow()
  expect(JSON.stringify(g.book)).toBe(before)
  expect(findings(g,c).find(row=>row.subject===id)?.liability).toBe('未證實')
  defend(g,c,other.id,q)
  expect(findings(g,c).find(row=>row.subject===id)?.liability).toBe('未證實')
  challenge(g,c,'不知情')
  expect(findings(g,c).find(row=>row.subject===id)?.liability).toBe('收受')
})

test('工程事故補查已處置的紀錄後調整個人責任與損失，單憑否認無法免責',()=>{
  for(const followed of [false,true]){
    const g=fresh(),place=town(g),p=colleagues(g)[0],who=officer(p.id)
    const work=launch(g,place,selectTopic(g,place,p)!,p,1).id
    const base={actors:[who],subject:p.id,office:tenure(g.w,p),work,at:g.w.t}
    if(followed)record(g,{...base,id:'follow',kind:'工程追蹤',text:'督促施工單位整改。'},[who])
    record(g,{...base,id:'incident',kind:'工程事故',text:'未按時報告警情。',links:followed?['follow']:[],
      conduct:{role:'原議',noticeAt:g.w.t,omitted:true,loss:4200,grave:true}})
    const c=inquiry(g,'incident',{issue:'失職',subject:p.id,work})
    investigate(g,c,'現場')
    c.stage='申辯'
    discloseTo(g,c,p.id)
    expect(findings(g,c)[0]).toMatchObject({liability:'失職',grave:true,loss:4200})
    if(followed)expect(autonomousReply(g,c,p.id)[0]).toMatchObject({ground:'補充核實',source:'follow'})
    const q=options(g,c,p.id).find(a=>a.ground==='無因果')!
    expect(defend(g,c,p.id,q).accepted).toBe(followed)
    expect(findings(g,c)[0]).toMatchObject(followed?{liability:'澄清',grave:false,loss:0}:{liability:'失職',loss:4200})
  }
})

test('人格及本人已知事實影響自主回答，反覆查閱不改變選擇',()=>{
  const g=fresh(),p=me(g),c=funds(g)
  discloseTo(g,c,p.id)
  const before=JSON.stringify(g.book)
  p.integrity=100;p.ambition=0
  expect(autonomousReply(g,c,p.id)).toEqual([choice(g,c,'承認')])
  p.integrity=0;p.ambition=100
  expect(autonomousReply(g,c,p.id)).toEqual([choice(g,c,'不知情')])
  expect(autonomousReply(g,c,p.id)).toEqual([choice(g,c,'不知情')])
  expect(JSON.stringify(g.book)).toBe(before)
})
