import {useState} from 'react'
import {matches} from '../shared.tsx'
import {ArrowRight,BookOpenCheck,CalendarDays,ChevronDown,CircleHelp,Dices,FolderOpen,Forward,MapPinned,Play,RefreshCw,ScrollText,Shuffle} from 'lucide-react'
import {lifeRoutes,mortalities,mirrors,trials,backgrounds,defaults,difficulties,reviewCost,spouseTypes,entryAge,entryTracks,requiredSchool,majors,origins,schools,type Setup} from '../../../packages/career/api.ts'
import scenes from '../../../data/scenarios/careerScenes.json'
import type {Place,Scenario} from '../../../packages/career/api.ts'
import {Print} from './Print.tsx'
import {Back,Modal,Select,numbers,url,type Session} from './ui.tsx'

const titles=['改革初春','南巡前夕']
const letters=[
  '一張介紹信夾在行李裡。分田的消息正從村口傳進縣城，你要在這裡報到。',
  '火車穿過一片片廠房。抵達縣城的那天，第一份工作已經擺在案上。'
]
const seasons=['一月','七月']
function Eras({selected,change}:{selected:Setup['year'];change:(year:Setup['year'])=>void}){
  return <div className="st-eras" aria-label="入仕年代">
    {origins.map((year,i)=><button key={year} type="button" onClick={()=>change(year)} aria-pressed={selected===year}>
      <span><b>{year}</b>年{seasons[i]}</span><small>{titles[i]}</small>
    </button>)}
  </div>
}
export function Start({data,busy,run}:Session){
  const [year,change]=useState<Setup['year']>(1979)
  const [guide,read]=useState(false)
  const last=data.slots.find(s=>s.key===data.key&&s.version===data.version)??data.slots.find(s=>s.mode==='自動'&&s.version===data.version)
  return <main className="st-cover" aria-label="仕途">
    <div className="st-poster"><Print/></div>
    <div className="st-cover-content">
      <section>
        <p className="st-overline"><i/>歷史官場模擬<i/></p>
        <h1>仕途<em className="st-stamp">全國篇</em></h1>
        <p className="st-quote">一紙調令，半生去留。</p>
        <div className="st-entry">
          {(last||data.view)&&<button type="button" className="st-resume" disabled={busy} onClick={()=>{
            if(data.view)location.hash=url('desk')
            else if(last)void run({type:'load',key:last.key},'desk')
          }}><Play size={18} fill="currentColor"/><span><strong>繼續上次</strong>
            <small>{data.view?.me.name??last?.name}　{data.view?.date??last?.date}</small></span><ArrowRight/></button>}
          <h2>選擇入仕年代</h2>
          <Eras selected={year} change={change}/>
          <a className="st-primary" href={'#career/new/'+year} aria-label="建立人物">建立人物 <ArrowRight/></a>
          <div className="st-subnav">
            <a href="#career/samples"><Forward/>情境試玩</a>
            <a href="#career/files"><FolderOpen/>存檔簿</a>
            <button onClick={()=>read(true)}><CircleHelp/>玩法</button>
          </div>
        </div>
      </section>
    </div>
    {guide&&<Guide close={()=>read(false)}/>}
  </main>
}

const topics=[
  ['報到與換省','選擇入仕年代和第一個縣。安徽、福建有較多縣可選，其他省份也有代表縣。報到後可以平調或交流到名單以外的地區，換省無須先升級。'],
  ['辦公桌','每回合半個月。從「安排工作」分配三個時段，每格可做不同的事，也可重複。確認後每半月沿用，隨時可改。「推進至下一件事」遇重要決定會停下。查完其他頁，點「回辦公桌」即可答覆。'],
  ['手機導覽','手機從「政務」找人事與承辦卷宗，「關係」找往來與承諾，「個人」查履歷、本人案件或存檔。履歷下方的分頁可左右滑動，最右邊是人生傳記。'],
  ['精力和調研','長期主持工作、兩地奔波或密集應急會拖慢精力恢復。持續過勞還會壓低健康上限。可安排一格休養，或調整整個半月的工作。全國篇的實地調研線索半年內有效，調任或變更分工後要重新查訪。已查明的原件仍可回查。'],
  ['經營人脈','排入「經營人脈」會自動向上級請益、與同僚和下屬聯絡。在「安排工作」勾選持續委託，可用這些時段爭取升遷、培訓和交流。從辦公桌查看實辦結果，先前的往來可查紀事。具名推薦、政治站隊和承接要務仍由你決定。'],
  ['任用去向與升遷','「安排工作」可表達交流或黨務意願。要爭取具體地區、部門或職位，從人事名冊的「任用去向」查看消息來源並提出意願。核對實缺、任職資格和考察補件期限，推薦後仍有其他人選競爭。'],
  ['高層換屆與交班','普通生涯可從基層爭取當選總書記。當屆中央委員先參選政治局，入選後才可爭取常委，再由常委中選出總書記。注意換屆前的徵詢和身體狀況。各職分別交接，全面交班後仍會收到本人舊案回執。'],
  ['職務與待遇','地方與中央各有分工，副省部級、正省部級按實職辦理，待遇提高未必增加職權。當選中央候補委員或中央委員後仍保留原公職。從履歷核對任職、交接和待遇。'],
  ['地方專案與任期目標','交接簿保留原議、借款和歷次分工。正科以上親自議定的日常施政案，須在原任期分三期安排「主持工作」，達標才計主持實績，否則只記經手。重大工程的原議另看是否親辦或委派，簽發人仍負原議責任。從辦公桌提出任期目標，經辦人可調研，主管能挑選承辦幹部，進入領導班子後還要爭取議事支持。驗收兩年後再看成效，調任後接手人續辦，原任仍可能收到舊案回查。'],
  ['省級施政與政策協調','地方可從「政策協調」提報試點。中央部門按分工調研、會簽和追蹤回報。省級班子可按職權確定年度重點、協調重大專案、分配有限財力。從地方概況查地區特性和已知的危機處置紀錄。'],
  ['人脈與具名反映','從人事名冊查同僚、請益或爭取推薦。到「往來」的「反映與申辯」可請求核對共事者的分工。捏造事實可能遭追責。查利益約定或履約期限，請看往來簿和「承諾與請託」。'],
  ['班子用人與委託','人事會前可手動點首項「依組織意見辦理」，該席仍會核對原有承諾。也可提議、補核分工或交換支持。多席同批討論，逐席表決和交接。「日常委託」另行設定七類事務，接手人和授權範圍留有回執。'],
  ['家庭帳與生活水準','日常家計列出每月生活費、預估結餘或短缺。調到「奢華」後，普通薪俸很難長期負擔，額外收入中斷會消耗積蓄。添置家具、安排照護或出遊另列一次性費用，付款後可查歷年帳目。公務財力與家庭收支分開計算。'],
  ['調任與家庭','收到調任徵詢，先看看家庭帳。在職幹部夫妻可商量調動或辭職。候缺仍有雙薪，辭職後須交接，再決定求職或留家。'],
  ['收付與紀律','家人收受代付，你何時知情、是否答應條件、是否動用職權都會留下紀錄。從家庭帳核實收付，到「紀律」查閱通知、提交材料或申辯。紀檢監察人員按實際分工查閱承辦卷宗。'],
  ['離開官場','從「履歷」查年資、申請退離、照顧健康及安排家業。交接後仍可推演餘生，遇重要選擇會暫停。身故後可查遺產、續讀家族發展，或匯出人生傳記。'],
  ['試玩與本機存檔','從「情境試玩」可接手堤防專案，或參與人事調整。進度存在這個瀏覽器。每局只保留最近一次決定前的備份，想比較其他做法可提前手動存檔。換裝置或清除網站資料前請先匯出。舊版進度可另行匯出，同版規則與資料才能重播。']
] as const
function Guide({close}:{close:()=>void}){
  const [query,find]=useState('')
  const results=topics.filter(([title,text])=>matches(query,title,text))
  return <Modal close={close} title="第一次入仕">
    <div className="st-explanation">
      <div className="st-guide-search">
        <label className="st-input"><span>查找玩法</span>
          <input name="guideSearch" type="search" placeholder="任用、調研或家計" maxLength={36}
            value={query} onChange={e=>find(e.target.value)}/></label>
        {query&&<button type="button" className="st-quiet" onClick={()=>find('')}>清除</button>}
      </div>
      <p className="st-muted" role="status">{query.trim()&&(results.length?'找到 '+results.length+' 則說明。':'找不到相關說明，請換個關鍵字。')}</p>
      {results.map(([title,text])=><section key={title}><h3>{title}</h3><p>{text}</p></section>)}
    </div>
  </Modal>
}

export function Samples({data,busy,run}:Session){
  return <main className="st-wrap st-narrow">
    <Back active={!!data.view}/>
    <div className="st-heading"><h1>情境試玩</h1>
      <p>生涯情境另開一局，可從存檔簿回到「決定前」比較選擇。皖閩篇的接任和案件情境保留原有前史。</p>
      <p>案件與談話均為虛構。手機從「政務」查承辦卷宗，從「個人」查本人案件。</p></div>
    <h2 className="st-sample-title">任前與任後 · 兩封來函</h2>
    <div className="st-scenes st-cases st-pair">
      {scenes.letters.map(({id,name,hint})=>
        <button key={id} type="button" className="st-sheet" aria-label={name+'試玩'} disabled={busy}
          onClick={()=>void run({type:'sample',year:1991,scene:id as Scenario},'desk')}>
          <span className="st-between"><b>{name}</b><ArrowRight/></span>
          <small>{hint}</small>
        </button>)}
    </div>
    <nav className="st-sample-nav" aria-label="跳到試玩情境">
      {[['pay','代付'],['old','舊案'],['justice','判決'],['life','退離'],['office','調任']].map(([key,name])=>
        <button type="button" key={key} onClick={()=>{
          const title=document.getElementById('sample-'+key)
          title?.focus({preventScroll:true})
          title?.scrollIntoView({block:'start'})
        }}>{name}<ChevronDown/></button>)}
    </nav>
    <a className="st-summit-entry" href="#career/summit">
      <span><b>中央換屆與施政</b><small>隔離推演 · 從 2007 至 2022 年間選一屆起步。獨立存檔，無法轉入一般生涯。</small></span>
      <ArrowRight aria-hidden="true"/>
    </a>
    <h2 tabIndex={-1} id="sample-pay" className="st-sample-title">同一筆代付 · 四個位置</h2>
    <p className="st-muted">工程行已代付家人的住院費。誰在付款時知情，誰曾簽辦，誰有權調查？</p>
    <div className="st-scenes st-cases st-roles">{mirrors.slice(0,4).map((scene,i)=>
      <button key={scene} className="st-sheet" type="button" aria-label={scene+'試玩'} disabled={busy}
        onClick={()=>void run({type:'sample',year:1991,scene},i===0?'desk':'discipline')}>
        <span className="st-between"><b>{['當事官員','調查人員','審理人員','分管主管'][i]}</b><ArrowRight/></span>
        <small>{['工程行來訪，聽完來意再決定是否接受、拒絕或申報。',
          '從巡視移交入手，核對帳目，再展開調查網絡，逐一比對材料。','核對補證、陳述和程序，決定是否退補。',
          '是否簽署呈報，或退回重新審理？'][i]}</small>
      </button>)}</div>
    <p><button type="button" className="st-quiet" aria-label="代付分工試玩" disabled={busy}
      onClick={()=>void run({type:'sample',year:1991,scene:'代付分工'},'discipline')}>
      主管初核 · 同一工程又來一封信</button></p>
    <p className="st-muted">另加一份失職來函。試著分組、併案，推進半個月後比較分卷續辦。只獲准分工時不能看原件。</p>
    <h2 tabIndex={-1} id="sample-old" className="st-sample-title">十年前的舊案 · 一張回執</h2>
    <div className="st-scenes st-cases st-pair">{mirrors.slice(4,6).map((scene,i)=>
      <button key={scene} className="st-sheet" type="button" aria-label={scene+'試玩'} disabled={busy}
        onClick={()=>void run({type:'sample',year:1991,scene},'discipline')}>
        <span className="st-between"><b>{i?'現任承辦人':'原督辦人'}</b><ArrowRight/></span>
        <small>{i?'核對舊職和移交資料，回應過問案件的人。':'十年前監督的項目出現新材料。查找當年留存的回執。'}</small>
      </button>)}</div>
    <h2 tabIndex={-1} id="sample-justice" className="st-sample-title">判決後的人生 · 工程款重案</h2>
    <p className="st-muted">同一筆一萬二千元的工程請託。從案卷追查重大損失的證據，試著改變申辯或上訴選擇。情節、鑑定與責任全為虛構。</p>
    <div className="st-scenes st-cases st-trials">{trials.map((scene,i)=>
      <button key={scene} className="st-sheet" type="button" aria-label={scene+'試玩'} disabled={busy}
        onClick={()=>void run({type:'sample',year:1991,scene},'discipline')}>
        <span className="st-between"><b>{scene}</b><ArrowRight/></span>
        <small>{['查閱原件，逐項陳述或請求迴避。','一審判決已送達。要不要上訴、請求複核原件？',
          '事故損失未獲證實。核對有期徒刑與刑期。','核對兩年考驗期，追蹤之後的裁定。',
          '一審判死，仍須覆核與簽令。','已經核准。查看執行前的最後查核。','二審後等待覆核，追蹤審查結果。'][i]}</small>
      </button>)}</div>
    <h2 tabIndex={-1} id="sample-life" className="st-sample-title">離開官場 · 一份申請</h2>
    <p className="st-muted">同一位水利副縣長，已工作 36 年。交回職務以後，收入、故舊和家庭會有什麼變化？</p>
    <div className="st-scenes st-cases st-pair">{lifeRoutes.map((scene,i)=>
      <button key={scene} className="st-sheet" type="button" aria-label={scene+'試玩'} disabled={busy}
        onClick={()=>void run({type:'sample',year:1991,scene},'life')}>
        <span className="st-between"><b>{scene}</b><ArrowRight/></span>
        <small>{i?'呈請辭去公職，交接後比較創業、合夥和受聘的限制。':'遞交提前退休申請，核對年資、待遇和舊部後來的去向。'}</small>
      </button>)}</div>
    <h2 tabIndex={-1} id="sample-office" className="st-sample-title">為官一方 · 地方交接</h2>
    <button className="st-sheet st-inherit" type="button" aria-label="接過前任的帳本試玩" disabled={busy}
      onClick={()=>void run({type:'sample',year:1991,scene:'takeover'},'desk')}>
      <span>縣長 · 1995</span><strong>接過前任的帳本</strong>
      <small>接手在建工程與借款，查核原議，親辦或另選承辦。試玩另設一次異常來文。</small><ArrowRight/>
    </button>
    <h2>人事風雲 · 六個轉折</h2>
    <p className="st-muted">接手 1995 年的虛構幹部。職缺、卷宗及往來依情境預設，從第一個決定起依正式規則推演。</p>
    <div className="st-scenes st-cases">{scenes.samples.map(({id,name,hint,post},i)=>
      <button key={id} className="st-sheet" type="button" aria-label={name+'試玩'} disabled={busy}
        onClick={()=>void run({type:'sample',year:1991,scene:id as Scenario},'desk')}>
        <span className="st-between"><em>{'壹貳參肆伍陸'[i]}　{post}</em><ArrowRight/></span>
        <b>{name}</b><small>{hint}</small>
      </button>)}</div>
    <h2>從入仕推演 · 第一次調任</h2>
    <div className="st-samples">{origins.map(year=><button className="st-sheet" key={year} disabled={busy} aria-label={'從 '+year+' 年劇本試玩'}
      onClick={()=>void run({type:'sample',year},'desk')}>
      <span className={'st-crop st-crop-'+year}><b>{year}</b> 年入仕</span>
      <span>從 {year} 年劇本試玩 <ArrowRight/></span>
    </button>)}</div>
    <h2>深化版 · 關鍵抉擇</h2>
    <div className="st-scenes">
      {([
        ['review','考察補件','接任副處級幹部，競逐財政部門正職。核對歷練，還是調回核過的專項原卷？',1991],
        ['policy','班子議事','接手 1995 年來安縣工業分工，為集體工廠安排預算。',1991],
        ['family','雙職家庭','兩地赴任後，試算雙薪與單薪，商量調動或辭職團聚。',1991]
      ] as const).map(([scene,name,hint,year])=>
        <button className="st-sheet" key={scene} type="button" aria-label={name+'試玩'} disabled={busy}
          onClick={()=>void run({type:'sample',year,scene},'desk')}>
          <span className="st-between"><b>{name}</b><ArrowRight/></span><small>{hint}</small></button>)}
    </div>
    <p className="st-muted"><BookOpenCheck/> {busy?'正在推演至抉擇前，請稍候。':'每一段都會另開新局。'}可從存檔簿讀回「決定前」備份，比較不同選擇。</p>
  </main>
}
const names={男:['沈明遠','周志和','李建平','陳文正','張國新','杜光明','秦志剛','祁向東'],女:['林瑞英','吳曉雯','江玉華','葉紅梅','宋秀敏','林惠蘭','方曉晴','陶志梅']}
const randomInt=(max:number)=>Math.floor(Math.random()*max)
const pick=<T,>(s:readonly T[])=>s[randomInt(s.length)]
export function Register({year,data,busy,run}:Session & {year:Setup['year']}){
  const [form,set]=useState<Setup>({...defaults,year,seed:year})
  const [seed,text]=useState(String(form.seed))
  const edit=(fields:Partial<Setup>)=>set(s=>{
    const n={...s,...fields}
    if(n.entry){
      delete n.inspection
      const minimum=requiredSchool(n.entry)
      if(schools.indexOf(n.education)<schools.indexOf(minimum))n.education=minimum
      n.age=Math.max(n.age,entryAge(n.education))
      if(n.entry==='領導秘書')n.party=true
    }
    if(n.inspection==='紀檢'&&!n.party||n.inspection==='監察'&&n.year===1979)delete n.inspection
    return n
  })
  const index=origins.indexOf(form.year)
  const entry=form.entry
  const educationOptions=schools.filter(s=>(form.year===1991||s!=='研究生')&&(!entry||schools.indexOf(s)>=schools.indexOf(requiredSchool(entry))))
  const originLabel=entry?'原籍省份':'報到省份'
  const entryPlace=entry?'原籍地點':'報到地點'
  const bureau=form.major==='中文'?(form.year===1979?'教育部':'國家教育委員會'):
    form.major==='農業'?'農業部':form.major==='財經'?'財政部':'國家計劃委員會'
  const description=entry==='中央機關'?bureau+'辦事員，依所學分配到司局，承辦調研，報主管核定。':
    entry==='省直機關'?'原籍所在省的省直業務科辦事員，依本省現有業務線分配，整理地市材料。':
    entry==='領導秘書'?'省委辦公廳領導秘書，隨實任領導整理材料、請益。不能代行簽批、表決或任免，原任調走時仍留原單位。':''
  const min=entryAge(form.education)
  const canMarry=form.age>=(form.year===1979?20:22)-(form.sex==='女'?2:0)
  const blocked=busy||!form.name.trim()||!data.places.length
  const selectedPlace=data.places.find(p=>p.id===form.place)
  const provinces=[...new Set(data.places.map(p=>p.province))].map(province=>
    ({province,counties:data.places.filter(p=>p.province===province)}))
  const locationName=(p:Place)=>[p.province,form.year===1991?p.city1991??p.city:p.city,p.county].join(' · ')
  const difficulty=form.difficulty??'標準'
  const oversight=difficulty==='暢玩'?'寬鬆':difficulty
  const birth=form.year-form.age-(form.month>(index?7:1)?1:0)
  function randomize(){
    const education=pick(educationOptions)
    const age=entryAge(education)+randomInt(4)
    const key=randomInt(1000000)
    const sex=Math.random()>.5?'男':'女'
    edit({education,age,seed:key,month:randomInt(12)+1,name:pick(names[sex]),sex,
      party:Math.random()>.65,background:pick(backgrounds),major:pick(majors),married:age>=22&&Math.random()>.6,
      place:pick(data.places)?.id??-1})
    text(String(key))
  }
  function chooseEducation(education:Setup['education']){
    edit({education,age:Math.max(form.age,entryAge(education))})
  }
  return <main className="st-wrap st-narrow">
    <div className="st-between"><Back/><button className="st-text" onClick={randomize} type="button" disabled={busy}><Dices/>隨機人物</button></div>
    <form className="st-sheet st-form" onSubmit={e=>{
      e.preventDefault()
      if(!blocked)void run({type:'create',setup:{...form,married:canMarry&&form.married,name:form.name.trim(),seed:Number(seed)}},'desk')
    }}>
      <div className="st-teaser">
        <div className={'st-crop st-crop-'+form.year}><span>入仕劇本</span><b>{form.year}</b> 年{seasons[index]}</div>
        <div>
          <h2>{titles[index]}</h2>
          <p>{entry?'介紹信送達，請帶著履歷到新單位報到。':letters[index]}</p>
          <button className="st-text" type="button" onClick={()=>edit({year:origins[index?0:1],education:index&&form.education==='研究生'?'大學':form.education})}><RefreshCw/>改從 {origins[index?0:1]} 年開始</button>
        </div>
        <div className="st-fine"><MapPinned/>地名按年代推定。人物和任免均為劇本模擬，史料待核的席位不作空缺。</div>
      </div>
      <div className="st-fields">
        <header className="st-dochead"><h1>幹部履歷表</h1><ScrollText/></header>
        <div className="st-input-grid">
          <label className="st-input"><span>姓名</span>
            <input name="character" required maxLength={12} value={form.name} onChange={e=>edit({name:e.target.value})} autoComplete="off"/></label>
          <Select label="性別" value={form.sex} options={['男','女']} onChange={sex=>edit({sex})}/>
          <Select label="入仕年齡" value={form.age} options={numbers(min,29)} format={v=>v+' 歲'} onChange={age=>edit({age})}/>
          <Select label="出生月份" value={form.month} options={numbers(1,12)} format={v=>v+' 月'} onChange={month=>edit({month})}/>
          <Select label="學歷" value={form.education} options={educationOptions} onChange={chooseEducation}/>
          <Select label="所學專業" value={form.major} options={majors} onChange={major=>edit({major})}/>
          <Select label="家庭出身" value={form.background} options={backgrounds} onChange={background=>edit({background})}/>
          <Select label="入仕起點" options={['基層',...entryTracks] as const} value={entry??'基層'}
            onChange={v=>edit({entry:v==='基層'?undefined:v})}/>
          <Select label="政治面貌" disabled={entry==='領導秘書'} value={+form.party} options={[0,1]} format={v=>v?'中共黨員':'非黨員'} onChange={v=>edit({party:!!v})}/>
          {!entry&&<Select label="報到分工" value={form.inspection??'一般'}
            options={(form.year===1991?['一般','紀檢','監察']:['一般','紀檢']) as ('一般'|'紀檢'|'監察')[]}
            format={role=>role==='紀檢'?'紀檢線（黨員）':role==='監察'?'行政監察線':'一般地方幹部'}
            onChange={role=>edit({inspection:role==='一般'?undefined:role,...(role==='紀檢'?{party:true}:{})})}/>}
          <Select label="婚姻狀況" value={+(canMarry&&form.married)} disabled={!canMarry} options={[0,1]} format={v=>v?'已婚':'未婚'} onChange={v=>edit({married:!!v})}/>
          {canMarry&&form.married&&<Select label="配偶職業" value={form.spouseType??'一般'} options={spouseTypes}
            format={v=>v==='一般'?'一般職業':v==='幹部'?'在職幹部':v} onChange={spouseType=>edit({spouseType})}/>}
          {entry&&<div className="st-entry-sites" aria-live="polite">
            <b>{form.year} 年 · {entry}</b>
            <p>{description}</p>
            <small>須{requiredSchool(entry)}以上學歷{entry==='領導秘書'?'及黨員身分':''}。一般幹部起步，無公職前史。任滿可爭取地方副科實缺，下基層累積經驗。</small>
          </div>}
          <div className="st-entry-sites" role="group" aria-label={originLabel}>
            <div className="st-between"><small>{originLabel}</small><small>{data.places.length?
              '可選 '+provinces.length+' 省 '+data.places.length+' 縣':'正在核對報到名冊…'}</small></div>
            <div className="st-filters">{provinces.map(({province,counties})=>
              <button type="button" key={province} disabled={busy} aria-pressed={selectedPlace?.province===province}
                onClick={()=>{if(selectedPlace?.province!==province)edit({place:counties[0].id})}}>{province}</button>
            )}</div>
            <small id="entry-area">{entry==='中央機關'?'原籍供履歷與迴避核對。到中央報到，家計按任職地試算。':
              entry?'依縣籍在該省機關報到，仍保留原籍供迴避查核。':'安徽、福建可另選縣。報到後還可按職缺與資格平調到其他省份。'}</small>
          </div>
          <div className="st-input st-wide"><span><label htmlFor="entry-place">{entryPlace}</label></span><span>
            <select id="entry-place" name="place" aria-describedby="entry-area" value={form.place} onChange={e=>edit({place:Number(e.target.value)})}>
              <option value="-1">隨機分配</option>
              {provinces.map(({province,counties})=><optgroup key={province} label={province}>
                {counties.map(p=><option key={p.id} value={p.id}>{locationName(p)}</option>)}
              </optgroup>)}
            </select><ChevronDown/><button type="button" title="隨機選一縣" aria-label="隨機選一縣"
              onClick={()=>edit({place:pick(data.places)?.id??-1})}><Shuffle/></button>
          </span>
            <small aria-live="polite">{selectedPlace?locationName(selectedPlace):form.place===-1?'報到時依世界種子從全部可選縣分配。':''}</small>
          </div>
          <label className="st-input"><span>世界種子</span><input name="seed" type="number" min="0" max="999999" step="1" required
            inputMode="numeric" value={seed} onChange={e=>text(e.target.value)}/></label>
        </div>
        <div className="st-difficulty">
          <h3>生涯難度</h3>
          <div className="st-filters">{difficulties.map(d=><button key={d} type="button" aria-pressed={d===difficulty}
            onClick={()=>edit({difficulty:d})}>{d}</button>)}</div>
          <p aria-live="polite" className="st-muted">{{暢玩:'組織優先培養表現優良的幹部，升遷機會最多。仍要具備資格、通過考察並完成交接。',
            寬鬆:'對手培養與跨區競逐較少。原卷自動隨附考察，熟人較願意分享消息，協助排入家庭承諾。',
            標準:'同省與外地後備幹部也會爭取職缺。主動核實消息，考察補件會用去一個工作時段，家庭安排由雙方協商。',
            寫實:'對手更積極培訓及準備材料，跨區競爭範圍更大。打聽消息需要交情，跨單位核實更看重既有歷練。'}[difficulty]}</p>
          <p className="st-muted">{{暢玩:'例行監督發現和追查的機會最低。',寬鬆:'較少因例行監督或主動核查而被發現和追查。',標準:'例行發現和跟進視年代、職務及暴露程度而定。',寫實:'例行發現與追查機會較高，請自行核對已知材料。'}[difficulty]}同一人一年共用一次普通監督額度，實收金額和次數都會影響風險。本人和其他幹部適用相同規則。必辦線索、證據要求、救濟與量刑不因難度改變。</p>
          <p className="st-muted">{{寬鬆:'按收件日及爭點整理可見材料。承辦有辦案摘要，',標準:'提示爭點及材料總數，',寫實:'自行比對在卷材料，'}[oversight]}主動調閱或提請監督每次耗 {reviewCost(difficulty)} 點精力。</p>
        </div>
        <div className="st-difficulty">
          <Select label="非司法早逝風險" value={form.mortality??'標準'} options={mortalities} onChange={mortality=>edit({mortality})}/>
          <p className="st-muted">影響本人因病或意外早逝的機會，與生涯難度分開。刑事裁判、死刑覆核及執行依案情處理。</p>
        </div>
        <p className="st-muted"><CalendarDays/>{birth} 年 {form.month} 月生。{form.education}起始年齡至少 {min} 歲。{!canMarry&&'未達本劇本結婚年齡。' }相同種子可重現初始官場。</p>
        {form.year===1991&&<p role="status" className="st-muted">{busy?'正在準備 1991 年名冊，包含 300 個半月的前史、家庭與本機存檔。請保持頁面開啟。':'首次建局須先推演 300 個半月的官場前史，再建立家庭及寫入本機存檔。'}</p>}
        <button type="submit" className="st-primary" disabled={blocked}>
          {busy?'正在核對名冊…':'確認報到'}<ArrowRight/>
        </button>
      </div>
    </form>
  </main>
}
