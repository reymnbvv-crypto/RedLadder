import {expect,test} from 'vitest'
import type {Decision} from '../packages/career/api.ts'
import {chapters,readEventBook} from '../packages/career/eventBook.ts'
import {indexEvents,presentEvent} from '../packages/career/eventText.ts'
import {eventAction,eventType,eventTypes} from '../packages/career/eventTypes.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import data from '../data/scenarios/eventBook.json' with {type:'json'}

function letter(kind:string,ids:string[]):Decision{
  return {kind,title:'換標題',body:'換摘要',facts:[],options:ids.map(id=>({id,title:'換選項',detail:'換說明'}))}
}

// 同一類所有可能行動的對照樣本，含互斥路徑。真實來文只帶當下已知的子集。
const living='ack apart semester move reunion-spouse reunion-self reunion-third reunion-cancel resign-talk job-home job-search'
const contact='contact-deal-325-401-0-'
const right='right-receipt-2-r1-'
const inspect='inspect-docket-183-'
const samples:[string,string,string,string?][]=[
  ['career.offer','組織徵詢','accept postpone defer defer-lateral local province refuse interest-file interest-exit interest-reassign interest-hide'],
  ['career.election','中央選任','prepare-1 consent-2 partial-2 retire-2 run-3 withdraw-3 nominate-123-4 sign-5 read-6 confirm-7','high-'],
  ['career.amendment','中央修憲','wide-1 focus-1 keep-1 defer-1 committee-1 vote-1 publish-1','high-law-'],
  ['career.mandate','中央施政','plan-risk-1 plan-match-1 plan-survey-1 plan-stop-1 team-office-1 team-48-1 flood-self-1 flood-local-1 flood-48-1 check-office-1 check-inspect-1 check-counter-232-1 check-cancel-1 check-approve-1 recommend-48-1 promise-48-1 collective-1 read-1 receipt-1','high-policy-2017-'],
  ['career.congress','中央人選','congress-consent congress-report congress-pass'],
  ['career.review','考察核實','review-file review-cross review-pass'],
  ['career.result','人事','ack-result'],
  ['career.assignment','任免',living],
  ['career.training','培訓','course-attend course-decline'],
  ['career.join','組織','join wait'],
  ['career.handover','交接','ack'],
  ['council.nominate','人事議事 · 會前','name-23 extra-11 auto','meeting-'],
  ['council.consult','人事議事 · 協調','press verify yield deal delay auto','meeting-'],
  ['council.vote','人事議事 · 表態','vote-50 abstain auto','meeting-'],
  ['visit.work','來訪','pass work','approach-'],
  ['visit.refer','來訪','pass refer-10-11','approach-'],
  ['visit.back','來訪','pass back-11','approach-'],
  ['deal.contact','利益往來','yes no report wait',contact],
  ['deal.notice','利益往來','yes no report wait check return tacit',contact],
  ['deal.payment','利益往來','decline receive',contact],
  ['policy.work','施政','work-10-2'],
  ['policy.receipt','施政復核','reviewed-work'],
  ['policy.recall','舊案','correct field file-receipt'],
  ['province.budget','省級財力會商','0-first 0-second 0-share 0-hold 0-handover','grant-'],
  ['petition.reply','分工核對','record explain reserve','petition-12-653-'],
  ['petition.statement','具名說明','correct maintain','petition-12-653-'],
  ['joint.study','部門調研','survey desk stop forward','joint-36-5-'],
  ['joint.pilot','試點會商','pilot revise stop forward','joint-36-5-'],
  ['joint.sign','部門會簽','sign amend object forward','joint-36-5-'],
  ['joint.dispute','分歧上報','adjust report stop forward','joint-36-5-'],
  ['joint.local','地方承接','active routine adapt fund delay suggest forward','joint-36-5-'],
  ['joint.reply','請示核覆','approve condition deny forward','joint-36-5-'],
  ['joint.result','成效回報','expand revise stop forward','joint-36-5-'],
  ['policy.proposal','任內分工','vote-0 share-0 return-0','mandate-'],
  ['policy.council','班子議事','vote-0 share-0 return-0 trim-0 chair-0 reserve-0','mandate-'],
  ['policy.review','任中評議','field-0 staff-0 hold-0 return-0','mandate-'],
  ['project.major','重大卷宗','major-6-0-1 survey-6 return-file'],
  ['project.review','中期查驗','rectify-2 convene-2 retain-2 consult-2 reserve-2 technical-2 auditwork-2 return-file'],
  ['project.rescue','舊案回訪','rescue-8 relief-8'],
  ['crisis.plan','重大危機','joint reserve patrol','crisis-7-'],
  ['crisis.guard','重大危機','fortify warn delay','crisis-7-'],
  ['crisis.rescue','重大危機','evacuate-18 repair-11 standard','crisis-7-'],
  ['crisis.aid','重大危機','grant supply coordinate','crisis-7-'],
  ['crisis.rebuild','重大危機','strengthen restore patch','crisis-7-'],
  ['crisis.reply','重大危機','attach archive','crisis-7-'],
  ['crisis.transfer','重大危機','handover','crisis-7-'],
  ['project.service','舊案回訪','maintain-2 restrict-2 continuework-2'],
  ['project.recall','舊案回訪','sendcopy-9 archivecopy-9'],
  ['project.return','舊案回訪','return-file'],
  ['case.inquiry','紀律','inquiry-ok-receipt-1 inquiry-more-receipt-1'],
  ['case.statement','紀律','send review agree',right],
  ['case.remedy','紀律','challenge decline',right],
  ['case.complaint','紀律','complain forgo',right],
  ['case.defense','紀律','counsel defend admit',right],
  ['case.appeal','紀律','appeal lawyer accept',right],
  ['case.execution','紀律','recheck await',right],
  ['duty.pressure','辦案','登記干預 拒絕請託 包庇 申請迴避',inspect],
  ['duty.investigate','辦案','整理報告 申請迴避',inspect],
  ['duty.review','辦案','送覆核 退補 申請迴避',inspect],
  ['duty.approve','辦案','核簽 退回重審 申請迴避',inspect],
  ['family.marriage','家事','marry marry-officer-12 single stay-single'],
  ['family.care','家事','care care-pair nurse care-home care-kin care-local'],
  ['family.school','家事','school-care school-help-17 school-leave'],
  ['family.training','家事','course-care course-help course-later'],
  ['family.distance','家事','distance-care distance-plan distance-wait'],
  ['family.living','家事',living+' house-cancel'],
  ['family.resign','家事','resign-confirm house-cancel'],
  ['family.support','家事','house-repair share-need house-cancel'],
  ['family.divorce','家事','house-repair divorce-keep divorce-away house-cancel'],
  ['family.expenses','家事','share-rate share-fixed share-need house-cancel'],
  ['family.debt','家事','house-save share-rate house-aid house-continue'],
  ['family.budget','家計','ledger-節儉 ledger-適中 ledger-寬裕 ledger-優渥 ledger-奢華'],
  ['asset.review','財產','保留-lot-1 出售-lot-1 折價承接-lot-1 變賣分帳-lot-1','asset-'],
  ['business.stake','企業','保留-firm:家業-1 提出迴避-firm:家業-1 商議分紅-firm:家業-1 協議退資-firm:家業-1','business-'],
  ['business.report','企業','report-1996 skip-1996','venture-'],
  ['business.review','企業','keep 守成 技改 擴張 借款 增資 還本 退出','venture-52-403-7/'],
  ['notice.expired','利益往來','notice-expired-'+contact+'no'],
  ['health.treatment','健康','basic consult rest hospital','health-201-3-30-'],
  ['exit.review','退離','review last appeal keep','exit-34-'],
  ['legacy.letter','故舊','婉拒 分享經驗 保留來信 暫停引薦 具名推薦 拒絕 送交 附和','legacy-7-']
]

test('全類別可見行動有且只有一個對應名稱，變更文案或順序不影響分派',()=>{
  expect(samples.map(s=>s[0]).sort()).toEqual(Object.keys(eventTypes).sort())
  for(const [type,kind,ids,prefix=''] of samples){
    const row=eventTypes[type]
    const d=letter(kind,ids.split(' ').map(id=>prefix+id))
    expect(eventType(d),type).toBe(type)
    const keys=d.options.map(o=>eventAction(type,o.id))
    expect(keys.sort(),type).toEqual(Object.keys(row.actions).sort())
    for(const {id} of d.options){
      expect(Object.values(row.actions).filter(pattern=>pattern.test(id)),id).toHaveLength(1)
      expect(eventAction(type,'x'+id)).toBe('')
    }
    d.options.reverse()[0].disabled='時段不足'
    expect(eventType(d),type).toBe(type)
  }
})

const reader={t:0,place:0,grade:1,office:['行政']}
test('政策案號與版次須完整。移交沿原工作階段辨識，不能沿用正常辦理的問題或行動',()=>{
  const stages=samples.filter(([type])=>type.startsWith('joint.'))
  expect(stages).toHaveLength(7)
  for(const [type,kind] of stages){
    const d=letter(kind,['joint-72-10-forward'])
    const {decision}=presentEvent(d,reader)
    expect(decision.event).toMatchObject({type,variant:type+'.transfer',question:expect.stringContaining('交回')})
    expect(decision.options).toEqual([{...d.options[0],action:'forward'}])
    expect(eventType(letter(kind,['joint-72-forward']))).toBe('')
    expect(eventType(letter(kind,['joint-72-10-forward-late']))).toBe('')
  }
  expect(eventType(letter('部門會簽',['joint-72-10-approve']))).toBe('')
  expect(eventType(letter('請示核覆',['joint-72-10-fund']))).toBe('')
})
test('各類註冊樣本能套用正式底稿，原來文分段、行動編號與限制不變',()=>{
  for(const [type,kind,ids,prefix=''] of samples){
    const {role,stage}=eventTypes[type]
    // 分工變動時只有移交，不與辦理選項並列。
    const d=letter(kind,ids.split(' ').filter(id=>!type.startsWith('joint.')||id!=='forward').map(id=>prefix+id))
    d.facts=(['basis','position','attachment','reason'] as const).map(section=>({section,label:section,value:'原資料'}))
    d.options=d.options.map(o=>({...o,cost:'原代價',confirm:'原確認 '+o.id}))
    const original=structuredClone(d)
    const {decision}=presentEvent(d,reader)
    expect(decision.event,type).toMatchObject({type,role,stage,variant:type,question:expect.stringMatching(/\S/)})
    expect(decision.body,type).toContain(original.body)
    expect(decision.facts,type).toEqual(original.facts)
    expect(decision.options,type).toEqual(original.options.map(o=>expect.objectContaining({
      id:o.id,action:eventAction(type,o.id),title:expect.stringContaining(o.title),detail:expect.stringContaining(o.detail),
      cost:o.cost,confirm:expect.stringContaining(o.confirm!)
    })))
    expect(decision.options.every(o=>!o.disabled),type).toBe(true)
    expect(d,type).toEqual(original)
    // 若所有行動都暫停，要求某行動可用的文稿可能不適用，原限制仍逐項顯示。
    d.options=d.options.map(o=>({...o,disabled:'原限制 '+o.id}))
    expect(presentEvent(d,reader).decision.options,type).toEqual(d.options.map(o=>expect.objectContaining({
      id:o.id,action:eventAction(type,o.id),disabled:o.disabled,confirm:expect.stringContaining(o.confirm!)
    })))
  }
})

test('正式情境變體沿用原行動，問題可來自變體或同類共用底稿',()=>{
  for(const [type,topic,variant] of [
    ['career.offer','交流','career.tour'],['policy.work','portfolio.0','policy.harvest'],
    ['deal.contact','工程驗收','deal.contact.work'],['deal.contact','人事推薦','deal.appointment'],
    ['deal.contact','資源分配','deal.resources']
  ]){
    const [,kind,ids,prefix='']=samples.find(s=>s[0]===type)!
    const d=letter(kind,ids.split(' ').map(id=>prefix+id))
    const {decision}=presentEvent({...d,topic},reader)
    expect(decision.event,topic).toMatchObject({type,variant,question:expect.stringMatching(/\S/)})
    expect(decision.options.map(o=>o.id),topic).toEqual(d.options.map(o=>o.id))
  }
})

test('制度章節依半月首日切換，章節不適用時仍保留原上訴選項',()=>{
  const base=data.rows.find(r=>r.id==='case.appeal')!
  const rows=[base,...['proc13','proc18'].map(chapter=>({...base,id:'appeal.'+chapter,chapter}))]
  const book=indexEvents(readEventBook({version:1,rows}))
  const d=letter('紀律',[right+'appeal',right+'lawyer',right+'accept'])
  const start=periodOf(civilDay(chapters.proc13.from)),change=periodOf(civilDay(chapters.proc18.from))
  // 2013 年元旦生效，2018 年修法日落在十月下半月途中。
  for(const [t,variant] of [[start-1,base.id],[start,'appeal.proc13'],[change,'appeal.proc13'],[change+1,'appeal.proc18']] as const){
    const {decision}=presentEvent(d,{...reader,t},book)
    expect(decision.event?.variant).toBe(variant)
    expect(decision.options.map(o=>o.id)).toEqual(d.options.map(o=>o.id))
  }
})

test('本人異地調動可直接收到家庭選擇，失效通知不套原請託或處分文案',()=>{
  for(const kind of ['任免','回任','交流']){
    expect(eventType(letter(kind,['ack']))).toBe('career.assignment')
    expect(eventType(letter(kind,['apart','semester','reunion-third','resign-talk']))).toBe('career.assignment')
  }
  expect(eventType(letter('財產',['notice-expired-asset-折價承接-lot-4']))).toBe('notice.expired')
  expect(eventType(letter('企業',['notice-expired-business-保留-firm:家業-4']))).toBe('notice.expired')
  expect(eventType(letter('利益往來',[contact+'no',contact+'wait',contact+'return']))).toBe('deal.notice')
  const narrowed=letter('利益往來',[contact+'no',contact+'wait',contact+'report'])
  expect(eventType(narrowed)).toBe('deal.contact')
  expect(eventType({...narrowed,notified:true})).toBe('deal.notice')
  expect(eventType({...letter('利益往來',[contact+'decline']),notified:true})).toBe('deal.payment')
  expect(eventType({...letter('利益往來',[contact+'unknown']),notified:true})).toBe('')
  expect(eventAction('deal.contact',contact+'yes')).toBe('agree')
  expect(eventAction('deal.contact',contact+'receive')).toBe('')
})

test('不從局部相似鍵、別的角色或跨程序選項推斷類別',()=>{
  expect(eventType(letter('紀律',[inspect+'核簽']))).toBe('')
  expect(eventType(letter('紀律',[right+'admit',right+'accept']))).toBe('')
  expect(eventType(letter('人事議事 · 會前',['meeting-vote-2']))).toBe('')
  expect(eventType(letter('人事議事 · 表態',['meeting-vote-2','meeting-vote-3']))).toBe('council.vote')
  expect(eventType(letter('組織徵詢',['accept','unknown']))).toBe('')
  expect(eventType(letter('組織徵詢',[]))).toBe('')
  expect(eventType(letter('未知',['accept']))).toBe('')
  expect(eventAction('constructor','accept')).toBe('')
  expect(eventAction('deal.contact',contact+'yes-unknown')).toBe('')
})

test('家事含相同按鈕時由整份來文辨認，不以排序或是否可點決定',()=>{
  expect(eventType(letter('家事',['house-cancel']))).toBe('family.living')
  expect(eventType(letter('家事',['house-cancel','house-repair']))).toBe('family.support')
  expect(eventType(letter('家事',['house-cancel','house-repair','divorce-keep']))).toBe('family.divorce')
  expect(eventType(letter('家事',['share-need','house-repair']))).toBe('family.support')
  expect(eventType(letter('家事',['share-need','share-rate','share-fixed','house-cancel']))).toBe('family.expenses')
  expect(eventType(letter('家事',['share-rate','house-save','house-continue','house-aid']))).toBe('family.debt')
})
