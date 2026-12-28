import stories from '../../data/scenarios/canal.json' with {type:'json'}
import {enter,historyAt,type Bundle,type Origin,type Opening,origins} from './world.ts'
import {validDay} from './calendar.ts'

export const finale='1993-01-16'
export const canalVersion='canal-1'
export type Choice=typeof stories[number]['options'][number]
export type Scene=typeof stories[number]
export type RecordLine={day:string;title:string;body:string;tag:'選擇'|'任職'|'交接'|'核查'|'年結';action?:string}
type Streams={personnel:number;relations:number;county:number;family:number}
export type Game={
  id:string;name:string;origin:Origin;seed:number;revision:string;day:string;steps:number
  streams:Streams;history:Opening;log:RecordLine[];pending?:string
  stats:{trust:number;merit:number;family:number;water:number;jobs:number;budget:number}
  ledger:'未補'|'已補'|'待查'|'壓件';debt:boolean;copied:boolean;trained:boolean;survey:boolean
  officer:string;owner:string;borrowed:boolean;playerSigned:boolean
  staff:string[];duty:number;flood:number;outcome?:{title:string;account:string;project:string;career:string;family:string}
}
export const pad=(n:number)=>String(n).padStart(2,'0')
export function ordinal(day:string){
  if(!validDay(day)||!['01','16'].includes(day.slice(8)))throw Error('日期須為上半月或下半月的起點')
  return Number(day.slice(0,4))*24+(Number(day.slice(5,7))-1)*2+Number(day.endsWith('16'))
}
export function shift(day:string,n=1){
  const pos=ordinal(day)+n
  return Math.floor(pos/24)+'-'+pad(1+Math.floor(pos%24/2))+(pos%2?'-16':'-01')
}
export const eventsFor=(start:Origin)=>stories.filter(s=>s.route==='both'||s.route===start)
export const action=(s:Game,key:string)=>s.log.some(l=>l.action===key)
export function scene(s:Game){
  const e=stories.find(e=>e.id===s.pending)
  return e?.senior&&s.origin==='spring'?{...e,...e.senior}:e
}
export const isSenior=(s:Game)=>s.origin==='spring'
export const age=(s:Game)=>22+Number(s.day.slice(0,4))-Number(origins[s.origin].slice(0,4))
export const periodLabel=(day:string)=>day.slice(0,4)+' 年 '+Number(day.slice(5,7))+' 月'+(day.endsWith('01')?'上半月':'下半月')
export const hasSurvey=(s:Game)=>s.survey||action(s,'attach')
export const canFile=(s:Game)=>s.copied||s.stats.trust>=1||action(s,'archive')
export const witness=(s:Game)=>s.staff[s.duty]
export const powers=(s:Game)=>!isSenior(s)?'整理附件、起草報告，無核准權':
  s.day<'1985-02-01'||s.pending==='transfer'?'登記工日、呈交材料，無核准權':
  s.borrowed?'主持覆勘、提出方案，舊卷需借閱':'查閱清冊、參與覆勘，無核准權'
export function unavailable(s:Game,id:string){
  if(id==='attach'&&!canFile(s))return '沒有抄件或協助調卷的人，可改為實測。'
  if(id==='bypass'&&!hasSurvey(s))return '缺實測記錄或舊卷，會議不受理改圖。'
  if(id==='testify'&&s.stats.trust<1)return '許桂蘭不願替你出面。'
  return ''
}
function random(s:Streams,k:keyof Streams,n:number){
  s[k]=(Math.imul(s[k],1664525)+1013904223)>>>0
  return Math.floor(s[k]/4294967296*n)
}
// 只生成短篇允許的普通工作人員，不占任何史料席次。
function staffDirectory(streams:Streams){
  const family='程陳沈張趙朱曹周高姚何李孟韓劉丁方吳田郝錢董馮孫馬王舒賈汪楊'
  const given=['鳳琴','志強','玉蓮','春生','向東','友良','素雲','建國','秀英','淑芳','有才','曉梅','文祥','德華','秀珍']
  const pool=Array.from(family).flatMap(f=>given.map(g=>f+g))
  return Array.from({length:100},()=>pool.splice(random(streams,'personnel',pool.length),1)[0])
}
function log(s:Game,tag:RecordLine['tag'],title:string,body:string,key?:string){
  s.log.push({day:s.day,tag,title,body,...key?{action:key}:{}})
}
export function begin(bundle:Bundle,origin:Origin,name:string,seed:number,id:string):Game{
  if(!name.trim()||name.length>12||/[\u0000-\u001f]/.test(name))throw Error('請輸入 1 至 12 個字的名字')
  if(!Number.isSafeInteger(seed)||seed<0||seed>999999)throw Error('種子須為 0 至 999999 的整數')
  const history=enter(bundle,origin)
  const streams={personnel:seed,relations:seed^523,county:seed^86753,family:seed^1219}
  const staff=staffDirectory(streams)
  const spring=origin==='spring'
  const s:Game={
    id,name:name.trim(),origin,seed,revision:bundle.manifest.revision,day:origins[origin],steps:0,streams,history,log:[],
    pending:eventsFor(origin)[0].id,staff,duty:random(streams,'personnel',staff.length),flood:0,
    stats:{trust:0,merit:0,family:0,water:0,jobs:0,budget:0},
    ledger:spring?'未補':'待查',debt:false,copied:false,trained:false,survey:false,
    officer:spring?'公社文書':'縣工作組辦事員',owner:spring?name.trim():'許桂蘭',borrowed:false,playerSigned:false
  }
  log(s,'任職',s.officer,spring?'隨公社工作組協助冬修，暫管出工簿。':'畢業分配到縣工作組，第一次接觸舊渠選址案。')
  return s
}

function resolve(s:Game,c:Choice,e:Scene){
  const stat=s.stats
  let extra=''
  switch(c.id){
    case 'verify':s.ledger='已補';s.copied=true;stat.trust+=2;break
    case 'submit':s.trained=true;stat.merit++;break
    case 'entrust':s.trained=true;s.debt=true;stat.merit++
      s.ledger=random(s.streams,'relations',2)?'已補':'待查'
      extra=s.ledger==='已補'?'她找齊了三個手印。':'她只找到了兩戶，還差一個手印。';break
    case 'hide':s.ledger='壓件';stat.merit+=2;stat.trust-=2;break
    case 'help':stat.trust+=2;s.copied=true;s.debt=false;stat.family--;break
    case 'family':stat.family+=2;break
    case 'brief':stat.merit+=2;stat.family--;break
    case 'file':case 'move':{
      s.borrowed=c.id==='move'
      if(!s.borrowed){s.copied=true;stat.trust++}else stat.merit++
      s.officer=s.borrowed?'縣水利組借調員':'鄉資料員'
      s.owner='許桂蘭'
      extra='你轉任'+s.officer+'，原簿改由許桂蘭保管。'
      break
    }
    case 'archive':s.copied=true;stat.trust++;break
    case 'survey':s.survey=true;stat.water++;break
    case 'factory':stat.merit++;stat.jobs++;break
    case 'sluice':stat.water+=3;s.survey=true;stat.family--;break
    case 'stores':stat.budget+=2;stat.merit++;break
    case 'home':stat.family+=2;break
    case 'attach':stat.trust++;s.copied=true;stat.budget--;break
    case 'measure':
      s.survey=true;stat.water++
      if(s.borrowed)extra='你用召集人的權限調來縣裡的測繪員，鄉裡省下一筆勘測費。'
      else stat.budget--
      break
    case 'rush':stat.merit++;stat.trust--;break
    case 'bypass':stat.water+=2;stat.jobs+=2;stat.budget-=2;break
    case 'relocate':stat.water+=3;stat.jobs--;stat.budget-=3;break
    case 'build':stat.jobs+=4;stat.water-=3;stat.budget+=2;break
    case 'disclose':stat.trust++;stat.budget--;break
    case 'testify':s.copied=true;stat.trust++;break
    case 'silent':break
    default:throw Error('未知選擇')
  }
  if(e.id==='ledger')s.playerSigned=c.id!=='entrust'
  if(e.id==='grain'&&s.debt){stat.trust--;extra='你沒能還上當年替班的人情。'}
  if(e.id==='plan'&&c.id==='attach'&&s.borrowed)extra='許桂蘭依借閱申請交付了抄件，正本仍在鄉裡。'
  if(e.id==='plan'&&isSenior(s))extra+=c.id==='rush'?'你讓新人擦掉白線，只把廠牆留下。':'新人把那張畫著白線的圖一起帶進了會場。'
  log(s,'選擇',c.title,c.echo+extra,c.id)
  if(e.id==='transfer')log(s,'交接',s.officer,extra)
}

function closeCase(s:Game){
  const owns=isSenior(s)
  const hidden=action(s,'hide')
  const corrected=action(s,'disclose')
  const observed=corrected||action(s,'testify')||action(s,'attach')
  const build=action(s,'build')
  const negligence=build&&action(s,'rush')
  const harm=s.stats.water<0
  const trained=s.stats.merit>=2&&s.trained
  const account=!owns?'你在 1991 年才到任。十二年前的經手責任另查，只核你本次的報告。':
    hidden?(corrected?'你承認壓下散頁。三戶獲得補正，當年簽字仍由你負責。':
      observed?'交接證據與你的「無異議」相牴觸，核查組要求說明壓件經過。':'你簽過「無異議」。後來找回的三張出工條和那行字對不上，列入續查。'):
    s.ledger==='已補'?'三戶手印齊全，十二個工日已在原簿補正。':
    observed?'核查組比對手印，辦理工日補登。':'舊帳證據不足，保留三戶申請，另行複核。'
  const project=action(s,'relocate')?'廠址移出舊渠。鄉裡負擔重測費用，招工延到明年。':
    action(s,'bypass')?'新牆在渠邊轉了個彎。廠裡少建一間車間，春水仍有去路。':
    harm?'廠子按時開了，春水卻漫進渠北的院落。縣裡追加排水工程。':'廠子按時開了。先前清理的水口分走部分積水，廠方仍須補做排水。'
  const serious=hidden&&!corrected||negligence&&!observed
  const family=s.stats.family>0?'父親叫你別忘了回家吃飯，桌上還留著一雙筷子。':
    s.stats.family<0?'回家才知道，父親早就託鄰居陪他複診，已經好久沒問你哪天有空了。':
      '回到家，父親收起桌上的舊報紙，給你騰出吃飯的地方。'
  const career=serious?'暫停評優，接受後續核查。現有材料還不足以代替正式處分決定。':
    hidden||negligence?'作出書面檢討，留任整改。後來的補正也記入了卷宗。':
    (trained||s.stats.trust>=2)&&!harm?'你進入下一輪考察名單。正式任命仍待組織程序。':'你留在原崗，負責把這樁案子收好尾。'
  s.outcome={title:serious?'留卷再查':hidden||negligence?'補過有痕':action(s,'bypass')?'渠水繞廠而過':build?'廠門開了':'留一條水路',account,project,career,family}
  log(s,'核查',s.outcome.title,career)
}

function tick(s:Game,b:Bundle){
  s.day=shift(s.day)
  s.steps++
  const {stats,day}=s
  if(day.endsWith('-01-01')){
    const year=Number(day.slice(0,4))-1
    s.duty=random(s.streams,'personnel',s.staff.length)
    if(year===1991&&stats.water<0)stats.budget--
    if(year===1992&&stats.water<0)stats.budget-=2
    const letter=random(s.streams,'family',2)
    const family=stats.family>0?'父親約你來年再陪他進城，託人送來一包炒米。':
      stats.family<0?'父親說不必特地回來。複診的日子，他已託了鄰居。':
      letter?'父親託人送來一包炒米。':'父親捎信催你回家過年。'
    log(s,'年結',year+' 年結轉',family+'新年由'+witness(s)+'值班。地方收支累計 '+stats.budget+'，排水能力 '+stats.water+'。')
  }
  if(day==='1991-07-01'){
    s.officer=s.borrowed?'縣覆勘組召集人':'鄉水利聯絡員'
    log(s,'任職',s.officer,s.borrowed?'因在縣水利組的工作經歷，受命召集選址覆勘。':'你隨鄉裡的材料到縣裡開會，舊卷保管人仍是許桂蘭。')
  }
  if(day==='1991-07-16'){
    s.flood=1+random(s.streams,'county',2)
    stats.water-=s.flood
    log(s,'交接','渠北告急','值班員'+witness(s)+'來電，今夜水情使排水能力下降 '+s.flood+'。')
  }
  if(day===finale)closeCase(s)
  const e=eventsFor(s.origin).find(x=>x.day===day)
  if(e)s.pending=e.id
}

// 同一半月內先結算決定，快轉遇到下一筆待辦即停。讀取世界只做時點投影。
export function advanceGame(b:Bundle,input:Game,target:string,choice?:string){
  if(b.manifest.revision!==input.revision)throw Error('資料版本不符')
  if(ordinal(target)<ordinal(input.day)||target>finale)throw Error('超出試玩範圍')
  const s=structuredClone(input)
  if(choice!==undefined){
    const e=scene(s)
    const selected=e?.options.find(o=>o.id===choice)
    if(!e||!selected||s.day!==e.day)throw Error('此選擇不適用')
    const reason=unavailable(s,choice)
    if(reason)throw Error(reason)
    resolve(s,selected,e)
    delete s.pending
  }
  while(!s.pending&&!s.outcome&&s.day<target)tick(s,b)
  s.history=historyAt(b.archive,b.world,s.day)
  return s
}

export function rebuildGame(b:Bundle,base:Pick<Game,'origin'|'name'|'seed'|'id'|'day'>,choices:string[]){
  let game=begin(b,base.origin,base.name,base.seed,base.id)
  for(const key of choices)game=advanceGame(b,game,base.day,key)
  if(game.day!==base.day)throw Error('存檔略過必要決定')
  return game
}
