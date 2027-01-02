import type {Option} from './api.ts'
import {aidRequest,levelOf,monthlyFee,stageOf,type Pupil} from './education.ts'
import {family,knownOriginal,officer} from './events.ts'
import {affordable,carePolicy,money,moneyFlow,rates} from './family.ts'
import {transfer} from './finance.ts'
import type {Kin} from './kin.ts'
import {note,type Game} from './life.ts'
import {home,me} from './society.ts'
import {age,limit,year,ym} from './time.ts'

type Row={id:string;title:string;detail:string;options:Option[]}
function request(g:Game,p:Pupil,k:Kin){
  const m=k.marriage
  const married=!!m&&!!knownOriginal(g,officer(me(g).id),m.source)&&g.estate.people[m.spouse]?.deceased===undefined
  return aidRequest(p,g.w.t,married)
}
function schoolRow(g:Game,p:Pupil,k:Kin,id:string,years:number):Row{
  const t=g.w.t,base=rates(t)[0],a=home(g).arrangement!
  const stage=stageOf(years,p),level=levelOf(stage,p),current=monthlyFee(stage,t,base,level)
  const title=k.name+' · '+years+' 歲 · '+stage.title+' · '+stage.plans[level]+'／月 '+money(current)
  const interest=p.interest<25?'偏好動手實作':p.interest<45?'喜歡職業訓練':'有意升學'
  const aptitude=p.ability>=70?'掌握新知很快':p.ability<30?'需要較多練習':'學習進度平穩'
  const preference=years<6?'':years<18?interest+'，'+aptitude+'。':'已選擇'+p.entry+'。'
  const detail=preference+'費用不含衣食，按月從共同帳扣款。新階段恢復普通方案。'+
    '穩定投入、如約陪伴有助升學及求職，結果還看本人意願、能力與考試表現。'
  const options=stage.plans.map((title,n):Option=>{
    const fee=monthlyFee(stage,t,base,n)
    const overseas=n===3
    const unavailable=year(t)<1998?'本年代尚未開放家庭自費留學。':p.interest<60?'孩子希望在國內完成學業。':undefined
    return {id:id+n,title,detail:'每月 '+money(fee)+'，按現價全年 '+money(fee*12)+'。',disabled:
      level===n?'目前方案':overseas?unavailable:undefined,
      forecast:level===n?undefined:'自下次月結起，每月'+(n>level?'多付 ':'省下 ')+money(Math.abs(fee-current))+'。',
      ...(n>=2?{confirm:'確認每月安排 '+money(fee)+'？可隨時調整，餘額不足時會動用周轉或累積欠款。'}:{})}
  })
  if(years<6)options.push({id:id+'care',title:'親自分擔照料',detail:'在 '+ym(t+carePolicy.periods)+' 前安排 '+
    carePolicy.companionship+' 個陪伴時段。每個照護階段可約一次，履約後生效。',
    disabled:p.careStage===stage.from?'本階段已約過照料。':a.repair!==-1?'已有陪伴約定。':undefined})
  return {id:p.id,title,detail,options}
}
function outstanding(p:Pupil){
  return p.help?.reduce((sum,h)=>sum+(h.remaining??0),0)??0
}
const methods={full:'全額資助',half:'資助一半',loan:'無息借款',refuse:'婉拒資助'}
const amount=(total:number,key:string)=>key==='refuse'?0:key==='half'?Math.round(total/2):total
function adultRow(g:Game,p:Pupil,k:Kin,id:string,years:number):Row|undefined{
  const f=home(g),t=g.w.t,need=request(g,p,k),balance=outstanding(p)
  if(!balance&&!need&&years>=29)return
  const options:Option[]=[]
  const total=need?rates(t)[0]*need.months:0
  const title=k.name+' · '+years+' 歲 · '+(need?need.title+' '+money(total):'獨立生活')
  const history=(p.help??[]).map(h=>ym(h.at)+' '+h.title+' · '+h.method+(h.paid?' '+money(h.paid):'')).join('、')
  const detail=(p.here&&p.qualification?p.qualification+'。':'')+'已自行負擔生活費。'+
    (need?'這次請求可在 '+ym(p.birth+(need.phase===22?25:29)*24)+' 前答覆，逾期自行安排。':'')+
    (history?history+'。':'')+(balance?'尚欠共同帳 '+money(balance)+'。':'')
  if(need)for(const [key,title] of Object.entries(methods)){
    const n=amount(total,key)
    options.push({id:id+key,title,detail:key==='refuse'?'不動用共同帳，孩子有些失望。':key==='loan'?
      '一年後起按年償還，保留兩個月基準薪資供周轉，每年最多還本金兩成。任一方離世後餘款免還。':
      '由共同帳一次轉入孩子個人帳，餘下安排由本人決定。',
      cost:n?moneyFlow('共同帳',f.cash,-n):'不另支出',disabled:affordable(f,n),
      confirm:'確定回覆'+k.name+'「'+title+'」？本次請求僅可答覆一次。'})
  }
  return {id:p.id,title,detail,options}
}
export function studentView(g:Game){
  const f=home(g),t=g.w.t,rows:Row[]=[]
  if(me(g).death)return rows
  for(const [i,p] of (f.arrangement?.pupils??[]).entries()){
    const k=g.kin.people.find(k=>k.id===p.id),years=age(p.birth,t)
    if(!k||(k.dead??Infinity)<=t||years<0)continue
    const id='edu-'+i+'-'+t+'-'
    if(years<22){
      if(p.here&&f.children.includes(p.birth))rows.push(schoolRow(g,p,k,id,years))
    }else{
      const row=adultRow(g,p,k,id,years)
      if(row)rows.push(row)
    }
  }
  return rows
}

export function spendEducation(g:Game,id:string){
  const option=studentView(g).flatMap(r=>r.options).find(o=>o.id===id)
  if(!option||option.disabled)throw Error(option?.disabled??'這次安排已失效。')
  const f=home(g),t=g.w.t,a=f.arrangement!,[,index,,key]=id.split('-')
  const p=a.pupils![Number(index)],k=g.kin.people.find(k=>k.id===p.id)!
  const years=age(p.birth,t)
  let text:string
  if(years<22){
    const stage=stageOf(years,p)
    if(key==='care'){
      p.careStage=stage.from
      a.repair=t+carePolicy.periods;a.careAt=0;a.lastCare=g.care
      a.task='分擔'+k.name+'的照料';a.schoolCompanion=Number(index)
      text='約好 '+ym(a.repair)+' 前留出 '+carePolicy.companionship+' 個時段，'+a.task+'。'
    }else{
      p.stage=stage.from;p.level=Number(key)
      text=k.name+'改為'+option.title+'，下次月結起每月 '+money(monthlyFee(stage,t,rates(t)[0],p.level))+'。'
    }
  }else{
    const {title,phase,months}=request(g,p,k)!
    const paid=amount(rates(t)[0]*months,key),loan=key==='loan',source='child-aid:'+k.id+':'+phase
    text=k.name+'的'+title+' · '+option.title+(paid?' '+money(paid):'')+'。'
    if(paid){
      if(!transfer(g,{id:source,from:family(f.id),to:k.id,cents:paid,kind:loan?'子女借款':'子女資助',text}))
        throw Error('這筆款項已經交付。')
      k.letters.push(source)
    }
    k.trust=limit(k.trust+(paid?loan?1:3:-3))
    const help=p.help??=[]
    help.push({at:t,title,phase,method:option.title,paid,...(paid?{source}:{}),...(loan?{remaining:paid}:{})})
  }
  g.briefing=text
  f.changes.push([t,text])
  note(g,'家計',text)
}

// 原借據只計一次。還款按子女個人帳可動用額結算，不把其餘額、收入透露給父母。
export function settleChildCredit(g:Game){
  const f=home(g),t=g.w.t
  for(const p of f.arrangement?.pupils??[]){
    if(!outstanding(p))continue
    const k=g.kin.people.find(k=>k.id===p.id)
    if(!k)continue
    for(const h of p.help??[]){
      if(!h.remaining||!h.source)continue
      if(me(g).death||(k.dead??Infinity)<=t){h.remaining=0;continue}
      if(t<=h.at||(t-h.at)%24||h.last===t)continue
      const cents=Math.min(h.remaining,Math.ceil(h.paid/5),k.cash-rates(t)[0]*2)
      if(cents<=0)continue
      const id=h.source+':return:'+t,text=k.name+'償還'+h.title+'借款 '+money(cents)+'。'
      if(!transfer(g,{id,from:k.id,to:family(f.id),cents,kind:'子女還款',text,links:[h.source]}))continue
      h.remaining-=cents;h.last=t
      k.letters.push(id)
      f.changes.push([t,text])
    }
  }
}
