import { readFileSync } from 'node:fs'
import { intervals,nominees } from './extract.ts'
import { approved,rebuild } from './library.ts'
import { getCareer } from '../../packages/domain/index.ts'
import {originalLists} from '../../packages/domain/events.ts'

const pack=rebuild(approved())
const input: {docs:{id:string;original:string;body:string}[]; lists:string[][][]}
  =JSON.parse(readFileSync('.local/extract.json','utf8'))
const index=new Map(pack.people.map(p=>[p.id,p]))
let total=0
for(const [i,lists] of input.lists.entries()) for(const [j,raw] of lists.entries()){
  const {term,members,alternates}=originalLists[i]
  const list=nominees(raw.join(' '),j?alternates:members)
  const entries=pack.entries.filter(e=>e.term===term&&e.rank===(j?'候補委員':'委員'))
  for(const n of list){
    const entry=entries.find(e=>e.position===n.position)
    if(!entry||index.get(entry.person)?.original!==n.original) throw Error('原序或姓名不符 '+n.position)
    total++
  }
}
let missed=0,segments=0,absent=0
const begin=performance.now()
for(const {id,original,body} of input.docs){
  if(!body) { absent++;continue }
  const source=intervals(body).filter(r=>r.start<'1992')
  const rows=getCareer(pack,id)
  for(const row of source){
    // 正定開始及離任月份另有報導，福州市委書記連任期間合併。
    segments++
    if(index.get(id)?.original!==original || !rows.some(r=>r.start.startsWith(row.start)
      && (r.end.startsWith(row.end)||(r.seat==='fz-s'&&row.end==='1993')))){
      console.log('複查',id,row.start,row.end)
      missed++
    }
  }
}
const ms=performance.now()-begin
console.log({total,segments,absent,missed,ms,perPersonMs:ms/input.docs.length})
if(missed||segments!==195||total!==752||input.docs.length!==30) process.exitCode=1
