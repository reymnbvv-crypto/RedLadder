import {beforeAll,expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {approachStep} from '../packages/career/approach.ts'
import {start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {backing,closePledges,coalition,contactActions,expireHelp,network,offerRecommendation,
  outreach,political,recordTie,speaker,visibleNetwork,workFor} from '../packages/career/network.ts'
import {boss,holder,index} from '../packages/career/officials.ts'
import {hooks,me,newSociety,societyStep} from '../packages/career/society.ts'

let base:Game
beforeAll(()=>{base=start(defaults)},60000)
const clone=<T,>(input:T):T=>JSON.parse(JSON.stringify(input))
const quiet=()=>{}
test('爭取和主動引薦共用兩年期限，重簽不刷新紀錄，具名推薦不再重複背書',()=>{
  const g=clone(base),p=me(g),o=boss(g.w,p.id)!
  recordTie(g,o.id,'合作','交付一份調研')
  recordTie(g,o.id,'履約','履約交卷')
  step(g,{type:'visit',id:o.id,intent:'爭取推薦'})
  const written=clone(g.network)
  expect(p.recommend).toEqual({at:0,by:o.id})
  g.w.t=4;g.visits=[]
  expect(contactActions(g,o.id).find(a=>a.id==='爭取推薦')?.disabled).toContain('仍有效')
  expect(()=>step(g,{type:'visit',id:o.id,intent:'爭取推薦'})).toThrow('仍有效')
  expect(offerRecommendation(g,o)).toBe(false)
  expect(p.links.filter(([,k])=>k==='獲薦')).toHaveLength(1)
  expect(g.network).toEqual(written)
  expect(speaker(g,o.id,p.id)).toBe(0)
  delete p.recommend
  expect(offerRecommendation(g,o)).toBe(false)
})
test('異地交流意願只給舊上級看，當地競爭對手不會誤認為公開支持',()=>{
  const g=clone(base),w=g.w,p=me(g)
  const [a,b]=index(w).byPlace[1].flatMap(v=>v.grade>p.grade&&holder(w,v,false)?[w.people[v.person!]]:[])
  recordTie(g,a.id,'共事','過去一同調研')
  g.contacts.push(b.id)
  b.links.push([w.t,'競逐',a.id])
  outreach(g,a,'跟隨調任')
  expect(w.follow?.id).toBe(a.id)
  expect(g.network?.ties[b.id]).toBeUndefined()
  expect(g.network?.help[p.id]).toBeUndefined()
  expect(visibleNetwork(g).perception).toContain('尚無')
})
test('無玩家世界會自行續辦、分功、形成有實權的互援，退休與時效可使它解散',()=>{
  const s=newSociety(1),h=hooks(s,quiet)
  let witnessed=false
  for(let t=1;t<=96&&!witnessed;t++){
    societyStep(s,t)
    if(t%12!==0)continue
    const rows=network(s).help
    for(const [from,row] of Object.entries(rows)){
      if(witnessed)break
      const a=s.w.people[+from]
      for(const to in row){
        const b=s.w.people[+to]
        if(!coalition(s,b.id,a.id)||speaker(s,a.id,b.id)<2||backing(s,b.id,b.seat!)<1)continue
        const old=backing(s,b.id,b.seat!),retire=a.retire
        a.retire=t
        if(backing(s,b.id,b.seat!)>=old){a.retire=retire;continue}
        expect(h.speaker!(a.id,b.id)).toBe(0)
        expect(coalition(s,b.id,a.id)).toBe(false)
        witnessed=true
        break
      }
    }
  }
  expect(witnessed).toBe(true)
  expect(network(s).ties).toEqual({})
  s.w.t+=145
  expireHelp(s)
  expect(network(s).help).toEqual({})
},60000)
test('閉門提名不外洩，重複表態不算兩次，分歧削弱支持',()=>{
  const g=clone(base),[a,b]=g.contacts
  political(g,a,b,'提名','具名提出')
  political(g,a,b,'支持','再次表態')
  g.w.t+=6
  political(g,a,b,'提名','擱置後重議')
  expect(g.network?.help[a][b].slice(0,2)).toEqual([1,1])
  g.w.t++
  political(g,a,b,'提名','另一次人事案')
  expect(g.network?.help[a][b].slice(0,2)).toEqual([2,2])
  expect(visibleNetwork(g).people).toEqual([])
  political(g,a,b,'分歧','反對')
  expect(speaker(g,a,b)).toBeLessThan(0)
})
test('後輩研習確實占用主持時段，按期結業與食言分開，分支重讀不重抽',()=>{
  const g=clone(base),w=g.w,o=me(g),superior=boss(w,o.id)!
  w.player=superior.id
  o.ambition=80
  outreach(g,o,'培養後進')
  expect(visibleNetwork(g).promises[0].value).toContain('帶教')
  const broken=clone(g),before=o.training
  for(let i=0;i<6;i++)workFor(g)
  for(const branch of [g,broken]){branch.w.t+=6;closePledges(branch,quiet)}
  expect(o.training).toBe(before+1)
  expect(broken.w.people[o.id].training).toBe(before)
  expect(broken.network?.ties[o.id].credit).toBeLessThan(0)
  expect(contactActions(g,o.id).find(a=>a.id==='培養後進')?.disabled).toContain('兩年')
  expect(visibleNetwork(clone(g))).toEqual(visibleNetwork(g))
})
test('同僚來訪會提出競合請託，答應後須真的出面，反悔、逾期或履約分別結算',()=>{
  const g=clone(base)
  g.contacts=index(g.w).byPlace[0].flatMap(s=>s.person!==g.w.player&&s.grade===0&&holder(g.w,s,false)?[s.person!]:[])
  network(g).lastVisit=-72
  // 保留實際席位與人物，只固定本輪抽到的來訪類型。
  for(let seed=0;seed<12;seed++){
    g.w.seed=seed
    approachStep(g)
    if(g.agenda[0]?.options[1].id.startsWith('approach-back-'))break
    g.agenda=[];network(g).lastVisit=-72
  }
  const option=g.agenda[0].options[1]
  expect(option.id).toMatch(/^approach-back-\d+-\d+$/)
  const declined=clone(g)
  step(declined,{type:'choose',id:'approach-pass'})
  network(declined).lastVisit=-72
  approachStep(declined)
  const newAsks=declined.agenda[0]?.options.map(v=>v.id)??[]
  for(const id of option.id.split('-').slice(2)){
    expect(newAsks.some(v=>v.startsWith('approach-back-')&&v.split('-').includes(id))).toBe(false)
  }
  step(g,{type:'choose',id:option.id})
  const {id,rival,due}=network(g).promiseTo!
  expect(visibleNetwork(g).promises[0].value).toContain('公開支持')
  const switched=clone(g),missed=clone(g)
  step(g,{type:'visit',id,intent:'公開支持'})
  step(switched,{type:'visit',id:rival!,intent:'公開支持'})
  missed.w.t=due;closePledges(missed,quiet)
  expect(speaker(g,id,me(g).id)).toBeGreaterThan(0)
  for(const branch of [switched,missed])expect(speaker(branch,id,me(branch).id)).toBeLessThan(0)
  for(const branch of [switched,missed,g])expect(visibleNetwork(branch).promises).toEqual([])
  expect(contactActions(g,rival!).find(a=>a.id==='公開支持')?.detail).toContain('違背')
  step(g,{type:'visit',id:rival!,intent:'公開支持'})
  expect(speaker(g,id,me(g).id)).toBeLessThan(0)
})
