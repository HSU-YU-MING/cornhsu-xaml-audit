import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { assertInput, isObject, readJson, matchesIn } from './screen.mjs';

export const scenarioSchema = JSON.parse(
  readFileSync(new URL('../schemas/scenario.schema.json', import.meta.url), 'utf8'));

/** 一個控制項的政策允許哪些鍵。打錯字要吵，理由見下面 readScenario。 */
const policyKeys = Object.entries(scenarioSchema.$defs.controlPolicy.properties)
  .filter(([, rule]) => rule !== false).map(([key]) => key);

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
    assertInput(Object.hasOwn(data, key) ? matches(rule, data[key]) : !scenarioSchema.required.includes(key), key);
  }
  const ids = new Set(data.requiredControls);
  assertInput(ids.size === data.requiredControls.length, 'requiredControls');
  for (const [id, policy] of Object.entries(data.controls ?? {})) {
    assertInput(matches(scenarioSchema.$defs.controlId, id), 'controls.id');
    assertInput(matches(scenarioSchema.$defs.controlPolicy, policy), `controls.${id}`);
    for (const key of Object.keys(policy)) {
      assertInput(policyKeys.includes(key), `controls.${id}.${key}`);
    }
  }
  return data;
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
