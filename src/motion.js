// Springs as stiffness/damping/mass, sampled into CSS linear() for WAAPI (docs/v1.1-ui.md, «حرکت»).
export const SPRINGS = {
  check: { k: 600, c: 26, m: 1 },
  gather: { k: 260, c: 30, m: 1 },
  seedX: { k: 170, c: 24, m: 1 },
  seedY: { k: 110, c: 19, m: 1 },
  land: { k: 420, c: 22, m: 1 },
  reflow: { k: 300, c: 32, m: 1 },
  move: { k: 220, c: 26, m: 1 },
  open: { k: 260, c: 24, m: 1 },
  arrive: { k: 120, c: 14, m: 1.2 },
  tray: { k: 380, c: 34, m: 1 },
  press: { k: 500, c: 25, m: 1 },
};

export const FALLBACK_EASING = 'cubic-bezier(.22,1,.36,1)';
const SEED_LIFT = -900;

const curves = new Map();

export function springCurve({ k, c, m }, points = 48) {
  const id = `${k}/${c}/${m}`;
  if (curves.has(id)) return curves.get(id);
  const dt = 1 / 1000;
  let x = 0, v = 0, t = 0;
  const trace = [0];
  while (t < 3 && (Math.abs(1 - x) > 0.0015 || Math.abs(v) > 0.01)) {
    v += ((-k * (x - 1) - c * v) / m) * dt;
    x += v * dt;
    t += dt;
    trace.push(x);
  }
  const stops = Array.from({ length: points + 1 }, (_, i) => +trace[Math.round((i / points) * (trace.length - 1))].toFixed(4));
  stops[points] = 1;
  const curve = { easing: `linear(${stops.join(',')})`, duration: Math.max(120, Math.round(t * 1000)), peak: Math.max(...trace) };
  curves.set(id, curve);
  return curve;
}

const supportsLinear = () => globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 1)') ?? false;
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function timing(name) {
  const { easing, duration } = springCurve(SPRINGS[name]);
  return { duration, easing: supportsLinear() ? easing : FALLBACK_EASING };
}

// Reduced motion: drop every transform; only a 150ms ease-out fade towards the final opacity.
export function reducedFrames(frames) {
  const end = frames.at(-1).opacity ?? 1;
  return [{ opacity: frames[0].opacity ?? end }, { opacity: end }];
}

export function anim(el, frames, name, extra = {}) {
  if (reducedMotion()) {
    return el.animate(reducedFrames(frames), { duration: 150, easing: 'ease-out', fill: extra.fill ?? 'none' });
  }
  return el.animate(frames, { ...timing(name), fill: 'both', ...extra });
}

// Live 2D spring for the seed's arc: a quick lift, then x and y settle on different springs.
export function flySeed(from, to, onFrame) {
  return new Promise(done => {
    const axes = {
      x: { ...SPRINGS.seedX, p: from.x, v: 0, t: to.x },
      y: { ...SPRINGS.seedY, p: from.y, v: SEED_LIFT, t: to.y },
    };
    let last = performance.now();
    const frame = now => {
      const dt = Math.min(32, now - last) / 1000;
      last = now;
      let settled = true;
      for (const a of Object.values(axes)) {
        for (let i = 0; i < 4; i++) {
          a.v += ((-a.k * (a.p - a.t) - a.c * a.v) / a.m) * (dt / 4);
          a.p += a.v * (dt / 4);
        }
        if (Math.abs(a.p - a.t) > 0.4 || Math.abs(a.v) > 8) settled = false;
      }
      onFrame(axes.x.p, axes.y.p, Math.min(1, Math.abs(axes.y.p - from.y) / Math.max(1, Math.abs(to.y - from.y))));
      if (settled) done(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
