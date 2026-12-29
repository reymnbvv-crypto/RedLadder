import {defaults,type Action,type Request,type Result,type Setup} from './api.ts'
import {parseAction,parseSetup,start,step,summary,pending} from './game.ts'
import {type Game} from './life.ts'
import {districtName,places} from './officials.ts'
import type {compress} from './storage/codec.ts'
import {makeStorage,type Session} from './storage.ts'
import {display,dossier,findPeople} from './view.ts'
import type {Bundle} from '../runtime/world.ts'
import {enter} from '../runtime/world.ts'
import offices from '../../data/scenarios/officials.json' with {type:'json'}
import costs from '../../data/scenarios/livelihood.json' with {type:'json'}
import issues from '../../data/scenarios/portfolios.json' with {type:'json'}

export const edition='1AB.1'
export function rules(bundle:Bundle){
  return {deferSnapshots:true,version:edition+'-'+bundle.manifest.revision,world:{bundle,offices,costs,issues},
    start:(s:Setup)=>{
      enter(bundle,s.year===1979?'spring':'south')
      return start(s)
    },step,parseSetup,parseAction,summary}
}
export function service(bundle:Bundle,packSnapshot?:typeof compress){
  const config={...rules(bundle),packSnapshot}
  const library=makeStorage(config)
  let game:Session<Game,Setup,Action>|undefined
  const counties=places.map(p=>({...p,city:districtName(p.id,0)}))
  async function audition(year:1979|1991){
    const setup={...defaults,year,seed:year,married:true,party:true}
    const file=await library.create(setup)
    for(let i=0;i<30&&!file.state.w.offer;i++){
      const d=pending(file.state)
      if(d)await library.act(file,{type:'choose',id:d.options.find(o=>!o.disabled)!.id})
      else await library.act(file,{type:'advance',ticks:240})
    }
    return file
  }
  return async function dispatch(r:Request):Promise<Result>{
    const result:Result={version:config.version,slots:[],places:counties,usage:{bytes:0}}
    try{
      if(r.type==='create')game=await library.create(r.setup)
      else if(r.type==='sample')game=await audition(r.year)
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
            await library.act(game,r.action,r.action.type==='spend'||(r.action.type==='choose'&&r.action.id!=='ack'))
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
