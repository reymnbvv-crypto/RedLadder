import {expect,test} from 'vitest'
import {defaults} from '../packages/career/api.ts'
import {enterpriseValue,enterpriseView} from '../packages/career/enterprise.ts'
import {estateView} from '../packages/career/estate.ts'
import {start,step} from '../packages/career/game.ts'
import {me,meet,personPost,town} from '../packages/career/society.ts'
import {dossier,findPeople} from '../packages/career/view.ts'

test('改變未通知的拘束、意向不改變名錄和可見人物資料，舊識家計只於再次往來後更新',()=>{
  const g=start(defaults),w=g.w,mine=me(g)
  const target=w.people.find(p=>p.id!==mine.id&&p.id!==w.spouse&&p.seat!==null&&w.seats[p.seat].place===town(g)&&
    !g.circle.some(c=>c.id===p.id))!
  const id=target.id
  const visible=()=>[findPeople(g,'在押'),findPeople(g,target.name),dossier(g,id)]
  const original=visible()
  target.goal='未獲告知的意向'
  target.additionalCustody=[{from:w.t,kind:'在押',source:'未見原件'}]
  expect(visible()).toEqual(original)
  delete target.additionalCustody
  meet(g,id,'請益',5)
  meet(g,id,'合作',4)
  const shared=dossier(g,id)
  expect(shared.bio.some(x=>x.value.includes(target.goal))).toBe(true)
  const f=g.families[id]
  f.pressure=f.pressure>1?0:3
  f.debt+=300000
  target.goal='下次當面才得知'
  expect(dossier(g,id)).toEqual(shared)
  meet(g,id,'請益',3)
  expect(dossier(g,id).bio.some(x=>x.value.includes(target.goal))).toBe(true)
  mine.additionalCustody=[{from:w.t,kind:'在押',source:'已獲通知'}]
  expect(personPost(w,mine)).toBe('在押')
})
test('只改未報告的企業現金，往來簿、家庭估值與遺產估計不應提前洩漏',()=>{
  const g=start({...defaults,married:true,background:'經商家庭'})
  step(g,{type:'business',mode:'商議創業',id:g.kin.people.find(k=>k.role==='父親')!.id})
  step(g,enterpriseView(g).firms[0].choices.find(o=>o.action.mode==='共同出資')!.action)
  const visible=()=>[enterpriseValue(g),enterpriseView(g),estateView(g)]
  const before=structuredClone(visible())
  expect(enterpriseValue(g)).toBeGreaterThan(0)
  g.enterprise.firms[0].cash+=1000
  expect(visible()).toEqual(before)
})
