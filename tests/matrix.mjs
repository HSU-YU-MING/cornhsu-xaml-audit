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

function artifact(directory, platform, { attempt = 1, themes = ['light'], issue, missing, skipped, version, corrupt } = {}) {
  mkdirSync(directory, { recursive: true });
  const fingerprints = structuredClone(sample.fingerprint.tools);
  if (version) fingerprints.XamlFit.version = version;
  const combinations = themes.map(theme => {
    const key = combination(platform, theme);
    const screen = `${theme}-screen.json`;
    json(join(directory, screen), {
      ...sample, runId, combination: key, fingerprint: { ...sample.fingerprint, appCommit, tools: fingerprints },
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
  for (const [name, outcomes] of Object.entries(expectations.samples)) {
    readScreen(new URL(name, samples));
    assert.deepEqual(Object.keys(outcomes).sort(), rules);
  }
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
  const unreliable = structuredClone(sample);
  unreliable.controls[0].focus.positiveControl.capture.indicatorVisible = false;
  json(path, unreliable);
  assert.throws(() => readScreen(path), /^Error: controls$/);
  writeFileSync(path, '{');
  assert.throws(() => readScreen(path), /^Error: screen$/);
  console.log('ok shared screen samples and input errors');
}
