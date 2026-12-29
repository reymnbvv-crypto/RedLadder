import {action,finale,isSenior,type Game,type RecordLine} from '../../packages/runtime/canal.ts'

// 0.9 的 ledger 記的是冬修簿原件。註記只供查閱，保留可逐字重播的原存檔。
export function ledgerDisplay(s:Game){
  const senior=isSenior(s)
  const signed=senior?s.playerSigned?s.name:action(s,'entrust')?'許桂蘭代核':'尚未簽字':'到任前，原經手另查'
  const pages=!senior?'舊卷所附出工條':action(s,'verify')?'補頁已縫入原簿':
    action(s,'entrust')?s.ledger==='已補'?'代核，三戶手印齊全':'代核，尚缺一戶手印':
    s.ledger==='壓件'?'補頁被壓下，簽了「無異議」':'出工條夾在封皮裡'
  const original=!senior?'待核原件':s.ledger==='已補'?'九十六工日':s.ledger==='壓件'?'八十四工日 · 壓件':'八十四工日'
  const supplement=action(s,'disclose')?senior?'申請補正，附三戶新手印':'協助補件，原責另查':
    action(s,'testify')?'許桂蘭作證，附值班簿':action(s,'silent')?'僅交現有材料':''
  const concealed=s.ledger==='壓件'
  // 僅在收到結案回執後認列補正。壓件者必須主動說明，提交附件或證詞不足以消除疑點。
  const appended=senior&&!!s.outcome&&s.ledger!=='已補'&&
    (action(s,'disclose')||!concealed&&(action(s,'attach')||action(s,'testify')))
  const status=!senior?'另案待核':appended?'已補正':s.ledger==='已補'?'已補登':
    s.outcome?'續查中':supplement?'待核定':concealed?'無異議':'待核'
  const current=!senior?'原帳另查':appended||s.ledger==='已補'?'九十六工日':'八十四工日'
  return {signed,pages,original,supplement,appended,status,current}
}

export function displayRecord(s:Game,line:RecordLine){
  if(line.action==='file'){
    return '你和許桂蘭在清冊上各簽了一次。'+ledgerDisplay(s).pages+'，原簿與移交人逐項列明。你轉任鄉資料員，原簿改由許桂蘭保管。'
  }
  if(line.action==='disclose'){
    const role=!isSenior(s)?'你協助三戶補件，另附到任後的選址報告。十二年前的經手責任另查。':
      s.playerSigned?'你說明自己在冬修簿上簽字的經過。':'你說明當年請許桂蘭代核的經過。'
    return role+line.body
  }
  if(line.action==='testify'){
    return line.body+(!isSenior(s)?'你只說明到任後的選址經過。':s.playerSigned?'冬修簿上的原簽字仍由你負責。':'她也是當年受託核對工日的人。')
  }
  return line.body
}

export function validCanalTarget(day:string,month:string,half:string){
  const target=month+'-'+half
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&(half==='01'||half==='16')&&target>day&&target<=finale
}
