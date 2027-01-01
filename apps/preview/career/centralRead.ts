import type {Result,View} from '../../../packages/career/api.ts'

export function centralReadId(view:Pick<View,'decision'|'ended'|'stopForNotice'>){
  const d=view.decision
  if(view.ended||view.stopForNotice||!d)return
  const available=d.options.filter(q=>!q.disabled)
  if(available.length!==1||available[0].confirm)return
  const {id}=available[0]
  if(d.kind==='中央選任'&&/^high-read-\d+$/.test(id))return id
  if(d.kind==='中央施政'&&/^high-policy-\d{4}-read-\d+$/.test(id))return id
}

// 只讀眼前這一期已送達的公報。每份分開發送，取得存檔結果後再核對下一份。
export async function readCentralNotices(start:Result,paused:()=>boolean,
  submit:(action:{type:'choose';id:string},number:number)=>Promise<Result>){
  const before=start.view
  if(!before)return 0
  const seen=new Set<string>()
  let result=start
  while(!paused()){
    const v=result.view
    if(!v||result.dirty||result.viewUnavailable||result.key!==start.key||v.t!==before.t||
      v.active!==before.active||v.confined!==before.confined||v.exit.records.length!==before.exit.records.length)break
    const id=centralReadId(v)
    if(!id||seen.has(id))break
    result=await submit({type:'choose',id},seen.size+1)
    if(result.error)throw Error(result.error)
    seen.add(id)
  }
  return seen.size
}
