# 《仕途》跨對話交接

## 新對話從這裡接續

[文件索引](docs/README.md) · [歷次進度](docs/archive/PROGRESS_1C.md) · [1C 分批交付與審查](docs/archive/HANDOFF_1C.md)

依序讀 [AGENTS.md](AGENTS.md)、[PROGRESS.md](PROGRESS.md)、本頁、[1E 定案原文](DECISIONS.md#1e-完整仕途與接班)、[文件索引](docs/README.md)、[事件規範](docs/specs/README.md)及[1E 開發計畫](docs/plans/PLAN_1E.md)。以使用者最新決定及[目前進度](PROGRESS.md#1e-升遷與接班)定位下一步。

## 1E 第一段交接

**1E 採[一般模式分兩段](docs/plans/PLAN_1E.md#一般模式分兩段)，第一段已啟動。** 依[分批驗收](docs/validation/CAREER_1E_VALIDATION.md)及[獨立審查](docs/reviews/REVIEW_1E.md)接續進度，交接中央名冊、兼任與存檔規則後停在 1E.3。第二段啟動後接續 1E.4～1E.6，驗收通過後集中部署一次。每段內逐批推送及核對 Actions，無須逐批請示。

[外部試玩核對](docs/reviews/REVIEW_1D_8_PLAYTEST.md)已核對受審版本、程式與既有資料，未重現局內結果。[兩項玩法已定案](DECISIONS.md#1e-外審後決定)，1E.2 只暫緩平調仍可獲提拔徵詢，1E.5 可自動查閱高層純通知。其餘按[各批工作表](docs/plans/PLAN_1E.md#外審與各批的對應)辦理。標準難度腳本反覆暫緩平調，與使用者寬鬆局實際平調後停滯須分案查核。

1E 以[兩年代普通生涯走完全程](DECISIONS.md#1e-完整仕途與接班)為完成標準。接手時注意 1D.7 的獨立高層情境、1D.8 的 30 局及下方持續模式授權都僅適用於 1D。1E 的[驗收規劃](docs/plans/PLAN_1E.md#完整仕途驗收)尚無實測結果。

## 1D 持續模式接手

**1D.8 已按[版本凍結與結案條件](DECISIONS.md#1d-版本凍結與結案條件)結案。** [1D 執行進度](PROGRESS.md#1d-執行進度)及[線上版本](#可以恢復的狀態)已記錄實際交付結果。下列凍結前流程只供查閱，不重啟模擬、審查、調校或部署。

- [正式長局已完成 30／30 局](docs/validation/CAREER_1D_SAMPLES.md)，1979、1991 各 15 局。已停止所有模擬。取消舊版配對，不要求年代、難度及玩法完整交叉。完整餘生、自治世界、重刑、效能等專項只記已取得的結果，未完成個案不計入。
- 凍結功能及數值，只處理阻斷正常遊玩的重大錯誤。沿用已通過的 1,249 項 Vitest 和 96 項 Playwright，文件變更不重跑本機完整測試。正常生涯的死刑判決與執行未證實，連同其他非阻斷事項移至[後續修正版](PROGRESS.md#1d-後續修正版待辦)。
- 八批均已推送至 `main` 並通過 Actions。只在 1D.8 集中部署一次。收尾提交僅更新 `PROGRESS.md` 和 `HANDOFF.md`，不更動線上版本。

### 凍結前的分批流程

使用者已明確啟動全部八批。每批狀態見[進度](PROGRESS.md#1d-執行進度)，核對[驗收紀錄](docs/validation/CAREER_1D_VALIDATION.md)與[獨立審查](docs/reviews/REVIEW_1D.md)。一次啟動涵蓋八批、必要修正、驗證及集中發布。已啟動的同一任務在換批、中斷或上下文整理後接續，不需逐批請示。討論階段只維護已議定的文件。

1. **每批開始或恢復時核對現況。** 按[接手步驟](#接手與實作驗證)核對工作樹、本地提交、遠端 `main` 及對應提交的 Actions。保留未提交工作，查明差異。同步後重讀有變動的文件，檢查實作與實測。已推送但驗證未完就先查該次執行，失敗先修正。已部署待確認就核對發布版本，避免重複部署。
2. **從第一個尚未驗收的項目接續。** 對照[八批交付表](DECISIONS.md#1d-八批交付與驗收)、相關輪次原文、規範與前批未結事項。先列可重現的起點、權限、操作、預期結果及不得改變的事實。把實作、缺項和後續整合分開。進度與證據不一致時更正紀錄並補做缺項，不能為配合現成程式改寫共識。
3. **實作與獨立審查。** 子代理按明確範圍並行工作，共用介面由主對話協調。審查者按原決策重現正例與反例，檢查跨系統影響。主對話處理整合、必要修正及回歸。技術細節自行判斷，只有影響既定玩法、範圍或授權且無法從文件解決的分歧才請使用者裁決。
4. **每批結束前逐項比對。** 對照[跨批驗收](DECISIONS.md#1d-跨批驗收)及[一輪優化限制](DECISIONS.md#1d-效能與停止條件)，按輪次與題號列出實作位置、實測、限制與未通過原因。特別區分自選超高消費與基本生活赤字、手動點首項與委託、正常生涯與隔離測例。已定案設計只有在實作與驗收證據齊備後才算交付。
5. **交接到下一步。** 每個完整單元提交前更新[進度](PROGRESS.md#1d-執行進度)，寫明已完成範圍、待驗或失敗項、下一個具體操作。依[GitHub 交付方式](DECISIONS.md#1d-開發與-github-交付)核對實際提交與流程，在下一次進度更新補入連結。審查放在 `docs/reviews/`，測試、重播、抽樣及效能放在 `docs/validation/`，依[文件分類](docs/README.md#存放與維護)維護索引。1D.8 最後逐條回查六輪，分列自動驗證、部署、線上核對與待玩家試玩。

## 既有版本與事件規範

- **1D 前的文件交接。** [事件設計共識](DECISIONS.md#事件設計與資料擴充)已寫入[正式規範](docs/specs/README.md)。普通事件以系統因果接續，人物取輕量設計。批量編稿先讀[工作單](docs/specs/EVENT_AUTHORING.md#交給作者的工作單)和[現版欄位](docs/specs/EVENT_DATABASE_SPEC.md)。通用觸發、延遲效果和人物傾向不能當作已可匯入的欄位。
- **1C.8.6 前版紀錄。** [三批共識](DECISIONS.md#1c86-收尾修正)、[外審複核及驗證](docs/archive/HANDOFF_1C.md#1c86-開發與驗證)與[試玩順序](docs/validation/CAREER_1C_VALIDATION.md#1c86-試玩順序)。

## 接手與實作驗證

以下是一般開發的檢查步驟。1D 凍結後沿用已通過的結果，只補必要回歸和發布驗證。

1. 核對[已定案設計](DECISIONS.md)，以使用者最近確認的範圍為準。只開一個主寫入對話。討論時先完成前兩步，實作或重現問題時再依任務執行下列驗證。
2. 在專案內執行 `git status --short --branch`、`git log -1 --oneline`、`git ls-remote --heads origin main`。若有未提交修改，先確認歸屬。乾淨且只落後時以 `git pull --ff-only origin main` 更新。
3. 使用 Node.js 24 和 `npm ci` 安裝鎖定版本。執行 `npm run handoff` 比對核定資料版、各批已處理筆數、缺口、下一筆及前版摘要。這一步只讀取儲存庫，查核的是資料交接，遊戲功能須另跑測試及本批情境。
4. 執行 `npm run check`、`npm test`、`npm run build`、`npm run e2e`。所需瀏覽器與連接埠見 [README](README.md)。[Actions](https://github.com/reymnbvv-crypto/RedLadder/actions/workflows/pages.yml) 的 confirm 檢查公開站，拿 [版本檔](https://reymnbvv-crypto.github.io/RedLadder/version.json) 比對發布提交。只有候選異動時，正式站可保留上一版。
5. 發生中斷時，先核對最後提交與 Actions，再接續進度文件中的未完成工作。需要檢閱候選才執行 `npm run handoff -- restore pilot-07`。禁止依上個對話的記憶猜測已核定內容。

## 可以恢復的狀態

- 全國篇生涯 1D.8 已上線。[1979 年報到](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1979) · [1991 年報到](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1991) · [基層報到與試玩](README.md#全國篇試玩) · [分批驗收及六輪對照](docs/validation/CAREER_1D_VALIDATION.md#六輪核對表) · [長局](docs/validation/CAREER_1D_SAMPLES.md) · [效能](docs/validation/CAREER_1D_PERFORMANCE.md)。
- GitHub Pages 發布提交 [50ca765](https://github.com/reymnbvv-crypto/RedLadder/commit/50ca765323383be8c6c18f9c9156df2de2009459)（`50ca765323383be8c6c18f9c9156df2de2009459`）的[驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273/job/164481163763)、[部署](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273/job/164485438958)、[線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273/job/164485520041)及[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271278)均通過。Actions 已比對公開[版本檔](https://reymnbvv-crypto.github.io/RedLadder/version.json)、首頁與離線快取的提交，核對生涯程式、史料分包與校驗值，並用 Chromium 在公開站驗證兩年代報到、手動存讀及離線試玩。
- 前版 1C.8.6 對應 [83aa1ef](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52994192642)。後續修正版面測試的 [dac5360](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52995994146) 通過 845 項 Vitest 和 79 項 Playwright，未再部署。文件更新不變更線上版本。
- Git 保存原始碼、已核事實與修改前後、公開候選、批次順序、來源定位、查核結果和設計決策。新環境用 `npm run data` 重建工作庫。
- 1A、1B 皖閩篇的獨立情境保留在[試玩入口](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)。先看[修正版實測與限制](docs/reviews/REVIEW_1AB_4.md#五修正版驗證)和[試玩步驟](README.md#既有任免與家庭情境)。執行 `npm run career:verify -- 1` 驗證兩起點的正常與停招壓力長局。動過人事生成或任免條件時可用 `npm run career:verify -- 100 --detail` 重測。效能用 `npm run career:bench -- --full`。生涯存檔在瀏覽器獨立的 `shitu-career`，不從 Git 還原。
- **[1C 正式計畫](DECISIONS.md#1c-正式開發計畫)的八批程式已整合。** 先看[四組試玩及審查結果](docs/validation/CAREER_1C_VALIDATION.md)、[長局與平衡基準](docs/validation/CAREER_1C_SAMPLES.md)、[等待時間](docs/validation/CAREER_1C_PERFORMANCE.md)和[里程碑紀錄](docs/archive/HANDOFF_1C.md#1c-里程碑與並行分工)。保留 1C 六輪 30 項選擇和[難度補充 B](DECISIONS.md#難度與貪腐風險)。1D 沿用六系統。大規模史料與事件採集、持續採集及編輯器完善仍待另議。
- 1995 年試玩用種子 323。調整任免、自治或收支可能改變真實在任者，需重驗人事六段、交接、補件、議事與雙職家庭。用 `node tools/career/browser-turns.ts` 量實際操作，與建立生涯、匯入及重播分開記錄。
- [生涯規則](packages/career/api.ts)的 edition 與世界版共同標記相容性，另比對資料摘要。系統建置期間可要求跨版重開，不投入舊規則轉檔。保留版本辨識及同版重播測試，勿覆寫舊局。
- 0.9 從 [試玩入口](https://reymnbvv-crypto.github.io/RedLadder/#play) 開雙劇本，[運行驗證](https://reymnbvv-crypto.github.io/RedLadder/#play/checks) 可重建兩份交接前進度。玩家的 IndexedDB、個人 JSON 不進主庫。換對話以 [第三批驗收](README.md#第三批驗收) 和 [瀏覽器測試](tests/browser/canal.spec.ts) 重現，不向玩家索取私人資料。
- 核定檔版、世界版與存檔規則各自記錄。前兩者見 `npm run build` 產出的 `dist/version.json` 和 `dist/archive/manifest.json`。修改決定結算前要核對 [現行規則](packages/runtime/canal.ts) 與 [相容性檢查](packages/runtime/saves.ts)，舊檔不可直接套用不同規則。
- `.local/` 的原文、尚未整理為公開候選的草稿、退回備註及下載快取不會隨 Git 搬移。重建後若需要原文，依來源重新核對。缺頁沿用待查狀態。
- 不在公開倉庫提交私人內容或敏感指控。技術限制和恢復路徑見 [候選說明](COLLECTION.md)。目前沒有網路採集或定時任務。

## 結束工作前

把已確認的新決定、核定範圍、剩餘問題和下一步分別回寫到 [DECISIONS.md](DECISIONS.md)、[DATA_PROGRESS.md](DATA_PROGRESS.md) 與 [PROGRESS.md](PROGRESS.md)。先檢查工作樹與測試，再分段提交並同步 main。若另一個寫入者先完成相同批次，停止寫入並重讀最新摘要，保留尚未裁決的差異。
