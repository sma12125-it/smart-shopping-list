// Horizontal drag between the three phone pages; a tap or a vertical move is left alone.
export function init(ui) {
  const w = document.querySelector('#world'), { trackX } = ui;
  let s = null;
  w.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.drag) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) { s.drag = true; w.setPointerCapture?.(s.id); }
      else if (Math.abs(dy) > 12) { s = null; return; }
      else return;
    }
    if (ui.RM) return;
    trackX.p = trackX.t = Math.max(-2.15, Math.min(0.15, s.base + dx / w.clientWidth));
    trackX.v = 0;
    ui.wake();
  });
  const end = e => {
    if (!s || e.pointerId !== s.id) return;
    if (s.drag) {
      const dx = e.clientX - s.x, v = dx / Math.max(1, performance.now() - s.t);
      ui.go(-Math.max(-2, Math.min(0, -Math.round(-(s.base + dx / w.clientWidth + v * 0.25)))));
      const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
      w.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => w.removeEventListener('click', stop, { capture: true }), 50);
    }
    s = null;
  };
  w.addEventListener('pointerup', end);
  w.addEventListener('pointercancel', end);
  return down => { s = { ...down, drag: false }; };
}
