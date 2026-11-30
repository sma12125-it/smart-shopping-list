import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, addPlace, allPlaces, blank, check, entries, load, migrate, placeOf, rejectSuggestion, restore, save, setPlace, acceptSuggestion, toggleSuggest, SCHEMA } from '../src/store.js';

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

test('un-ticking within 12 hours restores the previous rejection streak', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'کره' });
  check(s, id, T);
  s.items[key].usualDays = 7;
  rejectSuggestion(s, key, T + 6 * 864e5);
  rejectSuggestion(s, key, T + 17 * 864e5);
  check(s, add(s, { name: 'کره' }).id, T + 20 * 864e5);
  assert.equal(s.items[key].rejects, 0);
  restore(s, 0, T + 20 * 864e5 + 3600e3);
  assert.equal(s.items[key].rejects, 2);
  assert.equal(rejectSuggestion(s, key, T + 21 * 864e5).suggest, false);
});

test('un-ticking after 12 hours keeps the purchase and its reset', () => {
  const s = blank();
  const { id, key } = add(s, { name: 'کره' });
  s.items[key].rejects = 2;
  check(s, id, T);
  restore(s, 0, T + 13 * 3600e3);
  assert.equal(s.items[key].rejects, 0);
  assert.deepEqual(s.items[key].ticks, [T]);
});

test('place precedence: user choice over catalog default over «سوپر»', () => {
  const s = blank();
  const chicken = add(s, { name: 'مرغ' }).key;
  const saffron = add(s, { name: 'زعفران' }).key;
  assert.equal(placeOf(s, chicken), 'ghassabi');
  assert.equal(placeOf(s, saffron), 'super');
  setPlace(s, chicken, 'super');
  assert.equal(placeOf(s, chicken), 'super');
  assert.equal(entries(s).find(e => e.key === chicken).place, 'super');
});

test('a place chosen while adding becomes the item\'s place, also on merge', () => {
  const s = blank();
  const { key } = add(s, { name: 'نان تست', place: 'super' });
  assert.equal(placeOf(s, key), 'super');
  add(s, { name: 'نان تست', place: 'nanvai' });
  assert.equal(placeOf(s, key), 'nanvai');
  add(s, { name: 'نان تست' });
  assert.equal(placeOf(s, key), 'nanvai');
});

test('unknown place ids are ignored and fall back to the default', () => {
  const s = blank();
  const { key } = add(s, { name: 'سنگک' });
  setPlace(s, key, 'nope');
  assert.equal(placeOf(s, key), 'nanvai');
  s.items[key].place = 'c-removed';
  assert.equal(placeOf(s, key), 'nanvai');
});

test('custom places: any name, unique, trimmed, after the four built-ins', () => {
  const s = blank();
  const p = addPlace(s, '  عطاری  حاج  علی ', 'star');
  assert.equal(p.name, 'عطاری حاج علی');
  assert.equal(p.sym, 'star');
  assert.equal(addPlace(s, 'عطاری حاج علی', 'moon'), null);
  assert.equal(addPlace(s, 'سوپر', 'moon'), null);
  assert.equal(addPlace(s, '   ', 'moon'), null);
  assert.equal(addPlace(s, 'x'.repeat(19), 'moon'), null);
  assert.equal(addPlace(s, 'دکهٔ سر کوچه', 'nope').sym, 'circle');
  assert.deepEqual(allPlaces(s).map(x => x.name), ['تره‌بار', 'نانوایی', 'قصابی', 'سوپر', 'عطاری حاج علی', 'دکهٔ سر کوچه']);
  const { key } = add(s, { name: 'زعفران', place: p.id });
  assert.equal(placeOf(s, key), p.id);
});

const memory = () => {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test('places and choices survive a save and reload', () => {
  const storage = memory();
  const s = blank();
  const p = addPlace(s, 'عطاری', 'drop');
  const { key } = add(s, { name: 'زعفران', place: p.id });
  const milk = add(s, { name: 'شیر' }).key;
  setPlace(s, milk, 'meydan');
  save(s, storage);
  const back = load(storage);
  assert.equal(back.version, SCHEMA);
  assert.equal(placeOf(back, key), p.id);
  assert.equal(placeOf(back, milk), 'meydan');
  assert.deepEqual(back.places, [p]);
});

test('broken or missing storage loads a blank current state with its own device id', () => {
  const storage = memory();
  const a = load(storage);
  assert.deepEqual(a, blank(a.device));
  assert.match(a.device, /^[0-9a-f]{10}$/);
  storage.setItem('smart-shopping-list:v1', '{not json');
  const b = load(storage);
  assert.deepEqual(b, blank(b.device));
});

test('v1 data migrates: catalog-default places drop, real choices and history stay', () => {
  const v1 = {
    list: [
      { id: 1, key: 'مرغ', place: 'super', qs: [[1, 'کیلو']] },
      { id: 2, key: 'شیر', place: 'meydan', qs: [[2, 'لیتر']] },
      { id: 3, key: 'زعفران', place: 'super', qs: [[1, 'عدد']] },
    ],
    items: {
      'مرغ': { name: 'مرغ', unit: 'کیلو', qty: 1, place: 'super', suggest: false, ticks: [T], usualDays: null, rejects: 0, snoozeUntil: 0 },
      'شیر': { name: 'شیر', unit: 'لیتر', qty: 1, place: 'meydan', suggest: true, ticks: [T, T + 864e5], usualDays: 7, rejects: 1, snoozeUntil: 0 },
      'زعفران': { name: 'زعفران', unit: 'عدد', qty: 1, place: 'super', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
    },
    log: [{ key: 'مرغ', qs: [[1, 'کیلو']], t: T }],
    stats: { added: 5, fromSuggestion: 1, accepted: 1, rejected: 2, addMs: [1200] },
    nid: 4,
    menuSeen: true,
  };
  const s = migrate(structuredClone(v1));
  assert.equal(s.version, SCHEMA);
  assert.deepEqual(s.places, []);
  assert.equal('menuSeen' in s, false);
  assert.deepEqual(s.list.map(r => Object.keys(r).sort()), Array(3).fill(['d', 'id', 'key', 'qs', 't']));
  assert.equal(s.items['مرغ'].place, null);
  assert.equal(placeOf(s, 'مرغ'), 'ghassabi');
  assert.equal(placeOf(s, 'شیر'), 'meydan');
  assert.equal(s.items['زعفران'].place, null);
  assert.equal(placeOf(s, 'زعفران'), 'super');
  assert.deepEqual(s.items['شیر'].ticks, v1.items['شیر'].ticks);
  assert.equal(s.items['شیر'].usualDays, 7);
  assert.deepEqual(s.stats, { ...blank().stats, ...v1.stats });
  assert.equal(s.nid, 4);
  restore(s, 0, T + 3600e3);
  assert.equal(s.items['مرغ'].rejects, 0);
});

test('migrating current data is a no-op', () => {
  const s = blank();
  add(s, { name: 'شیر', place: 'meydan' });
  assert.deepEqual(migrate(structuredClone(s)), s);
});

test('v1 migration keeps a place that differed from the v1 catalog, including سنگک moved to سوپر', () => {
  const v1 = {
    items: {
      'سنگک': { name: 'سنگک', unit: 'عدد', qty: 2, place: 'super', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
      'بربری': { name: 'بربری', unit: 'عدد', qty: 1, place: 'nanvai', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
      'مرغ': { name: 'مرغ', unit: 'کیلو', qty: 1, place: 'nanvai', suggest: false, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
      'شیر': { name: 'شیر', unit: 'لیتر', qty: 1, place: 'super', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
      'زعفران': { name: 'زعفران', unit: 'عدد', qty: 1, place: 'meydan', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
    },
    list: [{ id: 1, key: 'سنگک', place: 'super', qs: [[2, 'عدد']] }],
  };
  const s = migrate(v1);
  assert.equal(s.items['سنگک'].place, 'super');
  assert.equal(placeOf(s, 'سنگک'), 'super');
  assert.equal(s.items['بربری'].place, null);
  assert.equal(placeOf(s, 'بربری'), 'nanvai');
  assert.equal(s.items['مرغ'].place, 'nanvai');
  assert.equal(placeOf(s, 'مرغ'), 'nanvai');
  assert.equal(s.items['شیر'].place, null);
  assert.equal(placeOf(s, 'شیر'), 'super');
  assert.equal(s.items['زعفران'].place, 'meydan');
  assert.equal(placeOf(s, 'زعفران'), 'meydan');
});

test('loading v1 data writes the migrated v2 state back to storage', () => {
  const storage = memory();
  storage.setItem('smart-shopping-list:v1', JSON.stringify({
    items: {
      'سنگک': { name: 'سنگک', unit: 'عدد', qty: 2, place: 'super', suggest: true, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
      'مرغ': { name: 'مرغ', unit: 'کیلو', qty: 1, place: 'super', suggest: false, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 },
    },
    list: [],
  }));
  const s = load(storage);
  const stored = JSON.parse(storage.getItem('smart-shopping-list:v1'));
  assert.equal(s.version, SCHEMA);
  assert.equal(stored.version, SCHEMA);
  assert.equal(stored.items['سنگک'].place, 'super');
  assert.equal(stored.items['مرغ'].place, null);
  assert.equal(placeOf(s, 'سنگک'), 'super');
  assert.equal(placeOf(s, 'مرغ'), 'ghassabi');
  const empty = memory();
  load(empty);
  assert.equal(empty.getItem('smart-shopping-list:v1'), null);
});
