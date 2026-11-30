import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyAgain, search, trips } from '../src/history.js';
import { add, blank, check, setRule } from '../src/store.js';

const day = (d, h) => new Date(2026, 10, d, h).getTime();

function shopped() {
  const s = blank();
  for (const [name, t, qty] of [['شیر', day(1, 9), 2], ['نان تست', day(1, 9)], ['شیر', day(3, 18), 1], ['زعفران', day(3, 19), 2], ['سنگک', day(3, 20)]]) {
    check(s, add(s, { name, qty }).id, t);
  }
  return s;
}

test('trips are the ticks of one day, newest first', () => {
  const t = trips(shopped().history);
  assert.deepEqual(t.map(x => [x.day, x.entries.map(e => e.name)]), [
    [day(3, 0), ['سنگک', 'زعفران', 'شیر']],
    [day(1, 0), ['نان تست', 'شیر']],
  ]);
});

test('search by item name, Arabic letters and ZWNJ forgiven', () => {
  const s = shopped();
  assert.deepEqual(search(s.history, 'شير').map(x => x.entries.length), [1, 1]);
  assert.deepEqual(search(s.history, 'نان‌تست').map(x => x.entries[0].name), ['نان تست']);
  assert.equal(search(s.history, 'قهوه').length, 0);
  assert.equal(search(s.history, '').length, 2);
});

test('buy again: a whole trip merges, skips «هیچ‌وقت», and keeps the past quantities', () => {
  const s = shopped();
  setRule(s, 'زعفران', 'never');
  const [latest] = trips(s.history);
  const rows = buyAgain(latest.entries, s.items, { group: true });
  assert.deepEqual(rows.map(r => [r.name, r.qty, r.unit]), [['سنگک', 2, 'عدد'], ['شیر', 1, 'لیتر']]);
  assert.deepEqual(buyAgain([latest.entries[1]], s.items).map(r => r.name), ['زعفران']);
  const all = buyAgain(s.history.filter(h => h.key === 'شیر'), s.items, { group: true });
  assert.deepEqual(all.map(r => [r.qty, r.unit]), [[3, 'لیتر']]);
});

test('an unknown past quantity (pre-v2 ticks) uses the usual one; a vanished item keeps its saved name', () => {
  const rows = buyAgain([{ key: 'شیر', name: 'شیر', qs: null, t: 1 }, { key: 'نان محلی', name: 'نان محلی', qs: [[2, 'عدد']], t: 1 }], {});
  assert.deepEqual(rows.map(r => [r.name, r.qty, r.unit]), [['شیر', 1, 'عدد'], ['نان محلی', 2, 'عدد']]);
  const s = shopped();
  assert.deepEqual(buyAgain([{ key: 'شیر', name: 'شیر', qs: null, t: 1 }], s.items).map(r => [r.qty, r.unit]), [[1, 'لیتر']]);
});
