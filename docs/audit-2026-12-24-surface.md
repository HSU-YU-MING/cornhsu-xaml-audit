# 公開介面清單（2026-12-24 稽核）

這份是**從程式碼**整理的清單，不是從文件抄的：`action.yml`、`scripts/`、`schemas/`、`tests/` 與
`.github/workflows/ci.yml`。基準是 `main` 的 `27ecccf`。文件與程式對不上的地方、沒有測試守的地方
不寫在這裡，另外交給稽核的下一段。

## 0. 跟上一版的差別

`v0.6.0` 指向的 commit 就是 `main`（`27ecccf`），`git diff v0.6.0..main` 是空的，CHANGELOG 也沒有
`## [Unreleased]`。**下面列的每一樣都已經發佈，沒有還沒發的部分。**

## 1. Action 的輸入（`action.yml`）

沒有 `outputs:`。全部輸入都經 `env:` 交給 `scripts/plan.sh` 驗證，壞值在裝任何東西之前 exit 2。

| 輸入 | 預設 | 環境變數 | plan.sh 怎麼驗 | 交給誰 |
|---|---|---|---|---|
| `root` | `.` | `XU_ROOT` | 不能空、不能以 `-` 開頭、不能有換行 | 四支的 `root` |
| `working-directory` | `.` | `XU_WORKDIR` | 只擋換行 | 四支的 `working-directory` |
| `tools` | `auto` | `XU_TOOLS` | `auto`，或以逗號／空白分隔的 `contrast`、`keys`、`fit`、`a11y`（大小寫要對）；空清單拒收 | 決定哪幾步跑 |
| `fail-on` | `''` | `XU_FAIL_ON` | `''`／`warn`／`fail` | 四支的 `fail-on` |
| `contrast-baseline` | `''` | `XU_CONTRAST_BASELINE` | 不能以 `-` 開頭、不能有換行 | XamlContrast `baseline` |
| `keys-baseline` | `''` | `XU_KEYS_BASELINE` | 同上 | XamlKeys `baseline` |
| `fit-baseline` | `''` | `XU_FIT_BASELINE` | 同上 | XamlFit `baseline` |
| `a11y-baseline` | `''` | `XU_A11Y_BASELINE` | 同上 | XamlA11y `baseline` |
| `fit-resx` | `''` | `XU_FIT_RESX` | 同上 | XamlFit `resx` |
| `fit-metrics` | `''` | `XU_FIT_METRICS` | 同上；非空時 `auto` 會跑 XamlFit | XamlFit `metrics` |
| `fit-export-fonts` | `''` | `XU_FIT_EXPORT_FONTS` | 只擋換行（家族名與 Windows 限制交給 XamlFit 自己驗）；非空時 `auto` 會跑 XamlFit | XamlFit `export-fonts` |
| `comment` | `true` | `XU_COMMENT` | `true`／`false` | 這裡的留言步驟；四支一律收到 `'false'` |
| `upload-report` | `true` | `XU_UPLOAD_REPORT` | `true`／`false` | 四支的 `upload-report` |
| `sarif` | `false` | `XU_SARIF` | `true`／`false` | 四支的 `sarif` |
| `share-stats` | `true` | `XU_SHARE_STATS` | `true`／`false` | 只有 XamlContrast |
| `artifact-prefix` | `''` | `XU_PREFIX` | 空的，或 1–60 個 `[A-Za-z0-9._-]`、不以 `-` 開頭、不能全是點 | 四支的 `artifact-name`（`<prefix>-xamlcontrast-report` 等）與留言標記 |

四支 Action 自己有、這裡**沒有接出去**的輸入：`min-coverage`（四支都有）、`strict-palette`（XamlContrast）、
`config`（XamlKeys、XamlFit、XamlA11y）、`pseudo`（XamlFit）。它們只能靠各支自己的設定檔。

### `tools: auto` 時 XamlFit 跑不跑

`plan.sh` 第 34–49 行。`contrast`、`keys`、`a11y` 一律跑；XamlFit 在下列任一成立時跑：

- `fit-metrics` 或 `fit-export-fonts` 非空；
- `<root>/xamlfit.fonts.json.gz`、`<root>/xamlfit.fonts.json`、`<root>/xamlfit.config.json`、
  `<working-directory>/xamlfit.fonts.json.gz`、`<working-directory>/xamlfit.fonts.json` 有任一個是檔案
  （`root` 是絕對路徑或 `X:` 開頭時不接在 `working-directory` 後面）。

都不成立時 `fit-note` = `no font metrics: run 'xamlfit fonts export' once and commit the file, or set fit-export-fonts on a Windows runner`，
並印 `::warning title=XAML audit::XamlFit was not run (…)`。

## 2. 步驟

| # | 名稱 | id | 條件 | 做什麼 |
|---|---|---|---|---|
| 1 | Decide what to run | `plan` | 一律 | `scripts/plan.sh` |
| 2 | XamlContrast | `contrast` | `!cancelled() && plan.contrast == 'true'`，`continue-on-error` | `HSU-YU-MING/cornhsu-xamlcontrast@f5a3acc28afb9069422479712bb3d1d6ad2cd402 # v2.4.0`，`version: 2.4.0` |
| 3 | XamlKeys | `keys` | 同上（`keys`） | `HSU-YU-MING/cornhsu-xamlkeys@bdeaa4279dffe9f2e5f4e0b6e7cb128230c3e4f2 # v0.6.0`，`version: 0.6.0` |
| 4 | XamlFit | `fit` | 同上（`fit`） | `HSU-YU-MING/cornhsu-xamlfit@3ac76cf685edd700a7bb0b3ee3f5584647d03126 # v0.16.0`，`version: 0.16.0` |
| 5 | XamlA11y | `a11y` | 同上（`a11y`） | `HSU-YU-MING/cornhsu-xamla11y@c31c9efa5d11147e6b7c6233ee69b31d22db7318 # v0.6.0`，`version: 0.6.0` |
| 6 | Put the reports together | `report` | `!cancelled() && plan.outcome == 'success'` | `scripts/report.sh`，把結束碼寫成輸出 `exit`，報告附加到 `$GITHUB_STEP_SUMMARY` |
| 7 | Comment on the PR | — | `report` 成功、`github.event_name == 'pull_request'`、`comment == 'true'`，`continue-on-error` | 用 `gh api` 找 `github-actions[bot]` 自己那則以標記開頭的留言：有就 PATCH 第一則，沒有就 POST |
| 8 | Enforce the gate | — | `!cancelled() && report.outcome == 'success'` | `exit "$XU_EXIT"` |

四個 commit 與本機四個 repo 的同名 tag 逐一對過，都一致（`--online` 那一半要連 GitHub，本機用 `git rev-parse` 代替）。

留言標記：`<!-- xaml-audit -->`，有前綴時 `<!-- <prefix>-xaml-audit -->`。

## 3. 腳本

### `scripts/plan.sh`

- 讀：`XU_ROOT`、`XU_WORKDIR`、`XU_TOOLS`、`XU_FAIL_ON`、四個 `XU_*_BASELINE`、`XU_FIT_RESX`、`XU_FIT_METRICS`、
  `XU_FIT_EXPORT_FONTS`、`XU_COMMENT`、`XU_UPLOAD_REPORT`、`XU_SARIF`、`XU_SHARE_STATS`、`XU_PREFIX`、
  `RUNNER_TEMP`、`GITHUB_OUTPUT`。（`XU_ACTION` 只在 `action.yml` 用來找腳本。）
- 寫 `$GITHUB_OUTPUT`：`contrast`、`keys`、`fit`、`a11y`（`true`／`false`）、`fit-note`。
- 刪：`$RUNNER_TEMP/{xamlcontrast,xamlkeys,xamlfit,xamla11y}-report.{md,json}` 與 `$RUNNER_TEMP/xaml-audit.md`
  （同一個 job 前一次呼叫留下的）。
- 註記：`::error title=XAML audit action::<只點名 input 的訊息>`、`::warning title=XAML audit::XamlFit was not run (…)`。
- 結束碼：0；任何輸入不合格 2（先把每一條都報完才離開）。

### `scripts/report.sh`

- 讀：`XU_CONTRAST`、`XU_KEYS`、`XU_FIT`、`XU_A11Y`（步驟的 outcome）、`XU_FIT_NOTE`、`XU_LIMIT`（預設 14000 位元組）、
  `XU_REPORT_READER`（預設 `auto`：先 node、再 jq；空字串＝兩個都沒有）、`RUNNER_TEMP`；
  `$RUNNER_TEMP/<工具>-report.json` 與 `<工具>-report.md`。
- 寫：`$RUNNER_TEMP/xaml-audit.md`：`## XAML audit`、`| Tool | Result |` 表，然後一支一段 `<details>`（沒過的那支是 `<details open>`）。
- 每一列的可能內容：

  | 情況 | 列 | 算不算失敗 |
  |---|---|---|
  | outcome 空或 `skipped` | `not run` 或 `not run: <fit-note>` | 不算 |
  | outcome 不是 success／failure／skipped（如 `cancelled`） | `:warning: <outcome>` | 算 |
  | 沒有 node 也沒有 jq | `:warning: report not validated (install Node.js 18+ or jq on this runner)` | 算 |
  | JSON 報告不存在、壞掉、或沒有 `findings` 陣列 | `:warning: stopped before its report (see the log of this step)` | 算 |
  | JSON 合格、Markdown 不在或是空的 | `<outcome> (Markdown report unavailable)` | 看 outcome |
  | 其他 | Markdown 第 3 行（`|` 跳脫成 `\|`），空的就用 outcome | 看 outcome |

- 超過 `XU_LIMIT` 的報告：`head -c | sed '$d'` 截在整行、補回沒關的 `</details>`，再加
  `<sub>:warning: Report truncated here; the whole report is in the artifact.</sub>`。CR 一律去掉。
- 結束碼：0＝選到的都過；1＝有一支沒過、有一支被取消、報告驗不了，或一支都沒跑。

### `scripts/check-static-report.mjs`

`node check-static-report.mjs <報告.json>`：UTF-8（`fatal`）解碼、JSON 解析、頂層要有 `findings` 陣列。合格 0，其餘 2。
jq 退路是 `jq -es 'length == 1 and (.[0].findings | type == "array")'`（多份 JSON 串在一起也算不合格）。

### `scripts/verify-pins.sh [--online]`

對四支逐一比：`uses:` 那行的 40 碼 SHA、行尾 `# vX.Y.Z`、其後 3 行內的 `version:`、兩份 README 表格那一列的版本、
README 裡 `Cornhsu.<工具> --version X.Y.Z` 的安裝指令（XamlFit 沒有）；`--online` 另外用 `gh api repos/HSU-YU-MING/cornhsu-<工具>/commits/<tag>` 確認 tag 指到那個 SHA。
還比兩件事：`action.yml` 的 `description` 少於 125 字元（Marketplace 的上限）；兩份 README 的
`cornhsu-xaml-audit@vX.Y.Z` 等於 CHANGELOG 最上面那個有版號的標題。
輸出每支一行 `<工具> <tag> <SHA 前 8 碼>`，全對印 `ok`；有問題每條 `x …`，結束碼 1。`gh` 失敗時以 `gh` 的結束碼離開（`set -e`）。

### `scripts/bump.sh <XamlContrast|XamlKeys|XamlFit|XamlA11y> <x.y.z> [--minor]`

- 引數不對（工具名大小寫、版號不是三段數字、第三個引數不是 `--minor`）→ usage，exit 2。
- 沒釘在 `action.yml`、已經是這一版、GitHub 沒有那個 tag、nuget.org 還沒有那一版、SHA 不是 40 碼 → exit 1，什麼都不改。
- 環境變數 `BUMP_SHA`：給了就不連網路（不查 tag、不查 nuget.org），最後跑 `verify-pins.sh` 而不是 `--online`。
- 改：`action.yml` 那一支的 `uses` 與 `version`；CHANGELOG（有 `## [Unreleased]` 就把那個標題換成新版號，否則在最新一版上面插新版，
  最新一版還沒有 tag 就併進去）；兩份 README 的表格、安裝指令與 `cornhsu-xaml-audit@v` 範例。
- 這個 Action 的下一版：最新一版有 tag 才往上加，`--minor` 加第二位、否則第三位。不 commit、不推 tag。
- 網路：`gh api`、`curl https://api.nuget.org/v3-flatcontainer/cornhsu.<工具>/index.json`。

### `scripts/verify-framework-matrix.mjs`

讀兩份 README 裡標頭以 `Tool`／`工具` 開頭、以 `not audited`／`不稽核` 結尾的那張表（必須 4 欄、至少一列）。
擋三件事：兩份列數與工具順序一樣、每一列三格互斥、每一格兩份的框架集合一樣（括號裡的註解去掉、`、`／`,` 分隔、`／` 當 `/`）。
成功印 `framework matrix: N tool(s) x 3 answer(s), both READMEs agree`，結束碼 0；有問題 1；表找不到或欄數不對時是未捕捉的例外（也是 1）。

### `scripts/screen.mjs`

- CLI：`node scripts/screen.mjs <檔>`。剛好一個引數、路徑不含換行。合格印 `Screen data valid`，exit 0；
  否則 `Input error: <欄位名>`，exit 2。
- 匯出：`screenSchema`、`tools`（從綱要的 `fingerprint.tools` 鍵讀出：`XamlContrast`、`XamlKeys`、`XamlFit`、`XamlA11y`）、
  `readJson`、`isObject`、`matchesIn`、`assertInput`、`checkDefinition`、`checkUnique`、`measuredText`、`readScreen`、`combinationKey`。
- 手寫的驗證器 `matchesIn` 實作：`false`、`$ref`（只取最後一段名稱）、`const`、`enum`、`oneOf`、`required`、`properties`、`anyOf`，
  以及 `type` 為 `array`（`minItems`、`items`）、`string`（`minLength`、`pattern`）、`integer`／`number`（`minimum`、`exclusiveMinimum`、`maximum`）、`boolean`。
  **`type: "object"` 本身不檢查**（`switch` 的 default 回 true），要靠同一節點的 `properties`／`required` 才會要求是物件。
  兩份綱要用到的其他關鍵字只有 `$schema`、`$id`、`title`、`description`（註解）。
- `readScreen` 在綱要之外還檢查：`operation` 的步驟 id 唯一、`complete` 的條件、對話框步驟要有 `dialog`、
  非 `navigate` 的已觀測步驟要有 `target`、焦點截圖指向同一個控制項；`fingerprint.inputs[].path` 唯一；`controls[].id` 唯一；
  `resolvedFontRuns` 的 UTF-16 長度加總等於全文、而且不切在代理對中間。
- 未知欄位一律放過（同版本可以加選填欄位）；`policy`、`requiredControls`、`requiredNodes`、`requiredRules` 在頂層與 `operation` 裡、
  `ellipsisAllowed`、`singleLine`、`textContrast` 在控制項上，照名字擋掉。

### `scripts/scenario.mjs`

- CLI：`node scripts/scenario.mjs <檔>`。合格印 `Scenario list valid`，exit 0；否則 `Input error: <欄位名>`，exit 2。
- 匯出：`scenarioSchema`、`readScenario`、`textContrastPolicy(scenario, controlId)`（沒有清單／沒有控制項／沒有那一格都回 `required`）。
- `readScenario` 在綱要之外還檢查：`requiredControls` 不重複；`controls` 的每個鍵符合 `controlId`、值符合 `controlPolicy`、
  政策鍵只能是 `ellipsisAllowed`、`singleLine`、`textContrast`。

### `scripts/matrix.mjs`

兩個子命令都先要求 `GITHUB_RUN_ID` 符合 `runId`、`AUDIT_APP_COMMIT` 是 40 碼小寫十六進位，引數不能有換行。

- `manifest <platform> <platform-results.json> <目錄>`：`platform` 是 `windows` 或 `macos`；把 `platform`、`screenFormatVersion`、
  `runId`、`attempt`（`GITHUB_RUN_ATTEMPT`）、`appCommit` 併進平台結果，驗過之後寫 `<目錄>/manifest.json`。成功 0，其餘 2。
- `aggregate <expected.json> <artifact 根目錄> <輸出目錄>`：
  - 預期清單：`scope`（`runId` 格式）、非空的 `combinations`，每筆 `combination` 加四支各 `required`／`optional`，至少一格 `required`，組合不重複。
  - artifact：根目錄本身有 `manifest.json`（平放）或子目錄 `xaml-audit-<平台>-<attempt>`；平台不在預期清單裡的略過。
  - 每支工具的 `status`：`pass`、`rule-violation`、`input-error`、`missing-measurement`；彙整後多一種 `optional`。
    `pass`／`rule-violation` 必須有非空的 `report`，內容 `{"findings":[...]}`，每個 finding ID 符合 `runId` 格式，
    `rule-violation` 與「findings 非空」必須一致。宣告的 `evidence`／`report` 不在或是空檔 → `missing-measurement`（`missing evidence`），`screen` 不在或是空檔 → `missing-measurement`（`missing screen data`）；
    路徑跑出 artifact 目錄 → 輸入錯誤。
  - 有 `screen` 時用 `readScreen` 驗，並核對 `runId`、`appCommit`、四支版本與 dirty、組合。
  - 同一組合挑最新的完整 attempt，沒有完整的才用最新那次；選到的批次間工具版本或 dirty 不一致 → 輸入錯誤。
  - 寫 `<輸出目錄>/matrix.json`（`scope`、`screenFormatVersion`、`issues`、`missing`、`inputErrors`、`errors[]`、
    `rows[]`：`combination`、`tool`、`attempt`、`report`、`evidence`、`status`、選填 `reason`、`findings`）與 `matrix.md`
    （`## XAML audit matrix · <scope>`、計數一行、錯誤清單、11 欄的表），並把 Markdown 印到 stdout。
  - `reason` 只有這幾種：`missing evidence`、`invalid evidence or tool report`、`missing screen data`、`invalid screen data`、`no result`。
  - 結束碼：輸入錯誤 2；否則有問題或缺測 1；否則 0。**沒有 3。**
- 其他引數 → `Input error: arguments`，exit 2；檔案系統錯誤一律印 `Input error: file or directory`（不印路徑）。

## 4. 綱要

### `schemas/screen.schema.json`（`screenFormatVersion` = `const 1`）

- 頂層必填：`screenFormatVersion`、`runId`、`combination`、`fingerprint`、`controls`。選填：`operation`。
  擋掉（`false`）：`policy`、`requiredControls`、`requiredNodes`、`requiredRules`。
- `$defs`（22 個）：`runId`、`commit`、`version`、`toolFingerprint`、`platform`（`windows`／`macos`）、`relativePath`、`combination`、
  `singleLineText`、`textMeasurement`、`accessibility`、`resourceLookup`、`focusCapture`、`focus`、`nodeId`、`waitTiming`、
  `operationWait`、`operationFocus`、`operationStep`、`operation`、`samplePoint`、`colourMeasurement`、`control`。
- `control`：必填 `id`；`text`、`accessibility`、`resourceLookups`（陣列，`minItems: 0`）、`focus`、`colourMeasurement`、
  `foreground`、`background` 至少一個（`anyOf`）；`ellipsisAllowed`、`singleLine`、`textContrast` 擋掉。
- 用到的關鍵字與次數：`type` 91、`$ref` 42、`required` 47、`properties` 41、`const` 28、`pattern` 22、`minimum` 12、
  `oneOf` 7、`items` 6、`minItems` 5、`enum` 5、`minLength` 5、`exclusiveMinimum` 4、`maximum` 1、`anyOf` 1。
  沒有 `additionalProperties`、`patternProperties`、`allOf`、`if`/`then`、`not`。

### `schemas/scenario.schema.json`（`scenarioFormatVersion` = `const 1`）

- 必填：`scenarioFormatVersion`、`scenario`（單行、非空）、`requiredControls`（`controlId` 陣列）。
- 選填：`controls`（`type: object`，形狀在程式裡驗）、`requiredRules`（四支各一份 `ruleList`：小寫規則名，至少一條）、
  `samples`（`type: object`）。擋掉：`policy`。
- `controlPolicy`：`ellipsisAllowed`、`singleLine`（布林）、`textContrast`（`required`、`non-text`、`exempt-inactive`、
  `exempt-decorative`、`exempt-logotype`）；擋掉 `policy`、`contrast`、`exempt`。

### 共用樣本

`samples/screens/` 有七份畫面資料（`pass`、`violation`、`missing`、`colours-measured`、`colours-only`、
`operation-complete`、`operation-interrupted`）與 `expectations.json`（情境清單兼預期表：規則 `text-contrast`、
`resource-key-resolves`、`text-fits`、`recorded-missing-name`、`task-node-unreachable`、`dialog-focus-not-restored`）。

四支工具 `main` 上的副本（`schemas/` 兩份綱要、`samples/shared-screens/` 的 `expectations.json` 與七份樣本）
跟這裡逐位元組比過，全部一樣。

## 5. 讀寫的檔案

| 誰 | 讀 | 寫 |
|---|---|---|
| `plan.sh` | `<root>`、`<working-directory>` 底下的 XamlFit 度量檔與設定檔（只看存不存在） | `$GITHUB_OUTPUT`；刪 `$RUNNER_TEMP` 底下舊的報告 |
| 四支 Action | 使用者的 XAML 等 | `$RUNNER_TEMP/<工具>-report.{json,md}`（XamlContrast、XamlA11y 另有 `.html`）、`<工具>.sarif`、artifact |
| `report.sh` | `$RUNNER_TEMP/<工具>-report.{json,md}` | `$RUNNER_TEMP/xaml-audit.md`；步驟把它附加到 `$GITHUB_STEP_SUMMARY` |
| 留言步驟 | `$RUNNER_TEMP/xaml-audit.md`、PR 的留言 | `$RUNNER_TEMP/xaml-audit-comment.md`、一則 PR 留言 |
| `verify-pins.sh` | `action.yml`、兩份 README、`CHANGELOG.md` | — |
| `bump.sh` | 同上 | 同上四個檔（經 `<檔>.tmp`） |
| `verify-framework-matrix.mjs` | 兩份 README | — |
| `screen.mjs`／`scenario.mjs` | 綱要、引數的檔 | — |
| `matrix.mjs` | 預期清單、artifact 樹 | `manifest.json`；`matrix.json`、`matrix.md` |

## 6. 環境變數總表

| 變數 | 誰讀 |
|---|---|
| `XU_*`（第 1 節那 16 個） | `plan.sh` |
| `XU_CONTRAST`、`XU_KEYS`、`XU_FIT`、`XU_A11Y`、`XU_FIT_NOTE`、`XU_LIMIT`、`XU_REPORT_READER` | `report.sh` |
| `XU_ACTION` | `action.yml` 的 plan、report 兩步 |
| `XU_PR`、`XU_PREFIX`、`GH_TOKEN` | 留言步驟 |
| `XU_EXIT` | 閘門步驟 |
| `RUNNER_TEMP`、`GITHUB_OUTPUT`、`GITHUB_STEP_SUMMARY`、`GITHUB_REPOSITORY` | 由 runner 提供 |
| `GITHUB_RUN_ID`、`GITHUB_RUN_ATTEMPT`、`AUDIT_APP_COMMIT` | `matrix.mjs`、`tests/matrix.mjs` |
| `BUMP_SHA` | `bump.sh` |
| `XU_SKIP_GIT_TESTS` | `tests/run.sh` |

## 7. 結束碼對照

| 對象 | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| 四支工具 | 過 | 有問題 | 輸入錯誤 | 看得太少、結果不可信 |
| 這個 Action（閘門） | 選到的都過 | 其他一切（工具的 1、2、3 都併成這裡的失敗） | `plan.sh` 拒收輸入（那一步失敗） | — |
| `matrix.mjs aggregate` | 範圍內都過 | 有問題或缺測 | 輸入錯誤 | —（明文的已知缺口） |
| `screen.mjs`／`scenario.mjs`／`check-static-report.mjs` | 合格 | — | 不合格 | — |
| `verify-pins.sh`／`verify-framework-matrix.mjs` | 一致 | 不一致 | — | — |
| `bump.sh` | 改好 | 前置條件不成立 | usage | — |

## 8. 測試與 CI

- `bash tests/run.sh`：本機 179 案全過（2026-12-24，Node 24；沒有 jq，jq 退路那兩案照設計跳過）。這是 `27ecccf` 的數字；這個稽核分支加了測試之後是 300 案（同一天、同一台機器）。
  涵蓋 `plan.sh`、`report.sh`、`screen.mjs`／`scenario.mjs` 的 CLI、`tests/matrix.mjs test`、`verify-framework-matrix.mjs`、`verify-pins.sh`（離線那一半；`--online` 要網路，不在這裡）、`bump.sh`。
- `bash scripts/verify-pins.sh`：本機 `ok`。
- CI（`.github/workflows/ci.yml`）五個 job：`scripts`（ubuntu、windows 各跑測試與 `verify-pins.sh --online`）、
  `matrix-evidence`＋`matrix-gate`（兩個平台標籤的合成 artifact 交接與彙整）、`action`（`uses: ./` 實跑五種情境）、
  `comment`（同一則 PR 留言更新兩次，只在同 repo 的 PR 上跑）。除了 `scripts` 裡的 `tests/run.sh`，其餘都要 GitHub 與網路，本機驗不了。
