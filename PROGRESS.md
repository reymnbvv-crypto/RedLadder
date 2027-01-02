# 《仕途》開發進度

[1E 兩年代實測](docs/validation/CAREER_1E_SAMPLES.md) · [1F 家計與監督](docs/validation/CAREER_1F_VALIDATION.md) · [1E 設計共識](DECISIONS.md#1e-完整仕途與接班) · [1D 執行進度](#1d-執行進度) · [目前待辦](#進行中與待辦事項) · [活躍文件](#活躍文件導航) · [文件總索引](docs/README.md)

## 目前檔案架構
- [AGENTS.md](AGENTS.md) — 儲存庫協作、驗證、提交與文件維護規範。
- [docs/](docs/README.md) — 規範、提案、審查、驗收、來源與歷次交付紀錄。
- [事件規範](docs/specs/README.md) — 設計與驗收依據。現版由 `packages/career/{eventTypes,eventBook,eventText}.ts` 註冊行動、校驗及選文，`tools/career/eventImport.ts` 處理批量來稿。
- [換對話交接](HANDOFF.md) · [已定案設計](DECISIONS.md) · [資料進度](DATA_PROGRESS.md) · [候選接續](COLLECTION.md)
- `data/candidates/`、`data/collection/`、`tools/history/collection.ts` — 主庫候選、順序清單與原子接續點。執行 npm run handoff 查看。
- [README.md](README.md) — 公開網頁、兩封來函及四組生涯試玩、歷史試點、執行指令與本機裁決說明。
- `packages/career/{api,time,family,household,couple,housing,education,childSupport,eldercare}.ts`、`data/scenarios/{livelihood,housing,education,eldercare}.json` — 生涯操作、半月曆、虛構家庭沿革及分帳，金額與年代費率為劇本估算。
- `packages/career/{kin,finance,holdings,enterprise}.ts`、`data/scenarios/holdings.json` — 親屬自主成家與知情、收付款、投資估值、資產分割、企業經營與利益衝突。
- `packages/career/{deals,dealStatus,autonomy,influence,blocs}.ts` — 多方往來、自治接洽、實際干預與迴避、集團承諾及反映。
- `packages/career/events.ts`、`officials/model.ts` — 虛構事件、知情與案卷授權、在職及任用狀態、到期排程。
- `packages/career/{cases,detection,supervision,regimes,evidence,acquisition,receiptLedger}.ts`、`data/scenarios/{regimes,supervision,acquisition}.json` — 案源、移送、調查、取證與個人卷宗。[制度來源和待核範圍](docs/sources/DISCIPLINE_SOURCES.md)。
- `packages/career/{defense,justice,adjudication,sanctions,remedies,judiciary,sentencing,mortality,trial}.ts` — 申辯、處分、司法、執行與重案試玩。[刑事與救濟轉錄](docs/sources/JUSTICE_SOURCES.md)及[量刑窗口](data/scenarios/sentencing.json)。
- `packages/career/{inspectionCareer,taskforce,oversight,caseNetwork,visit,mirror}.ts`、`data/scenarios/inspectionCareer.json` — 紀檢分工與專業生涯、逐案委派、會商、巡視及同一案卷的多角色試玩。
- `packages/career/{separation,vitality,legacy,ventures,mortality,estate,aftercare,biography}.ts` — 退離、健康、故舊、下海、死亡、繼承、關聯案件續核與傳記。參數見 `data/scenarios/{vitality,ventures}.json`。
- `packages/career/{orders,orderScope,interests,proceeds,finality}.ts` — 七領域委託、知情與關聯、按款對帳、同款跨卷核對。驗收工具與指令見[1C 整合驗收](docs/validation/CAREER_1C_VALIDATION.md)。
- `packages/career/directives.ts`、`data/scenarios/directions.json` — 中央調研、部委會簽、分層執行與回報。
- `packages/career/{governance,crisis,policy,works,leadership}.ts`、`data/scenarios/crises.json` — 任期、年度重點、省級專案、地方工程、預警與重建。
- `data/scenarios/national.json`、`packages/career/officials.ts`、`officials/`、`society.ts` — 虛構職位、前史、接班匹配、任職、意向、家庭及地方結算。
- `packages/career/officials/congress.ts`、`data/scenarios/centralCommittee.json` — 正常官場中央委員及候補選任、遞補與身分沿革。
- `packages/career/{summit,summitPolicy}.ts`、`data/scenarios/{summit,summitPolicy}.json`、`apps/preview/career/Summit.tsx` — 獨立的高層換屆、政策分歧、任期及接班推演。
- `packages/career/{centralElection,centralPolicy}.ts`、`officials/centralService.ts` — 普通生涯當屆選任、逐職交接、中央議程及接班。
- `packages/career/history.ts`、`data/scenarios/careerHistory.json` — 開局保留席位、分省報刊及見報日。
- `packages/career/council.ts`、`apps/preview/career/Council.tsx` — 幹部管理權、會前協調、表決、任用回訪、上級干預及議事簿。
- `packages/career/{scenes,reviewScenario,voices}.ts`、`data/scenarios/careerScenes.json` — 1995 年的接任、補件、施政及人事情境，保留原任家庭前史。
- `packages/career/officials/review.ts`、`network.ts`、`directory.ts`、`approach.ts` — 考察補件、雙向往來、承諾及有來源的局部情報。
- `packages/career/{works,leadership,workRisk}.ts`、`data/scenarios/{works,waterLinks}.json`、`apps/preview/career/Regional.tsx` — 地方自治、重大卷宗、交接與責任。
- `packages/career/policy.ts`、`data/scenarios/policy.json` — 自主施政、班子議事、任期目標及交接驗收。
- `tools/career/sample.ts`、`sample/`、`acceptance1d8.ts`、`acceptance1e.ts`、`high-risk.ts` — 雙年代逐期統計、分片及封存重播。一般抽樣、刻意涉險與受控案卷分列。
- `packages/career/{assignments,commitmentTime}.ts` — 三時段排程、實際負荷、恢復及履約期限提醒。
- `packages/career/{game,life,service,view,commitments}.ts`、`data/scenarios/portfolios.json` — 兩代報到、施政、考察與家庭選擇，過濾玩家能見的狀態。
- `apps/preview/career/`、`careerClient.ts`、`careerWorker.ts`、`snapshotWorker.ts` — 全國生涯與情境試玩頁面、本機推演與快照壓縮。
- [1AB.4.1 驗收紀錄](docs/reviews/REVIEW_1AB_4.md#五修正版驗證) · [試玩步驟](README.md#既有任免與家庭情境) · `tools/career/` 兩起點長期推演及 Chromium 量測。
- `packages/career/storage.ts`、`packages/career/storage/` — 生涯存檔簿、分段壓縮、共用年度快照、版本與競寫保護。
- `packages/runtime/archive.ts`、`public/archive/parts/` — 按日期與地域載入核定分包及跨區依賴，建局前比對完整包。
- `packages/domain/` — 發布欄位、月份精度、名冊與履歷查詢。
- `tools/history/release.ts`、`data/approved/era/`、`packages/runtime/world.ts` — 兩劇本依賴、時代資料、版本清單、內容校驗及按日期還原。
- `data/approved/events.json`、`packages/domain/events.ts` — 依事件查當時任職、隸屬與中央名冊。佐證只連結既有事件。
- `packages/domain/authority.ts` — 史料與生涯共用任期界線、代理職掌及交接前提，分辨待考與已核空缺。
- `packages/domain/offices.ts` — 依時點查正式任職、分工、代理、明確空缺與兩人交集。史料與隔離測例使用同一套查詢。
- `apps/preview/`、`packages/runtime/`、`public/` — 查閱版、試玩劇本與存檔簿、城樓及雙年代插畫。`tools/history/offline.ts` 依建置內容產生離線快取。
- `data/scenarios/`、`packages/runtime/{calendar,appointment,replay}.ts` — 獨立虛構劇本、程序與日內順序、兩局快轉及因果回查。
- `packages/runtime/{canal,saves,inspection}.ts`、`data/scenarios/canal.json` — 鳳陽雙開局、存檔與驗收測例。
- `tests/browser/`、`playwright.config.ts` — 以獨立的本機審核資料及 /RedLadder/ 靜態版跑瀏覽器驗證。
- `.github/workflows/pages.yml` — 型別檢查、建庫回歸、靜態包檢查、隔離瀏覽器驗證。僅指定版本發布 Pages，線上核對提交、版本、模組、分包與快取，實際以兩個年代報到、離線回讀與開啟情境。字型只發布按需載入的 WOFF2。
- `apps/editor/`、`tools/history/review.ts` — 本機審核、匯入與修訂，OfficeForm 與 offices 在草稿副本查核名額、代理、交接。npm run dev 後開啟 `/apps/editor/`。
- `data/approved/`、`tools/history/` — 版本化事實檔與可重建的 SQLite 工作庫，產物留在本機。
- `data/trial.json`、`packages/domain/report.ts` — 固定試收分母與時段抽核。`node tools/history/audit.ts` 可從本機原文摘段複核。
- `tests/`、`package.json` — Node 24，執行 npm ci、npm run check、npm test、npm run data。

## 已完成功能

- 第零階段 0.1～0.9 已完成史料管理、核定資料重建、雙劇本、職權查詢、鳳陽水渠案及同版重播。史料缺口另查[資料進度](DATA_PROGRESS.md)。
- 1A、1B 皖閩篇已完成兩年代入仕、自治任免、施政、班子議事、雙職家庭、履約及任後回查。見[1AB.4.1 複驗](docs/reviews/REVIEW_1AB_4.md#五修正版驗證)。
- 1C 八批及後續修正已完成。含同一事件的多角色視角、利益與證據、調查處分、紀檢仕途、晚年、人生結局、承諾處理與決策文稿。試點最高至正廳級。
- 文件已按用途分類。查[各版本進度與數據](docs/archive/PROGRESS_1C.md)或[1C 逐批交付、外審與驗證](docs/archive/HANDOFF_1C.md)可回看原紀錄。

## 進行中與待辦事項

**1F 第一批已發布**　[1F.5 f990adf](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53277809621) 通過 1,404 項 Vitest、101 項 Chromium 及 [Pages 6 項線上操作](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53277809621/job/164997507252)。[家庭經濟](docs/validation/CAREER_1F_VALIDATION.md) · [審查](docs/reviews/REVIEW_1F.md) · [交接](HANDOFF.md#1f-第一批)。**第二批**　[1F.6 一般監督](docs/validation/CAREER_1F_VALIDATION.md#1f6-一般監督)與 [1F.7 查證](docs/validation/CAREER_1F_VALIDATION.md#1f7-查證)已完成。[1F.6 c5852ae](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53292386171) 和 [1F.7 d277221](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53292591192) 分別通過 1,415 和 1,428 項 Vitest，各通過 101 項 Chromium。保留接洽頻率。**第三批 1F.8 驗收中。** [固定 16 局名冊](tools/career/sample/strategy1f.ts) · [主控與指令封存](tools/career/acceptance1f.ts) · [受控對照](docs/validation/CAREER_1F_CONTROLS.md)。兩年代各八局，記錄中斷，不換種子，修正與發布各集中一次。

**1D 前的文件工作已完成。** [事件設計共識](DECISIONS.md#事件設計與資料擴充)已定案。現版匯入只處理文字，未更動遊戲、正式題庫、數值或線上版本。通用排程與共用效果依後續實作驗收。大規模編稿及編輯器完善留待首個完整可玩版本之後。

**[1C.8.6 收尾修正](DECISIONS.md#1c86-收尾修正)**　履約與迴避、手機排程、收付及文稿校驗完成。[C 83aa1ef](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52994192642) 通過 845 項 Vitest、79 項 Playwright 及線上核對，已集中部署至 [GitHub Pages](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1979)。B 批舊測試誤判滑入動畫，僅修正測試後 [dac5360](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52995994146) 全數通過，未再部署。見[外審複核與各批紀錄](docs/archive/HANDOFF_1C.md#1c86-開發與驗證)。該版抽樣作歷史基準，1D.8 已取消舊版配對。

<a id="後續版本的升遷與接班"></a>

### 1E 升遷與接班

**1E.8 [手動接洽與自動輪替](DECISIONS.md#手動接洽與自動輪替)**　手動優先，同一人每半月一次，經營人脈仍隔兩個月自動輪替。保留原收益及升遷規則。[驗收](docs/validation/CAREER_1E_VALIDATION.md#1e8-手動接洽與自動輪替) · [發布與交接](HANDOFF.md#半月日程與施政結算)。

[1E.8 發布 c02b6d4](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358372) 已通過 1,346 項 Vitest、100 項 Chromium、Pages 部署和 [5 項公開站測試](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358372/job/164958138526)。已核對自動請益後下一期可拜訪同一上級及匯出重播。1E.8 需另開新局，舊局可匯出。

**前版 1E.7 [半月日程與日常接洽](DECISIONS.md#半月日程與日常接洽)**　已完成置頂三格、方針說明、預覽與實辦、施政半年結算、自動接洽、三項持續委託及本任備忘。維持四檔任用規則。[獨立審查](docs/reviews/REVIEW_1E.md#1e7-半月日程與日常接洽) · [驗收紀錄](docs/validation/CAREER_1E_VALIDATION.md#1e7-半月日程與日常接洽) · [Actions 交接](HANDOFF.md#半月日程與施政結算)。

[1E.7 發布 042bb54](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384325) 已通過 1,343 項 Vitest、100 項 Chromium、Pages 部署與 [5 項公開站測試](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384325/job/164898927827)。先前 16 局屬 1E.6，1E.7 及 1E.8 未增加長局。

**前版 1E.6 已通過兩年代完整仕途及線上核對。** [第一段交接](HANDOFF.md#1e-第一段交接) · [第二段交接](HANDOFF.md#1e-第二段交接) · [完整生涯](docs/validation/CAREER_1E_SAMPLES.md) · [外審處理](docs/reviews/REVIEW_1D_8_PLAYTEST.md)

[發布 3ee08b5](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53172831053) 的驗證、部署與四項公開站 Chromium 通過。[1979](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1979) · [1991](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1991) · [公開版本與交接](HANDOFF.md#可以恢復的狀態)。六批臨時計畫已結案，保留[長期決定](DECISIONS.md#1e-正式驗收與推演界線)。

**一般模式分兩段**　每段三批，逐批驗證、推送 `main` 並核對 Actions。

- 1E.1（`a452f75`，[Actions 通過](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53157997793)）完成四檔難度、到齡與任期、越級複核、日程實辦。1E.2（`9952903`，[Actions 通過](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53160141338)）完成主動培養、有限協調、平調與原卷回執。
- 1E.3（`b1f046d`，[Actions 通過 1,292 項 Vitest、98 項 Chromium](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53161098059)）新增省直、中央與領導秘書起點，核對當屆選任、兼任與交職。詳見[分批驗收](docs/validation/CAREER_1E_VALIDATION.md)與[獨立審查](docs/reviews/REVIEW_1E.md)。[中央實職](packages/career/officials/centralService.ts)按已決任期辦理，普通生涯從 1E.4 依當屆議決接入。
- 1E.4（`d6a8722`，[Actions 通過 1,310 項 Vitest、98 項 Chromium](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53165832640)）已接通[入局、入常及登頂](packages/career/centralElection.ts)，逐職交接及受控選任通過。
- 1E.5（`846b2c5`，[首次驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53167067969)）已接通[普通施政](packages/career/centralPolicy.ts)、任期修正、連讀、推薦與交班。隔離推演立即重讀曾退回前一步，已[修正寫入順序](docs/reviews/REVIEW_1E.md#隔離推演重新整理)並通過七項定向複驗。
- 1E.6（`a67cdc1`，[Actions 通過 1,327 項 Vitest、99 項 Chromium](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53168110558)）已實作本級成果採認、分檔推薦與[兩項局部修正](docs/reviews/REVIEW_1E.md#1e6-完整生涯及外審追蹤)。[存檔修正版 3ee08b5](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53169541112) 再次通過同一規模的完整驗證。

[固定名單](docs/validation/CAREER_1E_VALIDATION.md#固定名單結案)已完成 **16／16 局**，長局停止。兩年代各 8 局，同一積極策略下 16 人曾任總書記，15 人續任。後續需留意特殊同屆接班過於集中、初任偏早、總書記兼任總理和高難度區分。小樣本無法推算一般登頂率。不重開 1D 結案項目。

#### 升遷與培養

依[升遷共識](DECISIONS.md#1e-升遷與培養)和[四檔設定](DECISIONS.md#1e-入仕與登頂後的選擇)驗收。[受控對照](tests/development.test.ts)在兩次培養交流後仍可升任。1979 寬鬆兩局均跨過正廳級，種子 1979 從市委書記只暫緩平調後升常務副省長，後任交通部長及總書記。舊局缺原檔，無法回推個案原因。見[逐局結果與限制](docs/validation/CAREER_1E_SAMPLES.md)。

#### 普通生涯與高層推演銜接

沿用 1D.7，按[六項銜接共識](DECISIONS.md#1e-普通生涯與高層銜接)及[正式完成標準](DECISIONS.md#1e-完整仕途與接班)驗收。兩年代首局均從基層任用、入局、入常至總書記，續任、施政、安排接班，分開交出黨職與國家職，收到繼任者的回執，直至自然死亡。換屆前後手動存讀及 [907、999 筆指令重播](docs/validation/CAREER_1E_SAMPLES.md#存讀與重播)均通過。該批紀錄僅適用於 1E.6。

### 1D 執行進度

**1D.1～1D.8 均已驗證，全國篇 1D.8 已集中部署至 GitHub Pages 並完成線上核對。** 依[凍結與結案條件](DECISIONS.md#1d-版本凍結與結案條件)結案。[1979 年報到](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1979) · [1991 年報到](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1991)。

- **程式與回歸**　1D.8 已封存 [5367f32 的 28 局和指定複驗](docs/validation/CAREER_1D_SAMPLES.md#先期樣本與指定複驗)，修正[中央紀委久缺、降職安置、改判及同案重複撤職](docs/validation/CAREER_1D_VALIDATION.md#待職改判與名冊驗證)。[整合修正 4c1c2af](https://github.com/reymnbvv-crypto/RedLadder/commit/4c1c2afbf6c108b5aeb57063abd85216f15abb00) 的 [Actions 驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53110671800)和[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53110671790)通過。沿用本機型別檢查、建置、1,249 項 Vitest、96 項 Playwright 和 3 項公開站設定演練的通過結果。
- **最終驗收**　修正版正式長局 30／30 局，兩起點各 15 局，共 28 局玩家和 2 局自治，封存 14,494 筆操作。已停止所有模擬，取消舊版配對，各專項以既有結果結案。
- **驗收依據**　[已完成的獨立審查](docs/reviews/REVIEW_1D.md)和[驗收紀錄](docs/validation/CAREER_1D_VALIDATION.md)分開列示。只修復阻斷項目並針對性複驗，非阻斷問題列入[後續修正版](#1d-後續修正版待辦)。
- **效能**　[1991 直開前史](docs/validation/CAREER_1D_VALIDATION.md#1991-直開前史)名冊初篩一輪已複測，停止優化。1D.8 另已完成後段案件查詢的一輪調整及同局 344 步複測，仍超限但可操作，停止優化。按問題記錄量測、已用輪次、複測與停止理由。同一問題跨批接續。[生活紀事跨三年可接受十秒，超限只優化一輪](DECISIONS.md#1d-效能與停止條件)，仍超限但可正常遊玩就接續交付。

| 里程碑 | 狀態 | 已驗範圍、提交與 Actions、審查及驗收連結 |
| --- | --- | --- |
| 1D.1 全國官場與事件基礎 | [7ff848e](https://github.com/reymnbvv-crypto/RedLadder/commit/7ff848e34c0651d4cf6dd99c6a7cfac2c3438f58) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53027324619)及[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53027324682)通過，未部署 | [兩年代 22 縣與分層官場](docs/validation/CAREER_1D_VALIDATION.md#1d1-可報到與可調入)，含精簡 1D.0，873 項 Vitest、81 項瀏覽器 |
| 1D.2 完整仕途與家計 | [1692030](https://github.com/reymnbvv-crypto/RedLadder/commit/169203074f14b1ea9cea8fffdbaf2658f3c76fbf) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53032255181)通過，未部署 | [高階補缺、職務與待遇、奢華家計](docs/validation/CAREER_1D_VALIDATION.md#1d2-任用與家計)，含修正複驗共 911 項 Vitest、82 項瀏覽器 |
| 1D.3 省級治理 | [8b207b2](https://github.com/reymnbvv-crypto/RedLadder/commit/8b207b288d2a9b8eaafa45219be1fa549c1c42e3) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53039751704)通過，未部署 | [地區差異、專案、危機、考察](docs/validation/CAREER_1D_VALIDATION.md#1d3-省級治理地方差異與危機)，含修正複驗共 964 項 Vitest、85 項瀏覽器 |
| 1D.4 中央施政與交流 | [2bf72e5](https://github.com/reymnbvv-crypto/RedLadder/commit/2bf72e5ad6ce38507e83bc7c5686f6a153fbe324) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53068731756)通過，未部署 | [雙向交流、七類來文及分層執行](docs/validation/CAREER_1D_VALIDATION.md#1d4-中央施政與交流)，含單工複驗共 999 項 Vitest、86 項瀏覽器 |
| 1D.5 人際、派系與自治 | [b0a2fa3](https://github.com/reymnbvv-crypto/RedLadder/commit/b0a2fa3a45385bdcaf277dcc2df8972e153042c6) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53073605402)通過，未部署 | [推薦、議事、反映與移交](docs/validation/CAREER_1D_VALIDATION.md#1d5-人際派系與自治)，含修正複驗共 1,058 項 Vitest、88 項瀏覽器 |
| 1D.6 監督、司法與人生結局 | [1ecb2d6](https://github.com/reymnbvv-crypto/RedLadder/commit/1ecb2d6f5d991f32132c0c5769851a5fb3be709a) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53078867414)通過，未部署 | [歷代監督制度、同案管轄與人生結局](docs/validation/CAREER_1D_VALIDATION.md#1d6-監督司法與人生結局)，含修正複驗共 1,107 項 Vitest、88 項瀏覽器，另存[正常涉險指令](docs/validation/CAREER_1D6_RISK.json) |
| 1D.7 高層仕途與歷史分歧 | [81c359d](https://github.com/reymnbvv-crypto/RedLadder/commit/81c359d644bddb918871e6610024182d1ee14f30) · [驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53084216586)通過，未部署 | [正常官場與高層推演](docs/validation/CAREER_1D_VALIDATION.md#1d7-中央委員與高層推演)，另存[三屆名冊與逐期指令](docs/validation/CAREER_1D7_COMMITTEE.json) |
| 1D.8 整體平衡與集中交付 | [50ca765](https://github.com/reymnbvv-crypto/RedLadder/commit/50ca765323383be8c6c18f9c9156df2de2009459) · [驗證、部署及線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273)和[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271278)通過 | [最終 30 局](docs/validation/CAREER_1D_SAMPLES.md)保留各年代、難度和玩法的現有觀察。公開站已核對兩年代報到、存讀和離線試玩，見[交接紀錄](HANDOFF.md#可以恢復的狀態) |

### 1D 後續修正版待辦

以下觀察與證據已隨 1D.8 封存。後續版本另行決定是否處理。

- **升遷難度與平衡。** 標準難度 9 名玩家中有 3 人到正省部，4 名消極任職玩家均到副處或以上。將獨榜接補、實績認列及實際競爭分開記錄。以[完整分布](docs/validation/CAREER_1D_SAMPLES.md)為準，不以指定錄取比例校準。
- **日程與事件頻率。** 保留平穩年、重大危機、議事及委託的觀察差異。精力與家計按實際選擇判讀，超高消費的長期負擔是預期設計。
- **效能。** [同局複測](docs/validation/CAREER_1D_PERFORMANCE.md)仍有超限，已完成約定的一輪優化，停止調整。
- **重刑。** [正常報到](docs/validation/CAREER_1D_VALIDATION.md#正常報到的重刑路線)和[受控案卷](docs/validation/CAREER_1D_VALIDATION.md#同一工程的六個司法對照)分列。正常報到的無期、死緩、死刑判決及實際執行均未證實。溫州工程跨區影響 2,170 戶，河南工程影響 1,020 戶，未達特別重大。見[本次實測](docs/validation/CAREER_1D_VALIDATION.md#凍結時的正常生涯觀察)。

### 持續保留與待查

- 系統建置期間保留版本辨識、舊檔匯出及同版重播，不投入舊檔轉換。
- 地方任職與接續時間、歷屆遞補與任命、特殊地區及實名高層任免仍待查證。正定與舊涪陵等缺口見[資料進度](DATA_PROGRESS.md)。
- 保留[雙局推演](https://reymnbvv-crypto.github.io/RedLadder/#replay)、[班子職權](https://reymnbvv-crypto.github.io/RedLadder/#team)和[鳳陽水渠案](https://reymnbvv-crypto.github.io/RedLadder/#play)作對照。首個完整可玩版本完成後再討論大規模史料與持續採集。

## 活躍文件導航
- [1F 計畫](docs/plans/PLAN_CAREER_1F.md) · [正式共識](DECISIONS.md#1f-家庭經濟與貪腐查處) · [第一批交接](HANDOFF.md#1f-第一批) · [第二批交接](HANDOFF.md#1f-第二批)

- 1E.8 · [接洽規則](DECISIONS.md#手動接洽與自動輪替) · [1E.7 半月日程與日常接洽](DECISIONS.md#半月日程與日常接洽) · [排程與施政結算交接](HANDOFF.md#半月日程與施政結算)
- 1E 交付 · [兩年代長局](docs/validation/CAREER_1E_SAMPLES.md) · [第二段交接](HANDOFF.md#1e-第二段交接) · [第一段交接](HANDOFF.md#1e-第一段交接) · [三組共識及正式完成標準](DECISIONS.md#1e-完整仕途與接班) · [外審後決定](DECISIONS.md#1e-外審後決定) · [1D.8 升遷分布](docs/validation/CAREER_1D_SAMPLES.md#年代難度與玩法)
- [事件設計規範](docs/specs/README.md) · [觸發與排程](docs/specs/EVENT_TRIGGERS.md) · [人物與自治](docs/specs/README.md#人物性格與自治官員) · [編稿、數值與驗收](docs/specs/EVENT_AUTHORING.md)
- 1D 實作 · [分批驗收](docs/validation/CAREER_1D_VALIDATION.md) · [分批審查](docs/reviews/REVIEW_1D.md) · [1D.8 外部試玩報告核對](docs/reviews/REVIEW_1D_8_PLAYTEST.md)
- 1D 執行 · [正式開發計畫](DECISIONS.md#1d-正式開發計畫) · [持續模式接手](HANDOFF.md#1d-持續模式接手) · [跨批驗收](DECISIONS.md#1d-跨批驗收) · [效能與停止條件](DECISIONS.md#1d-效能與停止條件) · [GitHub 交付](DECISIONS.md#1d-開發與-github-交付)
- 1D 設計 · [官場規模與開放範圍](DECISIONS.md#1d-第一輪-官場規模與開放範圍) · [完整仕途與升遷](DECISIONS.md#1d-第二輪-完整仕途與升遷) · [省級與中央施政](DECISIONS.md#1d-第三輪-省級與中央施政) · [派系、政治鬥爭、自治與人事](DECISIONS.md#1d-第四輪-派系政治鬥爭自治官員與人事權力) · [中央高層仕途與歷史分歧](DECISIONS.md#1d-第五輪-中央高層仕途與歷史分歧) · [開局與整體平衡](DECISIONS.md#1d-第六輪-開局與整體平衡)
- [文件總索引](docs/README.md) · [交接](HANDOFF.md) · [1D.0 納入首批](DECISIONS.md#1d0-納入首批) · [1C 與 1D 範圍](DECISIONS.md#1c-與-1d-討論範圍) · [1D 平衡基準](docs/validation/CAREER_1C_SAMPLES.md#交給-1d-的平衡基準)
- [1C.8.6 試玩](docs/validation/CAREER_1C_VALIDATION.md#1c86-試玩順序) · [本版決定](DECISIONS.md#1c86-收尾修正) · [決策文字與方案比較](DECISIONS.md#1c85-決策文字與方案比較) · [文稿匯入 v1](docs/specs/EVENT_DATABASE_SPEC.md)
- [遊戲企劃](docs/plans/PLAN_GAME_DESIGN.md) · [歷史資料](docs/plans/PLAN_HISTORY_DATA.md) · [第零階段](docs/plans/PLAN_PHASE_ZERO.md) · [第一階段](docs/plans/PLAN_PHASE_ONE.md) 均為原提案。歷次設計與審查見[專題索引](docs/archive/PROGRESS_1C.md#歷次專題索引)。
