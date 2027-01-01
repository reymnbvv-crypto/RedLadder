import {describe,expect,it} from 'vitest'
import {held,newSummit,readSummitThrough,summitReadId,summitStep,summitView,type Summit} from '../packages/career/summit.ts'

const first=(s:Summit)=>summitStep(s,summitView(s).options[0].id)
function until(s:Summit,phase:Summit['phase']){
  for(let i=0;i<35&&s.phase!==phase;i++)s=first(s)
  expect(s.phase).toBe(phase)
  return s
}
function stop(s:Summit,id:string){
  expect(summitView(s).options.map(o=>o.id)).toContain(id)
  expect(summitReadId(s)).toBeUndefined()
  const read=readSummitThrough(s)
  expect(read.current).toBe(s)
  expect(read.actions).toEqual([])
}

describe('隔離推演逐步與自動查閱',()=>{
  it('純查閱沿用原指令、日期與逐職結果，讀檔後逐步重播仍相同',()=>{
    const start=newSummit({year:2017})
    stop(start,'retire')
    let s=summitStep(start,'retire')
    const journal=['retire']
    function read(ids:string[],manual:string){
      const {current,actions}=readSummitThrough(s)
      expect(actions).toEqual(ids)
      expect(current).toEqual(ids.reduce(summitStep,s))
      stop(current,manual)
      journal.push(...actions,manual)
      s=summitStep(current,manual)
    }
    read(['read-醞釀','read-考察','read-徵詢','elect-中央委員','elect-政治局委員','elect-政治局常委',
      'elect-總書記','elect-黨軍委主席'],'party-transfer')
    read(['law-historical','law-committee'],'law-vote')
    read(['law-publish','elect-國家主席','elect-國家軍委主席','elect-國家副主席','premier-report'],'premier-vote')
    read(['premier-sign'],'transfer')
    expect(s.phase).toBe('結束')
    expect(s.history.map(e=>e.date)).toEqual(s.history.map(e=>e.date).toSorted())
    const restored:string[]=JSON.parse(JSON.stringify(journal))
    expect(restored.reduce(summitStep,newSummit({year:2017}))).toEqual(s)
    expect(readSummitThrough(s).actions).toEqual([])
  })

  it('本人呈報、意向、提名與簽署不代辦，當事人也須親自確認任命',()=>{
    const preparing=summitStep(newSummit({year:2012}),'prepare')
    stop(preparing,'record')
    const review=first(preparing)
    stop(review,'review')
    stop(first(review),'consult')
    const nomination=until(review,'總理提名')
    stop(nomination,summitView(nomination).options[0].id)
    const signing=until(nomination,'總理任命')
    expect(summitView(signing).options.map(o=>o.title)).toEqual(['簽署主席令'])
    stop(signing,'premier-sign')
    const incoming={...signing,player:signing.session.premier!.person}
    expect(summitView(incoming).options.map(o=>o.title)).toEqual(['查閱主席令'])
    stop(incoming,'premier-sign')
  })

  it('連讀停在原任實際交職前，交班承諾與跨屆回執逐項確認',()=>{
    const govern=until(newSummit({year:2012}),'施政')
    const intentions=['plan-risk','team-1','flood-2','check-inspect']
      .reduce((s,id)=>summitStep(s,'policy-2012-'+id),govern)
    stop(intentions,'policy-2012-promise-1')
    const pledged=summitStep(intentions,'policy-2012-promise-1')
    stop(pledged,'next')
    const retire=summitStep(first(pledged),'retire')
    const {current,actions}=readSummitThrough(retire)
    expect(actions).toEqual(['read-醞釀','read-考察','read-徵詢'])
    expect(held(current,current.player,'中央委員')).toBe(true)
    stop(current,'elect-中央委員')
    const chief=until(current,'總書記')
    stop(chief,'elect-總書記')
    expect(chief.promises[0].result).toBeUndefined()
    expect(first(chief).promises[0].result).toBe('履約')
    const receipt=until(chief,'施政')
    stop(receipt,'policy-2017-receipt')
    expect(receipt.policy!.cycles[0].follow).toBeUndefined()
    expect(first(receipt).policy!.cycles[0].follow).toBeDefined()
  })
})
