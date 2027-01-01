import {activeAt,mandate} from '../../domain/authority.ts'
import config from '../../../data/scenarios/officials.json' with {type:'json'}
import nationalMap from '../../../data/scenarios/national.json' with {type:'json'}
import {civilDay,limit,periodOf} from '../time.ts'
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
export const baseRegions=[
  ...places,
  ...districts.map(({key,provinceKey,province,city},i)=>({
    id:places.length+i,key,level:'prefecture' as const,parentKey:provinceKey,province,city,county:''})),
  ...[...provinces].map(([key,province],i)=>({
    id:places.length+districts.length+i,key,level:'province' as const,parentKey:key,province,city:'',county:''}))
]

// 保留皖閩劇本的編號。全國開局的縣在新增區域中，不能用名冊中的行號當作地區編號。
const added=nationalMap.districts
const countyEntries=added.flatMap(({province,city,key,county,countyKey})=>{
  if(!county&&!countyKey)return []
  if(!county||!countyKey)throw Error('報到縣須有名稱與識別碼')
  return [{key:countyKey,level:'county' as const,parentKey:key,province,city,county}]
}).map((r,i)=>({...r,id:baseRegions.length+i}))
export const entryPlaces=[...places,...countyEntries]
const extraStart=baseRegions.length+countyEntries.length
export const regions=[
  ...baseRegions,...countyEntries,
  ...added.map(({key,provinceKey,province,city},i)=>({
    id:extraStart+i,key,level:'prefecture' as const,parentKey:provinceKey,province,city,county:''})),
  ...added.map(({provinceKey:key,province},i)=>({
    id:extraStart+added.length+i,key,level:'province' as const,parentKey:key,province,city:'',county:''})),
  {id:extraStart+added.length*2,key:'central',level:'province' as const,parentKey:'central',province:'中央',city:'',county:''}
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
const allDistricts=[...districts,...added.map(d=>({...d,old:d.old??d.city,change:d.change??Infinity}))]
const districtById=new Map(allDistricts.map(d=>[regionId(d.key),d]))
const introduced=(date?:string)=>date?periodOf(civilDay(date+'-01')):-Infinity
const available=new Map(added.map(d=>[regionId(d.provinceKey),introduced(d.from)]))
const openings=(dates:Record<string,string>)=>new Map(Object.entries(dates).map(([key,date])=>[regionId(key),introduced(date)]))
const secretaryFrom=openings(nationalMap.leadershipFrom.secretary)
const deputyFrom=openings(nationalMap.leadershipFrom.deputy)
const governorFrom=openings(nationalMap.leadershipFrom.governor)
const central=regionId('central')
export const isCentral=(place:number)=>place===central
export const sameAgency=(a:Seat,b:Seat)=>a.agency===b.agency
export const sameOffice=(a:Seat,b:Seat)=>a.place===b.place&&sameAgency(a,b)
export const regionActive=(place:number,t:number)=>!!regions[place]&&t>=(available.get(province[place])??-Infinity)
export const activeRegions=(w:Pick<OfficeWorld,'national'|'t'>)=>w.national?regions.filter(r=>regionActive(r.id,w.t)):baseRegions
export const yearAt=(t:number)=>1979+Math.floor(t/24)
export const local=(place:number)=>region(place).level==='county'
export const provincial=(place:number)=>region(place).level==='province'
export const parentOf=(p:number)=>local(p)?prefecture[p]:province[p]
export const fields=config.fields

export type RegionalProfile={
  hazard:'洪澇'|'乾旱'|'風災'|'山災'|'冰雪'
  transport:number;urban:number;flow:number;fiscal:number;industry:string;field:string
}
const profiles=new Map(Object.entries(nationalMap.profiles).map(([key,p])=>[regionId(key),p]))
const traits=new Map(Object.entries(nationalMap.localProfiles).map(([key,p])=>[regionId(key),p]))
const districtFields=new Map(added.map(d=>[regionId(d.key),d.field]))
function naturalRisk(risk:string):RegionalProfile['hazard']{
  if(risk==='洪澇'||risk==='乾旱'||risk==='風災'||risk==='山災'||risk==='冰雪')return risk
  throw Error('不明的地區災害類別')
}

// 取用當期地理條件，不以現在的產業或行政區劃回填前史。地方實際收支及既有建設另查本局八項指標。
export function regionalProfile(place:number,t:number):RegionalProfile{
  if(isCentral(place)||!regionActive(place,t))throw Error('查無當期地方條件')
  const p=profiles.get(province[place])!,site=traits.get(place)
  const y=yearAt(t),elapsed=Math.max(0,Math.min(42,y-1979)),opening=Math.max(0,elapsed-12)
  const modern=y>=p.change
  const level=local(place)?-1:provincial(place)?0:1
  const migration=p.flow+(p.net-p.flow)*Math.min(1,(elapsed+opening)/51)
  const access=site?.access??level*7
  return {
    hazard:naturalRisk(site?.hazard??p.hazard),
    transport:limit(p.transport+elapsed*.65+opening*.5+access),
    urban:limit(p.urban+elapsed*.5+opening*.45+migration+level*8),
    flow:Math.max(-10,Math.min(10,Math.round(migration+level))),
    fiscal:limit(p.fiscal+elapsed*.4+opening*.25+migration+level*4),
    industry:site?.industry??(modern?p.later:p.industry),
    field:site?.field??districtFields.get(place)??(modern?p.focus:p.field)
  }
}

// 同一類政策有不同的需求與落地條件。僅調整地方收益，不替代任職權限、表決或工程實測。
export function regionalEffect(place:number,t:number,field:string){
  if(isCentral(place)||!regionActive(place,t))return 0
  const p=regionalProfile(place,t),fit=Number(field===p.field)
  let effect:number
  switch(field){
    case '農業':effect=Number(p.urban<35)-Number(p.urban>65)-Number(p.flow<=-5);break
    case '工業':case '商業':effect=Number(p.transport>=55)+Number(p.flow>=4)-Number(p.transport<30)-Number(p.fiscal<30);break
    case '水利':effect=p.hazard==='洪澇'||p.hazard==='乾旱'?2:Number(p.hazard==='風災')-Number(p.transport<25);break
    case '交通':effect=Number(p.transport<45)*2-Number(p.transport>80)-Number(p.hazard==='山災'||p.hazard==='冰雪');break
    case '財政':effect=Number(p.fiscal>=55)-Number(p.fiscal<35)-Number(p.flow<=-5);break
    case '文教':case '綜合':case '民政':case '組織':
      effect=Number(p.urban>=40)+Number(p.fiscal>=60)-Number(Math.abs(p.flow)>=5)-Number(p.transport<30);break
    default:return 0
  }
  return Math.max(-3,Math.min(3,fit+effect))
}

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
export const regionalReforms=(t:number,national=false)=>(national?allDistricts:districts).flatMap(d=>
  t===(d.change-1979)*24?[{place:regionId(d.key),...d}]:[])

const agencies=nationalMap.agencies.map(a=>({...a,at:introduced(a.from),chiefAt:introduced(a.directorFrom),
  names:a.names?.map(n=>({name:n.name,at:introduced(n.from),director:'director' in n?n.director:a.director}))??[]}))
const byAgency=new Map(agencies.map(a=>[a.key,a]))
const newDates=new Set([...available.values(),...secretaryFrom.values(),...deputyFrom.values(),...governorFrom.values(),
  ...agencies.flatMap(a=>[a.at,a.chiefAt])])

// 史料只列年份或月份時，該年或該月完整留出。後來開局也不可讓虛構前史倒填已知任期。
export function postFrom(s:Seat){
  if(s.agency){
    const a=byAgency.get(s.agency)!
    return s.chief?Math.max(a.at,a.chiefAt):a.at
  }
  const area=available.get(province[s.place])??-Infinity
  if(!provincial(s.place)||s.grade<7)return area
  if(s.chief)return Math.max(area,(s.party?secretaryFrom:governorFrom).get(s.place)??-Infinity)
  return s.party&&s.field==='綜合'?Math.max(area,deputyFrom.get(s.place)??-Infinity):area
}

// 名冊通常只含已啟用席。查跨期意願、舊名冊或等待中的交接仍須核對編制與史料保留期。
export function activePost(s:Seat,t:number){
  if(s.closedAt!==undefined&&t>=s.closedAt)return false
  if(s.agency)return isCentral(s.place)&&byAgency.has(s.agency)&&postFrom(s)<=t
  return !isCentral(s.place)&&regionActive(s.place,t)&&(s.grade<7||postFrom(s)<=t)
}

// 同一業務線沿用席位鍵。查舊任期時仍依當年稱謂顯示，案件授權由紀檢制度另核。
export function agencyName(key:string,t:number){
  const a=byAgency.get(key)
  if(!a||t<a.at)return undefined
  return a.names.findLast(n=>n.at<=t)?.name??a.name
}
function centralTitle(agency:string,grade:number,t:number,unit?:string){
  const a=byAgency.get(agency)!
  const era=a.names.findLast(n=>n.at<=t)
  const prefix=era?.name??a.name
  if(grade>=7)return prefix+(grade===7?'副':'')+(era?.director??a.director)
  const office=unit??a.unit
  if(grade===0)return prefix+office+(yearAt(t)<1993?'辦事員':'科員')
  const head=office.endsWith('室')?'主任':office.slice(-1)+'長'
  return prefix+office+(grade>=5?(grade===5?'副':'')+head:grade===4?'處長':'副處長')
}

// 試點席次與史料席次隔離。同級別的黨務與行政班子分開登記。
export function buildPosts(protectedCities:readonly string[]=config.reservedFirstSecretary,national=false,at=0):Seat[]{
  const seats:Seat[]=[]
  const protectedKeys=new Set([...config.reservedFirstSecretary,...protectedCities])
  for(const key of protectedKeys)if(regions[regionId(key)].level!=='prefecture')throw Error('保留席須對應地市識別碼')
  for(const {id:place,key,province:label} of national?regions:baseRegions){
    if(!regionActive(place,at))continue
    const compact=place>=baseRegions.length
    const ordinals=new Map<string,number>()
    function postKey(field:string,post:string){
      const unit=field+'/'+post
      const n=(ordinals.get(unit)??0)+1
      ordinals.set(unit,n)
      return key+'/'+unit+'/'+n
    }
    function add(field:string,grade:number,post:string,chief=false,committee=false){
      seats.push({id:seats.length,key:postKey(field,post),field,grade,title:post,place,chief,person:null,...committee&&{committee}})
    }
    function party(field:string,grade:number,post:string,committee=false,chief=false){
      seats.push({id:seats.length,key:postKey(field,post),field,grade,title:post,place,chief,party:true,committee,person:null})
    }
    if(isCentral(place)){
      for(const a of agencies){
        if(a.at>at)continue
        const head=a.director?8:6
        for(let grade=a.limited?4:3;grade<=head;grade++){
          if(grade===head&&a.chiefAt>at)continue
          seats.push({id:seats.length,key:key+'/'+a.key+'/'+grade,place,grade,field:a.field,agency:a.key,
            title:centralTitle(a.key,grade,at),party:!!a.party,committee:grade>=head-1,chief:grade===head,person:null})
        }
      }
      // 承辦、查證與審理需由不同經手人分任。另編實席，個案授權仍逐案收回。
      for(const a of agencies){
        if(a.at>at||!a.supportUnits)continue
        for(const unit of a.supportUnits)for(const grade of [3,4]){
          seats.push({id:seats.length,key:[key,a.key,grade,unit].join('/'),place,grade,field:a.field,agency:a.key,
            title:centralTitle(a.key,grade,at,unit),party:!!a.party,chief:false,committee:false,person:null})
        }
      }
    }else if(local(place)){
      for(const field of fields){
        const office=field==='綜合'?'縣府辦':'縣'+field+'部門'
        for(let i=0;i<(compact?2:4);i++)add(field,0,office+'辦事員')
        if(!compact)add(field,1,office+'副主任')
        add(field,1,office+'副主任')
        add(field,2,office+'主任')
      }
      // 較小的民政與商業單位各編一組，不套用七席的業務單位架構。
      for(const field of compact?[]:config.smallFields){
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
      if(national){
        const unit=label.endsWith('市')?'市':label.endsWith('自治區')?'自治區':'省'
        const partyName=unit==='自治區'?'自治區黨委':unit+'委'
        const post=unit==='自治區'?'主席':unit+'長'
        if(at>=(secretaryFrom.get(place)??-Infinity))party('綜合',8,partyName+'書記',true,true)
        if(at>=(deputyFrom.get(place)??-Infinity))party('綜合',7,partyName+'副書記',true)
        if(unit!=='自治區'&&at>=(governorFrom.get(place)??-Infinity))add('綜合',8,post,true)
        party('組織',7,partyName+'常委、組織部部長',true)
        add('綜合',7,'常務副'+post,false,true)
        if(compact){
          const focus=added.find(d=>d.provinceKey===key)!.field
          for(const field of ['綜合',focus]){
            const office=unit+'直'+field
            add(field,4,office+'處處長')
            add(field,5,office+'部門副職')
            add(field,6,office+'部門正職',true)
          }
          add(focus,2,unit+'直'+focus+'業務科科長')
          add(focus,3,unit+'直'+focus+'處副處長')
          party('組織',4,partyName+'組織部業務處處長')
          party('組織',5,partyName+'組織部副部長')
          continue
        }
      }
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
        party(field,5,office+'分管副職',!national)
      }
      party('綜合',6,'省直機關工委常務副書記',!national)
    }else if(compact){
      const unit=label.endsWith('市')?'區':'市'
      const focus=added.find(d=>d.key===key)!.field
      add('綜合',0,'政府辦辦事員')
      add('綜合',1,'政府辦業務科副科長')
      add('綜合',2,'政府辦業務科科長')
      add(focus,3,focus+'部門副職')
      add(focus,4,focus+'部門正職')
      add('綜合',5,'副'+unit+'長（綜合）')
      add('綜合',6,unit+'長',true)
      party('組織',3,unit+'委組織部副處長')
      party('組織',4,unit+'委組織部副部長')
      party('組織',5,unit+'委組織部部長',true)
      party('綜合',5,unit+'委副書記',true)
      if(!protectedKeys.has(key))party('綜合',6,unit+'委書記',true,true)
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
// 僅在啟用日建立新席，從當前陣列尾端編號。保留所有歷任、已撤銷席和玩家的額外報到員額。
export function newRegionalPosts(w:OfficeWorld,t:number,protectedCities:readonly string[]|undefined=w.protectedCities){
  if(!w.national||!newDates.has(t))return []
  const known=new Set(w.seats.map(s=>s.key))
  const fresh=buildPosts(protectedCities,true,t).filter(s=>!known.has(s.key)&&postFrom(s)===t)
  return fresh.map((s,i)=>({...s,id:w.seats.length+i}))
}
export function title(s:Seat,t:number){
  const y=yearAt(t)
  if(s.agency)return centralTitle(s.agency,s.grade,t,s.key?.split('/')[3])
  if(provincial(s.place)&&s.grade>=7&&y<1981){
    if(s.chief&&s.party)return s.title.replace('書記','第一書記')
    if(!s.party)return (regions[s.place].province.endsWith('市')?'市':regions[s.place].province.endsWith('自治區')?'自治區':'省')+
      '革委會'+(s.chief?'主任':'副主任')
  }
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
    const post='行署'+s.title.replace('政府辦','辦公室')
    return s.grade===0&&y>=1993?post.replace('辦事員','科員'):post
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
  if(isCentral(s.place)?!activePost(s,w.t):s.closedAt!==undefined&&w.t>=s.closedAt)return undefined
  const agent=s.opening?.agent
  const id=mandate(s.person,allowActing&&s.opening&&activeAt(w.t,s.opening.since,s.opening.expires)?agent??null:null)
  if(id==null)return undefined
  const p=w.people[id]
  if(!p||p.seat===null||p.retire<=w.t||p.assignment||!mayServe(p,w.t))return undefined
  const term=p.terms.at(-1)
  if(!term||term.seat!==p.seat||!activeAt(w.t,term.from,term.to)||w.seats[p.seat].person!==id)return undefined
  if(s.person!==null&&p.seat!==s.id||s.party&&!p.party)return undefined
  if(s.person===null&&(w.seats[p.seat].place!==s.place||!sameAgency(w.seats[p.seat],s)||p.grade!==s.grade-1||
    !!w.seats[p.seat].party!==!!s.party||familyConflict(w,id,s,w.t)))return undefined
  return p
}
// 例行請示可以找代理人。正式分工的送達可指定只查實任，不以代理席借用更高職權。
export function boss(w:OfficeWorld,id:number,allowActing=true){
  const p=w.people[id]
  const work=p&&dutySeat(w,p)
  if(!work)return undefined
  if(p.assignment){
    const host=holder(w,work,allowActing)
    if(host&&host!==p&&!conflicts(w,id,host.id))return host
  }
  const {byPlace}=index(w)
  if(work.secretary&&!p.assignment){
    // 服務當地實任的省級黨務領導。原任調走不自動跟隨，代理、迴避和停職者不接收。
    for(const s of byPlace[work.place]){
      if(!s.party||s.grade<7)continue
      const head=holder(w,s,false)
      if(head&&mayVote(head,w.t)&&!conflicts(w,id,head.id))return head
    }
  }
  let place=work.place
  for(;;){
    let found:Person|undefined
    let best=Infinity
    for(const s of byPlace[place]){
      if(s.grade<=work.grade||!!s.party!==!!work.party||!sameAgency(work,s))continue
      // 同權重沿用名冊第一位。不能優於已核定人選的席位，無須再查現任與代理資格。
      const weight=s.grade+(s.field===work.field||s.chief&&(!provincial(place)||s.grade>=7)?0:4)
      if(weight>=best)continue
      const manager=holder(w,s,allowActing)
      if(!manager||manager===p||conflicts(w,id,manager.id))continue
      best=weight
      found=manager
    }
    if(found||provincial(place))return found
    place=parentOf(place)
  }
}

// 班子以當時在任者為準。借調、代理或掛職本身不授予議事權。
// 全國推演按省級班子或本機關議事。皖閩隔離測例的省直只形成部務協調組。
export function committee(w:OfficeWorld,place:number,subject?:Seat):Person[]{
  const board:Person[]=[]
  if(isCentral(place)&&(!subject?.agency||subject.place!==place))return board
  for(const seat of index(w).byPlace[place]){
    if(isCentral(place)&&!sameAgency(seat,subject!))continue
    if(w.national&&provincial(place)&&!isCentral(place)&&seat.grade<7)continue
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
  if(isCentral(a.place))return sameAgency(a,b)
  if(provincial(a.place)&&(a.grade>=7||b.grade>=7))return true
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
