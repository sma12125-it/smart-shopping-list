import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const src = file => readFileSync(new URL(`../src/${file}`, import.meta.url));
const statics = file => [...src(file).toString().matchAll(/^import .* from '\.\/([\w-]+\.js)';$/gm)].map(m => m[1]);
function graph(entry) {
  const seen = new Set();
  const walk = f => { if (seen.has(f)) return; seen.add(f); statics(f).forEach(walk); };
  walk(entry);
  return seen;
}

const LAZY = ['amount.js', 'ask.js', 'chart.js', 'dishes.js', 'due.js', 'history.js', 'inline.js', 'layer.js', 'listx.js', 'money.js', 'pager.js', 'parse.js', 'share.js', 'sheets.js', 'side.js', 'sync.js', 'tray.js', 'voice.js', 'week.js', 'weekly.js'];
const BUDGET = 24 * 1024;

test('typing, dishes, sharing, QR, merge, chart, sheets, voice and the side pane load only when used', () => {
  const first = graph('app.js');
  for (const lazy of LAZY) assert.ok(!first.has(lazy), lazy);
});

test(`first-load JS stays within ${BUDGET / 1024}KB gzip, unminified`, () => {
  const bytes = [...graph('app.js')].reduce((n, f) => n + gzipSync(src(f), { level: 9 }).length, 0);
  assert.ok(bytes <= BUDGET, `${bytes} > ${BUDGET}`);
});

test('the service worker precaches every module', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js'))) assert.ok(sw.includes(`'src/${f}'`), f);
  assert.ok(sw.includes("'vendor/qrcodegen.js'"));
});
