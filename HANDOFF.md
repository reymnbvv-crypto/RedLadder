# 《仕途》跨對話交接

## 新對話從這裡接續

1. 先讀 [AGENTS.md](AGENTS.md) 和 [PROGRESS.md](PROGRESS.md)，再核對 [已定案設計](DECISIONS.md)。以使用者最近確認的範圍為準。只開一個主寫入對話。
2. 在專案內執行 `git status --short --branch`、`git log -1 --oneline`、`git ls-remote --heads origin main`。若有未提交修改，先確認歸屬。乾淨且只落後時以 `git pull --ff-only origin main` 更新。
3. 使用 Node.js 24 和 `npm ci` 安裝鎖定版本。執行 `npm run handoff` 比對核定資料版、各批已處理筆數、缺口、下一筆及前版摘要。這一步只讀取儲存庫。
4. 執行 `npm run check`、`npm test`、`npm run build`、`npm run e2e`。所需瀏覽器與連接埠見 [README](README.md)。[Actions](https://github.com/reymnbvv-crypto/RedLadder/actions/workflows/pages.yml) 的 confirm 檢查公開站，拿 [版本檔](https://reymnbvv-crypto.github.io/RedLadder/version.json) 比對發布提交。只有候選異動時，正式站可保留上一版。
5. 發生中斷時，先核對最後提交與 Actions，再接續進度文件中的未完成工作。需要檢閱候選才執行 `npm run handoff -- restore pilot-07`。禁止依上個對話的記憶猜測已核定內容。

## 可以恢復的狀態

- Git 保存原始碼、已核事實與修改前後、公開候選、批次順序、來源定位、查核結果和設計決策。新環境用 `npm run data` 重建工作庫。
- 1A、1B 由[皖閩篇](https://reymnbvv-crypto.github.io/RedLadder/#career)進入。先看[修正版實測與限制](REVIEW_1AB_4.md#五修正版驗證)和[試玩步驟](README.md#皖閩篇驗收)。執行 `npm run career:verify -- 1` 快速驗證兩起點。動過人事生成或任免條件時可用 `npm run career:verify -- 100 --detail` 重測。效能用 `npm run career:bench -- --full`。生涯存檔在瀏覽器獨立的 `shitu-career`，不從 Git 還原。
- **[1C 正式開發計畫](DECISIONS.md#1c-正式開發計畫)已整理六輪 30 項選擇，尚未開始實作。** 第六輪依序 C、C、B、B、B、C、C。先讀[開工前核對](#1c-開工前核對)及[難度與貪腐風險](DECISIONS.md#難度與貪腐風險)。八批逐次自動驗證，1C.8 部署後集中人工試玩一次。1A、1B 及深化修正先告一段落。1D 另整合省部級、中央交流、高層仕途及六系統平衡。全量採集和持續模式留到首個完整可玩版本後再議。
- **可玩基準為 1AB.4.1**，程式提交 `f524cba` 的 [Actions 驗證、部署與線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52548744081)已通過。只更新交接與決策文件時，main 可比 Pages 的程式提交更新。讀[第四輪審查、複核與驗證](REVIEW_1AB_4.md)、[修正規則](DECISIONS.md#皖閩篇第四輪複核後)及[原版驗證](CAREER_LOCAL_VALIDATION.md)。生涯請另開新局，1AB.4 舊局可匯出。從[調任試玩](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)選「接過前任的帳本」，先簽收後手動存檔。幹部配偶調動與辭職從「雙職家庭」的任職通知比較。
- 1995 年試玩用種子 323。調整任免、自治或收支可能改變真實在任者，需重驗人事六段、交接、補件、議事與雙職家庭。用 `node tools/career/browser-turns.ts` 量實際操作，與建立生涯、匯入及重播分開記錄。
- [生涯規則](packages/career/api.ts)的 edition 與世界版共同標記相容性，另比對資料摘要。系統建置期間可要求跨版重開，不投入舊規則轉檔。保留版本辨識及同版重播測試，勿覆寫舊局。
- 0.9 從 [試玩入口](https://reymnbvv-crypto.github.io/RedLadder/#play) 開雙劇本，[運行驗證](https://reymnbvv-crypto.github.io/RedLadder/#play/checks) 可重建兩份交接前進度。玩家的 IndexedDB、個人 JSON 不進主庫。換對話以 [第三批驗收](README.md#第三批驗收) 和 [瀏覽器測試](tests/browser/canal.spec.ts) 重現，不向玩家索取私人資料。
- 核定檔版、世界版與存檔規則各自記錄。前兩者見 `npm run build` 產出的 `dist/version.json` 和 `dist/archive/manifest.json`。修改決定結算前要核對 [現行規則](packages/runtime/canal.ts) 與 [相容性檢查](packages/runtime/saves.ts)，舊檔不可直接套用不同規則。
- `.local/` 的原文、尚未整理為公開候選的草稿、退回備註及下載快取不會隨 Git 搬移。重建後若需要原文，依來源重新核對。缺頁沿用待查狀態。
- 不在公開倉庫提交私人內容或敏感指控。技術限制和恢復路徑見 [候選說明](COLLECTION.md)。目前沒有網路採集或定時任務。

## 1C 開工前核對

**設計已可接續，尚未啟動 1C.1。** 下一次收到開發指示後，從[八個批次](DECISIONS.md#八個開發批次)依序進行。1C.1 的第一個可驗證結果是同一筆虛構代付，帳只入一次、不同角色可見材料不同、無權操作被拒、同版重播一致。前五輪 23 項與第六輪 7 項已全部納入計畫。無須重新表決。

| 何時處理 | 已知問題與下一步 |
| --- | --- |
| 1C.1 首次發布流程調整 | [Pages 工作流程](.github/workflows/pages.yml)目前會在一般 main 推送後部署。先把逐次驗證與發布分開，確認一般變更只驗證，指定節點仍會上傳、部署及線上核對。保留[候選資料交接查核](.github/workflows/audit.yml)。本次僅更新文件，流程尚未更改。 |
| 1C.1 事件及資料 | [地區編號](packages/career/officials/regions.ts)、[家計加成](packages/career/family.ts)、[供需預測](packages/career/officials/appointments.ts)及[整包查詢](packages/runtime/archive.ts)有試點假設。用第 19 個縣、32 與 33 個地區和跨區依賴測例先驗證。分開人物、關係、權限、事件、知情與證據，不能依賴最近 12 次議事摘要保存舊案。 |
| 1C.1～1C.7 人生狀態 | [現版](packages/career/game.ts)失去現職即結束，任用及履職共用限制。1C.1 先讓狀態可分離，1C.5 實作各處置與救濟期限，1C.7 完成離職、退休、在押、服刑、生死與家族後續。 |
| 1C.4～1C.7 制度 | 本檔的年代資料及法規連結是複核線索。逐批核對正式文本、適用身分、地方機關成立及接手日、過渡條款、任免授權、刑罰及退休例外。史料尚缺的個案註明待核，保留可重現的替代測例。 |
| 1C.8 與 1D 數值 | 複核金額及費率、自治詳度、案件節奏、早逝風險與三檔資源壓力。驗收前固定測試環境及種子，分列平穩期、後期及高峰樣本。1D 合併檢視六系統平衡。 |

**難度問題。** 1AB.4.1 的[競爭與考察](packages/career/officials/review.ts)、[消息](packages/career/network.ts)及[照護](packages/career/household.ts)已有難度差異，還沒有貪腐立案率。1C 按[難度 B](DECISIONS.md#難度與貪腐風險)測試間接影響。詢問低難度是否較少被查，沒有新增「只因選寬鬆就降低調查率」的決議。若將來要直接改變一般線索的發現強度，須另議適用範圍與鏡像一致性，目前不影響開工。

**本輪查核。** 以程式基準 1AB.4.1 執行 `npm run handoff`、`npm run check` 及 30 檔 167 項 Vitest，均通過。未重跑 Playwright，未驗證尚未實作的 1C 玩法。前輪整局計時見[現版量測](#現版與量測範圍)。

## 1AB.4.1 架構核對

- [地方專案](packages/career/works.ts)已有收文原件、換手、警報及處置紀錄。[家庭帳](packages/career/family.ts)記大額支出的來源與受益人，[往來](packages/career/network.ts)另記人物及承諾。[任用考察](packages/career/officials/review.ts)的近三年材料與十年主持摘要有時限。[日常卷宗](packages/career/life.ts)消耗的調研線索是工作資源。現版尚無獨立的紀律案件與證據紀錄。
- [任用資格](packages/career/officials/appointments.ts)與[在任職權](packages/career/officials/regions.ts)都檢查同一個 `discipline` 截止時間。[多人受限](tools/career/verify.ts)由壓測注入。[半月結算](packages/career/game.ts)目前見玩家無席位即結束生涯、清空待辦並記為退休，[畫面](packages/career/view.ts)也沿用此判斷。1C 須分開處理不同處置對任用、履職和終局的影響。
- [職位編制](packages/career/officials/regions.ts)涵蓋縣、地市與省直機關，最高正廳。[人事指引](packages/career/directory.ts)、年度培養及進修選派也使用此上限。1D 討論省部級及中央交流時一併核對。

## 1C 資料介面複核

以 1AB.4.1 程式和試點資料核對。以下是現況與擴充風險，第六輪已選[分區與離線方案 C](DECISIONS.md#1c-整合與交付)。

- [史料查詢](packages/domain/offices.ts)已有按日期查任職、代理、職掌及空缺的能力。[皖閩篇](data/scenarios/careerHistory.json)目前只明列寧德地委書記一個保留席位。[地區](packages/career/officials/regions.ts)按縣、地市、省依序編號，[家計](packages/career/family.ts)卻固定用編號 18 起加成 12%。若增加第 19 個縣，它會誤用加成。擴充前須核對穩定識別碼、當時區劃與費率，不能靠排列順序認人或辨別地區。
- 現版家計以出生半月記子女，大額受益人可為文字，資產有合計值。跨戶、第三方代付、多人受益及親屬自行往來，需要將人物、財產權屬、實際付款與受益、知情時間、職務行為及後續證據連回同一事件。未來史料補入同一席位時，禁止將本局虛構人物的私人案件轉給真實人物。
- [發布工具](tools/history/release.ts)依試點清單建包，[離線快取](tools/history/offline.ts)處理整包資料，[線上核對](.github/workflows/pages.yml)含固定 752 筆名冊檢查。擴充時待驗證分區載入、跨區依賴、核定版筆數與摘要、缺漏或衝突資料、同版重播及正常回合耗時。
- 用 Node.js 24.22.3 跑 [合成測試](tools/history/benchmark.ts)，單一虛構縣、1 萬人、20 萬段任職。單次重建 7.44 秒，20 組查職位及個人履歷平均每組 17.14 毫秒，程序記憶體峰值約 655 MiB。這只測本機建庫與查詢，未測全國資料、瀏覽器整局或正常回合。家計、史料、存檔重播及交接相關 9 份測試共 38 項通過。未採集新史料。

## 1C 紀律制度與案例複核

以下供 1C.4、1C.5 查證。直接查閱部分官方站點受阻，以下連結為公開轉錄或報刊索引。條文以正文施行條款為準。實作前須複核正式文本、身分與管理權限、地方機關實際接手日、配套程序及新舊法銜接。全國公布日不能代替地方改組日期。

| 時段 | 影響玩法的查核結果 |
| --- | --- |
| 1979～1980 年代 | [大事記](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/其他资料/中国共产党一百年大事记.md)記載 1979 年 1 月中央紀委第一次全會後地方陸續恢復紀檢機構。[1982 年黨章](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党章/中国共产党章程（1982年）.md)第 4、40、41 條已有材料核對、申辯及申訴。1986 年 12 月[報刊索引](https://github.com/fangj/rmrb/blob/babd76828d15fef7cde1247870632d759fb2aa7f/dir/1986年12月.md)見設立監察部的消息，尚須個別核對各地機關。 |
| 1991 年開局 | [1990 年行政監察條例](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/行政法规/行政监察条例%281990-12-09%29.md)第 31、32、37、40、41 條有初審、立案、陳述和辯解、撤案。對監察決定不服，自收到次日起 15 日內向原機關申請複審。主管部門作出的行政處分另有申訴途徑。 |
| 1993～2006 年 | [十八屆中央紀委工作報告](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党代会报告/2017-中央纪委工作报告.md)回顧 1993 年合署辦公決定。[1994 年案件檢查工作條例](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/条例/中国共产党纪律检查机关案件检查工作条例.md)第 14、31～33、43 條規定黨紀初核、補證與核對事實。[1997 年行政監察法](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/行政法/行政监察法%281997-05-09%29.md)第 30～33 條規定行政監察程序。當時貪污賄賂犯罪由檢察院立案偵查，見[1996 年修正刑事訴訟法](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/诉讼与非诉讼程序法/刑事诉讼法%281996-03-17%29.md)第 18 條。 |
| 2007 年後的履職及巡視 | [行政機關公務員處分條例](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/行政法规/行政机关公务员处分条例.md)第 38、39 條區分立案、暫停履職及申辯。[2009 年巡視工作條例試行本](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/条例/中国共产党巡视工作条例（试行）.md)及[2024 年修訂本](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/条例/中国共产党巡视工作条例（2024年修订）.md)區分發現、移交問題與執紀審查。十八大後的作風監督、巡視與市縣巡察見上列工作報告。 |
| 監察體制轉換 | [京晉浙試點決定](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/有关法律问题和重大问题的决定/全国人民代表大会常务委员会关于在北京市、山西省、浙江省开展国家监察体制改革试点工作的决定.md)自 2016 年 12 月 26 日施行，[全國推開試點決定](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/有关法律问题和重大问题的决定/全国人民代表大会常务委员会关于在全国各地推开国家监察体制改革试点工作的决定.md)自 2017 年 11 月 5 日施行。[2018 年監察法](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国监察法.md)規定留置條件及審批、職務犯罪移送檢察院審查起訴。[2024 年修正本](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国监察法（2024）.md)自 2025 年 6 月 1 日施行，新增強制到案、責令候查、管護等措施。 |
| 2019 年以後 | [監督執紀工作規則](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/规则/中国共产党纪律检查机关监督执纪工作规则.md)第 21、29、46、51、54～55、59 條涉及線索分流、函詢、證據、事實見面、審理與申訴。[公職人員政務處分法](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国公职人员政务处分法.md)自 2020 年 7 月 1 日施行，第 7～8、19、27、43、52～60、67 條涉及處分及期限、退休後調查、申辯、任用與履職限制、澄清和複審複核、新舊規則。[組織處理規定試行本](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/规定/中国共产党组织处理规定（试行）.md)第 3、8 條及[黨紀處分條例](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/条例/中国共产党纪律处分条例（2023年修订）.md)第 10、39、45、158 條分辨組織處理、黨紀、責任及過渡規定。後者 2023 年修訂，正文載明 2024 年 1 月 1 日施行。 |

**跨年代對照情境**

- 虛構承包商代付家人住院費，後來請託工程驗收。分別核對付款、受益、本人何時知情、職權與實際行為、失職及工程後果。同源轉述不可重複計證。以 1AB.4.1 霍山堤防案「工程同樣未達標，警報處置不同」核對監督責任，勿由考察分數推定收受利益。
- 同一名黨員公務員分兩局對照，分別受到政務警告或黨內警告，前者處分期六個月，後者按 2024 年起適用條例有一年提拔等限制。兩者都不能直接推斷停止履職。依政務處分法第 52、27 條分測兩條路徑。已立案調查期間不得辦退休手續。已退休者仍可立案調查，不再給予政務處分，符合條件時仍調整待遇及處理相關財物。
- 分開記行為、發現、立案、處置、送達與救濟時間。舊案依各制度過渡條款區分尚未結案和已結案複查，刑事程序單獨處理。保留[同一舉報的分支驗收](PLAN_GAME_DESIGN.md#10-版本與驗收)。

本輪執行資料交接及既有職權、官員、家庭、地方專案與生涯測試共 5 檔 35 項通過。這些測試核對 1AB.4.1 的接續基準，未涵蓋 1C 提案。

## 1C 紀檢監察職務與辦案權限複核

**以下是 1C.6 的現況與查證依據。** 法規採公開轉錄，承接[前輪的年代查核](#1c-紀律制度與案例複核)。正式套用前需核對各版原文、地方編制、幹部管理權限、任免與授權的生效日期。

- [現有職位](packages/career/officials/regions.ts)用預設 `buildPosts()` 產生 1,707 席，未見專設紀檢監察、巡視或巡察職位。[人物](packages/career/officials/model.ts)有一個現職欄位，借調與掛職另計。[人事議事](packages/career/council.ts)按級別及地區找會議，玩家議事簿只保留最近 12 條。兼職、逐案授權、跨任期原件與保密權限需要另行設計。
- [紀律檢查委員會工作條例](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/条例/中国共产党纪律检查委员会工作条例.md)第 13、16、18～19、34～36、50～52 條及[監察官法](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国监察官法.md)第 12～19、23～29、36～39、46～47、68 條。分辨地方紀委書記與監委主任各自的產生程序。監察官法自 2022 年 1 月 1 日施行，規定選用、職前培訓、十三個等級、考核、任職與個案迴避。紀檢崗、巡視任務、監察官資格與辦案授權分開核對。
- [2024 年巡視工作條例](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/条例/中国共产党巡视工作条例（2024年修订）.md)第 12、21～25、30、33～36、40～42、47～50 條。分清中央及省級巡視、市縣巡察，組長與副組長按任務授權。巡視組了解、報告、移交問題，參與推動整改，不履行執紀審查職責。[派駐機構工作規則](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/规则/纪检监察机关派驻机构工作规则.md)第 7、12、27～29、37～38 條。派駐機構向派出機關負責，按職責及授權辦理。派駐負責人不分管駐在單位業務。
- [監督執紀工作規則](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/规则/中国共产党纪律检查机关监督执纪工作规则.md)第 7～11、22、54～55、64～65 條、[監察法修正本](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国监察法（2024）.md)第 16～17 條及[處分違紀黨員批准權限和程序規定](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/规定/中国共产党处分违纪党员批准权限和程序规定.md)第 3～7、10、17 條。按對象、案由及幹部管理權限判斷管轄，考慮上級提級或指定管轄。分開派案、調查、審理和批准，同案審查調查人員不得參與審理。黨紀處分的批准機關隨職務、身分和擬處分種類而變。
- **交叉驗證。** 同一虛構工程分別從巡視組、承辦人、審理人及主管視角試玩。檢查移交後權限、親屬迴避、不同來源實為同一消息、上級干預另案、調職中斷與後續整改。
- 資料交接通過。既有 `council`、`personnel`、`relations`、`alliances`、`offices` 共 5 檔 36 項測試通過，僅驗證 1AB.4.1 的議事、人事、關係與職權。

## 1C 同案視角與人生結局複核

**[第五輪玩法與架構已確認](DECISIONS.md#1c-晚年人生與鏡像架構)，以下保留程式與制度複核，驗收情境見[正式計畫](DECISIONS.md#集中驗收與交接)。** 制度依據為公開轉錄，引用時須核對施行日期、人員身分、特殊規定及地方實施情況。各時期的待遇金額與疾病發生率尚未校準。

- **已確認的同案多視角。** 同一件事只記一次。分開保存客觀事件、各人知情時間、材料來源、機關實際取得時間和程序上可揭露的內容。依當下角色與授權產生操作。玩家及自治人物的選擇走相同的結算規則。擬以[一座橋的三十年](PLAN_GAME_DESIGN.md#08-一座橋的三十年)測試雙方看到的材料不同、調查者因干預另案受查、同一組行動重播結果一致，閱卷不改變既有事實。
- **程式基準。** [半月推進](packages/career/game.ts)以健康值限定精力上限，現職為空即清待辦並結束。[家庭](packages/career/household.ts)已有配偶辭職及退休安排，[人際](tests/relations.test.ts)可向退休前輩請益或透過引薦接洽。1C 實作時須銜接卸任、辭去公職、退休、落馬後生活、失能與死亡，以及[三份評語](PLAN_GAME_DESIGN.md#s6-退休落馬與人生傳記)和身後追記。
- **退休。** [1993 年暫行條例](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/行政法规/国家公务员暂行条例%281993-08-14%29.md)第 3、71～73、77～80、88 條適用當時範圍，勿回套 1991 年開局。[2018 年修訂公務員法](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国公务员法.md)第 85～87、91～94、107、111 條區分辭去領導職務、辭去公職、自願申請提前退休、完全喪失工作能力及到齡退休。依[漸進式延退決定](https://github.com/lean-cn-law/lean-cn-law/blob/994bcae249039eb252579d36a18cce6efb72b804/corpus/gradual_retirement_decision.md)及[彈性退休暫行辦法](https://github.com/lean-cn-law/lean-cn-law/blob/994bcae249039eb252579d36a18cce6efb72b804/corpus/flexible_retirement_interim_measures.md)核對。現版[到齡試算](packages/career/officials/appointments.ts)一般男性 1969 年 1 月出生對應 2030 年 2 月。若 1991 年 7 月起連續工作，2021 年 7 月滿 30 年可申請提前退休，仍須批准。分辨當年可見的預計日期及後來制度變動。
- **離職經商。** [2020 年公務員辭去公職規定](https://github.com/lawtext/cpc/blob/6d979b318e952a3734eafa6b0992eee5c346d85c/content/党规/规定/公务员辞去公职规定.md)第 6～9、13～18 條分辨審批、交接、停薪、社保、從業限制與報告。對照[職業年金辦法](https://github.com/lean-cn-law/lean-cn-law/blob/88c8d9680247f1b5d494cc8c4713f594bd025010/corpus/occupational_annuity_measures.md)第 8～9 條的轉移、保留與待遇條件，[監察官法](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国监察官法.md)第 49 條的離任限制，另查前述黨紀處分條例第 105～106 條的離職受聘與利用原職影響問題。
- **死亡與後續。** [繼承法](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/民法商法/继承法%281985-04-10%29.md)第 2～3、26、33 條及[民法典](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国民法典.md)第 1121～1122、1127、1130、1153、1161 條涉及個人合法遺產、共有財產、繼承與債務。存續案件依前述政務處分法第 27 條、黨紀處分條例第 38 條、2024 年修正監察法第 55 條分別核對。本人死亡、家族財產變動、他人責任及案件後續各有自己的結論。

本輪資料交接及既有家庭、關係、地方專案、生涯與重播測試共 6 檔 49 項通過。尚未實作或驗證 1C 的案件及晚年玩法。

## 1C 整合複核

保留前輪的刑事規則與 1AB.4.1 實測。[第六輪原提案](https://github.com/reymnbvv-crypto/RedLadder/blob/d7e112c3a65e710e00796dafcf6c9fe3eabbbb7b/HANDOFF.md#整合提案)已整併至[八個開發批次](DECISIONS.md#八個開發批次)及[跨批驗收標準](DECISIONS.md#跨批驗收標準)。

### 貪腐重案的刑事結局

以下依公開轉錄整理可驗證的制度差異，未涵蓋各次修法。實作前須逐期核對正式文本、特別規定與過渡條款，尤其 1979 年開局初期、1982 年決定及 2015 年修法前後。保存各次行為、起訴、審判、覆核及執行的日期，分開判斷實體法的從舊兼從輕、追訴及程序適用。無可靠依據時標記待核，不能直接回套近年的死刑規則。

- [1979 年刑法](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/刑法/刑法%281979-07-06%29.md)自 1980 年 1 月 1 日施行。原第 155 條對情節特別嚴重的貪污可處無期徒刑或死刑，原第 185 條受賄刑度不同。[1988 年補充規定](https://github.com/13098806890/laws-data/blob/a11f7406a5b273de9e93091519205a1ef87433b5/最高人民法院公报/法律法规/198801_全国人民代表大会常务委员会关于惩治贪污罪贿赂罪的补充规定.json)第 2、5 條另有數額與損失規則。1991 年開局可用受賄一萬元以上並造成國家或集體利益重大損失的情境，比對無期徒刑與死刑的適用。[1997 年刑法](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/刑法/刑法%281997-03-14%29.md)第 383、386、452 條自同年 10 月 1 日另有規定。用虛構人物分局測試，單看金額不能決定是否執行死刑。
- 以[2023 年修正刑法](https://github.com/LawRefBook/Laws/blob/8d57497a5ccc2961de01be76bde61f8a34dd3589/刑法/刑法%282023-12-29%29.md)第 12、48～50、383、386 條和[2016 年兩高解釋](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/司法解释/最高人民法院、最高人民检察院关于办理贪污贿赂刑事案件适用法律若干问题的解释.md)第 4 條為近年測例。先核對罪名、證據、年齡等適用條件。分辨數額特別巨大、情節特別嚴重、社會影響特別惡劣及國家和人民利益特別重大損失。自首、立功、退贓、挽回損失等依查證結果處理。單純貪污、受賄案可測審判時已滿 75 歲的排除情形。
- [2018 年刑事訴訟法](https://github.com/whthomas/china-laws/blob/53980463dd0ea0a23f707cb602426ee66292c46a/markdown/法律/中华人民共和国刑事诉讼法.md)第 230、246～251、261～262 條。不服判決的上訴期限為十日，不服裁定為五日，自接到文書次日起算，應能在半月內提示本人。死刑立即執行有最高人民法院判處或核准、簽發命令及停止執行等程序。不核准可發回重審或改判。死緩另核，兩年內沒有故意犯罪，期滿依法減為無期徒刑，確有重大立功則依法減為二十五年有期徒刑。特定案件法院可同時決定依法減為無期後終身監禁，不得減刑、假釋。死緩期間故意犯罪、情節惡劣須另經查證及報核才可能執行死刑。覆核中、改判、死緩轉刑、執行及病故分別測試。
- 擬讓當事人在時限內提出上訴、交由辯護人提出意見、處理家事。紀檢人員依法移送後只能按權限獲知進度，無權決定刑期。實際執行死刑才以此為死因，留下裁判、追繳、家屬合法財產與身後記載。測試同一虛構案卷的多方權限、回溯、同版重播及家屬獨立責任。

### 現版與量測範圍

- [皖閩地區](packages/career/officials/regions.ts)實算 18 縣、6 地市、2 省，共 26 個單位及 1,707 席，席位數與在職人數分開統計。[職級供需預測](packages/career/officials/appointments.ts)用整數記交流地區，超過 31 個單位有明確保護會停止預測。擴區前須改為可擴充集合，用合成資料分測新增第 19 個縣、總數達 32 與 33 個地區，複核家計加成、跨省交流、迴避和接班。保留[資料複核](#1c-資料介面複核)中的未知席位與資料更新隔離要求。[查閱版](packages/runtime/archive.ts)現讀整包，線上查核固定 752 筆，待改為依核定版清單檢查內容與依賴。
- 用現有 1AB.4.1 建置、Linux 雲端工作區、Node.js 24.22.3、Chromium 156.0.8078.79、1366 × 890 執行 [node tools/career/browser-turns.ts --details](tools/career/browser-turns.ts)。1979 年開局、種子 1979、標準難度、每次選第一個可用選項。2017 年 1 月上半月以正廳級退休。從點擊到下一個可操作幀，不含建局及讀檔。資料交接指令通過。
- 210 次推進中位 206 毫秒，P95 為 693.1 毫秒，P99 為 1,169.1 毫秒。最慢 1,451.6 毫秒，從 1999 年 12 月下半月到 2000 年 8 月下半月。36 次跨曆年中，僅 5 次實際推進至少 24 個半月，後者最慢 1,334.9 毫秒。2010 年起的 69 次推進最慢 693.1 毫秒。516 次決定中位 128.1 毫秒，P95 為 335.7 毫秒，最慢 1,036.9 毫秒。726 次操作都低於三秒。只代表一局現版，長推進樣本少，不能推算 1C、手機或全國規模表現。
- 這局「按原提議送會」出現 132 次。[議事](packages/career/council.ts)仍有會前、協調、表態三步。[1AB.4 先前量測](CAREER_LOCAL_VALIDATION.md#實際操作到退休)另核對過 132 件議事共 396 次決定。1C 應分開統計推進、玩家主動選擇、必要中斷及同案重複點擊。

### 第六輪選項對照

第六輪已確認 **C、C、B、B、B、C、C**。保留各選項供查閱，執行時以[整合與交付](DECISIONS.md#1c-整合與交付)為準。

| 項目 | A | B | C |
| --- | --- | --- | --- |
| 自治詳度 | 日常約 50 人詳算 | 日常約 200 人詳算 | 平時 50～100 人，按事件擴大 |
| 委託方式 | 預設逐案親議 | 預設全面委託日常 | 依領域各設偏好，預設重點親議 |
| 案件提醒 | 只停本人必決事項 | 加入職責內重要轉折 | 另逐條提示可見線索，可逐案追蹤 |
| 難度 | 沿用三檔原差異 | 三檔加入辦案壓力及提示差異 | 在 B 之外開放競爭、資源與協助逐項自訂 |
| 效能驗收 | 各類推進共用一般目標 | 一般與長推進分組 | 在 B 之外另設低階裝置驗收組 |
| 資料介面 | 統一查詢及穩定編號 | 加驗版本、擴區與缺漏 | 加做分區、跨區依賴與離線重播測試 |
| 1C 人工驗收 | 1C.3、.6、.8 各一次 | 1C.5 與 .8 各一次 | 1C.8 一次集中驗收 |

各方案共用既定玩法、早逝風險設定和法定限制。提醒多寡不改變案件生成，委託不自動代作不可逆決定。

## 結束工作前

把已確認的新決定、核定範圍、剩餘問題和下一步分別回寫到 [DECISIONS.md](DECISIONS.md)、[DATA_PROGRESS.md](DATA_PROGRESS.md) 與 [PROGRESS.md](PROGRESS.md)。先檢查工作樹與測試，再分段提交並同步 main。若另一個寫入者先完成相同批次，停止寫入並重讀最新摘要，保留尚未裁決的差異。
