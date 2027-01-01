import config from '../../../data/scenarios/officials.json' with {type:'json'}
import type {Entry,OfficeWorld,Person,Seat} from './model.ts'
import {clamp,pick,retireTick} from './appointments.ts'
import {activePost,buildPosts,entryPlaces,fields,index,local,places,postFrom,province,regionId,regionKey,title,yearAt} from './regions.ts'

const names=new WeakMap<OfficeWorld,Set<string>>()
function fullName(w:OfficeWorld,id:number,t:number,sex:Person['sex'],birth:number){
  let used=names.get(w)
  if(!used){
    used=new Set([...config.reserve,...w.people.map(p=>p.name)])
    names.set(w,used)
  }
  for(let i=0;i<320;i++){
    const part=(letters:string,n:number)=>letters[pick(w.seed,id,t,100+3*i+n,letters.length)]
    const generation=yearAt(birth)<1950?config.older:yearAt(birth)<1980?config.first:config.younger
    const name=part(config.last,0)+part(generation,1)+part(sex==='女'?config.female:config.male,2)
    if(!used.has(name)){
      used.add(name)
      return name
    }
  }
  throw Error('虛構姓名候選不足')
}
export function scheduleRetirement(w:OfficeWorld,p:Person){
  if(p.retire<=w.t)throw Error('取得新任職時已到退休年月')
  const list=w.departures[p.retire]??=[]
  list.push(p.id)
}
export function enroll(w:OfficeWorld,t:number,s:Seat,initial=false,entry?:Entry){
  if(s.person!==null)throw Error('名額已滿')
  const id=w.people.length
  const draw=(channel:number,n:number)=>pick(w.seed,id,t,channel+60,n)
  const sex=entry?.sex??(draw(0,100)<(s.grade>=3?19:33)?'女':'男')
  const counties=w.national?entryPlaces:places
  const home=entry?.home??(!initial||!s.chief||!local(s.place)?draw(1,3)===0&&local(s.place)?s.place:counties[draw(2,counties.length)].id:
    counties[(counties.findIndex(r=>r.id===s.place)+1+draw(1,counties.length-1))%counties.length].id)
  const tenure=initial?draw(3,6*24):0
  const from=initial&&w.national?Math.max(t-tenure,postFrom(s)):t-tenure
  const minimum=20+3*s.grade
  const maxAge=(sex==='男'?59:54)-Math.ceil(tenure/24)
  const age=initial?minimum+draw(4,1+maxAge-minimum):20+draw(4,5)
  const birth=entry?.birth??Math.floor((from-24*age)/2)*2-draw(5,12)*2
  const entered=entry?t:initial?birth+24*(18+draw(6,3)):t
  const qualified=yearAt(entered)<1977?['中專','中專','大專']:age>=22?['大專','大學','大學']:['中專','大專']
  const education=entry?.education??qualified[draw(7,qualified.length)]
  const party=entry?.party??(!!s.party||s.grade>=3||draw(8,100)<40+10*s.grade)
  const retire=retireTick(birth,sex,s.grade,w.national)
  const field=entry?.field&&fields.includes(entry.field)?entry.field:s.field
  const p:Person={
    id,name:entry?.name??fullName(w,id,t,sex,birth),birth,entered,home,sex,education,party,
    ...(party?{partyFrom:initial?entered:t}:{}),
    early:entry?'報到':initial?config.early[draw(9,config.early.length)]:yearAt(t)<1994?'畢業分配':'公開招錄',
    field,training:initial?draw(10,12):0,seat:s.id,grade:s.grade,
    merit:entry?52:46+draw(11,32),skill:clamp(entry?.skill??(46+draw(12,34))),
    trust:clamp(entry?.trust??(43+draw(13,34))),
    goal:entry?'立足崗位':config.goals[draw(14,config.goals.length)],ambition:entry?78:15+draw(15,85),
    integrity:68+draw(16,31),retire,terms:[{seat:s.id,from,reason:initial?'虛構前史':entry?'報到':yearAt(t)<1994?'畢業分配':'公開招錄'}],
    tours:[],inGrade:from,holdUntil:from+24,setbacks:0,links:[]
  }
  w.people.push(p)
  if(entry)names.get(w)?.add(p.name)
  scheduleRetirement(w,p)
  if(s.opening){
    p.terms[0].predecessor=s.opening.previous
    w.totals.vacancies.push(t-s.opening.since)
    delete s.opening
  }
  s.person=id
  w.totals.hired++
  return p
}

export function initialize(seed:number,at:number,protectedCities?:readonly string[],national=false):OfficeWorld{
  const w:OfficeWorld={
    seed,t:at,national,...(national&&protectedCities?{protectedCities:[...protectedCities]}:{}),seats:buildPosts(protectedCities,national,at),people:[],player:null,offer:null,nextOffer:0,departures:{},pending:[],
    totals:{hired:0,retired:0,promoted:0,moved:0,crossed:0,exchanges:0,vacancies:[],maxActing:0,gaps:0},
    supply:{demand:0,matched:0,qualified:0,gaps:[]},shortage:{}
  }
  for(const s of w.seats)enroll(w,at,s,true)
  // 對外調的初始班子，從當時確有空窗的縣級業務席補建基層任期。
  // 每個席位只有一條向前延伸的時間線，後任起日以前才可能接入前任。
  const countySeats=w.seats.filter(s=>local(s.place)&&s.grade===0&&!s.party)
  const next=countySeats.map(s=>w.people[s.person!])
  // 全國局先排資歷較短、可用時間最少的人選，保留試玩劇本原有排序。
  const officials=national?w.people.toSorted((a,b)=>b.entered-a.entered):w.people
  for(const p of officials){
    if(local(w.seats[p.seat!].place)||!p.grade)continue
    const current=p.terms[0]
    const remaining=p.entered+2*24
    const offset=drawOffset(p.id)
    let choice=-1,latest=-Infinity
    for(let k=0;k<countySeats.length;k++){
      const i=(k+offset)%countySeats.length
      const nextFrom=next[i].terms[0].from
      const end=Math.min(nextFrom,current.from)
      if(end<remaining||end<=latest)continue
      choice=i
      latest=end
      if(end===current.from)break
    }
    if(choice<0&&national&&p.grade<3)continue
    if(choice<0)throw Error('前史缺少不衝突的基層席位 '+p.id)
    const seat=countySeats[choice]
    p.terms.unshift({seat:seat.id,from:latest-2*24,to:latest,reason:'基層鍛鍊（虛構前史）'})
    next[choice].terms[0].predecessor=p.id
    next[choice]=p
  }
  function drawOffset(id:number){return pick(seed,id,at,96,countySeats.length)}
  return w
}
// 普通開局只啟用一名預留的辦事人員。機關沿用當期編制，不接管業務科長或處長的席位。
function entryDesk(w:OfficeWorld,t:number,entry:Entry):Seat{
  const id=w.seats.length
  const county=entry.home
  if(!entry.track){
    const rows=index(w).byPlace[county].filter(s=>s.grade===0&&!s.party)
    const base=rows.find(s=>entry.field===s.field)??rows[0]
    return {id,place:county,key:[regionKey(county),base.field,base.title,'報到'].join('/'),
      grade:0,field:base.field,chief:false,title:base.title,person:null}
  }
  if(!w.national)throw Error('機關報到限全國普通生涯。')
  const central=entry.track==='中央機關',secretary=entry.track==='領導秘書'
  const place=central?regionId('central'):province[county]
  const active=index(w).byPlace[place].filter(a=>activePost(a,t))
  const desk={id,place,grade:0,person:null,chief:false}
  if(secretary){
    if(!entry.party||!active.some(a=>a.party&&a.grade>=7))throw Error('此地目前無法安排黨務秘書。')
    return {...desk,field:'綜合',party:true,secretary:true,title:'省委辦公廳領導秘書',key:regionKey(place)+'/辦公廳/秘書/報到'}
  }
  const units=active.filter(a=>!a.party&&!a.chief&&a.grade===(central?3:2)&&a.agency!=='supervision')
  const base=units.find(a=>a.field===entry.field)??units.find(a=>a.field==='綜合')??units[0]
  if(!base)throw Error('所選年代及地區沒有可供報到的業務單位。')
  if(central){
    const seat={...desk,field:base.field,agency:base.agency,key:'central/'+base.agency+'/0',title:''}
    seat.title=title(seat,t)
    return seat
  }
  return {...desk,field:base.field,key:regionKey(place)+'/'+base.field+'/業務科/報到',
    title:base.title.replace(/科長$/,'辦事員')}
}
export function addPlayer(w:OfficeWorld,t:number,entry:Entry){
  if(t!==w.t||w.player!==null||!(w.national?entryPlaces:places).some(p=>p.id===entry.home)||t-entry.birth<18*24)throw Error('入職時間或地點無法安排')
  const s=entryDesk(w,t,entry)
  w.seats.push(s)
  const p=enroll(w,t,s,false,entry.track?{...entry,field:s.field}:entry)
  if(entry.track)p.terms[0].reason=entry.track+'報到'
  w.player=p.id
  w.joinedCounts={hired:w.totals.hired,retired:w.totals.retired,crossed:w.totals.crossed}
  w.nextOffer=t+24
  return p
}
