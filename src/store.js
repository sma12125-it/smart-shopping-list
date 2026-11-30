import { BASE_PLACES, CATALOG, CATALOG_BY_KEY, CUSTOM, CUSTOM_SYMBOLS, addQty, normalize } from './catalog.js';
import { MERGE_WINDOW, accept, alwaysDue, enable, interval, purchase, reject } from './suggest.js';
import { priceOf, setPrice } from './money.js';
import { parsePrice } from './num.js';
import { parse } from './parse.js';
import { UNDO_LIMIT, chain, diff, revert } from './undo.js';
import { TOMB_TTL, decode, encode, merge } from './share.js';

const KEY = 'smart-shopping-list:v1';
const LOG_LIMIT = 30;
export const HISTORY_LIMIT = 5000;
const TIMINGS_LIMIT = 200;
export const SCHEMA = 3;
export const PLACE_NAME_MAX = 18;
export const ALWAYS_WHY = 'اضافه شد چون همیشه را زدی';

export const newDevice = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);

export const blank = (device = newDevice()) => ({
  version: SCHEMA,
  device,
  clock: 0,
  list: [],
  tombs: {},
  items: {},
  places: [],
  log: [],
  history: [],
  budget: null,
  undo: [],
  stats: { added: 0, fromSuggestion: 0, accepted: 0, rejected: 0, addMs: [], fromText: 0, fromDish: 0, cards: 0, cardsUndone: 0 },
  nid: 1,
});

// v1 always stored a place, relative to the v1 catalog. Meat later moved to قصابی;
// everything else kept the same id. Unknown items defaulted to سوپر.
const V1_PLACE = { 'مرغ': 'super', 'گوشت چرخ‌کرده': 'super', 'گوشت گوسفندی': 'super' };
const v1Place = key => V1_PLACE[key] ?? CATALOG_BY_KEY.get(key)?.place ?? CUSTOM.place;

// A stored place is the user's choice only when it differs from that v1 default.
function fromV1(data) {
  const items = Object.fromEntries(Object.entries(data.items ?? {}).map(([key, { place, ...r }]) => {
    const own = place && place !== v1Place(key) ? place : null;
    return [key, { ...r, place: own }];
  }));
  const list = (data.list ?? []).map(({ place, ...row }) => row);
  const { menuSeen, ...rest } = data;
  return { ...rest, items, list, places: [], version: 2 };
}

// v2 → v3: full purchase history rebuilt from every tick (quantities where the 30-entry log still has them),
// rule and price fields, and sharing stamps. Rows already on the list count as changed at migration time.
function fromV2(data, now) {
  const device = data.device ?? newDevice();
  const items = Object.fromEntries(Object.entries(data.items ?? {}).map(([key, r]) => [key, { rule: null, prices: [], autoAt: 0, ...r }]));
  const logged = new Map((data.log ?? []).map(e => [`${e.key}@${e.t}`, e.qs]));
  const history = Object.entries(items)
    .flatMap(([key, r]) => (r.ticks ?? []).map(t => ({ key, name: r.name, qs: logged.get(`${key}@${t}`) ?? null, t, price: null })))
    .sort((a, b) => b.t - a.t)
    .slice(0, HISTORY_LIMIT);
  const list = (data.list ?? []).map(row => ({ ...row, t: now, d: device }));
  const stats = { ...blank(device).stats, ...data.stats };
  return { ...data, version: 3, device, clock: now, items, list, history, stats, tombs: {}, budget: null, undo: [] };
}

export function migrate(data, now = Date.now()) {
  if (!data || typeof data !== 'object') return blank();
  let s = data;
  if ((s.version ?? 1) < 2) s = fromV1(s);
  if (s.version < 3) s = fromV2(s, now);
  return { ...blank(s.device), ...s };
}

export function load(storage = globalThis.localStorage, now = Date.now()) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return blank();
    const data = JSON.parse(raw);
    const s = migrate(data, now);
    for (const [key, tomb] of Object.entries(s.tombs)) if (now - tomb.t > TOMB_TTL) delete s.tombs[key];
    if ((data.version ?? 1) < SCHEMA) save(s, storage);
    return s;
  } catch {
    return blank();
  }
}

export const save = (s, storage = globalThis.localStorage) => storage.setItem(KEY, JSON.stringify(s));

export const allPlaces = s => [...BASE_PLACES, ...s.places];

export const placeById = (s, id) => allPlaces(s).find(p => p.id === id);

// The user's choice wins over the catalog default; an unknown or removed place falls back.
export function placeOf(s, key) {
  const own = s.items[key]?.place;
  if (own && placeById(s, own)) return own;
  return CATALOG_BY_KEY.get(key)?.place ?? CUSTOM.place;
}

export function placeNameTaken(s, name) {
  const n = normalize(name);
  return allPlaces(s).some(p => normalize(p.name) === n);
}

export function addPlace(s, name, sym) {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > PLACE_NAME_MAX || placeNameTaken(s, clean)) return null;
  const place = { id: `c${Date.now().toString(36)}${s.places.length}`, name: clean, sym: CUSTOM_SYMBOLS.includes(sym) ? sym : CUSTOM_SYMBOLS[0] };
  s.places.push(place);
  return place;
}

export function setPlace(s, key, place) {
  if (s.items[key] && placeById(s, place)) s.items[key].place = place;
}

// Autocomplete source: the user's own items ahead of the catalog, each with its effective place.
export function entries(s) {
  const own = Object.entries(s.items).map(([key, r]) => ({ key, name: r.name, unit: r.unit, qty: r.qty }));
  const ownKeys = new Set(own.map(e => e.key));
  const rest = CATALOG.filter(c => !ownKeys.has(normalize(c.name))).map(c => ({ ...c, key: normalize(c.name) }));
  return own.concat(rest).map(e => ({ ...e, place: placeOf(s, e.key) }));
}

const newRecord = (name, c = CATALOG_BY_KEY.get(normalize(name)) ?? CUSTOM) => ({
  name: c.name ?? name, unit: c.unit, qty: c.qty, place: null, suggest: c.suggest, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0, rule: null, prices: [], autoAt: 0,
});

function record(s, name) {
  const key = normalize(name);
  if (s.items[key]) return { key, rec: s.items[key], isNew: false };
  s.items[key] = newRecord(name);
  return { key, rec: s.items[key], isNew: true };
}

// Hybrid clock: never behind wall time, always ahead of anything already seen, so local edits beat merged ones.
function stamp(s, now) {
  s.clock = Math.max(now, s.clock + 1);
  return { t: s.clock, d: s.device };
}

const SOURCES = { text: 'fromText', dish: 'fromDish' };

export function add(s, { name, qty, unit, place }, { fromSuggestion = false, ms, counted = true, source, now = Date.now() } = {}) {
  const { key, rec, isNew } = record(s, name);
  if (place) setPlace(s, key, place);
  const q = qty ?? rec.qty;
  const u = unit ?? rec.unit;
  let row = s.list.find(i => i.key === key);
  const merged = !!row;
  if (row) row.qs = addQty(row.qs, q, u);
  else s.list.push(row = { id: s.nid++, key, qs: [[q, u]] });
  Object.assign(row, stamp(s, now));
  delete s.tombs[key];
  if (counted) s.stats.added++;
  if (fromSuggestion) s.stats.fromSuggestion++;
  if (SOURCES[source]) s.stats[SOURCES[source]]++;
  if (ms > 0) s.stats.addMs = [...s.stats.addMs, Math.round(ms)].slice(-TIMINGS_LIMIT);
  return { key, rec, isNew, merged, id: row.id };
}

export function check(s, id, now) {
  const item = s.list.find(i => i.id === id);
  if (!item) return;
  const rec = s.items[item.key];
  const price = priceOf(rec);
  s.list = s.list.filter(i => i !== item);
  s.log = [{ key: item.key, qs: item.qs, t: now, rejects: rec.rejects }, ...s.log].slice(0, LOG_LIMIT);
  s.history = [{ key: item.key, name: rec.name, qs: item.qs, t: now, price: price && { v: price.v, u: price.u } }, ...s.history].slice(0, HISTORY_LIMIT);
  s.items[item.key] = purchase(rec, now);
  s.tombs[item.key] = { ...stamp(s, now), bought: true };
}

// Bringing back something ticked under 12 hours ago undoes that tick, including its reset of the
// rejection streak and its history entry; older ticks stay as history. Either way it is not a new addition.
export function restore(s, index, now) {
  const [entry] = s.log.splice(index, 1);
  if (!entry) return;
  const rec = s.items[entry.key];
  if (now - entry.t < MERGE_WINDOW) {
    rec.ticks = rec.ticks.filter(t => t !== entry.t);
    rec.rejects = entry.rejects ?? rec.rejects;
    s.history = s.history.filter(h => h.key !== entry.key || h.t !== entry.t);
  }
  for (const [qty, unit] of entry.qs) add(s, { name: rec.name, qty, unit }, { counted: false, now });
}

export function remove(s, id, now = Date.now()) {
  const item = s.list.find(i => i.id === id);
  if (!item) return;
  s.list = s.list.filter(i => i !== item);
  s.tombs[item.key] = stamp(s, now);
}

export function setUsual(s, key, days) {
  s.items[key].usualDays = days;
}

export function toggleSuggest(s, key) {
  const rec = s.items[key];
  s.items[key] = rec.suggest ? { ...rec, suggest: false } : enable(rec);
}

export function acceptSuggestion(s, key) {
  s.items[key] = accept(s.items[key]);
  s.stats.accepted++;
  return add(s, { name: s.items[key].name }, { fromSuggestion: true });
}

export function rejectSuggestion(s, key, now) {
  s.items[key] = reject(s.items[key], now);
  s.stats.rejected++;
  return s.items[key];
}

export const suggestable = s => Object.entries(s.items).map(([key, r]) => ({ ...r, name: key }));

export const lookup = s => key => s.items[key] ?? CATALOG_BY_KEY.get(key);

// Free text → card. Dish rows for «هیچ‌وقت» items are left out and listed in `skipped`.
export function understand(s, text) {
  const card = parse(text, lookup(s));
  for (const dish of card.dishes) {
    dish.skipped = dish.rows.filter(r => s.items[r.key]?.rule === 'never').map(r => r.name);
    dish.rows = dish.rows.filter(r => s.items[r.key]?.rule !== 'never');
  }
  return card;
}

// «انجام بده»: the only way a card changes the list.
export function applyCard(s, rows, { source, now = Date.now() } = {}) {
  s.stats.cards++;
  return rows.filter(r => r.checked).map(r => add(s, { name: r.name, qty: r.qty, unit: r.unit }, { source, now }));
}

export function setRule(s, key, rule) {
  const rec = s.items[key];
  rec.rule = rule === 'always' || rule === 'never' ? rule : null;
  return { ask: rec.rule === 'always' && interval(rec) === null };
}

export function autoAdd(s, now) {
  const inList = new Set(s.list.map(i => i.key));
  return alwaysDue(suggestable(s), { now, inList }).map(({ name: key }) => {
    add(s, { name: s.items[key].name }, { now });
    s.items[key].autoAt = now;
    return { key, name: s.items[key].name, why: ALWAYS_WHY };
  });
}

// Price per unit (the item's unit unless given): a number or text such as «۸۵ هزار». Past purchases keep theirs.
export function price(s, key, input, unit, now) {
  const v = typeof input === 'number' ? input : parsePrice(input);
  if (!(v > 0)) return null;
  const { rec, warn } = setPrice(s.items[key], v, unit ?? s.items[key].unit, now);
  s.items[key] = rec;
  return { v, warn };
}

export function setBudget(s, toman) {
  s.budget = toman > 0 ? Math.round(toman) : null;
}

const UNDO_SKIP = ['undo', 'clock', 'nid', 'device', 'version'];

// Runs one confirmed action and keeps its inverse patch; the last 20 stay undoable.
export function act(s, kind, fn, now = Date.now()) {
  const before = structuredClone({ ...s, undo: null });
  const result = fn(s);
  const patch = diff(before, s, UNDO_SKIP);
  if (Object.keys(patch).length) s.undo = [...s.undo, { id: (s.undo.at(-1)?.id ?? 0) + 1, kind, t: now, patch }].slice(-UNDO_LIMIT);
  return result;
}

const listShape = s => new Map(s.list.map(r => [r.key, JSON.stringify(r.qs)]));

// Undoes an action and any later one that touched the same data. For sharing, what the undo changed
// on the list is a new edit, so it gets fresh stamps (and a tombstone where a row disappears).
export function undo(s, id, now = Date.now()) {
  const picked = chain(s.undo, id);
  const before = listShape(s);
  for (const e of picked) revert(s, e.patch);
  s.undo = s.undo.filter(e => !picked.includes(e));
  const after = listShape(s);
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(key) === after.get(key)) continue;
    const row = s.list.find(r => r.key === key);
    if (row) { Object.assign(row, stamp(s, now)); delete s.tombs[key]; }
    else s.tombs[key] = stamp(s, now);
  }
  s.stats.cardsUndone += picked.filter(e => e.kind === 'card').length;
  return picked.map(e => e.kind);
}

// Only the active list leaves the device: no prices, history or places.
function shared(s) {
  const out = {};
  for (const [key, t] of Object.entries(s.tombs)) out[key] = { gone: true, bought: !!t.bought, t: t.t, d: t.d };
  for (const r of s.list) out[r.key] = { qs: r.qs, t: r.t, d: r.d, name: s.items[r.key]?.name ?? r.key };
  return out;
}

export const shareLink = async (s, base, now) => base + (await encode(shared(s), s.device, now));

// A link → { payload, summary } for the merge card, { stale } when older than tombstones are kept, or null.
export async function readShare(s, fragment, now) {
  const payload = await decode(fragment, now);
  if (!payload) return null;
  if (now - payload.at > TOMB_TTL) return { stale: true };
  return { payload, summary: merge(shared(s), payload.entries).summary };
}

// Merging never ticks anything here: a tick on another device is that device's purchase.
export function applyShare(s, payload) {
  const { entries } = merge(shared(s), payload.entries);
  const ids = new Map(s.list.map(r => [r.key, r.id]));
  s.list = [];
  s.tombs = {};
  for (const [key, e] of Object.entries(entries)) {
    s.clock = Math.max(s.clock, e.t);
    if (e.gone) {
      s.tombs[key] = e.bought ? { t: e.t, d: e.d, bought: true } : { t: e.t, d: e.d };
      continue;
    }
    s.items[key] ??= newRecord(e.name);
    s.list.push({ id: ids.get(key) ?? s.nid++, key, qs: e.qs, t: e.t, d: e.d });
  }
}
