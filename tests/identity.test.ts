import {test,expect} from 'vitest'
import {approved,applyChanges,rebuild} from '../tools/history/library.ts'
import {identityEdits,linkedRows} from '../apps/editor/identity.ts'
test('拆出一段履歷後可以重新合併，其他履歷與原序不變',()=>{
  const data=approved()
  const base=rebuild(data)
  const edits=identityEdits(data,'xi','new-id',['careers/xi-04'])
  applyChanges(data,edits)
  expect(linkedRows(data,'new-id').map(r=>r.id)).toEqual(['xi-04'])
  expect(rebuild(data).people.find(p=>p.id==='new-id')?.born).toBeUndefined()
  applyChanges(data,identityEdits(data,'new-id','xi'))
  expect(rebuild(data)).toEqual(base)
})
test('不容許將同屆的兩位王凱合併',()=>{
  expect(()=>identityEdits(approved(),'wk-hn','wk-pla')).toThrow(/同屆/)
})
