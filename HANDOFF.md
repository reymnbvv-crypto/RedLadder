# 《仕途》跨對話交接

## 新對話從這裡接續

[文件索引](docs/README.md) · [歷次進度](docs/archive/PROGRESS_1C.md) · [1C 分批交付與審查](docs/archive/HANDOFF_1C.md)

依序讀 [AGENTS.md](AGENTS.md)、[PROGRESS.md](PROGRESS.md)、本頁、[設計決定](DECISIONS.md#1f-家庭經濟與貪腐查處)、[文件索引](docs/README.md)、[事件規範](docs/specs/README.md)及[1F 整合驗收](docs/validation/CAREER_1F_SAMPLES.md)。依使用者最新決定與[目前待辦](PROGRESS.md#進行中與待辦事項)接續。

## 1F 第一批

[共識](DECISIONS.md#1f-家庭經濟與貪腐查處) · [家計參考](DECISIONS.md#家計參考) · [定向驗收](docs/validation/CAREER_1F_VALIDATION.md) · [交叉審查](docs/reviews/REVIEW_1F.md) · [操作](README.md#家庭帳怎麼看)

第一批 1F.1～1F.5 已在 1E.8 上完成。自動月結按年代、地區及家庭狀態計算。住房及房貸、子女教育和成年支援、父母醫療與照護、家庭用度及調任比較均接入既有資產、收付和日程。舊檔可辨識及匯出，1F.5 另開新局。

| main | 核對結果 |
| --- | --- |
| [計畫 754f064](https://github.com/reymnbvv-crypto/RedLadder/commit/754f064ceb0e678a2c235a536e6085c21e93aa8) | [資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53272672044)及[主線驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53272672336)通過。 |
| [1F.1 7ee2282](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53273121621) · [1F.2 b33a1da](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53274159820) · [1F.3 47bc2d2](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53274331240) · [1F.4 7526345](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53274495872) | 本機分層通過。四次完整回歸均有失敗，未部署。原因及處理見[固定前史與重播](docs/validation/CAREER_1F_VALIDATION.md#第一批主線回歸修正)。 |
| [集中修正 f153b75](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53275355550) | 1,395 項 Vitest 通過，98 項 Chromium 通過，3 項因舊試玩前提失效而失敗，未部署。 |
| [首次嘗試發布 cfc41b7](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53275744926) | 1,404 項 Vitest 通過。三個瀏覽器情境與修正批相同，核對原有貸款本金、未成年子女與失能待辦後更新。未部署。 |
| [1F.5 f990adf](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53277809621) | 1,404 項 Vitest、101 項 Chromium、建置與部署通過。[公開站核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53277809621/job/164997507252)通過，含 6 項實際操作。 |

只在最後集中發布。純驗證推送依提交分組，手動與正式發布仍共用原分支鎖。固定接任題的舊醫療帳只用在接手前。兩年代固定回歸依新家庭負擔更新，沒有調整升遷、接洽或紀檢機率。早期及部分中階家庭的月結餘高於參考區間，保留至第三批觀察。兩年代 16 局正式長局見[第三批](#1f-第三批)。

## 1F 第二批

[監督參數](DECISIONS.md#1f-監督參數) · [兩項驗收](docs/validation/CAREER_1F_VALIDATION.md#1f6-一般監督) · [獨立審查與修正](docs/reviews/REVIEW_1F.md#1f6-一般監督) · [操作說明](README.md#線索與查證)

維持原有邀約、談判、主動接洽與履約規則。1F.6 將普通發現改為同一人十二個月共用一次風險，當期、一年、三年按同一抽樣值分段核對，跟進只看送達的線索。巡視及有管轄的定向核查另計。失約可能引起具名反映，已正式送達的反映、移送、自報或事故仍須辦理。

1F.7 將實交原件和線索分開，按來源分別查收付、職權、約定和證言。家屬受益須另查本人知情，查實部分按單據列計。重查須有補件、授權或實質進展才可能多取得材料。原件、申辯和前次處理均可續核。一般機會、正式收件、跟進、取得、查實及處分分開解讀。

| main | 核對結果 |
| --- | --- |
| [1F.6 62f19c2](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53291082623) | Vitest 1,411 項通過、4 項失敗。兩個舊名冊的職缺變動，兩項司法測例依賴普通抽查。[原因與複驗](docs/validation/CAREER_1F_VALIDATION.md#1f6-主線回歸) |
| [1F.6 c5852ae](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53292386171) | 已核對同種子履歷及兩次審計送件。1,415 項 Vitest、101 項 Chromium、型別與建置通過，略過部署和線上核對。 |
| [1F.7 d277221](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53292591192) | 1,428 項 Vitest、101 項 Chromium、型別與建置通過，略過部署和線上核對。 |

第二批未部署，未執行正式長局。正式長局與公開站操作由[第三批](#1f-第三批)集中核對。既有名冊重播與定向測例不能用來估算玩家落馬率。

## 1F 第三批

[正式 16 局](docs/validation/CAREER_1F_SAMPLES.md) · [原始指令及結果](docs/validation/CAREER_1F.json) · [受控對照](docs/validation/CAREER_1F_CONTROLS.md) · [獨立審查](docs/reviews/REVIEW_1F.md#1f8-整合審查) · [本機驗收](docs/validation/CAREER_1F_VALIDATION.md#1f8-整合驗收)

1F.8 以 5682fed 為基礎，1979、1991 年各八局，共 24,744 筆指令。兩個清廉普通戶都能在退休前還完房貸，但仍發生連續赤字。偶發索求出現已付款未查實、失約未得款，長期及大額策略有部分查實、處分、追繳及未查獲的款項。這批結果不能推算一般玩家落馬率。

集中修正月底復職漏列本人月結，以及統計時誤把配偶析產當作經常支出。三局循原指令續接，兩局以原指令核帳並核對終局，未加開樣本。保留升遷、邀約與查處參數。1F 八項已驗收，臨時計畫的長期內容見[設計決策](DECISIONS.md#1f-家庭經濟與貪腐查處)。不追加長局、非阻斷調校或舊版相容。下一步由使用者決定。

[發布提交 f2206d9](https://github.com/reymnbvv-crypto/RedLadder/commit/f2206d9d0235c4230efdc662178fa25ce34e3e55) 與固定名冊提交 `1b2bd92` 同次推送。[主線驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53299373742/job/165061494469)通過型別檢查、148 檔 1,429 項 Vitest、重新建庫、建置及 101 項 Chromium。[交接查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53299373844)通過。僅集中[部署一次](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53299373742/job/165066479177)。

[公開站核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53299373742/job/165066559899)通過，讀回生涯 `1F.8` 及本次發布提交。核對公開首頁、版本檔、離線快取、生涯背景程式、世界及史料分包，7 項 Chromium 實測涵蓋半月日程與存讀、離線重載、手機家計與重播、兩年代報到、委託及紀檢分工與收權。其後只回寫交接與進度，沒有再次部署。

## 半月日程與施政結算

**1E.8**　[接洽決定](DECISIONS.md#手動接洽與自動輪替) · [操作說明](README.md#從日常工作到換屆) · [驗收](docs/validation/CAREER_1E_VALIDATION.md#1e8-手動接洽與自動輪替)。[手動接洽](packages/career/game.ts)依本期時段與人物判斷能否再約，[自動接洽](packages/career/network.ts)保留兩個月輪替。人物檔案、家計聚餐與承諾清單共用當期接洽限制。本機通過型別檢查、建置、52 項定向單元測試和 4 項瀏覽器測試。

[發布提交 c02b6d4](https://github.com/reymnbvv-crypto/RedLadder/commit/c02b6d440c17410a040815dae12f344350cd6c89) 已通過[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358430)及[完整驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358372/job/164953467416)，共 1,346 項 Vitest 和 100 項 Chromium。[部署](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358372/job/164958080344)後，[公開站 5 項測試](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358372/job/164958138526)全數通過。1979 暢玩上半月自動請益，下半月可找同一位上級談合作。同一期不能再訪，匯出重播後仍剩兩格且保有原委託。兩年代報到、存讀、離線重載及窄螢幕操作也已核對。

**1E.7**　[四項改善與介面決定](DECISIONS.md#半月日程與日常接洽)分兩批交付。[首批 ca39cb4](https://github.com/reymnbvv-crypto/RedLadder/commit/ca39cb4348ae98bd6b76224ae4924f001e06abac)完成[安排工作](apps/preview/career/Schedule.tsx)、[共用試算](packages/career/timetable.ts)、[實際投入結算](packages/career/policy.ts)、[自動往來](packages/career/network.ts)和[已知職缺委託](packages/career/directory.ts)。[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53245426006)通過。[首批驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53245425894)通過 1,339 項 Vitest、99 項 Chromium，未部署。

第二批完成[本任備忘](packages/career/view.ts)與[辦公桌入口](apps/preview/career/Desk.tsx)。可略過本任提醒，換任再判斷。維持四檔升遷規則。本機通過型別檢查、建置、102 項定向單元測試及 4 項 Chromium 測試，涵蓋手動存讀、推進至下一件事和同版匯出重播。見[兩批審查](docs/reviews/REVIEW_1E.md#1e7-半月日程與日常接洽)及[逐項驗收](docs/validation/CAREER_1E_VALIDATION.md#1e7-半月日程與日常接洽)。

[發布提交 042bb54](https://github.com/reymnbvv-crypto/RedLadder/commit/042bb5454795b002fd74d61c064cd309a5897265) 通過[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384352)及[完整驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384325/job/164894613735)，共 1,343 項 Vitest 和 100 項 Chromium。[部署](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384325/job/164898764450)及[線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384325/job/164898927827)均成功。公開站 5 項 Chromium 測試涵蓋兩年代報到、半月日程與委託重播、存讀、窄螢幕、離線重載與隔離推演。工作區直讀版本檔回覆 HTTP 403，線上版本及實測以 GitHub 執行器直接連線的紀錄為準。

玩家只操作三格日程，腳本仍可用空陣列表示三格同一事務。非班子案不再按 `g.focus` 取得進度。預覽、承諾試算及實辦共用時段分配規則，恢復值屬估算。獨立審查重現連續撤回兩個職缺會重報第一個，已按職缺與原效期分開記憶並加入回歸。

## 1E 第一段交接

一般模式分兩段。第一段 1E.1～1E.3 完成任用、培養、入仕與中央名冊，沿用 1D.8 線上版至第二段集中發布。以下為第一段歷史紀錄，後續見[第二段交接](#1e-第二段交接)及[半月日程與施政結算](#半月日程與施政結算)。

### 已驗證提交

| 批次 | GitHub main 與 Actions | Vitest | Chromium |
| --- | --- | ---: | ---: |
| 四檔、退離與任用 | [a452f75](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53157997793) | 1,264 | 96 |
| 組織培養、實缺與平調 | [9952903](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53160141338) | 1,273 | 96 |
| 入仕、當屆名冊與交職 | [b1f046d](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53161098059) | 1,292 | 98 |

三批以各自通過驗證的提交為準，均略過部署與線上核對。1E.1 初版的到齡重算及 1E.2 初版的原卷格式斷言已修正，失敗紀錄、原因與複驗見[驗收](docs/validation/CAREER_1E_VALIDATION.md)。

## 1E 第二段交接

**1E.4～1E.6 已完成，兩年代完整仕途與公開站均已驗收。** [逐批驗收](docs/validation/CAREER_1E_VALIDATION.md) · [獨立審查](docs/reviews/REVIEW_1E.md) · [外部試玩處理](docs/reviews/REVIEW_1D_8_PLAYTEST.md) · [逐局紀錄與限制](docs/validation/CAREER_1E_SAMPLES.md) · [集中交付](#可以恢復的狀態)

| 批次 | GitHub main 與 Actions | Vitest | Chromium |
| --- | --- | ---: | ---: |
| 1E.4 當屆選任、分職交接 | [d6a8722](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53165832640) | 1,310 | 98 |
| 1E.5 執政、連讀、修憲與交班 | [846b2c5](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53167067969) | 1,325 | 98 通過，1 失敗 |
| 1E.6 提拔、糧案、退款與驗收工具 | [a67cdc1](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53168110558) | 1,327 | 99 |
| 1E.6 隔離推演等待寫入 | [3ee08b5](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53169541112) | 1,327 | 99 |

1E.5 完整驗證發現隔離修憲推演在持有寫入鎖時提早顯示表決結果，立即重新整理可能回到上一步。1E.6 首次整套通過仍保留[失敗原因與針對持鎖的修正](docs/reviews/REVIEW_1E.md#隔離推演重新整理)。普通生涯的 Worker 未變。

### 同一世界的接續規則

1. **人與時間。** 沿用[普通生涯](packages/career/game.ts)的 `g.w`、`w.player` 和 `w.people[id]`。每期半個月，`w.t` 從 1979 年第 0 期開始，1991 年第 300 期報到。中央委員任期用 `fromDay/toDay`，高層任期用公曆 `from/to`，均於起日生效、迄日失效。程序按實際日期查核，普通回合按期末結算。勿切換到獨立情境、替換人物、跳過中間年份或重建官場。
2. **同屆名冊。** [中央選任](packages/career/officials/congress.ts)的 `publicRoster(w)` 供履歷查閱，`currentPrincipals(w,h,day)` 核對當日正式委員、黨權、調查及履職限制。傳入本局人事查核與實際議決日。候補、考察名單及上屆身分都不能當作正式人選。沿用 [1D.7](packages/career/summit.ts) 的逐層資格與程序，勿另選一次中央委員。身分與公職分別核對。
3. **高層任期。** [中央實職](packages/career/officials/centralService.ts)只讀 `w.leadership.terms` 的有效決議，格式沿用 `Summit.terms`。1E.3 的[受控任期](tests/central-service.test.ts)只驗交接。1E.4 由[普通生涯選任](packages/career/centralElection.ts)接入入局、入常、總書記及分職結果，逐項處理拒選、落選、部分交班與續任。[人事日程](packages/career/officials.ts)的 `settleCentralPosts` 在普通退休前交回不相容原職。交職後 `p.seat` 可為空，`p.centralService.former` 僅記前職。當期職權應查 `servingOffice` 和相應任期，不能沿用地方權限。
4. **存檔與實測。** 保留[同版重播、版本辨識與舊檔匯出](packages/career/storage.ts)。兩年代的基層起點都保留。新起點用 `Setup.entry`，入職前沒有公職前史。1979 年寬鬆市委書記的[受控分支](tests/development.test.ts)在兩次培養性平調後可經競爭升任，沒有使用者原檔可據以判定個案。只暫緩平調與接受平調的結果分開記錄。
5. **執政與交班。** [普通生涯施政](packages/career/centralPolicy.ts)依本局任期及權限處理會商、執行、接班和跨屆回執。查閱可連讀，選擇、簽署、承諾、交接及本人回執仍須停下。卸任後查[餘生](packages/career/legacy.ts)及[傳記](packages/career/biography.ts)，不能用獨立情境取代。
6. **驗收界線。** 1979-1 和 1991-1 都由基層任用、中央選任到總書記、施政、續任、推薦、逐職交班、舊案回查及自然死亡。各在當選前後用同局手動存讀，原指令 907、999 筆重播均與終局世界及傳記相符。[封存資料](docs/validation/CAREER_1E.json)可用[同版指令](docs/validation/CAREER_1E_SAMPLES.md#存讀與重播)核對。正式長局已達上限 16／16，不另抽樣或重開 1D 驗收。
7. **後續觀察。** 四檔採同一積極策略，16 人曾任總書記，15 人續任，不能換算一般玩家登頂率。所有首任均由同屆進入政治局、常委再任總書記，12 人首任未滿 50 歲，8 人一度兼任總理。見[職務組合、精力、自治及家計限制](docs/validation/CAREER_1E_SAMPLES.md#觀察範圍與限制)。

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

- **主庫生涯 1F.8。** [第三批](#1f-第三批)驗收完成，新版請另開新局。保留舊檔辨識、匯出與同版重播。
- **GitHub Pages 現行生涯 1F.8。** [1979 年報到](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1979) · [1991 年報到](https://reymnbvv-crypto.github.io/RedLadder/#career/new/1991) · [公開版本檔](https://reymnbvv-crypto.github.io/RedLadder/version.json) · [試玩步驟](README.md#全國篇試玩) · [完整仕途](docs/validation/CAREER_1E_SAMPLES.md)。舊局可在存檔簿匯出保留，1F.8 另開新局。
- **1F.8 公開版本。** [線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53299373742/job/165066559899)讀回提交 `f2206d9d0235c4230efdc662178fa25ce34e3e55`、世界 `d9c361537685a23d`、資料 `85b41e61c979`。詳見[集中驗收與部署](#1f-第三批)及[16 局觀察](docs/validation/CAREER_1F_SAMPLES.md)。
- **前版 1F.5。** [線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53277809621/job/164997507252)讀回提交 `f990adf290a6d5e37339269424aa094ac24e8d13`、世界 `d9c361537685a23d`、資料 `85b41e61c979`。已比對首頁、版本、離線快取、生涯程式及史料分包，完成手機家計、重播及原有公開站操作。
- **前版 1E.8。** [Actions](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53265358372) 從公開站讀回提交 `c02b6d440c17410a040815dae12f344350cd6c89`、世界 `d9c361537685a23d`、資料 `85b41e61c979`。首頁、離線快取和分包均已核對。後續僅更新交接與進度，無須再次部署。
- **前版 1E.7。** [Actions](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53246384325) 讀回提交 `042bb5454795b002fd74d61c064cd309a5897265`、世界 `d9c361537685a23d`、資料 `85b41e61c979`，首頁、離線快取和分包均已核對。[驗證與交接](#半月日程與施政結算)。後續文件提交不重複部署。
- **前版 1E.6。** 兩年代完成後對已驗證的 [3ee08b5](https://github.com/reymnbvv-crypto/RedLadder/commit/3ee08b5f0e0f1331eb2e2c894d592a34372242c5) 手動執行 [53172831053](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53172831053)。[驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53172831053/job/164658656376)、[部署](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53172831053/job/164663853908)、[線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53172831053/job/164663942001)均通過。公開站回報生涯 `1E.6`、世界 `d9c361537685a23d`、資料 `85b41e61c979`。四項公開站 Chromium 實測通過。後續封存提交只更新文件和驗收紀錄，無須再次部署。
- **前版 1D.8。** [分批驗收及六輪對照](docs/validation/CAREER_1D_VALIDATION.md#六輪核對表) · [長局](docs/validation/CAREER_1D_SAMPLES.md) · [效能](docs/validation/CAREER_1D_PERFORMANCE.md)。
- 1D.8 的 GitHub Pages 發布提交 [50ca765](https://github.com/reymnbvv-crypto/RedLadder/commit/50ca765323383be8c6c18f9c9156df2de2009459)（`50ca765323383be8c6c18f9c9156df2de2009459`）的[驗證](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273/job/164481163763)、[部署](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273/job/164485438958)、[線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271273/job/164485520041)及[資料查核](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53116271278)均通過。Actions 已比對公開[版本檔](https://reymnbvv-crypto.github.io/RedLadder/version.json)、首頁與離線快取的提交，核對生涯程式、史料分包與校驗值，並用 Chromium 在公開站驗證兩年代報到、手動存讀及離線試玩。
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
