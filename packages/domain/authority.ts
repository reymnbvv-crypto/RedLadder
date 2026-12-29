// 日期採 ISO 字串，虛構生涯採半月序號。同一時點先按日內次序交接，含起不含迄。
type Key=string|number
export function activeAt<T extends Key>(at:T,from:T,to?:T,order=Infinity,fromOrder=0,toOrder=0){
  return (at>from||at===from&&order>=fromOrder)&&
    (to===undefined||at<to||at===to&&order<toOrder)
}

// 呼叫端先按職掌、時間及受限情形篩選授權。僅同一職掌的有效代理優先。
export function mandate<T extends Key>(formal:T|null,agent:T|null,allowed=true,exclusive=true):T|null{
  if(!allowed)return null
  return agent??(exclusive?formal:null)
}

// 未查明任職者 (undefined) 與已確認空席 (null) 必須分開。
export function canTransfer<T extends Key>(current:T|null|undefined,expected:T|null,replacement:T|null,exclusive=true){
  return exclusive&&current!==undefined&&current===expected&&replacement!==current
}
