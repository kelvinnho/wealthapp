# Wealth · 個人財務管理 PWA（專案說明與 AI 開發交接手冊）

> **當前版本**　Stage 6 r16 · 套件 `2.2.16` · 快取標記 `v2.2-stage6-r16` · 帳本格式 `1.9`。檔名沿用 r9，方便既有連結及 AI 引用持續有效。
>
> **定位**：專為港澳多幣種環境設計的純前端離線優先（Offline-First）個人資產、信用卡找數、保單與收支管理 PWA。
>
> **本文件用途**：
>
> 1. **給開發者／使用者（README）**：快速回顧各模組功能、核心會計邏輯與操作細節，避免日後遺忘。
>
> 2. **給 AI 助手（Handoff Context）**：在新對話中貼上或附上本檔，即可立即掌握架構、資料結構、不可破壞的帳務不變量（Invariants）與更新規範。

**閱讀路線**　了解功能可先看第 2–5 節。換機或搬網站看第 6 節。從 GitHub 取回、修改、編譯和發布看第 7 節。交給另一位 AI 接手時，提供本文件與相關模組，並使用第 8 節的提示詞。

## 1. 一筆資料如何由手機進入帳本

1. 手機從 GitHub Pages 取得 `index.html`、已編譯的程式和樣式。React 及樣式隨網站提供，日常記帳可離線使用。Service Worker 完整取得本版發布檔後才安裝成功。
2. 使用者在功能頁確認交易，畫面呼叫 `window.WealthStore` 的帳務操作。Store 更新相關交易、餘額或持倉，再通知訂閱畫面的 React 元件。涉及多個頁面的金額計算應由 Store 共用。
3. 帳本在手機瀏覽器內保存。完整狀態包含 `meta`（版本、基準幣種、匯率等）、`accounts`、`cards`、`transactions`、`investments`、`categories`、`pools`、`splitRules` 及 `wealthSnapshots`。公開網站提供程式，私人帳本另由本機 JSON 或已設定的 Gist 備份。

* **本機持久化引擎（雙層儲存）**：

  * **主資料庫**：`IndexedDB`（DB: `WealthLedgerDB` / Store: `kv` / Key: `wealth_pwa_state_v19`），以同一個交易比對版本再寫入，容量依裝置配額而定。

  * **快速啟動鏡像**：`localStorage`（僅在序列化後小於 `1.6M` 字元／約 3.2MB 時同步寫入，避免觸發 `QuotaExceededError`）。

  * IndexedDB 可用時先提交正式帳本，再更新快速鏡像。若 IndexedDB 無法使用，後備路徑需要 Web Locks 才能協調分頁寫入。畫面出現儲存失敗時，先保留該頁並匯出 JSON；普通寫入失敗可按「重試」，若訊息指出其他分頁已修改，先保存兩邊的資料再重新載入。

* **預設幣種與匯率**：預設基準幣種 `MOP`，內建 `MOP / HKD / USD / CNY / TWD / JPY` 匯率換算引擎。

## 2. 檔案目錄與模組職責

```
/
├── index.html          # PWA 入口、iOS 視窗高度校正、淺/深色主題 CSS 引擎、字級縮放引擎
├── manifest.json       # PWA 清單（standalone、portrait、圖示與版號）
├── sw.js               # Service Worker（版本化離線快取）
├── apple-touch-icon.png / icon-192.png / icon-512.png
├── assets/             # 自動產生的 wealth.js、wealth.css、licenses.txt
├── scripts/build.cjs   # 合併 JSX、編譯 CSS、收集授權及更新 HTML 內嵌腳本的 CSP 雜湊
├── test/               # ledger.test.cjs 測試帳務與備份；release.test.cjs 測試發布與快取
├── package.json / pnpm-lock.yaml / pnpm-workspace.yaml / .gitignore
├── wealth_pwa_stage_6_r9.md   # 本手冊，隨原始碼保存
└── js/
    ├── store.js        # 【核心狀態庫】CRUD、帳務運算、遷移、儲存、還原與診斷
    ├── cloud.js        # 【雲端同步】雲端備份與拉取整合（呼叫 Store.hydrateFromCloudState）
    ├── ui.js           # 【共用元件】Icon、BottomSheet、NumericInput、SegmentedControl、計算機與手勢 Hook
    ├── mod1_wallet.js  # 【模組 1：銀包活期】銀行/電子錢包/券商現金、多幣種餘額、虛擬預留、活期高息、同行換匯
    ├── mod2_cards.js   # 【模組 2：信用卡】截數/到期日週期、本期/下期帳單、跨池歸墊與主戶找數計劃
    ├── mod3_ledger.js  # 【模組 3：明細與記帳】捲動同步日曆、5 類型記一筆編輯器、預約與週期帳務、代墊借貸結清
    ├── mod4_wealth.js  # 【模組 4：定存與投資】定期、美債、股票/ETF、保單（ILAS/儲蓄）、定投 DCA、AI 結單 JSON 同步
    ├── mod5_reports.js # 【模組 5：報表統計】收支（分類/趨勢/環比同比/用途限值）、資產負債表、投資與結單業績分析
    └── app.js          # 【主殼層】底部導覽列、＋ 快捷按鈕、設定頁、資料備份匯入與系統診斷

```

維護時直接修改 `js/` 下的對應模組。`scripts/build.cjs` 依序載入 Store、Cloud、共用 UI、模組 1–5 及 App 主畫面，用 esbuild 打包 React 與 JSX，並用 Tailwind 掃描 HTML 及各模組產生 CSS。例如改信用卡列表的排版，先找 `mod2_cards.js`；改找數如何扣款，還要核對 `store.js` 與報表。只在 GitHub 網頁編輯模組後，手機仍會載入原來的 `assets/wealth.js`，發布前要完成第 7 節的建置。

## 3. 五大核心模組功能總覽

### 模組 1：銀包活期（`js/mod1_wallet.js`）

* 管理 `BANK`（銀行）、`EWALLET`（電子錢包）、`BROKER`（券商現金）帳戶，單一帳戶支援多幣種餘額。

* **虛擬預留款項（Allocations）**：可在活期餘額內劃分專款（如應急備用金、旅行基金），自動計算「自由可用餘額」並偵測超額預留（Overflow），但**不會阻擋實際扣款**（僅在真實餘額透支時跳出警告）。

* **活期高息引擎**：支援「每日自動滾存（`DAILY_AUTO`）」或「每日計息累積待結算（`ACCRUE`）」，開啟 App 時由 `syncDailySavingsInterest()` 自動補算。

* **同行外幣兌換 & 電子錢包增值**：直接產生對應 `TRANSFER` 紀錄並更新雙邊餘額。

### 模組 2：信用卡與跨戶找數（`js/mod2_cards.js`）

* 自動依卡片 `statementDay`（截數日）與 `dueDay`（到期日）計算「本期已出帳（`BILLED`）」與「未出帳下期（`UNBILLED`）」週期與倒數天數。

* **跨用途歸墊與主戶找數引擎**：

  * 每筆刷卡消費皆帶有 `poolId`（用途分類），而每個用途可綁定專屬找數戶口（`settlementAccountId`）。

  * 系統自動統計各用途戶口需轉入該卡「主找數戶口（`autoPayAccountId`）」的歸墊金額（`getCardSettlementPlan` / `getAllCardsTransferPlan`）。

  * 支援一鍵執行「跨戶歸墊轉帳（`cardReimbursement`）」及「主戶找數（`payCardBill`）」，並於明細頁提供專屬安全編輯與成對撤銷。

### 模組 3：日常明細、記一筆與預約（`js/mod3_ledger.js`）

* **凍結頂部日曆**：支援週視圖／月視圖切換、左右滑動切月；捲動下方明細列表時，日曆會自動同步高亮目前檢視的日期。

* **「＋」記一筆編輯器（`TransactionEditorSheet`）**：

  * 5 種交易類型：`EXPENSE`（支出）、`INCOME`（收入）、`TRANSFER`（轉帳）、`RECEIVABLE`（應收代墊）、`PAYABLE`（借貸入帳）。

  * 內建 4×5 四則運算鍵盤、橫向 2 行分類／小類選擇器、跨幣種自動折算與實扣微調、自動依日期判斷信用卡本期／下期。

  * **新增支出的預選分類（r15）**：`Store.suggestExpenseCategory` 直接讀取本機帳本，以這筆交易填寫的日期及時間為準。過去 60 天內，前後 90 分鐘曾在至少兩個不同日期使用的「大類＋小類」會優先；按出現日數選擇，同分用較近期的一組。23:50 和 00:10 可以屬於同一時段。若沒有時段習慣，沿用交易時間最近的一筆有效支出分類；首次記帳則沿用分類清單首項。已刪除分類、預約自動產生的支出及保單醫療拆單不參與建議。

  * 補記時更改日期或時間，可重新取得預選。手動選過分類後，此筆沿用你的選擇。自動連結的用途池跟隨預選分類；手動指定的用途池不因改時間而重設。編輯舊交易時顯示原有分類。此功能可離線使用，無需額外設定、模型或雲端傳輸。

  * **原生手勢**：支援左右滑動切換 5 種交易類型；在頂部標題列或表單頂端**向下拉即可取消並收回**。

* **預約與週期帳務（`SplitRulesSheet`）**：

  * 支援 `INCOME` / `TRANSFER` / `EXPENSE` / `POLICY`（保單供款），頻率支援每月、每年、手動。

  * 開啟時所有項目預設不勾選，可單獨勾選執行，亦可按「全選待執行」批次入帳。

  * 支援保單供款自動拆單（儲蓄主約 ＋ 醫療附加保障）及跨保單 FPDA 股息抵扣。

### 模組 4：定存、投資與保單（`js/mod4_wealth.js`）

* **4 大資產類別**：`FIXED_DEPOSIT`（定期存款）、`TBILL`（美國國債／債券）、`STOCK_ETF`（股票／ETF）、`INSURANCE`（儲蓄／投資保單）。

* **開立模式防呆**：區分「新開立（強制檢查帳戶餘額並扣款）」與「補錄既有持倉（不動活期餘額）」，刪除生效項目時可選擇是否退回本金至活期。

* **定期／美債到期處理**：支援「本息入活期」、「本金續存領息」、「本息全額滾存」。

* **股票／ETF 定投計劃（DCA）**：設定頻率、扣款日、金額與預設手續費，到期自動提醒並一鍵執行。

* **保單專屬管理**：

  * 區分 `ILAS`（投資相連保單）與 `SAVINGS`（傳統儲蓄保單）。

  * 追蹤帳面值、退保參考值、FPDA 股息儲備、歷史累計派息、累計內扣費用及底層基金明細（`subHoldings`）。

  * 支援「完結／停止保單（滿期／退保／停保）」並自動停用關聯預約提醒。

* **AI 結單 JSON 統一同步（核心 Skill）**：

  * 內建最新版 AI 提示詞（`UNIFIED_AI_PROMPT`），支援自動辨識券商結單（`wealth-broker-sync-v1`）與保單結單（`wealth-policy-sync-v1`）。

  * 匯入前即時顯示差異預覽（新增／更新／清倉／現金變動），確認後自動更新持倉、現金並建立結單快照。

### 模組 5：報表與統計分析（`js/mod5_reports.js`）

* **收支分頁**：

  * `分類`：互動甜甜圈圖 ＋ 大類／小類下鑽明細。

  * `趨勢`：雙柱狀圖（純收入 vs 純支出）＋ 期均統計與最大單筆開銷洞察。

  * `對比`：支援按期（MoM 環比）與按年（YoY 同比）各類別增減比較。

  * **用途資金池限額（r16）**。在「設定 → 資金池管理與找數戶口」編輯個別用途的「限額週期」。選「每月限額」時，年報使用月額 × 12，自訂區間按天數 ÷ 30 折算。舊帳本沿用每月設定。選「只設年度限額」時，直接填寫全年金額，年報以所選年份的累計開支計算使用率、剩餘或超支。限額留空或填 0 代表不限額。
  * 只設年度限額的用途在月報和自訂區間有計入開支時，會顯示實際金額及佔比；沒有計入開支時省略該列。年報會列出有年度限額但未有開支的用途。交易本身的「僅計入年度進度」（`YEARLY_ONLY`）仍按交易設定歸入報表，月檢視另有摺疊提示。
  * 帳本中每個資金池以 `limitPeriod` 指定 `MONTH` 或 `YEAR`，分別使用 `monthlyLimit` 或 `annualLimit`。更改週期後以新設定顯示各期報表，原有交易保留。JSON 備份及 Gist 同步沿用同一資金池資料。

* **資產分頁**：總淨資產、負債率、資產配置條、資產負債明細、外幣分佈、銀包用途分佈。

* **投資分頁**：

  * `總覽`：純投資總值（**嚴格不含保單**）、被動現金流預測（活期高息＋定期債加權年利率）、資金流動性分佈、前 5 大持倉集中度。

  * `定期債`：依剩餘到期天數（全期）或期內狀態（年度／自訂）分組排期。

  * `保單`：將投資相連保單（含息回報率）與傳統儲蓄保單分開獨立統計。

  * `業績`：支援「全部結單」或「單一帳戶結單」篩選；上方結算卡與互動走勢圖會即時跟隨篩選結果計算（選「全部結單」時以各帳戶最新結單合併計算，絕不重複累加同一帳戶），下方獨立列出每份結單自身內容。

## 4. 核心會計邏輯與不可破壞規則（AI 開發必讀）

在修改或擴充任何功能時，**必須嚴格遵守以下帳務與系統不變量**：

1. **純淨流水原則（Plan A）**

   * 新開立定期、買入股票／ETF、定投扣款、賣出回款或定期本金歸還，皆**直接調整銀行／券商餘額**，不寫入日常消費流水（避免污染每月收支與儲蓄率）。

   * 只有真正的「收益」（定存息、美債息、股息、活期利息）才寫入 `INCOME`（分類 `cat_dividend`）。

2. **保單供款雙軌制（`POLICY_CONTRIB`）**

   * `POLICY_CONTRIB` 交易**絕不計入**日常純支出與儲蓄率，但會依據 `budgetScope`（`BOTH` / `YEARLY_ONLY` / `EXCLUDE`）計入「報表 ➔ 收支 ➔ 用途」的預算進度條。

   * 醫療附加保障（`medicalRiderAmount`）拆單後記為一般 `EXPENSE`（`cat_health`），並以 `pairedTxId` 與主約供款綁定，刪除時成對撤銷。

3. **FPDA 派息不滅原則**

   * 提領或抵扣保單 FPDA 儲備金時，只扣減 `fpdaBalance` 並累加 `cumulativeRedeemed`，**絕對不可扣減 `cumulativeDividends`**，確保保單全期含息總回報率計算準確。

4. **結單快照獨立性（`scope: 'STATEMENT'`）**

   * 每次透過 JSON 同步券商或保單結單時，`wealthSnapshots` 內只記錄**該份結單自身包含的持倉／保單與市值損益**，不可將其他帳戶或全組合資產重複塞入該結單。

5. **成對借貸結清（`RECEIVABLE` / `PAYABLE` ⇄ `LOAN_SETTLEMENT`）**

   * 結清代墊或借貸時產生 `LOAN_SETTLEMENT` 並雙向關聯（`settlementTxId` / `linkedLoanId`）；刪除結清單會自動將原單回復為未結清，刪除已結清的原單則成對刪除並還原雙邊餘額。

6. **手機端零截斷排版（390px 基準）**

   * 大額金額（百萬級 `MOP$ 1,000,000.00`）在報表頁一律使用 `FullMoney` 自動縮放元件；主卡右側膠囊標籤置於第一行標題列，第二行完整留給金額，避免在 `data-font-scale="large"` 模式下爆框。

7. **iOS PWA 狀態列設定（刻意維持方案 C）**

   * `index.html` 維持 `apple-mobile-web-app-status-bar-style="default"` 與淺色優先 `#F2F4F8`；使用者已確認維持此設定（深色模式頂部保留白條可接受，無須強制改動或要求重加主畫面）。

8. **外幣、信用卡與沖銷**

   * 借貸結清、刪除結清單及錢包增值，要按每個戶口的實際扣款或入帳幣種與金額更新。匯率須保留小數精度，尤其是 JPY；切換基準幣種時，各幣匯率須按新基準重算。
   * 信用卡截數、跨用途找數、部分付款及撤銷，都要以各用途尚欠金額計算。已找清的舊消費不能在下一期重新列入欠款。
   * 即使供款只有醫療部分，撤銷時也要按原紀錄還原實扣金額和來源保單的 FPDA。舊帳本遷移時保留使用者的保單號碼及可判定的主約供款估值行為；供款是否增加保單估值可在「保單進階參數」調整。

9. **結單重匯與歷史報表**

   * 相同代號可能出現在不同券商戶口。預覽、更新及清倉只影響所選戶口；同一戶口同一份券商結單再次匯入時更新原快照。
   * 比較不同基準幣種的歷史快照時須換算至報表基準。保單業績按個別保單辨識；同一保單出現在多份結單時避免重複累計。新版修正計算與往後的操作，舊版已寫入的異常餘額仍應按原結單核對。

## 5. 內建 AI Skills（結單 PDF 轉 JSON 規格摘要）

使用者日常可將券商或保險公司 PDF 結單上傳給 AI，並貼上 App 內「定存與投資 ➔ 結單同步 ➔ 複製 AI 提示詞」取得標準 JSON 匯入：

* **券商／銀行股票結單（`schema: "wealth-broker-sync-v1"`）**：

  * 支援 `broker`、`accountRef`、`statementDate`、`periodStart`、`periodEnd`、`cashBalances`、`positions`、`closedPositions`、`periodSummary`（含 `twrPct`、`netDividends`、`realizedPnl`、`commissions`、`brokerInterest`）。

  * 防呆：銀行證券日結單若無獨立證券現金，須填 `cashBalances: []`；`closedPositions` 僅放期末持股歸零標的。

* **保險保單結單（`schema: "wealth-policy-sync-v1"`）**：

  * 支援多份保單合併於 `policies[]`，必填 `policyKind`（`"ILAS"` 或 `"SAVINGS"`）。

  * 防呆：結單未列明累計本金時 `principal: null`（保留 App 既有本金）；未列明 FPDA 總結餘時 `fpdaBalance: null`（自動累加本期 `periodDividends`）。

這個提示詞產生的 JSON 要從「結單同步」匯入。設定中的「從 JSON 還原帳本」只接受整份帳本備份。測試、教學範例及程式開發對話使用模擬結單；公開提交前亦須核對打包後的程式及文件。

## 6. 手機備份、搬遷與 Gist 同步

| 情境 | 怎樣操作 |
|---|---|
| 備份帳本 | 在舊 App「設定 → 匯出 JSON 帳本備份」。到手機「檔案」確認下載成功，記下主要戶口餘額和最新交易。這份完整帳本是明文，請私下保存。 |
| 從 JSON 還原 | 在目標 App「設定 → 從 JSON 還原帳本」選檔，核對確認畫面的戶口數與交易筆數。還原會取代當前帳本。程式先驗證格式版本、必要欄位、ID 與金額，成功保存後才切換。需要撤回時，在設定選「取回上次還原前的帳本」。 |
| 同網址更新 | 保留原有主畫面圖示。連網開啟一次，關閉同網站的分頁及 App，再重開，讓新 Service Worker 接手。請保留網站資料，以免移除本機帳本。 |
| 換 repo、網址或手機 | 先在舊 App 匯出並暫停記帳。在新網址加入主畫面，從新圖示打開，核對現有帳本，有需要才還原。重開並核對餘額與最新交易後，再恢復同步及移除舊圖示。同一 GitHub 帳戶下的不同專案路徑可能共用瀏覽器的同源儲存，新網址不一定有空白帳本。 |

### Gist 的連線及衝突處理

1. 在「設定 → 雲端自動同步與本機儲存 → 連線與加密」輸入有 Gist 讀寫權限的 GitHub token 和同步加密密碼，可指定原有 Gist ID。程式只接受登入帳戶擁有的 Secret Gist。留空 ID 會先尋找既有備份，找不到才建立新 Gist 並立即上傳。既有綁定沿用上次的 ID。
   - 預設只在當次開啟期間使用憑證。重開時會顯示「已綁定，待解鎖」，保留 Gist ID 及同步偏好。
   - 在自己的手機勾選「記住此裝置」並確認連線，下次開啟同一路徑的 PWA 會自動解鎖；在線且符合「每日」或「修改後」的設定時才上傳。PWA 完全關閉期間沒有排程執行。
   - 本機 Web Crypto 金鑰不可匯出，存於 IndexedDB。Token 與同步密碼經 AES-GCM 加密後存於瀏覽器；裝置金鑰與憑證均不包含在帳本 JSON 或 Gist 備份內。可操作此手機 App 或在相同網站來源執行程式者仍可使用憑證，請只在信任的裝置與網站上啟用。
   - 取消勾選會立即移除已保存的憑證，本次仍可繼續同步；「斷開此裝置雲端連線」也會移除綁定。若清除了網站儲存、換機或憑證已失效，需要重新解鎖。
2. App 先保存本機帳本，再用 Web Crypto（PBKDF2-SHA256、AES-256-GCM）加密主帳本與分年交易檔。外層清單仍會列出年份、筆數、版本和雜湊。持有 Secret Gist 連結的人可以讀到清單及加密檔案，請保管連結和密碼。[GitHub Gist 可見性與修訂歷史](https://docs.github.com/en/get-started/writing-on-github/editing-and-sharing-content-with-gists/creating-gists)
3. 上傳前後會驗證備份；拉取時核對清單、年份、雜湊及筆數，通過才還原。預設會在 App 開啟、已解鎖且在線時檢查每日備份，也可開啟修改後自動備份。首次連接舊 Gist 或兩部裝置先後改帳時，App 可能要求選擇方向。先匯出兩邊尚未備份的帳本，再比較最新交易。雲端較完整就還原；確定本機為準才選「強制本機覆蓋雲端」。同步以整份帳本為單位，兩邊各自新增的紀錄要核對後補錄。
4. 舊明文備份可還原，新版成功上傳會加密本次主帳本與全部年份。換密碼時，先以原密碼解鎖，再於同一次開啟期間設定新密碼並完成上傳。歷史加密版本仍需當時的密碼；曾上傳的明文可能保留在 Gist 的舊修訂。共用同一 Gist 的裝置應先更新至相容版本才恢復同步。

## 7. 從 GitHub 重新編譯、驗證及發布

### 7.1 新 repo 應保存哪些檔案

| 用途 | 提交到 repo 的項目 |
|---|---|
| 原始碼、建置及測試 | `js/`、`scripts/`、`test/`、`package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`.gitignore` |
| GitHub Pages 直接發布 | 完整的 `assets/`、`index.html`、`sw.js`、`manifest.json`、`apple-touch-icon.png`、`icon-192.png`、`icon-512.png` |
| 專案交接 | 本手冊 `wealth_pwa_stage_6_r9.md`。與程式碼一起保存，之後 clone 就會取得同版說明。 |

建新 repo 時將以上項目放進根目錄，讓 `assets/` 與 `index.html` 位於同一層。`node_modules/` 和 `.pnpm-store/` 可重新產生，已列入 `.gitignore`。真實帳本、結單、token 及同步密碼另行私下保存。重建程式後，個人帳目仍需從手機或備份取回。若舊 repo 曾公開個資，其可見性與提交歷史需要另外處理。

### 7.2 換電腦或從零重建

1. 準備 Git、Node.js 和 pnpm。已驗證的組合為 Node.js `24.22.3`、pnpm `11.25.0`。第一次安裝依賴需要連網。
2. 首次下載時，在 GitHub 專案的 **Code → HTTPS** 複製網址。以下 PowerShell 範例的引號內文字請換成實際值。已經 clone 的本機副本，在根目錄執行 `git pull --ff-only` 即可更新。下載的 ZIP 也能編譯；日後要用 pull 更新，請用 clone 取得副本。

   ```powershell
   git clone "貼上你的 repo HTTPS 網址"
   cd "新下載的專案資料夾名稱"
   ```

3. 在看到 `package.json` 的那一層依序執行，每一步成功才繼續。

   ```powershell
   pnpm install --frozen-lockfile
   pnpm run build
   pnpm test
   ```

   第一行安裝鎖定版本的依賴。第二行重新產生 `assets/wealth.js`、`assets/wealth.css` 和 `assets/licenses.txt`，並更新 `index.html` 內嵌腳本的內容安全政策（CSP）雜湊。第三行執行帳務、儲存、Gist 和發布測試。修改 JSX、Tailwind 類別或 HTML 內嵌腳本後也要重建再測試。

4. r13 已在乾淨目錄重新安裝及建置，三個產物與原發布檔逐檔雜湊相同，14 項測試通過。Gist 測試使用模擬服務。實際發布後，手機更新、離線啟動及私人帳本還原要在裝置上確認。

### 7.3 改完一個模組後如何發布

1. 修改相應的來源模組。如果要發布新程式版本，先對齊下表，再執行第 7.2 節的建置和測試。只修改手冊時可直接提交 Markdown。

   | 位置 | 核對內容 |
   |---|---|
   | `js/store.js`、`package.json` | 更新 `APP_VERSION` 與套件版本。只有帳本資料格式確實改變時才調整 `SCHEMA_VERSION`，並處理舊格式遷移。 |
   | `index.html`、`manifest.json` | 更新發布資源與圖示的 `?v=`，包括註冊 `sw.js` 的網址。 |
   | `sw.js` | 更新 `CACHE_NAME` 和 `CORE_ASSETS`，與 HTML、manifest 的網址一致。建置腳本不會自動遞增快取版本。 |
   | `test/release.test.cjs` | 快取測試寫有本版、前版及其他網站的樣本名稱。換版時核對預期值，保留「只清理本 App 舊快取」及「資源不全則安裝失敗」的驗證。 |

2. 用 `git status --short` 核對變更，將修改的原始碼、測試、文件和重新編譯後有變更的發布檔一起 commit、push。若用 GitHub 的 **Add file → Upload files**，同樣保留目錄層次並一起提交。目前 repo 沒有自動執行 `pnpm run build` 的發布流程。
3. GitHub Free 使用 **Public** repo。在 **Settings → Pages** 選 **Deploy from a branch → main → / (root) → Save**；若自己用了其他發布分支，請選該分支。部署成功後按 **Visit site**。404 時先核對分支和目錄；頁面空白時，先確認同一發布目錄內有 `assets/wealth.js` 和 `assets/wealth.css`。[GitHub Pages 發布設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. 在手機連網完整開啟新版，關閉再重開，核對本次改動的功能，再離線重開一次。若仍看到舊版，先關閉同網站其他分頁，再檢查部署結果及快取版本。保留手機的網站資料與帳本備份。

## 8. 可直接貼給下一位 AI 的開發提示詞

提供本手冊、對應版本的 repo 及本次需求。以下段落可直接複製，最後一行填上你希望完成的改動。

> 請先閱讀根目錄的 `wealth_pwa_stage_6_r9.md`，再核對目前版本的原始碼和測試。這是港澳多幣種、離線優先的個人記帳 PWA，使用繁體中文。使用者在手機主畫面操作，已有本機帳本和歷史備份。
>
> 依第 2 節定位模組。各功能畫面在 `js/mod*.js`，共用帳務邏輯在 `js/store.js`，雲端同步在 `js/cloud.js`。`assets/` 由建置腳本產生。新增模組時，核對建置腳本的載入順序及入口依賴。
>
> 先追蹤完整操作，從畫面、Store 到儲存及報表。按本次改動挑選相關情境驗證：金額處理要考慮實扣幣種、找數、撤銷及重複匯入；儲存或同步要考慮舊資料、寫入失敗、還原點與多裝置衝突。使用模擬帳本、模擬 Gist 和虛構識別碼。
>
> 改好後按第 7 節重建、測試。交代修改的來源模組、驗證結果、對既有帳本／Gist／手機快取的影響，以及尚需實機確認的項目。功能、欄位或操作方法有變時同步更新手冊。
>
> 本次需求及可用來確認成功的例子：〔請填寫〕
