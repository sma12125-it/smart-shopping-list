// Undo, loaded when the first «برگردان» is pressed.
import { stamp } from './store.js';

export function revert(s, patch) {
  for (const [k, p] of Object.entries(patch)) {
    if (p.keys) {
      for (const [sub, q] of Object.entries(p.keys)) {
        if ('d' in q) s[k][sub] -= q.d;
        else if ('v' in q) s[k][sub] = structuredClone(q.v);
        else delete s[k][sub];
      }
    } else if (p.add) {
      for (const x of p.add) {
        const j = JSON.stringify(x), i = s[k].findLastIndex(y => (x?.id !== undefined ? y?.id === x.id : JSON.stringify(y) === j));
        if (i >= 0) s[k].splice(i, 1);
      }
      for (const [i, x] of p.del) s[k].splice(Math.min(i, s[k].length), 0, structuredClone(x));
    } else if ('at' in p) {
      s[k].splice(p.at, p.n, ...structuredClone(p.was));
    } else if ('v' in p) {
      s[k] = structuredClone(p.v);
    } else {
      delete s[k];
    }
  }
}

// What an action touched, for deciding which later actions must be undone with it: per item for items,
// tombs and rows that carry a key (list, log, history), per field otherwise. Deltas never conflict.
const PER_ITEM = ['items', 'tombs'];
const row = (k, x) => (x && typeof x === 'object' && typeof x.key === 'string' ? `item:${x.key}` : k);
export const paths = patch => Object.entries(patch).flatMap(([k, p]) => {
  if (p.keys) return Object.entries(p.keys).filter(([, q]) => !('d' in q)).map(([sub]) => (PER_ITEM.includes(k) ? `item:${sub}` : `${k}.${sub}`));
  if (p.add) return [...p.add, ...p.del.map(d => d[1])].map(x => row(k, x));
  return [k];
});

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

const listShape = s => new Map(s.list.map(r => [r.key, JSON.stringify(r.qs)]));

// Undoes an action and any later one that touched the same data. For sharing, what the undo changed
// on the list is a new edit, so it gets fresh stamps (and a tombstone where a row disappears).
export function undo(s, id, now = Date.now()) {
  const picked = chain(s.undo, id);
  const before = listShape(s);
  for (const e of picked) revert(s, e.patch);
  // An undone card still counts as a card shown; only cardsUndone moves.
  s.stats.cards += picked.reduce((n, e) => n + (e.patch.stats?.keys.cards?.d ?? 0), 0);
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
