# XamlAudit — 給接手的人

一句話：**把四件套接成一個 GitHub Action，並且決定這次檢查算不算過。**
四支工具（XamlContrast、XamlKeys、XamlFit、XamlA11y）各自稽核、各自出報告，這裡負責裝它們、合報告、留 PR 留言、回退出碼。

使用者文件在 `README.md`／`README.zh-Hant.md`，發版在 `RELEASING.md`。
這份只記**東西在哪、不要「修正」的設計、踩過的坑**。

進行中的工作（讀執行時量測、支援 Avalonia 那套新版介面）在 `docs/跨平台開工指令.md`。

## 這個 repo 跟另外六個不一樣的地方

| | 另外六個 | 這裡 |
|---|---|---|
| 產出 | NuGet 套件（有的還有 npm） | **沒有套件**，使用者直接 `uses: HSU-YU-MING/cornhsu-xaml-audit@v0.1.2` |
| 發版 | 推 tag → `release.yml` build、pack、Trusted Publishing | 推 tag，再手動建 GitHub Release（Marketplace 認 Release、不認 tag），**沒有 release workflow** |
| tag | Parity、XamlContrast 都有移動式 major tag（`v1`、`v2`；XamlContrast 現在是 `v2`，`v1` 停在 1.11.1） | **tag 推出去就不要移動它** |

所以這裡沒有 csproj、沒有版本欄位、沒有 `0.0.0-dev` 那套。**四件套的版本只寫在這個 repo**，而且只寫在 `action.yml`。

## 東西在哪

| 要做什麼 | 在哪 |
|---|---|
| 換四支裡某一支的版本 | `scripts/bump.sh`（不要手改 `action.yml`） |
| 檢查釘的版本前後一致 | `scripts/verify-pins.sh` |
| 檢查兩份 README 的框架表 | `scripts/verify-framework-matrix.mjs`（`tests/run.sh` 會跑） |
| 驗輸入、決定跑哪幾支 | `scripts/plan.sh` |
| 合四份報告、算過不過 | `scripts/report.sh` |
| 四個步驟、PR 留言、artifact | `action.yml`（composite） |
| 測試（不用網路、不用裝工具） | `bash tests/run.sh`（`XU_SKIP_GIT_TESTS=1` 跳過 bump 那幾案） |
| 共用畫面資料的格式與讀取器 | `schemas/screen.schema.json`、`scripts/screen.mjs` |
| 跨平台彙整、判定五種結果 | `scripts/matrix.mjs`、測試在 `tests/matrix.mjs` |
| 示範輸入 | `samples/clean`、`samples/suite`、`samples/screens` |

## 版本：兩個地方要一起對

`action.yml` 每一支都釘兩樣東西，**缺一不可**：

```yaml
uses: HSU-YU-MING/cornhsu-xamlcontrast@62610131d08035531f00a4bdeb0ccaebd46d08bf # v1.11.1
with:
  version: 1.11.1
```

`uses` 是**那支 Action** 的版本，`version` 是**它安裝的工具**的版本。兩邊不一樣就會用新的 Action 跑舊的工具。

⚠ **Dependabot 只會改 `uses` 那一行**，`version` 不會跟著改。所以 `verify-pins.sh` 會擋下它的 PR——
**關掉那個 PR，改跑 `bash scripts/bump.sh <工具> <版本>`**，不要手動把 `version` 補上去（兩份 README 的表與安裝指令也要跟著改，腳本才知道全部要改哪裡）。

`verify-pins.sh` 比對四樣：`uses` 釘的 commit、旁邊註解的 tag、`version`、兩份 README。
README 那一半：表的版本、**四支都要有**的安裝指令、範例裡每一個 `uses:`（這個 Action 釘 CHANGELOG 最新的 tag，
別人的 Action 釘 40 碼 SHA）。⚠ 2026-12-24 以前它只比「找得到的」：範例改成 `@main`、或某一支的安裝指令整行不見，
比對的迴圈跑零次、照樣印 ok。
`--online` 會再去 GitHub 確認那個 tag 真的指到那個 commit（CI 用）。

### bump.sh

```bash
bash scripts/bump.sh XamlContrast 1.12.0            # 版號加第三位
bash scripts/bump.sh XamlContrast 1.12.0 --minor    # 那一支的 CHANGELOG 有 Upgrading：加第二位
```

工具名是**大寫那個寫法**（`XamlContrast`／`XamlKeys`／`XamlFit`／`XamlA11y`），小寫會被 usage 擋掉。
它改 `action.yml`、兩份 README、CHANGELOG，再跑 `verify-pins.sh`；**不 commit、不推 tag**。
同一版還沒推 tag 就再換一支，會併進同一版，不會再加一次版號。測試用 `BUMP_SHA` 可以不連網路。

## 不要「修正」的設計

- **PR 留言的截斷一定要截在整行上。** `report.sh` 用 `head -c "$limit" | sed '$d'`，不是裸的 `head -c`。
  切在 code span 中間的話，收尾的反引號沒了，被切開的那段裡的 `[文字](網址)`、`@帳號` 在留言裡就會生效
  （也可能切在 UTF-8 字中間）。四支工具 2026-11-06 都因為這個出過安全修正，**不要改回去**。
  截斷之後還要把沒關的 `</details>` 補回來，不然留言的版面整個塌掉。
- **一支最多 14000 位元組**（`XU_LIMIT`）。四支加起來要留在 GitHub 留言上限（約 65536 字）以內。
- **README 的框架表不抄別支工具「哪幾組跑」的清單與數字**，改成指向 `xamla11y rules`。
  2026-12-17 實際發生過：這裡寫著「只有名稱那四組」「七輪、143 支探針」，而且把點擊目標大小
  列在不跑的那一串 —— XamlA11y 0.3.0 已經開始跑它了。同樣三句話也錯在 XamlA11y 0.3.0 自己的
  `rules` 輸出裡（0.3.1 修，改成從 `WinUiRules.Ran` 算）。**這個 repo 算不出那幾個數字**，
  `verify-framework-matrix.mjs` 也刻意不判「哪個框架該在哪一格」，所以寫在這裡就是一份沒人守的副本。
  表裡三格的歸屬照舊手寫、照舊由那支腳本守（互斥、中英一致），**括號裡只放不會隨下一組接上去而變的話**。
- **`plan.sh` 的錯誤訊息只點名 input，不印值。** 值可能來自 PR 作者。
- **帶換行的輸入一律拒絕。** 下游的錯誤訊息會原樣印出，換行之後的內容落在行首就成了 workflow command。
- **壞值在裝任何東西之前就 exit 2。** 先驗再裝，不要讓錯的輸入跑完整輪 CI 才失敗。
- **`action.yml` 的 input 一律走 `env:`**，不要在 `run:` 裡寫 `${{ inputs.x }}`——那是文字替換，帶引號或 `$()` 的輸入會變成可執行程式碼。
- **Actions 全部釘 40 碼 commit SHA**，行尾註解標版本。不要改回 `@v4` 這種移動 tag。
- **`tools: auto` 時 XamlFit 只在找得到字型度量才跑**，而且報告要說它為什麼沒跑（`fit-note`）。
  「沒跑」跟「跑了沒問題」不能長得一樣——這條是四件套共同的憲法第 2 條在這裡的樣子。

## 機器判定讀結構化報告，不讀行號

`report.sh` 判定一支算不算過，看的是 `$RUNNER_TEMP/<工具>-report.json` 有沒有一個 `findings` 陣列
（`scripts/check-static-report.mjs`，沒有 node 就退回 `jq`）。**outcome 成功卻沒有結構化報告，一律不算看過。**
Markdown 的第 3 行只拿來填表格給人看。
⚠ **表格那一格的判定照 JSON 的 `exitCode` 標**（四支都寫；3 → NOT TRUSTWORTHY），第 3 行只留開頭粗體判定後面的數字。
2026-12-24 以前直接抄第 3 行，而 XamlContrast 在 exit 3 時寫的是 FAIL —— 留言上「看太少」跟「有問題」長得一樣。
第 3 行各支寫法不同（XamlKeys 用 `:warning:` 與 ` - `），認不出判定就整行照留；`exitCode` 不是 0 一律不算過。

⚠ **node 與 jq 都沒有的 runner（自架）驗不了報告，那不是「它沒產出報告」。**
訊息分開寫（`report not validated (install Node.js 18+ or jq…)`），不然使用者會去翻那一支的日誌，
而日誌裡它跑得好好的。兩份 README 都寫了這個前提。`XU_REPORT_READER` 可以指定 node／jq／空的，測試用。

## 跨平台彙整（草案）

共用畫面資料格式在 `schemas/screen.schema.json`（`screenFormatVersion: 1`），讀取器 `scripts/screen.mjs`，
七組樣本在 `samples/screens/`，怎麼接在 `docs/screen-data-and-matrix.md`。
`scripts/matrix.mjs aggregate` 先讀宣告的組合清單，再逐一核對結果，分**合格／規則違規／輸入錯誤／缺測／明訂選跑**五種，
**問題數與缺測數同時顯示**。

不要「修正」的幾個設計：

- **量到的顏色與「有顏色值」是同一件事。** `colourMeasurement` 把 `foreground`／`background` 放在自己的
  `oneOf` 變體裡（第 1.10 條）：`measured` 必填那兩個值，`backgroundNotUniform`／`runsDisagree`／`readFailed`
  把它們擋成 `false`。不要為了「好讀」把顏色搬到 `colourMeasurement` 外面——搬出去之後就得靠 `if`/`then` 才擋得住，
  而 `scripts/screen.mjs` 是手寫的驗證器，**它不認 `allOf`、`if`/`then`、`not`**，寫上去會被默默略過，
  變成一條 schema 說了、沒人守的規則。
- **`control.foreground`／`background` 那一對不要拿來評分。** 它接受帶 alpha 的八位寫法（第 1.4 條），
  收到的人沒辦法知道合成過了沒有，而合成兩次跟不合成都會算出一個看起來正常、實際是錯的對比值。
  它只留著給既有樣本用。那一對不能拿掉：同一個格式版本只能增添選填欄位（第 1.7 條）。
  ⚠ **`expectations.json` 的 `text-contrast` 一欄曾經跟這條話相反**：只帶舊欄位的五個樣本寫著
  `pass`／`rule-violation`，因為那張表是第 1.10 條之前寫的。2026-12-09 XamlContrast 寫了消費端才對出來，
  五格都改成 `missing-measurement`。`tests/matrix.mjs` 現在用 `readsSection` 擋住這一類：某條規則讀的
  那一段整個不在的時候，預期只能是 `missing-measurement`（**反方向不擋** —— 有那一段卻判不了很常見，
  `missing.json` 的 `accessibility` 是 `readFailed`、`operation-interrupted.json` 的操作是 `incomplete`）。
- **`expectations.json` 的 `text-fits` 三格同樣改過，但原因不是「那一段缺了」。**（2026-12-10）
  `pass`／`operation-complete`／`operation-interrupted` 原本寫 `pass`，實際上拿不到：樣本的
  `text.requiredWidth` 是手寫的 `146`，而 XamlFit **自己用字型度量重算再對帳**，真的 Segoe UI 重算是
  `143.94`（差 2.06 px，容差 0.5）→ `measurement-disagrees` → exit 3；沒有度量檔則走 `unverified-fit`，
  0 decided，照樣 exit 3。三格已改成 `missing-measurement`。
  ⚠ **`readsSection` 抓不到這一類**：`text-fits` 讀的 `text` 那一段三個樣本都有，缺的是「重算得出來的數字」。
  擋它的是 XamlFit 自己的兩個案例，不是這個 repo 的檢查。
  ⚠ **`violation.json` 的 `rule-violation` 不要跟著改**：它靠 `text.clipped: true`，那是觀測到的事實，
  不必重算就能報（沒有度量檔實測 exit 1）。匯出端說「裝不下」可以採信，說「裝得下」要消費端自己確認 ——
  第 2 條憲法長在資料上就是這個樣子。
  要讓那一欄真的有判定，上游得讓寬度重算得出來（合成字型的度量檔，或真量出來的數字）；兩條都刻意不做：
  一條會把工具專屬的檔案塞進共用樣本，一條會把樣本綁在某台機器的字型版本上。
  ⚠ 這張表改了，四支消費端的漂移把關都會紅到它們跟著換（副本都在
  `samples/shared-screens/`，四支同一個路徑）—— 那是設計好的，不是故障。
  ⚠ **四支都有 `scripts/verify-shared-format.sh`，而它逐位元組比三個檔**：
  `schemas/screen.schema.json`、`schemas/scenario.schema.json` 與 `samples/screens/expectations.json`。
  **要比哪幾份樣本不在那三行裡**，是從上游這張表自己的鍵讀出來的（刻意不手寫：手寫清單的下場是
  上游多一份樣本 → 這張表紅一次 → 有人重抄一遍 → 綠了 → 那份新樣本靜靜地不在任何一支裡，
  而且不會再有任何東西紅）。所以**動這張表或任一份綱要就是四支一起紅**。
  ⚠ **`schemas/scenario.schema.json` 2026-12-15 補進那三行了**（四支一起，跟抄新綱要同一次工，
  就是上面說的「補它要同時改四支的腳本」）。在那之前它沒有任何一支在盯，只有上游自己的
  `tests/run.sh` 在守。變異驗過：弄壞任一支的本機副本，它的把關剛好報一筆 DRIFT。
  ⚠ **行尾要釘**：XamlContrast 與 XamlFit 的 `.gitattributes` 原本逐檔列
  `schemas/screen.schema.json`，所以新綱要沒被釘成 LF —— Windows 重新 clone 之後它是 CRLF、
  逐位元組比對假紅，而那個紅燈長得跟「上游真的改了格式」一模一樣。兩支已改成 `schemas/*.json`；
  **以後上游再加一份綱要不必再動它們**（XamlKeys 與 XamlA11y 本來就是全域 `eol=lf`）。
- **政策不進畫面資料，而情境清單現在有綱要了。** `screen.schema.json` 把 `policy`、`ellipsisAllowed`、
  `singleLine`、`textContrast` 明文擋掉（`false`）；政策住在 `samples/screens/expectations.json` 這種
  版控裡的情境清單，改它要過 PR review。讓產出端自己宣告例外，等於讓被量的人決定自己過不過。
  - **情境清單的綱要是 `schemas/scenario.schema.json`**（`scenarioFormatVersion` 1，讀取器
    `scripts/scenario.mjs`）。在這之前它只有散文，所以「政策住在版控裡」有地方住、沒有東西守。
  - ⚠ **光拿綱要比對不夠，而且這不是偷懶**：五支驗證器（這支加四份手寫的 C# 副本）都沒有實作
    `additionalProperties` 與 `patternProperties`，而 `controls` 與 `samples` 的鍵是任意的。
    那兩段的形狀與「不認得的鍵要拒收」一律寫在程式裡。寫進綱要會被默默略過。
    ⚠ **而且不只是略過**：XamlContrast 的 `ScreenSchemaKeywordTests` 會把綱要裡任何沒實作的關鍵字
    當成錯誤，所以 `additionalProperties` 寫進 `screen.schema.json` 是那一支整套測試紅掉。
    2026-12-24 起程式另外擋：頂層不認得的鍵、`requiredRules` 底下不是那四個名字的工具
    （拼錯一個字，四支都讀不到自己那一格，被要求的規則就消失）、`samples` 空的或沒對上規則。
    `screen.mjs` 的 `matchesIn` 那天才補上 `type: object`（四份 C# 副本一直都有），在那之前
    `controls: 5` 也算合格。
  - ⚠ **情境名稱跟 `combination.scenario` 同一個 pattern**（2026-12-24 起，原本只擋換行）：
    清單收、畫面資料不收的名字會讓底下每一份錄製都 exit 2。`tests/matrix.mjs` 比對兩份綱要的 pattern。
  - ⚠ **政策鍵打錯字一定要是輸入錯誤。** 往嚴格那邊錯不是沒事：審查者明明核准了一個豁免、閘門卻
    照樣開火，那是一個**關不掉的假警報**，而那種閘門會被關掉（憲法第 4 條）。
  - **`controls[id].textContrast`**（`required`／`non-text`／`exempt-inactive`／`exempt-decorative`／
    `exempt-logotype`，預設與缺值一律 `required`）補的是 XamlContrast 在量測入口無話可說的洞：
    量測入口只拿得到像素與一個控制項 id，分不出圖示字型與文字、看不到停用態觸發器、看不到壓抑註解。
    **量過**：兩個真 App 光靠停用態豁免的就有 37 與 20 組，走量測入口全部會變成硬 fail。
  - ⚠ **三種 exempt 不要收斂成一個**：該做的事一樣，**可信度不一樣** —— PR review 是唯一的執行機制，
    而商標字樣寫 `exempt-logotype` 講得通、按鈕文字寫 `exempt-decorative` 就該被擋下來。
  - ⚠ **XamlKeys 那一半刻意沒做，不是漏掉**：「這個鍵允許查不到嗎」沒有欄位。那支工具自己的規則是
    「一次量到的查找失敗只有 fail 一級，畫面用了備援值不是減輕的理由」，從上游加一格豁免等於推翻它；
    而且語料與自家樣本裡一個需要它的案例都沒有。**沒有實查證據就不定欄位**（憲法第 3 條）。
    ⚠ 四件套工作清單原本把這一格跟對比那一格並列成「同一個卡點」，那是錯的。
  - ⚠ **`controls` 那一段 XamlContrast 與 XamlKeys 目前都還沒讀**（它們只讀 `scenario` 與
    `requiredControls`），所以上游加了欄位之後**消費端那一半是另一件事**。
- **`actualWidth` 與 `actualHeight` 名字對稱、意思不對稱**（綱要的 `description` 這一版才補上）：
  前者是螢幕上看得到多寬（祖先交集），後者是文字自己排出來的高。兩支產出端都靠一整段註解才沒寫錯，
  而第一支真的錯過兩次。**`availableHeight` 是新增的選填欄位**，才是 `actualWidth` 真正的垂直對應。
  消費端需要它而找不到時要說出來，**不可以退回 `actualHeight`** —— 那會永遠算成「剛好放得下」。
- **量不到不能長得像量到了。** `readFailed`／`notObserved` 的變體把 `name`、`role`、`capture` 擋掉，
  讀失敗的無障礙資料沒有地方塞一個名字進來。焦點要有正向對照（`indicatorVisible: true`）與等待紀錄才算觀測到。
  ⚠ **空的 `resourceLookups` 不算 1.9 的「至少一段量測」**（綱要 `anyOf` 那一支要 `minItems: 1`）：
  空陣列是「看了，一次查找都沒走到」（XamlKeys 的 `no-lookup-reached`），跟別段放在一起照收，
  單獨一段誰都判不了。2026-12-24 以前綱要收它，跟 1.9 矛盾。
- **一組只採同一次 attempt 的完整產物。** artifact 名字帶 `run_attempt`，重跑不會把兩次的結果混在一起；
  挑最新的完整批次，沒有完整的才退回最新那次。選到的批次之間工具版本或 dirty 狀態不一致 → 輸入錯誤。
- **同一支工具的同一筆 finding 跨主題只計一次**，但每個主題仍各自列出。
- **`download-artifact` 的兩種擺法都要認得。** 它只在符合 pattern 的 artifact 有兩份以上時才各給一個子目錄，
  只有一份符合時內容平放在 `path` 底下。而「只有一個平台交出東西」正是這個閘門最該答對的情況——
  2026-12-08 實跑踩到：Windows 的產物下載成功，平放之後沒有目錄對得上名字，八列全變成缺測、
  而且不算輸入錯誤，**Windows 真的量到的東西被藏在「缺測」後面**。平放的那一份身分由 manifest 自己說。
- **示範用的那兩腳都跑在便宜的機器上。** 資料是合成的，要驗的是 artifact 交接與彙整，不是 macOS 的行為，
  所以 `platform: macos` 那一腳跑在 ubuntu（名字裡看得到）。原本用 `macos-latest`：排 15 分鐘沒排到機器、
  被 GitHub 取消（`runner_name` 空的、一個 step 都沒跑），CI 就紅了。**為了寫一份合成 JSON 去等 macOS 機器，
  等於讓紅燈取決於排不排得到。** 真的 mac 要等**有一支在 mac 上跑得起來的產出端**才有必要（現有那支是 WPF，只有 Windows）。

產出端：第一支是 XamlA11y 的 `uiaoracle export-screen`，2026-12-09 起六段全寫
（accessibility、operation、focus、colourMeasurement、text、resourceLookups）。
**第二支 2026-12-09 到位**：XamlFit 的 `prototype/CorpusRender`（`ScreenOut.cs`），只寫 `text` 那一段。
四條驗收的證據都在（逐筆對照八筆全一致、跟靜態掃描未歸類為零），寫在
`docs/跨平台開工指令.md` 的「第二個產出端：四條驗收的實際結果」。
真的 App 也做了（Cornea，2026-12-09）：`UI/SetupGuideWindow.xaml` 六個按鈕每一個比對欄位全部一致，
寬度有變化（115.7～24）所以分得出對齊是真的；未歸類 = 0，但要加第六種分類
`not-a-control-in-the-recording`（靜態判 58 個文字位置、紀錄只有 20 個有 id 的控制項）。
**`id` 怎麼得出來 2026-12-09 定了**：`id` = 控制項的 `x:Name`，要寫進情境清單的控制項專案就得給它名字。
沒有名字的照舊匯出，但產出端各用自己的退路（`n<序號>` 對 `line<行號>`），兩種都會隨無關的編輯漂移，
**情境清單不准依賴它**；兩支產出端現在都會數出並印出有幾個拿位置型 id（Cornea：61 個裡 32 個）。
結構路徑與「拿文字當鍵」都試不通，理由寫在開工指令裡。範本長出來的控制項是明文例外（坑 78 的 `incomplete`）。
**定稿與否是作者的決定**，所以這份格式還是草案；而草案**不擋發版**：`screenFormatVersion` 是 `const 1`、四支驗證器都實作 `const`，
2026-12-09 實測把一份合格匯出檔的版本改成 2，四支全部拒收 exit 2（`invalid screenFormatVersion`）——
認不得的格式讀不過、不會被誤讀，所以定稿擋的是「格式再改」，不是「工具出貨」。
定稿條件**不綁 `ui_snap_hook`**：那支第一代的工具已經不在手邊，任何一支獨立寫成的匯出器都算（1.8）。
**驗收那一半 2026-12-09 改過**：舊版要求「跟靜態掃描的 finding 不多一筆不少一筆」，那是錯的 ——
兩邊會不一樣正是這個入口的產品，而且照字面做，一支抄靜態答案的產出端會完美通過。
現在是四條，核心是「每一處不一致都落進具名分類，未歸類的為零」（見 `docs/跨平台開工指令.md` 的 1.8）。

## 已知缺口（明文，不是 bug）

- **四支被釘住的子 Action 在 workspace 裡跑 `dotnet tool install`**（2026-12-24 稽核，資安 low／medium）：
  PR 自帶的 `nuget.config`／`global.json` 可以決定裝哪一個套件。只有用 `pull_request_target`、或在
  `workflow_run` 裡 checkout PR 程式碼的人真的受影響；兩份 README 的「要掛在哪個事件上」寫了。
  **修在四支工具那邊**（安裝改在 `$RUNNER_TEMP` 的空資料夾裡跑），這裡不動 —— 等它們發新版、
  `bash scripts/bump.sh` 換掉釘選才生效。換完之後 README 那段的最後一句要改成過去式。

- **彙整的退出碼是 0／1／2**，缺測跟有問題都是 1。四支工具自己有 3（結果不可信），這裡沒有；
  要分就得在 `matrix.mjs` 最後那行與 README 一起改。
- **畫面資料的內容沒有進閘門。** 目前只驗格式與身分（runId、appCommit、工具版本、組合），
  `controls` 是空陣列也算合法。等它真的被用來判定時，「0 筆量測」要比照四支工具當成不可信，不是通過。
- **`focusCapture.screenshot` 指的檔案沒有被確認存在**（工具的 report 與 evidence 有）。

## 驗證

```bash
bash tests/run.sh              # plan.sh、report.sh、bump.sh、matrix.mjs 與畫面資料的測試
bash scripts/verify-pins.sh    # 釘的版本前後一致（--online 另外查 GitHub）
node scripts/screen.mjs <檔>   # 單獨驗一份畫面資料（壞 JSON 或版本不認得 → exit 2）
```

都不用網路、不用裝工具，本機跑得動（`--online` 例外）。本機沒有 jq，`report.sh` 的 jq 退路那兩案會自己跳過，
CI 的 ubuntu 有 jq 就會跑到。

## 發版

照 `RELEASING.md`：bump → 把使用者看得到的改變寫進這裡的 CHANGELOG（判定變了寫 **Upgrading**）→ CI 綠了合併 → `git tag v0.1.3 && git push origin v0.1.3` → `gh release create v0.1.3`（少了這一步，Marketplace 上的最新版停在舊的，見 `RELEASING.md` 第 4 步）。

**推 tag 要使用者明講**，而且 tag 推出去就沒有反悔的機會（使用者直接 `uses:` 那個 tag）。
流程是開分支 → push → CI 綠 → 合併，不要直接 commit 到 `main`。
