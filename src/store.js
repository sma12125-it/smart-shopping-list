import { CATALOG, CUSTOM, addQty, normalize } from './catalog.js';
import { MERGE_WINDOW, accept, enable, purchase, reject } from './suggest.js';

const KEY = 'smart-shopping-list:v1';
const LOG_LIMIT = 30;
const TIMINGS_LIMIT = 200;

export const blank = () => ({
  list: [],
  items: {},
  log: [],
  stats: { added: 0, fromSuggestion: 0, accepted: 0, rejected: 0, addMs: [] },
  nid: 1,
  menuSeen: false,
});

export function load(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    return saved ? { ...blank(), ...saved } : blank();
  } catch {
    return blank();
  }
}

export const save = (s, storage = globalThis.localStorage) => storage.setItem(KEY, JSON.stringify(s));

const catalogByKey = new Map(CATALOG.map(c => [normalize(c.name), c]));

// Autocomplete source: the user's own items (with their place and unit) ahead of the catalog.
export function entries(s) {
  const own = Object.entries(s.items).map(([key, r]) => ({ key, name: r.name, unit: r.unit, qty: r.qty, place: r.place }));
  const ownKeys = new Set(own.map(e => e.key));
  return own.concat(CATALOG.filter(c => !ownKeys.has(normalize(c.name))));
}

function record(s, name) {
  const key = normalize(name);
  if (s.items[key]) return { key, rec: s.items[key], isNew: false };
  const c = catalogByKey.get(key) ?? CUSTOM;
  const rec = { name: c.name ?? name, unit: c.unit, qty: c.qty, place: c.place, suggest: c.suggest, ticks: [], usualDays: null, rejects: 0, snoozeUntil: 0 };
  s.items[key] = rec;
  return { key, rec, isNew: true };
}

export function add(s, { name, qty, unit, place }, { fromSuggestion = false, ms, counted = true } = {}) {
  const { key, rec, isNew } = record(s, name);
  if (place && isNew) rec.place = place;
  const q = qty ?? rec.qty;
  const u = unit ?? rec.unit;
  const existing = s.list.find(i => i.key === key);
  if (existing) existing.qs = addQty(existing.qs, q, u);
  else s.list.push({ id: s.nid++, key, place: rec.place, qs: [[q, u]] });
  if (counted) s.stats.added++;
  if (fromSuggestion) s.stats.fromSuggestion++;
  if (ms > 0) s.stats.addMs = [...s.stats.addMs, Math.round(ms)].slice(-TIMINGS_LIMIT);
  return { key, rec, isNew, merged: !!existing, id: existing?.id ?? s.nid - 1 };
}

export function check(s, id, now) {
  const item = s.list.find(i => i.id === id);
  if (!item) return;
  s.list = s.list.filter(i => i !== item);
  s.items[item.key] = purchase(s.items[item.key], now);
  s.log = [{ key: item.key, qs: item.qs, t: now }, ...s.log].slice(0, LOG_LIMIT);
}

// Bringing back something ticked under 12 hours ago undoes that tick; older ticks stay as history.
// It is not a new addition, so the success counters stay untouched.
export function restore(s, index, now) {
  const [entry] = s.log.splice(index, 1);
  if (!entry) return;
  const rec = s.items[entry.key];
  if (now - entry.t < MERGE_WINDOW) rec.ticks = rec.ticks.filter(t => t !== entry.t);
  for (const [qty, unit] of entry.qs) add(s, { name: rec.name, qty, unit }, { counted: false });
}

export function remove(s, id) {
  s.list = s.list.filter(i => i.id !== id);
}

export function setPlace(s, id, place) {
  const item = s.list.find(i => i.id === id);
  if (!item) return;
  item.place = place;
  s.items[item.key].place = place;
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
