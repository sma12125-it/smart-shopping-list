import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROJECT_MIN_PRICED, budgetState, cost, estimate, jalali, monthLength, price, projectMonth, setBudget, setPrice, spendByMonth } from '../src/money.js';
import { add, blank, check } from '../src/store.js';

const T = new Date(2026, 9, 1, 12).getTime();
const DAY = 864e5;

test('a rise of 14% is quiet, 15% warns, once, at entry', () => {
  let rec = { prices: [] };
  ({ rec } = setPrice(rec, 100, 'کیلو', T));
  assert.equal(setPrice(rec, 114, 'کیلو', T + DAY).warn, null);
  const r = setPrice(rec, 115, 'کیلو', T + DAY);
  assert.deepEqual(r.warn, { from: 100, to: 115, pct: 15 });
  assert.equal(setPrice(r.rec, 115, 'کیلو', T + 2 * DAY).warn, null);
});

test('prices in another unit are not compared', () => {
  const { rec } = setPrice({ prices: [] }, 100, 'کیلو', T);
  assert.equal(setPrice(rec, 300, 'بسته', T).warn, null);
});

test('store: price text «۸۵ هزار» in the item unit; bad input changes nothing', () => {
  const s = blank();
  const { key } = add(s, { name: 'پنیر' });
  assert.deepEqual(price(s, key, '۸۵ هزار', undefined, T), { v: 85000, warn: null });
  assert.deepEqual(s.items[key].prices, [{ v: 85000, u: 'بسته', t: T }]);
  assert.equal(price(s, key, 'گران', undefined, T), null);
  assert.equal(s.items[key].prices.length, 1);
  assert.equal(price(s, key, '۱۰۰ هزار', undefined, T).warn.pct, 18);
});

test('estimate equals the hand sum and says how many rows it covers', () => {
  const s = blank();
  for (const [name, qty, unit, v] of [['شیر', 2, 'لیتر', 62000], ['برنج', 5, 'کیلو', 128000], ['پیاز', 1.5, 'کیلو', 58000], ['ماست', 1, 'سطل', null], ['سنگک', 3, 'عدد', 30000]]) {
    const { key } = add(s, { name, qty, unit });
    if (v) price(s, key, v, undefined, T);
  }
  add(s, { name: 'سنگک', qty: 1, unit: 'بسته' });
  price(s, 'پیاز', 20000, 'عدد', T);
  assert.deepEqual(estimate(s.list, s.items), { total: 2 * 62000 + 5 * 128000, priced: 2, count: 5 });
});

test('cost needs every quantity in the price unit; no guessed conversions', () => {
  assert.equal(cost([[2, 'کیلو']], { v: 10, u: 'کیلو' }), 20);
  assert.equal(cost([[500, 'گرم']], { v: 10, u: 'کیلو' }), null);
  assert.equal(cost([[2, 'کیلو'], [1, 'بسته']], { v: 10, u: 'کیلو' }), null);
  assert.equal(cost(null, { v: 10, u: 'کیلو' }), null);
});

test('Jalali month edges: 31-day شهریور, 30-day مهر, leap اسفند ۱۴۰۳', () => {
  assert.deepEqual(jalali(new Date(2025, 8, 22, 23, 59)), { y: 1404, m: 6, d: 31 });
  assert.deepEqual(jalali(new Date(2025, 8, 23, 0, 1)), { y: 1404, m: 7, d: 1 });
  assert.deepEqual(jalali(new Date(2025, 9, 22, 23, 59)), { y: 1404, m: 7, d: 30 });
  assert.deepEqual(jalali(new Date(2025, 9, 23, 0, 1)), { y: 1404, m: 8, d: 1 });
  assert.deepEqual(jalali(new Date(2025, 2, 20, 12)), { y: 1403, m: 12, d: 30 });
});

test('monthly spend uses the price at tick time and Jalali month edges', () => {
  const h = (t, qs, price) => ({ key: 'x', name: 'x', qs, t, price });
  const history = [
    h(new Date(2025, 8, 22, 23, 0).getTime(), [[2, 'کیلو']], { v: 100, u: 'کیلو' }),
    h(new Date(2025, 8, 23, 1, 0).getTime(), [[1, 'کیلو']], { v: 120, u: 'کیلو' }),
    h(new Date(2025, 9, 22, 20, 0).getTime(), [[1, 'عدد']], null),
    h(new Date(2025, 9, 23, 9, 0).getTime(), [[3, 'کیلو']], { v: 50, u: 'کیلو' }),
  ];
  const months = spendByMonth(history, new Date(2025, 9, 30).getTime(), 3);
  assert.deepEqual(months, [
    { y: 1404, m: 6, total: 200, priced: 1, count: 1 },
    { y: 1404, m: 7, total: 120, priced: 1, count: 2 },
    { y: 1404, m: 8, total: 150, priced: 1, count: 1 },
  ]);
});

test('changing a price later leaves past purchases as they were', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'برنج', qty: 2 });
  price(s, key, 100000, undefined, T);
  check(s, id, T + DAY);
  price(s, key, 150000, undefined, T + 2 * DAY);
  assert.deepEqual(s.history[0].price, { v: 100000, u: 'کیلو' });
  assert.equal(spendByMonth(s.history, T + 2 * DAY, 1)[0].total, 200000);
});

test('budget lines at 80% and 100%; no budget, no state', () => {
  assert.deepEqual(budgetState(790, 1000), { pct: 79, line: 0 });
  assert.deepEqual(budgetState(800, 1000), { pct: 80, line: 80 });
  assert.deepEqual(budgetState(1000, 1000), { pct: 100, line: 100 });
  assert.equal(budgetState(500, null), null);
  const s = blank();
  setBudget(s, 4.5e6);
  assert.equal(s.budget, 4500000);
  setBudget(s, 0);
  assert.equal(s.budget, null);
});

test('Jalali month length: 31 in the first half, 30 after, Esfand 29 or 30 in a leap year', () => {
  const at = d => Date.parse(`${d}T09:00:00Z`);
  assert.equal(monthLength(at('2026-03-21')), 31);
  assert.equal(monthLength(at('2026-11-30')), 30);
  assert.equal(monthLength(at('2026-02-20')), 29);
  assert.equal(monthLength(at('2025-03-20')), 30);
});

test('the current month is projected from its pace only with enough data', () => {
  const day9 = Date.parse('2026-11-30T09:00:00Z');
  assert.equal(projectMonth({ total: 900000, priced: 3 }, day9), 3000000);
  assert.equal(projectMonth({ total: 900000, priced: PROJECT_MIN_PRICED - 1 }, day9), null);
  assert.equal(projectMonth({ total: 900000, priced: 5 }, Date.parse('2026-11-26T09:00:00Z')), null);
});
