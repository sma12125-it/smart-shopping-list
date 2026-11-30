import { DAY, interval, purchases } from './suggest.js';
import { WARN_RISE, cost, jalali, monthIndex } from './money.js';
import { toFa } from './num.js';
import { short } from './fmt.js';

export const MIN_DAYS_OF_DATA = 14;
export const MIN_WEEK_PURCHASES = 4;
const GAP_RATIO = 1.5;
const GAP_MIN_DAYS = 2;

// The sentence covers the seven days before the latest Saturday 00:00 («هفتهٔ پیش») and stays the same all week.
export function weekOf(now) {
  const d = new Date(now);
  const sat = d.getDate() - ((d.getDay() + 1) % 7);
  return { start: new Date(d.getFullYear(), d.getMonth(), sat - 7).getTime(), end: new Date(d.getFullYear(), d.getMonth(), sat).getTime() };
}

function priceRise(items, start, end) {
  let best = null;
  for (const rec of Object.values(items)) {
    const prices = rec.prices ?? [];
    prices.forEach((p, i) => {
      if (p.t < start || p.t >= end) return;
      const prev = prices.slice(0, i).findLast(q => q.u === p.u);
      if (!prev || p.v * 100 < prev.v * (100 + WARN_RISE)) return;
      const pct = Math.round(((p.v - prev.v) / prev.v) * 100);
      if (!best || pct > best.pct || (pct === best.pct && rec.name < best.name)) best = { name: rec.name, unit: p.u, from: prev, to: p, pct };
    });
  }
  return best && {
    kind: 'price',
    text: `${best.name} هفتهٔ پیش ${toFa(best.pct)}٪ گران‌تر شد: ${short(best.from.v)} ← ${short(best.to.v)} تومان.`,
    sources: [best],
  };
}

function gapChange(items, start, end) {
  let best = null;
  for (const rec of Object.values(items)) {
    const all = purchases(rec.ticks);
    for (const p of all.filter(t => t >= start && t < end)) {
      const before = all.filter(t => t < p);
      if (before.length < 3) continue;
      const M = interval({ ticks: before });
      const gap = (p - before.at(-1)) / DAY;
      const score = Math.max(gap / M, M / gap);
      if (score < GAP_RATIO || Math.abs(gap - M) < GAP_MIN_DAYS) continue;
      if (!best || score > best.score) best = { name: rec.name, gap: Math.round(gap), M: Math.round(M), score, purchases: [...before.slice(-5), p] };
    }
  }
  return best && {
    kind: 'interval',
    text: `هفتهٔ پیش ${best.name} را بعد از ${toFa(best.gap)} روز خریدی؛ معمولاً هر ${toFa(best.M)} روز.`,
    sources: [{ name: best.name, gap: best.gap, M: best.M, purchases: best.purchases }],
  };
}

function monthSpend(history, end) {
  const day = jalali(end - 1).d;
  const month = monthIndex(end - 1);
  const sum = idx => {
    const out = { total: 0, priced: 0, count: 0 };
    for (const h of history) {
      if (h.t >= end || monthIndex(h.t) !== idx || jalali(h.t).d > day) continue;
      out.count++;
      const c = cost(h.qs, h.price);
      if (c !== null) { out.total += c; out.priced++; }
    }
    return out;
  };
  const now = sum(month), prev = sum(month - 1);
  if (!now.priced || !prev.priced) return null;
  return {
    kind: 'spend',
    text: `خرج این ماه تا آخر هفتهٔ پیش ${short(now.total)} تومان بود؛ ماه قبل تا همین روز ${short(prev.total)}.`,
    sources: [{ day, month: now, previous: prev }],
  };
}

// One sentence from real data, or null: price rise, then a changed buying gap, then spend against last month.
export function weekly(history, items, now) {
  const { start, end } = weekOf(now);
  const first = Math.min(...history.map(h => h.t));
  const count = history.filter(h => h.t >= start && h.t < end).length;
  if (!history.length || first > end - MIN_DAYS_OF_DATA * DAY || count < MIN_WEEK_PURCHASES) return null;
  const s = priceRise(items, start, end) ?? gapChange(items, start, end) ?? monthSpend(history, end);
  return s && { ...s, start, end, purchases: count };
}
