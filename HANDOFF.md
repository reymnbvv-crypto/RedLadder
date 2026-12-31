# 《仕途》跨對話交接

## 新對話從這裡接續

[文件索引](docs/README.md) · [歷次進度](docs/archive/PROGRESS_1C.md) · [1C 分批交付與審查](docs/archive/HANDOFF_1C.md)

**1D 已確認[第一輪官場規模](DECISIONS.md#1d-第一輪-官場規模與開放範圍)、[第二輪完整仕途與升遷](DECISIONS.md#1d-第二輪-完整仕途與升遷)、[第三輪省級與中央施政](DECISIONS.md#1d-第三輪-省級與中央施政)與[第四輪派系、政治鬥爭、自治及人事](DECISIONS.md#1d-第四輪-派系政治鬥爭自治官員與人事權力)，尚未開始開發。** 第五輪討論高層仕途、歷史分歧、接班、連任及修憲。先讀 [AGENTS.md](AGENTS.md)、[PROGRESS.md](PROGRESS.md) 和本頁，核對 GitHub `main`。規劃時按需查[文件索引](docs/README.md)，舊提案與歷次交接留作背景。

- **首批方向。** [精簡的 1D.0](DECISIONS.md#1d0-納入首批)併入 1D 第一批，沿用既有事件與排程，按首批玩法補必要程式。與該批一起驗收，無須先做獨立版本。
- **第四輪交接。** 選 A、B、A、C、A、A、A。以個別關係及具體機會為主，政治鬥爭含虛構違規情境。會前將「依組織意見辦理」移至首項供手動點選，維持原議事方式。財政分配與人情案例可考慮編成事件。
- **第五輪討論起點。** 沿用[歷史分歧 B](DECISIONS.md#歷史劇本及資料原則)及[首版範圍](DECISIONS.md#第一階段與第一個可玩版本)，國家級及登頂後繼續執政先以隔離測例驗證。查[高層玩法原提案](docs/plans/PLAN_GAME_DESIGN.md#06-最高領導人)及[名冊缺口](DATA_PROGRESS.md#正式試點)，區分已核制度與本局推演。
- **討論重點。** 依[1D 範圍](DECISIONS.md#1c-與-1d-討論範圍)及[長局基準](docs/validation/CAREER_1C_SAMPLES.md#交給-1d-的平衡基準)，提出六大系統如何串起完整生涯、省部級、地方與中央交流及高層仕途，再安排平衡對照和集中驗收。區分正常生涯與受控測例，尤其是死刑可達性。
- **1D 前的文件交接。** [事件設計共識](DECISIONS.md#事件設計與資料擴充)已寫入[正式規範](docs/specs/README.md)。普通事件以系統因果接續，人物取輕量設計。批量編稿先讀[工作單](docs/specs/EVENT_AUTHORING.md#交給作者的工作單)和[現版欄位](docs/specs/EVENT_DATABASE_SPEC.md)。通用觸發、延遲效果和人物傾向不能當作已可匯入的欄位。
- **1C.8.6 已集中發布，待玩家驗收。** [三批共識](DECISIONS.md#1c86-收尾修正)、[外審複核及驗證](docs/archive/HANDOFF_1C.md#1c86-開發與驗證)與[試玩順序](docs/validation/CAREER_1C_VALIDATION.md#1c86-試玩順序)。

## 接手與實作驗證

1. 核對[已定案設計](DECISIONS.md)，以使用者最近確認的範圍為準。只開一個主寫入對話。討論時先完成前兩步，實作或重現問題時再依任務執行下列驗證。
2. 在專案內執行 `git status --short --branch`、`git log -1 --oneline`、`git ls-remote --heads origin main`。若有未提交修改，先確認歸屬。乾淨且只落後時以 `git pull --ff-only origin main` 更新。
3. 使用 Node.js 24 和 `npm ci` 安裝鎖定版本。執行 `npm run handoff` 比對核定資料版、各批已處理筆數、缺口、下一筆及前版摘要。這一步只讀取儲存庫。
4. 執行 `npm run check`、`npm test`、`npm run build`、`npm run e2e`。所需瀏覽器與連接埠見 [README](README.md)。[Actions](https://github.com/reymnbvv-crypto/RedLadder/actions/workflows/pages.yml) 的 confirm 檢查公開站，拿 [版本檔](https://reymnbvv-crypto.github.io/RedLadder/version.json) 比對發布提交。只有候選異動時，正式站可保留上一版。
5. 發生中斷時，先核對最後提交與 Actions，再接續進度文件中的未完成工作。需要檢閱候選才執行 `npm run handoff -- restore pilot-07`。禁止依上個對話的記憶猜測已核定內容。

## 可以恢復的狀態

- 公開生涯 1C.8.6 對應 [83aa1ef](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52994192642)。後續修正版面測試的 [dac5360](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52995994146) 通過 845 項 Vitest 和 79 項 Playwright，未再部署。文件更新不變更線上版本。
- Git 保存原始碼、已核事實與修改前後、公開候選、批次順序、來源定位、查核結果和設計決策。新環境用 `npm run data` 重建工作庫。
- 1A、1B 由[皖閩篇](https://reymnbvv-crypto.github.io/RedLadder/#career)進入。先看[修正版實測與限制](docs/reviews/REVIEW_1AB_4.md#五修正版驗證)和[試玩步驟](README.md#皖閩篇驗收)。執行 `npm run career:verify -- 1` 快速驗證兩起點。動過人事生成或任免條件時可用 `npm run career:verify -- 100 --detail` 重測。效能用 `npm run career:bench -- --full`。生涯存檔在瀏覽器獨立的 `shitu-career`，不從 Git 還原。
- **[1C 正式計畫](DECISIONS.md#1c-正式開發計畫)的八批程式已整合。** 先看[四組試玩及審查結果](docs/validation/CAREER_1C_VALIDATION.md)、[長局與平衡基準](docs/validation/CAREER_1C_SAMPLES.md)、[等待時間](docs/validation/CAREER_1C_PERFORMANCE.md)和[里程碑紀錄](docs/archive/HANDOFF_1C.md#1c-里程碑與並行分工)。保留六輪 30 項選擇和[難度補充 B](DECISIONS.md#難度與貪腐風險)。1D 另議六系統平衡、省部級、中央交流及高層仕途。完整可玩版前不展開大規模史料採集。
- 1995 年試玩用種子 323。調整任免、自治或收支可能改變真實在任者，需重驗人事六段、交接、補件、議事與雙職家庭。用 `node tools/career/browser-turns.ts` 量實際操作，與建立生涯、匯入及重播分開記錄。
- [生涯規則](packages/career/api.ts)的 edition 與世界版共同標記相容性，另比對資料摘要。系統建置期間可要求跨版重開，不投入舊規則轉檔。保留版本辨識及同版重播測試，勿覆寫舊局。
- 0.9 從 [試玩入口](https://reymnbvv-crypto.github.io/RedLadder/#play) 開雙劇本，[運行驗證](https://reymnbvv-crypto.github.io/RedLadder/#play/checks) 可重建兩份交接前進度。玩家的 IndexedDB、個人 JSON 不進主庫。換對話以 [第三批驗收](README.md#第三批驗收) 和 [瀏覽器測試](tests/browser/canal.spec.ts) 重現，不向玩家索取私人資料。
- 核定檔版、世界版與存檔規則各自記錄。前兩者見 `npm run build` 產出的 `dist/version.json` 和 `dist/archive/manifest.json`。修改決定結算前要核對 [現行規則](packages/runtime/canal.ts) 與 [相容性檢查](packages/runtime/saves.ts)，舊檔不可直接套用不同規則。
- `.local/` 的原文、尚未整理為公開候選的草稿、退回備註及下載快取不會隨 Git 搬移。重建後若需要原文，依來源重新核對。缺頁沿用待查狀態。
- 不在公開倉庫提交私人內容或敏感指控。技術限制和恢復路徑見 [候選說明](COLLECTION.md)。目前沒有網路採集或定時任務。

## 結束工作前

把已確認的新決定、核定範圍、剩餘問題和下一步分別回寫到 [DECISIONS.md](DECISIONS.md)、[DATA_PROGRESS.md](DATA_PROGRESS.md) 與 [PROGRESS.md](PROGRESS.md)。先檢查工作樹與測試，再分段提交並同步 main。若另一個寫入者先完成相同批次，停止寫入並重讀最新摘要，保留尚未裁決的差異。
