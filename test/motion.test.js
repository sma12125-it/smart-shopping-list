import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPRINGS, Spring, curve, reducedFrames } from '../src/motion.js';

const SPEC_MS = { state: 655, amp: 1021, drop: 702, pane: 480, sheet: 401, fly: 651, pool: 819 };

test('spring durations match the v2 spec table within 10ms', () => {
  for (const [name, ms] of Object.entries(SPEC_MS)) assert.ok(Math.abs(curve(name).duration - ms) <= 10, `${name}: ${curve(name).duration}`);
});

test('curves are linear() easings from 0 to 1', () => {
  const stops = curve('sheet').easing.slice(7, -1).split(',').map(Number);
  assert.equal(stops[0], 0);
  assert.equal(stops.at(-1), 1);
  assert.equal(stops.length, 41);
  assert.ok(stops.every(Number.isFinite));
});

test('only the wave spring overshoots noticeably', () => {
  for (const name of Object.keys(SPRINGS)) if (name !== 'amp') assert.ok(curve(name).peak < 1.15, name);
});

test('a live spring settles on its target', () => {
  const s = new Spring(0, 'pool');
  s.t = 100;
  for (let i = 0; i < 120; i++) s.step(1 / 60);
  assert.ok(s.rest);
  assert.ok(Math.abs(s.p - 100) < 0.01);
});

test('reduced-motion frames hold the end transform and only fade', () => {
  const frames = reducedFrames([{ opacity: 0, transform: 'translateY(6px) scale(.94)' }, { opacity: 1, transform: 'none' }]);
  assert.deepEqual(frames, [{ transform: 'none', opacity: 0 }, { transform: 'none', opacity: 1 }]);
  const sheet = reducedFrames([{ transform: 'translate(-50%,105%)' }, { transform: 'translate(-50%,0)' }]);
  assert.ok(sheet.every(f => f.transform === 'translate(-50%,0)'));
});
