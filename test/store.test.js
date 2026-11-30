import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, blank, check, restore, setPlace, acceptSuggestion, rejectSuggestion, toggleSuggest } from '../src/store.js';

const T = Date.UTC(2026, 0, 1);

test('adding twice merges into one row', () => {
  const s = blank();
  const a = add(s, { name: 'شیر' });
  const b = add(s, { name: 'شير', qty: 2, unit: 'بسته' });
  assert.equal(a.isNew, true);
  assert.equal(b.merged, true);
  assert.equal(s.list.length, 1);
  assert.deepEqual(s.list[0].qs, [[1, 'لیتر'], [2, 'بسته']]);
});

test('unknown items use defaults and remember a changed place', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'زعفران' });
  assert.equal(s.list[0].place, 'super');
  setPlace(s, id, 'meydan');
  check(s, id, T);
  add(s, { name: 'زعفران' });
  assert.equal(s.list[0].place, 'meydan');
  assert.deepEqual(s.items[key].ticks, [T]);
});

test('restoring a fresh tick undoes it; an old one stays as history', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'نمک' });
  check(s, id, T);
  restore(s, 0, T + 3600e3);
  assert.deepEqual(s.items[key].ticks, []);
  check(s, s.list[0].id, T);
  restore(s, 0, T + 2 * 864e5);
  assert.deepEqual(s.items[key].ticks, [T]);
  assert.equal(s.list.length, 1);
});

test('suggestion responses update counters and state', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'چای' });
  check(s, id, T);
  s.items[key].usualDays = 7;
  rejectSuggestion(s, key, T + 6 * 864e5);
  acceptSuggestion(s, key);
  assert.equal(s.stats.rejected, 1);
  assert.equal(s.stats.accepted, 1);
  assert.equal(s.stats.fromSuggestion, 1);
  assert.equal(s.items[key].rejects, 0);
  toggleSuggest(s, key);
  assert.equal(s.items[key].suggest, false);
});

test('ticking an item resets its rejection streak', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'کره' });
  check(s, id, T);
  s.items[key].usualDays = 7;
  rejectSuggestion(s, key, T + 6 * 864e5);
  rejectSuggestion(s, key, T + 17 * 864e5);
  check(s, add(s, { name: 'کره' }).id, T + 20 * 864e5);
  assert.equal(s.items[key].rejects, 0);
  assert.equal(rejectSuggestion(s, key, T + 27 * 864e5).suggest, true);
});

test('bringing an item back from bought does not count as a new addition', () => {
  const s = blank();
  add(s, { name: 'نان تست' });
  const { id } = add(s, { name: 'ماست' });
  check(s, id, T);
  restore(s, 0, T + 2 * 864e5);
  assert.equal(s.stats.added, 2);
  assert.equal(s.list.length, 2);
});
