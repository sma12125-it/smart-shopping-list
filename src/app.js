import { PLACES, parseEntry, search, toFa } from './catalog.js';
import { DAY, median, suggestions } from './suggest.js';
import * as store from './store.js';

const $ = s => document.querySelector(s);
const app = $('#app');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const faH = v => esc(toFa(v)).replace(/[۰-۹٫]+/g, m => `<span class="num">${m}</span>`);
const qtyText = qs => qs.map(([q, u]) => `${toFa(q)} ${u}`).join(' و ');
const qtyHTML = qs => qs.map(([q, u]) => `${faH(q)} ${esc(u)}`).join('<span class="plus">و</span>');

let S = store.load();
const checking = new Set();
let flash = null;
let pressTimer, pressed = false;
const persist = () => store.save(S);

const BOX = '<svg class="box" viewBox="0 0 30 30" aria-hidden="true"><path d="M6.5 5.2 C 11 4.2, 20 4.6, 24.6 5.6 C 25.6 11, 25.2 19, 24.4 24.6 C 18 25.6, 11 25.2, 5.4 24.4 C 4.6 18, 4.8 10, 6.5 5.2 Z"/><path class="tick" d="M8 15.5 L13 21 L24.5 7.5"/></svg>';
const STRIKE = '<svg class="strike" viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true"><path d="M1 9 C 20 5, 35 10, 52 7 S 82 4, 99 6.5" vector-effect="non-scaling-stroke"/></svg>';
const PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';

const dayFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long' });
const weekdayFmt = new Intl.DateTimeFormat('fa-IR', { weekday: 'long' });
const startOfDay = t => new Date(t).setHours(0, 0, 0, 0);

function headerDate(now) {
  const p = Object.fromEntries(dayFmt.formatToParts(now).map(x => [x.type, x.value]));
  return `${p.weekday}، ${faH(p.day)} ${p.month}`;
}

function when(t, now) {
  if (now - t < 5 * 60e3) return 'همین حالا';
  const days = Math.round((startOfDay(now) - startOfDay(t)) / DAY);
  if (days === 0) return 'امروز';
  if (days === 1) return 'دیروز';
  if (days < 7) return weekdayFmt.format(t);
  return faH(dayFmt.formatToParts(t).filter(x => x.type === 'day' || x.type === 'month').map(x => x.value).join(' '));
}

const currentSuggestions = now =>
  suggestions(store.suggestable(S), { now, inList: new Set(S.list.map(i => i.key)) });

function render() {
  const now = Date.now();
  $('#date').innerHTML = headerDate(now);

  const groups = $('#groups');
  groups.replaceChildren();
  for (const [pk, place] of Object.entries(PLACES)) {
    const its = S.list.filter(i => i.place === pk);
    if (!its.length) continue;
    const sec = document.createElement('section');
    sec.className = 'group';
    sec.innerHTML = `<span class="signwrap"><span class="sign" style="--c:${place.color}"><span class="pin"></span>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${place.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${place.icon}</svg>
      <b>${place.name}</b><em>${faH(its.length)} قلم</em></span></span><ul class="items"></ul>`;
    const ul = sec.querySelector('ul');
    for (const it of its) ul.append(itemRow(it));
    groups.append(sec);
  }
  const left = S.list.length - checking.size;
  $('#count').innerHTML = left > 0 ? `${faH(left)} قلم مانده` : 'همه خریده شد!';

  const sug = currentSuggestions(now);
  $('#suggest').style.display = sug.length ? '' : 'none';
  $('#sugRows').replaceChildren(...sug.map(suggestionRow));

  $('#boughtList').replaceChildren(...S.log.map((b, i) => {
    const li = document.createElement('li');
    const name = S.items[b.key].name;
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-label', `برگرداندن ${name} به فهرست`);
    li.title = 'برگرداندن به فهرست';
    li.innerHTML = `<s>${esc(name)}</s><small>${when(b.t, now)}</small>`;
    const bringBack = () => {
      store.restore(S, i, Date.now());
      flash = S.list.find(x => x.key === b.key)?.id;
      persist(); render();
      const rows = $('#boughtList').children;
      (rows[Math.min(i, rows.length - 1)] ?? $('#bought summary')).focus();
    };
    li.onclick = bringBack;
    li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bringBack(); } };
    return li;
  }));
  $('#boughtLbl').innerHTML = `خریده‌شده (${faH(S.log.length)})`;

  app.classList.toggle('is-empty', !S.list.length && !sug.length && !S.log.length);
  $('#hint').hidden = S.menuSeen || !S.list.length;
  flash = null;
}


function itemRow(it) {
  const rec = S.items[it.key];
  const li = document.createElement('li');
  li.className = 'item' + (it.id === flash ? ' new' : '') + (checking.has(it.id) ? ' checking instant' : '');
  li.tabIndex = 0;
  li.dataset.id = it.id;
  li.setAttribute('role', 'checkbox');
  li.setAttribute('aria-checked', String(checking.has(it.id)));
  li.innerHTML = `${BOX}<div class="nmw"><span class="n">${esc(rec.name)}${STRIKE}</span></div><div class="qty">${qtyHTML(it.qs)}</div>`;
  li.append($('#stampTpl').content.cloneNode(true));
  li.addEventListener('click', () => { if (!pressed) check(li, it.id); });
  li.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); check(li, it.id); }
  });
  li.addEventListener('contextmenu', e => { e.preventDefault(); openMenu(it.id); });
  li.addEventListener('pointerdown', () => {
    pressed = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { pressed = true; navigator.vibrate?.(10); openMenu(it.id); }, 550);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) li.addEventListener(ev, () => clearTimeout(pressTimer));
  return li;
}

function suggestionRow(s) {
  const rec = S.items[s.name];
  const d = document.createElement('div');
  d.className = 'srow';
  const pct = Math.min(100, Math.round(s.lag * 100));
  d.innerHTML = `<div class="nm"><b>${esc(rec.name)} <span style="font-family:var(--f-hand);font-weight:700;color:var(--marker);font-size:18px">${faH(rec.qty)} ${esc(rec.unit)}</span></b></div>
    <button class="btn-ink">${PLUS}اضافه کن</button>
    <button class="btn-text">فعلاً نه</button>
    <div class="meta"><span>${faH(Math.round(s.days))} روز از خرید قبلی · معمولاً هر ${faH(Math.max(1, Math.round(s.M)))} روز</span><span class="meter" aria-hidden="true"><i style="width:${pct}%"></i></span></div>`;
  const [add, no] = d.querySelectorAll('button');
  const answer = fn => { d.classList.add('gone'); setTimeout(fn, reduceMotion.matches ? 0 : 250); };
  add.onclick = () => answer(() => {
    flash = store.acceptSuggestion(S, s.name).id;
    persist(); render();
  });
  no.onclick = () => answer(() => {
    const r = store.rejectSuggestion(S, s.name, Date.now());
    persist(); render();
    toast(r.suggest
      ? `${rec.name} تا حدود ${toFa(Math.round(s.M * 1.5))} روز پیشنهاد نمی‌شود`
      : `پیشنهاد ${rec.name} خاموش شد؛ با نگه‌داشتن قلم روشنش کن`);
  });
  return d;
}

function check(li, id) {
  if (checking.has(id)) return;
  checking.add(id);
  li.classList.add('checking');
  li.setAttribute('aria-checked', 'true');
  navigator.vibrate?.(10);
  $('#count').innerHTML = S.list.length - checking.size > 0 ? `${faH(S.list.length - checking.size)} قلم مانده` : 'همه خریده شد!';
  const fast = reduceMotion.matches;
  setTimeout(() => {
    const row = document.querySelector(`.item[data-id="${id}"]`);
    if (!row) return;
    row.style.maxHeight = row.offsetHeight + 'px';
    requestAnimationFrame(() => row.classList.add('leaving'));
  }, fast ? 400 : 900);
  setTimeout(() => {
    checking.delete(id);
    store.check(S, id, Date.now());
    persist(); render();
  }, fast ? 560 : 1160);
}

function showCard(el) {
  el.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
}
function hideCard(el) {
  el.classList.remove('show');
  setTimeout(() => { if (!el.classList.contains('show')) el.classList.remove('on'); }, 320);
}

/* پرسش شروع سرد */
const freq = $('#freq');
let freqKey = null;
function askFreq(key) {
  freqKey = key;
  hideCard(menu);
  $('#freqItem').textContent = `«${S.items[key].name}» به فهرست اضافه شد`;
  const why = $('#freqWhy');
  why.textContent = 'اختیاری — تا پیشنهادها از همین هفته شروع شوند';
  why.className = 'why';
  freq.querySelectorAll('.opt').forEach(o => o.setAttribute('aria-pressed', 'false'));
  showCard(freq);
}
freq.querySelectorAll('.opt').forEach(o => o.onclick = () => {
  freq.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-pressed', String(x === o)));
  store.setUsual(S, freqKey, Number(o.dataset.d));
  persist();
  const why = $('#freqWhy');
  why.innerHTML = `ثبت شد؛ حدود هر ${faH(o.dataset.d)} روز یادت می‌اندازم`;
  why.className = 'done';
  setTimeout(() => hideCard(freq), 900);
});
$('#freqSkip').onclick = () => hideCard(freq);

/* منوی قلم */
const menu = $('#menu');
let menuId = null;
function openMenu(id) {
  const it = S.list.find(i => i.id === id);
  if (!it || checking.has(id)) return;
  menuId = id;
  hideCard(freq);
  const rec = S.items[it.key];
  $('#menuQ').textContent = rec.name;
  $('#menuPlaces').innerHTML = Object.entries(PLACES)
    .map(([k, p]) => `<button class="opt" data-p="${k}" aria-pressed="${k === it.place}">${p.name}</button>`).join('');
  $('#menuSuggest').textContent = rec.suggest ? 'پیشنهاد: روشن' : 'پیشنهاد: خاموش';
  if (!S.menuSeen) { S.menuSeen = true; persist(); $('#hint').hidden = true; }
  showCard(menu);
}
$('#menuPlaces').onclick = e => {
  const b = e.target.closest('.opt');
  if (!b) return;
  store.setPlace(S, menuId, b.dataset.p);
  persist(); render(); hideCard(menu);
};
$('#menuSuggest').onclick = () => {
  const it = S.list.find(i => i.id === menuId);
  store.toggleSuggest(S, it.key);
  persist();
  $('#menuSuggest').textContent = S.items[it.key].suggest ? 'پیشنهاد: روشن' : 'پیشنهاد: خاموش';
};
$('#menuRemove').onclick = () => { store.remove(S, menuId); persist(); render(); hideCard(menu); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { hideCard(menu); hideCard(freq); } });

/* افزودن سریع */
const inp = $('#inp'), ac = $('#ac'), addBtn = $('#addBtn');
let hits = [], hl = 0, typingSince = 0, parsed = {};

function paintHits() {
  const q = esc(parsed.name ?? '');
  ac.innerHTML = hits.map((c, i) => {
    const name = esc(c.name);
    const at = name.indexOf(q);
    const shown = at < 0 ? name : `${name.slice(0, at)}<mark>${q}</mark>${name.slice(at + q.length)}`;
    return `<li role="option" data-i="${i}" class="${i === hl ? 'hl' : ''}" aria-selected="${i === hl}"><b>${shown}</b><span class="u">${faH(parsed.qty ?? c.qty)} ${esc(parsed.unit ?? c.unit)}</span><span class="p">${PLACES[c.place].name}</span></li>`;
  }).join('');
  ac.classList.toggle('on', hits.length > 0);
}

inp.addEventListener('input', () => {
  const v = inp.value.trim();
  if (v && !typingSince) typingSince = performance.now();
  if (!v) typingSince = 0;
  addBtn.disabled = !v;
  parsed = parseEntry(v);
  hits = search(parsed.name, store.entries(S));
  hl = 0;
  paintHits();
});
inp.addEventListener('keydown', e => {
  if (!hits.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    hl = (hl + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
    paintHits();
  } else if (e.key === 'Escape') {
    hits = [];
    paintHits();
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
  const entry = hit
    ? { name: hit.name, qty: parsed.qty, unit: parsed.unit, place: hit.place }
    : { name: parsed.name, qty: parsed.qty, unit: parsed.unit };
  const r = store.add(S, entry, { ms: typingSince && performance.now() - typingSince });
  persist();
  inp.value = '';
  addBtn.disabled = true;
  hits = []; parsed = {}; typingSince = 0;
  paintHits();
  flash = r.id;
  render();
  if (r.merged) toast(`${r.rec.name} تجمیع شد`);
  if (r.isNew && r.rec.suggest) askFreq(r.key);
  else hideCard(freq);
}

/* خروجی متنی */
$('#share').onclick = async () => {
  if (!S.list.length) return toast('فهرست خالیه');
  const text = ['فهرست خرید', ...Object.entries(PLACES).flatMap(([k, p]) => {
    const its = S.list.filter(i => i.place === k);
    return its.length ? [`— ${p.name}`, ...its.map(i => `• ${S.items[i.key].name} ${qtyText(i.qs)}`)] : [];
  })].join('\n');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ text }); } catch (err) { if (err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('متن فهرست کپی شد'); } catch { toast('کپی نشد؛ دسترسی کلیپ‌بورد بسته است'); }
};

$('#stats').onclick = async () => {
  const { added, fromSuggestion, accepted, rejected, addMs } = S.stats;
  const report = {
    exportedAt: new Date().toISOString(),
    added, fromSuggestion, accepted, rejected,
    fromSuggestionShare: added ? fromSuggestion / added : null,
    acceptanceRate: accepted + rejected ? accepted / (accepted + rejected) : null,
    medianAddSeconds: addMs.length ? median(addMs) / 1000 : null,
  };
  try { await navigator.clipboard.writeText(JSON.stringify(report, null, 2)); toast('آمار محلی کپی شد'); } catch { toast('کپی نشد؛ دسترسی کلیپ‌بورد بسته است'); }
};

let toastTimer;
function toast(m) {
  const t = $('#toast');
  t.innerHTML = faH(m);
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1800);
}

addEventListener('storage', () => { S = store.load(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
