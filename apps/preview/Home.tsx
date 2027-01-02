import { BookOpenText, GitFork, ArrowRight, UsersRound, ChevronRight, Landmark, Route, LibraryBig, ScrollText, MapPinned, UserRoundSearch } from 'lucide-react'
import { db,trial,SearchBar,More } from './shared.tsx'
import { PlacePanel } from './Places.tsx'

const cases=[
  {title:'從正定到福州',note:'沿習近平的履歷追蹤跨省調任',Icon:Route,to:'person/xi',tone:'red'},
  {title:'同名的兩位王凱',note:'辨別河南與解放軍兩份檔案',Icon:UserRoundSearch,to:'search/王凱',tone:'jade'},
  {title:'豐都縣改隸重慶',note:'比較 1996 與 1997 年底的隸屬',Icon:MapPinned,to:'map/fd/1996-12',tone:'ochre'},
  {title:'二十屆三人遞補',note:'查核候補原序與資格變更',Icon:ScrollText,to:'roster/after',tone:'blue'},
]
export function Examples(){
  return <div className="examples">{cases.map(({title,note,Icon,to,tone})=>
    <a className="example" href={'#'+to} key={to}><span className={'tile '+tone}><Icon/></span>
      <div><strong>{title}</strong><small>{note}</small></div><ChevronRight size={17}/></a>)}</div>
}
export function Home(){
  const stats=[
    {label:'試收人物',count:trial.cases.length,unit:'人',Icon:UsersRound,to:'people',tone:'red'},
    {label:'履歷紀錄',count:db.careers.length,unit:'筆',Icon:BookOpenText,to:'report',tone:'jade'},
    {label:'中央名冊',count:db.entries.length,unit:'人次',Icon:Landmark,to:'roster',tone:'ochre'},
    {label:'史料來源',count:db.sources.length,unit:'項',Icon:LibraryBig,to:'sources',tone:'blue'},
  ]
  return <>
    <section className="hero">
      <div><h1>歷史資料庫<span className="chapter">試閱</span></h1>
        <p>查閱人物履歷、地方沿革與歷屆中央名冊</p>
        <SearchBar/>
        <div className="popular">常用查詢
          {['習近平','王凱','正定縣','二十屆'].map(s=><a href={'#search/'+s} key={s}>{s}</a>)}
        </div></div>
    </section>
    <section className="sim-invite career-invite">
      <Landmark size={28}/><div><h2>仕途 · 全國篇</h2>
        <p>從 1979 或 1991 年在縣裡報到。與同僚競逐職缺，在跨省調令和家計之間做決定。</p></div>
      <a href="#career/files">生涯存檔</a><a href="#career">進入仕途 <ArrowRight size={16}/></a>
    </section>
    <section className="canal-invite">
      <a href="#play"><span>歷史試玩　·　1979 / 1991</span><strong>鳳陽水渠案</strong>選擇開局 <ArrowRight size={17}/></a>
      <div><a href="#play/saves">讀取存檔</a><a href="#play/checks">運行驗證</a></div>
    </section>
    <section className="sim-invite">
      <GitFork size={28}/><div><h2>十年提拔，誰接任市長？</h2>
        <p>1993 — 2003　回放一場虛構任免，追查人選與公文去向。</p></div>
      <a href="#team">班子職權</a><a href="#replay">進入雙局推演 <ArrowRight size={16}/></a>
    </section>
    <section className="stats" aria-label="收錄統計">{stats.map(({label,count,unit,Icon,to,tone})=>
      <a key={label} href={'#'+to}><span className={'symbol '+tone}><Icon size={25}/></span>
        <div><small>{label}</small><strong>{count}</strong> <span>{unit}</span></div>
        <ChevronRight size={16}/></a>)}</section>
    <div className="main-grid">
      <PlacePanel/>
      <section className="panel featured">
        <div className="panel-head"><h2><BookOpenText/>查閱專題</h2><More to="guide">驗收指南</More></div>
        <Examples/>
      </section>
    </div>
  </>
}
export function Guide(){
  return <>
    <div className="page-head"><div><h1>驗收指南</h1><p>第一階段 · 政治生涯　／　第零階段回顧</p></div></div>
    <section className="panel second-guide">
      <h2>仕途 · 全國篇</h2>
      <ol className="instructions">
        <li><a href="#career">建立人物</a>，選擇 1979 年或 1991 年，在安徽、福建或其他省份的代表縣報到。可指定地點或隨機分配。</li>
        <li>報到後可調往其他地區。從「安排工作」的去向意願選擇「爭取交流」，有合適的職缺時也能同級平調。史料待核的席位不作空缺。</li>
        <li><a href="#career/samples">直接試調任</a>，在第一次徵詢前手動存檔。比較接受和暫緩後的履歷、分居開支與工作交接。</li>
        <li>推進至下一件事。用人事名冊查上司的去向，從履歷找下一級的條件。紀事可按年查考察結果和原經手的施政案。</li>
        <li>官員與任免均為劇本模擬。<a href="#career/files">生涯存檔簿</a>獨立於鳳陽案，換裝置前請先匯出。舊版進度可保留和匯出。</li>
      </ol>
    </section>
    <section className="panel second-guide">
      <h2>第三批 · 一條水渠，兩個年代</h2>
      <ol className="instructions">
        <li><a href="#play">從 1979 年開始</a>，翻出工簿，選「留下挨戶補訪」。帳上變為九十六工日，按「推進至下一件事」到庫房。</li>
        <li>選「去庫房對帳」，快轉到 1985 年。手動存檔，再選留鄉或借調。到 1991 年，兩條路的職權與調卷條件不同。查看人事和紀事核對交接。</li>
        <li><a href="#play">另開 1991 年</a>，先讀用工計畫，再轉移存糧，只送原圖。沒有實測或舊卷時，會商不能直接退牆。核查不會把十二年前的簽字算在新人身上。</li>
        <li>等頁尾顯示「離線就緒」後斷網重新整理，從<a href="#play/saves">存檔簿</a>接續。試讀手動檔另開新局。存檔只在本機，清除網站資料前請匯出。</li>
        <li><a href="#play/checks">查看回歸結果</a>，可以直接讀取兩份交接前進度。史料截至 1992 年底，其後只結算本局至 1993 年 1 月下半月。</li>
      </ol>
      <p>鳳陽隸屬參照 1980、1991 年底名錄推定。事件和幹部為虛構。水渠案是獨立短篇，另可從<a href="#career">生涯劇本</a>體驗跨省調任。</p>
    </section>
    <section className="panel second-guide">
      <h2>第二批 · 一場任免，兩種結果</h2>
      <ol className="instructions">
        <li><a href="#replay">開啟雙局推演</a>。預設 62 票，對照局周明岳接任，本局林致遠接任。兩局河北任免和防汛會期相同。</li>
        <li><a href="#replay/decide/promote.50.0.0.7">改成 50 票</a>，林即使入圍，仍由周勝出。勾選已有同等資歷、改為未到任或未通過，應沒有新增入圍者。</li>
        <li><a href="#replay/meeting/direct.62.0.1.7">讓玩家參選換屆</a>。查驗資歷和新任市長，從「追查本局原因」選交接印信，回看參選決定。</li>
        <li><a href="#team/grant">查看 6 月 6 日班子</a>。許文清可收文、不能覆核。進到 8 日交接，收件人換成新任市長，5 日公文仍由陳啟川簽發。</li>
        <li>查許文清的兩項兼職，再切換「史料 · 兩位王凱」。兩位同屆，沒有已確認的共事紀錄。</li>
        <li><a href="#map/zd/1984-12">沿地方事件回放</a>，下一次到廈門應有兩個職務。對照豐都的 1997 年 12 月批覆與年底名錄，再查<a href="#roster/attendance">一中全會出席</a>，出席人數不會改寫當選名冊。</li>
      </ol>
      <p className="note">兩局共用日期、程序、票數與人際種子。人物與規則為虛構測例，刷新可重現網址中的條件，沒有寫入史料或建立正式存檔。</p>
    </section>
    <div className="main-grid">
      <section className="panel">
        <h2>第一次驗收</h2>
        <ol className="instructions">
          <li><a href="#map/zd/1984-12">1984 年 12 月，到正定縣查人</a>。縣委書記應為習近平。1983 年 5 月交接待考，1985 年 6 月書記姓名待查。</li>
          <li><a href="#person/xi">展開同一人履歷</a>，切到 1991 年 7 月，應見福州市委書記。再點駐地，核對地圖。</li>
          <li><a href="#search/王凱">搜尋王凱</a>，兩位均為二十屆委員，只有河南這一位有早年履歷。點姓名可切換。</li>
          <li><a href="#map/fd">比較豐都縣兩年度名錄</a>，查核涪陵市與重慶市直管的差別。</li>
          <li><a href="#roster/after">核對三筆遞補</a>，原序為 1、3、4。切回大會當選時，可查看原始候補身分。</li>
          <li><a href="#report">開啟試收報告</a>，查看缺月與缺文者，並從出處追溯原文。</li>
        </ol>
      </section>
      <section className="panel">
        <h2>閱讀提示</h2>
        <p className="note">已核實指當期資料有出處可核。推定會附理由，待查表示證據仍有缺口。待查的席位不代表已出缺。</p>
        <p className="note">地圖只顯示駐地示意與已收錄的隸屬快照。地理試點共五地，名冊限十九與二十屆。公開頁只供查閱，匯入和審核留在本機。</p>
        <p className="note">查閱史料時請核對人物、時間、地點及證據精度。生涯中模擬的任職經歷不會寫入史料。</p>
        <More to="home">回到資料總覽</More>
      </section>
    </div>
  </>
}
