import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, add, blank, check } from '../src/store.js';
import { undo } from '../src/rewind.js';
import { price, setBudget } from '../src/money.js';
import { budHTML, recentHTML, trips } from '../src/side.js';
import { weekHTML } from '../src/week.js';
import { chart } from '../src/chart.js';

const T = Date.UTC(2026, 10, 30, 9);

test('user-typed names are escaped in the history pane', () => {
  const s = blank('dev');
  const { id } = add(s, { name: '<img src=x>' }, { now: T });
  check(s, id, T);
  const html = trips(s, '');
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=x&gt;'));
});

test('the budget pane shows the 80% line only with a budget, and coverage of the estimate', () => {
  const s = blank('dev');
  add(s, { name: 'شیر' }, { now: T });
  add(s, { name: 'نان تست' }, { now: T });
  price(s, 'شیر', '۶۲ هزار', undefined, T);
  assert.ok(!budHTML(s, T).includes('role="meter"'));
  setBudget(s, 6e6);
  const html = budHTML(s, T);
  assert.ok(html.includes('role="meter"'));
  assert.ok(html.includes('right:80%'));
  assert.ok(html.includes('id="chart"'));
  assert.ok(!html.includes('<svg'));
  assert.ok(html.includes('از ۱ قلم از ۲'));
});

test('no weekly sentence means a note in the tab, not an invented line', () => {
  assert.ok(weekHTML(null, true).includes('دادهٔ کافی'));
});

test('the chart module draws six Jalali months and the budget lines', () => {
  const s = blank('dev');
  assert.equal((chart(s, T).match(/<rect/g) ?? []).length, 6);
  assert.ok(!chart(s, T).includes('<line'));
  setBudget(s, 6e6);
  assert.equal((chart(s, T).match(/<line/g) ?? []).length, 2);
  assert.ok(chart(s, T).includes('آذر'));
});

test('the current month bar: pale projection with enough data, «تا امروز» without', () => {
  const s = blank('dev');
  assert.ok(chart(s, T).includes('>تا امروز<'));
  for (const d of [2, 4, 6]) {
    const t = Date.parse(`2026-11-2${d}T09:00:00Z`);
    const { id } = add(s, { name: 'شیر' }, { now: t });
    price(s, 'شیر', 300000, undefined, t);
    check(s, id, t);
  }
  const svg = chart(s, T);
  assert.ok(!svg.includes('>تا امروز<'));
  assert.ok(svg.includes('opacity=".22"'));
  assert.ok(svg.includes('با همین روند ۳ میلیون'));
});

test('«کارهای اخیر»: last 20 actions, newest first; blocked only when a later action changed the same item, and it says which', () => {
  const s = blank('dev');
  act(s, 'card', x => add(x, { name: 'شیر' }, { now: T }), T, 'شیر');
  act(s, 'budget', x => setBudget(x, 5e6), T + 1, '۵ میلیون');
  act(s, 'card', x => add(x, { name: 'نان تست' }, { now: T }), T + 2, 'نان تست');
  for (let i = 0; i < 25; i++) act(s, 'budget', x => setBudget(x, 6e6 + i), T + 3 + i, String(i));
  assert.equal((recentHTML(s).match(/data-undo=/g) ?? []).length, 20);
  const t = blank('dev');
  act(t, 'card', x => add(x, { name: 'شیر' }, { now: T }), T, 'شیر');
  act(t, 'budget', x => setBudget(x, 5e6), T + 1, '۵ میلیون');
  act(t, 'card', x => add(x, { name: 'نان تست' }, { now: T }), T + 2, 'نان تست');
  act(t, 'check', x => check(x, x.list.find(r => r.key === 'شیر').id, T + 3), T + 3, 'شیر');
  const html = recentHTML(t);
  assert.ok(html.indexOf('افزودن: نان تست') < html.indexOf('بودجه'));
  assert.equal((html.match(/ disabled/g) ?? []).length, 1);
  assert.match(html, /افزودن: شیر<small>[^<]*؛ اول «خرید: شیر» را برگردان/);
  undo(t, t.undo[1].id, T + 4);
  assert.equal(t.budget, null);
  undo(t, t.undo[1].id, T + 5);
  assert.deepEqual(t.list.map(r => r.key), []);
});
