import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const screenSchema = JSON.parse(readFileSync(new URL('../schemas/screen.schema.json', import.meta.url), 'utf8'));
export const tools = Object.keys(screenSchema.properties.fingerprint.properties.tools.properties);

export function readJson(path, field) {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)));
  } catch {
    throw new Error(field);
  }
}

export function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Implements the JSON Schema keywords used by this repository's schemas.
//
// ⚠ schema is a parameter so that scenario.schema.json reuses this one interpreter.
// A second copy would drift, and the half that drifted would go on reporting 「valid」.
// ⚠ Keywords NOT implemented here are silently skipped, additionalProperties and
// patternProperties among them: writing one into a schema does not fail, it just does
// nothing. Adding one to a schema means adding it to all five validators (this one and
// the four hand-written C# copies) in the same change.
export function matchesIn(schema, rule, value) {
  const matches = (rule, value) => matchesIn(schema, rule, value);
  if (rule === false) return false;
  if (rule.$ref && !matches(schema.$defs[rule.$ref.split('/').at(-1)], value)) return false;
  if (Object.hasOwn(rule, 'const') && value !== rule.const) return false;
  if (rule.enum && !rule.enum.includes(value)) return false;
  if (rule.oneOf && rule.oneOf.filter(variant => matches(variant, value)).length !== 1) return false;
  if (rule.required && (!isObject(value) || !rule.required.every(key => Object.hasOwn(value, key)))) return false;
  if (rule.properties && (!isObject(value) || !Object.entries(rule.properties).every(([key, property]) =>
        !Object.hasOwn(value, key) || matches(property, value[key])))) return false;
  if (rule.anyOf && !rule.anyOf.some(variant => matches(variant, value))) return false;
  switch (rule.type) {
    case 'array':
      return Array.isArray(value) && value.length >= (rule.minItems ?? 0)
        && value.every(item => matches(rule.items, item));
    case 'string':
      return typeof value === 'string' && value.length >= (rule.minLength ?? 0)
        && (!rule.pattern || new RegExp(rule.pattern).test(value));
    case 'integer':
    case 'number':
      return Number.isFinite(value) && (rule.type !== 'integer' || Number.isInteger(value))
        && value >= (rule.minimum ?? -Infinity) && value > (rule.exclusiveMinimum ?? -Infinity)
        && value <= (rule.maximum ?? Infinity);
    case 'boolean':
      return typeof value === 'boolean';
    // ⚠ 這一格曾經漏掉（落到 default 的 true）：`{"type":"object"}` 收下 []、5、true、null，
    // 而四份 C# 副本都有這一格 —— 同一份綱要在這支跟那四支是兩種意思。
    case 'object':
      return isObject(value);
    default:
      return true;
  }
}

function matches(rule, value) {
  return matchesIn(screenSchema, rule, value);
}

export function assertInput(condition, field) {
  if (!condition) throw new Error(field);
}

export function checkDefinition(name, value, field = name) {
  assertInput(matches(screenSchema.$defs[name], value), field);
}

export function checkUnique(values, field) {
  assertInput(new Set(values).size === values.length, field);
}

export function measuredText(measurement) {
  const breaks = { LF: '\n', CRLF: '\r\n', CR: '\r' };
  return measurement.text + (measurement.continuation ?? []).map(line => breaks[line.break] + line.text).join('');
}

function checkOperation({ state, steps, wait }) {
  checkUnique(steps.map(step => step.id), 'operation.steps.id');
  const waitSatisfied = wait => wait.state === 'observed' && wait.satisfied;
  if (state === 'complete') {
    assertInput(steps.length > 0 && waitSatisfied(wait), 'operation.complete');
  }
  for (const step of steps) {
    const dialogAction = step.action === 'open-dialog' || step.action === 'close-dialog';
    if (step.state === 'observed') {
      assertInput(!dialogAction || Object.hasOwn(step, 'dialog'), 'operation.steps.dialog');
      assertInput(step.action === 'navigate' || Object.hasOwn(step, 'target'), 'operation.steps.target');
    }
    const focus = [step.focusBefore, step.focusAfter];
    for (const observation of focus) {
      assertInput(!observation.capture || observation.capture.focusedControl === observation.focusedControl,
        'operation.steps.focus.capture');
    }
    if (state === 'complete') {
      assertInput(step.state === 'observed'
        && focus.every(({ state }) => state === 'observed' || state === 'noFocus')
        && (!step.wait || waitSatisfied(step.wait)), 'operation.complete');
    }
  }
}

export function readScreen(path) {
  const data = readJson(path, 'screen');
  assertInput(isObject(data), 'screen');
  assertInput(data?.screenFormatVersion === screenSchema.properties.screenFormatVersion.const, 'screenFormatVersion');
  for (const [key, rule] of Object.entries(screenSchema.properties)) {
    assertInput(Object.hasOwn(data, key) ? matches(rule, data[key]) : !screenSchema.required.includes(key), key);
  }
  if (data.operation) checkOperation(data.operation);
  checkUnique(data.fingerprint.inputs.map(input => input.path), 'fingerprint.inputs.path');
  checkUnique(data.controls.map(control => control.id), 'controls.id');
  for (const { text } of data.controls) {
    if (!text) continue;
    const original = measuredText(text);
    let end = 0;
    for (const run of text.resolvedFontRuns) {
      end += run.utf16Length;
      assertInput(!/[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(original.slice(Math.max(0, end - 1), end + 1)),
        'controls.text.resolvedFontRuns');
    }
    assertInput(end === original.length, 'controls.text.resolvedFontRuns');
  }
  return data;
}

export function combinationKey(combination) {
  const { platform, language, theme, size, scenario, controlState, scale, translationMode } = combination;
  return JSON.stringify([platform, language, theme, size.width, size.height, scenario, controlState, scale, translationMode]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assertInput(process.argv.length === 3 && !/[\r\n]/.test(process.argv[2]), 'screen');
    readScreen(process.argv[2]);
    console.log('Screen data valid');
  } catch (error) {
    console.error(`Input error: ${error.message}`);
    process.exitCode = 2;
  }
}
