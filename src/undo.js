export const UNDO_LIMIT = 20;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Inverse patch from `after` back to `before`. Arrays keep only the changed middle; objects go one key deep;
// numbers inside objects (counters) are stored as deltas so undoing one action leaves later counts alone.
export function diff(before, after, skip = []) {
  const patch = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const b = before[k], a = after[k];
    if (skip.includes(k) || same(a, b)) continue;
    if (Array.isArray(a) && Array.isArray(b)) {
      let i = 0, j = 0;
      while (i < a.length && i < b.length && same(a[i], b[i])) i++;
      while (j < a.length - i && j < b.length - i && same(a[a.length - 1 - j], b[b.length - 1 - j])) j++;
      patch[k] = { at: i, n: a.length - i - j, was: b.slice(i, b.length - j) };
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

export function revert(s, patch) {
  for (const [k, p] of Object.entries(patch)) {
    if (p.keys) {
      for (const [sub, q] of Object.entries(p.keys)) {
        if ('d' in q) s[k][sub] -= q.d;
        else if ('v' in q) s[k][sub] = structuredClone(q.v);
        else delete s[k][sub];
      }
    } else if ('at' in p) {
      s[k].splice(p.at, p.n, ...structuredClone(p.was));
    } else if ('v' in p) {
      s[k] = structuredClone(p.v);
    } else {
      delete s[k];
    }
  }
}

// What an action touched, for deciding which later actions must be undone with it. Deltas never conflict.
export const paths = patch => Object.entries(patch).flatMap(([k, p]) => (p.keys ? Object.entries(p.keys).filter(([, q]) => !('d' in q)).map(([sub]) => `${k}.${sub}`) : [k]));

const overlaps = (a, b) => a.some(x => b.some(y => x === y || x.startsWith(`${y}.`) || y.startsWith(`${x}.`)));

// Entries to revert, newest first: the chosen one and every later one that touched the same data.
export function chain(stack, id) {
  const from = stack.findIndex(e => e.id === id);
  if (from < 0) return [];
  const picked = [stack[from]];
  let touched = paths(stack[from].patch);
  for (const e of stack.slice(from + 1)) {
    const p = paths(e.patch);
    if (!overlaps(p, touched)) continue;
    picked.push(e);
    touched = touched.concat(p);
  }
  return picked.reverse();
}
