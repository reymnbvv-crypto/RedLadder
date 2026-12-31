import type {Domain,Orders} from './api.ts'
import {officer,record,type Actor} from './events.ts'
import type {Game} from './life.ts'
import {conflicts,holder,index,sameAgency} from './officials/regions.ts'
import {date,firstDay} from './time.ts'

export const orderText=(area:Domain,mode:Orders[Domain])=>area+'改為「'+mode+'」。保留個人必決事項和已收到的通知。'

// 只在實際承辦時回查委託原件。沿用開局預設而未另行交代時，以當次回執上的範圍為準。
export function orderLinks(g:Game,area:Domain){
  const text=orderText(area,g.orders[area])
  for(let i=g.orderId-1;i>=0;i--){
    const id='order-'+i,row=g.book.facts[id]
    if(row?.kind==='委託範圍'&&row.text===text&&row.actors[0]===officer(g.w.player!))return [id]
  }
  return []
}

// 只選同一地方、同一部門的實任同事。掛職、借調、停職及應迴避者都不能承辦。
export function officeAssistant(g:Game,exclude?:(id:number)=>boolean){
  const {w}=g,p=w.people[w.player!]
  if(p.seat===null||p.assignment||p.supervision)return
  const seat=w.seats[p.seat]
  if(holder(w,seat,false)!==p)return
  return index(w).byPlace[seat.place]
    .filter(s=>sameAgency(s,seat)&&s.field===seat.field&&s.grade<=p.grade&&!s.chief&&!!s.party===!!seat.party)
    .map(s=>holder(w,s,false))
    .find(v=>v&&v!==p&&!v.supervision&&!conflicts(w,v.id,p.id)&&!exclude?.(v.id))
}

// 承辦人及權限須由各領域先行核對。本函數只登回執，不授閱卷權，也不代簽。
export function delegated(g:Game,area:Domain,key:string,agent:Actor,body:string,refs:string[]=[]){
  const at=g.w.t,owner=officer(g.w.player!),actors=[owner,agent]
  const id='delegate-'+area+'-'+key,kind=area+'委託',text='「'+g.orders[area]+'」'+body
  const links=[...new Set([...orderLinks(g,area),...refs])]
  const day=Math.max(firstDay(at),...links.map(k=>g.book.facts[k].day??firstDay(at)))
  if(agent===owner)throw Error('委託人與承辦人須不同。')
  if(record(g,{id,kind,text,at,day,actors,links},actors))
    g.log.push({date:date(at),kind,text,source:id})
  return id
}
