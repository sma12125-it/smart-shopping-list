import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestions } from '../src/suggest.js';
import { act, add, blank, check, rejectSuggestion, suggestable } from '../src/store.js';
import { undo } from '../src/rewind.js';

const DAY = 864e5;
const T = Date.UTC(2026, 0, 1);

// Milk every 7 days, last bought on day 14: due from day 19.6.
function milk() {
  const s = blank();
  for (const d of [0, 7, 14]) check(s, add(s, { name: 'شیر' }).id, T + d * DAY);
  return s;
}
const due = (s, day) => suggestions(suggestable(s), { now: T + day * DAY }).map(x => x.name);
const notNow = (s, day) => act(s, 'reject', x => rejectSuggestion(x, 'شیر', T + day * DAY));

test('«الان نه» on a due chip: quiet until 1.5×M, one rejection counted', () => {
  const s = milk();
  assert.deepEqual(due(s, 20), ['شیر']);
  notNow(s, 20);
  assert.equal(s.items['شیر'].rejects, 1);
  assert.equal(s.stats.rejected, 1);
  assert.deepEqual(due(s, 30.4), []);
  assert.deepEqual(due(s, 30.6), ['شیر']);
});

test('three in a row turn the suggestion off; a purchase breaks the streak', () => {
  const s = milk();
  notNow(s, 20);
  notNow(s, 31);
  assert.equal(s.items['شیر'].suggest, true);
  check(s, add(s, { name: 'شیر' }).id, T + 32 * DAY);
  assert.equal(s.items['شیر'].rejects, 0);
  for (const d of [40, 51, 62]) notNow(s, d);
  assert.equal(s.items['شیر'].suggest, false);
  assert.deepEqual(due(s, 200), []);
});

test('undo restores the counter, the postponement and the on/off state', () => {
  const s = milk();
  notNow(s, 20);
  notNow(s, 31);
  const before = structuredClone(s.items['شیر']);
  notNow(s, 42);
  assert.equal(s.items['شیر'].suggest, false);
  assert.deepEqual(undo(s, s.undo.at(-1).id), ['reject']);
  assert.deepEqual(s.items['شیر'], before);
  assert.equal(s.stats.rejected, 2);
  assert.deepEqual(due(s, 42), ['شیر']);
});

test('the rejection is one entry among the last 20 undoable actions', () => {
  const s = milk();
  notNow(s, 20);
  const id = s.undo.at(-1).id;
  for (let i = 0; i < 19; i++) act(s, 'add', x => add(x, { name: `قلم ${i}` }, { now: T + 21 * DAY }));
  assert.ok(s.undo.some(u => u.id === id));
  act(s, 'add', x => add(x, { name: 'آخری' }, { now: T + 21 * DAY }));
  assert.ok(!s.undo.some(u => u.id === id));
});
