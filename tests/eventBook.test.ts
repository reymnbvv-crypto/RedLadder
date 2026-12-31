import {expect,test} from 'vitest'
import {readEventBook} from '../packages/career/eventBook.ts'
import {presentEvent,indexEvents} from '../packages/career/eventText.ts'
import type {Decision} from '../packages/career/api.ts'
import type {Game} from '../packages/career/life.ts'
const letter:Decision={kind:'利益往來',topic:'工程驗收',title:'原來文',body:'尚未收款。',values:{企業名稱:'福興工程行'},
  facts:[{key:'deadline',label:'最晚經手日',value:'下半月'}],options:[
    {id:'contact-deal-32-1-yes',title:'答應條件',detail:'須另請現任過問。',confirm:'本人答覆'},
    {id:'contact-deal-32-1-no',title:'婉拒',detail:'留有紀錄。'}]}
const row={type:'deal.contact',role:'受託人',stage:'初次接洽',id:'request.1',source:'本局虛構',summary:'{企業名稱}前來。{事由}'}
const reader={place:0,t:144,grade:2,office:['行政','水利']}
const book=(...rows:unknown[])=>indexEvents(readEventBook({version:1,rows}))
test('驗證整批的角色、行動、日期、參照、未知欄位與權限，保留錯誤欄位和行號',()=>{
  for(const changes of [{type:'ghost'},{id:'case.remedy'},{options:{agree:{result:'{事由}{結果}'}}},{stage:'查檔'},{role:'辦案人'},{summary:'{真實票數}'},{summary:'{交接日}'},
    {summary:'{企業名稱}}'},{action:'vote'},{id:'x'},{source:'實名'},{region:'unknown'},{chapter:'unknown'},{chapter:'pilot16'},{office:'不存在'},
    {reference:'zd-decision',from:1982},{topic:'申辯'},{from:1989,to:1984},{minGrade:4,maxGrade:1},{cooldown:-1},
    {options:{agree:{unlock:true}}},{options:{vote:{effect:'強迫通過'}}},{options:{agree:{title:'去掉原行動'}}},
    {options:{agree:{result:'尚未結算就宣稱成功'}}},{dialogue:'有人嗎？'}, {weight:0},{people:['未送達者']}])
    expect(()=>book({...row,...changes})).toThrow()
  expect(()=>book({...row,from:1997,chapter:'pen80',reference:'fd-decision'})).toThrow(/chapter.*共同可用/)
  expect(()=>book({...row,from:1997,chapter:'proc97',reference:'fd-decision'})).not.toThrow()
  expect(()=>book(row,row)).toThrow('重複')
  expect(()=>book({...row,role:'現任'},{...row,id:'b.2',action:'unknown'})).toThrow(/第 1 筆.*role.*\n.*第 2 筆.*action/)
  expect(()=>readEventBook({version:2,rows:[row]})).toThrow()
})
test('晚於史料日期才可引用。依當局機關、職級、地區、年代、制度、議題和可用行動篩選',()=>{
  const pool=book({...row,from:1986,to:1990,office:'水利',region:'ah',minGrade:2,maxGrade:3,topic:'工程驗收',
    chapter:'p82',action:'agree',reference:'zd-decision'})
  const first=7*24+6
  const pick=(t:number,changes={},d=letter)=>presentEvent(d,{...reader,t,...changes},pool).decision.event?.variant
  expect(pick(first)).toBeUndefined() // 4 月 1 日，尚未到 4 月 5 日
  expect(pick(first+1)).toBe(row.id)
  for(const extra of [{grade:1},{place:10},{grade:4},{office:['黨務']},{t:300}])expect(pick(first+1,extra)).toBeUndefined()
  expect(pick(first+1,{}, {...letter,topic:'人事推薦'})).toBeUndefined()
  expect(pick(first+1,{}, {...letter,options:letter.options.map(o=>({...o,disabled:'失效'}))})).toBeUndefined()
})
test('僅用已交付的欄位。不得更動行動、原確認、未公開結果、時段與權限，也不重複插值',()=>{
  const d=structuredClone(letter),pool=book({...row,dialogue:'{辦理期限}之前',channel:'會面',cooldown:12,
    options:{agree:{title:'考慮{選項}',risk:'日後可能查核。',confirm:'記入原卷。',result:'來函已有答覆。{結果}'}}})
  const {decision,remember}=presentEvent(d,reader,pool)
  expect(decision.body).toBe('福興工程行前來。尚未收款。')
  expect(decision.voice?.line).toBe('下半月之前')
  expect(decision.options[0]).toMatchObject({id:d.options[0].id,title:'考慮答應條件',detail:'須另請現任過問。',confirm:'本人答覆 記入原卷。'})
  expect(JSON.stringify(decision)).not.toContain('來函已有答覆')
  expect(d).toEqual(letter)
  const g={log:[{text:'原紀錄'}]} as Game
  remember!(g,d.options[0].id,0)
  expect(g.wording?.receipts?.[0]).toBe('來函已有答覆。原紀錄')
  expect(g.log[0].text).toBe('原紀錄')
  const replay=JSON.parse(JSON.stringify(g.wording))
  for(const t of [144,167,168])expect(presentEvent(d,{...reader,t,until:replay.until},pool).decision.event?.variant).toBe(t===168?row.id:undefined)
  expect(presentEvent({...d,facts:[]},reader,pool).decision.body).toBe(d.body)
  expect(presentEvent({...d,values:{企業名稱:'{私帳}'}},reader,pool).decision.body).toContain('{私帳}')
})
test('標題不得消去原案。紀檢監察分工和原席位分開選稿',()=>{
  const pool=book({...row,id:'event.1',office:'紀檢',title:'函詢'},
    {...row,id:'event.2',office:'監察',title:'來信 · {標題}'})
  for(const [track,expected] of [['紀檢','函詢 · 原來文'],['監察','來信 · 原來文'],['水利',letter.title]]){
    expect(presentEvent(letter,{...reader,office:[track]},pool).decision.title).toBe(expected)
  }
})
test('百筆文稿在同一來文上選出一筆，排列與重讀不影響抽取，不增減行動',()=>{
  const rows=Array.from({length:100},(_,i)=>({...row,id:'test.'+i,summary:'第 '+i+' 案。{事由}',weight:i+1}))
  const first=book(...rows),second=book(...rows.reverse())
  const variants=new Set<string>()
  for(let t=0;t<60;t++){
    const d=presentEvent(letter,{...reader,t},first).decision
    expect(d).toEqual(presentEvent(letter,{...reader,t},second).decision)
    expect(d.options.map(o=>o.id)).toEqual(letter.options.map(o=>o.id))
    variants.add(d.body)
  }
  expect(variants.size).toBeGreaterThan(10)
  expect(presentEvent({...letter,kind:'辦案'},reader,first).decision.event).toBeUndefined()
})

test('正式請託共用底稿與工程變體，已知代付或失效不能重用初談的承諾說法',()=>{
  const before=structuredClone(letter)
  const {decision}=presentEvent(letter,reader)
  expect(decision.event).toMatchObject({type:'deal.contact',variant:'deal.contact.work',question:'是否答應這筆利益交換？'})
  expect(decision.options[0]).toMatchObject({action:'agree',risk:expect.stringContaining('查核')})
  const after=presentEvent({...letter,notified:true},reader).decision
  expect(after.event?.type).toBe('deal.notice')
  expect(after.voice).toBeUndefined()
  expect(after.options[0].risk).toContain('家人')
  const ended=presentEvent({...letter,options:[{id:'notice-expired-contact-a-no',title:'已失效',detail:'本案不再辦理。'}]},reader)
  expect(ended.decision.event?.type).toBe('notice.expired')
  expect(ended.decision.options[0].action).toBe('close')
  expect(letter).toEqual(before)
})

test('故事與質性預期分開傳遞，不能覆蓋即時費用、條件、警示與實收',()=>{
  const original={...letter.options[0],condition:'擔任原職',cost:'精力 7 → 5 點',forecast:'聯絡增加。',risk:'可能受查。'}
  const read=(copy:Record<string,string>)=>presentEvent({...letter,options:[original]},reader,
    book({...row,id:row.type,options:{agree:{story:'舊稿',next:'到往來簿辦理。'}}},
      {...row,options:{agree:copy}})).decision.options[0]
  const story='你把手上的材料逐頁看過。'.repeat(50)
  expect(read({story:story+'{說明}',forecast:'對方可能再來催問。'})).toMatchObject({...original,
    detail:story+original.detail,forecast:'聯絡增加。 對方可能再來催問。',next:'到往來簿辦理。'})
  expect(read({effect:'改日再談。'}).detail).toBe(original.detail+' 改日再談。')
  expect(read({forecast:'同僚可能一起出面。'}).forecast).toContain('同僚可能一起出面。')
  for(const copy of [{forecast:'把握有九成'},{forecast:'百分之八十'},{forecast:'當場支付兩百元'},
    {story:'{結果}'},{effect:'a',story:'b'},{cost:'免付費用'},{income:'立即到帳'},
    {condition:'取得職權'},{forecast:'勝出機率９０％'},{forecast:'{利益條件}'},{forecast:'精力↑'}])
    expect(()=>book({...row,options:{agree:copy}})).toThrow()
})

test('預期拒收寫死的指標、比例和口語金額，故事及自然用語仍可保留',()=>{
  const read=(forecast:string)=>book({...row,options:{agree:{story:'來人提起當年的十塊錢。',forecast}}})
  for(const forecast of ['耗費三點財力','四 點 地方財力','精力減少二點','民意支持上升三點','增加兩個百分點',
    '民意支持可能上升三點','地方財力會減少兩點','精力預計會降低一點','補貼一塊。','一塊現金',
    '支出減半','花費少一半','風險少了一半','機會翻倍','收入增至三倍','十塊','付十塊給他','拿到十塊錢。',
    '組織評價降低了三點','預算預估下降三個點','收入增加一半','成本翻了一番'])
    expect(()=>read(forecast),forecast).toThrow(/options\.agree\.forecast/)
  for(const forecast of ['再三商議，方針不會一成不變。','同僚可能一塊下鄉。','坐到一塊，誤會有望解開。',
    '民意會好一點。','地方財力吃緊，得再花一點時間。','另一半會有意見。','徵收一塊地可能引來爭議。'])
    expect(()=>read(forecast),forecast).not.toThrow()
})
