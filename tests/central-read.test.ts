import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,test,vi} from 'vitest'
import {centralReadId,readCentralNotices} from '../apps/preview/career/centralRead.ts'
import {Desk} from '../apps/preview/career/Desk.tsx'
import {Reading,type useReading} from '../apps/preview/career/Worklist.tsx'
import type {Play} from '../apps/preview/career/ui.tsx'
import {defaults,type Action,type Decision,type Result,type View} from '../packages/career/api.ts'
import {centralTick} from '../packages/career/centralElection.ts'
import {pending,start,step} from '../packages/career/game.ts'
import {hooks,me} from '../packages/career/society.ts'
import {civilDay,periodOf} from '../packages/career/time.ts'
import {display} from '../packages/career/view.ts'

const option=(id:string)=>({id,title:'查閱結果',detail:'選任公報'})
const letter=(id:string):Decision=>({kind:'中央選任',title:'公報',body:'',facts:[],options:[option(id)]})
const page=(id:string):Result=>({key:'本局',slots:[],version:'本版',places:[],usage:{bytes:0},
  view:{t:35,decision:letter(id),active:true,ended:false,confined:false,stopForNotice:false,exit:{records:[]}} as unknown as View})

test('連讀須唯一可用的本屆查閱指令，不能靠按鈕文字辨認',()=>{
  const view=page('high-read-2').view!
  const d=view.decision!
  expect(centralReadId(view)).toBe('high-read-2')
  d.options.push(option('high-run-2'))
  expect(centralReadId(view)).toBeUndefined()
  d.options[1].disabled='本期不可選'
  expect(centralReadId(view)).toBe('high-read-2')
  d.options[0].disabled='本期不可選'
  expect(centralReadId(view)).toBeUndefined()
  d.options=[{...option('high-read-2'),confirm:'須本人確認'}]
  expect(centralReadId(view)).toBeUndefined()
  for(const id of ['high-confirm-2','high-sign-2','high-consent-2','high-nominate-5-2','high-read-2-more','high-read-']){
    expect(centralReadId({...view,decision:letter(id)})).toBeUndefined()
  }
  expect(centralReadId({...view,decision:{...letter('high-read-2'),kind:'原案回執'}})).toBeUndefined()
  const policy=(id:string)=>centralReadId({...view,decision:{...letter(id),kind:'中央施政'}})
  expect(policy('high-policy-2037-read-3')).toBe('high-policy-2037-read-3')
  for(const mode of ['receipt','collective','promise-8','team-office','read-extra']){
    expect(policy('high-policy-2037-'+mode+'-3')).toBeUndefined()
  }
  expect(policy('high-read-2')).toBeUndefined()
  expect(centralReadId({...view,decision:letter('high-policy-2037-read-3')})).toBeUndefined()
})

test('每筆等候保存，遇暫停、換頁、通知、換期、存檔異常或重複公報立即停下',async()=>{
  const first=page('high-read-1'),next=page('high-read-2')
  for(const response of [first,{...next,dirty:true},{...next,viewUnavailable:true},{...next,view:undefined},
    {...next,key:'另局'},...([{stopForNotice:true},{ended:true},{t:36},{active:false},{confined:true},{decision:null},
      {decision:letter('high-confirm-2')}].map(change=>({...next,view:{...next.view!,...change}})))]){
    const submit=vi.fn(async()=>response)
    await readCentralNotices(first,()=>false,submit)
    expect(submit).toHaveBeenCalledExactlyOnceWith({type:'choose',id:'high-read-1'},1)
  }
  let stopped=false
  const pause=vi.fn(async()=>{stopped=true;return next})
  await readCentralNotices(first,()=>stopped,pause)
  expect(pause).toHaveBeenCalledTimes(1)
  const failure=vi.fn(async()=>({...next,error:'尚未保存'}))
  await expect(readCentralNotices(first,()=>false,failure)).rejects.toThrow('尚未保存')
  expect(failure).toHaveBeenCalledTimes(1)
})

test('普通生涯同屆旁觀選任公報，辦公桌能逐步或連讀，逐筆重播保留相同日期與任職紀錄',async()=>{
  // 只建立本屆已當選的受控名冊，以原職旁觀全會，不推進長局。
  const g=start({...defaults,party:true,seed:42}),w=g.w,p=me(g),day=civilDay('2022-10-22')
  w.t=periodOf(day)
  w.roster={term:20,at:w.t,full:1,alternate:0,principals:[p.id],reserves:[],vacancies:0,day:'2022-10-22'}
  p.central=[{term:20,fromDay:day,from:w.t,role:'中央委員',route:'當選'}]
  Object.assign(p,{partyFrom:w.t-600,birth:w.t-24*54,retire:w.t+340})
  centralTick(g,hooks(g,()=>{}))
  const replay=structuredClone(g),actions:Action[]=[]
  const news={world:{bulletins:[],cutoff:'1992-12-31'}} as unknown as Parameters<typeof display>[1]
  const current=():Result=>({...page(''),view:display(g,news)})
  const view=current().view!
  expect(centralReadId(view)).toBe('high-read-1')
  vi.stubGlobal('location',{hash:'#career/desk'})
  try{
    const value={level:'重點親議',unread:()=>false} as unknown as ReturnType<typeof useReading>
    const render=(v:View)=>renderToStaticMarkup(createElement(Reading.Provider,{value},createElement(Desk,{view:v} as Play)))
    expect(render(view)).toContain('讀到下一件須本人處理的事項')
    expect(render(view)).toContain('查閱結果')
    expect(render({...view,decision:letter('high-sign-2')})).not.toContain('讀到下一件須本人處理的事項')
  }finally{vi.unstubAllGlobals()}
  await readCentralNotices(current(),()=>false,async action=>{
    actions.push(action)
    step(g,action)
    return current()
  })
  expect(actions).toEqual([1,2,3,4].map(n=>({type:'choose',id:'high-read-'+n})))
  for(const action of actions){
    expect(pending(replay)?.options[0].id).toBe(action.type==='choose'&&action.id)
    step(replay,action)
  }
  expect(g.w.t).toBe(periodOf(day))
  expect(g.centre).toEqual(replay.centre)
  expect(g.w.leadership).toEqual(replay.w.leadership)
  expect(g.log).toEqual(replay.log)
})
