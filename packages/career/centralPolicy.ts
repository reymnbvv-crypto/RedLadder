// 中央專項沿用同一任期、同一批地方及原經手人。每次只辦當期，不推動普通生涯時鐘。
import plan from '../../data/scenarios/summitPolicy.json' with {type:'json'}
import {centralPanel,consultLeadership,profile} from './centralElection.ts'
import {applyPolicyReforms,policyDispatch,policyStep,policyView,type SummitPolicy} from './summitPolicy.ts'
import {held,type Summit} from './summit.ts'
import {regionId} from './officials/regions.ts'
import {type Hooks} from './officials.ts'
import {note,type Game} from './life.ts'
import {vitalState} from './vitality.ts'
import {age,dayLabel,firstDay,limit} from './time.ts'

export type NationalPolicy=Pick<SummitPolicy,'cycles'|'ballot'>&{history:Summit['history'];withdrawnAt?:string}
type Letter=NonNullable<NonNullable<Game['centre']>['letter']>
const places=plan.sites.map(x=>regionId(x.key))
const today=(g:Game)=>dayLabel(firstDay(g.w.t))
const invalid=()=>Error('本次中央議程已改變，請重新核對日期、分工與簽辦人。')
const prefix=(g:Game)=>'policy-'+g.centre!.year+'-'
const current=(g:Game)=>g.nationalPolicy?.cycles.findLast(o=>o.year===g.centre!.year)

// 只用當屆有效名冊挑選兩位候選人，優先沿用先前承辦人與具常委歷練者。
// 補入舊案經手人僅供核對及追記實績，名冊、當屆表決權及職權不變。
function panel(g:Game,h:Hooks):Summit{
  const s=centralPanel(g,h,today(g)),o=current(g),cycles=g.nationalPolicy?.cycles??[]
  const prior=[o?.lead,o?.disaster?.by,o?.findings?.by]
  const nominee=s.people.filter(p=>p.id!==s.player&&held(s,p.id,'政治局委員'))
  const tier=(id:number)=>prior.includes(id)?0:held(s,id,'政治局常委')?1:2
  nominee.sort((a,b)=>tier(a.id)-tier(b.id)||b.birth.localeCompare(a.birth)||a.id-b.id)
  const people:Summit['people']=[]
  for(const p of s.people)people[p.id]=p
  const lookup=(id:number)=>{people[id]??=profile(g,g.w.people[id],h)}
  lookup(s.player)
  for(const q of cycles)if(!q.follow){
    lookup(q.owner)
    if(q.lead!==undefined)lookup(q.lead)
  }
  s.people=people
  s.phase='施政'
  s.policy={areas:Object.fromEntries(places.map(id=>[id,g.locals[id]])),cycles,
    nominees:nominee.slice(0,2).map(q=>q.id),ballot:g.nationalPolicy?.ballot}
  return s
}
function send(g:Game,kind:Letter['kind'],title:string,body:string,options:Letter['decision']['options']){
  const c=g.centre!,serial=++c.serial
  c.letter={kind,decision:{kind:'中央施政',title,body,facts:[
    {label:'程序日',value:today(g)+' · 本局推演'}
  ],options:options.map(q=>({...q,id:'high-'+q.id+'-'+serial}))}}
}
function file(g:Game,s:Summit,text:string){
  g.nationalPolicy!.history.push({date:s.date,text})
  note(g,'中央施政',s.date+' · '+text)
}
function offer(g:Game,s:Summit){
  const d=policyView(s)
  const options=d.options.map(q=>{
    const id=q.id.match(/-(?:team|flood|counter|recommend|promise)-(\d+)$/)?.[1]
    if(id===undefined)return q
    const p=g.w.people[Number(id)]
    return {...q,detail:age(p.birth,g.w.t)+' 歲。'+q.detail}
  })
  send(g,current(g)?.stage==='會商'?'簽署':'選擇',d.title,d.detail.join('\n'),options)
}
// 同一批地方的財政、債務、橋況皆可能已被其他日常施政改變。只回填本次實際變動，
// 個人數值以差額入帳，不能把含共事支持及年內考核加成的臨時計分當作永久實績。
function commit(g:Game,s:Summit,q:Summit){
  const c=g.centre!,state=g.nationalPolicy??={cycles:[],history:[]}
  state.cycles=q.policy!.cycles
  for(const id of places)Object.assign(g.locals[id],q.policy!.areas[id])
  for(const before of s.people.filter(Boolean)){
    const id=before.id,after=q.people[id],p=g.w.people[id]
    if(p.death)continue
    if(before.merit!==after.merit)p.merit=limit(p.merit+after.merit-before.merit)
    if(before.support!==after.support)p.trust=limit(p.trust+after.support-before.support)
    if(id===g.w.player){
      g.energy=after.energy
      if(before.health!==after.health)g.health=limit(g.health+after.health-before.health)
    }else if(before.energy>after.energy){
      const v=vitalState(g,p)
      v.fatigue=limit(v.fatigue+before.energy-after.energy)
    }
  }
  c.promises=q.promises
  if(q.successor!==undefined){
    c.successor=q.successor
    if(current(g)?.successor===q.successor)c.successorYear=c.year+5
  }else{
    delete c.successor
    delete c.successorYear
  }
}
function resolve(g:Game,s:Summit,action:string,automatic=false){
  const receipt=action===prefix(g)+'receipt'
  const q=policyStep(s,action),{summary,details}=policyDispatch(s,q,action)
  commit(g,s,q)
  const text=(automatic?q.people[q.player].name+'接辦原案。':'')+summary+details
  file(g,q,text)
  if(automatic)return
  send(g,receipt?'回執':'查閱',receipt?'跨屆養護回執':'中央施政 · 辦理結果',text,
    [{id:prefix(g)+(receipt?'receipt':'read'),title:receipt?'簽收原案回執':'查閱結果',
      detail:receipt?'現任已按原案回查。收悉不變更檢查結論、經手責任或職權。':'辦理結果留卷，查閱不重複動支。'}])
}
export function nationalPolicyTick(g:Game,h:Hooks):void{
  const c=g.centre
  if(!c||c.letter||c.queue.length||!g.w.leadership||g.ended)return
  const date=today(g),opening=(c.year+1)+'-04-01',o=current(g),cycles=g.nationalPolicy?.cycles??[]
  if(g.nationalPolicy?.withdrawnAt===date)return
  const revisit=date>=opening&&cycles.some(a=>a.year<c.year&&a.started&&!a.follow)
  const due=o?o.stage!=='交接'&&!!o.due&&o.due<=date:date===opening
  const reform=cycles.some(a=>a.reform?.due&&a.reform.due<=date)
  if(!due&&!revisit&&!reform)return
  const s=panel(g,h)
  if(reform){
    applyPolicyReforms(s)
    for(const r of s.history)file(g,s,r.text)
    s.history=[]
  }
  const head=s.people.find(p=>p&&held(s,p.id,'總書記')&&held(s,p.id,'中央委員'))
  if(!head)return
  // 按現任職權完成回查才寄送回執。離任後本人只能簽收，不能控制檢查結論。
  if(revisit){resolve(g,s,prefix(g)+'receipt');return}
  if(!due)return
  if(head.id===s.player){offer(g,s);return}
  if(!o||o.stage==='接班')return
  // 若屆中已改由他人主持，原署名及原支出不變，未完成的辦理交部門續辦。
  s.player=head.id
  const mode=o.stage==='會商'?'team-office':o.stage==='汛情'?'flood-local':
    o.decision==='暫緩'?'check-approve':'check-office'
  resolve(g,s,prefix(g)+mode,true)
}
export function answerNationalPolicy(g:Game,h:Hooks,id:string):void{
  const c=g.centre,d=c?.letter
  if(!c||!d||d.decision.kind!=='中央施政'||!d.decision.options.some(a=>a.id===id&&!a.disabled)||
     !id.startsWith('high-'+prefix(g))||!d.decision.facts[0].value.startsWith(today(g)))throw invalid()
  if(d.kind==='查閱'||d.kind==='回執'){
    delete c.letter
    note(g,'中央紀事',today(g)+' · '+d.decision.title+'已'+(d.kind==='回執'?'簽收。':'查閱。'))
    nationalPolicyTick(g,h)
    return
  }
  const s=panel(g,h),action=id.slice(5,id.lastIndexOf('-'))
  // 同期末才立案或變更分工時，來文可能早於失權送達。撤回必須早於記票及扣款。
  if(!held(s,s.player,'中央委員')||!held(s,s.player,'總書記')||!policyView(s).options.some(a=>a.id===action)){
    const text=d.decision.title+'因本期職權或承辦條件改變已撤回。未執行原答覆，未動支。'
    g.nationalPolicy??={cycles:[],history:[]}
    g.nationalPolicy.withdrawnAt=s.date
    file(g,s,text)
    send(g,'查閱','中央施政 · 來文撤回',text,[{id:prefix(g)+'read',title:'查閱結果',detail:'後續由現任依當時分工另辦。'}])
    return
  }
  if(action.startsWith(prefix(g)+'team-')){
    consultLeadership(g,h,id)
    s.policy!.ballot=g.nationalPolicy!.ballot
  }
  resolve(g,s,action)
}
