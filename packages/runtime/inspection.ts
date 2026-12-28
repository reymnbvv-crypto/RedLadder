import {advanceGame,begin,finale,shift,type Game} from './canal.ts'
import {type Bundle,origins} from './world.ts'
import {legacy,restore,snapshot} from './saves.ts'
import {advance,replay,type Session} from './replay.ts'

export function beforeTransfer():Session{
  return replay('2003-06-07','promote')
}
export function handover(input:unknown){
  const expected=beforeTransfer()
  if(JSON.stringify(input)!==JSON.stringify(expected))throw Error('交接前測例與規則不符')
  return advance(expected,'2003-06-12')
}

export const runPath=(b:Bundle,initial:Game,keys:string[],to=finale)=>
  keys.reduce((s,k)=>advanceGame(b,s,to,k),initial)
export const path79=['verify','help','file','sluice','attach','bypass','disclose']
export function sample79(b:Bundle,day:string){
  return runPath(b,begin(b,'spring','程安',79,'example'),path79.slice(0,2),day)
}

// 此處與網頁都從發布包執行，使用獨立局，不碰個人存檔。
export async function inspect(b:Bundle){
  const same=(a:unknown,c:unknown)=>JSON.stringify(a)===JSON.stringify(c)
  const spring=begin(b,'spring','程安',79,'example')
  const south=begin(b,'south','陸舟',91,'new')
  const continued=runPath(b,spring,path79.slice(0,3),origins.south)
  const one=advanceGame(b,spring,spring.day,path79[0])
  let gradual=one
  while(!gradual.pending)gradual=advanceGame(b,gradual,shift(gradual.day))
  const old=sample79(b,'1985-02-01')
  const full=runPath(b,spring,path79)
  const other=runPath(b,south,['archive','stores','attach','relocate','silent'])
  const relay=handover(JSON.parse(JSON.stringify(beforeTransfer())))
  const resumed=await restore(b,JSON.parse(JSON.stringify(await snapshot(old))))
  return [
    {label:'兩個開局，相隔 300 個半月',pass:continued.steps===300&&same(south.history,continued.history)&&!south.playerSigned&&continued.playerSigned},
    {label:'逐回合與快轉都停在庫房選擇',pass:gradual.pending==='grain'&&same(gradual,advanceGame(b,one,finale))},
    {label:'交接前讀檔，保留原始簽字',pass:same(old,resumed)&&same(runPath(b,resumed,path79.slice(2)),full)},
    {label:'舊格式依原決定重建',pass:same(old,await restore(b,legacy(old)))},
    {label:'年度結轉與史料截止日',pass:other.day>b.world.cutoff&&other.stats.jobs===-1&&other.history.asOf===b.world.cutoff},
    {label:'兩種身分分開核責',pass:!!full.outcome&&!!other.outcome&&full.outcome.account!==other.outcome.account},
    {label:'2003 年十年提拔與職權交接',pass:relay.file.signer==='old'&&relay.file.reviewer==='a'&&relay.file.recipient==='a'&&replay('2003-06-12').file.recipient==='b'}
  ]
}
