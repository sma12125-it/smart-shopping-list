import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PREFIX, decode, encode, merge, qr } from '../src/share.js';
import { TOMB_TTL, add, blank, check, remove } from '../src/store.js';
import { price } from '../src/money.js';
import { applyShare, readShare, shareLink } from '../src/sync.js';
import { CATALOG } from '../src/catalog.js';

const T = Date.UTC(2026, 10, 1);
const BASE = 'https://sma12125-it.github.io/smart-shopping-list/';
const fragment = link => link.slice(link.indexOf('#'));
const view = s => s.list.map(r => [r.key, r.qs]);

async function open(s, link, now) {
  const r = await readShare(s, fragment(link), now);
  if (r?.payload) applyShare(s, r.payload);
  return r;
}

test('a list round-trips through the # fragment', async () => {
  const entries = { شیر: { qs: [[2, 'لیتر']], t: T - 5, d: 'aa', name: 'شیر' }, 'نان تست': { gone: true, bought: true, t: T - 9, d: 'bb' } };
  const f = await encode(entries, 'aa', T);
  assert.ok(f.startsWith(PREFIX));
  assert.match(f.slice(PREFIX.length), /^[\w-]+$/);
  assert.deepEqual((await decode(f, T)).entries, entries);
});

test('compact: 30 catalog items fit a phone-scannable QR; a huge list is link only', async () => {
  const s = blank();
  CATALOG.slice(0, 30).forEach((c, i) => add(s, { name: c.name, qty: (i % 4) + 1 }, { now: T + i * 6e4 }));
  const link = await shareLink(s, BASE, T + 3600e3);
  assert.ok(link.length < 1000, `${link.length}`);
  assert.ok((await qr(link)).length <= 117);
  const big = 'x'.repeat(3000);
  assert.equal(await qr(BASE + PREFIX + big), null);
});

test('merge is a union with the newer edit winning; ties break on device id', () => {
  const a = { شیر: { qs: [[1, 'لیتر']], t: 5, d: 'a', name: 'شیر' }, ماست: { qs: [[1, 'سطل']], t: 1, d: 'a', name: 'ماست' } };
  const b = { شیر: { qs: [[3, 'لیتر']], t: 9, d: 'b', name: 'شیر' }, پنیر: { qs: [[1, 'بسته']], t: 2, d: 'b', name: 'پنیر' } };
  const { entries, summary } = merge(a, b);
  assert.deepEqual(entries.شیر.qs, [[3, 'لیتر']]);
  assert.deepEqual(Object.keys(entries).sort(), ['شیر', 'ماست', 'پنیر'].sort());
  assert.deepEqual(summary.added.map(x => x.key), ['پنیر']);
  assert.deepEqual(summary.changed, [{ key: 'شیر', name: 'شیر', from: [[1, 'لیتر']], to: [[3, 'لیتر']] }]);
  const tie = { شیر: { qs: [[7, 'لیتر']], t: 5, d: 'z', name: 'شیر' } };
  assert.deepEqual(merge(a, tie).entries.شیر.d, 'z');
  assert.deepEqual(merge(tie, a).entries.شیر.d, 'z');
});

test('merge is commutative, associative and idempotent', () => {
  const x = { a: { qs: [[1, 'عدد']], t: 3, d: 'x', name: 'a' }, b: { gone: true, t: 4, d: 'x' } };
  const y = { a: { gone: true, t: 3, d: 'x' }, b: { qs: [[2, 'عدد']], t: 4, d: 'y', name: 'b' }, c: { qs: [[1, 'عدد']], t: 1, d: 'y', name: 'c' } };
  const z = { c: { gone: true, bought: true, t: 2, d: 'z' } };
  const m = (p, q) => merge(p, q).entries;
  const sorted = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
  assert.equal(sorted(m(x, y)), sorted(m(y, x)));
  assert.equal(sorted(m(m(x, y), z)), sorted(m(x, m(y, z))));
  assert.equal(sorted(m(m(x, y), y)), sorted(m(x, y)));
  assert.equal(m(x, y).a.gone, true);
});

test('opening the same link twice changes nothing the second time', async () => {
  const a = blank(), b = blank();
  add(a, { name: 'شیر', qty: 2 }, { now: T });
  add(a, { name: 'زعفران', qty: 1, unit: 'گرم' }, { now: T + 1 });
  add(b, { name: 'ماست' }, { now: T + 2 });
  const link = await shareLink(a, BASE, T + 10);
  const first = await open(b, link, T + 20);
  assert.deepEqual(first.summary.added.map(x => x.name), ['شیر', 'زعفران']);
  const once = structuredClone(b);
  const second = await open(b, link, T + 30);
  assert.deepEqual(second.summary, { added: [], changed: [], removed: [] });
  assert.deepEqual(b, once);
  assert.deepEqual(view(b), [['ماست', [[1, 'سطل']]], ['شیر', [[2, 'لیتر']]], ['زعفران', [[1, 'گرم']]]]);
  assert.equal(b.items['زعفران'].name, 'زعفران');
});

test('a deletion on A stays deleted on B, also when an older link turns up later', async () => {
  const a = blank(), b = blank();
  const milk = add(a, { name: 'شیر' }, { now: T }).id;
  add(a, { name: 'نان تست' }, { now: T + 1 });
  const old = await shareLink(a, BASE, T + 2);
  await open(b, old, T + 3);
  remove(a, milk, T + 4);
  await open(b, await shareLink(a, BASE, T + 5), T + 6);
  assert.deepEqual(view(b).map(([k]) => k), ['نان تست']);
  await open(b, old, T + 7);
  await open(a, await shareLink(b, BASE, T + 8), T + 9);
  assert.deepEqual(view(a).map(([k]) => k), ['نان تست']);
  assert.deepEqual(view(b).map(([k]) => k), ['نان تست']);
});

test('a stale link never rolls back a newer local edit; quantities are replaced, not added', async () => {
  const a = blank(), b = blank();
  add(a, { name: 'شیر', qty: 1 }, { now: T });
  const old = await shareLink(a, BASE, T + 1);
  await open(b, old, T + 2);
  add(b, { name: 'شیر', qty: 2 }, { now: T + 3 });
  await open(b, old, T + 4);
  assert.deepEqual(view(b), [['شیر', [[3, 'لیتر']]]]);
  await open(a, await shareLink(b, BASE, T + 5), T + 6);
  assert.deepEqual(view(a), [['شیر', [[3, 'لیتر']]]]);
});

test('a tick on the other device removes the row here but is not learned twice', async () => {
  const a = blank(), b = blank();
  add(a, { name: 'شیر' }, { now: T });
  await open(b, await shareLink(a, BASE, T + 1), T + 2);
  check(b, b.list[0].id, T + 3);
  const r = await open(a, await shareLink(b, BASE, T + 4), T + 5);
  assert.deepEqual(r.summary.removed, [{ key: 'شیر', name: 'شیر', bought: true }]);
  assert.deepEqual(a.list, []);
  assert.deepEqual(a.items['شیر'].ticks, []);
  assert.deepEqual(a.history, []);
  assert.equal(b.items['شیر'].ticks.length, 1);
});

test('only the active list leaves the device: no prices, history or places', async () => {
  const s = blank();
  const { id, key } = add(s, { name: 'برنج' }, { now: T });
  price(s, key, 640000, undefined, T);
  check(s, id, T + 1);
  add(s, { name: 'شیر', place: 'meydan' }, { now: T + 2 });
  const f = fragment(await shareLink(s, BASE, T + 3));
  const { entries } = await decode(f, T + 3);
  assert.deepEqual(entries, { برنج: { gone: true, bought: true, t: T + 1, d: s.device }, شیر: { qs: [[1, 'لیتر']], t: T + 2, d: s.device, name: 'شیر' } });
});

test('broken, future-dated and too-old links', async () => {
  const s = blank();
  assert.equal(await readShare(s, '#s=not-a-list', T), null);
  assert.equal(await readShare(s, '#other', T), null);
  const future = await encode({ شیر: { qs: [[1, 'لیتر']], t: T + 3 * 864e5, d: 'x', name: 'شیر' } }, 'x', T + 3 * 864e5);
  assert.deepEqual((await decode(future, T)).entries, {});
  const old = await encode({ شیر: { qs: [[1, 'لیتر']], t: T, d: 'x', name: 'شیر' } }, 'x', T);
  assert.deepEqual(await readShare(s, old, T + TOMB_TTL + 1), { stale: true });
});

test('sharing makes no network request', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = () => assert.fail('network');
  try {
    const s = blank();
    add(s, { name: 'شیر' }, { now: T });
    const link = await shareLink(s, BASE, T + 1);
    await open(blank(), link, T + 2);
    await qr(link);
  } finally {
    globalThis.fetch = real;
  }
});
