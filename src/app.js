import * as store from './store.js';
import { round, toFa as fa } from './num.js';
import { CK, PLUS, J, esc, qtyText, sym } from './fmt.js';
import { suggestions } from './suggest.js';
import { Spring, anim as springAnim } from './motion.js';
import { water } from './water.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], app = $('#app');
if (RM) document.documentElement.classList.add('rm');
const anim = (el, kf, sp, ex) => springAnim(el, kf, sp, RM, ex);
const later = f => (window.requestIdleCallback ?? setTimeout)(() => f());
const lazy = f => { let p; return () => (p ??= f()); };
const sideMod = lazy(() => import('./side.js'));
const weekMod = lazy(() => import('./week.js'));
const chartMod = lazy(() => import('./chart.js'));
const sheetsMod = lazy(() => import('./sheets.js'));
const trayMod = lazy(() => import('./tray.js'));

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
const place = id => store.placeById(S, id) ?? store.placeById(S, 'super');
const TICK_MS = 550;
const TOAST_MS = 10000;

// One confirmed change, kept undoable; returns its result and undo id.
function act(kind, fn, label) {
  const last = S.undo.at(-1)?.id;
  const r = store.act(S, kind, fn, Date.now(), label);
  save();
  const id = S.undo.at(-1)?.id;
  return { r, id: id !== last ? id : null };
}

/* فهرست */
const rowsOf = () => S.list.map(r => ({ ...r, name: nameOf(r.key), place: store.placeOf(S, r.key) }));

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
      li.querySelector('.pl').onclick = () => sheetsMod().then(m => m.openPlace(ui, it));
      return li;
    }));
    return [sec];
  }));
  const n = rows.length;
  $('#listCnt').textContent = n ? fa(n) + ' قلم مانده' : 'چیزی نمانده';
  $('#pgCnt').textContent = fa(n);
  listx?.extras();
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

let undoId = null, toastAct = null, tt;
function toast(msg, id, act) {
  $('#toastT').textContent = msg;
  undoId = id ?? null;
  toastAct = act ?? null;
  $('#toastU').textContent = act?.label ?? 'برگردان';
  $('#toastU').style.display = undoId || act ? '' : 'none';
  $('#toast').classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => $('#toast').classList.remove('on'), TOAST_MS);
}
$('#toastU').onclick = () => {
  if (toastAct) toastAct.run();
  else if (undoId) { const id = undoId; import('./rewind.js').then(m => { m.undo(S, id, Date.now()); save(); renderAll(); announce('برگشت.'); }); }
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
    const { id } = act('check', s => store.check(s, it.id, Date.now()), it.name);
    renderList();
    flip(before);
    pulse(0.6);
    toast(`${it.name} خریده شد`, id);
    later(() => { renderDue(); refreshSide(); });
  }, TICK_MS);
}

function addRows(rows, fromEl, { kind = 'card', source, suggestion } = {}) {
  const { r, id } = act(kind, s => (suggestion ? [store.acceptSuggestion(s, suggestion)] : store.applyCard(s, rows.map(x => ({ ...x, checked: true })), { source, now: Date.now() })), suggestion ? nameOf(suggestion) : rows.map(x => x.name).join('، '));
  renderList(r.map(x => x.id));
  if (!RM && fromEl) { const f = fromEl.getBoundingClientRect(); trayMod().then(m => m.flyTo(f, r.length)); }
  pulse(1);
  const names = r.map(x => x.rec.name), merged = r.filter(x => x.merged).map(x => x.rec.name);
  toast((names.length > 2 ? `${fa(names.length)} قلم به فهرست رفت` : `${names.join(' و ')} به فهرست رفت`) + (merged.length ? `؛ ${merged[0]} با قبلی یکی شد` : ''), id);
  if (state === 'idle') idleVoice();
  later(refreshSide);
}

function runAuto() {
  const { r, id } = act('auto', s => store.autoAdd(s, Date.now()), 'همیشه');
  if (!r.length) return;
  renderList(r.map(x => S.list.find(l => l.key === x.key)?.id));
  toast(`${r.map(x => x.name).join('، ')}: ${store.ALWAYS_WHY}`, id);
}

/* کنار: سابقه و خرج فقط وقتی دیده می‌شوند، هفته وقتی فهرست یا کنار دیده می‌شود */
let weekOn = false, sideOn = false;
async function showWeek() {
  weekOn = true;
  const m = await weekMod();
  const w = m.week(S, Date.now());
  $('#tp-week').innerHTML = m.weekHTML(w, true);
  $('#wkTop').hidden = !w;
  $('#wkTop').innerHTML = w ? `<span>${esc(w.text)}</span><button class="b-ghost why2">از کجا؟</button>` : '';
}
async function showSide() {
  sideOn = true;
  const m = await sideMod();
  m.render(ui);
  if ($('#t-bud').getAttribute('aria-selected') === 'true') drawChart();
}
const drawChart = () => chartMod().then(m => { const box = $('#chart'); if (box) box.innerHTML = m.chart(S, Date.now()); });
function refreshSide() {
  if (weekOn) showWeek();
  if (sideOn) showSide();
}
let listx = null;
const listxMod = lazy(() => import('./listx.js').then(m => { m.init(ui); return (listx = m); }));
function reveal() {
  const phone = mqPhone.matches;
  if (!phone || view === 2) listxMod();
  if (!weekOn && (!phone || view !== 1)) showWeek();
  if (!sideOn && (mqDesk.matches || (phone && view === 0) || ui.sideOpen)) showSide();
}
document.addEventListener('click', e => {
  const w = e.target.closest('.why');
  if (w) { const d = w.parentElement.nextElementSibling; const open = d.hidden; d.hidden = !open; w.setAttribute('aria-expanded', open); }
  if (e.target.closest('.why2')) { go(0); selTab('t-week'); }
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
  if (id === 't-bud' && sideOn) drawChart();
}

/* مدل فضایی: فهرست | دَم | خرج و سابقه */
const mqPhone = matchMedia('(max-width:699px)'), mqRow = matchMedia('(max-width:599px)'), mqDesk = matchMedia('(min-width:1100px)');
let view = 1;
const trackX = new Spring(0, 'pane');
// The back gesture closes the open sheet, drawer or side page instead of leaving the app.
let popSelf = false;
const guard = k => { if (history.state?.layer !== k) history.pushState({ layer: k }, ''); };
const unguard = k => { if (history.state?.layer === k) { popSelf = true; history.back(); } };
addEventListener('popstate', () => {
  if (popSelf) popSelf = false;
  else if (layer?.top()) layer.top()();
  else if (view !== 1) go(1);
});
function go(v, focus = true) {
  if (mqPhone.matches) {
    const was = view;
    view = Math.max(0, Math.min(2, v));
    if (view !== was) view === 1 ? unguard('page') : guard('page');
    trackX.t = -view;
    if (RM) { trackX.p = trackX.t; anim($(['#pSide', '#pCore', '#pList'][view]), [{ opacity: 0 }, { opacity: 1 }], 'pane', { fill: 'none' }); }
    app.dataset.v = view;
    $$('#pager [data-go]').forEach(b => b.setAttribute('aria-current', +b.dataset.go === view));
    $('#pgBar').style.right = ((2 - view + 0.5) * 33.333 - 11) + '%';
    ['#pSide', '#pCore', '#pList'].forEach((q, i) => { $(q).inert = i !== view; });
    if (focus && view !== 1) setTimeout(() => $(view === 2 ? '#listH' : '#sideH').focus?.(), RM ? 0 : 250);
    reveal();
    wake();
  } else if (v === 0 && !mqDesk.matches) layerMod().then(m => m.openSide());
  else if (v === 1 && !mqDesk.matches) layer?.closeSide();
}
$$('#pager [data-go]').forEach(b => { b.onclick = () => go(+b.dataset.go); });
// Swiping between pages: pager.js, loaded on the first touch.
const pagerMod = lazy(() => import('./pager.js').then(m => m.init(ui)));
$('#world').addEventListener('pointerdown', e => {
  if (!mqPhone.matches || e.target.closest('input,.sheet,.tray .go,.row,.strip')) return;
  const s = { x: e.clientX, y: e.clientY, t: performance.now(), base: trackX.p, id: e.pointerId };
  pagerMod().then(down => down(s));
});

/* برگه‌ها و کشوی کنار: layer.js */
let layer = null;
const layerMod = lazy(() => import('./layer.js').then(m => { m.init(ui); return (layer = m); }));
const openSheet = id => layerMod().then(m => m.openSheet(id));
const closeSheet = () => layer?.closeSheet();
$('#tbSide').onclick = () => layerMod().then(m => m.openSide());
document.addEventListener('keydown', e => {
  if (ui.trapped) return;
  if (e.key === 'Escape') {
    if (state === 'think') { askApi?.stopThink(); return; }
    if (state === 'answer') { trayMod().then(m => m.dropAll()); return; }
    if (view !== 1) go(1);
  }
  if (!/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
    if (e.key === '/') { e.preventDefault(); q.focus(); }
    if (mqPhone.matches && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('[role=tablist]')) go(view + (e.key === 'ArrowRight' ? 1 : -1));
  }
});

/* اشتراک، پیوند باز‌شده و برگهٔ قلم: فقط هنگام نیاز */
$('#shareBtn').onclick = () => { openSheet('#shShare'); sheetsMod().then(m => m.share(ui)); };
const openLink = () => { if (location.hash.startsWith('#s=')) sheetsMod().then(m => m.openLink(ui)); };
addEventListener('hashchange', openLink);

/* دَم: حالت‌ها */
let state = 'idle';
const SH = { L: new Spring(0.12, 'state'), K: new Spring(0, 'state'), A: new Spring(0, 'state'), amp: new Spring(0, 'amp'), cx: new Spring(0, 'pool'), cy: new Spring(0, 'pool'), S: new Spring(90, 'pool'), glow: new Spring(0, 'amp') };
let CW = 0, CH = 0;
const core = $('#pCore'), voice = $('#voice'), und = $('#und'), tray = $('#tray'), q = $('#q');
function dockTop() {
  const d = $('#dock').getBoundingClientRect(), c = core.getBoundingClientRect();
  return { y: d.top - c.top, x: d.left + d.width / 2 - c.left };
}
function poolTarget() {
  CW = core.clientWidth;
  CH = core.clientHeight;
  const avail = Math.min(CH, dockTop().y);
  // Landscape phone: دَم small in its own side column, the tray in the other.
  if (app.classList.contains('land')) { const s = Math.min(CW * 0.07, avail * 0.16); return { x: CW * 0.82, y: Math.max(s * 1.6 + 8, avail * 0.3), S: s }; }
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
  const land = app.classList.contains('land');
  const mw = land ? CW * 0.64 - 24 : Math.min(560, CW - 40), tt = land ? 8 : t.y + t.S * 1.3 + 14;
  Object.assign(tray.style, { top: tt + 'px', width: mw + 'px', left: (land ? 12 : (CW - mw) / 2) + 'px', right: 'auto', maxHeight: dockTop().y - tt - 8 + 'px' });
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
    return { key: d.name, n: nameOf(d.name), M: d.M, when: left <= 0 ? 'امروز' : left === 1 ? 'فردا' : `${fa(left)} روز دیگر`, why: `${fa(Math.round(d.days))} روز گذشته؛ معمولاً هر ${fa(round(d.M, 1))} روز`, reason: `هر ${fa(Math.round(d.M))} روز می‌خری` };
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
$('#due').addEventListener('focusin', e => { if (mqRow.matches) e.target.closest('.due-p')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
function renderDue() {
  const box = $('#due');
  if (!mqPhone.matches) { box.innerHTML = ''; return; }
  const items = dueList().slice(0, mqRow.matches || innerHeight >= 700 ? 3 : 2);
  box.innerHTML = items.map((d, i) => `<div class="due-p" role="group" aria-label="${esc(d.n)}، ${d.when}" style="animation-delay:${RM ? 0 : 220 + i * 180}ms"><button type="button" data-due="${esc(d.key)}" aria-label="افزودن ${esc(d.n)}؛ ${d.why}"><span class="dot" aria-hidden="true" style="animation-delay:${i * 1.3}s"></span><span><span>${esc(d.n)}<i>، ${d.when}</i></span><small>${d.reason}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" class="x" data-dismiss="${esc(d.key)}" aria-label="فعلاً نه: ${esc(d.n)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('');
  $$('#due .due-p').forEach((p, i) => {
    const main = p.querySelector('[data-due]');
    main.onclick = () => {
      p.classList.add('off');
      addRows([], main, { kind: 'suggest', suggestion: main.dataset.due });
      setTimeout(() => { const nx = (p.nextElementSibling || p.previousElementSibling)?.querySelector('[data-due]'); p.remove(); placeDue(); if (document.activeElement === document.body && nx) nx.focus(); }, RM ? 0 : 230);
    };
    const no = () => import('./due.js').then(m => m.notNow(ui, p, items[i]));
    p.querySelector('.x').onclick = no;
    p.onkeydown = e => { if (e.key === 'Delete') { e.preventDefault(); no(); } };
  });
  placeDue();
}

// Under 600px the pills sit in one row under the sentence, scrolling sideways if they do not fit.
// From 600px they sit on a ring around دَم at equal angles; the rotation that keeps them off the sentence (and the gap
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
function placeDue(move) {
  const bs = $$('#due .due-p:not(.off,.x-out)'), box = $('#due');
  if (!bs.length) return;
  if (box.classList.toggle('strip', mqRow.matches)) {
    bs.forEach(b => { b.hidden = false; b.style.left = b.style.top = ''; });
    box.style.top = (textBox()?.b ?? poolTarget().y + poolTarget().S) + 10 + 'px';
    return;
  }
  box.style.top = '';
  const t = poolTarget(), floor = dockTop().y - DUE_EDGE;
  const text = textBox();
  bs.forEach(b => { b.hidden = false; });
  const size = bs.map(b => ({ w: b.offsetWidth || 110, h: b.offsetHeight || 44 }));
  const layout = (n, rot) => size.slice(0, n).map(({ w, h }, i) => {
    const a = (rot + (i * 360) / n) * (Math.PI / 180), dx = Math.cos(a), dy = Math.sin(a);
    const d = t.S * 1.3 + Math.abs(dx) * w / 2 + Math.abs(dy) * h / 2;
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
    if (!p) return;
    const ox = parseFloat(b.style.left), oy = parseFloat(b.style.top);
    b.style.left = p.x + 'px';
    b.style.top = p.y + 'px';
    if (move && !RM && ox) anim(b, [{ transform: `translate(calc(-50% + ${ox - p.x}px),calc(-50% + ${oy - p.y}px))` }, { transform: 'translate(-50%,-50%)' }], 'pane', { fill: 'none' });
  });
}

/* زبان طبیعی و صدا: ask.js */
const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const hideMic = () => { $('#mic').hidden = true; };
if (!SR) hideMic();
else SR.available?.({ langs: ['fa-IR'], processLocally: false }).then(a => { if (a === 'unavailable') hideMic(); }).catch(() => {});
let askApi = null;
const askMod = lazy(() => import('./ask.js').then(m => { m.init(ui); return (ui.ask = askApi = m); }));
const wakeAsk = e => {
  q.removeEventListener('focus', wakeAsk);
  q.removeEventListener('input', wakeAsk);
  askMod().then(m => m.replay(e.type));
};
// Enter before ask.js is in: the disabled send button would swallow it, so it is queued and sent once on load.
let queued = null;
q.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || askApi || e.isComposing) return;
  e.preventDefault();
  queued ??= askMod().then(m => m.send());
});
q.addEventListener('focus', wakeAsk);
q.addEventListener('input', wakeAsk);
$('#ask').onsubmit = e => { e.preventDefault(); askMod().then(m => m.send()); };
$('#mic').onclick = () => askMod().then(m => m.mic());

function stepDrops(now, dt) {
  ui.drops.forEach(d => {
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
  ui.drops = ui.drops.filter(d => !(d.phase === 2 && d.r.p < 0.3));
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
    W.draw({ t: RM ? 14 : t, cssWidth: core.clientWidth, cx: SH.cx.p, cy: SH.cy.p, S: SH.S.p, L: SH.L.p, K: SH.K.p, A: SH.A.p, amp: Math.min(1.5, Math.abs(SH.amp.p)), glow: SH.glow.p, ix: di.x, iy: di.y + 20, list: ui.drops });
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
  if (ui.micOn) SH.amp.p = 0.6 + 0.5 * Math.abs(Math.sin(now / 170)) * Math.abs(Math.sin(now / 530));
  stepDrops(now, dt);
  if (mqPhone.matches) { trackX.step(dt); $('#track').style.transform = `translateX(${(trackX.p * 100) / 3}%)`; }
  const coreVisible = !mqPhone.matches || Math.abs(trackX.p + 1) < 0.98;
  const calm = state === 'idle' && !ui.drops.length && SH.glow.p < 0.02 && Math.abs(SH.amp.p) < 0.02;
  if (coreVisible && !(calm && skip++ % 2)) draw((now - t0) / 1000);
  const moving = ui.drops.length || !trackX.rest || Object.values(SH).some(s => !s.rest);
  if (document.hidden || (RM && !moving && !ui.micOn) || (!coreVisible && trackX.rest)) { running = false; return; }
  requestAnimationFrame(frame);
}
function wake() { if (!running && !document.hidden) { running = true; lastT = performance.now(); acc = []; requestAnimationFrame(frame); } }

const ui = {
  get S() { return S; },
  get state() { return state; },
  get view() { return view; },
  get glOK() { return glOK; },
  micOn: false, trapped: false, sideOpen: false, drops: [], ask: null, RM, SH, q, voice, und, core, tray, mqPhone,
  act, toast, announce, renderList, refreshSide, positions, flip, pulse, addRows, openSheet, closeSheet, runAuto, renderDue, placeDue, poolTarget, dueList, trackX, guard, unguard, loadListx: () => listxMod(), get listx() { return listx; }, go, reveal, renderAll, setState, wake, idleVoice,
};

function renderAll() {
  renderList();
  if (state === 'idle') idleVoice();
  later(refreshSide);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { runAuto(); renderAll(); wake(); } });
addEventListener('storage', () => { S = store.load(); renderAll(); });
function onResize() {
  app.classList.toggle('land', innerHeight < 480 && innerWidth > innerHeight);
  sizeGL();
  layoutCore(true);
  if (mqPhone.matches) trackX.p = trackX.t = -view;
  else { $('#track').style.transform = ''; ['#pSide', '#pCore', '#pList'].forEach(s => { $(s).inert = false; }); }
  go(view, false);
  reveal();
  renderDue();
  wake();
}
addEventListener('resize', onResize);
runAuto();
renderList();
idleVoice();
onResize();
setState('idle');
openLink();
document.fonts?.ready.then(placeDue);
// Updates. A new service worker that takes over reloads the page once, unless something is being typed or is
// open; then a toast offers it. The guard is per version and per tab, and the first install never reloads.
const sw = navigator.serviceWorker;
if (sw) {
  const UPDATE_EVERY = 10 * 60e3;
  let had = !!sw.controller, reg = null, checked = 0, composing = false, reloading = false;
  const check = () => { if (reg && Date.now() - checked > UPDATE_EVERY) { checked = Date.now(); reg.update().catch(() => {}); } };
  const ask = w => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = e => r(e.data); w.postMessage('version?', [ch.port2]); setTimeout(() => r('?'), 1000); });
  addEventListener('compositionstart', () => { composing = true; }, true);
  addEventListener('compositionend', () => { composing = false; }, true);
  sw.addEventListener('message', e => { if (e.data === 'version?') e.ports[0]?.postMessage('page'); });
  sw.addEventListener('controllerchange', async () => {
    if (!had) { had = true; return; }
    if (reloading) return;
    const key = 'ssl-reloaded-' + await ask(sw.controller);
    const a = document.activeElement, busy = composing || (a?.matches('input,textarea') && a.value.trim()) || ui.trapped || state === 'answer' || state === 'think';
    if (busy || sessionStorage.getItem(key)) { toast('نسخهٔ تازه آماده است', null, { label: 'تازه کن', run: () => location.reload() }); return; }
    sessionStorage.setItem(key, '1');
    reloading = true;
    location.reload();
  });
  sw.register('sw.js').then(r => { reg = r; check(); });
  sw.startMessages();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
