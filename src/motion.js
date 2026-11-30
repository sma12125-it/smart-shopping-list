// Springs as stiffness/damping (docs/v2-ui.md, «سه حالت»), live for the water and sampled into CSS linear() for WAAPI.
export const SPRINGS = {
  pane: { k: 320, c: 34 },
  drop: { k: 170, c: 22 },
  grow: { k: 300, c: 26 },
  pool: { k: 140, c: 24 },
  state: { k: 120, c: 20 },
  amp: { k: 260, c: 14 },
  sheet: { k: 380, c: 36 },
  fly: { k: 200, c: 24 },
};

export const REDUCED_MS = 150;

export class Spring {
  constructor(v, name) {
    this.p = this.t = v;
    this.v = 0;
    Object.assign(this, SPRINGS[name]);
  }

  step(dt) {
    for (let i = 0; i < 4; i++) {
      this.v += (-this.k * (this.p - this.t) - this.c * this.v) * (dt / 4);
      this.p += this.v * (dt / 4);
    }
    return this.p;
  }

  get rest() {
    return Math.abs(this.p - this.t) < 0.001 && Math.abs(this.v) < 0.01;
  }
}

const curves = {};

export function curve(name, points = 40) {
  if (curves[name]) return curves[name];
  const { k, c } = SPRINGS[name];
  let x = 0, v = 0, t = 0;
  const trace = [0];
  while (t < 3) {
    for (let i = 0; i < 4; i++) {
      v += (-k * (x - 1) - c * v) * 0.00025;
      x += v * 0.00025;
    }
    t += 0.001;
    trace.push(x);
    if (Math.abs(1 - x) < 0.0015 && Math.abs(v) < 0.01) break;
  }
  const stops = Array.from({ length: points + 1 }, (_, i) => +trace[Math.round((i / points) * (trace.length - 1))].toFixed(4));
  stops[points] = 1;
  return (curves[name] = { easing: `linear(${stops.join(',')})`, duration: Math.round(t * 1000), peak: Math.max(...trace) });
}

// Reduced motion: a still frame at the end state, only opacity moves, never a scale or slide.
export function reducedFrames(frames) {
  const { opacity, ...end } = frames.at(-1);
  const to = opacity ?? 1;
  return [{ ...end, opacity: frames[0].opacity ?? to }, { ...end, opacity: to }];
}

export function anim(el, frames, name, reduced, extra = {}) {
  if (reduced) return el.animate(reducedFrames(frames), { duration: REDUCED_MS, easing: 'linear', fill: 'both', ...extra, delay: 0 });
  const { easing, duration } = curve(name);
  return el.animate(frames, { duration, easing, fill: 'both', ...extra });
}
