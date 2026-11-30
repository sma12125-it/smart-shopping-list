import { SYMBOLS } from './catalog.js';
import { toFa as fa } from './num.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const J = (d, o) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', o).format(d);
export const qtyText = qs => qs.map(([q, u]) => `${fa(q)} ${u}`).join(' و ');
export const sym = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOLS[k] || SYMBOLS.circle}</svg>`;
export const CK = '<span><svg viewBox="0 0 14 14"><path d="M3 7.3l2.6 2.6L11 4.4"/></svg></span>';
export const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const short = n => (n >= 1e6 ? fa(+(n / 1e6).toFixed(1)) + ' میلیون' : fa(Math.round(n / 1000)) + ' هزار');
