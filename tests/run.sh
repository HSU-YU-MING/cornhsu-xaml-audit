#!/usr/bin/env bash
# 本機整合測試使用 Node.js，不用網路或安裝套件。XU_SKIP_GIT_TESTS=1 跳過需 Git 的 bump 案例。
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export RUNNER_TEMP="$tmp/rt"
pass=0 fail=0
ok() { if [ "$2" = "$3" ]; then pass=$((pass + 1)); else fail=$((fail + 1)); printf 'x %s\n   expected: %s\n   got:      %s\n' "$1" "$2" "$3"; fi; }
has() { case "$3" in *"$2"*) pass=$((pass + 1)) ;; *) fail=$((fail + 1)); printf 'x %s: no "%s" in\n%s\n' "$1" "$2" "$3" ;; esac; }
hasnt() { case "$3" in *"$2"*) fail=$((fail + 1)); printf 'x %s: "%s" is in\n%s\n' "$1" "$2" "$3" ;; *) pass=$((pass + 1)) ;; esac; }

# plan NAME=value… → 印「結束碼 contrast keys fit a11y」
plan() {
  rm -rf "$RUNNER_TEMP"; mkdir -p "$RUNNER_TEMP"; : > "$tmp/out"
  ( cd "$tmp/ws" && env XU_ROOT=src XU_WORKDIR=. XU_TOOLS=auto XU_FAIL_ON= XU_CONTRAST_BASELINE= XU_KEYS_BASELINE= XU_FIT_BASELINE= \
      XU_A11Y_BASELINE= XU_FIT_RESX= XU_FIT_METRICS= XU_FIT_EXPORT_FONTS= XU_COMMENT=true XU_UPLOAD_REPORT=true XU_SARIF=false \
      XU_SHARE_STATS=true XU_PREFIX= GITHUB_OUTPUT="$tmp/out" "$@" bash "$here/scripts/plan.sh" > "$tmp/log" 2>&1 )
  local code=$? o=''
  for t in contrast keys fit a11y; do o+=" $(sed -n "s/^$t=//p" "$tmp/out")"; done
  echo "$code$o"
}

mkdir -p "$tmp/ws/src" "$tmp/ws/with" "$tmp/ws/cfg" "$tmp/ws/sub/src"
: > "$tmp/ws/with/xamlfit.fonts.json.gz"; : > "$tmp/ws/sub/xamlfit.fonts.json"
printf '{\n  "schemaVersion": 1,\n  "metrics" : "fonts/app.fonts.json.gz"\n}\n' > "$tmp/ws/cfg/xamlfit.config.json"
mkdir -p "$tmp/ws/nometrics"; printf '{ "schemaVersion": 1, "resx": ["Resources"] }\n' > "$tmp/ws/nometrics/xamlfit.config.json"
all='0 true true true true' three='0 true true false true'
ok 'auto, no metrics' "$three" "$(plan)"
has 'auto says XamlFit was left out' '::warning title=XAML audit::XamlFit was not run' "$(cat "$tmp/log")"
has 'and tells the report' 'fit-note=no font metrics' "$(cat "$tmp/out")"
ok 'auto, metrics in root' "$all" "$(plan XU_ROOT=with)"
hasnt 'auto says nothing then' '::warning' "$(cat "$tmp/log")"
ok 'auto, metrics named in the config' "$all" "$(plan XU_ROOT=cfg)"
# 有設定檔不等於有字型度量：沒寫 metrics 的設定檔照樣量不了，跑下去就是一個沒有 fit-note 的紅燈
ok 'auto, a config that names no metrics' "$three" "$(plan XU_ROOT=nometrics)"
has 'auto, a config that names no metrics: the report says why' 'fit-note=no font metrics' "$(cat "$tmp/out")"
ok 'auto, metrics in the working directory' "$all" "$(plan XU_WORKDIR=sub)"
ok 'auto, root elsewhere does not count' "$three" "$(plan XU_WORKDIR=sub/src XU_ROOT=.)"
ok 'auto, absolute root' "$all" "$(plan "XU_ROOT=$tmp/ws/with")"
ok 'auto, metrics input' "$all" "$(plan XU_FIT_METRICS=m.gz)"
ok 'auto, exported fonts' "$all" "$(plan 'XU_FIT_EXPORT_FONTS=Segoe UI')"
ok 'a list' '0 true false false true' "$(plan 'XU_TOOLS=contrast, a11y')"
ok 'a list without spaces' '0 false true true false' "$(plan XU_TOOLS=keys,fit)"
ok 'asking for fit runs it without metrics' '0 false false true false' "$(plan XU_TOOLS=fit)"
ok 'fail-on warn' "$three" "$(plan XU_FAIL_ON=warn)"
ok 'a prefix' "$three" "$(plan XU_PREFIX=web.1_a-b)"
for bad in XU_TOOLS= XU_TOOLS=, XU_TOOLS=Contrast XU_TOOLS=contrast,all XU_ROOT= XU_ROOT=--version XU_A11Y_BASELINE=-x XU_CONTRAST_BASELINE=-x \
  XU_KEYS_BASELINE=-x XU_FIT_BASELINE=-x XU_FIT_RESX=-x XU_FIT_METRICS=-x XU_FAIL_ON=Warn XU_FAIL_ON=info XU_COMMENT=yes XU_COMMENT= \
  XU_UPLOAD_REPORT=True XU_SARIF=1 XU_SHARE_STATS=no XU_PREFIX=-x XU_PREFIX=.. 'XU_PREFIX=a b' 'XU_PREFIX=a"b' "XU_PREFIX=$(printf 'a%.0s' {1..61})"; do
  ok "refused: $bad" '2    ' "$(plan "$bad")"
done
for v in ROOT WORKDIR TOOLS CONTRAST_BASELINE KEYS_BASELINE FIT_BASELINE A11Y_BASELINE FIT_RESX FIT_METRICS FIT_EXPORT_FONTS PREFIX; do
  ok "refused: a line break in $v" '2    ' "$(plan "XU_$v"=$'a\n::error::x')"
  hasnt "the value is not printed ($v)" '::error::x' "$(cat "$tmp/log")"
done
plan > /dev/null
mkdir -p "$RUNNER_TEMP"
for t in xamlcontrast xamlkeys xamlfit xamla11y; do
  echo old > "$RUNNER_TEMP/$t-report.md"
  echo old > "$RUNNER_TEMP/$t-report.json"
done
( cd "$tmp/ws" && env XU_ROOT=. XU_WORKDIR=. XU_TOOLS=keys XU_FAIL_ON= XU_CONTRAST_BASELINE= XU_KEYS_BASELINE= XU_FIT_BASELINE= XU_A11Y_BASELINE= \
    XU_FIT_RESX= XU_FIT_METRICS= XU_FIT_EXPORT_FONTS= XU_COMMENT=true XU_UPLOAD_REPORT=true XU_SARIF=false XU_SHARE_STATS=true XU_PREFIX= \
    GITHUB_OUTPUT="$tmp/out" bash "$here/scripts/plan.sh" )
ok 'reports of an earlier call are gone' '' "$(ls "$RUNNER_TEMP")"
# 列舉型的 input 不在換行那一行裡，靠列舉擋；帶換行一樣要拒收、一樣不印值
for v in FAIL_ON:warn COMMENT:true UPLOAD_REPORT:true SARIF:false SHARE_STATS:true; do
  ok "refused: a line break in ${v%%:*}" '2    ' "$(plan "XU_${v%%:*}=${v#*:}"$'\n::error::x')"
  hasnt "the value is not printed (${v%%:*})" '::error::x' "$(cat "$tmp/log")"
done
# 拒收的訊息只點名 input，不印值：值可能來自 PR 作者
for bad in XU_TOOLS=keys,evil-value XU_FAIL_ON=evil-value XU_COMMENT=evil-value XU_SARIF=evil-value 'XU_PREFIX=evil value' \
  XU_ROOT=-evil-value XU_FIT_METRICS=-evil-value XU_KEYS_BASELINE=-evil-value; do
  plan "$bad" > /dev/null
  hasnt "the refused value is not printed: ${bad%%=*}" 'evil' "$(cat "$tmp/log")"
done
# 一次說完：兩個壞值兩條訊息，不是改一個、再跑一輪 CI 才看到下一個
plan XU_FAIL_ON=x XU_COMMENT=x > /dev/null
has 'two bad inputs: the first is named' 'fail-on must be' "$(cat "$tmp/log")"
has 'two bad inputs: so is the second' 'comment must be' "$(cat "$tmp/log")"
ok 'a tool named twice runs once' '0 false true false false' "$(plan XU_TOOLS=keys,keys)"
ok 'spaces around the list' '0 false true false true' "$(plan 'XU_TOOLS= keys , a11y ')"
ok 'refused: auto inside a list' '2    ' "$(plan XU_TOOLS=auto,keys)"
ok 'a prefix of 60 characters' "$three" "$(plan "XU_PREFIX=$(printf 'a%.0s' {1..60})")"
ok 'a prefix that starts with a dot' "$three" "$(plan XU_PREFIX=.a)"
for bad in XU_PREFIX=. XU_PREFIX=... XU_PREFIX=a/b 'XU_PREFIX=a$b' XU_PREFIX=中文 XU_PREFIX=a😀 XU_TOOLS=鍵; do
  ok "refused: $bad" '2    ' "$(plan "$bad")"
done
plan XU_ROOT=with > /dev/null
ok 'XamlFit that runs has no note' 'fit-note=' "$(grep '^fit-note' "$tmp/out")"
plan XU_TOOLS=keys > /dev/null
hasnt 'XamlFit left out by the list is not warned about' '::warning' "$(cat "$tmp/log")"

# report：報告檔是 <工具>=<內容>，outcome 用 XU_*
start() { rm -rf "$RUNNER_TEMP"; mkdir -p "$RUNNER_TEMP"; }
json() { printf '{"findings":[]}\n' > "$RUNNER_TEMP/$1-report.json"; }
md() { json "$1"; printf '## %s\n\n%s\n\nbody of %s\n' "$2" "$3" "$2" > "$RUNNER_TEMP/$1-report.md"; }
report() { env XU_CONTRAST= XU_KEYS= XU_FIT= XU_A11Y= XU_FIT_NOTE= "$@" bash "$here/scripts/report.sh"; echo $?; }
text() { cat "$RUNNER_TEMP/xaml-audit.md"; }
four() { md xamlcontrast XamlContrast "PASS c"; md xamlkeys XamlKeys "PASS k"; md xamlfit XamlFit "PASS f"; md xamla11y XamlA11y "PASS a"; }

start; four
ok 'all pass' 0 "$(report XU_CONTRAST=success XU_KEYS=success XU_FIT=success XU_A11Y=success)"
for n in XamlContrast:c XamlKeys:k XamlFit:f XamlA11y:a; do has "row of ${n%%:*}" "| ${n%%:*} | PASS ${n##*:} |" "$(text)"; has "body of ${n%%:*}" "body of ${n%%:*}" "$(text)"; done
hasnt 'closed when it passed' '<details open>' "$(text)"
for one in CONTRAST KEYS FIT A11Y; do
  start; four
  args=(XU_CONTRAST=success XU_KEYS=success XU_FIT=success XU_A11Y=success "XU_$one=failure")
  ok "$one failing fails" 1 "$(report "${args[@]}")"
  ok "$one is the open one" 1 "$(text | grep -c '<details open>')"
done
start; four
ok 'one left out' 0 "$(report XU_CONTRAST=success XU_KEYS=success XU_FIT=skipped XU_A11Y=success 'XU_FIT_NOTE=no font metrics')"
has 'says so and why' '| XamlFit | not run: no font metrics |' "$(text)"
hasnt 'without its old report' 'body of XamlFit' "$(text)"
start; four
ok 'not chosen' 0 "$(report XU_KEYS=success)"
has 'not chosen: says not run' '| XamlContrast | not run |' "$(text)"
start
ok 'failed before its report' 1 "$(report XU_KEYS=failure)"
has 'failed before its report: says so' '| XamlKeys | :warning: stopped before its report' "$(text)"
start
ok 'success without a report is not a pass' 1 "$(report XU_KEYS=success)"
start; md xamlkeys XamlKeys 'PASS'; rm "$RUNNER_TEMP/xamlkeys-report.json"
ok 'Markdown alone cannot pass' 1 "$(report XU_KEYS=success)"
start; json xamlkeys
ok 'structured report passes without Markdown' 0 "$(report XU_KEYS=success)"
start; md xamlkeys XamlKeys 'PASS'; printf '{' > "$RUNNER_TEMP/xamlkeys-report.json"
ok 'a broken structured report is not a pass' 1 "$(report XU_KEYS=success)"
# 兩個驗報告的工具都沒有時，不能說成「它沒產出報告」——那會把人送去翻對的那一支的日誌
start; four
ok 'no way to validate is not a pass' 1 "$(report XU_KEYS=success XU_REPORT_READER=)"
has 'no way to validate: says what to install' 'install Node.js 18+ or jq' "$(text)"
if command -v jq > /dev/null; then
  start; json xamlkeys
  ok 'the jq fallback validates' 0 "$(report XU_KEYS=success XU_REPORT_READER=jq)"
  start; md xamlkeys XamlKeys 'PASS'; printf '{' > "$RUNNER_TEMP/xamlkeys-report.json"
  ok 'the jq fallback rejects a broken report' 1 "$(report XU_KEYS=success XU_REPORT_READER=jq)"
else
  echo 'Skipped the jq fallback tests (no jq here)'
fi
start; four
ok 'cancelled is not a pass' 1 "$(report XU_KEYS=success XU_A11Y=cancelled)"
start
ok 'nothing ran is not a pass' 1 "$(report)"
start; md xamlkeys XamlKeys 'a | b'
ok 'a bar in the result' 0 "$(report XU_KEYS=success)"
has 'a bar in the result is escaped' '| XamlKeys | a \| b |' "$(text)"
start; json xamlkeys; printf '## XamlKeys\r\n\r\nPASS k\r\n\r\n<details><summary>x</summary>\r\n\r\ny\r\n\r\n</details>\r\n' > "$RUNNER_TEMP/xamlkeys-report.md"
ok 'CRLF' 0 "$(report XU_KEYS=success)"
hasnt 'CRLF: gone' $'\r' "$(text)"
# 太長：截在整行、收好 details、其他支不受影響
start; four
{ printf '## XamlKeys\n\nFAIL k\n\n<details><summary>x</summary>\n\n'; for i in $(seq 400); do printf '| `row %s` | `[a](http://x) @user 中文字` |\n' "$i"; done; printf '\n</details>\n'; } > "$RUNNER_TEMP/xamlkeys-report.md"
ok 'long' 1 "$(report XU_CONTRAST=success XU_KEYS=failure XU_FIT=success XU_A11Y=success XU_LIMIT=3000)"
t=$(text)
has 'long: says it was cut' 'Report truncated here' "$t"
has 'long: the rest is still there' 'body of XamlA11y' "$t"
ok 'long: details are balanced' "$(grep -c '<details' <<< "$t")" "$(grep -c '</details>' <<< "$t")"
ok 'long: no half row' 0 "$(grep '^| `row' <<< "$t" | grep -vc '` |$')"
start; four
for t in xamlcontrast xamlkeys xamlfit xamla11y; do { printf '## t\n\nFAIL\n\n'; for i in $(seq 4000); do echo "| \`row $i\` |"; done; } > "$RUNNER_TEMP/$t-report.md"; done
report XU_CONTRAST=failure XU_KEYS=failure XU_FIT=failure XU_A11Y=failure > /dev/null
size=$(wc -c < "$RUNNER_TEMP/xaml-audit.md")
ok 'four long ones fit in a comment' yes "$([ "$size" -lt 65000 ] && echo yes || echo "$size")"
# 截斷的邊界：剛好等於上限是整份，多一個位元組才截
start; md xamlkeys XamlKeys 'PASS k'
size=$(($(wc -c < "$RUNNER_TEMP/xamlkeys-report.md")))
report XU_KEYS=success XU_LIMIT="$size" > /dev/null
hasnt 'a report exactly at the limit is whole' 'Report truncated' "$(text)"
report XU_KEYS=success XU_LIMIT=$((size - 1)) > /dev/null
has 'one byte over the limit is cut' 'Report truncated' "$(text)"
# 截在整行上，所以中文與 emoji 不會被切成半個字
start; json xamlkeys
{ printf '## XamlKeys\n\nFAIL k\n\n'; for i in $(seq 300); do printf '| `列 %s` | 儲存 😀 é |\n' "$i"; done; } > "$RUNNER_TEMP/xamlkeys-report.md"
# 上限要落在一個字的中間（下一個位元組是延續位元組）：落在字的邊界上，少了 sed '$d' 也還是合法的 UTF-8，UTF-8 那一案就形同虛設
xu_limit=$(node -e 'const b = require("fs").readFileSync(process.argv[1]); let n = 3000; while ((b[n] & 0xc0) !== 0x80) n++; console.log(n)' "$RUNNER_TEMP/xamlkeys-report.md")
report XU_KEYS=failure XU_LIMIT="$xu_limit" > /dev/null
has 'Chinese and emoji: cut' 'Report truncated' "$(text)"
ok 'Chinese and emoji: still UTF-8 after the cut' 0 "$(node -e 'try { new TextDecoder("utf-8", { fatal: true }).decode(require("fs").readFileSync(process.argv[1])); console.log(0) } catch { console.log(1) }' "$RUNNER_TEMP/xaml-audit.md")"
ok 'Chinese and emoji: no half row' 0 "$(grep '^| `列' <<< "$(text)" | grep -vc '😀 é |$')"
start; md xamlkeys XamlKeys '通過 ✅ 😀'
ok 'Chinese and emoji in the result line' 0 "$(report XU_KEYS=success)"
has 'the result line is kept as it is' '| XamlKeys | 通過 ✅ 😀 |' "$(text)"
# Markdown 不到三行：表格退回 outcome，不是一格空白
start; json xamlkeys; printf '## XamlKeys\n' > "$RUNNER_TEMP/xamlkeys-report.md"
ok 'a Markdown report without a result line' 0 "$(report XU_KEYS=success)"
has 'the row falls back to the outcome' '| XamlKeys | success |' "$(text)"
start; json xamlkeys
ok 'a failure with only a structured report' 1 "$(report XU_KEYS=failure)"
has 'a failure with only a structured report: says the Markdown is missing' '| XamlKeys | failure (Markdown report unavailable) |' "$(text)"
# 結構化報告要真的有 findings 陣列：檔案在、是 JSON 都不夠
for broken in '' '{}' '{"findings":{}}' '{"findings":null}' '{"findings":"[]"}' '[]' 'null' '{"findings":[]} {"findings":[]}'; do
  start; md xamlkeys XamlKeys 'PASS'; printf '%s' "$broken" > "$RUNNER_TEMP/xamlkeys-report.json"
  ok "not a pass: a structured report of '$broken'" 1 "$(report XU_KEYS=success)"
  has "not a pass: '$broken' is called a missing report" 'stopped before its report' "$(text)"
done
start; md xamlkeys XamlKeys 'PASS'; printf '{"findings":["\xff"]}' > "$RUNNER_TEMP/xamlkeys-report.json"
ok 'not a pass: a structured report that is not UTF-8' 1 "$(report XU_KEYS=success XU_REPORT_READER=node)"
start; md xamlkeys XamlKeys 'PASS'; printf '\xef\xbb\xbf{"findings":[]}' > "$RUNNER_TEMP/xamlkeys-report.json"
ok 'a structured report with a UTF-8 BOM is read' 0 "$(report XU_KEYS=success XU_REPORT_READER=node)"
# 一支都沒跑過：只有被跳過的那一支，不能算過
start
ok 'only a skipped tool is not a pass' 1 "$(report XU_FIT=skipped 'XU_FIT_NOTE=no font metrics')"
start; four
ok 'an unknown outcome is not a pass' 1 "$(report XU_CONTRAST=success XU_KEYS=neutral XU_FIT=success XU_A11Y=success)"
has 'an unknown outcome is shown' '| XamlKeys | :warning: neutral |' "$(text)"

# 表格那一格照工具的退出碼標，不只抄第 3 行：XamlContrast 在 exit 3 時第 3 行寫 FAIL，
# 「看得太少不能信」跟「找到問題」在留言上就長得一樣。XamlKeys 的寫法（:warning:、" - "）跟另外三支不同，也要認得
coded() { # 工具 退出碼 第 3 行
  printf '{"findings":[],"exitCode":%s}\n' "$2" > "$RUNNER_TEMP/$1-report.json"
  printf '## %s\n\n%s\n\nbody\n' "$1" "$3" > "$RUNNER_TEMP/$1-report.md"
}
row() { grep "^| $1 |" "$RUNNER_TEMP/xaml-audit.md"; }
start; coded xamlcontrast 3 '❌ **FAIL** · 0 fail, 0 warn · 0 text-on-background pair(s) across 2 file(s)'
ok 'exit 3 is not a pass' 1 "$(report XU_CONTRAST=failure)"
ok 'exit 3 with FAIL on line 3 says NOT TRUSTWORTHY' '| XamlContrast | :warning: **NOT TRUSTWORTHY** (exit 3) · 0 fail, 0 warn · 0 text-on-background pair(s) across 2 file(s) |' "$(row XamlContrast)"
start; coded xamlkeys 3 ':warning: **NOT TRUSTWORTHY** - **0 fail**, 0 warn, 0 info - 3 XAML file(s); merged dictionaries resolved 0/4 (0.0%)'
report XU_KEYS=failure > /dev/null
ok 'exit 3 in the XamlKeys wording is said once' '| XamlKeys | :warning: **NOT TRUSTWORTHY** (exit 3) · **0 fail**, 0 warn, 0 info - 3 XAML file(s); merged dictionaries resolved 0/4 (0.0%) |' "$(row XamlKeys)"
start; coded xamlkeys 1 ':x: **FAIL** - **1 fail**, 0 warn, 0 info - 3 XAML file(s)'
report XU_KEYS=failure > /dev/null
ok 'exit 1 in the XamlKeys wording' '| XamlKeys | :x: **FAIL** · **1 fail**, 0 warn, 0 info - 3 XAML file(s) |' "$(row XamlKeys)"
start; coded xamlfit 3 '⚠️ **NOT TRUSTWORTHY** (exit 3) · **0 fail**, 0 warn, 0 info · 0 measurement(s)'
report XU_FIT=failure > /dev/null
ok 'exit 3 in the XamlFit wording is said once' '| XamlFit | :warning: **NOT TRUSTWORTHY** (exit 3) · **0 fail**, 0 warn, 0 info · 0 measurement(s) |' "$(row XamlFit)"
start; coded xamla11y 0 '✅ **PASS** · **0 fail**, 0 warn'
ok 'exit 0 passes' 0 "$(report XU_A11Y=success)"
ok 'exit 0 says PASS' '| XamlA11y | :white_check_mark: **PASS** · **0 fail**, 0 warn |' "$(row XamlA11y)"
start; coded xamla11y 3 '✅ **PASS** · **0 fail**'
ok 'a report that says exit 3 is not a pass, whatever the step outcome' 1 "$(report XU_A11Y=success)"
start; coded xamlkeys 1 'no verdict here'
report XU_KEYS=failure > /dev/null
ok 'a line 3 without a verdict is kept after the label' '| XamlKeys | :x: **FAIL** · no verdict here |' "$(row XamlKeys)"
start; printf '{"findings":[],"exitCode":3}\n' > "$RUNNER_TEMP/xamlcontrast-report.json"
report XU_CONTRAST=failure > /dev/null
ok 'exit 3 without Markdown is still labelled' '| XamlContrast | :warning: **NOT TRUSTWORTHY** (exit 3) (Markdown report unavailable) |' "$(row XamlContrast)"
start; coded xamlkeys 2 ':x: **FAIL**'
report XU_KEYS=failure > /dev/null
ok 'another exit code is named' '| XamlKeys | :x: **exit 2** |' "$(row XamlKeys)"
for odd in '"3"' '3.5' 'null' '-1'; do
  start; printf '{"findings":[],"exitCode":%s}\n' "$odd" > "$RUNNER_TEMP/xamlkeys-report.json"; printf '## k\n\nPASS k\n' > "$RUNNER_TEMP/xamlkeys-report.md"
  report XU_KEYS=success > /dev/null
  ok "an exitCode of $odd is ignored, line 3 is shown as it is" '| XamlKeys | PASS k |' "$(row XamlKeys)"
done
if command -v jq > /dev/null; then
  start; coded xamlcontrast 3 '❌ **FAIL** · 0 fail'
  ok 'jq: exit 3 is not a pass' 1 "$(report XU_CONTRAST=failure XU_REPORT_READER=jq)"
  ok 'jq: exit 3 says NOT TRUSTWORTHY' '| XamlContrast | :warning: **NOT TRUSTWORTHY** (exit 3) · 0 fail |' "$(row XamlContrast)"
  start; json xamlkeys
  ok 'jq: a report without exitCode still passes' 0 "$(report XU_KEYS=success XU_REPORT_READER=jq)"
fi

for trace in operation-complete operation-interrupted; do
  output=$(node "$here/scripts/screen.mjs" "$here/samples/screens/$trace.json" 2>&1)
  ok "screen CLI: $trace exits 0" 0 "$?"
  ok "screen CLI: $trace is valid data" 'Screen data valid' "$output"
done
node -e 'const fs = require("node:fs"); const screen = JSON.parse(fs.readFileSync(process.argv[1])); screen.operation = null; fs.writeFileSync(process.argv[2], JSON.stringify(screen));' \
  "$here/samples/screens/pass.json" "$tmp/bad-operation.json"
output=$(node "$here/scripts/screen.mjs" "$tmp/bad-operation.json" 2>&1)
ok 'screen CLI: null operation exits 2' 2 "$?"
ok 'screen CLI: identifies invalid operation' 'Input error: operation' "$output"

# 合成顏色那一段：量到了就有顏色，讀不到就沒有地方塞值（坑 2 的同一條）
output=$(node "$here/scripts/screen.mjs" "$here/samples/screens/colours-measured.json" 2>&1)
ok 'screen CLI: colours-measured exits 0' 0 "$?"
ok 'screen CLI: colours-measured is valid data' 'Screen data valid' "$output"
colour() { # 改一個控制項的 colourMeasurement，印結束碼
  node -e 'const fs = require("node:fs"); const s = JSON.parse(fs.readFileSync(process.argv[1]));
    const c = s.controls.find(c => c.id === process.argv[3]);
    Object.assign(c.colourMeasurement, JSON.parse(process.argv[4]));
    fs.writeFileSync(process.argv[2], JSON.stringify(s));' \
    "$here/samples/screens/colours-measured.json" "$tmp/bad-colour.json" "$1" "$2"
  node "$here/scripts/screen.mjs" "$tmp/bad-colour.json" > /dev/null 2>&1; echo $?
}
ok 'screen CLI: an unknown background has no place for a colour' 2 "$(colour hero '{"background":"#FFFFFF"}')"
ok 'screen CLI: a failed read has no place for a sample' 2 "$(colour legend '{"sample":{"x":1,"y":1,"width":2,"height":2}}')"
ok 'screen CLI: a measured colour must say it is composited' 2 "$(colour save '{"composited":false}')"
ok 'screen CLI: a measured background must come from the text-hidden capture' 2 "$(colour save '{"backgroundFromTextHiddenCapture":false}')"
ok 'screen CLI: a colour cannot carry alpha' 2 "$(colour save '{"foreground":"#20202080"}')"
ok 'screen CLI: a measured colour pair is still read' 0 "$(colour save '{"foreground":"#010101"}')"

# 情境清單：政策住在版控裡，而「政策不進執行資料」那一條要兩邊一起守
output=$(node "$here/scripts/scenario.mjs" "$here/samples/screens/expectations.json" 2>&1)
ok 'scenario CLI: the sample list exits 0' 0 "$?"
ok 'scenario CLI: the sample list is valid' 'Scenario list valid' "$output"
scenario() { # 改情境清單一格，印結束碼
  node -e 'const fs = require("node:fs"); const s = JSON.parse(fs.readFileSync(process.argv[1]));
    const patch = JSON.parse(process.argv[3]);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) delete s[key]; else s[key] = value;
    }
    fs.writeFileSync(process.argv[2], JSON.stringify(s));' \
    "$here/samples/screens/expectations.json" "$tmp/bad-scenario.json" "$1"
  node "$here/scripts/scenario.mjs" "$tmp/bad-scenario.json" > /dev/null 2>&1; echo $?
}
scenario_js() { # 用一段 JS 改情境清單（s 是整份），結束碼寫到 stdout、錯誤訊息寫到 $tmp/slog
  node -e 'const fs = require("node:fs"); const s = JSON.parse(fs.readFileSync(process.argv[1]));
    new Function("s", process.argv[3])(s);
    fs.writeFileSync(process.argv[2], JSON.stringify(s));' \
    "$here/samples/screens/expectations.json" "$tmp/bad-scenario.json" "$1"
  node "$here/scripts/scenario.mjs" "$tmp/bad-scenario.json" > /dev/null 2> "$tmp/slog"; echo $?
}
ok 'scenario CLI: a list with no version is refused' 2 "$(scenario '{"scenarioFormatVersion":null}')"
ok 'scenario CLI: a version it does not know is refused' 2 "$(scenario '{"scenarioFormatVersion":2}')"
ok 'scenario CLI: a contrast policy it does not know is refused' 2 "$(scenario '{"controls":{"save":{"textContrast":"exempt"}}}')"
# ⚠ 打錯的政策鍵要吵，不可以當成沒寫：審查者核准的豁免被默默丟掉 = 關不掉的假警報
ok 'scenario CLI: a misspelled policy key is refused' 2 "$(scenario '{"controls":{"save":{"textContrst":"non-text"}}}')"
ok 'scenario CLI: a positional control id is refused' 2 "$(scenario '{"requiredControls":["n7!"]}')"
ok 'scenario CLI: the same control named twice is refused' 2 "$(scenario '{"requiredControls":["save","save"]}')"
ok 'scenario CLI: every policy value this version knows is accepted' 0 "$(scenario '{"controls":{"save":{"textContrast":"exempt-logotype"},"hero":{"textContrast":"non-text"},"legend":{"textContrast":"exempt-inactive"},"a":{"textContrast":"exempt-decorative"}}}')"
# ⚠ 反方向：政策寫進畫面資料要被擋掉（開工指令 1.2），不然匯出端自己就能關掉守門
policy_in_data() {
  node -e 'const fs = require("node:fs"); const s = JSON.parse(fs.readFileSync(process.argv[1]));
    s.controls[0][process.argv[3]] = JSON.parse(process.argv[4]);
    fs.writeFileSync(process.argv[2], JSON.stringify(s));' \
    "$here/samples/screens/pass.json" "$tmp/policy-in-data.json" "$1" "$2"
  node "$here/scripts/screen.mjs" "$tmp/policy-in-data.json" > /dev/null 2>&1; echo $?
}
ok 'screen CLI: a recording cannot declare its own contrast exemption' 2 "$(policy_in_data textContrast '"exempt-decorative"')"
ok 'screen CLI: a recording cannot declare ellipsisAllowed' 2 "$(policy_in_data ellipsisAllowed true)"
ok 'screen CLI: a recording cannot declare singleLine' 2 "$(policy_in_data singleLine true)"
# 1.9：一段量測都沒有的控制項是輸入錯誤。空的 resourceLookups 是「看了，一次都沒走到」——
# 它跟別的量測放在一起是實話（XamlKeys 的 no-lookup-reached），單獨一段卻誰都判不了
screen_js() { # 用一段 JS 改 pass.json（s 是整份），印結束碼
  node -e 'const fs = require("node:fs"); const s = JSON.parse(fs.readFileSync(process.argv[1]));
    new Function("s", process.argv[3])(s);
    fs.writeFileSync(process.argv[2], JSON.stringify(s));' \
    "$here/samples/screens/pass.json" "$tmp/screen-js.json" "$1"
  node "$here/scripts/screen.mjs" "$tmp/screen-js.json" > /dev/null 2>&1; echo $?
}
lookup='{"key":"SaveLabel","result":{"state":"Found"}}'
ok 'screen CLI: a control whose only section is an empty resourceLookups is refused' 2 "$(screen_js 's.controls.push({ id: "only-lookups", resourceLookups: [] })')"
ok 'screen CLI: a control whose only section is one lookup is read' 0 "$(screen_js "s.controls.push({ id: 'only-lookups', resourceLookups: [$lookup] })")"
ok 'screen CLI: an empty resourceLookups next to another section is read' 0 "$(screen_js 's.controls.push({ id: "reached-none", accessibility: { state: "notObserved" }, resourceLookups: [] })')"
ok 'screen CLI: a control with nothing but its id is refused' 2 "$(screen_js 's.controls.push({ id: "bare" })')"
# 1.12：enabled 是觀測（停用就是停用），可以寫在畫面資料裡；但它不算一段量測，型別也要對
ok 'screen CLI: a control measured as disabled is read' 0 "$(screen_js 's.controls[0].enabled = false')"
ok 'screen CLI: a control measured as enabled is read' 0 "$(screen_js 's.controls[0].enabled = true')"
ok 'screen CLI: enabled that is not a boolean is refused' 2 "$(screen_js 's.controls[0].enabled = "no"')"
ok 'screen CLI: a control whose only section is enabled is refused' 2 "$(screen_js 's.controls.push({ id: "only-enabled", enabled: false })')"
ok 'screen CLI: a recording made on Linux is read' 0 "$(screen_js 's.combination.platform = "linux"')"
ok 'screen CLI: a platform the format does not know is refused' 2 "$(screen_js 's.combination.platform = "android"')"

# 情境清單的邊界：鍵、值、中文與 emoji
ok 'scenario CLI: an exemption a reviewer cannot read as one is refused' 2 "$(scenario '{"controls":{"save":{"exempt":true}}}')"
ok 'scenario CLI: a policy that is not an object is refused' 2 "$(scenario '{"controls":{"save":"non-text"}}')"
ok 'scenario CLI: a null policy is refused' 2 "$(scenario '{"controls":{"save":null}}')"
ok 'scenario CLI: a policy flag that is not a boolean is refused' 2 "$(scenario '{"controls":{"save":{"ellipsisAllowed":"yes"}}}')"
ok 'scenario CLI: a positional id as a policy key is refused' 2 "$(scenario '{"controls":{"n7!":{}}}')"
ok 'scenario CLI: a control id in Chinese is refused' 2 "$(scenario '{"controls":{"儲存":{}}}')"
ok 'scenario CLI: a required control id with emoji is refused' 2 "$(scenario '{"requiredControls":["save😀"]}')"
ok 'scenario CLI: a scenario name with a line break is refused' 2 "$(scenario '{"scenario":"a\nb"}')"
ok 'scenario CLI: an empty scenario name is refused' 2 "$(scenario '{"scenario":""}')"
# 情境名稱跟畫面資料的 combination.scenario 同一個 pattern：清單收、畫面資料不收的名字，
# 底下每一份錄製都會是輸入錯誤 —— 那種清單一開始就該被擋下來，而且要說為什麼
for name in '偏好設定' 'preferences 😀' 'a b' '.hidden' "$(printf 'a%.0s' {1..81})"; do
  ok "scenario CLI: a scenario name no recording can carry is refused ($name)" 2 "$(scenario_js "s.scenario = $(node -e 'console.log(JSON.stringify(process.argv[1]))' "$name")")"
done
has 'scenario CLI: a scenario name: says it must match the screen data' 'combination.scenario' "$(cat "$tmp/slog")"
ok 'scenario CLI: a scenario name of 80 characters is read' 0 "$(scenario_js "s.scenario = 'a'.repeat(80)")"
ok 'scenario CLI: dots, dashes and underscores in a scenario name are read' 0 "$(scenario_js "s.scenario = 'Prefs.v2_dark-mode'")"
ok 'scenario CLI: an empty rule list is refused' 2 "$(scenario '{"requiredRules":{"XamlFit":[]}}')"
ok 'scenario CLI: a rule name in capitals is refused' 2 "$(scenario '{"requiredRules":{"XamlFit":["Text-Fits"]}}')"
ok 'scenario CLI: a rule list that is not an object is refused' 2 "$(scenario '{"requiredRules":["text-fits"]}')"
ok 'scenario CLI: policy at the top is refused' 2 "$(scenario '{"policy":{}}')"
ok 'scenario CLI: no list of required controls is refused' 2 "$(scenario '{"requiredControls":null}')"
# 情境清單的鍵：打錯一個字，審查者要求的東西就不見了 —— 往寬鬆那邊錯，一定要吵
ok 'scenario CLI: requiredRules for the four tools, without samples, is read' 0 \
  "$(scenario_js 'delete s.samples; s.requiredRules = { XamlFit: ["text-fits"] }')"
ok 'scenario CLI: a misspelled tool under requiredRules is refused' 2 \
  "$(scenario_js 'delete s.samples; s.requiredRules = { XamlFIt: ["text-fits"] }')"
has 'scenario CLI: a misspelled tool: says requiredRules' 'requiredRules' "$(cat "$tmp/slog")"
ok 'scenario CLI: a tool this repository does not know is refused' 2 \
  "$(scenario_js 'delete s.samples; s.requiredRules.XamlLint = ["x"]')"
ok 'scenario CLI: a misspelled top-level key is refused' 2 "$(scenario_js 's.requiredRule = s.requiredRules; delete s.requiredRules; delete s.samples')"
has 'scenario CLI: a misspelled top-level key: names it' '"requiredRule"' "$(cat "$tmp/slog")"
# 印出來的鍵是被掃的 repo 寫的：換行不能讓後面那段落在行首（那會成為 workflow command）
scenario_js 's["a\n::error::x"] = 1' > /dev/null
hasnt 'scenario CLI: an unknown key with a line break is not printed raw' $'\n::error::x' "$(cat "$tmp/slog")"
scenario_js 's.controls.save["a\n::error::x"] = 1' > /dev/null
hasnt 'scenario CLI: an unknown policy key with a line break is not printed raw' $'\n::error::x' "$(cat "$tmp/slog")"
for shape in '[]' '5' 'true' 'null' '"save"'; do
  ok "scenario CLI: controls of $shape is refused" 2 "$(scenario_js "s.controls = $shape")"
done
ok 'scenario CLI: an empty controls object is read' 0 "$(scenario_js 's.controls = {}')"
for shape in '{}' '[]' '5' 'null' '"x"' '{"pass.json":"whatever"}' '{"pass.json":{}}' '{"pass.json":[]}'; do
  ok "scenario CLI: samples of $shape is refused" 2 "$(scenario_js "s.samples = $shape")"
done
ok 'scenario CLI: a sample name that is a path is refused' 2 "$(scenario_js 's.samples["../pass.json"] = s.samples["pass.json"]')"
ok 'scenario CLI: a sample with a status it does not know is refused' 2 "$(scenario_js 's.samples["pass.json"]["text-fits"] = "passed"')"
ok 'scenario CLI: a sample missing a rule is refused' 2 "$(scenario_js 'delete s.samples["pass.json"]["text-fits"]')"
ok 'scenario CLI: a sample with a rule nobody requires is refused' 2 "$(scenario_js 's.samples["pass.json"]["no-such-rule"] = "pass"')"
ok 'scenario CLI: every sample status is accepted' 0 "$(scenario_js 'Object.assign(s.samples["pass.json"], { "text-fits": "input-error", "text-contrast": "rule-violation" })')"
printf '\xef\xbb\xbf' > "$tmp/bom-scenario.json"; cat "$here/samples/screens/expectations.json" >> "$tmp/bom-scenario.json"
node "$here/scripts/scenario.mjs" "$tmp/bom-scenario.json" > /dev/null 2>&1
ok 'scenario CLI: a UTF-8 BOM is read' 0 "$?"
printf '{"scenarioFormatVersion":1,"scenario":"\xff","requiredControls":[]}' > "$tmp/latin1-scenario.json"
node "$here/scripts/scenario.mjs" "$tmp/latin1-scenario.json" > /dev/null 2>&1
ok 'scenario CLI: a list that is not UTF-8 is refused' 2 "$?"
# 兩個檔案要用那支自己會收的合格檔：拿錯種類的檔，單獨一個就已經 exit 2，數引數那一條就沒人守
for cli in screen:pass scenario:expectations; do
  good="$here/samples/screens/${cli#*:}.json"; cli=${cli%%:*}
  node "$here/scripts/$cli.mjs" > /dev/null 2>&1
  ok "$cli CLI: no file is refused" 2 "$?"
  node "$here/scripts/$cli.mjs" "$good" > /dev/null 2>&1
  ok "$cli CLI: its sample alone is valid" 0 "$?"
  node "$here/scripts/$cli.mjs" "$good" "$good" > /dev/null 2>&1
  ok "$cli CLI: two files are refused" 2 "$?"
  node "$here/scripts/$cli.mjs" "$tmp/no-such-file.json" > /dev/null 2>&1
  ok "$cli CLI: a missing file is refused" 2 "$?"
done
# 沒有清單、沒有這個控制項、沒有這一格 —— 都回最嚴的 required，漏掉任何一層都不會放鬆閘門
# （第一個參數故意不是那支腳本：node -e 的 argv[1] 若是它，它會以為自己被當成命令列執行）
policy=$(node --input-type=module -e '
  const { pathToFileURL } = await import("node:url");
  const { readScenario, textContrastPolicy } = await import(pathToFileURL(process.argv[2]).href);
  const list = readScenario(process.argv[3]);
  console.log([
    textContrastPolicy(undefined, "save"), textContrastPolicy({}, "save"), textContrastPolicy({ controls: {} }, "save"),
    textContrastPolicy({ controls: { save: {} } }, "save"), textContrastPolicy(list, "missing"),
    textContrastPolicy(list, "constructor"), textContrastPolicy(list, "save"),
    textContrastPolicy({ controls: { logo: { textContrast: "exempt-logotype" } } }, "logo"),
  ].join(" "));' policy-test "$here/scripts/scenario.mjs" "$here/samples/screens/expectations.json" 2>&1)
ok 'textContrastPolicy: every missing layer is required, a set one is kept' \
  'required required required required required required required exempt-logotype' "$policy"

node "$here/tests/matrix.mjs" test "$tmp/matrix" || fail=$((fail + 1))

# 兩份 README 的框架表要講同一件事，而且同一列裡不能自相矛盾
# ⚠ 2026-12-17 真的漂過：XamlA11y 接上 WinUI 的名稱判定之後，這張表還寫著「不稽核」
node "$here/scripts/verify-framework-matrix.mjs" || fail=$((fail + 1))
# README 照腳本自己的位置找，不照目前資料夾：從 repo 外面跑 tests/run.sh 不能多一個 ENOENT
( cd "$tmp" && node "$here/scripts/verify-framework-matrix.mjs" > "$tmp/fmlog" 2>&1 )
ok 'framework matrix: run from outside the repository' 0 "$?"

# 框架表的守門員自己也要會紅：在複製品裡改一份 README（檔名 sed 運算式…），印結束碼
frameworks() { # 腳本也複製過去：它照自己的位置找 README，目前資料夾刻意放在別的地方
  rm -rf "$tmp/fm"; mkdir -p "$tmp/fm/scripts"; cp "$here/README.md" "$here/README.zh-Hant.md" "$tmp/fm/"
  cp "$here/scripts/verify-framework-matrix.mjs" "$tmp/fm/scripts/"
  while [ $# -gt 1 ]; do sed -i -E "$2" "$tmp/fm/$1"; shift 2; done
  ( cd "$tmp" && node "$tmp/fm/scripts/verify-framework-matrix.mjs" > "$tmp/fmlog" 2>&1 ); echo $?
}
ok 'framework matrix: the copies agree' 0 "$(frameworks)"
ok 'framework matrix: one framework in two cells of a row' 1 "$(frameworks \
  README.md 's/^(\| \[XamlKeys\].*\| )— \| — \|$/\1— | WPF |/' README.zh-Hant.md 's/^(\| \[XamlKeys\].*\| )— \| — \|$/\1— | WPF |/')"
has 'framework matrix: names the framework' 'WPF' "$(cat "$tmp/fmlog")"
ok 'framework matrix: a framework only one README has' 1 "$(frameworks README.md 's/^(\| \[XamlContrast\].*\| )Xamarin\.Forms \|$/\1Xamarin.Forms, Uno |/')"
ok 'framework matrix: the same framework in another cell in one README' 1 "$(frameworks \
  README.zh-Hant.md 's/^(\| \[XamlA11y\].*\| )— \| Xamarin\.Forms \|$/\1Xamarin.Forms | — |/')"
# 斜線寫在一起的（WinUI/UWP）也是兩個框架：同一列另一格再寫 UWP 就是自相矛盾
ok 'framework matrix: a framework inside a slash pair and in another cell' 1 "$(frameworks \
  README.md 's/^(\| \[XamlContrast\].*\| )Xamarin\.Forms \|$/\1Xamarin.Forms, UWP |/' \
  README.zh-Hant.md 's/^(\| \[XamlContrast\].*\| )Xamarin\.Forms \|$/\1Xamarin.Forms、UWP |/')"
has 'framework matrix: a slash pair: names the framework' 'UWP 同時在' "$(cat "$tmp/fmlog")"
ok 'framework matrix: a full-width slash is a pair too' 1 "$(frameworks \
  README.md 's/^(\| \[XamlKeys\]\([^)]*\) \| )WPF, WinUI\/UWP/\1WPF, WinUI／UWP, UWP/' \
  README.zh-Hant.md 's/^(\| \[XamlKeys\]\([^)]*\) \| )WPF、WinUI／UWP/\1WPF、WinUI／UWP、UWP/')"
ok 'framework matrix: a row only one README has' 1 "$(frameworks README.zh-Hant.md '/^\| \[XamlA11y\].*Xamarin\.Forms \|$/d')"
# 下面三案要對到守門那一句：只看結束碼的話，守門拿掉之後腳本當掉（TypeError）也是 1，或是別的檢查先紅
ok 'framework matrix: no table' 1 "$(frameworks README.zh-Hant.md 's/不稽核 \|$/略過 |/')"
has 'framework matrix: no table: says so' '找不到框架那張表的標頭' "$(cat "$tmp/fmlog")"
norows='/^\| \[Xaml[A-Za-z0-9]+\]\([^)]*\) \| WPF/d'
ok 'framework matrix: a table with no rows' 1 "$(frameworks README.md "$norows" README.zh-Hant.md "$norows")"
has 'framework matrix: a table with no rows: says so' '框架表一列資料都沒有' "$(cat "$tmp/fmlog")"
ok 'framework matrix: a row with a cell too many' 1 "$(frameworks README.md 's/^(\| \[XamlKeys\].*\| — \| —) \|$/\1 | — |/')"
has 'framework matrix: a row with a cell too many: says so' '格，預期 4' "$(cat "$tmp/fmlog")"
hasnt 'framework matrix: a row with a cell too many: no crash' 'TypeError' "$(cat "$tmp/fmlog")"

# 釘的版本的守門員：每一種對不上都要紅（改的是複製品；不寫死現在的版號，換版之後照樣成立）
pins() {
  rm -rf "$tmp/p"; mkdir -p "$tmp/p/scripts"
  cp "$here/action.yml" "$here/README.md" "$here/README.zh-Hant.md" "$here/CHANGELOG.md" "$tmp/p/"
  cp "$here/scripts/verify-pins.sh" "$tmp/p/scripts/"
  while [ $# -gt 1 ]; do sed -i -E "$2" "$tmp/p/$1"; shift 2; done
  bash "$tmp/p/scripts/verify-pins.sh" > "$tmp/plog" 2>&1; echo $?
}
ok 'pins: the copies agree' 0 "$(pins)"
ok 'pins: version and tag disagree' 1 "$(pins action.yml '/cornhsu-xamlkeys@/,/version:/s/version: [0-9.]+/version: 9.9.9/')"
has 'pins: version and tag disagree: says which' 'XamlKeys: the action is v' "$(cat "$tmp/plog")"
ok 'pins: the tag comment moved alone' 1 "$(pins action.yml 's/(cornhsu-xamlfit@[0-9a-f]{40} # v)[0-9.]+/\19.9.9/')"
ok 'pins: not pinned to a commit' 1 "$(pins action.yml 's/(cornhsu-xamla11y@)[0-9a-f]{40}/\1main/')"
has 'pins: not pinned to a commit: says so' 'XamlA11y is not pinned to a commit' "$(cat "$tmp/plog")"
ok 'pins: a tool gone from action.yml' 1 "$(pins action.yml '/cornhsu-xamlcontrast@/d')"
has 'pins: a tool gone: says so' 'XamlContrast is not in action.yml' "$(cat "$tmp/plog")"
ok 'pins: the README table is behind' 1 "$(pins README.zh-Hant.md 's/^(\| \[XamlFit\]\(.*\| )[0-9.]+ \|$/\19.9.9 |/')"
has 'pins: the README table is behind: says which' 'README.zh-Hant.md does not say XamlFit' "$(cat "$tmp/plog")"
ok 'pins: an install command is behind' 1 "$(pins README.md 's/(Cornhsu\.XamlA11y --version )[0-9.]+/\19.9.9/')"
has 'pins: an install command is behind: says which' 'README.md installs XamlA11y 9.9.9' "$(cat "$tmp/plog")"
ok 'pins: a Marketplace description of 125 characters or more' 1 "$(pins action.yml "s/^description: '(.*)'\$/description: '\\1\\1'/")"
has 'pins: the description: says how long' 'the Marketplace takes fewer than 125' "$(cat "$tmp/plog")"
ok 'pins: the README example is behind the CHANGELOG' 1 "$(pins README.md 's/xaml-audit@v[0-9.]+/xaml-audit@v9.9.9/')"
has 'pins: the README example: says which' 'README.md pins v9.9.9' "$(cat "$tmp/plog")"
# 目標不見的時候也要紅：比對的東西一個都沒找到，迴圈跑零次，原本會印 ok
ok 'pins: the README example pins a branch' 1 "$(pins README.md 's/xaml-audit@v[0-9.]+/xaml-audit@main/')"
has 'pins: the README example pins a branch: says which' 'README.md uses HSU-YU-MING/cornhsu-xaml-audit@main' "$(cat "$tmp/plog")"
ok 'pins: the README example is gone' 1 "$(pins README.zh-Hant.md '/cornhsu-xaml-audit@/d')"
has 'pins: the README example is gone: says so' 'README.zh-Hant.md has no example' "$(cat "$tmp/plog")"
for t in XamlContrast XamlKeys XamlFit XamlA11y; do
  ok "pins: no install command for $t" 1 "$(pins README.md "/Cornhsu\.$t --version/d")"
  has "pins: no install command for $t: says so" "README.md has no install command for $t" "$(cat "$tmp/plog")"
done
ok 'pins: an action in the README example on a moving tag' 1 "$(pins README.md 's/(actions\/checkout@)[0-9a-f]{40} # v[0-9.]+/\1v7/')"
has 'pins: an action on a moving tag: says which' 'README.md uses actions/checkout@v7' "$(cat "$tmp/plog")"

if [ "${XU_SKIP_GIT_TESTS:-0}" = 1 ]; then
  echo 'Skipped Git-backed bump tests (XU_SKIP_GIT_TESTS=1)'
else
# bump：在複製品裡跑，不連網路
bumped() { # 有沒有 tag 的版本
  rm -rf "$tmp/b"; mkdir -p "$tmp/b"
  cp -r "$here/action.yml" "$here/README.md" "$here/README.zh-Hant.md" "$here/CHANGELOG.md" "$here/scripts" "$tmp/b/"
  latest=$(sed -nE 's/^## \[([0-9.]+)\].*/\1/p' "$tmp/b/CHANGELOG.md" | head -n 1)
  ( cd "$tmp/b" && git init -q . && git config user.email t@t && git config user.name t && git config core.autocrlf false && git add -A && git commit -qm x )
  [ "${1:-}" = untagged ] || git -C "$tmp/b" tag "v$latest"
}
bump() { ( cd "$tmp/b" && BUMP_SHA=$(printf 'a%.0s' {1..40}) bash scripts/bump.sh "$@" > "$tmp/blog" 2>&1 ); echo $?; }
top() { sed -nE 's/^## \[([0-9.]+)\] - (.*)/\1/p' "$tmp/b/CHANGELOG.md" | head -n "${1:-1}" | tr '\n' ' '; }
files() { git -C "$tmp/b" diff --name-only | tr '\n' ' '; }
for t in XamlContrast XamlKeys XamlFit XamlA11y; do
  bumped
  ok "bump $t" 0 "$(bump "$t" 77.1.2)"
  has "bump $t: verify-pins is content" ok "$(cat "$tmp/blog")"
  ok "bump $t: every file" 'CHANGELOG.md README.md README.zh-Hant.md action.yml ' "$(files)"
  ok "bump $t: only its own pin" 4 "$(git -C "$tmp/b" diff -U0 -- action.yml | grep -cE '^[-+] ')"
  has "bump $t: the CHANGELOG says so" "- [$t 77.1.2](https://github.com/HSU-YU-MING/cornhsu-$(tr 'A-Z' 'a-z' <<< "$t")/releases/tag/v77.1.2)." "$(head -n 12 "$tmp/b/CHANGELOG.md")"
  ok "bump $t: no old example left" 0 "$(grep -c "xaml-audit@v$latest" "$tmp/b/README.md")"
done
bumped
IFS=. read -r a b c <<< "$latest"
bump XamlKeys 77.1.2 > /dev/null
ok 'the next patch' "$a.$b.$((c + 1)) $latest " "$(top 2)"
ok 'a second one joins the version that is not out yet' 0 "$(bump XamlFit 77.3.4)"
ok 'and does not bump again' "$a.$b.$((c + 1)) $latest " "$(top 2)"
ok 'both are listed, next to each other' 2 "$(sed -n '/^## /,/^## /p' "$tmp/b/CHANGELOG.md" | sed -n '3,4p' | grep -c '77\.')"
bumped; bump XamlKeys 77.1.2 --minor > /dev/null
ok 'the next minor' "$a.$((b + 1)).0 $latest " "$(top 2)"
bumped untagged; bump XamlKeys 77.1.2 > /dev/null
ok 'the version at the top is not out yet' "$latest" "$(top | tr -d ' ')"
for bad in '' 'XamlKeys' 'xamlkeys 1.0.0' 'XamlAudit 1.0.0' 'XamlKeys v1.0.0' 'XamlKeys 1.0' 'XamlKeys 1.0.0 --major' 'XamlKeys 1.0.0 --minor x'; do
  bumped
  # shellcheck disable=SC2086
  ok "refused: bump $bad" 2 "$(bump $bad)"
  ok "nothing changed: bump $bad" '' "$(files)"
done
bumped
now=$(sed -nE 's/.*cornhsu-xamlkeys@[0-9a-f]+ # v([0-9.]+).*/\1/p' "$tmp/b/action.yml")
ok 'already there' 1 "$(bump XamlKeys "$now")"
ok 'already there: nothing changed' '' "$(files)"
fi

echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
