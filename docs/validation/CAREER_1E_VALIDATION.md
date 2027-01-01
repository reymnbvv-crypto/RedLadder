# 《仕途》1E 分批驗收

[開發進度](../../PROGRESS.md#1e-升遷與接班) · [設計定案](../../DECISIONS.md#1e-完整仕途與接班) · [獨立審查](../reviews/REVIEW_1E.md)

本頁把受控情境、普通開局和實際長局分開。第一段以 Node.js 24 做資料交接、型別、定向單元與瀏覽器測試及靜態建置。逐批由 GitHub Actions 跑完整驗證，沒有部署或取代 1D.8。任何受控升任或當選均不計入第二段的基層全程證據。

## 1E.1 任用與退離

- [任用](../../tests/national-appointments.test.ts)與[抽樣](../../tests/sampling-boundaries.test.ts)檢查正常提拔、久缺跨一級、批准人、批件失效、交接及再提拔，越級按實際原級計入。平調不會清除上一次破格。破格後以新級起算一般提拔。
- [退離](../../tests/leadership-tenure.test.ts)對照 1980、1991、2010、2018 的市委及省級職務，查到齡、限期留任、利害迴避、待職與正式退休。預告與日程分開核對。
- [日程](../../tests/balanced-career.test.ts)核對方針、自訂時段、臨時業務、精力與培訓。實辦格數取自結算，留在同版存檔。桌機及窄螢幕入口見 [career](../../tests/browser/career.spec.ts) 及 [orders](../../tests/browser/orders.spec.ts)。

本機四檔測例共 68 項通過，含修正測試出生年與同期其他退休者計數後複驗的 9 項退離案例。Chromium 定向 3 項通過，涵蓋報到、日程、不同難度、手機委託與離線重讀。完整驗證以各版提交的 Actions 為準。

[初版 015f41d](https://github.com/reymnbvv-crypto/RedLadder/actions/runs/53156933745) 的 Actions 在政治支持測例中有 5 項失敗。已本機重現，1991 年原已核定退休日的人選被按生日重新排除。只有跨過 2015 年 3 月適用界線的女幹部升縣處級才須重算，其他人仍依原核定日期。原政治支持與退離測例共 20 項複驗通過，保留原競爭斷言。
