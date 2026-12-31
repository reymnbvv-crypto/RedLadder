import {expect,test} from 'vitest'
import {defaults,origins} from '../packages/career/api.ts'
import {parseSetup,start} from '../packages/career/game.ts'
import {jurisdiction} from '../packages/career/regimes.ts'
import {me,town,type Society} from '../packages/career/society.ts'
import {addPlayer,answerOffer,entryPlaces,index,leave,places,recommendReason,regionId,staffStep,type Hooks} from '../packages/career/officials.ts'
import {initialize} from '../packages/career/officials/generation.ts'
import {nominees} from '../packages/career/officials/appointments.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'

const quiet:Hooks={family:()=>0,event:()=>{},newcomer:()=>{}}
const entry=(home:number,birth:number)=>({...defaults,home,birth,party:true,field:'綜合',skill:82,trust:82})

test('地市、中央及越界索引不可作為縣級報到地址',()=>{
  for(const place of [places.length,regionId('central'),-2,10000])expect(()=>parseSetup({...defaults,place})).toThrow()
  for(const place of [-1,...entryPlaces.map(r=>r.id)])expect(parseSetup({...defaults,place}).place).toBe(place)
})
test.each(origins)('%i 的新增報到縣啟用真實員額，前史與同一席位任期無重疊',year=>{
  const counties=entryPlaces.slice(places.length)
  for(const {id:place} of counties){
    const g=start({...defaults,year,place,seed:1979,party:true})
    expect(g.w.national).toBe(true)
    expect(town(g)).toBe(place)
    const p=me(g)
    expect(g.w.seats[p.seat!]).toMatchObject({place,grade:0,person:p.id})
    expect(p.terms).toEqual([{seat:p.seat,from:g.joined,reason:'報到'}])
    expect(g.families[p.id].home).toBe(place)
  }
},120000)

test.each([3,6,8,11,13,1979])('種子 %i 資歷最短的新增幹部不搶占同一段前史',seed=>{
  const w=initialize(seed,-120,undefined,true)
  const terms=w.seats.map(()=>[] as {from:number;to?:number}[])
  for(const p of w.people)for(const term of p.terms){
    if(term.from<p.entered)throw Error('未入職卻有前史 '+p.id)
    terms[term.seat].push(term)
  }
  for(const rows of terms){
    rows.sort((a,b)=>a.from-b.from)
    for(let i=1;i<rows.length;i++)if((rows[i-1].to??Infinity)>rows[i].from)throw Error('席位重疊')
  }
  expect(terms.every(rows=>rows.length>0)).toBe(true)
})

test('基層未升任可競爭跨省實缺，留在本地、婉拒與交接前保留原職',()=>{
  const w=initialize(11,0,undefined,true),p=addPlayer(w,0,entry(0,-22*24))
  const original=p.seat!
  w.t=72
  const dest=index(w).byPlace[regionId('bj-haidian')].find(x=>!x.grade)!
  leave(w,w.people[dest.person!])
  const candidates=()=>nominees(w,dest,w.t,quiet,new Set())
  w.preference='留在本地'
  expect(candidates()).toEqual([])
  w.preference='爭取交流'
  const pool=candidates()
  expect(pool.map(c=>c.id)).toContain(p.id)
  expect(pool.length).toBeGreaterThan(1)
  expect(pool.every(c=>w.people[c.id].grade===0)).toBe(true)
  staffStep(w,73,quiet)
  expect(w.offer).toMatchObject({kind:'平調',seat:dest.id})
  expect(w.seats[original].person).toBe(p.id)
  answerOffer(w,73,'refuse',quiet)
  for(let t=74;t<=77;t++)staffStep(w,t,quiet)
  expect(p.seat).toBe(original)
  expect(dest.person).not.toBe(p.id)
  expect(p.grade).toBe(0)
})

test('設省當期的新增實缺獨立於報到員額，履歷與職權不回填',()=>{
  const t=periodOf(civilDay('1988-04-01'))
  const w=initialize(71,t-1,undefined,true)
  const player=addPlayer(w,t-1,entry(0,t-24*22))
  const last=player.seat!
  staffStep(w,t,quiet)
  const fresh=w.seats.slice(last+1)
  expect(fresh.length).toBeGreaterThan(0)
  expect(fresh.every(s=>s.person===null&&s.opening?.since===t)).toBe(true)
  expect(w.seats[last].person).toBe(player.id)
  for(let at=t+1;at<=t+12;at++)staffStep(w,at,quiet)
  const filled=fresh.filter(s=>s.person!==null)
  expect(filled.length).toBeGreaterThan(0)
  expect(filled.every(s=>w.people[s.person!].terms.at(-1)!.from>t)).toBe(true)
})

test('中央主管不可用共同地區代碼跨部委推薦',()=>{
  const w=initialize(7,300,undefined,true)
  const posts=index(w).byPlace[regionId('central')]
  const boss=posts.find(s=>s.agency==='finance'&&s.grade===8)!
  const other=posts.find(s=>s.agency==='education'&&s.grade===6)!
  expect(recommendReason(w,other.person!,w.t,boss.person)).toContain('同一機關')
  const {channels}=jurisdiction({w} as Society,boss.person!)
  expect(channels.length).toBeGreaterThan(0)
  expect(channels.every(c=>c.level==='中央'&&!c.name.includes('監察廳')&&c.region==='cn')).toBe(true)
})
