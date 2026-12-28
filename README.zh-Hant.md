# XAML audit

**一個 GitHub Action 跑四種 WPF XAML 靜態檢查。不開 App，PR 上只有一則留言。**

[English](README.md)

自架 runner 須在 `PATH` 提供 Node.js 18 以上版本或 `jq`，供報告驗證使用。跨平台草案見[共用畫面資料與跨平台彙整](docs/screen-data-and-matrix.md)。

```yaml
permissions:
  contents: read
  pull-requests: write      # PR 留言
  # security-events: write  # sarif: true 才要

steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  - uses: HSU-YU-MING/cornhsu-xaml-audit@v0.10.0
    with:
      root: src
```

| 工具 | 問的問題 | 版本 |
|---|---|---|
| [XamlContrast](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast) | 看不看得清楚（顏色對比） | 2.8.0 |
| [XamlKeys](https://github.com/HSU-YU-MING/cornhsu-xamlkeys) | 找不找得到（資源鍵） | 0.9.0 |
| [XamlFit](https://github.com/HSU-YU-MING/cornhsu-xamlfit) | 裝不裝得下（翻譯的字） | 0.20.0 |
| [XamlA11y](https://github.com/HSU-YU-MING/cornhsu-xamla11y) | 按不按得到、念不念得出來 | 0.10.0 |

這個 repo 自己不檢查任何東西：依序跑四支自己的 Action（版本就是上面那些），把報告合成一則留言。
釘這個 Action 的一個 tag，就等於釘住四支。每一支照樣把問題標在那一行；前一支紅了，後面的照跑；最後只要有一支沒過就擋。


## 每一支讀得懂哪些框架

四支都同時掃 `.xaml` 與 `.axaml`，所以 Avalonia 專案不會得到「0 個 XAML 檔」這種答案 ——
那句話跟「你把路徑指錯了」長得一模一樣。差別在掃到之後怎麼處理。

| 工具 | 讀得懂 | 讀，但只查一部分 | 找到、點名、不稽核 |
|---|---|---|---|
| [XamlContrast](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast) | WPF、WinUI／UWP、Avalonia、.NET MAUI | — | Xamarin.Forms |
| [XamlKeys](https://github.com/HSU-YU-MING/cornhsu-xamlkeys) | WPF、WinUI／UWP、Avalonia、Xamarin.Forms、.NET MAUI | — | — |
| [XamlFit](https://github.com/HSU-YU-MING/cornhsu-xamlfit) | WPF、WinUI 3（專案檔引用 Windows App SDK）、UWP（系統樣式，或在 App.xaml 合併的 WinUI 2.7／2.8；別的 WinUI 2 版本點名、不稽核）、Avalonia（FluentTheme、SimpleTheme、SemiTheme，宣告預設字型之後；SemiTheme 只在字型是 Inter 時） | — | .NET MAUI、Xamarin.Forms |
| [XamlA11y](https://github.com/HSU-YU-MING/cornhsu-xamla11y) | WPF、WinUI／UWP、Avalonia（它量過的主題）、.NET MAUI（在 Windows 上量的） | — | Xamarin.Forms |

**「點名、不稽核」是一種結果，不是報告裡的一個缺口。** 那些檔案會被逐一列出來，
所以「這個我們沒看」永遠不會被讀成「我們看過了，沒問題」。

**中間那一欄是給「一個框架只有部分規則在跑」的工具用的誠實答案**：
寫成「點名、不稽核」是少講了量過的東西，寫進「讀得懂」又是多講。現在沒有人在那一欄。
XamlA11y 的 WinUI 到 0.3 在那一欄，之後是它的 Avalonia（那時只有名稱那四組在 Avalonia 的檔上跑）。
現在它每一組都對每個框架真的視窗量過、都在那些檔上跑，工具自己會講的限制有兩條：
Avalonia 的檔只在它量過的主題底下判、也只有那些算進「分析得到的」那一份（套別的主題的列為「不判」，絕不算「通過」）；.NET MAUI 只在 Windows 上量過，
所以往上最近的專案檔以 Windows 為目標，那些檔才算進「分析得到的」那一份。
整包都是這些框架的專案不會再因為「它是那個框架」而回 exit 3 —— 只會跟任何專案一樣，在判得出來的比例
低於 `--min-coverage`（預設 60%）時回 exit 3。哪幾組在哪個框架上跑，看 `xamla11y rules`：
那份清單是工具自己算出來的，以它為準。

四支讀得不一樣多，不是因為有人偷懶。**XamlKeys 五種全讀**，是因為「一個資源鍵怎麼解析」
的規則就寫在 XAML 裡面 —— 不用開視窗、不用算版面、不用讀像素。另外三支各自依賴某個
對著真的框架、一個框架一個框架量出來的東西：XamlContrast 靠「這個方言怎麼解析樣式與主題」、XamlFit 靠
視窗外框的尺寸與字型寬度表、XamlA11y 靠 UI Automation 與螢幕閱讀器實際念出來的話。
**宣稱支援一個沒實查過的框架，比不支援還糟。**

其中兩件是決定，不是待辦。**XamlContrast 一次只稽核一種方言** —— 檔案多的那一種贏、
平手歸 WPF，混合的 repo 用 config 的 `"dialect"` 明講。**XamlFit 明文不加 .NET MAUI**：
同一份 XAML 在那裡每個平台量出來都不一樣，所以「這段字裝不裝得下」根本沒有單一答案。

每一支的 `--rules` 都會印出它自己這一段，連理由一起。

## 既有的專案

第一次跑，每一支都會有東西要報。各記一份 baseline 放進 repo，之後只擋新增的：

```bash
dotnet tool install -g Cornhsu.XamlContrast --version 2.8.0 && xamlcontrast src --write-baseline contrast-baseline.json
dotnet tool install -g Cornhsu.XamlKeys --version 0.9.0      && xamlkeys src --write-baseline keys-baseline.json
dotnet tool install -g Cornhsu.XamlFit --version 0.20.0      && xamlfit check src --write-baseline fit-baseline.json
dotnet tool install -g Cornhsu.XamlA11y --version 0.10.0      && xamla11y audit src --write-baseline a11y-baseline.json
```

XamlFit 要用你的字型寬度量，所以它那一行要等字型寬度表放好才跑得動（見下一段）；有設 `fit-resx` 的話，
給它同一個 `--resx`。還沒有之前，那一行與 `fit-baseline` 先不寫。

```yaml
    with:
      root: src
      contrast-baseline: contrast-baseline.json
      keys-baseline: keys-baseline.json
      fit-baseline: fit-baseline.json
      a11y-baseline: a11y-baseline.json
```

## XamlFit 要有字型寬度表

它用你的字型寬度量字。還沒有的時候**不會跑，報告會寫沒跑**：
跑一次 `xamlfit fonts export` 把檔案放進 repo、跟 `root` 放在一起（[什麼可以放](https://github.com/HSU-YU-MING/cornhsu-xamlfit/blob/main/README.zh-Hant.md)；
或在 `xamlfit.config.json` 的 `"metrics"` 寫它的路徑），或用 Windows 的 runner 加 `fit-export-fonts: "Segoe UI"`。
只有 `xamlfit.config.json`、裡面沒寫度量檔的，不算有。寫 `tools: contrast, keys, fit, a11y` 就一定會跑。

## 輸入

| 輸入 | 預設 | |
|---|---|---|
| `root` | `.` | 要掃的資料夾 |
| `working-directory` | `.` | 路徑相對於它 |
| `tools` | `auto` | `auto`，或 `contrast`、`keys`、`fit`、`a11y` 的清單 |
| `fail-on` | 各支自己的 | `fail` 或 `warn`，四支一起。不填的話，XamlContrast 與 XamlKeys 讀各自設定檔的 `failOn`（沒寫就是 `warn` 與 `fail`）；XamlFit 與 XamlA11y 的設定檔沒有這一項，一律 `fail` |
| `contrast-baseline`、`keys-baseline`、`fit-baseline`、`a11y-baseline` | | 進 repo 的 baseline |
| `fit-resx`、`fit-metrics` | 它的設定檔（`resx`、`metrics`）；度量檔沒寫的話，找 `root` 或 `working-directory` 裡的 `xamlfit.fonts.json(.gz)` | XamlFit 的譯文與字型寬度表 |
| `fit-export-fonts` | | 只能用在 Windows 的 runner：要匯出來量的字型家族，取代進 repo 的度量檔 |
| `comment` | `true` | 一則 PR 留言，原地更新 |
| `upload-report` | `true` | 一支一個 artifact |
| `sarif` | `false` | 上傳 code scanning |
| `share-stats` | `true` | XamlContrast 的匿名統計（[傳了什麼](https://stats.cornhsu.com/)）；另外三支什麼都不傳 |
| `artifact-prefix` | | 同一次 workflow 跑不只一次時要設 |

其他的寫在各支自己的設定檔，並排放在 `root`：`xamlcontrast.config.json`、`xamlkeys.config.json`、
`xamlfit.config.json`、`xamla11y.config.json`。

會擋的情況：有一支找到問題、有一支看得太少不能信（它的退出碼 3）、有一支沒跑完、一支都沒跑。留言的表會寫是哪一支：
每一列照那一支自己的退出碼標 PASS、FAIL，或退出碼 3 的 NOT TRUSTWORTHY，後面接它報告裡的數字。

只要用其中一支、或想自己選版本：直接用各自的 Action（上面的表有連結）。
原本四個 Action 都有接的，換過來之後那四則舊留言不會再更新；workflow 與 job 名稱沒變、也沒設 `artifact-prefix` 的話，code scanning 的警示照舊（前綴會變成每一支在 code scanning 的 category 的一部分，警示就從頭算）。

## 要掛在哪個事件上

用 `pull_request`（或 `push`）。不要用 `pull_request_target`，也不要在 `workflow_run` 裡 checkout PR 的程式碼：
那兩種事件拿著這個 job 的 token 與 secrets 跑，而 workspace 裡放的是 PR 的檔案。
`pull_request` 底下開 PR 的人本來就能改 workflow，所以沒有多給什麼。0.6.0 以前這是一個直接的洞：
四支工具自己的 Action 在 checkout 下來的 workspace 裡跑 `dotnet tool install`，PR 裡的 `nuget.config`
或 `global.json` 可以決定裝到哪一個套件。0.7.0 起釘住的四支都在 `$RUNNER_TEMP` 底下的空資料夾裡安裝。

## 授權

MIT
