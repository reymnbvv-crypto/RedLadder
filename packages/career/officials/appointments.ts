import config from '../../../data/scenarios/officials.json' with {type:'json'}
import type {Candidate,Hooks,LinkKind,OfficeWorld,Person,Seat,Supply} from './model.ts'
import {boss,index,local,prefecture,province,provincial,regions,yearAt} from './regions.ts'

// 人事抽籤獨立於家庭事件、姓名和介面查詢。引數包含任免發生時間和席位。
export function pick(seed:number,id:number,t:number,channel:number,n:number){
  let x=seed^Math.imul(id+1,0x9e3779b1)^Math.imul(t+11,0xa6df29bb)^Math.imul(channel,0x9e1ab2f3)
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)%n
}
export const clamp=(n:number)=>Math.min(100,Math.max(0,Math.round(n)))
export function link(w:OfficeWorld,a:number,b:number,kind:LinkKind,other:LinkKind=kind){
  if(a===b)return
  w.people[a].links.push([w.t,kind,b])
  w.people[b].links.push([w.t,other,a])
}
export function retireTick(birth:number,sex:Person['sex'],grade:number){
  // 2015 年後縣處級女幹部按 60 歲試算（特殊組別的延退待核）。
  if(sex==='女'&&grade>=3&&yearAt(birth+55*24)>=2015)return birth+60*24
  const original=birth+24*(sex==='男'?60:55)
  const elapsed=original-24*(2025-1979)
  return original+(elapsed<0?0:2*Math.min(36,1+Math.floor(elapsed/8)))
}
const currentRules=(t:number)=>config.rules.findLast(r=>r.from<=yearAt(t))??config.rules[0]
export function canRecommend(w:OfficeWorld,id:number,t:number){
  const me=w.player===null?undefined:w.people[w.player]
  const target=w.people[id]
  if(!me||!target||me.seat===null||target.seat===null||me.assignment||target.assignment)return false
  return me.grade>target.grade&&w.seats[me.seat].place===w.seats[target.seat].place
    &&(me.discipline??0)<=t&&(!target.recommend||t-target.recommend.at>=24)
}
function experienced(w:OfficeWorld,p:Person,t:number){
  let ticks=0
  for(const term of p.terms)if(local(w.seats[term.seat].place))ticks+=(term.to??t)-term.from
  for(const tour of p.tours)if(local(tour.place)&&!local(w.seats[p.terms.find(q=>q.from<=tour.from&&(q.to??t)>tour.from)!.seat].place))ticks+=tour.until-tour.from
  return ticks
}
export function eligibility(w:OfficeWorld,id:number,seat:number,t:number):string{
  const p=w.people[id],s=w.seats[seat]
  if(!p||!s||p.seat===null||p.seat===seat||p.entered>t||p.retire<=t)return '不在職或已到齡'
  if((p.discipline??-Infinity)>t)return '考察暫停'
  if(p.assignment&&p.assignment.until>t)return '正在交流'
  if(p.holdUntil>t)return '尚在原職交接期'
  if(s.grade<p.grade||s.grade>p.grade+1)return '職務層次不符'
  const rule=currentRules(t)
  if(s.chief&&rule.rotation&&local(s.place)&&p.home===s.place)return '成長地迴避'
  if(s.grade>=5&&(!p.party||p.partyFrom===undefined||t-p.partyFrom<3*24))return '缺少試點高階黨務年資'
  if(s.grade>=3&&rule.degree&&p.education==='中專'&&p.training<12)return '學歷或進修不足'
  if(p.grade===s.grade)return ''
  if(s.grade>=5&&rule.degree&&p.training<12)return '試點廳級提拔要求累計十二個月培訓'
  if(t-p.inGrade<rule.years[s.grade]*24)return '現級年資尚不足 '+rule.years[s.grade]+' 年'
  if(s.grade>=3){
    if(t-p.entered<5*24)return '工齡未滿五年'
    if(experienced(w,p,t)<rule.townYears*24)return '基層經驗不足'
    if(rule.rotation&&p.terms.filter(term=>w.seats[term.seat].grade===p.grade).length<2&&
      !p.tours.some(o=>o.kind==='掛職'&&o.from>=p.inGrade&&o.until<=t))return '還需要同級交流或掛職經驗'
  }
  return ''
}
function willing(p:Person,origin:number,s:Seat,t:number,pressure:number){
  if(origin===s.place||p.home===s.place)return true
  const away=province[origin]!==province[s.place]
  if(pressure>=80||(away&&pressure>=45)||p.goal==='返鄉安家')return false
  if(p.goal==='安穩任滿'&&p.retire-t<6*24)return false
  if(away&&p.goal!=='跨省歷練'&&p.ambition<68)return false
  return true
}
function sponsor(w:OfficeWorld,p:Person,t:number){
  const r=p.recommend
  if(r&&t>=r.at&&t-r.at<48&&r.by!==p.id){
    const by=w.people[r.by]
    if(by?.seat!=null&&!by.assignment&&(by.discipline??-Infinity)<=t&&by.grade>p.grade)return r.by
  }
  return null
}
// 考察分數不能跳過資格。分數只供組織比較，傳給當事人的評語不洩露對手私事。
export function evaluate(w:OfficeWorld,p:Person,s:Seat,t:number):Candidate{
  const old=w.seats[p.seat!]
  const same=p.field===s.field,known=old.place===s.place
  const endorsed=sponsor(w,p,t)
  const merit=p.merit*.25
  const fit=Math.min(100,34+Math.min(20,(t-p.inGrade)/8)+(same?24:0)+(known?14:0)+Math.min(10,p.training))*.20
  const trust=clamp(p.trust+(endorsed===null?0:12))*.15
  const skill=p.skill*.15
  const team=(50+p.trust*.2+(known?18:0)+(endorsed===null?0:12))*.10
  const integrity=p.integrity*.10
  const growth=(Math.min(50,(p.retire-t)/12)+p.ambition/2)*.05
  const reason=endorsed!==null?'獲原單位具名推薦':p.merit>=80?'前任工作實績突出':
    same?'具備'+s.field+'方面的業務經歷':known?'熟悉當地業務與班子':p.skill>75?'專業能力較強':'有可銜接的任職經驗'
  return {id:p.id,score:Math.round((merit+fit+trust+skill+team+integrity+growth)*100),sponsor:endorsed,reason}
}

// 先由所在地推薦，再從同省及跨省交流名冊補入。其他地區也能爭取該缺。
// 每個職位的候選人獨立判定，正式生效前再核一次當時的任職資格。
export function nominees(w:OfficeWorld,s:Seat,t:number,h:Hooks,reserved:Set<number>){
  const ix=index(w)
  const interested:Candidate[]=[]
  const start=t+2
  const openToPlayer=w.nextOffer<=t&&!w.offer&&!w.pendingTour
  const allowTransfer=!s.opening?.viaExchange&&s.grade>0&&pick(w.seed,s.id,t,44,5)===0
  const cross=pick(w.seed,s.id,t,42,5)===0
  function consider(old:Seat){
    const id=old.person
    if(id===null||reserved.has(id))return
    const p=w.people[id]
    if(id===w.player&&(!openToPlayer||p.assignment))return
    if(old.grade===s.grade&&s.grade>0&&!allowTransfer)return
    if(old.grade===s.grade&&(old.place===s.place&&old.field===s.field||t-p.terms.at(-1)!.from<3*24))return
    if(eligibility(w,id,s.id,start)||p.retire<=start+24||p.terms.at(-1)!.from>t-24)return
    if(p.id!==w.player){
      if(!willing(p,old.place,s,t,h.family(p.id)))return
      if(p.grade===s.grade&&p.goal==='安穩任滿')return
      if(p.grade===s.grade&&old.place!==s.place&&p.goal!=='跨省歷練'&&p.goal!=='返鄉安家'&&p.ambition<55)return
      const stance=old.grade===s.grade?28:65
      const desire=stance+p.ambition/4+
        (p.goal==='專業深耕'?(s.field===p.field?16:-20):p.goal==='爭取主政'&&s.chief?22:
          p.goal==='進入省直'&&provincial(s.place)?20:p.goal==='安穩任滿'?-25:0)
      if(pick(w.seed,p.id,t,s.id+123,100)>=desire)return
    }
    interested.push(evaluate(w,p,s,t))
  }
  // 職缺多時不掃描全省名冊。先列本地符合者，再抽查外地調入意願。
  for(const old of ix.byPlace[s.place])if(old.grade===s.grade||old.grade===s.grade-1)consider(old)
  const reach=(grade:number,n:number)=>{
    const pool=ix.byGrade[grade],offset=pick(w.seed,s.id,t,grade,pool.length)
    for(let k=0;k<pool.length&&(k<n||interested.length===0);k++){
      const old=pool[(k+offset)%pool.length]
      if(old.place===s.place)continue
      if(!cross&&province[old.place]!==province[s.place]&&interested.length)continue
      consider(old)
    }
  }
  reach(s.grade-1,16)
  if(allowTransfer||!interested.length)reach(s.grade,10)
  if(w.player!==null&&openToPlayer&&!interested.some(c=>c.id===w.player)){
    const p=w.people[w.player]
    if(p.seat!==null){
      const old=w.seats[p.seat]
      const district=prefecture[old.place]===prefecture[s.place]&&!provincial(old.place)&&!provincial(s.place)
      const chance=p.grade>=3?0:district?40:p.field===s.field?20:5
      if(old.place!==s.place&&(cross||province[old.place]===province[s.place])&&
        pick(w.seed,p.id,t,190+s.id,100)<chance&&(s.grade===p.grade+1||s.grade===p.grade&&allowTransfer))consider(old)
    }
  }
  interested.sort((a,b)=>b.score-a.score||a.id-b.id)
  const finalists=interested.slice(0,3)
  // 受徵詢的本人可回覆是否參加考察。一般人事未進入前三時依然留任。
  if(openToPlayer&&w.player!==null){
    const application=interested.find(c=>c.id===w.player)
    if(application&&!finalists.includes(application)&&application.score>=finalists[0].score-750)finalists.push(application)
  }
  return finalists
}

// 二分圖最大匹配只做預警，不會在預測時任命、調整任期或消耗亂數。
export function matchPosts(rows:number[][]){
  const personToSeat=new Map<number,number>()
  const matched=new Set<number>()
  function augment(i:number,checked:Set<number>):boolean{
    for(const id of rows[i]){
      if(checked.has(id))continue
      checked.add(id)
      const prev=personToSeat.get(id)
      if(prev===undefined||augment(prev,checked)){
        personToSeat.set(id,i)
        return true
      }
    }
    return false
  }
  for(let i=0;i<rows.length;i++){
    const free=rows[i].find(id=>!personToSeat.has(id))
    if(free!==undefined){personToSeat.set(free,i);matched.add(i)}
    else if(augment(i,new Set()))matched.add(i)
  }
  return {matched,personToSeat}
}
const allRegions=regions.reduce((mask,r)=>mask|1<<r.id,0)
const provinces=regions.map(r=>regions.reduce((mask,x)=>x.province===r.province?mask|1<<x.id:mask,0))

export function gradeForecast(w:OfficeWorld,t:number,pressure:(id:number)=>number=()=>0,years=1):Supply{
  const then=t+24*years
  const ix=index(w),gaps:Supply['gaps']=[]
  const rule=currentRules(then)
  let demand=0,qualified=0,matched=0
  let extras:Seat[]=[]
  // 由高至低結算需求。上級人選留下的空缺一併放入下一級比對，同一人只屬於一個職級。
  for(let grade=ix.byGrade.length-1;grade>0;grade--){
    const seats=extras
    extras=[]
    for(const s of ix.byGrade[grade])if(s.person===null||w.people[s.person].retire<=then)seats.push(s)
    if(!seats.length)continue
    demand+=seats.length
    // 試點共 26 個單位，一個整數表示允許交流的地區，主官席另外排除成長地。
    if(regions.length>31)throw Error('擴區時請同步擴充地區集合')
    let leaders=0,others=0
    for(const s of seats){
      if(rule.rotation&&s.chief&&local(s.place))leaders|=1<<s.place
      else others|=1<<s.place
    }
    const generic=ix.byGrade[grade].find(a=>!a.chief)!
    const pools:{id:number;mask:number;home:number}[]=[]
    const near:number[][]=regions.map(()=>[])
    for(const old of ix.byGrade[grade-1]){
      const id=old.person
      if(id===null||eligibility(w,id,generic.id,then))continue
      const p=w.people[id],load=pressure(id)
      let mask=(1<<old.place)|(1<<p.home)
      if(load<80&&p.goal!=='返鄉安家'&&!(p.goal==='安穩任滿'&&p.retire-then<6*24)){
        mask|=provinces[old.place]
        if(load<45&&(p.goal==='跨省歷練'||p.ambition>=68))mask=allRegions
      }
      if(!(mask&(others|leaders&~(1<<p.home))))continue
      near[old.place].push(pools.length)
      pools.push({id,mask,home:p.home})
    }
    qualified+=pools.length
    // 先嘗試產生完整的本地優先匹配，失敗才展開全部候選邊做增廣。
    const taken=new Set<number>()
    function choices(s:Seat){
      const avoid=rule.rotation&&s.chief&&local(s.place)
      const bit=1<<s.place
      const candidates:number[]=[]
      for(const {id,mask,home} of pools)if((mask&bit)&&(!avoid||home!==s.place))candidates.push(id)
      return candidates
    }
    for(const s of seats){
      const avoid=rule.rotation&&s.chief&&local(s.place)
      const bit=1<<s.place
      const home=near[s.place].find(i=>!taken.has(pools[i].id)&&(!avoid||pools[i].home!==s.place))
      const p=home===undefined?pools.find(v=>(v.mask&bit)&&(!avoid||v.home!==s.place)&&!taken.has(v.id)):pools[home]
      if(!p)break
      taken.add(p.id)
    }
    if(taken.size!==seats.length){
      const result=matchPosts(seats.map(choices))
      taken.clear()
      for(const id of result.personToSeat.keys())taken.add(id)
      seats.forEach((s,i)=>{
        if(result.matched.has(i))return
        const group=gaps.find(g=>g.place===s.place&&g.grade===s.grade)
        if(group)group.count++
        else gaps.push({place:s.place,grade:s.grade,count:1})
      })
    }
    matched+=taken.size
    if(grade>1)for(const id of taken)extras.push(w.seats[w.people[id].seat!])
  }
  return {demand,qualified,matched,gaps}
}
export function mentor(w:OfficeWorld,p:Person,t:number){
  if(p.grade<1||p.seat===null)return
  const juniors=index(w).byPlace[w.seats[p.seat].place].flatMap(s=>{
    if(s.person!==null&&s.grade===p.grade-1){
      const target=w.people[s.person]
      if(!target.recommend&&target.id!==w.player&&boss(w,target.id)===p)return [target]
    }
    return []
  })
  const target=juniors.sort((a,b)=>b.merit-a.merit||a.id-b.id)[0]
  if(!target)return
  target.recommend={at:t,by:p.id}
  link(w,p.id,target.id,'推薦','獲薦')
  target.training+=2
  return target
}
