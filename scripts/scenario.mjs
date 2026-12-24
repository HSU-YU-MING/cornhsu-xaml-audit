import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { assertInput, isObject, readJson, matchesIn } from './screen.mjs';

export const scenarioSchema = JSON.parse(
  readFileSync(new URL('../schemas/scenario.schema.json', import.meta.url), 'utf8'));

/** 一個物件的綱要允許哪些鍵（寫成 `false` 的是照名字擋掉的，不算）。打錯字要吵，理由見下面 readScenario。 */
const allowedKeys = rule => Object.entries(rule.properties).filter(([, property]) => property !== false).map(([key]) => key);
const topKeys = allowedKeys(scenarioSchema);
const policyKeys = allowedKeys(scenarioSchema.$defs.controlPolicy);
const toolKeys = allowedKeys(scenarioSchema.properties.requiredRules);
/** `samples` 每一格可以寫的預期。跟 matrix.mjs 的狀態同一組，少了 `optional`（那是彙整清單的事，不是樣本的答案）。 */
const sampleStatuses = ['pass', 'rule-violation', 'input-error', 'missing-measurement'];
/** 樣本是跟清單放在一起的檔名，不是路徑。 */
const sampleName = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.json$/;

/**
 * 錯誤訊息裡出現的鍵是被掃的 repo 寫的。JSON 字串的寫法把換行印成 `\n`，所以後面那一段
 * 不會落在行首變成 workflow command（`::error::`）。
 */
const quoted = key => JSON.stringify(key);

/**
 * 只報欄位名會讓人想不通的那幾格。情境名稱：清單自己看起來沒錯，錯在畫面資料放不下它
 * （中文、emoji、空白），而那會讓這份清單底下的每一份錄製都 exit 2。
 */
const why = {
  scenario: `scenario (must match ${scenarioSchema.properties.scenario.pattern}, `
    + 'the same pattern as combination.scenario in the screen data, or no recording can ever match this list)',
};

function matches(rule, value) {
  return matchesIn(scenarioSchema, rule, value);
}

/**
 * 讀一份情境清單。
 *
 * ⚠ 光拿綱要比對是不夠的，而這不是偷懶：四支手寫的驗證器都沒有實作
 * `additionalProperties` 與 `patternProperties`，而 `controls` 與 `samples` 的鍵是
 * 任意的（控制項 id、樣本檔名）。所以那兩段的形狀、以及「不認得的鍵要拒收」這件事
 * 一律寫在程式裡 —— 寫進綱要會被默默略過，變成一條綱要說了、沒人守的規則。
 *
 * ⚠ 政策鍵打錯字一定要是輸入錯誤，不可以當成沒寫。往嚴格那邊錯不是沒事：審查者明明
 * 核准了一個豁免，閘門卻照樣開火，而那是一個關不掉的假警報 —— 閘門會被關掉（憲法第 4 條）。
 */
export function readScenario(path) {
  const data = readJson(path, 'scenario');
  assertInput(isObject(data), 'scenario');
  // ⚠ 這一行是多餘的，而且是變異測出來的（拿掉它 131 條測試一條都不紅）：
  // 下面那個迴圈已經擋得住兩種——沒寫版本被 required 擋、版本不對被 const 擋，
  // 連錯誤欄位名稱都一模一樣。留著是為了跟 readScreen 同一個形狀（四份手寫的
  // C# 副本照這個結構寫）。⚠ 别把它讀成「版本靠這一行守」：拿掉迴圈才是真的破洞。
  assertInput(data?.scenarioFormatVersion === scenarioSchema.properties.scenarioFormatVersion.const,
    'scenarioFormatVersion');
  for (const [key, rule] of Object.entries(scenarioSchema.properties)) {
    assertInput(Object.hasOwn(data, key) ? matches(rule, data[key]) : !scenarioSchema.required.includes(key), why[key] ?? key);
  }
  // 頂層打錯一個鍵（`requiredRule`），審查者要求的那一整段就不見了，而閘門照樣綠。
  for (const key of Object.keys(data)) {
    assertInput(topKeys.includes(key), `unknown key ${quoted(key)} (this version knows ${topKeys.join(', ')})`);
  }
  const ids = new Set(data.requiredControls);
  assertInput(ids.size === data.requiredControls.length, 'requiredControls');
  // ⚠ 工具名是封閉的四個（跟畫面資料的 fingerprint.tools 同一組），規則名才是各支自己的事。
  // 拼錯工具名（`XamlFIt`）的下場：每一支都只讀自己那一格、都讀不到，那一支被要求的規則就消失了。
  for (const tool of Object.keys(data.requiredRules ?? {})) {
    assertInput(toolKeys.includes(tool), `requiredRules: unknown tool ${quoted(tool)} (expected ${toolKeys.join(', ')})`);
  }
  for (const [id, policy] of Object.entries(data.controls ?? {})) {
    assertInput(matches(scenarioSchema.$defs.controlId, id), 'controls.id');
    assertInput(matches(scenarioSchema.$defs.controlPolicy, policy), `controls.${id}`);
    for (const key of Object.keys(policy)) {
      assertInput(policyKeys.includes(key), `controls.${id}: unknown key ${quoted(key)}`);
    }
  }
  if (Object.hasOwn(data, 'samples')) checkSamples(data);
  return data;
}

/**
 * 這個 repo 自己的樣本預期表。⚠ 空表不是「沒有樣本要對」：拿它去對的每一個迴圈都跑零次，
 * 測試照綠（2026-12-24 稽核實測：清空它，整套測試沒有一條紅）。
 */
function checkSamples({ samples, requiredRules }) {
  const rules = [...new Set(Object.values(requiredRules ?? {}).flat())].sort();
  assertInput(Object.keys(samples).length > 0, 'samples (empty: name at least one sample, or leave samples out)');
  for (const [name, outcomes] of Object.entries(samples)) {
    assertInput(sampleName.test(name), 'samples (a key is not a .json file name next to the list)');
    const field = `samples.${name}`;
    assertInput(isObject(outcomes), field);
    // 每一條被要求的規則都要有答案，而且只能是那幾條：少一條沒人對，多一條是打錯字
    assertInput(Object.keys(outcomes).sort().join('\n') === rules.join('\n'),
      `${field} (must give one status for each rule in requiredRules)`);
    for (const status of Object.values(outcomes)) {
      assertInput(sampleStatuses.includes(status), `${field} (a status is not one of ${sampleStatuses.join(', ')})`);
    }
  }
}

/**
 * 一個控制項的對比政策。沒有這份清單、沒有這個控制項、沒有這一格 —— 三種都回
 * `required`，也就是最嚴的那個答案。**漏掉任何一層都不會放鬆閘門**，這是刻意的。
 */
export function textContrastPolicy(scenario, controlId) {
  return scenario?.controls?.[controlId]?.textContrast ?? 'required';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assertInput(process.argv.length === 3 && !/[\r\n]/.test(process.argv[2]), 'scenario');
    readScenario(process.argv[2]);
    console.log('Scenario list valid');
  } catch (error) {
    console.error(`Input error: ${error.message}`);
    process.exitCode = 2;
  }
}
