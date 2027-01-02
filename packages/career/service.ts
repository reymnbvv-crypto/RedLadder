import eventBook from '../../data/scenarios/eventBook.json' with {type:'json'}
import assignments from '../../data/scenarios/assignments.json' with {type:'json'}
import voices from '../../data/scenarios/careerVoices.json' with {type:'json'}
import waterLinks from '../../data/scenarios/waterLinks.json' with {type:'json'}
import workRisk from '../../data/scenarios/workRisk.json' with {type:'json'}
import {inquiryView} from './oversight.ts'
import works from '../../data/scenarios/works.json' with {type:'json'}
import scenes from '../../data/scenarios/careerScenes.json' with {type:'json'}
import {biography} from './biography.ts'
import {mirrorNext} from './mirror.ts'
import {trialNext} from './trial.ts'
import {lifeRoutes,type LifeRoute,mirrors,type Mirror,trials,type Trial,defaults,edition,scenarios,type Scenario,type Action,type Request,type Result,type Setup} from './api.ts'
import {parseAction,parseSetup,start,step,summary,pending,preflight} from './game.ts'
import {type Game} from './life.ts'
import {districtName,entryPlaces} from './officials.ts'
import type {compress} from './storage/codec.ts'
import {makeStorage,type ReplayProgress,type Session} from './storage.ts'
import {display,dossier,findPeople} from './view.ts'
import type {Bundle} from '../runtime/world.ts'
import {protection} from './history.ts'
import policy from '../../data/scenarios/policy.json' with {type:'json'}
import history from '../../data/scenarios/careerHistory.json' with {type:'json'}
import directions from '../../data/scenarios/directions.json' with {type:'json'}
import crises from '../../data/scenarios/crises.json' with {type:'json'}
import summit from '../../data/scenarios/summit.json' with {type:'json'}
import summitPolicy from '../../data/scenarios/summitPolicy.json' with {type:'json'}
import centralCommittee from '../../data/scenarios/centralCommittee.json' with {type:'json'}
import national from '../../data/scenarios/national.json' with {type:'json'}
import offices from '../../data/scenarios/officials.json' with {type:'json'}
import education from '../../data/scenarios/education.json' with {type:'json'}
import eldercare from '../../data/scenarios/eldercare.json' with {type:'json'}
import housing from '../../data/scenarios/housing.json' with {type:'json'}
import costs from '../../data/scenarios/livelihood.json' with {type:'json'}
import market from '../../data/scenarios/holdings.json' with {type:'json'}
import vitality from '../../data/scenarios/vitality.json' with {type:'json'}
import ventures from '../../data/scenarios/ventures.json' with {type:'json'}
import investigation from '../../data/scenarios/inspectionCareer.json' with {type:'json'}
import sentencing from '../../data/scenarios/sentencing.json' with {type:'json'}
import acquisition from '../../data/scenarios/acquisition.json' with {type:'json'}
import supervision from '../../data/scenarios/supervision.json' with {type:'json'}
import regimes from '../../data/scenarios/regimes.json' with {type:'json'}
import issues from '../../data/scenarios/portfolios.json' with {type:'json'}

export {edition}
export function rules(bundle:Bundle){
  return {deferSnapshots:true,version:edition+'-'+bundle.manifest.revision,world:{bundle,assignments,eventBook,voices,offices,national,centralCommittee,summit,summitPolicy,crises,directions,costs,housing,eldercare,education,issues,policy,history,scenes,works,workRisk,waterLinks,market,regimes,supervision,acquisition,sentencing,investigation,vitality,ventures},
    start:(s:Setup)=>start(s,protection(bundle,s.year)),step,preflight,parseSetup,parseAction,summary}
}
export function service(bundle:Bundle,packSnapshot?:typeof compress,afterReply?:(prepare:()=>void)=>void){
  const config={...rules(bundle),packSnapshot,afterReply}
  const library=makeStorage(config)
  let game:Session<Game,Setup,Action>|undefined
  const counties=entryPlaces.map(p=>({...p,city:districtName(p.id,0),city1991:districtName(p.id,300)}))
  async function audition(year:1979|1991,scene?:'policy'|'review'|'family'|Scenario|Trial|Mirror|LifeRoute){
    if(scene&&lifeRoutes.includes(scene as LifeRoute)){
      return library.scenario({...defaults,seed:scenes.seed,year:1991,route:scene as LifeRoute},()=>null,1)
    }
    if(scene&&mirrors.includes(scene as Mirror)){
      return library.scenario({...defaults,seed:scenes.seed,year:1991,mirror:scene as Mirror,married:true,party:true},
        g=>mirrorNext(g,pending(g)),80)
    }
    if(scene&&trials.includes(scene as Trial)){
      const trial=scene as Trial
      return library.scenario({...defaults,seed:scenes.seed,year:1991,scenario:'takeover',trial,married:true,party:true},
        g=>trialNext(g,pending(g)),90)
    }
    if(scene==='review'){
      const setup:Setup={...defaults,seed:scenes.seed,year:1991,scenario:scene,married:true,party:true}
      return library.scenario(setup,g=>{
        if(g.w.offer)return {type:'choose',id:'accept'}
        if(pending(g)?.kind!=='考察核實')throw Error('考察補件情境未出現待核材料。')
        return null
      },2)
    }
    if(scene&&scenarios.includes(scene as Scenario))return library.create({...defaults,seed:scenes.seed,year:1991,scenario:scene as Scenario,married:true,party:true})
    const setup:Setup=scene==='family'?{...defaults,year:1991,seed:scenes.reunion.seed,married:true,party:true,
      spouseType:'幹部',audition:'雙職家庭'}:{...defaults,year,seed:year,married:true,party:true,spouseType:'一般'}
    return library.scenario(setup,g=>{
      if(g.ended)throw Error('本局未遇到指定情境。')
      const d=pending(g)
      if(scene==='family'){
        // 借調仍保留原職。等真正異地任職且夫妻同意兩條路線時才設「決定前」備份。
        if(g.w.t>scenes.reunion.t)throw Error('雙職家庭的交接日期不符，請核對原劇本。')
        if(g.w.t===scenes.reunion.t&&d&&['reunion-spouse','resign-talk'].every(id=>d.options.some(o=>o.id===id&&!o.disabled)))return null
      }else if(g.w.offer)return null
      if(d)return {type:'choose',id:d.options.find(o=>!o.disabled)!.id}
      return {type:'advance',ticks:240}
    })
  }
  return async function dispatch(r:Request,progress?:ReplayProgress):Promise<Result>{
    const result:Result={version:config.version,slots:[],places:counties,usage:{bytes:0}}
    try{
      if(r.type==='create')game=await library.create(r.setup)
      else if(r.type==='sample')game=await audition(r.year,r.scene)
      else if(r.type==='load')game=await library.load(r.key,progress)
      else if(r.type==='import')game=await library.importFile(r.json,progress)
      else if(r.type==='rename')await library.rename(r.key,r.label,r.stamp)
      else if(r.type==='forget'){
        if(game?.dirty&&game.slot.key===r.key)throw Error('尚有未保存的決定。請先手動另存或匯出。')
        await library.forget(r.key,r.stamp)
        if(game?.slot.key===r.key)game=undefined
      }else if(r.type==='export'&&r.key)result.json=await library.exportFile(r.key)
      else if(r.type!=='list'&&r.type!=='current'){
        if(!game)throw Error('請先建立或讀取一局。')
        switch(r.type){
          case 'biography':result.biography=biography(game.state);break
          case 'inquiry':result.inquiry=inquiryView(game.state,r.file,r.version);break
          case 'manual':await library.manual(game);break
          case 'export':result.json=await library.exportFile(game);break
          case 'person':result.person=dossier(game.state,r.id);break
          case 'search':result.matches=findPeople(game.state,r.q);break
          case 'act':
            await library.act(game,r.action,['spend','policy','directive','dispute','province','works','finance','relative','business','asset','deal','bloc','case','right','oversight','patrol','inspectionCareer','exit','vitality','ventures','estate','legacy','after'].includes(r.action.type)||(r.action.type==='choose'&&r.action.id!=='ack')||
              (r.action.type==='visit'&&['承接要務','培養後進','邀請協辦','公開支持','推薦'].includes(r.action.intent)))
            if(r.action.type==='visit')result.person=dossier(game.state,r.action.id)
            break
        }
      }
    }catch(e){
      result.error=e instanceof Error?e.message:'未能完成本次操作，請重試。'
    }
    if(game){
      result.key=game.slot.key
      result.dirty=game.dirty
      try{result.view=display(game.state,bundle)}
      catch{
        result.viewUnavailable=true
        const status=game.dirty?'本局有尚未保存的決定。':r.type==='act'&&!result.error?'決定已保存，請勿重送。':''
        result.error=(result.error??'')+status+'未能顯示本局，請重新讀取畫面或先匯出。'
      }
    }
    try{
      ;[result.slots,result.usage]=await Promise.all([library.list(),library.usage()])
    }catch{
      result.error??='無法讀取本機存檔，請確認瀏覽器允許此網站儲存資料。'
    }
    return result
  }
}
