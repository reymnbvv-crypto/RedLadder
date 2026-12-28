# 仕途 · 歷史資料庫

[開啟驗收頁](https://reymnbvv-crypto.github.io/RedLadder/) · [驗收指南](https://reymnbvv-crypto.github.io/RedLadder/#guide) · [部署紀錄](https://github.com/reymnbvv-crypto/RedLadder/actions/workflows/pages.yml)

第零階段已開放第一批 0.1～0.5 的史料查閱與第二批 0.6～0.7 的任免模擬。GitHub Pages 只讀取靜態檔案，載入後可離線切換畫面。重新整理及開啟外部原文需要網路。這是驗收環境，完整生涯與存讀檔尚未開放。

## 第二批驗收

[進入雙局推演](https://reymnbvv-crypto.github.io/RedLadder/#replay) · [查看班子職權](https://reymnbvv-crypto.github.io/RedLadder/#team) · [跨對話交接](HANDOFF.md) · [候選接續](COLLECTION.md)

十年提拔採虛構人物。城市沿用真地名，票數、資格、調任和機關分工為隔離測例。對照局固定未推薦，兩局共用其他輸入。可按播放鍵、上一筆、下一筆、事件選單或日期。日期查詢取當日結束，事件選單可分辨同日順序。網址片段保留兩局條件，重新整理從頭算到當前位置。

| 操作 | 預期結果 |
| --- | --- |
| [預設 62 票](https://reymnbvv-crypto.github.io/RedLadder/#replay/meeting) | 林致遠完成任期後入圍並勝出。對照局由周明岳接任。河北人事、會議日期不變，主持人換成當時市長。 |
| [改為 50 票](https://reymnbvv-crypto.github.io/RedLadder/#replay/meeting/promote.50.0.0.7) | 新人入圍但未過半。改為未到任、推薦未通過，或林已有同等資歷，均不增加合格人選。 |
| [本人參選換屆](https://reymnbvv-crypto.github.io/RedLadder/#replay/assume/direct.62.0.1.7) | 提名與決定機關按測例改變。沿原因回到參選事件。換人際種子不改決定。 |
| [6 日先離任](https://reymnbvv-crypto.github.io/RedLadder/#team/leave) | 下一事件才授權許文清收文及主持會議，無權覆核。另查三個副市長席次、兼任、同機關與上下級。 |
| [7 日當選](https://reymnbvv-crypto.github.io/RedLadder/#replay/decide) | 8 日接任，10 日公布並收新件。12 日新任覆核，原件簽署人仍是陳啟川。 |
| [地方事件](https://reymnbvv-crypto.github.io/RedLadder/#map/zd/1984-12) | 透過上一次、下一次或選單切換 12 個地方節點。只有年份時用六月作為查閱視窗，任職起訖維持年精度。批覆與年底名錄分開。 |
| [一中全會出席](https://reymnbvv-crypto.github.io/RedLadder/#roster/attendance) | 203 ＋ 168 是出席人數，當選名冊仍有 376 人次。遞補以公報為準。 |

[已定案設計](DECISIONS.md)與[資料進度](DATA_PROGRESS.md)由主庫保留。執行 `npm run handoff` 查下一筆，`npm run handoff -- restore pilot-07` 還原公開候選至本機審核。可玩版完成後再評估大規模採集與持續模式。

## 第一次驗收

| 從這裡開始 | 可以核對的結果 |
| --- | --- |
| [正定縣，1984 年 12 月](https://reymnbvv-crypto.github.io/RedLadder/#map/zd/1984-12) | 縣委書記為習近平。1983 年 5 月顯示交接待考，1985 年 6 月顯示姓名待查。1986 年底改隸石家莊市。 |
| [同一人跨省調任](https://reymnbvv-crypto.github.io/RedLadder/#person/xi) | 點 1991 福州，從當時任職開啟駐地。廈門市委常委及副市長分列兩筆。 |
| [兩位王凱](https://reymnbvv-crypto.github.io/RedLadder/#search/王凱) | 河南、解放軍兩份檔案可以切換。後者只收錄名冊，沒有借用前者的早年經歷。 |
| [豐都改隸](https://reymnbvv-crypto.github.io/RedLadder/#map/fd/1996-12) | 依兩年的年底名錄比較四川省涪陵市和重慶市直管。地圖為約略駐地，沒有現代區界。 |
| [三人遞補](https://reymnbvv-crypto.github.io/RedLadder/#roster/after) | 2024 年 7 月 18 日公報指名候補原序 1、3、4 遞補。切回大會當選可還原原序。 |
| [試收報告](https://reymnbvv-crypto.github.io/RedLadder/#report) | 30 人逐一列入統計。來源連結可查原文所在版本，另列缺月、抽核與測量範圍。 |

任期包含起月、不含迄月。年份單獨出現時不補造月份。缺任職資料仍可能有人在任。名單僅收十九屆和二十屆大會當選者，共 752 人次。多數跨屆同名尚待辨認，人物編號總數不能視為獨立人數。當選、遞補與出席分開處理，沒有涵蓋全屆異動。

## 開發與測試

使用 Node.js 24。初次執行 `npm ci`，再依用途執行下列指令。

| 指令 | 結果 |
| --- | --- |
| `npm run dev` | 重建工作庫後啟動 127.0.0.1 的 Vite。根路徑顯示唯讀版，`/apps/editor/` 是本機審核。 |
| `npm run data` | 從核定檔重建 `.local/archive.sqlite` 和 `public/archive/data.json`，不動候選佇列。 |
| `npm run check`、`npm test` | 型別、約束、時間、區劃、名單、來源、身分、裁決與固定試收、代理與任免回放回歸。 |
| `npm run build` | 建立 `dist/`，再次從事實檔重建並逐字比對，檢查發布清單，附版本與授權檔。 |
| `npm run preview` | 在 127.0.0.1 的 4173 埠以 `/RedLadder/` 子路徑提供建置成品。 |
| `npm run e2e` | 建置後執行。使用 4173 及 5174 埠與獨立的編輯測例，不改核定資料。可用 `CHROME_BIN` 指定 Chromium，或用 `npx playwright install chromium` 安裝對應瀏覽器。 |

## 本機匯入與裁決

1. 將合法取得的本機文字整理成 UTF-8 JSONL，一行一個來源片段，放在 `.local/batch.jsonl`。保留原字形、取得條件、版次、原文位置和解析版本。網站及日常測試不會擷取外站。
2. 執行 `npm run import -- .local/batch.jsonl 100`，或在本機審核畫面選擇該檔。每筆獨立記錄進度，重送同一檔會略過已匯入片段。缺文、缺字、名額不符的來源不得採用。更正原文時另登記版本。
3. 以原文和前次候選比對目前核定值。日期、姓名轉換和職務分類都須複核。選「預覽人物合併或拆分」可逐筆勾選歸屬，帶入草稿後可再編輯。說明裁決理由後採用、退回或保留待查。公開修訂檔的裁決理由只能寫入可公開內容。
   「編輯席次、兼任、交接與代理」可將一組變更加入同一份裁決草稿。先選來源、職務及名額，確認可執行動作，再編輯具名任期、確認出缺或限制代理範圍。代理不取得該席，交接只會結束對應舊任或已知缺額。日期欄用於確定的生效日。僅知年月時沿用原精度，在 JSON 編輯。
4. 採用會整批驗證外鍵、時間和席次，在 `data/approved/changes/` 追加修訂。兩視窗基於同一前版操作時，第二次寫入會被拒絕。重新載入可比對先前草稿。撤回以反向修訂保留歷史。
5. 重新執行建庫與驗證。若已在執行開發伺服器，重新啟動以載入新資料版本。檢查修訂與測例後才提交。公開版只會跟隨通過驗證的主分支。

歷史事件由 [events.json](data/approved/events.json) 登記，透過本機裁決的 `events` 表延伸。任職連到履歷，批覆和年底名錄分開。中央名冊按當選事件切換，遞補需有同屆同日同來源公報。其他報導使用 `witnesses` 的 id、event、source 加入依據，不能再次登記同一事件。職權編輯也只會影響核定包，公開驗收劇本獨立存於 `data/scenarios/`。

下列一行示範履歷解析，這段已收錄，僅供本機試讀，不要重複採用。

```json
{"source":"xi","edition":"2017-10-25","parser":"career-v1","location":"L55","rights":"僅供本機比對","body":"1983－1985年 河北省正定县委书记","target":{"person":"xi","prefix":"example"}}
```

- `source` 是來源編號。新來源可在同批 `edits` 中附上 `sources` 表的記錄。其他欄位見 [schema.ts](packages/domain/schema.ts)。
- 履歷的 `target` 指定人物與候選編號前綴。名冊的 `target` 改為 `{"term":20,"rank":"候補委員","prefix":"roll20-alt"}`，正文只包含由空白隔開的完整一張名單。每個位置先產生獨立的候選身分。
- 只登記來源疑點時可省略 `target`。手動編輯格式為 `[{"table":"people","id":"人物編號","value":{}}]`，以完整記錄取代空物件。`null` 表示撤除此筆，相關外鍵須同批調整。批次資料雜湊、原文、未採用的異議和工作鎖留在 `.local/inbox/`。

## 資料覆蓋與版本

試收時以 1991 年底前開始的主要時段為比較單位，另收部分後續職務。29 人有早年來源，1 人缺文。195 段主線拆成 196 筆，110 筆缺起月或迄月。括註中的進修、全部兼職與後續去職待擴充。早年彙編只用於試閱，仍需回查原發布機關。查核結果只表示與所引版本相符。

- [固定試收與八人抽核](data/trial.json)包含各人的預期筆數、原名及 53 個比對區間。執行 `npm test` 不需要私人工作檔。
- [本次比對紀錄](data/inspection.json)僅含本機程式解析與比對的實測時間。未單獨計量蒐集、人工審閱或 AI 用量。另有來源摘段時，可依 [audit.ts](tools/history/audit.ts) 的欄位準備 `.local/extract.json`，執行 `node tools/history/audit.ts` 核對兩屆原序與試收日期。該檔不隨儲存庫散布。
- [部署流程](.github/workflows/pages.yml)在主分支通過檢查後上傳靜態成品。部署後重新下載 [version.json](https://reymnbvv-crypto.github.io/RedLadder/version.json)、入口、程式及資料包交叉比對。無排程採集或自動裁決。
