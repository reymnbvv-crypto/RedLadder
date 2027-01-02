import {expect,test} from 'vitest'
import {difficulties,type Difficulty} from '../packages/career/api.ts'
import {firm,officer,type Fact} from '../packages/career/events.ts'
import {rates} from '../packages/career/family.ts'
import {newSociety,type Society} from '../packages/career/society.ts'
import {isBenefit,oversightRates,receiptScale} from '../packages/career/supervision.ts'
import {isoEnd} from '../packages/career/time.ts'

const base=newSociety(383),tick=(y:number)=>(y-1979)*24
function sample(grade=0,difficulty:Difficulty='標準',player:number|null=0):Society{
  const p={...base.w.people[0],id:0,grade,seat:0,terms:[{seat:0,from:0,reason:'試算'}]}
  const seat={...base.w.seats[0],person:0,grade}
  return {...base,w:{...base.w,people:[p],seats:[seat],player,difficulty}}
}
function receipt(id:string,cents:number,at=0,deal?:string):Fact{
  const from=firm('商行'),to=officer(0)
  return {subject:0,kind:'利益款項',id,deal,at,actors:[from,to],text:'給付',payment:{from,to,cents}}
}
test('七個年代分界依抽查時點，延伸年代沿用末段，無金額資料按基準處理',()=>{
  const s=sample()
  const eras=[[1979,5,25],[1985,7,28],[1992,8,30],[1998,10,35],[2008,12,40],[2013,16,45],[2018,20,50]]
  for(const [i,[y,find,follow]] of eras.entries()){
    expect(oversightRates(s,0,tick(y),[])).toEqual({find,follow})
    if(i)expect(oversightRates(s,0,tick(y)-1,[])).toEqual({find:eras[i-1][1],follow:eras[i-1][2]})
  }
  expect(oversightRates(s,0,tick(2040),[])).toEqual({find:20,follow:50})
})
test('職級取行為當期實任，兼職、卸任後的回查依任期界線，薪級不增加風險',()=>{
  for(const [grade,extra] of [0,0,0,1,2,3,4,5,6].entries()){
    const s=sample(grade)
    s.w.people[0].payStep={grade:8,from:0,name:'待遇'}
    expect(oversightRates(s,0,0,[])).toEqual({find:5+extra,follow:25+extra})
  }
  const s=sample(8),t=tick(2018),p=s.w.people[0]
  p.terms[0].to=t
  p.seat=null
  s.w.leadership={terms:[{person:0,office:'總書記',year:2018,from:isoEnd(t),to:isoEnd(t+2),
    seat:0,procedure:'試算',renewed:false}]}
  expect(oversightRates(s,0,t+24,[],t-1)).toEqual({find:26,follow:56})
  expect(oversightRates(s,0,t+24,[],t)).toEqual({find:28,follow:58})
  expect(oversightRates(s,0,t+24,[],t+2)).toEqual({find:20,follow:50})
})
test('金額分檔按實收當年全國基準月薪，差一分仍在前一檔',()=>{
  const s=sample(),when=tick(2008),t=tick(2010),monthly=rates(when)[0]
  const calc=(cents:number)=>oversightRates(s,0,t,[receipt('甲',cents,when)])
  let prev={find:9,follow:35}
  for(const [months,find,follow] of [[1,12,40],[6,16,48],[24,21,55],[120,27,65],[600,34,75]]){
    expect(calc(monthly*months-1)).toEqual(prev)
    expect(calc(monthly*months)).toEqual({find,follow})
    prev={find,follow}
  }
})
test('原件去重，跨年同約分期合併，跨約只按最大一筆和次數計算',()=>{
  const s=sample(),t=tick(1985)
  const a=receipt('甲',rates(0)[0]*3,0,'一'),b=receipt('乙',rates(t)[0]*3,t,'一')
  const c=receipt('丙',rates(t)[0]*22,t)
  expect(receiptScale([a,b,{...a}])).toEqual({largest:6,count:1})
  expect(oversightRates(s,0,t,[a,b])).toEqual({find:11,follow:36})
  expect(oversightRates(s,0,t,[c,b,a,c])).toEqual({find:14,follow:40})
  const split=Array.from({length:10},(_,i)=>receipt('分期'+i,rates(0)[0]/10,0,'同約'))
  expect(oversightRates(s,0,0,split)).toEqual({find:5,follow:25})
})
test('只有實收原件調整風險，承諾、退款、合法收支及無效金額排除',()=>{
  const a=receipt('甲',1)
  for(const kind of ['利益款項','第三方代付','收受財物','挪取公款'])expect(isBenefit({...a,kind})).toBe(true)
  const excluded=['達成約定','政治引薦','退還款項','親屬贈與','銀行借款','醫療支出'].map(kind=>({...a,kind}))
  excluded.push({...a,payment:undefined},receipt('乙',0),receipt('丙',-1),receipt('丁',0.1))
  expect(excluded.some(isBenefit)).toBe(false)
  expect(oversightRates(sample(),0,0,excluded)).toEqual({find:5,follow:25})
})
test('實收次數分界與各檔上限，獨立原件依次加計',()=>{
  const s=sample(),rows=Array.from({length:26},(_,i)=>receipt(String(i),rates(0)[0]))
  let prev={find:5,follow:25}
  for(const [n,find,follow] of [[2,8,29],[4,12,33],[7,16,37],[13,20,41],[25,25,45]]){
    expect(oversightRates(s,0,0,rows.slice(0,n-1))).toEqual(prev)
    expect(oversightRates(s,0,0,rows.slice(0,n))).toEqual({find,follow})
    prev={find,follow}
  }
  expect(oversightRates(s,0,0,rows)).toEqual(prev)
})
test('四檔倍率套用於修正之後，玩家和自治相同，裁量跟進上限九成',()=>{
  const t=tick(2018),cases=Array.from({length:25},(_,i)=>receipt(String(i),rates(t)[0]*600,t))
  for(const player of [0,null]){
    const results=difficulties.map(level=>oversightRates(sample(3,level,player),0,0,[]))
    expect(results).toEqual([{find:2.7,follow:16.9},{find:4.2,follow:22.1},{find:6,follow:26},{find:8.1,follow:29.9}])
    const s=sample(8,'寫實',player)
    s.w.leadership={terms:[{person:0,office:'國務院總理',year:2018,seat:0,from:isoEnd(t),procedure:'試算',renewed:false}]}
    expect(oversightRates(s,0,t,cases)).toEqual({find:94.5,follow:90})
  }
})
