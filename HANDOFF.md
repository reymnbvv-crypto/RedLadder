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
- **[1C 首輪三項均選 C](DECISIONS.md#1c-利益往來與家庭財產)，仍在討論，尚未實作。** 接著討論金錢用途、貪腐動機、利益往來操作及[未來資料介面](#1c-資料介面複核)。1A、1B 及深化修正先告一段落。依[最新排程](DECISIONS.md#1c-與-1d-討論範圍)於議定批次完成後集中驗收。全量採集和持續模式留待第一個完整可玩版本完成後再議。
- **可玩基準為 1AB.4.1**，程式提交 `f524cba` 的 [Actions 驗證、部署與線上核對](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/52548744081)已通過。只更新交接與決策文件時，main 可比 Pages 的程式提交更新。讀[第四輪審查、複核與驗證](REVIEW_1AB_4.md)、[修正規則](DECISIONS.md#皖閩篇第四輪複核後)及[原版驗證](CAREER_LOCAL_VALIDATION.md)。生涯請另開新局，1AB.4 舊局可匯出。從[調任試玩](https://reymnbvv-crypto.github.io/RedLadder/#career/samples)選「接過前任的帳本」，先簽收後手動存檔。幹部配偶調動與辭職從「雙職家庭」的任職通知比較。
- 1995 年試玩用種子 323。調整任免、自治或收支可能改變真實在任者，需重驗人事六段、交接、補件、議事與雙職家庭。用 `node tools/career/browser-turns.ts` 量實際操作，與建立生涯、匯入及重播分開記錄。
- [生涯規則](packages/career/api.ts)的 edition 與世界版共同標記相容性，另比對資料摘要。系統建置期間可要求跨版重開，不投入舊規則轉檔。保留版本辨識及同版重播測試，勿覆寫舊局。
- 0.9 從 [試玩入口](https://reymnbvv-crypto.github.io/RedLadder/#play) 開雙劇本，[運行驗證](https://reymnbvv-crypto.github.io/RedLadder/#play/checks) 可重建兩份交接前進度。玩家的 IndexedDB、個人 JSON 不進主庫。換對話以 [第三批驗收](README.md#第三批驗收) 和 [瀏覽器測試](tests/browser/canal.spec.ts) 重現，不向玩家索取私人資料。
- 核定檔版、世界版與存檔規則各自記錄。前兩者見 `npm run build` 產出的 `dist/version.json` 和 `dist/archive/manifest.json`。修改決定結算前要核對 [現行規則](packages/runtime/canal.ts) 與 [相容性檢查](packages/runtime/saves.ts)，舊檔不可直接套用不同規則。
- `.local/` 的原文、尚未整理為公開候選的草稿、退回備註及下載快取不會隨 Git 搬移。重建後若需要原文，依來源重新核對。缺頁沿用待查狀態。
- 不在公開倉庫提交私人內容或敏感指控。技術限制和恢復路徑見 [候選說明](COLLECTION.md)。目前沒有網路採集或定時任務。

## 1AB.4.1 架構核對

- [地方專案](packages/career/works.ts)已有收文原件、換手、警報及處置紀錄。[家庭帳](packages/career/family.ts)記大額支出的來源與受益人，[往來](packages/career/network.ts)另記人物及承諾。[任用考察](packages/career/officials/review.ts)的近三年材料與十年主持摘要有時限。[日常卷宗](packages/career/life.ts)消耗的調研線索是工作資源。現版尚無獨立的紀律案件與證據紀錄。
- [任用資格](packages/career/officials/appointments.ts)與[在任職權](packages/career/officials/regions.ts)都檢查同一個 `discipline` 截止時間。[多人受限](tools/career/verify.ts)由壓測注入。[半月結算](packages/career/game.ts)目前見玩家無席位即結束生涯、清空待辦並記為退休，[畫面](packages/career/view.ts)也沿用此判斷。1C 討論時須釐清不同處置對任用、履職和終局的影響。
- [職位編制](packages/career/officials/regions.ts)涵蓋縣、地市與省直機關，最高正廳。[人事指引](packages/career/directory.ts)、年度培養及進修選派也使用此上限。1D 討論省部級及中央交流時一併核對。

## 1C 資料介面複核

以 1AB.4.1 程式和試點資料核對。以下是現況與擴充風險，介面方案待議。

- [史料查詢](packages/domain/offices.ts)已有按日期查任職、代理、職掌及空缺的能力。[皖閩篇](data/scenarios/careerHistory.json)目前只明列寧德地委書記一個保留席位。[地區](packages/career/officials/regions.ts)按縣、地市、省依序編號，[家計](packages/career/family.ts)卻固定用編號 18 起加成 12%。若增加第 19 個縣，它會誤用加成。擴充前須核對穩定識別碼、當時區劃與費率，不能靠排列順序認人或辨別地區。
- 現版家計以出生半月記子女，大額受益人可為文字，資產有合計值。跨戶、第三方代付、多人受益及親屬自行往來，需要將人物、財產權屬、實際付款與受益、知情時間、職務行為及後續證據連回同一事件。未來史料補入同一席位時，禁止將本局虛構人物的私人案件轉給真實人物。
- [發布工具](tools/history/release.ts)依試點清單建包，[離線快取](tools/history/offline.ts)處理整包資料，[線上核對](.github/workflows/pages.yml)含固定 752 筆名冊檢查。擴充時待驗證分區載入、跨區依賴、核定版筆數與摘要、缺漏或衝突資料、同版重播及正常回合耗時。
- 用 Node.js 24.22.3 跑 [合成測試](tools/history/benchmark.ts)，單一虛構縣、1 萬人、20 萬段任職。單次重建 7.44 秒，20 組查職位及個人履歷平均每組 17.14 毫秒，程序記憶體峰值約 655 MiB。這只測本機建庫與查詢，未測全國資料、瀏覽器整局或正常回合。家計、史料、存檔重播及交接相關 9 份測試共 38 項通過。未採集新史料。

## 結束工作前

把已確認的新決定、核定範圍、剩餘問題和下一步分別回寫到 [DECISIONS.md](DECISIONS.md)、[DATA_PROGRESS.md](DATA_PROGRESS.md) 與 [PROGRESS.md](PROGRESS.md)。先檢查工作樹與測試，再分段提交並同步 main。若另一個寫入者先完成相同批次，停止寫入並重讀最新摘要，保留尚未裁決的差異。
