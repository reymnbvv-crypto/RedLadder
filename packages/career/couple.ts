import type {Fact,Option} from './api.ts'
import {affordable,carePolicy,estimate,money,moneyFlow,monthlyTravel,payFor,rates,relocate,salary,type Partner} from './family.ts'
import {enqueue,type Game} from './life.ts'
import {conflictsInPost,eligibility,index,placeName,province,regions,title,type Person,type Seat} from './officials.ts'
import {reunionWait} from './officials/appointments.ts'
import {detained,mayServe} from './officials/model.ts'
import {hasCentralPost} from './officials/centralService.ts'
import {home,me,town,type Society} from './society.ts'
import {date,limit,roll,ym} from './time.ts'

const partner=(s:Society)=>s.w.people[s.w.spouse!]
const cancel:Option={id:'house-cancel',title:'再想一想',detail:'不改變原來的工作和居住安排。'}
const plan=(g:Society)=>home(g).arrangement!
const transfers={ 'reunion-spouse':'配偶','reunion-self':'本人','reunion-third':'雙方' } as const

// 相同的月結公式分別試算兩地往返與遷居停薪。試算不改變帳目，也不先支用私人積蓄。
export function householdComparison(g:Game,place:number,grade:number,facts:Fact[],p=me(g)){
  const f=home(g),t=g.w.t,s=f.spouse!
  const apart=estimate(p,{...f,arrangement:{...plan(g),visits:true}},t,place,'apart',grade)
  const move=estimate(p,f,t,place,'move',grade)
  const cost=f.home===place?0:rates(t)[2]*2
  if(f.home!==place)facts.push({key:'visitBalance',label:'兩地探親月餘',value:money(apart.delta)})
  if(!s.stage||s.stage==='再就業'){
    facts.push({key:'moveBalance',label:'停薪同住月餘',value:money(move.delta)},{key:'moveCost',label:'搬遷支出',value:money(cost)})
    if(move.delta<0)facts.push({key:'moveMonths',label:'遷後存款可撐',value:Math.floor(Math.max(0,f.cash-cost)/-move.delta)+' 個月'})
  }
}
export function outlook(g:Society){
  const f=home(g),q=partner(g),s=f.spouse!,a=plan(g)
  if(g.w.resignation)return date(g.w.resignation.at)+' 辦交接。'
  if(q.seat===null){
    if(hasCentralPost(g.w,q))return '配偶仍在中央履職，須另辦交接，不能隨遷。'
    if(a.trust<45)return '希望先履行陪伴承諾，再決定住所。'
    if(s.stage==='退休')return s.pension==='無'?'已退休，可以遷居，無退休收入。':
      s.pension==='再就業'?'已退休，可以遷居，仍領再就業退休收入。':'已退休，可以遷居，仍領原任地計算的退休收入。'
    return s.stage==='再就業'?'搬家後需重新求職。':'能一起搬家，工作可再商量。'
  }
  return '想要'+q.goal+'。'+(a.trust<45?'先履行陪伴承諾，再談自己的去留。':
    q.goal==='返鄉安家'?'願意考慮團聚，也希望算清辭職後的開銷。':
    q.goal==='安穩任滿'?'想先做完這一任。':'希望先爭取調動，保住職涯。')
}

// 先排除兩邊都沒有相應級別編制或兩人一定衝突的地方，再按現有空缺及距離選一處。
// 此處只尋找可申請的去向。任免引擎會用當期的資格、迴避和實際候選人重新比較。
function possible(g:Society,p:Person,place:number){
  const {w}=g
  return index(w).byPlaceGrade[place][p.grade].filter(s=>(!s.party||p.party)&&
    (s.person===p.id||!conflictsInPost(w,s,w.seats[(p.id===w.player?partner(g):me(g)).seat!],w.t)))
}
function thirdPlace(g:Society){
  const {w}=g,p=me(g),q=partner(g),here=w.seats[p.seat!].place,there=w.seats[q.seat!].place
  let best=-Infinity,target:number|undefined
  for(const {id} of regions){
    if(id===here||id===there||id===town(g))continue
    const left=possible(g,p,id),right=possible(g,q,id)
    if(!left.some(a=>right.some(b=>!conflictsInPost(w,a,b,w.t))))continue
    const score=(province[id]===province[here]?1:0)+(province[id]===province[there]?1:0)+
      (id===q.home&&q.goal==='返鄉安家'?4:0)+[left,right].filter(seats=>seats.some(s=>s.opening&&!s.opening.contest)).length*3
    if(score>best){best=score;target=id}
  }
  return target
}
function waitingFor(g:Society,p:Person,place:number){
  const {w}=g
  if(p.seat===null||w.seats[p.seat].place===place)return '已在當地任職'
  const seats=index(w).byPlaceGrade[place][p.grade]
  if(!seats.length)return '當地無同級編制'
  if(!possible(g,p,place).length)return '同級崗位均須迴避或限黨員'
  const active=seats.find(s=>s.opening?.contest?.candidates.some(c=>c.id===p.id))
  if(active)return title(active,w.t)+'已入圍，待考察交接'
  const reason=reunionWait(w,p,place)
  if(reason)return reason
  const open=seats.filter(s=>s.opening&&!s.opening.contest&&!s.opening.viaExchange)
  if(!open.length)return '等候同級實缺'
  const eligible=(s:Seat)=>!eligibility(w,p.id,s.id,w.t+2)
  return open.some(eligible)?'已有實缺，等候提名':eligibility(w,p.id,open[0].id,w.t+2)
}
function status(g:Society){
  const {w}=g,r=w.reunion!
  const parts=[r.who+'申請至'+placeName(r.place,w.t)+'，'+ym(r.until)+' 屆期']
  if(r.who!=='配偶')parts.push('本人'+waitingFor(g,me(g),r.place))
  if(r.who!=='本人')parts.push('配偶'+waitingFor(g,partner(g),r.place))
  return parts.join('。')+'。'
}
function location(g:Society,id:keyof typeof transfers){
  if(id==='reunion-third')return thirdPlace(g)
  return id==='reunion-self'?home(g).home:town(g)
}
function transferOptions(g:Game):Option[]{
  const {w}=g,t=w.t,q=partner(g),p=me(g),a=plan(g),f=home(g)
  if(w.reunion)return [{id:'reunion-cancel',title:'撤回團聚申請',detail:status(g)+'已經入圍的案子仍按原程序辦理。'}]
  const hesitation=a.trust<45?'先履行陪伴承諾，再談配偶調動。':
    q.goal==='安穩任滿'&&f.apart<24&&q.terms.at(-1)!.from+72>t?'配偶想先任滿三年，'+ym(q.terms.at(-1)!.from+72)+' 再談。':undefined
  const options:Option[]=[]
  for(const key of Object.keys(transfers) as (keyof typeof transfers)[]){
    const dest=location(g,key),who=transfers[key],applicant=who==='本人'?p:q
    const seats=dest===undefined?[]:index(w).byPlaceGrade[dest][applicant.grade]
    const close=(who==='雙方'?[p,q]:[applicant]).some(person=>
      person.retire<=Math.max(t,person.terms.at(-1)!.from+72,person.holdUntil)+26)
    const disabled=dest===undefined?'找不到雙方都有合適編制的地方。':
      p.assignment?'借掛職保留原職，'+date(p.assignment.until)+'回任後再議長期去向。':
      close?'可調動時距退休已不足一年，無法申請。':
      !seats.length?'當地沒有相應級別的編制。':
      !possible(g,applicant,dest).length?'所有同級崗位都須迴避或限黨員，等任職條件改變再議。':who==='本人'?undefined:hesitation
    const target=dest===undefined?'':placeName(dest,t)
    const detail=dest===undefined?'可先分居或另談職業安排。':
      (who!=='配偶'?'本人'+waitingFor(g,p,dest)+'。':'')+(who!=='本人'?'配偶'+waitingFor(g,q,dest)+'。':'')
    options.push({id:key,title:(who==='本人'?'申請本人回調到':who==='配偶'?'申請配偶調到':'共同申請第三地 · ')+target,
      detail,next:'登記五年，須通過考察。候缺期間按季探親，每季末占 1 個時段，每月由共同帳預付交通費 '+money(monthlyTravel(t))+'。',
      risk:who==='雙方'?'兩人分別參選，可能只調成一人。':undefined,disabled})
  }
  return options
}
export function resignReason(g:Game){
  const {w}=g,t=w.t,q=partner(g),f=home(g),a=plan(g)
  if(hasCentralPost(w,q))return '配偶仍有中央實職，須分別辦理交接。'
  if(q.seat===null||w.resignation)return '已離任或正在交接。'
  if(!mayServe(q,t)||q.pendingRelease)return '配偶暫無交接資格。'
  if(me(g).retire<=t+2&&!hasCentralPost(w,me(g)))return '你即將退休，先等自己辦完交接。'
  if(q.assignment)return '交流中，'+date(q.assignment.until)+' 回任後再談。'
  if(q.retire<=t+24)return '配偶希望保留退休收入，'+ym(q.retire)+' 再商量搬家。'
  if(w.pending.some(i=>w.seats[i].opening?.contest?.candidates.some(c=>c.id===q.id)))return '已列入考察，等這輪人事案落定再商量。'
  if(a.trust<55)return '過去的承諾仍讓配偶有顧慮，先安排半年陪伴。'
  const from=q.terms.at(-1)!.from
  const wantsOffice=['爭取主政','進入省直','專業深耕','跨省歷練'].includes(q.goal)
  const earliest=from+(q.goal==='安穩任滿'?72:wantsOffice?48:24)
  if(q.goal!=='返鄉安家'&&f.apart<24&&t<earliest)
    return '配偶希望'+q.goal+'，想先做到 '+ym(earliest)+'，分居滿兩年後也願意重談。'
  if(wantsOffice&&a.trust<80&&f.apart<24)return '配偶想繼續任職。可先履行半年陪伴約定，或等分居滿兩年再談。'
  const loss=Math.max(0,-estimate(me(g),f,t,town(g),'move').delta)
  const min=(f.home===town(g)?0:2*rates(t)[2])+loss*(wantsOffice?6:3)
  if(f.unpaid||f.cash<min)return '配偶擔心家計。先清欠款、調整預算，至少留 '+money(min)+' 作搬遷及周轉。'
}
export function coupleOptions(g:Game):Option[]{
  const {w}=g,t=w.t,f=home(g),s=f.spouse!,away=f.home!==town(g)
  if(!s||s.officer===undefined||(w.people[s.officer].death?.at??Infinity)<=t||s.stage==='退休'||s.stage==='交接')return []
  const q=w.people[s.officer]
  if(detained(q,t)||q.awaitingPost||q.pendingRelease||q.seat===null&&!s.stage)return []
  if(!s.stage){
    const options=away&&me(g).seat!==null?transferOptions(g):[]
    options.push({id:'resign-talk',title:'商量辭去公職'+(away?'並隨遷':''),detail:'先對照家計。',next:'確認後一個月辦交接。',
      risk:'離崗後失去公職薪資與該職退休收入。',disabled:resignReason(g)})
    return options
  }
  if(s.stage==='再就業')return [{id:'job-home',title:'暫停工作，留家照顧',detail:'停止領取現職薪金，可重新求職。',disabled:plan(g).trust<55?'配偶希望先履行陪伴約定。':undefined}]
  if(s.stage==='求職')return []
  const cost=Math.round(rates(t)[1]/2)
  const options:Option[]=[{id:'job-search',title:'在現居地重新求職',detail:'整理資歷和走訪用人單位。',cost:moneyFlow('共同帳',f.cash,-cost),
    next:'三至六個月後有結果，不恢復公職。',disabled:affordable(f,cost)}]
  if(s.stage!=='顧家')options.push({id:'job-home',title:'先專心照顧家庭',detail:'保留家屬帳存款，不領薪資。同住時較易恢復和睦，也能分擔照護。兩年後再談，可提早求職。'})
  return options
}
function confirmExit(g:Game){
  const {w}=g,t=w.t,f=home(g),q=partner(g),place=town(g)
  const facts:Fact[]=[{key:'spouseHandover',label:'交接日期',value:date(t+2)},{key:'monthlyBalance',label:'現行每月結餘',value:money(estimate(me(g),f,t,place).delta)},
    {key:'jointCash',label:'共同帳',value:money(f.cash)}]
  householdComparison(g,place,me(g).grade,facts)
  enqueue(g,'家事','確認辭職與交接',q.name+'願意辭去'+title(w.seats[q.seat!],t)+'。交接當期起停止公職收入，原職由組織補缺。日後可到其他單位求職，也可以留家。'+
    (me(g).assignment?'你只是暫時借掛職，回任可能再次搬家。':''),[
    place===f.home?cancel:{...cancel,title:'保留公職，另談安排',detail:'回到兩地生活的選擇，原有任期與申請均不變。'},
    {id:'resign-confirm',title:'確認辭職'+(place!==f.home?'，交接後團聚':''),detail:'結束這段公職生涯，撤回團聚調動申請。',
      next:date(g.w.t+2)+' 辦交接。'+(place!==f.home?'搬家費屆時由共同帳支付，按現價估計 '+money(2*rates(g.w.t)[2])+'。':''),risk:'離崗後失去公職薪資與該職退休收入。',disabled:resignReason(g)}],facts)
}
export function careerChoice(g:Game,id:string):string|undefined{
  const {w}=g,t=w.t,f=home(g),s=f.spouse!,a=plan(g)
  if(id==='reunion-cancel'){
    delete w.reunion;delete s.application
    return '已撤回團聚申請，已經入圍的考察繼續。'
  }
  if(Object.hasOwn(transfers,id)){
    const key=id as keyof typeof transfers,dest=location(g,key)
    if(dest===undefined)throw Error('沒有合適的去向。')
    w.reunion={who:transfers[key],place:dest,until:t+120}
    a.review=-1;a.visits=true
    return s.application=status(g)
  }
  if(id==='resign-talk'){confirmExit(g);return '先核對辭職後的收支與交接日期。'}
  if(id==='resign-confirm'){
    const blocked=resignReason(g)
    if(blocked)throw Error(blocked)
    const q=partner(g)
    w.resignation={person:q.id,at:t+2,move:f.home!==town(g)}
    delete w.reunion;s.stage='交接';a.review=-1
    return s.application=q.name+'已提出辭職，'+date(t+2)+' 完成交接'+(w.resignation.move?'後隨遷。':'。')
  }
  if(id==='job-search'){
    const cost=Math.round(rates(t)[1]/2)
    if(affordable(f,cost))throw Error('共同帳存款不足。')
    payFor(f,t,cost,'求職交通與資料',f.home,s.name)
    s.stage='求職';s.job='求職中';s.jobReview=t+6+2*roll(w.seed,s.officer!,t,177,4)
    return s.application='共同帳支付 '+money(cost)+'，配偶正在當地求職，'+ym(s.jobReview)+' 回覆。'
  }
  if(id==='job-home'){
    s.stage='顧家';s.job='照顧家庭';s.salary=0;s.jobReview=t+48
    g.families[s.officer!].contributions={pay:0,shared:0}
    return s.application='配偶留家照顧，'+ym(s.jobReview)+' 再商量工作。'
  }
}

// 退休基數跟最後任地，不跟著住處改變。辭職後的薪資只來自後來找到的工作。
export function partnerIncome(q:Person,s:Partner,t:number,place:number){
  if((q.death?.at??Infinity)<=t||detained(q,t)||q.departure?.reason==='開除')return 0
  if(q.seat!==null||q.centralService)return salary(q,t,place)
  if(q.awaitingPost||q.pendingRelease)return salary(q,t,place)
  if(q.pension)return salary(q,t,place)
  if(q.resigned===undefined)return Math.round(salary(q,t,place)*.65)
  if(s.stage!=='再就業'&&s.pension!=='再就業')return 0
  const wage=Math.round(rates(t)[0]*s.rate/100)
  return t>=q.retire?Math.round(wage*.65):wage
}
export function careerStep(g:Society){
  const {w}=g,t=w.t,f=home(g),s=f.spouse!,q=partner(g),a=plan(g),here=town(g)
  if(!q||!s||(q.death?.at??Infinity)<=t)return
  const exit=w.resignation
  if(exit&&t>=exit.at){
    if(q.resigned!==undefined){
      s.stage='待業';s.job='離職待業';s.jobReview=t+2;s.salary=0
      delete s.application
      f.changes.push([t,q.name+'完成辭職交接，公職薪資停止。預計 '+ym(s.jobReview)+' 再談求職或顧家，也可先到家庭帳商量配偶的工作。'])
      if(exit.move&&here!==f.home){
        relocate(f,here,t)
        f.harmony=limit(f.harmony+8)
        f.changes.push([t,'一家人已搬到'+placeName(here,t)+'，省下兩地開支。'])
      }
      g.families[q.id].changes.push([t,'已辭去公職，原職交接。'])
    }
    delete w.resignation
  }
  // 辭職後沿用人物的到齡日期，先結束工作或求職，再處理同日來文和收入。
  if(q.seat===null&&!hasCentralPost(w,q)&&!q.awaitingPost&&!q.pendingRelease&&!detained(q,t)&&q.departure?.reason!=='開除'&&
    s.stage!=='退休'&&(q.resigned===undefined||t>=q.retire)){
    s.pension=q.resigned===undefined?'公職':s.stage==='再就業'?'再就業':'無'
    s.stage='退休';s.job='已退休';delete s.application;delete s.jobReview
    const detail=s.pension==='公職'?'收入仍按原任地試算。':s.pension==='再就業'?
      '按再就業薪資的 65% 試算退休收入，原公職待遇不恢復。':'到齡時沒有工作，不再安排求職，無退休收入。'
    f.changes.push([t,q.name+'已退休。住所可以重新商量，'+detail])
    if(f.home!==here)a.review=t
  }
  if(w.reunion&&me(g).seat===null){
    f.changes.push([t,(hasCentralPost(w,me(g))?'本人改任中央專職':'本人已離任')+'，結束原團聚調動申請。'])
    delete w.reunion
    delete s.application
  }
  const r=w.reunion
  if(r){
    const origin=w.seats[me(g).seat!].place
    const done=q.seat!==null&&origin===f.home
    const changed=r.who==='配偶'&&r.place!==origin||r.who==='本人'&&r.place!==f.home
    if(q.seat===null||done||changed||t>=r.until){
      const outcome=done?'雙方已同地任職，團聚申請結案。':q.seat===null?(hasCentralPost(w,q)?'配偶改任中央專職':'配偶已離任')+'，結束調動申請。':
        changed?'留任的一方已調離，原團聚申請失效。':'團聚申請屆期，未能同地任職。'
      f.changes.push([t,outcome])
      delete w.reunion;delete s.application
      if(done)f.harmony=limit(f.harmony+6)
      else if(f.home!==here)a.review=t
    }else s.application=status(g)
  }
  if(s.stage==='求職'&&s.jobReview!==undefined&&s.jobReview<=t&&!detained(q,t)){
    const demand=g.locals[f.home].work
    const chance=limit(32+.45*q.skill+.35*demand)
    if(roll(w.seed,q.id,t,178,100)<chance){
      s.stage='再就業';s.job='企事業單位'+(q.field==='綜合'?'行政':q.field)+'職員'
      s.rate=58+Math.round(.22*q.skill+.18*demand)
      delete s.jobReview;delete s.application
      f.changes.push([t,q.name+'重新就業，擔任'+s.job+'。每月收入約 '+money(partnerIncome(q,s,t,f.home))+'，沿用家用分攤約定。'])
    }else{
      s.stage='待業';s.job='離職待業';s.jobReview=t
      f.changes.push([t,q.name+'這輪求職沒有錄取。'])
    }
  }
  s.target=s.stage==='退休'?'安頓晚年生活':q.resigned!==undefined?
    (s.stage==='再就業'?'穩定新工作':s.stage==='顧家'?'先安頓家人':q.goal==='返鄉安家'?'安頓住處與工作':'想再有一份自己的收入'):q.goal
}
export function careerProposal(g:Game){
  const {w}=g,t=w.t,f=home(g),s=f.spouse!,q=partner(g),a=plan(g)
  if(!q||!s||(q.death?.at??Infinity)<=t||detained(q,t))return false
  if((s.stage==='待業'||s.stage==='顧家')&&s.jobReview!==undefined&&s.jobReview<=t){
    const options=coupleOptions(g)
    delete s.jobReview;delete s.application
    enqueue(g,'家事',s.stage==='待業'?'離開機關後的下一步':'重談工作與家務',
      q.name+'希望'+s.target+'。目前由一人提供家用，可在家庭帳隨時重談。',[...options,cancel],
      [{key:'monthlyBalance',label:'每月結餘',value:money(estimate(me(g),f,t,town(g)).delta)},{key:'jointCash',label:'共同帳',value:money(f.cash)}])
    return true
  }
  if(q.seat===null||!mayServe(q,t)||s.stage||a.repair!==-1||w.reunion||q.training>=36||q.retire<=t+carePolicy.periods)return false
  const term=q.terms.at(-1)!
  // 只在一個實際新任期屆滿一年時提出，漏過時間窗口就留待下一任，避免定期重複詢問。
  if(term.from>s.from&&term.from!==a.careerTerm&&t>=term.from+24&&t<term.from+30){
    a.careerTerm=term.from
    const cost=rates(t)[1]*2
    enqueue(g,'家事',q.name+'想進修',q.name+'在'+title(w.seats[q.seat],t)+'任上已滿一年，希望'+q.goal+'。這次進修需要有人分擔家務。結業認列半年培訓，累計最多 36 個月，仍須正常考察。',[
      {id:'course-care',title:'接手半年的家務',detail:'半年內照顧家庭 '+carePolicy.companionship+' 個時段。履約後配偶才能完成進修。'},
      {id:'course-help',title:'出錢請人幫忙',detail:'讓配偶專心進修。',cost:moneyFlow('共同帳',f.cash,-cost),
        next:'預計 '+ym(t+carePolicy.periods)+' 結業。',disabled:affordable(f,cost)},
      {id:'course-later',title:'請對方先緩一緩',detail:'暫時維持家計。',risk:'配偶對錯過這次進修會有些失望。'}
    ])
    return true
  }
  return false
}
