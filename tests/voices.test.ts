import {expect,test} from 'vitest'
import {defaults,type Decision} from '../packages/career/api.ts'
import {start,step,pending} from '../packages/career/game.ts'
import {me,town} from '../packages/career/society.ts'
import {scheduleEvents} from '../packages/career/life.ts'
import {voiced,readVoices} from '../packages/career/voices.ts'
import data from '../data/scenarios/careerVoices.json' with {type:'json'}

const origin={...defaults,married:true,party:true}
const reply=(id:string)=>({type:'choose' as const,id})
const pass=(ticks=24)=>({type:'advance' as const,ticks})
const one=(id:string,kind='利益往來'):Decision=>({
  kind,title:'公務',body:'原始案情',facts:[],options:[{id,title:'選擇',detail:'後果'}]})
const sample=data.rows[0]
test('選文資料檢查版本、編號、日期、適用身分、可用行動與可見欄位',()=>{
  const load=(...rows:unknown[])=>readVoices({version:1,rows})
  expect(()=>readVoices({version:2,rows:[]})).toThrow()
  expect(()=>load(sample,sample)).toThrow()
  for(const changes of [{to:1978},{from:2000},{action:'定罪'},{action:'救援'},{role:'現任'},
    {line:'借款 {私帳}'},{requires:['私帳']},{line:'{來訪人}'},{source:'人物傳記'},{extra:true}])
    expect(()=>load({...sample,...changes})).toThrow()
})
test('換文、缺文及地區覆蓋不增減行動，也不把未交付的材料帶入談話',()=>{
  const d=one('accept','組織徵詢'),before=structuredClone(d)
  const base=voiced(d,0,'ah-a')!
  expect(base.voice?.id).toBe('post-local')
  expect(voiced(d,900,'ah-a')?.voice?.id).toBe('post-record')
  const local={...sample,region:'ah-a',line:'請確認交接。',id:'local-letter'}
  const data=readVoices({version:1,rows:[sample,local]})
  expect(voiced(d,0,'ah-a',data)?.voice?.line).toBe(local.line)
  expect(voiced(d,0,'fj-b',data)).toEqual(base)
  expect(voiced(d,0,'ah-a',readVoices({version:1,rows:[]}))).toBe(d)
  expect(d).toEqual(before)
  expect(base.options).toEqual(d.options)
  const past=one('correct','舊案')
  expect(voiced(past,300,'fj-b')).toBe(past)
  past.facts.push({key:'origin',label:'前一任地方',value:'舊縣'})
  expect(voiced(past,300,'fj-b')?.voice?.line).toContain('舊縣')
  past.options[0].disabled='本期精力不足'
  expect(voiced(past,300,'fj-b')).toBe(past)
  for(const [action,scene] of [['check','deal-after'],['yes','deal-b'],['decline','deal-post']])
    expect(voiced(one('contact-x-'+action),360,'ah-a')?.voice?.id).toBe(scene)
  for(const [action,scene] of [['maintain','return-check'],['rescue','return-save'],['sendcopy','return-prior']])
    expect(voiced(one(action+'-12','舊案回訪'),360,'ah-a')?.voice?.id).toBe(scene)
  expect(voiced(one('interest-file','組織徵詢'),360,'ah-a')?.voice?.id).toBe('post-conflict')
  expect(voiced(one('notice-expired-contact-x-yes'),360,'ah-a')?.voice).toBeUndefined()
})
test('普通開局先安排家人再借調，保留期間、舊職及原有意願。退出另計半年',()=>{
  const g=start(origin)
  step(g,pass())
  step(g,reply(pending(g)!.options[0].id))
  step(g,pass())
  const o=g.w.offer!,p=me(g),old=p.seat,t=g.w.t
  expect(o.kind).toBe('借調')
  const proposal=pending(g)!
  expect(proposal.options.map(v=>v.id)).toContain('postpone')
  expect(proposal.options.map(v=>v.id)).not.toContain('province')
  const other=JSON.parse(JSON.stringify(g)) as typeof g
  step(other,reply('defer'))
  expect(other.w.nextOffer).toBe(t+12)
  expect(other.w.pendingTour).toBeUndefined()
  const saved=JSON.parse(JSON.stringify(g)) as typeof g
  for(const s of [saved,g]){
    const d=voiced(pending(s),s.w.t,'ah')
    expect(d?.voice?.channel).toBe('談話')
    step(s,reply('postpone'))
    expect(s.w.pendingTour).toMatchObject({start:o.start+2,until:o.until!+2})
    step(s,pass(2))
    expect(me(s).assignment).toBeUndefined()
    step(s,pass(2))
    expect(me(s).assignment).toMatchObject({seat:o.seat,from:o.start+2,until:o.until!+2})
    expect(me(s).seat).toBe(old)
  }
  expect(JSON.stringify(saved)===JSON.stringify(g)).toBe(true)
},30000)
test('同一徵詢在照護承諾下可延後，已確定的地域意願不重問，不可延至到齡後',()=>{
  const g=start({...origin,married:false})
  step(g,pass())
  step(g,reply(pending(g)!.options[0].id))
  step(g,pass())
  const o=g.w.offer!
  expect(o.kind).toBe('借調')
  g.promise=g.w.t+10
  g.w.deferred={place:town(g),scope:'province',until:g.w.t+6}
  const d=pending(g)!
  expect(d.facts.some(f=>f.label==='原有意願')).toBe(true)
  expect(voiced(d,g.w.t,'ah')?.voice?.id).toBe('post-care')
  me(g).retire=o.until!+1
  expect(pending(g)?.options.some(o=>o.id==='postpone')).toBe(false)
  expect(()=>step(g,reply('postpone'))).toThrow('已失效')
  expect(g.w.offer).toBe(o)
},30000)
test('原任期答覆附原件，現任方可投入原單位資源。離任不繞過責任',()=>{
  const g=start(origin)
  step(g,pass())
  step(g,reply(pending(g)!.options[0].id))
  const v=g.projects[0]
  g.w.t=v.due
  g.nextWork=g.partyReview=v.due+1
  v.capacity=-1000
  const left=structuredClone(g),former=me(left)
  left.w.seats[former.seat!].person=null
  former.seat=null
  scheduleEvents(g);scheduleEvents(left)
  expect(pending(g)?.options.map(o=>o.id)).toContain('field')
  expect(pending(left)?.options.map(o=>o.id)).not.toContain('field')
  expect(()=>step(left,reply('field'))).toThrow('已失效')
  const support=left.locals[v.place].support
  step(left,reply('correct'))
  expect(left.projects[0].amendment?.action).toBe('correct')
  expect(left.locals[v.place].support).toBe(support)
  step(g,reply('field'))
  expect(g.locals[v.place].support).toBeGreaterThan(support)
},30000)
