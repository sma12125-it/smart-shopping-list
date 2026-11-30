import { addQty, normalize } from './catalog.js';

const dayOf = t => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

// A trip is the ticks of one local day, newest first.
export function trips(history) {
  const out = new Map();
  for (const h of [...history].sort((a, b) => b.t - a.t)) {
    const day = dayOf(h.t);
    if (!out.has(day)) out.set(day, []);
    out.get(day).push(h);
  }
  return [...out].map(([day, entries]) => ({ day, entries }));
}

export function search(history, query) {
  const q = normalize(query);
  return q ? trips(history.filter(h => normalize(h.name).includes(q) || h.key.includes(q))) : trips(history);
}

// Card rows for buying again, merged like the list. A group (a whole trip) leaves out «هیچ‌وقت» items;
// an unknown past quantity falls back to the item's usual one.
export function buyAgain(entries, items, { group = false } = {}) {
  const rows = new Map();
  for (const h of entries) {
    const rec = items[h.key];
    if (group && rec?.rule === 'never') continue;
    const qs = h.qs ?? [[rec?.qty ?? 1, rec?.unit ?? 'عدد']];
    const row = rows.get(h.key) ?? { key: h.key, name: rec?.name ?? h.name, qs: [] };
    for (const [q, u] of qs) row.qs = addQty(row.qs, q, u);
    rows.set(h.key, row);
  }
  return [...rows.values()].flatMap(({ key, name, qs }) => qs.map(([qty, unit]) => ({ key, name, qty, unit, known: true, checked: true })));
}
