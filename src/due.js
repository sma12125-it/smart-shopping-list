import { rejectSuggestion } from './store.js';
import { anim } from './motion.js';

// «فعلاً نه» on a due pill or a list card: the v1 rule (suggest.reject) as one undoable action.
// A pill on the ring drifts 12px toward دَم and fades; one in the row or a card fades.
export function notNow(ui, p, d) {
  if (p.classList.contains('x-out')) return;
  const pill = p.classList.contains('due-p'), orbit = pill && !p.parentElement.classList.contains('strip');
  const { r, id } = ui.act('reject', s => rejectSuggestion(s, d.key, Date.now()), d.n);
  ui.toast(r.suggest ? `باشد، فعلاً ${d.n} را پیشنهاد نمی‌کنم` : `سه بار نه گفتی؛ دیگر ${d.n} را پیشنهاد نمی‌کنم. از برگهٔ قلم برمی‌گردد.`, id);
  const t = ui.poolTarget(), dx = orbit ? t.x - parseFloat(p.style.left) : 0, dy = orbit ? t.y - parseFloat(p.style.top) : 0, k = 12 / (Math.hypot(dx, dy) || 1);
  const next = [p.nextElementSibling, p.previousElementSibling].find(x => x && !x.hidden && x.classList.contains(p.classList[0]))?.querySelector('[data-due],[data-add]');
  p.classList.add('x-out');
  ui.pulse(0.3);
  const at = orbit ? 'translate(-50%,-50%)' : 'none';
  anim(p, [{ opacity: 1, transform: at }, { opacity: 0, transform: ui.RM ? at : `${orbit ? `translate(calc(-50% + ${dx * k}px),calc(-50% + ${dy * k}px))` : ''} scale(.9)` }], 'sheet', ui.RM).finished.then(() => {
    p.remove();
    if (pill) ui.placeDue(true);
    else ui.renderDue();
    ui.listx?.extras();
  });
  (next ?? document.querySelector(pill ? '#voice' : '#pList')).focus();
}
