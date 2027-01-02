import type {Decision} from './api.ts'

// kind 和 option.id 是既有引擎的分派鍵。對照只讀這兩項，選文不能增加、解鎖或改寫行動。
// 規則比對完整識別碼。人名、案號等變動部分只用於定位，不能當作文字模板的變數。
type Actions=Record<string,RegExp>
type EventType={role:string;stage:string;actions:Actions}
export const eventTypes:Record<string,EventType>=Object.create(null)
const byKind=new Map<string,string[]>()
function register(type:string,kind:string|string[],role:string,stage:string,actions:Actions){
  eventTypes[type]={role,stage,actions}
  for(const key of typeof kind==='string'?[kind]:kind){
    const list=byKind.get(key)??[]
    list.push(type)
    byKind.set(key,list)
  }
}

const living={
  ack:/^ack$/,apart:/^apart$/,semester:/^semester$/,move:/^move$/,
  spouse:/^reunion-spouse$/,self:/^reunion-self$/,third:/^reunion-third$/,withdraw:/^reunion-cancel$/,
  resign:/^resign-talk$/,home:/^job-home$/,search:/^job-search$/
}
register('career.offer','組織徵詢','候選人','組織徵詢',{
  accept:/^accept$/,postpone:/^postpone$/,defer:/^defer$/,lateral:/^defer-lateral$/,local:/^local$/,province:/^province$/,refuse:/^refuse$/,
  file:/^interest-file$/,exit:/^interest-exit$/,reassign:/^interest-reassign$/,hide:/^interest-hide$/
})
register('career.election','中央選任','本人','分職選任',{
  prepare:/^high-prepare-\d+$/,consent:/^high-consent-\d+$/,partial:/^high-partial-\d+$/,retire:/^high-retire-\d+$/,
  run:/^high-run-\d+$/,withdraw:/^high-withdraw-\d+$/,nominate:/^high-nominate-\d+-\d+$/,sign:/^high-sign-\d+$/,
  read:/^high-read-\d+$/,confirm:/^high-confirm-\d+$/
})
register('career.amendment','中央修憲','本人','任期條款',{
  wide:/^high-law-wide-\d+$/,focus:/^high-law-focus-\d+$/,keep:/^high-law-keep-\d+$/,
  defer:/^high-law-defer-\d+$/,committee:/^high-law-committee-\d+$/,vote:/^high-law-vote-\d+$/,
  publish:/^high-law-publish-\d+$/
})
register('career.mandate','中央施政','本人','跨省專項',{
  planrisk:/^high-policy-\d+-plan-risk-\d+$/,planmatch:/^high-policy-\d+-plan-match-\d+$/,plansurvey:/^high-policy-\d+-plan-survey-\d+$/,
  planstop:/^high-policy-\d+-plan-stop-\d+$/,teamoffice:/^high-policy-\d+-team-office-\d+$/,team:/^high-policy-\d+-team-\d+-\d+$/,
  floodself:/^high-policy-\d+-flood-self-\d+$/,floodlocal:/^high-policy-\d+-flood-local-\d+$/,flood:/^high-policy-\d+-flood-\d+-\d+$/,
  checkoffice:/^high-policy-\d+-check-office-\d+$/,checkinspect:/^high-policy-\d+-check-inspect-\d+$/,checkcounter:/^high-policy-\d+-check-counter-\d+-\d+$/,
  checkcancel:/^high-policy-\d+-check-cancel-\d+$/,checkapprove:/^high-policy-\d+-check-approve-\d+$/,recommend:/^high-policy-\d+-recommend-\d+-\d+$/,
  promise:/^high-policy-\d+-promise-\d+-\d+$/,collective:/^high-policy-\d+-collective-\d+$/,read:/^high-policy-\d+-read-\d+$/,
  receipt:/^high-policy-\d+-receipt-\d+$/
})
register('career.congress','中央人選','候選人','本人徵詢',{consent:/^congress-consent$/,report:/^congress-report$/,pass:/^congress-pass$/})
register('career.review','考察核實','候選人','考察核實',{file:/^review-file$/,cross:/^review-cross$/,pass:/^review-pass$/})
register('career.result','人事','候選人','考察結果',{ack:/^ack-result$/})
register('career.assignment',['任免','回任','交流'],'本人','任職交接',living)
register('career.training','培訓','本人','在職進修',{attend:/^course-attend$/,decline:/^course-decline$/})
register('career.join','組織','本人','入黨意願',{join:/^join$/,wait:/^wait$/})
register('career.handover','交接','接任人','交接',{ack:/^ack$/})

register('council.nominate','人事議事 · 會前','議事成員','會前',{
  nominate:/^meeting-name-\d+$/,extra:/^meeting-extra-\d+$/,auto:/^meeting-auto$/
})
register('council.consult','人事議事 · 協調','議事成員','協調',{
  press:/^meeting-press$/,verify:/^meeting-verify$/,yield:/^meeting-yield$/,exchange:/^meeting-deal$/,
  delay:/^meeting-delay$/,auto:/^meeting-auto$/
})
register('council.vote','人事議事 · 表態','議事成員','表決',{
  vote:/^meeting-vote-\d+$/,abstain:/^meeting-abstain$/,auto:/^meeting-auto$/
})

register('visit.work','來訪','受託人','主持工作',{pass:/^approach-pass$/,work:/^approach-work$/})
register('visit.refer','來訪','受託人','推薦',{pass:/^approach-pass$/,refer:/^approach-refer-\d+(?:-\d+)?$/})
register('visit.back','來訪','受託人','作證',{pass:/^approach-pass$/,back:/^approach-back-\d+(?:-\d+)?$/})
const contact=(mode:string)=>new RegExp('^contact-[a-z0-9]+(?:-[a-z0-9]+)*-'+mode+'$')
const opening={agree:contact('yes'),decline:contact('no'),report:contact('report'),wait:contact('wait')}
register('deal.contact','利益往來','受託人','初次接洽',opening)
register('deal.notice','利益往來','受託人','事後知情',{
  ...opening,check:contact('check'),refund:contact('return'),tacit:contact('tacit')
})
register('deal.payment','利益往來','受託人','離職給付',{decline:contact('decline'),receive:contact('receive')})

register('policy.work','施政','經手人','施政',{plan:/^work-\d+-[012]$/})
register('policy.receipt','施政復核','經手人','查驗結果',{ack:/^reviewed-work$/})
register('policy.recall','舊案','原經手人','舊案說明',{correct:/^correct$/,field:/^field$/,ack:/^file-receipt$/})
const proposal={vote:/^mandate-vote-\d+$/,share:/^mandate-share-\d+$/,return:/^mandate-return-\d+$/}
register('province.budget','省級財力會商','分配人','審議',{
  first:/^grant-\d+-first$/,second:/^grant-\d+-second$/,share:/^grant-\d+-share$/,hold:/^grant-\d+-hold$/,handover:/^grant-\d+-handover$/
})
const petition=(mode:string)=>new RegExp('^petition-\\d+-\\d+-'+mode+'$')
register('petition.reply','分工核對','被反映人','分工核對',{
  record:petition('record'),explain:petition('explain'),reserve:petition('reserve')
})
register('petition.statement','具名說明','具名人','說明',{
  correct:petition('correct'),maintain:petition('maintain')
})
const joint=(mode:string)=>new RegExp('^joint-\\d+-\\d+-'+mode+'$')
register('joint.study','部門調研','調研經手人','部門調研',{
  survey:joint('survey'),desk:joint('desk'),stop:joint('stop'),forward:joint('forward')
})
register('joint.pilot','試點會商','會商收件人','試點會商',{
  pilot:joint('pilot'),revise:joint('revise'),stop:joint('stop'),forward:joint('forward')
})
register('joint.sign','部門會簽','會簽收件人','部門會簽',{
  sign:joint('sign'),amend:joint('amend'),object:joint('object'),forward:joint('forward')
})
register('joint.dispute','分歧上報','協調經手人','分歧上報',{
  adjust:joint('adjust'),report:joint('report'),stop:joint('stop'),forward:joint('forward')
})
register('joint.local','地方承接','地方收件人','地方承接',{
  active:joint('active'),routine:joint('routine'),adapt:joint('adapt'),fund:joint('fund'),delay:joint('delay'),suggest:joint('suggest'),forward:joint('forward')
})
register('joint.reply','請示核覆','核覆收件人','請示核覆',{
  approve:joint('approve'),condition:joint('condition'),deny:joint('deny'),forward:joint('forward')
})
register('joint.result','成效回報','回報收件人','成效回報',{
  expand:joint('expand'),revise:joint('revise'),stop:joint('stop'),forward:joint('forward')
})
register('policy.proposal','任內分工','提案人','送核',proposal)
register('policy.council','班子議事','提案人','送議',{
  ...proposal,trim:/^mandate-trim-\d+$/,chair:/^mandate-chair-\d+$/,reserve:/^mandate-reserve-\d+$/
})
register('policy.review','任中評議','提案人','任中評議',{
  field:/^mandate-field-\d+$/,staff:/^mandate-staff-\d+$/,hold:/^mandate-hold-\d+$/,return:/^mandate-return-\d+$/
})
register('project.major','重大卷宗','經手人','重大卷宗',{
  plan:/^major-\d+-[012]-[01]$/,survey:/^survey-\d+$/,return:/^return-file$/
})
register('project.review','中期查驗','經手人','中期查驗',{
  rectify:/^rectify-\d+$/,convene:/^convene-\d+$/,retain:/^retain-\d+$/,consult:/^consult-\d+$/,
  reserve:/^reserve-\d+$/,technical:/^technical-\d+$/,audit:/^auditwork-\d+$/,return:/^return-file$/
})
register('project.rescue','舊案回訪','現任','救援',{rescue:/^rescue-\d+$/,relief:/^relief-\d+$/})
register('crisis.plan','重大危機','省級黨務負責人','聯防部署',{
  joint:/^crisis-\d+-joint$/,reserve:/^crisis-\d+-reserve$/,patrol:/^crisis-\d+-patrol$/
})
register('crisis.guard','重大危機','分管幹部','預警準備',{
  fortify:/^crisis-\d+-fortify$/,warn:/^crisis-\d+-warn$/,delay:/^crisis-\d+-delay$/
})
register('crisis.rescue','重大危機','現任主責','搶險救援',{
  evacuate:/^crisis-\d+-evacuate-\d+$/,repair:/^crisis-\d+-repair-\d+$/,standard:/^crisis-\d+-standard$/
})
register('crisis.aid','重大危機','省級行政負責人','追加支援',{
  grant:/^crisis-\d+-grant$/,supply:/^crisis-\d+-supply$/,coordinate:/^crisis-\d+-coordinate$/
})
register('crisis.rebuild','重大危機','地市主責','善後重建',{
  strengthen:/^crisis-\d+-strengthen$/,restore:/^crisis-\d+-restore$/,patch:/^crisis-\d+-patch$/
})
register('crisis.reply','重大危機','原經手人','核對警報',{
  attach:/^crisis-\d+-attach$/,archive:/^crisis-\d+-archive$/
})
register('crisis.transfer','重大危機','原收件人','轉交',{
  handover:/^crisis-\d+-handover$/
})
register('project.service','舊案回訪','現任','複測',{
  maintain:/^maintain-\d+$/,restrict:/^restrict-\d+$/,continue:/^continuework-\d+$/
})
register('project.recall','舊案回訪','原經手人','查檔',{send:/^sendcopy-\d+$/,archive:/^archivecopy-\d+$/})
register('project.return','舊案回訪','收件人','退回',{return:/^return-file$/})

register('case.inquiry','紀律','當事人','材料核對',{ok:/^inquiry-ok-receipt-\d+$/,more:/^inquiry-more-receipt-\d+$/})
const right=(mode:string)=>new RegExp('^right-receipt-\\d+-r\\d+-'+mode+'$')
register('case.statement','紀律','當事人','申辯',{send:right('send'),review:right('review'),agree:right('agree')})
register('case.remedy','紀律','當事人','救濟',{challenge:right('challenge'),decline:right('decline')})
register('case.complaint','紀律','當事人','檢察申訴',{complain:right('complain'),forgo:right('forgo')})
register('case.defense','紀律','當事人','辯護',{counsel:right('counsel'),defend:right('defend'),admit:right('admit')})
register('case.appeal','紀律','當事人','上訴',{appeal:right('appeal'),lawyer:right('lawyer'),accept:right('accept')})
register('case.execution','紀律','當事人','執行覆核',{recheck:right('recheck'),await:right('await')})
const inspect=(mode:string)=>new RegExp('^inspect-docket-\\d+-'+mode+'$')
const recuse=inspect('申請迴避')
register('duty.pressure','辦案','辦案人','干預',{register:inspect('登記干預'),decline:inspect('拒絕請託'),shield:inspect('包庇'),recuse})
register('duty.investigate','辦案','辦案人','調查',{submit:inspect('整理報告'),recuse})
register('duty.review','辦案','辦案人','審理',{submit:inspect('送覆核'),return:inspect('退補'),recuse})
register('duty.approve','辦案','辦案人','批准',{sign:inspect('核簽'),return:inspect('退回重審'),recuse})

register('family.marriage','家事','本人','婚事',{
  marry:/^marry$/,officer:/^marry-officer-\d+$/,later:/^single$/,decline:/^stay-single$/
})
register('family.care','家事','家屬','照護',{care:/^care$/,pair:/^care-pair$/,nurse:/^nurse$/,home:/^care-home$/,kin:/^care-kin$/,local:/^care-local$/})
register('family.school','家事','家屬','就學',{care:/^school-care$/,help:/^school-help-\d+$/,leave:/^school-leave$/})
register('family.training','家事','家屬','配偶進修',{care:/^course-care$/,help:/^course-help$/,later:/^course-later$/})
register('family.distance','家事','家屬','分居',{care:/^distance-care$/,plan:/^distance-plan$/,wait:/^distance-wait$/})
const cancel=/^house-cancel$/
register('family.living','家事','家屬','住處與工作',{...living,cancel})
register('family.resign','家事','家屬','配偶辭職',{confirm:/^resign-confirm$/,cancel})
register('family.support','家事','家屬','陪伴',{repair:/^house-repair$/,separate:/^share-need$/,cancel})
register('family.divorce','家事','本人','離婚協議',{
  repair:/^house-repair$/,keep:/^divorce-keep$/,away:/^divorce-away$/,cancel
})
register('family.expenses','家事','家屬','分攤家用',{rate:/^share-rate$/,fixed:/^share-fixed$/,need:/^share-need$/,cancel})
register('family.debt','家事','家屬','家計周轉',{
  save:/^house-save$/,rate:/^share-rate$/,aid:/^house-aid$/,continue:/^house-continue$/
})
register('family.budget','家計','本人','年度預算',{save:/^ledger-節儉$/,normal:/^ledger-適中$/,ample:/^ledger-寬裕$/,comfort:/^ledger-優渥$/,luxury:/^ledger-奢華$/})

const asset=(mode:string)=>new RegExp('^asset-'+mode+'-(?:lot-\\d+|kin-\\S+)$')
register('asset.review','財產','持有人','資產處理',{
  keep:asset('保留'),sell:asset('出售'),buy:asset('折價承接'),divide:asset('變賣分帳')
})
const business=(mode:string)=>new RegExp('^business-'+mode+'-firm:\\S+$')
register('business.stake','企業','出資人','家業權益',{
  keep:business('保留'),recuse:business('提出迴避'),dividend:business('商議分紅'),exit:business('協議退資')
})
register('business.report','企業','本人','從業申報',{report:/^venture-report-\d{4}$/,skip:/^venture-skip-\d{4}$/})
const venture=(mode:string)=>new RegExp('^venture-\\d+-\\d+-\\d+/'+mode+'$')
register('business.review','企業','經營人','經營檢討',{
  keep:venture('keep'),conserve:venture('守成'),improve:venture('技改'),expand:venture('擴張'),
  borrow:venture('借款'),invest:venture('增資'),repay:venture('還本'),exit:venture('退出')
})
register('notice.expired',['利益往來','財產','企業'],'收件人','待辦失效',{
  close:/^notice-expired-(?:contact-[a-z0-9-]+-(?:no|decline)|asset-(?:出售|折價承接|保留)-(?:lot-\d+|kin-\S+)|business-保留-firm:\S+)$/
})

const health=(mode:string)=>new RegExp('^health-\\d+-\\d+-\\d+-'+mode+'$')
register('health.treatment','健康','本人','治療',{
  basic:health('basic'),consult:health('consult'),rest:health('rest'),hospital:health('hospital')
})
register('exit.review','退離','本人','退離',{
  review:/^exit-\d+-review$/,last:/^exit-\d+-last$/,appeal:/^exit-\d+-appeal$/,keep:/^exit-\d+-keep$/
})
const legacy=(mode:string)=>new RegExp('^legacy-\\d+-'+mode+'$')
register('legacy.letter','故舊','收件人','故舊來信',{
  decline:legacy('婉拒'),share:legacy('分享經驗'),keep:legacy('保留來信'),pause:legacy('暫停引薦'),
  refer:legacy('具名推薦'),refuse:legacy('拒絕'),submit:legacy('送交'),support:legacy('附和')
})

export function eventAction(type:string,id:string):string{
  const actions=eventTypes[type]?.actions
  if(actions)for(const key of Object.keys(actions))if(actions[key].test(id))return key
  return ''
}

// 同一類來文可能跨越多個階段，以整組可見行動辨認，包含暫不可用的選項。
// 遇到新行動或混入其他程序時保留原件，避免套錯模板，例如將已收代付說成未收。
export function eventType(d:Decision):string{
  if(!d.options.length)return ''
  // 家屬代付可能已退款或不再能查明。即使剩下的選項與初次接洽相同，也保留原先知情階段。
  return byKind.get(d.kind)?.find(type=>!(type==='deal.contact'&&d.notified)&&
    d.options.every(o=>!!eventAction(type,o.id)))??''
}
