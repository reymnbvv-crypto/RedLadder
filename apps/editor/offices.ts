import type {Edit} from '../../tools/history/library.ts'
import {tables, type Archive, type Action} from '../../packages/domain/schema.ts'
import {archiveBook,officeAt,validateOffices} from '../../packages/domain/offices.ts'
import {validateEvents} from '../../packages/domain/events.ts'

export const modes=['席次與職掌','任職或兼任','正式交接','限期代理','確認出缺'] as const
export type Mode=typeof modes[number]
export type Request={
  mode:Mode; source:string; seat:string; id:string; person:string; from:string; until:string
  powers:Action[]; grade:string; note:string; capacity:number
}

// 先在副本上合併本次草稿，再驗證班子。編輯同筆資料時保留草稿中的其他欄位。
export function viewDraft(archive:Archive,draft:Edit[]){
  const data=structuredClone(archive)
  for(const e of draft){
    const target:{id:string}[]=data[e.table]
    if(!Array.isArray(target))throw Error('未知的資料表')
    const index=target.findIndex(t=>t.id===e.id)
    if(e.value===null){
      if(index<0)throw Error('草稿的原紀錄不存在')
      target.splice(index,1)
    }else{
      const next=tables[e.table].parse(e.value)
      if(next.id!==e.id)throw Error('草稿編號不一致')
      if(index<0)target.push(next)
      else target[index]=next
    }
  }
  return data
}

export function addOffice(archive:Archive,draft:Edit[],r:Request){
  const data=viewDraft(archive,draft)
  const seat=data.seats.find(s=>s.id===r.seat)
  if(!seat||!data.sources.some(s=>s.id===r.source))throw Error('請選擇既有席位與來源')
  const edits=draft.slice()
  function put(table:Edit['table'],value:{id:string},change=false){
    const id=value.id
    if(!change&&data[table].some(t=>t.id===id))throw Error('編號已存在 '+id)
    const index=edits.findIndex(e=>e.table===table&&e.id===id)
    if(index<0)edits.push({table,id,value})
    else edits[index]={table,id,value}
  }
  const {source,id,from,until,person,powers}=r
  if(r.mode==='席次與職掌'){
    if(!Number.isSafeInteger(r.capacity)||r.capacity>1000||r.capacity<1||r.capacity<(seat.capacity??1))throw Error('請指定原名額或新增席數，表單單次最多處理千席')
    const current=data.seats.filter(s=>s.place===seat.place&&s.org===seat.org&&s.post===seat.post)
    for(let n=1;n<=r.capacity;n++){
      const existing=current.find(s=>(s.slot??1)===n)
      const updated={...(existing??seat),exclusive:r.capacity===1,slot:n,capacity:r.capacity,
        grade:r.grade||seat.grade,ruleSource:source,powers:powers.length?powers:undefined,
        id:existing?.id??seat.id+'-'+n}
      put('seats',updated,!!existing)
    }
  }else{
    if(!id||!from||!until||from>=until)throw Error('請填寫唯一編號和有效起迄日')
    if(r.mode!=='確認出缺'&&!data.people.some(p=>p.id===person))throw Error('找不到人物編號')
    const common={id,seat:seat.id,source}
    if(r.mode==='限期代理'){
      if(!r.note||!powers.length)throw Error('請填寫授權單位並選擇代理範圍')
      const grant={...common,person,from,until,powers,issuer:r.note}
      put('grants',grant)
    }else if(r.mode==='確認出缺'){
      const vacancy={...common,from,until,generatable:false}
      put('vacancies',vacancy)
    }else{
      if(r.mode==='正式交接'){
        const info=officeAt(archiveBook(data),seat.id,from)
        if(!seat.exclusive&&!seat.slot||info.possible.length)throw Error('待確認席次或交接日')
        const old=data.careers.find(c=>c.id===info.current[0]?.id)
        if(old?.person===person)throw Error('交接須為不同人')
        if(old){
          const previous={...old,end:from.slice(0,7),relieved:from,reliefSource:source}
          put('careers',previous,true)
        }else if(info.vacant){
          const gap=data.vacancies.find(v=>v.id===info.vacant!.id)!
          const updated={...gap,until:from}
          put('vacancies',updated,true)
        }else throw Error('沒有可核對的前任或出缺，請先查證')
      }
      const job={...common,person,start:from.slice(0,7),end:until.slice(0,7),effective:from,relieved:until,
        type:'任職',role:seat.org+seat.post,personalGrade:r.grade||undefined,duty:r.note||undefined}
      put('careers',job)
    }
  }
  const next=viewDraft(archive,edits)
  validateOffices(archiveBook(next))
  validateEvents(next)
  return edits
}
