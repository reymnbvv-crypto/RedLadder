# 1D.8 全國生涯抽樣與重播

[六輪對照](CAREER_1D_VALIDATION.md#六輪核對表) · [分批審查](../reviews/REVIEW_1D.md) · [等待時間](CAREER_1D_PERFORMANCE.md) · [提交與交付](../../PROGRESS.md#1d-執行進度)

## 樣本與方法

- **一般生涯。** 1979 年 1 月及 1991 年 7 月，各 30 個種子，均為 1～30。每年代九種玩家策略及一組無玩家推演，各走寬鬆、標準、寫實一局，合計 54 局玩家和 6 局無玩家。玩家採 22 歲、已婚、黨員、隨機分發、標準死亡設定和「重點親議」。高風險謀利用高幹子弟和法律專業，其他玩家採工農家庭和農業專業。按種子和起點輪換寬鬆、標準、寫實。觀察 46 年或至死亡，每半月記一次能履職的狀態，另存每次輸入。無玩家組計全體人員，個人分布只取玩家組。
- **策略。** [日程與候選](../../tools/career/sample/policy.ts)依可用操作及當期條件選擇。回文依[行動順序](../../tools/career/sample/choices.json)、是否有對口分工、財力、調研已知風險等篩選。相同優先度以行動識別碼排序。申請、受邀、同意、實際承辦或到任分列。另用第一個可用選項作對照，避免受人事會前調整選項順序影響。
- **對照。** 與[改動前基準](CAREER_1D_VALIDATION.md#改動前基準)配對的 20 局取兩年代各 1～10 號種子，使用原來五種策略及年限。取樣依[調整後的正式規模](../../DECISIONS.md#1d-跨批驗收)，與結果無關。每年代每種策略兩局，三檔難度都有涵蓋，但這 20 對不足以單獨估計每種策略在每檔難度的差別。另取固定首項、餘生與兩種委託對照。同種子不保證相同世界，分支後的機會和可用選項可能不同。[刻意涉險](CAREER_1D_VALIDATION.md#正常報到的重刑路線)另存操作，不列入主分布。
- **分母。** 1991 年直開先推進 300 期，此段不計。各局從報到後第一期分年，年度平均排除不足 24 期，初始設定與報到當日答覆另查。名冊範圍內所有機關的缺額、達成基本條件的期數、玩家徵詢輪次、入榜人數和到任人數都用不同分母。達基本條件尚受地域、候詢、舉薦、補議等限制。快轉資料不足以精確定位等待時列範圍。
- **解讀。** 這些是遊戲模擬的觀察值。高階樣本較少，尤其不能用少數個案推算現實晉升率。按難度彙總的各組人員、路線及年代構成不同，無法據此單獨歸因。

### 產生與查核

Node.js 24.22.3。規則摘要 `8c1bd2579d885af30a68c5125d5c2a257faa04f90a527e6eca0cc3cb1756e724`，涵蓋遊戲程式、劇本及抽樣工具。每局有輸入和整局狀態摘要。合併核對重複、漏局、版號、場次及各分片的摘要。封存保留共用指令字典、每局逐筆日期、指令及期末比對值。重播只依輸入逐筆執行，另以 `verify` 重做策略及統計。舊版封存請用[該版程式](https://github.com/reymnbvv-crypto/RedLadder/commit/dd3f686edbe285ec2faf0864506a905a6dc43fc9)查驗。

從專案根目錄執行。下例依序執行。分片只影響工作分配，完成後依場次鍵核對正式清單。通用彙總器預設比較舊的 200 局模板，1D.8 的完整性以專用清單為準。請使用新的輸出目錄。個別分片中斷可在相同指令加 `--resume` 接續。

```sh
mkdir -p .local/acceptance
for suite in career baseline
do
  count=30
  if [ "$suite" = baseline ]; then count=10; fi
  for i in $(seq 1 5)
  do
    node tools/career/sample.ts run --suite "$suite" --count "$count" --shard "$i/5" --trail --out ".local/acceptance/$suite-$i.jsonl"
  done
  node tools/career/acceptance1d8.ts check --suite "$suite" .local/acceptance/"$suite"-*.jsonl
  node tools/career/sample.ts merge .local/acceptance/"$suite"-*.jsonl --suite "$suite" --out ".local/acceptance/$suite.json" --report ".local/acceptance/$suite.md"
  node tools/career/sample.ts archive .local/acceptance/"$suite"-*.jsonl --out ".local/acceptance/$suite-inputs.json"
done
```


### 先期樣本與指定複驗

調整名額當下已跑完 28 局。原件使用[先期整合提交 5367f32](https://github.com/reymnbvv-crypto/RedLadder/commit/5367f32b7ede7e0611ab401f7ac389699da0d1c7)，規則摘要 `1e959fc276ee16a650db55e50286a2d7f287b2541516022980c620f979d897e4`。[原操作及摘要](CAREER_1D8_RECHECK.json)有 25 局玩家、3 局自治，合計 12,606 次輸入。1979 年與 1991 年的種子 1～4、9～12、17～20、26～29 均已排入縮減後的清單，其中先跑完的是這 16 個 1979 年開局及 1991 年開局中除 4、12、20、29 以外的 12 局。原分片合併兩次，封存逐位元相同。對照用的 1C.8.6 直接沿用原始封存，不重新抽樣。

先期 25 名玩家有 24 人退休。第 17 號兩局的最後實任和退休後職級不同，查出部分地市、省直在降職後找不到該級編制。同期也查到中央紀委的副處職缺缺少可供徵詢的來源。這兩處修正會改變整個名冊和後續玩家可見選項。**原場次和原件保留**，同一場次按修正版複驗後只計一次。原件供追查修正前後差異，不能更換摘要併入不同規則。核對時以相同開局條件和策略重新做決策，若舊選項已不存在，就不能原樣執行舊指令。

在上述先期提交執行下例。1979 年種子 17 已以 428 筆輸入由報到逐筆核對至第 1,104 期，期末狀態相符。

```sh
node tools/career/sample.ts replay docs/validation/CAREER_1D8_RECHECK.json --id 1979/17/標準/高風險謀利/重點親議/46
```

### 餘生、委託與重播

另開分片做 9 局專項。固定首項與一般工作各跑兩個年代的完整餘生。委託對照以同一開局的逐案親議、重點親議及委託日常各一局為一組。1979 年種子 2 的標準難度、一般工作、重點親議已在長局清單，直接沿用這一局。因此兩組委託只需另跑五局。選擇固定首項時仍按遊戲當下允許的選項操作。

```sh
node tools/career/sample.ts run --seed 2 --difficulty 標準 --route 固定首項 --years life --trail --out .local/acceptance/extra-first.jsonl
node tools/career/sample.ts run --seed 2 --difficulty 標準 --route 一般工作 --years life --trail --out .local/acceptance/extra-standard.jsonl
node tools/career/sample.ts run --seed 2 --difficulty 標準 --route 一般工作 --orders paired --years 46 --trail --out .local/acceptance/extra-paired.jsonl
node tools/career/sample.ts run --year 1991 --seed 2 --difficulty 標準 --route 一般工作 --orders 重點親議 --years 46 --trail --out .local/acceptance/extra-major.jsonl
node tools/career/sample.ts archive .local/acceptance/extra-*.jsonl --out .local/acceptance/extra-inputs.json
node tools/career/sample.ts replay .local/acceptance/career-inputs.json --id 1979/2/標準/一般工作/重點親議/46
```

### 版本差異核對

- 修正同案重複撤職前，另有 5 局 1979 年分片已完成，種子為 1、7、13、19、25。按原條件核對，五局的玩家輸入和各欄統計均一致。只有第 1 局的整體世界摘要也一致。這些檢查沿用相同場次，未增加正式樣本的局數。
- [正常報到的調研上限](CAREER_1D_VALIDATION.md#主持調研與休養)從第 91 期同一狀態分三路複測。調整任用及處分後，前段操作、各次職務、業務能力、精力、線索庫存及停研輸出均與先期封存相同。
