import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measuredText, readScreen, tools } from '../scripts/screen.mjs';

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

function artifact(directory, platform, { attempt = 1, themes = ['light'], issue, missing, skipped, version, corrupt, operation } = {}) {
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
  function check(name, combinations, options, verify, optional) {
    const folder = join(root, name);
    const artifacts = join(folder, 'artifacts');
    const plan = join(folder, 'expected.json');
    const output = join(folder, 'out');
    mkdirSync(artifacts, { recursive: true });
    expected(plan, name, combinations, optional);
    for (const { platform, ...params } of options) {
      // flat：download-artifact 只有一份符合 pattern 時的擺法，內容直接落在根目錄
      artifact(params.flat ? artifacts : join(artifacts, `xaml-audit-${platform}-${params.attempt ?? 1}`), platform, params);
    }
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

  const expectations = JSON.parse(readFileSync(new URL('expectations.json', samples), 'utf8'));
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
}
