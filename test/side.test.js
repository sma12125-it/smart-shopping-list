import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, blank, check, price, setBudget } from '../src/store.js';
import { budHTML, trips, weekHTML } from '../src/side.js';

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
  assert.ok(html.includes('از ۱ قلم از ۲'));
});

test('no weekly sentence means a note in the tab, not an invented line', () => {
  assert.ok(weekHTML(null, true).includes('دادهٔ کافی'));
});
