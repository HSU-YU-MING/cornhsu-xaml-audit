import { mkdirSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import {
  assertInput, checkDefinition, checkUnique, combinationKey, isObject, readJson, readScreen, screenSchema, tools,
} from './screen.mjs';

const screenFormatVersion = screenSchema.properties.screenFormatVersion.const;
const status = {
  pass: 'pass', violation: 'rule-violation', error: 'input-error',
  missing: 'missing-measurement', optional: 'optional',
};

function checkTools(value, field) {
  assertInput(isObject(value) && Object.keys(value).length === tools.length
    && tools.every(tool => Object.hasOwn(value, tool)), field);
}

function readExpected(path) {
  const expected = readJson(path, 'expected');
  checkDefinition('runId', expected?.scope, 'expected.scope');
  assertInput(Array.isArray(expected.combinations) && expected.combinations.length > 0, 'expected.combinations');
  for (const entry of expected.combinations) {
    checkDefinition('combination', entry?.combination);
    checkTools(entry.tools, 'expected.tools');
    assertInput(Object.values(entry.tools).every(value => ['required', 'optional'].includes(value)), 'expected.tools');
  }
  assertInput(expected.combinations.some(entry => Object.values(entry.tools).includes('required')), 'expected.tools');
  checkUnique(expected.combinations.map(entry => combinationKey(entry.combination)), 'expected.combination');
  return expected;
}

function validateManifest(manifest, platform, attempt) {
  assertInput(manifest?.platform === platform, 'manifest.platform');
  assertInput(Number.isSafeInteger(attempt) && attempt > 0 && manifest.attempt === attempt, 'manifest.attempt');
  assertInput(manifest.runId === process.env.GITHUB_RUN_ID, 'manifest.runId');
  assertInput(manifest.appCommit === process.env.AUDIT_APP_COMMIT, 'manifest.appCommit');
  assertInput(manifest.screenFormatVersion === screenFormatVersion, 'manifest.screenFormatVersion');
  checkTools(manifest.tools, 'manifest.tools');
  for (const tool of tools) checkDefinition('toolFingerprint', manifest.tools[tool], 'manifest.tools');
  assertInput(Array.isArray(manifest.combinations), 'manifest.combinations');
  for (const entry of manifest.combinations) {
    checkDefinition('combination', entry?.combination);
    assertInput(entry.combination.platform === platform, 'manifest.combination.platform');
    checkTools(entry.tools, 'manifest.combination.tools');
    for (const tool of tools) {
      const result = entry.tools[tool];
      assertInput([status.pass, status.violation, status.error, status.missing].includes(result?.status), 'result.status');
      assertInput(Array.isArray(result.evidence), 'result.evidence');
      for (const evidence of result.evidence) checkDefinition('relativePath', evidence, 'result.evidence');
      if (Object.hasOwn(result, 'report')) checkDefinition('relativePath', result.report, 'result.report');
    }
    if (Object.hasOwn(entry, 'screen')) checkDefinition('relativePath', entry.screen, 'entry.screen');
  }
  checkUnique(manifest.combinations.map(entry => combinationKey(entry.combination)), 'manifest.combination');
}

function evidenceFile(root, path) {
  const file = join(root, path);
  let real;
  try {
    real = realpathSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new Error('evidence path');
  }
  const location = relative(root, real);
  assertInput(location !== '..' && !location.startsWith(`..${sep}`) && !isAbsolute(location), 'evidence path');
  const info = statSync(real);
  return info.isFile() && info.size > 0 ? real : undefined;
}

function toolResult(root, result) {
  try {
    const report = result.report && evidenceFile(root, result.report);
    if (result.evidence.some(path => !evidenceFile(root, path))
        || (result.report && !report)
        || ([status.pass, status.violation].includes(result.status) && !report)) {
      return { status: status.missing, reason: 'missing evidence', incomplete: true };
    }
    if (![status.pass, status.violation].includes(result.status)) return { status: result.status };
    const findings = readJson(report, 'tool report')?.findings;
    assertInput(Array.isArray(findings), 'tool report.findings');
    for (const id of findings) checkDefinition('runId', id, 'tool report.findings');
    assertInput((result.status === status.violation) === (findings.length > 0), 'tool report status');
    return { status: result.status, findings };
  } catch {
    return { status: status.error, reason: 'invalid evidence or tool report' };
  }
}

function toolVersions(manifest) {
  return JSON.stringify(tools.map(tool => [manifest.tools[tool].version, manifest.tools[tool].dirty]));
}

function readBatch(root, entry, manifest) {
  let screenError;
  if (entry.screen) {
    try {
      const file = evidenceFile(root, entry.screen);
      if (!file) {
        screenError = { status: status.missing, reason: 'missing screen data', incomplete: true };
      } else {
        const screen = readScreen(file);
        assertInput(screen.runId === manifest.runId
          && screen.fingerprint.appCommit === manifest.appCommit
          && toolVersions(screen.fingerprint) === toolVersions(manifest)
          && combinationKey(screen.combination) === combinationKey(entry.combination), 'screen identity');
      }
    } catch {
      screenError = { status: status.error, reason: 'invalid screen data' };
    }
  }
  const results = Object.fromEntries(tools.map(tool => {
    const { report, evidence } = entry.tools[tool];
    return [tool, { report, evidence, ...(screenError ?? toolResult(root, entry.tools[tool])) }];
  }));
  return {
    attempt: manifest.attempt, versions: toolVersions(manifest), results,
    complete: Object.values(results).every(result => !result.incomplete),
  };
}

// download-artifact 只在「符合 pattern 的 artifact 有兩份以上」時才各給一個子目錄；只有一份符合時
// 它把內容平放在 path 底下。偏偏「只有一個平台交出東西」正是這個閘門最該答對的情況——
// CI 實跑過一次：Windows 的產物下載成功，平放之後沒有目錄對得上名字，八列全變成「沒量到」、
// 而且不算輸入錯誤，Windows 真的量到的東西就這樣被藏在「缺測」後面。兩種擺法都要認得。
function artifactCandidates(root) {
  const found = [];
  if (evidenceFile(root, 'manifest.json')) found.push({ directory: root, isDirectory: true });
  const entries = readdirSync(root, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    // 平台名不寫死在這裡：照宣告的清單篩，manifest 自己再比對一次。
    // 寫死的話，schema 加一個平台而這裡漏改，那個平台的產物會被默默跳過
    const name = /^xaml-audit-([a-z0-9]+)-([1-9][0-9]*)$/.exec(entry.name);
    if (name) {
      found.push({
        directory: join(root, entry.name), isDirectory: entry.isDirectory(),
        platform: name[1], attempt: Number(name[2]),
      });
    }
  }
  return found;
}

function loadBatches(root, expected) {
  const platforms = new Set(expected.combinations.map(entry => entry.combination.platform));
  const keys = new Set(expected.combinations.map(entry => combinationKey(entry.combination)));
  const batches = new Map();
  const errors = [];
  for (const candidate of artifactCandidates(root)) {
    if (candidate.platform !== undefined && !platforms.has(candidate.platform)) continue;
    let platform = candidate.platform;
    let attempt = candidate.attempt;
    try {
      assertInput(candidate.isDirectory, 'artifact directory');
      const directory = realpathSync(candidate.directory);
      const file = evidenceFile(directory, 'manifest.json');
      assertInput(file, 'manifest');
      const manifest = readJson(file, 'manifest');
      // 平放的那一份沒有名字可以對，身分只能由 manifest 自己說；對 runId、appCommit、
      // 格式版本與工具指紋的核對照舊，少掉的只有「名字跟 manifest 講的一樣」這一道
      if (platform === undefined) {
        checkDefinition('platform', manifest?.platform, 'manifest.platform');
        platform = manifest.platform;
        attempt = manifest.attempt;
        if (!platforms.has(platform)) continue;
      }
      validateManifest(manifest, platform, attempt);
      for (const combination of manifest.combinations) {
        const key = combinationKey(combination.combination);
        if (!keys.has(key)) continue;
        if (!batches.has(key)) batches.set(key, []);
        batches.get(key).push(readBatch(directory, combination, manifest));
      }
    } catch (error) {
      // Validation errors name fields. Filesystem errors can include untrusted paths.
      const where = platform === undefined ? 'artifact' : `${platform} attempt ${attempt}`;
      errors.push({ platform, attempt, message: `${where}: ${error.code ? 'artifact' : error.message}` });
    }
  }
  return { batches, errors };
}

function aggregate(expected, { batches, errors }) {
  const rows = [];
  const issues = new Set();
  const versions = new Set();
  const selected = new Map();
  for (const entry of expected.combinations) {
    const candidates = batches.get(combinationKey(entry.combination)) ?? [];
    candidates.sort((left, right) => right.attempt - left.attempt);
    const batch = candidates.find(candidate => candidate.complete) ?? candidates[0];
    selected.set(combinationKey(entry.combination), batch);
    if (batch) versions.add(batch.versions);
    for (const tool of tools) {
      const result = batch?.results[tool] ?? { status: status.missing, reason: 'no result' };
      const optional = entry.tools[tool] === 'optional' && result.status === status.missing && !result.incomplete;
      for (const finding of result.findings ?? []) issues.add(JSON.stringify([tool, finding]));
      const { incomplete, ...details } = result;
      rows.push({
        combination: entry.combination, tool, attempt: batch?.attempt ?? null,
        ...details, status: optional ? status.optional : result.status,
      });
    }
  }
  // 連 manifest 都讀不出來的那一份沒有平台可以歸，一律照實說——不然畫面上只剩「缺測」，不說為什麼
  const messages = errors.filter(error => error.platform === undefined
    || expected.combinations.some(({ combination }) => {
      if (combination.platform !== error.platform) return false;
      const batch = selected.get(combinationKey(combination));
      return !batch?.complete || batch.attempt <= error.attempt;
    })).map(error => error.message);
  if (versions.size > 1) messages.push('tool versions or dirty states differ across selected batches');
  const totals = {
    issues: issues.size,
    missing: rows.filter(row => row.status === status.missing).length,
    inputErrors: messages.length + rows.filter(row => row.status === status.error).length,
  };
  return { scope: expected.scope, screenFormatVersion, ...totals, errors: messages, rows };
}

function markdown(summary) {
  const { scope, issues, missing, inputErrors, errors, rows } = summary;
  return [
    `## XAML audit matrix · ${scope}`, '',
    `Issues: **${issues}** · Missing measurements: **${missing}** · Input errors: **${inputErrors}**`, '',
    ...errors.map(error => `- ${error}`), '',
    '| Platform | Language | Theme | Size | Scenario | State | Scale | Translation | Tool | Attempt | Result |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(({ combination, tool, attempt, status, reason }) => {
      const { platform, language, theme, size, scenario, controlState, scale, translationMode } = combination;
      return `| ${platform} | ${language} | ${theme} | ${size.width}×${size.height} | ${scenario} | ${controlState} | ${scale} | ${translationMode} | ${tool} | ${attempt ?? '—'} | ${status}${reason ? ` (${reason})` : ''} |`;
    }), '',
  ].join('\n');
}

try {
  const [command, ...args] = process.argv.slice(2);
  assertInput(args.every(arg => !/[\r\n]/.test(arg)), 'arguments');
  checkDefinition('runId', process.env.GITHUB_RUN_ID);
  checkDefinition('commit', process.env.AUDIT_APP_COMMIT, 'appCommit');
  if (command === 'manifest' && args.length === 3) {
    const [platform, path, directory] = args;
    checkDefinition('platform', platform);
    const manifest = {
      ...readJson(path, 'platform results'), platform, screenFormatVersion,
      runId: process.env.GITHUB_RUN_ID, attempt: Number(process.env.GITHUB_RUN_ATTEMPT),
      appCommit: process.env.AUDIT_APP_COMMIT,
    };
    validateManifest(manifest, platform, Number(process.env.GITHUB_RUN_ATTEMPT));
    writeFileSync(join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  } else if (command === 'aggregate' && args.length === 3) {
    const [path, root, output] = args;
    const expected = readExpected(path);
    const summary = aggregate(expected, loadBatches(root, expected));
    mkdirSync(output, { recursive: true });
    writeFileSync(join(output, 'matrix.json'), JSON.stringify(summary, null, 2) + '\n');
    const report = markdown(summary);
    writeFileSync(join(output, 'matrix.md'), report);
    console.log(report);
    process.exitCode = summary.inputErrors ? 2 : Number(summary.issues > 0 || summary.missing > 0);
  } else {
    throw new Error('arguments');
  }
} catch (error) {
  console.error(`Input error: ${error.code ? 'file or directory' : error.message}`);
  process.exitCode = 2;
}
