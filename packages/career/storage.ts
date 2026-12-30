import {decode,encode,maxActions,parsePortable,portable,type Block,type compress} from './storage/codec.ts'
import {
  commit,forget,list,makeRecord,read,rename,usage,
  type CareerSlot,type Journal,type RecordPair,type Summary
} from './storage/library.ts'

export type {CareerSlot} from './storage/library.ts'
export {maxFileBytes} from './storage/codec.ts'
async function unpack(key:string,withSnapshot:boolean){
  const raw=await read(key,withSnapshot)
  const {journal,chapters}=raw
  const actions:unknown[]=[]
  for(const [i,ref] of journal.chapters.entries()){
    const page=await decode<unknown[]>(ref,chapters[i])
    if(!Array.isArray(page)||actions.length+page.length>maxActions)throw Error('生涯決定紀錄錯誤。')
    for(const a of page)actions.push(a)
  }
  actions.push(...journal.tail)
  if(actions.length>maxActions)throw Error('生涯紀錄過長。')
  return {...raw,actions}
}

// 開局所需的世界資料無法取得時，仍可獨立讀取經過校驗的決定紀錄。不還原快照或推演人物。
export async function exportStored(key:string,expected?:string){
  const {header,journal,actions}=await unpack(key,false)
  if(expected!==undefined&&(header.renameToken??header.token)!==expected)
    throw Error('該存檔已更新，請重新列出本機存檔。')
  return portable({version:journal.version,world:journal.world.id,setup:journal.setup,actions})
}

export type Session<S,Setup,Action>={
  state:S;slot:CareerSlot;dirty:boolean;setup:Setup;actions:Action[]
}
export type ReplayProgress=(done:number,total:number)=>void

export type Rules<S,Setup,Action>={
  version:string;world?:unknown;deferSnapshots?:boolean;packSnapshot?:typeof compress
  // Worker 可先回傳畫面，再於同一任務結束前製作快照，避免跨年快轉等待序列化。
  afterReply?:(prepare:()=>void)=>void
  parseSetup:(raw:unknown)=>Setup
  parseAction:(raw:unknown)=>Action
  start:(setup:Setup)=>S
  // 純檢查用於互動操作，在寫入狀態前拒絕過期指令。重播仍由 step 完整核對。
  preflight?:(state:S,action:Action)=>void
  step:(state:S,action:Action)=>void
  summary:(state:S)=>Summary
}

// 每份存檔只持有最近的年度快照。過去每年的指令分段壓縮，日常僅追加本年度的決定。
// 只有不可變的指令可以從檔案匯入。所有角色、任免與資產都須以本機規則重播取得。
export function makeStorage<S,Setup,Action>(rules:Rules<S,Setup,Action>){
  type Game=Session<S,Setup,Action>
  const saved=new WeakMap<Game,RecordPair>()
  type Pending={length:number;blocks?:[Block,Block]}
  const preparing=new WeakMap<Game,Pending>()
  // 跨年先持久化本次操作；年度快照只縮短重播時間。壓縮完成後由同一局下一次
  // 正常交易帶入，不另寫一次、不變更其他分頁的 token。關閉時仍可由上次快照重播。
  function prepare(game:Game,tail:Journal['tail']){
    const candidate:Pending={length:tail.length}
    preparing.set(game,candidate)
    // encode 在第一個 await 之前已把狀態序列化，後續操作不會混入這一份快照。
    Promise.all([encode(tail),encode(game.state,rules.packSnapshot)]).then(blocks=>{candidate.blocks=blocks})
      .catch(()=>{if(preparing.get(game)===candidate)preparing.delete(game)})
  }
  const busy=new WeakSet<Game>()
  let bundle:Promise<Block>|undefined
  const world=()=>bundle??=encode(rules.world??null)
  const autoKey=()=>'auto-'+crypto.randomUUID()

  function remember(game:Game,record:RecordPair){
    saved.set(game,record)
    game.dirty=false
    game.slot=record.header.slot
    return game
  }

  function current(game:Game){
    const record=saved.get(game)
    if(!record)throw Error('請先載入本局。')
    return record
  }

  async function exclusive<T>(game:Game,fn:(record:RecordPair)=>Promise<T>){
    if(busy.has(game))throw Error('正在保存本局，請稍後再試。')
    const record=current(game)
    busy.add(game)
    try{return await fn(record)}finally{busy.delete(game)}
  }

  // 只計算此次實際重播的指令。完成數不代表已成功寫入，仍須等候正常交易結束。
  function apply(state:S,actions:Action[],first:number,progress?:ReplayProgress){
    const total=actions.length-first
    let next=0
    if(progress&&total){
      progress(0,total)
      next=performance.now()+50
    }
    for(let i=first;i<actions.length;i++){
      rules.step(state,structuredClone(actions[i]))
      if(progress&&(i+1===actions.length||performance.now()>=next)){
        progress(i-first+1,total)
        next=performance.now()+50
      }
    }
    return state
  }
  const replay=(setup:Setup,actions:Action[],progress?:ReplayProgress)=>
    apply(rules.start(structuredClone(setup)),actions,0,progress)

  async function compatible(version:string,digest:string){
    if(version!==rules.version||digest!==(await world()).ref.id)
      throw Error('本局需要相容的生涯規則與世界資料版 '+version+'。原檔仍保留，可先匯出。')
  }

  function mark(slot:CareerSlot,message:'手動'|'決定前',journal:Journal){
    const key=message==='手動'?'manual-'+crypto.randomUUID():'before-'+slot.key
    return makeRecord({...slot,parent:slot.key,key,mode:message,time:Date.now()},journal)
  }

  // 新局、外部匯入及衝突後「另存」不依賴其他存檔是否仍然存在。
  async function fresh(
    state:S,setup:Setup,actions:Action[],parent?:string
  ){
    const archive=await world()
    const checkpoint=await encode(state)
    const pages=actions.length?[await encode(actions)]:[]
    const journal:Journal={
      version:rules.version,world:archive.ref,setup,checkpoint:checkpoint.ref,
      chapters:pages.map(p=>p.ref),tail:[]
    }
    const record=await makeRecord({
      key:autoKey(),mode:'自動',parent,version:rules.version,time:Date.now(),...rules.summary(state)
    },journal)
    const manual=parent?await mark(record.header.slot,'手動',journal):null
    await commit(manual?[record,manual]:[record],[archive,checkpoint,...pages])
    return {record,manual}
  }

  async function open(setup:Setup,actions:Action[],progress?:ReplayProgress){
    const state=replay(setup,actions,progress)
    const {record}=await fresh(state,setup,actions)
    return remember({state,setup,actions,slot:record.header.slot,dirty:false},record)
  }

  async function create(setup:Setup){
    return open(rules.parseSetup(structuredClone(setup)),[])
  }

  // 試玩進度走正式指令與驗證，只在抵達指定決策後寫入一份快照。
  async function scenario(raw:Setup,next:(s:Readonly<S>)=>Action|null,limit=300){
    const setup=rules.parseSetup(structuredClone(raw))
    const state=rules.start(structuredClone(setup))
    const actions:Action[]=[]
    while(actions.length<Math.min(limit,maxActions)){
      const command=next(state)
      if(command===null){
        const {record}=await fresh(state,setup,actions)
        return remember({state,setup,actions,slot:record.header.slot,dirty:false},record)
      }
      const action=rules.parseAction(command)
      rules.step(state,structuredClone(action))
      actions.push(action)
    }
    throw Error('試玩進度未抵達預定事件。')
  }

  async function act(game:Game,command:Action,backup=false):Promise<void>{
    await exclusive(game,async ({header,journal})=>{
      if(game.dirty)throw Error('尚有未保存的決定。請先手動另存或匯出。')
      if(game.actions.length>=maxActions)throw Error('生涯操作已達上限，請先匯出。')
      const action=rules.parseAction(structuredClone(command))
      rules.preflight?.(game.state,action)
      try{rules.step(game.state,structuredClone(action))}
      catch(e){
        // 規則可能部分寫入。只用本分頁最後成功提交的同一筆快照，絕不接上其他分頁的進度。
        try{
          const raw=await read(header.slot.key,true)
          if(raw.header.token!==header.token||raw.header.digest!==header.digest)throw Error('本局已變更。')
          await compatible(journal.version,journal.world.id)
          await decode(journal.world,raw.world)
          const state=await decode<S>(journal.checkpoint,raw.checkpoint)
          apply(state,game.actions,game.actions.length-journal.tail.length)
          verifySummary(state,header.slot)
          game.state=state
        }catch{
          game.state=replay(game.setup,game.actions)
        }
        throw e
      }
      game.actions.push(action)
      game.dirty=true
      const summary=rules.summary(game.state)
      const tail=[...journal.tail,action]
      const next={...journal,tail}
      const blocks:Block[]=[]
      const crossed=summary.year!==header.slot.year
      let before=journal
      const prepared=preparing.get(game)
      if(prepared?.blocks){
        const [page,checkpoint]=prepared.blocks
        next.chapters=[...journal.chapters,page.ref]
        next.checkpoint=checkpoint.ref
        next.tail=tail.slice(prepared.length)
        // 背景快照必定早於本次決定。兩份進度共用快照，僅相差最後一條指令。
        before={...next,tail:journal.tail.slice(prepared.length)}
        blocks.push(page,checkpoint)
      }else if(crossed&&!rules.deferSnapshots||tail.length>=128){
        // 連續操作時也限制讀檔要重播的指令數。
        const [page,checkpoint]=await Promise.all([encode(tail),encode(game.state)])
        next.chapters=[...journal.chapters,page.ref]
        next.checkpoint=checkpoint.ref
        next.tail=[]
        blocks.push(page,checkpoint)
      }
      const auto=await makeRecord({...header.slot,...summary,time:Date.now()},next)
      const writes=[auto]
      // 每局只輪替「決定前」一格。保留的手動檔與各分支不受影響。
      if(backup)writes.push(await mark(header.slot,'決定前',before))
      await commit(writes,blocks,header,backup||blocks.length>0)
      remember(game,auto)
      if(blocks.length)preparing.delete(game)
      if(rules.deferSnapshots&&crossed&&next.tail.length&&!preparing.has(game)){
        if(!rules.afterReply)prepare(game,next.tail)
        else rules.afterReply(()=>{
          // 逾時或下一條命令已經開始時，只保留能以指令重播的進度。
          if(saved.get(game)===auto&&!game.dirty&&!busy.has(game))prepare(game,next.tail)
        })
      }
    })
  }

  async function manual(game:Game):Promise<CareerSlot>{
    return exclusive(game,async ({header,journal})=>{
      if(game.dirty){
        const {record,manual}=await fresh(game.state,game.setup,game.actions,header.slot.key)
        preparing.delete(game)
        remember(game,record)
        return manual!.header.slot
      }
      // 只把已完成的年度快照帶入這份手動檔，不等壓縮、不推進或改寫自動檔。
      // 快照完成前可能已有新決定，保留其後的尾段。下次自動保存仍可採用同一份快照。
      const prepared=preparing.get(game)
      const blocks=prepared?.blocks
      const branch=prepared&&blocks?{...journal,chapters:[...journal.chapters,blocks[0].ref],
        checkpoint:blocks[1].ref,tail:journal.tail.slice(prepared.length)}:journal
      const copy=await mark(header.slot,'手動',branch)
      await commit([copy],blocks??[],header)
      return copy.header.slot
    })
  }

  function verifySummary(state:S,slot:CareerSlot){
    const s=rules.summary(state)
    if(s.date!==slot.date||s.name!==slot.name||s.year!==slot.year||s.post!==slot.post)
      throw Error('生涯摘要與讀檔結果不符，請保留原檔。')
  }

  async function load(key:string,progress?:ReplayProgress){
    const raw=await unpack(key,true)
    const {header,journal}=raw
    await compatible(journal.version,journal.world.id)
    await decode(journal.world,raw.world)
    const setup=rules.parseSetup(journal.setup)
    const actions=raw.actions.map(a=>rules.parseAction(a))
    const state=await decode<S>(journal.checkpoint,raw.checkpoint)
    apply(state,actions,actions.length-journal.tail.length,progress)
    verifySummary(state,header.slot)
    let record={header,journal}
    if(header.slot.mode!=='自動'){
      record=await makeRecord({...header.slot,parent:key,key:autoKey(),mode:'自動',time:Date.now()},journal)
      await commit([record],[],header)
    }
    return remember({state,setup,actions,slot:record.header.slot,dirty:false},record)
  }

  async function exportFile(source:Game|string){
    // 即使快照損毀或規則已更新，仍能救回已核對的決定紀錄。
    if(typeof source==='string')return exportStored(source)
    const {journal}=current(source)
    return portable({version:journal.version,world:journal.world.id,setup:source.setup,actions:source.actions})
  }

  async function importFile(json:string,progress?:ReplayProgress){
    const p=await parsePortable(json)
    await compatible(p.version,p.world)
    const setup=rules.parseSetup(p.setup)
    const actions=p.actions.map(a=>rules.parseAction(a))
    return open(setup,actions,progress)
  }

  return {create,scenario,load,act,manual,exportFile,importFile,list,rename,forget,usage}
}
