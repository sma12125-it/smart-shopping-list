export const UNDO_LIMIT = 20;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Array changes as values added and values removed (with their old index), so undoing one action still
// works after later actions moved things around in the same array.
function arrayDiff(before, after) {
  const left = new Map();
  before.forEach((x, i) => { const j = JSON.stringify(x); left.set(j, [...(left.get(j) ?? []), i]); });
  const add = after.filter(x => left.get(JSON.stringify(x))?.shift() === undefined);
  const del = [...left.values()].flat().sort((a, b) => a - b).map(i => [i, before[i]]);
  return add.length || del.length ? { add, del } : null;
}

// Inverse patch from `after` back to `before`. Arrays as in arrayDiff; objects go one key deep;
// numbers inside objects (counters) are stored as deltas so undoing one action leaves later counts alone.
export function diff(before, after, skip = []) {
  const patch = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const b = before[k], a = after[k];
    if (skip.includes(k) || same(a, b)) continue;
    if (Array.isArray(a) && Array.isArray(b)) {
      const d = arrayDiff(b, a);
      if (d) patch[k] = d;
    } else if (isObject(a) && isObject(b)) {
      const keys = {};
      for (const sub of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (same(a[sub], b[sub])) continue;
        keys[sub] = typeof a[sub] === 'number' && typeof b[sub] === 'number' ? { d: a[sub] - b[sub] } : sub in b ? { v: b[sub] } : {};
      }
      patch[k] = { keys };
    } else {
      patch[k] = k in before ? { v: b } : {};
    }
  }
  return patch;
}
