import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestions } from '../src/suggest.js';
import { ALWAYS_WHY, add, autoAdd, blank, check, rejectSuggestion, remove, setRule, setUsual, suggestable } from '../src/store.js';

const DAY = 864e5;
const T = Date.UTC(2026, 0, 1);

function bought(name, days) {
  const s = blank();
  for (const d of days) check(s, add(s, { name }).id, T + d * DAY);
  return s;
}

const suggested = (s, now) => suggestions(suggestable(s), { now, inList: new Set(s.list.map(i => i.key)) }).map(x => x.name);

test('«هیچ‌وقت»: never suggested, even when due', () => {
  const s = bought('شیر', [0, 7, 14]);
  assert.deepEqual(suggested(s, T + 20 * DAY), ['شیر']);
  setRule(s, 'شیر', 'never');
  assert.deepEqual(suggested(s, T + 20 * DAY), []);
  assert.deepEqual(autoAdd(s, T + 20 * DAY), []);
});

test('«همیشه» without a known interval asks «معمولاً هر چند وقت؟» right away', () => {
  const s = bought('شیر', [0]);
  assert.deepEqual(setRule(s, 'شیر', 'always'), { ask: true });
  setUsual(s, 'شیر', 7);
  assert.deepEqual(setRule(s, 'شیر', 'always'), { ask: false });
});

test('«همیشه»: due at 0.8×M it goes straight onto the list with its reason, not as a card', () => {
  const s = bought('شیر', [0, 7, 14]);
  setRule(s, 'شیر', 'always');
  assert.deepEqual(autoAdd(s, T + 19 * DAY), []);
  assert.deepEqual(suggested(s, T + 20 * DAY), []);
  assert.deepEqual(autoAdd(s, T + 20 * DAY), [{ key: 'شیر', name: 'شیر', why: ALWAYS_WHY }]);
  assert.deepEqual(s.list.map(r => r.key), ['شیر']);
  assert.deepEqual(autoAdd(s, T + 21 * DAY), []);
});

test('«همیشه» adds once per cycle: removing it waits for the next purchase', () => {
  const s = bought('شیر', [0, 7, 14]);
  setRule(s, 'شیر', 'always');
  autoAdd(s, T + 20 * DAY);
  remove(s, s.list[0].id, T + 20 * DAY);
  assert.deepEqual(autoAdd(s, T + 22 * DAY), []);
  check(s, add(s, { name: 'شیر' }).id, T + 23 * DAY);
  assert.equal(autoAdd(s, T + 29 * DAY).length, 1);
});

test('«فعلاً نه» does not switch «همیشه» off', () => {
  const s = bought('شیر', [0, 7, 14]);
  setRule(s, 'شیر', 'always');
  for (const d of [15, 16, 17]) rejectSuggestion(s, 'شیر', T + d * DAY);
  assert.equal(s.items['شیر'].rule, 'always');
  assert.equal(autoAdd(s, T + 40 * DAY).length, 1);
});

test('either rule is cancelled from the item row back to normal suggestions', () => {
  const s = bought('شیر', [0, 7, 14]);
  setRule(s, 'شیر', 'never');
  setRule(s, 'شیر', null);
  assert.equal(s.items['شیر'].rule, null);
  assert.deepEqual(suggested(s, T + 20 * DAY), ['شیر']);
});
