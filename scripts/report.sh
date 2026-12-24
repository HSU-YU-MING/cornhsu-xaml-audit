#!/usr/bin/env bash
# 把四支的 Markdown 報告合成一份：上面一張表，下面一支一段。寫進 $RUNNER_TEMP/xaml-audit.md。
# 輸入：XU_CONTRAST／XU_KEYS／XU_FIT／XU_A11Y = 各步驟的 outcome（success／failure／skipped／cancelled／空），XU_FIT_NOTE。
# 結束碼：0 = 選到的都過；1 = 有一支沒過，一支都沒跑，或報告驗不了。
# 驗結構化報告要 node 或 jq；XU_REPORT_READER 可以指定（node／jq／空的＝兩個都沒有），測試用。
set -u

out="$RUNNER_TEMP/xaml-audit.md"
limit=${XU_LIMIT:-14000}   # 一支最多這麼多位元組：四支加起來不超過 GitHub 留言的上限（約 65536 字）
failed=0 ran=0
table='' body=''

reader=${XU_REPORT_READER-auto}
if [ "$reader" = auto ]; then
  if command -v node >/dev/null; then reader=node
  elif command -v jq >/dev/null; then reader=jq
  else reader=''
  fi
fi

# 報告合格就回 0，並把它的 exitCode 印出來（沒有、或不是非負整數就印空的）
valid_report() {
  case $reader in
    node) node "$report_reader" "$1" ;;
    jq) jq -ers 'if length == 1 and (.[0].findings | type == "array")
                 then (.[0].exitCode | if type == "number" and . >= 0 and . == floor then tostring else "" end)
                 else false end' "$1" 2>/dev/null ;;
    *) return 1 ;;
  esac
}

# 表格那一格的判定照工具自己的退出碼標（四支的 JSON 報告都有 exitCode）。
# ⚠ 不只抄 Markdown 第 3 行：XamlContrast 在 exit 3（看得太少不能信）時第 3 行寫的是 FAIL，
#   留言上「看太少」跟「有問題」就長得一樣。各支第 3 行的寫法也不一樣（XamlKeys 用 :warning: 與 " - "），
#   所以第 3 行只拿掉開頭那個粗體判定、留下後面的數字，認不出判定就整行照留。
verdict() {
  case $1 in
    0) echo ':white_check_mark: **PASS**' ;;
    1) echo ':x: **FAIL**' ;;
    3) echo ':warning: **NOT TRUSTWORTHY** (exit 3)' ;;
    *) echo ":x: **exit $1**" ;;
  esac
}

section() { # 名稱 報告檔 outcome 沒跑的原因
  local name=$1 file="$RUNNER_TEMP/$2-report.md" outcome=$3 note=$4 status text open='' opened code rest
  case "$outcome" in
    success | failure) ran=$((ran + 1)) ;;
    '' | skipped) table+="| $name | not run${note:+: $note} |"$'\n'; return ;;
    *) failed=1; table+="| $name | :warning: $outcome |"$'\n'; return ;;
  esac
  [ "$outcome" = success ] || { failed=1; open=' open'; }
  if [ -z "$reader" ]; then
    # 「我讀不到報告」跟「它沒產出報告」是兩件事。混在一起的話，使用者會去翻那一支的日誌，
    # 而日誌裡它跑得好好的——真正要做的是在 runner 上裝 node 或 jq
    failed=1
    table+="| $name | :warning: report not validated (install Node.js 18+ or jq on this runner) |"$'\n'
    return
  fi
  if ! code=$(valid_report "$RUNNER_TEMP/$2-report.json"); then
    # outcome 保留各工具各自的 fail-on 與 baseline 行為；結構化報告必須存在。
    failed=1
    table+="| $name | :warning: stopped before its report (see the log of this step) |"$'\n'
    return
  fi
  code=$(tr -d '\r' <<< "$code")
  # 報告說它不是 0，就不算過 —— 不管這一步的 outcome 寫什麼
  [ -z "$code" ] || [ "$code" = 0 ] || { failed=1; open=' open'; }
  if [ ! -s "$file" ]; then
    if [ -n "$code" ]; then status=$(verdict "$code"); else status=$outcome; fi
    table+="| $name | $status (Markdown report unavailable) |"$'\n'
    return
  fi
  # 第 3 行只用於人看的表格；直線要跳脫。
  status=$(sed -n '3{s/\r$//;s/|/\\|/g;p;}' "$file")
  if [ -n "$code" ]; then
    rest=$(sed -E 's/^[^*|]{0,24}\*\*[^*]+\*\*( ?(\(|（)exit [0-9]+(\)|）))?[[:space:]]*(·|-)?[[:space:]]*//' <<< "$status")
    status="$(verdict "$code")${rest:+ · $rest}"
  fi
  table+="| $name | ${status:-$outcome} |"$'\n'
  if [ "$(wc -c < "$file")" -gt "$limit" ]; then
    # 截在整行上：切在 code span 中間的話，收尾的反引號沒了，裡面的 [文字](網址)、@帳號 就會生效
    text=$(head -c "$limit" "$file" | sed '$d' | tr -d '\r')
    opened=$(( $(grep -c '^<details' <<< "$text") - $(grep -c '</details>$' <<< "$text") ))
    while [ "$opened" -gt 0 ]; do text+=$'\n\n</details>'; opened=$((opened - 1)); done
    text+=$'\n\n<sub>:warning: Report truncated here; the whole report is in the artifact.</sub>'
  else
    text=$(tr -d '\r' < "$file")
  fi
  body+=$'\n'"<details$open><summary>$name</summary>"$'\n\n'"$text"$'\n\n</details>\n'
}

report_reader="$(dirname "${BASH_SOURCE[0]}")/check-static-report.mjs"
section XamlContrast xamlcontrast "$XU_CONTRAST" ''
section XamlKeys xamlkeys "$XU_KEYS" ''
section XamlFit xamlfit "$XU_FIT" "$XU_FIT_NOTE"
section XamlA11y xamla11y "$XU_A11Y" ''
[ "$ran" -gt 0 ] || failed=1

{
  printf '## XAML audit\n\n| Tool | Result |\n|---|---|\n%s%s' "$table" "$body"
} > "$out"
exit "$failed"
