# Releasing

**推 tag 就是發版**：沒有套件、沒有 workflow，使用者直接 `uses: …@v0.1.0`。tag 推出去之後不要移動它。

1. 任何一支出新版：`bash scripts/bump.sh XamlContrast 1.12.0`（判定變了加 `--minor`）。它查 GitHub 的 tag 與 nuget.org、
   改 `action.yml`、兩份 README、CHANGELOG，並準備下一個版號；這一版還沒推 tag 就再換一支，會併進同一版。
   Dependabot 開的 PR 只改 `uses`，`verify-pins.sh` 會擋：關掉它、改跑腳本。
2. 那一支的 CHANGELOG 看一遍，把使用者會看到的改變寫進這裡的 CHANGELOG；判定變了就寫 **Upgrading**。
   ⚠ 有 `## [Unreleased]` 的時候 `bump.sh` 會把**那個標題換成**新版號（不是在它底下另插一個），
   所以這個 repo 自己的改動照常寫在 `[Unreleased]` 裡就好。發版前把它讀一遍：
   runner 需求、退出碼或輸入格式變了就加 `--minor`，別讓它當成補丁發出去。
3. CI 綠了、合併之後：`git tag v0.1.0`、`git push origin v0.1.0`。
4. **在 GitHub 上建 Release**（`gh release create v0.1.0 --title v0.1.0 --notes "…"`，一兩句話就好，
   不是整份 CHANGELOG —— 照 v0.1.2 的形狀）。
   ⚠ **這一步不是為了整齊，少做會讓新版在它自己的發佈通路上看不見。**
   這個 action 在 GitHub Marketplace 上（`marketplace/actions/cornhsu-xaml-audit`），而
   **Marketplace 認的是 Release、不是 tag**：0.2.0 推完 tag 之後實際去看那一頁，安裝範例已經寫
   `@v0.2.0`（那段讀最新的 tag），版本選單與 `latestRelease` 卻還停在 `v0.1.2` —— 同一頁自相矛盾，
   而從 Marketplace 找來的人看到的最新版是舊的那一個。建完 Release 約一分鐘後那一頁就跟上了。
   ⚠ v0.1.0／v0.1.1／v0.1.2 三次都有建，但這份文件從來沒寫 —— 所以 0.2.0 差點漏掉。
