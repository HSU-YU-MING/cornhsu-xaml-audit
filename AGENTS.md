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
| 發版 | 推 tag → `release.yml` build、pack、Trusted Publishing | 推 tag 就結束，**沒有 release workflow** |
| tag | Parity／XamlContrast 有移動式 `v2`／`v1` | **tag 推出去就不要移動它** |

所以這裡沒有 csproj、沒有版本欄位、沒有 `0.0.0-dev` 那套。**四件套的版本只寫在這個 repo**，而且只寫在 `action.yml`。

## 東西在哪

| 要做什麼 | 在哪 |
|---|---|
| 換四支裡某一支的版本 | `scripts/bump.sh`（不要手改 `action.yml`） |
| 檢查釘的版本前後一致 | `scripts/verify-pins.sh` |
| 驗輸入、決定跑哪幾支 | `scripts/plan.sh` |
| 合四份報告、算過不過 | `scripts/report.sh` |
| 四個步驟、PR 留言、artifact | `action.yml`（composite） |
| 測試（不用網路、不用裝工具） | `bash tests/run.sh` |
| 示範輸入 | `samples/clean`、`samples/suite` |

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
- **`plan.sh` 的錯誤訊息只點名 input，不印值。** 值可能來自 PR 作者。
- **帶換行的輸入一律拒絕。** 下游的錯誤訊息會原樣印出，換行之後的內容落在行首就成了 workflow command。
- **壞值在裝任何東西之前就 exit 2。** 先驗再裝，不要讓錯的輸入跑完整輪 CI 才失敗。
- **`action.yml` 的 input 一律走 `env:`**，不要在 `run:` 裡寫 `${{ inputs.x }}`——那是文字替換，帶引號或 `$()` 的輸入會變成可執行程式碼。
- **Actions 全部釘 40 碼 commit SHA**，行尾註解標版本。不要改回 `@v4` 這種移動 tag。
- **`tools: auto` 時 XamlFit 只在找得到字型度量才跑**，而且報告要說它為什麼沒跑（`fit-note`）。
  「沒跑」跟「跑了沒問題」不能長得一樣——這條是四件套共同的憲法第 2 條在這裡的樣子。

## 已知缺口（明文，不是 bug）

- **單支 skipped 只寫 not run。** 其他工具成功時，這樣的跳過未必讓整次失敗。
  正式的雙平台驗收需要另外核對「預期要跑哪些組合」——那是 `docs/跨平台開工指令.md` 第 2 節要做的事。
- **摘要讀的是各工具 Markdown 的第 3 行**（`sed -n '3{...}'`）。給人看沒問題，但**機器判定不該靠行號**。
  同一節要把機器判定改讀結構化資料。

## 驗證

```bash
bash tests/run.sh              # plan.sh、report.sh、bump.sh 的測試
bash scripts/verify-pins.sh    # 釘的版本前後一致（--online 另外查 GitHub）
```

兩支都不用網路、不用裝工具，本機跑得動。

## 發版

照 `RELEASING.md`：bump → 把使用者看得到的改變寫進這裡的 CHANGELOG（判定變了寫 **Upgrading**）→ CI 綠了合併 → `git tag v0.1.3 && git push origin v0.1.3`。

**推 tag 要使用者明講**，而且 tag 推出去就沒有反悔的機會（使用者直接 `uses:` 那個 tag）。
流程是開分支 → push → CI 綠 → 合併，不要直接 commit 到 `main`。
