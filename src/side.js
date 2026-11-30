import * as store from './store.js';
import { buyAgain, search } from './history.js';
import { WARN_RISE, budgetState, estimate, jalali, setBudget, spendByMonth } from './money.js';
import { median } from './suggest.js';
import { MONTHS, esc, J, short } from './fmt.js';
import { toFa as fa } from './num.js';
import { parsePrice } from './amount.js';
import { inline } from './inline.js';
import { chain, undo } from './rewind.js';

const MOVERS_MAX = 6;
const costOf = h => (h.price && h.qs?.every(([, u]) => u === h.price.u) ? h.qs.reduce((s, [q]) => s + q * h.price.v, 0) : null);

export const again = (s, entries, group) => buyAgain(entries, s.items, { group });

export function trips(s, query) {
  const list = search(s.history, query);
  if (!list.length) return `<p class="cap" style="margin-top:14px">${query ? 'چیزی پیدا نشد.' : 'هنوز چیزی خط نخورده.'}</p>`;
  return list.slice(0, 30).map(({ day, entries }) => {
    const sum = entries.reduce((a, h) => a + (costOf(h) ?? 0), 0);
    return `<div class="wk"><h3><span>${J(day, { weekday: 'long', day: 'numeric', month: 'long' })}، ${fa(entries.length)} قلم${sum ? `، <span class="num">${short(sum)}</span>` : ''}</span><button class="again" data-trip-again="${day}">دوباره همه</button></h3>` +
      entries.map(h => {
        const c = costOf(h);
        return `<div class="hrow"><div class="n">${esc(h.name)}<small>${h.qs ? h.qs.map(([q, u]) => `${fa(q)} ${u}`).join(' و ') : ''}</small></div>${c ? `<span class="pr num">${short(c)}</span>` : ''}<button class="again" data-again="${esc(h.key)}" data-t="${h.t}" aria-label="دوباره بخر: ${esc(h.name)}">دوباره</button></div>`;
      }).join('') + '</div>';
  }).join('');
}

const KIND = { check: 'خرید', card: 'افزودن', suggest: 'افزودن پیشنهاد', again: 'دوباره بخر', auto: 'افزودن خودکار', reject: 'فعلاً نه', place: 'محل', rule: 'قاعده', usual: 'تکرار', price: 'قیمت', budget: 'بودجه', share: 'ادغام فهرست', remove: 'حذف', restore: 'برگرداندن' };
const what = e => `${KIND[e.kind] ?? e.kind}${e.label ? `: ${e.label}` : ''}`;

// «کارهای اخیر»: the last 20 actions, newest first. One that a later action built on says which, instead of undoing both.
export function recentHTML(s) {
  if (!s.undo.length) return '';
  return `<div class="recent"><h3>کارهای اخیر</h3>${[...s.undo].reverse().map(e => {
    const later = chain(s.undo, e.id).filter(x => x !== e);
    return `<div class="hrow"><div class="n">${esc(what(e))}<small>${J(e.t, { hour: 'numeric', minute: '2-digit' })}${later.length ? `؛ اول «${esc(what(later[0]))}» را برگردان، روی همین تغییر آمده.` : ''}</small></div><button class="again" data-undo="${e.id}"${later.length ? ' disabled' : ''} aria-label="برگردان: ${esc(what(e))}">برگردان</button></div>`;
  }).join('')}</div>`;
}

export const histHTML = s => `<div id="recentBox">${recentHTML(s)}</div><label class="sr" for="hq">جست‌وجو در سابقه</label><input class="hsearch" id="hq" placeholder="جست‌وجوی قلم، مثلاً برنج"><div id="hlist">${trips(s, '')}</div>`;

function movers(s) {
  const out = [];
  for (const rec of Object.values(s.items)) {
    const last = store.priceOf(rec);
    const prev = last && rec.prices.slice(0, -1).findLast(p => p.u === last.u);
    if (prev) out.push({ name: rec.name, v: last.v, d: Math.round(((last.v - prev.v) / prev.v) * 100) });
  }
  return out.filter(m => m.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, MOVERS_MAX);
}

export function budHTML(s, now) {
  const cur = spendByMonth(s.history, now, 1)[0], spent = cur.total, bud = s.budget;
  const st = budgetState(spent, bud);
  const est = estimate(s.list, s.items);
  const month = MONTHS[cur.m - 1];
  const head = bud
    ? `<div class="big num">${short(spent)} <small>از بودجهٔ <button class="inl" id="budEdit" aria-label="تغییر بودجهٔ ماه">${short(bud)}</button> تومانِ ${month}</small></div>
   <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${bud}" aria-valuenow="${spent}" aria-label="خرج این ماه"><i style="width:${Math.min(100, st.pct)}%"></i><b style="right:80%"></b></div>
   <div class="cap">خط ۸۰٪ = ${short(bud * 0.8)}؛ ${spent < bud * 0.8 ? `${short(bud * 0.8 - spent)} مانده تا آن.` : `${fa(st.pct)}٪ خرج شده.`}</div>`
    : `<div class="big num">${short(spent)} <small>تومان خرجِ ${month}</small></div>
   <p class="bud-nudge">بودجهٔ ماهانه نداری. <button class="inl" id="budEdit">یکی بگذار</button></p>`;
  const estHTML = !est.count ? '' : !est.priced
    ? '<div class="est"><span>تخمین فهرست فعلی</span><button class="inl" id="estPrice">هنوز قیمت هیچ قلمی را ندارم</button></div>'
    : `<div class="est"><span>تخمین فهرست فعلی</span><b class="num">${short(est.total)} تومان</b><small>از ${fa(est.priced)} قلم از ${fa(est.count)}؛ ${est.priced < est.count ? 'بقیه قیمت ندارند.' : 'همه قیمت دارند.'}</small></div>`;
  const mv = movers(s);
  return `${head}
   ${estHTML}
   <div class="chart" id="chart"></div>
   <p class="cap">${fa(cur.priced)} خرید از ${fa(cur.count)} خریدِ این ماه قیمت دارد.</p>
   <div class="mv"><h3>قیمت‌ها</h3>${mv.length ? mv.map(m => `<div class="mrow"><span class="n">${esc(m.name)}</span><span class="num" style="color:var(--ink2)">${short(m.v)}</span><span class="d num ${m.d >= WARN_RISE ? 'up' : m.d < 0 ? 'dn' : ''}">${m.d >= WARN_RISE ? 'هشدار: ' : ''}${m.d > 0 ? '+' : '−'}${fa(Math.abs(m.d))}٪</span></div>`).join('') : '<p class="cap">هنوز هیچ قلمی دو قیمت ندارد.</p>'}<p class="cap" style="margin-top:6px">هشدار فقط از ۱۵٪ به بالا؛ با تورم فعلی، هر افزایشی خبر نیست.</p></div>`;
}


const $ = s => document.querySelector(s);
let ctx = null;

function wire() {
  document.addEventListener('input', e => { if (e.target.id === 'hq') $('#hlist').innerHTML = trips(ctx.S, e.target.value.trim()); });
  document.addEventListener('click', e => {
    const trip = e.target.closest('[data-trip-again]');
    if (trip) { const day = +trip.dataset.tripAgain; ctx.addRows(again(ctx.S, ctx.S.history.filter(h => new Date(h.t).setHours(0, 0, 0, 0) === day), true), trip, { kind: 'again' }); }
    const one = e.target.closest('[data-again]');
    if (one) ctx.addRows(again(ctx.S, ctx.S.history.filter(h => h.key === one.dataset.again && h.t === +one.dataset.t), false), one, { kind: 'again' });
    const u = e.target.closest('[data-undo]');
    if (u) {
      undo(ctx.S, +u.dataset.undo, Date.now());
      store.save(ctx.S);
      ctx.renderAll();
      render(ctx);
      ctx.announce('برگشت.');
    }
    if (e.target.closest('#statsBtn')) exportStats();
    if (e.target.closest('#budEdit')) editBudget();
    if (e.target.closest('#estPrice')) priceFirst();
  });
}

function editBudget() {
  const row = $('#budEdit').closest('small,p');
  const month = MONTHS[jalali(Date.now()).m - 1];
  inline(row, {
    id: 'budForm', input: 'budIn', label: 'بودجهٔ ماه به تومان', placeholder: '۶ میلیون', unit: 'تومان در ماه', reduced: ctx.RM,
    save: text => {
      const v = parsePrice(text);
      if (!(v > 0)) return ctx.toast('مبلغ را نفهمیدم؛ مثلاً «۶ میلیون»');
      const { id } = ctx.act('budget', s => setBudget(s, v), short(v));
      render(ctx);
      $('#budEdit').focus();
      ctx.pulse(0.6);
      ctx.toast(`بودجهٔ ${month} ${short(v)} شد`, id);
    },
  });
}

// No item has a price yet: open the first list row's sheet straight at its price.
async function priceFirst() {
  const id = document.querySelector('#groups .row')?.dataset.id;
  const r = ctx.S.list.find(x => String(x.id) === id) ?? ctx.S.list[0];
  if (!r) return;
  if (ctx.sideOpen) ctx.go(1);
  const { openPlace } = await import('./sheets.js');
  openPlace(ctx, { ...r, name: ctx.S.items[r.key]?.name ?? r.key, place: store.placeOf(ctx.S, r.key) }, { price: true });
}

export function render(ui) {
  if (!ctx) wire();
  ctx = ui;
  const now = Date.now();
  if (!$('#hq')) $('#tp-hist').innerHTML = histHTML(ui.S);
  else {
    $('#hlist').innerHTML = trips(ui.S, $('#hq').value.trim());
    $('#recentBox').innerHTML = recentHTML(ui.S);
  }
  $('#tp-bud').innerHTML = budHTML(ui.S, now);
}

async function exportStats() {
  const { added, fromSuggestion, accepted, rejected, addMs, fromText, fromDish, cards, cardsUndone } = ctx.S.stats;
  const report = {
    exportedAt: new Date().toISOString(), added, fromSuggestion, accepted, rejected, fromText, fromDish, cards, cardsUndone,
    fromSuggestionShare: added ? fromSuggestion / added : null,
    acceptanceRate: accepted + rejected ? accepted / (accepted + rejected) : null,
    cardUndoRate: cards ? cardsUndone / cards : null,
    medianAddSeconds: addMs.length ? median(addMs) / 1000 : null,
  };
  try { await navigator.clipboard.writeText(JSON.stringify(report, null, 2)); ctx.toast('آمار محلی کپی شد'); } catch { ctx.toast('کپی نشد؛ دسترسی کلیپ‌بورد بسته است'); }
}

