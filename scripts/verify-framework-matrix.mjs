#!/usr/bin/env node
// 兩份 README 的「每一支讀得懂哪些框架」那張表，必須講同一件事。
//
// ⚠ 為什麼需要這支：2026-12-17 實際發生過 —— XamlA11y 接上 WinUI 的名稱判定之後，
//   這張表（以及它自己的 --rules 與兩份 README）全都還把 WinUI 放在「找到、點名、不稽核」。
//   那是 overclaim 的鏡像：**查了卻說沒查**，而讀的人會以為 WinUI 專案只會被點名跳過。
//   手寫的表沒有守門員就會漂，而漂的方向看不出來 —— 四件套的憲法第 2 條兩個方向都要分得開。
//
// 守三件事（每一件都是真的會漂的那種）：
//   1. 兩份的列數、工具順序一樣 —— 中英各改各的是這個 repo 的老問題。
//   2. 每一列的三格**互斥**：同一個框架不可以同時「讀得懂」又「不稽核」。
//      少了這條，把 WinUI 加回舊那一格而忘了從新那一格拿掉，表就同時講兩句相反的話。
//      ⚠ 斜線寫在一起的（WinUI/UWP、WinUI／UWP）是兩個框架，要拆開比：2026-12-24 稽核實測，
//      「讀得懂」寫 WinUI/UWP、「不稽核」再寫 UWP，原本照樣說兩份一致。
//   3. 每一列三格的**聯集**兩份一樣 —— 一邊漏掉一個框架不會被 1 或 2 抓到。
// ⚠ 刻意不檢查「哪一個框架該在哪一格」：那是量測結果，不是這支腳本知道的事。
//   這裡只擋自相矛盾與中英不一致。

import { readFileSync } from 'node:fs';

const FILES = ['README.md', 'README.zh-Hant.md'];
// README 照這支腳本的位置找，不照目前資料夾：從 repo 外面跑 tests/run.sh 不該多一個 ENOENT
const repo = new URL('../', import.meta.url);
// ⚠ 兩份 README 的第一張表的第一欄也叫「工具」（那是版本表），所以標頭要連最後一欄一起認
const HEAD = /^\| *(Tool|工具) *\|.*(not audited|不稽核) *\| *$/;

/** 一格裡列了哪些框架（正規化成同一種寫法，`—` 是空的）。 */
function frameworks(cell) {
  const t = cell.trim();
  if (t === '' || t === '—' || t === '-') return [];
  return t
    .replace(/（[^）]*）/g, '')          // 中文括號的註解：（只有名稱那四組）
    .replace(/\([^)]*\)/g, '')          // 英文括號的註解
    .split(/[、,/／]/)
    .map(s => s.trim())
    .filter(Boolean)
    .sort();
}

/** 把 markdown 連結還原成工具名。 */
const toolName = cell => (cell.trim().match(/^\[([^\]]+)\]/) ?? [, cell.trim()])[1];

function parse(file) {
  const lines = readFileSync(new URL(file, repo), 'utf8').split('\n');
  const head = lines.findIndex(l => HEAD.test(l));
  if (head < 0) throw new Error(`${file}: 找不到框架那張表的標頭`);
  const cells = l => l.split('|').slice(1, -1);
  const columns = cells(lines[head]).length;
  if (columns !== 4) throw new Error(`${file}: 框架表有 ${columns} 欄，預期 4（工具＋三種答案）`);
  const rows = [];
  for (let i = head + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const c = cells(lines[i]);
    if (c.length !== columns) throw new Error(`${file}: 第 ${i + 1} 行有 ${c.length} 格，預期 ${columns}`);
    rows.push({ tool: toolName(c[0]), cells: c.slice(1).map(frameworks) });
  }
  if (rows.length === 0) throw new Error(`${file}: 框架表一列資料都沒有`);
  return rows;
}

const problems = [];
const parsed = FILES.map(f => [f, parse(f)]);

// 2. 每一列的三格互斥
for (const [file, rows] of parsed)
  for (const { tool, cells } of rows) {
    const seen = new Map();
    for (const [col, list] of cells.entries())
      for (const fw of list) {
        if (seen.has(fw)) problems.push(`${file}: ${tool} 的 ${fw} 同時在第 ${seen.get(fw) + 1} 格與第 ${col + 1} 格`);
        else seen.set(fw, col);
      }
  }

// 1 與 3：兩份要講同一件事
const [[fileA, a], [fileB, b]] = parsed;
if (a.length !== b.length) problems.push(`${fileA} 有 ${a.length} 列、${fileB} 有 ${b.length} 列`);
for (let i = 0; i < Math.min(a.length, b.length); i++) {
  if (a[i].tool !== b[i].tool) { problems.push(`第 ${i + 1} 列的工具不一樣：${a[i].tool} vs ${b[i].tool}`); continue; }
  const union = r => r.cells.flat().sort().join(',');
  if (union(a[i]) !== union(b[i]))
    problems.push(`${a[i].tool} 兩份列的框架不一樣：${fileA} [${union(a[i])}]、${fileB} [${union(b[i])}]`);
  for (const [col, list] of a[i].cells.entries())
    if (list.join(',') !== b[i].cells[col].join(','))
      problems.push(`${a[i].tool} 第 ${col + 1} 格兩份不一樣：${fileA} [${list.join(',')}]、${fileB} [${b[i].cells[col].join(',')}]`);
}

if (problems.length) {
  for (const p of problems) console.error(`  ${p}`);
  console.error(`框架表對不起來：${problems.length} 處`);
  process.exit(1);
}
console.log(`framework matrix: ${a.length} tool(s) x 3 answer(s), both READMEs agree`);
