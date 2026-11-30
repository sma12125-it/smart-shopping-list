import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, weekly } from '../src/weekly.js';
import { add, blank, check, remove } from '../src/store.js';
import { price } from '../src/money.js';


const at = (d, h = 10) => new Date(2026, 10, d, h).getTime();
const NOW = at(25);

function buy(s, name, t, qty) {
  check(s, add(s, { name, qty }).id, t);
}

// Data from Nov 1; on Nov 25, 2026 the reported week is Saturday Nov 14 to Friday Nov 20.
function base() {
  const s = blank();
  for (const d of [1, 8]) buy(s, 'نان تست', at(d));
  for (const d of [14, 15, 16, 17]) buy(s, 'دوغ', at(d));
  return s;
}

test('the week runs Saturday to Friday before the latest Saturday 00:00', () => {
  assert.deepEqual(weekOf(NOW), { start: new Date(2026, 10, 14).getTime(), end: new Date(2026, 10, 21).getTime() });
  assert.deepEqual(weekOf(new Date(2026, 10, 21, 0, 0, 1).getTime()), weekOf(NOW));
  assert.deepEqual(weekOf(new Date(2026, 10, 20, 23, 59).getTime()).end, new Date(2026, 10, 14).getTime());
});

test('silence with under two weeks of data or under four purchases last week', () => {
  const young = blank();
  for (const d of [9, 14, 15, 16, 17]) buy(young, 'دوغ', at(d));
  assert.equal(weekly(young.history, young.items, NOW), null);
  const quiet = blank();
  for (const d of [1, 14, 15, 16]) buy(quiet, 'دوغ', at(d));
  assert.equal(weekly(quiet.history, quiet.items, NOW), null);
  assert.equal(weekly([], {}, NOW), null);
});

test('enough data but nothing worth saying is silence too', () => {
  const s = base();
  assert.equal(weekly(s.history, s.items, NOW), null);
});

test('first priority: a price rise of at least 15%, rebuilt from its sources', () => {
  const s = base();
  add(s, { name: 'ماست' });
  add(s, { name: 'پنیر' });
  price(s, 'ماست', 88000, undefined, at(2));
  price(s, 'ماست', 96000, undefined, at(15));
  price(s, 'پنیر', 100000, undefined, at(2));
  price(s, 'پنیر', 125000, undefined, at(16));
  const w = weekly(s.history, s.items, NOW);
  assert.equal(w.kind, 'price');
  assert.equal(w.text, 'پنیر هفتهٔ پیش ۲۵٪ گران‌تر شد: ۱۰۰ هزار ← ۱۲۵ هزار تومان.');
  const [src] = w.sources;
  assert.equal(Math.round(((src.to.v - src.from.v) / src.from.v) * 100), src.pct);
  assert.equal(w.purchases, 4);
});

test('second: a buying gap well off the usual one', () => {
  const s = base();
  for (const d of [4, 6, 8, 10]) buy(s, 'شیر', new Date(2026, 9, d, 8).getTime());
  buy(s, 'شیر', at(7, 9));
  buy(s, 'شیر', at(16, 9));
  const w = weekly(s.history, s.items, NOW);
  assert.equal(w.kind, 'interval');
  assert.equal(w.text, 'هفتهٔ پیش شیر را بعد از ۹ روز خریدی؛ معمولاً هر ۲ روز.');
  const p = w.sources[0].purchases;
  assert.equal(Math.round((p.at(-1) - p.at(-2)) / 864e5), 9);
});

test('third: spend this Jalali month so far against the same days last month', () => {
  const s = blank();
  const { id, key: cheese } = add(s, { name: 'پنیر' });
  remove(s, id);
  price(s, cheese, 100000, undefined, new Date(2026, 8, 30).getTime());
  buy(s, 'پنیر', new Date(2026, 9, 1, 10).getTime(), 2);
  buy(s, 'پنیر', new Date(2026, 9, 5, 10).getTime(), 1);
  buy(s, 'پنیر', new Date(2026, 9, 22, 10).getTime(), 5);
  buy(s, 'پنیر', at(2), 4);
  for (const d of [14, 15, 16, 17]) buy(s, 'دوغ', at(d));
  const w = weekly(s.history, s.items, NOW);
  assert.equal(w.kind, 'spend');
  const { day, month, previous } = w.sources[0];
  assert.equal(day, 29);
  assert.deepEqual([month.total, month.priced, month.count], [400000, 1, 5]);
  assert.deepEqual([previous.total, previous.priced, previous.count], [300000, 2, 2]);
  assert.equal(w.text, 'خرج این ماه تا آخر هفتهٔ پیش ۴۰۰ هزار تومان بود؛ ماه قبل تا همین روز ۳۰۰ هزار.');
});

test('the sentence is about last week, and says so', () => {
  const s = base();
  add(s, { name: 'ماست' });
  price(s, 'ماست', 80000, undefined, at(2));
  price(s, 'ماست', 96000, undefined, at(15));
  const w = weekly(s.history, s.items, NOW);
  assert.ok(w.text.startsWith('ماست هفتهٔ پیش'), w.text);
  assert.ok(!w.text.includes('این هفته'));
  assert.ok(w.end <= NOW && NOW - w.end < 7 * 864e5);
});
