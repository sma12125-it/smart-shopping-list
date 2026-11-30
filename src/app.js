import { CUSTOM_SYMBOLS, SYMBOLS, parseEntry, search } from './catalog.js';
import { toFa } from './num.js';
import { DAY, median, suggestions } from './suggest.js';
import { anim, flySeed, timing } from './motion.js';
import * as store from './store.js';

const $ = s => document.querySelector(s);
const app = $('#app');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const sym = (k, cls = 'sym') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${SYMBOLS[k] ?? SYMBOLS.circle}</svg>`;
const qtyText = qs => qs.map(([q, u]) => `${toFa(q)} ${u}`).join(' و ');
const qtyHTML = qs => qs.map(([q, u]) => `${toFa(q)} ${esc(u)}`).join('<span class="and">و</span>');
const PLUS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const NEW_PLACE = '<svg class="sym" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
const SEEDS = [[17, 17], [11, 17], [23, 17], [14, 11.8], [20, 11.8], [14, 22.2], [20, 22.2], [8, 11.8], [26, 11.8], [8, 22.2], [26, 22.2], [17, 6.6], [17, 27.4], [11, 6.6], [23, 6.6], [11, 27.4], [23, 27.4]];
const BOUGHT_WINDOW = 7 * DAY;
const seeds = n => SEEDS.map(([x, y], i) => `<circle class="${i < n ? 's' : 'e'}" cx="${x}" cy="${y}" r="2.6"/>`).join('');
const UNDO_MS = 700;

let S = store.load();
const persist = () => store.save(S);
const pending = new Map();
const gathering = new Set();
let flashId = null;
let shownSuggestions = new Set();

const dayFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long' });
const weekdayFmt = new Intl.DateTimeFormat('fa-IR', { weekday: 'long' });
const startOfDay = t => new Date(t).setHours(0, 0, 0, 0);
const parts = t => Object.fromEntries(dayFmt.formatToParts(t).map(x => [x.type, x.value]));

function when(t, now) {
  if (now - t < 5 * 60e3) return 'همین حالا';
  const days = Math.round((startOfDay(now) - startOfDay(t)) / DAY);
  if (days === 0) return 'امروز';
  if (days === 1) return 'دیروز';
  if (days < 7) return weekdayFmt.format(t);
  const p = parts(t);
  return `${p.day} ${p.month}`;
}

const row = id => document.querySelector(`.item[data-id="${id}"]`);
const nameOf = key => S.items[key].name;
const placeOf = key => store.placeById(S, store.placeOf(S, key));

function render() {
  const now = Date.now();
  const groups = $('#groups');
  groups.replaceChildren();
  let left = 0;
  for (const P of store.allPlaces(S)) {
    const its = S.list.filter(i => !gathering.has(i.id) && store.placeOf(S, i.key) === P.id);
    if (!its.length) continue;
    left += its.length;
    const sec = document.createElement('section');
    sec.className = 'group';
    sec.dataset.k = `g-${P.id}`;
    sec.innerHTML = `<div class="gh">${sym(P.sym)}<b>${esc(P.name)}</b><span>${toFa(its.length)}</span></div><ul class="items"></ul>`;
    sec.querySelector('ul').append(...its.map(itemRow));
    groups.append(sec);
  }
  const p = parts(now);
  const date = `${p.weekday} ${p.day} ${p.month}`;
  $('#sub').innerHTML = left ? `${date}، <b>${toFa(left)}</b> قلم مانده` : date;
  const sugg = renderSuggestions(now);
  renderBasket(now);
  app.classList.toggle('is-empty', !S.list.length && !sugg && !S.log.length);
  flashId = null;
}

function itemRow(it) {
  const name = esc(nameOf(it.key));
  const P = placeOf(it.key);
  const done = pending.has(it.id);
  const li = document.createElement('li');
  li.className = 'item' + (done ? ' done' : '') + (it.id === flashId ? ' flash' : '');
  li.dataset.k = `i-${it.id}`;
  li.dataset.id = it.id;
  li.innerHTML = `<button class="chk" role="checkbox" aria-checked="${done}" aria-label="خریدم: ${name}"><span class="o"></span><span class="f"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 7.3l2.6 2.6L11 4.4"/></svg></span></button>
    <div class="body"><span class="n">${name}<i></i></span><span class="q">${qtyHTML(it.qs)}</span></div>
    <button class="pl" aria-label="محل خرید ${name}: ${esc(P.name)}">${sym(P.sym)}</button>`;
  li.querySelector('.chk').onclick = () => toggleCheck(it.id);
  li.querySelector('.body').onclick = () => toggleCheck(it.id);
  li.querySelector('.pl').onclick = () => openPlace(it.id);
  return li;
}

/* پیشنهاد */
function renderSuggestions(now) {
  const box = $('#sugg');
  const wasHidden = box.hidden;
  const list = suggestions(store.suggestable(S), { now, inList: new Set(S.list.map(i => i.key)) });
  box.hidden = !list.length;
  $('#sugRows').replaceChildren(...list.map(suggestionRow));
  const fresh = list.filter(s => !shownSuggestions.has(s.name)).map(s => s.name);
  shownSuggestions = new Set(list.map(s => s.name));
  if (list.length && wasHidden) arrive();
  else for (const key of fresh) {
    const el = document.querySelector(`[data-k="s-${CSS.escape(key)}"]`);
    if (el) anim(el, [{ opacity: 0, transform: 'scale(.96) translateY(6px)' }, { opacity: 1, transform: 'none' }], 'arrive', { fill: 'backwards' });
  }
  return list.length;
}

function suggestionRow(s) {
  const rec = S.items[s.name];
  const d = document.createElement('div');
  d.className = 'srow';
  d.dataset.k = `s-${s.name}`;
  d.innerHTML = `<div class="nm">${esc(rec.name)}<span>${toFa(rec.qty)} ${esc(rec.unit)}</span></div>
    <button class="b-quiet">${PLUS}اضافه کن</button>
    <button class="b-ghost">فعلاً نه</button>
    <div class="meta">${toFa(Math.round(s.days))} روز از خرید قبلی، معمولاً هر ${toFa(Math.max(1, Math.round(s.M)))} روز<span class="prog"><i style="width:${Math.min(100, Math.round(s.lag * 100))}%"></i></span></div>`;
  const [add, no] = d.querySelectorAll('button');
  add.onclick = () => acceptSuggestion(d, s.name);
  no.onclick = () => dismissSuggestion(d, s);
  return d;
}

function arrive() {
  const box = $('#sugg');
  if (reduced.matches) return anim(box, [{ opacity: 0 }, { opacity: 1 }], 'arrive');
  const h = box.offsetHeight;
  box.animate([{ height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0 }, { height: `${h}px`, paddingTop: '16px', paddingBottom: '8px', opacity: 1 }], timing('reflow'));
  box.querySelectorAll('.srow').forEach((r, i) => anim(r, [{ opacity: 0, transform: 'scale(.96) translateY(6px)' }, { opacity: 1, transform: 'none' }], 'arrive', { delay: 180 + i * 90, fill: 'backwards' }));
  $('#breath').animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.35)', opacity: 0.75 }, { transform: 'scale(1)', opacity: 1 }], { duration: 2400, iterations: 3, easing: 'cubic-bezier(.45,0,.55,1)', delay: 300 });
}

function acceptSuggestion(d, key) {
  const from = d.getBoundingClientRect();
  flipRender(() => { flashId = store.acceptSuggestion(S, key).id; });
  const el = document.querySelector('.item.flash');
  if (!el) return;
  const to = el.getBoundingClientRect();
  anim(el, [{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` }, { transform: 'none' }], 'move', { fill: 'none' });
}

async function dismissSuggestion(d, s) {
  await anim(d, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.97)' }], 'gather').finished;
  let rec;
  flipRender(() => { rec = store.rejectSuggestion(S, s.name, Date.now()); });
  toast(rec.suggest
    ? `${rec.name} تا حدود ${toFa(Math.round(s.M * 1.5))} روز پیشنهاد نمی‌شود`
    : `پیشنهاد ${rec.name} خاموش شد؛ از دکمهٔ محل قلم روشنش کن`);
}

/* خریده‌شده */
function renderBasket(now) {
  const recent = S.log.map((b, i) => ({ ...b, i })).filter(b => now - b.t < BOUGHT_WINDOW);
  $('#pom').innerHTML = seeds(recent.length);
  $('#bLbl').innerHTML = `خریده‌شده <span class="cnt">${toFa(recent.length)}</span>`;
  const last = recent[0];
  $('#bLast').textContent = last ? nameOf(last.key) + (now - last.t < 5 * 60e3 ? ' — همین حالا' : '') : '';
  const items = recent.map((b, n) => {
    const li = document.createElement('li');
    const name = nameOf(b.key);
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-label', `برگرداندن ${name} به فهرست`);
    li.innerHTML = `<s>${esc(name)}</s><small>${when(b.t, now)}</small>`;
    li.onclick = () => bringBack(b.i, n);
    li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bringBack(b.i, n); } };
    return li;
  });
  const stats = document.createElement('li');
  stats.className = 'stats-row';
  stats.innerHTML = '<button class="stats">خروجی آمار محلی</button>';
  stats.firstChild.onclick = exportStats;
  $('#boughtList').replaceChildren(...items, stats);
}

function bringBack(index, position) {
  const key = S.log[index].key;
  flipRender(() => {
    store.restore(S, index, Date.now());
    flashId = S.list.find(i => i.key === key)?.id;
  });
  const rows = $('#boughtList').querySelectorAll('li[role=button]');
  (rows[Math.min(position, rows.length - 1)] ?? $('#basket')).focus();
}

$('#basket').onclick = () => {
  const open = !$('#dock').classList.contains('open');
  $('#dock').classList.toggle('open', open);
  $('#basket').setAttribute('aria-expanded', open);
};

/* FLIP */
function snap() {
  return new Map([...app.querySelectorAll('[data-k]')].map(el => [el.dataset.k, { r: el.getBoundingClientRect(), el, head: el.querySelector('.gh')?.getBoundingClientRect() }]));
}

function flipRender(mutate, spring = 'reflow', moverId) {
  const before = snap();
  mutate();
  persist();
  render();
  const after = snap();
  const base = app.getBoundingClientRect();
  for (const [k, b] of before) {
    if (!k.startsWith('g-') || after.has(k)) continue;
    // Only the group heading closes in place; the item that left travels on its own.
    const ghost = b.el.querySelector('.gh').cloneNode(true);
    Object.assign(ghost.style, { position: 'absolute', left: `${b.head.left - base.left}px`, top: `${b.head.top - base.top}px`, width: `${b.head.width}px`, pointerEvents: 'none' });
    app.append(ghost);
    anim(ghost, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.97)' }], 'reflow').finished.then(() => ghost.remove());
  }
  for (const [k, a] of after) {
    const b = before.get(k);
    if (!b) {
      if (k.startsWith('g-') || k.startsWith('i-')) anim(a.el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 'open', { fill: 'none' });
      continue;
    }
    const dx = b.r.left - a.r.left, dy = b.r.top - a.r.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    const mover = k === `i-${moverId}`;
    if (mover) a.el.style.zIndex = 5;
    anim(a.el, [{ transform: `translate(${dx}px,${dy}px)${mover ? ' scale(1.03)' : ''}` }, { transform: 'none' }], mover ? 'move' : spring, { fill: 'none' })
      .finished.then(() => { a.el.style.zIndex = ''; });
    if (mover && !reduced.matches) a.el.animate([{ boxShadow: '0 12px 28px -12px rgba(31,29,26,.35)' }, { boxShadow: '0 0 0 rgba(0,0,0,0)' }], { duration: timing('move').duration, easing: 'ease-out' });
  }
}

/* تیک: پرشدن، خط، مکث برگشت، جمع‌شدن، دانه، نشستن در انار */
function toggleCheck(id) {
  const li = row(id);
  if (!li || gathering.has(id)) return;
  const chk = li.querySelector('.chk'), fill = li.querySelector('.f'), tick = fill.querySelector('path'), strike = li.querySelector('.n i');
  if (pending.has(id)) {
    clearTimeout(pending.get(id));
    pending.delete(id);
    li.classList.remove('done');
    chk.setAttribute('aria-checked', 'false');
    if (!reduced.matches) {
      anim(fill, [{ transform: 'scale(1)' }, { transform: 'scale(0)' }], 'check');
      anim(strike, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 'gather');
    }
    tick.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: 16 }], { duration: 120, fill: 'both' });
    return;
  }
  chk.setAttribute('aria-checked', 'true');
  li.classList.add('done');
  navigator.vibrate?.(8);
  tick.animate([{ strokeDashoffset: 16 }, { strokeDashoffset: 0 }], { duration: reduced.matches ? 1 : 200, delay: reduced.matches ? 0 : 80, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'both' });
  if (!reduced.matches) {
    anim(fill, [{ transform: 'scale(.4)' }, { transform: 'scale(1)' }], 'check');
    anim(strike, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 'gather', { delay: 120 });
  }
  pending.set(id, setTimeout(() => { pending.delete(id); gather(id); }, UNDO_MS));
}

async function gather(id) {
  const li = row(id);
  gathering.add(id);
  if (li) {
    const group = li.closest('.group');
    const lastInGroup = group.querySelectorAll('.item').length === 1;
    const collapsing = lastInGroup ? group : li;
    if (reduced.matches) {
      await anim(li, [{ opacity: 1 }, { opacity: 0 }], 'gather', { fill: 'forwards' }).finished;
    } else {
      const r = li.querySelector('.chk .o').getBoundingClientRect();
      const pom = $('#pom');
      const t = pom.getBoundingClientRect();
      const seed = document.createElement('div');
      seed.className = 'seed';
      document.body.append(seed);
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      seed.style.transform = `translate(${from.x}px,${from.y}px) scale(2)`;
      anim(li.querySelector('.body'), [{ opacity: 1, transform: 'scaleX(1)' }, { opacity: 0, transform: 'scaleX(.6)' }], 'gather');
      collapsing.style.overflow = 'hidden';
      const collapse = anim(collapsing, [{ height: `${collapsing.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: lastInGroup ? 0 : 1, marginTop: '0px', borderBottomWidth: '0px' }], 'gather', { delay: 120 });
      await flySeed(from, { x: t.left + t.width / 2, y: t.top + t.height / 2 }, (x, y, p) => { seed.style.transform = `translate(${x}px,${y}px) scale(${2 - p})`; });
      seed.remove();
      pom.innerHTML = seeds(S.log.filter(b => Date.now() - b.t < BOUGHT_WINDOW).length + 1);
      anim(pom, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 'land');
      await collapse.finished;
    }
  }
  store.check(S, id, Date.now());
  gathering.delete(id);
  persist();
  render();
}

/* سینی */
const tray = $('#tray'), scrim = $('#scrim');
let trayOpen = false, returnFocus = null;

function setBackgroundInert(on) {
  for (const el of app.children) {
    if (el === tray || el === scrim) continue;
    el.toggleAttribute('inert', on);
  }
}

const isFocusable = el => !el.disabled && el.tabIndex !== -1 && !el.closest('.pane:not(.on)') && el.getClientRects().length;
const trayFocusables = () => [...tray.querySelectorAll('button, input, [tabindex]')].filter(isFocusable);

function showPane(id) {
  const prevH = trayOpen ? tray.offsetHeight : 0;
  tray.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === id));
  const pane = $(`#${id}`);
  tray.setAttribute('aria-labelledby', pane.querySelector('h3').id);
  if (!trayOpen) {
    trayOpen = true;
    returnFocus = document.activeElement;
    tray.style.visibility = 'visible';
    tray.style.opacity = '';
    scrim.classList.add('on');
    setBackgroundInert(true);
    if (reduced.matches) anim(tray, [{ opacity: 0 }, { opacity: 1 }], 'tray');
    else anim(tray, [{ transform: 'translate(-50%,120%)' }, { transform: 'translate(-50%,0)' }], 'tray');
  } else {
    const h = tray.offsetHeight;
    if (prevH && prevH !== h && !reduced.matches) anim(tray, [{ height: `${prevH}px` }, { height: `${h}px` }], 'tray', { fill: 'none' });
    if (reduced.matches) anim(pane, [{ opacity: 0 }, { opacity: 1 }], 'tray', { fill: 'none' });
    else anim(pane, [{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }], 'tray', { fill: 'none' });
  }
  pane.querySelector('button, input')?.focus({ preventScroll: true });
}

async function closeTray() {
  if (!trayOpen) return;
  trayOpen = false;
  scrim.classList.remove('on');
  if (reduced.matches) {
    await anim(tray, [{ opacity: 1 }, { opacity: 0 }], 'tray', { fill: 'forwards' }).finished;
  } else {
    await anim(tray, [{ transform: 'translate(-50%,0)' }, { transform: 'translate(-50%,120%)' }], 'tray').finished;
  }
  if (!trayOpen) {
    tray.style.visibility = 'hidden';
    tray.style.opacity = '';
    setBackgroundInert(false);
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }
}
scrim.onclick = closeTray;
tray.querySelectorAll('[data-close]').forEach(b => { b.onclick = closeTray; });
document.addEventListener('keydown', e => {
  if (!trayOpen) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeTray();
    return;
  }
  if (e.key !== 'Tab') return;
  const list = trayFocusables();
  if (!list.length) { e.preventDefault(); return; }
  const i = list.indexOf(document.activeElement);
  if (e.shiftKey) {
    if (i <= 0) { e.preventDefault(); list.at(-1).focus(); }
  } else if (i === -1 || i === list.length - 1) {
    e.preventDefault();
    list[0].focus();
  }
});

const press = el => anim(el, [{ transform: 'scale(.94)' }, { transform: 'scale(1)' }], 'press');

/* پرسش بسامد: فقط برای قلمی که پیشنهادش روشن است */
let freqKey = null;
function askFreq(key) {
  freqKey = key;
  $('#freqItem').textContent = `«${nameOf(key)}» اضافه شد`;
  $('#freqNote').textContent = 'اختیاری؛ پیشنهادها از همین هفته شروع می‌شوند.';
  $('#freqNote').className = 'note';
  tray.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', 'false'));
  showPane('pFreq');
}
tray.querySelectorAll('.seg button').forEach(b => {
  b.onclick = () => {
    tray.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    press(b);
    store.setUsual(S, freqKey, Number(b.dataset.d));
    persist();
    $('#freqNote').textContent = `ثبت شد؛ حدود هر ${toFa(b.dataset.d)} روز یادآوری می‌شود.`;
    $('#freqNote').className = 'note ok';
    setTimeout(closeTray, 900);
  };
});

/* انتخاب جا */
let placeItemId = null;
const placeChip = (P, selected) => `<button class="chip" data-p="${P.id}" aria-pressed="${selected}">${sym(P.sym)}${esc(P.name)}</button>`;
const suggestLabel = key => (S.items[key].suggest ? 'پیشنهاد: روشن' : 'پیشنهاد: خاموش');

function openPlace(id) {
  const it = S.list.find(i => i.id === id);
  if (!it) return;
  placeItemId = id;
  $('#placeItem').textContent = nameOf(it.key);
  const current = store.placeOf(S, it.key);
  $('#pgrid').innerHTML = store.allPlaces(S).map(P => placeChip(P, P.id === current)).join('') + `<button class="chip chip-new" id="addPlace">${NEW_PLACE}جای دیگر</button>`;
  $('#pgrid').querySelectorAll('.chip[data-p]').forEach(c => { c.onclick = () => choosePlace(c.dataset.p, c); });
  $('#addPlace').onclick = openNew;
  $('#placeSuggest').textContent = suggestLabel(it.key);
  showPane('pPlace');
}

async function choosePlace(pid, chip) {
  const it = S.list.find(i => i.id === placeItemId);
  $('#pgrid').querySelectorAll('.chip[data-p]').forEach(x => x.setAttribute('aria-pressed', String(x === chip)));
  if (chip) press(chip);
  if (!it) return closeTray();
  await new Promise(r => setTimeout(r, reduced.matches ? 0 : 160));
  await closeTray();
  if (store.placeOf(S, it.key) === pid) return;
  flipRender(() => store.setPlace(S, it.key, pid), 'move', it.id);
  toast(`${nameOf(it.key)} ← ${store.placeById(S, pid).name}`);
}

$('#placeSuggest').onclick = () => {
  const it = S.list.find(i => i.id === placeItemId);
  store.toggleSuggest(S, it.key);
  persist();
  $('#placeSuggest').textContent = suggestLabel(it.key);
};
$('#placeRemove').onclick = async () => {
  const id = placeItemId;
  const items = [...document.querySelectorAll('.item')];
  const i = items.findIndex(el => Number(el.dataset.id) === id);
  const neighborId = items[i + 1]?.dataset.id ?? items[i - 1]?.dataset.id;
  returnFocus = null;
  await closeTray();
  flipRender(() => store.remove(S, id));
  const target = (neighborId && document.querySelector(`.item[data-id="${neighborId}"] .pl`)) ?? inp;
  target.focus({ preventScroll: true });
};

/* جای تازه */
let newSym = CUSTOM_SYMBOLS[0];
function openNew() {
  newSym = CUSTOM_SYMBOLS[0];
  $('#newName').value = '';
  $('#saveNew').disabled = true;
  $('#newNote').textContent = '';
  $('#syms').innerHTML = CUSTOM_SYMBOLS.map(k => `<button data-s="${k}" aria-pressed="${k === newSym}" aria-label="نشانه">${sym(k)}</button>`).join('');
  $('#syms').querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      newSym = b.dataset.s;
      $('#syms').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      press(b);
    };
  });
  showPane('pNew');
}
$('#newName').maxLength = store.PLACE_NAME_MAX;
$('#newName').oninput = e => {
  const v = e.target.value.trim();
  const taken = v && store.placeNameTaken(S, v);
  $('#saveNew').disabled = !v || taken;
  $('#newNote').textContent = taken ? 'این جا را داری.' : '';
};
$('#backNew').onclick = () => (placeItemId ? openPlace(placeItemId) : closeTray());
$('#saveNew').onclick = () => {
  const P = store.addPlace(S, $('#newName').value, newSym);
  if (!P) return;
  persist();
  if (placeItemId) return choosePlace(P.id, null);
  qaPlace = P.id;
  closeTray();
  renderQaChips();
};

/* افزودن سریع: تطبیق، جا، تجمیع */
const inp = $('#inp'), ac = $('#ac'), addBtn = $('#addBtn');
let hits = [], hl = 0, parsed = {}, typingSince = 0, qaPlace = null;

function renderQaChips() {
  const box = $('#qaChips');
  if (!inp.value.trim()) return box.classList.remove('on');
  const selected = qaPlace ?? hits[hl]?.place ?? 'super';
  box.innerHTML = '<span class="k">کجا؟</span>' + store.allPlaces(S).map(P => placeChip(P, P.id === selected)).join('') + `<button class="chip chip-new" id="qaNew" aria-label="جای دیگر">${NEW_PLACE}</button>`;
  box.classList.add('on');
  box.querySelectorAll('.chip[data-p]').forEach(c => {
    c.onclick = () => {
      qaPlace = c.dataset.p;
      box.querySelectorAll('.chip[data-p]').forEach(x => x.setAttribute('aria-pressed', String(x === c)));
      press(c);
    };
  });
  $('#qaNew').onclick = () => { placeItemId = null; openNew(); };
}

function paintHits(animate) {
  const q = esc(parsed.name ?? '');
  ac.innerHTML = hits.map((c, i) => {
    const name = esc(c.name);
    const at = q ? name.indexOf(q) : -1;
    const shown = at < 0 ? name : `${name.slice(0, at)}<mark>${q}</mark>${name.slice(at + q.length)}`;
    const P = store.placeById(S, c.place);
    return `<li role="option" data-i="${i}" class="${i === hl ? 'hl' : ''}" aria-selected="${i === hl}"><b>${shown}</b><span class="u">${toFa(parsed.qty ?? c.qty)} ${esc(parsed.unit ?? c.unit)}</span><span class="p">${sym(P.sym)}${esc(P.name)}</span></li>`;
  }).join('');
  ac.classList.toggle('on', hits.length > 0);
  if (animate && !reduced.matches) ac.querySelectorAll('li').forEach((li, i) => anim(li, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 'open', { delay: i * 30, fill: 'backwards' }));
  renderQaChips();
}

inp.addEventListener('input', () => {
  const v = inp.value.trim();
  if (v && !typingSince) typingSince = performance.now();
  if (!v) { typingSince = 0; qaPlace = null; }
  addBtn.disabled = !v;
  parsed = parseEntry(v);
  hits = search(parsed.name, store.entries(S));
  hl = 0;
  paintHits(true);
});
inp.addEventListener('keydown', e => {
  if (!hits.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    hl = (hl + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
    paintHits(false);
  } else if (e.key === 'Escape') {
    hits = [];
    paintHits(false);
  }
});
ac.addEventListener('click', e => {
  const li = e.target.closest('li');
  if (li) commit(hits[+li.dataset.i]);
});
$('#qa').addEventListener('submit', e => {
  e.preventDefault();
  if (inp.value.trim()) commit(hits[hl]);
});

function commit(hit) {
  const entry = { name: hit ? hit.name : parsed.name, qty: parsed.qty, unit: parsed.unit, place: qaPlace ?? undefined };
  let r;
  flipRender(() => {
    r = store.add(S, entry, { ms: typingSince && performance.now() - typingSince });
    flashId = r.id;
  });
  inp.value = '';
  addBtn.disabled = true;
  hits = []; parsed = {}; typingSince = 0; qaPlace = null;
  paintHits(false);
  if (r.merged) {
    row(r.id)?.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' });
    toast(`تجمیع شد: ${r.rec.name} ${qtyText(S.list.find(i => i.id === r.id).qs)}`);
  }
  if (r.isNew && r.rec.suggest) setTimeout(() => askFreq(r.key), reduced.matches ? 0 : 250);
}

/* خروجی متنی و آمار */
$('#share').onclick = async () => {
  if (!S.list.length) return toast('فهرست خالی است');
  const text = ['فهرست خرید', ...store.allPlaces(S).flatMap(P => {
    const its = S.list.filter(i => store.placeOf(S, i.key) === P.id);
    return its.length ? ['', `${P.name}:`, ...its.map(i => `- ${nameOf(i.key)} ${qtyText(i.qs)}`)] : [];
  })].join('\n');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ text }); } catch (err) { if (err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('متن فهرست کپی شد'); } catch { toast('کپی نشد؛ دسترسی کلیپ‌بورد بسته است'); }
};

async function exportStats() {
  const { added, fromSuggestion, accepted, rejected, addMs } = S.stats;
  const report = {
    exportedAt: new Date().toISOString(),
    added, fromSuggestion, accepted, rejected,
    fromSuggestionShare: added ? fromSuggestion / added : null,
    acceptanceRate: accepted + rejected ? accepted / (accepted + rejected) : null,
    medianAddSeconds: addMs.length ? median(addMs) / 1000 : null,
  };
  try { await navigator.clipboard.writeText(JSON.stringify(report, null, 2)); toast('آمار محلی کپی شد'); } catch { toast('کپی نشد؛ دسترسی کلیپ‌بورد بسته است'); }
}

let toastTimer;
function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1900);
}

addEventListener('storage', () => { S = store.load(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
