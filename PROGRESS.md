# 《仕途》開發進度

## 目前檔案架構

- `AGENTS.md` — 儲存庫協作、驗證、提交與文件維護規範。
- [換對話交接](HANDOFF.md) · [已定案設計](DECISIONS.md) · [資料進度](DATA_PROGRESS.md) · [候選接續](COLLECTION.md)
- `data/candidates/`、`data/collection/`、`tools/history/collection.ts` — 主庫候選、順序清單與原子接續點。執行 npm run handoff 查看。
- [README.md](README.md) — 公開網頁、兩封來函及四組生涯試玩、歷史試點、執行指令與本機裁決說明。
- `packages/career/{api,time,family,household,couple}.ts`、`data/scenarios/livelihood.json` — 生涯操作、半月曆、虛構家庭沿革及分帳，金額與年代費率為劇本估算。
- `packages/career/{kin,finance,holdings,enterprise}.ts`、`data/scenarios/holdings.json` — 親屬自主成家與知情、收付款、投資估值、資產分割、企業經營與利益衝突。
- `packages/career/{deals,dealStatus,autonomy,influence,blocs}.ts` — 多方往來、自治接洽、實際干預與迴避、集團承諾及反映。
- `packages/career/events.ts`、`officials/model.ts` — 虛構事件、知情與案卷授權、在職及任用狀態、到期排程。
- `packages/career/{cases,detection,regimes,evidence,receiptLedger}.ts`、`data/scenarios/regimes.json` — 案源、移送、調查、取證與個人卷宗。[制度來源和待核範圍](DISCIPLINE_SOURCES.md)。
- `packages/career/{defense,justice,adjudication,sanctions,remedies,judiciary,sentencing,mortality,trial}.ts` — 申辯、處分、司法、執行與重案試玩。[刑事與救濟轉錄](JUSTICE_SOURCES.md)及[量刑窗口](data/scenarios/sentencing.json)。
- `packages/career/{inspectionCareer,taskforce,oversight,caseNetwork,visit,mirror}.ts`、`data/scenarios/inspectionCareer.json` — 紀檢分工與專業生涯、逐案委派、會商、巡視及同一案卷的多角色試玩。
- `packages/career/{separation,vitality,legacy,ventures,mortality,estate,aftercare,biography}.ts` — 退離、健康、故舊、下海、死亡、繼承、關聯案件續核與傳記。參數見 `data/scenarios/{vitality,ventures}.json`。
- `packages/career/{orders,orderScope,interests,proceeds,finality}.ts` — 七領域委託、知情與關聯、按款對帳、同款跨卷核對。驗收工具與指令見[1C 整合驗收](CAREER_1C_VALIDATION.md)。
- `packages/career/officials.ts`、`officials/`、`society.ts` — 虛構職位、前史、接班匹配、任職、意向、家庭及地方結算。
- `packages/career/history.ts`、`data/scenarios/careerHistory.json` — 開局保留席位、分省報刊及見報日。
- `packages/career/council.ts`、`apps/preview/career/Council.tsx` — 幹部管理權、會前協調、表決、任用回訪、上級干預及議事簿。
- `packages/career/{scenes,reviewScenario,voices}.ts`、`data/scenarios/careerScenes.json` — 1995 年的接任、補件、施政及人事情境，保留原任家庭前史。
- `packages/career/officials/review.ts`、`network.ts`、`directory.ts`、`approach.ts` — 考察補件、雙向往來、承諾及有來源的局部情報。
- `packages/career/{works,leadership,workRisk}.ts`、`data/scenarios/works.json`、`apps/preview/career/Regional.tsx` — 地方自治、重大卷宗、交接與責任。
- `packages/career/policy.ts`、`data/scenarios/policy.json` — 自主施政、班子議事、任期目標及交接驗收。
- `packages/career/{game,life,service,view,commitments,commitmentTime}.ts`、`data/scenarios/portfolios.json` — 兩代報到、施政、考察與家庭選擇，過濾玩家能見的狀態。
- `apps/preview/career/`、`careerClient.ts`、`careerWorker.ts`、`snapshotWorker.ts` — 皖閩篇頁面、本機推演與快照壓縮。
- [1AB.4.1 驗收紀錄](REVIEW_1AB_4.md#五修正版驗證) · [試玩步驟](README.md#皖閩篇驗收) · `tools/career/` 兩起點長期推演及 Chromium 量測。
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
- `.github/workflows/pages.yml` — 型別檢查、建庫回歸、靜態包檢查、隔離瀏覽器驗證。僅指定版本發布 Pages，線上核對提交、生涯模組版本與快取摘要。字型只發布按需載入的 WOFF2。
- `apps/editor/`、`tools/history/review.ts` — 本機審核、匯入與修訂，OfficeForm 與 offices 在草稿副本查核名額、代理、交接。npm run dev 後開啟 `/apps/editor/`。
- `data/approved/`、`tools/history/` — 版本化事實檔與可重建的 SQLite 工作庫，產物留在本機。
- `data/trial.json`、`packages/domain/report.ts` — 固定試收分母與時段抽核。`node tools/history/audit.ts` 可從本機原文摘段複核。
- `tests/`、`package.json` — Node 24，執行 npm ci、npm run check、npm test、npm run data。
- `PLAN_GAME_DESIGN.md` — 遊戲企劃討論稿，收錄設計方向、首版六個系統、驗收情境與查核來源。
- [0.9 審查與複核](REVIEW_0_9.md) — 以 6b30fad 為準的外部 AI 審查摘要、重現條件、限縮結論及建議驗收。
- [皖閩篇 1A、1B 審查與複核](REVIEW_1AB.md) — 以 fa1cf2b 為準，分列外部 64 局、獨立 96 局、分支實驗及待修項目。
- [皖閩篇 1AB.2 第二輪審查與複核](REVIEW_1AB_2.md) — 以 05471b4 為準，保留外部 16 項問題、重現方式、分級提拔與同局對照。
- [皖閩篇 1AB.3 第三輪審查與複核](REVIEW_1AB_3.md) — 以 8f9444f 為準，分列玩家試玩、外部 12 項問題、獨立六局與幹部配偶隨遷對照。
- `PLAN_HISTORY_DATA.md` — 歷史資料、名冊試讀、第零階段安排、人物交集、地圖回放及 B 方案的遊戲讀寫規則。
- `PLAN_PHASE_ZERO.md` — 第零階段技術提案，列出資料歸屬、匯入審核、共用查詢、任免分歧、離線存檔、網頁驗收與採集批次。
- [第一階段技術設計討論稿](PLAN_PHASE_ONE.md) — 1A 官場運行與長期接班測試、1B 入仕升遷及家庭收支、1C 紀律銜接。
- `PROGRESS.md` — 跨對話交接、目前狀態與活躍文件導航。

## 已完成功能

- 《仕途》企劃討論稿已更新至 0.9。只做歷史劇本，保留 1991 年並加入改革開放初期。歷史分歧採 B 方案，重大歷史人事只有受玩家直接或間接影響才可能改變。正式換屆及屆中出缺都可依資格競逐，玩家提拔的幹部也能間接改變人選，只重算受影響的後續。登頂後採 C 方案，繼續執政並面對連任、權力重組、接班與晚年健康。
- 已確認先做第零階段的歷史資料管理系統，歷屆中央委員與中央候補委員全部收錄，入選者回溯基層履歷。已比對正定任職與改隸、部分中央名單轉錄及一次遞補。第五至二十屆大會選出約 4,410 人次，屬工作量估算，尚未逐人核定。
- 管理端納入歷史地圖、人物關係、歷屆領導班子與時間軸回放。共事不能證明同派，史料和本局反應分存。已比較 1996、1997 年豐都縣的名錄與調整批覆轉錄。
- 已確認席位待查與空缺分開、劇本推定日期隨版本固定、地方施政效果跨年累積。史料截止日後按本局制度與履歷繼續到生涯結束。系統建置期間生涯改版可重開，不要求[跨版存檔相容](DECISIONS.md#皖閩篇首輪複核後)。
- 0.1～0.5 完成史料重建、候選匯入、人工核定、衝突與撤回、公開欄位及離線查閱。試點核兩組改隸、兩屆 752 人次、3 筆遞補、16 個史料事件。30 人早年試收仍有 110 筆缺月及 1 人缺早年來源，二手彙編待複核。
- 0.6～0.7 已驗席次、兼任、設撤、授權、同日交接、十年提拔及兩局重播。共事不推定派系，未載明職權不得擅補。可用 `npm run handoff` 比對核定資料版 `85b41e61c979` 及 pilot-07 交接。
- 0.8～0.9 雙開局有 39 則報刊索引，鳳陽短篇可處理汛情、交接和原簽責任。保留[第三批驗收](README.md#第三批驗收)與萬人二十萬段任期量測。世界版 `d9c361537685a23d`，舊資料與新局隔離。
- 確認第一階段的遊戲重心、半月節奏、首個可玩版本範圍 B 及四批兩次人工驗收。審查與修復範圍見 [0.9 複驗](REVIEW_0_9.md#皖閩篇複驗)。
- 已確認[試點、家庭財務及其他官員的生涯](DECISIONS.md#1a-與-1b-的試點和家庭)。安徽與福建跨省交流，配偶保有獨立財產與意願並共同負擔部分家計。虛構官員持續生活，按互動程度保留不同深度的細節。

- 1A、1B 首輪完成。家庭按人員編號持續結算，五十年對照、異地分居及房貸測試見 [家庭測試](tests/household.test.ts)。

- [生涯存檔測試](tests/browser/storage.spec.ts)涵蓋每局最新決定前備份、手動分支、容量不足、分頁競寫、異常資料及保留舊版。獨立於鳳陽 0.9 的資料庫。
- 1A 查閱回歸已核正定交接年、交集查詢未來任期、同日處理、名額與裁決失敗清理。支援繁簡搜尋、福建相鄰駐地放大、依資料選年、唯讀索引和缺樣本提示。原世界版未變。
- 報刊與名冊按當選事件、名額和出處查詢，新屆次以隔離樣本測試，沒有擴大核定名單。鳳陽案另顯原件、補件與現行工日，指定年月可改用選單，0.9 儲存規則保留。
- 1A 已接入 [官場引擎](packages/career/officials.ts)、[世界結算](packages/career/society.ts)與[開局依賴](data/scenarios/dependencies.json)。安徽、福建共 6 地市、18 縣與省直機關，首輪 1,278 席另加玩家報到員額。按任期推演新進、考察、輪崗、跨省與退休。用 `npm run career:verify -- 100 --detail` 分別推演 56 年、50 年。
- 1B 皖閩篇 `1AB.1` 已接入 20 組地方決策、見習與定職、調任和回任、班子互動、推薦、家庭與退休交接。上限正廳級。79 項 Vitest、23 項 Playwright、型別及建置驗證通過。兩年代共 200 局無玩家推演，113 局曾有滿一年空缺，期末剩 3 局 4 席，延長推演後均補實。
- 已整理[皖閩篇首輪審查](REVIEW_1AB.md)。逐筆比對 792 次正式競逐與實際任期，初排第一的 665 次全部獲任。餘項與初版數據保留供後續比較。
- 1AB.2 共用任期職權與開局核對。1,707 個模擬席另加報到席，含 361 個黨務席。1979、1991 可選難度、去向、幹部配偶。考察會再核實原卷、歷練及具名推薦。年度選派依同地同級比較，進修按實際投入的時段認列。雙方扶養、分帳、重組家庭及家庭安排按月結算。舊局可匯出，遊玩須新開。
- 施政擴為 45 份卷宗及 16 項可選議題，依權限送核、議決和交接。加入局部關係圖、探詢、承諾、協辦、公開支持與跟隨調任。新增考察、議事與雙職家庭試玩，從正式指令重建。
- 型別、靜態建置、104 項 Vitest、25 項 Playwright、兩年代各 100 組自治接班驗證及 10 組壓力測試完成。共 28 組常態局曾出現滿一年空缺，至期末均已補實。年度快照先回傳畫面再壓縮，與決定前檔共用。

- [1AB.2 發布驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52458410782)通過。[策略複驗](CAREER_DEEP_VALIDATION.md)涵蓋 96 局、12 局留任對照及 6 局不同背景與難度。1,385 次接受競逐，初排第一有 143 次未獲任，第二、三名合計 67 次獲任。
- 已整理[第二輪複核](REVIEW_1AB_2.md)。已婚黨員調研選甲，標準與寫實各 9／12 局正廳。標準停用玩家異地補抽後為 11／12 局。另一項逐案擴查中，32 次廳級提拔的單人入圍由 5 次降至 1 次，玩家初排第一由 21 次降至 20 次。兩項均為獨立試算，未改動遊戲。

- 1AB.3 先修家庭、推薦、施政與職權，加入三檔競爭、年度培養、落選回饋及履歷證據。三方互援、政治請託與履約會影響議事。官員自行協調，玩家按職權提議及表態。任免議事與施政議案分開結算。
- [1AB.3 試玩](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)新增六段接任情境，舊版三段試玩與兩年代借調仍可用。同版讀取、備份、匯出重播，1AB.1／1AB.2 舊檔只供匯出。
- 1AB.3 本機型別、建置、交接、130 項 Vitest 及 27 項 Playwright 通過。完成兩年代共 8 局自治、10 局壓測與 48 局生涯。上輪 12 組標準調研重跑由 9 局正廳改為 4 局，均在 1979 開局。1991 年高階入圍時點和主官僵持的自然發生率仍待觀察。
- 1979 標準局在本機 Chromium 實點至退休。113 次推進含 35 次跨年，最慢 937.9 毫秒。另有 214 次決定，沒有操作達 3 秒。詳見[回合量測](CAREER_COUNCIL_VALIDATION.md#回合與存檔)。
- 1AB.4 依[第三輪複核](REVIEW_1AB_3.md)修正委託提名、暫緩分歧、接任家庭、雙向履約及跨頁承諾。加入人事分類、引薦、改投與消息來源。離線頁面重新連線時核對版本。
- 45 份日常案、16 個重大主題接上 26 個地方的八項指標與自治。可依職權查核、親辦、委派、調整預算，交接後仍按分工追責。半月三格改用不同耗能，增加過勞與休養。
- 雙職家庭可商議本人回調、配偶平調、第三地、辭職交接與再就業。退休居所另議。升學、分居與照護要分配時間。1AB.1～1AB.3 舊檔仍可匯出。

- 1AB.4 本機 157 項 Vitest、兩開局六局生涯、兩局自然自治及十局壓力測試已通過。六局各有 25 件日常案及 12 件不同的重大案。1991 年三種策略都止於副廳，同一種子無法據此評估升遷難度。集中退休並停招時 1991 路線出現五次供應警報，期末沒有空缺滿一年。見[本版實測](CAREER_LOCAL_VALIDATION.md)。
- 1AB.4 的 1979 年標準局在 Chromium 實點到退休，726 次操作最慢 1.39 秒，沒有操作達三秒。高階任職時人事議事偏多。1991 年調任試玩建局 7.44 秒，同分頁匯入退休紀錄重播 12.49 秒，詳見[回合與存讀](CAREER_LOCAL_VALIDATION.md#瀏覽器存讀與容量)。

- [第四輪複核](REVIEW_1AB_4.md)已整理 1AB.4 外部十項問題、兩項新增缺陷、受控反證及正常遊玩結果。修正前確認休養會重扣健康、請益後能透支提案精力，雙向資格已有辭職保護。
- 1AB.4.1 來文顯示與送件重驗資源、時段及職權。重大卷宗保留收件原件，核實後同案續辦。修正休養、當期職稱、配偶離職到齡、搬家試算、日期換行和策略模擬。生涯請另開新局，舊局可匯出。
- 1AB.4.1 本機 167 項 Vitest、31 項 Chromium、八局種子 914 生涯、兩局自治與兩局集中退休停招驗證通過。1991 年停招仍有五次供應警報，期末均無缺員滿一年。詳見[修正及實測](REVIEW_1AB_4.md#五修正版驗證)。
- [1AB.4.1 發布驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52548744081)已核對。程式提交 `f524cba` 通過 167 項 Vitest、31 項 Playwright，Pages 部署及線上版本核對成功。交接時以 Node.js 24.22.3 重跑資料交接、型別檢查、Vitest、靜態建置與 Chromium，兩套測試全數通過。未重測整局回合耗時。
- 1AB.4.1 交接複核補充「接過前任的帳本」對照。種子 323，1995 年 8 月上半月簽收後直接委派水利科員韓志波，推進半月後從同一份狀態分支，只改警報處置，後續選首個可用選項。調用預備費、開備用泄洪口分別於 1996 年 7 月、10 月驗收通過。召集協調、維持原定期限均於 7 月未達標，前者免負失察責任，後者記警報未處置、負監督責任。這是[工程考察](packages/career/works.ts)的單一情境，尚無紀律裁決。
- 1C.1 開工已從 `85996b7` 核對 main，重跑交接、型別、167 項 Vitest、建置與 31 項 Playwright，全部通過。Pages 改由 main 的指定提交或手動執行發布，日常程式推送繼續自動驗證。
- 1C.1 已分開角色知情、授權、事件、任期、任用和履職，串接家庭憑據、日曆期限及自治排程。支援擴區與分包重建，核定內容不變。本機交接、型別、188 項 Vitest、建置、31 項 Playwright 與發布核對程式通過。
- 1C.2 親屬與分戶帳接上以分計價的收付、房車、投資、家族企業和退出分配。對照醫療支出三種來源，核對本人何時得知及另行退款。兩筆獨立財產依各自權屬顯示。本機交接、型別、212 項 Vitest、建置、32 項 Playwright 與發布核對程式通過。
- 1C.3 已串接工程、資源與人事利益，區分家屬私下受益、本人知情、承諾、迴避與實際處置。調整試玩前史並驗證兩個正常起點。交接、型別、237 項 Vitest、建置、33 項 Playwright 及本機發布核對通過。
- 1C.4 完成按年代轉辦、逐筆入卷、調查、揭露及補核。[同一事件的難度配對與來源限制](HANDOFF.md#1c-里程碑與並行分工)已記錄。交接、型別、287 項 Vitest、建置、34 項 Playwright 和本機發布核對通過。
- 1C.5 完成[逐人申辯、處分、救濟及司法](tests/justice.test.ts)，可從七個程序節點試玩同一重案。交接、型別、352 項 Vitest、建置、35 項 Playwright 和本機發布核對通過。
- 1C.6 完成[紀檢監察任職、辦案、巡視與同案分工](tests/oversight.test.ts)。交接、型別、406 項 Vitest、建置、36 項 Playwright 和本機發布核對通過。
- 1C.7 完成[退離與晚年](LIFE_SOURCES.md)、經商、健康、家族及[人生傳記](tests/biography.test.ts)。交接、型別、489 項 Vitest、建置、38 項 Playwright 和本機發布核對通過。
- 1C.8 完成[整合與試玩入口](CAREER_1C_VALIDATION.md)。七項委託、案件回溯及分工、分包與離線存讀接通。補核代理撤銷及司法管轄，生活紀事分開日常與長程快轉。另補拘束下的照護與分帳、配偶進修、停復職和年度通知。交接、型別、629 項 Vitest、建置、49 項 Playwright 和本機發布核對通過。
## 進行中與待辦事項
**[1C.8.6 收尾修正](DECISIONS.md#1c86-收尾修正)**　履約與迴避、手機排程、收付及文稿校驗完成。[C 83aa1ef](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52994192642) 通過 845 項 Vitest、79 項 Playwright 及線上核對，已集中部署至 [GitHub Pages](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1979)。B 批舊測試誤判滑入動畫，僅修正測試後 [dac5360](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52995994146) 全數通過，未再部署。見[外審複核與各批紀錄](HANDOFF.md#1c86-開發與驗證)。1C 本輪收尾，待玩家驗收。
**[1C.8.5 決策文字與方案比較](DECISIONS.md#1c85-決策文字與方案比較)**　A 已擴充[正式文稿與批量規格](EVENT_DATABASE_SPEC.md)、`api.ts`、`eventBook.ts`、`eventText.ts` 和選項呈現。B 已統一 45 案 135 個施政方案、班子提案、工程、巡視整改的條件及財力結算，保留行動敘事。C 已核對家計、晚年、請託、人情、議事和案件，區分當下收付、預估與後續辦理。D 已整合[桌機與手機比較](CAREER_1C_VALIDATION.md#1c85-試玩順序)。四批驗證均通過，僅 [D 575dce3](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52972623967) 集中部署，837 項 Vitest、75 項 Playwright 與公開站核對通過。待玩家驗收。見[各批紀錄](HANDOFF.md#1c85-開發與驗證)。
**[1C.8.4 四批安排](DECISIONS.md#1c84-事件文稿與辦公桌)**　A 已建立[事件文稿規格與批量指令](EVENT_DATABASE_SPEC.md)、`eventBook.json`、`packages/career/{eventTypes,eventBook,eventText}.ts`，支援四種格式、59 類來文、角色及行動驗證。B 已接入 59 類來文、64 份文稿，45 份施政卷宗及 24 份專項工作保留原順序改用具名欄位。C 已共用決策版面，桌機雙欄展開、手機先看重點。一般提醒移至推進之後，無待辦隱藏。D 已補匯入選文、同案兩身分、存讀與跨裝置驗證，見[試玩順序](CAREER_1C_VALIDATION.md#1c84-試玩順序)及[四批紀錄](HANDOFF.md#1c84-開發與驗證)。[D 0b7ca5a](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52951671198) 已通過 827 項 Vitest、73 項 Playwright、建置及線上核對，集中發布至 [GitHub Pages](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)，待玩家驗收。請另開新局，舊檔可匯出。
**[1C.8.3 承諾、請託與履約](DECISIONS.md#1c83-承諾請託與履約)**　第一批處理人情履約、時段分配與公務交接。見 `assignments.ts`、`data/scenarios/assignments.json`、`Schedule.tsx`。第二批串接往來簿、原案與人物，分列辦理窗口及收付。第三批整合議事交換、同案衝突與結算回執，建立跨系統索引及快轉停點。第四批接入辦公桌、手機與原件操作。見 [四條試玩路線](CAREER_1C_VALIDATION.md#1c83-試玩順序)及 [分批驗證](HANDOFF.md#1c83-開發與驗證)。單步推進保留原匯出格式。[aed14c2](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52917375611) 通過 792 項 Vitest、72 項 Playwright、建置與線上核對。已部署至 [GitHub Pages](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)。舊局可匯出，新版另開新局。
**1C.8.2 四批已集中發布。** [58d8d1c 驗證與發布](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52792569857)通過 768 項 Vitest、68 項 Playwright 及線上核對。[情境試玩](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)或[一般報到](https://reymnbvv-crypto.github.io/RedLadder/#career)均可進入。[試玩順序](CAREER_1C_VALIDATION.md#1c82-試玩順序)、[四批安排](DECISIONS.md#1c82-四批安排)、[開發紀錄](HANDOFF.md#1c82-開發與驗證)、[外審複核](HANDOFF.md#1c81-外部審查複核)、[紀檢與自治長局](CAREER_1C_SAMPLES.md#1c82-專項核對)。任前迴避、退離往來、紀檢協查、手機卷宗及救濟已調整。舊檔可獨立匯出，新版另開新局。[跨三年容許十秒](DECISIONS.md#等待時間)。

1. [雙局推演](https://reymnbvv-crypto.github.io/RedLadder/#replay)和[班子職權](https://reymnbvv-crypto.github.io/RedLadder/#team)已由 GitHub Actions 發布。[0.7 首次線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52328420806)已通過。待使用者驗收，最新提交和資料摘要以網站頁尾及部署紀錄為準。正定 1983 年轉職月、改隸實際交接日及代碼歧異待複核。
2. 待逐職核對屆中補選、遞補與任命規則，正式玩法改版時補做相容測試。修憲議題範圍另議。
3. 兩開局按報刊索引提供時代背景。全國歷史行政區、精確機構交接、紙本文獻、特殊地區與實名高層任免仍待查證及設計。
4. [1C 集中驗收](CAREER_1C_VALIDATION.md)與[1AB.4.1 對照](CAREER_LOCAL_VALIDATION.md)均保留。1D 接續完整生涯、省部級、中央交流及高層路徑，合併檢視升遷、精力、調研、家計、議事、派系與自治官員的平衡。正常生涯死刑可達性留到 1D。
5. 第三批[鳳陽水渠案](https://reymnbvv-crypto.github.io/RedLadder/#play)與[運行驗證](https://reymnbvv-crypto.github.io/RedLadder/#play/checks)保留為試點。按[複核清單](REVIEW_0_9.md)追蹤 1A、1B。大規模史料收集及持續採集留到第一個可玩版本完成後另議。

## 活躍文件導航
- [1C.8.6 試玩順序](CAREER_1C_VALIDATION.md#1c86-試玩順序) · [1C.8.6 共識](DECISIONS.md#1c86-收尾修正) · [決策文字與方案比較](DECISIONS.md#1c85-決策文字與方案比較) · [事件文稿規格](EVENT_DATABASE_SPEC.md) · [1C.8.4 四批](DECISIONS.md#1c84-事件文稿與辦公桌)
- [1C.8.2 四批安排](DECISIONS.md#1c82-四批安排) · [1C.8.1 兩階段更新計畫](HANDOFF.md#1c81-兩階段更新計畫) · [1C.8.1 外審複核](HANDOFF.md#1c81-外部審查複核) · [十八項共識](DECISIONS.md#1c81-修正範圍) · [手機操作複核](HANDOFF.md#1c81-手機操作複核) · [大案運算及操作負擔](HANDOFF.md#1c81-大案與操作負擔) · [金額與重案對照](HANDOFF.md#1c81-金額與重案對照) · [1C.8 第一輪審查與獨立複核](REVIEW_1C.md) · [十局選項複核與敘事試點提案](HANDOFF.md#敘事與重玩試點)
- [1C 集中試玩及驗收](CAREER_1C_VALIDATION.md) · [200 局及 66 局對照](CAREER_1C_SAMPLES.md#1c81-原清單重測) · [等待時間與存讀](CAREER_1C_PERFORMANCE.md#1c81-生涯與集中事件) · [1D 平衡基準](CAREER_1C_SAMPLES.md#交給-1d-的平衡基準)
- [歷代監督制度與辦案來源](DISCIPLINE_SOURCES.md) · [退離、待遇及人生模型](LIFE_SOURCES.md) · [1C 分批證據與限制](HANDOFF.md#1c-里程碑與並行分工)

- [1C 正式計畫與六輪共識](DECISIONS.md#1c-正式開發計畫) · [第六輪七項選擇](DECISIONS.md#1c-整合與交付) · [難度與案件發現強度 B](DECISIONS.md#難度與貪腐風險) · [開工前核對](HANDOFF.md#1c-開工前核對)
- [1C 持續開發與里程碑](DECISIONS.md#1c-持續開發與里程碑) · [八批並行分工及驗證紀錄](HANDOFF.md#1c-里程碑與並行分工)
- [八個開發批次](DECISIONS.md#八個開發批次) · [跨批驗收標準](DECISIONS.md#跨批驗收標準) · [等待時間](DECISIONS.md#等待時間) · [集中試玩與交接](DECISIONS.md#集中驗收與交接)
- [1C 第五輪六項共識、鏡像架構及死刑](DECISIONS.md#1c-晚年人生與鏡像架構) · [刑事制度複核、1AB.4.1 量測與整合複核](HANDOFF.md#1c-整合複核)
- [1C 第四輪五項共識](DECISIONS.md#1c-紀檢監察仕途) · [同案視角、離職與人生結局複核](HANDOFF.md#1c-同案視角與人生結局複核) · [原企劃的三份評語](PLAN_GAME_DESIGN.md#s6-退休落馬與人生傳記)
- [1C 第三輪五項共識](DECISIONS.md#1c-調查與落馬) · [紀檢監察職務與辦案權限複核](HANDOFF.md#1c-紀檢監察職務與辦案權限複核)
- [1C 首輪三項共識](DECISIONS.md#1c-利益往來與家庭財產) · [第二輪四項共識](DECISIONS.md#1c-家族財富與政治利益) · [紀律制度與案例複核](HANDOFF.md#1c-紀律制度與案例複核) · [資料介面複核與合成測試限制](HANDOFF.md#1c-資料介面複核)
- [1C 與 1D 最新範圍](DECISIONS.md#1c-與-1d-討論範圍) · [六大系統](PLAN_GAME_DESIGN.md#07-第一版六個系統) · [家庭財務與紀律線索](PLAN_PHASE_ONE.md#06-家庭財務與紀律線索)
- [1AB.4.1 修正版驗證](REVIEW_1AB_4.md#五修正版驗證) · [處理口徑](DECISIONS.md#皖閩篇第四輪複核後) · [1AB.4 審查與獨立複核](REVIEW_1AB_4.md) · [重現條件](REVIEW_1AB_4.md#三可重現的例子)

- [1AB.4 實測與限制](CAREER_LOCAL_VALIDATION.md) · [1AB.4 開發計畫與驗收標準](DECISIONS.md#皖閩篇為官一方) · [一次驗收順序](DECISIONS.md#一次驗收的試玩順序)
- [1AB.3 審查、複核與玩家體驗](REVIEW_1AB_3.md) · [隨遷對照](REVIEW_1AB_3.md#1991-年的隨遷複核) · [六局對照](REVIEW_1AB_3.md#三獨立六局對照) · [議事與接任錯誤](REVIEW_1AB_3.md#四外部-p0-逐項複核) · [討論範圍](DECISIONS.md#皖閩篇第三輪複核後)
- [1AB.3 實測](CAREER_COUNCIL_VALIDATION.md) · [人事風雲共識](DECISIONS.md#皖閩篇人事風雲) · [一次驗收](README.md#皖閩篇驗收)
- [1AB.2 第二輪審查與複核](REVIEW_1AB_2.md) · [升遷與難度對照](REVIEW_1AB_2.md#三升遷與難度p1-1) · [互援與施政](REVIEW_1AB_2.md#四人際與施政) · [1AB.3 討論範圍與回合等待時間](DECISIONS.md#皖閩篇第二輪複核後)
- [皖閩篇審查與複核](REVIEW_1AB.md) · [獨立生涯對照](REVIEW_1AB.md#二獨立生涯對照) · [深化版驗收及效能](CAREER_DEEP_VALIDATION.md) · [首輪基準](CAREER_VALIDATION.md) · [深化修正版討論稿](PLAN_PHASE_ONE.md#08-皖閩篇深化修正版討論稿)
- [難度、家庭與本局派系](PLAN_PHASE_ONE.md#09-難度家庭與本局派系) · [考察與難度共識](DECISIONS.md#深化版的考察與難度) · [派系與婚姻共識](DECISIONS.md#深化版的派系與婚姻) · [職權與施政範圍](PLAN_PHASE_ONE.md#10-黨政職權與施政範圍) · [深化版試玩](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)
- [《仕途》遊戲企劃書](PLAN_GAME_DESIGN.md) · [四批驗收](PLAN_GAME_DESIGN.md#第零階段與第一階段) · [0.9 審查紀錄](REVIEW_0_9.md)
- [1A、1B 試點共識](DECISIONS.md#1a-與-1b-的試點和家庭) · [1A 共用世界](PLAN_PHASE_ONE.md#02-1a-共用的世界與日程) · [開局履歷](PLAN_PHASE_ONE.md#03-官員的第一份履歷從哪裡來) · [長期接班](PLAN_PHASE_ONE.md#04-官場如何連續運作五十年) · [1B 仕途](PLAN_PHASE_ONE.md#05-1b-怎麼讓玩家參與) · [金錢與調查](PLAN_PHASE_ONE.md#06-家庭財務與紀律線索)
- [第零階段技術設計](PLAN_PHASE_ZERO.md) · [資料結構與時間](PLAN_PHASE_ZERO.md#02-資料結構與時間) · [遊戲讀取](PLAN_PHASE_ZERO.md#05-發布與遊戲讀取) · [十年提拔案例](PLAN_PHASE_ZERO.md#十年後的屆中任命) · [九步自動驗證](PLAN_PHASE_ZERO.md#08-交付與驗收)
- [手動驗收與網頁部署](PLAN_PHASE_ZERO.md#09-手動驗收與網頁部署) · [全量採集與持續模式](PLAN_PHASE_ZERO.md#10-全量採集與持續模式)
- [歷史資料與運行設計](PLAN_HISTORY_DATA.md) · [正定案例](PLAN_HISTORY_DATA.md#02-正定縣的兩條時間線) · [資料驗收](PLAN_HISTORY_DATA.md#05-第一批驗收)
- [歷屆名冊與遞補案例](PLAN_HISTORY_DATA.md#07-歷屆中央委員與候補委員) · [第零階段開發安排](PLAN_HISTORY_DATA.md#08-第零階段與歷史資料管理系統) · [自動化與額度](PLAN_HISTORY_DATA.md#自動化與額度)
- [人物交集與本局派系](PLAN_HISTORY_DATA.md#09-人物交集與本局派系) · [歷史地圖、領導班子與時間軸](PLAN_HISTORY_DATA.md#10-歷史地圖與時間軸)
- [B 方案與遊戲讀寫規則](PLAN_HISTORY_DATA.md#11-b-方案與遊戲讀寫規則) · [第零階段讀寫測例](PLAN_HISTORY_DATA.md#第零階段要先試清楚的情況) · [已確認的運行規則](PLAN_HISTORY_DATA.md#已確認的運行規則)
- [歷史劇本與 B 方案](PLAN_GAME_DESIGN.md#03-歷史劇本與隨機人物) · [退休與換屆](PLAN_GAME_DESIGN.md#05-退休與換屆) · [登頂與修憲提案](PLAN_GAME_DESIGN.md#06-最高領導人)
- [第一版六個系統](PLAN_GAME_DESIGN.md#07-第一版六個系統) · [開發與驗收提案](PLAN_GAME_DESIGN.md#10-版本與驗收) · [下一輪討論](PLAN_GAME_DESIGN.md#11-下一輪討論)
