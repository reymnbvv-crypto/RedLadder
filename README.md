# 仕途 · 鳳陽水渠案與歷史資料庫

[開始試玩](https://reymnbvv-crypto.github.io/RedLadder/#play) · [開啟驗收頁](https://reymnbvv-crypto.github.io/RedLadder/) · [驗收指南](https://reymnbvv-crypto.github.io/RedLadder/#guide) · [部署紀錄](https://github.com/reymnbvv-crypto/RedLadder/actions/workflows/pages.yml)

第零階段第三批 0.8～0.9 已加入兩個歷史開局與鳳陽短篇。首頁仍保留 [史料查閱](https://reymnbvv-crypto.github.io/RedLadder/) 與 [十年提拔](https://reymnbvv-crypto.github.io/RedLadder/#replay)。目前能玩到水渠案結案。基層玩法與完整生涯另行開發。

## 第三批驗收

[選劇本](https://reymnbvv-crypto.github.io/RedLadder/#play) · [讀取存檔](https://reymnbvv-crypto.github.io/RedLadder/#play/saves) · [運行驗證與交接前進度](https://reymnbvv-crypto.github.io/RedLadder/#play/checks)

| 操作 | 可以核對的結果 |
| --- | --- |
| 1979 年 1 月《開春》 | 程安 22 歲，擔任公社文書。留下補訪，出工簿從 84 改為 96 工日。委託同事則欠一次替班，還要看三戶能否按齊手印。 |
| 去庫房對帳，快轉到 1985 年 | 先手動存檔。逐頁點交能留下清冊，借調則只記一箱。兩條路都由許桂蘭接管正本，原簽字保留。讀取手動檔會另開一局。 |
| 繼續到 1991 年夏天 | 你已 34 歲，決定是否把新人的疑點帶上會。曾借調的人可向縣裡調測量隊，免去鄉裡的重測費。對照人事、時報和紀事，時報只列當時已刊出的消息。 |
| 1991 年 7 月《南方來信》 | 另開 22 歲新人局。先讀用工計畫、轉移存糧、只送原圖。未備舊卷或實測，會商時不能退牆。舊簿簽字不會算在新人身上。 |
| 結案 | 選項會影響舊帳、廠址、組織意見與家庭。可回看每次決定。史料截至 1992 年底，本局後續到 1993 年 1 月下半月止。 |
| 運行驗證 | 重跑七項對照。可直接載入 1985 年交接前舊格式，或讀回 2003 年任免測例，核對新任覆核及舊任簽發。後者獨立於水渠案。 |

每回合半個月。按「推進至下一件事」或指定年月，均在下一個待辦停下。1979 年線有七次決定，1991 年線有五次。相同種子和選擇可以重現結果。兩局共用已核資料，直開新局不繼承其他存檔。地方人事、借調、汛情強度、工日與數值均為創作。鳳陽的年末隸屬與報刊底本見 [資料進度](DATA_PROGRESS.md)。

### 離線與保存

第一次在支援 Service Worker 的瀏覽器連線開啟試玩，等頁尾出現「離線就緒」後，可以斷網重新整理並接續。外部出處仍需網路。開發伺服器不安裝離線快取。本機驗收請用建置後的預覽服務。

- 每局各有一個自動檔，手動檔另存。IndexedDB 以一筆交易保存所需世界資料、決定、快照及待辦。發生分頁衝突或儲存失敗時保留上次寫入，當前進度仍可匯出。
- 存檔只在目前瀏覽器。換裝置、清除網站資料前先匯出 JSON。匯入上限 1 MiB，另建新局。格式 1 是供驗收的舊版測例，讀入後保留轉換前副本。格式 2 會核對摘要並重播決定，檢查快照。
- 新局使用網站目前版本。舊局優先載入同瀏覽器保留的相容世界版。匯出檔不含史料包，另一台裝置缺該版時會提示需要的版本並停止讀取。保留原檔及原裝置資料。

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
| `npm run data` | 從核定檔重建 `.local/archive.sqlite` 及 `public/archive/` 下的 `data.json`、`manifest.json`、`world.json`，不動候選佇列。 |
| `npm run check`、`npm test` | 型別、約束、時間、區劃、名單、來源、身分、裁決與固定試收、代理與任免回放、短篇存讀與歷史對照。 |
| `npm run build` | 建立 `dist/`，再次從事實檔重建並逐字比對，檢查發布清單，產生離線快取程式、版本與授權檔。 |
| `npm run benchmark` | 用一萬名合成人物和二十萬段任期量測建庫、查詢及排序與日程推進，結果不寫入試點包。 |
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
- [部署流程](.github/workflows/pages.yml)在主分支通過檢查後上傳靜態成品。部署後重新下載 [version.json](https://reymnbvv-crypto.github.io/RedLadder/version.json)、入口、程式、插畫、離線快取清單及資料包交叉比對。無排程採集或自動裁決。
