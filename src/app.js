import * as store from './store.js';
import { SYMBOLS } from './catalog.js';
import { parsePrice, round, toFa as fa, toLatin } from './num.js';
import { suggestions } from './suggest.js';
import { Spring, anim as springAnim, curve } from './motion.js';
import { water } from './water.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], app = $('#app');
if (RM) document.documentElement.classList.add('rm');
const anim = (el, kf, sp, ex) => springAnim(el, kf, sp, RM, ex);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const J = (d, o) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', o).format(d);
const later = f => (window.requestIdleCallback ?? setTimeout)(() => f());
const lazy = f => { let p; return () => (p ??= f()); };
const parseMod = lazy(() => import('./parse.js'));
const sideMod = lazy(() => import('./side.js'));
const syncMod = lazy(() => Promise.all([import('./sync.js'), import('./share.js')]));
const voiceMod = lazy(() => import('./voice.js'));

/* نور روز: ساعت ← آب، زعفران، زمینه */
const PAL = {
  dawn: { bg: '#F1F5F6', surf: '#FAFCFC', line: '#DFE6E7', ink2: '#56605F', w1: '#CFE3E6', w2: '#F4FAFA', i1: '#EDB04E', i2: '#C9792C', N: 0, greet: 'صبح بخیر' },
  day: { bg: '#F5F4EF', surf: '#FBFAF7', line: '#E4E2DA', ink2: '#59605B', w1: '#D3E6E1', w2: '#FAFAF5', i1: '#E7A43F', i2: '#C26A22', N: 0, greet: 'روز بخیر' },
  dusk: { bg: '#F4EEE7', surf: '#FBF7F2', line: '#E6DDD2', ink2: '#5D5852', w1: '#EBD9C6', w2: '#FBF4EC', i1: '#E59A3B', i2: '#B65F27', N: 0.4, greet: 'عصر بخیر' },
  night: { bg: '#ECE2D4', surf: '#F6EEE3', line: '#DCCFBE', ink2: '#584E44', w1: '#E9CFA6', w2: '#F7E8CF', i1: '#EC9C3E', i2: '#A9541F', N: 1, greet: 'شب بخیر', acc: '#175954', accT: '#E4E2D2' },
};
const hour = new Date().getHours();
const phase = hour >= 5 && hour < 11 ? 'dawn' : hour >= 11 && hour < 16 ? 'day' : hour >= 16 && hour < 20 ? 'dusk' : 'night';
const P = PAL[phase];
const rs = document.documentElement.style;
[['--bg', P.bg], ['--surf', P.surf], ['--line', P.line], ['--ink2', P.ink2], ['--w1', P.w1], ['--w2', P.w2], ['--i1', P.i1], ['--i2', P.i2]]
  .concat(P.acc ? [['--acc', P.acc], ['--acc-t', P.accT]] : []).forEach(([k, v]) => rs.setProperty(k, v));
$('meta[name=theme-color]').content = P.bg;

/* داده */
let S = store.load();
const save = () => store.save(S);
const nameOf = key => S.items[key]?.name ?? key;
const qtyText = qs => qs.map(([q, u]) => `${fa(q)} ${u}`).join(' و ');
const place = id => store.placeById(S, id) ?? store.placeById(S, 'super');
const sym = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOLS[k] || SYMBOLS.circle}</svg>`;
const CK = '<span><svg viewBox="0 0 14 14"><path d="M3 7.3l2.6 2.6L11 4.4"/></svg></span>';
const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const TICK_MS = 550;
const TOAST_MS = 10000;
const THINK_MS = curve('state').duration;

// One confirmed change, kept undoable; returns its result and undo id.
function act(kind, fn) {
  const last = S.undo.at(-1)?.id;
  const r = store.act(S, kind, fn, Date.now());
  save();
  const id = S.undo.at(-1)?.id;
  return { r, id: id !== last ? id : null };
}

/* فهرست */
const rowsOf = () => S.list.map(r => ({ ...r, name: nameOf(r.key), place: store.placeOf(S, r.key) }));
const today = () => new Date().setHours(0, 0, 0, 0);

function renderList(flash = []) {
  const g = $('#groups');
  const rows = rowsOf();
  g.replaceChildren(...store.allPlaces(S).flatMap(pl => {
    const its = rows.filter(i => i.place === pl.id);
    if (!its.length) return [];
    const sec = document.createElement('section');
    sec.className = 'grp';
    sec.innerHTML = `<div class="gh">${sym(pl.sym)}<span>${esc(pl.name)}</span><span class="num">${fa(its.length)}</span></div><ul class="rows"></ul>`;
    sec.querySelector('ul').append(...its.map(it => {
      const li = document.createElement('li');
      li.className = 'row' + (flash.includes(it.id) ? ' new' : '');
      li.dataset.id = it.id;
      li.innerHTML = `<button class="ck" role="checkbox" aria-checked="false" aria-label="خریدم: ${esc(it.name)}">${CK}</button><div class="bd"><span class="n">${esc(it.name)}</span><span class="q num">${qtyText(it.qs)}</span></div><button class="pl" aria-label="محل خرید ${esc(it.name)}: ${esc(pl.name)}">${sym(pl.sym)}</button>`;
      const tog = () => check(it, li);
      li.querySelector('.ck').onclick = tog;
      li.querySelector('.bd').onclick = tog;
      li.querySelector('.pl').onclick = () => openPlace(it);
      return li;
    }));
    return [sec];
  }));
  const n = rows.length;
  $('#listCnt').textContent = n ? fa(n) + ' قلم مانده' : 'چیزی نمانده';
  $('#pgCnt').textContent = fa(n);
  const done = S.history.filter(h => h.t >= today());
  $('#bought').textContent = done.length ? `خریده‌شدهٔ امروز: ${[...new Set(done.map(h => h.name))].join('، ')}` : '';
  $('#hDate').textContent = J(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
  $('#hSub').textContent = `${P.greet}؛ ${n ? fa(n) + ' قلم مانده' : 'فهرست خالی است'}`;
}

// FLIP: rows that stay slide from where they were.
const positions = () => new Map($$('#groups .row').map(li => [li.dataset.id, li.getBoundingClientRect().top]));
function flip(before) {
  if (RM) return;
  for (const li of $$('#groups .row')) {
    const dy = before.get(li.dataset.id) - li.getBoundingClientRect().top;
    if (dy) anim(li, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], 'pane', { fill: 'none' });
  }
}

let undoId = null, tt;
function toast(msg, id) {
  $('#toastT').textContent = msg;
  undoId = id ?? null;
  $('#toastU').style.display = undoId ? '' : 'none';
  $('#toast').classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => $('#toast').classList.remove('on'), TOAST_MS);
}
$('#toastU').onclick = () => {
  if (undoId) { store.undo(S, undoId, Date.now()); save(); renderAll(); announce('برگشت.'); }
  undoId = null;
  $('#toast').classList.remove('on');
};

const ticking = new Set();
function check(it, li) {
  if (ticking.has(it.id)) return;
  ticking.add(it.id);
  li.classList.add('done');
  li.querySelector('.ck').setAttribute('aria-checked', 'true');
  navigator.vibrate?.(8);
  setTimeout(() => {
    ticking.delete(it.id);
    const before = positions();
    const { id } = act('check', s => store.check(s, it.id, Date.now()));
    renderList();
    flip(before);
    pulse(0.6);
    toast(`${it.name} خریده شد`, id);
    later(() => { renderDue(); refreshSide(); });
  }, TICK_MS);
}

function addRows(rows, fromEl, { kind = 'card', source, suggestion } = {}) {
  const { r, id } = act(kind, s => (suggestion ? [store.acceptSuggestion(s, suggestion)] : store.applyCard(s, rows.map(x => ({ ...x, checked: true })), { source, now: Date.now() })));
  renderList(r.map(x => x.id));
  flyTo(fromEl, r.length);
  pulse(1);
  const names = r.map(x => x.rec.name), merged = r.filter(x => x.merged).map(x => x.rec.name);
  toast((names.length > 2 ? `${fa(names.length)} قلم به فهرست رفت` : `${names.join(' و ')} به فهرست رفت`) + (merged.length ? `؛ ${merged[0]} با قبلی یکی شد` : ''), id);
  if (state === 'idle') idleVoice();
  later(refreshSide);
}

function runAuto() {
  const { r, id } = act('auto', s => store.autoAdd(s, Date.now()));
  if (!r.length) return;
  renderList(r.map(x => S.list.find(l => l.key === x.key)?.id));
  toast(`${r.map(x => x.name).join('، ')}: ${store.ALWAYS_WHY}`, id);
}

/* کنار: سابقه، خرج، هفته */
let side = null, weekNow = null;
async function refreshSide() {
  side = await sideMod();
  const now = Date.now();
  weekNow = side.week(S, now);
  const q = $('#hq')?.value ?? '';
  if (!$('#hq')) $('#tp-hist').innerHTML = side.histHTML(S);
  else $('#hlist').innerHTML = side.trips(S, q.trim());
  $('#tp-bud').innerHTML = side.budHTML(S, now);
  $('#tp-week').innerHTML = side.weekHTML(weekNow, true);
  $('#wkTop').hidden = !weekNow;
  $('#wkTop').innerHTML = weekNow ? `<span>${esc(weekNow.text)}</span><button class="b-ghost why2">از کجا؟</button>` : '';
}
document.addEventListener('input', e => { if (e.target.id === 'hq' && side) $('#hlist').innerHTML = side.trips(S, e.target.value.trim()); });
document.addEventListener('click', e => {
  const w = e.target.closest('.why');
  if (w) { const d = w.parentElement.nextElementSibling; const open = d.hidden; d.hidden = !open; w.setAttribute('aria-expanded', open); }
  if (e.target.closest('.why2')) { go(0); selTab('t-week'); }
  const trip = e.target.closest('[data-trip-again]');
  if (trip) { const day = +trip.dataset.tripAgain; addRows(side.again(S, S.history.filter(h => new Date(h.t).setHours(0, 0, 0, 0) === day), true), trip, { kind: 'again' }); }
  const one = e.target.closest('[data-again]');
  if (one) addRows(side.again(S, S.history.filter(h => h.key === one.dataset.again && h.t === +one.dataset.t), false), one, { kind: 'again' });
  if (e.target.closest('#statsBtn')) exportStats();
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'budForm') return;
  e.preventDefault();
  const v = parsePrice($('#budIn').value);
  if (!(v > 0)) return toast('مبلغ را نفهمیدم؛ مثلاً «۶ میلیون»');
  const { id } = act('budget', s => store.setBudget(s, v));
  refreshSide();
  toast('بودجهٔ ماه ثبت شد', id);
});
$$('.seg [role=tab]').forEach((t, i, all) => {
  t.onclick = () => selTab(t.id);
  t.onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const n = all[(i + (e.key === 'ArrowLeft' ? 1 : -1) + all.length) % all.length];
    selTab(n.id);
    n.focus();
  };
});
function selTab(id) {
  $$('.seg [role=tab]').forEach(t => {
    const on = t.id === id;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    $('#' + t.getAttribute('aria-controls')).classList.toggle('on', on);
  });
}

async function exportStats() {
  const { added, fromSuggestion, accepted, rejected, addMs, fromText, fromDish, cards, cardsUndone } = S.stats;
  const { median } = await import('./suggest.js');
  const report = {
    exportedAt: new Date().toISOString(), added, fromSuggestion, accepted, rejected, fromText, fromDish, cards, cardsUndone,
    fromSuggestionShare: added ? fromSuggestion / added : null,
    acceptanceRate: accepted + rejected ? accepted / (accepted + rejected) : null,
    cardUndoRate: cards ? cardsUndone / cards : null,
    medianAddSeconds: addMs.length ? median(addMs) / 1000 : null,
  };
  try { await navigator.clipboard.writeText(JSON.stringify(report, null, 2)); toast('آمار محلی کپی شد'); } catch { toast('کپی نشد؛ دسترسی کلیپ‌بورد بسته است'); }
}

/* مدل فضایی: فهرست | دَم | خرج و سابقه */
const mqPhone = matchMedia('(max-width:699px)'), mqDesk = matchMedia('(min-width:1100px)');
let view = 1;
const trackX = new Spring(0, 'pane');
function go(v, focus = true) {
  if (mqPhone.matches) {
    view = Math.max(0, Math.min(2, v));
    trackX.t = -view;
    if (RM) trackX.p = trackX.t;
    app.dataset.v = view;
    $$('#pager [data-go]').forEach(b => b.setAttribute('aria-current', +b.dataset.go === view));
    $('#pgBar').style.right = ((2 - view + 0.5) * 33.333 - 11) + '%';
    ['#pSide', '#pCore', '#pList'].forEach((q, i) => { $(q).inert = i !== view; });
    if (focus && view !== 1) setTimeout(() => $(view === 2 ? '#listH' : '#sideH').focus?.(), RM ? 0 : 250);
    wake();
  } else if (v === 0 && !mqDesk.matches) openSide();
  else if (v === 1 && !mqDesk.matches) closeSide();
}
$$('#pager [data-go]').forEach(b => { b.onclick = () => go(+b.dataset.go); });
(() => {
  let s = null;
  const w = $('#world');
  w.addEventListener('pointerdown', e => {
    if (!mqPhone.matches || e.target.closest('input,.sheet,.tray .go')) return;
    s = { x: e.clientX, y: e.clientY, t: performance.now(), base: trackX.p, drag: false, id: e.pointerId };
  });
  w.addEventListener('pointermove', e => {
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.drag) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) { s.drag = true; w.setPointerCapture(s.id); }
      else if (Math.abs(dy) > 12) { s = null; return; }
      else return;
    }
    trackX.p = trackX.t = Math.max(-2.15, Math.min(0.15, s.base + dx / w.clientWidth));
    trackX.v = 0;
    wake();
  });
  const end = e => {
    if (!s) return;
    if (s.drag) {
      const dx = e.clientX - s.x, v = dx / Math.max(1, performance.now() - s.t);
      go(-Math.max(-2, Math.min(0, -Math.round(-(s.base + dx / w.clientWidth + v * 0.25)))));
      const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
      w.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => w.removeEventListener('click', stop, { capture: true }), 50);
    }
    s = null;
  };
  w.addEventListener('pointerup', end);
  w.addEventListener('pointercancel', end);
})();

let sideOpen = false;
function openSide() {
  if (sideOpen) return;
  sideOpen = true;
  const p = $('#pSide');
  p.classList.add('open');
  $('#scrim').classList.add('on');
  $('#tbSide').setAttribute('aria-expanded', 'true');
  anim(p, [{ transform: 'translateX(-102%)' }, { transform: 'translateX(0)' }], 'sheet');
  trap(p, closeSide);
}
function closeSide() {
  if (!sideOpen) return;
  sideOpen = false;
  const p = $('#pSide');
  $('#scrim').classList.remove('on');
  $('#tbSide').setAttribute('aria-expanded', 'false');
  anim(p, [{ transform: 'translateX(0)' }, { transform: 'translateX(-102%)' }], 'sheet').finished.then(() => { if (!sideOpen) p.classList.remove('open'); });
  untrap();
}
$('#tbSide').onclick = () => openSide();

/* برگه‌ها و تلهٔ فوکوس */
let trapEl = null, trapClose = null, lastFocus = null;
const focusables = el => [...el.querySelectorAll('button,input,[href],[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
function trap(el, onClose) {
  lastFocus = document.activeElement;
  trapEl = el;
  trapClose = onClose;
  setTimeout(() => { const h = el.querySelector('h2,h3'); if (h) { h.tabIndex = -1; h.focus(); } else (focusables(el)[0] || el).focus(); }, 30);
  [...document.body.children].forEach(c => { if (c !== el && !c.contains(el) && c.id !== 'scrim' && c.tagName !== 'SCRIPT') c.inert = true; });
  if (el.closest('#app')) { $$('.pane,.hdr,.dock').forEach(c => { if (!c.contains(el) && c !== el) c.inert = true; }); el.inert = false; }
}
function untrap() {
  [...document.body.children].forEach(c => { c.inert = false; });
  $$('.pane,.hdr,.dock').forEach(c => { c.inert = false; });
  trapEl = null;
  if (mqPhone.matches) go(view, false);
  lastFocus?.focus?.();
}
document.addEventListener('keydown', e => {
  if (trapEl && e.key === 'Tab') {
    const f = focusables(trapEl);
    if (!f.length) return;
    const a = f[0], b = f.at(-1);
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
    else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  }
  if (e.key === 'Escape') {
    if (trapEl) { trapClose(); return; }
    if (state === 'think') { stopThink(); return; }
    if (state === 'answer') { dropAll(); return; }
    if (view !== 1) go(1);
  }
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (!typing && !trapEl) {
    if (e.key === '/') { e.preventDefault(); q.focus(); }
    if (mqPhone.matches && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('[role=tablist]')) go(view + (e.key === 'ArrowRight' ? 1 : -1));
  }
});
let sheetOpen = null;
function openSheet(id) {
  const sh = $(id);
  sheetOpen = sh;
  sh.style.visibility = 'visible';
  $('#scrim').classList.add('on');
  anim(sh, [{ transform: 'translate(-50%,105%)' }, { transform: 'translate(-50%,0)' }], 'sheet');
  trap(sh, closeSheet);
}
function closeSheet() {
  const sh = sheetOpen;
  if (!sh) return;
  sheetOpen = null;
  $('#scrim').classList.remove('on');
  anim(sh, [{ transform: 'translate(-50%,0)' }, { transform: 'translate(-50%,105%)' }], 'sheet').finished.then(() => { if (sheetOpen !== sh) sh.style.visibility = 'hidden'; });
  untrap();
}
$$('[data-close]').forEach(b => { b.onclick = closeSheet; });
$('#scrim').onclick = () => { if (sheetOpen) closeSheet(); else closeSide(); };

/* اشتراک: پیوند # و QR، بی‌سرور */
const QR_MODULE = 2.5, QR_MIN = 145;
let link = '';
$('#shareBtn').onclick = async () => {
  $('#copy').textContent = 'کپی پیوند';
  openSheet('#shShare');
  const [sync, share] = await syncMod();
  link = await sync.shareLink(S, location.origin + location.pathname, Date.now());
  $('#link').textContent = link;
  const m = await share.qr(link);
  const box = $('#qr');
  box.hidden = !m;
  if (!m) return;
  const n = m.length, c = Math.max(QR_MODULE, QR_MIN / n);
  let d = '';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x * c} ${y * c}h${c}v${c}h-${c}z`; }));
  box.innerHTML = `<svg width="${n * c}" height="${n * c}" viewBox="0 0 ${n * c} ${n * c}"><path d="${d}" fill="#1F2421"/></svg>`;
};
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(link); $('#copy').textContent = 'کپی شد'; } catch { $('#copy').textContent = 'کپی نشد'; }
};
$('#natShare').onclick = () => { if (navigator.share) navigator.share({ title: 'فهرست خرید', url: link }).catch(() => {}); else $('#copy').click(); };

async function openLink() {
  if (!location.hash.startsWith('#s=')) return;
  const fragment = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  const [sync] = await syncMod();
  const got = await sync.readShare(S, fragment, Date.now());
  if (!got) return toast('این پیوند خوانا نیست');
  if (got.stale) return toast('پیوند قدیمی‌تر از ۹۰ روز است؛ ادغام نشد');
  const { added, changed, removed } = got.summary;
  if (!added.length && !changed.length && !removed.length) return toast('فهرست‌ها یکی‌اند');
  showMerge(got.payload, got.summary, sync);
}
addEventListener('hashchange', openLink);

/* محل هر قلم، تکرار، قیمت، جای سفارشی */
let plTarget = null;
const USUAL = [[1, 'هر روز'], [3, 'هر ۳ روز'], [7, 'هفته‌ای'], [14, 'دو هفته‌ای'], [30, 'ماهی']];
const RULE_NOTE = { norm: 'وقتش برسد پیشنهاد می‌کنم.', always: 'وقتش برسد خودم اضافه می‌کنم و خبر می‌دهم؛ برگرداندنی است.', never: 'دیگر پیشنهادش نمی‌کنم.' };
function openPlace(it) {
  plTarget = it;
  const rec = S.items[it.key];
  $('#plItem').textContent = `«${it.name}» را از کجا می‌خری؟ انتخابت برای دفعه‌های بعد می‌ماند.`;
  $('#plChips').innerHTML = store.allPlaces(S).map(p => `<button class="chip" data-p="${p.id}" aria-pressed="${p.id === it.place}">${sym(p.sym)}${esc(p.name)}</button>`).join('');
  $$('#plChips .chip').forEach(c => {
    c.onclick = () => {
      act('place', s => store.setPlace(s, it.key, c.dataset.p));
      renderList([it.id]);
      closeSheet();
    };
  });
  $('#rpChips').innerHTML = [['norm', 'عادی'], ['always', 'همیشه'], ['never', 'هیچ‌وقت']].map(([k, l]) => `<button class="chip" data-r="${k}" aria-pressed="${(rec.rule || 'norm') === k}">${l}</button>`).join('');
  $$('#rpChips .chip').forEach(c => {
    c.onclick = () => {
      const r = c.dataset.r;
      const { r: res } = act('rule', s => store.setRule(s, it.key, r === 'norm' ? null : r));
      $$('#rpChips .chip').forEach(x => x.setAttribute('aria-pressed', x === c));
      $('#rpNote').textContent = res.ask ? 'معمولاً هر چند وقت؟' : RULE_NOTE[r];
      askUsual(res.ask);
      renderDue();
    };
  });
  $('#rpNote').textContent = '';
  askUsual(false);
  const last = rec.prices?.at(-1);
  $('#prL').textContent = `قیمت هر ${rec.unit}`;
  $('#prIn').value = '';
  $('#prIn').placeholder = last ? `قیمت هر ${last.u}؛ آخرین: ${fa(last.v.toLocaleString('en-US'))}` : `قیمت هر ${rec.unit}، مثلاً ۸۵ هزار`;
  openSheet('#shPlace');
}
function askUsual(on) {
  const box = $('#rpAsk');
  box.hidden = !on;
  box.innerHTML = on ? USUAL.map(([d, l]) => `<button class="chip" data-d="${d}">${l}</button>`).join('') : '';
  $$('#rpAsk .chip').forEach(c => {
    c.onclick = () => {
      act('usual', s => store.setUsual(s, plTarget.key, +c.dataset.d));
      $('#rpNote').textContent = RULE_NOTE.always;
      askUsual(false);
      runAuto();
    };
  });
}
$('#prForm').onsubmit = e => {
  e.preventDefault();
  const { r, id } = act('price', s => store.price(s, plTarget.key, $('#prIn').value, undefined, Date.now()));
  if (!r) { $('#rpNote').textContent = 'قیمت را نفهمیدم؛ مثلاً «۸۵ هزار»'; return; }
  closeSheet();
  refreshSide();
  toast(r.warn ? `هشدار: ${plTarget.name} ${fa(r.warn.pct)}٪ گران‌تر از دفعهٔ قبل` : 'قیمت ثبت شد', id);
};
$('#plNew').onsubmit = e => {
  e.preventDefault();
  const v = $('#plIn').value.trim();
  if (!v) return;
  const { r } = act('place', s => {
    const p = store.addPlace(s, v);
    if (p) store.setPlace(s, plTarget.key, p.id);
    return p;
  });
  if (!r) { $('#rpNote').textContent = 'این جا هست یا نامش بلند است.'; return; }
  $('#plIn').value = '';
  renderList([plTarget.id]);
  closeSheet();
};

/* دَم: حالت‌ها */
let state = 'idle';
const SH = { L: new Spring(0.12, 'state'), K: new Spring(0, 'state'), A: new Spring(0, 'state'), amp: new Spring(0, 'amp'), cx: new Spring(0, 'pool'), cy: new Spring(0, 'pool'), S: new Spring(90, 'pool'), glow: new Spring(0, 'amp') };
let CW = 0, CH = 0, drops = [];
const core = $('#pCore'), voice = $('#voice'), und = $('#und'), tray = $('#tray'), q = $('#q');
function dockTop() {
  const d = $('#dock').getBoundingClientRect(), c = core.getBoundingClientRect();
  return { y: d.top - c.top, x: d.left + d.width / 2 - c.left };
}
function poolTarget() {
  CW = core.clientWidth;
  CH = core.clientHeight;
  const avail = Math.min(CH, dockTop().y);
  const big = Math.min(CW * 0.27, avail * 0.2, 170);
  if (state === 'answer' || state === 'week') {
    let s = Math.min(big * 0.58, mqPhone.matches ? 66 : 86);
    if (state === 'answer') s = Math.max(48, Math.min(s, (avail - 8 - 26 - (tray.classList.contains('on') ? tray.scrollHeight : 470)) / 3));
    return { x: CW / 2, y: Math.max(s * 1.7 + 12, avail * 0.12), S: s };
  }
  return { x: CW / 2, y: Math.max(big * 1.75 + 12, avail * 0.42), S: big };
}
function layoutCore(snap) {
  const t = poolTarget();
  SH.cx.t = t.x; SH.cy.t = t.y; SH.S.t = t.S;
  if (snap) { SH.cx.p = t.x; SH.cy.p = t.y; SH.S.p = t.S; }
  const top = t.y + t.S * 1.45 + 10;
  voice.style.top = top + 'px';
  und.style.top = top + 'px';
  const mw = Math.min(560, CW - 40), tt = t.y + t.S * 1.3 + 14;
  Object.assign(tray.style, { top: tt + 'px', width: mw + 'px', left: (CW - mw) / 2 + 'px', right: 'auto', maxHeight: dockTop().y - tt - 8 + 'px', overflowY: 'auto' });
  placeDue();
}
function setState(s) {
  state = s;
  app.dataset.state = s;
  SH.L.t = s === 'listen' ? 1 : s === 'idle' ? 0.12 : 0;
  SH.K.t = s === 'think' ? 1 : 0;
  SH.A.t = s === 'answer' ? 1 : s === 'week' ? 0.5 : 0;
  if (RM) for (const k of ['L', 'K', 'A']) SH[k].p = SH[k].t;
  layoutCore(RM);
  wake();
}
function pulse(v) {
  SH.glow.p = Math.max(SH.glow.p, v);
  SH.glow.v = 0;
  SH.glow.t = 0;
  wake();
}

/* پیشنهادهای سررسیده */
const dueList = () => suggestions(store.suggestable(S), { now: Date.now(), inList: new Set(S.list.map(r => r.key)) })
  .map(d => {
    const left = Math.round(d.M - d.days);
    return { key: d.name, n: nameOf(d.name), when: left <= 0 ? 'امروز' : left === 1 ? 'فردا' : `${fa(left)} روز دیگر`, why: `${fa(Math.round(d.days))} روز گذشته؛ معمولاً هر ${fa(round(d.M, 1))} روز` };
  });

function idleVoice() {
  const rows = rowsOf(), n = rows.length, cnt = {};
  rows.forEach(i => { cnt[i.place] = (cnt[i.place] || 0) + 1; });
  const top = n ? place(Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]).name : '';
  const lead = !n ? 'فهرست خالی است. بنویس چه لازم داری.' : phase === 'night' ? `برای فردا ${fa(n)} قلم مانده؛ بیشترش از ${esc(top)}.` : `${fa(n)} قلم مانده؛ بیشترش از ${esc(top)}.`;
  const sg = !mqPhone.matches && dueList()[0];
  voice.innerHTML = `<p>${lead}${sg ? `<span class="sub"><b>${esc(sg.n)}</b>: ${sg.why}.</span>` : ''}</p>${sg ? `<div class="acts"><button class="b-line" id="sgAdd">${PLUS}${esc(sg.n)}</button></div>` : ''}`;
  voice.style.opacity = 1;
  und.innerHTML = '';
  renderDue();
  const b = $('#sgAdd');
  if (b) b.onclick = () => addRows([], b, { kind: 'suggest', suggestion: sg.key });
}
function renderDue() {
  const box = $('#due');
  if (!mqPhone.matches) { box.innerHTML = ''; return; }
  const items = dueList().slice(0, innerHeight < 700 ? 2 : 3);
  box.innerHTML = items.map((d, i) => `<button type="button" data-due="${esc(d.key)}" aria-label="افزودن ${esc(d.n)}؛ ${d.why}" style="animation-delay:${RM ? 0 : 220 + i * 180}ms"><span class="dot" aria-hidden="true" style="animation-delay:${i * 1.3}s"></span><span>${esc(d.n)}<i>، ${d.when}</i></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`).join('');
  $$('#due button').forEach(b => {
    b.onclick = () => {
      b.classList.add('off');
      addRows([], b, { kind: 'suggest', suggestion: b.dataset.due });
      setTimeout(() => {
        const nx = b.nextElementSibling || b.previousElementSibling;
        b.remove();
        placeDue();
        if (document.activeElement === document.body && nx) nx.focus();
      }, RM ? 0 : 230);
    };
  });
  placeDue();
}

// Pills sit on a ring around دَم at equal angles; the rotation that keeps them off the sentence (and the gap
// between دَم and it), each other and the edges wins, nearest to the mock's upper-left start. Any that cannot fit are hidden.
const DUE_GAP = 8, DUE_EDGE = 12, DUE_STEP = 5;
const hit = (a, b, g = 0) => a.l < b.r + g && b.l < a.r + g && a.t < b.b + g && b.t < a.b + g;
function textBox() {
  const p = voice.querySelector('p');
  if (!p || !p.textContent.trim()) return null;
  const range = document.createRange();
  range.selectNodeContents(voice);
  const r = range.getBoundingClientRect(), c = core.getBoundingClientRect();
  return { l: r.left - c.left, r: r.right - c.left, t: r.top - c.top, b: r.bottom - c.top };
}
function placeDue() {
  const bs = $$('#due button:not(.off)');
  if (!bs.length) return;
  const t = poolTarget(), floor = dockTop().y - DUE_EDGE;
  const text = textBox();
  const size = bs.map(b => ({ w: b.offsetWidth || 110, h: b.offsetHeight || 44 }));
  const layout = (n, rot) => size.slice(0, n).map(({ w, h }, i) => {
    const a = (rot + (i * 360) / n) * (Math.PI / 180), dx = Math.cos(a), dy = Math.sin(a);
    const d = t.S * 1.05 + Math.abs(dx) * w / 2 + Math.abs(dy) * h / 2;
    const x = Math.max(DUE_EDGE + w / 2, Math.min(CW - DUE_EDGE - w / 2, t.x + dx * d)), y = t.y + dy * d;
    return { x, y, l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
  });
  const keepOut = text ? [text, { l: t.x - t.S / 2, r: t.x + t.S / 2, t: t.y, b: text.t }] : [];
  const fits = boxes => boxes.every((b, i) => b.t >= DUE_EDGE && b.b <= floor && keepOut.every(k => !hit(b, k, DUE_GAP)) && boxes.every((o, j) => j <= i || !hit(b, o, DUE_GAP)));
  let best = null;
  for (let n = bs.length; n > 0 && !best; n--) {
    for (let k = 0; k < 360 / DUE_STEP; k++) {
      const rot = -135 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * DUE_STEP;
      const boxes = layout(n, rot);
      if (fits(boxes)) { best = boxes; break; }
    }
  }
  bs.forEach((b, i) => {
    const p = best?.[i];
    b.hidden = !p;
    if (p) { b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; }
  });
}

/* زبان طبیعی */
let P_ = null;
const understand = () => (P_ && q.value.trim() ? cardOf(P_.understand(S, q.value)) : null);
const cardOf = r => (r.rows.length || r.dishes.length || r.unclear.length ? r : null);
function sendLabel(r) {
  const b = $('#send');
  if (r && !r.dishes.length && !r.unclear.length && r.rows.length) {
    b.classList.add('pill');
    b.textContent = `افزودن ${r.rows.length > 1 ? fa(r.rows.length) + ' قلم' : ''}`.trim();
    b.setAttribute('aria-label', `افزودن ${r.rows.map(i => i.name).join(' و ')}`);
  } else {
    b.classList.remove('pill');
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
    b.setAttribute('aria-label', r?.dishes.length ? 'ببین چه لازم است' : 'بفرست');
  }
}
function showUnderstanding(r) {
  sendLabel(r);
  voice.style.opacity = 0;
  if (!r) { und.innerHTML = ''; voice.style.opacity = 1; return; }
  und.innerHTML = [
    ...r.dishes.map(d => `<span class="tok meal">${esc(d.dish)} برای ${fa(d.people)} نفر${d.assumed ? '؟' : ''} <i>← ${fa(d.rows.length)} قلم</i></span>`),
    ...r.rows.map(i => `<span class="tok${i.known ? '' : ' unk'}">${esc(i.name)} <i>${fa(i.qty)} ${i.unit}${i.known ? '' : '، ناشناخته'}</i></span>`),
    ...r.unclear.map(u => `<span class="tok unk">${esc(u)} <i>؟</i></span>`),
  ].join('');
}
const loadParse = () => parseMod().then(m => { P_ = m; });
q.addEventListener('focus', () => {
  loadParse().then(() => { if (document.activeElement === q) showUnderstanding(understand()); });
  if (state === 'idle') setState('listen');
});
q.addEventListener('blur', () => { setTimeout(() => { if (state === 'listen' && !q.value.trim() && !micOn) { setState('idle'); idleVoice(); } }, 120); });
q.addEventListener('input', () => {
  $('#send').disabled = !q.value.trim();
  if (state !== 'listen') setState('listen');
  SH.amp.v += 5;
  wake();
  if (P_) showUnderstanding(understand());
  else loadParse().then(() => showUnderstanding(understand()));
});
$('#ask').onsubmit = async e => {
  e.preventDefault();
  await loadParse();
  const r = understand();
  if (r) submit(r);
};

// صدا: فقط اگر تشخیص فارسی هست؛ متن را در ورودی می‌گذارد و هرگز خودش نمی‌فرستد
const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const hideMic = () => { $('#mic').hidden = true; };
if (!SR) hideMic();
else SR.available?.({ langs: ['fa-IR'], processLocally: false }).then(a => { if (a === 'unavailable') hideMic(); }).catch(() => {});
let micOn = false, stopMic = null;
function micOff() {
  micOn = false;
  $('#mic').setAttribute('aria-pressed', 'false');
  SH.amp.t = 0;
  stopMic?.();
  stopMic = null;
}
$('#mic').onclick = async () => {
  if (micOn) return micOff();
  micOn = true;
  $('#mic').setAttribute('aria-pressed', 'true');
  setState('listen');
  loadParse();
  const { listen } = await voiceMod();
  stopMic = listen({
    onText: text => { q.value = text; $('#send').disabled = !text.trim(); showUnderstanding(understand()); },
    onEnd: () => { if (micOn) micOff(); },
    onUnsupported: () => { micOff(); hideMic(); toast('تشخیص گفتار فارسی روی این مرورگر نیست'); },
  });
  wake();
};

let thinkTimer = null;
function submit(r) {
  micOff();
  if (r.unclear.length) {
    voice.innerHTML = `<p>${esc(r.ask)}</p>`;
    voice.style.opacity = 1;
    announce(r.ask);
    return;
  }
  if (r.dishes.length) {
    const d = r.dishes[0];
    setState('think');
    und.innerHTML = '';
    voice.innerHTML = `<p>دارم مواد ${esc(d.dish)} را برای ${fa(d.people)} نفر حساب می‌کنم<span class="sub">از دستورهای ذخیره‌شده؛ چیزی بی‌اجازه اضافه نمی‌شود.</span></p><div class="acts"><button class="b-ghost" id="stopBtn">بس کن</button></div>`;
    voice.style.opacity = 1;
    $('#stopBtn').onclick = stopThink;
    thinkTimer = setTimeout(() => answer(r), RM ? 0 : THINK_MS);
    return;
  }
  addRows(r.rows, $('#ask'), { source: 'text' });
  q.value = '';
  $('#send').disabled = true;
  sendLabel(null);
  q.blur();
  setState('idle');
  idleVoice();
}
function stopThink() {
  clearTimeout(thinkTimer);
  setState('listen');
  showUnderstanding(understand());
  q.focus();
}

/* پاسخ: قطره‌ها از دل دَم جدا می‌شوند و هر کدام یک قلم می‌شود */
let proposal = [], onAccept = null;
function openTray(title, meta, items, label, accept, editable) {
  $('#trayH').textContent = title;
  $('#trayMeta').textContent = meta;
  $('#prop').replaceChildren(...items);
  $('#editAll').hidden = !editable;
  onAccept = accept;
  $('#addAll').innerHTML = label;
  $('#toast').classList.remove('on');
  voice.style.opacity = 0;
  und.innerHTML = '';
  tray.classList.add('on');
  setState('answer');
  setTimeout(emerge, RM ? 0 : 260);
}
function answer(r) {
  const inList = new Set(S.list.map(x => x.key));
  proposal = [...r.dishes.flatMap(d => d.rows), ...r.rows].map(p => ({ ...p, on: p.checked }));
  const d = r.dishes[0];
  const un = proposal.filter(p => p.pantry).length;
  const skipped = r.dishes.flatMap(x => x.skipped ?? []);
  const meta = (d.assumed ? 'نفرات را نگفتی؛ ۴ نفر حساب کردم. ' : `چرا: دستور ۴‌نفره${d.people !== 4 ? '، ضرب در ' + fa(round(d.people / 4, 2)) : ''}. `)
    + (un ? `${fa(un)} مورد انباری است؛ تیک نزدم.` : '') + (skipped.length ? ` ${skipped.join('، ')} را نیاوردم چون «هیچ‌وقت» زدی.` : '');
  const lis = proposal.map(p => {
    const li = document.createElement('li');
    if (p.pantry) li.className = 'unsure';
    li.innerHTML = `<button class="tg" role="checkbox" aria-checked="${p.on}" aria-label="${esc(p.name)}">${CK}</button><div class="nm">${esc(p.name)}${p.pantry ? '<small>شاید داری؛ تیک نزدم.</small>' : inList.has(p.key) ? '<small>در فهرستت هست؛ با آن یکی می‌شود.</small>' : ''}</div><span class="qt num"><span class="qv">${fa(p.qty)}</span><input class="qe" inputmode="decimal" aria-label="مقدار ${esc(p.name)}" value="${fa(p.qty)}"> ${p.unit}</span>`;
    li.querySelector('.qe').oninput = e => { const v = +toLatin(e.target.value); if (v > 0) { p.qty = v; li.querySelector('.qv').textContent = fa(v); } };
    li.querySelector('.tg').onclick = e => { p.on = !p.on; e.currentTarget.setAttribute('aria-checked', p.on); countBtn(); };
    return li;
  });
  openTray(r.dishes.map(x => `${x.dish} برای ${fa(x.people)} نفر`).join(' و '), meta, lis, '', () => addRows(proposal.filter(p => p.on), $('#addAll'), { source: 'dish' }), true);
  countBtn();
  announce(`${fa(proposal.length)} قلم برای ${d.dish} پیشنهاد شد. ${un ? fa(un) + ' مورد نامطمئن تیک نخورده.' : ''}`);
}
function showMerge(payload, { added, changed, removed }, sync) {
  const line = (name, note) => {
    const li = document.createElement('li');
    li.innerHTML = `<div class="nm">${esc(name)}<small>${note}</small></div>`;
    return li;
  };
  const lis = [
    ...added.map(a => line(a.name, `تازه: ${qtyText(a.qs)}`)),
    ...changed.map(c => line(c.name, `${qtyText(c.from)} ← ${qtyText(c.to)}`)),
    ...removed.map(r => line(r.name, r.bought ? 'آن‌جا خریده شد' : 'آن‌جا حذف شد')),
  ];
  proposal = [];
  openTray('فهرست مشترک', `${fa(added.length)} تازه، ${fa(changed.length)} تغییر، ${fa(removed.length)} حذف. هم‌زمان نیست؛ یک‌جا ادغام می‌شود.`, lis, 'ادغام', () => {
    const before = positions();
    const { id } = act('share', s => sync.applyShare(s, payload));
    renderList(added.map(a => S.list.find(r => r.key === a.key)?.id));
    flip(before);
    pulse(1);
    toast('فهرست‌ها ادغام شد', id);
    refreshSide();
  }, false);
  announce(`فهرست مشترک: ${fa(lis.length)} تغییر. برای ادغام تأیید کن.`);
}
function countBtn() {
  const n = proposal.filter(p => p.on).length;
  $('#addAll').disabled = !n;
  $('#addAll').innerHTML = `${PLUS}افزودن ${fa(n)} قلم`;
}
function emerge() {
  const lis = [...$('#prop').children];
  if (RM || !glOK) {
    lis.forEach((li, i) => { li.classList.add('in'); if (!RM) li.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: i * 60, fill: 'backwards' }); });
    return;
  }
  const c = core.getBoundingClientRect();
  drops = [];
  lis.slice(0, 8).forEach((li, i) => {
    const r = (li.querySelector('.tg span') ?? li.querySelector('.nm')).getBoundingClientRect();
    const tx = r.left + r.width / 2 - c.left, ty = r.top + r.height / 2 - c.top;
    const ang = Math.atan2(ty - SH.cy.p, tx - SH.cx.p);
    const sx = SH.cx.p + Math.cos(ang) * SH.S.p * 0.55, sy = SH.cy.p + Math.sin(ang) * SH.S.p * 0.55;
    drops.push({ li, x: new Spring(sx, 'drop'), y: new Spring(sy, 'drop'), r: new Spring(0, 'grow'), tx, ty, at: performance.now() + i * 90, phase: 0 });
  });
  lis.slice(8).forEach(li => li.classList.add('in'));
  wake();
}
function stepDrops(now, dt) {
  drops.forEach(d => {
    if (now < d.at) return;
    if (d.phase === 0) { d.phase = 1; d.r.t = 11; d.x.t = d.tx; d.y.t = d.ty; }
    d.x.step(dt); d.y.step(dt); d.r.step(dt);
    if (d.phase === 1 && Math.hypot(d.x.p - d.tx, d.y.p - d.ty) < 4) {
      d.phase = 2;
      d.r.t = 0;
      d.li.classList.add('in');
      d.li.animate([{ opacity: 0, transform: 'translateX(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
    }
  });
  drops = drops.filter(d => !(d.phase === 2 && d.r.p < 0.3));
}
$('#addAll').onclick = () => { onAccept?.(); closeTray(); };
$('#dropAll').onclick = () => dropAll();
$('#editAll').onclick = e => {
  const on = tray.classList.toggle('edit');
  e.currentTarget.textContent = on ? 'تمام' : 'ویرایش';
  if (on) tray.querySelector('.qe')?.focus();
};
function dropAll() { closeTray(); toast('باشد، چیزی اضافه نشد'); }
function closeTray() {
  tray.classList.remove('on', 'edit');
  $('#editAll').textContent = 'ویرایش';
  drops = [];
  onAccept = null;
  q.value = '';
  $('#send').disabled = true;
  sendLabel(null);
  setState('idle');
  idleVoice();
}

/* جرقه به سمت فهرست */
function flyTo(fromEl, n) {
  if (RM || !fromEl) return;
  const f = fromEl.getBoundingClientRect(), tgt = (mqPhone.matches ? $('#pgList') : $('#listH')).getBoundingClientRect();
  for (let i = 0; i < Math.min(n, 6); i++) {
    const el = document.createElement('div');
    el.className = 'spark';
    document.body.appendChild(el);
    const x = new Spring(f.left + f.width / 2 + (i - n / 2) * 8, 'fly'), y = new Spring(f.top + f.height / 2, 'fly');
    x.t = tgt.left + tgt.width / 2;
    y.t = tgt.top + tgt.height / 2;
    y.v = -500 - i * 60;
    let last = performance.now();
    const st = last + i * 60;
    const step = now => {
      const dt = Math.min(32, now - last) / 1000;
      last = now;
      if (now > st) { x.step(dt); y.step(dt); }
      el.style.transform = `translate(${x.p}px,${y.p}px)`;
      if (Math.abs(x.p - x.t) < 2 && Math.abs(y.p - y.t) < 2) {
        el.remove();
        (mqPhone.matches ? $('#pgCnt') : $('#listCnt')).animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 300 });
      } else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
const live = document.createElement('div');
live.className = 'sr';
live.setAttribute('aria-live', 'polite');
document.body.appendChild(live);
const announce = t => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 50); };

/* آبِ زعفران: WebGL، بی‌آن لکهٔ CSS */
const SLOW_MS = 20, Q_MIN = 0.4, Q_STEP = 0.8, SAMPLE = 90;
let glOK = false, W = null, Q = 0;
const noGL = () => { glOK = false; app.classList.add('nogl'); document.documentElement.classList.add('nogl'); };
W = water($('#gl'), P, noGL);
glOK = !!W;
if (!glOK) noGL();
function sizeGL() { if (!glOK) return; if (!Q) Q = mqPhone.matches ? 0.6 : 0.75; W.size(core.clientWidth, core.clientHeight, Q); }
function draw(t) {
  if (glOK) {
    const di = dockTop();
    W.draw({ t: RM ? 14 : t, cssWidth: core.clientWidth, cx: SH.cx.p, cy: SH.cy.p, S: SH.S.p, L: SH.L.p, K: SH.K.p, A: SH.A.p, amp: Math.min(1.5, Math.abs(SH.amp.p)), glow: SH.glow.p, ix: di.x, iy: di.y + 20, list: drops });
  } else {
    const fb = $('#fb'), s = SH.S.p * (1 + 0.04 * SH.glow.p), w = s * 2.3, h = s * 2;
    Object.assign(fb.style, { left: SH.cx.p - w / 2 + 'px', top: SH.cy.p - h / 2 + 'px', width: w + 'px', height: h + 'px' });
  }
}

/* حلقه: ۶۰fps، حالت آرام ۳۰fps، کیفیت تطبیقی فقط با وضوح، توقف در پنهانی */
let running = false, lastT = 0, skip = 0, acc = [];
const t0 = performance.now();
function frame(now) {
  if (!running) return;
  const dt = Math.min(50, now - lastT) / 1000;
  lastT = now;
  acc.push(dt * 1000);
  if (acc.length > SAMPLE) {
    acc.shift();
    if (acc.reduce((x, y) => x + y) / acc.length > SLOW_MS && Q > Q_MIN + 0.02) { Q = Math.max(Q_MIN, Q * Q_STEP); sizeGL(); acc = []; }
  }
  for (const k in SH) SH[k].step(dt);
  if (micOn) SH.amp.p = 0.6 + 0.5 * Math.abs(Math.sin(now / 170)) * Math.abs(Math.sin(now / 530));
  stepDrops(now, dt);
  if (mqPhone.matches) { trackX.step(dt); $('#track').style.transform = `translateX(${(trackX.p * 100) / 3}%)`; }
  const coreVisible = !mqPhone.matches || Math.abs(trackX.p + 1) < 0.98;
  const calm = state === 'idle' && !drops.length && SH.glow.p < 0.02 && Math.abs(SH.amp.p) < 0.02;
  if (coreVisible && !(calm && skip++ % 2)) draw((now - t0) / 1000);
  const moving = drops.length || !trackX.rest || Object.values(SH).some(s => !s.rest);
  if (document.hidden || (RM && !moving && !micOn) || (!coreVisible && trackX.rest)) { running = false; return; }
  requestAnimationFrame(frame);
}
function wake() { if (!running && !document.hidden) { running = true; lastT = performance.now(); acc = []; requestAnimationFrame(frame); } }

function renderAll() {
  renderList();
  if (state === 'idle') idleVoice();
  later(refreshSide);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { runAuto(); renderAll(); wake(); } });
addEventListener('storage', () => { S = store.load(); renderAll(); });
function onResize() {
  sizeGL();
  layoutCore(true);
  if (mqPhone.matches) trackX.p = trackX.t = -view;
  else { $('#track').style.transform = ''; ['#pSide', '#pCore', '#pList'].forEach(s => { $(s).inert = false; }); }
  go(view, false);
  renderDue();
  wake();
}
addEventListener('resize', onResize);
runAuto();
renderList();
idleVoice();
onResize();
setState('idle');
refreshSide();
openLink();
document.fonts?.ready.then(placeDue);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
