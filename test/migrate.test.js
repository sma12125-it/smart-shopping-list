import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCHEMA, add, blank, check, load, migrate, placeOf, save, suggestable } from '../src/store.js';
import { suggestions } from '../src/suggest.js';
import { search } from '../src/history.js';

// Saved by the real v1.1.1 store (origin/main 1f3ba33): 8 weeks of ticks, a custom place, a moved سنگک,
// a usual-interval answer, a rejection, a removed row and three rows on the list.
const V111 = readFileSync(new URL('./fixtures/v1.1.1.json', import.meta.url), 'utf8');
const NOW = Date.UTC(2026, 10, 30);

const memory = raw => {
  const m = new Map(raw ? [['smart-shopping-list:v1', raw]] : []);
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test('v1.1.1 data loads as the current schema and is written back', () => {
  const storage = memory(V111);
  const s = load(storage, NOW);
  assert.equal(s.version, SCHEMA);
  assert.match(s.device, /^[0-9a-f]{10}$/);
  assert.deepEqual(JSON.parse(storage.getItem('smart-shopping-list:v1')), s);
  assert.deepEqual(load(storage, NOW + 1), s);
});

test('everything v1.1.1 had survives: list, places, choices, ticks, answers, counters, ids', () => {
  const old = JSON.parse(V111);
  const s = migrate(JSON.parse(V111), NOW);
  assert.deepEqual(s.list.map(({ id, key, qs }) => ({ id, key, qs })), old.list);
  assert.deepEqual(s.places, old.places);
  assert.equal(placeOf(s, 'سنگک'), 'super');
  assert.equal(placeOf(s, 'زعفران'), old.places[0].id);
  assert.equal(placeOf(s, 'نان تست'), 'nanvai');
  for (const [key, rec] of Object.entries(old.items)) assert.deepEqual(s.items[key], { ...rec, rule: null, prices: [], autoAt: 0 }, key);
  assert.deepEqual(s.log, old.log);
  assert.deepEqual({ ...s.stats, fromText: 0, fromDish: 0, cards: 0, cardsUndone: 0 }, { ...old.stats, fromText: 0, fromDish: 0, cards: 0, cardsUndone: 0 });
  assert.equal(s.nid, old.nid);
  assert.deepEqual([s.tombs, s.budget, s.undo], [{}, null, []]);
});

test('suggestions are the same before and after the upgrade', () => {
  const old = JSON.parse(V111);
  const s = migrate(JSON.parse(V111), NOW);
  const run = items => suggestions(Object.entries(items).map(([key, r]) => ({ ...r, name: key })), { now: NOW, inList: new Set(old.list.map(r => r.key)) });
  assert.deepEqual(suggestions(suggestable(s), { now: NOW, inList: new Set(s.list.map(r => r.key)) }), run(old.items));
});

test('history is rebuilt from every tick; quantities come from the log where it still has them', () => {
  const old = JSON.parse(V111);
  const s = migrate(JSON.parse(V111), NOW);
  const ticks = Object.values(old.items).reduce((n, r) => n + r.ticks.length, 0);
  assert.equal(s.history.length, ticks);
  assert.ok(ticks > old.log.length);
  assert.deepEqual(s.history.map(h => h.t), [...s.history.map(h => h.t)].sort((a, b) => b - a));
  assert.equal(s.history.filter(h => h.qs === null).length, ticks - old.log.length);
  const sangak = search(s.history, 'سنگک').flatMap(t => t.entries);
  assert.equal(sangak.length, old.items['سنگک'].ticks.length);
  assert.deepEqual(sangak[0].qs, [[3, 'عدد']]);
  assert.ok(s.history.every(h => h.price === null));
});

test('rows on the list are stamped at migration time so an older shared link cannot undo them', () => {
  const s = migrate(JSON.parse(V111), NOW);
  assert.ok(s.list.every(r => r.t === NOW && r.d === s.device));
  assert.equal(s.clock, NOW);
});

test('the migrated state keeps working: add, tick, history', () => {
  const s = migrate(JSON.parse(V111), NOW);
  const { id } = add(s, { name: 'شیر' }, { now: NOW + 1 });
  check(s, id, NOW + 2);
  assert.equal(s.history[0].key, 'شیر');
  assert.equal(s.tombs['شیر'].bought, true);
  const storage = memory();
  save(s, storage);
  assert.deepEqual(load(storage, NOW + 3), s);
});

test('the chain still starts at v1: places, history and stamps in one go', () => {
  const T = Date.UTC(2026, 0, 1);
  const v1 = {
    list: [{ id: 1, key: 'سنگک', place: 'super', qs: [[2, 'عدد']] }],
    items: { 'سنگک': { name: 'سنگک', unit: 'عدد', qty: 2, place: 'super', suggest: true, ticks: [T, T + 864e5], usualDays: null, rejects: 0, snoozeUntil: 0 } },
    log: [{ key: 'سنگک', qs: [[4, 'عدد']], t: T + 864e5, rejects: 0 }],
    stats: { added: 3, fromSuggestion: 0, accepted: 0, rejected: 0, addMs: [] },
    nid: 2,
    menuSeen: true,
  };
  const s = migrate(v1, NOW);
  assert.equal(s.version, SCHEMA);
  assert.equal(placeOf(s, 'سنگک'), 'super');
  assert.deepEqual(s.history.map(h => h.qs), [[[4, 'عدد']], null]);
  assert.deepEqual(s.list, [{ id: 1, key: 'سنگک', qs: [[2, 'عدد']], t: NOW, d: s.device }]);
  assert.deepEqual(migrate(structuredClone(s), NOW + 5), s);
});

test('a broken item in old data does not stop the upgrade', () => {
  const s = migrate({ version: 2, items: { x: { name: 'x' } }, list: [], places: [], log: [], stats: {}, nid: 1 }, NOW);
  assert.deepEqual(s.history, []);
  assert.deepEqual(s.stats, blank().stats);
});
