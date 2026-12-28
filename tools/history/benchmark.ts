import {approved,rebuild} from './library.ts'
import {careerAsOf} from '../../packages/domain/index.ts'
import {archiveBook,officeAt} from '../../packages/domain/offices.ts'

// 獨立記憶體測試，不使用核定人物，不輸出測試資料包。
const input=approved()
for(const table of Object.values(input))table.length=0
input.sources.push({id:'test',url:'https://example.org/',title:'合成',kind:'簡歷',detail:'僅供效能測試'})
input.places.push({id:'county',name:'測試',lon:117,lat:32})
const amount=10000
for(let i=0;i<amount;i++){
  const person='p'+i,seat='s'+i
  input.people.push({id:person,original:person,name:person,source:'test'})
  input.seats.push({id:seat,place:'county',org:'測試'+i,post:'測試職務',exclusive:true})
  for(let j=0;j<20;j++)input.careers.push({id:person+'-'+j,source:'test',person,seat,type:'任職',
    role:'測試職務',start:(1979+j)+'-01',end:(1980+j)+'-01'})
}
const start=performance.now()
const pack=rebuild(input)
const built=performance.now()
const bytes=Buffer.byteLength(JSON.stringify(pack))
const book=archiveBook(pack)
const query=performance.now()
for(let k=0;k<20;k++){
  const day='1991-07-01'
  if(officeAt(book,'s'+k,day).current[0].person!=='p'+k||careerAsOf(pack,'p'+k,day).length!==13)
    throw Error('查詢結果有誤')
}
const fast=performance.now()
const due=pack.careers.map(c=>c.start).sort()
let i=0
for(let m=0;m<300;m++){
  const month=(1979+Math.floor(m/24))+'-'+String(1+Math.floor(m%24/2)).padStart(2,'0')
  while(due[i]<=month)i++
}
if(i!==130000)throw Error('日程游標有誤')
console.log(JSON.stringify({people:pack.people.length,terms:pack.careers.length,bytes,
  buildMs:Math.round(built-start),pairQueryMs:(fast-query)/20,sortAndCursor300Ms:performance.now()-fast,
  peakRSSKiB:process.resourceUsage().maxRSS}))
