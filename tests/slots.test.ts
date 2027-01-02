import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {rates} from '../packages/career/family.ts'
import {gathering,pending,start,step} from '../packages/career/game.ts'
import type {Game} from '../packages/career/life.ts'
import {policyView} from '../packages/career/policy.ts'
import {home,me} from '../packages/career/society.ts'

function setup(){
  const g=start(defaults),f=home(g)
  f.cash=10*rates(g.w.t)[0]
  const view=policyView(g),topic=view.topics[0]
  const proposal={type:'policy' as const,topic:topic.id,lead:topic.recommended??view.leads[0].id,fund:view.funds[0].id}
  const dinner={type:'spend' as const,id:'gather',guest:gathering(g).guests[0]}
  expect(dinner.guest).toBeDefined()
  return {g,proposal,dinner}
}
function snapshot(g:Game){
  return JSON.stringify([g.visits,g.energy,g.mandates,g.agenda,g.reputation,home(g),g.network,g.book,g.log])
}

test('最後一個時段可送出提案，讀卷、答覆送議及維持家用安排不重扣',()=>{
  const {g,proposal,dinner}=setup()
  g.visits.push(-1,-1)
  const initial=snapshot(g),energy=g.energy
  expect(policyView(g).blocked).toBe('')
  expect(policyView(g,true).blocked).toContain('待辦')
  expect(()=>step(g,{...proposal,lead:-1})).toThrow()
  expect(snapshot(g)).toBe(initial)
  step(g,proposal)
  expect(g.visits).toHaveLength(3)
  expect(g.energy).toBe(energy-6)
  expect(gathering(g).disabled).toContain('時段')
  expect(policyView(g).history).toHaveLength(1)
  expect(pending(g)?.options.some(o=>o.id==='mandate-vote-0'&&!o.disabled)).toBe(true)
  const submitted=snapshot(g)
  expect(()=>step(g,dinner)).toThrow('時段')
  expect(snapshot(g)).toBe(submitted)
  step(g,{type:'choose',id:'mandate-vote-0'})
  step(g,{type:'budget',budget:'節儉'})
  expect(g.visits).toHaveLength(3)
  expect(g.energy).toBe(energy-6)
})

test('同一人當期不能先接洽又邀聚餐，先聚餐亦同，拒絕時不再扣費或占時段',()=>{
  const {g,dinner}=setup(),inviteFirst=structuredClone(g)
  const visit={type:'visit',id:dinner.guest,intent:'合作'} as const
  step(g,visit)
  const before=snapshot(g)
  expect(gathering(g).guests).not.toContain(dinner.guest)
  expect(()=>step(g,dinner)).toThrow()
  expect(snapshot(g)).toBe(before)
  step(inviteFirst,dinner)
  const paid=snapshot(inviteFirst)
  expect(()=>step(inviteFirst,visit)).toThrow('已接洽')
  expect(snapshot(inviteFirst)).toBe(paid)
})

test('自費聚餐成行占一個時段，額滿後舊提案不生效，換期恢復',()=>{
  const {g,proposal,dinner}=setup(),f=home(g)
  g.visits.push(-1,-1)
  const cash=f.cash,energy=g.energy,initial=snapshot(g)
  expect(()=>step(g,{...dinner,guest:me(g).id})).toThrow()
  expect(snapshot(g)).toBe(initial)
  step(g,dinner)
  expect(g.visits).toEqual([-1,-1,dinner.guest])
  expect(g.energy).toBe(energy)
  expect(f.cash).toBe(cash-2*rates(g.w.t)[0])
  expect(f.major.at(-1)?.beneficiary).toBe(g.w.people[dinner.guest].name)
  expect(policyView(g).blocked).toContain('時段')
  const full=snapshot(g)
  expect(()=>step(g,proposal)).toThrow('時段')
  expect(snapshot(g)).toBe(full)
  step(g,{type:'advance',ticks:1})
  expect(g.visits).toHaveLength(0)
})

test('家計額度、宴請時段和待辦分開核對，付款失敗或本月已有額外收支時不扣時段',()=>{
  const {g,proposal,dinner}=setup(),f=home(g)
  g.agenda.push({kind:'家事',title:'待回覆',body:'請核對。',facts:[],options:[{id:'ack',title:'收悉',detail:'留存'}]})
  expect(()=>step(g,proposal)).toThrow('待辦')
  f.cash=0
  const before=snapshot(g)
  expect(()=>step(g,dinner)).toThrow()
  expect(snapshot(g)).toBe(before)
  f.cash=10*rates(g.w.t)[0]
  step(g,dinner)
  expect(pending(g)?.title).toBe('待回覆')
  const paid=snapshot(g)
  expect(()=>step(g,dinner)).toThrow()
  expect(snapshot(g)).toBe(paid)
  expect(g.visits).toHaveLength(1)
})
