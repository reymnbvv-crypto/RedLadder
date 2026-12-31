# 《仕途》事件文稿資料庫規格 v1

適用皖閩篇 1C.8.4 起。這是供後續維護者和批量編稿使用的長期規格。

[事件設計規範](README.md) · [編稿與數值標準](EVENT_AUTHORING.md) · [觸發與排程](EVENT_TRIGGERS.md)

**本頁是現版可匯入的欄位契約。** 文稿只修飾已送達的決定。規則層的觸發機率、優先級、後續效果及人物傾向均不在 v1 欄位內。`weight` 和 `cooldown` 只管選文。可對照[包產試點的方案敘事](EVENT_AUTHORING.md#範例一-包產試點)及[工程請託的單行範例](EVENT_AUTHORING.md#範例二-工程請託)。

## 從試算到入庫

以 Node 24 在專案根目錄執行 `npm ci`。來源檔放在專案內，例如 `.local/`。以下四行依序檢查正式庫、試算、寫入副本、核對副本。

```sh
npm run events -- --check
npm run events -- .local/來稿.jsonl
npm run events -- .local/來稿.jsonl --book .local/試讀.json --write
npm run events -- --book .local/試讀.json --check
```

第二行以正式庫為基準，顯示合併筆數但不寫入。第三行以指定的副本為基準。若路徑不存在，會建立僅含來稿的庫。要檢查整庫合併結果，先複製正式庫到新的副本路徑，再對該副本執行第三、四行。指定副本不會切換遊戲的資料來源。

核對差異後以 `npm run events -- .local/來稿.jsonl --write` 合併至 [正式庫](../../data/scenarios/eventBook.json)。既有 ID 須加 `--update` 才能整列替換，省略的欄位會清除。同一批內 ID 重複一律中止。先驗完整批再以同目錄暫存檔換入，出錯時舊檔不變。正式 JSON 是唯一發布來源，隨生涯模組打包，在存檔世界摘要內比對。更改正式資料後重新建置並以新局驗收。

- JSON 檔用 `{"version":1,"rows":[…]}`。JSONL 每個非空行一列物件，使用 UTF-8。
- UTF-8 CSV 或 Excel .xlsx 以首列為欄名，欄序不限。一張工作表，貼值，勿用公式或合併儲存格。空格留白視為省略。`tags`、`options` 儲存格填合法 JSON，CSV 的雙引號須按標準轉義。錯誤報告含來源行或列號、ID 和問題欄位。
- 所有欄位名見 [eventBook.ts](../../packages/career/eventBook.ts) 的 eventColumns。可用分類和行動見 [eventTypes.ts](../../packages/career/eventTypes.ts)，同一行動可對應多位候選人。
- 文稿一次匯入可跨類型。下面是一筆 JSONL，另存為 UTF-8 純文字即可試算。

```json
{"id":"deal.work.002","type":"deal.contact","role":"受託人","stage":"初次接洽","source":"本局虛構","topic":"工程驗收","action":"agree","region":"ah","from":1985,"to":1998,"summary":"{事由}","channel":"私下來話","dialogue":"驗收這一關，還請您幫忙問問。","options":{"agree":{"next":"請在{辦理期限}所示的窗口內處理。"}},"weight":2,"cooldown":36,"tags":["工程"]}
```

## 欄位和資料關係

| 欄位 | 契約 |
|---|---|
| id、type | 必填。id 為 3 至 80 字的小寫英文開頭識別碼，可含數字、句點、底線、連字號。type 連到已註冊的遊戲事件。id 等於 type 時為該型共用底稿，其餘為情境變體。 |
| role、stage、source | 必填。角色、階段須與 type 相符。試點對話與情境只接受「本局虛構」。 |
| summary | 必填。以 {事由} 插入原來文。省略此變數時仍會附上原案，避免遺失動態金額、權限和時點。 |
| title、question、background | 可選。標題、抉擇問題與隨文背景。標題不含 {標題} 時自動附上原題，保留案名及人名。勿把決策必讀資訊只放進附件。 |
| dialogue、channel | 成對提供發言與場合。未提供時沿用原有 [場合對話](../../data/scenarios/careerVoices.json)。 |
| from、to、region | 年份含兩端，預設 1979 至 2200。地區用 [officials.json](../../data/scenarios/officials.json) 的穩定 key，省、地區包含轄下地點。省略即不限。 |
| office、minGrade、maxGrade | 依本人當期分工。一般席位用黨務、行政或業務名稱，轉入紀檢、監察時只使用該線別，離任用離任。職級 0 至 6 依劇本序號。 |
| topic、action、tags | topic 限接洽或事後知情的工程驗收、人事推薦、資源分配，徵詢的交流、任職，或施政題庫的 portfolio.N。action 要求該行動目前可用。tags 為編輯索引，最多 20 個，無觸發效果。 |
| chapter、reference | 制度鍵連到 [regimes.json](../../data/scenarios/regimes.json) chapters，按當期首日篩選時間，排除皖閩不適用的 pilot16。reference 連到 [核定事件](../../data/approved/events.json) id，起年不得早於史料。僅知年月或年份時到該期間最後一天才可引用。年代、制度及引用日期須同時涵蓋至少一個半月首日。這些索引不授予辦案權，也不把史實人物接入虛構案件。 |
| weight、cooldown | 正整數權重 1 至 10000，預設 1。冷卻 0 至 1200 個月，預設 0。只在成功答覆後記錄所用文字的冷卻。 |
| options | 以註冊的行動碼為鍵，值為下方文案欄位。省略的行動沿用規則輸出。變體按行動逐欄繼承底稿。 |

**明確區分三種 ID**。type 表示一類規則，id 表示一份文字，本局的工程、人物、往來、卷宗和選項仍以引擎原有的實例編號關聯。無第二份案件或虛構人名對照表。模板不可任意引用人名、內部編號、未送達案情、投票或機率。

## 插值與選項

所有模板只做一次插值，沒有可執行程式或物件路徑。通用變數為 {標題}、{事由}、{日期}、{地區}、{階段}、{身分}。專屬欄位只有在該份來文確已提供時可用。

| 類型 | 專屬變數 |
|---|---|
| career.offer | {交接日} |
| visit.* | {來訪人} |
| deal.* | {利益條件}、{受益人}、{企業名稱} |
| deal.contact、deal.notice | 另有 {辦理期限}、{辦理權限}、{請託標的} |
| duty.* | {案由}、{職責} |
| policy.recall | {原任地} |

選項可用 {選項} 與 {說明}。title 必須保留 {選項}，以免漏掉姓名、約定或失約標記。story 寫具體行動和故事，可用 {說明} 包住原有的動態敘事，省略變數時自動保留原說明並追加故事。原 effect 是 story 的相容別名，單筆同一行動只能填一種，變體可用任一名稱覆寫底稿。forecast 僅補充玩家可預見的質性影響，不能插值、填數字或箭頭，也不能用「九成」「百分之八十」或「兩百元」等文字代填機率與收支。next、risk、confirm 分別追加後續、風險與確認，不可覆蓋規則警告。result 僅可引用 {結果}。只在答覆成功且產生本人紀事時包住第一筆 {結果}，不改原始紀錄。禁止預告代價不明的結果、把事後給付寫成即時入帳或把送件寫成勝出。金額、消耗、失效原因、權限及實際行動集合由遊戲給定。

1C.8.6 起，forecast 也會攔截「三點財力」「民意支持上升三點」「十塊」「減半」「少一半」「翻倍」等量化說法。可改寫為「地方財力可能更吃緊」或「對方可能再來催問」。這項校驗只適用於預期，保留「一塊下鄉」「再花一點時間」等日常用語。故事中確有來由的數字仍可寫入 story。

### 1C.8.5 文稿範例

下列 JSONL 可直接試算。Excel、CSV、JSON 共用同一個 options 結構。

```json
{"id":"career.reply.003","type":"career.offer","role":"候選人","stage":"組織徵詢","source":"本局虛構","summary":"{事由}","options":{"defer":{"story":"你把未辦完的工作逐項列給組織看。{說明}","forecast":"本次調動將另覓人選。","next":"仍可調整日後的任職意願。"}}}
```

送達介面時，story 與原說明合成 detail，兩端完整顯示。condition 只解釋當前條件對行動的影響。cost 與 income 分開列本次收支或明示有條件的收付，forecast 的方向及程度取自可見規則。next 說明尚需履行的行動和期限，risk 列可知風險，disabled 列限制。沒有該項資料就不填。比較與確認使用同一份已送達內容，實收另查回執。condition、cost、income、disabled 等欄位不接受外部文稿覆寫。匯入檢查不能判斷所有自然語言敘述是否真實，審稿仍須核對承諾、款項、權限及時點。

## 既有題庫與畫面

[施政案](../../data/scenarios/portfolios.json) 的 id 與 plans[].slot 保留原始案號與三個方案的位置，標題 title、敘事 story、執行方式 route、現況依據 needs、得益 gain、代價 risk、調研發現 finding 分欄。地方指標統一由 civicLabels 供應，使用 0 到 100 點的尺度。預期按實際增減方向顯示，達邊界時標持平。債務的負擔下降同樣畫向下箭頭。地方財力與精力的已知扣減由同一份試算供顯示與結算，未核准的工程或議案另列條件。未揭示的調研原件和最終品質不進預期。增加施政變體可用 policy.work 與指定 topic，無須複製方案。新增三選一政務題須在題庫尾端按順序加入，填寫適用起訖年、業務、壓力、查驗與每個方案所需的指標。[專項差事](../../data/scenarios/assignments.json) 依業務分組，具備 id、title 和 summary。這兩份規則資料隨同世界校驗，四種格式的文稿匯入器只更新 eventBook。

來文資料以 key 識別欄位。section 預設 basis（決策依據），position 表示相關立場與承諾，attachment 限次要附件，reason 用於說明為何要本人答覆。未分類資訊預設可見。改 label 不改分類。選項的 detail 是行動說明，cost 是規則計算的代價，next 記後續，risk 僅列當前可知的風險，disabled 保留即時限制。新增行動時先核對相同資料在辦公桌、卷宗與確認視窗是否一致。

## 選文及驗收

先按原規則產生一份已交付的決定，依類別與全組可見行動定位類型。未知事件原樣顯示。類型索引內先篩適用條件和可見欄位，再依穩定 ID 順序及權重選一個變體。沒有合適變體時用底稿或原文。重讀、切換裝置、改變資料列順序均不消耗亂數或改變事件頻率。資料列只改文字，新增職權、處置或數值規則需另寫遊戲機制並登記。

1C.8.4 正式庫包含 59 份底稿、5 份情境變體，共 64 份文稿，對應 210 個註冊行動。註冊測試遍歷每組編號，批量測試會在獨立副本寫入和選取 100 份試稿。這些試稿不隨遊戲發布。實際路線另測家庭、請託、議事、承辦與本人案件，操作步驟見[驗收紀錄](../validation/CAREER_1C_VALIDATION.md#1c84-試玩順序)。

執行 `npm test -- tests/eventBook.test.ts tests/eventImport.test.ts tests/eventTypes.test.ts tests/eventIntegration.test.ts tests/deskCommitments.test.ts`。新增類型需補足行動清單、角色隔離、舊文退回與實際路線。再跑 `npm run check`、`npm test`、`npm run build` 與 `npm run e2e`。自動驗證可阻止非法參照與越權插值，無法辨識所有自然語言中的年代錯置、偽造人名及誤導性說法，正式發布前須審稿。大規模史料採集另議。
