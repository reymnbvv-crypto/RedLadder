import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,test,vi} from 'vitest'
import {Commitments,PromiseDigest,promisesUrl} from '../apps/preview/career/Commitments.tsx'
import {Reading,Worklist,type useReading} from '../apps/preview/career/Worklist.tsx'
import type {Play} from '../apps/preview/career/ui.tsx'
import type {Commitment} from '../packages/career/commitments.ts'

const work:Commitment={id:'work-1',order:'work-1',group:'公務',status:'進行中',plan:'主持工作',
  title:'專項工作',detail:'交辦原件',next:'請調整日程。',due:15}
const deal:Commitment={id:'deal-1',deal:'deal-1',group:'利益',status:'待我辦理',
  title:'設備調度',detail:'請託原件',next:'請經手。',due:12}
const closed:Commitment={...deal,status:'已結束'}
type View=Play['view']
// 此處只做靜態渲染，傳入畫面會讀取的欄位，不啟動生涯推演。
function stub<T>(fields:Partial<T>){return fields as T}
function session(commitments:Commitment[]){
  const order=stub<View['relations']['orders'][number]>({key:work.id,done:0})
  const view=stub<View>({t:10,commitments,deadlines:[],homePromises:[],visits:0,energy:70,
    relations:stub<View['relations']>({orders:[order]}),deals:stub<View['deals']>({rows:[]})})
  return stub<Play>({view,busy:false})
}
const digest=(play:Play)=>renderToStaticMarkup(createElement(PromiseDigest,{play}))

test('無待辦、等人回應、排足待交及長期有效的事項都不占用辦公桌',()=>{
  expect(digest(session([]))).toBe('')
  expect(digest(session([closed,{...deal,status:'等待時機'},{...deal,status:'進行中'},
    {...work,plan:undefined,due:undefined},{...work,order:undefined,due:undefined},
    {...work,order:undefined,plan:undefined,status:'持續有效'}]))).toBe('')
})

test('收合時顯示未經手與工作進度，臨期先列，數量不含結案與等候',()=>{
  const play=session([work,deal,{...deal,id:'舊案',status:'已結束'}])
  const line=digest(play)
  expect(line).toContain('提醒 2 件')
  expect(line).toContain('尚未經手')
  expect(line).toContain('href="'+promisesUrl+'"')
  expect(line).toContain('aria-expanded="false"')
  expect(line).not.toContain(deal.detail)
  play.view.deadlines=[{id:work.id,title:work.title,reason:'需要挪出時段。'}]
  const due=digest(play)
  expect(due).toContain('臨期 · '+work.title)
  expect(due).toContain('0／6')
  expect(due).not.toContain('尚未經手')
})

test('辦完最後一件仍留回執，退還舊約的入口保留在往來清單',()=>{
  const play=session([closed])
  play.view.deals.rows.push(stub<View['deals']['rows'][number]>({id:closed.id,actions:['退還'],refund:'可退還原物。',status:'已結束'}))
  play.receipt={action:{type:'deal',id:closed.id,version:2,mode:'撤回'},text:'已撤回。',cost:'用去 1 個時段'}
  const receipt=digest(play)
  expect(receipt).toContain(play.receipt.text)
  expect(receipt).toContain(play.receipt.cost)
  expect(receipt).not.toContain('st-promise-digest')
  vi.stubGlobal('location',{hash:promisesUrl})
  try{
    const page=renderToStaticMarkup(createElement(Commitments,play))
    expect(page).toContain('href="'+promisesUrl+'/refund"')
    expect(page).toContain('可退還原物。')
  }finally{vi.unstubAllGlobals()}
})

test('本人正在讀的原案不再列入交辦提醒，另一件臨期承諾仍有入口',()=>{
  const {view}=session([deal,work])
  view.cases=stub<View['cases']>({files:[]})
  view.duty=stub<View['duty']>({files:[],dispatch:[],visits:stub<View['duty']['visits']>({tasks:[]})})
  const value=stub<ReturnType<typeof useReading>>({unread:()=>false})
  const render=()=>renderToStaticMarkup(createElement(Reading.Provider,{value},createElement(Worklist,{view})))
  view.decision=stub<NonNullable<View['decision']>>({dealIds:[deal.id]})
  view.deadlines=[{id:deal.id,title:deal.title,reason:'最晚本期。'}]
  expect(render()).toBe('')
  view.deadlines.push({id:work.id,title:work.title,reason:'需要挪出時段。'})
  expect(render()).toContain('另有臨期承諾 · 1 件')
  expect(render()).toContain('href="'+promisesUrl+'/urgent"')
  view.decision=null
  expect(render()).toBe('')
})
