import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const statics = file => [...readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8').matchAll(/^import .* from '\.\/([\w-]+\.js)';$/gm)].map(m => m[1]);
function graph(entry) {
  const seen = new Set();
  const walk = f => { if (seen.has(f)) return; seen.add(f); statics(f).forEach(walk); };
  walk(entry);
  return seen;
}

test('parsing, dishes, sharing, QR, voice and the side pane load only when used', () => {
  const first = graph('app.js');
  for (const lazy of ['parse.js', 'dishes.js', 'share.js', 'sync.js', 'voice.js', 'side.js', 'history.js', 'weekly.js']) assert.ok(!first.has(lazy), lazy);
});
