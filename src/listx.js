import * as store from './store.js';
import { PLUS, esc } from './fmt.js';

const $ = s => document.querySelector(s);
const SWIPE = 80;
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
let ui;

const nameOf = key => ui.S.items[key]?.name ?? key;

// Suggestion cards in the list: add, or «فعلاً نه» with the same rule as the pills.
function cards() {
  const due = ui.dueList();
  $('#sugg').innerHTML = due.length ? `<h3>وقتش رسیده</h3>${due.map(d => `<div class="srow" data-key="${esc(d.key)}"><div class="nm">${esc(d.n)}<small>${d.reason}</small></div><button class="b-line" data-add aria-label="افزودن ${esc(d.n)}">${PLUS}اضافه کن</button><button class="x" data-no aria-label="فعلاً نه: ${esc(d.n)}">${X}</button></div>`).join('')}` : '';
}

// Today's ticks; tapping one brings it back. Under 12 hours the tick itself is undone, rejection streak included (store.restore).
function bought() {
  const day = new Date().setHours(0, 0, 0, 0);
  const rows = ui.S.log.map((b, i) => ({ ...b, i })).filter(b => b.t >= day);
  $('#bought').innerHTML = rows.length ? `<h3>خریده‌شدهٔ امروز</h3>${rows.map(b => `<button class="bt" data-back="${b.i}" aria-label="برگرداندن ${esc(nameOf(b.key))} به فهرست"><s>${esc(nameOf(b.key))}</s></button>`).join('')}` : '';
}

export function extras() {
  cards();
  bought();
}

function back(btn) {
  const i = +btn.dataset.back, key = ui.S.log[i].key, name = nameOf(key);
  const { id } = ui.act('restore', s => store.restore(s, i, Date.now()), name);
  const rid = ui.S.list.find(r => r.key === key)?.id;
  ui.renderList([rid]);
  ui.renderDue();
  ui.refreshSide();
  ui.toast(`${name} به فهرست برگشت`, id);
  ($(`#groups .row[data-id="${rid}"] .pl`) ?? $('#pList')).focus();
}

export function remove(id, done) {
  const row = ui.S.list.find(r => r.id === id);
  if (!row) return;
  const name = nameOf(row.key);
  const before = ui.positions();
  const { id: undoId } = ui.act('remove', s => store.remove(s, id, Date.now()), name);
  ui.renderList();
  ui.flip(before);
  ui.renderDue();
  ui.refreshSide();
  ui.toast(`${name} از فهرست حذف شد`, undoId);
  done?.();
}

// Swipe a row left to delete it; vertical moves stay scrolling (#world is touch-action: pan-y).
function swipe(g) {
  let s = null;
  g.addEventListener('pointerdown', e => {
    const li = e.target.closest('.row');
    if (li && !e.button) s = { li, x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  });
  g.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on) {
      if (dx < -10 && -dx > Math.abs(dy) * 1.5) { s.on = true; s.li.setPointerCapture?.(e.pointerId); s.li.classList.add('swipe'); }
      else if (Math.abs(dy) > 10 || dx > 10) s = null;
      return;
    }
    s.li.style.transform = `translateX(${Math.min(0, dx)}px)`;
    s.li.style.opacity = Math.max(0.3, 1 + dx / 240);
  });
  const end = e => {
    if (!s || e.pointerId !== s.id) return;
    const { li, on } = s, dx = e.clientX - s.x;
    s = null;
    if (!on) return;
    const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
    li.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => li.removeEventListener('click', stop, { capture: true }), 50);
    li.classList.remove('swipe');
    if (e.type === 'pointerup' && dx < -SWIPE) {
      li.animate([{ transform: li.style.transform, opacity: li.style.opacity }, { transform: 'translateX(-100%)', opacity: 0 }], { duration: ui.RM ? 0 : 160 }).finished.then(() => remove(+li.dataset.id));
    } else {
      li.style.transform = '';
      li.style.opacity = '';
    }
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
}

export function init(context) {
  ui = context;
  swipe($('#groups'));
  $('#pList').addEventListener('click', e => {
    const b = e.target.closest('[data-back]');
    if (b) return back(b);
    const card = e.target.closest('.srow');
    if (!card) return;
    const d = ui.dueList().find(x => x.key === card.dataset.key);
    if (e.target.closest('[data-add]')) ui.addRows([], card, { kind: 'suggest', suggestion: d.key });
    else if (e.target.closest('[data-no]')) import('./due.js').then(m => m.notNow(ui, card, d));
  });
  extras();
}
