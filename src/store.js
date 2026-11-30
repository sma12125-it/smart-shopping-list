import { BASE_PLACES, CATALOG, CUSTOM, CUSTOM_SYMBOLS, addQty, normalize } from './catalog.js';
import { MERGE_WINDOW, accept, enable, purchase, reject } from './suggest.js';

const KEY = 'smart-shopping-list:v1';
const LOG_LIMIT = 30;
const TIMINGS_LIMIT = 200;
export const SCHEMA = 2;
export const PLACE_NAME_MAX = 18;

export const blank = () => ({
  version: SCHEMA,
  list: [],
  items: {},
  places: [],
  log: [],
  stats: { added: 0, fromSuggestion: 0, accepted: 0, rejected: 0, addMs: [] },
  nid: 1,
});

const catalogByKey = new Map(CATALOG.map(c => [normalize(c.name), c]));

// v1 always stored a place, relative to the v1 catalog. Meat later moved to قصابی;
// everything else kept the same id. Unknown items defaulted to سوپر.
const V1_PLACE = { 'مرغ': 'super', 'گوشت چرخ‌کرده': 'super', 'گوشت گوسفندی': 'super' };
const v1Place = key => V1_PLACE[key] ?? catalogByKey.get(key)?.place ?? CUSTOM.place;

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

export function migrate(data) {
  if (!data || typeof data !== 'object') return blank();
  const current = (data.version ?? 1) < 2 ? fromV1(data) : data;
  return { ...blank(), ...current };
}

export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return blank();
    const data = JSON.parse(raw);
    const s = migrate(data);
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
  return catalogByKey.get(key)?.place ?? CUSTOM.place;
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

function record(s, name) {
  const key = normalize(name);
  if (s.items[key]) return { key, rec: s.items[key], isNew: false };
  const c = catalogByKey.get(key) ?? CUSTOM;
  const rec = { name: c.name ?? name, unit: c.unit, qty: c.qty, place: null, suggest: c.suggest, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 };
  s.items[key] = rec;
  return { key, rec, isNew: true };
}

export function add(s, { name, qty, unit, place }, { fromSuggestion = false, ms, counted = true } = {}) {
  const { key, rec, isNew } = record(s, name);
  if (place) setPlace(s, key, place);
  const q = qty ?? rec.qty;
  const u = unit ?? rec.unit;
  const existing = s.list.find(i => i.key === key);
  if (existing) existing.qs = addQty(existing.qs, q, u);
  else s.list.push({ id: s.nid++, key, qs: [[q, u]] });
  if (counted) s.stats.added++;
  if (fromSuggestion) s.stats.fromSuggestion++;
  if (ms > 0) s.stats.addMs = [...s.stats.addMs, Math.round(ms)].slice(-TIMINGS_LIMIT);
  return { key, rec, isNew, merged: !!existing, id: existing?.id ?? s.nid - 1 };
}

export function check(s, id, now) {
  const item = s.list.find(i => i.id === id);
  if (!item) return;
  const rec = s.items[item.key];
  s.list = s.list.filter(i => i !== item);
  s.log = [{ key: item.key, qs: item.qs, t: now, rejects: rec.rejects }, ...s.log].slice(0, LOG_LIMIT);
  s.items[item.key] = purchase(rec, now);
}

// Bringing back something ticked under 12 hours ago undoes that tick, including its reset of the
// rejection streak; older ticks stay as history. Either way it is not a new addition.
export function restore(s, index, now) {
  const [entry] = s.log.splice(index, 1);
  if (!entry) return;
  const rec = s.items[entry.key];
  if (now - entry.t < MERGE_WINDOW) {
    rec.ticks = rec.ticks.filter(t => t !== entry.t);
    rec.rejects = entry.rejects ?? rec.rejects;
  }
  for (const [qty, unit] of entry.qs) add(s, { name: rec.name, qty, unit }, { counted: false });
}

export function remove(s, id) {
  s.list = s.list.filter(i => i.id !== id);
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
