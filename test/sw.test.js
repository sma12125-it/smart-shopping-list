import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

// sw.js in a sandbox: windows either answer «version?» (2.0.3+ pages) or stay silent (older pages).
function worker({ active, windows }) {
  const on = {}, navigated = [];
  const clients = windows.map(({ url, answers }) => ({
    url,
    postMessage: (msg, [port]) => { if (answers) port.postMessage('page'); },
    navigate: async u => { navigated.push(u); },
  }));
  const self = {
    addEventListener: (t, f) => { on[t] = f; },
    registration: { active },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => clients },
  };
  const caches = { open: async () => ({ addAll: async () => {} }), keys: async () => [] };
  class MessageChannel {
    constructor() {
      this.port1 = { onmessage: null };
      this.port2 = { postMessage: data => this.port1.onmessage?.({ data }) };
    }
  }
  runInNewContext(code, { self, caches, location: { origin: 'http://x' }, Request: class { constructor(u) { this.url = u; } }, MessageChannel, setTimeout, Promise });
  const fire = async t => { let p; on[t]({ waitUntil: x => { p = x; } }); await p; };
  return { fire, navigated, on };
}

test('upgrade: a page that cannot handle the update itself (v1, 2.0.2) is reloaded once; a 2.0.3 page is left alone', async () => {
  const w = worker({ active: {}, windows: [{ url: 'http://x/', answers: false }, { url: 'http://x/#s=abc', answers: true }] });
  await w.fire('install');
  await w.fire('activate');
  await new Promise(r => setTimeout(r, 1700));
  assert.deepEqual(w.navigated, ['http://x/']);
});

test('first install: nothing is reloaded, the pages came from the network', async () => {
  const w = worker({ active: null, windows: [{ url: 'http://x/', answers: false }] });
  await w.fire('install');
  await w.fire('activate');
  await new Promise(r => setTimeout(r, 1700));
  assert.deepEqual(w.navigated, []);
});

test('the worker tells a page its version, the key for the page reload guard', async () => {
  const w = worker({ active: {}, windows: [] });
  const v = await new Promise(r => w.on.message({ data: 'version?', ports: [{ postMessage: r }] }));
  assert.equal(v, code.match(/const VERSION = '([^']+)'/)[1]);
  assert.equal(v, '2.0.3');
});
