# 《仕途》文件索引

[遊戲與操作](../README.md) · [目前進度](../PROGRESS.md) · [換對話交接](../HANDOFF.md) · [設計決策](../DECISIONS.md)

## 按工作查找

| 要做的事 | 先讀 | 需要時再查 |
| --- | --- | --- |
| 接手開發 | [協作規則](../AGENTS.md) → [進度與待辦](../PROGRESS.md) → [交接](../HANDOFF.md) | [決策原文](../DECISIONS.md) |
| 1F 家計與查處 | [共識](../DECISIONS.md#1f-家庭經濟與貪腐查處) · [16 局實測](validation/CAREER_1F_SAMPLES.md) · [受控對照](validation/CAREER_1F_CONTROLS.md) | [分批交接](../HANDOFF.md#1f-第一批) · [整合發布](../HANDOFF.md#1f-第三批) · [驗收](validation/CAREER_1F_VALIDATION.md) · [獨立審查](reviews/REVIEW_1F.md) |
| 手動拜訪與自動輪替 | [1E.8 接洽規則](../DECISIONS.md#手動接洽與自動輪替) · [操作說明](../README.md#從日常工作到換屆) | [接洽驗收](validation/CAREER_1E_VALIDATION.md#1e8-手動接洽與自動輪替) · [交付狀態](../HANDOFF.md#半月日程與施政結算) |
| 安排工作與經營人脈 | [1E.7 半月日程](../DECISIONS.md#半月日程與日常接洽) · [操作說明](../README.md#從日常工作到換屆) | [獨立審查](reviews/REVIEW_1E.md#1e7-半月日程與日常接洽) · [驗收](validation/CAREER_1E_VALIDATION.md#1e7-半月日程與日常接洽) |
| 試玩 1E 完整仕途 | [三組共識與完成標準](../DECISIONS.md#1e-完整仕途與接班) · [外審後決定](../DECISIONS.md#1e-外審後決定) · [第一段交接](../HANDOFF.md#1e-第一段交接) | [第二段交接](../HANDOFF.md#1e-第二段交接) · [從基層報到](../README.md#全國篇試玩) · [兩年代實例](validation/CAREER_1E_SAMPLES.md#兩年代的完整仕途) |
| 核對 1E | [分批驗收](validation/CAREER_1E_VALIDATION.md) · [獨立審查](reviews/REVIEW_1E.md) | [退離依據與試算](sources/LIFE_SOURCES.md) |
| 設計事件 | [正式規範與適用範圍](specs/README.md) · [觸發、頻率與排程](specs/EVENT_TRIGGERS.md) | [延遲影響](specs/README.md#延遲影響與跨任期回查) · [人物與自治](specs/README.md#人物性格與自治官員) |
| 批量編稿與審核 | [敘事、數值及工作單](specs/EVENT_AUTHORING.md) · [文稿資料庫規格 v1](specs/EVENT_DATABASE_SPEC.md) | [註冊行動](../packages/career/eventTypes.ts) · [正式文稿](../data/scenarios/eventBook.json) |
| 追溯 1D 全國篇 | [報到、同案與高層推演](../README.md#全國篇試玩) · [版本與存讀](../HANDOFF.md#可以恢復的狀態) | [六輪核對](validation/CAREER_1D_VALIDATION.md#六輪核對表) · [平衡](validation/CAREER_1D_SAMPLES.md) · [等待時間](validation/CAREER_1D_PERFORMANCE.md) |
| 追溯 1C.8.6 | [操作順序](validation/CAREER_1C_VALIDATION.md#1c86-試玩順序) | [三批交付、外審與複驗](archive/HANDOFF_1C.md#1c86-開發與驗證) |
| 開發 1D | [八批交付表](../DECISIONS.md#1d-八批交付與驗收) · [執行進度](../PROGRESS.md#1d-執行進度) | [分批驗收](validation/CAREER_1D_VALIDATION.md) · [獨立審查](reviews/REVIEW_1D.md) |
| 追溯 1D 立項 | [六大系統](plans/PLAN_GAME_DESIGN.md#07-第一版六個系統) · [議定範圍](../DECISIONS.md#1c-與-1d-討論範圍) | [長局基準](validation/CAREER_1C_SAMPLES.md#交給-1d-的平衡基準) · [後續觀察](validation/CAREER_1C_SAMPLES.md#留給-1d-的平衡觀察) · [等待時間](../DECISIONS.md#等待時間) |
| 查制度與適用年代 | [紀律監督](sources/DISCIPLINE_SOURCES.md) · [刑事程序](sources/JUSTICE_SOURCES.md) · [退離與晚年](sources/LIFE_SOURCES.md) | 分開看已核來源、尚待查證的限制及遊戲估算 |
| 查史料進度與候選 | [核定範圍及缺口](../DATA_PROGRESS.md) · [候選接續](../COLLECTION.md) | [歷史劇本及資料原則](../DECISIONS.md#歷史劇本及資料原則) |

## 按版本追查

審查列出當時發現的問題和重現條件。確認是否已修正，請對照該版以後的驗收與交付紀錄。舊稿的「下一步」只適用於撰寫當時。

| 版本 | 審查或複核 | 驗收或交付 |
| --- | --- | --- |
| 1E.1～1E.6 | [分批審查](reviews/REVIEW_1E.md) · [六批交付與 Actions](../PROGRESS.md#1e-升遷與接班) | [普通生涯與受控驗收](validation/CAREER_1E_VALIDATION.md) · [逐局觀察及限制](validation/CAREER_1E_SAMPLES.md) · [原始指令](validation/CAREER_1E.json) |
| 1D.1～1D.8 | [分批審查](reviews/REVIEW_1D.md) · [外部試玩報告核對](reviews/REVIEW_1D_8_PLAYTEST.md) · [八批交付與 Actions](../PROGRESS.md#1d-執行進度) | [整合驗收](validation/CAREER_1D_VALIDATION.md#1d8-整體平衡與集中交付) · [30 局與重播](validation/CAREER_1D_SAMPLES.md) · [等待時間](validation/CAREER_1D_PERFORMANCE.md) |
| 1C.8.6～1C.8.1 | [各批開發、外審與獨立複核](archive/HANDOFF_1C.md) | [集中試玩](validation/CAREER_1C_VALIDATION.md) · [抽樣](validation/CAREER_1C_SAMPLES.md) · [效能](validation/CAREER_1C_PERFORMANCE.md) |
| 1C.1～1C.8 | [第一輪審查及修正對照](reviews/REVIEW_1C.md) | [八批與發布](archive/HANDOFF_1C.md#1c-里程碑與並行分工) |
| 1AB.4、1AB.4.1 | [第四輪及修正版](reviews/REVIEW_1AB_4.md) | [為官一方](validation/CAREER_LOCAL_VALIDATION.md) |
| 1AB.3 | [第三輪](reviews/REVIEW_1AB_3.md) | [人事風雲](validation/CAREER_COUNCIL_VALIDATION.md) |
| 1AB.2 | [第二輪](reviews/REVIEW_1AB_2.md) | [深化版](validation/CAREER_DEEP_VALIDATION.md) |
| 1A、1B 首輪 | [首輪](reviews/REVIEW_1AB.md) | [試點基準](validation/CAREER_VALIDATION.md) |
| 0.9 | [第零階段複核](reviews/REVIEW_0_9.md) | [鳳陽水渠案](../README.md#第三批驗收) |

[歷次進度與專題索引](archive/PROGRESS_1C.md)保留舊版本數據、驗證連結與分輪設計背景。原提案包括[遊戲企劃](plans/PLAN_GAME_DESIGN.md)、[歷史資料](plans/PLAN_HISTORY_DATA.md)、[第零階段](plans/PLAN_PHASE_ZERO.md)及[第一階段](plans/PLAN_PHASE_ONE.md)。其中的排程、數值及待討論事項須對照較新的決策。

## 存放與維護

| 位置 | 保留內容 | 維護方式 |
| --- | --- | --- |
| `specs/` | 現行正式規範與格式契約 | 每個主題維護一份正文，註明有效範圍、現況及驗證方法。改版時更新原入口。 |
| `plans/` | 階段提案與開發規劃 | 遵循 [AGENTS.md](../AGENTS.md) 的臨時文件規則。採納後將長期規則寫入規範，進度只列正在進行的工作。 |
| `reviews/` | 外部審查與獨立重現 | 標基準提交、來源、重現條件和結論。後續修正另列對照。 |
| `validation/` | 試玩、測試、抽樣與效能 | 標版本、樣本與限制，區分正式流程和受控測例。 |
| `sources/` | 制度依據、日期與適用範圍 | 記來源與缺口，保留已核、推定及虛構的差別。 |
| `archive/` | 已結束階段的進度、交付與舊版導航 | 保留當時紀錄，必要時加更正或新紀錄連結。 |

根目錄保留遊戲說明、協作規則、進度及交接。決策、資料進度和候選接續三份文件也維持原路徑，供 [候選查核](../.github/workflows/audit.yml) 和 [驗證與發布](../.github/workflows/pages.yml) 依路徑分流。

- 新增或修訂共識時，決策紀錄說明採用原因，規範寫清可執行的準則，進度和交接只連往相關段落。實作狀態以對應版本與驗證為準。
- 改名、移動或改標題時，同步更新本索引、活躍文件導航及引用該章節的相對連結。文件中的終端指令一律從儲存庫根目錄執行，另有註明時依個別步驟。
- 文件只記可公開的資訊。個人存檔、未核草稿、原文快取留在本機。
