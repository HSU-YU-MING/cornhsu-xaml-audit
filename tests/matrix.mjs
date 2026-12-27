import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measuredText, readScreen, screenSchema, tools } from '../scripts/screen.mjs';
import { readScenario, scenarioSchema } from '../scripts/scenario.mjs';

const matrix = fileURLToPath(new URL('../scripts/matrix.mjs', import.meta.url));
const samples = new URL('../samples/screens/', import.meta.url);
const sample = readScreen(new URL('pass.json', samples));
const appCommit = process.env.AUDIT_APP_COMMIT ?? sample.fingerprint.appCommit;
const runId = process.env.GITHUB_RUN_ID ?? 'fixture-run';
const [command, root, platform] = process.argv.slice(2);

function json(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
}

function run(args, attempt = 1) {
  const result = spawnSync(process.execPath, [matrix, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: String(attempt), AUDIT_APP_COMMIT: appCommit },
  });
  assert.ifError(result.error);
  return result;
}

function combination(platform, theme = 'light') {
  return { ...sample.combination, platform, theme };
}

function expected(path, scope, combinations, optional = []) {
  json(path, {
    scope,
    combinations: combinations.map(combination => ({
      combination, tools: Object.fromEntries(tools.map(tool => [tool, optional.includes(tool) ? 'optional' : 'required'])),
    })),
  });
}

// absent：那一支說「沒量到」，卻宣告了一份實際上不在的證據
function artifact(directory, platform, { attempt = 1, themes = ['light'], issue, missing, skipped, absent, version, corrupt, operation } = {}) {
  mkdirSync(directory, { recursive: true });
  const fingerprints = structuredClone(sample.fingerprint.tools);
  if (version) fingerprints.XamlFit.version = version;
  const combinations = themes.map(theme => {
    const key = combination(platform, theme);
    const screen = `${theme}-screen.json`;
    json(join(directory, screen), {
      ...sample, runId, combination: key, fingerprint: { ...sample.fingerprint, appCommit, tools: fingerprints },
      ...(operation ? { operation } : {}),
    });
    return {
      combination: key, screen,
      tools: Object.fromEntries(tools.map(tool => {
        if (skipped === tool) return [tool, { status: 'missing-measurement', evidence: [] }];
        if (absent === tool) return [tool, { status: 'missing-measurement', evidence: [`${theme}-${tool}-evidence.json`] }];
        const report = `${theme}-${tool}.json`;
        const findings = issue === tool ? ['preferences.save.text-fits'] : [];
        if (missing !== tool) json(join(directory, report), { findings });
        return [tool, { status: findings.length ? 'rule-violation' : 'pass', report, evidence: [] }];
      })),
    };
  });
  const source = join(directory, 'platform-results.json');
  json(source, { combinations, tools: fingerprints });
  const result = run(['manifest', platform, source, directory], attempt);
  assert.equal(result.status, 0, result.stderr);
  unlinkSync(source);
  if (corrupt) writeFileSync(join(directory, 'manifest.json'), '{');
}

if (command === 'artifact') {
  artifact(root, platform, { attempt: Number(process.env.GITHUB_RUN_ATTEMPT ?? 1) });
} else if (command === 'expected') {
  expected(root, 'fixture-dual-platform', [combination('windows'), combination('macos')]);
} else {
  assert.equal(command, 'test');
  // prepare(artifacts)：產物寫好之後、彙整之前再動手腳（弄壞一份報告、換掉一個檔）
  // as：artifact 目錄的名字不照 platform 取（名字跟 manifest 講的不一樣）
  function check(name, combinations, options, verify, optional, prepare) {
    const folder = join(root, name);
    const artifacts = join(folder, 'artifacts');
    const plan = join(folder, 'expected.json');
    const output = join(folder, 'out');
    mkdirSync(artifacts, { recursive: true });
    expected(plan, name, combinations, optional);
    for (const { platform, ...params } of options) {
      // flat：download-artifact 只有一份符合 pattern 時的擺法，內容直接落在根目錄
      const directory = params.as ?? `xaml-audit-${platform}-${params.attempt ?? 1}`;
      artifact(params.flat ? artifacts : join(artifacts, directory), platform, params);
    }
    prepare?.(artifacts);
    const result = run(['aggregate', plan, artifacts, output]);
    const summary = JSON.parse(readFileSync(join(output, 'matrix.json'), 'utf8'));
    verify(result, summary);
    console.log(`ok ${name}`);
  }

  const windows = combination('windows');
  const mac = combination('macos');
  const both = [{ platform: 'windows' }, { platform: 'macos' }];
  check('dual-platform-missing-mac', [windows, mac], both.slice(0, 1), (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.missing, 4);
    assert.match(result.stdout, /\| macos .*missing-measurement/);
  });
  check('windows-quick-check', [windows], both.slice(0, 1), (result, summary) => {
    assert.equal(result.status, 0);
    assert.equal(summary.missing, 0);
    assert.match(result.stdout, /windows-quick-check/);
  });
  check('successful-tool-without-report', [windows], [{ platform: 'windows', missing: 'XamlA11y' }], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.missing, 1);
    assert.equal(summary.rows.find(row => row.tool === 'XamlA11y').status, 'missing-measurement');
  });
  check('inconsistent-tool-versions', [windows, mac], [both[0], { platform: 'macos', version: 'fixture.2' }], (result, summary) => {
    assert.equal(result.status, 2);
    assert.equal(summary.inputErrors, 1);
    assert.match(result.stdout, /tool versions or dirty states differ/);
  });
  check('same-finding-in-two-themes-and-mac-missing', [windows, combination('windows', 'dark'), mac], [
    { platform: 'windows', themes: ['light', 'dark'], issue: 'XamlFit' },
  ], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.issues, 1);
    assert.equal(summary.missing, 4);
    assert.equal(summary.rows.filter(row => row.status === 'rule-violation').length, 2);
  });
  check('all-required-pass', [windows, mac], both, (result, summary) => {
    assert.equal(result.status, 0);
    assert.equal(summary.rows.length, 8);
    assert(summary.rows.every(row => row.status === 'pass'));
  });
  check('explicitly-optional', [windows], [{ platform: 'windows', skipped: 'XamlFit' }], (result, summary) => {
    assert.equal(result.status, 0);
    assert.equal(summary.rows.find(row => row.tool === 'XamlFit').status, 'optional');
  }, ['XamlFit']);
  // 只有一個平台交出東西時，download-artifact 把那一份平放在根目錄。
  // 認不得的話，那個平台真的量到的結果會被藏在「缺測」後面（CI 實跑過一次）
  check('one-artifact-lands-flat', [windows, mac], [{ platform: 'windows', flat: true }], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.missing, 4);
    assert.equal(summary.inputErrors, 0);
    assert(summary.rows.filter(row => row.combination.platform === 'windows').every(row => row.status === 'pass'));
  });
  // 名字會當成 scope，照 runId 的規則：只能是英數與 . _ -
  check('flat-artifact-cannot-be-read', [windows], [{ platform: 'windows', flat: true, corrupt: true }],
    (result, summary) => {
      assert.equal(result.status, 2);
      assert.equal(summary.inputErrors, 1);
      assert.match(result.stdout, /- artifact: manifest/);
    });
  check('rerun-uses-one-complete-batch', [windows], [both[0],
    { platform: 'windows', attempt: 2, issue: 'XamlFit' },
    { platform: 'windows', attempt: 3, missing: 'XamlFit' },
  ], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.issues, 1);
    assert(summary.rows.every(row => row.attempt === 2));
  });

  const expectations = readScenario(new URL('expectations.json', samples));
  // 情境名稱在兩份綱要裡必須是同一個 pattern：清單收、畫面資料不收的名字，底下每一份錄製都是輸入錯誤
  assert.equal(scenarioSchema.properties.scenario.pattern, screenSchema.$defs.combination.properties.scenario.pattern,
    'scenario.schema.json 的 scenario 要跟 screen.schema.json 的 combination.scenario 同一個 pattern');
  // 表裡每一份樣本都要在，而且資料夾裡每一份樣本都要在表裡：少一份的話，下面那個迴圈就靜靜地少對一份，
  // 四支消費端的漂移把關也從這張表的鍵決定要抄哪幾份 —— 不在表裡的樣本哪一支都沒考過。
  assert.deepEqual(Object.keys(expectations.samples).sort(),
    readdirSync(samples).filter(name => name.endsWith('.json') && name !== 'expectations.json').sort(),
    'expectations.json 的 samples 要剛好列出 samples/screens 的每一份樣本');
  const rules = Object.values(expectations.requiredRules).flat().sort();
  // 每條規則讀畫面資料的哪一段。這張表只用來擋一個方向的錯：**那一段整個不在**的時候，
  // 預期不可能是 pass 或 rule-violation —— 工具沒有任何東西可以判。
  // ⚠ 反過來不擋（有那一段卻預期 missing-measurement）：那是對的，而且常見 ——
  // missing.json 的 accessibility 是 readFailed、operation-interrupted.json 的操作是
  // incomplete，兩者都有那一段而誰都判不了。
  const readsSection = {
    'text-contrast': 'colourMeasurement',
    'resource-key-resolves': 'resourceLookups',
    'text-fits': 'text',
    'recorded-missing-name': 'accessibility',
    'task-node-unreachable': 'operation',
    'dialog-focus-not-restored': 'operation',
  };
  assert.deepEqual(Object.keys(readsSection).sort(), rules, '新規則要說它讀哪一段');
  for (const [name, outcomes] of Object.entries(expectations.samples)) {
    const screen = readScreen(new URL(name, samples));
    assert.deepEqual(Object.keys(outcomes).sort(), rules);
    for (const [rule, verdict] of Object.entries(outcomes)) {
      const section = readsSection[rule];
      const present = section === 'operation'
        ? screen.operation !== undefined
        : screen.controls.some(control => control[section] !== undefined);
      if (!present) {
        assert.equal(verdict, 'missing-measurement',
          `${name} 沒有 ${section}，${rule} 的預期只能是 missing-measurement（現在是 ${verdict}）`);
      }
    }
  }
  // ⚠ control.foreground／background 那一對**不算** text-contrast 量到了（第 1.4 條）：
  // 它接受帶 alpha 的八位寫法，收到的人沒辦法知道合成過了沒有，而合成兩次跟不合成都會算出
  // 一個看起來正常、實際是錯的對比值。所以上面那一格問的是 colourMeasurement，不是「有沒有顏色值」。
  // 這條檢查是補回來的：那張表是第 1.10 條之前寫的，五個只帶舊欄位的樣本一路寫著 pass／
  // rule-violation，直到 XamlContrast 真的寫了消費端才對出來。
  const path = join(root, 'screen.json');
  json(path, { ...sample, newOptionalField: 'added by a newer producer' });
  assert.equal(readScreen(path).runId, sample.runId);
  const multiline = structuredClone(sample);
  Object.assign(multiline.controls[0].text, {
    text: 'A', continuation: [{ break: 'CRLF', text: '日' }],
    resolvedFontRuns: [{ family: 'Segoe UI', utf16Length: 3 }, { family: 'Yu Gothic UI', utf16Length: 1 }],
  });
  json(path, multiline);
  assert.equal(measuredText(readScreen(path).controls[0].text), 'A\r\n日');
  multiline.controls[0].text.resolvedFontRuns.pop();
  json(path, multiline);
  assert.throws(() => readScreen(path), /^Error: controls.text.resolvedFontRuns$/);
  json(path, { ...sample, screenFormatVersion: 2 });
  assert.throws(() => readScreen(path), /^Error: screenFormatVersion$/);
  json(path, { ...sample, controls: [{ ...sample.controls[0], ellipsisAllowed: true }] });
  assert.throws(() => readScreen(path), /^Error: controls$/);
  // 產出端只量得到一部分是常態：顏色匯得出來，文字量測與無障礙還沒有人做。那份資料
  // 照樣要讀得進來，缺的那幾段由各自的工具回「沒量到」—— 要求四段都在，等於逼第一個
  // 產出端一次做完四件事，做不到就一個字都交不出來。
  for (const section of ["text", "accessibility", "resourceLookups", "focus", "foreground", "background"]) {
    json(path, { ...sample, controls: [{ id: "save", [section]: sample.controls[0][section] }] });
    assert.equal(readScreen(path).controls[0].id, "save", section);
  }
  // 反過來，一段量測都沒有的控制項不能進來：它會讓彙整看起來有資料，實際上誰都判不了。
  json(path, { ...sample, controls: [{ id: "save" }] });
  assert.throws(() => readScreen(path), /^Error: controls$/, "只有 id");
  const unreliable = structuredClone(sample);
  unreliable.controls[0].focus.positiveControl.capture.indicatorVisible = false;
  json(path, unreliable);
  assert.throws(() => readScreen(path), /^Error: controls$/);
  writeFileSync(path, '{');
  assert.throws(() => readScreen(path), /^Error: screen$/);
  const complete = readScreen(new URL('operation-complete.json', samples));
  const interrupted = readScreen(new URL('operation-interrupted.json', samples));
  for (const screen of [complete, interrupted]) {
    assert.equal(screen.combination.scenario, expectations.scenario);
    for (const id of expectations.requiredControls) {
      assert(screen.controls.some(control => control.id === id));
    }
  }
  assert.equal(complete.operation.state, 'complete');
  assert.deepEqual(complete.operation.steps.map(step => step.key), ['Enter', 'Tab', 'Escape']);
  assert.deepEqual(complete.operation.steps.map(step => step.action), ['open-dialog', 'navigate', 'close-dialog']);
  assert.equal(complete.operation.steps[0].dialog, complete.operation.steps[2].dialog);
  assert.equal(complete.operation.steps[0].focusBefore.focusedControl,
    complete.operation.steps[2].focusAfter.focusedControl);
  for (const id of expectations.requiredControls) {
    assert(complete.operation.steps.some(step => step.focusAfter.focusedControl === id));
  }
  const [open, failed] = interrupted.operation.steps;
  assert.equal(interrupted.operation.state, 'incomplete');
  assert.equal(open.state, 'observed');
  assert.equal(failed.focusBefore.focusedControl, 'cancel');
  assert.deepEqual(failed.focusAfter, { state: 'readFailed' });
  assert(!Object.hasOwn(failed, 'succeeded'));
  assert.equal(interrupted.operation.wait.elapsedMs, 250);

  check('keyboard-operation-complete', [windows], [{ platform: 'windows', operation: complete.operation }],
    (result, summary) => {
      assert.equal(result.status, 0);
      assert.equal(summary.rows.find(row => row.tool === 'XamlA11y').status, 'pass');
    });
  check('keyboard-operation-interrupted', [windows], [
    { platform: 'windows', operation: interrupted.operation, skipped: 'XamlA11y' },
  ], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.inputErrors, 0);
    assert.equal(summary.rows.find(row => row.tool === 'XamlA11y').status, 'missing-measurement');
  });
  check('keyboard-operation-invalid', [windows], [
    { platform: 'windows', operation: { ...interrupted.operation, state: 'complete' } },
  ], (result, summary) => {
    assert.equal(result.status, 2);
    assert(summary.rows.every(row => row.status === 'input-error'));
    assert.match(result.stdout, /invalid screen data/);
  });

  function invalidOperation(screen, change, field = 'operation') {
    const invalid = structuredClone(screen);
    change(invalid.operation);
    json(path, invalid);
    assert.throws(() => readScreen(path), { message: field });
  }

  invalidOperation(interrupted, op => { op.steps[1].succeeded = false; });
  invalidOperation(interrupted, op => { op.steps[1].focusAfter.focusedControl = 'save'; });
  invalidOperation(interrupted, op => { op.steps[1].focusAfter = null; });
  invalidOperation(interrupted, op => { op.wait.satisfied = false; });
  invalidOperation(interrupted, op => { op.policy = false; });
  // 政策欄位要照名字擋掉，不能只是「沒定義」：未知欄位是刻意放過的（同版本可以加選填欄位），
  // 所以必要節點清單只要沒被點名禁止，匯出端照樣塞得進來、哪天就有人去讀它。
  invalidOperation(interrupted, op => { op.requiredNodes = ["save"]; });
  invalidOperation(interrupted, op => { op.requiredControls = ["save"]; });
  invalidOperation(interrupted, op => { op.requiredRules = { XamlA11y: [] }; });
  for (const field of ["policy", "requiredNodes", "requiredControls", "requiredRules"]) {
    const smuggled = structuredClone(interrupted);
    smuggled[field] = ["save"];
    json(path, smuggled);
    assert.throws(() => readScreen(path), { message: field }, field);
  }
  invalidOperation(complete, op => { delete op.wait.condition; });
  invalidOperation(complete, op => { op.wait.elapsedMs = -1; });
  invalidOperation(complete, op => { op.wait.satisfied = false; }, 'operation.complete');
  invalidOperation(complete, op => { op.steps[1].wait.satisfied = false; }, 'operation.complete');
  invalidOperation(complete, op => { op.steps[1].focusAfter.state = 'notObserved'; });
  invalidOperation(complete, op => { op.steps[1].focusAfter = { state: 'notObserved' }; }, 'operation.complete');
  invalidOperation(complete, op => { op.steps[1].focusAfter.capture.screenshot = '../capture.png'; });
  invalidOperation(complete, op => { op.steps[1].focusAfter.capture.focusedControl = 'cancel'; }, 'operation.steps.focus.capture');
  invalidOperation(complete, op => { op.steps[0].id = op.steps[1].id; }, 'operation.steps.id');
  invalidOperation(complete, op => { delete op.steps[0].dialog; }, 'operation.steps.dialog');
  invalidOperation(complete, op => { delete op.steps[2].target; }, 'operation.steps.target');
  invalidOperation(complete, op => { op.steps = []; }, 'operation.complete');

  const observedFailure = structuredClone(complete);
  observedFailure.operation.steps[1].succeeded = false;
  observedFailure.operation.steps[1].focusAfter = { state: 'noFocus' };
  json(path, observedFailure);
  assert.equal(readScreen(path).operation.steps[1].succeeded, false);
  const timeout = structuredClone(complete);
  timeout.operation.state = 'incomplete';
  timeout.operation.wait.satisfied = false;
  json(path, timeout);
  assert.equal(readScreen(path).operation.wait.satisfied, false);
  console.log('ok keyboard operation evidence and input errors');
  console.log('ok shared screen samples and input errors');

  // 字型分段不可以切在代理對中間：😀 是兩個 UTF-16 單位，切在中間的話兩段各拿到半個字
  const emoji = structuredClone(sample);
  delete emoji.controls[0].text.continuation;
  Object.assign(emoji.controls[0].text, {
    text: '😀儲存',
    resolvedFontRuns: [{ family: 'Segoe UI Emoji', utf16Length: 2 }, { family: 'Microsoft JhengHei UI', utf16Length: 2 }],
  });
  json(path, emoji);
  assert.equal(measuredText(readScreen(path).controls[0].text), '😀儲存');
  emoji.controls[0].text.resolvedFontRuns[0].utf16Length = 1;
  emoji.controls[0].text.resolvedFontRuns[1].utf16Length = 3;
  json(path, emoji);
  assert.throws(() => readScreen(path), { message: 'controls.text.resolvedFontRuns' }, 'a run boundary inside 😀');
  // 分段加起來要剛好是文字的長度：多一格也是輸入錯誤
  emoji.controls[0].text.resolvedFontRuns[0].utf16Length = 2;
  json(path, emoji);
  assert.throws(() => readScreen(path), { message: 'controls.text.resolvedFontRuns' }, 'runs longer than the text');
  // 同一個控制項交兩次、同一個輸入檔記兩次：彙整會把它算兩次
  json(path, { ...sample, controls: [sample.controls[0], sample.controls[0]] });
  assert.throws(() => readScreen(path), { message: 'controls.id' });
  const [input] = sample.fingerprint.inputs;
  json(path, { ...sample, fingerprint: { ...sample.fingerprint, inputs: [input, { ...input }] } });
  assert.throws(() => readScreen(path), { message: 'fingerprint.inputs.path' });
  console.log('ok emoji, duplicate controls and duplicate inputs in screen data');

  // ---- 宣告的組合清單（expected）讀不懂就是輸入錯誤，而且不留下一份 matrix.md 讓 CI 貼出去 ----
  const everyTool = value => Object.fromEntries(tools.map(tool => [tool, value]));
  function refused(name, plan, field) {
    const folder = join(root, name);
    const artifacts = join(folder, 'artifacts');
    const output = join(folder, 'out');
    mkdirSync(artifacts, { recursive: true });
    const file = join(folder, 'expected.json');
    if (typeof plan === 'string') writeFileSync(file, plan); else json(file, plan);
    const result = run(['aggregate', file, artifacts, output]);
    assert.equal(result.status, 2, name);
    assert.equal(result.stderr.trim(), `Input error: ${field}`, name);
    assert(!existsSync(join(output, 'matrix.md')), `${name}: no matrix.md`);
    console.log(`ok ${name}`);
  }
  const entry = (combination, value = 'required') => ({ combination, tools: everyTool(value) });
  refused('expected-not-json', '{', 'expected');
  refused('expected-no-combinations', { scope: 'x', combinations: [] }, 'expected.combinations');
  refused('expected-combinations-not-a-list', { scope: 'x', combinations: {} }, 'expected.combinations');
  refused('expected-nothing-required', { scope: 'x', combinations: [entry(windows, 'optional')] }, 'expected.tools');
  refused('expected-same-combination-twice', { scope: 'x', combinations: [entry(windows), entry(windows)] },
    'expected.combination');
  refused('expected-a-tool-left-out', {
    scope: 'x', combinations: [{ combination: windows, tools: { ...everyTool('required'), XamlFit: undefined } }],
  }, 'expected.tools');
  refused('expected-an-unknown-tool', {
    scope: 'x', combinations: [{ combination: windows, tools: { ...everyTool('required'), XamlLint: 'required' } }],
  }, 'expected.tools');
  refused('expected-a-value-it-does-not-know', {
    scope: 'x', combinations: [{ combination: windows, tools: { ...everyTool('required'), XamlFit: 'maybe' } }],
  }, 'expected.tools');
  refused('expected-a-scope-in-chinese', { scope: '偏好設定', combinations: [entry(windows)] }, 'expected.scope');
  refused('expected-no-scope', { combinations: [entry(windows)] }, 'expected.scope');
  refused('expected-a-platform-it-does-not-know', { scope: 'x', combinations: [entry({ ...windows, platform: 'android' })] },
    'combination');

  // ---- manifest：產出端寫壞了，manifest 就不寫出來 ----
  function manifestRefused(name, change, field, attempt = 1) {
    const directory = join(root, name);
    mkdirSync(directory, { recursive: true });
    const results = {
      combinations: [{
        combination: combination('windows'),
        tools: everyTool(undefined),
      }],
      tools: structuredClone(sample.fingerprint.tools),
    };
    for (const tool of tools) results.combinations[0].tools[tool] = { status: 'pass', report: `${tool}.json`, evidence: [] };
    change(results);
    const source = join(directory, 'platform-results.json');
    json(source, results);
    const result = run(['manifest', 'windows', source, directory], attempt);
    assert.equal(result.status, 2, name);
    assert.equal(result.stderr.trim(), `Input error: ${field}`, name);
    assert(!existsSync(join(directory, 'manifest.json')), `${name}: no manifest`);
    console.log(`ok ${name}`);
  }
  // 「明訂選跑」只能來自版控裡的清單，產出端不可以自己說
  manifestRefused('manifest-a-producer-cannot-say-optional',
    r => { r.combinations[0].tools.XamlFit.status = 'optional'; }, 'result.status');
  manifestRefused('manifest-evidence-outside-the-artifact',
    r => { r.combinations[0].tools.XamlFit.evidence = ['../x.json']; }, 'result.evidence');
  manifestRefused('manifest-absolute-evidence', r => { r.combinations[0].tools.XamlFit.evidence = ['/x.json']; }, 'result.evidence');
  manifestRefused('manifest-report-with-a-backslash',
    r => { r.combinations[0].tools.XamlKeys.report = 'a\\..\\..\\x.json'; }, 'result.report');
  manifestRefused('manifest-a-combination-of-another-platform',
    r => { r.combinations[0].combination.platform = 'macos'; }, 'manifest.combination.platform');
  manifestRefused('manifest-the-same-combination-twice',
    r => { r.combinations.push(structuredClone(r.combinations[0])); }, 'manifest.combination');
  manifestRefused('manifest-a-tool-left-out', r => { delete r.combinations[0].tools.XamlA11y; }, 'manifest.combination.tools');
  manifestRefused('manifest-a-tool-fingerprint-without-dirty', r => { delete r.tools.XamlFit.dirty; }, 'manifest.tools');
  manifestRefused('manifest-attempt-zero', () => {}, 'manifest.attempt', 0);
  for (const [name, args, field] of [
    ['cli-unknown-command', ['merge'], 'arguments'],
    ['cli-too-few-arguments', ['aggregate', 'a'], 'arguments'],
    ['cli-a-line-break-in-an-argument', ['aggregate', 'a\nb', 'c', 'd'], 'arguments'],
    ['cli-a-platform-it-does-not-know', ['manifest', 'android', 'a', 'b'], 'platform'],
  ]) {
    const result = run(args);
    assert.equal(result.status, 2, name);
    assert.equal(result.stderr.trim(), `Input error: ${field}`, name);
    console.log(`ok ${name}`);
  }
  // 沒有 GITHUB_RUN_ID 就分不出這一次與上一次的產物
  const withoutRunId = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'GITHUB_RUN_ID'));
  const noRun = spawnSync(process.execPath, [matrix, 'aggregate', 'a', 'b', 'c'], {
    encoding: 'utf8', env: { ...withoutRunId, AUDIT_APP_COMMIT: appCommit },
  });
  assert.equal(noRun.status, 2);
  assert.equal(noRun.stderr.trim(), 'Input error: runId');
  console.log('ok cli-without-a-run-id');

  // ---- 彙整：工具說的與報告寫的對不上、證據不完整 ----
  const windowsBatch = 'xaml-audit-windows-1';
  const reportOf = (artifacts, tool) => join(artifacts, windowsBatch, `light-${tool}.json`);
  const rowOf = (summary, tool) => summary.rows.find(row => row.tool === tool);
  // 說 pass、報告裡卻有 finding：兩邊講的不一樣，不是 pass 也不是 violation
  check('pass-with-findings-is-an-input-error', [windows], [{ platform: 'windows' }], (result, summary) => {
    assert.equal(result.status, 2);
    assert.equal(rowOf(summary, 'XamlKeys').status, 'input-error');
  }, [], artifacts => json(reportOf(artifacts, 'XamlKeys'), { findings: ['preferences.save.resource-key-resolves'] }));
  check('violation-without-findings-is-an-input-error', [windows], [{ platform: 'windows', issue: 'XamlFit' }],
    (result, summary) => {
      assert.equal(result.status, 2);
      assert.equal(rowOf(summary, 'XamlFit').status, 'input-error');
    }, [], artifacts => json(reportOf(artifacts, 'XamlFit'), { findings: [] }));
  for (const [name, report] of [
    ['report-not-json', '{'], ['report-findings-not-a-list', { findings: {} }], ['report-without-findings', {}],
    ['report-a-finding-with-a-space', { findings: ['a b'] }], ['report-a-finding-in-chinese', { findings: ['儲存.text-fits'] }],
  ]) {
    check(name, [windows], [{ platform: 'windows', issue: 'XamlKeys' }], (result, summary) => {
      assert.equal(result.status, 2);
      assert.equal(rowOf(summary, 'XamlKeys').status, 'input-error');
      assert.equal(rowOf(summary, 'XamlKeys').reason, 'invalid evidence or tool report');
    }, [], artifacts => {
      if (typeof report === 'string') writeFileSync(reportOf(artifacts, 'XamlKeys'), report);
      else json(reportOf(artifacts, 'XamlKeys'), report);
    });
  }
  // 0 位元組的報告等於沒有報告：不可以因為「檔案在」就算看過
  check('empty-report-file-is-missing', [windows], [{ platform: 'windows' }], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(rowOf(summary, 'XamlA11y').status, 'missing-measurement');
    assert.equal(rowOf(summary, 'XamlA11y').reason, 'missing evidence');
  }, [], artifacts => writeFileSync(reportOf(artifacts, 'XamlA11y'), ''));
  // 選跑的那一支宣告了證據、證據卻不在：那是「交了一半」，不是「明訂選跑」
  check('optional-with-its-declared-evidence-gone', [windows], [{ platform: 'windows', absent: 'XamlFit' }],
    (result, summary) => {
      assert.equal(result.status, 1);
      assert.equal(rowOf(summary, 'XamlFit').status, 'missing-measurement');
      assert.equal(rowOf(summary, 'XamlFit').reason, 'missing evidence');
    }, ['XamlFit']);
  // 一份產物都沒有：每一格都是缺測，結束碼 1，不是 0
  check('no-artifacts-at-all', [windows, mac], [], (result, summary) => {
    assert.equal(result.status, 1);
    assert.equal(summary.missing, 8);
    assert.equal(summary.inputErrors, 0);
    assert(summary.rows.every(row => row.status === 'missing-measurement' && row.attempt === null));
  });
  // 畫面資料不見了：四支都是缺測，不能拿著工具報告說 pass
  check('screen-data-gone', [windows], [{ platform: 'windows' }], (result, summary) => {
    assert.equal(result.status, 1);
    assert(summary.rows.every(row => row.status === 'missing-measurement' && row.reason === 'missing screen data'));
  }, [], artifacts => unlinkSync(join(artifacts, windowsBatch, 'light-screen.json')));
  // 畫面資料是別次執行的：身分對不上就是輸入錯誤
  check('screen-data-from-another-run', [windows], [{ platform: 'windows' }], (result, summary) => {
    assert.equal(result.status, 2);
    assert(summary.rows.every(row => row.status === 'input-error' && row.reason === 'invalid screen data'));
  }, [], artifacts => {
    const file = join(artifacts, windowsBatch, 'light-screen.json');
    json(file, { ...JSON.parse(readFileSync(file, 'utf8')), runId: 'another-run' });
  });
  // 目錄名說 windows、manifest 說 macos：名字跟內容不一致，不能把 macos 的結果算成 windows 的
  check('artifact-name-and-manifest-disagree', [windows], [{ platform: 'macos', as: windowsBatch }], (result, summary) => {
    assert.equal(result.status, 2);
    assert.match(result.stdout, /^- windows attempt 1: manifest\.platform$/m);
    assert.equal(summary.missing, 4);
  });
  // 證據經由連結指到產物外面：照讀的話，判定就建立在別人的檔案上
  check('evidence-link-escapes-the-artifact', [windows], [{ platform: 'windows' }], (result, summary) => {
    assert.equal(result.status, 2);
    assert.equal(rowOf(summary, 'XamlKeys').status, 'input-error');
    assert(summary.rows.filter(row => row.tool !== 'XamlKeys').every(row => row.status === 'pass'));
  }, [], artifacts => {
    const outside = resolve(artifacts, '..', 'outside');
    mkdirSync(outside, { recursive: true });
    json(join(outside, 'light-XamlKeys.json'), { findings: [] });
    const directory = join(artifacts, windowsBatch);
    // junction：Windows 上不必系統管理員也建得出來；別的平台忽略這個參數、建一般的符號連結
    symlinkSync(outside, join(directory, 'link'), 'junction');
    const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
    manifest.combinations[0].tools.XamlKeys.report = 'link/light-XamlKeys.json';
    json(join(directory, 'manifest.json'), manifest);
  });
}
