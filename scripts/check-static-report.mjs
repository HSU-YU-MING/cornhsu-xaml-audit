import { readJson } from './screen.mjs';

// 結構化報告要有 findings 陣列才算交了報告（exit 2 = 沒有）。
// 有 exitCode（四支的 JSON 都寫，見 report.sh）就印出來：表格那一格照它標，不靠 Markdown 第 3 行。
try {
  const report = readJson(process.argv[2], 'tool report');
  if (!Array.isArray(report?.findings)) process.exitCode = 2;
  else if (Number.isInteger(report.exitCode) && report.exitCode >= 0) console.log(report.exitCode);
} catch {
  process.exitCode = 2;
}
