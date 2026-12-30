import {beforeAll,expect,test} from 'vitest'
import {agency,closeInquiry,lodge,mergeFiles,scope,separateFile,type FileCase} from '../packages/career/cases.ts'
import {delegate,duty,family,known,officer,readFile,receive,record,relative,unit,withdraw,type Actor} from '../packages/career/events.ts'
import {
  assignInspectionMission,initInspectionCareer,inspectionMission,inspectors,releaseInspectionMission,type InspectionRole
} from '../packages/career/inspectionCareer.ts'
import {openHearing} from '../packages/career/justice.ts'
import {province} from '../packages/career/officials/regions.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {acceptOpening,assignCase,caseCandidates,closeTeam,leaveCase,opening,syncTeam,teamDuty,teamRole,teamTick} from '../packages/career/taskforce.ts'
import {firstDay} from '../packages/career/time.ts'

let initial:string
beforeAll(()=>{
  const s=newSociety(761)
  s.w.t=288
  initInspectionCareer(s)
  initial=JSON.stringify(s)
},45000)
const fresh=():Society=>JSON.parse(initial)
const office=(s:Society,role:InspectionRole,place=0)=>inspectors(s,place,role).find(p=>p.kind==='行政監察'&&p.qualified)!
const subject=(s:Society,k=0)=>s.w.people.filter(p=>p.seat!==null&&s.w.seats[p.seat].place===0&&
  !s.w.seats[p.seat].party&&p.retire>s.w.t&&p.grade<=1&&!s.inspectionCareer?.active[p.id])[k].id
function incoming(s:Society,actors:Actor[]=[unit('送件單位')],target=subject(s)){
  const id='來件/'+s.cases.serial
  record(s,{id,kind:'正式反映',at:s.w.t,subject:target,actors,text:'待核線索。'})
  return lodge(s,{fact:id,cause:'舉報',issue:'利益交換',place:0,subject:target,at:s.w.t,mandatory:true})
}
function designate(s:Society,c:FileCase){
  const by=province[0],source=c.id+'/指定'
  c.designation={kind:'行政監察',by,to:by,source,fromDay:firstDay(s.w.t),untilDay:firstDay(s.w.t+2)}
  const j=scope(s,c)
  expect(j.primary.designation).toBe(source)
  c.routes.push({at:s.w.t,agency:j.primary,reason:'提辦',notes:j.notes})
  c.primary=j.primary.name
  record(s,{id:source,kind:'提辦決定',text:'上級提辦',actors:[unit(j.primary.name)],at:s.w.t,links:[c.origins[0].fact]})
}

test('機關接件不授個人權。調查、審理及核簽分別核對，司法及執行收回授權',()=>{
  const s=fresh(),c=incoming(s)
  expect(agency(c).kind).toBe('行政監察')
  const person=office(s,'調查').person,reviewer=office(s,'審理').person,chief=office(s,'主管').person
  expect(()=>readFile(s,c.id,person)).toThrow()
  expect(caseCandidates(s,c,'批准')).toEqual([])
  expect(()=>assignCase(s,c,reviewer,'調查')).toThrow()
  expect(()=>assignCase(s,c,person,'調查',s.w.t)).toThrow()
  const m=assignCase(s,c,person,'調查')
  expect(m.person).toBe(person)
  expect(teamDuty(s,c,person)).toBe('調查')
  expect(known(s,officer(person),m.source)).toHaveLength(1)
  expect(known(s,officer(person),c.origins[0].fact)).toEqual([])
  expect(readFile(s,c.id,person)).toHaveLength(1)
  expect(()=>assignCase(s,c,person,'調查')).toThrow()
  c.stage='申辯'
  expect(teamDuty(s,c,person)).toBeUndefined()
  syncTeam(s,c)
  expect(duty(s,c.id,person)).toBeUndefined()
  expect(()=>readFile(s,c.id,person)).toThrow()
  expect(teamDuty(s,c,reviewer)).toBe('審理')
  c.stage='批准'
  expect(syncTeam(s,c).map(m=>m.person)).toEqual([chief])
  expect(teamDuty(s,c,chief)).toBe('批准')
  c.stage='司法'
  syncTeam(s,c)
  expect(duty(s,c.id,chief)).toBeUndefined()
  expect(()=>assignCase(s,c,chief,'批准')).toThrow()
  c.stage='執行'
  expect(teamRole(c)).toBeUndefined()
})

test('工作量、資格及任期皆以實際人員為準。任職試玩不提高派案排序',()=>{
  const s=fresh(),c=incoming(s),id=office(s,'調查').person,helper=office(s,'承辦').person
  const before=caseCandidates(s,c,'調查')
  expect(before).toContain(id)
  expect(before).toContain(helper)
  s.w.player=helper
  expect(caseCandidates(s,c,'調查')).toEqual(before)
  assignCase(s,c,id,'調查')
  assignCase(s,c,helper,'調查')
  const next=incoming(s),third=incoming(s)
  expect(caseCandidates(s,next,'調查')).not.toContain(helper)
  assignCase(s,next,id,'調查')
  expect(caseCandidates(s,third,'調查')).not.toContain(id)
  expect(()=>assignCase(s,third,id,'調查')).toThrow()
  expect(leaveCase(s,c,id)).toBe(true)
  expect(leaveCase(s,c,id)).toBe(false)
  expect(caseCandidates(s,third,'調查')).toContain(id)
  s.inspectionCareer!.profiles[id].training=0
  expect(teamDuty(s,next,id)).toBeUndefined()
  teamTick(s)
  expect(duty(s,next.id,id)).toBeUndefined()
  expect(s.book.files[next.id].grants.some(g=>g.office.holder===officer(id))).toBe(true)
})

test('新收普通卷保留當期一席，略過就自動補實。急案直接派發，無在任分工不改動其他人的派案',()=>{
  for(const mode of ['接受','略過','急件','事故','一般幹部']){
    const s=fresh(),p=office(s,'承辦'),c=incoming(s)
    s.w.player=mode==='一般幹部'?subject(s,1):p.person
    c.origins[0].mandatory=mode==='急件'
    if(mode==='事故')c.origins[0].cause='事故'
    teamTick(s)
    const wait=mode==='接受'||mode==='略過'
    expect(c.team?.members).toHaveLength(wait?1:2)
    if(wait){
      expect(opening(s,c,p)).toBe('申請承辦')
      expect(()=>readFile(s,c.id,p.person)).toThrow()
      if(mode==='接受')acceptOpening(s,c,p.person,'申請承辦')
      else{s.w.t++;teamTick(s)}
    }
    expect(c.team?.members).toHaveLength(2)
    expect(teamDuty(s,c,p.person)).toBe('調查')
    expect(opening(s,c,p)).toBeUndefined()
  }
})

test('確實在任的原職、個案委派及借調期間各自失效，代理身分不繼承調查權',()=>{
  for(const cause of ['期滿','代理','借調','限制','退休','換任期']){
    const s=fresh(),c=incoming(s),post=office(s,'調查'),id=post.person,p=s.w.people[id]
    assignCase(s,c,id,'調查',s.w.t+1)
    if(cause==='期滿')s.w.t++
    if(cause==='退休')p.retire=s.w.t
    if(cause==='代理'){
      const seat=s.w.seats[post.seat]
      seat.person=null
      seat.opening={since:s.w.t,next:s.w.t+1,previous:id,agent:id,expires:s.w.t+3}
    }
    if(cause==='借調')p.assignment={seat:post.seat,place:post.place,kind:'借調',from:s.w.t,until:s.w.t+1}
    if(cause==='限制')p.restrictions=[{scope:'履職',from:s.w.t,source:'限制履職'}]
    if(cause==='換任期')p.terms.at(-1)!.from++
    expect(teamDuty(s,c,id),cause).toBeUndefined()
    syncTeam(s,c)
    expect(duty(s,c.id,id),cause).toBeUndefined()
    expect(()=>readFile(s,c.id,id)).toThrow()
  }
})

test('關係人、本人、親屬、舉報人、證人與家庭受益另核。失效後不能靠原授權續查',()=>{
  for(const source of ['本人','親屬','舉報人','收款','代付','證人','施壓']){
    const s=fresh(),id=office(s,'調查').person,person=subject(s)
    const c=incoming(s,source==='舉報人'?[officer(id)]:[unit('反映人')],source==='本人'?id:person)
    if(source==='親屬'){s.w.player=id;s.w.spouse=person}
    if(source==='收款'||source==='代付'){
      const benefit=source==='代付'?relative(id,'父親'):family(id),payer=unit('往來單位'),fact='付款'
      record(s,{id:fact,kind:'第三方代付',text:'代付款',at:s.w.t,actors:[payer,benefit],payment:{from:payer,to:benefit,cents:1000}})
      c.origins[0].extra=[fact]
    }
    if(source==='證人'||source==='施壓'){
      assignCase(s,c,id,'調查')
      if(source==='證人')receive(s,c.id,{id:'證言',fact:c.origins[0].fact,kind:'證言',at:s.w.t,source:c.origins[0].fact,
        audience:['調查'],text:'在場情況',evidence:{witness:officer(id),how:'親歷',channel:'談話',group:'在場人'}})
      else c.entries.push({kind:'施壓',actor:id,text:'不當要求',day:firstDay(s.w.t),at:s.w.t})
      expect(teamDuty(s,c,id),source).toBeUndefined()
      syncTeam(s,c)
      expect(duty(s,c.id,id)).toBeUndefined()
    }
    expect(caseCandidates(s,c,'調查'),source).not.toContain(id)
    expect(()=>assignCase(s,c,id,'調查')).toThrow()
  }
})

test('派駐與跨區須有已核的正式指定與個案專案，派出任務不得與巡視重疊',()=>{
  const s=fresh(),c=incoming(s),p=office(s,'派駐'),foreign=office(s,'調查',province[0])
  expect(caseCandidates(s,c,'調查')).not.toContain(p.person)
  expect(caseCandidates(s,c,'調查')).not.toContain(foreign.person)
  assignInspectionMission(s,foreign.person,'專案',foreign.place,'另案任務',s.w.t+1)
  designate(s,c)
  const ref=c.designation!.source,source=s.book.facts[ref]
  delete s.book.facts[ref]
  expect(caseCandidates(s,c,'調查')).toEqual([])
  s.book.facts[ref]={...source,kind:'一般來件'}
  expect(caseCandidates(s,c,'調查')).toEqual([])
  s.book.facts[ref]={...source,links:[]}
  expect(caseCandidates(s,c,'調查')).toEqual([])
  s.book.facts[ref]={...source,day:firstDay(s.w.t)+1}
  expect(caseCandidates(s,c,'調查')).toEqual([])
  s.book.facts[ref]=source
  expect(caseCandidates(s,c,'調查')).not.toContain(foreign.person)
  releaseInspectionMission(s,foreign.person,'另案任務')
  expect(caseCandidates(s,c,'調查')).toContain(foreign.person)
  expect(caseCandidates(s,c,'調查')).toContain(p.person)
  const grant=assignCase(s,c,p.person,'調查')
  expect(grant).toMatchObject({project:true,until:s.w.t+2})
  expect(inspectionMission(s,p.person)).toMatchObject({source:grant.source,kind:'專案'})
  expect(teamDuty(s,c,p.person)).toBe('調查')
  expect(releaseInspectionMission(s,p.person,grant.source)).toBe(true)
  expect(teamDuty(s,c,p.person)).toBeUndefined()
  syncTeam(s,c)
  expect(duty(s,c.id,p.person)).toBeUndefined()
  s.w.t+=2
  expect(caseCandidates(s,c,'調查')).toEqual([])
  expect(syncTeam(s,c)).toEqual([])
})

test('同一期撤回後另一紙委派不會把舊案團隊復活。無原始委派依據不可續辦',()=>{
  const s=fresh(),c=incoming(s),id=office(s,'調查').person
  const first=assignCase(s,c,id,'調查')
  withdraw(s,c.id,id)
  delegate(s,c.id,id,'調查',first.until)
  expect(duty(s,c.id,id)).toBe('調查')
  expect(teamDuty(s,c,id)).toBeUndefined()
  syncTeam(s,c)
  expect(duty(s,c.id,id)).toBeUndefined()
  const second=incoming(s),other=assignCase(s,second,id,'調查')
  delete s.book.facts[other.source]
  expect(teamDuty(s,second,id)).toBeUndefined()
  closeTeam(s,second)
  expect(duty(s,second.id,id)).toBeUndefined()
})

test('換職及分併案仍保留原調查歷史與已核准迴避，不複製現行權限',()=>{
  const s=fresh(),a=incoming(s),id=office(s,'調查').person,helper=office(s,'承辦').person
  const b=lodge(s,{...a.origins[0],subject:subject(s,1)},true)
  expect(a.primary).toBe(b.primary)
  assignCase(s,b,id,'調查')
  assignCase(s,b,helper,'調查')
  leaveCase(s,b,helper,true)
  mergeFiles(s,a,b)
  expect(teamDuty(s,b,id)).toBeUndefined()
  expect(duty(s,a.id,id)).toBeUndefined()
  const split=separateFile(s,a,b.subjects[0])
  expect(split.team?.excluded).toContain(helper)
  expect(caseCandidates(s,split,'調查')).not.toContain(helper)
  const post=s.inspectionCareer!.active[id]
  post.role='審理'
  s.inspectionCareer!.profiles[id].training=4
  expect(inspectors(s,0,'審理').some(p=>p.person===id&&p.qualified)).toBe(true)
  for(const c of [a,split]){
    c.stage='審理'
    expect(s.book.files[c.id].grants.some(g=>g.office.holder===officer(id)&&g.role==='調查')).toBe(true)
    expect(caseCandidates(s,c,'審理')).not.toContain(id)
    expect(()=>assignCase(s,c,id,'審理')).toThrow()
  }
})

test('申請迴避尚未核准時不逕排除，核准後循舊聽證沿革處理重查',()=>{
  const s=fresh(),c=incoming(s),id=office(s,'審理').person
  openHearing(s,c)
  const h=s.cases.hearings[c.current![0]]
  h.submissions.push({at:s.w.t,day:firstDay(s.w.t),subject:h.person,group:'爭點',ground:'申請迴避',person:id,
    answer:'待覆',accepted:false,investigate:false,exclude:id})
  expect(caseCandidates(s,c,'審理')).toContain(id)
  assignCase(s,c,id,'審理')
  h.submissions[0].accepted=true
  expect(teamDuty(s,c,id)).toBeUndefined()
  openHearing(s,c)
  expect(s.cases.hearings[c.current![0]].prior).toBe(h.id)
  syncTeam(s,c)
  expect(c.team?.excluded).toContain(id)
  expect(duty(s,c.id,id)).toBeUndefined()
  s.w.t++
  expect(caseCandidates(s,c,'審理')).not.toContain(id)
})

test('巡視移交者即使已回原單位，也不能據同一線索取得本案調查權',()=>{
  const s=fresh(),c=incoming(s),p=office(s,'調查'),id=p.person,key='巡視甲'
  s.patrol.byMember[id]=[key]
  s.patrol.rows[key]={id:key,folder:key,kind:'巡視',sender:province[0],target:0,line:'黨紀',special:false,
    phase:'辦結',version:1,from:s.w.t-8,until:s.w.t,next:s.w.t,before:0,metric:'safety',visits:1,round:1,
    team:[{person:id,post:p.id,role:'組員',folder:key,from:s.w.t-8,until:s.w.t}],
    avoid:[],leads:[],transfers:[c.origins[0].fact],seen:[],minutes:[],public:[]}
  expect(inspectionMission(s,id)).toBeUndefined()
  expect(caseCandidates(s,c,'調查')).not.toContain(id)
  expect(caseCandidates(s,incoming(s),'調查')).toContain(id)
})

test('移交與結案明確收回專案，權限截止後不再讀卷，重播不因查閱而變化',()=>{
  const s=fresh(),c=incoming(s),p=office(s,'調查')
  assignCase(s,c,p.person,'調查')
  designate(s,c)
  expect(teamDuty(s,c,p.person)).toBeUndefined()
  closeTeam(s,c)
  const other=office(s,'派駐')
  assignCase(s,c,other.person,'調查')
  expect(inspectionMission(s,other.person)).toBeDefined()
  closeInquiry(s,c,'移交歸卷')
  closeTeam(s,c)
  expect(inspectionMission(s,other.person)).toBeUndefined()
  expect(()=>readFile(s,c.id,other.person)).toThrow()
  const replay=fresh(),next=incoming(replay),before=JSON.stringify(next)
  caseCandidates(replay,next,'調查')
  teamDuty(replay,next,other.person)
  expect(JSON.stringify(next)).toBe(before)
  const clone=JSON.parse(JSON.stringify(replay)) as Society
  teamTick(replay)
  teamTick(clone)
  expect(clone.cases.files[next.id].team).toEqual(next.team)
  const assigned=JSON.stringify(next.team)
  teamTick(replay)
  expect(JSON.stringify(next.team)).toBe(assigned)
})

test('近親迴避保留改派決定，當事人關係變動不會自動復權。生涯資料與機關皆需在任',()=>{
  const s=fresh(),c=incoming(s),id=office(s,'調查').person
  assignCase(s,c,id,'調查')
  s.w.player=id
  s.w.spouse=c.subjects[0]
  syncTeam(s,c)
  expect(c.team?.excluded).toContain(id)
  s.w.spouse=undefined
  s.w.t++
  expect(caseCandidates(s,c,'調查')).not.toContain(id)
  const next=incoming(s)
  expect(caseCandidates(s,next,'調查')).toContain(id)
  agency(next).office.state='已核空缺'
  expect(caseCandidates(s,next,'調查')).toEqual([])
  expect(()=>assignCase(s,next,id,'調查')).toThrow()
})

test('到期必須重新取得委派，不能靠讀卷默許延長。未到期的同案授權互不覆蓋',()=>{
  const s=fresh(),c=incoming(s),id=office(s,'調查').person,helper=office(s,'承辦').person
  const granted=assignCase(s,c,id,'調查',s.w.t+1)
  assignCase(s,c,helper,'調查',s.w.t+3)
  s.w.t++
  teamTick(s)
  expect(teamDuty(s,c,id)).toBeUndefined()
  expect(teamDuty(s,c,helper)).toBe('調查')
  expect(()=>readFile(s,c.id,id)).toThrow()
  expect(s.book.files[c.id].grants[granted.grant].until).toBe(s.w.t)
  s.w.t++
  const newGrant=assignCase(s,c,id,'調查')
  expect(newGrant.source).not.toBe(granted.source)
  expect(newGrant.grant).not.toBe(granted.grant)
  expect(teamDuty(s,c,id)).toBe('調查')
})
