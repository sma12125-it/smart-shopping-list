export const PLACES = {
  meydan: { name: 'میدان تره‌بار', color: '#2F6B3A', icon: '<path d="M12 21c-5-2-7-7-6-13 4 0 7 2 8 6"/><path d="M12 21c3-3 6-8 5-14-3 1-5 3-5 7"/>' },
  nanvai: { name: 'نانوایی', color: '#8A4B1E', icon: '<path d="M3 15c0-5 4-8 9-8s9 3 9 8c0 2-1 3-3 3H6c-2 0-3-1-3-3z"/><path d="M8 11l1 4M12 10v5M16 11l-1 4"/>' },
  super: { name: 'سوپر محل', color: '#B3301C', icon: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>' },
};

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
  ['آب معدنی', 'بطری', 6, 'super', true], ['نوشابه', 'بطری', 1, 'super', true], ['کنسرو تن ماهی', 'قوطی', 2, 'super', true],
  ['مربا', 'شیشه', 1, 'super', true], ['عسل', 'شیشه', 1, 'super', true], ['خرما', 'بسته', 1, 'super', true],
  ['بیسکویت', 'بسته', 1, 'super', true], ['شیرینی', 'جعبه', 1, 'super', false], ['دستمال کاغذی', 'بسته', 1, 'super', true],
  ['مایع ظرفشویی', 'بطری', 1, 'super', true], ['پودر لباسشویی', 'بسته', 1, 'super', true], ['شامپو', 'بطری', 1, 'super', true],
  ['صابون', 'عدد', 1, 'super', true], ['خمیر دندان', 'عدد', 1, 'super', true], ['کیسه زباله', 'بسته', 1, 'super', true],
  ['مرغ', 'کیلو', 1, 'super', false], ['گوشت چرخ‌کرده', 'کیلو', 1, 'super', false], ['گوشت گوسفندی', 'کیلو', 1, 'super', false],
  ['ماهی', 'کیلو', 1, 'super', false], ['سوسیس', 'بسته', 1, 'super', false],
  ['سنگک', 'عدد', 2, 'nanvai', true], ['بربری', 'عدد', 1, 'nanvai', true], ['لواش', 'بسته', 1, 'nanvai', true],
  ['تافتون', 'عدد', 2, 'nanvai', true], ['نان تست', 'بسته', 1, 'nanvai', true],
  ['پیاز', 'کیلو', 1, 'meydan', true], ['سیب‌زمینی', 'کیلو', 2, 'meydan', true], ['سیر', 'عدد', 1, 'meydan', true],
  ['لیمو ترش', 'کیلو', 1, 'meydan', true], ['گوجه‌فرنگی', 'کیلو', 1, 'meydan', false], ['خیار', 'کیلو', 1, 'meydan', false],
  ['بادمجان', 'کیلو', 1, 'meydan', false], ['کدو', 'کیلو', 1, 'meydan', false], ['فلفل دلمه', 'کیلو', 1, 'meydan', false],
  ['هویج', 'کیلو', 1, 'meydan', false], ['کاهو', 'عدد', 1, 'meydan', false], ['سبزی خوردن', 'بسته', 1, 'meydan', false],
  ['سبزی قورمه', 'کیلو', 1, 'meydan', false], ['سبزی آش', 'کیلو', 1, 'meydan', false], ['شوید', 'بسته', 1, 'meydan', false],
  ['جعفری', 'بسته', 1, 'meydan', false], ['گشنیز', 'بسته', 1, 'meydan', false], ['سیب', 'کیلو', 1, 'meydan', false],
  ['پرتقال', 'کیلو', 1, 'meydan', false], ['موز', 'کیلو', 1, 'meydan', false], ['انار', 'کیلو', 1, 'meydan', false],
  ['هندوانه', 'عدد', 1, 'meydan', false], ['خربزه', 'عدد', 1, 'meydan', false],
];

export const CATALOG = ROWS.map(([name, unit, qty, place, suggest]) => ({ name, unit, qty, place, suggest }));

export const CUSTOM = { unit: 'عدد', qty: 1, place: 'super', suggest: true };

const FA = '۰۱۲۳۴۵۶۷۸۹';
const AR = '٠١٢٣٤٥٦٧٨٩';
export const toLatin = s => s.replace(/[۰-۹٠-٩]/g, d => String(FA.includes(d) ? FA.indexOf(d) : AR.indexOf(d))).replace('٫', '.');
export const toFa = v => String(v).replace(/\d/g, d => FA[d]).replace('.', '٫');

export const normalize = s => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim();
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
