import { weekly } from './weekly.js';
import { esc, J, short } from './fmt.js';
import { toFa as fa } from './num.js';

const sourceHTML = w => {
  if (w.kind === 'price') return w.sources.map(p => `<div><b class="num">${short(p.from.v)} ← ${short(p.to.v)}</b><span>${esc(p.name)}، هر ${p.unit}</span></div>`).join('');
  if (w.kind === 'interval') return w.sources.map(g => `<div><b class="num">${fa(g.gap)} روز</b><span>${esc(g.name)}؛ معمولاً ${fa(g.M)}</span></div>`).join('');
  return w.sources.map(m => `<div><b class="num">${short(m.month.total)}</b><span>این ماه تا روز ${fa(m.day)}</span></div><div><b class="num">${short(m.previous.total)}</b><span>ماه قبل تا همان روز</span></div>`).join('');
};

const STATS = '<div class="acts" style="margin-top:18px"><button class="again" id="statsBtn">خروجی آمار محلی</button></div>';

export const week = (s, now) => weekly(s.history, s.items, now);

export function weekHTML(w, side) {
  if (!w) return `<p class="cap" style="margin-top:14px">هنوز دادهٔ کافی برای جملهٔ هفته نیست؛ دست‌کم دو هفته سابقه و ۴ خرید در هفته لازم است.</p>${side ? STATS : ''}`;
  return `<p${side ? '' : ' style="text-align:center"'}><span class="sub" style="margin:0 0 4px">جملهٔ هفته، ${J(w.start, { day: 'numeric' })} تا ${J(w.end - 1, { day: 'numeric', month: 'long' })}</span>${esc(w.text)}</p>
   <div class="acts" style="justify-content:${side ? 'flex-start' : 'center'}"><button class="b-ghost why" aria-expanded="${side ? 'false' : 'true'}">از کجا؟</button></div>
   <div class="whydata" ${side ? 'hidden' : ''}><div class="stats">${sourceHTML(w)}</div>
   <p class="cap" style="text-align:center;margin-top:8px">${fa(w.purchases)} خرید در هفتهٔ گذشته.</p></div>${side ? STATS : ''}`;
}
