import { buyAgain, search } from './history.js';
import { WARN_RISE, budgetState, estimate, priceOf, spendByMonth } from './money.js';
import { weekly } from './weekly.js';
import { toFa as fa } from './num.js';

const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const MOVERS_MAX = 6;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const J = (t, o) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', o).format(t);
export const short = n => (n >= 1e6 ? fa(+(n / 1e6).toFixed(1)) + ' میلیون' : fa(Math.round(n / 1000)) + ' هزار');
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

export const histHTML = s => `<label class="sr" for="hq">جست‌وجو در سابقه</label><input class="hsearch" id="hq" placeholder="جست‌وجوی قلم، مثلاً برنج"><div id="hlist">${trips(s, '')}</div>`;

function movers(s) {
  const out = [];
  for (const rec of Object.values(s.items)) {
    const last = priceOf(rec);
    const prev = last && rec.prices.slice(0, -1).findLast(p => p.u === last.u);
    if (prev) out.push({ name: rec.name, v: last.v, d: Math.round(((last.v - prev.v) / prev.v) * 100) });
  }
  return out.filter(m => m.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, MOVERS_MAX);
}

export function budHTML(s, now) {
  const months = spendByMonth(s.history, now);
  const cur = months.at(-1), spent = cur.total, bud = s.budget;
  const st = budgetState(spent, bud);
  const est = estimate(s.list, s.items);
  const W = 330, H = 170, bw = 30, gap = (W - 24 - bw * 6) / 5;
  const mx = Math.max(bud ?? 0, ...months.map(m => m.total), 1) * 1.1;
  const y = v => H - 24 - (v / mx) * (H - 36);
  const bars = months.map((m, i) => {
    const x = 12 + i * (bw + gap);
    return `<rect x="${x}" y="${y(m.total)}" width="${bw}" height="${H - 24 - y(m.total)}" rx="4" fill="${i === 5 ? 'var(--acc)' : 'color-mix(in srgb,var(--ink2) 28%,transparent)'}"/><text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${MONTHS[m.m - 1]}</text>`;
  }).join('');
  const lines = bud ? [[1, '۱۰۰٪'], [0.8, '۸۰٪']].map(([f, l]) => `<line x1="6" x2="${W - 6}" y1="${y(bud * f)}" y2="${y(bud * f)}" stroke="var(--ink2)" stroke-dasharray="${f === 1 ? '0' : '3 4'}" stroke-width="1" opacity=".7"/><text x="${W - 6}" y="${y(bud * f) - 5}" text-anchor="start">${l}</text>`).join('') : '';
  const month = MONTHS[cur.m - 1];
  const head = bud
    ? `<div class="big num">${short(spent)} <small>از بودجهٔ ${short(bud)} تومانِ ${month}</small></div>
   <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${bud}" aria-valuenow="${spent}" aria-label="خرج این ماه"><i style="width:${Math.min(100, st.pct)}%"></i><b style="right:80%"></b></div>
   <div class="cap">خط ۸۰٪ = ${short(bud * 0.8)}؛ ${spent < bud * 0.8 ? `${short(bud * 0.8 - spent)} مانده تا آن.` : `${fa(st.pct)}٪ خرج شده.`}</div>`
    : `<div class="big num">${short(spent)} <small>تومان خرجِ ${month}</small></div>`;
  const form = `<form class="newp" id="budForm"><label class="sr" for="budIn">بودجهٔ ماه</label><input id="budIn" inputmode="decimal" placeholder="${bud ? 'بودجهٔ تازه' : 'بودجهٔ ماه، مثلاً ۶ میلیون'}"><button class="b-line" type="submit">${bud ? 'تغییر بودجه' : 'ثبت بودجه'}</button></form>`;
  const mv = movers(s);
  return `${head}${form}
   <div class="est"><span>تخمین فهرست فعلی</span><b class="num">${short(est.total)} تومان</b><small>از ${fa(est.priced)} قلم از ${fa(est.count)}؛ ${est.priced < est.count ? 'بقیه قیمت ندارند.' : 'همه قیمت دارند.'}</small></div>
   <div class="chart"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="خرج شش ماه شمسی اخیر؛ ${month} تا امروز ${short(spent)} تومان">${lines}${bars}</svg></div>
   <p class="cap">${fa(cur.priced)} خرید از ${fa(cur.count)} خریدِ این ماه قیمت دارد.</p>
   <div class="mv"><h3>قیمت‌ها</h3>${mv.length ? mv.map(m => `<div class="mrow"><span class="n">${esc(m.name)}</span><span class="num" style="color:var(--ink2)">${short(m.v)}</span><span class="d num ${m.d >= WARN_RISE ? 'up' : m.d < 0 ? 'dn' : ''}">${m.d >= WARN_RISE ? 'هشدار: ' : ''}${m.d > 0 ? '+' : '−'}${fa(Math.abs(m.d))}٪</span></div>`).join('') : '<p class="cap">هنوز هیچ قلمی دو قیمت ندارد.</p>'}<p class="cap" style="margin-top:6px">هشدار فقط از ۱۵٪ به بالا؛ با تورم فعلی، هر افزایشی خبر نیست.</p></div>
   <div class="acts" style="margin-top:18px"><button class="b-ghost" id="statsBtn">خروجی آمار محلی</button></div>`;
}

const sourceHTML = w => {
  if (w.kind === 'price') return w.sources.map(p => `<div><b class="num">${short(p.from.v)} ← ${short(p.to.v)}</b><span>${esc(p.name)}، هر ${p.unit}</span></div>`).join('');
  if (w.kind === 'interval') return w.sources.map(g => `<div><b class="num">${fa(g.gap)} روز</b><span>${esc(g.name)}؛ معمولاً ${fa(g.M)}</span></div>`).join('');
  return w.sources.map(m => `<div><b class="num">${short(m.month.total)}</b><span>این ماه تا روز ${fa(m.day)}</span></div><div><b class="num">${short(m.previous.total)}</b><span>ماه قبل تا همان روز</span></div>`).join('');
};

export const week = (s, now) => weekly(s.history, s.items, now);

export function weekHTML(w, side) {
  if (!w) return '<p class="cap" style="margin-top:14px">هنوز دادهٔ کافی برای جملهٔ هفته نیست؛ دست‌کم دو هفته سابقه و ۴ خرید در هفته لازم است.</p>';
  return `<p${side ? '' : ' style="text-align:center"'}><span class="sub" style="margin:0 0 4px">جملهٔ هفته، ${J(w.start, { day: 'numeric' })} تا ${J(w.end - 1, { day: 'numeric', month: 'long' })}</span>${esc(w.text)}</p>
   <div class="acts" style="justify-content:${side ? 'flex-start' : 'center'}"><button class="b-ghost why" aria-expanded="${side ? 'false' : 'true'}">از کجا؟</button></div>
   <div class="whydata" ${side ? 'hidden' : ''}><div class="stats">${sourceHTML(w)}</div>
   <p class="cap" style="text-align:center;margin-top:8px">${fa(w.purchases)} خرید در هفتهٔ گذشته.</p></div>`;
}
