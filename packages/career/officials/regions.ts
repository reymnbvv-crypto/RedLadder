import {activeAt,mandate} from '../../domain/authority.ts'
import config from '../../../data/scenarios/officials.json' with {type:'json'}
import {mayServe,mayVote,type OfficeWorld,type Person,type Seat} from './model.ts'

// 數字編號只供同版陣列索引。事件、區劃親子關係及史料保留席以劇本識別碼銜接。
const districts=config.districts
const provinces=new Map<string,string>()
for(const d of districts){
  if(provinces.has(d.provinceKey)&&provinces.get(d.provinceKey)!==d.province)throw Error('省級地區識別碼衝突')
  provinces.set(d.provinceKey,d.province)
}
export const places=districts.flatMap(({province,city,key,counties,countyKeys})=>{
  const keys:Record<string,string|undefined>=countyKeys
  return counties.map(county=>({key:keys[county]??'',level:'county' as const,parentKey:key,province,city,county}))
}).map((r,id)=>({...r,id}))
export const regions=[
  ...places,
  ...districts.map(({key,provinceKey,province,city},i)=>({
    id:places.length+i,key,level:'prefecture' as const,parentKey:provinceKey,province,city,county:''})),
  ...[...provinces].map(([key,province],i)=>({
    id:places.length+districts.length+i,key,level:'province' as const,parentKey:key,province,city:'',county:''}))
]
const ids=new Map<string,number>()
for(const {id,key} of regions){
  if(typeof key!=='string'||!key.trim()||ids.has(key))throw Error('地區識別碼缺漏或重複')
  ids.set(key,id)
}
function region(place:number){
  const r=regions[place]
  if(!r)throw Error('查無地區編號')
  return r
}
export const regionKey=(place:number)=>region(place).key
export function regionId(key:string){
  const id=ids.get(key)
  if(id===undefined)throw Error('查無地區識別碼')
  return id
}
export const prefecture=regions.map(r=>r.level==='county'?regionId(r.parentKey):r.id)
export const province=prefecture.map(p=>regionId(regions[p].parentKey))
const districtById=new Map(districts.map(d=>[regionId(d.key),d]))
export const yearAt=(t:number)=>1979+Math.floor(t/24)
export const local=(place:number)=>region(place).level==='county'
export const provincial=(place:number)=>region(place).level==='province'
export const parentOf=(p:number)=>local(p)?prefecture[p]:province[p]
export const fields=config.fields

export function districtName(place:number,t:number){
  if(provincial(place))return ''
  const d=districtById.get(prefecture[place])!
  return yearAt(t)<d.change?d.old:d.city
}
export function placeName(place:number,t:number){
  const r=regions[place]
  return r.province+districtName(place,t)+r.county
}
export function gradeName(grade:number,t:number){
  if(grade===0&&yearAt(t)<1993)return '一般幹部'
  if(grade===0&&yearAt(t)>=2019)return '一級科員'
  return config.grades[grade]??'未定級'
}
export const regionalReforms=(t:number)=>districts.flatMap(d=>t===(d.change-1979)*24?[{place:regionId(d.key),...d}]:[])

// 試點席次與史料席次隔離。同級別的黨務與行政班子分開登記。
export function buildPosts(protectedCities:readonly string[]=config.reservedFirstSecretary):Seat[]{
  const seats:Seat[]=[]
  const protectedKeys=new Set([...config.reservedFirstSecretary,...protectedCities])
  for(const key of protectedKeys)if(regions[regionId(key)].level!=='prefecture')throw Error('保留席須對應地市識別碼')
  for(const {id:place,key} of regions){
    const ordinals=new Map<string,number>()
    function postKey(field:string,post:string){
      const unit=field+'/'+post
      const n=(ordinals.get(unit)??0)+1
      ordinals.set(unit,n)
      return key+'/'+unit+'/'+n
    }
    function add(field:string,grade:number,post:string,chief=false){
      seats.push({id:seats.length,key:postKey(field,post),field,grade,title:post,place,chief,person:null})
    }
    function party(field:string,grade:number,post:string,committee=false,chief=false){
      seats.push({id:seats.length,key:postKey(field,post),field,grade,title:post,place,chief,party:true,committee,person:null})
    }
    if(local(place)){
      for(const field of fields){
        const office=field==='綜合'?'縣府辦':'縣'+field+'部門'
        for(let i=0;i<4;i++)add(field,0,office+'辦事員')
        add(field,1,office+'副主任')
        add(field,1,office+'副主任')
        add(field,2,office+'主任')
      }
      // 較小的民政與商業單位各編一組，不套用七席的業務單位架構。
      for(const field of config.smallFields){
        const office='縣'+field+'部門'
        add(field,0,office+'辦事員')
        add(field,1,office+'副主任')
        add(field,2,office+'主任')
      }
      for(const field of fields.slice(0,4))add(field,3,'副縣長（'+field+'）')
      add('綜合',4,'縣長',true)
      for(const field of config.partyOffices){
        const office=field==='綜合'?'縣委辦公室':'縣委'+field+'部'
        party(field,0,office+'幹事')
        party(field,1,office+'副科長')
        party(field,2,office+'科長')
        party(field,3,office+(field==='綜合'?'主任':'部長'),true)
      }
      party('綜合',3,'縣委副書記',true)
      party('綜合',4,'縣委書記',true,true)
    }else if(provincial(place)){
      for(const field of fields){
        add(field,2,'省直'+field+'業務科科長')
        add(field,3,'省直'+field+'處副處長')
        add(field,4,'省直'+field+'處處長')
        // 各業務線另有計畫處，可在本省累積兩個不同崗位的真實任期。
        add(field,3,'省直'+field+'計畫處副處長')
        add(field,3,'省直'+field+'計畫處副處長')
        add(field,4,'省直'+field+'計畫處處長')
        add(field,4,'省直'+field+'綜合處處長')
        add(field,5,'省直'+field+'部門副職')
        if(fields.indexOf(field)<2)add(field,6,'省直'+field+'部門正職',true)
      }
      for(const field of config.partyOffices){
        const office=field==='綜合'?'省委辦公廳':'省委'+field+'部'
        party(field,2,office+'業務科科長')
        party(field,3,office+'業務處副處長')
        party(field,4,office+'業務處處長')
        party(field,5,office+'分管副職',true)
      }
      // 省級常委與副省級部長留到後續版本。此處僅設廳局級黨務職位。
      party('綜合',6,'省直機關工委常務副書記',true)
    }else{
      for(const field of fields.slice(0,5)){
        add(field,2,field+'部門業務科科長')
        add(field,3,field+'部門副職')
        add(field,4,field+'部門正職')
        // 地市另設對口事業單位，讓副處幹部能先主持專項工作，再競逐副廳職務。
        add(field,4,field+'事業單位負責人')
      }
      for(const field of fields.slice(0,4))add(field,5,'副市長（'+field+'）')
      add('綜合',6,'市長',true)
      for(const field of config.partyOffices){
        const office=field==='綜合'?'市委辦公室':'市委'+field+'部'
        party(field,2,office+'科長')
        party(field,3,office+'副處長')
        party(field,4,office+(field==='綜合'?'副主任':'副部長'))
        party(field,5,office+(field==='綜合'?'主任':'部長'),true)
      }
      party('綜合',5,'市委副書記',true)
      if(!protectedKeys.has(key))party('綜合',6,'市委書記',true,true)
    }
  }
  return seats
}
export function title(s:Seat,t:number){
  const y=yearAt(t)
  if(s.party){
    if(!local(s.place)&&!provincial(s.place)&&districtName(s.place,t).endsWith('地區'))return s.title.replace('市委','地委')
    return s.title
  }
  if(y<1967&&local(s.place))return '縣'+s.field+'口'+(['幹事','副職','正職'][s.grade]??'幹部')
  if(local(s.place)&&y<1981){
    if(s.chief)return '縣革委會主任'
    if(s.grade===3)return '縣革委會副主任（'+s.field+'）'
    return '縣革委會'+s.field+'口'+['幹事','副組長','組長'][s.grade]
  }
  if(!local(s.place)&&!provincial(s.place)&&districtName(s.place,t).endsWith('地區')){
    if(s.chief)return '行署專員'
    if(s.grade===5)return '行署副專員（'+s.field+'）'
    return '行署'+s.title
  }
  if(local(s.place)&&s.field==='財政'&&s.grade===2)return '縣財政局局長'
  if(s.grade===0&&y>=1993)return s.title.replace('辦事員','科員')
  return s.title
}

// 索引僅含席位的固定位置。實際現任、掛職及代理均讀本局，讀檔後按需重建。
type SeatIndex={byPlaceGrade:Seat[][][];byPlace:Seat[][];byGrade:Seat[][];retained:number}
const indexes=new WeakMap<OfficeWorld,SeatIndex>()
export function index(w:OfficeWorld){
  let ix=indexes.get(w)
  if(!ix||ix.retained!==w.seats.length){
    const byPlace:Seat[][]=regions.map(()=>[])
    const byGrade:Seat[][]=config.grades.map(()=>[])
    const byPlaceGrade:Seat[][][]=regions.map(()=>config.grades.map(()=>[]))
    for(const s of w.seats){
      if(s.closedAt!==undefined)continue
      byPlace[s.place].push(s)
      byPlaceGrade[s.place][s.grade].push(s)
      byGrade[s.grade].push(s)
    }
    ix={byPlaceGrade,byPlace,byGrade,retained:w.seats.length}
    indexes.set(w,ix)
  }
  return ix
}
export function dutySeat(w:OfficeWorld,p:Person){
  return p.assignment?w.seats[p.assignment.seat]:p.seat===null?undefined:w.seats[p.seat]
}
export function holder(w:OfficeWorld,s:Seat,allowActing=true){
  if(s.closedAt!==undefined&&w.t>=s.closedAt)return undefined
  const agent=s.opening?.agent
  const id=mandate(s.person,allowActing&&s.opening&&activeAt(w.t,s.opening.since,s.opening.expires)?agent??null:null)
  if(id==null)return undefined
  const p=w.people[id]
  if(!p||p.seat===null||p.retire<=w.t||p.assignment||!mayServe(p,w.t))return undefined
  const term=p.terms.at(-1)
  if(!term||term.seat!==p.seat||!activeAt(w.t,term.from,term.to)||w.seats[p.seat].person!==id)return undefined
  if(s.person!==null&&p.seat!==s.id||s.party&&!p.party)return undefined
  if(s.person===null&&(w.seats[p.seat].place!==s.place||p.grade!==s.grade-1||
    !!w.seats[p.seat].party!==!!s.party||familyConflict(w,id,s,w.t)))return undefined
  return p
}
export function boss(w:OfficeWorld,id:number){
  const p=w.people[id]
  const work=p&&dutySeat(w,p)
  if(!work)return undefined
  if(p.assignment){
    const host=holder(w,work)
    if(host&&host!==p&&!conflicts(w,id,host.id))return host
  }
  const {byPlace}=index(w)
  let place=work.place
  for(;;){
    let found:Person|undefined
    let best=Infinity
    for(const s of byPlace[place]){
      if(s.grade<=work.grade||!!s.party!==!!work.party)continue
      // 同權重沿用名冊第一位。不能優於已核定人選的席位，無須再查現任與代理資格。
      const weight=s.grade+(s.field===work.field||s.chief&&!provincial(place)?0:4)
      if(weight>=best)continue
      const manager=holder(w,s)
      if(!manager||manager===p||conflicts(w,id,manager.id))continue
      best=weight
      found=manager
    }
    if(found||provincial(place))return found
    place=parentOf(place)
  }
}

// 班子以當時在任者為準。借調、代理或掛職本身不授予議事權。
// 省直只形成部務協調組，不推定省委常委身分。
export function committee(w:OfficeWorld,place:number):Person[]{
  const board:Person[]=[]
  for(const seat of index(w).byPlace[place]){
    const government=!seat.party&&(seat.chief||!provincial(place)&&seat.field==='綜合'&&seat.grade===(local(place)?3:5))
    if(!seat.committee&&!government)continue
    const officer=holder(w,seat,false)
    if(officer&&mayVote(officer,w.t))board.push(officer)
  }
  return board
}

export function conflicts(w:OfficeWorld,a:number,b:number){
  return (a===w.player&&b===w.spouse)||(a===w.spouse&&b===w.player)
}
// 這是虛構試點的職務衝突範圍。僅有個案利害關係時另查個案迴避。
export function conflictsInPost(_w:OfficeWorld,a:Seat,b:Seat,t:number){
  if(a.place!==b.place)return false
  // 縣市主官管轄全地。省直部門正職僅管本部門，組織線仍另查。
  if(!provincial(a.place)&&(a.chief||b.chief))return true
  if(yearAt(t)>=1995&&(a.field==='組織'||b.field==='組織'))return true
  return !!a.party===!!b.party&&a.field===b.field
}

// 正式調任、借掛職及代理都要核對對方的保留席與實際工作地。
// 配偶已退休則不再有職務衝突，涉及配偶本人的個案仍另行迴避。
export function familyConflict(w:OfficeWorld,id:number,s:Seat,t:number){
  if(w.spouse===undefined||w.player===null||id!==w.player&&id!==w.spouse)return false
  const other=w.people[id===w.player?w.spouse:w.player]
  if(other?.seat==null||other.retire<=t)return false
  if(conflictsInPost(w,s,w.seats[other.seat],t))return true
  const a=other.assignment
  return !!a&&activeAt(t,a.from,a.until)&&conflictsInPost(w,s,w.seats[a.seat],t)
}
