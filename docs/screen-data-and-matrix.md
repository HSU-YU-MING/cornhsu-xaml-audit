# 共用畫面資料與跨平台彙整

## 共用畫面格式草案

[screen.schema.json](../schemas/screen.schema.json) 定義 UTF-8 JSON。讀取器以同一份 schema 驗證已知欄位，並檢查輸入路徑、控制項 ID 的唯一性與字型區段的字串範圍。

```bash
node scripts/screen.mjs samples/screens/pass.json
```

| 開工條件 | 資料約定 |
|---|---|
| 1.1 | 以 `screenFormatVersion` 表示畫面格式，目前為 1。 |
| 1.2 | 版本控制中的情境清單指定必要節點、必測規則、省略與單行政策。畫面資料記錄裁切、行數、高度、焦點等觀測。 |
| 1.3 | `runId` 搭配 App 完整 commit、匯出器版本、各輸入檔 SHA-256（完整雜湊或前 16 碼），以及四支工具各自的版本與 dirty 狀態。輸入路徑相對於 App 根目錄。 |
| 1.4 | 字級、寬高與畫面尺寸使用裝置獨立單位。字重用 1–1000 整數。`text` 記原文首段，多行文字以 `continuation` 記實際換行種類及後續文字。`resolvedFontRuns` 按順序記錄實際家族及其所涵蓋的 UTF-16 長度，覆蓋整個字串（含換行）。XamlFit 可用原料與自己的度量表校準 `requiredWidth`。**`requiredWidth` 一律是「不換行、不裁切時這段字要多寬」**；字串本身寫明換行（有 `continuation`）時，那幾段一定分行畫，所以是**各段裡最寬的那一段**，不是第一段、也不是各段相加（2026-12-28 補：ZeroCel 回報 XamlFit 只量第一段，而格式沒寫明這種情形）（2026-12-09 補；原本沒寫明，兩支產出端因此各交一個：第一支交單行的 97.49、第二支交換行後最長那一行的 60.88，兩個都講得通）。選單行的理由：換行後最長那一行取決於版面給它多寬，拿去跟 `actualWidth` 比永遠接近相等、什麼都判不出來；而 `lineCount` 已經讓消費端看得出它換行了、不會把它當溢出；XamlFit 靜態算出來的也是單行寬度，不同入口才對得起來。對比的選填色值使用 sRGB `#RRGGBB` 或含 alpha 的 `#RRGGBBAA`。⚠ **`actualWidth` 與 `actualHeight` 名字對稱，意思不對稱**，而這一版把它寫進綱要的 `description` 了（在這之前綱要對這幾格一句說明都沒有）：`actualWidth` 是**螢幕上真正看得到多寬**，也就是一路往上取每一層祖先的框交集 —— **不是**元素自己的寬（它可以溢出框外），也**不是**版面配給它的槽（那是面板的寬）；`actualHeight` 則是**文字自己排出來的高度**（所以 `lineCount` × 行高 等於它，是恆等式，不是可以拿來相減的兩個數）。兩支產出端都是靠一整段註解才沒寫錯這一格，而第一支真的錯過兩次（元素自己的寬、版面的槽，各錯在不同格），第二支的註解寫著「八格裡有五格兩者剛好一樣 —— 對錯了也看不出來」。**名字會騙人的欄位要在綱要裡就說清楚**，不然第三支產出端會照字面寫 `element.ActualWidth`，而消費端拿自己重算的寬度跟它比、對上了、然後說「放得下」。**`availableHeight` 是這一版新增的選填欄位**：`actualWidth` 真正的垂直對應（祖先交集的高）。量測入口要判垂直就缺這一個 —— 語料實查 3824 個 `TextWrapping=Wrap` 的元素裡，高度上界來自元素自己宣告的只有 91 個，來自同檔固定高度 Grid 列的有 582 個。匯出端說不出來就整格不寫；**消費端需要它而找不到的時候要說出來，不可以退回 `actualHeight`**（那是文字自己的高度，拿它當可見高度永遠是「剛好放得下」）。 |
| 1.5 | 無障礙資料分為 `observed`、`readFailed`、`notObserved`。`observed` 的空名稱是 `""`。有列入紀錄、尚未觀測的資源查找是 `Unknown`，實際查找失敗為 `NotFound`。 |
| 1.6 | 有效的焦點觀測包含受測截圖與同條件的正向對照，後者須同時預期可見及實際可見。`wait` 記錄等待條件、耗時（毫秒）。焦點框未能從正向對照確認時，用 `readFailed` 表示此次量測無效。截圖路徑相對於證據目錄。 |
| 1.7 | [七組樣本](../samples/screens) 及 [情境與各規則的預期](../samples/screens/expectations.json) 可供四支工具當回歸資料。樣本是合成資料，其中截圖路徑示範欄位用法。無法解碼、JSON 損壞、版本無法解讀或已知欄位無效時，讀取器回傳 2。相同格式版本可增添選填欄位，既有讀取器會略過未知欄位。 |
| 1.8 | **第二個產出端到位了（2026-12-09），四條驗收在固定案例與一個真的 App（Cornea）上都做過了；定稿與否留給作者點頭。** 真 App 那一輪換到兩件固定案例看不到的事，兩件都已經收斂：**`id` = 控制項的 `x:Name`，要寫進情境清單的控制項專案就得給它名字**（Cornea 實跑 61 個控制項裡 32 個沒有名字 → 指名不到；兩支產出端現在都會數出並印出這個數字，範本長出來的控制項是明文例外），以及靜態判的是文字位置、紀錄的單位是有 id 的控制項（第六種具名分類 `not-a-control-in-the-recording`）。細節見 `跨平台開工指令.md`。 第二支是 XamlFit 的 `prototype/CorpusRender`（`ScreenOut.cs`）—— 不同 repo、不同時間、為了不同目的寫的，而且自己就能把真實專案的 XAML 連同佈景字典與譯文交給真的 WPF 畫。證據見 `跨平台開工指令.md` 的「第二個產出端：四條驗收的實際結果」。需有第二個獨立產出端產出同格式資料並通過四條驗收（見 `跨平台開工指令.md` 的「驗收怎麼做」），才視為定稿。**驗收不是「跟靜態掃描的 findings 數量一致」** —— 那一版 2026-12-09 作廢：第二個入口存在的理由就是兩邊會不一樣（ZeroCel 757 組靜態全過、真 App 2.66:1），而且照字面做的話，一支直接抄靜態答案的產出端會完美通過。改成「每一處不一致都要落進具名分類，未歸類的為零」。**定稿擋的是格式再改，不擋工具發版**：`screenFormatVersion` 是 `const 1`、四支驗證器都實作 `const`，2026-12-09 實測把版本改成 2 四支全部拒收 exit 2，所以認不得的格式讀不過、不會被誤讀。產出端不限 `ui_snap_hook`（第一代那支工具已不在手邊，不該由它綁住定稿）：任何一支獨立寫成、而且**自己能從 WPF 專案匯出**的匯出器都算 —— 對上靜態 findings 這個驗收需要同一個 App 的靜態結果，而只有 WPF 專案有（XamlFit 與 XamlA11y 看到 `.axaml` 回報「沒有檢查」）。只能從別的 UI 技術匯出的產出端算第三支：它證明格式沒被某一種 UI 技術塑形，那是另一個保證，不頂替這一個。只有一個產出端時，格式等於照著那支的實作長，分不出哪些欄位是真的通用、哪些只是它剛好方便。 |
| 1.9 | 產出端可以只量得到一部分。控制項必填 `id`，其餘量測（`text`、`accessibility`、`resourceLookups`、`focus`、`colourMeasurement`、前景與背景色）至少要有一段；缺的那幾段由對應的工具各自回「沒量到」。要求四段齊備等於逼第一個產出端一次做完四件事，做不到就一個字都交不出來。一段量測都沒有的控制項是輸入錯誤——它會讓彙整看起來有資料，實際上誰都判不了。**空的 `resourceLookups` 不算那「一段」**（2026-12-24 起；在那之前綱要把它算進去，跟這一條矛盾）：空陣列是「看了這個控制項的查找，一次都沒走到」（XamlKeys 的 `no-lookup-reached`），跟別段量測放在一起是實話、照收，單獨一段卻沒有任何一支判得了。不觀測查找的匯出端整段不寫，不是寫一個空的。 |
| 1.10 | 量到的顏色寫在選填的 `colourMeasurement`，一個控制項一段。它一律是**合成之後**的 sRGB `#RRGGBB`（不接受帶 alpha 的八位寫法），必填 `composited`、`backgroundFromTextHiddenCapture` 與取樣框 `sample`。背景不是單一顏色（漸層、圖片、有邊框穿過文字）記 `backgroundNotUniform`，同一個控制項裡的字互相矛盾記 `runsDisagree`，連試都沒試成記 `readFailed`——這三種都**沒有地方放顏色值**，消費端要當未解析、點名位置、送人工複核，不是當通過也不是當 finding。 |
| 1.11 | **情境清單有自己的綱要了**（[scenario.schema.json](../schemas/scenario.schema.json)，`scenarioFormatVersion` 目前為 1，讀取器 `scripts/scenario.mjs`）。在這之前它只有散文，所以 1.2 的「政策住在版控裡」有地方住、卻沒有東西守：四支消費端各自手挑它要的鍵，而一個打錯字的政策鍵在每一支都是靜靜被忽略。⚠ **光拿綱要比對是不夠的**：手寫的驗證器沒有 `additionalProperties` 與 `patternProperties`，而 `controls` 與 `samples` 的鍵是任意的（控制項 id、樣本檔名），所以那兩段的形狀與「不認得的鍵要拒收」寫在程式裡。⚠ **版本從第一版就必填**，不是選填：選填的版本欄位等於沒有版本，認不得的版本會被誤讀而不是被拒收。**`controls[id].textContrast` 是這一版新增的那一格**（`required`／`non-text`／`exempt-inactive`／`exempt-decorative`／`exempt-logotype`，預設與缺值一律是 `required`），補的是 XamlContrast 在量測入口無話可說的那個洞：量測入口只拿得到像素與一個控制項 id，所以它分不出圖示字型與文字、看不到停用態的觸發器、也看不到壓抑註解 —— 靜態入口認的那些豁免在這裡**一格都寫不出來**。量過：兩個真的 App 光是靠停用態觸發器豁免的就有 37 與 20 組，走量測入口每一組都會變成硬 fail。⚠ **三種 exempt 刻意不收斂成一個**：該做的事一樣（什麼都不做），但**可信度不一樣** —— 商標字樣寫 `exempt-logotype` 講得通，按鈕文字寫 `exempt-decorative` 就該被擋下來，而 PR review 是這整件事唯一的執行機制。⚠ **同一格在畫面資料裡是 `false`**（跟 `policy`、`ellipsisAllowed`、`singleLine` 同一組）：政策進得了執行資料的話，匯出端自己就能關掉守門。兩個方向各有一條測試。⚠ **XamlKeys 那一半刻意沒有做**：「這個鍵允許查不到嗎」在這一版**沒有欄位**，而那不是漏掉。那支工具自己的規則是「一次量到的查找失敗只有 fail 一級，畫面用了備援值不是減輕的理由」，加一格允許豁免等於從上游推翻它；而且語料與自家樣本裡一個需要它的案例都沒有。沒有實查證據就不定欄位（憲法第 3 條）。**情境名稱跟畫面資料的 `combination.scenario` 同一個 pattern**（`^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$`，2026-12-24 起；原本只擋換行）：清單收、畫面資料不收的名字（中文、emoji、空白），底下每一份錄製都會是輸入錯誤，所以清單本身就先拒收，訊息直說是這個原因。 |
| 1.12 | **控制項可以帶 `enabled`**（選填布林，2026-12-28）：`false` = 量的時候是停用的，`true` = 可以操作，沒寫 = 匯出端沒讀，消費端一律當成可以操作（往嚴格那邊錯）。理由是實量：一個 Avalonia App 深淺兩套各 111 個畫面，停用的字低於 AA 的有 254 段 —— 照第 1.11 條只能在情境清單裡逐一寫 `exempt-inactive`，那份清單會大到沒有人看得完，而 PR review 是那一格唯一的執行機制。⚠ **它是觀測，不是政策**，所以不違反第 1.2 條：靜態入口本來就自己認停用態觸發器、自動豁免並計數，這一格是同一件事的執行期版本。⚠ 代價是匯出端標錯就會藏掉真問題，所以 **XamlContrast 跳過的每一筆都計數、一律印出來**；同一個控制項合併多份紀錄（例如深淺兩個主題）時，只要有一份不是 `false` 就照評。`textContrast` 照舊只住在情境清單（畫面資料裡仍是 `false`）。⚠ 它**不算**控制項必須有的那一段量測（同 `resourceLookups` 的空陣列）：光說「停用」沒有東西可判。另外三支這一版讀到就略過（無障礙名稱、字放不放得下、資源查找都跟能不能按無關）。同一版 `combination.platform` 多收 `linux`（Avalonia 在那裡跑）；彙整器的平台名本來就從 schema 讀，所以 Linux 的平台工作照樣交得進來。 |

### 情境清單：讀不懂的地方怎麼處理

綱要寫得出來的照綱要驗；綱要寫不出來的（手寫的驗證器沒有 `additionalProperties`，所以綱要刻意不用它，寫了等於沒人守）由 `scripts/scenario.mjs` 在程式裡擋，四支工具照同一張表：

| 情況 | 結果 |
|---|---|
| 缺 `scenarioFormatVersion`、`scenario` 或 `requiredControls`，或版本不是 1 | 輸入錯誤，exit 2 |
| `scenario` 跟畫面資料的 `combination.scenario` 對不上 | 輸入錯誤，exit 2 |
| `requiredRules.<這支工具>` 列了這個版本沒有的規則 | 輸入錯誤，exit 2 |
| `requiredControls` 點名的控制項在紀錄裡沒有 | exit 3（結果不可信），不是通過。XamlA11y 另外照舊用操作軌跡判 `task-node-unreachable` |
| `controls` 底下一格只寫了別支工具的欄位 | 不是錯；沒寫的欄位一律用最嚴的預設值 |
| 別支工具的 `requiredRules` 有這支不認得的規則 | 不是錯：每一支只讀自己那一格，不然一張表不可能四支共用 |

**只有 `scripts/scenario.mjs`（這個 repo 自己）另外擋的**：頂層不認得的鍵（`requiredRule` 打錯一個字，裡面每一條要求就默默消失）、`requiredRules` 底下不是那四個名字的工具（`XamlFIt`：每一支都讀不到自己那一格，被要求的規則就不見了）、`controls` 與 `samples` 不是物件、`samples` 是空的或某一格沒有剛好對上 `requiredRules` 的規則。這幾條四支工具要不要跟進是它們各自的事；在這裡擋，是因為這張表就是四支的共同來源。錯誤訊息裡從檔案來的鍵用 JSON 字串的寫法印，換行不會落在行首變成 workflow command。

### 量到的顏色

`control.foreground` 與 `control.background` 這一對從第一版就在，它接受帶 alpha 的 `#RRGGBBAA`（第 1.4 條），
所以**收到這一對的消費端沒辦法知道它合成過了沒有**。合成兩次與不合成都會算出一個看起來很正常、實際上是錯的對比值，
而這份格式的憲法是不猜。那一對因此只留著給既有樣本用，拿它評分一律當未解析。

⚠ **`expectations.json` 的 `text-contrast` 一欄因此只有帶 `colourMeasurement` 的樣本有判定**，其餘五個
（`pass`、`violation`、`colours-only`、`operation-complete`、`operation-interrupted`）一律 `missing-measurement`。
那張表是第 1.10 條之前寫的，那時還沒有帶旗標的那一段，所以那五格一路寫著 `pass`／`rule-violation` ——
**直到 XamlContrast 真的寫了消費端才對出來**（2026-12-09）。這就是「寫消費端」的用處：規格說的話與實作算得出來的
東西對不上，只有真的有人去讀才會發現。`tests/matrix.mjs` 現在擋住這一類：某條規則讀的那一段整個不在的時候，
預期只能是 `missing-measurement`。

⚠ **`text-fits` 一欄後來踩到同一類，但形狀不一樣**（2026-12-10）。`pass`、`operation-complete`、
`operation-interrupted` 三格原本寫 `pass`，而那個答案**兩條路都拿不到**：

- 這三個樣本的 `text.requiredWidth` 是手寫的整數 `146`，而 XamlFit **不採信匯出端的數字，自己用字型度量
  重算一次再對帳**。拿真的 Segoe UI 度量重算是 **143.94**，差 2.06 px，遠超它預設的 0.5 容差 ——
  判定是 `measurement-disagrees`，整份報告 exit 3。
- 沒有度量檔的時候也一樣判不了：那條路走 `unverified-fit`，0 decided，還是 exit 3。

所以那三格改成 `missing-measurement`。**這跟上面那一條不同的地方是：那一段並沒有缺**（`text` 三個樣本都有），
所以 `tests/matrix.mjs` 的 `readsSection` 結構上抓不到它 —— 守住它的是 XamlFit 自己那兩個案例
（`Every_shared_sample_gets_the_verdict_recorded_here`，以及直接讀這張表的那一案）。

⚠ **`violation.json` 的 `rule-violation` 不要跟著改。** 那一格靠的是 `text.clipped: true` ——
**觀測到的事實**，不必重算就能報，所以沒有度量檔也判得出來（實測 exit 1）。
「匯出端說裝不下」與「匯出端說裝得下」不是同一種話：前者是它看到的，後者要消費端自己確認。
這就是憲法第 2 條（「工具沒看到」與「看到了沒問題」必須分得開）長在資料上的樣子。
（它在**有**度量檔時會先撞上數字不合而 exit 3；表寫的是沒有度量檔那條路拿得到的答案。）

要讓共用樣本真的走完 XamlFit 的判定，上游得讓那些寬度**重算得出來** —— 附一份合成字型的度量檔，
或改成真的量出來的數字。兩條都不做：前者會把一支工具專屬的度量檔放進共用樣本，後者的數字綁在
某一台機器的字型版本上，換一台就重算不出來。**寧可那一欄誠實地空著。**

量出來的顏色走 `colourMeasurement`（第 1.10 條，見[樣本](../samples/screens/colours-measured.json)）。
它把顏色值放在自己裡面，所以「量到了」與「有顏色值」是同一件事，由格式本身保證，不靠產出端自律：

| state | 有顏色值 | 有取樣框 | 消費端 |
|---|---|---|---|
| `measured` | 有 | 有 | 直接算 |
| `backgroundNotUniform` | 沒有 | 有 | 未解析，點名取樣位置 |
| `runsDisagree` | 沒有 | 有 | 未解析，點名取樣位置 |
| `readFailed` | 沒有 | 沒有 | 未解析 |

`backgroundFromTextHiddenCapture` 要求背景是從**隱去文字的那一張**量的。直接在已經畫好的字邊緣取色會取到反鋸齒
混出來的顏色，而那個顏色兩邊都不是——它會讓深字淺底看起來比實際更合格。這個欄位是 `measured` 的必填值且只能是
`true`，所以沒有辦法交出一份「沒說自己怎麼取樣」的量測。

取樣框是給人看的：未解析的那三種要讓複核的人能確認取樣取在文字上、不是取到旁邊的底色。

### 鍵盤操作紀錄

選填的頂層 `operation` 記錄同一個 `combination.scenario` 下的一串鍵盤操作，沿用整份畫面資料的 `fingerprint`、`runId` 與格式版本 1。原有的快照仍可單獨使用。兩份合成樣本分別記錄[完整操作](../samples/screens/operation-complete.json)和[中途採集失敗](../samples/screens/operation-interrupted.json)。

| 欄位 | 資料約定 |
|---|---|
| `state` | `complete` 表示預定序列已全部採集，且整串及各步已記錄的等待條件皆達成。資料中斷、焦點或結果缺測、等待失敗時用 `incomplete`，保留已採集的步驟。完整紀錄可以包含已確認的操作失敗。 |
| `steps` | 依實際按鍵順序排列，每步含唯一的 `id`、按鍵或組合鍵 `key`（例如 `Shift+Tab`）與 `action`（`navigate`、`activate`、`open-dialog` 或 `close-dialog`）。完整紀錄至少有一步。 |
| `steps[].state` | `observed` 要帶布林值 `succeeded`，在等待後確認動作未生效才填 `false`。已觀測的啟動、開啟及關閉動作要帶 `target`。開啟時指向開啟者，關閉時指向執行關閉動作的控制項或對話框。開啟與關閉也要帶 `dialog`，以同一個實例 ID 配對。結果為 `readFailed` 或 `notObserved` 時，省略 `succeeded`、`target` 和 `dialog`，仍可保留已知的焦點。 |
| `steps[].focusBefore`、`steps[].focusAfter` | `observed` 要帶 `focusedControl`，選填的 `capture` 沿用 `focusCapture` 與相對路徑，並指向同一個控制項。若實際觀測到沒有焦點，用 `noFocus`。讀取失敗用 `readFailed`，沒採集用 `notObserved`，這三種狀態均省略控制項與截圖。對話框內的暫存控制項可只出現在軌跡裡。 |
| `wait`、選填的 `steps[].wait` | 記錄整串或個別步驟的 `condition`。已觀測時填 `elapsedMs` 與布林值 `satisfied`，逾時可填 `false`。採集失敗時用 `readFailed`，保留實際等候時間並省略 `satisfied`。從未開始等待時用 `notObserved`，只保留條件。佈景動畫要等到穩定再取樣，焦點框的判讀仍須符合 1.6 的正向對照要求。 |

必要節點由版本控制中的情境清單指定，例如樣本的 `expectations.json` 以 `requiredControls` 指定 `save`。若讓匯出器指定必要節點，漏掉一個節點就能讓可達性檢查通過。所以 `policy`、`requiredControls`、`requiredNodes`、`requiredRules` 這幾個名字在畫面資料裡**照名字擋掉**，頂層與 `operation` 都一樣：未知欄位是刻意放過的（同版本可以增添選填欄位），只是「沒定義」的話匯出端照樣塞得進來，哪天就有人去讀它。XamlA11y 用畫面上的無障礙名稱觀測判定 `recorded-missing-name`，用完整軌跡與情境清單判定 `task-node-unreachable`，並用配對的對話框開關及焦點觀測判定 `dialog-focus-not-restored`。樣本中的缺測有自己的預期結果。彙整器驗證畫面與軌跡格式，工具的判定仍由平台工作隨報告提交。

## 平台工作

每個平台工作把證據集中在一個目錄。工作依實際執行結果填寫 `platform-results.json`，頂層包含以下資料。

- `tools` 為四個名稱 `XamlContrast`、`XamlKeys`、`XamlFit`、`XamlA11y`，各附 `version` 與布林值 `dirty`。
- `combinations` 為陣列。每筆含 `combination`（沿用畫面 schema）、同樣四個名稱的 `tools`，以及選填的 `screen` 相對路徑。指定畫面檔時，讀取器還會核對 run、App、工具指紋及組合。
- 每個工具結果有 `status` 和 `evidence` 陣列。已通過或有規則違規時，`report` 必須指向 JSON，格式為 `{"findings":[]}` 或 `{"findings":["preferences.save.text-fits"]}`。finding ID 由工具提供，須能穩定識別同一問題。Markdown、截圖與原始工具報告可列在 `evidence`，其內容供人工查閱。
- 平台結果的 `status` 使用 `pass`、`rule-violation`、`input-error` 或 `missing-measurement`。清單宣告選跑時，可接受無結果或明示的缺測。已宣告有報告的結果遺失證據，會列為缺測。

將受測 App 的完整 commit 傳入 `AUDIT_APP_COMMIT`。GitHub 提供 `GITHUB_RUN_ID` 和 `GITHUB_RUN_ATTEMPT`。平台工作收完四支結果後執行下列指令，再上傳整個證據目錄，artifact 名稱使用 `xaml-audit-<platform>-<run_attempt>`，其中平台為 `windows`、`macos` 或 `linux`。工作流程應安排在工具失敗時仍有機會交出 manifest。

```bash
node scripts/matrix.mjs manifest windows platform-results.json evidence
```

## 最後一個彙整工作

將預期清單放在版本控制中。以 `scope` 命名本次驗收範圍，`combinations` 逐筆列出八個組合維度，並用 `tools` 為四支工具各填 `required` 或 `optional`。Windows 快速檢查只列 Windows。正式雙平台清單同時列 Windows 和 macOS。

用 `needs` 等待平台工作，再用 `download-artifact` 下載同一 workflow run 的 `xaml-audit-*`。彙整工作也需要同一個 `AUDIT_APP_COMMIT`，以及可讀取的 artifact 根目錄，即使該目錄是空的。

⚠ `download-artifact` 只在**符合 pattern 的 artifact 有兩份以上**時才各給一個子目錄；只有一份符合時它把內容平放在 `path` 底下。只有一個平台交出東西，正是這個閘門最該答對的情況，所以彙整器兩種擺法都認得：平放的那一份身分由它自己的 `manifest.json` 說（`platform`、`attempt`），對 run、App、格式版本與工具指紋的核對照舊。

```bash
node scripts/matrix.mjs aggregate expected.json artifacts summary
```

- 同一組合優先採用最新、證據齊全的 attempt。只有不完整的 attempt 時顯示最新一次的缺漏。每組四支工具都來自同一個 manifest。所選組合的工具版本及 dirty 狀態須一致。
- `summary/matrix.json` 提供機器可讀的各組結果、證據位置與計數。`summary/matrix.md` 顯示每筆狀態、問題數、缺測數與輸入錯誤數。相同工具與 finding ID 的問題算一次，每個發生組合仍各自列出。
- 退出碼 0 表示範圍內通過，1 表示違規或缺測，2 表示輸入錯誤。GitHub Actions 的接線可參考 [CI 的示範工作](../.github/workflows/ci.yml)，它用 Windows、macOS 示範資料測試 artifact 交接。

本機讀取器、彙整器和測試使用 Node.js 18 或以上版本及內建模組。
