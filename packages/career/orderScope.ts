import type {Decision,Domain,Orders} from './api.ts'

// 與待辦共用的說明只讀已交付的來文，不查閱隱名當事人、未送達案情或私帳。
export const orderScope:Record<Domain,string>={
  人事:'班子依原程序討論一般任免。要職、意見分歧、既有承諾和本人的去向仍須表態。',
  施政:'基層非主管有合適同事時，可代擬符合分工、地方財力充足的小額核查或分期報告。共同承辦人可按原議匯報例行進度。重大風險和票決須親議。',
  家事:'年末預估入不敷出時可把家用預算改為節儉。婚姻、分帳、照護與工作安排須由當事人決定。',
  財產:'只按逐件授權、期限及上限保養，到期才實扣。買賣、贈與和分割另議。',
  企業:'經營人照原約結算日常盈虧。重大虧損、改變出資或經營方向和利益衝突須另議。',
  辦案:'已在同案獲授權的同事可按原分工核閱一般案件。重大案件、核簽、迴避和說情須本人處理。',
  人際:'合資格同事只可代為婉拒小額、無關聯的設備請託。私人邀約、親屬受益、人事或工程請託仍須本人回覆。'
}

export function personalReason(d:Decision,orders:Orders):string{
  const sent=(area:Domain,why:string)=>orders[area]==='逐案親議'?'你選擇了'+area+'逐案親議。':
    orders[area]==='重點親議'?'這份'+area+'來文已送本人核對。':why
  if(d.options[0]?.id.startsWith('notice-expired-'))return '原來的辦理條件已改變，請查閱通知。'
  const why=d.facts.find(f=>f.section==='reason')
  if(why)return why.value
  switch(d.kind.startsWith('人事議事 · ')?'人事議事':d.kind){
    case '人事議事':case '議事':return sent('人事','本人已收到班子議案，仍需表態。')
    case '組織徵詢':case '任免':case '交流':case '回任':case '考察核實':case '退離':return '本人的任職去向和交接須本人確認。'
    case '人事':return sent('人事','已送達本人核閱的考察意見。')
    case '施政':return sent('施政','這份報告仍待本人擇案。代擬限符合條件的小額核查或分期方案，並須有同部門實任同事可承辦。')
    case '施政復核':case '任中評議':return sent('施政','未由共同承辦人按原分工完成核閱，保留本人意見。')
    case '舊案回訪':return '本人收過的材料和現任的處置權須分開核對。只能依本次來函及當前分工答覆。'
    case '班子議事':case '任內分工':case '中期查驗':case '重大卷宗':return '職責分工、集體表決及工程風險須由本人處理。'
    case '家計':return sent('家事','年末家用預算核對已送達，仍需本人回覆。')
    case '家事':return '照護、家庭承諾與財產安排另議，日常委託只涵蓋年末家用預算。'
    case '財產':return sent('財產','保養以外的處置或未能依逐件授權完成的事項，須由本人決定。')
    case '企業':return sent('企業','經營人可依約結帳，這份檢討涉及出資、經營決定或須核對的盈虧。')
    case '辦案':return sent('辦案','已送本人的分工、核簽、迴避與說情須本人答覆，不能委託他人代簽。')
    case '利益往來':case '來訪':case '人際':return sent('人際','日常委託只涵蓋符合條件的小額設備請託，不能代你作出私人承諾。')
    case '健康':return '重大醫療選擇須本人決定。'
    default:return '已送達的來文保留本人答覆，變更日常委託不會撤回原件。'
  }
}
