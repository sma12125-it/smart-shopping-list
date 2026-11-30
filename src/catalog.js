import { toLatin } from './num.js';

export const SYMBOLS = {
  bag: '<path d="M5 8.5h14l-1.2 11.5H6.2z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  leaf: '<path d="M12 21C6.5 17 6.5 8 12 3c5.5 5 5.5 14 0 18z"/><path d="M12 7v14"/>',
  bread: '<path d="M3.5 15.5a8.5 6.5 0 0 1 17 0v1a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M9 11l-1 3M13 10.5V14M16.5 11.5l.5 2.5"/>',
  cleaver: '<path d="M4 5h11v10H4z"/><circle cx="7.5" cy="8.5" r="1.2"/><path d="M15 9.5h5"/>',
  circle: '<circle cx="12" cy="12" r="7.5"/>',
  star: '<path d="M6.5 6.5h11v11h-11z"/><path d="M12 4.2l7.8 7.8-7.8 7.8L4.2 12z"/>',
  tri: '<path d="M12 4.5l8 14H4z"/>',
  rhombus: '<path d="M12 3.5l6 8.5-6 8.5-6-8.5z"/>',
  moon: '<path d="M15.5 4.5a8 8 0 1 0 4 12.8A6.5 6.5 0 0 1 15.5 4.5z"/>',
  drop: '<path d="M12 3.5c3.5 4.5 6 7.7 6 10.5a6 6 0 0 1-12 0c0-2.8 2.5-6 6-10.5z"/>',
};

export const CUSTOM_SYMBOLS = ['circle', 'star', 'tri', 'rhombus', 'moon', 'drop'];

export const BASE_PLACES = [
  { id: 'meydan', name: 'تره‌بار', sym: 'leaf' },
  { id: 'nanvai', name: 'نانوایی', sym: 'bread' },
  { id: 'ghassabi', name: 'قصابی', sym: 'cleaver' },
  { id: 'super', name: 'سوپر', sym: 'bag' },
];

// [name, unit, default quantity, place, suggestions on by default]
// Herbs, cooking vegetables, fruit and meat follow the week's menu, not running out: off.
const ROWS = [
  ['شیر', 'لیتر', 1, 'super', true], ['ماست', 'سطل', 1, 'super', true], ['پنیر', 'بسته', 1, 'super', true],
  ['دوغ', 'بطری', 1, 'super', true], ['کره', 'بسته', 1, 'super', true], ['خامه', 'بسته', 1, 'super', true],
  ['شیر کاکائو', 'بطری', 1, 'super', true], ['تخم‌مرغ', 'شانه', 1, 'super', true], ['برنج', 'کیلو', 5, 'super', true],
  ['روغن', 'بطری', 1, 'super', true], ['چای', 'بسته', 1, 'super', true], ['قند', 'کیلو', 1, 'super', true],
  ['شکر', 'کیلو', 1, 'super', true], ['نمک', 'بسته', 1, 'super', true], ['رب گوجه', 'قوطی', 1, 'super', true],
  ['ماکارونی', 'بسته', 1, 'super', true], ['عدس', 'کیلو', 1, 'super', true], ['لوبیا', 'کیلو', 1, 'super', true],
  ['نخود', 'کیلو', 1, 'super', true], ['لپه', 'کیلو', 1, 'super', true], ['زردچوبه', 'بسته', 1, 'super', true],
  ['لوبیا قرمز', 'کیلو', 1, 'super', true], ['لوبیا سفید', 'کیلو', 1, 'super', true], ['لیمو عمانی', 'عدد', 10, 'super', true],
  ['گردو', 'کیلو', 0.5, 'super', true], ['کشمش', 'کیلو', 0.5, 'super', true], ['زرشک', 'کیلو', 0.25, 'super', true],
  ['رب انار', 'شیشه', 1, 'super', true], ['کشک', 'شیشه', 1, 'super', true], ['زعفران', 'گرم', 1, 'super', true],
  ['سماق', 'بسته', 1, 'super', true], ['نعناع خشک', 'بسته', 1, 'super', true], ['کنسرو لوبیا', 'قوطی', 2, 'super', true],
  ['آب معدنی', 'بطری', 6, 'super', true], ['نوشابه', 'بطری', 1, 'super', true], ['کنسرو تن ماهی', 'قوطی', 2, 'super', true],
  ['مربا', 'شیشه', 1, 'super', true], ['عسل', 'شیشه', 1, 'super', true], ['خرما', 'بسته', 1, 'super', true],
  ['بیسکویت', 'بسته', 1, 'super', true], ['شیرینی', 'جعبه', 1, 'super', false], ['دستمال کاغذی', 'بسته', 1, 'super', true],
  ['مایع ظرفشویی', 'بطری', 1, 'super', true], ['پودر لباسشویی', 'بسته', 1, 'super', true], ['شامپو', 'بطری', 1, 'super', true],
  ['صابون', 'عدد', 1, 'super', true], ['خمیر دندان', 'عدد', 1, 'super', true], ['کیسه زباله', 'بسته', 1, 'super', true],
  ['مرغ', 'کیلو', 1, 'ghassabi', false], ['گوشت چرخ‌کرده', 'کیلو', 1, 'ghassabi', false], ['گوشت گوسفندی', 'کیلو', 1, 'ghassabi', false],
  ['ماهی', 'کیلو', 1, 'super', false], ['سوسیس', 'بسته', 1, 'super', false],
  ['سنگک', 'عدد', 2, 'nanvai', true], ['بربری', 'عدد', 1, 'nanvai', true], ['لواش', 'بسته', 1, 'nanvai', true],
  ['تافتون', 'عدد', 2, 'nanvai', true], ['نان تست', 'بسته', 1, 'nanvai', true],
  ['پیاز', 'کیلو', 1, 'meydan', true], ['سیب‌زمینی', 'کیلو', 2, 'meydan', true], ['سیر', 'عدد', 1, 'meydan', true],
  ['لیمو ترش', 'کیلو', 1, 'meydan', true], ['گوجه‌فرنگی', 'کیلو', 1, 'meydan', false], ['خیار', 'کیلو', 1, 'meydan', false],
  ['بادمجان', 'کیلو', 1, 'meydan', false], ['کدو', 'کیلو', 1, 'meydan', false], ['فلفل دلمه', 'کیلو', 1, 'meydan', false],
  ['هویج', 'کیلو', 1, 'meydan', false], ['کاهو', 'عدد', 1, 'meydan', false], ['سبزی خوردن', 'بسته', 1, 'meydan', false],
  ['سبزی قورمه', 'کیلو', 1, 'meydan', false], ['سبزی آش', 'کیلو', 1, 'meydan', false], ['سبزی کوکو', 'کیلو', 1, 'meydan', false], ['شوید', 'بسته', 1, 'meydan', false],
  ['جعفری', 'بسته', 1, 'meydan', false], ['گشنیز', 'بسته', 1, 'meydan', false], ['سیب', 'کیلو', 1, 'meydan', false],
  ['پرتقال', 'کیلو', 1, 'meydan', false], ['موز', 'کیلو', 1, 'meydan', false], ['انار', 'کیلو', 1, 'meydan', false],
  ['هندوانه', 'عدد', 1, 'meydan', false], ['خربزه', 'عدد', 1, 'meydan', false],
];

export const CATALOG = ROWS.map(([name, unit, qty, place, suggest]) => ({ name, unit, qty, place, suggest }));

export const CUSTOM = { unit: 'عدد', qty: 1, place: 'super', suggest: true };

export const normalize = s => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim();
export const CATALOG_BY_KEY = new Map(CATALOG.map(c => [normalize(c.name), c]));

export const clean = s => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();

// «گوجه ۲ کیلو» → { name: 'گوجه', qty: 2, unit: 'کیلو' }
export function parseEntry(text) {
  const t = clean(text);
  const m = t.match(/^(.+?)\s+([\d۰-۹٠-٩]+(?:[.٫/][\d۰-۹٠-٩]+)?)(?:\s+(.+))?$/);
  if (!m) return { name: t };
  const raw = toLatin(m[2]);
  const qty = raw.includes('/') ? raw.split('/').reduce((a, b) => a / b) : Number(raw);
  if (!(qty > 0) || !Number.isFinite(qty)) return { name: t };
  return { name: m[1], qty: Math.round(qty * 100) / 100, unit: m[3] };
}

export function search(query, entries, limit = 4) {
  const q = normalize(query);
  if (q.length < 2) return [];
  const exact = [], starts = [], contains = [];
  for (const e of entries) {
    const n = normalize(e.name);
    if (n === q) exact.push(e);
    else if (n.startsWith(q)) starts.push(e);
    else if (n.includes(q)) contains.push(e);
  }
  return [...exact, ...starts, ...contains].slice(0, limit);
}

// Same unit adds up; a different unit stays alongside. No guessed conversions.
export function addQty(qs, qty, unit) {
  const i = qs.findIndex(([, u]) => u === unit);
  if (i < 0) return [...qs, [qty, unit]];
  return qs.map((pair, j) => (j === i ? [Math.round((pair[0] + qty) * 100) / 100, unit] : pair));
}
