import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, accept, enable, interval, median, purchase, purchases, reject, suggestions } from '../src/suggest.js';

const H = 36e5;
const T0 = Date.UTC(2026, 0, 1);
const at = (...days) => days.map(d => T0 + d * DAY);
const item = (over = {}) => ({ name: 'شیر', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0, ...over });

test('ticks less than 12 hours apart count as one purchase', () => {
  assert.deepEqual(purchases([T0, T0 + 2 * H, T0 + 11.9 * H]), [T0]);
  assert.deepEqual(purchases([T0, T0 + 12 * H]), [T0, T0 + 12 * H]);
});

test('merging is measured from the purchase start, so a tick chain cannot grow forever', () => {
  assert.deepEqual(purchases([T0, T0 + 8 * H, T0 + 16 * H]), [T0, T0 + 16 * H]);
});

test('purchases tolerates unsorted and missing ticks', () => {
  assert.deepEqual(purchases([T0 + DAY, T0]), [T0, T0 + DAY]);
  assert.deepEqual(purchases(), []);
});

test('median handles odd, even and empty inputs', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 10]), 2.5);
  assert.equal(median([]), null);
});

test('no interval and no suggestion before 3 purchases without an answer', () => {
  const i = item({ ticks: at(0, 7) });
  assert.equal(interval(i), null);
  assert.deepEqual(suggestions([i], { now: T0 + 30 * DAY }), []);
});

test('the answer to «معمولاً هر چند وقت؟» sets the initial M', () => {
  const i = item({ ticks: at(0), usualDays: 7 });
  assert.equal(interval(i), 7);
  assert.deepEqual(suggestions([i], { now: T0 + 5.5 * DAY }), []);
  const [s] = suggestions([i], { now: T0 + 5.6 * DAY });
  assert.equal(s.M, 7);
  assert.ok(Math.abs(s.days - 5.6) < 1e-9);
});

test('the initial M still holds with 2 purchases', () => {
  assert.equal(interval(item({ ticks: at(0, 3), usualDays: 7 })), 7);
});

test('an answer alone suggests nothing until the first purchase', () => {
  assert.deepEqual(suggestions([item({ usualDays: 1 })], { now: T0 + 10 * DAY }), []);
});

test('from the 3rd purchase the learned median replaces the answer', () => {
  const i = item({ ticks: at(0, 3, 6), usualDays: 30 });
  assert.equal(interval(i), 3);
  assert.equal(suggestions([i], { now: T0 + 8.4 * DAY }).length, 1);
});

test('M is the median gap of the last 5 purchases only', () => {
  // gaps: 30, 2, 2, 9, 2, 4 → last 5 purchases give gaps 2, 9, 2, 4 → median 3
  assert.equal(interval(item({ ticks: at(0, 30, 32, 34, 43, 45, 49) })), 3);
});

test('merged ticks do not distort the learned interval', () => {
  assert.equal(interval(item({ ticks: [...at(0, 7, 14), T0 + 7 * DAY + H] })), 7);
});

test('due at exactly 0.8 × M', () => {
  const i = item({ ticks: at(0, 10, 20) });
  assert.equal(suggestions([i], { now: T0 + 27.99 * DAY }).length, 0);
  assert.equal(suggestions([i], { now: T0 + 28 * DAY }).length, 1);
});

test('items already on the list are not suggested', () => {
  const i = item({ ticks: at(0, 7, 14) });
  assert.deepEqual(suggestions([i], { now: T0 + 30 * DAY, inList: new Set(['شیر']) }), []);
});

test('items with suggestions off are never suggested', () => {
  assert.deepEqual(suggestions([item({ ticks: at(0, 7, 14), suggest: false })], { now: T0 + 30 * DAY }), []);
});

test('at most 5 suggestions, most overdue first', () => {
  const items = [1, 2, 3, 4, 5, 6].map(k => item({ name: `i${k}`, ticks: at(0, 10, 20).map(t => t - k * DAY) }));
  const out = suggestions(items, { now: T0 + 30 * DAY });
  assert.deepEqual(out.map(s => s.name), ['i6', 'i5', 'i4', 'i3', 'i2']);
  assert.ok(out[0].lag > out[1].lag);
});

test('«فعلاً نه» silences the item for 1.5 × M', () => {
  const now = T0 + 9 * DAY;
  const r = reject(item({ ticks: at(0, 5, 10) }), now - DAY);
  assert.equal(r.snoozeUntil, now - DAY + 7.5 * DAY);
  assert.deepEqual(suggestions([r], { now }), []);
  assert.deepEqual(suggestions([r], { now: r.snoozeUntil - 1 }), []);
  assert.equal(suggestions([r], { now: r.snoozeUntil }).length, 1);
});

test('three rejections in a row turn suggestions off until re-enabled', () => {
  let i = item({ ticks: at(0, 5, 10) });
  i = reject(i, T0 + 14 * DAY);
  i = reject(i, T0 + 22 * DAY);
  assert.equal(i.suggest, true);
  i = reject(i, T0 + 30 * DAY);
  assert.equal(i.suggest, false);
  assert.deepEqual(suggestions([i], { now: T0 + 90 * DAY }), []);
  const on = enable(i);
  assert.equal(on.rejects, 0);
  assert.equal(suggestions([on], { now: T0 + 90 * DAY }).length, 1);
});

test('accepting breaks a rejection streak', () => {
  let i = reject(reject(item({ ticks: at(0, 5, 10) }), T0), T0);
  i = accept(i);
  assert.equal(i.rejects, 0);
  assert.equal(reject(reject(i, T0), T0).suggest, true);
});

test('rejecting while M comes from the answer snoozes by 1.5 × the answer', () => {
  const r = reject(item({ ticks: at(0), usualDays: 2 }), T0 + 2 * DAY);
  assert.equal(r.snoozeUntil, T0 + 5 * DAY);
});

test('a real purchase between rejections resets the streak', () => {
  let i = item({ ticks: at(0, 7, 14) });
  i = reject(reject(i, T0 + 20 * DAY), T0 + 31 * DAY);
  i = purchase(i, T0 + 40 * DAY);
  assert.equal(i.rejects, 0);
  i = reject(i, T0 + 46 * DAY);
  assert.equal(i.suggest, true);
  assert.equal(i.rejects, 1);
});

test('only three rejections with no purchase in between turn suggestions off', () => {
  let i = item({ ticks: at(0, 7, 14) });
  i = reject(i, T0 + 20 * DAY);
  i = purchase(i, T0 + 25 * DAY);
  i = reject(reject(i, T0 + 31 * DAY), T0 + 42 * DAY);
  assert.equal(i.suggest, true);
  assert.equal(reject(i, T0 + 53 * DAY).suggest, false);
});

test('purchase records the tick', () => {
  assert.deepEqual(purchase(item({ ticks: at(0) }), T0 + DAY).ticks, at(0, 1));
});
