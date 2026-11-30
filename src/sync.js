import { TOMB_TTL, newRecord } from './store.js';
import { decode, encode, merge } from './share.js';

// Only the active list leaves the device: no prices, history or places.
export function shared(s) {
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
