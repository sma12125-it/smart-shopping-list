export const DAY = 864e5;
export const MERGE_WINDOW = 12 * 36e5;
export const MIN_PURCHASES = 3;
export const RECENT = 5;
export const DUE_AT = 0.8;
export const SNOOZE_FOR = 1.5;
export const MAX_REJECTS = 3;
export const MAX_SUGGESTIONS = 5;
const EPSILON = 1e-9;

// A purchase starts at its first tick; ticks within MERGE_WINDOW of that start belong to it.
export function purchases(ticks = []) {
  const out = [];
  for (const t of [...ticks].sort((a, b) => a - b)) {
    if (!out.length || t - out.at(-1) >= MERGE_WINDOW) out.push(t);
  }
  return out;
}

export function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Usual interval M in days: learned from the last 5 purchases once there are 3,
// otherwise the user's answer to «معمولاً هر چند وقت؟», otherwise unknown.
export function interval(item) {
  const p = purchases(item.ticks);
  if (p.length >= MIN_PURCHASES) {
    const recent = p.slice(-RECENT);
    return median(recent.slice(1).map((t, i) => (t - recent[i]) / DAY));
  }
  return item.usualDays > 0 ? item.usualDays : null;
}

function due(item, now) {
  const last = purchases(item.ticks).at(-1);
  const M = interval(item);
  if (last === undefined || !M) return null;
  const days = (now - last) / DAY;
  return days >= DUE_AT * M - EPSILON ? { name: item.name, days, M, lag: days / M, last } : null;
}

// «همیشه» and «هیچ‌وقت» items never become suggestion cards.
export function suggestions(items, { now, inList = new Set() }) {
  const out = [];
  for (const item of items) {
    if (!item.suggest || item.rule || inList.has(item.name) || item.snoozeUntil > now) continue;
    const d = due(item, now);
    if (d) out.push(d);
  }
  return out.sort((a, b) => b.lag - a.lag).slice(0, MAX_SUGGESTIONS);
}

// «همیشه» items that are due go straight onto the list, once per purchase cycle; «فعلاً نه» does not stop them.
export function alwaysDue(items, { now, inList = new Set() }) {
  const out = [];
  for (const item of items) {
    if (item.rule !== 'always' || inList.has(item.name)) continue;
    const d = due(item, now);
    if (d && !(item.autoAt >= d.last)) out.push(d);
  }
  return out;
}

export function reject(item, now) {
  const rejects = (item.rejects ?? 0) + 1;
  return {
    ...item,
    rejects,
    snoozeUntil: now + SNOOZE_FOR * interval(item) * DAY,
    suggest: rejects < MAX_REJECTS,
  };
}

// Rejections only count while consecutive: any real purchase breaks the streak.
export const purchase = (item, now) => ({ ...item, ticks: [...(item.ticks ?? []), now], rejects: 0 });

export const accept = item => ({ ...item, rejects: 0, snoozeUntil: 0 });

export const enable = item => ({ ...item, suggest: true, rejects: 0, snoozeUntil: 0 });
