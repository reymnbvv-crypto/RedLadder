import scenes from '../../data/scenarios/careerScenes.json' with {type:'json'}
import {defaults,edition,scenarios,type Scenario,type Action,type Request,type Result,type Setup} from './api.ts'
import {parseAction,parseSetup,start,step,summary,pending} from './game.ts'
import {type Game} from './life.ts'
import {districtName,places} from './officials.ts'
import type {compress} from './storage/codec.ts'
import {makeStorage,type Session} from './storage.ts'
import {display,dossier,findPeople} from './view.ts'
import type {Bundle} from '../runtime/world.ts'
import {protection} from './history.ts'
import {policyView} from './policy.ts'
import policy from '../../data/scenarios/policy.json' with {type:'json'}
import history from '../../data/scenarios/careerHistory.json' with {type:'json'}
import offices from '../../data/scenarios/officials.json' with {type:'json'}
import costs from '../../data/scenarios/livelihood.json' with {type:'json'}
import issues from '../../data/scenarios/portfolios.json' with {type:'json'}

export {edition}
export function rules(bundle:Bundle){
  return {deferSnapshots:true,version:edition+'-'+bundle.manifest.revision,world:{bundle,offices,costs,issues,policy,history,scenes},
    start:(s:Setup)=>start(s,protection(bundle,s.year)),step,parseSetup,parseAction,summary}
}
export function service(bundle:Bundle,packSnapshot?:typeof compress,afterReply?:(prepare:()=>void)=>void){
  const config={...rules(bundle),packSnapshot,afterReply}
  const library=makeStorage(config)
  let game:Session<Game,Setup,Action>|undefined
  const counties=places.map(p=>({...p,city:districtName(p.id,0),city1991:districtName(p.id,300)}))
  async function audition(year:1979|1991,scene?:'policy'|'review'|'family'|Scenario){
    if(scene&&scenarios.includes(scene as Scenario))return library.create({...defaults,seed:scenes.seed,year:1991,scenario:scene as Scenario,married:true,party:true})
    const setup:Setup={...defaults,year,seed:year,married:true,party:true,spouseType:scene==='family'?'幹部':'一般'}
    return library.scenario(setup,g=>{
      if(g.ended)throw Error('本局未遇到指定情境。')
      const d=pending(g)
      if(scene==='policy'){
        if(!d&&g.w.people[g.w.player!].grade>=3){
          const view=policyView(g)
          if(view.collective&&!view.blocked&&view.leads.length&&view.topics.some(v=>v.id==='township'))return null
        }
      }else if(scene==='review'){
        if(d?.kind==='考察核實'&&g.w.pending.some(i=>g.w.seats[i].title==='財政部門正職'&&g.w.seats[i].opening?.contest?.answer==='accept'))return null
      }else if(g.w.offer)return null
      if(d)return {type:'choose',id:d.options.find(o=>!o.disabled)!.id}
      return {type:'advance',ticks:240}
    })
  }
  return async function dispatch(r:Request):Promise<Result>{
    const result:Result={version:config.version,slots:[],places:counties,usage:{bytes:0}}
    try{
      if(r.type==='create')game=await library.create(r.setup)
      else if(r.type==='sample')game=await audition(r.year,r.scene)
      else if(r.type==='load')game=await library.load(r.key)
      else if(r.type==='import')game=await library.importFile(r.json)
      else if(r.type==='rename')await library.rename(r.key,r.label)
      else if(r.type==='forget'){
        await library.forget(r.key)
        if(game?.slot.key===r.key)game=undefined
      }else if(r.type==='export'&&r.key)result.json=await library.exportFile(r.key)
      else if(r.type!=='list'&&r.type!=='current'){
        if(!game)throw Error('請先建立或讀取一局。')
        switch(r.type){
          case 'manual':await library.manual(game);break
          case 'export':result.json=await library.exportFile(game);break
          case 'person':result.person=dossier(game.state,r.id);break
          case 'search':result.matches=findPeople(game.state,r.q);break
          case 'act':
            await library.act(game,r.action,r.action.type==='spend'||r.action.type==='policy'||(r.action.type==='choose'&&r.action.id!=='ack'))
            if(r.action.type==='visit')result.person=dossier(game.state,r.action.id)
            break
        }
      }
    }catch(e){
      result.error=e instanceof Error?e.message:'未能完成本次操作，請重試。'
    }
    if(game){
      result.key=game.slot.key
      result.view=display(game.state,bundle)
      result.dirty=game.dirty
    }
    try{
      ;[result.slots,result.usage]=await Promise.all([library.list(),library.usage()])
    }catch{
      result.error??='無法讀取本機存檔，請確認瀏覽器允許此網站儲存資料。'
    }
    return result
  }
}
