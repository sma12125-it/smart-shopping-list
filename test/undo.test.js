import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNDO_LIMIT, diff } from '../src/undo.js';
import { chain, revert, undo } from '../src/rewind.js';
import { act, add, applyCard, blank, check, rejectSuggestion } from '../src/store.js';
import { price, setBudget } from '../src/money.js';
import { parse } from '../src/parse.js';

const T = Date.UTC(2026, 0, 1);
const DAY = 864e5;
// Ids and the clock only move forward, stamps and tombstones are sharing metadata, cards and cardsUndone are the metric itself.
const strip = ({ undo, clock, tombs, nid, ...rest }) => ({ ...rest, list: rest.list.map(({ t, d, ...r }) => r), stats: { ...rest.stats, cards: 0, cardsUndone: 0 } });

test('diff and revert round-trip arrays, nested objects and scalars', () => {
  const before = { a: [1, 2, 3, 4], o: { x: { n: 1 }, y: 2, gone: 'z' }, v: 'old', n: 3 };
  const after = structuredClone(before);
  after.a.splice(1, 1, 9, 9);
  after.o.x.n = 5;
  after.o.y = 7;
  delete after.o.gone;
  after.o.extra = true;
  after.v = 'new';
  after.added = [1];
  const patch = diff(before, after);
  assert.deepEqual(patch.a, { add: [9, 9], del: [[1, 2]] });
  assert.deepEqual(patch.o.keys.y, { d: 5 });
  revert(after, patch);
  assert.deepEqual(after, before);
});

test('undoing a card returns the exact earlier state, counters included', () => {
  const s = blank();
  add(s, { name: 'پیاز', qty: 1, unit: 'کیلو' }, { now: T });
  const before = structuredClone(s);
  act(s, 'card', x => applyCard(x, parse('کوبیده').dishes[0].rows, { source: 'dish', now: T + 1 }), T + 1);
  const { id } = s.undo.at(-1);
  assert.equal(s.stats.fromDish, 4);
  undo(s, id, T + 2);
  assert.deepEqual(strip(s), strip(before));
  assert.equal(s.stats.cardsUndone, 1);
  assert.deepEqual(s.undo, []);
});

test('an undone card is not counted twice: cards stays, cardsUndone goes up once', () => {
  const s = blank();
  act(s, 'card', x => applyCard(x, parse('کوبیده').dishes[0].rows, { source: 'dish', now: T }), T);
  act(s, 'card', x => applyCard(x, parse('شیر').rows, { source: 'text', now: T + 1 }), T + 1);
  undo(s, s.undo.at(-1).id, T + 2);
  assert.equal(s.stats.cards, 2);
  assert.equal(s.stats.cardsUndone, 1);
  assert.equal(s.stats.cardsUndone / s.stats.cards, 0.5);
});

test('undo brings back the rejection counter and snooze after «فعلاً نه»', () => {
  const s = blank();
  check(s, add(s, { name: 'چای' }).id, T);
  s.items['چای'].usualDays = 7;
  const rec = structuredClone(s.items['چای']);
  act(s, 'reject', x => rejectSuggestion(x, 'چای', T + 6 * DAY));
  assert.equal(s.items['چای'].rejects, 1);
  undo(s, s.undo.at(-1).id);
  assert.deepEqual(s.items['چای'], rec);
  assert.equal(s.stats.rejected, 0);
});

test('undoing an older action leaves later unrelated ones, and takes later ones on the same data with it', () => {
  const s = blank();
  act(s, 'budget', x => setBudget(x, 5e6));
  act(s, 'add', x => add(x, { name: 'شیر' }, { now: T }));
  act(s, 'price', x => price(x, 'شیر', 60000, undefined, T));
  const [budget, milk] = s.undo;
  assert.deepEqual(undo(s, budget.id), ['budget']);
  assert.equal(s.budget, null);
  assert.deepEqual(s.list.map(r => r.key), ['شیر']);
  assert.equal(s.stats.added, 1);
  assert.deepEqual(undo(s, milk.id), ['price', 'add']);
  assert.deepEqual(s.list, []);
  assert.equal(s.items['شیر'], undefined);
  assert.equal(s.stats.added, 0);
});

test('counters undo as deltas: undoing one add keeps the count of a later one', () => {
  const s = blank();
  act(s, 'add', x => add(x, { name: 'شیر' }, { now: T }));
  act(s, 'reject', x => { x.stats.rejected++; });
  undo(s, s.undo[0].id);
  assert.equal(s.stats.added, 0);
  assert.equal(s.stats.rejected, 1);
});

test('only the last 20 actions stay undoable', () => {
  const s = blank();
  for (let i = 0; i < UNDO_LIMIT + 5; i++) act(s, 'add', x => add(x, { name: `قلم ${i}` }, { now: T + i }));
  assert.equal(s.undo.length, UNDO_LIMIT);
  assert.deepEqual(undo(s, 1), []);
  assert.equal(s.list.length, UNDO_LIMIT + 5);
});

test('for sharing, an undo is a new edit: a removed row leaves a fresh tombstone, a restored one a fresh stamp', () => {
  const s = blank();
  act(s, 'add', x => add(x, { name: 'شیر' }, { now: T }));
  undo(s, s.undo.at(-1).id, T + 5);
  assert.deepEqual(s.tombs['شیر'], { t: T + 5, d: s.device });
  const { id } = add(s, { name: 'ماست' }, { now: T + 6 });
  act(s, 'check', x => check(x, id, T + 7));
  undo(s, s.undo.at(-1).id, T + 8);
  assert.equal(s.list.find(r => r.key === 'ماست').t, T + 8);
  assert.equal(s.tombs['ماست'], undefined);
  assert.deepEqual(s.history, []);
  assert.deepEqual(s.items['ماست'].ticks, []);
});

test('adding عدس, کره and چای: each one undoes on its own, in any order', () => {
  const s = blank('dev');
  add(s, { name: 'شیر' }, { now: T });
  for (const n of ['عدس', 'کره', 'چای']) act(s, 'card', x => add(x, { name: n }, { now: T }), T, n);
  const [a, k, c] = s.undo;
  for (const e of s.undo) assert.deepEqual(chain(s.undo, e.id), [e]);
  undo(s, a.id, T + 1);
  assert.deepEqual(s.list.map(r => r.key), ['شیر', 'کره', 'چای']);
  assert.equal(s.items['عدس'], undefined);
  undo(s, c.id, T + 2);
  assert.deepEqual(s.list.map(r => r.key), ['شیر', 'کره']);
  undo(s, k.id, T + 3);
  assert.deepEqual(s.list.map(r => r.key), ['شیر']);
});

test('an action is tied only to later actions on the same item', () => {
  const s = blank('dev');
  act(s, 'card', x => add(x, { name: 'شیر' }, { now: T }), T, 'شیر');
  act(s, 'card', x => add(x, { name: 'نان تست' }, { now: T }), T, 'نان تست');
  act(s, 'check', x => check(x, x.list.find(r => r.key === 'شیر').id, T + 1), T + 1, 'شیر');
  const [milk, bread, tick] = s.undo;
  assert.deepEqual(chain(s.undo, milk.id), [tick, milk]);
  assert.deepEqual(chain(s.undo, bread.id), [bread]);
  undo(s, bread.id, T + 2);
  assert.deepEqual(s.list.map(r => r.key), []);
  assert.equal(s.items['شیر'].ticks.length, 1);
});
