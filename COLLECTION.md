# 公開候選與接續點

## 在新環境恢復

- `npm run handoff` 驗證 [批次清單](data/collection/pilot-07.json)、來源編號、任務順序及每一筆的前版摘要。當 next 為 null 時，盤點完成，缺文與待查仍需另行解決。
- `npm run handoff -- restore pilot-07` 把該批結構化提案帶入本機佇列。重跑會去重，核定檔不變。再執行 `npm run dev` 到 `/apps/editor/`，查原文、查看差異並裁決。採用、撤回都走既有整批檢查。公開候選的 state 保留交接當時的狀態，最新採用或撤回紀錄以核定修訂為準。
- `data/approved/` 是建包的唯一史料來源。候選、批次、原文和工作庫不會複製到 Pages。只提交候選與進度會執行唯讀查核，略過 Pages 部署。

## 新增一筆

1. 只用已登記且可公開的來源。每個批次在 `data/collection/` 建立一份清單，包含格式、解析器版本、目標與逐項出處。寫入首筆後固定順序和來源版本。發現新資料或重試時另開新批，保留舊記錄。
2. 依最新摘要的 batch、next.id 及 previous，在專案內建立 `.local/item.json`。格式可參照 [候選](data/candidates/pilot-07/000001.json) 或 [待查](data/candidates/pilot-07/000002.json)。只放已確認可公開的結構化摘錄。核對後才將 publishable 設為 true。
3. 執行 `npm run handoff -- record pilot-07 .local/item.json`。每個完整序號檔同時保存結果和進度，兩個寫入者不能覆寫同一序號。前版不符或遇到 Git 同路徑衝突時先重讀主庫，核對競爭的兩筆結果再決定如何保留。
4. 確認 `git status`、待提交檔案、`npm run handoff` 和 `npm test` 後，依專案規範提交。只有成功推送的紀錄能由其他環境接續。禁止提交 .local 中的檔案。

| state | 內容 |
| --- | --- |
| candidate | 一組表名與欄位白名單內的完整事實，待人工判斷。收錄人物、履歷、名冊、遞補、區劃、席位、代理、出缺、事件或佐證。席位以 ruleSource 對應任務來源，其餘以 source 核對。禁止攜帶刪除指令。 |
| deferred | 缺月、同名待辨、來源歧異或缺少依據，保留原因。 |
| failed | 缺文、拒絕存取、缺字或格式變更，可附 retryAfter 日期，沒有自動重試。 |

每筆可附 elapsedSeconds 記錄實測秒數。資料格式見 [collection.ts](tools/history/collection.ts)。結構驗證無法代替人工檢查公開性。這套工具沒有上網抓取、定時排程、自動裁決或自動提交功能。
