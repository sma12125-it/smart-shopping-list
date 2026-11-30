import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_EASING, SPRINGS, reducedFrames, springCurve, timing } from '../src/motion.js';

const SPEC_MS = { check: 570, gather: 490, land: 680, reflow: 450, move: 600, open: 550, arrive: 1100, tray: 480, press: 620 };

test('spring durations match the spec table within 10ms', () => {
  for (const [name, ms] of Object.entries(SPEC_MS)) {
    assert.ok(Math.abs(springCurve(SPRINGS[name]).duration - ms) <= 10, `${name}: ${springCurve(SPRINGS[name]).duration}`);
  }
});

test('curves are valid linear() easings that start at 0 and end at 1', () => {
  const { easing } = springCurve(SPRINGS.check);
  const stops = easing.slice(7, -1).split(',').map(Number);
  assert.equal(stops[0], 0);
  assert.equal(stops.at(-1), 1);
  assert.equal(stops.length, 49);
  assert.ok(stops.every(Number.isFinite));
});

test('overshoot stays soft (below 15%)', () => {
  for (const sp of Object.values(SPRINGS)) assert.ok(springCurve(sp).peak < 1.15);
});

test('without linear() support the timing falls back to a cubic-bezier', () => {
  assert.equal(timing('tray').easing, FALLBACK_EASING);
  assert.equal(timing('tray').duration, springCurve(SPRINGS.tray).duration);
});

test('reduced-motion keyframes keep only opacity and drop every transform', () => {
  const frames = reducedFrames([
    { opacity: 1, transform: 'translate(-50%,120%) scale(1.03)' },
    { opacity: 0, transform: 'translateY(10px)' },
  ]);
  assert.deepEqual(frames, [{ opacity: 1 }, { opacity: 0 }]);
  assert.ok(frames.every(f => !('transform' in f) && !('translate' in f)));
  assert.deepEqual(reducedFrames([{ transform: 'translateX(-12px)' }, { transform: 'none' }]), [{ opacity: 1 }, { opacity: 1 }]);
});
