import { anim } from './motion.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let ui, trapEl = null, trapClose = null, lastFocus = null, sheetOpen = null;

const focusables = el => [...el.querySelectorAll('button,input,[href],[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
const slide = (el, kf) => anim(el, kf, 'sheet', ui.RM);

function trap(el, onClose) {
  lastFocus = document.activeElement;
  trapEl = el;
  trapClose = onClose;
  ui.trapped = true;
  setTimeout(() => { const h = el.querySelector('h2,h3'); if (h) { h.tabIndex = -1; h.focus(); } else (focusables(el)[0] || el).focus(); }, 30);
  [...document.body.children].forEach(c => { if (c !== el && !c.contains(el) && c.id !== 'scrim' && c.id !== 'toast' && c.tagName !== 'SCRIPT') c.inert = true; });
  if (el.closest('#app')) { $$('.pane,.hdr,.dock').forEach(c => { if (!c.contains(el) && c !== el) c.inert = true; }); el.inert = false; }
}

function untrap() {
  [...document.body.children].forEach(c => { c.inert = false; });
  $$('.pane,.hdr,.dock').forEach(c => { c.inert = false; });
  trapEl = null;
  ui.trapped = false;
  if (ui.mqPhone.matches) ui.go(ui.view, false);
  lastFocus?.focus?.();
}

function onKey(e) {
  if (!trapEl) return;
  if (e.key === 'Escape') { trapClose(); return; }
  if (e.key !== 'Tab') return;
  const f = focusables(trapEl);
  if (!f.length) return;
  const a = f[0], b = f.at(-1);
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
  else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
}

export function openSheet(id) {
  const sh = $(id);
  sheetOpen = sh;
  sh.style.visibility = 'visible';
  $('#scrim').classList.add('on');
  slide(sh, [{ transform: 'translate(-50%,105%)' }, { transform: 'translate(-50%,0)' }]);
  trap(sh, closeSheet);
  ui.guard('sheet');
}

export function closeSheet() {
  const sh = sheetOpen;
  if (!sh) return;
  sheetOpen = null;
  ui.unguard('sheet');
  $('#scrim').classList.remove('on');
  slide(sh, [{ transform: 'translate(-50%,0)' }, { transform: 'translate(-50%,105%)' }]).finished.then(() => { if (sheetOpen !== sh) sh.style.visibility = 'hidden'; });
  untrap();
}

export function openSide() {
  if (ui.sideOpen) return;
  ui.sideOpen = true;
  const p = $('#pSide');
  p.classList.add('open');
  $('#scrim').classList.add('on');
  $('#tbSide').setAttribute('aria-expanded', 'true');
  ui.reveal();
  slide(p, [{ transform: 'translateX(-102%)' }, { transform: 'translateX(0)' }]);
  trap(p, closeSide);
  ui.guard('side');
}

export function closeSide() {
  if (!ui.sideOpen) return;
  ui.sideOpen = false;
  ui.unguard('side');
  const p = $('#pSide');
  $('#scrim').classList.remove('on');
  $('#tbSide').setAttribute('aria-expanded', 'false');
  slide(p, [{ transform: 'translateX(0)' }, { transform: 'translateX(-102%)' }]).finished.then(() => { if (!ui.sideOpen) p.classList.remove('open'); });
  untrap();
}

export const top = () => (sheetOpen ? closeSheet : ui.sideOpen ? closeSide : null);

export function init(context) {
  ui = context;
  document.addEventListener('keydown', onKey);
  $$('[data-close]').forEach(b => { b.onclick = closeSheet; });
  $('#scrim').onclick = () => { if (sheetOpen) closeSheet(); else closeSide(); };
}
