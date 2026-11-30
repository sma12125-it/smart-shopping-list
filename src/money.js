import { round } from './num.js';
import { parsePrice } from './amount.js';
import { priceOf } from './store.js';

export const WARN_RISE = 15;
export const BUDGET_LINES = [80, 100];
const PRICES_KEPT = 12;
const DAY = 864e5;

// Records a per-unit price. Warns once, here, when it is at least 15% above the previous price in the same unit.
export function setPrice(rec, v, unit, now) {
  const prev = (rec.prices ?? []).findLast(p => p.u === unit);
  const prices = [...(rec.prices ?? []), { v, u: unit, t: now }].slice(-PRICES_KEPT);
  const warn = prev && v * 100 >= prev.v * (100 + WARN_RISE) ? { from: prev.v, to: v, pct: Math.round(((v - prev.v) / prev.v) * 100) } : null;
  return { rec: { ...rec, prices }, warn };
}

// Cost of one list row or purchase at a per-unit price; null unless every quantity is in that unit.
export function cost(qs, price) {
  if (!price || !qs?.length || qs.some(([, u]) => u !== price.u)) return null;
  return round(qs.reduce((sum, [q]) => sum + q * price.v, 0), 0);
}

export function estimate(list, items) {
  let total = 0, priced = 0;
  for (const row of list) {
    const c = cost(row.qs, priceOf(items[row.key]));
    if (c === null) continue;
    total += c;
    priced++;
  }
  return { total, priced, count: list.length };
}

const persian = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });

export function jalali(t) {
  const p = Object.fromEntries(persian.formatToParts(new Date(t)).filter(x => x.type !== 'literal').map(x => [x.type, Number.parseInt(x.value, 10)]));
  return { y: p.year, m: p.month, d: p.day };
}

export const monthIndex = t => {
  const { y, m } = jalali(t);
  return y * 12 + m - 1;
};

// Spend per Jalali month from each purchase's price at tick time, with how many purchases it covers.
export function spendByMonth(history, now, months = 6) {
  const last = monthIndex(now);
  const out = Array.from({ length: months }, (_, i) => {
    const idx = last - months + 1 + i;
    return { y: Math.floor(idx / 12), m: (idx % 12) + 1, total: 0, priced: 0, count: 0 };
  });
  for (const h of history) {
    const slot = out[monthIndex(h.t) - last + months - 1];
    if (!slot) continue;
    slot.count++;
    const c = cost(h.qs, h.price);
    if (c === null) continue;
    slot.total += c;
    slot.priced++;
  }
  return out;
}

export function budgetState(spent, budget) {
  if (!(budget > 0)) return null;
  const pct = Math.round((spent / budget) * 100);
  return { pct, line: BUDGET_LINES.findLast(l => pct >= l) ?? 0 };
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

// The current month's pace carried to its last day, once there is enough of it to go on:
// at least PROJECT_MIN_DAYS days in and PROJECT_MIN_PRICED priced purchases; otherwise null («تا امروز»).
export const PROJECT_MIN_DAYS = 7;
export const PROJECT_MIN_PRICED = 3;

export function monthLength(now) {
  const { m, d } = jalali(now);
  let left = 0;
  while (jalali(now + (left + 1) * DAY).m === m) left++;
  return d + left;
}

export function projectMonth(cur, now) {
  const { d } = jalali(now);
  if (d < PROJECT_MIN_DAYS || cur.priced < PROJECT_MIN_PRICED) return null;
  return Math.round((cur.total / d) * monthLength(now));
}
